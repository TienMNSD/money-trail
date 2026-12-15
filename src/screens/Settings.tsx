import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, setSetting } from '../core/db';
import { useBudgets, useCashInitial, useCategories } from '../ui/hooks';
import { formatVnd, parseMoney } from '../ui/format';
import type { CategoryKind } from '../core/types';
import { fold } from '../core/text';

export function Settings() {
  const cashInit = useCashInitial();
  const budgets = useBudgets();
  const { list, map } = useCategories();
  const rules = useLiveQuery(() => db.rules.filter((r) => r.learned).toArray(), [], []);
  const counts = useLiveQuery(async () => ({ tx: await db.transactions.count(), img: await db.images.count() }), [], { tx: 0, img: 0 });
  const [cashText, setCashText] = useState('');
  const [newCat, setNewCat] = useState({ name: '', icon: '🏷️', kind: 'expense' as CategoryKind });
  const budgetMap = new Map(budgets.map((b) => [b.id, b.limit]));

  async function setBudget(id: string, text: string) {
    const v = parseMoney(text);
    if (!text.trim() || !(v > 0)) await db.budgets.delete(id);
    else await db.budgets.put({ id, limit: v });
  }

  async function addCategory() {
    const name = newCat.name.trim();
    if (!name) return;
    const id = fold(name).replace(/\s+/g, '-') + '-' + Date.now().toString(36).slice(-4);
    await db.categories.add({ id, name, icon: newCat.icon || '🏷️', kind: newCat.kind, color: '#7d8794', order: 100 + list.length });
    setNewCat({ ...newCat, name: '' });
  }

  return (
    <>
      <header className="page-head">
        <h1>Cài đặt</h1>
      </header>

      <section className="card">
        <h2>💵 Ví tiền mặt</h2>
        <p className="muted small">
          Số tiền mặt bạn đang có lúc bắt đầu dùng app. Số dư sau đó = số này + thu/chi tiền mặt + các lần “Rút tiền mặt” từ VCB.
        </p>
        <div className="inline-form">
          <input inputMode="decimal" placeholder={formatVnd(cashInit)} value={cashText} onChange={(e) => setCashText(e.target.value)} />
          <button
            className="primary small"
            onClick={async () => {
              const v = parseMoney(cashText);
              if (!Number.isNaN(v)) await setSetting('cashInitial', v);
              setCashText('');
            }}
          >
            Lưu
          </button>
        </div>
        <small className="muted">Hiện tại: {formatVnd(cashInit)}</small>
      </section>

      <section className="card">
        <h2>🎯 Ngân sách hằng tháng</h2>
        <p className="muted small">Để trống để bỏ hạn mức. Áp dụng cho mọi tháng, tính cả VCB và tiền mặt.</p>
        <BudgetInput label="Tổng chi" value={budgetMap.get('total')} onSave={(t) => setBudget('total', t)} />
        {list
          .filter((c) => c.kind === 'expense')
          .map((c) => (
            <BudgetInput key={c.id} label={`${c.icon} ${c.name}`} value={budgetMap.get(c.id)} onSave={(t) => setBudget(c.id, t)} />
          ))}
      </section>

      <section className="card">
        <h2>🏷️ Danh mục</h2>
        <div className="cat-list">
          {list.map((c) => (
            <span key={c.id} className="cat-pill">
              {c.icon} {c.name}
              <small className="muted"> · {c.kind === 'expense' ? 'chi' : c.kind === 'income' ? 'thu' : 'chuyển'}</small>
            </span>
          ))}
        </div>
        <div className="inline-form">
          <input className="icon-input" value={newCat.icon} onChange={(e) => setNewCat({ ...newCat, icon: e.target.value })} />
          <input placeholder="Tên danh mục mới" value={newCat.name} onChange={(e) => setNewCat({ ...newCat, name: e.target.value })} />
          <select value={newCat.kind} onChange={(e) => setNewCat({ ...newCat, kind: e.target.value as CategoryKind })}>
            <option value="expense">Chi</option>
            <option value="income">Thu</option>
          </select>
          <button className="primary small" onClick={addCategory}>Thêm</button>
        </div>
      </section>

      <section className="card">
        <h2>🧠 Phân loại đã học</h2>
        {rules.length === 0 && <p className="muted small">Khi bạn đổi danh mục một giao dịch VCB, app sẽ nhớ để lần sau tự phân loại.</p>}
        {rules.map((r) => (
          <div key={r.id} className="rule-row">
            <span>“{r.pattern}” → {map.get(r.categoryId)?.icon} {map.get(r.categoryId)?.name}</span>
            <button className="link danger-text" onClick={() => db.rules.delete(r.id!)}>Xoá</button>
          </div>
        ))}
      </section>

      <section className="card">
        <h2>ℹ️ Dữ liệu</h2>
        <p className="muted small">
          {counts.tx} giao dịch · {counts.img} ảnh đã nhập. Toàn bộ dữ liệu chỉ nằm trên điện thoại này (không có server).
          Nếu xoá app khỏi màn hình chính hoặc xoá dữ liệu Safari, dữ liệu sẽ mất.
        </p>
      </section>
    </>
  );
}

function BudgetInput({ label, value, onSave }: { label: string; value?: number; onSave: (t: string) => void }) {
  const [text, setText] = useState<string | null>(null);
  return (
    <label className="budget-input">
      <span>{label}</span>
      <input
        inputMode="decimal"
        placeholder="—"
        value={text ?? (value ? value.toLocaleString('vi-VN') : '')}
        onChange={(e) => setText(e.target.value)}
        onBlur={() => {
          if (text != null) onSave(text);
          setText(null);
        }}
      />
    </label>
  );
}
