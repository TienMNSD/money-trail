import type { MoneyDB } from './db';
import { learnKey } from './categorize';
import { INTERNAL_CATEGORY } from './categories';
import type { Transaction } from './types';

/**
 * User changed a category: remember it so the next transaction with the same
 * counterparty / memo gets the same category. Optionally re-apply to other
 * uncorrected transactions with the same key.
 */
export async function learnCategory(db: MoneyDB, tx: Transaction, categoryId: string) {
  // Internal transfers are detected by pairing; a rule would hide real spending to that payee.
  if (categoryId === INTERNAL_CATEGORY) return false;
  const key = learnKey(tx);
  if (!key || key.length < 3) return false;
  // Remember the direction: "Thu chi hộ"/"Vay nợ" fit both, so a rule learned from money in
  // must not later hide money going out (e.g. "tien an" collected vs "tien an trua" spent).
  const direction = tx.amount >= 0 ? 'in' : 'out';
  // A refund (money in put in a spending category, or the reverse) is a one-off pick, not a habit.
  const picked = (await db.categories.get(categoryId))?.kind;
  if (picked === (direction === 'in' ? 'expense' : 'income')) return false;
  // One learned rule per direction; built-in rules with the same pattern are left as they are.
  const existing = await db.rules
    .where('pattern')
    .equals(key)
    .filter((r) => r.learned && r.direction === direction)
    .first();
  // An old rule without direction is taken over only if it was used for this direction
  // (its category fits it); otherwise it keeps serving the other direction.
  const kind = async (id: string) => (await db.categories.get(id))?.kind;
  const old = existing
    ? undefined
    : await db.rules.where('pattern').equals(key).filter((r) => r.learned && !r.direction).first();
  const oldKind = old && (await kind(old.categoryId));
  const takeOver = old && (oldKind === 'transfer' || oldKind === (direction === 'in' ? 'income' : 'expense')) ? old : undefined;
  const target = existing ?? takeOver;
  if (target) await db.rules.update(target.id!, { categoryId, learned: true, direction, updatedAt: Date.now() });
  else await db.rules.add({ pattern: key, categoryId, learned: true, direction, updatedAt: Date.now() });
  return true;
}
