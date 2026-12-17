export type Source = 'bank' | 'cash';
export type CategoryKind = 'expense' | 'income' | 'transfer';

export interface Transaction {
  id?: number;
  source: Source;
  /** Account id (see core/accounts.ts). Set on every transaction from DB v4 on. */
  accountId?: string;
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
  /** Who the loan is with (only for the Vay nợ category). */
  person?: string;
  /** Date inferred (balance chain) or picked by the user, not read from the screenshot: a later screenshot showing the real date corrects it. */
  dateGuessed?: boolean;
  /** User picked the category by hand: never auto-change it. */
  categoryManual?: boolean;
  /** Id of the other row of a transfer between own accounts (hand-entered, or paired from screenshots). */
  transferPeer?: number;
  createdAt: number;
  updatedAt: number;
}

export interface Account {
  /** 'cash' or `vcb-<account number>` */
  id: string;
  name: string;
  type: Source;
  /** Bank / e-wallet id from core/banks.ts (non-cash accounts). */
  bankId?: string;
  /** Legacy (v4): 'VCB'. Replaced by bankId. */
  bank?: string;
  /** Account number: full (learned from the first screenshot) or the last digits the user typed. */
  number?: string;
  /** Balance when the account was added in the app (the user's "số dư hiện tại"). */
  initialBalance: number;
  /** Free label, e.g. "Chi tiêu", "Nhận lương", "Tiết kiệm". */
  purpose?: string;
  /** Hidden accounts keep their history but are not shown on Home or in pickers. */
  hidden?: boolean;
  order: number;
}

export interface Category {
  id: string;
  name: string;
  icon: string;
  kind: CategoryKind;
  color: string;
  order: number;
  /** Hidden: not offered in pickers or by auto-categorizing; past transactions keep it. */
  hidden?: boolean;
}

export interface Rule {
  id?: number;
  /** Lower-case, diacritics-free substring matched against counterparty + memo. */
  pattern: string;
  categoryId: string;
  learned: boolean;
  /** Learned rules only: apply only to money in the same direction they were learned from. */
  direction?: 'in' | 'out';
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

/** A monthly recurring income/expense the app reminds about (never recorded automatically). */
export interface Recurring {
  id: string;
  name: string;
  /** Positive VND; the direction gives the sign of the recorded transaction. */
  amount: number;
  direction: 'in' | 'out';
  categoryId: string;
  accountId: string;
  /** Day of month 1–31; shorter months use their last day. */
  day: number;
  /** First month reminded, YYYY-MM. */
  startMonth: string;
  /** Every N months (1–12) counted from startMonth; missing = 1 (items saved before this field). */
  interval?: number;
  /** Set when the schedule (interval/start) of an item with handled occurrences changes: nothing due before this date (YYYY-MM-DD) is reminded. */
  scheduleFrom?: string;
  active: boolean;
  /** Last pause (YYYY-MM-DD) and the resume after it: occurrences due in [pausedFrom, activeFrom) are not reminded. */
  pausedFrom?: string;
  activeFrom?: string;
  /** Required for the "Vay nợ" category. */
  person?: string;
  createdAt: number;
}

/** One handled occurrence of a recurring item: key `<recurringId>|YYYY-MM`. */
export interface RecurringMark {
  key: string;
  recurringId: string;
  status: 'recorded' | 'skipped';
  txId?: number;
  at: number;
}
