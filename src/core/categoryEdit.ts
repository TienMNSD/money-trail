import type { MoneyDB } from './db';
import { DEFAULT_CATEGORIES } from './categories';

const DEFAULT_IDS = new Set(DEFAULT_CATEGORIES.map((c) => c.id));
/**
 * Never hidden: the transfer categories carry app logic (totals, loans, pairing), and
 * 'chuyen-khoan-di' / 'nhan-tien' are what screenshot import falls back to.
 */
const ALWAYS_SHOWN = new Set([
  ...DEFAULT_CATEGORIES.filter((c) => c.kind === 'transfer').map((c) => c.id),
  'chuyen-khoan-di',
  'nhan-tien',
]);

export const canHideCategory = (id: string) => !ALWAYS_SHOWN.has(id);
/** Only categories the user created; built-in ones would come back with a later app update. */
export const canDeleteCategory = (id: string) => !DEFAULT_IDS.has(id);

/** Rename / change icon. The kind never changes: that would rewrite past months' totals. */
export async function editCategory(db: MoneyDB, id: string, e: { name: string; icon: string }) {
  const name = e.name.trim();
  if (!name) throw new Error('Tên danh mục không được trống.');
  const icon = e.icon.trim();
  await db.categories.update(id, icon ? { name, icon } : { name });
}

export async function setCategoryHidden(db: MoneyDB, id: string, hidden: boolean) {
  if (hidden && !canHideCategory(id)) throw new Error('Danh mục này không ẩn được.');
  await db.categories.update(id, { hidden });
}

/**
 * Delete a user-created category. Its transactions and rules move to `targetId` (same kind,
 * visible), so totals stay the same; its budget is dropped.
 */
export async function deleteCategory(db: MoneyDB, id: string, targetId?: string) {
  if (!canDeleteCategory(id)) throw new Error('Danh mục có sẵn chỉ ẩn được, không xoá được.');
  await db.transaction('rw', db.categories, db.transactions, db.rules, db.budgets, db.recurring, async () => {
    const cat = await db.categories.get(id);
    if (!cat) return;
    const used =
      (await db.transactions.where('categoryId').equals(id).count()) + (await db.recurring.where('categoryId').equals(id).count());
    const target = targetId ? await db.categories.get(targetId) : undefined;
    if ((used || targetId) && (!target || target.id === id || target.kind !== cat.kind || target.hidden))
      throw new Error('Chọn một danh mục cùng loại để chuyển giao dịch sang.');
    if (target) {
      await db.transactions.where('categoryId').equals(id).modify({ categoryId: target.id, updatedAt: Date.now() });
      await db.rules.where('categoryId').equals(id).modify({ categoryId: target.id });
      await db.recurring.where('categoryId').equals(id).modify({ categoryId: target.id });
    } else {
      await db.rules.where('categoryId').equals(id).delete();
    }
    await db.budgets.delete(id);
    await db.categories.delete(id);
  });
}
