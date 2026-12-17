// QA: Tổng quan, báo cáo, ngân sách, so sánh tháng, chọn tháng (qa/testcases/bao-cao-ngan-sach.md).
// Một it() cho mỗi TC; dữ liệu giả hoàn toàn.
import 'fake-indexeddb/auto';
import { describe, it, expect } from 'vitest';
import { MoneyDB } from '../src/core/db';
import { DEFAULT_CATEGORIES } from '../src/core/categories';
import { bankGaps, budgetStatus, byCategory, compareWithPrevMonth, totals } from '../src/core/stats';
import { changeText, compact, followMonth, formatVnd, parseMoney, pickedMonth, shiftMonth } from '../src/ui/format';
import { createBackup, parseBackup, restoreBackup } from '../src/core/backup';
import type { Transaction } from '../src/core/types';

(globalThis as any).CustomEvent ??= class<T> extends Event {
  detail: T;
  constructor(type: string, init?: CustomEventInit<T>) {
    super(type, init);
    this.detail = init?.detail as T;
  }
};

const cats = new Map(DEFAULT_CATEGORIES.map((c) => [c.id, c]));
let seq = 0;
const tx = (datetime: string, amount: number, categoryId: string | null, accountId = 'cash', extra: Partial<Transaction> = {}): Transaction => ({
  id: ++seq,
  source: accountId === 'cash' ? 'cash' : 'bank',
  accountId,
  amount,
  datetime,
  memo: '',
  categoryId,
  createdAt: 0,
  updatedAt: 0,
  ...extra,
});
const M = '2026-12';
const inMonth = (txs: Transaction[], m: string) => txs.filter((t) => t.datetime.startsWith(m));

describe('QA bao-cao-ngan-sach', () => {
  it('TC-RPT-001 Thu/Chi bỏ mọi transfer, tính cả tài khoản ẩn', () => {
    const txs = [
      tx('2026-12-02T10:00:00', -30000, 'an-uong', 'acc-a'),
      tx('2026-12-03T10:00:00', -500000, 'rut-tien-mat', 'acc-a'),
      tx('2026-12-03T10:00:00', 500000, 'nop-tien-mat', 'cash'),
      tx('2026-12-04T10:00:00', -1000000, 'chuyen-noi-bo', 'acc-a'),
      tx('2026-12-04T10:00:00', 1000000, 'chuyen-noi-bo', 'cash'),
      tx('2026-12-05T10:00:00', 200000, 'thu-chi-ho', 'cash'),
      tx('2026-12-06T10:00:00', -300000, 'vay-no', 'cash', { person: 'A' }),
      tx('2026-12-07T10:00:00', 10000000, 'luong', 'acc-a'),
      tx('2026-12-08T10:00:00', -70000, 'an-uong', 'acc-h'),
    ];
    const t = totals(txs, cats);
    expect(t).toEqual({ income: 10000000, expense: 100000, net: 9900000 });
    // đổi tên / ẩn danh mục transfer không đổi kết quả
    const cats2 = new Map(cats);
    cats2.set('vay-no', { ...cats.get('vay-no')!, name: 'Khác', hidden: true });
    cats2.set('thu-chi-ho', { ...cats.get('thu-chi-ho')!, hidden: true });
    expect(totals(txs, cats2)).toEqual(t);
    const names = byCategory(txs, cats, 'expense').map(([id]) => id);
    expect(names).toEqual(['an-uong']);
    expect(byCategory(txs, cats, 'income').map(([id]) => id)).toEqual(['luong']);
  });

  it('TC-RPT-002 tháng theo 7 ký tự đầu datetime (không phụ thuộc múi giờ)', () => {
    const txs = [
      tx('2026-11-30T23:59:59', -10000, 'an-uong'),
      tx('2026-12-01T00:00:00', -20000, 'an-uong'),
      tx('2026-12-31T23:59:59', -5000, 'an-uong'),
      tx('2027-01-01T00:00:00', -1000, 'an-uong'),
    ];
    const exp = (m: string) => totals(inMonth(txs, m), cats).expense;
    expect([exp('2026-11'), exp('2026-12'), exp('2027-01')]).toEqual([10000, 25000, 1000]);
  });

  it('TC-RPT-003 chi ròng (Q1)', () => {
    const run = (rows: [number, string | null][]) => totals(rows.map(([a, c]) => tx('2026-12-05T10:00:00', a, c)), cats);
    const A = run([[-500000, 'mua-sam'], [200000, 'mua-sam']]);
    expect([A.expense, A.income]).toEqual([300000, 0]);
    const B = run([[-500000, 'mua-sam'], [500000, 'mua-sam']]);
    expect([B.expense, B.income]).toEqual([0, 0]);
    // Ca C: quyết định của chủ dự án: Chi giảm theo và có thể âm, không chuyển phần dư sang Thu.
    const C = run([[-100000, 'mua-sam'], [300000, 'mua-sam']]);
    expect(C.expense).toBe(-200000);
    expect(C.income).toBe(0);
    expect(byCategory([tx('2026-12-05T10:00:00', -100000, 'mua-sam'), tx('2026-12-05T10:00:00', 300000, 'mua-sam')], cats, 'expense')).toEqual([]);
    const D = run([[10000000, 'luong'], [-1000000, 'luong']]);
    expect([D.expense, D.income]).toEqual([0, 9000000]);
    const E = run([[200000, null], [-50000, null]]);
    expect([E.expense, E.income]).toEqual([50000, 200000]);
    const F = run([[200000, 'mua-sam'], [-100000, 'an-uong']]);
    expect([F.expense, F.income]).toEqual([-100000, 0]);
    expect(F.net).toBe(F.income - F.expense);
  });

  it('TC-RPT-004 theo danh mục + so sánh tháng dùng số ròng', () => {
    const txs = [
      tx('2026-11-05T10:00:00', -500000, 'mua-sam'),
      tx('2026-11-06T10:00:00', -60000, 'cafe'),
      tx('2026-12-02T10:00:00', -400000, 'mua-sam'),
      tx('2026-12-03T10:00:00', 150000, 'mua-sam'),
      tx('2026-12-04T10:00:00', -80000, 'an-uong'),
      tx('2026-12-05T10:00:00', -100000, 'giai-tri'),
      tx('2026-12-06T10:00:00', 100000, 'giai-tri'),
    ];
    const cur = inMonth(txs, M);
    const list = byCategory(cur, cats, 'expense');
    expect(list).toEqual([['mua-sam', 250000], ['an-uong', 80000]]);
    const tot = totals(cur, cats).expense;
    expect(tot).toBe(330000);
    expect(Math.round((250000 / tot) * 100)).toBe(76);
    const r = compareWithPrevMonth(txs, cats, 'expense', M, '2026-12-17');
    expect(changeText(r.byCategory.get('mua-sam')!)).toBe('▼ 250k (−50%)');
    expect(changeText(r.byCategory.get('an-uong')!)).toBe('mới');
    expect(r.byCategory.has('giai-tri')).toBe(false);
    expect(r.dropped).toEqual([['cafe', 60000]]);
  });

  it('TC-RPT-005 ngân sách: gồm chưa phân loại, bỏ transfer, chi ròng, không lấy tháng khác', () => {
    const all = [
      tx('2026-12-02T10:00:00', -300000, null),
      tx('2026-12-02T10:00:00', -2000000, 'rut-tien-mat'),
      tx('2026-12-03T10:00:00', -500000, 'mua-sam'),
      tx('2026-12-04T10:00:00', 200000, 'mua-sam'),
      tx('2026-12-05T10:00:00', -50000, 'an-uong'),
      tx('2026-11-05T10:00:00', -999999, 'an-uong'),
    ];
    const bs = budgetStatus(inMonth(all, M), [
      { id: 'total', limit: 1000000 }, { id: 'mua-sam', limit: 400000 }, { id: 'an-uong', limit: 200000 },
    ], cats);
    const g = (id: string) => bs.find((b) => b.id === id)!;
    expect(g('total').spent).toBe(650000);
    expect(g('mua-sam').spent).toBe(300000);
    expect(g('mua-sam').ratio).toBeCloseTo(0.75);
    expect(g('an-uong').spent).toBe(50000);
    expect(bs[0].id).toBe('total');
    // hạn mức tháng khác áp dụng như nhau
    expect(budgetStatus(inMonth(all, '2026-11'), [{ id: 'an-uong', limit: 200000 }], cats)[0].spent).toBe(999999);
  });

  it('TC-RPT-006 ngưỡng ok / near / over (Q3)', () => {
    const limit = 1000000;
    const bar = (ratio: number) => (ratio >= 1 ? 'over' : ratio >= 0.8 ? 'near' : 'ok'); // quy tắc BR-RPT-06
    const rows: [number, boolean, string][] = [
      [0, false, 'ok'], [799999, false, 'ok'], [800000, false, 'near'], [999999, false, 'near'],
      [1000000, false, 'near*'], [1000001, true, 'over'], [1250000, true, 'over'],
    ];
    for (const [spent, over, kind] of rows) {
      const s = budgetStatus([tx('2026-12-02T10:00:00', -spent, 'an-uong')], [{ id: 'an-uong', limit }], cats);
      if (spent === 0) { expect(s[0].spent).toBe(0); expect(s[0].over).toBe(false); continue; }
      expect(s[0].over).toBe(over);
      if (kind !== 'near*' && kind !== 'over') expect(bar(s[0].ratio)).toBe(kind);
    }
    // Ngân sách chi = hạn mức: không over, spent === limit (giao diện hiện "Đã dùng hết")
    const eq = budgetStatus([tx('2026-12-02T10:00:00', -limit, 'an-uong')], [{ id: 'an-uong', limit }], cats)[0];
    expect(eq.over).toBe(false);
    expect(eq.ratio).toBe(1);
    expect(eq.ratio).toBeGreaterThanOrEqual(0.8);
    expect(eq.spent - eq.limit).toBe(0);
    expect(formatVnd(250000)).toBe('250.000 ₫');
    // hạn mức 0 bị bỏ, không chia cho 0
    expect(budgetStatus([tx('2026-12-02T10:00:00', -5, 'an-uong')], [{ id: 'an-uong', limit: 0 }], cats)).toEqual([]);
  });

  it('TC-RPT-007 parseMoney / formatVnd / compact', () => {
    const p: [string, number][] = [
      ['50k', 50000], ['1.5tr', 1500000], ['1,5tr', 1500000], ['1tr5', 1500000], ['2tr3', 2300000], ['2tr5', 2500000],
      ['45.000', 45000], ['45,000', 45000], ['1,5', 15], ['500.000đ', 500000],
    ];
    for (const [i, o] of p) expect(parseMoney(i), i).toBe(o);
    for (const bad of ['abc', '1tr5x', '', '-5']) expect(parseMoney(bad), bad).toBeNaN();
    expect(formatVnd(-1234567, true)).toBe('−1.234.567 ₫');
    expect(formatVnd(1234567.6)).toBe('1.234.568 ₫');
    expect([999, 25400, 999600].map(compact)).toEqual(['999', '25k', '1000k']);
    expect([1500000, 1000000, 25000000].map(compact)).toEqual(['1.5tr', '1tr', '25tr']);
  });

  it('TC-RPT-008 lưu hạn mức: parse theo bảng + sao lưu/khôi phục giữ budgets', async () => {
    // Logic setBudget nằm trong Settings.tsx (không tách được): tái hiện đúng quyết định Q2.
    const decide = (text: string) => {
      const v = parseMoney(text);
      if (!text.trim() || v === 0) return 'delete';
      return v > 0 ? v : 'keep+error';
    };
    expect(decide('1,5tr')).toBe(1500000);
    expect(decide('2tr5')).toBe(2500000);
    expect(decide('')).toBe('delete');
    expect(decide('0')).toBe('delete');
    expect(decide('abc')).toBe('keep+error');
    expect(decide('-5')).toBe('keep+error');
    // sao lưu giữ hạn mức
    const db = new MoneyDB('qa-rpt-008');
    await db.open();
    await db.budgets.bulkPut([{ id: 'total', limit: 5000000 }, { id: 'an-uong', limit: 1500000 }]);
    const b = parseBackup(JSON.stringify(await createBackup(db)));
    await db.budgets.clear();
    await restoreBackup(db, b);
    expect((await db.budgets.toArray()).sort((a, c) => a.id.localeCompare(c.id))).toEqual([
      { id: 'an-uong', limit: 1500000 }, { id: 'total', limit: 5000000 },
    ]);
  });

  it('TC-RPT-009 followMonth (Q5)', () => {
    expect(followMonth('2026-12', '2026-12', '2027-01')).toBe('2027-01'); // A
    expect(followMonth('2026-10', '2026-12', '2027-01')).toBe('2026-10'); // B
    expect(followMonth('2026-12', '2026-12', '2026-12')).toBe('2026-12'); // C
    expect(followMonth('2027-01', '2027-01', '2027-01')).toBe('2027-01'); // D lặp lại
    expect(followMonth('2027-02', '2026-12', '2027-01')).toBe('2027-02'); // E
  });

  it('TC-RPT-010 so sánh cùng kỳ / tháng đã qua / tương lai', () => {
    const txs = [
      tx('2026-11-10T10:00:00', -100000, 'an-uong'),
      tx('2026-11-25T10:00:00', -200000, 'an-uong'),
      tx('2026-12-05T10:00:00', -150000, 'an-uong'),
      tx('2026-10-10T10:00:00', -40000, 'an-uong'),
      tx('2026-11-17T23:59:59', -10000, 'an-uong'),
    ];
    const r = compareWithPrevMonth(txs, cats, 'expense', M, '2026-12-17');
    expect(r.period).toEqual({ from: 1, to: 17, partial: true });
    const c = r.byCategory.get('an-uong')!;
    expect(c.prev).toBe(110000);
    expect(changeText(c)).toBe('▲ 40k (+36%)');
    const past = compareWithPrevMonth(txs, cats, 'expense', '2026-11', '2026-12-17');
    expect(past.prevMonth).toBe('2026-10');
    expect(past.period.partial).toBe(false);
    const fut = compareWithPrevMonth(txs, cats, 'expense', '2027-01', '2026-12-17');
    expect(fut.byCategory.size).toBe(0);
    expect(fut.dropped).toEqual([]);
  });

  it('TC-RPT-011 biên ngày kỳ so sánh', () => {
    const t = (d: string) => [tx(d, -1000, 'an-uong'), tx(d.slice(0, 7) + '-02T10:00:00', -1, 'cafe')];
    const rows: [string, string, string, number, number][] = [
      ['2028-03-31', '2028-03', '2028-02', 1, 29],
      ['2027-03-31', '2027-03', '2027-02', 1, 28],
      ['2027-01-15', '2027-01', '2026-12', 1, 15],
      ['2026-12-01', '2026-12', '2026-11', 1, 1],
    ];
    for (const [today, month, prev, from, to] of rows) {
      const r = compareWithPrevMonth([], cats, 'expense', month, today);
      expect(r.prevMonth).toBe(prev);
      expect(r.period).toMatchObject({ from, to });
    }
    const leap = [tx('2028-02-29T10:00:00', -100, 'an-uong'), tx('2028-03-01T10:00:00', -999, 'an-uong'), tx('2028-03-05T10:00:00', -100, 'an-uong')];
    const r = compareWithPrevMonth(leap, cats, 'expense', '2028-03', '2028-03-31');
    expect(r.byCategory.get('an-uong')!.prev).toBe(100);
    void t;
  });

  it('TC-RPT-012 changeText: mới, không đổi, <1%, làm tròn', () => {
    const c = (prev: number, now: number) => changeText({ prev, delta: now - prev, pct: prev > 0 ? Math.round(((now - prev) / prev) * 100) : null });
    expect(c(0, 80000)).toBe('mới');
    expect(c(100000, 100000)).toBe('không đổi');
    expect(c(1000000, 1004000)).toBe('▲ 4k (<1%)');
    expect(c(1000000, 996000)).toBe('▼ 4k (<1%)');
    expect(c(100000, 150000)).toBe('▲ 50k (+50%)');
    expect(c(300000, 100000)).toBe('▼ 200k (−67%)');
    for (const s of [c(0, 0), c(5, 7)]) expect(s).not.toMatch(/NaN|Infinity/);
  });

  it('TC-RPT-013 lọc theo tài khoản', () => {
    const all = [
      tx('2026-12-02T10:00:00', -30000, 'an-uong', 'cash'),
      tx('2026-12-03T10:00:00', -100000, 'an-uong', 'acc-a'),
      tx('2026-12-04T10:00:00', 1000000, 'luong', 'acc-a'),
      tx('2026-11-05T10:00:00', -50000, 'an-uong', 'acc-a'),
      tx('2026-11-06T10:00:00', -20000, 'an-uong', 'cash'),
    ];
    const scope = (src: string) => (src === 'all' ? all : all.filter((t) => t.accountId === src));
    const exp = (src: string) => {
      const s = scope(src);
      const t = totals(inMonth(s, M), cats);
      const cmp = compareWithPrevMonth(s, cats, 'expense', M, '2026-12-31');
      return { exp: t.expense, inc: t.income, prev: cmp.byCategory.get('an-uong')?.prev, six: totals(inMonth(s, '2026-11'), cats).expense };
    };
    expect(exp('acc-a')).toMatchObject({ exp: 100000, inc: 1000000, prev: 50000, six: 50000 });
    expect(exp('cash')).toMatchObject({ exp: 30000, inc: 0, prev: 20000 });
    expect(exp('all')).toMatchObject({ exp: 130000, prev: 70000 });
    const r = compareWithPrevMonth(scope('acc-a'), cats, 'expense', M, '2026-12-31');
    expect(changeText(r.byCategory.get('an-uong')!)).toBe('▲ 50k (+100%)');
  });

  it('TC-RPT-014 tài khoản ẩn vẫn tính trong Thu/Chi/Ngân sách (chip kiểm ở trình duyệt)', () => {
    const txs = [tx('2026-12-02T10:00:00', -70000, 'an-uong', 'acc-h'), tx('2026-12-03T10:00:00', -30000, 'an-uong', 'acc-a')];
    expect(totals(txs, cats).expense).toBe(100000);
    const b = budgetStatus(txs, [{ id: 'an-uong', limit: 100000 }], cats)[0];
    expect(b.spent).toBe(100000);
    expect(b.over).toBe(false);
    expect(b.ratio).toBe(1);
  });

  it('TC-RPT-015 "Gần đây": 6 giao dịch mới nhất, mọi tháng/tài khoản', async () => {
    const db = new MoneyDB('qa-rpt-015');
    await db.open();
    const base = (dt: string, amount: number, cat: string, acc: string) => ({
      source: 'cash' as const, accountId: acc, amount, datetime: dt, memo: '', categoryId: cat, createdAt: 0, updatedAt: 0,
    });
    await db.transactions.bulkAdd([
      base('2026-10-01T09:00:00', -1, 'an-uong', 'cash'),
      base('2026-11-01T09:00:00', -2, 'an-uong', 'cash'),
      base('2026-12-01T09:00:00', -3, 'an-uong', 'cash'),
      base('2026-12-02T09:00:00', -4, 'chuyen-noi-bo', 'cash'),
      base('2026-12-03T09:00:00', -5, 'an-uong', 'cash'),
      base('2026-12-04T09:00:00', -6, 'an-uong', 'cash'),
      base('2026-12-04T09:00:00', -7, 'an-uong', 'cash'),
      base('2027-01-05T09:00:00', -8, 'an-uong', 'cash'),
    ]);
    const all = await db.transactions.orderBy('datetime').reverse().toArray();
    const recent = all.slice(0, 6);
    expect(recent).toHaveLength(6);
    expect(recent[0].datetime).toBe('2027-01-05T09:00:00');
    expect(recent.map((t) => t.datetime)).toEqual([...recent.map((t) => t.datetime)].sort().reverse());
    expect(recent.some((t) => t.categoryId === 'chuyen-noi-bo')).toBe(true);
  });

  it('TC-RPT-016 điều hướng tháng', () => {
    expect(shiftMonth('2026-12', 1)).toBe('2027-01');
    expect(shiftMonth('2027-01', -1)).toBe('2026-12');
    expect(pickedMonth('2025-03')).toBe('2025-03');
    for (const bad of ['', '2025-13', '0000-05', 'abc', '2025-00']) expect(pickedMonth(bad), bad).toBeNull();
    // Ghi nhận: tháng 0001-01 lùi 1 (Date coi năm 0-99 là 19xx)
    const edge = shiftMonth('0001-01', -1);
    expect(typeof edge).toBe('string');
  });

  it('TC-RPT-017 cờ lệch số dư theo từng tài khoản', () => {
    const b = (acc: string, dt: string, amount: number, bal: number | null) =>
      tx(dt, amount, 'an-uong', 'acc-' + acc, { source: 'bank', account: acc, balance: bal });
    // ca 1: lệch 50.000
    const c1 = [b('1111', '2026-12-01T10:00:00', -1, 1000000), b('1111', '2026-12-02T10:00:00', -100000, 850000)];
    expect(bankGaps(c1).size).toBe(1);
    // ca 2: khớp
    const c2 = [b('1111', '2026-12-01T10:00:00', -1, 1000000), b('1111', '2026-12-02T10:00:00', -100000, 900000)];
    expect(bankGaps(c2).size).toBe(0);
    // ca 3: thiếu số dư
    const c3 = [b('1111', '2026-12-01T10:00:00', -1, 1000000), b('1111', '2026-12-02T10:00:00', -100000, null)];
    expect(bankGaps(c3).size).toBe(0);
    // ca 4: hai tài khoản xen kẽ
    const c4 = [
      b('1111', '2026-12-01T10:00:00', -1, 1000000), b('2222', '2026-12-01T11:00:00', -1, 5000),
      b('1111', '2026-12-02T10:00:00', -100000, 900000), b('2222', '2026-12-02T11:00:00', -1000, 4000),
    ];
    expect(bankGaps(c4).size).toBe(0);
  });
});
