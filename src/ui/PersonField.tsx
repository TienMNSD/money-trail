import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../core/db';
import { LOAN_CATEGORY } from '../core/categories';

/** Name input for Vay nợ, suggesting people already used in earlier loans. */
export function PersonField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const people = useLiveQuery(
    async () => {
      const txs = await db.transactions.where('categoryId').equals(LOAN_CATEGORY).toArray();
      return [...new Set(txs.map((t) => t.person?.trim()).filter(Boolean))] as string[];
    },
    [],
    [] as string[],
  );
  return (
    <label className="field">
      <span>Vay / cho vay với ai</span>
      <input list="loan-people" placeholder="VD: Anh Nam" value={value} onChange={(e) => onChange(e.target.value)} />
      <datalist id="loan-people">
        {people.map((p) => (
          <option key={p} value={p} />
        ))}
      </datalist>
      {!value.trim() && <small className="neg">Nhập tên người để app tính ai nợ ai</small>}
    </label>
  );
}
