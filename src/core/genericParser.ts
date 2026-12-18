/**
 * Generic reader for banks / e-wallets without a dedicated parser, and for pasted text (SMS,
 * notifications). No real samples exist for those banks, so it works from general rules and its
 * result ALWAYS goes through the review screen before saving (qa/ba/doc-chung-va-dan-chu.md).
 *
 *  - Dates/times are masked first so their digits are never read as money.
 *  - Each number is classified: balance (right after "SD"/"Số dư"), strong amount (after "GD",
 *    "Số tiền", "PS"), weak amount (signed "+/-/(+)" or followed by VND/đ). If the text has any
 *    strong amount, only strong ones count (numbers inside memos are then ignored).
 *  - One transaction per amount. Memo is after the amount (SMS, VCB/BIDV/TCB style) unless the
 *    layout puts free text right above a bare amount line (app history lists).
 */
import type { ParsedTx } from './vcbParser';

export interface GenericRow {
  /** Always positive; the sign is `direction`. */
  amount: number;
  /** null = could not tell: the user must choose in the review screen. */
  direction: 'in' | 'out' | null;
  date: string | null; // YYYY-MM-DD
  time: string | null; // HH:MM:SS
  balance: number | null;
  memo: string;
  /** Visible trailing digits of the account number (SMS often masks it: 012xxx789 -> 789). */
  accountTail: string | null;
  /** Stable id for the review list (React key); not stored. */
  id?: string;
  /** Date from a "Hôm nay/Hôm qua" header: a later row with the real date corrects it. */
  dateGuessed?: boolean;
}

const pad = (n: string | number) => String(n).padStart(2, '0');
const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

const DATE_RES: { re: RegExp; get: (m: RegExpExecArray, now: Date) => string | null }[] = [
  { re: /\b(\d{1,2})\s*Thg\s*(\d{1,2})\s*,?\s*(\d{4})\b/gi, get: (m) => ok(m[3], m[2], m[1]) },
  { re: /\b(\d{1,2})[/-](\d{1,2})[/-](\d{4})\b/g, get: (m) => ok(m[3], m[2], m[1]) },
  { re: /\b(\d{1,2})\/(\d{1,2})\/(\d{2})\b/g, get: (m) => ok(`20${m[3]}`, m[2], m[1]) },
  {
    re: /\b(\d{1,2})\/(\d{1,2})\b(?![/\d])/g,
    get: (m, now) => {
      // No year: this year, or last year if that would be in the future.
      const y = now.getFullYear();
      const d = ok(String(y), m[2], m[1]);
      return d && d > ymd(now) ? ok(String(y - 1), m[2], m[1]) : d;
    },
  },
];
const TIME_RE = /\b(\d{1,2}):(\d{2})(?::(\d{2}))?\b/g;
/** "Hôm nay - 12:53" / "Hôm qua" list header (OCR: "H6m nay", "Hém qua"); only at the start of a line. */
const RELATIVE_DAY = /^H\S{1,2}m\s*(nay|qua)\b(?=\s*(?:[-•·,:]?\s*\d{1,2}:\d{2}|$))/i;

function ok(y: string, mo: string, d: string): string | null {
  const M = Number(mo), D = Number(d);
  return M >= 1 && M <= 12 && D >= 1 && D <= 31 ? `${y}-${pad(M)}-${pad(D)}` : null;
}

// Not followed by a digit or a letter, except a currency glued to the number ("1,234,567VND").
const NUM_RE = /(\d{1,3}(?:[.,]\d{3})+|\d+)(?:[.,]\d{2})?(?!\d)(?!(?!VN[DĐ]|đ)\p{L})/giu;
const BALANCE_LABEL = /(?:\bSDC?|S\S{0,2}\s*d\S{0,2}(?:\s*c\S{0,2}i|\s*kh\S*\s*d\S*ng)?)\s*:?\s*$/i;
const AMOUNT_LABEL = /(?:\bGD|\bPS|S\S{0,2}\s*ti\S{0,3}n(?:\s*GD)?)\s*:?\s*(?:\(\s*)?[+\-−–]?\s*(?:\)\s*)?$/i;
const SIGN_BEFORE = /(?:^|[\s:|(])(\(\s*[+\-−–]\s*\)|[+\-−–])\s*$/;
const CURRENCY_AFTER = /^\s*(?:VN[DĐ]|đ)(?![\p{L}])/iu;
const ACCOUNT = /\b(?:TK|T\S{0,2}i\s*kho\S{0,3}n)\s*(?:thanh\s*to\S{0,3}n\s*)?:?\s*([\dxX*•.](?:[\dxX*•.]| (?=[\dxX*•]))*)/i;
const MEMO_LABEL = /(?:\|\s*|\b)(?:ND|N\S{0,3}i\s*dung(?:\s*giao\s*d\S{0,2}ch)?)\s*:\s*/i;
const STOP_LABEL = /^(?:M\S{0,2}\s*giao\s*d\S{0,2}ch|Ref\b|Ma\s*tham\s*chieu\s*:)/i;
const TIME_AT_END = /(?:^|\s)(\d{1,2}):(\d{2})(?::(\d{2}))?\s*$/;
// Whole words on folded text. "ca nhan" (cá nhân) is not "nhận"; "nhanh" never matches.
const IN_WORDS = /\b(?:ghi co|nhan|tien vao|hoan tien)\b/;
const OUT_WORDS = /\b(?:ghi no|chuyen di|thanh toan|tien ra)\b/;

const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toLowerCase();
const toInt = (s: string) => Number(s.replace(/[.,]/g, ''));

interface Line {
  raw: string;
  masked: string; // dates and times replaced by spaces
  /** rel: from a "Hôm nay/Hôm qua" header, a guess (the screenshot may be older than today). */
  dates: { at: number; date: string; rel?: boolean }[];
  times: { at: number; time: string }[];
  amounts: { at: number; end: number; value: number; strong: boolean; sign: 'in' | 'out' | null }[];
  balances: { at: number; value: number }[];
}

function scanLine(raw: string, now: Date): Line {
  let masked = raw;
  const dates: Line['dates'] = [];
  const times: Line['times'] = [];
  const blank = (at: number, len: number) => (masked = masked.slice(0, at) + ' '.repeat(len) + masked.slice(at + len));
  for (const { re, get } of DATE_RES) {
    re.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = re.exec(masked))) {
      const d = get(m, now);
      if (d) {
        dates.push({ at: m.index, date: d });
        blank(m.index, m[0].length);
      }
    }
  }
  const rel = raw.match(RELATIVE_DAY);
  if (rel) {
    const d = new Date(now);
    if (fold(rel[1]) === 'qua') d.setDate(d.getDate() - 1);
    dates.push({ at: 0, date: ymd(d), rel: true });
  }
  TIME_RE.lastIndex = 0;
  let t: RegExpExecArray | null;
  while ((t = TIME_RE.exec(masked))) {
    if (Number(t[1]) <= 23 && Number(t[2]) <= 59) {
      times.push({ at: t.index, time: `${pad(t[1])}:${t[2]}:${t[3] ?? '00'}` });
      blank(t.index, t[0].length);
    }
  }
  const amounts: Line['amounts'] = [];
  const balances: Line['balances'] = [];
  NUM_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = NUM_RE.exec(masked))) {
    const int = m[1];
    if (!/[.,]/.test(int) && int.length >= 9) continue; // account numbers, references
    const value = toInt(int);
    const before = masked.slice(Math.max(0, m.index - 30), m.index);
    if (BALANCE_LABEL.test(before)) {
      balances.push({ at: m.index, value });
      continue;
    }
    const s = before.match(SIGN_BEFORE);
    const sign = s ? (/[+]/.test(s[1]) ? 'in' : 'out') : null;
    const strong = AMOUNT_LABEL.test(before);
    const weak = !!s || CURRENCY_AFTER.test(masked.slice(m.index + m[0].length));
    if ((strong || weak) && value >= 100) amounts.push({ at: m.index, end: m.index + m[0].length, value, strong, sign });
  }
  return { raw, masked, dates, times, amounts, balances };
}

/** Free text: has letters, no amount/balance/date/time, not an account line. */
const isFree = (l: Line) =>
  /\p{L}{2}/u.test(l.masked) && !l.amounts.length && !l.balances.length && !l.dates.length && !l.times.length && !ACCOUNT.test(l.raw);

export function parseGenericText(text: string, now: Date = new Date()): GenericRow[] {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => scanLine(l, now));
  const anyStrong = lines.some((l) => l.amounts.some((a) => a.strong));
  for (const l of lines) l.amounts = l.amounts.filter((a) => (anyStrong ? a.strong : true));
  const spots = lines.flatMap((l, li) => l.amounts.map((a) => ({ li, a })));
  if (!spots.length) return [];

  // Layout: a bare amount line (only money on it) right under free text = memo above the amount.
  const bare = (l: Line, a: Line['amounts'][number]) => !/\p{L}{2}/u.test(l.masked.slice(0, a.at) + l.masked.slice(a.end).replace(CURRENCY_AFTER, ''));
  const above = (li: number) => {
    let i = li - 1;
    while (i >= 0 && !isFree(lines[i]) && lines[i].dates.length + lines[i].times.length > 0 && !/\p{L}{2}/u.test(lines[i].masked)) i--;
    return i;
  };
  const memoBefore = bare(lines[spots[0].li], spots[0].a) && above(spots[0].li) >= 0 && isFree(lines[above(spots[0].li)]);

  return spots.map(({ li, a }, k) => {
    const l = lines[li];
    const prevLi = k > 0 ? spots[k - 1].li : -1;
    const nextLi = k + 1 < spots.length ? spots[k + 1].li : lines.length;
    const sameLineNext = k + 1 < spots.length && spots[k + 1].li === li ? spots[k + 1].a.at : l.raw.length;
    const tail = l.raw.slice(a.end, sameLineNext);

    // Balance: after the amount on its line, else the first one on the following lines of this record.
    let balance: number | null = l.balances.find((b) => b.at > a.at && b.at < sameLineNext)?.value ?? null;
    let afterLi = li + 1;
    for (let i = li + 1; balance == null && i < nextLi; i++) {
      if (lines[i].balances.length) {
        balance = lines[i].balances[0].value;
        afterLi = i + 1;
      }
    }

    // Memo
    let memo = '';
    let memoTime: string | null = null;
    const memoLines: string[] = [];
    const label = tail.match(MEMO_LABEL);
    if (label) memoLines.push(tail.slice(label.index! + label[0].length).split('|')[0]);
    else {
      const paren = tail.match(/\(([^()]*\p{L}[^()]*)\)/u);
      if (paren && !memoBefore) memoLines.push(paren[1]);
    }
    if (memoBefore) {
      for (let i = li - 1; i > prevLi; i--) {
        if (isFree(lines[i])) memoLines.unshift(lines[i].raw);
        else if (lines[i].balances.length || lines[i].amounts.length) break;
        else if (lines[i].dates.length && !lines[i].times.length) break;
      }
    } else if (!memoLines.length || label) {
      for (let i = Math.max(afterLi, li + 1); i < nextLi; i++) {
        const raw = lines[i].raw;
        if (STOP_LABEL.test(raw) || RELATIVE_DAY.test(raw)) break; // "Hôm qua - 08:10" starts the next card
        const lab = raw.match(MEMO_LABEL);
        const t = raw.match(TIME_AT_END);
        if (lab) {
          memoLines.push(raw.slice(lab.index! + lab[0].length));
          continue;
        }
        if (t && t.index! > 0) {
          memoLines.push(raw.slice(0, t.index));
          memoTime = `${pad(t[1])}:${t[2]}:${t[3] ?? '00'}`;
          break;
        }
        if (!isFree(lines[i])) break;
        memoLines.push(raw);
      }
    }
    memo = memoLines.join(' ').replace(/\s+/g, ' ').trim();

    // Time / date: on the amount line, else in the memo (time at its end), else nearest above.
    let time = l.times[0]?.time ?? memoTime;
    let dateE: Line['dates'][number] | undefined = l.dates[0];
    // "... -40,000 VND lúc" / "15-12-2026 12:53:41. Số dư ..." (VCB style): the line right after the
    // amount STARTS with this record's own date and time. Only when nothing above in this record
    // gives a real date: a later date line may be a memo, an effective date or the next record.
    const continuation = (i: number) => !!lines[i] && lines[i].dates[0]?.at === 0 && !lines[i].dates[0].rel && lines[i].times.length > 0;
    // (the previous record's own continuation line is not "above" this one)
    const from = prevLi >= 0 && continuation(prevLi + 1) ? prevLi + 2 : prevLi + 1;
    const realAbove = lines.slice(from, li).some((x) => x.dates.some((d) => !d.rel));
    const next = lines[li + 1];
    if (!dateE && !memoBefore && !realAbove && li + 1 < nextLi && continuation(li + 1)) {
      dateE = next.dates[0];
      if (!l.times.length) time = next.times[0].time;
    }
    if (memoBefore && !time) {
      // Memo above the amount: this record's time is below it (until the next record's memo) ...
      for (let i = li + 1; i < nextLi && !time; i++) {
        if (isFree(lines[i])) break;
        time = lines[i].times[0]?.time ?? null;
      }
    }
    for (let i = li - 1; i > prevLi && (!time || !dateE); i--) {
      time ??= lines[i].times[0]?.time ?? null;
      dateE ??= lines[i].dates[0];
      // ... or between its memo and the amount, never above its own memo (that is the previous record).
      if (memoBefore && isFree(lines[i])) {
        for (let j = i - 1; j > prevLi && !dateE; j--) dateE = lines[j].dates[0];
        break;
      }
    }
    // Date group header further up (lists show the day once for many rows).
    for (let i = prevLi; !dateE && i >= 0; i--) dateE = lines[i].dates[0];
    const date = dateE?.date ?? null;

    // Account (often masked)
    let accountTail: string | null = null;
    for (let i = li; i > prevLi && !accountTail; i--) {
      const acc = lines[i].raw.match(ACCOUNT);
      if (acc && acc[1].replace(/\s/g, '').length >= 4) accountTail = acc[1].replace(/\s/g, '').match(/(\d+)$/)?.[1] ?? null;
    }

    // Direction: sign first, else direction words (only if they agree)
    let direction = a.sign;
    if (!direction) {
      const words = fold([l.raw, memo].join(' ')).replace(/\bca nhan\b/g, ' ');
      const isIn = IN_WORDS.test(words);
      const isOut = OUT_WORDS.test(words);
      direction = isIn !== isOut ? (isIn ? 'in' : 'out') : null;
    }
    return { amount: a.value, direction, date, time, balance, memo, accountTail, ...(dateE?.rel ? { dateGuessed: true } : {}) };
  });
}

/**
 * Fill unknown directions from the balance just before the row (nearest earlier row of this batch
 * or stored transaction of the account): balance before ± amount = row balance.
 */
export function inferDirections(rows: GenericRow[], stored: { balance?: number | null; datetime: string }[]): GenericRow[] {
  const at = (r: GenericRow) => (r.date ? `${r.date}T${r.time ?? '00:00:00'}` : null);
  const points = [
    ...rows.map((r) => ({ when: at(r), balance: r.balance })),
    ...stored.map((s) => ({ when: s.datetime, balance: s.balance ?? null })),
  ].filter((p): p is { when: string; balance: number } => p.when != null && p.balance != null);
  return rows.map((r) => {
    const when = at(r);
    if (r.direction || r.balance == null || !when) return r;
    const prev = points.filter((p) => p.when < when).sort((a, b) => b.when.localeCompare(a.when))[0];
    if (!prev) return r;
    if (prev.balance + r.amount === r.balance) return { ...r, direction: 'in' };
    if (prev.balance - r.amount === r.balance) return { ...r, direction: 'out' };
    return r;
  });
}

/** What the user still has to fill in on a review row before it can be saved. */
export function rowProblems(r: GenericRow): string[] {
  const out: string[] = [];
  if (!r.direction) out.push('Chọn Vào hoặc Ra');
  if (!(r.amount > 0)) out.push('Nhập số tiền');
  if (!r.date) out.push('Chọn ngày');
  return out;
}

/** true for rows whose balance does not follow from the previous (older) row: possible misread / fake SMS. */
export function chainWarnings(rows: GenericRow[]): boolean[] {
  const order = rows
    .map((r, i) => ({ r, i, key: `${r.date ?? ''}T${r.time ?? ''}` }))
    .sort((a, b) => a.key.localeCompare(b.key));
  const warn = rows.map(() => false);
  for (let k = 1; k < order.length; k++) {
    const prev = order[k - 1].r, cur = order[k].r;
    if (prev.balance == null || cur.balance == null || !cur.direction) continue;
    const signed = cur.direction === 'in' ? cur.amount : -cur.amount;
    if (prev.balance + signed !== cur.balance) warn[order[k].i] = true;
  }
  return warn;
}

/** Reviewed rows -> ParsedTx for importParsed(..., { generic: true }). Keys on the chosen account. */
export function rowsToParsed(rows: GenericRow[], accountId: string, now: Date = new Date()): ParsedTx[] {
  const today = ymd(now);
  return rows.map((r, i) => {
    if (!r.direction) throw new Error(`Dòng ${i + 1}: chọn Vào hoặc Ra.`);
    if (!(r.amount > 0)) throw new Error(`Dòng ${i + 1}: số tiền không hợp lệ.`);
    if (!r.date) throw new Error(`Dòng ${i + 1}: chọn ngày.`);
    if (r.date > today) throw new Error(`Dòng ${i + 1}: ngày ở tương lai.`);
    return {
      account: `acc:${accountId}`,
      amount: r.direction === 'in' ? r.amount : -r.amount,
      datetime: `${r.date}T${r.time ?? '00:00:00'}`,
      balance: r.balance,
      ref: '',
      memo: r.memo,
      counterparty: '',
      maybeTruncated: false,
      precision: 'minute',
      ...(r.dateGuessed ? { dateGuessed: true } : {}),
    };
  });
}
