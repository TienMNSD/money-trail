import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../core/db';
import { useAccounts, useBudgets, useCategories } from '../ui/hooks';
import { formatVnd, groupDigits, parseMoney } from '../ui/format';
import type { Account, CategoryKind } from '../core/types';
import { fold } from '../core/text';
import { BackupControls } from './BackupControls';
import { CategoryEditor } from './CategoryEditor';
import { RecurringSheet } from './RecurringSheet';
import { loadPending, localToday, nextDue, type Occurrence } from '../core/recurring';
import type { Recurring } from '../core/types';
import { mergeAccounts, parsePurposes } from '../core/accounts';
import { MoneyInput } from '../ui/MoneyInput';
import { bankById } from '../core/banks';

export function Settings({ onShowGuide, onOpenAccount }: { onShowGuide: () => void; onOpenAccount: (a?: Account) => void }) {
  const accounts = useAccounts();
  const budgets = useBudgets();
  const { list, map } = useCategories();
  const rules = useLiveQuery(() => db.rules.filter((r) => r.learned).toArray(), [], []);
  const counts = useLiveQuery(async () => ({ tx: await db.transactions.count(), img: await db.images.count() }), [], { tx: 0, img: 0 });
  const [editing, setEditing] = useState<string | null>(null);
  const recurring = useLiveQuery(() => db.recurring.toArray(), [], []);
  const today = localToday();
  const pending = useLiveQuery(() => loadPending(db, today), [today], [] as Occurrence[]);
  // undefined: closed; null: new item; else the item being edited.
  const [rcOpen, setRcOpen] = useState<Recurring | null | undefined>(undefined);
  const [newCat, setNewCat] = useState({ name: '', icon: '🏷️', kind: 'expense' as CategoryKind });
  const budgetMap = new Map(budgets.map((b) => [b.id, b.limit]));

  /** Empty (or 0) removes the limit; text that cannot be read keeps the old limit. */
  async function setBudget(id: string, text: string): Promise<boolean> {
    const v = parseMoney(text);
    if (!text.trim() || v === 0) await db.budgets.delete(id);
    else if (v > 0) await db.budgets.put({ id, limit: v });
    else return false;
    return true;
  }

  async function addCategory() {
    const name = newCat.name.trim();
    if (!name) return;
    const id = fold(name).replace(/\s+/g, '-') + '-' + Date.now().toString(36);
    await db.categories.add({ id, name, icon: newCat.icon || '🏷️', kind: newCat.kind, color: '#7d8794', order: 100 + list.length });
    setNewCat({ ...newCat, name: '' });
  }

  return (
    <>
      <header className="page-head">
        <h1>Cài đặt</h1>
      </header>

      <button className="card guide-link" onClick={onShowGuide}>
        📖 Xem hướng dẫn sử dụng
      </button>

      <section className="card">
        <h2>🏦 Tài khoản</h2>
        <p className="muted small">Chạm vào tài khoản để sửa tên, số dư, mục đích, hoặc ẩn.</p>
        {accounts.list.map((a) => (
          <AccountRow
            key={a.id}
            account={a}
            onOpen={() => onOpenAccount(a)}
            others={accounts.list.filter((o) => o.type === 'bank' && o.bankId === a.bankId && o.id !== a.id)}
          />
        ))}
        <button className="primary small" onClick={() => onOpenAccount()}>
          + Thêm tài khoản
        </button>
      </section>

      <section className="card">
        <h2>📅 Khoản cố định</h2>
        <p className="muted small">Tiền nhà, điện, lương… Đến hạn, trang Tổng quan nhắc bạn bấm Ghi (app không tự ghi).</p>
        {recurring
          .slice()
          .sort((a, b) => a.day - b.day)
          .map((r) => {
            const acc = accounts.map.get(r.accountId);
            return (
              <button key={r.id} className="recurring-row" onClick={() => setRcOpen(r)}>
                <span>
                  {map.get(r.categoryId)?.icon} {r.name}
                  {!r.active && <em className="badge">tạm dừng</em>}
                  {r.active && acc?.hidden && <em className="badge">tạm ngưng vì tài khoản bị ẩn</em>}
                  <small className="muted">
                    {' '}· ngày {r.day}
                    {(r.interval ?? 1) > 1 ? ` · ${r.interval} tháng/lần` : ''} · {acc?.name}
                    {r.active &&
                      (pending.some((o) => o.item.id === r.id)
                        ? ' · có kỳ chưa ghi'
                        : ` · tới hạn ${nextDue(r, today).split('-').reverse().join('/')}`)}
                  </small>
                </span>
                <b className={r.direction === 'out' ? 'neg' : 'pos'}>
                  {r.direction === 'out' ? '−' : '+'}
                  {formatVnd(r.amount)}
                </b>
              </button>
            );
          })}
        <button className="primary small" onClick={() => setRcOpen(null)}>
          + Thêm khoản cố định
        </button>
        {rcOpen !== undefined && <RecurringSheet item={rcOpen ?? undefined} onClose={() => setRcOpen(undefined)} />}
      </section>

      <section className="card">
        <h2>🎯 Ngân sách hằng tháng</h2>
        <p className="muted small">Để trống để bỏ hạn mức. Áp dụng cho mọi tháng, tính cả VCB và tiền mặt.</p>
        <BudgetInput label="Tổng chi" value={budgetMap.get('total')} onSave={(t) => setBudget('total', t)} />
        {list
          .filter((c) => c.kind === 'expense' && (!c.hidden || budgetMap.has(c.id)))
          .map((c) => (
            <BudgetInput key={c.id} label={`${c.icon} ${c.name}`} value={budgetMap.get(c.id)} onSave={(t) => setBudget(c.id, t)} />
          ))}
      </section>

      <section className="card">
        <h2>🏷️ Danh mục</h2>
        <p className="muted small">Chạm vào danh mục để sửa tên, icon, ẩn hoặc xoá.</p>
        <div className="cat-list">
          {list.map((c) => (
            <button
              key={c.id}
              type="button"
              className={`cat-pill ${c.hidden ? 'hidden-cat' : ''} ${editing === c.id ? 'active' : ''}`}
              onClick={() => setEditing(editing === c.id ? null : c.id)}
            >
              {c.icon} {c.name}
              <small className="muted"> · {c.kind === 'expense' ? 'chi' : c.kind === 'income' ? 'thu' : 'chuyển'}</small>
              {c.hidden && <em className="badge">đã ẩn</em>}
            </button>
          ))}
        </div>
        {editing && map.get(editing) && (
          <CategoryEditor key={editing} cat={map.get(editing)!} list={list} onDone={() => setEditing(null)} />
        )}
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
        {rules.length === 0 && <p className="muted small">Khi bạn đổi danh mục một giao dịch nhập từ ảnh, app sẽ nhớ để lần sau tự phân loại.</p>}
        {rules.map((r) => (
          <div key={r.id} className="rule-row">
            <span>
              “{r.pattern}”{r.direction ? (r.direction === 'in' ? ' (tiền vào)' : ' (tiền ra)') : ''} → {map.get(r.categoryId)?.icon} {map.get(r.categoryId)?.name}
              {map.get(r.categoryId)?.hidden && <em className="badge">đã ẩn, không áp dụng</em>}
              {!r.direction && map.get(r.categoryId)?.kind === 'transfer' && <em className="badge">luật cũ, không áp dụng: hãy học lại</em>}
            </span>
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
        <BackupControls />
      </section>
    </>
  );
}

function BudgetInput({ label, value, onSave }: { label: string; value?: number; onSave: (t: string) => Promise<boolean> }) {
  const [text, setText] = useState<string | null>(null);
  const [error, setError] = useState(false);
  return (
    <label className="budget-input">
      <span>{label}</span>
      <MoneyInput
        placeholder="—"
        aria-invalid={error}
        value={text ?? (value ? groupDigits(value) : '')}
        onChange={(t) => {
          setText(t);
          setError(false);
        }}
        onBlur={async () => {
          if (text == null) return;
          const ok = await onSave(text);
          setError(!ok);
          setText(null); // show the stored limit again (unchanged when the text could not be read)
        }}
      />
      {error && <small className="neg">Không đọc được số tiền, vẫn giữ hạn mức cũ. Ví dụ: 500k, 1tr5, 2.000.000</small>}
    </label>
  );
}

function AccountRow({ account, others, onOpen }: { account: Account; others: Account[]; onOpen: () => void }) {
  const bank = bankById(account.bankId)?.short;
  return (
    <div className={`account-row ${account.hidden ? 'hidden-account' : ''}`}>
      <button className="account-open" onClick={onOpen}>
        <b>
          {account.type === 'cash' ? '💵' : '🏦'} {account.name}
          {account.hidden && <em className="badge">đã ẩn</em>}
        </b>
        <small className="muted">
          {[bank, account.number && `•••${account.number.slice(-4)}`, account.purpose && parsePurposes(account.purpose).join(', ')].filter(Boolean).join(' · ') || 'Tiền mặt'}
        </small>
      </button>
      {account.type === 'bank' && others.length > 0 && (
        <select
          aria-label="Gộp vào tài khoản khác"
          value=""
          onChange={async (e) => {
            const target = others.find((o) => o.id === e.target.value);
            if (!target) return;
            const ok = confirm(
              `Gộp “${account.name}” vào “${target.name}”?\n\n` +
                'Mọi giao dịch sẽ chuyển sang tài khoản kia, giao dịch trùng bị bỏ. ' +
                `Số dư ban đầu của “${target.name}” sẽ thành ${formatVnd(target.initialBalance + account.initialBalance)} (cộng cả hai). Không thể hoàn tác.`,
            );
            if (ok) await mergeAccounts(db, account.id, target.id);
          }}
        >
          <option value="">Gộp vào…</option>
          {others.map((o) => (
            <option key={o.id} value={o.id}>
              {o.name}
            </option>
          ))}
        </select>
      )}
    </div>
  );
}
