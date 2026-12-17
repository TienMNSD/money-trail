/**
 * Parse OCR text of BIDV SmartBanking "Thông báo → Biến động" screenshots.
 *
 * One card (labels come out of OCR without/with broken diacritics, e.g. "Thai gian", "S6tién"):
 *   15:42:55 :                                   <- card header, gives the seconds
 *   BIDV xin thông báo tới Quý khách
 *   Thời gian giao dịch: 15:42 01/07/2026        <- OCR may glue "16:4126/06/2026"
 *   Tài khoản thanh toán: 1234567890
 *   Số tiền GD: -2,000,000 VND
 *   Số dư cuối: 70 VND
 *   Nội dung giao dịch: ... (may wrap)
 *   Mã giao dịch: 1111AAAA-8AGs70xkQ
 * Date group headers ("28/06/2026") sit between cards and are ignored: every card has its own date.
 */
import { toNumber, type ParsedTx } from './vcbParser';

const HEADER_TIME = /^(\d{1,2}):(\d{2}):(\d{2})\s*:?\s*$/;
const TITLE = /xin\s*th\S*ng\s*b\S*o/i;
const WHEN = /giao\s*d\S*ch\s*:?\s*(\d{1,2})\s*[:.]\s*(\d{2})\s*(\d{1,2})\s*\/\s*(\d{1,2})\s*\/\s*(\d{4})/i;
const ACCOUNT = /kho\S{0,3}n\s*thanh\s*to\S{0,3}n\s*:?\s*(\d{6,})/i;
const AMOUNT = /GD\s*:?\s*([+\-–—])\s*([\d][\d,.]*)\s*VND/i;
const BALANCE = /c\S{1,3}i\s*:?\s*([\d][\d,.]*)\s*VND/i;
const MEMO = /^N\S{0,3}i\s*dung\s*giao\s*d\S*ch\s*:?\s*/i;
const REF = /^M\S{0,2}\s*giao\s*d\S*ch\s*:?\s*(\S+)/i;

interface Card {
  account?: string;
  amount?: number;
  datetime?: string;
  precision: 'second' | 'minute';
  balance: number | null;
  memo: string[];
  ref: string;
  inMemo: boolean;
}

const pad = (n: string | number) => String(n).padStart(2, '0');

export function parseBidvText(text: string): ParsedTx[] {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const out: ParsedTx[] = [];
  let card: Card | null = null;
  let headerTime: [string, string, string] | null = null;

  const finish = () => {
    if (card?.account && card.amount && card.datetime) {
      out.push({
        account: card.account,
        amount: card.amount,
        datetime: card.datetime,
        balance: card.balance,
        ref: card.ref,
        memo: card.memo.join(' ').replace(/\s+/g, ' ').trim(),
        counterparty: '',
        // No "Mã giao dịch" line yet = the card runs off the bottom of the screenshot.
        maybeTruncated: !card.ref,
        precision: card.precision,
      });
    }
    card = null;
  };

  for (const line of lines) {
    const h = line.match(HEADER_TIME);
    if (h) {
      finish();
      headerTime = [h[1], h[2], h[3]];
      continue;
    }
    if (TITLE.test(line)) continue;
    const w = line.match(WHEN);
    if (w) {
      finish();
      const [, hh, mi, dd, mm, yyyy] = w;
      if (Number(hh) > 23 || Number(mi) > 59 || Number(mm) < 1 || Number(mm) > 12 || Number(dd) < 1 || Number(dd) > 31) continue;
      // Seconds only when the card header shows the same hour:minute.
      const sec = headerTime && Number(headerTime[0]) === Number(hh) && headerTime[1] === mi ? headerTime[2] : null;
      card = {
        datetime: `${yyyy}-${pad(mm)}-${pad(dd)}T${pad(hh)}:${mi}:${sec ?? '00'}`,
        precision: sec ? 'second' : 'minute',
        balance: null,
        memo: [],
        ref: '',
        inMemo: false,
      };
      headerTime = null;
      continue;
    }
    if (!card) continue;
    const c: Card = card;
    const r = line.match(REF);
    if (r) {
      c.ref = r[1];
      c.inMemo = false;
      continue;
    }
    if (MEMO.test(line)) {
      c.memo.push(line.replace(MEMO, ''));
      c.inMemo = true;
      continue;
    }
    if (c.inMemo) {
      c.memo.push(line);
      continue;
    }
    const acc = line.match(ACCOUNT);
    if (acc) {
      c.account = acc[1];
      continue;
    }
    const amt = line.match(AMOUNT);
    if (amt && c.amount == null) {
      c.amount = (amt[1] === '+' ? 1 : -1) * toNumber(amt[2]);
      continue;
    }
    const bal = line.match(BALANCE);
    if (bal && c.amount != null && c.balance == null) c.balance = toNumber(bal[1]);
  }
  finish();
  return out;
}
