// Decisions of 17/12/2026 ("Làm theo đề xuất"), batch 2: data changes.
// Source: section "Quyết định của người dùng" in qa/ba/*.md.
import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach } from 'vitest';
import Dexie from 'dexie';
import { MoneyDB } from '../src/core/db';
import { addManual, addTransfer, deleteTransaction, syncTransferPeer, unpairTransfer } from '../src/core/manual';
import { createAccount, mergeAccounts, numberOwner } from '../src/core/accounts';
import { importParsed } from '../src/core/importer';
import { learnCategory } from '../src/core/learn';
import { budgetStatus, byCategory, totals } from '../src/core/stats';
import { createBackup, fewerTransactionsWarning, parseBackup, restoreBackup } from '../src/core/backup';
import { DEFAULT_CATEGORIES, INTERNAL_CATEGORY } from '../src/core/categories';
import type { ParsedTx } from '../src/core/vcbParser';
import type { Category, Transaction } from '../src/core/types';

// Dexie fires CustomEvent on version upgrades; Node has none.
(globalThis as any).CustomEvent ??= class<T> extends Event {
  detail: T | undefined;
  constructor(type: string, init?: CustomEventInit<T>) {
    super(type, init);
    this.detail = init?.detail;
  }
};

let db: MoneyDB;
let n = 0;
beforeEach(async () => {
  db = new MoneyDB('dec2-' + n++);
  await db.open();
});

const bank = (id: string, number?: string) =>
  db.accounts.add({ id, name: id, type: 'bank', bankId: 'vcb', number, initialBalance: 0, order: 1 });
const card = (account: string, amount: number, datetime: string, balance: number): ParsedTx => ({
  account, amount, datetime, balance, ref: `MBVCB.${account}.${datetime}`, memo: 'chuyen tien', counterparty: '', maybeTruncated: false,
});

describe('A1: the two rows of a transfer are linked', () => {
  beforeEach(() => bank('acc-b'));

  it('addTransfer links both rows', async () => {
    const [a, b] = await addTransfer(db, { fromId: 'cash', toId: 'acc-b', amount: 100000, datetime: '2026-12-10T10:00:00' });
    expect((await db.transactions.get(a.id!))!.transferPeer).toBe(b.id);
    expect((await db.transactions.get(b.id!))!.transferPeer).toBe(a.id);
  });

  it('deleting one hand-entered leg deletes both', async () => {
    const [a] = await addTransfer(db, { fromId: 'cash', toId: 'acc-b', amount: 100000, datetime: '2026-12-10T10:00:00' });
    await deleteTransaction(db, a.id!);
    expect(await db.transactions.count()).toBe(0);
  });

  it('changing amount/time of one hand-entered leg updates the other', async () => {
    const [a, b] = await addTransfer(db, { fromId: 'cash', toId: 'acc-b', amount: 100000, datetime: '2026-12-10T10:00:00' });
    await db.transactions.update(a.id!, { amount: -150000, datetime: '2026-12-11T09:30:00' });
    await syncTransferPeer(db, a.id!);
    const peer = (await db.transactions.get(b.id!))!;
    expect(peer.amount).toBe(150000);
    expect(peer.datetime).toBe('2026-12-11T09:30:00');
  });

  it('a row without transferPeer (old data) deletes alone', async () => {
    const t = await addManual(db, { accountId: 'cash', amount: -1000, datetime: '2026-12-10T10:00:00', categoryId: INTERNAL_CATEGORY });
    await addManual(db, { accountId: 'acc-b', amount: 1000, datetime: '2026-12-10T10:00:00', categoryId: INTERNAL_CATEGORY });
    await deleteTransaction(db, t.id!);
    expect(await db.transactions.count()).toBe(1);
  });
});

describe('I1: screenshot pairs are linked and can be un-paired', () => {
  beforeEach(async () => {
    await bank('acc-1', '1111111111');
    await bank('acc-2', '2222222222');
    await importParsed(db, [card('1111111111', -500000, '2026-12-10T10:00:00', 1000000)], 'acc-1');
    await importParsed(db, [card('2222222222', 500000, '2026-12-10T10:02:00', 800000)], 'acc-2');
  });
  const rows = async () => (await db.transactions.toArray()).sort((x, y) => x.amount - y.amount);

  it('pairing sets transferPeer on both', async () => {
    const [out, inn] = await rows();
    expect(out.categoryId).toBe(INTERNAL_CATEGORY);
    expect(out.transferPeer).toBe(inn.id);
    expect(inn.transferPeer).toBe(out.id);
  });

  it('un-pair: both back to the fallback categories, hand-picked, not linked, never re-paired', async () => {
    const [out] = await rows();
    await unpairTransfer(db, out.id!);
    const [o, i] = await rows();
    expect([o.categoryId, i.categoryId]).toEqual(['chuyen-khoan-di', 'nhan-tien']);
    expect(o.categoryManual && i.categoryManual).toBe(true);
    expect(o.transferPeer ?? i.transferPeer).toBeUndefined();
    // another import touching the window does not pair them again
    await importParsed(db, [card('1111111111', -1000, '2026-12-10T10:05:00', 999000)], 'acc-1');
    const after = await db.transactions.where('categoryId').equals(INTERNAL_CATEGORY).count();
    expect(after).toBe(0);
  });

  it('deleting one screenshot leg un-pairs the other (it is still real money)', async () => {
    const [out, inn] = await rows();
    await deleteTransaction(db, out.id!);
    const left = (await db.transactions.get(inn.id!))!;
    expect(left.categoryId).toBe('nhan-tien');
    expect(left.transferPeer).toBeUndefined();
  });
});

describe('A2: one account number belongs to one account', () => {
  it('create refuses a number (or its last digits) owned by another account', async () => {
    await bank('acc-1', '0123456789012');
    await expect(createAccount(db, { bankId: 'bidv', name: 'X', initialBalance: 0, number: '9012' })).rejects.toThrow('acc-1');
    await expect(createAccount(db, { bankId: 'bidv', name: 'X', initialBalance: 0, number: '0123456789012' })).rejects.toThrow();
    await expect(createAccount(db, { bankId: 'bidv', name: 'X', initialBalance: 0, number: '5555' })).resolves.toBeTruthy();
  });
  it('numberOwner ignores the account itself and short numbers', async () => {
    await bank('acc-1', '0123456789012');
    expect(await numberOwner(db, '0123456789012', 'acc-1')).toBeUndefined();
    expect((await numberOwner(db, '789012', 'acc-2'))?.id).toBe('acc-1');
    expect(await numberOwner(db, '012', 'acc-2')).toBeUndefined();
  });
});

describe('A3: merging keeps hand edits and the opening balance', () => {
  it('copies manual category / note / person of a duplicate and adds initialBalance', async () => {
    await db.accounts.add({ id: 'acc-to', name: 'to', type: 'bank', bankId: 'vcb', number: '0123456789012', initialBalance: 100000, order: 1 });
    await db.accounts.add({ id: 'acc-from', name: 'from', type: 'bank', bankId: 'vcb', initialBalance: 50000, order: 2 });
    await importParsed(db, [card('0123456789012', -40000, '2026-12-10T10:00:00', 1000)], 'acc-to');
    // the same card stored on the other account (e.g. imported before the number was known), edited by hand
    const { id, ...row } = (await db.transactions.toArray())[0];
    await db.transactions.add({ ...row, accountId: 'acc-from', categoryId: 'an-uong', categoryManual: true, note: 'trưa' });
    await mergeAccounts(db, 'acc-from', 'acc-to');
    const all = await db.transactions.toArray();
    expect(all).toHaveLength(1);
    expect(all[0]).toMatchObject({ accountId: 'acc-to', categoryId: 'an-uong', categoryManual: true, note: 'trưa' });
    expect((await db.accounts.get('acc-to'))!.initialBalance).toBe(150000);
  });
});

describe('C2: one learned rule per counterparty and direction (DB v7)', () => {
  const tx = (amount: number): Transaction => ({
    source: 'bank', accountId: 'acc', amount, datetime: '2026-12-10T10:00:00', memo: 'x', counterparty: 'NGUYEN VAN A', categoryId: null, createdAt: 0, updatedAt: 0,
  });
  it('learning money in does not overwrite the rule for money out', async () => {
    await learnCategory(db, tx(-50000), 'an-uong');
    await learnCategory(db, tx(50000), 'thu-chi-ho');
    const rules = await db.rules.where('pattern').equals('nguyen van a').toArray();
    expect(rules.map((r) => [r.direction, r.categoryId]).sort()).toEqual([['in', 'thu-chi-ho'], ['out', 'an-uong']]);
    await learnCategory(db, tx(-1000), 'cafe');
    const again = await db.rules.where('pattern').equals('nguyen van a').toArray();
    expect(again).toHaveLength(2);
    expect(again.find((r) => r.direction === 'out')!.categoryId).toBe('cafe');
  });
  it('a built-in rule with the same pattern stays a built-in rule', async () => {
    const t = { ...tx(-30000), counterparty: 'GRAB' };
    await learnCategory(db, t, 'an-uong');
    const grab = await db.rules.where('pattern').equals('grab').toArray();
    expect(grab.some((r) => !r.learned)).toBe(true);
    expect(grab.some((r) => r.learned && r.direction === 'out' && r.categoryId === 'an-uong')).toBe(true);
  });
  it('upgrade v6 → v7 keeps rules', async () => {
    const name = 'dec2-up-' + n++;
    const old = new Dexie(name);
    old.version(6).stores({
      transactions: '++id, source, accountId, datetime, categoryId, dedupeKey, [source+datetime]',
      categories: 'id, kind, order', rules: '++id, &pattern, categoryId', budgets: 'id', settings: 'key', images: 'hash',
      accounts: 'id, type, order', recurring: 'id, accountId, categoryId', recurringMarks: 'key, recurringId',
    });
    await old.open();
    await old.table('rules').add({ pattern: 'pho bo', categoryId: 'an-uong', learned: true, direction: 'out', updatedAt: 1 });
    old.close();
    const up = new MoneyDB(name);
    await up.open();
    expect(up.verno).toBe(7);
    expect((await up.rules.where('pattern').equals('pho bo').first())!.categoryId).toBe('an-uong');
    await up.rules.add({ pattern: 'pho bo', categoryId: 'thu-chi-ho', learned: true, direction: 'in', updatedAt: 2 });
    expect(await up.rules.where('pattern').equals('pho bo').count()).toBe(2);
  });
});

describe('R1: refunds count against spending (net)', () => {
  const cats = new Map<string, Category>(DEFAULT_CATEGORIES.map((c) => [c.id, c]));
  const t = (amount: number, categoryId: string | null): Transaction => ({
    source: 'cash', accountId: 'cash', amount, datetime: '2026-12-10T10:00:00', memo: '', categoryId, createdAt: 0, updatedAt: 0,
  });
  const txs = [t(-500000, 'mua-sam'), t(200000, 'mua-sam'), t(10000000, 'luong'), t(-1000000, 'luong'), t(-30000, null), t(40000, null)];
  it('totals: refund lowers Chi, reversal lowers Thu, uncategorized by sign', () => {
    expect(totals(txs, cats)).toEqual({ income: 9_040_000, expense: 330_000, net: 8_710_000 });
  });
  it('byCategory is net and drops categories at or below zero', () => {
    expect(byCategory(txs, cats, 'expense')).toEqual([['mua-sam', 300000], ['_none', 30000]]);
    expect(byCategory([t(100000, 'mua-sam')], cats, 'expense')).toEqual([]);
    expect(byCategory([t(100000, 'mua-sam')], cats, 'income')).toEqual([]);
  });
  it('budget uses net spending', () => {
    expect(budgetStatus(txs, [{ id: 'mua-sam', limit: 400000 }], cats)[0].spent).toBe(300000);
  });
});

describe('B1/B2: restore checks', () => {
  async function seed() {
    await bank('acc-b', '0123456789012');
    await addTransfer(db, { fromId: 'cash', toId: 'acc-b', amount: 100000, datetime: '2026-12-10T10:00:00' });
    await addManual(db, { accountId: 'cash', amount: -25000, datetime: '2026-12-11T08:00:00', categoryId: 'an-uong' });
  }
  const broken = async (mut: (b: any) => void) => {
    const b = JSON.parse(JSON.stringify(await createBackup(db)));
    mut(b);
    return () => parseBackup(JSON.stringify(b), db.verno);
  };

  it('a sound file passes and round-trips transferPeer', async () => {
    await seed();
    const b = parseBackup(JSON.stringify(await createBackup(db)), db.verno);
    const other = new MoneyDB('dec2-r-' + n++);
    await other.open();
    await restoreBackup(other, b);
    const rows = await other.transactions.where('categoryId').equals(INTERNAL_CATEGORY).toArray();
    expect(rows[0].transferPeer).toBe(rows[1].id);
  });

  it.each([
    ['unknown categoryId', (b: any) => (b.data.transactions[2].categoryId = 'khong-co')],
    ['bad datetime', (b: any) => (b.data.transactions[2].datetime = '11/12/2026 08:00')],
    ['amount 0', (b: any) => (b.data.transactions[2].amount = 0)],
    ['fractional amount', (b: any) => (b.data.transactions[2].amount = -25000.5)],
    ['account without initialBalance', (b: any) => delete b.data.accounts[0].initialBalance],
    ['dangling transferPeer', (b: any) => (b.data.transactions[0].transferPeer = 999)],
  ])('rejects %s', async (_, mut) => {
    await seed();
    expect(await broken(mut)).toThrow('File sao lưu bị hỏng (');
  });

  it('accepts a datetime without seconds and a null category', async () => {
    await seed();
    expect(await broken((b) => Object.assign(b.data.transactions[2], { datetime: '2026-12-11T08:00', categoryId: null }))).not.toThrow();
  });

  it('a v6 file restores on v7', async () => {
    await seed();
    const b = JSON.parse(JSON.stringify(await createBackup(db)));
    b.dbVersion = 6;
    for (const t of b.data.transactions) delete t.transferPeer;
    const parsed = parseBackup(JSON.stringify(b), db.verno);
    const other = new MoneyDB('dec2-r-' + n++);
    await other.open();
    await restoreBackup(other, parsed);
    expect(await other.transactions.count()).toBe(3);
  });

  it('B1: warns when the file has fewer transactions than now', () => {
    expect(fewerTransactionsWarning(10, 25)).toContain('15');
    expect(fewerTransactionsWarning(25, 25)).toBeNull();
    expect(fewerTransactionsWarning(30, 25)).toBeNull();
  });
});

describe('I2: first number read from a screenshot needs a confirmation', () => {
  it('asks only when the account has no number yet', async () => {
    const { numberToConfirm } = await import('../src/core/importer');
    await bank('acc-new');
    await bank('acc-has', '0123456789012');
    const ps = [card('0123456789012', -1000, '2026-12-10T10:00:00', 9000)];
    expect(await numberToConfirm(db, 'acc-new', ps)).toBe('0123456789012');
    expect(await numberToConfirm(db, 'acc-has', ps)).toBeNull();
    expect(await numberToConfirm(db, 'acc-new', [{ ...ps[0], account: '' }])).toBeNull();
  });
});
