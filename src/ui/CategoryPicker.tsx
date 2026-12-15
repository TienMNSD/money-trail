import type { Category, CategoryKind } from '../core/types';

export function CategoryPicker({
  list,
  value,
  onChange,
  kinds,
}: {
  list: Category[];
  value: string | null;
  onChange: (id: string) => void;
  kinds: CategoryKind[];
}) {
  return (
    <div className="cat-grid">
      {list
        .filter((c) => kinds.includes(c.kind))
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
