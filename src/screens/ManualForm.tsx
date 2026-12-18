import { useState } from 'react';
import { db } from '../core/db';
import { nowLocalIso } from '../core/text';
import { useAccounts, useCategories } from '../ui/hooks';
import { CategoryPicker, RefundPicker } from '../ui/CategoryPicker';
import { formatVnd, parseMoney, storedDatetime } from '../ui/format';
import { PersonField } from '../ui/PersonField';
import { INTERNAL_CATEGORY, LOAN_CATEGORY, transferAllowed } from '../core/categories';
import { CASH_ACCOUNT } from '../core/accounts';
import { MoneyInput } from '../ui/MoneyInput';
import { addManual, addTransfer } from '../core/manual';

type Mode = 'out' | 'in' | 'move';

/** Hand-entered expense / income on any account, or a transfer between two of your accounts. */
export function ManualForm({ onClose }: { onClose: () => void }) {
  const { list } = useCategories();
  const accounts = useAccounts().list.filter((a) => !a.hidden);
  const [mode, setMode] = useState<Mode>('out');
  const [accountId, setAccountId] = useState(CASH_ACCOUNT);
  const [toId, setToId] = useState('');
  const [amountText, setAmountText] = useState('');
  const [cat, setCat] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [person, setPerson] = useState('');
  const [when, setWhen] = useState(nowLocalIso().slice(0, 16));
  const [again, setAgain] = useState(false);
  const [error, setError] = useState('');
  const amount = parseMoney(amountText);
  const source = accounts.find((a) => a.id === accountId)?.type ?? 'cash';
  const isLoan = cat === LOAN_CATEGORY;
  const timeOk = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(when);
  const valid =
    amount > 0 &&
    timeOk &&
    (mode === 'move' ? !!toId && toId !== accountId : !!cat && (!isLoan || !!person.trim()));

  async function save() {
    if (!valid) return;
    setError('');
    const datetime = storedDatetime(when);
    try {
      if (mode === 'move') await addTransfer(db, { fromId: accountId, toId, amount, datetime, note });
      else
        await addManual(db, {
          accountId,
          amount: mode === 'out' ? -amount : amount,
          datetime,
          categoryId: cat!,
          note,
          person: isLoan ? person : undefined,
        });
    } catch (e) {
      setError((e as Error).message);
      return;
    }
    if (again) {
      setAmountText('');
      setNote('');
    } else onClose();
  }

  const switchMode = (m: Mode) => {
    setMode(m);
    setCat(null);
  };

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
          <h3>✍️ Nhập tay</h3>
          <button type="submit" className="link strong" disabled={!valid}>Lưu</button>
        </div>
        <div className="segmented">
          <button type="button" className={mode === 'out' ? 'active neg' : ''} onClick={() => switchMode('out')}>Chi</button>
          <button type="button" className={mode === 'in' ? 'active pos' : ''} onClick={() => switchMode('in')}>Thu</button>
          <button type="button" className={mode === 'move' ? 'active' : ''} onClick={() => switchMode('move')}>Chuyển</button>
        </div>
        <label className="field">
          <span>{mode === 'move' ? 'Từ tài khoản' : 'Tài khoản'}</span>
          <select
            value={accountId}
            onChange={(e) => {
              setAccountId(e.target.value);
              setCat(null); // a category may not fit the new account (e.g. Rút tiền mặt on cash)
            }}
          >
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>{a.type === 'cash' ? '💵' : '🏦'} {a.name}</option>
            ))}
          </select>
        </label>
        {mode === 'move' && (
          <label className="field">
            <span>Sang tài khoản</span>
            <select value={toId} onChange={(e) => setToId(e.target.value)}>
              <option value="">— Chọn —</option>
              {accounts
                .filter((a) => a.id !== accountId)
                .map((a) => (
                  <option key={a.id} value={a.id}>{a.type === 'cash' ? '💵' : '🏦'} {a.name}</option>
                ))}
            </select>
            <small className="muted">VD: rút ATM (ngân hàng → Tiền mặt). Không tính vào thu chi.</small>
          </label>
        )}
        <label className="field">
          <span>Số tiền (có thể gõ 50k, 1.2tr)</span>
          <MoneyInput className="amount-input" placeholder="0" value={amountText} onChange={setAmountText} />
          {amount > 0 && <small className="muted">{formatVnd(amount)}</small>}
        </label>
        {mode !== 'move' && (
          <>
          <CategoryPicker
            list={list.filter(
              (c) => c.kind !== 'transfer' || (c.id !== INTERNAL_CATEGORY && transferAllowed(c.id, mode === 'out' ? -1 : 1, source)),
            )}
            value={cat}
            onChange={setCat}
            kinds={mode === 'out' ? ['expense', 'transfer'] : ['income', 'transfer']}
          />
          {mode === 'in' && <RefundPicker list={list} value={cat} onChange={setCat} />}
          </>
        )}
        {mode !== 'move' && isLoan && <PersonField value={person} onChange={setPerson} />}
        <label className="field">
          <span>Ghi chú</span>
          <input placeholder="VD: Bún chả trưa" value={note} onChange={(e) => setNote(e.target.value)} />
        </label>
        <label className="field">
          <span>Thời gian</span>
          <input type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} />
        </label>
        {error && <small className="neg">{error}</small>}
        <label className="check">
          <input type="checkbox" checked={again} onChange={(e) => setAgain(e.target.checked)} /> Nhập tiếp khoản khác sau khi lưu
        </label>
      </form>
    </div>
  );
}
