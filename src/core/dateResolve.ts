/**
 * Fill in the date of undated screenshot items (Techcombank items above the first date header).
 * All undated items of one screenshot are one date group (newest first, as on screen).
 *  (a) overlap: an item equal to a stored transaction of the account (amount, balance, HH:MM)
 *  (b) balance chain: a stored transaction X right after the group (X.balance − X.amount equals the
 *      balance of the group's newest item) and the item is not later in the day than X ⇒ X's date.
 * Otherwise the group is returned unresolved, with bounds and a suggestion, for the user to pick.
 */
import type { MoneyDB } from './db';
import type { ParsedTx } from './vcbParser';
import { nextDay } from './tcbParser';

export interface UndatedGroup {
  items: ParsedTx[];
  /** Earliest allowed date (day after the date header below the group), if known. */
  min: string | null;
  /** Latest allowed date: today, or the day before a stored transaction the group comes right before. */
  max: string;
  suggestion: string;
}

const pad = (n: number) => String(n).padStart(2, '0');
const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const time = (dt: string) => dt.slice(11, 16);

function previousDay(date: string): string {
  const [y, m, d] = date.split('-').map(Number);
  return ymd(new Date(y, m - 1, d - 1));
}

/** Give undated items a date (keeps their HH:MM). */
export function applyDate(items: ParsedTx[], date: string): ParsedTx[] {
  return items.map(({ undated: _u, notBefore: _n, ...p }) => ({ ...p, datetime: `${date}T${p.datetime.slice(11)}`, dateGuessed: true }));
}

export async function resolveUndated(
  db: MoneyDB,
  accountId: string,
  parsed: ParsedTx[],
  now: Date = new Date(),
): Promise<{ parsed: ParsedTx[]; unresolved: UndatedGroup | null }> {
  const group = parsed.filter((p) => p.undated);
  const dated = parsed.filter((p) => !p.undated);
  if (!group.length) return { parsed, unresolved: null };

  const today = ymd(now);
  const min = group[0].notBefore ?? null;
  let max = today;
  const own = (await db.transactions.where('accountId').equals(accountId).toArray()).filter((t) => t.balance != null);
  const ok = (date: string) => date <= today && (!min || date >= min);

  let date: string | null = null;
  // (a) overlap with a stored transaction (only if exactly one fits)
  for (const g of group) {
    const hits = own.filter(
      (t) => t.amount === g.amount && t.balance === g.balance && time(t.datetime) === time(g.datetime) && ok(t.datetime.slice(0, 10)),
    );
    if (hits.length === 1) {
      date = hits[0].datetime.slice(0, 10);
      break;
    }
  }
  // (b) the group continues right before a stored transaction X. Usable only when exactly one X
  // fits: its date is allowed and nothing is stored right before it yet (else the slot is taken).
  const newest = group[0];
  if (!date && newest.balance != null) {
    const anchors = own.filter(
      (x) =>
        x.balance! - x.amount === newest.balance &&
        ok(x.datetime.slice(0, 10)) &&
        !own.some((y) => y !== x && y.balance === x.balance! - x.amount && y.datetime <= x.datetime),
    );
    if (anchors.length === 1) {
      const after = anchors[0];
      const afterDate = after.datetime.slice(0, 10);
      if (time(newest.datetime) <= time(after.datetime)) date = afterDate;
      else if (previousDay(afterDate) < max) max = previousDay(afterDate); // an earlier day, which one is unknown
    }
  }
  if (date) {
    const resolved = applyDate(group, date);
    return { parsed: parsed.map((p) => (p.undated ? resolved[group.indexOf(p)] : p)), unresolved: null };
  }
  return { parsed: dated, unresolved: { items: group, min, max, suggestion: min && min > max ? min : max } };
}

export { nextDay };
