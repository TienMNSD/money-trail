import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../core/db';
import { learnCategory } from '../core/learn';
import { learnKey } from '../core/categorize';
import { dedupeKey } from '../core/vcbParser';
import type { Transaction } from '../core/types';
import { useCategories } from '../ui/hooks';
import { CategoryPicker } from '../ui/CategoryPicker';
import { formatVnd, parseMoney } from '../ui/format';
import { DEPOSIT_CATEGORY } from '../core/categories';

export const VALID_DT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/;

/** Always edits the latest stored row (never a stale copy from a list). */
export function TxEditor({ id, onClose }: { id: number; onClose: () => void }) {
  const tx = useLiveQuery(() => db.transactions.get(id), [id], null);
  useEffect(() => {
    if (tx === undefined) onClose(); // row was deleted
  }, [tx, onClose]);
  if (!tx) return null; // loading or gone
  return <EditorForm key={tx.updatedAt} tx={tx} onClose={onClose} />;
}

function EditorForm({ tx, onClose }: { tx: Transaction; onClose: () => void }) {
  const { list, map } = useCategories();
  const [cat, setCat] = useState(tx.categoryId);
  const [note, setNote] = useState(tx.note ?? '');
  const initAmount = String(Math.abs(tx.amount));
  const initBalance = tx.balance != null ? String(tx.balance) : '';
  const initWhen = tx.datetime.slice(0, 16);
  const [amountText, setAmountText] = useState(initAmount);
  const [balanceText, setBalanceText] = useState(initBalance);
  const [when, setWhen] = useState(initWhen);
  const isBank = tx.source === 'bank';
  const canLearn = isBank && !!learnKey(tx);
  const [remember, setRemember] = useState(canLearn);
  const sign = tx.amount < 0 ? -1 : 1;
  const amount = parseMoney(amountText);
  const dtValid = VALID_DT.test(when);
  const amountValid = amountText === initAmount || amount > 0;
  const valid = dtValid && amountValid;

  async function save() {
    if (!valid) return;
    // Only write what the user actually changed.
    const patch: Partial<Transaction> = { updatedAt: Date.now() };
    if (cat !== tx.categoryId) {
      patch.categoryId = cat;
      patch.categoryManual = true;
    }
    if ((note.trim() || undefined) !== tx.note) {
      patch.note = note.trim() || undefined;
      if (!isBank) patch.memo = note.trim();
    }
    if (amountText !== initAmount) patch.amount = sign * amount;
    if (isBank && balanceText !== initBalance) {
      const b = parseMoney(balanceText);
      patch.balance = balanceText.trim() === '' || Number.isNaN(b) ? null : b;
    }
    if (when !== initWhen) patch.datetime = `${when}:${tx.datetime.slice(17, 19) || '00'}`;
    if (isBank && (patch.amount != null || patch.datetime) && tx.account) {
      patch.dedupeKey = dedupeKey({
        account: tx.account,
        datetime: patch.datetime ?? tx.datetime,
        amount: patch.amount ?? tx.amount,
      });
    }
    await db.transactions.update(tx.id!, patch);
    if (patch.categoryId && remember && canLearn) await learnCategory(db, tx, patch.categoryId);
    onClose();
  }

  async function remove() {
    if (!confirm('Xoá giao dịch này? Không thể hoàn tác.')) return;
    await db.transactions.delete(tx.id!);
    onClose();
  }

  const out = tx.amount < 0;
  const pickList = list.filter((c) =>
    c.kind === 'transfer' ? (out ? c.id !== DEPOSIT_CATEGORY : isBank && c.id === DEPOSIT_CATEGORY) : true,
  );

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head">
          <button className="link" onClick={onClose}>Đóng</button>
          <h3>{isBank ? '🏦 Giao dịch VCB' : '💵 Tiền mặt'}</h3>
          <button className="link strong" disabled={!valid} onClick={save}>Lưu</button>
        </div>
        <div className={`editor-amount ${tx.amount >= 0 ? 'pos' : 'neg'}`}>{formatVnd(tx.amount, true)}</div>
        {isBank && (
          <div className="memo-box">
            <small className="muted">Nội dung gốc{tx.partial ? ' (có thể bị cắt trong ảnh)' : ''}</small>
            <p>{tx.memo || '—'}</p>
            {tx.ref && <small className="muted">Ref {tx.ref}</small>}
          </div>
        )}
        <CategoryPicker
          list={pickList}
          value={cat}
          onChange={setCat}
          kinds={out ? ['expense', 'transfer'] : isBank ? ['income', 'transfer'] : ['income']}
        />
        {canLearn && cat !== tx.categoryId && (
          <label className="check">
            <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
            Nhớ: lần sau “{tx.counterparty || learnKey(tx)}” → {map.get(cat ?? '')?.name}
          </label>
        )}
        <label className="field">
          <span>Ghi chú</span>
          <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Thêm ghi chú…" />
        </label>
        <details className="advanced">
          <summary>Sửa số liệu (khi app đọc sai)</summary>
          <label className="field">
            <span>Số tiền</span>
            <input inputMode="decimal" value={amountText} onChange={(e) => setAmountText(e.target.value)} />
            {!amountValid && <small className="neg">Số tiền không hợp lệ</small>}
          </label>
          {isBank && (
            <label className="field">
              <span>Số dư sau giao dịch</span>
              <input inputMode="decimal" value={balanceText} onChange={(e) => setBalanceText(e.target.value)} />
            </label>
          )}
          <label className="field">
            <span>Thời gian</span>
            <input type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} />
            {!dtValid && <small className="neg">Chọn ngày giờ</small>}
          </label>
        </details>
        <button className="danger" onClick={remove}>Xoá giao dịch</button>
      </div>
    </div>
  );
}
