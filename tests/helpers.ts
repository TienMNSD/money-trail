// Test helper: import parsed VCB cards the way a user now does it — into an account they
// created (one per account number), via importParsed(db, parsed, accountId).
import type { MoneyDB } from '../src/core/db';
import { importParsed, type ImportResult } from '../src/core/importer';
import { bankAccountId } from '../src/core/accounts';
import type { ParsedTx } from '../src/core/vcbParser';

export async function importAs(db: MoneyDB, parsed: ParsedTx[]): Promise<ImportResult> {
  const total: ImportResult = { added: [], updated: [], duplicates: 0, paired: 0 };
  const groups = new Map<string, ParsedTx[]>();
  for (const p of parsed) groups.set(p.account, [...(groups.get(p.account) ?? []), p]);
  for (const [number, ps] of groups) {
    const id = bankAccountId(number);
    if (!(await db.accounts.get(id)))
      await db.accounts.add({ id, name: `VCB •••${number.slice(-4)}`, type: 'bank', bankId: 'vcb', number, initialBalance: 0, order: await db.accounts.count() });
    const r = await importParsed(db, ps, id);
    total.added.push(...r.added);
    total.updated.push(...r.updated);
    total.duplicates += r.duplicates;
    total.paired += r.paired;
  }
  return total;
}
