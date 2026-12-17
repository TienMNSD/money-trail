export { formatVnd } from '../core/text';
import type { CategoryChange } from '../core/stats';

const WD = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];

export function dayLabel(date: string): string {
  const [y, m, d] = date.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  const today = new Date();
  const yest = new Date();
  yest.setDate(today.getDate() - 1);
  const same = (a: Date, b: Date) => a.toDateString() === b.toDateString();
  if (same(dt, today)) return 'Hôm nay';
  if (same(dt, yest)) return 'Hôm qua';
  return `${WD[dt.getDay()]}, ${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}/${y}`;
}

export function monthLabel(month: string): string {
  const [y, m] = month.split('-');
  return `Tháng ${Number(m)}/${y}`;
}

export function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

/**
 * Month to show after the app comes back from the background: follow a new month only if the
 * user was looking at the month that was current before (not one they picked).
 */
export function followMonth(viewing: string, prevCurrent: string, current: string): string {
  return viewing === prevCurrent ? current : viewing;
}

/** Datetime as stored (and checked by the backup): YYYY-MM-DDTHH:mm:ss, whatever extra the input gave. */
export function storedDatetime(when: string, seconds = '00'): string {
  return `${when.slice(0, 16)}:${seconds}`;
}

/** Value of an <input type="month">, or null when cleared/invalid. */
export function pickedMonth(v: string): string | null {
  const m = /^(\d{4})-(\d{2})$/.exec(v);
  if (!m || Number(m[1]) < 1 || Number(m[2]) < 1 || Number(m[2]) > 12) return null;
  return v;
}

/** Parse "50k", "1.2tr", "45,000", "45000" -> number of VND. */
export function parseMoney(input: string): number {
  const s = input.trim().toLowerCase().replace(/\s/g, '').replace(/(đ|d|vnd|vnđ)$/, '');
  const m = s.match(/^([\d.,]+)(k|n|ng|nghin|tr|trieu|m)?(\d{1,3})?$/);
  if (!m || (m[3] && (!m[2] || /[.,]/.test(m[1])))) return NaN;
  const unit = m[2];
  if (unit) {
    // "1tr5" = 1.5tr, "1tr25" = 1.25tr
    const num = Number(m[1].replace(',', '.') + (m[3] ? '.' + m[3] : ''));
    const mult = unit === 'tr' || unit === 'trieu' || unit === 'm' ? 1_000_000 : 1_000;
    return Math.round(num * mult);
  }
  return Number(m[1].replace(/[.,]/g, ''));
}

/** Short amount for chart labels: 25k, 1.2tr. */
export function compact(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(n >= 10_000_000 ? 0 : 1).replace('.0', '')}tr`;
  if (n >= 1000) return `${Math.round(n / 1000)}k`;
  return String(n);
}

/** "▲ 280k (+1400%)", "▼ 30k (−20%)", "▲ 20k (<1%)", "mới", "không đổi" vs the previous month. */
export function changeText(c: CategoryChange): string {
  if (c.pct === null) return 'mới';
  if (c.delta === 0) return 'không đổi';
  const pct = Math.abs(c.pct) < 1 ? '<1%' : `${c.delta > 0 ? '+' : '−'}${Math.abs(c.pct)}%`;
  return `${c.delta > 0 ? '▲' : '▼'} ${compact(Math.abs(c.delta))} (${pct})`;
}
