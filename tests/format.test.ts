import { it, expect } from 'vitest';
import { parseMoney, shiftMonth } from '../src/ui/format';
it('parseMoney', () => {
  expect(parseMoney('50k')).toBe(50000);
  expect(parseMoney('1.5tr')).toBe(1500000);
  expect(parseMoney('45,000')).toBe(45000);
  expect(parseMoney('45.000')).toBe(45000);
  expect(parseMoney('abc')).toBeNaN();
});
it('shiftMonth', () => {
  expect(shiftMonth('2026-01', -1)).toBe('2025-12');
  expect(shiftMonth('2026-12', 1)).toBe('2027-01');
});
it('pickedMonth: accepts YYYY-MM from the month input, ignores cleared/invalid values', async () => {
  const { pickedMonth } = await import('../src/ui/format');
  expect(pickedMonth('2025-03')).toBe('2025-03');
  expect(pickedMonth('')).toBeNull(); // iOS "Xoá" clears the input
  expect(pickedMonth('2025-13')).toBeNull();
  expect(pickedMonth('2025-00')).toBeNull();
  expect(pickedMonth('0000-05')).toBeNull();
  expect(pickedMonth('abc')).toBeNull();
});
