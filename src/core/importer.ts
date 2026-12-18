import type { MoneyDB } from './db';
import type { Transaction } from './types';
import { balanceKey, dedupeKey, type ParsedTx } from './vcbParser';
import { suggestCategory } from './categorize';
import { INTERNAL_CATEGORY, LOAN_CATEGORY } from './categories';
import { accountNumberMatches, validNumber } from './accounts';
import { canReadScreenshots } from './banks';
import { nowLocalIso } from './text';

export interface ImportResult {
  added: Transaction[];
  updated: Transaction[];
  duplicates: number;
  /** Number of transfer pairs between own accounts found in this import. */
  paired: number;
  /** Rows dropped because their date does not exist (31/02, month 13): OCR misread. */
  badDates?: number;
  /** Saved rows dated after today: worth a second look. */
  future?: number;
}

/**
 * The account number a screenshot would teach an account that has none yet: the user confirms it
 * first (wrong account picked, or OCR misread a digit, would lock the account to a wrong number).
 */
export async function numberToConfirm(db: MoneyDB, accountId: string, parsed: ParsedTx[]): Promise<string | null> {
  const account = await db.accounts.get(accountId);
  const numbers = [...new Set(parsed.map((p) => p.account).filter(Boolean))];
  if (!account || validNumber(account.number) || numbers.length !== 1 || !validNumber(numbers[0])) return null;
  return numbers[0];
}

/** A row read again from an image imported before, in the shape the wide match needs. */
export interface Candidate {
  /** Sign ignored: on review the direction may be picked differently the second time. */
  amount: number;
  date: string | null; // YYYY-MM-DD, null = undated (Techcombank before resolving)
  time: string | null; // HH:MM:SS, null/00:00:00 = no time
  balance: number | null;
  ref?: string;
}

const REREAD_DAYS = 7;

/**
 * Re-reading an image imported before (qa/ba/nhap-lai-anh.md): a row is "already stored" when a
 * stored row of the account has the same Ref, or the same amount and HH:MM within 7 days (a
 * "Hôm nay" header read on another day, a date fixed by hand), or the same amount on the same day
 * with the same balance (or no time). Wider than the normal dedupe on purpose: the same file
 * gives the same OCR misreads the user corrected by hand. A genuinely deleted twin at the same
 * HH:MM a few days apart is then not restored (entered by hand) — never counted twice.
 */
export function matchStored(stored: Transaction[], c: Candidate): boolean {
  const amount = Math.abs(c.amount);
  const hm = c.time && c.time !== '00:00:00' ? c.time.slice(0, 5) : null;
  const day = (d: string) => new Date(`${d}T00:00:00`).getTime() / 86_400_000;
  return stored.some((t) => {
    if (c.ref && t.ref === c.ref) return true;
    if (Math.abs(t.amount) !== amount) return false;
    const tDate = t.datetime.slice(0, 10);
    if (hm && t.datetime.slice(11, 16) === hm) {
      if (!c.date) return c.balance != null && t.balance === c.balance;
      if (Math.abs(day(tDate) - day(c.date)) <= REREAD_DAYS) return true;
    }
    if (c.date && tDate === c.date) return (c.balance != null && t.balance === c.balance) || !hm;
    return false;
  });
}

export async function storedMatch(db: MoneyDB, accountId: string, c: Candidate): Promise<boolean> {
  return matchStored(await db.transactions.where('accountId').equals(accountId).toArray(), c);
}

/** Parsed rows of a re-read image minus those already stored (see matchStored). */
export async function dropStored(db: MoneyDB, accountId: string, parsed: ParsedTx[]): Promise<{ keep: ParsedTx[]; dropped: number }> {
  const stored = await db.transactions.where('accountId').equals(accountId).toArray();
  const keep = parsed.filter(
    (p) =>
      !matchStored(stored, {
        amount: p.amount,
        date: p.undated ? null : p.datetime.slice(0, 10),
        time: p.datetime.slice(11, 19) || null,
        balance: p.balance,
        ref: p.ref,
      }),
  );
  return { keep, dropped: parsed.length - keep.length };
}

/** A date and time that exist (31/02, month 13 or 25:00 is an OCR misread). */
export function realDate(datetime: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(datetime);
  if (!m) return false;
  const [y, mo, d, h, mi, s] = m.slice(1).map((x) => Number(x ?? 0));
  return mo >= 1 && mo <= 12 && d >= 1 && d <= new Date(y, mo, 0).getDate() && h <= 23 && mi <= 59 && s <= 59;
}

/** Max time between the two sides of a transfer between own accounts. */
const PAIR_WINDOW_MS = 10 * 60 * 1000;

const FALLBACK_BANK = { expense: 'chuyen-khoan-di', income: 'nhan-tien' };

/** Number of differing characters between two equal-length strings (Infinity otherwise). */
function charDiff(a: string, b: string): number {
  if (a.length !== b.length) return Infinity;
  let d = 0;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) d++;
  return d;
}

/**
 * OCR may misread a digit of the time (12:39 -> 12:59). Treat as the same transaction only if
 * day + amount + resulting balance match AND the times differ by at most 2 characters AND the
 * ref codes (when both present) look alike. Otherwise e.g. pay 50k / refund 50k / pay 50k on the
 * same day (same balance twice) would wrongly collapse into one.
 */
function sameTxFuzzy(a: Transaction, b: ParsedTx): boolean {
  // Minute-precision banks (Techcombank) have no transaction code to tell two real payments apart.
  if (b.precision === 'minute') return false;
  if (a.balance == null || b.balance == null || !a.dedupeKey) return false;
  if (balanceKey({ account: a.account!, balance: a.balance, amount: a.amount, datetime: a.datetime }) !== balanceKey(b))
    return false;
  if (charDiff(a.datetime, b.datetime) > 2) return false;
  if (a.ref && b.ref && charDiff(a.ref, b.ref) > 2) return false;
  return true;
}

/**
 * Merge parsed bank transactions into the DB.
 * - exact duplicate (account + second + amount) -> skipped, or used to complete a truncated memo
 * - fuzzy duplicate (OCR misread the time) -> skipped
 * - otherwise inserted with a suggested category
 * Everything goes into `accountId`, the account the user picked. Throws (saving nothing) if
 * that account can't take screenshots or the screenshot shows another account's number.
 */
export async function importParsed(
  db: MoneyDB,
  parsed: ParsedTx[],
  accountId: string,
  /** generic: rows from the generic reader / review screen (keyed on the account, any bank). */
  /** reread: the image was imported before — drop rows already stored with the wide match first. */
  opts: { generic?: boolean; accountTail?: string | null; reread?: boolean } = {},
): Promise<ImportResult> {
  let dropped = 0;
  if (opts.reread) {
    // Wrong account picked must still be refused, even if every row would be dropped as stored.
    if (!opts.generic) await checkScreenshotAccount(db, parsed, accountId);
    ({ keep: parsed, dropped } = await dropStored(db, accountId, parsed));
  }
  // Undated items are checked (and refused) below; their placeholder date is not a misread.
  const ok = parsed.filter((p) => p.undated || realDate(p.datetime));
  const result = await importChecked(db, ok, accountId, opts);
  const today = nowLocalIso().slice(0, 10);
  result.badDates = parsed.length - ok.length;
  result.duplicates += dropped;
  result.future = [...result.added, ...result.updated].filter((t) => t.datetime.slice(0, 10) > today).length;
  return result;
}

async function importChecked(
  db: MoneyDB,
  parsed: ParsedTx[],
  accountId: string,
  opts: { generic?: boolean; accountTail?: string | null },
): Promise<ImportResult> {
  const account = await db.accounts.get(accountId);
  if (opts.generic) {
    if (!account || account.type !== 'bank') throw new Error('Chỉ nhập được vào tài khoản ngân hàng / ví.');
    const tail = opts.accountTail;
    // A masked number only shows its last digits: check them, never save them as the number.
    if (tail && tail.length >= 3 && validNumber(account.number) && !account.number!.endsWith(tail))
      throw new Error(`Nội dung này là của tài khoản …${tail}, nhưng bạn đang chọn “${account.name}” (•••${account.number!.slice(-4)}). Không có gì được lưu.`);
    if (tail && tail.length >= 3 && !validNumber(account.number)) {
      const owner = (await db.accounts.toArray()).find((a) => a.id !== accountId && a.type === 'bank' && validNumber(a.number) && a.number!.endsWith(tail));
      if (owner) throw new Error(`Số tài khoản …${tail} khớp với tài khoản “${owner.name}”. Hãy chọn tài khoản đó. Không có gì được lưu.`);
    }
    return importRows(db, parsed, accountId, false, undefined, true);
  }
  if (parsed.some((p) => p.undated)) throw new Error('Có giao dịch chưa có ngày: cần chọn ngày trước khi lưu.');
  const { learnNumber, seen } = await checkScreenshotAccount(db, parsed, accountId);
  return importRows(db, parsed, accountId, learnNumber, seen, false);
}

/**
 * The screenshot belongs to the chosen account (reader exists, one account number, not another
 * account's number). Throws otherwise; nothing is saved. Runs before anything else, a re-read too.
 */
export async function checkScreenshotAccount(
  db: MoneyDB,
  parsed: ParsedTx[],
  accountId: string,
): Promise<{ learnNumber: boolean; seen: string | undefined }> {
  const account = await db.accounts.get(accountId);
  if (!account || account.type !== 'bank' || !canReadScreenshots(account.bankId))
    throw new Error('Tài khoản này chưa hỗ trợ đọc ảnh, hãy nhập tay.');
  const numbers = new Set(parsed.map((p) => p.account));
  if (numbers.size > 1) throw new Error('Ảnh có giao dịch của nhiều tài khoản khác nhau. Không có gì được lưu.');
  const seen = [...numbers][0];
  const owner = seen
    ? (await db.accounts.toArray()).find(
        (a) => a.id !== accountId && a.type === 'bank' && validNumber(a.number) && accountNumberMatches(a.number, seen),
      )
    : undefined;
  if (seen && !accountNumberMatches(account.number, seen))
    throw new Error(
      `Ảnh này là của tài khoản •••${seen.slice(-4)}${owner ? ` (“${owner.name}”)` : ''}, nhưng bạn đang chọn “${account.name}” (•••${account.number!.slice(-4)}). ${owner ? `Hãy chọn “${owner.name}”. ` : ''}Không có gì được lưu.`,
    );
  if (owner)
    throw new Error(
      `Số tài khoản •••${seen!.slice(-4)} đã thuộc tài khoản “${owner.name}”. Hãy chọn tài khoản đó (hoặc gộp hai tài khoản trong Cài đặt). Không có gì được lưu.`,
    );
  const learnNumber = !!seen && (!validNumber(account.number) || account.number!.length < seen.length);
  return { learnNumber, seen };
}

async function importRows(
  db: MoneyDB,
  parsed: ParsedTx[],
  accountId: string,
  learnNumber: boolean,
  seen: string | undefined,
  /** Rows confirmed one by one in the review screen: two equal rows of one batch are two payments. */
  generic: boolean,
): Promise<ImportResult> {
  const result: ImportResult = { added: [], updated: [], duplicates: 0, paired: 0 };
  const rules = await db.rules.toArray();
  const cats = await db.categories.toArray();
  const kinds = new Map(cats.map((c) => [c.id, c.kind]));
  const kindOf = (id: string) => kinds.get(id);
  const hidden = new Set(cats.filter((c) => c.hidden).map((c) => c.id));
  // A hidden category is never suggested. A rule pointing to it still wins its match (so a
  // weaker built-in rule, e.g. "nop tien" → transfer, cannot take over); the fallback is used instead.
  const suggest = (p: ParsedTx) => {
    const c = suggestCategory(p, rules, FALLBACK_BANK, kindOf);
    return hidden.has(c) ? (p.amount < 0 ? FALLBACK_BANK.expense : FALLBACK_BANK.income) : c;
  };
  // Rows inserted/matched by this batch: a fuzzy match must not pair two cards of one batch.
  const touched = new Set<number>();
  /** Name for an auto-assigned loan: the one you used before for this counterparty, else the bank name. */
  const personFor = async (counterparty: string): Promise<string | undefined> => {
    if (!counterparty) return undefined;
    const prev = await db.transactions
      .where('categoryId')
      .equals(LOAN_CATEGORY)
      .filter((t) => t.counterparty === counterparty && !!t.person)
      .sortBy('datetime');
    return prev.length ? prev[prev.length - 1].person : counterparty;
  };
  await db.transaction('rw', db.transactions, db.accounts, async () => {
    // First screenshot of this account: remember its full number to catch wrong picks later.
    if (learnNumber) await db.accounts.update(accountId, { number: seen });
    for (const p of parsed) {
      const key = dedupeKey(p);
      let existing = generic
        ? await db.transactions.where('dedupeKey').equals(key).filter((t) => !touched.has(t.id!)).first()
        : await db.transactions.where('dedupeKey').equals(key).first();
      // Same payment read once with seconds and once without (BIDV card header cut off), or once
      // without a balance (Techcombank): the keys differ, the minute-level facts do not.
      let viaMinute = false;
      if (!existing) {
        existing = await findSameMinute(db, accountId, p, touched);
        viaMinute = !!existing;
      }
      if (!existing) {
        const sameDay = await db.transactions
          .where('[source+datetime]')
          .between(['bank', p.datetime.slice(0, 10)], ['bank', p.datetime.slice(0, 10) + '￿'])
          .toArray();
        existing = sameDay.find((t) => !touched.has(t.id!) && sameTxFuzzy(t, p));
      }
      if (existing) {
        touched.add(existing.id!);
        const patch: Partial<Transaction> = {};
        // Seen with a real date: a date we had guessed is now confirmed.
        if (existing.dateGuessed && !p.dateGuessed) patch.dateGuessed = false;
        if (viaMinute) {
          if (p.precision !== 'minute') {
            patch.datetime = p.datetime; // now we know the seconds
            patch.dedupeKey = key;
          } else if (existing.balance == null && p.balance != null) {
            patch.dedupeKey = key; // key gains the balance
          } else if (existing.datetime.endsWith('T00:00:00') && !p.datetime.endsWith('T00:00:00')) {
            patch.datetime = p.datetime; // first read had no time
            patch.dedupeKey = key;
          }
        }
        // Fill in data a previous (cut-off) screenshot did not have.
        if (p.memo.length > existing.memo.length && (existing.partial || p.memo.startsWith(existing.memo.slice(0, 10)))) {
          patch.memo = p.memo;
          patch.ref = p.ref || existing.ref;
          if (p.counterparty) patch.counterparty = p.counterparty;
          patch.partial = p.maybeTruncated;
          // The full memo may reveal the real category (e.g. "RUT TIEN ATM").
          // A paired transfer stays paired: re-suggesting would turn one side into fake spending.
          // A row in a category the user hid keeps it ("Ẩn (giữ giao dịch cũ)").
          if (!existing.categoryManual && existing.categoryId !== INTERNAL_CATEGORY && !hidden.has(existing.categoryId ?? '')) {
            const cat = suggest(p);
            if (cat !== existing.categoryId) patch.categoryId = cat;
            if (cat === LOAN_CATEGORY && !existing.person) patch.person = await personFor(p.counterparty);
          }
        } else if (existing.partial && !p.maybeTruncated) {
          patch.partial = false;
        }
        if (existing.balance == null && p.balance != null) patch.balance = p.balance;
        if (Object.keys(patch).length) {
          patch.updatedAt = Date.now();
          await db.transactions.update(existing.id!, patch);
          result.updated = result.updated.filter((u) => u.id !== existing!.id);
          result.updated.push({ ...existing, ...patch });
        } else {
          result.duplicates++;
        }
        continue;
      }
      // Saved earlier with a guessed date; this screenshot shows the real one: correct it, don't add a copy.
      if (!p.dateGuessed && p.balance != null) {
        const at = new Date(p.datetime.slice(0, 10)).getTime();
        const daysOff = (t: Transaction) => Math.abs(new Date(t.datetime.slice(0, 10)).getTime() - at) / 86_400_000;
        // Only a guess close to the real date: further away it is more likely a different payment.
        const guessed = (
          await db.transactions
            .where('accountId')
            .equals(accountId)
            .filter(
              (t) =>
                !!t.dateGuessed && !touched.has(t.id!) && t.amount === p.amount && t.balance === p.balance &&
                t.datetime.slice(11, 16) === p.datetime.slice(11, 16) && daysOff(t) <= GUESS_CORRECTION_DAYS,
            )
            .toArray()
        ).sort((a, b) => daysOff(a) - daysOff(b))[0];
        if (guessed) {
          const patch: Partial<Transaction> = { datetime: p.datetime, dedupeKey: key, dateGuessed: false, updatedAt: Date.now() };
          await db.transactions.update(guessed.id!, patch);
          touched.add(guessed.id!);
          result.updated.push({ ...guessed, ...patch });
          continue;
        }
      }
      // The same payment may already be here, entered by hand: complete that row instead of adding a copy.
      const handEntered = await findHandEntered(db, accountId, p, touched);
      if (handEntered) {
        const patch: Partial<Transaction> = {
          source: 'bank',
          datetime: p.datetime,
          memo: p.memo,
          account: p.account,
          balance: p.balance,
          ref: p.ref,
          counterparty: p.counterparty,
          dedupeKey: key,
          partial: p.maybeTruncated,
          updatedAt: Date.now(),
        };
        await db.transactions.update(handEntered.id!, patch);
        touched.add(handEntered.id!);
        result.updated.push({ ...handEntered, ...patch });
        continue;
      }
      const now = Date.now();
      const tx: Transaction = {
        source: 'bank',
        accountId,
        amount: p.amount,
        datetime: p.datetime,
        memo: p.memo,
        account: p.account,
        balance: p.balance,
        ref: p.ref,
        counterparty: p.counterparty,
        dedupeKey: key,
        partial: p.maybeTruncated,
        ...(p.dateGuessed ? { dateGuessed: true } : {}),
        categoryId: suggest(p),
        createdAt: now,
        updatedAt: now,
      };
      if (tx.categoryId === LOAN_CATEGORY) tx.person = await personFor(p.counterparty);
      tx.id = await db.transactions.add(tx);
      touched.add(tx.id);
      result.added.push(tx);
    }
    result.paired = await pairInternalTransfers(db, result.added, kindOf);
  });
  return result;
}

/**
 * Money out of one own account + the same amount into another own account within
 * PAIR_WINDOW_MS = a transfer between your accounts, not income/spending. Mark both.
 * Never touches hand-picked categories or other transfer categories (ATM, loans...).
 */
async function pairInternalTransfers(
  db: MoneyDB,
  added: Transaction[],
  kindOf: (id: string) => string | undefined,
): Promise<number> {
  // Only screenshot rows (dedupeKey) are paired: a hand-entered row is the user's own call.
  const pairable = (t: Transaction) =>
    !!t.dedupeKey &&
    t.source === 'bank' && !t.categoryManual && (!t.categoryId || kindOf(t.categoryId) !== 'transfer');
  const shift = (dt: string, ms: number) => nowLocalIso(new Date(new Date(dt).getTime() + ms));
  let paired = 0;
  for (const t of added) {
    const self = await db.transactions.get(t.id!);
    if (!self || !pairable(self)) continue;
    const candidates = await db.transactions
      .where('datetime')
      .between(shift(t.datetime, -PAIR_WINDOW_MS), shift(t.datetime, PAIR_WINDOW_MS), true, true)
      .filter((o) => o.amount === -t.amount && o.accountId !== t.accountId && pairable(o))
      .toArray();
    if (!candidates.length) continue;
    const gap = (o: Transaction) => Math.abs(new Date(o.datetime).getTime() - new Date(t.datetime).getTime());
    const other = candidates.sort((a, b) => gap(a) - gap(b))[0];
    const now = Date.now();
    await db.transactions.update(t.id!, { categoryId: INTERNAL_CATEGORY, transferPeer: other.id, updatedAt: now });
    await db.transactions.update(other.id!, { categoryId: INTERNAL_CATEGORY, transferPeer: t.id, updatedAt: now });
    t.categoryId = INTERNAL_CATEGORY;
    paired++;
  }
  return paired;
}

/** Max time between a hand-entered row and the screenshot row of the same payment. */
const HAND_ENTERED_WINDOW_MS = 24 * 60 * 60 * 1000;

/** A hand-entered row (no dedupeKey) in the same account, same amount, closest in time within a day. */
async function findHandEntered(db: MoneyDB, accountId: string, p: ParsedTx, touched: Set<number>): Promise<Transaction | undefined> {
  const at = new Date(p.datetime).getTime();
  const gap = (t: Transaction) => Math.abs(new Date(t.datetime).getTime() - at);
  const candidates = await db.transactions
    .where('accountId')
    .equals(accountId)
    .filter((t) => !t.dedupeKey && t.amount === p.amount && !touched.has(t.id!) && gap(t) <= HAND_ENTERED_WINDOW_MS)
    .toArray();
  return candidates.sort((a, b) => gap(a) - gap(b))[0];
}

/** How far (days) a guessed date may be from the real one for a screenshot to correct it. */
const GUESS_CORRECTION_DAYS = 7;

/** A stored row of the same payment at minute level, when one of the two reads has no seconds. */
async function findSameMinute(db: MoneyDB, accountId: string, p: ParsedTx, touched: Set<number>): Promise<Transaction | undefined> {
  const minute = p.datetime.slice(0, 16);
  return db.transactions
    .where('accountId')
    .equals(accountId)
    .filter((t) => {
      if (!t.dedupeKey || touched.has(t.id!) || t.amount !== p.amount) return false;
      // A row read without time (saved at 00:00) matches the same day when both balances agree.
      const noTime = t.datetime.endsWith('T00:00:00') || p.datetime.endsWith('T00:00:00');
      if (noTime && t.datetime.slice(0, 10) === p.datetime.slice(0, 10) && t.balance != null && t.balance === p.balance) return true;
      if (t.datetime.slice(0, 16) !== minute) return false;
      const storedMinute = t.dedupeKey.split('|').length > 3;
      if (!storedMinute && p.precision !== 'minute') return false; // both have seconds and they differ
      return t.balance == null || p.balance == null || t.balance === p.balance;
    })
    .first();
}
