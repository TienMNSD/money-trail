import type { Account, Budget, Category, Transaction } from './types';
import { DEPOSIT_CATEGORY, LOAN_CATEGORY, WITHDRAW_CATEGORY } from './categories';
import { chainBreaks, sortChain } from './vcbParser';

export function isTransfer(t: Transaction, cats: Map<string, Category>): boolean {
  return !!t.categoryId && cats.get(t.categoryId)?.kind === 'transfer';
}

export interface Totals {
  income: number;
  expense: number; // positive number
  net: number;
}

/**
 * Side a row counts on: its category's kind, so a refund in "Mua sắm" lowers spending (net) instead
 * of counting as income. Uncategorized rows (or an unknown category) go by the sign.
 */
function sideOf(t: Transaction, cats: Map<string, Category>): 'expense' | 'income' {
  const k = t.categoryId ? cats.get(t.categoryId)?.kind : undefined;
  if (k === 'expense' || k === 'income') return k;
  return t.amount < 0 ? 'expense' : 'income';
}

/** Income/expense excluding transfers (ATM withdrawals move money, they are not spending). Net per side. */
export function totals(txs: Transaction[], cats: Map<string, Category>): Totals {
  let income = 0, expense = 0;
  for (const t of txs) {
    if (isTransfer(t, cats)) continue;
    if (sideOf(t, cats) === 'income') income += t.amount;
    else expense -= t.amount;
  }
  return { income, expense, net: income - expense };
}

/** Net spending per day of `month` (index 0 = day 1), the same way as totals(): a refund lowers its day. */
export function dailyExpense(txs: Transaction[], cats: Map<string, Category>, month: string): number[] {
  const [y, m] = month.split('-').map(Number);
  const daily = Array.from({ length: new Date(y, m, 0).getDate() }, () => 0);
  for (const t of txs) {
    if (!t.datetime.startsWith(month) || isTransfer(t, cats) || sideOf(t, cats) !== 'expense') continue;
    daily[Number(t.datetime.slice(8, 10)) - 1] -= t.amount;
  }
  return daily;
}

/** Net amount per category on one side; categories at or below zero (fully refunded) are left out. */
export function byCategory(txs: Transaction[], cats: Map<string, Category>, sign: 'expense' | 'income') {
  const m = new Map<string, number>();
  for (const t of txs) {
    if (isTransfer(t, cats) || sideOf(t, cats) !== sign) continue;
    const k = t.categoryId ?? '_none';
    m.set(k, (m.get(k) ?? 0) + (sign === 'expense' ? -t.amount : t.amount));
  }
  return [...m.entries()].filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
}

export interface CategoryChange {
  prev: number;
  /** This month minus last month (same sign convention as the totals: positive = more). */
  delta: number;
  /** Rounded percent change; null when last month had nothing ("mới"). */
  pct: number | null;
}

/**
 * Per-category change against the previous month. While `month` is still running (it is
 * today's month), only days 1..today of the previous month count, so mid-month figures
 * are not compared with a whole month.
 */
export function compareWithPrevMonth(
  txs: Transaction[],
  cats: Map<string, Category>,
  side: 'expense' | 'income',
  month: string,
  today: string,
) {
  const [y, m] = month.split('-').map(Number);
  const prevMonth = m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`;
  const prevDays = new Date(y, m - 1, 0).getDate();
  const partial = today.startsWith(month);
  // A month that has not started yet: nothing to compare.
  if (month > today.slice(0, 7))
    return { prevMonth, period: { from: 1, to: prevDays, partial: false }, byCategory: new Map<string, CategoryChange>(), dropped: [] as [string, number][] };
  const to = partial ? Math.min(Number(today.slice(8, 10)), prevDays) : prevDays;
  const inPrev = (t: Transaction) => t.datetime.startsWith(prevMonth) && Number(t.datetime.slice(8, 10)) <= to;
  const cur = new Map(byCategory(txs.filter((t) => t.datetime.startsWith(month)), cats, side));
  const prev = new Map(byCategory(txs.filter(inPrev), cats, side));
  const result = new Map<string, CategoryChange>();
  for (const [id, v] of cur) {
    const p = prev.get(id) ?? 0;
    result.set(id, { prev: p, delta: v - p, pct: p > 0 ? Math.round(((v - p) / p) * 100) : null });
  }
  // Spent last month, nothing this month: not in the category list, so listed apart.
  // (A category with rows this month that were all refunded is not "nothing".)
  const active = new Set(txs.filter((t) => t.datetime.startsWith(month)).map((t) => t.categoryId ?? '_none'));
  const dropped = [...prev.entries()].filter(([id]) => !cur.has(id) && !active.has(id));
  return { prevMonth, period: { from: 1, to, partial }, byCategory: result, dropped };
}

/** Latest known bank balance (from the newest transaction that shows one). */
export function bankBalance(txs: Transaction[]): { balance: number; at: string } | null {
  const chain = sortChain(txs.filter((t) => t.source === 'bank' && t.balance != null));
  const last = chain[chain.length - 1];
  return last ? { balance: last.balance!, at: last.datetime } : null;
}

/** Cash wallet = starting cash + cash in/out + ATM withdrawals − cash deposited into the bank. */
export function cashBalance(txs: Transaction[], initial: number): number {
  let b = initial;
  for (const t of txs) {
    if (t.source === 'cash') b += t.amount;
    else if (t.categoryId === WITHDRAW_CATEGORY && t.amount < 0) b += -t.amount;
    else if (t.categoryId === DEPOSIT_CATEGORY && t.amount > 0) b -= t.amount;
  }
  return b;
}

/** Bank transactions whose balance does not follow from the previous one (missing tx or OCR error). */
export function bankGaps(txs: Transaction[]): Set<number> {
  const byAccount = new Map<string, Transaction[]>();
  for (const t of txs) {
    if (t.source !== 'bank') continue;
    const k = t.account ?? '';
    if (!byAccount.has(k)) byAccount.set(k, []);
    byAccount.get(k)!.push(t);
  }
  const gaps = new Set<number>();
  for (const list of byAccount.values()) {
    const chain = sortChain(list);
    for (const i of chainBreaks(chain)) gaps.add(chain[i].id!);
  }
  return gaps;
}

export interface BudgetStatus {
  id: string;
  limit: number;
  spent: number;
  ratio: number;
  /** Spent more than the limit (exactly at the limit is not over). */
  over: boolean;
}

export function budgetStatus(monthTxs: Transaction[], budgets: Budget[], cats: Map<string, Category>): BudgetStatus[] {
  const spentByCat = new Map(byCategory(monthTxs, cats, 'expense'));
  const total = totals(monthTxs, cats).expense;
  return budgets
    .filter((b) => b.limit > 0)
    .map((b) => {
      const spent = b.id === 'total' ? total : spentByCat.get(b.id) ?? 0;
      return { id: b.id, limit: b.limit, spent, ratio: spent / b.limit, over: spent > b.limit };
    })
    .sort((a, b) => (a.id === 'total' ? -1 : b.id === 'total' ? 1 : b.ratio - a.ratio));
}

/**
 * Open loan balance per person: positive = they owe you (you lent or repaid less),
 * negative = you owe them. Money out (lend / repay) raises it, money in lowers it.
 * People with a zero balance are left out. Largest amounts first.
 */
export function loanBalances(txs: Transaction[]): { person: string; balance: number }[] {
  // Same person whatever the case/spaces ("Anh Nam" = "anh  nam"); diacritics still count.
  const m = new Map<string, { person: string; at: string; balance: number }>();
  for (const t of txs) {
    if (t.categoryId !== LOAN_CATEGORY) continue;
    const p = (t.person ?? '').trim().replace(/\s+/g, ' ');
    const key = p.toLowerCase();
    const e = m.get(key) ?? { person: p, at: '', balance: 0 };
    e.balance -= t.amount;
    if (t.datetime >= e.at) Object.assign(e, { person: p, at: t.datetime });
    m.set(key, e);
  }
  return [...m.values()]
    .filter((e) => e.balance !== 0)
    .map(({ person, balance }) => ({ person, balance }))
    .sort((a, b) => Math.abs(b.balance) - Math.abs(a.balance));
}

/** Current balance of each account: bank = latest balance shown for it; cash = wallet estimate. */
export function accountBalances(txs: Transaction[], accounts: Account[]): { account: Account; balance: number; at?: string }[] {
  return [...accounts]
    .sort((a, b) => a.order - b.order)
    .map((account) => {
      if (account.type === 'cash') return { account, balance: cashBalance(txs, account.initialBalance) };
      const own = txs.filter((t) => t.accountId === account.id);
      const latest = bankBalance(own);
      // No screenshot yet: opening balance + everything entered. With screenshots: the balance the
      // bank showed last, plus hand-entered rows (no balance) dated after it.
      const base = latest ? latest.balance : account.initialBalance;
      const after = own.filter((t) => t.balance == null && (!latest || t.datetime > latest.at));
      return { account, balance: base + after.reduce((s, t) => s + t.amount, 0), at: latest?.at };
    });
}
