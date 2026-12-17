// QA: generic reader + paste box (qa/testcases/doc-chung-va-dan-chu.md). Synthetic fixtures only.
// readPaste() in ImportSheet.tsx is UI code, so `paste()` below mirrors its decision logic
// (parserFor -> dedicated import, else parseGenericText -> review rows).
import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach } from 'vitest';
import fs from 'node:fs';
import { MoneyDB } from '../src/core/db';
import { parseGenericText, inferDirections, rowsToParsed, type GenericRow } from '../src/core/genericParser';
import { importParsed } from '../src/core/importer';
import { createAccount } from '../src/core/accounts';
import { addManual } from '../src/core/manual';
import { canReadScreenshots, parserFor } from '../src/core/banks';
import { resolveUndated } from '../src/core/dateResolve';
import { totals } from '../src/core/stats';
import { INTERNAL_CATEGORY } from '../src/core/categories';
import type { Category } from '../src/core/types';

(globalThis as any).CustomEvent ??= class<T> extends Event {
  detail: T;
  constructor(type: string, init?: CustomEventInit<T>) {
    super(type, init);
    this.detail = init?.detail as T;
  }
};

const fx = (name: string) => fs.readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8');
const NOW = new Date(2026, 11, 17, 12, 0, 0);
const dir = (rows: GenericRow[], ds: ('in' | 'out')[]) => rows.map((r, i) => ({ ...r, direction: r.direction ?? ds[i] }));

let db: MoneyDB;
let n = 0;
beforeEach(async () => {
  db = new MoneyDB('qa-dcdc-' + n++);
  await db.open();
});

const acc = (bankId: string, number?: string) => createAccount(db, { bankId, name: bankId, initialBalance: 0, number });
const cats = async () => new Map<string, Category>((await db.categories.toArray()).map((c) => [c.id, c]));

/** Mirror of ImportSheet.readPaste. */
async function paste(accountId: string, text: string): Promise<{ saved?: number; review?: GenericRow[]; error?: string }> {
  const a = (await db.accounts.get(accountId))!;
  const parse = parserFor(a.bankId);
  const parsed = parse ? parse(text) : [];
  if (!parsed.length) {
    const rows = parseGenericText(text, NOW);
    if (!rows.length) return { error: 'Không tìm thấy giao dịch nào trong nội dung đã dán.' };
    return { review: inferDirections(rows, await db.transactions.where('accountId').equals(accountId).toArray()) };
  }
  const { parsed: ready } = await resolveUndated(db, accountId, parsed);
  const r = await importParsed(db, ready, accountId);
  return { saved: r.added.length };
}

describe('TC-DCDC-001 dedicated readers on paste', () => {
  for (const [bank, file] of [['vcb', 'vcb_ocr_eng.txt'], ['bidv', 'bidv_ocr_1.txt'], ['techcombank', 'tcb_ocr_1.txt']] as const) {
    it(`TC-DCDC-001 ${bank}: dedicated parser used, saved at once, no review`, async () => {
      const a = await acc(bank);
      const expected = parserFor(bank)!(fx(file)).length;
      expect(expected).toBeGreaterThan(0);
      const r = await paste(a.id, fx(file));
      expect(r.review).toBeUndefined();
      expect(r.saved).toBeGreaterThan(0);
      expect(await db.transactions.count()).toBeGreaterThan(0);
      expect(r.saved! + 0).toBeLessThanOrEqual(expected);
    });
  }
});

describe('TC-DCDC-002 flow by account', () => {
  it('TC-DCDC-002 agribank/other-bank/other-wallet -> generic; cash -> nothing', async () => {
    for (const b of ['agribank', 'other-bank', 'momo']) {
      expect(canReadScreenshots(b)).toBe(false);
      expect(parserFor(b)).toBeUndefined();
    }
    for (const b of ['vcb', 'bidv', 'techcombank']) expect(canReadScreenshots(b)).toBe(true);
    const parsed = rowsToParsed(dir(parseGenericText(fx('generic_sms.txt'), NOW), []), 'cash', NOW);
    await expect(importParsed(db, parsed, 'cash', { generic: true })).rejects.toThrow();
    expect(await db.transactions.count()).toBe(0);
  });
});

describe('TC-DCDC-003 VCB account, non-VCB text', () => {
  it('TC-DCDC-003 goes to generic review, DB untouched', async () => {
    const a = await acc('vcb');
    const r = await paste(a.id, fx('generic_sms.txt'));
    expect(r.review).toHaveLength(2);
    expect(r.saved).toBeUndefined();
    expect(await db.transactions.count()).toBe(0);
  });
});

describe('TC-DCDC-005 (vitest part) edited values drive the dedupeKey', () => {
  it('TC-DCDC-005 rowsToParsed uses edited amount/direction/balance; removed row not saved', async () => {
    const a = await acc('agribank');
    const rows = parseGenericText(fx('generic_sms.txt'), NOW);
    const edited = [{ ...rows[0], amount: 75000, balance: 1259567 }]; // row 2 removed
    const r = await importParsed(db, rowsToParsed(edited, a.id, NOW), a.id, { generic: true });
    expect(r.added).toHaveLength(1);
    expect(r.added[0].amount).toBe(75000);
    expect(r.added[0].dedupeKey).toContain('|75000|1259567');
    const flipped = [{ ...rows[1], direction: 'in' as const }];
    const db2 = await importParsed(db, rowsToParsed(flipped, a.id, NOW), a.id, { generic: true });
    expect(db2.added[0].amount).toBe(20000);
  });
});

describe('TC-DCDC-006 cancel in review leaves nothing and no image hash', () => {
  it('TC-DCDC-006', async () => {
    const a = await acc('agribank');
    const rows = parseGenericText(fx('generic_agribank.txt'), NOW);
    // review state only: nothing written until importParsed + images.put
    expect(await db.transactions.count()).toBe(0);
    expect(await db.images.count()).toBe(0);
    expect(await db.images.get('H')).toBeUndefined(); // so ImportSheet would not say "đã nhập trước đó"
    const r = await importParsed(db, rowsToParsed(rows, a.id, NOW), a.id, { generic: true });
    await db.images.put({ hash: 'H', importedAt: Date.now(), found: rows.length }); // what saveReview does after success
    expect(r.added).toHaveLength(2);
    expect(await db.images.count()).toBe(1);
  });
});

describe('TC-DCDC-008 pasting again', () => {
  const save = async (id: string, rows: GenericRow[]) => importParsed(db, rowsToParsed(rows, id, NOW), id, { generic: true });
  it('TC-DCDC-008 same text twice = duplicates; totals unchanged', async () => {
    const a = await acc('agribank');
    const rows = parseGenericText(fx('generic_sms.txt'), NOW);
    await save(a.id, rows);
    const t1 = totals(await db.transactions.toArray(), await cats());
    const r2 = await save(a.id, rows);
    expect(r2.added).toHaveLength(0);
    expect(r2.duplicates).toBe(2);
    expect(totals(await db.transactions.toArray(), await cats())).toEqual(t1);
  });
  it('TC-DCDC-008 time off by one minute (same balance) = new row (documented intent: minute key, no fuzzy)', async () => {
    const a = await acc('agribank');
    const rows = parseGenericText(fx('generic_sms.txt'), NOW);
    await save(a.id, rows);
    const r3 = await save(a.id, [{ ...rows[0], time: '13:13:00' }]);
    expect(r3.added).toHaveLength(1); // matches CLAUDE.md "không ghép gần đúng theo giờ lệch"
    expect(await db.transactions.count()).toBe(3);
  });
});

describe('TC-DCDC-009 merge with hand-entered row', () => {
  const sms = (amount: number) => [{ ...parseGenericText(fx('generic_sms.txt'), NOW)[1], amount }];
  const manual = (a: string, amount: number, datetime: string) =>
    addManual(db, { accountId: a, amount, datetime, categoryId: 'an-uong' });
  it('TC-DCDC-009 same amount within a day: one row, keeps category, takes SMS facts', async () => {
    const a = await acc('agribank');
    await manual(a.id, -20000, '2025-09-20T18:00:00');
    const before = totals(await db.transactions.toArray(), await cats());
    const r = await importParsed(db, rowsToParsed(sms(20000).map((x) => ({ ...x, direction: 'out' as const })), a.id, NOW), a.id, { generic: true });
    expect(r.added).toHaveLength(0);
    expect(r.updated).toHaveLength(1);
    const all = await db.transactions.toArray();
    expect(all).toHaveLength(1);
    expect(all[0].dedupeKey).toBeTruthy();
    expect(all[0].datetime).toBe('2025-09-21T15:40:00');
    expect(all[0].balance).toBe(1214567);
    expect(all[0].categoryId).toBe('an-uong');
    expect(totals(all, await cats()).expense).toBe(before.expense);
  });
  it('TC-DCDC-009 different amount (21k) -> new row', async () => {
    const a = await acc('agribank');
    await manual(a.id, -20000, '2025-09-20T18:00:00');
    await importParsed(db, rowsToParsed(sms(21000).map((x) => ({ ...x, direction: 'out' as const })), a.id, NOW), a.id, { generic: true });
    expect(await db.transactions.count()).toBe(2);
  });
  it('TC-DCDC-009 3 days apart -> new row', async () => {
    const a = await acc('agribank');
    await manual(a.id, -20000, '2025-09-18T15:40:00');
    await importParsed(db, rowsToParsed(sms(20000).map((x) => ({ ...x, direction: 'out' as const })), a.id, NOW), a.id, { generic: true });
    expect(await db.transactions.count()).toBe(2);
  });
  it('TC-DCDC-009 extra: manual 20/09 00:00 vs SMS 21/09 15:40 (>24h by clock) is NOT merged', async () => {
    const a = await acc('agribank');
    await manual(a.id, -20000, '2025-09-20T00:00:00');
    await importParsed(db, rowsToParsed(sms(20000).map((x) => ({ ...x, direction: 'out' as const })), a.id, NOW), a.id, { generic: true });
    expect(await db.transactions.count()).toBe(2); // window is 24h of clock time, not "1 calendar day"
  });
});

describe('TC-DCDC-010 dateGuessed by date source', () => {
  it('TC-DCDC-010 text date / user-typed date / dd/mm without year: no dateGuessed', async () => {
    const a = await acc('agribank');
    const row = (date: string | null) => ({ amount: 10000, direction: 'out' as const, date, time: '10:00:00', balance: null, memo: 'x', accountTail: null });
    const noYear = parseGenericText('GD: -10.000 VND 10:00 17/12 SD: 5.000.000 VND', NOW)[0];
    const r = await importParsed(db, rowsToParsed([row('2026-12-01'), row('2026-12-02'), { ...noYear, balance: 111 }], a.id, NOW), a.id, { generic: true });
    expect(r.added).toHaveLength(3);
    for (const t of await db.transactions.toArray()) expect(t.dateGuessed).toBeUndefined();
  });
  it('TC-DCDC-010 (c) generic reader never guesses a date from the balance chain (row without date stays blocked)', () => {
    const rows = parseGenericText('GD: -10.000 VND 10:00 SD: 5.000.000 VND', NOW);
    expect(rows[0].date).toBeNull();
    expect(() => rowsToParsed(dir(rows, ['out']), 'acc-x', NOW)).toThrow(/ngày/);
  });
});

describe('TC-DCDC-011 failing save leaves nothing and no image hash', () => {
  it('TC-DCDC-011', async () => {
    const a = await acc('agribank', '1234560789');
    const rows = parseGenericText(fx('generic_sms.txt'), NOW);
    const bad = [...rows, { ...rows[0], amount: 7000, accountTail: '555' }];
    const tails = [...new Set(bad.map((r) => r.accountTail))];
    expect(tails.length).toBeGreaterThan(1); // saveReview rejects this before importParsed
    await expect(importParsed(db, rowsToParsed(rows, a.id, NOW), a.id, { generic: true, accountTail: '555' })).rejects.toThrow();
    expect(await db.transactions.count()).toBe(0);
    expect(await db.images.count()).toBe(0);
    const ok = await importParsed(db, rowsToParsed(rows, a.id, NOW), a.id, { generic: true, accountTail: '789' });
    expect(ok.added).toHaveLength(2);
    await db.images.put({ hash: 'H', importedAt: 1, found: 2 });
    expect(await db.images.count()).toBe(1);
  });
});

describe('TC-DCDC-012 internal transfer pairing with generic rows', () => {
  const seedVcb = async () => {
    const v = await acc('vcb');
    await importParsed(db, [{ account: '0011223344', amount: -500000, datetime: '2026-12-16T10:00:00', balance: 2000000, ref: 'R1', memo: 'CHUYEN', counterparty: '', maybeTruncated: false }], v.id);
    return v;
  };
  const gen = (time: string): GenericRow[] => [{ amount: 500000, direction: 'in', date: '2026-12-16', time, balance: 700000, memo: 'NHAN', accountTail: null }];
  it('TC-DCDC-012 case 1: +500k at 10:04 pairs with VCB -500k; totals ignore both', async () => {
    await seedVcb();
    const g = await acc('agribank');
    const r = await importParsed(db, rowsToParsed(gen('10:04:00'), g.id, NOW), g.id, { generic: true });
    expect(r.paired).toBe(1);
    const all = await db.transactions.toArray();
    expect(all.every((t) => t.categoryId === INTERNAL_CATEGORY)).toBe(true);
    expect(totals(all, await cats())).toMatchObject({ income: 0, expense: 0 });
  });
  it('TC-DCDC-012 case 2: 10:12 is outside the 10 minute window, counted as income', async () => {
    await seedVcb();
    const g = await acc('agribank');
    const r = await importParsed(db, rowsToParsed(gen('10:12:00'), g.id, NOW), g.id, { generic: true });
    expect(r.paired).toBe(0);
    expect(totals(await db.transactions.toArray(), await cats()).income).toBe(500000);
  });
  it('TC-DCDC-012 hand-entered rows are never paired', async () => {
    await seedVcb();
    const g = await acc('agribank');
    await addManual(db, { accountId: g.id, amount: 500000, datetime: '2026-12-16T10:02:00', categoryId: 'luong' });
    const r = await importParsed(db, [{ account: '0011223344', amount: -1, datetime: '2026-12-16T10:03:00', balance: 1, ref: 'R2', memo: 'x', counterparty: '', maybeTruncated: false }], (await db.accounts.toArray()).find((a) => a.bankId === 'vcb')!.id);
    expect(r.paired).toBe(0);
    const m = (await db.transactions.toArray()).find((t) => !t.dedupeKey)!;
    expect(m.categoryId).toBe('luong');
  });
});

describe('TC-DCDC-014 zero rows', () => {
  it('TC-DCDC-014a VCB: empty image text -> 0 rows from the dedicated reader; empty paste -> not found', async () => {
    const a = await acc('vcb');
    expect(parserFor('vcb')!('')).toEqual([]);
    const r = await paste(a.id, 'khong co gi');
    expect(r.error).toMatch(/Không tìm thấy/);
    expect(await db.transactions.count()).toBe(0);
    expect(await db.images.count()).toBe(0);
  });
  it('TC-DCDC-014b Agribank: news text -> not found', async () => {
    const a = await acc('agribank');
    const r = await paste(a.id, 'Khuyen mai thang 12: giam gia 50% cho moi khach hang, 20/12/2026');
    expect(r.error).toMatch(/Không tìm thấy/);
    expect(await db.transactions.count()).toBe(0);
  });
});
