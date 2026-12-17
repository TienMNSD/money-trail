// Review findings on the 17/12/2026 decisions: merge vs linked transfers, learning direction,
// stored datetime shape. Each test reproduces a reported failure first.
import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach } from 'vitest';
import { MoneyDB } from '../src/core/db';
import { importParsed } from '../src/core/importer';
import { mergeAccounts } from '../src/core/accounts';
import { createBackup, parseBackup } from '../src/core/backup';
import { learnCategory } from '../src/core/learn';
import { INTERNAL_CATEGORY } from '../src/core/categories';
import { storedDatetime } from '../src/ui/format';
import type { ParsedTx } from '../src/core/vcbParser';
import type { Transaction } from '../src/core/types';

let db: MoneyDB;
let n = 0;
beforeEach(async () => {
  db = new MoneyDB('dec3-' + n++);
  await db.open();
  for (const [id, number] of [['acc-T', '0123456789'], ['acc-F', '0123456780'], ['acc-S', '5555666677'], ['acc-S2', '8888999900']])
    await db.accounts.add({ id, name: id, type: 'bank', bankId: 'vcb', number, initialBalance: 0, order: 1 });
});

const card = (account: string, amount: number, datetime: string, balance: number): ParsedTx => ({
  account, amount, datetime, balance, ref: `MBVCB.${account}.${datetime}`, memo: 'chuyen tien', counterparty: '', maybeTruncated: false,
});
const T = '0123456789', F = '0123456780', S = '5555666677', S2 = '8888999900';

/** Every link points to a row that points back, and the backup the app writes restores. */
async function linksSound() {
  const rows = await db.transactions.toArray();
  const byId = new Map(rows.map((t) => [t.id!, t]));
  for (const t of rows) {
    if (t.transferPeer == null) continue;
    const p = byId.get(t.transferPeer);
    expect(p?.transferPeer).toBe(t.id);
    expect(t.categoryId).toBe(INTERNAL_CATEGORY);
    expect(p!.categoryId).toBe(INTERNAL_CATEGORY);
  }
  const b = await createBackup(db);
  expect(() => parseBackup(JSON.stringify(b), db.verno)).not.toThrow();
}

describe('merge with linked transfer rows', () => {
  it('C1: both the dropped row and its duplicate are paired → no dangling link, backup restores', async () => {
    await importParsed(db, [card(S, 1_000_000, '2026-12-10T10:00:05', 2_000_000)], 'acc-S');
    await importParsed(db, [card(F, -1_000_000, '2026-12-10T10:00:00', 5_000_000)], 'acc-F');
    await importParsed(db, [card(S2, 1_000_000, '2026-12-10T10:00:07', 3_000_000)], 'acc-S2');
    await importParsed(db, [card(T, -1_000_000, '2026-12-10T10:00:00', 5_000_000)], 'acc-T');
    await mergeAccounts(db, 'acc-F', 'acc-T');
    expect(await db.transactions.count()).toBe(3);
    await linksSound();
  });

  it('C2: the surviving row was not paired → it takes over the link AND the transfer category', async () => {
    await importParsed(db, [card(S, 1_000_000, '2026-12-10T10:00:05', 2_000_000)], 'acc-S');
    await importParsed(db, [card(F, -1_000_000, '2026-12-10T10:00:00', 5_000_000)], 'acc-F');
    // T's own copy came later, nothing left to pair with: ordinary spending (same card → duplicate on merge)
    const fKey = (await db.transactions.where('accountId').equals('acc-F').first())!.dedupeKey!;
    await db.transactions.add({
      source: 'bank', accountId: 'acc-T', account: T, amount: -1_000_000, datetime: '2026-12-10T10:00:00', balance: 5_000_000,
      memo: 'chuyen tien', categoryId: 'chuyen-khoan-di', dedupeKey: fKey.replace(F, T), createdAt: 0, updatedAt: 0,
    } as Transaction);
    await mergeAccounts(db, 'acc-F', 'acc-T');
    expect(await db.transactions.count()).toBe(2); // the duplicate path really ran
    const tRow = (await db.transactions.where('accountId').equals('acc-T').first())!;
    expect(tRow.categoryId).toBe(INTERNAL_CATEGORY);
    await linksSound();
  });

  it('C2b: the dropped row carries a hand-picked spending category, the survivor is paired → user edit wins, both unpaired', async () => {
    await importParsed(db, [card(S, 1_000_000, '2026-12-10T10:00:05', 2_000_000)], 'acc-S');
    await importParsed(db, [card(T, -1_000_000, '2026-12-10T10:00:00', 5_000_000)], 'acc-T');
    const { id, ...row } = (await db.transactions.where('accountId').equals('acc-T').first())!;
    await db.transactions.add({ ...row, accountId: 'acc-F', categoryId: 'an-uong', categoryManual: true, transferPeer: undefined });
    await mergeAccounts(db, 'acc-F', 'acc-T');
    const rows = await db.transactions.toArray();
    expect(rows.find((t) => t.accountId === 'acc-T')!.categoryId).toBe('an-uong');
    expect(rows.find((t) => t.accountId === 'acc-S')!.categoryId).toBe('nhan-tien');
    expect(rows.every((t) => t.transferPeer == null)).toBe(true);
    await linksSound();
  });
});

describe('M2: learning one direction never takes over an old rule used for the other', () => {
  it('old directionless "→ Ăn uống" rule stays for money out when learning money in', async () => {
    await db.rules.add({ pattern: 'nguyen van a', categoryId: 'an-uong', learned: true, updatedAt: 1 });
    const tx: Transaction = { source: 'bank', accountId: 'acc-T', amount: 50000, datetime: '2026-12-10T10:00:00', memo: 'x', counterparty: 'NGUYEN VAN A', categoryId: null, createdAt: 0, updatedAt: 0 };
    await learnCategory(db, tx, 'thu-chi-ho');
    const rules = await db.rules.where('pattern').equals('nguyen van a').toArray();
    expect(rules.find((r) => r.categoryId === 'an-uong')).toBeTruthy();
    expect(rules.find((r) => r.categoryId === 'thu-chi-ho' && r.direction === 'in')).toBeTruthy();
  });
});

describe('M3: stored datetime always has the backup shape', () => {
  it('cuts seconds/milliseconds the browser may add before putting the seconds back', () => {
    expect(storedDatetime('2026-12-10T10:30')).toBe('2026-12-10T10:30:00');
    expect(storedDatetime('2026-12-10T10:30:45.123', '12')).toBe('2026-12-10T10:30:12');
    expect(storedDatetime('2026-12-10T10:30:45')).toBe('2026-12-10T10:30:00');
  });
});

describe('M1: refunds in a spending category (money in picked by hand)', () => {
  it('a category fully refunded this month is not reported as "tháng này chưa có"', async () => {
    const { compareWithPrevMonth } = await import('../src/core/stats');
    const { DEFAULT_CATEGORIES } = await import('../src/core/categories');
    const cats = new Map(DEFAULT_CATEGORIES.map((c) => [c.id, c]));
    const t = (amount: number, datetime: string): Transaction => ({
      source: 'cash', accountId: 'cash', amount, datetime, memo: '', categoryId: 'mua-sam', categoryManual: true, createdAt: 0, updatedAt: 0,
    });
    const r = compareWithPrevMonth([t(-300000, '2026-11-05T10:00:00'), t(-100000, '2026-12-03T10:00:00'), t(150000, '2026-12-04T10:00:00')], cats, 'expense', '2026-12', '2026-12-31');
    expect(r.dropped).toEqual([]);
  });
});

describe('M1: a refund picked by hand is not learned', () => {
  it('money in → spending category makes no rule', async () => {
    const tx: Transaction = { source: 'bank', accountId: 'acc-T', amount: 200000, datetime: '2026-12-10T10:00:00', memo: 'hoan tien', counterparty: 'SHOP ABC', categoryId: null, createdAt: 0, updatedAt: 0 };
    expect(await learnCategory(db, tx, 'mua-sam')).toBe(false);
    expect(await db.rules.where('pattern').equals('shop abc').count()).toBe(0);
  });
});
