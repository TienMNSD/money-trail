import type { MoneyDB } from './db';
import { learnKey } from './categorize';
import type { Transaction } from './types';

/**
 * User changed a category: remember it so the next transaction with the same
 * counterparty / memo gets the same category. Optionally re-apply to other
 * uncorrected transactions with the same key.
 */
export async function learnCategory(db: MoneyDB, tx: Transaction, categoryId: string) {
  const key = learnKey(tx);
  if (!key || key.length < 3) return false;
  const existing = await db.rules.where('pattern').equals(key).first();
  if (existing) await db.rules.update(existing.id!, { categoryId, learned: true, updatedAt: Date.now() });
  else await db.rules.add({ pattern: key, categoryId, learned: true, updatedAt: Date.now() });
  return true;
}
