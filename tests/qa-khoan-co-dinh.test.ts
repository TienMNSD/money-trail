// QA khoan-co-dinh: TC-KCD-005..007 (Integration).
import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach } from 'vitest';
import { MoneyDB } from '../src/core/db';
import { importParsed } from '../src/core/importer';
import { addManual } from '../src/core/manual';
import { budgetStatus, cashBalance, loanBalances, totals, byCategory } from '../src/core/stats';
import { loadPending, recordOccurrence, saveRecurring, skipOccurrence } from '../src/core/recurring';
import type { ParsedTx } from '../src/core/vcbParser';

(globalThis as any).CustomEvent ??= class<T> extends Event {
  detail: T;
  constructor(type: string, init?: CustomEventInit<T>) {
    super(type, init);
    this.detail = init?.detail as T;
  }
};

let db: MoneyDB;
let n = 0;
beforeEach(async () => {
  db = new MoneyDB('qa-kcd-' + n++);
  await db.open();
});

const cats = async () => new Map((await db.categories.toArray()).map((c) => [c.id, c]));
const inMonth = (txs: any[], m: string) => txs.filter((t) => t.datetime.startsWith(m));

describe('QA khoan-co-dinh', () => {
  it('TC-KCD-005 Vay no co ten nguoi: So no doi, tong chi khong doi', async () => {
    const r = await saveRecurring(db, { name: 'Cho An vay', amount: 2_000_000, direction: 'out', categoryId: 'vay-no', accountId: 'cash', day: 5, startMonth: '2026-12', person: 'An' });
    await addManual(db, { accountId: 'cash', amount: -300_000, datetime: '2026-12-03T10:00:00', categoryId: 'an-uong' });
    await recordOccurrence(db, r, '2026-12', { amount: 2_000_000, date: '2026-12-05' });
    const all = await db.transactions.toArray();
    const loan = all.find((t) => t.categoryId === 'vay-no')!;
    expect(loan.person).toBe('An');
    expect(loan.amount).toBe(-2_000_000);
    expect(loanBalances(all)).toEqual([{ person: 'An', balance: 2_000_000 }]);
    const c = await cats();
    expect(totals(inMonth(all, '2026-12'), c).expense).toBe(300_000);
    expect(byCategory(all, c, 'expense').map(([id]) => id)).not.toContain('vay-no');
  });

  it('TC-KCD-006 Ghi khoan: tong, ngan sach, bao cao dung thang cua ngay den han', async () => {
    const bill = await saveRecurring(db, { name: 'Hoa don', amount: 300_000, direction: 'out', categoryId: 'hoa-don', accountId: 'cash', day: 10, startMonth: '2026-10' });
    const sal = await saveRecurring(db, { name: 'Luong', amount: 15_000_000, direction: 'in', categoryId: 'luong', accountId: 'cash', day: 31, startMonth: '2026-10' });
    await addManual(db, { accountId: 'cash', amount: -100_000, datetime: '2026-12-02T10:00:00', categoryId: 'hoa-don' });
    await skipOccurrence(db, bill, '2026-10');
    // pending before: bill 11,12 ; salary 10(31),11(30) [12-31 not due yet]
    const pend = (await loadPending(db, '2026-12-17')).map((o) => `${o.item.name}|${o.month}`);
    expect(pend).toContain('Hoa don|2026-11');
    expect(pend).not.toContain('Luong|2026-12');
    await recordOccurrence(db, bill, '2026-12', { amount: 300_000, date: '2026-12-10' });
    await recordOccurrence(db, bill, '2026-11', { amount: 300_000, date: '2026-11-10' });
    await recordOccurrence(db, sal, '2026-11', { amount: 15_000_000, date: '2026-11-30' });
    const all = await db.transactions.toArray();
    const c = await cats();
    const dec = inMonth(all, '2026-12'), nov = inMonth(all, '2026-11');
    expect(budgetStatus(dec, [{ id: 'hoa-don', limit: 1_000_000 }], c)[0].spent).toBe(400_000);
    expect(totals(nov, c)).toMatchObject({ expense: 300_000, income: 15_000_000 });
    expect(totals(dec, c)).toMatchObject({ expense: 400_000, income: 0 });
    expect(inMonth(all, '2026-10')).toHaveLength(0); // bo qua / chua ghi khong tao dong
    expect(cashBalance(all, 0)).toBe(-100_000 - 300_000 - 300_000 + 15_000_000);
  });

  async function setup() {
    await db.accounts.add({ id: 'acc-vcb', name: 'TK 000111222', type: 'bank', bankId: 'vcb', number: '000111222', initialBalance: 0, order: 1 });
    const r = await saveRecurring(db, { name: 'Tien nha', amount: 5_000_000, direction: 'out', categoryId: 'nha-cua', accountId: 'acc-vcb', day: 5, startMonth: '2026-12' });
    await recordOccurrence(db, r, '2026-12', { amount: 5_000_000, date: '2026-12-05' });
    return r;
  }
  const img = (datetime: string): ParsedTx => ({
    account: '000111222', amount: -5_000_000, datetime, balance: 7_000_000, ref: 'MBVCB.10000000009',
    memo: 'chuyen tien nha', counterparty: '', maybeTruncated: false,
  });

  it('TC-KCD-007A anh trong 24h: noi, khong dem doi, giu danh muc', async () => {
    const r = await setup();
    const res = await importParsed(db, [img('2026-12-05T08:15:30')], 'acc-vcb');
    const all = await db.transactions.toArray();
    expect(all).toHaveLength(1);
    expect(res.updated.length + res.added.length).toBeGreaterThan(0);
    expect(all[0]).toMatchObject({ datetime: '2026-12-05T08:15:30', balance: 7_000_000, categoryId: 'nha-cua', categoryManual: true });
    expect(totals(all, await cats()).expense).toBe(5_000_000);
    expect(await loadPending(db, '2026-12-17')).toEqual([]);
    void r;
  });

  it('TC-KCD-007B (HAN CHE DA BIET) anh lech > 24h: hai dong, tong chi 10.000.000', async () => {
    await setup();
    await importParsed(db, [img('2026-12-07T08:15:30')], 'acc-vcb');
    const all = await db.transactions.toArray();
    expect(all).toHaveLength(2);
    expect(totals(all, await cats()).expense).toBe(10_000_000);
  });
});
