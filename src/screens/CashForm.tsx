import { useState } from 'react';
import { db } from '../core/db';
import { nowLocalIso } from '../core/text';
import { useCategories } from '../ui/hooks';
import { CategoryPicker } from '../ui/CategoryPicker';
import { formatVnd, parseMoney } from '../ui/format';

export function CashForm({ onClose }: { onClose: () => void }) {
  const { list } = useCategories();
  const [dir, setDir] = useState<'out' | 'in'>('out');
  const [amountText, setAmountText] = useState('');
  const [cat, setCat] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [when, setWhen] = useState(nowLocalIso().slice(0, 16));
  const [again, setAgain] = useState(false);
  const amount = parseMoney(amountText);
  const valid = amount > 0 && !!cat && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(when);

  async function save() {
    if (!valid) return;
    const now = Date.now();
    await db.transactions.add({
      source: 'cash',
      amount: dir === 'out' ? -amount : amount,
      datetime: when.length === 16 ? `${when}:00` : when,
      memo: note.trim(),
      note: note.trim() || undefined,
      categoryId: cat,
      createdAt: now,
      updatedAt: now,
    });
    if (again) {
      setAmountText('');
      setNote('');
    } else onClose();
  }

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <form
        className="sheet"
        onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <div className="sheet-head">
          <button type="button" className="link" onClick={onClose}>Huỷ</button>
          <h3>💵 Tiền mặt</h3>
          <button type="submit" className="link strong" disabled={!valid}>Lưu</button>
        </div>
        <div className="segmented">
          <button type="button" className={dir === 'out' ? 'active neg' : ''} onClick={() => { setDir('out'); setCat(null); }}>Chi</button>
          <button type="button" className={dir === 'in' ? 'active pos' : ''} onClick={() => { setDir('in'); setCat(null); }}>Thu</button>
        </div>
        <label className="field">
          <span>Số tiền (có thể gõ 50k, 1.2tr)</span>
          <input
            className="amount-input"
            inputMode="decimal"
            autoFocus
            placeholder="0"
            value={amountText}
            onChange={(e) => setAmountText(e.target.value)}
          />
          {amount > 0 && <small className="muted">{formatVnd(amount)}</small>}
        </label>
        <CategoryPicker list={list} value={cat} onChange={setCat} kinds={dir === 'out' ? ['expense'] : ['income']} />
        <label className="field">
          <span>Ghi chú</span>
          <input placeholder="VD: Bún chả trưa" value={note} onChange={(e) => setNote(e.target.value)} />
        </label>
        <label className="field">
          <span>Thời gian</span>
          <input type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} />
        </label>
        <label className="check">
          <input type="checkbox" checked={again} onChange={(e) => setAgain(e.target.checked)} /> Nhập tiếp khoản khác sau khi lưu
        </label>
      </form>
    </div>
  );
}
