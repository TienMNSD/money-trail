import Dexie, { type Table } from 'dexie';
import type { Budget, Category, ImportedImage, Rule, Setting, Transaction } from './types';
import { DEFAULT_CATEGORIES, DEFAULT_RULES } from './categories';

export class MoneyDB extends Dexie {
  transactions!: Table<Transaction, number>;
  categories!: Table<Category, string>;
  rules!: Table<Rule, number>;
  budgets!: Table<Budget, string>;
  settings!: Table<Setting, string>;
  images!: Table<ImportedImage, string>;

  constructor(name = 'where-money-go') {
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
      for (const r of DEFAULT_RULES) if (!(await rules.where('pattern').equals(r.pattern).first())) await rules.add(r);
    });
    this.on('populate', (tx) => {
      tx.table('categories').bulkAdd(DEFAULT_CATEGORIES);
      tx.table('rules').bulkAdd(DEFAULT_RULES);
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
