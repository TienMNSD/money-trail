/**
 * Parse OCR text of Vietcombank "Biến động" notification screenshots.
 *
 * Card body format (VCB strips diacritics from the memo):
 *   Số dư TK VCB 0123xxxxxxxxx -40,000 VND lúc 15-12-2026 12:53:41. Số dư 1,332,218 VND. Ref MBVCB.1000...<memo>
 *
 * OCR (eng model) reads Vietnamese words loosely ("S6 du", "lic"), so we anchor on the ASCII
 * parts: "TK VCB <acct> <sign><amount> VND <word> <dd-mm-yyyy hh:mm:ss>".
 */
export interface ParsedTx {
  account: string;
  /** Signed amount in VND: negative = money out. */
  amount: number;
  /** Local datetime ISO string without timezone: 2026-12-15T12:53:41 */
  datetime: string;
  /** Balance after the transaction, null if cut off. */
  balance: number | null;
  /** Ref code, e.g. MBVCB.10000000001 or IBVCB.202612150000000002.100 */
  ref: string;
  /** Free text after the ref code (may be truncated). */
  memo: string;
  /** Best-effort counterparty name extracted from the memo. */
  counterparty: string;
  /** True if this card was the last one in the image (memo may be cut off). */
  maybeTruncated: boolean;
  /**
   * 'minute' when the bank shows no seconds: the dedupe key then also includes the balance, so two
   * equal payments in the same minute stay two transactions. Undefined = seconds known.
   */
  precision?: 'second' | 'minute';
  /**
   * The screenshot shows no date for this item (Techcombank items above the first date header).
   * `datetime` is then `0000-00-00THH:MM:00`; core/dateResolve.ts must fill the date before import.
   */
  undated?: boolean;
  /** For undated items: earliest possible date (the day after the date header below them). */
  notBefore?: string;
  /** Date filled in by core/dateResolve.ts (inferred or picked), not read from the image. */
  dateGuessed?: boolean;
}

const HEADER_LINE =
  /^\s*(?:H\S{0,3}m\s*(?:nay|qua)|\d{1,2}\/\d{1,2}(?:\/\d{2,4})?|Th\S{0,3}\s*\d)[^\n]{0,8}\d{1,2}:\d{2}(?![:\d]).{0,6}$/i;

const CORE = new RegExp(
  String.raw`(?:S\S{0,2}\s*d\S{0,2}\s*)?TK\s*VCB\s*(\d{6,})\s*([+\-–—~])\s*([\d][\d,.\s]*\d|\d)\s*VND\s*\S{0,5}\s*` +
    String.raw`(\d{1,2})\s*-\s*(\d{1,2})\s*-\s*(\d{4})\s*(\d{1,2})\s*[:.]\s*(\d{2})\s*[:.]\s*(\d{2})`,
  'gi',
);
const BALANCE = /^\s*[.,]?\s*S\S{0,2}\s*d\S{0,2}\s*([\d][\d,.]*)\s*VND\s*[.,]?\s*/i;
const REF = /^\s*Re[fl]\s*[:.]?\s*/i;

export function toNumber(s: string): number {
  return Number(s.replace(/[^\d]/g, ''));
}

function pad(n: string | number, len = 2) {
  return String(n).padStart(len, '0');
}

/** Remove status bar, screen title, card headers; join into one string. */
export function normalizeOcrText(text: string): string {
  return text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !HEADER_LINE.test(l))
    .join(' ')
    .replace(/\s+/g, ' ');
}

export function splitRef(body: string): { ref: string; memo: string } {
  // Ref codes: MBVCB.<digits>[.<digits>], IBVCB.<digits>.<digits>, or other <LETTERS>.<digits>...
  const m = body.match(/^([A-Z0-9]{2,12}(?:\.\d+)+)\.?\s*(.*)$/);
  if (m) return { ref: m[1], memo: m[2].trim() };
  const sp = body.match(/^(\S+)\s+(.*)$/);
  if (sp && /\d{6,}/.test(sp[1])) return { ref: sp[1], memo: sp[2].trim() };
  return { ref: '', memo: body.trim() };
}

/** Try to pull a counterparty name out of common VCB memo shapes. */
export function extractCounterparty(memo: string): string {
  // "... toi #TKP#MBFC...VCB#HKD QUAN AN NGON"  or "... toi 0123456789 NGUYEN VAN A"
  const toi = memo.match(/\btoi\s+(.+)$/i);
  if (toi) {
    let rest = toi[1];
    if (rest.includes('#')) rest = rest.split('#').filter(Boolean).pop() ?? rest;
    rest = rest.replace(/^\d{6,}\s*/, '').replace(/\s+(?:tai|qua)\s+.*/i, '');
    return rest.trim().toUpperCase();
  }
  return '';
}

export function parseVcbText(text: string): ParsedTx[] {
  const flat = normalizeOcrText(text);
  const matches = [...flat.matchAll(CORE)];
  const out: ParsedTx[] = [];
  matches.forEach((m, i) => {
    const [, account, signRaw, amountRaw, dd, mm, yyyy, hh, mi, ss] = m;
    const start = m.index! + m[0].length;
    const end = i + 1 < matches.length ? matches[i + 1].index! : flat.length;
    let rest = flat.slice(start, end);
    let balance: number | null = null;
    const b = rest.match(BALANCE);
    if (b) {
      balance = toNumber(b[1]);
      rest = rest.slice(b[0].length);
    }
    rest = rest.replace(/^[\s.,;:]+/, '').replace(REF, '');
    const { ref, memo } = splitRef(rest.trim());
    const amountAbs = toNumber(amountRaw);
    const sign = signRaw === '+' ? 1 : -1;
    // An impossible date/time (OCR misread) is kept: importParsed reports it and saves nothing for it.
    if (!amountAbs) return;
    out.push({
      account,
      amount: sign * amountAbs,
      datetime: `${yyyy}-${pad(mm)}-${pad(dd)}T${pad(hh)}:${mi}:${ss}`,
      balance,
      ref,
      memo,
      counterparty: extractCounterparty(memo),
      maybeTruncated: i === matches.length - 1 && !(balance != null && extractCounterparty(memo)),
    });
  });
  return out;
}

/**
 * Primary dedupe key: same account, same second, same signed amount. With minute precision the
 * balance is added, otherwise two equal payments in the same minute would merge.
 */
export function dedupeKey(
  t: Pick<ParsedTx, 'account' | 'datetime' | 'amount'> & { balance?: number | null; precision?: 'second' | 'minute' },
): string {
  const base = `${t.account}|${t.datetime}|${t.amount}`;
  return t.precision === 'minute' ? `${base}|${t.balance ?? ''}` : base;
}

/** Rebuild a stored dedupe key with some parts changed, keeping any extra parts (the balance). */
export function rekey(
  key: string,
  change: { account?: string; datetime?: string; amount?: number; balance?: number | null },
): string {
  const [account, datetime, amount, ...rest] = key.split('|');
  // The balance part exists only in minute-precision keys; replace it there, never add it.
  if (rest.length && change.balance !== undefined) rest[0] = String(change.balance ?? '');
  return [change.account ?? account, change.datetime ?? datetime, change.amount ?? amount, ...rest].join('|');
}

/** Secondary key used for fuzzy matching when OCR misread the time. */
export function balanceKey(t: Pick<ParsedTx, 'account' | 'balance' | 'amount' | 'datetime'>): string | null {
  if (t.balance == null) return null;
  return `${t.account}|${t.datetime.slice(0, 10)}|${t.amount}|${t.balance}`;
}

type ChainTx = { amount: number; balance?: number | null; datetime: string; account?: string };

function permutations<T>(a: T[]): T[][] {
  if (a.length <= 1) return [a];
  return a.flatMap((x, i) => permutations([...a.slice(0, i), ...a.slice(i + 1)]).map((p) => [x, ...p]));
}

/**
 * Sort oldest -> newest. Transactions in the same second (e.g. a transfer + its fee) are
 * ordered so that the balance chain holds, since the timestamp alone cannot tell.
 */
export function sortChain<T extends ChainTx>(txs: T[]): T[] {
  const sorted = [...txs].sort((a, b) => a.datetime.localeCompare(b.datetime));
  const out: T[] = [];
  for (let i = 0; i < sorted.length; ) {
    let j = i + 1;
    while (j < sorted.length && sorted[j].datetime === sorted[i].datetime) j++;
    const group = sorted.slice(i, j);
    if (group.length > 1 && group.length <= 5) {
      const prev = out.length ? out[out.length - 1].balance : null;
      const score = (p: T[]) => {
        let s = 0, b = prev;
        for (const t of p) {
          if (b != null && t.balance != null && b + t.amount === t.balance) s++;
          b = t.balance ?? null;
        }
        return s;
      };
      let best = group, bestScore = score(group);
      for (const p of permutations(group)) {
        const sc = score(p);
        if (sc > bestScore) { best = p; bestScore = sc; }
      }
      out.push(...best);
    } else out.push(...group);
    i = j;
  }
  return out;
}

/**
 * Balance-chain check: sorted oldest -> newest, each balance should equal prev balance + amount.
 * Returns the indexes (in the sorted array) whose balance does not follow from the previous one.
 * A mismatch means either an OCR error or a missing transaction between the two.
 */
export function chainBreaks<T extends { amount: number; balance?: number | null; datetime: string }>(
  sortedAsc: T[],
): number[] {
  const breaks: number[] = [];
  for (let i = 1; i < sortedAsc.length; i++) {
    const prev = sortedAsc[i - 1].balance;
    const cur = sortedAsc[i].balance;
    if (prev == null || cur == null) continue; // also covers undefined
    if (prev + sortedAsc[i].amount !== cur) breaks.push(i);
  }
  return breaks;
}
