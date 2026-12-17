// Sửa / ẩn / xoá danh mục.
import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach } from 'vitest';
import { MoneyDB } from '../src/core/db';
import { importAs } from './helpers';
import type { ParsedTx } from '../src/core/vcbParser';
import { addManual } from '../src/core/manual';
import { totals } from '../src/core/stats';
import { createBackup, parseBackup, restoreBackup } from '../src/core/backup';
import { LOAN_CATEGORY, INTERNAL_CATEGORY } from '../src/core/categories';
import {
  canDeleteCategory,
  canHideCategory,
  deleteCategory,
  editCategory,
  setCategoryHidden,
} from '../src/core/categoryEdit';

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
  db = new MoneyDB('cat-edit-' + n++);
  await db.open();
});

async function custom(id: string, kind: 'expense' | 'income' = 'expense') {
  await db.categories.add({ id, name: id, icon: '🏷️', kind, color: '#7d8794', order: 100 });
}

const at = (d: string) => `2026-12-${d}T10:00:00`;

describe('sửa danh mục', () => {
  it('đổi tên và icon, giữ id và loại', async () => {
    await editCategory(db, 'cafe', { name: '  Trà sữa ', icon: '🧋' });
    const c = (await db.categories.get('cafe'))!;
    expect(c).toMatchObject({ id: 'cafe', name: 'Trà sữa', icon: '🧋', kind: 'expense' });
  });

  it('danh mục đặc biệt cũng đổi được tên', async () => {
    await editCategory(db, LOAN_CATEGORY, { name: 'Cho vay', icon: '💸' });
    expect((await db.categories.get(LOAN_CATEGORY))!.name).toBe('Cho vay');
  });

  it('tên trống thì từ chối', async () => {
    await expect(editCategory(db, 'cafe', { name: '  ', icon: '☕' })).rejects.toThrow();
    expect((await db.categories.get('cafe'))!.name).toBe('Cà phê');
  });

  it('icon trống thì giữ icon cũ', async () => {
    await editCategory(db, 'cafe', { name: 'Cà phê', icon: ' ' });
    expect((await db.categories.get('cafe'))!.icon).toBe('☕');
  });
});

describe('ẩn danh mục', () => {
  it('ẩn và hiện lại danh mục mặc định', async () => {
    await setCategoryHidden(db, 'cafe', true);
    expect((await db.categories.get('cafe'))!.hidden).toBe(true);
    await setCategoryHidden(db, 'cafe', false);
    expect((await db.categories.get('cafe'))!.hidden).toBeFalsy();
  });

  it('không ẩn được danh mục đặc biệt và danh mục dự phòng khi nhập ảnh', async () => {
    for (const id of ['rut-tien-mat', 'nop-tien-mat', 'thu-chi-ho', LOAN_CATEGORY, INTERNAL_CATEGORY, 'chuyen-khoan-di', 'nhan-tien']) {
      expect(canHideCategory(id)).toBe(false);
      await expect(setCategoryHidden(db, id, true)).rejects.toThrow();
    }
    expect(canHideCategory('cafe')).toBe(true);
  });

  it('nhập ảnh không gợi ý danh mục đã ẩn (luật trỏ tới nó bị bỏ qua)', async () => {
    await setCategoryHidden(db, 'cafe', true);
    const p: ParsedTx[] = [
      { account: '0123456789012', amount: -45000, datetime: at('15'), balance: 955000, ref: 'R1', memo: 'HIGHLANDS COFFEE', counterparty: '', maybeTruncated: false },
    ];
    await importAs(db, p);
    const t = (await db.transactions.toArray())[0];
    expect(t.categoryId).not.toBe('cafe');
  });

  it('ảnh sau bổ sung nội dung không kéo giao dịch cũ ra khỏi danh mục đã ẩn', async () => {
    const base = { account: '0123456789012', amount: -45000, datetime: at('15'), balance: 955000, ref: 'R1', counterparty: '' };
    await importAs(db, [{ ...base, memo: 'HIGHLANDS COFF', maybeTruncated: true }]);
    expect((await db.transactions.toArray())[0].categoryId).toBe('cafe');
    await setCategoryHidden(db, 'cafe', true);
    await importAs(db, [{ ...base, memo: 'HIGHLANDS COFFEE NGUYEN DU', maybeTruncated: false }]);
    const all = await db.transactions.toArray();
    expect(all).toHaveLength(1);
    expect(all[0].memo).toBe('HIGHLANDS COFFEE NGUYEN DU');
    expect(all[0].categoryId).toBe('cafe');
  });

  it('luật đã học trỏ tới danh mục ẩn: dùng mục dự phòng, không để luật có sẵn (Nộp tiền mặt) chiếm chỗ', async () => {
    await custom('hoc-phi-x', 'income');
    await db.rules.add({ pattern: 'nop tien hoc phi', categoryId: 'hoc-phi-x', learned: true, direction: 'in', updatedAt: 1 });
    await setCategoryHidden(db, 'hoc-phi-x', true);
    await importAs(db, [
      { account: '0123456789012', amount: 500000, datetime: at('15'), balance: 1500000, ref: 'R2', memo: 'NOP TIEN HOC PHI', counterparty: '', maybeTruncated: false },
    ]);
    expect((await db.transactions.toArray())[0].categoryId).toBe('nhan-tien');
  });

  it('giao dịch cũ của danh mục đã ẩn vẫn giữ danh mục và vẫn tính vào tổng', async () => {
    await addManual(db, { accountId: 'cash', amount: -30000, datetime: at('10'), categoryId: 'cafe' });
    await setCategoryHidden(db, 'cafe', true);
    const all = await db.transactions.toArray();
    expect(all[0].categoryId).toBe('cafe');
    const cats = new Map((await db.categories.toArray()).map((c) => [c.id, c]));
    expect(totals(all, cats).expense).toBe(30000);
  });
});

describe('xoá danh mục', () => {
  it('chỉ xoá được danh mục tự tạo', async () => {
    await custom('an-vat-x');
    expect(canDeleteCategory('an-vat-x')).toBe(true);
    expect(canDeleteCategory('cafe')).toBe(false);
    expect(canDeleteCategory(LOAN_CATEGORY)).toBe(false);
    await expect(deleteCategory(db, 'cafe', 'an-uong')).rejects.toThrow();
    expect(await db.categories.get('cafe')).toBeTruthy();
  });

  it('danh mục trống: xoá không cần chọn mục chuyển', async () => {
    await custom('an-vat-x');
    await deleteCategory(db, 'an-vat-x');
    expect(await db.categories.get('an-vat-x')).toBeUndefined();
  });

  it('có giao dịch: bắt buộc chọn mục chuyển', async () => {
    await custom('an-vat-x');
    await addManual(db, { accountId: 'cash', amount: -20000, datetime: at('10'), categoryId: 'an-vat-x' });
    await expect(deleteCategory(db, 'an-vat-x')).rejects.toThrow();
    expect(await db.categories.get('an-vat-x')).toBeTruthy();
  });

  it('chuyển giao dịch và luật sang mục khác cùng loại, bỏ ngân sách, tổng không đổi', async () => {
    await custom('an-vat-x');
    await addManual(db, { accountId: 'cash', amount: -20000, datetime: at('10'), categoryId: 'an-vat-x' });
    await addManual(db, { accountId: 'cash', amount: -15000, datetime: at('11'), categoryId: 'an-vat-x' });
    await addManual(db, { accountId: 'cash', amount: -50000, datetime: at('11'), categoryId: 'an-uong' });
    await db.rules.add({ pattern: 'banh mi', categoryId: 'an-vat-x', learned: true, direction: 'out', updatedAt: 1 });
    await db.budgets.put({ id: 'an-vat-x', limit: 100000 });
    const cats0 = new Map((await db.categories.toArray()).map((c) => [c.id, c]));
    const before = totals(await db.transactions.toArray(), cats0);

    await deleteCategory(db, 'an-vat-x', 'an-uong');

    expect(await db.categories.get('an-vat-x')).toBeUndefined();
    const all = await db.transactions.toArray();
    expect(all.every((t) => t.categoryId === 'an-uong')).toBe(true);
    expect((await db.rules.where('pattern').equals('banh mi').first())!.categoryId).toBe('an-uong');
    expect(await db.budgets.get('an-vat-x')).toBeUndefined();
    const cats1 = new Map((await db.categories.toArray()).map((c) => [c.id, c]));
    expect(totals(all, cats1)).toEqual(before);
  });

  it('từ chối mục chuyển khác loại, không tồn tại, đã ẩn hoặc chính nó; không đổi gì', async () => {
    await custom('an-vat-x');
    await addManual(db, { accountId: 'cash', amount: -20000, datetime: at('10'), categoryId: 'an-vat-x' });
    await setCategoryHidden(db, 'cafe', true);
    for (const target of ['luong', 'khong-co', 'cafe', 'an-vat-x', LOAN_CATEGORY])
      await expect(deleteCategory(db, 'an-vat-x', target)).rejects.toThrow();
    expect(await db.categories.get('an-vat-x')).toBeTruthy();
    expect((await db.transactions.toArray())[0].categoryId).toBe('an-vat-x');
  });
});

describe('sao lưu', () => {
  it('trạng thái ẩn và tên đã sửa đi qua sao lưu / khôi phục', async () => {
    await setCategoryHidden(db, 'cafe', true);
    await editCategory(db, 'an-uong', { name: 'Ăn', icon: '🍚' });
    const file = JSON.stringify(await createBackup(db));
    const db2 = new MoneyDB('cat-edit-restore-' + n++);
    await db2.open();
    await restoreBackup(db2, parseBackup(file));
    expect((await db2.categories.get('cafe'))!.hidden).toBe(true);
    expect((await db2.categories.get('an-uong'))!.name).toBe('Ăn');
  });
});
