import type { Category, CategoryKind } from '../core/types';

export function CategoryPicker({
  list,
  value,
  onChange,
  kinds,
  keep,
  exclude,
}: {
  list: Category[];
  value: string | null;
  onChange: (id: string) => void;
  kinds: CategoryKind[];
  /** A hidden category still shown (the one the transaction had). */
  keep?: string | null;
  /** Never offered (unless it is the current value). */
  exclude?: string;
}) {
  return (
    <div className="cat-grid">
      {list
        .filter((c) => kinds.includes(c.kind) && (!c.hidden || c.id === value || c.id === keep) && (c.id !== exclude || c.id === keep))
        .map((c) => (
          <button
            key={c.id}
            type="button"
            className={`cat-cell ${value === c.id ? 'active' : ''}`}
            style={value === c.id ? { borderColor: c.color, background: c.color + '22' } : undefined}
            onClick={() => onChange(c.id)}
          >
            <span>{c.icon}</span>
            <small>{c.name}</small>
          </button>
        ))}
    </div>
  );
}

/**
 * Money in can also go to a spending category: a refund, which then lowers that category's
 * spending (net) instead of counting as income. Only by hand: never suggested by the app.
 */
export function RefundPicker({ list, value, onChange, keep }: { list: Category[]; value: string | null; onChange: (id: string) => void; keep?: string | null }) {
  const isRefund = list.some((c) => c.id === value && c.kind === 'expense');
  return (
    <details className="refund-picker" open={isRefund}>
      <summary>Hoàn tiền của một khoản chi?</summary>
      <small className="muted">Chọn mục chi: số tiền này trừ vào Chi của mục đó (không tính là Thu).</small>
      <CategoryPicker list={list} value={value} onChange={onChange} keep={keep} kinds={['expense']} />
    </details>
  );
}
