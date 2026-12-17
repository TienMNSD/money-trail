import Dexie, { type Table } from 'dexie';
import type { Account, Budget, Category, ImportedImage, Recurring, RecurringMark, Rule, Setting, Transaction } from './types';
import { cashAccount, deriveAccounts } from './accounts';
import { DEFAULT_CATEGORIES, DEFAULT_RULES } from './categories';

export class MoneyDB extends Dexie {
  transactions!: Table<Transaction, number>;
  categories!: Table<Category, string>;
  rules!: Table<Rule, number>;
  budgets!: Table<Budget, string>;
  settings!: Table<Setting, string>;
  images!: Table<ImportedImage, string>;
  accounts!: Table<Account, string>;
  recurring!: Table<Recurring, string>;
  recurringMarks!: Table<RecurringMark, string>;

  constructor(name = 'money-trail') {
    super(name);
    this.version(1).stores({
      transactions: '++id, source, datetime, categoryId, dedupeKey, [source+datetime]',
      categories: 'id, kind, order',
      rules: '++id, &pattern, categoryId',
      budgets: 'id',
      settings: 'key',
      images: 'hash',
    });
    // v2: new default categories/rules (e.g. "Nộp tiền mặt"), added without touching user edits.
    this.version(2).stores({}).upgrade(async (tx) => {
      const cats = tx.table('categories');
      for (const c of DEFAULT_CATEGORIES) if (!(await cats.get(c.id))) await cats.add(c);
      const rules = tx.table('rules');
      for (const r of DEFAULT_RULES) if (!(await rules.where('pattern').equals(r.pattern).first())) await rules.add({ ...r });
    });
    // v3: "Thu chi hộ" and "Vay nợ" categories (+ optional Transaction.person, no index needed).
    this.version(3).stores({}).upgrade(async (tx) => {
      const cats = tx.table('categories');
      for (const c of DEFAULT_CATEGORIES) if (!(await cats.get(c.id))) await cats.add(c);
    });
    // v4: accounts (several bank accounts + the cash wallet); every transaction gets accountId.
    this.version(4)
      .stores({
        transactions: '++id, source, accountId, datetime, categoryId, dedupeKey, [source+datetime]',
        accounts: 'id, type, order',
      })
      .upgrade(async (tx) => {
        const cats = tx.table('categories');
        for (const c of DEFAULT_CATEGORIES) if (!(await cats.get(c.id))) await cats.add(c);
        const cashInitial = ((await tx.table('settings').get('cashInitial'))?.value as number) ?? 0;
        const { accounts, transactions } = deriveAccounts(await tx.table('transactions').toArray(), cashInitial);
        await tx.table('accounts').bulkAdd(accounts);
        await tx.table('transactions').bulkPut(transactions);
      });
    // v5: user-created accounts for any bank / e-wallet; VCB accounts from v4 get bankId 'vcb'.
    this.version(5)
      .stores({})
      .upgrade(async (tx) => {
        await tx
          .table('accounts')
          .toCollection()
          .modify((a: Account) => {
            if (a.type === 'bank' && !a.bankId) a.bankId = 'vcb';
          });
      });
    // v6: monthly recurring items and the occurrences already recorded/skipped (new tables only).
    this.version(6).stores({
      recurring: 'id, accountId, categoryId',
      recurringMarks: 'key, recurringId',
    });
    // v7: a learned rule per counterparty AND direction, so `pattern` is no longer unique.
    this.version(7).stores({ rules: '++id, pattern, categoryId' });
    this.on('populate', (tx) => {
      tx.table('categories').bulkAdd(DEFAULT_CATEGORIES);
      tx.table('rules').bulkAdd(DEFAULT_RULES.map((r) => ({ ...r })));
      tx.table('accounts').add(cashAccount());
    });
  }
}

export const db = new MoneyDB();

export async function getSetting<T>(key: string, fallback: T, d: MoneyDB = db): Promise<T> {
  const s = await d.settings.get(key);
  return (s?.value as T) ?? fallback;
}

export function setSetting(key: string, value: unknown, d: MoneyDB = db) {
  return d.settings.put({ key, value });
}

/** Ask the browser not to evict our IndexedDB (iOS home-screen apps usually get this). */
export async function requestPersistence(): Promise<boolean> {
  try {
    if (navigator.storage?.persist) return await navigator.storage.persist();
  } catch {
    /* ignore */
  }
  return false;
}
