import { useState } from 'react';
import type { NavProps } from '../App';
import { useAccounts, useAllTransactions, useCategories } from '../ui/hooks';
import { byCategory, compareWithPrevMonth, dailyExpense, totals } from '../core/stats';
import { MonthPicker } from '../ui/components';
import { changeText, compact, formatVnd, monthLabel, shiftMonth, axisLabels, niceTicks } from '../ui/format';

/** 'all' or an account id. */
type SrcFilter = string;

export function Reports({ month, setMonth }: NavProps) {
  const all = useAllTransactions();
  const { map } = useCategories();
  const accounts = useAccounts();
  const [src, setSrc] = useState<SrcFilter>('all');
  const [side, setSide] = useState<'expense' | 'income'>('expense');
  const [hover, setHover] = useState<number | null>(null);
  const [table, setTable] = useState(false);
  if (!all) return <div className="loading">Đang tải…</div>;

  const scoped = src === 'all' ? all : all.filter((t) => t.accountId === src);
  const monthTxs = scoped.filter((t) => t.datetime.startsWith(month));
  const cats = byCategory(monthTxs, map, side);
  const catTotal = cats.reduce((s, [, v]) => s + v, 0);
  const maxCat = cats[0]?.[1] ?? 1;
  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const cmp = compareWithPrevMonth(scoped, map, side, month, today);
  const prevMo = Number(cmp.prevMonth.slice(5));
  const vsLabel = cmp.period.partial ? `cùng kỳ 1–${cmp.period.to}/${prevMo}` : `tháng ${prevMo}/${cmp.prevMonth.slice(0, 4)}`;

  const months = Array.from({ length: 6 }, (_, i) => shiftMonth(month, i - 5));
  const series = months.map((m) => ({ m, ...totals(scoped.filter((t) => t.datetime.startsWith(m)), map) }));
  // Value axis: round ticks from 0 to just above the highest bar; bars scale to the top tick.
  const ticks = niceTicks(Math.max(0, ...series.flatMap((s) => [s.income, s.expense])));
  const maxV = Math.max(1, ticks[ticks.length - 1]);
  const tickLabels = axisLabels(ticks);

  // Daily spending this month
  const daily = dailyExpense(monthTxs, map, month);
  const mo = Number(month.slice(5));
  const maxDay = Math.max(1, ...daily);
  const dayTicks = niceTicks(Math.max(0, ...daily));
  const dayTop = Math.max(1, dayTicks[dayTicks.length - 1]);
  const dayLabels = axisLabels(dayTicks);
  const spentDays = daily.filter((d) => d > 0).length;

  // Chart geometry
  const W = 340, H = 170, padL = 34, padB = 22, padT = 18;
  const groupW = (W - padL) / months.length;
  const barW = Math.min(18, groupW / 3);
  const yOf = (v: number) => padT + (H - padT - padB) * (1 - v / maxV);

  return (
    <>
      <header className="page-head">
        <h1>Báo cáo</h1>
        <MonthPicker month={month} setMonth={setMonth} />
      </header>
      <div className="chips">
        {(
          [
            ['all', 'Tất cả tài khoản'],
            ...accounts.list.filter((a) => !a.hidden || a.id === src).map((a) => [a.id, `${a.type === 'cash' ? '💵' : '🏦'} ${a.name}`]),
          ] as [SrcFilter, string][]
        ).map(([k, l]) => (
          <button key={k} className={`chip ${src === k ? 'active' : ''}`} onClick={() => setSrc(k)}>
            {l}
          </button>
        ))}
      </div>

      <section className="card viz-root">
        <div className="card-title-row">
          <h2>Thu và chi 6 tháng gần nhất</h2>
          <button className="link small" onClick={() => setTable(!table)}>{table ? 'Biểu đồ' : 'Bảng'}</button>
        </div>
        <div className="legend">
          <span><i style={{ background: 'var(--series-1)' }} />Thu</span>
          <span><i style={{ background: 'var(--series-2)' }} />Chi</span>
        </div>
        {table ? (
          <table className="data-table">
            <thead><tr><th>Tháng</th><th>Thu</th><th>Chi</th><th>Chênh lệch</th></tr></thead>
            <tbody>
              {series.map((s) => (
                <tr key={s.m}><td>{s.m.slice(5)}/{s.m.slice(2, 4)}</td><td>{formatVnd(s.income)}</td><td>{formatVnd(s.expense)}</td><td>{formatVnd(s.net)}</td></tr>
              ))}
            </tbody>
          </table>
        ) : (
          <div className="chart-wrap">
            <svg viewBox={`0 0 ${W} ${H}`} className="chart" onMouseLeave={() => setHover(null)}>
              {ticks.map((t, i) => (
                <g key={t}>
                  {t > 0 && <line x1={padL} x2={W} y1={yOf(t)} y2={yOf(t)} className="grid" />}
                  <text x={padL - 5} y={yOf(t) + 4} textAnchor="end" className="tick">{tickLabels[i]}</text>
                </g>
              ))}
              <line x1={padL} x2={W} y1={H - padB} y2={H - padB} className="axis" />
              {series.map((s, i) => {
                const cx = padL + groupW * i + groupW / 2;
                const active = hover === i;
                return (
                  <g key={s.m} onClick={() => setHover(active ? null : i)} onMouseEnter={() => setHover(i)}>
                    <rect x={cx - groupW / 2} y={0} width={groupW} height={H} fill="transparent" />
                    {active && <rect x={cx - groupW / 2 + 2} y={padT - 4} width={groupW - 4} height={H - padT - padB + 4} className="hover-band" />}
                    <path d={barPath(cx - barW - 1, yOf(Math.max(0, s.income)), barW, H - padB)} fill="var(--series-1)" />
                    <path d={barPath(cx + 1, yOf(Math.max(0, s.expense)), barW, H - padB)} fill="var(--series-2)" />
                    <text x={cx} y={H - 6} textAnchor="middle" className={`tick ${s.m === month ? 'strong' : ''}`}>
                      {s.m.slice(5)}/{s.m.slice(2, 4)}
                    </text>
                  </g>
                );
              })}
            </svg>
            {hover != null && (
              <div className="tooltip" style={{ left: `${((padL + groupW * hover + groupW / 2) / W) * 100}%` }}>
                <b>{monthLabel(series[hover].m)}</b>
                <span><i style={{ background: 'var(--series-1)' }} />Thu {formatVnd(series[hover].income)}</span>
                <span><i style={{ background: 'var(--series-2)' }} />Chi {formatVnd(series[hover].expense)}</span>
                <span>Còn {formatVnd(series[hover].net)}</span>
              </div>
            )}
          </div>
        )}
      </section>

      <section className="card">
        <div className="card-title-row">
          <h2>{side === 'expense' ? 'Chi' : 'Thu'} theo danh mục · {formatVnd(catTotal)}</h2>
          <div className="segmented small">
            <button className={side === 'expense' ? 'active' : ''} onClick={() => setSide('expense')}>Chi</button>
            <button className={side === 'income' ? 'active' : ''} onClick={() => setSide('income')}>Thu</button>
          </div>
        </div>
        {cats.length > 0 && month <= today.slice(0, 7) && <p className="muted small">So với {vsLabel}</p>}
        {cats.length === 0 && <p className="muted">Chưa có dữ liệu tháng này.</p>}
        {cats.map(([id, v]) => {
          const c = map.get(id);
          return (
            <div key={id} className="hbar-row" title={`${c?.name}: ${formatVnd(v)}`}>
              <div className="hbar-label">
                <span>{c?.icon ?? '❔'} {c?.name ?? 'Chưa phân loại'}</span>
                <span>{formatVnd(v)} <small className="muted">{Math.round((v / catTotal) * 100)}%</small></span>
              </div>
              <div className="hbar"><div style={{ width: `${(v / maxCat) * 100}%` }} /></div>
              {cmp.byCategory.has(id) && <small className="change-note">{changeText(cmp.byCategory.get(id)!)}</small>}
            </div>
          );
        })}
        {cmp.dropped.length > 0 && (
          <p className="muted small">
            {side === 'expense' ? 'Có chi' : 'Có thu'} {vsLabel}, tháng này chưa có:{' '}
            {cmp.dropped.map(([id, v]) => `${map.get(id)?.icon ?? '❔'} ${map.get(id)?.name ?? 'Chưa phân loại'} (${compact(v)})`).join(', ')}
          </p>
        )}
      </section>

      <section className="card">
        <h2>Chi theo ngày</h2>
        <p className="muted small">
          Trung bình {formatVnd(Math.round(daily.reduce((a, b) => a + b, 0) / Math.max(1, spentDays)))} / ngày có chi
          · cao nhất {formatVnd(maxDay === 1 ? 0 : maxDay)}
        </p>
        <div className="daily-chart">
          <div className="daily-axis" aria-hidden="true">
            {dayTicks.map((t, i) => (
              <small key={t} style={{ bottom: `${(t / dayTop) * 100}%` }}>{dayLabels[i]}</small>
            ))}
          </div>
          <div className="daily">
            {dayTicks.slice(1).map((t) => (
              <i key={t} className="gridline" style={{ bottom: `${(t / dayTop) * 100}%` }} />
            ))}
            {daily.map((v, i) => (
              <div key={i} className="daily-col" title={`${i + 1}/${mo}: ${formatVnd(v)}`}>
                <div style={{ height: `${(Math.max(0, v) / dayTop) * 100}%` }} />
                {(i === 0 || (i + 1) % 5 === 0) && <small>{i + 1}</small>}
              </div>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}

/** Bar with 4px rounded top, square at the baseline. */
function barPath(x: number, y: number, w: number, base: number): string {
  const h = base - y;
  if (h <= 0.5) return '';
  const r = Math.min(4, w / 2, h);
  return `M${x},${base}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${base}Z`;
}
