/** Lower-case, strip Vietnamese diacritics, collapse spaces. */
export function fold(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9#]+/g, ' ')
    .trim();
}

export function formatVnd(n: number, signed = false): string {
  const s = Math.abs(Math.round(n)).toLocaleString('vi-VN');
  if (!signed) return (n < 0 ? '-' : '') + s + ' ₫';
  return (n > 0 ? '+' : n < 0 ? '−' : '') + s + ' ₫';
}

export function monthKey(datetime: string): string {
  return datetime.slice(0, 7);
}

export function nowLocalIso(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}
