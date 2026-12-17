/**
 * Parse OCR text of Techcombank Mobile "Biến động số dư → Tài khoản" screenshots.
 *
 *   Thứ Bảy, 12 Thg 12, 2026                     <- date group header ("Thi Bay, 12 Thg 12, 2026")
 *   Tài khoản 19000000000001   Sao chép
 *   Số tiền GD: - 561,328
 *   Số dư: 1,293,636
 *   THANH TOAN TAI FUJIMART. Ma tham            <- memo, may wrap
 *   chieu 444444                        18:10   <- time HH:MM at the end of the last memo line
 *
 * Only hour:minute (precision 'minute'). Items above the first date header of the screenshot have
 * no date in the image: they are returned `undated` (see core/dateResolve.ts).
 */
import { toNumber, type ParsedTx } from './vcbParser';

const DATE_HEADER = /(\d{1,2})\s*Thg\s*(\d{1,2})\s*,?\s*(\d{4})/i;
const RELATIVE_HEADER = /^H\S{0,3}m\s*(nay|qua)\b/i;
const ITEM = /^T\S{0,2}i\s*kho\S{0,3}n\s+(\d{6,})\b/i;
const AMOUNT = /GD\s*:?\s*([+\-–—])\s*([\d][\d,.]*)/i;
const BALANCE = /^S\S{0,2}\s*d\S{0,2}\s*:\s*([\d][\d,.]*)/i;
const TIME_AT_END = /(?:^|\s)(\d{1,2}):(\d{2})\s*$/;

const pad = (n: string | number) => String(n).padStart(2, '0');
const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export function nextDay(date: string): string {
  const [y, m, d] = date.split('-').map(Number);
  return ymd(new Date(y, m - 1, d + 1));
}

export function parseTcbText(text: string, now: Date = new Date()): ParsedTx[] {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const out: ParsedTx[] = [];
  let date: string | null = null;
  /** Date came from "Hôm nay"/"Hôm qua" relative to when the app reads it, not when the screenshot was taken. */
  let relative = false;
  let firstHeader: string | null = null;
  type Item = { account: string; amount?: number; balance: number | null; lines: string[]; date: string | null; relative: boolean };
  let item: Item | null = null;

  /** An item ends at the next item, the next header or the end of the text; its time is the LAST time seen. */
  const close = () => {
    const it = item;
    item = null;
    if (!it?.amount) return;
    let t: RegExpMatchArray | null = null;
    let at = -1;
    for (let i = it.lines.length - 1; i >= 0 && !t; i--) {
      t = it.lines[i].match(TIME_AT_END);
      if (t) at = i;
    }
    if (!t) return; // no time: cannot place it (Q6)
    const [, hh, mi] = t;
    if (Number(hh) > 23 || Number(mi) > 59) return;
    // Lines after the time belong to whatever follows (a cut item, OCR noise), not to this memo.
    const memo = [...it.lines.slice(0, at), it.lines[at].slice(0, t.index).trim()];
    out.push({
      account: it.account,
      amount: it.amount,
      datetime: `${it.date ?? '0000-00-00'}T${pad(hh)}:${mi}:00`,
      balance: it.balance,
      ref: '',
      memo: memo.join(' ').replace(/\s+/g, ' ').trim(),
      counterparty: '',
      maybeTruncated: false,
      precision: 'minute',
      ...(it.date ? {} : { undated: true }),
      ...(it.relative ? { dateGuessed: true } : {}),
    });
  };

  for (const line of lines) {
    // Inside an item whose memo has not reached its time yet, "Hom nay an trua" is memo text, not a header.
    const open = item as Item | null;
    const inMemo: boolean = !!open?.amount && !open.lines.some((l) => TIME_AT_END.test(l));
    const dh: RegExpMatchArray | null = inMemo ? null : line.match(DATE_HEADER);
    const rh: RegExpMatchArray | null = inMemo ? null : line.match(RELATIVE_HEADER);
    const it: RegExpMatchArray | null = line.match(ITEM);
    if (dh || rh || it) close();
    if (dh || rh) {
      if (dh) {
        const [, dd, mm, yyyy]: string[] = dh;
        date = `${yyyy}-${pad(mm)}-${pad(dd)}`;
        relative = false;
      } else {
        const d = new Date(now);
        if (rh![1].toLowerCase() === 'qua') d.setDate(d.getDate() - 1);
        date = ymd(d);
        relative = true;
      }
      firstHeader ??= date;
      continue;
    }
    if (it) {
      item = { account: it[1], balance: null, lines: [], date, relative };
      continue;
    }
    if (!item) continue; // lines of an item cut at the top of the screenshot
    const cur = item as Item;
    const amt = line.match(AMOUNT);
    if (amt && cur.amount == null) {
      cur.amount = (amt[1] === '+' ? 1 : -1) * toNumber(amt[2]);
      continue;
    }
    const bal = line.match(BALANCE);
    if (bal && cur.amount != null && cur.balance == null && !cur.lines.length) {
      cur.balance = toNumber(bal[1]);
      continue;
    }
    if (cur.amount != null) cur.lines.push(line);
  }
  close();

  // Undated items sit above the first date header: they are on a later day than that header.
  if (firstHeader) for (const t of out) if (t.undated) t.notBefore = nextDay(firstHeader);
  return out;
}
