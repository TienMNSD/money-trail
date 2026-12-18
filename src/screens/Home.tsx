import type { NavProps } from '../App';
import { useAccounts, useAllTransactions, useBudgets, useCategories } from '../ui/hooks';
import { accountBalances, bankGaps, budgetStatus, loanBalances, totals } from '../core/stats';
import { MonthPicker, ProgressBar, TxRow } from '../ui/components';
import { formatVnd, dayLabel } from '../ui/format';
import { useLiveQuery } from 'dexie-react-hooks';
import { getSetting, setSetting } from '../core/db';
import { parsePurposes } from '../core/accounts';
import { BACKUP_SNOOZE_DAYS, backupReminder, oldestCreatedAt } from '../core/reminder';
import { useEffect, useState } from 'react';
import { BackupControls } from './BackupControls';
import { RecurringCards } from './RecurringCards';
import { readableBankNames } from '../core/banks';

export function Home({ month, setMonth, onEdit, goTo, onAddAccount, onEditAccount }: NavProps) {
  const all = useAllTransactions();
  const { map } = useCategories();
  const accounts = useAccounts();
  const budgets = useBudgets();
  // "✅ Đã sao lưu" after exporting from the reminder card (the card itself disappears at once).
  const [flash, setFlash] = useState(0); // >0: show; bumped on each export so the 4s restart
  useEffect(() => {
    if (!flash) return;
    const t = setTimeout(() => setFlash(0), 4000);
    return () => clearTimeout(t);
  }, [flash]);
  const backup = useLiveQuery(async () => ({
    lastBackupAt: await getSetting<number | null>('lastBackupAt', null),
    snoozeUntil: await getSetting<number | null>('backupSnoozeUntil', null),
  }));
  if (!all) return <div className="loading">Đang tải…</div>;

  const monthTxs = all.filter((t) => t.datetime.startsWith(month));
  const tot = totals(monthTxs, map);
  const balances = accountBalances(all, accounts.list.filter((a) => !a.hidden));
  const onlyCash = !accounts.list.some((a) => a.type === 'bank');
  const grand = balances.reduce((s, b) => s + b.balance, 0);
  const gaps = bankGaps(all);
  const bs = budgetStatus(monthTxs, budgets, map);
  const recent = all.slice(0, 6);
  const loans = loanBalances(all);
  const firstDataAt = oldestCreatedAt(all, Date.now());
  const remind = backup ? backupReminder({ now: Date.now(), firstDataAt, ...backup }) : null;
  const needReview = all.filter((t) => (t.partial && !t.memo) || gaps.has(t.id!)).length;

  return (
    <>
      <header className="page-head">
        <h1>Money Trail</h1>
        <MonthPicker month={month} setMonth={setMonth} />
      </header>

      <section className="wallets">
        {balances.map(({ account, balance, at }) => (
          <div key={account.id} className={`wallet ${account.type}`}>
            <button className="wallet-edit" aria-label={`Sửa tài khoản ${account.name}`} onClick={() => onEditAccount(account)}>
              ✏️
            </button>
            <small className="wallet-name">{account.type === 'cash' ? '💵' : '🏦'} {account.name}</small>
            {account.purpose && <small className="wallet-purpose">{parsePurposes(account.purpose).join(', ')}</small>}
            <b>{formatVnd(balance)}</b>
            <small className="muted">
              {at ? `theo ảnh lúc ${at.slice(11, 16)} ${dayLabel(at.slice(0, 10))}` : 'ước tính'}
            </small>
          </div>
        ))}
        {!onlyCash && (
          <button className="wallet wallet-add" onClick={onAddAccount}>
            <span aria-hidden="true">＋</span>
            <small>Thêm tài khoản</small>
          </button>
        )}
      </section>
      {onlyCash && (
        <button className="card add-account-cta" onClick={onAddAccount}>
          <b>🏦 Thêm tài khoản ngân hàng / ví của bạn</b>
          <small className="muted">Mỗi tài khoản: ngân hàng, số dư hiện tại, mục đích. Nhập được bằng ảnh chụp: {readableBankNames()}.</small>
        </button>
      )}
      {balances.length > 2 && (
        <div className="grand-total">
          <span className="muted">Tổng tất cả tài khoản</span>
          <b>{formatVnd(grand)}</b>
        </div>
      )}

      <section className="card summary">
        <div>
          <small>Thu</small>
          <b className="pos">{formatVnd(tot.income)}</b>
        </div>
        <div>
          <small>Chi</small>
          <b className="neg">{formatVnd(tot.expense)}</b>
        </div>
        <div>
          <small>Còn lại</small>
          <b>{formatVnd(tot.net)}</b>
        </div>
      </section>

      <RecurringCards />

      {flash > 0 && (
        <div className="card flash" role="status">
          ✅ Đã sao lưu
        </div>
      )}

      {remind && (
        <section className="card notice backup-reminder">
          <b>💾 {remind.never ? `Bạn chưa sao lưu lần nào (${remind.days} ngày)` : `Đã ${remind.days} ngày chưa sao lưu`}</b>
          <p className="small">Dữ liệu chỉ nằm trên điện thoại này. Xuất file và lưu vào iCloud Drive để không mất khi đổi máy hay xoá app.</p>
          <BackupControls exportOnly onExported={() => setFlash((n) => n + 1)} />
          <button
            className="link small"
            onClick={() => setSetting('backupSnoozeUntil', Date.now() + BACKUP_SNOOZE_DAYS * 24 * 60 * 60 * 1000)}
          >
            Để sau
          </button>
        </section>
      )}

      {needReview > 0 && (
        <button className="card notice" onClick={() => goTo('list')}>
          ⚠️ {needReview} giao dịch cần kiểm tra (thiếu nội dung hoặc lệch số dư — có thể thiếu ảnh chụp).
        </button>
      )}

      {bs.length > 0 && (
        <section className="card">
          <h2>Ngân sách {month.slice(5)}/{month.slice(0, 4)}</h2>
          {bs.map((b) => {
            const c = map.get(b.id);
            return (
              <div key={b.id} className="budget-row">
                <div className="budget-label">
                  <span>{b.id === 'total' ? 'Tổng chi' : `${c?.icon ?? ''} ${c?.name ?? b.id}`}</span>
                  <span className={b.over ? 'neg' : 'muted'}>
                    {formatVnd(b.spent)} / {formatVnd(b.limit)}
                  </span>
                </div>
                <ProgressBar ratio={b.ratio} />
                {b.over && <small className="neg">Vượt {formatVnd(b.spent - b.limit)}</small>}
                {!b.over && b.spent === b.limit && <small className="muted">Đã dùng hết</small>}
              </div>
            );
          })}
        </section>
      )}

      {loans.length > 0 && (
        <section className="card">
          <h2>📒 Sổ nợ</h2>
          {loans.map((l) => (
            <div key={l.person} className="loan-row">
              <span>{l.person || 'Chưa ghi tên'}</span>
              <span className={l.balance > 0 ? 'pos' : 'neg'}>
                {l.balance > 0 ? `nợ bạn ${formatVnd(l.balance)}` : `bạn nợ ${formatVnd(-l.balance)}`}
              </span>
            </div>
          ))}
        </section>
      )}

      <section className="card">
        <h2>Gần đây</h2>
        {recent.length === 0 && (
          <p className="muted">Bấm nút + để thêm ảnh chụp ngân hàng hoặc nhập tay.</p>
        )}
        {recent.map((t) => (
          <TxRow key={t.id} t={t} cat={map.get(t.categoryId ?? '')} accountName={accounts.map.get(t.accountId ?? '')?.name} warn={gaps.has(t.id!)} onClick={() => onEdit(t)} />
        ))}
      </section>
    </>
  );
}
