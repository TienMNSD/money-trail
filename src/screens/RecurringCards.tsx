import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../core/db';
import { loadPending, localToday, possibleDuplicate, recordOccurrence, skipOccurrence, type Occurrence } from '../core/recurring';
import { MoneyInput } from '../ui/MoneyInput';
import { formatVnd, groupDigits, parseMoney } from '../ui/format';

/** Home: one card per due occurrence of a recurring item, "Ghi" (one tap) or "Bỏ qua". */
export function RecurringCards() {
  // Recomputed when the app comes back to the foreground (an iPhone PWA keeps its state overnight).
  const [today, setToday] = useState(localToday);
  useEffect(() => {
    const refresh = () => document.visibilityState === 'visible' && setToday(localToday());
    document.addEventListener('visibilitychange', refresh);
    return () => document.removeEventListener('visibilitychange', refresh);
  }, []);
  const pending = useLiveQuery(() => loadPending(db, today), [today], [] as Occurrence[]);
  if (!pending.length) return null;
  return (
    <section className="card recurring-due">
      <h2>📅 Khoản cố định đến hạn</h2>
      {pending.map((o) => (
        <DueRow key={`${o.item.id}|${o.month}`} o={o} />
      ))}
    </section>
  );
}

function DueRow({ o }: { o: Occurrence }) {
  const [amountText, setAmountText] = useState(groupDigits(o.item.amount));
  const [date, setDate] = useState(o.due);
  const [warnDup, setWarnDup] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const amount = parseMoney(amountText);
  const [y, m] = o.month.split('-').map(Number);
  const lastDay = new Date(y, m, 0).getDate();
  const ok = Number.isInteger(amount) && amount > 0 && date.startsWith(o.month + '-');

  async function act(f: () => Promise<unknown>) {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await f();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const record = (force: boolean) =>
    act(async () => {
      if (!force && (await possibleDuplicate(db, o.item, amount, date))) setWarnDup(true);
      else await recordOccurrence(db, o.item, o.month, { amount, date });
    });

  return (
    <div className="due-row">
      <div className="due-title">
        <b>
          {o.item.direction === 'out' ? '↗️' : '↙️'} {o.item.name}
        </b>
        <small className="muted">tháng {m}/{y}</small>
      </div>
      <div className="due-inputs">
        <MoneyInput
          aria-label="Số tiền"
          value={amountText}
          onChange={(t) => {
            setAmountText(t);
            setWarnDup(false);
          }}
        />
        <input
          aria-label="Ngày"
          type="date"
          value={date}
          min={`${o.month}-01`}
          max={`${o.month}-${String(lastDay).padStart(2, '0')}`}
          onChange={(e) => {
            setDate(e.target.value);
            setWarnDup(false);
          }}
        />
      </div>
      {amount > 0 && <small className="muted">{formatVnd(amount)}</small>}
      {warnDup ? (
        <div className="due-actions">
          <small className="warn-text">Có vẻ đã có giao dịch này (cùng tài khoản, cùng số tiền, trong 3 ngày). Vẫn ghi?</small>
          <button className="primary small" disabled={!ok || busy} onClick={() => record(true)}>
            Vẫn ghi
          </button>
          <button className="link small" onClick={() => setWarnDup(false)}>
            Huỷ
          </button>
        </div>
      ) : (
        <div className="due-actions">
          <button className="primary small" disabled={!ok || busy} onClick={() => record(false)}>
            Ghi
          </button>
          <button className="link small" disabled={busy} onClick={() => act(() => skipOccurrence(db, o.item, o.month))}>
            Bỏ qua
          </button>
        </div>
      )}
      {error && <small className="neg">{error}</small>}
    </div>
  );
}
