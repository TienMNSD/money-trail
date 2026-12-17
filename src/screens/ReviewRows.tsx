import { chainWarnings, type GenericRow } from '../core/genericParser';
import { formatVnd, parseMoney } from '../ui/format';

/**
 * Mandatory review of rows read by the generic reader (unknown banks, pasted text).
 * Nothing is saved until the user presses "Lưu".
 */
export function ReviewRows({
  rows,
  onChange,
  onSave,
  onCancel,
  busy,
  error,
}: {
  rows: GenericRow[];
  onChange: (rows: GenericRow[]) => void;
  onSave: () => void;
  onCancel: () => void;
  busy: boolean;
  error: string;
}) {
  const warn = chainWarnings(rows);
  const set = (i: number, patch: Partial<GenericRow>) => onChange(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const missing = rows.filter((r) => !r.direction || !r.date || !(r.amount > 0)).length;

  return (
    <div className="review">
      <p className="small">
        🔍 Kiểm tra lại {rows.length} giao dịch app đọc được. Sửa nếu sai, bỏ dòng không đúng. <b>Chưa có gì được lưu.</b>
      </p>
      {rows.map((r, i) => (
        <div key={r.id ?? i} className={`review-row ${!r.direction ? 'need' : warn[i] ? 'warn' : ''}`}>
          <div className="review-top">
            <div className="segmented small">
              <button type="button" className={r.direction === 'in' ? 'active pos' : ''} onClick={() => set(i, { direction: 'in' })}>Vào</button>
              <button type="button" className={r.direction === 'out' ? 'active neg' : ''} onClick={() => set(i, { direction: 'out' })}>Ra</button>
            </div>
            <input
              aria-label="Số tiền"
              inputMode="decimal"
              defaultValue={r.amount ? r.amount.toLocaleString('vi-VN') : ''}
              onBlur={(e) => set(i, { amount: parseMoney(e.target.value) || 0 })}
            />
            <button type="button" className="link danger-text" onClick={() => onChange(rows.filter((_, j) => j !== i))}>Bỏ</button>
          </div>
          <div className="review-mid">
            <input type="date" aria-label="Ngày" value={r.date ?? ''} onChange={(e) => set(i, { date: e.target.value || null })} />
            <input
              type="time"
              aria-label="Giờ"
              value={r.time?.slice(0, 5) ?? ''}
              onChange={(e) => set(i, { time: e.target.value ? `${e.target.value}:00` : null })}
            />
            <input
              aria-label="Số dư sau giao dịch"
              inputMode="decimal"
              placeholder="Số dư"
              defaultValue={r.balance != null ? r.balance.toLocaleString('vi-VN') : ''}
              onBlur={(e) => set(i, { balance: e.target.value.trim() ? parseMoney(e.target.value) : null })}
            />
          </div>
          <input aria-label="Nội dung" value={r.memo} placeholder="Nội dung" onChange={(e) => set(i, { memo: e.target.value })} />
          {!r.direction && <small className="warn-text">Chọn Vào hoặc Ra.</small>}
          {r.direction && warn[i] && (
            <small className="warn-text">⚠️ Số dư không nối với dòng trước: có thể đọc sai hoặc tin nhắn giả. Kiểm tra lại.</small>
          )}
          {r.amount > 0 && r.direction && (
            <small className="muted">{formatVnd(r.direction === 'in' ? r.amount : -r.amount, true)}</small>
          )}
        </div>
      ))}
      {error && <small className="neg">{error}</small>}
      <div className="backup-buttons">
        <button type="button" className="primary small" disabled={busy || !rows.length || missing > 0} onClick={onSave}>
          {missing ? `Còn ${missing} dòng cần điền` : `Lưu ${rows.length} giao dịch`}
        </button>
        <button type="button" className="secondary small" disabled={busy} onClick={onCancel}>Huỷ</button>
      </div>
    </div>
  );
}
