// Thousands separators while typing an amount: "1500000" shows as "1.500.000".
import { describe, it, expect } from 'vitest';
import { groupDigits, liveGroup, parseMoney } from '../src/ui/format';

describe('groupDigits', () => {
  it('groups digits by 3 with dots, keeps a leading minus', () => {
    expect(groupDigits('1500000')).toBe('1.500.000');
    expect(groupDigits('999')).toBe('999');
    expect(groupDigits('-2500000')).toBe('-2.500.000');
    expect(groupDigits('')).toBe('');
    expect(groupDigits(45000)).toBe('45.000');
  });
});

describe('liveGroup(prev, next): regroup only plain digits the app grouped itself', () => {
  it('typing digits regroups', () => {
    expect(liveGroup('', '1')).toBe('1');
    expect(liveGroup('1.500', '1.5000')).toBe('15.000');
    expect(liveGroup('15.000', '15.00')).toBe('1.500'); // backspace
    expect(liveGroup('-1.000', '-1.0000')).toBe('-10.000');
  });
  it('pasting a grouped or plain number regroups', () => {
    expect(liveGroup('', '1500000')).toBe('1.500.000');
    expect(liveGroup('', '1.500.000')).toBe('1.500.000');
  });
  it('shortcuts and the user\'s own separators are left as typed', () => {
    expect(liveGroup('50', '50k')).toBe('50k');
    expect(liveGroup('1', '1,')).toBe('1,');
    expect(liveGroup('1,', '1,5')).toBe('1,5');
    expect(liveGroup('1', '1.')).toBe('1.'); // a decimal mark being typed, e.g. 1.5tr
    expect(liveGroup('1.', '1.5')).toBe('1.5');
    expect(liveGroup('1.5', '1.5t')).toBe('1.5t');
  });
});

describe('a unit typed after digits the input grouped itself', () => {
  it('drops the input\'s own dots ("1500" shown as "1.500", then k → "1500k")', () => {
    expect(liveGroup('1.500', '1.500k', true)).toBe('1500k');
    expect(parseMoney(liveGroup('1.500', '1.500k', true))).toBe(1_500_000);
  });
  it('keeps dots the user typed', () => {
    expect(liveGroup('1.250', '1.250t', false)).toBe('1.250t');
  });
});

describe('parseSignedMoney (balances may be negative)', () => {
  it('reads a leading minus', async () => {
    const { parseSignedMoney } = await import('../src/ui/format');
    expect(parseSignedMoney('-1.500.000')).toBe(-1_500_000);
    expect(parseSignedMoney('2.000')).toBe(2000);
    expect(parseSignedMoney('-')).toBeNaN();
  });
});

describe('parseMoney with grouped digits', () => {
  it('reads the grouped text the input shows', () => {
    expect(parseMoney('1.500.000')).toBe(1_500_000);
    expect(parseMoney('-1.500')).toBeNaN(); // the sign is handled by the caller, as before
  });
  it('a dot the user typed before a unit stays a decimal mark (review: 1.250tr is 1,25 triệu)', () => {
    expect(parseMoney('1.250tr')).toBe(1_250_000);
    expect(parseMoney('1.5tr')).toBe(1_500_000);
    expect(parseMoney('1,5tr')).toBe(1_500_000);
  });
});
