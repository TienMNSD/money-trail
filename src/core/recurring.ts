import type { MoneyDB } from './db';
import type { Recurring, RecurringMark, Transaction } from './types';
import { INTERNAL_CATEGORY, LOAN_CATEGORY, transferAllowed } from './categories';
import { addManual } from './manual';

export type { Recurring } from './types';

/** At most this many recent due occurrences are reminded, all due within the last RECENT months. */
const RECENT = 3;

const pad = (n: number) => String(n).padStart(2, '0');
const shift = (month: string, delta: number) => {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
};
const markKey = (id: string, month: string) => `${id}|${month}`;
const monthIndex = (month: string) => {
  const [y, m] = month.split('-').map(Number);
  return y * 12 + m - 1;
};
const every = (item: Recurring) => item.interval ?? 1;
/** A month in which the item comes due (startMonth, then every N months). */
const onCycle = (item: Recurring, month: string) => {
  const d = monthIndex(month) - monthIndex(item.startMonth);
  return d >= 0 && d % every(item) === 0;
};
/** Latest cycle month not after `month`, or null before the start. */
const cycleAtOrBefore = (item: Recurring, month: string): string | null => {
  const d = monthIndex(month) - monthIndex(item.startMonth);
  return d < 0 ? null : shift(item.startMonth, d - (d % every(item)));
};

/** Local date YYYY-MM-DD. */
export function localToday(d = new Date()): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Due date of an occurrence: `day` of `month`, or its last day when the month is shorter. */
export function dueDate(day: number, month: string): string {
  const [y, m] = month.split('-').map(Number);
  return `${month}-${pad(Math.min(day, new Date(y, m, 0).getDate()))}`;
}

/** First month for a new item: this month if its day has not passed yet, else next month. */
export function defaultStartMonth(day: number, today: string): string {
  const month = today.slice(0, 7);
  return dueDate(day, month) >= today ? month : shift(month, 1);
}

export interface Occurrence {
  item: Recurring;
  month: string;
  due: string;
}

/** Next due date on or after today (YYYY-MM-DD). */
export function nextDue(item: Recurring, today: string): string {
  const month = cycleAtOrBefore(item, today.slice(0, 7));
  if (!month) return dueDate(item.day, item.startMonth);
  const due = dueDate(item.day, month);
  return due >= today ? due : dueDate(item.day, shift(month, every(item)));
}

/**
 * Occurrences to remind about, oldest first: for each active item, among its 3 most recent
 * due occurrences (handled ones included; every N months), those not recorded or skipped yet.
 */
export function occurrencesDue(items: Recurring[], marks: Set<string>, hiddenAccounts: Set<string>, today: string): Occurrence[] {
  const out: Occurrence[] = [];
  // Long cycles (e.g. yearly) would otherwise reach back years to periods most likely paid already.
  const cutoff = dueDate(Number(today.slice(8, 10)), shift(today.slice(0, 7), -RECENT));
  for (const item of items) {
    if (!item.active || hiddenAccounts.has(item.accountId)) continue;
    let month = cycleAtOrBefore(item, today.slice(0, 7));
    if (month && dueDate(item.day, month) > today) month = shift(month, -every(item));
    for (let i = 0; month && i < RECENT; i++, month = shift(month, -every(item))) {
      const due = dueDate(item.day, month);
      if (month < item.startMonth || due < cutoff) break;
      // Came due while the item was paused (Q8).
      if (item.pausedFrom && item.activeFrom && due >= item.pausedFrom && due < item.activeFrom) continue;
      // Schedule changed after some occurrences were handled: past months were already dealt with.
      if (item.scheduleFrom && due < item.scheduleFrom) continue;
      if (!marks.has(markKey(item.id, month))) out.push({ item, month, due });
    }
  }
  return out.sort((a, b) => a.due.localeCompare(b.due) || a.item.name.localeCompare(b.item.name));
}

export async function loadPending(db: MoneyDB, today: string): Promise<Occurrence[]> {
  const [items, marks, accounts] = await Promise.all([db.recurring.toArray(), db.recurringMarks.toArray(), db.accounts.toArray()]);
  // A deleted account cannot happen (deleteAccount refuses), a hidden one pauses its items.
  const hidden = new Set(accounts.filter((a) => a.hidden).map((a) => a.id));
  return occurrencesDue(items, new Set(marks.map((m) => m.key)), hidden, today);
}

export type RecurringInput = Omit<Recurring, 'id' | 'active' | 'createdAt' | 'activeFrom' | 'pausedFrom' | 'scheduleFrom'> &
  Partial<Pick<Recurring, 'id' | 'active' | 'createdAt' | 'activeFrom' | 'pausedFrom' | 'scheduleFrom'>>;

/** Create or update an item after checking it (messages are user-facing). */
export async function saveRecurring(db: MoneyDB, input: RecurringInput, today = localToday()): Promise<Recurring> {
  const name = input.name.trim();
  if (!name) throw new Error('Nhập tên khoản.');
  if (!Number.isInteger(input.amount) || input.amount <= 0) throw new Error('Số tiền không hợp lệ.');
  if (!Number.isInteger(input.day) || input.day < 1 || input.day > 31) throw new Error('Ngày phải từ 1 đến 31.');
  if (!/^\d{4}-\d{2}$/.test(input.startMonth)) throw new Error('Tháng bắt đầu không hợp lệ.');
  const interval = input.interval ?? 1;
  if (!Number.isInteger(interval) || interval < 1 || interval > 12) throw new Error('Chu kỳ phải từ 1 đến 12 tháng.');
  const account = await db.accounts.get(input.accountId);
  if (!account) throw new Error('Không tìm thấy tài khoản.');
  const cat = await db.categories.get(input.categoryId);
  const sign = input.direction === 'out' ? -1 : 1;
  const fits =
    !!cat &&
    cat.id !== INTERNAL_CATEGORY &&
    (cat.kind === 'transfer' ? transferAllowed(cat.id, sign, account.type) : cat.kind === (input.direction === 'out' ? 'expense' : 'income'));
  if (!fits) throw new Error('Danh mục không hợp với khoản này.');
  // Re-timing an item whose past occurrences were recorded/skipped would turn those months into
  // new due cards for periods already paid: only remind from today on.
  let scheduleFrom = input.scheduleFrom;
  const old = input.id ? await db.recurring.get(input.id) : undefined;
  if (old && ((old.interval ?? 1) !== interval || old.startMonth !== input.startMonth) && (await db.recurringMarks.where('recurringId').equals(old.id).count()))
    scheduleFrom = today;
  const person = input.person?.trim() || undefined;
  if (cat!.id === LOAN_CATEGORY && !person) throw new Error('Vay nợ cần tên người.');
  const item: Recurring = {
    ...input,
    id: input.id ?? `rc-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
    name,
    interval,
    scheduleFrom,
    person: cat!.id === LOAN_CATEGORY ? person : undefined,
    active: input.active ?? true,
    createdAt: input.createdAt ?? Date.now(),
  };
  await db.recurring.put(item);
  return item;
}

/** Pause or resume; occurrences that came due while paused are not reminded. */
export async function setRecurringActive(db: MoneyDB, id: string, active: boolean, today: string) {
  await db.recurring.update(id, active ? { active, activeFrom: today } : { active, pausedFrom: today, activeFrom: undefined });
}

/** Delete an item and what was remembered about its occurrences; recorded transactions stay. */
export async function deleteRecurring(db: MoneyDB, id: string) {
  await db.transaction('rw', db.recurring, db.recurringMarks, async () => {
    await db.recurringMarks.where('recurringId').equals(id).delete();
    await db.recurring.delete(id);
  });
}

/** Record one occurrence as a hand-entered transaction on `date` at 12:00 (inside the occurrence's month). */
export async function recordOccurrence(
  db: MoneyDB,
  item: Recurring,
  month: string,
  e: { amount: number; date: string },
): Promise<Transaction> {
  if (!Number.isInteger(e.amount) || e.amount <= 0) throw new Error('Số tiền không hợp lệ.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(e.date) || !e.date.startsWith(month + '-')) throw new Error('Ngày phải nằm trong tháng của kỳ này.');
  return db.transaction('rw', db.transactions, db.accounts, db.categories, db.recurring, db.recurringMarks, async () => {
    const key = markKey(item.id, month);
    if (await db.recurringMarks.get(key)) throw new Error('Kỳ này đã được xử lý.');
    // Re-read: the card may be stale (item deleted or edited, category deleted meanwhile).
    const current = await db.recurring.get(item.id);
    if (!current) throw new Error('Khoản này đã bị xoá.');
    if (!onCycle(current, month)) throw new Error('Tháng này không phải kỳ đến hạn của khoản.');
    if (!(await db.categories.get(current.categoryId))) throw new Error('Danh mục của khoản không còn, hãy sửa khoản.');
    item = current;
    const tx = await addManual(db, {
      accountId: item.accountId,
      amount: item.direction === 'out' ? -e.amount : e.amount,
      datetime: `${e.date}T12:00:00`,
      categoryId: item.categoryId,
      note: item.name,
      person: item.person,
    });
    const mark: RecurringMark = { key, recurringId: item.id, status: 'recorded', txId: tx.id, at: Date.now() };
    await db.recurringMarks.add(mark);
    return tx;
  });
}

/** Skip an occurrence; one already recorded stays recorded. */
export async function skipOccurrence(db: MoneyDB, item: Recurring, month: string) {
  await db.transaction('rw', db.recurring, db.recurringMarks, async () => {
    const key = markKey(item.id, month);
    if (await db.recurringMarks.get(key)) return;
    // Stale card: the item was deleted or re-timed so this month is no longer due.
    const current = await db.recurring.get(item.id);
    if (!current || !onCycle(current, month)) return;
    await db.recurringMarks.add({ key, recurringId: item.id, status: 'skipped', at: Date.now() });
  });
}

/** A transaction on the same account with the same amount within ±3 days: maybe already recorded. */
export async function possibleDuplicate(db: MoneyDB, item: Recurring, amount: number, date: string): Promise<boolean> {
  const signed = item.direction === 'out' ? -amount : amount;
  const day = 86_400_000;
  const at = new Date(`${date}T12:00:00`).getTime();
  const from = localToday(new Date(at - 3 * day));
  const to = localToday(new Date(at + 3 * day)) + 'T99';
  return (
    (await db.transactions
      .where('datetime')
      .between(from, to)
      .filter((t) => t.accountId === item.accountId && t.amount === signed)
      .count()) > 0
  );
}
