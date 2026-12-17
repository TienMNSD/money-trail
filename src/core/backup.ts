import type { MoneyDB } from './db';
import type { Account, Budget, Category, ImportedImage, Recurring, RecurringMark, Rule, Setting, Transaction } from './types';
import { deriveAccounts } from './accounts';
import { repairCreatedAt } from './reminder';
import { realDate } from './importer';
import { DEFAULT_CATEGORIES, DEFAULT_RULES } from './categories';

const APP = 'money-trail';
const FORMAT = 1;

export interface Backup {
  app: typeof APP;
  format: number;
  /** Dexie schema version the data was exported from. */
  dbVersion: number;
  exportedAt: string;
  data: {
    transactions: Transaction[];
    categories: Category[];
    rules: Rule[];
    budgets: Budget[];
    settings: Setting[];
    images: ImportedImage[];
    accounts: Account[];
    recurring: Recurring[];
    recurringMarks: RecurringMark[];
  };
}

const TABLES = ['transactions', 'categories', 'rules', 'budgets', 'settings', 'images', 'accounts', 'recurring', 'recurringMarks'] as const;

export async function createBackup(db: MoneyDB): Promise<Backup> {
  return db.transaction('r', TABLES.map((t) => db.table(t)), async () => ({
    app: APP,
    format: FORMAT,
    dbVersion: db.verno,
    exportedAt: new Date().toISOString(),
    data: {
      transactions: await db.transactions.toArray(),
      categories: await db.categories.toArray(),
      rules: await db.rules.toArray(),
      budgets: await db.budgets.toArray(),
      settings: await db.settings.toArray(),
      images: await db.images.toArray(),
      accounts: await db.accounts.toArray(),
      recurring: await db.recurring.toArray(),
      recurringMarks: await db.recurringMarks.toArray(),
    },
  }));
}

/** Parse and validate a backup file. Throws an Error with a user-facing (Vietnamese) message. */
export function parseBackup(text: string, currentDbVersion = Infinity): Backup {
  let b: any;
  try {
    b = JSON.parse(text);
  } catch {
    throw new Error('File không phải file sao lưu hợp lệ (không đọc được JSON).');
  }
  if (b?.app !== APP || typeof b.format !== 'number') throw new Error('Đây không phải file sao lưu của app Money Trail.');
  if (b.format > FORMAT || !(b.dbVersion <= currentDbVersion))
    throw new Error('File sao lưu được tạo từ phiên bản app mới hơn. Hãy cập nhật app trước.');
  for (const t of TABLES) {
    // Backups from before v4 have no accounts table; migrateBackup derives it.
    if (t === 'accounts' && b.dbVersion < 4 && b.data && b.data.accounts === undefined) continue;
    // Backups from before v6 have no recurring items; migrateBackup adds empty tables.
    if ((t === 'recurring' || t === 'recurringMarks') && b.dbVersion < 6 && b.data && b.data[t] === undefined) continue;
    if (!Array.isArray(b.data?.[t])) throw new Error(`File sao lưu bị thiếu dữ liệu (${t}).`);
  }
  const badTx = b.data.transactions.find(
    (t: any) =>
      typeof t?.amount !== 'number' ||
      typeof t.datetime !== 'string' ||
      (t.source !== 'bank' && t.source !== 'cash'),
  );
  if (badTx) throw new Error('File sao lưu có giao dịch bị hỏng.');
  if (b.dbVersion >= 4) {
    const ids = new Set(b.data.accounts.map((a: any) => a?.id));
    if (!ids.has('cash') || b.data.transactions.some((t: any) => !ids.has(t.accountId)))
      throw new Error('File sao lưu bị hỏng (thiếu tài khoản).');
  }
  if (b.dbVersion >= 6) {
    const accIds = new Set(b.data.accounts.map((a: any) => a?.id));
    const catIds = new Set(b.data.categories.map((c: any) => c?.id));
    const badItem = (r: any) =>
      typeof r?.id !== 'string' ||
      !accIds.has(r.accountId) ||
      !catIds.has(r.categoryId) ||
      !Number.isInteger(r.day) || r.day < 1 || r.day > 31 ||
      !Number.isInteger(r.amount) || r.amount <= 0 ||
      !/^\d{4}-\d{2}$/.test(r.startMonth ?? '') ||
      (r.interval !== undefined && (!Number.isInteger(r.interval) || r.interval < 1 || r.interval > 12));
    if (b.data.recurring.some(badItem) || b.data.recurringMarks.some((m: any) => typeof m?.key !== 'string'))
      throw new Error('File sao lưu bị hỏng (khoản cố định).');
  }
  return checkMigrated(migrateBackup(b as Backup));
}

const DATETIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/;

/**
 * Deeper checks once the file has the current shape (older files get their default categories
 * first): a hand-edited file must not slip in rows that break balances or vanish from reports.
 */
function checkMigrated(b: Backup): Backup {
  const fail = (what: string) => {
    throw new Error(`File sao lưu bị hỏng (${what}).`);
  };
  const catIds = new Set(b.data.categories.map((c) => c?.id));
  const txIds = new Set(b.data.transactions.map((t) => t.id));
  // Two rows with one id would make the restore fail half-way (it rolls back, but with a raw error).
  if (txIds.size !== b.data.transactions.length) fail('giao dịch trùng mã');
  for (const t of b.data.transactions) {
    if (!DATETIME.test(t.datetime) || !realDate(t.datetime)) fail('ngày giờ giao dịch');
    if (!Number.isInteger(t.amount) || t.amount === 0) fail('số tiền giao dịch');
    if (t.categoryId != null && !catIds.has(t.categoryId)) fail('danh mục của giao dịch');
    if (t.transferPeer != null && (!txIds.has(t.transferPeer) || t.transferPeer === t.id)) fail('liên kết chuyển tiền');
  }
  if (b.data.accounts.some((a) => !Number.isInteger(a?.initialBalance))) fail('số dư ban đầu của tài khoản');
  return b;
}

/** Restoring a file with fewer transactions than now: likely an old file picked by mistake. */
export function fewerTransactionsWarning(inFile: number, now: number): string | null {
  if (inFile >= now) return null;
  return `File này có ${inFile} giao dịch, trong khi máy đang có ${now}. Khôi phục sẽ mất ${now - inFile} giao dịch và không hoàn tác được. Có thể bạn chọn nhầm file cũ: nên xuất sao lưu dữ liệu hiện tại trước. Vẫn khôi phục?`;
}

/**
 * Bring an older backup up to the current schema, mirroring the Dexie upgrades in db.ts
 * (restoring writes data directly, so those upgrades never run on it).
 */
function migrateBackup(b: Backup): Backup {
  const addMissingCategories = () => {
    const catIds = new Set(b.data.categories.map((c) => c.id));
    b.data.categories.push(...DEFAULT_CATEGORIES.filter((c) => !catIds.has(c.id)));
  };
  if (b.dbVersion < 2) {
    // v2: new default categories and rules, added without touching user edits.
    addMissingCategories();
    const patterns = new Set(b.data.rules.map((r) => r.pattern));
    b.data.rules.push(...DEFAULT_RULES.filter((r) => !patterns.has(r.pattern)).map(({ id: _id, ...r }) => r));
    b.dbVersion = 2;
  }
  if (b.dbVersion < 3) {
    // v3: "Thu chi hộ" and "Vay nợ" categories only (rules the user deleted stay deleted).
    addMissingCategories();
    b.dbVersion = 3;
  }
  if (b.dbVersion < 4) {
    // v4: accounts, derived from the transactions; "Chuyển giữa tài khoản" category.
    addMissingCategories();
    const cashInitial = (b.data.settings.find((s) => s.key === 'cashInitial')?.value as number) ?? 0;
    b.data.accounts = deriveAccounts(b.data.transactions, cashInitial).accounts;
    b.dbVersion = 4;
  }
  if (b.dbVersion < 5) {
    // v5: accounts carry bankId; v4 bank accounts were all Vietcombank.
    for (const a of b.data.accounts) if (a.type === 'bank' && !a.bankId) a.bankId = 'vcb';
    b.dbVersion = 5;
  }
  if (b.dbVersion < 6) {
    // v6: recurring items (none before).
    b.data.recurring ??= [];
    b.data.recurringMarks ??= [];
    b.dbVersion = 6;
  }
  if (b.dbVersion < 7) {
    // v7: only the rules index changed (pattern no longer unique); transferPeer is optional.
    b.dbVersion = 7;
  }
  return b;
}

/** Replace ALL data with the backup, atomically: on any error nothing is changed. */
export async function restoreBackup(db: MoneyDB, b: Backup): Promise<void> {
  await db.transaction('rw', TABLES.map((t) => db.table(t)), async () => {
    for (const t of TABLES) {
      await db.table(t).clear();
      await db.table(t).bulkAdd(b.data[t]);
    }
    // Restoring means the app is already set up and just backed up (older files lack these keys;
    // without them the first-run guide would pop up over the restore result).
    const now = Date.now();
    await repairCreatedAt(db, now);
    await db.settings.bulkPut([
      { key: 'onboardingDone', value: true },
      { key: 'lastBackupAt', value: now },
      // The restored file is the backup we now have: compare the next export against it.
      { key: 'lastBackupTxCount', value: b.data.transactions.length },
    ]);
  });
}

/** Tables whose content is in the backup file; settings are left out (writing "backed up" changes them). */
const SIGNED_TABLES = TABLES.filter((t) => t !== 'settings');

/**
 * Fingerprint of everything a backup file contains except settings. A prepared file whose
 * fingerprint no longer matches the live data is stale and must not be delivered.
 */
export function contentSignature(data: Backup['data']): string {
  const s = JSON.stringify(SIGNED_TABLES.map((t) => data[t]));
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (Math.imul(31, h) + s.charCodeAt(i)) | 0;
  return `${s.length}:${h >>> 0}`;
}

/** contentSignature of the data as it is in the database now. */
export async function backupSignature(db: MoneyDB): Promise<string> {
  return contentSignature((await createBackup(db)).data);
}
