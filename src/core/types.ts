export type Source = 'bank' | 'cash';
export type CategoryKind = 'expense' | 'income' | 'transfer';

export interface Transaction {
  id?: number;
  source: Source;
  /** Signed amount in VND: negative = money out of this source. */
  amount: number;
  /** Local datetime, ISO without timezone: 2026-12-15T12:53:41 */
  datetime: string;
  memo: string;
  categoryId: string | null;
  note?: string;
  // bank-only fields
  account?: string;
  balance?: number | null;
  ref?: string;
  counterparty?: string;
  dedupeKey?: string;
  /** Memo may be cut off at the bottom of the screenshot; filled in by a later import. */
  partial?: boolean;
  /** User picked the category by hand: never auto-change it. */
  categoryManual?: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface Category {
  id: string;
  name: string;
  icon: string;
  kind: CategoryKind;
  color: string;
  order: number;
}

export interface Rule {
  id?: number;
  /** Lower-case, diacritics-free substring matched against counterparty + memo. */
  pattern: string;
  categoryId: string;
  learned: boolean;
  updatedAt: number;
}

export interface Budget {
  /** 'total' or a category id. Limit applies every month. */
  id: string;
  limit: number;
}

export interface Setting {
  key: string;
  value: unknown;
}

export interface ImportedImage {
  hash: string;
  importedAt: number;
  found: number;
}
