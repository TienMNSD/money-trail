import type { Account, Transaction } from './types';
import type { MoneyDB } from './db';
import { rekey } from './vcbParser';
import { unpairedPatch } from './manual';
import { INTERNAL_CATEGORY } from './categories';

/** The cash wallet is an account like the bank ones. */
export const CASH_ACCOUNT = 'cash';

export function bankAccountId(number: string): string {
  return `vcb-${number}`;
}

/** Account ids for user-created accounts. Legacy VCB accounts keep `vcb-<number>`. */
function newAccountId(): string {
  return `acc-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export async function createAccount(
  db: MoneyDB,
  a: { bankId: string; name: string; initialBalance: number; purpose?: string; number?: string },
): Promise<Account> {
  const order = (await db.accounts.toArray()).reduce((m, x) => Math.max(m, x.order), 0) + 1;
  if (!a.name.trim()) throw new Error('Nhập tên tài khoản.');
  const owner = await numberOwner(db, a.number?.replace(/\D/g, ''));
  if (owner) throw new Error(numberTakenMessage(owner));
  const account: Account = {
    id: newAccountId(),
    type: 'bank',
    bankId: a.bankId,
    name: a.name.trim(),
    initialBalance: a.initialBalance,
    purpose: a.purpose?.trim() || undefined,
    number: validNumber(a.number?.replace(/\D/g, '')) ? a.number!.replace(/\D/g, '') : undefined,
    order,
  };
  await db.accounts.add(account);
  return account;
}

/**
 * Another account that already has this number (or the same last digits: a saved number may be
 * just the tail). One number belongs to one account.
 */
export async function numberOwner(db: MoneyDB, number: string | undefined, exceptId?: string): Promise<Account | undefined> {
  if (!validNumber(number)) return undefined;
  return (await db.accounts.toArray()).find(
    (a) => a.id !== exceptId && validNumber(a.number) && (a.number!.endsWith(number!) || number!.endsWith(a.number!)),
  );
}

export function numberTakenMessage(owner: Account): string {
  return `Số tài khoản này đã thuộc tài khoản “${owner.name}”. Mỗi số chỉ thuộc một tài khoản.`;
}

/** Has rows read from screenshots (their duplicate check depends on the account number). */
export async function hasScreenshotRows(db: MoneyDB, accountId: string): Promise<boolean> {
  return !!(await db.transactions.where('accountId').equals(accountId).filter((t) => !!t.dedupeKey).first());
}

/** Built-in purposes to pick from; the user can also type their own (just for that account). */
export const PURPOSES = ['Chi tiêu', 'Nhận lương', 'Tiết kiệm'];

/** An account's purposes, stored in `purpose` as "A, B" (older data: one value). */
export function parsePurposes(purpose: string | undefined): string[] {
  const out: string[] = [];
  for (const p of (purpose ?? '').split(',').map((x) => x.trim()).filter(Boolean))
    if (!out.some((o) => o.toLowerCase() === p.toLowerCase())) out.push(p);
  return out;
}

/** Purposes back to the stored text: trimmed, typed commas split, duplicates (any case) dropped. */
export function joinPurposes(list: string[]): string | undefined {
  const out = parsePurposes(list.join(','));
  return out.length ? out.join(', ') : undefined;
}

/** Only empty accounts can be deleted (history is never thrown away); hide the others instead. */
export async function deleteAccount(db: MoneyDB, id: string): Promise<void> {
  if (id === CASH_ACCOUNT) throw new Error('Không xoá được ví tiền mặt.');
  await db.transaction('rw', db.transactions, db.accounts, db.recurring, async () => {
    if (await db.transactions.where('accountId').equals(id).count())
      throw new Error('Tài khoản đã có giao dịch, chỉ có thể ẩn.');
    if (await db.recurring.where('accountId').equals(id).count())
      throw new Error('Tài khoản đang có khoản cố định. Xoá hoặc chuyển khoản cố định trước.');
    await db.accounts.delete(id);
  });
}

/** Account numbers shorter than 4 digits are too weak to tell accounts apart: treated as unset. */
export function validNumber(n: string | undefined): boolean {
  return !!n && n.length >= 4;
}

/** Does the number in a screenshot belong to this account? Saved value may be just the last digits. */
export function accountNumberMatches(saved: string | undefined, seen: string): boolean {
  if (!validNumber(saved)) return true;
  saved = saved!;
  return saved.length < seen.length ? seen.endsWith(saved) : saved === seen;
}

export function cashAccount(initialBalance = 0): Account {
  return { id: CASH_ACCOUNT, name: 'Tiền mặt', type: 'cash', initialBalance, order: 0 };
}

/** Accounts derived from pre-v4 data (one per VCB account number seen). */
export function newBankAccount(number: string, order: number): Account {
  return { id: bankAccountId(number), name: `VCB •••${number.slice(-4)}`, type: 'bank', bankId: 'vcb', number, initialBalance: 0, order };
}

export function accountIdOf(t: Pick<Transaction, 'source' | 'account'>): string {
  return t.source === 'cash' || !t.account ? CASH_ACCOUNT : bankAccountId(t.account);
}

/**
 * For data from before accounts existed (DB v3 / backup v3): build the account list from the
 * transactions and tag each transaction with its accountId. Mutates and returns `transactions`.
 */
export function deriveAccounts(transactions: Transaction[], cashInitial: number): { accounts: Account[]; transactions: Transaction[] } {
  const accounts = new Map<string, Account>([[CASH_ACCOUNT, cashAccount(cashInitial)]]);
  for (const t of transactions) {
    t.accountId = accountIdOf(t);
    if (!accounts.has(t.accountId)) accounts.set(t.accountId, newBankAccount(t.account!, accounts.size));
  }
  return { accounts: [...accounts.values()], transactions };
}

/**
 * Merge a bank account into another (e.g. one created because OCR misread a digit of the
 * account number): move its transactions, drop ones that already exist in the target, delete it.
 */
export async function mergeAccounts(db: MoneyDB, fromId: string, toId: string): Promise<void> {
  await db.transaction('rw', db.transactions, db.accounts, db.recurring, async () => {
    const to = await db.accounts.get(toId);
    const from = await db.accounts.get(fromId);
    if (!to || !from || to.type !== 'bank' || fromId === toId || fromId === CASH_ACCOUNT) throw new Error('Không gộp được hai tài khoản này.');
    // A target the user created without a number takes the merged account's number.
    const number = to.number ?? from.number;
    if (!to.number && number) await db.accounts.update(toId, { number });
    // The opening balance of the merged account is money too.
    await db.accounts.update(toId, { initialBalance: (to.initialBalance ?? 0) + (from.initialBalance ?? 0) });
    // The row being dropped as a duplicate may carry the user's own edits: keep them on the survivor.
    // A transfer link must always join two "Chuyển giữa tài khoản" rows pointing at each other.
    const linkedPeer = async (t: Transaction) => {
      if (t.transferPeer == null) return undefined;
      const p = await db.transactions.get(t.transferPeer);
      return p && p.transferPeer === t.id ? p : undefined;
    };
    const dropDuplicate = async (t: Transaction, dup: Transaction) => {
      const keep: Partial<Transaction> = {};
      let dupPeer = await linkedPeer(dup);
      if (t.categoryManual && !dup.categoryManual) {
        Object.assign(keep, { categoryId: t.categoryId, categoryManual: true });
        // The user's own category wins over a pairing: the survivor is no longer a transfer.
        if (dupPeer && t.categoryId !== INTERNAL_CATEGORY) {
          await db.transactions.update(dupPeer.id!, unpairedPatch(dupPeer));
          keep.transferPeer = undefined;
          dupPeer = undefined;
        }
      }
      if (t.note && !dup.note) keep.note = t.note;
      if (t.person && !dup.person) keep.person = t.person;
      const tPeer = await linkedPeer(t);
      if (tPeer) {
        const dupCategory = 'categoryId' in keep ? keep.categoryId : dup.categoryId;
        const dupManual = keep.categoryManual ?? dup.categoryManual;
        if (!dupPeer && (dupCategory === INTERNAL_CATEGORY || !dupManual)) {
          // The survivor takes the dropped row's place in the transfer.
          Object.assign(keep, { transferPeer: tPeer.id, categoryId: INTERNAL_CATEGORY });
          await db.transactions.update(tPeer.id!, { transferPeer: dup.id });
        } else {
          // Survivor already paired elsewhere or set by hand: the other side is ordinary money again.
          await db.transactions.update(tPeer.id!, unpairedPatch(tPeer));
        }
      }
      if (Object.keys(keep).length) await db.transactions.update(dup.id!, { ...keep, updatedAt: Date.now() });
      await db.transactions.delete(t.id!);
    };
    for (const t of await db.transactions.where('accountId').equals(fromId).toArray()) {
      // Generic-reader rows are keyed on the account itself: move the key with them.
      if (t.dedupeKey?.startsWith('acc:')) {
        const key = rekey(t.dedupeKey, { account: `acc:${toId}` });
        const dup = await db.transactions.where('dedupeKey').equals(key).filter((o) => o.id !== t.id).first();
        if (dup) await dropDuplicate(t, dup);
        else await db.transactions.update(t.id!, { accountId: toId, account: `acc:${toId}`, dedupeKey: key, updatedAt: Date.now() });
        continue;
      }
      if (!t.dedupeKey || !number) {
        // Hand-entered row: nothing to de-duplicate, just move it.
        await db.transactions.update(t.id!, { accountId: toId, updatedAt: Date.now() });
        continue;
      }
      const key = rekey(t.dedupeKey, { account: number });
      const dup = await db.transactions.where('dedupeKey').equals(key).filter((o) => o.id !== t.id).first();
      if (dup) await dropDuplicate(t, dup);
      else await db.transactions.update(t.id!, { accountId: toId, account: number, dedupeKey: key, updatedAt: Date.now() });
    }
    await db.recurring.where('accountId').equals(fromId).modify({ accountId: toId });
    await db.accounts.delete(fromId);
  });
}
