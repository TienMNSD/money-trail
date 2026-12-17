// So sánh theo danh mục với tháng trước (cùng kỳ nếu tháng đang chạy).
import { describe, it, expect } from 'vitest';
import { compareWithPrevMonth } from '../src/core/stats';
import { changeText } from '../src/ui/format';
import { DEFAULT_CATEGORIES } from '../src/core/categories';
import type { Transaction } from '../src/core/types';

const cats = new Map(DEFAULT_CATEGORIES.map((c) => [c.id, c]));
let id = 0;
const tx = (datetime: string, amount: number, categoryId: string | null): Transaction => ({
  id: ++id,
  source: 'cash',
  accountId: 'cash',
  amount,
  datetime,
  memo: '',
  categoryId,
  createdAt: 0,
  updatedAt: 0,
});

describe('compareWithPrevMonth', () => {
  it('tháng đã qua: so cả tháng với cả tháng trước', () => {
    const txs = [
      tx('2026-10-05T10:00:00', -100000, 'an-uong'),
      tx('2026-10-30T10:00:00', -100000, 'an-uong'),
      tx('2026-11-10T10:00:00', -300000, 'an-uong'),
    ];
    const r = compareWithPrevMonth(txs, cats, 'expense', '2026-11', '2026-12-17');
    expect(r.period).toEqual({ from: 1, to: 31, partial: false });
    expect(r.byCategory.get('an-uong')).toEqual({ prev: 200000, delta: 100000, pct: 50 });
  });

  it('tháng đang chạy: chỉ so cùng kỳ của tháng trước', () => {
    const txs = [
      tx('2026-11-10T10:00:00', -100000, 'an-uong'),
      tx('2026-11-17T23:59:00', -50000, 'an-uong'),
      tx('2026-11-18T08:00:00', -900000, 'an-uong'), // sau cùng kỳ: không tính
      tx('2026-12-03T10:00:00', -120000, 'an-uong'),
    ];
    const r = compareWithPrevMonth(txs, cats, 'expense', '2026-12', '2026-12-17');
    expect(r.period).toEqual({ from: 1, to: 17, partial: true });
    expect(r.byCategory.get('an-uong')).toEqual({ prev: 150000, delta: -30000, pct: -20 });
  });

  it('ngày 31 so với tháng trước chỉ có 30 ngày: lấy cả tháng trước', () => {
    const txs = [tx('2026-11-30T10:00:00', -100000, 'cafe'), tx('2026-12-31T10:00:00', -100000, 'cafe')];
    const r = compareWithPrevMonth(txs, cats, 'expense', '2026-12', '2026-12-31');
    expect(r.byCategory.get('cafe')).toEqual({ prev: 100000, delta: 0, pct: 0 });
  });

  it('tháng 1 so với tháng 12 năm trước', () => {
    const txs = [tx('2025-12-05T10:00:00', -100000, 'cafe'), tx('2026-01-05T10:00:00', -150000, 'cafe')];
    const r = compareWithPrevMonth(txs, cats, 'expense', '2026-01', '2026-12-17');
    expect(r.byCategory.get('cafe')).toEqual({ prev: 100000, delta: 50000, pct: 50 });
  });

  it('tháng trước không có: pct null (hiển thị "mới")', () => {
    const txs = [tx('2026-11-05T10:00:00', -20000, 'cafe')];
    const r = compareWithPrevMonth(txs, cats, 'expense', '2026-11', '2026-12-17');
    expect(r.byCategory.get('cafe')).toEqual({ prev: 0, delta: 20000, pct: null });
  });

  it('danh mục tháng trước có mà tháng này không có: liệt kê riêng', () => {
    const txs = [tx('2026-10-05T10:00:00', -20000, 'cafe'), tx('2026-10-06T10:00:00', -90000, 'giai-tri'), tx('2026-11-05T10:00:00', -5000, 'an-uong')];
    const r = compareWithPrevMonth(txs, cats, 'expense', '2026-11', '2026-12-17');
    expect(r.dropped).toEqual([['giai-tri', 90000], ['cafe', 20000]]);
  });

  it('bên thu dùng tiền vào; bỏ qua danh mục chuyển (Vay nợ, Rút tiền...)', () => {
    const txs = [
      tx('2026-10-05T10:00:00', 1000000, 'luong'),
      tx('2026-11-05T10:00:00', 1500000, 'luong'),
      tx('2026-10-05T10:00:00', -500000, 'vay-no'),
      tx('2026-11-05T10:00:00', -900000, 'vay-no'),
    ];
    const inc = compareWithPrevMonth(txs, cats, 'income', '2026-11', '2026-12-17');
    expect(inc.byCategory.get('luong')).toEqual({ prev: 1000000, delta: 500000, pct: 50 });
    const exp = compareWithPrevMonth(txs, cats, 'expense', '2026-11', '2026-12-17');
    expect(exp.byCategory.has('vay-no')).toBe(false);
  });

  it('dòng chưa phân loại được so dưới khoá _none như trong byCategory', () => {
    const txs = [tx('2026-10-05T10:00:00', -10000, null), tx('2026-11-05T10:00:00', -30000, null)];
    const r = compareWithPrevMonth(txs, cats, 'expense', '2026-11', '2026-12-17');
    expect(r.byCategory.get('_none')).toEqual({ prev: 10000, delta: 20000, pct: 200 });
  });

  it('tháng tương lai: không so sánh, không liệt kê gì', () => {
    const txs = [tx('2026-12-05T10:00:00', -20000, 'cafe')];
    const r = compareWithPrevMonth(txs, cats, 'expense', '2027-01', '2026-12-17');
    expect(r.byCategory.size).toBe(0);
    expect(r.dropped).toEqual([]);
  });

  it('năm nhuận: 31/3 so với cả tháng 2 (29 ngày)', () => {
    const txs = [tx('2028-02-29T10:00:00', -10000, 'cafe'), tx('2028-03-02T10:00:00', -10000, 'cafe')];
    const r = compareWithPrevMonth(txs, cats, 'expense', '2028-03', '2028-03-31');
    expect(r.period.to).toBe(29);
    expect(r.byCategory.get('cafe')!.prev).toBe(10000);
  });
});

describe('changeText', () => {
  it('chênh nhỏ trên số lớn không hiện +0% hay −0%', () => {
    expect(changeText({ prev: 10_000_000, delta: 20_000, pct: 0 })).toBe('▲ 20k (<1%)');
    expect(changeText({ prev: 10_000_000, delta: -20_000, pct: -0 })).toBe('▼ 20k (<1%)');
  });
  it('các trường hợp khác', () => {
    expect(changeText({ prev: 20_000, delta: 280_000, pct: 1400 })).toBe('▲ 280k (+1400%)');
    expect(changeText({ prev: 150_000, delta: -30_000, pct: -20 })).toBe('▼ 30k (−20%)');
    expect(changeText({ prev: 0, delta: 5000, pct: null })).toBe('mới');
    expect(changeText({ prev: 5000, delta: 0, pct: 0 })).toBe('không đổi');
  });
});
