import type { Category, Transaction } from '../core/types';
import { formatVnd, monthLabel, pickedMonth, shiftMonth } from './format';

export function MonthPicker({ month, setMonth }: { month: string; setMonth: (m: string) => void }) {
  return (
    <div className="month-picker">
      <button aria-label="Tháng trước" onClick={() => setMonth(shiftMonth(month, -1))}>‹</button>
      <label className="month-label">
        <span>{monthLabel(month)}</span>
        <input
          type="month"
          aria-label="Chọn tháng"
          value={month}
          onChange={(e) => {
            const m = pickedMonth(e.target.value);
            if (m) setMonth(m);
          }}
        />
      </label>
      <button aria-label="Tháng sau" onClick={() => setMonth(shiftMonth(month, 1))}>›</button>
    </div>
  );
}

export function TxRow({
  t,
  cat,
  onClick,
  warn,
  accountName,
}: {
  t: Transaction;
  cat?: Category;
  onClick?: () => void;
  warn?: boolean;
  accountName?: string;
}) {
  const title = t.note || t.person || t.counterparty || t.memo || cat?.name || 'Giao dịch';
  return (
    <button className="tx-row" onClick={onClick}>
      <span className="tx-icon" style={{ background: (cat?.color ?? '#888') + '33' }}>
        {cat?.icon ?? '❔'}
      </span>
      <span className="tx-main">
        <span className="tx-title">{title}</span>
        <span className="tx-sub">
          {t.datetime.slice(11, 16)} · {accountName ?? (t.source === 'bank' ? 'VCB' : 'Tiền mặt')} · {cat?.name ?? 'Chưa phân loại'}
          {t.partial && <em className="badge">thiếu nội dung</em>}
          {warn && <em className="badge warn">lệch số dư</em>}
        </span>
      </span>
      <span className={`tx-amount ${t.amount >= 0 ? 'pos' : 'neg'}`}>{formatVnd(t.amount, true)}</span>
    </button>
  );
}

export function ProgressBar({ ratio }: { ratio: number }) {
  const cls = ratio > 1 ? 'over' : ratio >= 0.8 ? 'near' : 'ok';
  return (
    <div className={`progress ${cls}`} role="progressbar" aria-valuenow={Math.round(ratio * 100)}>
      <div style={{ width: `${Math.min(100, ratio * 100)}%` }} />
    </div>
  );
}
