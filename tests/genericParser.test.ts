// Generic reader for banks without a dedicated parser + paste text (qa/ba/doc-chung-va-dan-chu.md §9).
// Fixtures are synthetic (no real samples exist for these banks): SMS with "|", Agribank-style "(+)"
// with dot thousands and no year, and an app list without +/- signs.
import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach } from 'vitest';
import fs from 'node:fs';
import { MoneyDB } from '../src/core/db';
import { parseGenericText, inferDirections, chainWarnings, rowsToParsed } from '../src/core/genericParser';
import { importParsed } from '../src/core/importer';
import { createAccount } from '../src/core/accounts';
import { parseBidvText } from '../src/core/bidvParser';

(globalThis as any).CustomEvent ??= class<T> extends Event {
  detail: T;
  constructor(type: string, init?: CustomEventInit<T>) {
    super(type, init);
    this.detail = init?.detail as T;
  }
};

const fx = (name: string) => fs.readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8');
const NOW = new Date(2026, 11, 17, 12, 0, 0);

let db: MoneyDB;
let n = 0;
beforeEach(async () => {
  db = new MoneyDB('generic-' + n++);
  await db.open();
});

describe('parseGenericText', () => {
  it('SMS with "|" separators: signed amount, date dd/mm/yy, time, balance, memo, masked account tail', () => {
    const r = parseGenericText(fx('generic_sms.txt'), NOW);
    expect(r).toEqual([
      { amount: 50000, direction: 'in', date: '2025-09-21', time: '13:12:00', balance: 1234567, memo: 'NGUYEN VAN A CHUYEN TIEN', accountTail: '789' },
      { amount: 20000, direction: 'out', date: '2025-09-21', time: '15:40:00', balance: 1214567, memo: 'THANH TOAN QR CUA HANG B', accountTail: '789' },
    ]);
  });

  it('Agribank-style: "(+)"/"(-)", dot thousands, date without year (this year), memo in parentheses, balance on the next line', () => {
    const r = parseGenericText(fx('generic_agribank.txt'), NOW);
    expect(r.map((x) => [x.amount, x.direction, x.date, x.time, x.balance, x.memo])).toEqual([
      [50000, 'in', '2026-12-17', '13:45:00', 1234567, 'NGUYEN VAN A chuyen tien'],
      [34000, 'out', '2026-12-17', '18:02:00', 1200567, 'Thanh toan GRAB'],
    ]);
  });

  it('date without year that would be in the future goes to last year', () => {
    const r = parseGenericText('TK 012xxx789: (+) 50.000 VND 13:45 25/12\nSD: 1.000.000 VND', NOW);
    expect(r[0].date).toBe('2025-12-25');
  });

  it('app list without signs: date from the header line, memo above the amount, direction from words or left empty', () => {
    const r = parseGenericText(fx('generic_app_nosign.txt'), NOW);
    expect(r).toEqual([
      { amount: 150000, direction: null, date: '2026-12-16', time: '10:15:00', balance: 850000, memo: 'Chuyen tien den TRAN THI B', accountTail: null },
      { amount: 1000000, direction: 'in', date: '2026-12-16', time: '08:30:00', balance: 1000000, memo: 'Nhan tien tu LE VAN C', accountTail: null },
    ]);
  });

  it('decimals are dropped; "50.000,00" and "50,000.00" are 50,000', () => {
    expect(parseGenericText('GD: -50.000,00 VND 01/12/2026 10:00 SD: 1.000.000,00 VND', NOW)[0]).toMatchObject({ amount: 50000, balance: 1000000 });
    expect(parseGenericText('GD: -50,000.00 VND 01/12/2026 10:00 SD: 1,000,000.00 VND', NOW)[0]).toMatchObject({ amount: 50000, balance: 1000000 });
  });

  it('a dedicated bank text read by the generic reader still finds every transaction (robustness)', () => {
    const g = parseGenericText(fx('bidv_ocr_1.txt'), NOW);
    const d = parseBidvText(fx('bidv_ocr_1.txt'));
    expect(g.map((x) => [x.amount * (x.direction === 'out' ? -1 : 1), x.balance])).toEqual(d.map((x) => [x.amount, x.balance]));
  });

  it('numbers inside the memo of a labelled layout are not extra transactions', () => {
    const r = parseGenericText(fx('tcb_ocr_2.txt'), NOW);
    expect(r).toHaveLength(6);
  });

  it('text with nothing that looks like a transaction gives []', () => {
    expect(parseGenericText('Xin chao, hom nay troi dep 12/12/2026', NOW)).toEqual([]);
  });
});

describe('inferDirections / chainWarnings', () => {
  it('fills an unknown direction from the balance difference with another row', () => {
    const r = inferDirections(parseGenericText(fx('generic_app_nosign.txt'), NOW), []);
    expect(r.map((x) => x.direction)).toEqual(['out', 'in']);
  });

  it('also from a stored transaction of the account', () => {
    const rows = parseGenericText('Thanh toan 09:00 16/12/2026 200,000 VND So du 800,000 VND', NOW);
    expect(rows[0].direction).toBe('out'); // "Thanh toan" word
    const nosign = [{ ...rows[0], direction: null, memo: 'X' }];
    expect(inferDirections(nosign, [{ balance: 1000000, datetime: '2026-12-15T10:00:00' }])[0].direction).toBe('out');
  });

  it('flags rows whose balance does not follow from the previous row (possible misread / fake SMS)', () => {
    const rows = parseGenericText(fx('generic_sms.txt'), NOW);
    expect(chainWarnings(rows)).toEqual([false, false]);
    const bad = rows.map((x, i) => (i === 1 ? { ...x, balance: 999 } : x));
    expect(chainWarnings(bad)).toEqual([false, true]);
  });
});

describe('importing generic rows', () => {
  const momo = () => createAccount(db, { bankId: 'momo', name: 'MoMo', initialBalance: 0 });

  it('rowsToParsed refuses rows without direction or with a future date', () => {
    const rows = parseGenericText(fx('generic_app_nosign.txt'), NOW);
    expect(() => rowsToParsed(rows, 'acc-x', NOW)).toThrow(/Vào|Ra/);
    const future = [{ ...rows[1], date: '2027-01-01' }];
    expect(() => rowsToParsed(future, 'acc-x', NOW)).toThrow();
  });

  it('keys on the chosen account, minute precision; same SMS pasted twice is a duplicate', async () => {
    const acc = await momo();
    const parsed = rowsToParsed(parseGenericText(fx('generic_sms.txt'), NOW), acc.id, NOW);
    expect(parsed[0].account).toBe(`acc:${acc.id}`);
    const r1 = await importParsed(db, parsed, acc.id, { generic: true });
    expect(r1.added).toHaveLength(2);
    expect(r1.added[0].dedupeKey).toBe(`acc:${acc.id}|2025-09-21T13:12:00|50000|1234567`);
    const r2 = await importParsed(db, parsed, acc.id, { generic: true });
    expect(r2.added).toHaveLength(0);
  });

  it('a row without time is saved at 00:00', async () => {
    const acc = await momo();
    const parsed = rowsToParsed([{ amount: 10000, direction: 'out', date: '2026-12-01', time: null, balance: null, memo: 'x', accountTail: null }], acc.id, NOW);
    expect(parsed[0].datetime).toBe('2026-12-01T00:00:00');
  });

  it('masked tail is checked against the saved number but never saved as the number', async () => {
    const acc = await createAccount(db, { bankId: 'mb', name: 'MB', initialBalance: 0, number: '0123456' });
    const parsed = rowsToParsed(parseGenericText(fx('generic_sms.txt'), NOW), acc.id, NOW);
    await expect(importParsed(db, parsed, acc.id, { generic: true, accountTail: '789' })).rejects.toThrow(/789/);
    const free = await createAccount(db, { bankId: 'mb', name: 'MB 2', initialBalance: 0 });
    await importParsed(db, parsed, free.id, { generic: true, accountTail: '789' });
    expect((await db.accounts.get(free.id))!.number).toBeUndefined();
  });

  it('generic import works for any bank account, but not for the cash wallet', async () => {
    const parsed = rowsToParsed(parseGenericText(fx('generic_sms.txt'), NOW), 'cash', NOW);
    await expect(importParsed(db, parsed, 'cash', { generic: true })).rejects.toThrow();
  });
});

describe('merging accounts with generic rows', () => {
  it('generic keys follow the target account', async () => {
    const { mergeAccounts } = await import('../src/core/accounts');
    const a = await createAccount(db, { bankId: 'mb', name: 'MB', initialBalance: 0 });
    const b = await createAccount(db, { bankId: 'mb', name: 'MB 2', initialBalance: 0 });
    await importParsed(db, rowsToParsed(parseGenericText(fx('generic_sms.txt'), NOW), a.id, NOW), a.id, { generic: true });
    await mergeAccounts(db, a.id, b.id);
    const all = await db.transactions.toArray();
    expect(all).toHaveLength(2);
    expect(all.every((t) => t.accountId === b.id && t.dedupeKey!.startsWith(`acc:${b.id}|`))).toBe(true);
    // Pasting the same SMS into the target account is recognised as a duplicate.
    const r = await importParsed(db, rowsToParsed(parseGenericText(fx('generic_sms.txt'), NOW), b.id, NOW), b.id, { generic: true });
    expect(r.added).toHaveLength(0);
  });
});

describe('review fixes (generic reader)', () => {
  const momo = () => createAccount(db, { bankId: 'momo', name: 'MoMo', initialBalance: 0 });

  it('#1 two identical confirmed rows in one batch are two transactions; pasting the batch again adds nothing', async () => {
    const acc = await momo();
    const rows = parseGenericText('16/12/2026\nCafe\n-30.000đ\nCafe\n-30.000đ', NOW);
    expect(rows).toHaveLength(2);
    const r1 = await importParsed(db, rowsToParsed(rows, acc.id, NOW), acc.id, { generic: true });
    expect(r1.added).toHaveLength(2);
    const r2 = await importParsed(db, rowsToParsed(rows, acc.id, NOW), acc.id, { generic: true });
    expect(r2.added).toHaveLength(0);
    expect(await db.transactions.count()).toBe(2);
  });

  it('#3 first saved without time, later the same payment with time -> one row, time filled', async () => {
    const acc = await momo();
    await importParsed(db, rowsToParsed(parseGenericText('16/12/2026 Cafe -30.000đ SD 70.000đ', NOW), acc.id, NOW), acc.id, { generic: true });
    const r = await importParsed(db, rowsToParsed(parseGenericText('16/12/2026 09:12 Cafe -30.000đ SD 70.000đ', NOW), acc.id, NOW), acc.id, { generic: true });
    expect(r.added).toHaveLength(0);
    const all = await db.transactions.toArray();
    expect(all).toHaveLength(1);
    expect(all[0].datetime).toBe('2026-12-16T09:12:00');
  });

  it('#4 memo above, time below the amount: each record keeps its own time', () => {
    const r = parseGenericText('16/12/2026\nGrab\n-45.000đ\n10:15\nHighlands\n-55.000đ\n11:20', NOW);
    expect(r.map((x) => [x.memo, x.time])).toEqual([
      ['Grab', '10:15:00'],
      ['Highlands', '11:20:00'],
    ]);
  });

  it('#5 direction words are whole words; "nhanh"/"ca nhan" are not "nhan"; conflicting words give no guess', () => {
    expect(parseGenericText('16/12/2026 10:00 Chuyen tien nhanh Napas 50,000 VND', NOW)[0].direction).toBe(null);
    expect(parseGenericText('16/12/2026 10:00 Tai khoan ca nhan 50,000 VND', NOW)[0].direction).toBe(null);
    expect(parseGenericText('16/12/2026 10:00 Hoan tien thanh toan 50,000 VND', NOW)[0].direction).toBe(null);
    expect(parseGenericText('16/12/2026 10:00 Nhan tien tu A 50,000 VND', NOW)[0].direction).toBe('in');
  });

  it('#6 account numbers with spaces give their LAST digits', () => {
    expect(parseGenericText('TK 0123 456 789 GD: -5,000 VND 16/12/2026 10:00', NOW)[0].accountTail).toBe('0123456789');
    expect(parseGenericText('TK 012xxx789 GD: -5,000 VND 16/12/2026 10:00', NOW)[0].accountTail).toBe('789');
  });

  it('#7 direction is inferred only from the nearest EARLIER balance, not any old one', () => {
    const row = { amount: 200000, direction: null, date: '2026-12-16', time: '09:00:00', balance: 800000, memo: 'X', accountTail: null };
    // An old, unrelated balance of 1,000,000 (March) and a nearer one of 600,000 (yesterday): 600,000 + 200,000 = 800,000 -> in.
    const stored = [
      { balance: 1000000, datetime: '2026-03-01T10:00:00' },
      { balance: 600000, datetime: '2026-12-15T10:00:00' },
    ];
    expect(inferDirections([row], stored)[0].direction).toBe('in');
    // Nearest earlier balance does not explain it -> stays unknown.
    expect(inferDirections([row], [{ balance: 1000000, datetime: '2026-12-15T10:00:00' }, { balance: 1, datetime: '2026-12-16T08:00:00' }])[0].direction).toBe(null);
  });

  it('#8 a masked tail matching another account (current has no number) is refused', async () => {
    await createAccount(db, { bankId: 'mb', name: 'MB chinh', initialBalance: 0, number: '0123456789' });
    const other = await createAccount(db, { bankId: 'mb', name: 'MB phu', initialBalance: 0 });
    const parsed = rowsToParsed(parseGenericText(fx('generic_sms.txt'), NOW), other.id, NOW);
    await expect(importParsed(db, parsed, other.id, { generic: true, accountTail: '789' })).rejects.toThrow(/MB chinh/);
  });
});
