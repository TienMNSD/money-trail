import type { MoneyDB } from './db';
import type { Transaction } from './types';
import { balanceKey, dedupeKey, type ParsedTx } from './vcbParser';
import { suggestCategory } from './categorize';

export interface ImportResult {
  added: Transaction[];
  updated: Transaction[];
  duplicates: number;
}

const FALLBACK_BANK = { expense: 'chuyen-khoan-di', income: 'nhan-tien' };

/** Number of differing characters between two equal-length strings (Infinity otherwise). */
function charDiff(a: string, b: string): number {
  if (a.length !== b.length) return Infinity;
  let d = 0;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) d++;
  return d;
}

/**
 * OCR may misread a digit of the time (12:39 -> 12:59). Treat as the same transaction only if
 * day + amount + resulting balance match AND the times differ by at most 2 characters AND the
 * ref codes (when both present) look alike. Otherwise e.g. pay 50k / refund 50k / pay 50k on the
 * same day (same balance twice) would wrongly collapse into one.
 */
function sameTxFuzzy(a: Transaction, b: ParsedTx): boolean {
  if (a.balance == null || b.balance == null || !a.dedupeKey) return false;
  if (balanceKey({ account: a.account!, balance: a.balance, amount: a.amount, datetime: a.datetime }) !== balanceKey(b))
    return false;
  if (charDiff(a.datetime, b.datetime) > 2) return false;
  if (a.ref && b.ref && charDiff(a.ref, b.ref) > 2) return false;
  return true;
}

/**
 * Merge parsed bank transactions into the DB.
 * - exact duplicate (account + second + amount) -> skipped, or used to complete a truncated memo
 * - fuzzy duplicate (OCR misread the time) -> skipped
 * - otherwise inserted with a suggested category
 */
export async function importParsed(db: MoneyDB, parsed: ParsedTx[]): Promise<ImportResult> {
  const result: ImportResult = { added: [], updated: [], duplicates: 0 };
  const rules = await db.rules.toArray();
  const kinds = new Map((await db.categories.toArray()).map((c) => [c.id, c.kind]));
  const kindOf = (id: string) => kinds.get(id);
  // Rows inserted/matched by this batch: a fuzzy match must not pair two cards of one batch.
  const touched = new Set<number>();
  await db.transaction('rw', db.transactions, async () => {
    for (const p of parsed) {
      const key = dedupeKey(p);
      let existing = await db.transactions.where('dedupeKey').equals(key).first();
      if (!existing) {
        const sameDay = await db.transactions
          .where('[source+datetime]')
          .between(['bank', p.datetime.slice(0, 10)], ['bank', p.datetime.slice(0, 10) + '￿'])
          .toArray();
        existing = sameDay.find((t) => !touched.has(t.id!) && sameTxFuzzy(t, p));
      }
      if (existing) {
        touched.add(existing.id!);
        const patch: Partial<Transaction> = {};
        // Fill in data a previous (cut-off) screenshot did not have.
        if (p.memo.length > existing.memo.length && (existing.partial || p.memo.startsWith(existing.memo.slice(0, 10)))) {
          patch.memo = p.memo;
          patch.ref = p.ref || existing.ref;
          if (p.counterparty) patch.counterparty = p.counterparty;
          patch.partial = p.maybeTruncated;
          // The full memo may reveal the real category (e.g. "RUT TIEN ATM").
          if (!existing.categoryManual) {
            const cat = suggestCategory({ ...p, memo: p.memo }, rules, FALLBACK_BANK, kindOf);
            if (cat !== existing.categoryId) patch.categoryId = cat;
          }
        } else if (existing.partial && !p.maybeTruncated) {
          patch.partial = false;
        }
        if (existing.balance == null && p.balance != null) patch.balance = p.balance;
        if (Object.keys(patch).length) {
          patch.updatedAt = Date.now();
          await db.transactions.update(existing.id!, patch);
          result.updated = result.updated.filter((u) => u.id !== existing!.id);
          result.updated.push({ ...existing, ...patch });
        } else {
          result.duplicates++;
        }
        continue;
      }
      const now = Date.now();
      const tx: Transaction = {
        source: 'bank',
        amount: p.amount,
        datetime: p.datetime,
        memo: p.memo,
        account: p.account,
        balance: p.balance,
        ref: p.ref,
        counterparty: p.counterparty,
        dedupeKey: key,
        partial: p.maybeTruncated,
        categoryId: suggestCategory(p, rules, FALLBACK_BANK, kindOf),
        createdAt: now,
        updatedAt: now,
      };
      tx.id = await db.transactions.add(tx);
      touched.add(tx.id);
      result.added.push(tx);
    }
  });
  return result;
}
