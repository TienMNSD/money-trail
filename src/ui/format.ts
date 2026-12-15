export { formatVnd } from '../core/text';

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

/** Parse "50k", "1.2tr", "45,000", "45000" -> number of VND. */
export function parseMoney(input: string): number {
  const s = input.trim().toLowerCase().replace(/\s/g, '');
  const m = s.match(/^([\d.,]+)(k|n|ng|nghin|tr|trieu|m)?$/);
  if (!m) return NaN;
  const unit = m[2];
  if (unit) {
    const num = Number(m[1].replace(',', '.'));
    const mult = unit === 'tr' || unit === 'trieu' || unit === 'm' ? 1_000_000 : 1_000;
    return Math.round(num * mult);
  }
  return Number(m[1].replace(/[.,]/g, ''));
}
