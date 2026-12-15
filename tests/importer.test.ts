import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach } from 'vitest';
import fs from 'node:fs';
import { MoneyDB } from '../src/core/db';
import { importParsed } from '../src/core/importer';
import { parseVcbText } from '../src/core/vcbParser';
import { learnCategory } from '../src/core/learn';
import { bankGaps, cashBalance, totals, budgetStatus } from '../src/core/stats';
import { WITHDRAW_CATEGORY } from '../src/core/categories';

const sample = fs.readFileSync(new URL('./fixtures/vcb_ocr_eng.txt', import.meta.url), 'utf8');
let db: MoneyDB;
let n = 0;
beforeEach(async () => {
  db = new MoneyDB('test-' + n++);
  await db.open();
});

describe('importParsed', () => {
  it('adds new transactions and skips exact duplicates', async () => {
    const r1 = await importParsed(db, parseVcbText(sample));
    expect(r1.added).toHaveLength(4);
    const r2 = await importParsed(db, parseVcbText(sample));
    expect(r2.added).toHaveLength(0);
    expect(await db.transactions.count()).toBe(4);
  });

  it('completes a truncated memo from a later screenshot', async () => {
    await importParsed(db, parseVcbText(sample)); // last card truncated
    const full =
      'S6 du TK VCB 0123456789012 -45,000 VND luc 14-12-2026 13:07:24. S6 du 492,218 VND. Ref MBVCB.10000000004.000005.NGUYEN VAN A chuyen tien.CT tu 0123456789012 NGUYEN VAN A toi 9988776655 PHO BO HA NOI\nS6 du TK VCB 0123456789012 -10,000 VND luc 14-12-2026 09:00:00. S6 du 6,537,218 VND. Ref MBVCB.1.x';
    const r = await importParsed(db, parseVcbText(full));
    expect(r.updated).toHaveLength(1);
    expect(r.added).toHaveLength(1);
    const t = await db.transactions.where('dedupeKey').equals('0123456789012|2026-12-14T13:07:24|-45000').first();
    expect(t!.memo).toContain('PHO BO HA NOI');
    expect(t!.counterparty).toBe('PHO BO HA NOI');
    expect(t!.partial).toBe(false);
  });

  it('treats OCR time misread as duplicate via balance', async () => {
    await importParsed(db, parseVcbText(sample));
    const misread = sample.replace('12:39:25', '12:59:25');
    const r = await importParsed(db, parseVcbText(misread));
    expect(r.added).toHaveLength(0);
  });

  it('suggests categories and learns from corrections', async () => {
    const r = await importParsed(db, parseVcbText(sample));
    // incoming money never gets an expense category, even if the memo says "gui xe" / "tien an"
    expect(r.added.find((t) => t.amount === 150000)!.categoryId).toBe('nhan-tien');
    expect(r.added.find((t) => t.amount === 730000)!.categoryId).toBe('nhan-tien');
    const hkd = r.added.find((t) => t.amount === -40000)!;
    expect(hkd.categoryId).toBe('chuyen-khoan-di');
    await learnCategory(db, hkd, 'cafe');
    const next = 'S6 du TK VCB 0123456789012 -25,000 VND luc 16-12-2026 08:00:00. S6 du 7,307,218 VND. Ref MBVCB.999.NGUYEN VAN A chuyen tien.CT tu 0123456789012 NGUYEN VAN A toi #TKP#ABC#HKD QUAN ANNGON';
    const r2 = await importParsed(db, parseVcbText(next));
    expect(r2.added[0].categoryId).toBe('cafe');
  });

  it('keyword rules apply to outgoing money', async () => {
    const out = 'S6 du TK VCB 0123456789012 -30,000 VND luc 16-12-2026 08:00:00. S6 du 1,000,000 VND. Ref MBVCB.1.NGUYEN VAN A chuyen tien gui xe thang 12';
    const r = await importParsed(db, parseVcbText(out));
    expect(r.added[0].categoryId).toBe('di-chuyen');
  });
});

describe('stats', () => {
  it('no gaps on consistent chain; gap when a tx is missing', async () => {
    await importParsed(db, parseVcbText(sample));
    let all = await db.transactions.toArray();
    expect(bankGaps(all).size).toBe(0);
    await db.transactions.where('amount').equals(730000).delete().catch(async () => {
      const t = all.find((x) => x.amount === 730000)!;
      await db.transactions.delete(t.id!);
    });
    all = await db.transactions.toArray();
    expect(bankGaps(all).size).toBe(1);
  });

  it('cash balance includes ATM withdrawals; totals exclude transfers', async () => {
    const cats = new Map((await db.categories.toArray()).map((c) => [c.id, c]));
    const base = { memo: '', createdAt: 0, updatedAt: 0 };
    const txs = [
      { ...base, source: 'bank' as const, amount: -500000, datetime: '2026-12-01T10:00:00', categoryId: WITHDRAW_CATEGORY },
      { ...base, source: 'cash' as const, amount: -30000, datetime: '2026-12-01T11:00:00', categoryId: 'an-uong' },
      { ...base, source: 'bank' as const, amount: 1000000, datetime: '2026-12-02T10:00:00', categoryId: 'luong' },
    ];
    expect(cashBalance(txs, 100000)).toBe(570000);
    expect(totals(txs, cats)).toEqual({ income: 1000000, expense: 30000, net: 970000 });
    const bs = budgetStatus(txs, [{ id: 'total', limit: 60000 }, { id: 'an-uong', limit: 20000 }], cats);
    expect(bs[0]).toMatchObject({ id: 'total', spent: 30000, ratio: 0.5 });
    expect(bs[1]).toMatchObject({ id: 'an-uong', ratio: 1.5 });
  });
});
