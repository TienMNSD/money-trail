import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../core/db';
import type { Account, Category } from '../core/types';

export function useCategories() {
  const list = useLiveQuery(() => db.categories.orderBy('order').toArray(), [], [] as Category[]);
  const map = new Map(list.map((c) => [c.id, c]));
  return { list, map };
}

export function useAllTransactions() {
  return useLiveQuery(() => db.transactions.orderBy('datetime').reverse().toArray(), [], undefined);
}

export function useAccounts() {
  const list = useLiveQuery(() => db.accounts.orderBy('order').toArray(), [], [] as Account[]);
  const map = new Map(list.map((a) => [a.id, a]));
  return { list, map };
}

export function useBudgets() {
  return useLiveQuery(() => db.budgets.toArray(), [], []);
}
