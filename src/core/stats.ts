import type { Budget, Category, Transaction } from './types';
import { DEPOSIT_CATEGORY, WITHDRAW_CATEGORY } from './categories';
import { chainBreaks, sortChain } from './vcbParser';

export function isTransfer(t: Transaction, cats: Map<string, Category>): boolean {
  return !!t.categoryId && cats.get(t.categoryId)?.kind === 'transfer';
}

export interface Totals {
  income: number;
  expense: number; // positive number
  net: number;
}

/** Income/expense excluding transfers (ATM withdrawals move money, they are not spending). */
export function totals(txs: Transaction[], cats: Map<string, Category>): Totals {
  let income = 0, expense = 0;
  for (const t of txs) {
    if (isTransfer(t, cats)) continue;
    if (t.amount >= 0) income += t.amount;
    else expense += -t.amount;
  }
  return { income, expense, net: income - expense };
}

export function byCategory(txs: Transaction[], cats: Map<string, Category>, sign: 'expense' | 'income') {
  const m = new Map<string, number>();
  for (const t of txs) {
    if (isTransfer(t, cats)) continue;
    if (sign === 'expense' ? t.amount >= 0 : t.amount < 0) continue;
    const k = t.categoryId ?? '_none';
    m.set(k, (m.get(k) ?? 0) + Math.abs(t.amount));
  }
  return [...m.entries()].sort((a, b) => b[1] - a[1]);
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
}

export function budgetStatus(monthTxs: Transaction[], budgets: Budget[], cats: Map<string, Category>): BudgetStatus[] {
  const spentByCat = new Map(byCategory(monthTxs, cats, 'expense'));
  const total = totals(monthTxs, cats).expense;
  return budgets
    .filter((b) => b.limit > 0)
    .map((b) => {
      const spent = b.id === 'total' ? total : spentByCat.get(b.id) ?? 0;
      return { id: b.id, limit: b.limit, spent, ratio: spent / b.limit };
    })
    .sort((a, b) => (a.id === 'total' ? -1 : b.id === 'total' ? 1 : b.ratio - a.ratio));
}
