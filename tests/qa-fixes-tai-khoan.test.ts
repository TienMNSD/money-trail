// Bugs from qa/reports/tai-khoan-nhap-tay-2026-12-17.md, reproduced before the fix.
import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach } from 'vitest';
import { MoneyDB } from '../src/core/db';
import { addManual } from '../src/core/manual';
import { createAccount } from '../src/core/accounts';

let db: MoneyDB;
let n = 0;
beforeEach(async () => {
  db = new MoneyDB('qafix2-' + n++);
  await db.open();
});

describe('BUG-ACC-02: a transfer category that does not fit the account is refused', () => {
  it('cash spending cannot be saved as "Rút tiền mặt" (it would vanish from Chi)', async () => {
    await expect(addManual(db, { accountId: 'cash', amount: -12000, datetime: '2026-12-10T10:00:00', categoryId: 'rut-tien-mat' })).rejects.toThrow();
    await expect(addManual(db, { accountId: 'cash', amount: 12000, datetime: '2026-12-10T10:00:00', categoryId: 'nop-tien-mat' })).rejects.toThrow();
    expect(await db.transactions.count()).toBe(0);
  });
  it('the same categories on a bank account still work', async () => {
    await db.accounts.add({ id: 'acc-b', name: 'B', type: 'bank', bankId: 'vcb', initialBalance: 0, order: 1 });
    await expect(addManual(db, { accountId: 'acc-b', amount: -12000, datetime: '2026-12-10T10:00:00', categoryId: 'rut-tien-mat' })).resolves.toBeTruthy();
  });
});

describe('BUG-ACC-01: an account name of only spaces is refused', () => {
  it('createAccount throws', async () => {
    await expect(createAccount(db, { bankId: 'vcb', name: '   ', initialBalance: 0 })).rejects.toThrow();
  });
});

describe('OBS-DMPL-01: restoring a pre-v2 backup after a fresh install', () => {
  it('default rules added by the migration do not collide with rule ids in the file', async () => {
    const { parseBackup, restoreBackup } = await import('../src/core/backup');
    // a phone upgrading from v1 runs the v2 step (rules.add on the DEFAULT_RULES objects) in this session
    const Dexie = (await import('dexie')).default;
    (globalThis as any).CustomEvent ??= class<T> extends Event {
      detail: T | undefined;
      constructor(type: string, init?: CustomEventInit<T>) { super(type, init); this.detail = init?.detail; }
    };
    const name = 'qafix2-v1-' + n++;
    const old = new Dexie(name);
    old.version(1).stores({ transactions: '++id, source, datetime, categoryId, dedupeKey, [source+datetime]', categories: 'id, kind, order', rules: '++id, &pattern, categoryId', budgets: 'id', settings: 'key', images: 'hash' });
    await old.open();
    old.close();
    await new MoneyDB(name).open();
    const fresh = new MoneyDB('qafix2-fresh-' + n++);
    await fresh.open();
    const file = {
      app: 'money-trail', format: 1, dbVersion: 1, exportedAt: '2026-01-01T00:00:00Z',
      data: {
        transactions: [], categories: [], budgets: [], settings: [], images: [],
        rules: [{ id: 1, pattern: 'pho bo', categoryId: 'an-uong', learned: true, updatedAt: 1 }, { id: 2, pattern: 'bun cha', categoryId: 'an-uong', learned: true, updatedAt: 1 }],
      },
    };
    await expect(restoreBackup(fresh, parseBackup(JSON.stringify(file), fresh.verno))).resolves.toBeUndefined();
    expect(await fresh.rules.where('pattern').equals('pho bo').count()).toBe(1);
  });
});

describe('BUG-BCNS-01: "Chi theo ngày" uses net spending like the totals', () => {
  it('a refund lowers its own day, and the days add up to Chi', async () => {
    const { dailyExpense, totals } = await import('../src/core/stats');
    const { DEFAULT_CATEGORIES } = await import('../src/core/categories');
    const cats = new Map(DEFAULT_CATEGORIES.map((c) => [c.id, c]));
    const t = (amount: number, day: string, categoryId: string) => ({
      source: 'cash' as const, accountId: 'cash', amount, datetime: `2026-12-${day}T10:00:00`, memo: '', categoryId, createdAt: 0, updatedAt: 0,
    });
    const txs = [t(-500000, '09', 'mua-sam'), t(200000, '10', 'mua-sam'), t(-30000, '10', 'an-uong'), t(-70000, '11', 'an-uong'), t(-1000000, '11', 'rut-tien-mat')];
    const d = dailyExpense(txs, cats, '2026-12');
    expect(d).toHaveLength(31);
    expect([d[8], d[9], d[10]]).toEqual([500000, -170000, 70000]);
    expect(d.reduce((a, b) => a + b, 0)).toBe(totals(txs, cats).expense);
  });
});

describe('Group 5 follow-ups (qa/reports/sao-luu-khoi-phuc-2026-12-17.md)', () => {
  async function file(mut: (b: any) => void) {
    const { createBackup } = await import('../src/core/backup');
    await addManual(db, { accountId: 'cash', amount: -1000, datetime: '2026-12-10T10:00:00', categoryId: 'an-uong' });
    await addManual(db, { accountId: 'cash', amount: -2000, datetime: '2026-12-11T10:00:00', categoryId: 'an-uong' });
    const b = JSON.parse(JSON.stringify(await createBackup(db)));
    mut(b);
    return JSON.stringify(b);
  }
  it('BUG-SLKP-01: a date that does not exist is refused', async () => {
    const { parseBackup } = await import('../src/core/backup');
    const text = await file((b) => (b.data.transactions[0].datetime = '2026-13-45T25:61:59'));
    expect(() => parseBackup(text, db.verno)).toThrow('File sao lưu bị hỏng (ngày giờ giao dịch)');
  });
  it('two transactions with the same id are refused before anything is replaced', async () => {
    const { parseBackup } = await import('../src/core/backup');
    const text = await file((b) => (b.data.transactions[1].id = b.data.transactions[0].id));
    expect(() => parseBackup(text, db.verno)).toThrow('File sao lưu bị hỏng (');
  });
  it('the second warning says plainly how many rows are lost', async () => {
    const { fewerTransactionsWarning } = await import('../src/core/backup');
    const w = fewerTransactionsWarning(120, 300)!;
    expect(w).toContain('File này có 120 giao dịch');
    expect(w).toContain('đang có 300');
    expect(w).toContain('mất 180 giao dịch');
  });
});
