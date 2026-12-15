import { useLiveQuery } from 'dexie-react-hooks';
import { db, getSetting } from '../core/db';
import type { Category } from '../core/types';

export function useCategories() {
  const list = useLiveQuery(() => db.categories.orderBy('order').toArray(), [], [] as Category[]);
  const map = new Map(list.map((c) => [c.id, c]));
  return { list, map };
}

export function useAllTransactions() {
  return useLiveQuery(() => db.transactions.orderBy('datetime').reverse().toArray(), [], undefined);
}

export function useCashInitial() {
  return useLiveQuery(() => getSetting<number>('cashInitial', 0), [], 0);
}

export function useBudgets() {
  return useLiveQuery(() => db.budgets.toArray(), [], []);
}
