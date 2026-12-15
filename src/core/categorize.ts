import type { CategoryKind, Rule } from './types';
import { fold } from './text';
import { DEPOSIT_CATEGORY } from './categories';

/** Text used for matching a transaction against rules. */
export function matchText(t: { counterparty?: string; memo: string }): string {
  return ` ${fold(`${t.counterparty ?? ''} ${t.memo}`)} `;
}

/**
 * Pick a category. Learned rules (from the user's own corrections) beat built-in keywords;
 * among the same kind, the longest pattern wins (most specific).
 */
export function suggestCategory(
  t: { counterparty?: string; memo: string; amount: number },
  rules: Rule[],
  fallback: { expense: string; income: string },
  kindOf: (categoryId: string) => CategoryKind | undefined,
): string {
  const text = matchText(t);
  // Money in can only get an income category; money out an expense or transfer category.
  const allowed = (id: string) => {
    const k = kindOf(id);
    if (k === 'transfer') return t.amount >= 0 ? id === DEPOSIT_CATEGORY : id !== DEPOSIT_CATEGORY;
    return t.amount >= 0 ? k === 'income' : k === 'expense';
  };
  let best: Rule | null = null;
  for (const r of rules) {
    if (!r.pattern || !text.includes(` ${r.pattern} `) || !allowed(r.categoryId)) continue;
    if (
      !best ||
      (r.learned && !best.learned) ||
      (r.learned === best.learned && r.pattern.length > best.pattern.length)
    )
      best = r;
  }
  if (best) return best.categoryId;
  return t.amount < 0 ? fallback.expense : fallback.income;
}

/**
 * Key to remember a user correction: counterparty name if any, else first words of memo.
 * Returns '' (do not learn) for a truncated memo or an own-initiated transfer without a
 * recipient: those memos start with the account holder's own name, which would then match
 * almost every transfer.
 */
export function learnKey(t: { counterparty?: string; memo: string; partial?: boolean }): string {
  if (t.counterparty) return fold(t.counterparty);
  if (t.partial || /chuyen\s*tien|\bCT\s+tu\b/i.test(t.memo)) return '';
  const words = fold(t.memo)
    .split(' ')
    .filter((w) => w && !/^\d+$/.test(w) && !/^(thang|nam|ngay)$/.test(w));
  return words.slice(0, 3).join(' ');
}
