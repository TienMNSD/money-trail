import type { NavProps } from '../App';
import { useAllTransactions, useBudgets, useCashInitial, useCategories } from '../ui/hooks';
import { bankBalance, bankGaps, budgetStatus, cashBalance, totals } from '../core/stats';
import { MonthPicker, ProgressBar, TxRow } from '../ui/components';
import { formatVnd, dayLabel } from '../ui/format';

export function Home({ month, setMonth, onEdit, goTo }: NavProps) {
  const all = useAllTransactions();
  const { map } = useCategories();
  const cashInit = useCashInitial();
  const budgets = useBudgets();
  if (!all) return <div className="loading">Đang tải…</div>;

  const monthTxs = all.filter((t) => t.datetime.startsWith(month));
  const tot = totals(monthTxs, map);
  const bank = bankBalance(all);
  const cash = cashBalance(all, cashInit);
  const gaps = bankGaps(all);
  const bs = budgetStatus(monthTxs, budgets, map);
  const recent = all.slice(0, 6);
  const needReview = all.filter((t) => (t.partial && !t.memo) || gaps.has(t.id!)).length;

  return (
    <>
      <header className="page-head">
        <h1>Tiền đi đâu?</h1>
        <MonthPicker month={month} setMonth={setMonth} />
      </header>

      <section className="wallets">
        <div className="wallet">
          <small>🏦 Vietcombank</small>
          <b>{bank ? formatVnd(bank.balance) : '—'}</b>
          <small className="muted">{bank ? `theo GD lúc ${bank.at.slice(11, 16)} ${dayLabel(bank.at.slice(0, 10))}` : 'Chưa có dữ liệu'}</small>
        </div>
        <div className="wallet">
          <small>💵 Tiền mặt</small>
          <b>{formatVnd(cash)}</b>
          <small className="muted">ước tính</small>
        </div>
      </section>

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
                  <span className={b.ratio >= 1 ? 'neg' : 'muted'}>
                    {formatVnd(b.spent)} / {formatVnd(b.limit)}
                  </span>
                </div>
                <ProgressBar ratio={b.ratio} />
                {b.ratio >= 1 && <small className="neg">Vượt {formatVnd(b.spent - b.limit)}</small>}
              </div>
            );
          })}
        </section>
      )}

      <section className="card">
        <h2>Gần đây</h2>
        {recent.length === 0 && (
          <p className="muted">Bấm nút + để thêm ảnh chụp Vietcombank hoặc nhập tiền mặt.</p>
        )}
        {recent.map((t) => (
          <TxRow key={t.id} t={t} cat={map.get(t.categoryId ?? '')} warn={gaps.has(t.id!)} onClick={() => onEdit(t)} />
        ))}
      </section>
    </>
  );
}
