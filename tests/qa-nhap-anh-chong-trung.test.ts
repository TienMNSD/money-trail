// QA nhap-anh-chong-trung: TC-NACT-001, 002, 004, 005, 006, 008..014, 017..020 (vitest).
// UI cases (003, 007, 015, 016) are driven in the browser pane. All account numbers are fake.
import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { webcrypto } from 'node:crypto';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { MoneyDB } from '../src/core/db';
import { importParsed, numberToConfirm, realDate, type ImportResult } from '../src/core/importer';
import { parseVcbText, dedupeKey, sortChain, chainBreaks, type ParsedTx } from '../src/core/vcbParser';
import { createAccount } from '../src/core/accounts';
import { addManual } from '../src/core/manual';
import { unpairTransfer, deleteTransaction } from '../src/core/manual';
import { resolveUndated } from '../src/core/dateResolve';
import { setCategoryHidden } from '../src/core/categoryEdit';
import { createBackup, parseBackup, restoreBackup } from '../src/core/backup';
import { accountBalances, totals } from '../src/core/stats';
import { hashFile } from '../src/ocr/ocr';
import type { Transaction } from '../src/core/types';

(globalThis as any).CustomEvent ??= class<T> extends Event {
  detail: T;
  constructor(type: string, init?: CustomEventInit<T>) {
    super(type, init);
    this.detail = init?.detail as T;
  }
};
// Node 18 has no global `crypto`; hashFile reads it.
if (!(globalThis as any).crypto) (globalThis as any).crypto = webcrypto;

const A = '0123456789012';
const B = '9876543210987';
const TODAY = new Date(2026, 11, 17, 12, 0, 0);

let db: MoneyDB;
let n = 0;
beforeEach(async () => {
  db = new MoneyDB('qa-nact-' + n++);
  await db.open();
});
afterEach(() => {
  vi.useRealTimers();
});
const today = () => vi.useFakeTimers({ toFake: ['Date'], now: TODAY });

const acct = (name: string, number?: string, bankId = 'vcb') => createAccount(db, { bankId, name, initialBalance: 0, number });
let seq = 100000000;
/** One VCB card in OCR text form. */
const card = (acc: string, amt: string, dt: string, bal: string | null, memo = 'CK toi 0123456789 NGUYEN VAN A', ref = `MBVCB.${seq++}`) =>
  `S6 du TK VCB ${acc} ${amt} VND luc ${dt}. ${bal ? `S6 du ${bal} VND. ` : ''}Ref ${ref}.${memo}\n`;
const px = (o: Partial<ParsedTx> & { amount: number; datetime: string }): ParsedTx => ({
  account: A, balance: null, ref: '', memo: 'x', counterparty: '', maybeTruncated: false, ...o,
});
const counts = async () => [await db.transactions.count(), await db.images.count()];
const allTx = () => db.transactions.orderBy('datetime').toArray();
const catMap = async () => new Map((await db.categories.toArray()).map((c) => [c.id, c]));

// ---------- TC-001 ----------
describe('TC-NACT-001 rejected images save nothing', () => {
  async function setup() {
    const a = await acct('VCB-A', A);
    const b = await acct('VCB-B', B);
    const momo = await acct('Momo', undefined, 'momo');
    const c = await acct('VCB-C', '6789');
    return { a, b, momo, c };
  }
  const img = (acc: string) => parseVcbText(card(acc, '-50,000', '15-12-2026 12:39:10', '950,000'));
  const nothing = async (accountsBefore: number) => {
    expect(await counts()).toEqual([0, 0]);
    expect(await db.accounts.count()).toBe(accountsBefore);
  };
  it('step 1 image of another account number: nothing saved; owner account is named when the picked account has no number', async () => {
    const { a, c } = await setup();
    const before = await db.accounts.count();
    let msg = '';
    await importParsed(db, img(B), a.id).catch((e) => (msg = e.message));
    expect(msg).toContain('0987');
    expect(msg).toContain('9012'); // both tails are shown
    await nothing(before);
    // picked account has a short number (6789): image number B is owned by VCB-B => rejected
    await importParsed(db, img(B), c.id).catch((e) => (msg = e.message));
    await nothing(before);
  });
  it('step 1b picked account has NO number and the image number belongs to VCB-B: message names VCB-B', async () => {
    await acct('VCB-B', B);
    const free = await acct('VCB-Free');
    const before = await db.accounts.count();
    let msg = '';
    await importParsed(db, img(B), free.id).catch((e) => (msg = e.message));
    expect(msg).toContain('VCB-B');
    expect(msg).not.toContain('VCB-Free');
    await nothing(before);
  });
  it('step 2 mixed numbers', async () => {
    const { a } = await setup();
    const before = await db.accounts.count();
    const p = parseVcbText(card(A, '-50,000', '15-12-2026 12:39:10', '950,000') + card(B, '-10,000', '15-12-2026 12:40:10', '940,000'));
    await expect(importParsed(db, p, a.id)).rejects.toThrow('nhiều tài khoản khác nhau');
    await nothing(before);
  });
  it('step 3 wallet without parser and cash', async () => {
    const { momo } = await setup();
    const before = await db.accounts.count();
    await expect(importParsed(db, img(A), momo.id)).rejects.toThrow('chưa hỗ trợ đọc ảnh');
    await expect(importParsed(db, img(A), 'cash')).rejects.toThrow('chưa hỗ trợ đọc ảnh');
    await nothing(before);
  });
  it('step 4 saved number …0987, image …9012: error shows both tails', async () => {
    const { b } = await setup();
    const before = await db.accounts.count();
    // B owns 9876543210987; try image of A (A also exists) into B
    let msg = '';
    await importParsed(db, img(A), b.id).catch((e) => (msg = e.message));
    expect(msg).toContain('9012');
    expect(msg).toContain('0987');
    await nothing(before);
  });
  it('step 5 saved short number 6789 vs image …9012', async () => {
    const { c } = await setup();
    const before = await db.accounts.count();
    let msg = '';
    await importParsed(db, img(A), c.id).catch((e) => (msg = e.message));
    // The number A belongs to the VCB-A account, or it mismatches 6789: either way rejected with 4 tails.
    expect(msg).toMatch(/9012/);
    await nothing(before);
  });
});

// ---------- TC-002 ----------
describe('TC-NACT-002 number confirmation (first import)', () => {
  const p3 = () =>
    parseVcbText(
      card(A, '-50,000', '15-12-2026 09:00:00', '950,000') + card(A, '+200,000', '15-12-2026 10:00:00', '1,150,000') + card(A, '-30,000', '15-12-2026 11:30:15', '1,120,000'),
    );
  it('account without number: numberToConfirm returns the number, DB untouched until import', async () => {
    const c = await acct('VCB-C');
    expect(await numberToConfirm(db, c.id, p3())).toBe(A);
    expect((await db.accounts.get(c.id))!.number).toBeUndefined();
    expect(await counts()).toEqual([0, 0]);
    // user cancels: the UI simply does not call importParsed => still empty. Agree: confirm again, then import.
    expect(await numberToConfirm(db, c.id, p3())).toBe(A);
    const r = await importParsed(db, p3(), c.id);
    expect(r.added).toHaveLength(3);
    expect((await db.accounts.get(c.id))!.number).toBe(A);
  });
  it('account with same full number: no question, saved directly', async () => {
    const e = await acct('VCB-E', A);
    expect(await numberToConfirm(db, e.id, p3())).toBeNull();
    expect((await importParsed(db, p3(), e.id)).added).toHaveLength(3);
  });
  it('account with a shorter valid number (tail of the image number): no question, upgraded silently, rows go to it', async () => {
    const d = await acct('VCB-D', '6789012');
    expect(await numberToConfirm(db, d.id, p3())).toBeNull(); // documented: no confirmation here
    const r = await importParsed(db, p3(), d.id);
    expect(r.added).toHaveLength(3);
    expect((await db.accounts.get(d.id))!.number).toBe(A);
    expect((await db.transactions.toArray()).every((t) => t.accountId === d.id)).toBe(true);
  });
  it('mixed numbers or no number: nothing to confirm', async () => {
    const c = await acct('VCB-C');
    expect(await numberToConfirm(db, c.id, [])).toBeNull();
    expect(await numberToConfirm(db, c.id, [px({ amount: -1, datetime: '2026-12-15T10:00:00', account: A }), px({ amount: -1, datetime: '2026-12-15T10:00:01', account: B })])).toBeNull();
  });
});

// ---------- TC-004 ----------
describe('TC-NACT-004 image hash', () => {
  const bytes = (...v: number[]) => new Blob([new Uint8Array(v)]);
  it('same bytes => same hash; different bytes => different hash', async () => {
    const x1 = await hashFile(bytes(1, 2, 3, 4));
    const x2 = await hashFile(bytes(1, 2, 3, 4));
    const x3 = await hashFile(bytes(1, 2, 3, 5));
    expect(x1).toBe(x2);
    expect(x1).not.toBe(x3);
  });
  it('X\' (other bytes, same transactions): every row is a duplicate, 0 new rows', async () => {
    const a = await acct('VCB-A', A);
    const text = card(A, '-50,000', '15-12-2026 09:00:00', '950,000') + card(A, '+200,000', '15-12-2026 10:00:00', '1,150,000');
    await importParsed(db, parseVcbText(text), a.id);
    const r = await importParsed(db, parseVcbText(text), a.id);
    expect(r.added).toHaveLength(0);
    expect(r.duplicates).toBe(2);
    expect(await db.transactions.count()).toBe(2);
  });
  it('a rejected import writes no images row (the importer never writes one)', async () => {
    const a = await acct('VCB-A', A);
    await expect(importParsed(db, parseVcbText(card(B, '-50,000', '15-12-2026 12:39:10', '950,000')), a.id)).rejects.toThrow();
    expect(await db.images.count()).toBe(0);
  });
});

// ---------- TC-005 ----------
describe('TC-NACT-005 VCB parser values and invalid dates', () => {
  const one = (amt: string, dt: string, bal = '1,000,000') => parseVcbText(card(A, amt, dt, bal, 'CK toi 0123456789 TEN A'));
  it('signs: - / en dash / em dash / tilde are money out, + is money in; zero dropped', () => {
    expect(one('-50,000', '15-12-2026 10:00:00')[0].amount).toBe(-50000);
    expect(one('+120,000', '15-12-2026 10:00:00')[0].amount).toBe(120000);
    for (const s of ['–', '—', '~']) expect(one(`${s}50,000`, '15-12-2026 10:00:00')[0].amount).toBe(-50000);
    expect(one('-0', '15-12-2026 10:00:00')).toHaveLength(0);
  });
  // BUG-NACT-01 fix: the parser keeps them; importParsed counts them in badDates and saves nothing for them.
  it('invalid time parts reach importParsed as bad dates (not silently dropped)', () => {
    for (const t of ['24:00:00', '10:60:00', '10:00:60']) expect(one('-5,000', `15-12-2026 ${t}`)).toHaveLength(1);
  });
  it('31-02 passes the parser but importParsed drops it and counts it in badDates', async () => {
    const a = await acct('VCB-A', A);
    const p = parseVcbText(card(A, '-1,000', '15-12-2026 10:00:00', '999,000') + card(A, '-2,000', '31-02-2026 10:00:00', '997,000', 'CK toi 0123456789 TEN B'));
    expect(realDate('2026-02-31T10:00:00')).toBe(false);
    const r = await importParsed(db, p, a.id);
    expect(r.badDates).toBe(1);
    expect(r.added).toHaveLength(1);
  });
  it.each([
    ['month 13', '15-13-2026'],
    ['day 00', '00-12-2026'],
    ['day 32', '32-12-2026'],
  ])('%s: card is not saved AND is counted as a bad-date card (user must be told)', async (_n, dt) => {
    const a = await acct('VCB-A', A);
    const text = card(A, '-1,000', '15-12-2026 10:00:00', '999,000') + card(A, '-2,000', `${dt} 10:00:00`, '997,000', 'CK toi 0123456789 TEN B');
    const parsed = parseVcbText(text);
    const r = await importParsed(db, parsed, a.id);
    expect(r.added).toHaveLength(1);
    // Decision Q3: the dropped card must show up as "thẻ bỏ vì ngày sai" so the image is not marked imported.
    // The parser drops these silently, so badDates stays 0 (BUG-NACT-01).
    expect(r.badDates).toBe(1);
  });
  it('last card: balance but no recipient => maybeTruncated(partial); both present => not', () => {
    const p1 = parseVcbText(card(A, '-5,000', '15-12-2026 10:00:00', '995,000', 'CK toi'));
    expect(p1[0].maybeTruncated).toBe(true);
    const p2 = parseVcbText(card(A, '-5,000', '15-12-2026 10:00:00', '995,000', 'CK toi 0123456789 TEN A'));
    expect(p2[0].maybeTruncated).toBe(false);
  });
  it('year 2062 / 2028 is parsed (future flag is applied at import)', () => {
    expect(one('-5,000', '15-12-2062 10:00:00')).toHaveLength(1);
    expect(one('-5,000', '15-12-2028 10:00:00')).toHaveLength(1);
  });
});

// ---------- TC-006 ----------
describe('TC-NACT-006 bad / future dates at import', () => {
  it('image 1: 2 valid + 31-02 => 2 saved, badDates 1; re-import after fix does not double', async () => {
    today();
    const a = await acct('VCB-A', A);
    const valid = card(A, '-1,000', '15-12-2026 09:00:00', '999,000') + card(A, '-2,000', '15-12-2026 09:30:00', '997,000');
    const r1 = await importParsed(db, parseVcbText(valid + card(A, '-3,000', '31-02-2026 10:00:00', '994,000', 'CK toi 0123456789 TEN B')), a.id);
    expect(r1.added).toHaveLength(2);
    expect(r1.badDates).toBe(1);
    expect(r1.future).toBe(0);
    const r2 = await importParsed(db, parseVcbText(valid + card(A, '-3,000', '15-12-2026 10:00:00', '994,000', 'CK toi 0123456789 TEN B')), a.id);
    expect(r2.added).toHaveLength(1);
    expect(r2.duplicates).toBe(2);
    expect(await db.transactions.count()).toBe(3);
  });
  it('image 2: future 20-12 + valid => both saved, future = 1; same-day and next-day boundary', async () => {
    today();
    const a = await acct('VCB-A', A);
    const r = await importParsed(db, parseVcbText(card(A, '-1,000', '20-12-2026 09:00:00', '999,000') + card(A, '-2,000', '15-12-2026 09:30:00', '997,000', 'CK toi 0123456789 TEN B')), a.id);
    expect(r.added).toHaveLength(2);
    expect(r.future).toBe(1);
    const b = await importParsed(db, parseVcbText(card(A, '-5,000', '17-12-2026 23:59:00', '900,000', 'CK toi 0123456789 TEN C')), a.id);
    expect(b.future).toBe(0); // today: no warning
    const c = await importParsed(db, parseVcbText(card(A, '-6,000', '18-12-2026 00:00:00', '894,000', 'CK toi 0123456789 TEN D')), a.id);
    expect(c.future).toBe(1);
  });
  it('image 3: all valid <= today => no warnings', async () => {
    today();
    const a = await acct('VCB-A', A);
    const r = await importParsed(db, parseVcbText(card(A, '-1,000', '15-12-2026 09:00:00', '999,000', 'CK toi 0123456789 TEN B')), a.id);
    expect(r.badDates).toBe(0);
    expect(r.future).toBe(0);
  });
});

// ---------- TC-008 ----------
describe('TC-NACT-008 overlapping images', () => {
  const G = [
    ['-50,000', '15-12-2026 09:00:00', '950,000'],
    ['+200,000', '15-12-2026 10:00:00', '1,150,000'],
    ['-30,000', '15-12-2026 11:30:15', '1,120,000'],
    ['-50,000', '15-12-2026 12:39:10', '1,070,000'],
    ['-120,000', '15-12-2026 14:00:00', '950,000'],
  ];
  const refs = G.map((_, i) => `MBVCB.20000000${i}`);
  const img = (idx: number[]) => parseVcbText(idx.map((i) => card(A, G[i][0], G[i][1], G[i][2], `CK toi 0123456789 TEN ${i}`, refs[i])).join(''));
  async function run(order: number[][]) {
    const a = await acct('VCB-A', A);
    const res: ImportResult[] = [];
    for (const o of order) res.push(await importParsed(db, img(o), a.id));
    const rows = await allTx();
    const keys = rows.map((r) => r.dedupeKey);
    return { res, rows, keys, a };
  }
  it.each([
    ['1 then 2', [[0, 1, 2], [1, 2, 3, 4]]],
    ['2 then 1', [[1, 2, 3, 4], [0, 1, 2]]],
    ['both in one go', [[0, 1, 2, 1, 2, 3, 4]]],
  ])('%s: exactly 5 rows, unique keys, same balance', async (_n, order) => {
    const { res, rows, keys, a } = await run(order as number[][]);
    expect(rows).toHaveLength(5);
    expect(new Set(keys).size).toBe(5);
    if (order.length === 2) {
      expect(res[1].added).toHaveLength(order[1].filter((i) => !order[0].includes(i)).length);
      expect(res[1].duplicates + res[1].updated.length).toBe(order[1].filter((i) => order[0].includes(i)).length);
    }
    const bal = accountBalances(rows as Transaction[], [a])[0];
    expect(bal.balance).toBe(950000);
    const t = totals(rows, await catMap());
    expect(t.expense).toBe(250000);
    expect(t.income).toBe(200000);
  });
  it('side case: two cards in one image, same second, same amount, different balance (two real payments)', async () => {
    const a = await acct('VCB-A', A);
    const p = parseVcbText(
      card(A, '-50,000', '15-12-2026 09:00:00', '950,000', 'CK toi 0123456789 TEN A', 'MBVCB.1') + card(A, '-50,000', '15-12-2026 09:00:00', '900,000', 'CK toi 0123456789 TEN A', 'MBVCB.2'),
    );
    expect(p).toHaveLength(2);
    await importParsed(db, p, a.id);
    // BUG-NACT-03: known limit kept by the owner's decision (17/12/2026): the second-precision key has no
    // balance, and changing it would re-key everyone's stored rows. Two equal payments in the same second merge.
    expect(await db.transactions.count()).toBe(1);
  });
});

// ---------- TC-009 ----------
describe('TC-NACT-009 fuzzy and minute-level matching', () => {
  const REF1 = 'MBVCB.100000001';
  const w = (d: string, bal: string, amt = '-50,000', ref = REF1, memo = 'CK toi 0123456789 TEN A') => parseVcbText(card(A, amt, d, bal, memo, ref));
  it('a: same day+amount+balance, time off by one char, same ref => 1 row', async () => {
    const a = await acct('VCB-A', A);
    await importParsed(db, w('15-12-2026 12:39:10', '1,000,000'), a.id);
    const r = await importParsed(db, w('15-12-2026 12:59:10', '1,000,000'), a.id);
    expect(r.added).toHaveLength(0);
    expect(await db.transactions.count()).toBe(1);
  });
  it('b: other day => new row', async () => {
    const a = await acct('VCB-A', A);
    await importParsed(db, w('15-12-2026 12:39:10', '1,000,000'), a.id);
    await importParsed(db, w('16-12-2026 12:39:10', '1,000,000'), a.id);
    expect(await db.transactions.count()).toBe(2);
  });
  it('c: other balance => new row', async () => {
    const a = await acct('VCB-A', A);
    await importParsed(db, w('15-12-2026 12:39:10', '1,000,000'), a.id);
    await importParsed(db, w('15-12-2026 12:59:10', '900,000'), a.id);
    expect(await db.transactions.count()).toBe(2);
  });
  it('d: pay / refund / pay same balance twice in one image => 3 rows; re-import => 3 duplicates', async () => {
    const a = await acct('VCB-A', A);
    const text = () =>
      card(A, '-50,000', '15-12-2026 09:00:00', '950,000', 'CK toi 0123456789 TEN A', 'MBVCB.31') +
      card(A, '+50,000', '15-12-2026 09:01:00', '1,000,000', 'CK toi 0123456789 TEN A', 'MBVCB.32') +
      card(A, '-50,000', '15-12-2026 09:02:00', '950,000', 'CK toi 0123456789 TEN A', 'MBVCB.99');
    await importParsed(db, parseVcbText(text()), a.id);
    expect(await db.transactions.count()).toBe(3);
    const r = await importParsed(db, parseVcbText(text()), a.id);
    expect(r.added).toHaveLength(0);
    expect(r.duplicates).toBe(3);
    expect(await db.transactions.count()).toBe(3);
  });
  it('d2: existing "pay" row only, new image has the second pay (time 2 min later, same balance, different ref) => new row', async () => {
    const a = await acct('VCB-A', A);
    await importParsed(db, w('15-12-2026 09:00:00', '950,000', '-50,000', 'MBVCB.4100000031'), a.id);
    const r = await importParsed(db, w('15-12-2026 09:02:00', '950,000', '-50,000', 'MBVCB.4100000999'), a.id);
    expect(r.added).toHaveLength(1);
  });
  it('e: ref differs by 3 chars => new row (by 1 char => merged)', async () => {
    const a = await acct('VCB-A', A);
    await importParsed(db, w('15-12-2026 12:39:10', '1,000,000', '-50,000', 'MBVCB.100000001'), a.id);
    await importParsed(db, w('15-12-2026 12:59:10', '1,000,000', '-50,000', 'MBVCB.100000999'), a.id);
    expect(await db.transactions.count()).toBe(2);
    const acc2 = await acct('VCB-B', B);
    await importParsed(db, parseVcbText(card(B, '-50,000', '15-12-2026 12:39:10', '1,000,000', 'CK toi 0123456789 TEN A', 'MBVCB.100000001')), acc2.id);
    await importParsed(db, parseVcbText(card(B, '-50,000', '15-12-2026 12:59:10', '1,000,000', 'CK toi 0123456789 TEN A', 'MBVCB.100000002')), acc2.id);
    expect((await db.transactions.where('accountId').equals(acc2.id).toArray()).length).toBe(1);
  });
  it('f: row with seconds + same payment at minute level without balance => 1 row, keeps seconds key', async () => {
    const a = await acct('VCB-A', A);
    await importParsed(db, [px({ amount: -30000, datetime: '2026-12-15T10:00:05', balance: 500000, ref: 'R1', memo: 'a', counterparty: 'X' })], a.id);
    const r = await importParsed(db, [px({ amount: -30000, datetime: '2026-12-15T10:00:00', balance: null, precision: 'minute', memo: 'a' })], a.id);
    expect(r.added).toHaveLength(0);
    const rows = await allTx();
    expect(rows).toHaveLength(1);
    expect(rows[0].datetime).toBe('2026-12-15T10:00:05');
    expect(rows[0].dedupeKey).toBe(`${A}|2026-12-15T10:00:05|-30000`);
  });
  it('g: two -30,000 in the same minute with different balances (minute precision) => 2 rows, stable on re-import', async () => {
    const a = await acct('VCB-A', A);
    const mk = () => [
      px({ amount: -30000, datetime: '2026-12-15T10:00:00', balance: 500000, precision: 'minute' }),
      px({ amount: -30000, datetime: '2026-12-15T10:00:00', balance: 470000, precision: 'minute' }),
    ];
    await importParsed(db, mk(), a.id);
    expect(await db.transactions.count()).toBe(2);
    const r = await importParsed(db, mk(), a.id);
    expect(r.added).toHaveLength(0);
    expect(await db.transactions.count()).toBe(2);
  });
  it('h: minute-precision row, same amount/balance but time 2 chars off => NOT fuzzy merged', async () => {
    const a = await acct('VCB-A', A);
    await importParsed(db, [px({ amount: -30000, datetime: '2026-12-15T10:00:00', balance: 500000, precision: 'minute' })], a.id);
    await importParsed(db, [px({ amount: -30000, datetime: '2026-12-15T10:22:00', balance: 500000, precision: 'minute' })], a.id);
    expect(await db.transactions.count()).toBe(2);
  });
});

// ---------- TC-010 ----------
describe('TC-NACT-010 completing a truncated memo', () => {
  const cut = (memo = 'CK toi 0123456') => parseVcbText(card(A, '-500,000', '15-12-2026 09:00:00', null, memo, 'MBVCB.500001'));
  const full = () => parseVcbText(card(A, '-500,000', '15-12-2026 09:00:00', '4,500,000', 'CK toi 0123456 RUT TIEN ATM', 'MBVCB.500001'));
  async function base() {
    const a = await acct('VCB-A', A);
    await importParsed(db, cut(), a.id);
    const row = (await allTx())[0];
    expect(row.partial).toBe(true);
    return { a, row };
  }
  it('plain row: memo full, balance filled, category re-suggested, counted as updated', async () => {
    const { a, row } = await base();
    const r = await importParsed(db, full(), a.id);
    expect(r.updated).toHaveLength(1);
    const now = (await allTx())[0];
    expect(now.memo).toContain('RUT TIEN ATM');
    expect(now.balance).toBe(4500000);
    expect(now.partial).toBe(false);
    expect(now.categoryId).not.toBe(row.categoryId);
  });
  it('categoryManual row: memo updated, category kept', async () => {
    const { a, row } = await base();
    await db.transactions.update(row.id!, { categoryId: 'an-uong', categoryManual: true });
    await importParsed(db, full(), a.id);
    const now = (await allTx())[0];
    expect(now.memo).toContain('RUT TIEN ATM');
    expect(now.categoryId).toBe('an-uong');
  });
  it('paired (chuyen-noi-bo) row: memo updated, category kept', async () => {
    const { a, row } = await base();
    await db.transactions.update(row.id!, { categoryId: 'chuyen-noi-bo' });
    await importParsed(db, full(), a.id);
    const now = (await allTx())[0];
    expect(now.memo).toContain('RUT TIEN ATM');
    expect(now.categoryId).toBe('chuyen-noi-bo');
  });
  it('hidden category row: memo updated, category kept', async () => {
    const { a, row } = await base();
    await db.transactions.update(row.id!, { categoryId: 'an-uong' });
    await setCategoryHidden(db, 'an-uong', true);
    await importParsed(db, full(), a.id);
    const now = (await allTx())[0];
    expect(now.memo).toContain('RUT TIEN ATM');
    expect(now.categoryId).toBe('an-uong');
  });
  it('shorter memo, or first 10 chars differ on a non-partial row: memo kept, duplicate', async () => {
    const a = await acct('VCB-A', A);
    await importParsed(db, parseVcbText(card(A, '-500,000', '15-12-2026 09:00:00', '4,500,000', 'CK toi 0123456789 TEN A', 'MBVCB.500001')), a.id);
    let r = await importParsed(db, parseVcbText(card(A, '-500,000', '15-12-2026 09:00:00', '4,500,000', 'CK toi 01', 'MBVCB.500001')), a.id);
    expect(r.duplicates).toBe(1);
    r = await importParsed(db, parseVcbText(card(A, '-500,000', '15-12-2026 09:00:00', '4,500,000', 'ZZZZZZZZZZ rest of a much longer memo here to be longer', 'MBVCB.500001')), a.id);
    expect(r.duplicates).toBe(1);
    expect((await allTx())[0].memo).toContain('TEN A');
  });
});

// ---------- TC-011 ----------
describe('TC-NACT-011 dateGuessed correction', () => {
  async function seed(...dates: string[]) {
    const a = await acct('VCB-A', A);
    for (const d of dates)
      await importParsed(db, [px({ amount: -80000, datetime: `${d}T10:00:00`, balance: 920000, dateGuessed: true, ref: 'G' + d, precision: undefined })], a.id);
    return a;
  }
  const real = (d: string, o: Partial<ParsedTx> = {}) => parseVcbText(card(A, '-80,000', `${d} 10:00:00`, '920,000', 'CK toi 0123456789 TEN A')).map((p) => ({ ...p, ...o }));
  it.each([
    ['15-12 (3 days)', '15-12-2026', true],
    ['19-12 (7 days)', '19-12-2026', true],
    ['20-12 (8 days)', '20-12-2026', false],
  ])('%s', async (_n, d, corrected) => {
    const a = await seed('2026-12-12');
    const r = await importParsed(db, real(d), a.id);
    const rows = await allTx();
    if (corrected) {
      expect(rows).toHaveLength(1);
      expect(rows[0].datetime.slice(0, 10)).toBe(d.split('-').reverse().join('-'));
      expect(rows[0].dateGuessed).toBeFalsy();
      expect(r.added).toHaveLength(0);
    } else {
      expect(rows).toHaveLength(2);
      expect(rows.find((x) => x.dateGuessed)).toBeTruthy();
    }
  });
  it('different minute or different balance => new row, guessed row untouched', async () => {
    const a = await seed('2026-12-12');
    await importParsed(db, parseVcbText(card(A, '-80,000', '15-12-2026 10:01:00', '920,000', 'CK toi 0123456789 TEN A')), a.id);
    await importParsed(db, parseVcbText(card(A, '-80,000', '15-12-2026 10:00:00', '900,000', 'CK toi 0123456789 TEN A')), a.id);
    const rows = await allTx();
    expect(rows).toHaveLength(3);
    expect(rows.filter((x) => x.dateGuessed)).toHaveLength(1);
  });
  it('two guessed rows: the nearest in date is corrected', async () => {
    const a = await seed('2026-12-12', '2026-12-14');
    await importParsed(db, real('15-12-2026'), a.id);
    const rows = await allTx();
    expect(rows).toHaveLength(2);
    expect(rows.find((x) => !x.dateGuessed)!.datetime.slice(0, 10)).toBe('2026-12-15');
    expect(rows.find((x) => x.dateGuessed)!.datetime.slice(0, 10)).toBe('2026-12-12');
  });
});

// ---------- TC-012 ----------
describe('TC-NACT-012 hand-entered rows joined with screenshot rows', () => {
  const shot = (acc: string, amt: string, dt: string, bal = '800,000') => parseVcbText(card(acc, amt, dt, bal, 'CK toi 0123456789 TEN A', 'MBVCB.777'));
  async function manual(accountId: string, amount: number, when: string) {
    return addManual(db, { accountId, amount, datetime: when, categoryId: 'an-uong' });
  }
  it('<= 24h: 1 row, joined, category kept, counted updated', async () => {
    const a = await acct('VCB-A', A);
    const m = await manual(a.id, -200000, '2026-12-16T20:00:00');
    const r = await importParsed(db, shot(A, '-200,000', '17-12-2026 08:00:00'), a.id);
    expect(r.added).toHaveLength(0);
    expect(r.updated).toHaveLength(1);
    const rows = await allTx();
    expect(rows).toHaveLength(1);
    expect(rows[0].id).toBe(m.id);
    expect(rows[0].dedupeKey).toBeTruthy();
    expect(rows[0].datetime).toBe('2026-12-17T08:00:00');
    expect(rows[0].balance).toBe(800000);
    expect(rows[0].categoryId).toBe('an-uong');
    expect(rows[0].categoryManual).toBe(true);
  });
  it('25h, other account, other sign => 2 rows', async () => {
    const a = await acct('VCB-A', A);
    const b = await acct('VCB-B', B);
    await manual(a.id, -200000, '2026-12-16T20:00:00');
    await importParsed(db, shot(A, '-200,000', '17-12-2026 21:00:00'), a.id);
    expect(await db.transactions.count()).toBe(2);
    await manual(b.id, -300000, '2026-12-16T20:00:00');
    await importParsed(db, shot(A, '-300,000', '17-12-2026 08:00:00', '500,000'), a.id); // manual is in B, image into A
    expect(await db.transactions.count()).toBe(4);
    await manual(a.id, 400000, '2026-12-16T20:00:00');
    await importParsed(db, shot(A, '-400,000', '17-12-2026 08:00:00', '100,000'), a.id);
    expect(await db.transactions.count()).toBe(6);
  });
  it('two manual rows same amount: only the nearest is joined', async () => {
    const a = await acct('VCB-A', A);
    const far = await manual(a.id, -200000, '2026-12-16T10:00:00');
    const near = await manual(a.id, -200000, '2026-12-17T07:00:00');
    await importParsed(db, shot(A, '-200,000', '17-12-2026 08:00:00'), a.id);
    const rows = await allTx();
    expect(rows).toHaveLength(2);
    expect(rows.find((x) => x.id === near.id)!.dedupeKey).toBeTruthy();
    expect(rows.find((x) => x.id === far.id)!.dedupeKey).toBeUndefined();
  });
  it('manual -200,000 in A and screenshot +200,000 in B 3 minutes later: not paired, spending kept', async () => {
    const a = await acct('VCB-A', A);
    const b = await acct('VCB-B', B);
    const m = await manual(a.id, -200000, '2026-12-17T10:00:00');
    const r = await importParsed(db, shot(B, '+200,000', '17-12-2026 10:03:00'), b.id);
    expect(r.paired).toBe(0);
    const rows = await allTx();
    const mine = rows.find((x) => x.id === m.id)!;
    expect(mine.categoryId).toBe('an-uong');
    expect(mine.transferPeer).toBeUndefined();
    expect(rows.every((x) => x.categoryId !== 'chuyen-noi-bo')).toBe(true);
    expect(totals(rows, await catMap()).expense).toBe(200000);
  });
});

// ---------- TC-013..014 ----------
describe('TC-NACT-013/014 pairing with transferPeer, un-pairing', () => {
  const out = (acc: string, when: string, amt = '-500,000', bal = '4,500,000') => parseVcbText(card(acc, amt, when, bal, 'CK toi 0123456789 TEN A', 'MBVCB.8' + when.replace(/\D/g, '').slice(0, 6)));
  async function two() {
    return { a: await acct('VCB-A', A), b: await acct('VCB-B', B) };
  }
  it('10:09 pairs symmetrically with transferPeer; totals unchanged; re-import does not re-pair', async () => {
    const { a, b } = await two();
    await importParsed(db, out(A, '15-12-2026 10:00:00'), a.id);
    const r = await importParsed(db, out(B, '15-12-2026 10:09:00', '+500,000', '1,500,000'), b.id);
    expect(r.paired).toBe(1);
    const rows = await allTx();
    expect(rows.every((x) => x.categoryId === 'chuyen-noi-bo')).toBe(true);
    const [x, y] = rows;
    expect(x.transferPeer).toBe(y.id);
    expect(y.transferPeer).toBe(x.id);
    const t = totals(rows, await catMap());
    expect(t.expense + t.income).toBe(0);
    const again = await importParsed(db, out(B, '15-12-2026 10:09:00', '+500,000', '1,500,000'), b.id);
    expect(again.added).toHaveLength(0);
    expect(again.paired).toBe(0);
    expect(await db.transactions.count()).toBe(2);
  });
  it('10:11 (over 10 min), same account, 1 dong off, categoryManual: never paired', async () => {
    const { a, b } = await two();
    await importParsed(db, out(A, '15-12-2026 10:00:00'), a.id);
    expect((await importParsed(db, out(B, '15-12-2026 10:11:00', '+500,000', '1,500,000'), b.id)).paired).toBe(0);
    expect((await importParsed(db, out(B, '15-12-2026 10:02:00', '+499,999', '1,999,999'), b.id)).paired).toBe(0);
    expect((await importParsed(db, out(A, '15-12-2026 10:03:00', '+500,000', '5,000,000'), a.id)).paired).toBe(0); // same account
    const manualB = await addManual(db, { accountId: b.id, amount: 500000, datetime: '2026-12-15T10:04:00', categoryId: 'nhan-tien' });
    expect((await db.transactions.get(manualB.id!))!.transferPeer).toBeUndefined();
    expect((await allTx()).some((x) => x.transferPeer != null)).toBe(false);
  });
  it('three candidates: nearest in time wins, each row in at most one pair', async () => {
    const { a, b } = await two();
    await importParsed(db, out(A, '15-12-2026 10:00:00', '-500,000', '4,500,000'), a.id); // gap 4 min
    await importParsed(db, out(A, '15-12-2026 10:05:00', '-500,000', '4,000,000'), a.id); // gap 1 min
    const r = await importParsed(db, out(B, '15-12-2026 10:04:00', '+500,000', '1,500,000'), b.id);
    expect(r.paired).toBe(1);
    const rows = await allTx();
    const paired = rows.filter((x) => x.transferPeer != null);
    expect(paired).toHaveLength(2);
    expect(paired.map((x) => x.datetime).sort()).toEqual(['2026-12-15T10:04:00', '2026-12-15T10:05:00']);
    expect(rows.find((x) => x.datetime === '2026-12-15T10:00:00')!.categoryId).not.toBe('chuyen-noi-bo');
  });
  async function pairedSetup() {
    const { a, b } = await two();
    // a month with other spending
    await importParsed(db, parseVcbText(card(A, '-100,000', '14-12-2026 09:00:00', '5,000,000', 'CK toi 0123456789 TEN Z', 'MBVCB.123')), a.id);
    await importParsed(db, out(A, '15-12-2026 10:00:00'), a.id);
    await importParsed(db, out(B, '15-12-2026 10:09:00', '+500,000', '1,500,000'), b.id);
    const rows = await allTx();
    return { a, b, rows, outRow: rows.find((x) => x.amount === -500000)!, inRow: rows.find((x) => x.amount === 500000)! };
  }
  it('TC-014 step 2-3: unpair via one side resets both, totals grow by 500k each, no re-pair, no duplicates', async () => {
    const { b, outRow, inRow } = await pairedSetup();
    const cm = await catMap();
    const before = totals(await allTx(), cm);
    await unpairTransfer(db, inRow.id!);
    const o = (await db.transactions.get(outRow.id!))!;
    const i = (await db.transactions.get(inRow.id!))!;
    expect(o.categoryId).toBe('chuyen-khoan-di');
    expect(i.categoryId).toBe('nhan-tien');
    expect(o.categoryManual).toBe(true);
    expect(i.categoryManual).toBe(true);
    expect(o.transferPeer).toBeUndefined();
    expect(i.transferPeer).toBeUndefined();
    const after = totals(await allTx(), cm);
    expect(after.expense - before.expense).toBe(500000);
    expect(after.income - before.income).toBe(500000);
    // re-import (other bytes, same transactions) and a new +500k within 10 min
    const again = await importParsed(db, out(B, '15-12-2026 10:09:00', '+500,000', '1,500,000'), b.id);
    expect(again.added).toHaveLength(0);
    const fresh = await importParsed(db, out(B, '15-12-2026 10:06:00', '+500,000', '2,000,000'), b.id);
    expect(fresh.paired).toBe(0);
    expect((await db.transactions.get(outRow.id!))!.categoryId).toBe('chuyen-khoan-di');
    expect(await db.transactions.count()).toBe(4);
  });
  it('TC-014 step 5: peer deleted (orphan transferPeer) => unpair does not throw, leftover side gets fallback category', async () => {
    const { outRow, inRow } = await pairedSetup();
    await db.transactions.delete(outRow.id!);
    await unpairTransfer(db, inRow.id!);
    const i = (await db.transactions.get(inRow.id!))!;
    expect(i.categoryId).toBe('nhan-tien');
    expect(i.transferPeer).toBeUndefined();
  });
  it('TC-014 step 5b: deleteTransaction on one paired screenshot side frees the other', async () => {
    const { outRow, inRow } = await pairedSetup();
    await deleteTransaction(db, outRow.id!);
    const i = (await db.transactions.get(inRow.id!))!;
    expect(i.categoryId).toBe('nhan-tien');
    expect(i.transferPeer).toBeUndefined();
  });
  it('TC-014 step 6: unpair twice is idempotent, and does not overwrite a category the user picked afterwards', async () => {
    const { outRow, inRow } = await pairedSetup();
    await unpairTransfer(db, inRow.id!);
    await unpairTransfer(db, inRow.id!);
    expect((await db.transactions.get(outRow.id!))!.categoryId).toBe('chuyen-khoan-di');
    // user then re-categorises the (now ordinary) outgoing row; a stale second "Bỏ ghép" must not undo that
    await db.transactions.update(outRow.id!, { categoryId: 'an-uong', categoryManual: true });
    await unpairTransfer(db, outRow.id!);
    expect((await db.transactions.get(outRow.id!))!.categoryId).toBe('an-uong');
  });
});

// ---------- TC-017 ----------
describe('TC-NACT-017 resolveUndated', () => {
  const und = (time: string, amount: number, balance: number | null, notBefore?: string): ParsedTx =>
    px({ amount, balance, datetime: `0000-00-00T${time}:00`, undated: true, notBefore, precision: 'minute' });
  const stored = (a: string, amount: number, balance: number, dt: string) =>
    db.transactions.add({ source: 'bank', accountId: a, amount, balance, datetime: dt, memo: 'm', categoryId: 'chi-khac', createdAt: 1, updatedAt: 1, dedupeKey: `${A}|${dt}|${amount}` } as Transaction);
  it('overlap with exactly 1 stored tx => date assigned, dateGuessed true', async () => {
    const a = await acct('VCB-A', A);
    await stored(a.id, -50000, 950000, '2026-12-10T10:30:00');
    const r = await resolveUndated(db, a.id, [und('10:30', -50000, 950000)], TODAY);
    expect(r.unresolved).toBeNull();
    expect(r.parsed[0].datetime).toBe('2026-12-10T10:30:00');
    expect(r.parsed[0].dateGuessed).toBe(true);
  });
  it('overlap with 2 stored txs => unresolved', async () => {
    const a = await acct('VCB-A', A);
    await stored(a.id, -50000, 950000, '2026-12-10T10:30:00');
    await stored(a.id, -50000, 950000, '2026-12-11T10:30:15');
    const r = await resolveUndated(db, a.id, [und('10:30', -50000, 950000)], TODAY);
    expect(r.unresolved).not.toBeNull();
    expect(r.parsed.filter((p) => p.undated)).toHaveLength(0); // undated not passed on as dated
  });
  it('balance chain: exactly one anchor => its date; two anchors => unresolved; none => unresolved', async () => {
    const a = await acct('VCB-A', A);
    await stored(a.id, -100, 900, '2026-12-10T12:00:00');
    let r = await resolveUndated(db, a.id, [und('09:00', 50, 1000)], TODAY);
    expect(r.unresolved).toBeNull();
    expect(r.parsed[0].datetime.slice(0, 10)).toBe('2026-12-10');
    await stored(a.id, -100, 900, '2026-12-11T12:00:00');
    r = await resolveUndated(db, a.id, [und('09:00', 50, 1000)], TODAY);
    expect(r.unresolved).not.toBeNull();
    r = await resolveUndated(db, a.id, [und('09:00', 50, 777)], TODAY);
    expect(r.unresolved).not.toBeNull();
  });
  it('importParsed refuses a still-undated item and saves nothing', async () => {
    const a = await acct('VCB-A', A);
    await expect(importParsed(db, [und('09:00', 50, 1000), px({ amount: -1, datetime: '2026-12-10T10:00:00', balance: 5 })], a.id)).rejects.toThrow('chưa có ngày');
    expect(await db.transactions.count()).toBe(0);
  });
});

// ---------- TC-018 ----------
describe('TC-NACT-018 sortChain / chainBreaks', () => {
  const T = '2026-12-15T10:00:00';
  it('transfer + fee in the same second sort into a valid chain, even when given reversed', () => {
    const prev = { amount: 0, balance: 5000000, datetime: '2026-12-15T09:00:00' };
    const fee = { amount: -7700, balance: 3992300, datetime: T };
    const xfer = { amount: -1000000, balance: 4000000, datetime: T };
    const out = sortChain([fee, xfer, prev]);
    expect(out.map((x) => x.balance)).toEqual([5000000, 4000000, 3992300]);
    expect(chainBreaks(out)).toEqual([]);
    expect(out[out.length - 1].balance).toBe(3992300);
    // no previous row either
    expect(sortChain([fee, xfer]).map((x) => x.balance)).toEqual([4000000, 3992300]);
  });
  it('1 dong break is reported at the right index; missing balance is skipped without throwing', () => {
    const rows = [
      { amount: 0, balance: 1000, datetime: '2026-12-15T09:00:00' },
      { amount: -100, balance: 900, datetime: '2026-12-15T09:01:00' },
      { amount: -100, balance: 801, datetime: '2026-12-15T09:02:00' },
      { amount: -100, balance: null, datetime: '2026-12-15T09:03:00' },
      { amount: -100, balance: 600, datetime: '2026-12-15T09:04:00' },
    ];
    expect(chainBreaks(rows)).toEqual([2]);
  });
  it('more than 5 in one second does not hang and keeps all rows', () => {
    const rows = Array.from({ length: 8 }, (_, i) => ({ amount: -1, balance: 100 - i, datetime: T }));
    const out = sortChain(rows);
    expect(out).toHaveLength(8);
  });
});

// ---------- TC-019 ----------
describe('TC-NACT-019 failure mid-import saves nothing', () => {
  it('error on the 3rd insert: no rows, number not saved; retry saves exactly 3', async () => {
    const c = await acct('VCB-C');
    await importParsed(db, parseVcbText(card('', '-1,000', '14-12-2026 08:00:00', '999,000')).map((p) => ({ ...p, account: '' })), c.id).catch(() => {});
    const before = await db.transactions.count();
    const text = card(A, '-50,000', '15-12-2026 09:00:00', '950,000') + card(A, '+200,000', '15-12-2026 10:00:00', '1,150,000') + card(A, '-30,000', '15-12-2026 11:30:15', '1,120,000', 'CK toi 0123456789 TEN A');
    const orig = db.transactions.add.bind(db.transactions);
    let k = 0;
    (db.transactions as any).add = (...args: any[]) => {
      if (++k === 3) throw new Error('boom');
      return (orig as any)(...args);
    };
    await expect(importParsed(db, parseVcbText(text), c.id)).rejects.toThrow('boom');
    expect(await db.transactions.count()).toBe(before);
    expect((await db.accounts.get(c.id))!.number).toBeUndefined();
    expect(await db.images.count()).toBe(0);
    (db.transactions as any).add = orig;
    const r = await importParsed(db, parseVcbText(text), c.id);
    expect(r.added).toHaveLength(3);
    expect(await db.transactions.count()).toBe(before + 3);
    expect((await db.accounts.get(c.id))!.number).toBe(A);
  });
});

// ---------- TC-020 ----------
describe('TC-NACT-020 DB upgrade and backup', () => {
  it('old v4 DB with vcb-<number> account: re-importing adds 0 rows', async () => {
    const name = 'qa-nact-old-' + n++;
    const old = new Dexie(name);
    old.version(4).stores({
      transactions: '++id, source, accountId, datetime, categoryId, dedupeKey, [source+datetime]',
      categories: 'id, kind, order', rules: '++id, &pattern, categoryId', budgets: 'id', settings: 'key', images: 'hash', accounts: 'id, type, order',
    });
    await old.open();
    const parsed = parseVcbText(card(A, '-50,000', '15-12-2026 09:00:00', '950,000', 'CK toi 0123456789 TEN A') + card(A, '+200,000', '15-12-2026 10:00:00', '1,150,000', 'CK toi 0123456789 TEN A'));
    const accId = 'vcb-' + A;
    await old.table('accounts').bulkAdd([
      { id: 'cash', name: 'Tiền mặt', type: 'cash', initialBalance: 0, order: 0 },
      { id: accId, name: 'VCB', type: 'bank', bank: 'VCB', number: A, initialBalance: 0, order: 1 },
    ]);
    await old.table('transactions').bulkAdd(parsed.map((p) => ({ source: 'bank', accountId: accId, amount: p.amount, datetime: p.datetime, memo: p.memo, account: p.account, balance: p.balance, ref: p.ref, dedupeKey: dedupeKey(p), categoryId: 'chi-khac', createdAt: 1, updatedAt: 1 })));
    await old.table('images').add({ hash: 'abc', importedAt: 1, found: 2 });
    old.close();
    const up = new MoneyDB(name);
    await up.open();
    const r = await importParsed(up, parsed, accId);
    expect(r.added).toHaveLength(0);
    expect(await up.transactions.count()).toBe(2);
    expect(await up.images.get('abc')).toBeTruthy();
  });
  it('backup keeps images and transferPeer (both sides); re-import after restore adds 0; unpair works', async () => {
    const a = await acct('VCB-A', A);
    const b = await acct('VCB-B', B);
    const o = parseVcbText(card(A, '-500,000', '15-12-2026 10:00:00', '4,500,000', 'CK toi 0123456789 TEN A', 'MBVCB.801'));
    const i = parseVcbText(card(B, '+500,000', '15-12-2026 10:09:00', '1,500,000', 'CK toi 0123456789 TEN A', 'MBVCB.802'));
    await importParsed(db, o, a.id);
    await importParsed(db, i, b.id);
    await db.images.add({ hash: 'h1', importedAt: 1, found: 1 });
    const file = JSON.stringify(await createBackup(db));
    const db2 = new MoneyDB('qa-nact-r-' + n++);
    await db2.open();
    await restoreBackup(db2, parseBackup(file));
    expect(await db2.images.get('h1')).toBeTruthy();
    const rows = await db2.transactions.toArray();
    const [x, y] = rows;
    expect(x.transferPeer).toBe(y.id);
    expect(y.transferPeer).toBe(x.id);
    expect((await importParsed(db2, o, a.id)).added).toHaveLength(0);
    expect((await importParsed(db2, i, b.id)).added).toHaveLength(0);
    expect(await db2.transactions.count()).toBe(2);
    await unpairTransfer(db2, x.id!);
    expect((await db2.transactions.get(y.id!))!.transferPeer).toBeUndefined();
    expect((await db2.transactions.get(x.id!))!.categoryId).toMatch(/chuyen-khoan-di|nhan-tien/);
  });
  // BUG-NACT-02 fix: un-pair only acts on a row still linked; an old unlinked row is edited in the category picker instead.
  it('older backup (dbVersion 6) with chuyen-noi-bo rows without transferPeer restores; unpair does not throw', async () => {
    const a = await acct('VCB-A', A);
    await importParsed(db, parseVcbText(card(A, '-500,000', '15-12-2026 10:00:00', '4,500,000', 'CK toi 0123456789 TEN A', 'MBVCB.801')), a.id);
    const t = (await allTx())[0];
    await db.transactions.update(t.id!, { categoryId: 'chuyen-noi-bo', transferPeer: undefined });
    const b: any = JSON.parse(JSON.stringify(await createBackup(db)));
    b.dbVersion = 6;
    for (const x of b.data.transactions) delete x.transferPeer;
    const db2 = new MoneyDB('qa-nact-r-' + n++);
    await db2.open();
    await restoreBackup(db2, parseBackup(JSON.stringify(b)));
    const row = (await db2.transactions.toArray())[0];
    await expect(unpairTransfer(db2, row.id!)).resolves.toBeUndefined();
    expect((await db2.transactions.get(row.id!))!.categoryId).toBe('chuyen-noi-bo');
  });
});
