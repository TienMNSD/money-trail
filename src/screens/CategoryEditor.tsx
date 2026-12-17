import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../core/db';
import type { Category } from '../core/types';
import { canDeleteCategory, canHideCategory, deleteCategory, editCategory, setCategoryHidden } from '../core/categoryEdit';

/** Edit one category: name/icon, hide/show, delete (user-created only, moving its transactions). */
export function CategoryEditor({ cat, list, onDone }: { cat: Category; list: Category[]; onDone: () => void }) {
  const [name, setName] = useState(cat.name);
  const [icon, setIcon] = useState(cat.icon);
  const [target, setTarget] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState('');
  const used = useLiveQuery(() => db.transactions.where('categoryId').equals(cat.id).count(), [cat.id], 0);
  const usedByRecurring = useLiveQuery(() => db.recurring.where('categoryId').equals(cat.id).count(), [cat.id], 0);
  const targets = list.filter((c) => c.id !== cat.id && c.kind === cat.kind && !c.hidden);
  const targetName = targets.find((c) => c.id === target)?.name;

  async function run(f: () => Promise<unknown>) {
    setError('');
    try {
      await f();
      onDone();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <div className="cat-editor">
      <div className="inline-form">
        <input className="icon-input" aria-label="Icon" value={icon} onChange={(e) => setIcon(e.target.value)} />
        <input aria-label="Tên danh mục" value={name} onChange={(e) => setName(e.target.value)} />
        <button className="primary small" onClick={() => run(() => editCategory(db, cat.id, { name, icon }))}>
          Lưu
        </button>
      </div>
      <p className="muted small">
        Loại: {cat.kind === 'expense' ? 'chi' : cat.kind === 'income' ? 'thu' : 'chuyển'} (không đổi được) · {used} giao dịch
      </p>
      <div className="cat-editor-actions">
        {canHideCategory(cat.id) && (
          <button className="link" onClick={() => run(() => setCategoryHidden(db, cat.id, !cat.hidden))}>
            {cat.hidden ? '👁️ Hiện lại' : '🙈 Ẩn (giữ giao dịch cũ)'}
          </button>
        )}
        {canDeleteCategory(cat.id) && !confirming && (
          <button className="link danger-text" onClick={() => setConfirming(true)}>
            🗑️ Xoá
          </button>
        )}
        <button className="link" onClick={onDone}>
          Đóng
        </button>
      </div>
      {confirming && (
        <div className="cat-delete">
          {used + usedByRecurring > 0 && (
            <label>
              Chuyển {used} giao dịch{usedByRecurring ? ` và ${usedByRecurring} khoản cố định` : ''} sang
              <select value={target} onChange={(e) => setTarget(e.target.value)}>
                <option value="">— chọn danh mục —</option>
                {targets.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.icon} {c.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          <p className="muted small">
            {used + usedByRecurring > 0 && targetName ? `Giao dịch, khoản cố định và các luật đã học sẽ chuyển sang “${targetName}”. ` : ''}
            Hạn mức ngân sách của danh mục này (nếu có) sẽ bị bỏ.
          </p>
          <button
            className="danger small"
            disabled={used + usedByRecurring > 0 && !target}
            onClick={() => run(() => deleteCategory(db, cat.id, target || undefined))}
          >
            Xoá “{cat.name}”
          </button>{' '}
          <button className="link" onClick={() => setConfirming(false)}>
            Huỷ
          </button>
        </div>
      )}
      {error && <p className="danger-text small">{error}</p>}
    </div>
  );
}
