import { useState } from 'react';
import { db } from '../core/db';
import type { Recurring } from '../core/types';
import { CASH_ACCOUNT } from '../core/accounts';
import { INTERNAL_CATEGORY, LOAN_CATEGORY, transferAllowed } from '../core/categories';
import { defaultStartMonth, deleteRecurring, localToday, saveRecurring, setRecurringActive } from '../core/recurring';
import { useAccounts, useCategories } from '../ui/hooks';
import { CategoryPicker } from '../ui/CategoryPicker';
import { PersonField } from '../ui/PersonField';
import { MoneyInput } from '../ui/MoneyInput';
import { formatVnd, groupDigits, parseMoney } from '../ui/format';

/** Add or edit a monthly recurring item (Cài đặt → Khoản cố định). */
export function RecurringSheet({ item, onClose }: { item?: Recurring; onClose: () => void }) {
  const { list } = useCategories();
  const allAccounts = useAccounts().list;
  const accounts = allAccounts.filter((a) => !a.hidden || a.id === item?.accountId);
  const today = localToday();
  const [direction, setDirection] = useState<'in' | 'out'>(item?.direction ?? 'out');
  const [name, setName] = useState(item?.name ?? '');
  const [amountText, setAmountText] = useState(item ? groupDigits(item.amount) : '');
  const [accountId, setAccountId] = useState(item?.accountId ?? CASH_ACCOUNT);
  const [cat, setCat] = useState<string | null>(item?.categoryId ?? null);
  const [person, setPerson] = useState(item?.person ?? '');
  const [dayText, setDayText] = useState(String(item?.day ?? ''));
  const day = Number(dayText);
  const [startMonth, setStartMonth] = useState(item?.startMonth ?? '');
  const [interval, setEvery] = useState(item?.interval ?? 1);
  const [error, setError] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const amount = parseMoney(amountText);
  const source = allAccounts.find((a) => a.id === accountId)?.type ?? 'cash';
  const dayOk = Number.isInteger(day) && day >= 1 && day <= 31;
  // New item: default start follows the day (this month if not passed yet, else next month).
  const start = startMonth || item?.startMonth || (dayOk ? defaultStartMonth(day, today) : '');
  const isLoan = cat === LOAN_CATEGORY;
  const valid = !!name.trim() && amount > 0 && !!cat && dayOk && !!start && (!isLoan || !!person.trim());

  async function run(f: () => Promise<unknown>) {
    setError('');
    try {
      await f();
      onClose();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  const save = () =>
    run(() =>
      saveRecurring(db, {
        ...(item ?? {}),
        name,
        amount,
        direction,
        categoryId: cat!,
        accountId,
        day,
        startMonth: start,
        interval,
        person: isLoan ? person : undefined,
      }),
    );

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <form
        className="sheet"
        onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => {
          e.preventDefault();
          if (valid) save();
        }}
      >
        <div className="sheet-head">
          <button type="button" className="link" onClick={onClose}>Huỷ</button>
          <h3>📅 {item ? 'Sửa khoản' : 'Khoản cố định'}</h3>
          <button type="submit" className="link strong" disabled={!valid}>Lưu</button>
        </div>
        <div className="segmented">
          <button type="button" className={direction === 'out' ? 'active neg' : ''} onClick={() => { setDirection('out'); setCat(null); }}>Chi</button>
          <button type="button" className={direction === 'in' ? 'active pos' : ''} onClick={() => { setDirection('in'); setCat(null); }}>Thu</button>
        </div>
        <label className="field">
          <span>Tên</span>
          <input placeholder={direction === 'out' ? 'VD: Tiền nhà' : 'VD: Lương'} value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label className="field">
          <span>Số tiền mỗi kỳ (sửa được khi ghi)</span>
          <MoneyInput className="amount-input" placeholder="0" value={amountText} onChange={setAmountText} />
          {amount > 0 && <small className="muted">{formatVnd(amount)}</small>}
        </label>
        <label className="field">
          <span>Tài khoản</span>
          <select value={accountId} onChange={(e) => { setAccountId(e.target.value); setCat(null); }}>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>{a.type === 'cash' ? '💵' : '🏦'} {a.name}{a.hidden ? ' (đã ẩn)' : ''}</option>
            ))}
          </select>
        </label>
        <CategoryPicker
          list={list.filter((c) => c.kind !== 'transfer' || (c.id !== INTERNAL_CATEGORY && transferAllowed(c.id, direction === 'out' ? -1 : 1, source)))}
          value={cat}
          onChange={setCat}
          keep={item?.categoryId}
          kinds={direction === 'out' ? ['expense', 'transfer'] : ['income', 'transfer']}
        />
        {isLoan && <PersonField value={person} onChange={setPerson} />}
        <div className="field-row">
          <label className="field">
            <span>Ngày trong tháng</span>
            <input inputMode="numeric" placeholder="1–31" value={dayText} onChange={(e) => setDayText(e.target.value.replace(/\D/g, ''))} />
          </label>
          <label className="field">
            <span>Bắt đầu từ tháng</span>
            <input type="month" value={start} onChange={(e) => setStartMonth(e.target.value)} />
          </label>
        </div>
        <label className="field">
          <span>Lặp lại</span>
          <select value={interval} onChange={(e) => setEvery(Number(e.target.value))}>
            {Array.from({ length: 12 }, (_, i) => i + 1).map((n) => (
              <option key={n} value={n}>{n === 1 ? 'Hằng tháng' : `Mỗi ${n} tháng`}</option>
            ))}
          </select>
        </label>
        <small className="muted">Kỳ đầu là tháng bắt đầu, sau đó lặp theo chu kỳ. Đến ngày này, trang Tổng quan nhắc bạn bấm Ghi; app không tự ghi. Tháng ít ngày hơn thì nhắc ngày cuối tháng.</small>
        {error && <small className="neg">{error}</small>}
        {item && (
          <div className="cat-editor-actions">
            <button type="button" className="link" onClick={() => run(() => setRecurringActive(db, item.id, !item.active, today))}>
              {item.active ? '⏸️ Tạm dừng' : '▶️ Chạy lại (nhắc từ hôm nay)'}
            </button>
            {!confirmDelete ? (
              <button type="button" className="link danger-text" onClick={() => setConfirmDelete(true)}>🗑️ Xoá khoản</button>
            ) : (
              <button type="button" className="danger small" onClick={() => run(() => deleteRecurring(db, item.id))}>
                Xoá “{item.name}” (giao dịch đã ghi vẫn giữ)
              </button>
            )}
          </div>
        )}
      </form>
    </div>
  );
}
