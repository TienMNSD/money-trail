// Multiple accounts (phase 1): several VCB accounts + the cash wallet as an account,
// auto-created bank accounts, auto-paired transfers between own accounts.
import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach } from 'vitest';
import { MoneyDB } from '../src/core/db';
import { importAs } from './helpers';
import { parseVcbText } from '../src/core/vcbParser';
import { accountBalances, bankGaps, totals } from '../src/core/stats';
import { createBackup, parseBackup, restoreBackup } from '../src/core/backup';
import { CASH_ACCOUNT, bankAccountId, mergeAccounts } from '../src/core/accounts';
import { learnCategory } from '../src/core/learn';
import { INTERNAL_CATEGORY, WITHDRAW_CATEGORY } from '../src/core/categories';
import type { Transaction } from '../src/core/types';

(globalThis as any).CustomEvent ??= class<T> extends Event {
  detail: T;
  constructor(type: string, init?: CustomEventInit<T>) {
    super(type, init);
    this.detail = init?.detail as T;
  }
};

const A1 = '0123456789012';
const A2 = '0987654321098';
const card = (acct: string, amt: string, dt: string, bal: string, memo = 'x') =>
  `S6 du TK VCB ${acct} ${amt} VND luc ${dt}. S6 du ${bal} VND. Ref MBVCB.${dt.replace(/\D/g, '')}${acct.slice(-2)}.${memo}\n`;
// A second card so the one under test is not the (possibly cut-off) last card.
const filler = (acct: string) => card(acct, '-1', '01-12-2026 00:00:00', '1');

let db: MoneyDB;
let n = 0;
beforeEach(async () => {
  db = new MoneyDB('acct-' + n++);
  await db.open();
});

describe('accounts', () => {
  it('a new database has the cash account', async () => {
    expect(await db.accounts.get(CASH_ACCOUNT)).toMatchObject({ type: 'cash', initialBalance: 0 });
  });

  it('imported transactions are tagged with the account they were imported into', async () => {
    const r = await importAs(db, parseVcbText(card(A1, '-40,000', '15-12-2026 12:00:00', '1,000,000') + card(A2, '+5,000', '15-12-2026 11:00:00', '5,000')));
    expect(r.added.map((t) => t.accountId).sort()).toEqual([bankAccountId(A1), bankAccountId(A2)].sort());
  });

  it('renaming an account survives later imports', async () => {
    await importAs(db, parseVcbText(card(A1, '-40,000', '15-12-2026 12:00:00', '1,000,000')));
    await db.accounts.update(bankAccountId(A1), { name: 'VCB Lương' });
    await importAs(db, parseVcbText(card(A1, '-1,000', '16-12-2026 12:00:00', '999,000')));
    expect((await db.accounts.get(bankAccountId(A1)))!.name).toBe('VCB Lương');
  });

  it('balance per account: bank = latest balance of that account, cash = initial + cash moves', async () => {
    await importAs(
      db,
      parseVcbText(
        card(A1, '-40,000', '15-12-2026 12:00:00', '1,000,000') +
          card(A2, '+5,000', '16-12-2026 11:00:00', '5,000') +
          card(A1, '-500,000', '14-12-2026 12:00:00', '1,040,000', 'RUT TIEN ATM'),
      ),
    );
    await db.accounts.update(CASH_ACCOUNT, { initialBalance: 100000 });
    await db.transactions.add({ source: 'cash', accountId: CASH_ACCOUNT, amount: -30000, datetime: '2026-12-15T08:00:00', memo: '', categoryId: 'an-uong', createdAt: 0, updatedAt: 0 });
    const all = await db.transactions.toArray();
    const balances = Object.fromEntries(accountBalances(all, await db.accounts.toArray()).map((b) => [b.account.id, b.balance]));
    expect(balances).toEqual({ [bankAccountId(A1)]: 1000000, [bankAccountId(A2)]: 5000, [CASH_ACCOUNT]: 100000 - 30000 + 500000 });
  });

  it('balance chains are checked per account (no false gaps across accounts)', async () => {
    await importAs(db, parseVcbText(card(A1, '-40,000', '15-12-2026 12:00:00', '1,000,000') + card(A2, '+5,000', '15-12-2026 11:00:00', '5,000') + card(A1, '-1', '15-12-2026 10:00:00', '1,040,000')));
    expect(bankGaps(await db.transactions.toArray()).size).toBe(0);
  });
});

describe('transfers between own accounts', () => {
  it('pairs out of A + in to B, same amount, within 10 minutes; excluded from totals', async () => {
    const r = await importAs(db, parseVcbText(card(A1, '-2,000,000', '15-12-2026 09:00:00', '1,000,000') + filler(A1)));
    expect(r.paired).toBe(0);
    // The other side arrives in a later screenshot.
    const r2 = await importAs(db, parseVcbText(card(A2, '+2,000,000', '15-12-2026 09:03:00', '2,500,000') + filler(A2)));
    expect(r2.paired).toBe(1);
    const both = (await db.transactions.toArray()).filter((t) => Math.abs(t.amount) === 2000000);
    expect(both.map((t) => t.categoryId)).toEqual([INTERNAL_CATEGORY, INTERNAL_CATEGORY]);
    const cats = new Map((await db.categories.toArray()).map((c) => [c.id, c]));
    expect(totals(both, cats)).toEqual({ income: 0, expense: 0, net: 0 });
  });

  it('does not pair within the same account, over 10 minutes, or a manually categorized side', async () => {
    await importAs(db, parseVcbText(card(A1, '-100,000', '15-12-2026 09:00:00', '1,000,000') + card(A1, '+100,000', '15-12-2026 09:01:00', '1,100,000') + filler(A1)));
    await importAs(db, parseVcbText(card(A2, '+100,000', '15-12-2026 09:20:00', '100,000') + filler(A2)));
    const r = await importAs(db, parseVcbText(card(A1, '-300,000', '16-12-2026 09:00:00', '800,000') + filler(A1)));
    await db.transactions.update(r.added.find((t) => t.amount === -300000)!.id!, { categoryId: 'gia-dinh', categoryManual: true });
    const r2 = await importAs(db, parseVcbText(card(A2, '+300,000', '16-12-2026 09:01:00', '400,000') + filler(A2)));
    expect(r2.paired).toBe(0);
    const all = await db.transactions.toArray();
    expect(all.filter((t) => t.categoryId === INTERNAL_CATEGORY)).toHaveLength(0);
  });

  it('each transaction is paired at most once', async () => {
    await importAs(db, parseVcbText(card(A1, '-50,000', '15-12-2026 09:00:00', '1,000,000') + filler(A1)));
    const r = await importAs(db, parseVcbText(card(A2, '+50,000', '15-12-2026 09:01:00', '50,000') + card(A2, '+50,000', '15-12-2026 09:02:00', '100,000') + filler(A2)));
    expect(r.paired).toBe(1);
    expect((await db.transactions.toArray()).filter((t) => t.categoryId === INTERNAL_CATEGORY)).toHaveLength(2);
  });

  it('a withdrawal is not mistaken for an internal transfer', async () => {
    const r = await importAs(db, parseVcbText(card(A1, '-500,000', '15-12-2026 09:00:00', '1,000,000', 'RUT TIEN ATM') + filler(A1)));
    expect(r.added.find((t) => t.amount === -500000)!.categoryId).toBe(WITHDRAW_CATEGORY);
  });
});

describe('upgrade and backup compatibility (v3 -> v4)', () => {
  const v3Stores = {
    transactions: '++id, source, datetime, categoryId, dedupeKey, [source+datetime]',
    categories: 'id, kind, order',
    rules: '++id, &pattern, categoryId',
    budgets: 'id',
    settings: 'key',
    images: 'hash',
  };
  const v3Tx = (p: Partial<Transaction>) => ({ amount: -1, datetime: '2026-12-15T10:00:00', memo: '', categoryId: null, createdAt: 0, updatedAt: 0, ...p });

  it('a v3 database gets accounts derived from its transactions, and every transaction tagged', async () => {
    const Dexie = (await import('dexie')).default;
    const name = 'acct-upgrade';
    const old = new Dexie(name);
    old.version(3).stores(v3Stores);
    await old.open();
    await old.table('transactions').bulkAdd([
      v3Tx({ source: 'bank', account: A1 }),
      v3Tx({ source: 'bank', account: A2 }),
      v3Tx({ source: 'cash' }),
    ]);
    await old.table('settings').put({ key: 'cashInitial', value: 250000 });
    old.close();
    const up = new MoneyDB(name);
    await up.open();
    expect((await up.accounts.toArray()).map((a) => a.id).sort()).toEqual([bankAccountId(A2), bankAccountId(A1), CASH_ACCOUNT].sort());
    expect((await up.accounts.get(CASH_ACCOUNT))!.initialBalance).toBe(250000);
    expect((await up.transactions.toArray()).map((t) => t.accountId).sort()).toEqual([bankAccountId(A2), bankAccountId(A1), CASH_ACCOUNT].sort());
    expect(await up.categories.get(INTERNAL_CATEGORY)).toBeTruthy();
  });

  it('a v3 backup file (no accounts table) restores with derived accounts', async () => {
    const b = await createBackup(db);
    const v3 = {
      ...b,
      dbVersion: 3,
      data: {
        transactions: [v3Tx({ id: 1, source: 'bank', account: A1 }), v3Tx({ id: 2, source: 'cash' })],
        categories: b.data.categories.filter((c) => c.id !== INTERNAL_CATEGORY),
        rules: b.data.rules,
        budgets: [],
        settings: [{ key: 'cashInitial', value: 70000 }],
        images: [],
      },
    };
    await restoreBackup(db, parseBackup(JSON.stringify(v3), db.verno));
    expect((await db.accounts.get(CASH_ACCOUNT))!.initialBalance).toBe(70000);
    expect(await db.accounts.get(bankAccountId(A1))).toBeTruthy();
    expect((await db.transactions.toArray()).every((t) => !!t.accountId)).toBe(true);
    expect(await db.categories.get(INTERNAL_CATEGORY)).toBeTruthy();
  });

  it('accounts survive a backup round-trip', async () => {
    await importAs(db, parseVcbText(card(A1, '-40,000', '15-12-2026 12:00:00', '1,000,000')));
    await db.accounts.update(bankAccountId(A1), { name: 'VCB Lương' });
    const json = JSON.stringify(await createBackup(db));
    const other = new MoneyDB('acct-other-' + n++);
    await other.open();
    await restoreBackup(other, parseBackup(json, other.verno));
    expect((await other.accounts.get(bankAccountId(A1)))!.name).toBe('VCB Lương');
  });
});

describe('review fixes', () => {
  it('#1 completing a memo never un-pairs an internal transfer (no fake spending)', async () => {
    const cut = `S6 du TK VCB ${A1} -500,000 VND luc 15-12-2026 10:00:00. S6 du 1,000,000 VND. Ref MBVCB.1.NGUYEN VAN A chuyen`;
    await importAs(db, parseVcbText(cut));
    const r = await importAs(db, parseVcbText(card(A2, '+500,000', '15-12-2026 10:01:00', '600,000') + filler(A2)));
    expect(r.paired).toBe(1);
    const full = `S6 du TK VCB ${A1} -500,000 VND luc 15-12-2026 10:00:00. S6 du 1,000,000 VND. Ref MBVCB.1.NGUYEN VAN A chuyen tien sang TK khac\n` + filler(A1);
    await importAs(db, parseVcbText(full));
    const all = await db.transactions.toArray();
    const cats = new Map((await db.categories.toArray()).map((c) => [c.id, c]));
    expect(all.filter((t) => Math.abs(t.amount) === 500000).map((t) => t.categoryId)).toEqual([INTERNAL_CATEGORY, INTERNAL_CATEGORY]);
    expect(totals(all.filter((t) => Math.abs(t.amount) === 500000), cats).expense).toBe(0);
  });

  it('#2 "Chuyển giữa tài khoản" is never learned or suggested from rules', async () => {
    const r = await importAs(db, parseVcbText(card(A1, '-200,000', '15-12-2026 10:00:00', '1,000,000', 'NGUYEN VAN A chuyen tien.CT tu 1 NGUYEN VAN A toi 99 MOMO TOPUP') + filler(A1)));
    const t = r.added.find((x) => x.amount === -200000)!;
    expect(await learnCategory(db, t, INTERNAL_CATEGORY)).toBe(false);
    const r2 = await importAs(db, parseVcbText(card(A1, '-50,000', '16-12-2026 10:00:00', '950,000', 'NGUYEN VAN A chuyen tien.CT tu 1 NGUYEN VAN A toi 99 MOMO TOPUP') + filler(A1)));
    expect(r2.added.find((x) => x.amount === -50000)!.categoryId).not.toBe(INTERNAL_CATEGORY);
  });

  it('#3 merging an OCR-misread account moves its transactions and removes it', async () => {
    const wrong = '0123456789013';
    await importAs(db, parseVcbText(card(A1, '-40,000', '15-12-2026 12:00:00', '1,000,000') + card(wrong, '-1,000', '15-12-2026 13:00:00', '999,000')));
    await mergeAccounts(db, bankAccountId(wrong), bankAccountId(A1));
    expect(await db.accounts.get(bankAccountId(wrong))).toBeUndefined();
    const all = await db.transactions.toArray();
    expect(all.every((t) => t.accountId === bankAccountId(A1) && t.account === A1)).toBe(true);
    expect(bankGaps(all).size).toBe(0);
    // Re-importing the correct screenshot later is recognised as a duplicate.
    const again = await importAs(db, parseVcbText(card(A1, '-1,000', '15-12-2026 13:00:00', '999,000')));
    expect(again.added).toHaveLength(0);
  });

  it('#5 rejects a v4 backup whose transactions point to missing accounts', async () => {
    await importAs(db, parseVcbText(card(A1, '-40,000', '15-12-2026 12:00:00', '1,000,000')));
    const b = await createBackup(db);
    expect(() => parseBackup(JSON.stringify({ ...b, data: { ...b.data, accounts: [] } }), db.verno)).toThrow();
  });
});
