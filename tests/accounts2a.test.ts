// Phase 2a: user-created accounts (any bank / e-wallet), import into a chosen account only,
// manual entries and transfers for any account.
import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach } from 'vitest';
import { MoneyDB } from '../src/core/db';
import { importParsed } from '../src/core/importer';
import { parseVcbText } from '../src/core/vcbParser';
import { accountBalances, totals } from '../src/core/stats';
import { createBackup, parseBackup, restoreBackup } from '../src/core/backup';
import { CASH_ACCOUNT, createAccount, deleteAccount, mergeAccounts } from '../src/core/accounts';
import { addManual, addTransfer } from '../src/core/manual';
import { BANKS, bankById, canReadScreenshots } from '../src/core/banks';
import { INTERNAL_CATEGORY } from '../src/core/categories';

(globalThis as any).CustomEvent ??= class<T> extends Event {
  detail: T;
  constructor(type: string, init?: CustomEventInit<T>) {
    super(type, init);
    this.detail = init?.detail as T;
  }
};

const A1 = '0123456789012';
const card = (acct: string, amt: string, dt: string, bal: string, memo = 'x') =>
  `S6 du TK VCB ${acct} ${amt} VND luc ${dt}. S6 du ${bal} VND. Ref MBVCB.${dt.replace(/\D/g, '')}.${memo}\n`;
const filler = (acct: string) => card(acct, '-1', '01-12-2026 00:00:00', '1');

let db: MoneyDB;
let n = 0;
beforeEach(async () => {
  db = new MoneyDB('a2a-' + n++);
  await db.open();
});

describe('banks', () => {
  it('has Vietcombank (screenshots readable) and e-wallets; ids are unique', () => {
    expect(bankById('vcb')?.short).toBe('Vietcombank');
    expect(canReadScreenshots('vcb')).toBe(true);
    expect(BANKS.some((b) => b.group === 'wallet')).toBe(true);
    expect(new Set(BANKS.map((b) => b.id)).size).toBe(BANKS.length);
    expect(canReadScreenshots('mb')).toBe(false); // a bank without a screenshot reader yet
  });
});

describe('creating and deleting accounts', () => {
  it('a new database only has the cash account', async () => {
    expect((await db.accounts.toArray()).map((a) => a.id)).toEqual([CASH_ACCOUNT]);
  });

  it('createAccount stores bank, name, opening balance, purpose and optional last digits', async () => {
    const a = await createAccount(db, { bankId: 'vcb', name: 'VCB Lương', initialBalance: 2000000, purpose: 'Nhận lương', number: '9012' });
    const b = await createAccount(db, { bankId: 'vcb', name: 'Vietcombank', initialBalance: 0 });
    expect(a.id).not.toBe(b.id);
    expect(await db.accounts.get(a.id)).toMatchObject({ type: 'bank', bankId: 'vcb', name: 'VCB Lương', initialBalance: 2000000, purpose: 'Nhận lương', number: '9012' });
    expect(b.order).toBeGreaterThan(a.order);
  });

  it('an account with transactions cannot be deleted; an empty one can; cash never', async () => {
    const a = await createAccount(db, { bankId: 'mb', name: 'MB', initialBalance: 0 });
    const b = await createAccount(db, { bankId: 'mb', name: 'MB 2', initialBalance: 0 });
    await addManual(db, { accountId: a.id, amount: -10000, datetime: '2026-12-15T10:00:00', categoryId: 'an-uong' });
    await expect(deleteAccount(db, a.id)).rejects.toThrow();
    await deleteAccount(db, b.id);
    expect(await db.accounts.get(b.id)).toBeUndefined();
    await expect(deleteAccount(db, CASH_ACCOUNT)).rejects.toThrow();
  });
});

describe('importing into a chosen account', () => {
  it('never creates accounts; tags the chosen account; saves the full number on first import', async () => {
    const a = await createAccount(db, { bankId: 'vcb', name: 'VCB', initialBalance: 0 });
    const r = await importParsed(db, parseVcbText(card(A1, '-40,000', '15-12-2026 12:00:00', '1,000,000') + filler(A1)), a.id);
    expect(r.added.every((t) => t.accountId === a.id)).toBe(true);
    expect((await db.accounts.toArray()).length).toBe(2);
    expect((await db.accounts.get(a.id))!.number).toBe(A1);
  });

  it('last digits typed by the user match the full number in the screenshot', async () => {
    const a = await createAccount(db, { bankId: 'vcb', name: 'VCB', initialBalance: 0, number: '9012' });
    const r = await importParsed(db, parseVcbText(card(A1, '-40,000', '15-12-2026 12:00:00', '1,000,000')), a.id);
    expect(r.added).toHaveLength(1);
  });

  it('a screenshot of another account is refused and nothing is saved', async () => {
    const a = await createAccount(db, { bankId: 'vcb', name: 'VCB Lương', initialBalance: 0, number: '0999' });
    await expect(importParsed(db, parseVcbText(card(A1, '-40,000', '15-12-2026 12:00:00', '1,000,000')), a.id)).rejects.toThrow(/9012/);
    expect(await db.transactions.count()).toBe(0);
  });

  it('a screenshot mixing two account numbers is refused', async () => {
    const a = await createAccount(db, { bankId: 'vcb', name: 'VCB', initialBalance: 0 });
    const mixed = card(A1, '-1,000', '15-12-2026 12:00:00', '1,000') + card('0987654321098', '-1,000', '15-12-2026 11:00:00', '5,000');
    await expect(importParsed(db, parseVcbText(mixed), a.id)).rejects.toThrow();
    expect(await db.transactions.count()).toBe(0);
  });

  it('refuses accounts whose bank has no screenshot reader, and the cash account', async () => {
    const mb = await createAccount(db, { bankId: 'mb', name: 'MB', initialBalance: 0 });
    const parsed = parseVcbText(card(A1, '-1,000', '15-12-2026 12:00:00', '1,000'));
    await expect(importParsed(db, parsed, mb.id)).rejects.toThrow();
    await expect(importParsed(db, parsed, CASH_ACCOUNT)).rejects.toThrow();
  });
});

describe('manual entries and transfers', () => {
  it('manual entry on any account; balance = opening + entries for accounts without screenshots', async () => {
    const mb = await createAccount(db, { bankId: 'mb', name: 'MB', initialBalance: 1000000 });
    const t = await addManual(db, { accountId: mb.id, amount: -50000, datetime: '2026-12-15T10:00:00', categoryId: 'an-uong', note: 'Phở' });
    expect(t).toMatchObject({ source: 'bank', accountId: mb.id, memo: 'Phở', note: 'Phở' });
    const bal = accountBalances(await db.transactions.toArray(), await db.accounts.toArray());
    expect(bal.find((b) => b.account.id === mb.id)!.balance).toBe(950000);
  });

  it('screenshot account: latest screenshot balance + manual entries after it', async () => {
    const a = await createAccount(db, { bankId: 'vcb', name: 'VCB', initialBalance: 777 });
    await importParsed(db, parseVcbText(card(A1, '-40,000', '15-12-2026 12:00:00', '1,000,000')), a.id);
    await addManual(db, { accountId: a.id, amount: -10000, datetime: '2026-12-15T09:00:00', categoryId: 'an-uong' }); // before: already in balance
    await addManual(db, { accountId: a.id, amount: -20000, datetime: '2026-12-16T09:00:00', categoryId: 'an-uong' }); // after
    const bal = accountBalances(await db.transactions.toArray(), await db.accounts.toArray());
    expect(bal.find((b) => b.account.id === a.id)!.balance).toBe(980000);
  });

  it('transfer between two accounts creates a pair excluded from totals and moves both balances', async () => {
    const mb = await createAccount(db, { bankId: 'mb', name: 'MB', initialBalance: 1000000 });
    const [out, inn] = await addTransfer(db, { fromId: mb.id, toId: CASH_ACCOUNT, amount: 300000, datetime: '2026-12-15T10:00:00' });
    expect(out).toMatchObject({ accountId: mb.id, source: 'bank', amount: -300000, categoryId: INTERNAL_CATEGORY });
    expect(inn).toMatchObject({ accountId: CASH_ACCOUNT, source: 'cash', amount: 300000, categoryId: INTERNAL_CATEGORY });
    const all = await db.transactions.toArray();
    const cats = new Map((await db.categories.toArray()).map((c) => [c.id, c]));
    expect(totals(all, cats)).toEqual({ income: 0, expense: 0, net: 0 });
    const bal = Object.fromEntries(accountBalances(all, await db.accounts.toArray()).map((b) => [b.account.id, b.balance]));
    expect(bal).toEqual({ [mb.id]: 700000, [CASH_ACCOUNT]: 300000 });
    await expect(addTransfer(db, { fromId: mb.id, toId: mb.id, amount: 1, datetime: '2026-12-15T10:00:00' })).rejects.toThrow();
  });
});

describe('upgrade and backup compatibility (v4 -> v5)', () => {
  it('a v4 database: VCB accounts get bankId "vcb"', async () => {
    const Dexie = (await import('dexie')).default;
    const name = 'a2a-upgrade';
    const old = new Dexie(name);
    old.version(4).stores({
      transactions: '++id, source, accountId, datetime, categoryId, dedupeKey, [source+datetime]',
      categories: 'id, kind, order',
      rules: '++id, &pattern, categoryId',
      budgets: 'id',
      settings: 'key',
      images: 'hash',
      accounts: 'id, type, order',
    });
    await old.open();
    await old.table('accounts').bulkAdd([
      { id: 'cash', name: 'Tiền mặt', type: 'cash', initialBalance: 5, order: 0 },
      { id: `vcb-${A1}`, name: 'VCB •••9012', type: 'bank', bank: 'VCB', number: A1, initialBalance: 0, order: 1 },
    ]);
    old.close();
    const up = new MoneyDB(name);
    await up.open();
    expect((await up.accounts.get(`vcb-${A1}`))!.bankId).toBe('vcb');
    expect((await up.accounts.get('cash'))!.initialBalance).toBe(5);
  });

  it('a v4 backup restores with bankId set', async () => {
    const b = await createBackup(db);
    const v4 = {
      ...b,
      dbVersion: 4,
      data: { ...b.data, accounts: [...b.data.accounts, { id: `vcb-${A1}`, name: 'VCB', type: 'bank', bank: 'VCB', number: A1, initialBalance: 0, order: 1 }] },
    };
    await restoreBackup(db, parseBackup(JSON.stringify(v4), db.verno));
    expect((await db.accounts.get(`vcb-${A1}`))!.bankId).toBe('vcb');
  });
});

describe('merging into a user-created account', () => {
  it('target without a saved number takes the merged account number; hand-entered rows just move', async () => {
    const target = await createAccount(db, { bankId: 'vcb', name: 'VCB', initialBalance: 0 });
    const wrong = await createAccount(db, { bankId: 'vcb', name: 'VCB 2', initialBalance: 0 });
    await importParsed(db, parseVcbText(card(A1, '-40,000', '15-12-2026 12:00:00', '1,000,000')), wrong.id);
    await addManual(db, { accountId: wrong.id, amount: -5000, datetime: '2026-12-15T13:00:00', categoryId: 'an-uong' });
    await mergeAccounts(db, wrong.id, target.id);
    const all = await db.transactions.toArray();
    expect(all.every((t) => t.accountId === target.id)).toBe(true);
    expect(all.find((t) => t.amount === -40000)!.dedupeKey).toBe(`${A1}|2026-12-15T12:00:00|-40000`);
    expect(all.find((t) => t.amount === -5000)!.dedupeKey).toBeUndefined();
    expect((await db.accounts.get(target.id))!.number).toBe(A1);
  });
});

describe('review fixes (phase 2a)', () => {
  it('#1 a hand-entered expense is never paired as an internal transfer', async () => {
    const momo = await createAccount(db, { bankId: 'momo', name: 'MoMo', initialBalance: 1000000 });
    const vcb = await createAccount(db, { bankId: 'vcb', name: 'VCB', initialBalance: 0 });
    await addManual(db, { accountId: momo.id, amount: -200000, datetime: '2026-12-15T12:00:00', categoryId: 'an-uong' });
    const r = await importParsed(db, parseVcbText(card(A1, '+200,000', '15-12-2026 12:03:00', '1,200,000') + filler(A1)), vcb.id);
    expect(r.paired).toBe(0);
    const cats = new Map((await db.categories.toArray()).map((c) => [c.id, c]));
    expect(totals(await db.transactions.toArray(), cats).expense).toBe(200001); // 200k + the 1đ filler
  });

  it('#2 a screenshot of a hand-entered expense fills it in instead of counting it twice', async () => {
    const vcb = await createAccount(db, { bankId: 'vcb', name: 'VCB', initialBalance: 0 });
    const manual = await addManual(db, { accountId: vcb.id, amount: -300000, datetime: '2026-12-15T12:00:00', categoryId: 'cafe', note: 'Cà phê với bạn' });
    const r = await importParsed(db, parseVcbText(card(A1, '-300,000', '15-12-2026 12:00:41', '700,000', 'HKD CAFE') + filler(A1)), vcb.id);
    expect(r.added.map((t) => t.amount)).toEqual([-1]); // only the filler is new
    const t = (await db.transactions.get(manual.id!))!;
    expect(t).toMatchObject({ categoryId: 'cafe', note: 'Cà phê với bạn', balance: 700000, datetime: '2026-12-15T12:00:41' });
    expect(t.dedupeKey).toBe(`${A1}|2026-12-15T12:00:41|-300000`);
    const cats = new Map((await db.categories.toArray()).map((c) => [c.id, c]));
    expect(totals(await db.transactions.toArray(), cats).expense).toBe(300001);
  });

  it('#2 manual "Chuyển" VCB -> cash, then the ATM screenshot: cash is not counted twice', async () => {
    const vcb = await createAccount(db, { bankId: 'vcb', name: 'VCB', initialBalance: 0 });
    await addTransfer(db, { fromId: vcb.id, toId: CASH_ACCOUNT, amount: 1000000, datetime: '2026-12-15T09:00:00' });
    await importParsed(db, parseVcbText(card(A1, '-1,000,000', '15-12-2026 09:05:00', '2,000,000', 'RUT TIEN ATM') + filler(A1)), vcb.id);
    const bal = Object.fromEntries(accountBalances(await db.transactions.toArray(), await db.accounts.toArray()).map((b) => [b.account.id, b.balance]));
    expect(bal[CASH_ACCOUNT]).toBe(1000000);
  });

  it('#2 only a same-account, same-amount row within a day is matched', async () => {
    const vcb = await createAccount(db, { bankId: 'vcb', name: 'VCB', initialBalance: 0 });
    await addManual(db, { accountId: vcb.id, amount: -300000, datetime: '2026-12-13T12:00:00', categoryId: 'cafe' });
    await addManual(db, { accountId: CASH_ACCOUNT, amount: -300000, datetime: '2026-12-15T12:00:00', categoryId: 'cafe' });
    const r = await importParsed(db, parseVcbText(card(A1, '-300,000', '15-12-2026 12:00:41', '700,000')), vcb.id);
    expect(r.added).toHaveLength(1);
  });

  it('#3 a screenshot whose number belongs to another account is refused', async () => {
    const a = await createAccount(db, { bankId: 'vcb', name: 'VCB cũ', initialBalance: 0, number: A1 });
    const b = await createAccount(db, { bankId: 'vcb', name: 'VCB mới', initialBalance: 0 });
    await expect(importParsed(db, parseVcbText(card(A1, '-1,000', '15-12-2026 12:00:00', '1,000')), b.id)).rejects.toThrow(/VCB cũ/);
    expect((await db.accounts.get(b.id))!.number).toBeUndefined();
    expect(a.number).toBe(A1);
  });

  it('#4 account numbers shorter than 4 digits are not kept', async () => {
    const a = await createAccount(db, { bankId: 'vcb', name: 'VCB', initialBalance: 0, number: '2' });
    expect(a.number).toBeUndefined();
  });

  it('#4 a short saved number from older data does not count as a match', async () => {
    const { accountNumberMatches } = await import('../src/core/accounts');
    expect(accountNumberMatches('2', A1)).toBe(true); // treated as unset (no check), not as a real match...
    const a = await createAccount(db, { bankId: 'vcb', name: 'VCB', initialBalance: 0 });
    await db.accounts.update(a.id, { number: '2' });
    await importParsed(db, parseVcbText(card(A1, '-1,000', '15-12-2026 12:00:00', '1,000')), a.id);
    expect((await db.accounts.get(a.id))!.number).toBe(A1); // ...and the full number replaces it
  });
});
