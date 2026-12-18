// Value axis for the Reports charts: always 4 equal intervals from 0, the smallest step of
// 1 / 2 / 2.5 / 5 × 10^n whose top tick still covers the highest bar; one unit per axis.
import { describe, it, expect } from 'vitest';
import { axisLabels, niceTicks } from '../src/ui/format';

describe('niceTicks: 4 intervals that cover the highest bar', () => {
  it('the owner\'s examples', () => {
    expect(niceTicks(850_000)).toEqual([0, 250_000, 500_000, 750_000, 1_000_000]);
    expect(niceTicks(350_000_000)).toEqual([0, 100_000_000, 200_000_000, 300_000_000, 400_000_000]);
    expect(niceTicks(34_000_000)).toEqual([0, 10_000_000, 20_000_000, 30_000_000, 40_000_000]);
  });
  it('other maxima', () => {
    expect(niceTicks(7_300_000)).toEqual([0, 2_000_000, 4_000_000, 6_000_000, 8_000_000]);
    expect(niceTicks(9_000_000)).toEqual([0, 2_500_000, 5_000_000, 7_500_000, 10_000_000]);
    expect(niceTicks(40_000_000)).toEqual([0, 10_000_000, 20_000_000, 30_000_000, 40_000_000]);
    expect(niceTicks(120_000)).toEqual([0, 50_000, 100_000, 150_000, 200_000]);
  });
  it('always 5 ticks (4 intervals), top ≥ max', () => {
    for (const max of [1, 999, 1_234_567, 46_450_000, 2_000_000_000]) {
      const t = niceTicks(max);
      expect(t).toHaveLength(5);
      expect(t[4]).toBeGreaterThanOrEqual(max);
    }
  });
  it('no data → just the baseline', () => {
    expect(niceTicks(0)).toEqual([0]);
  });
});

describe('axisLabels: one unit for the whole axis', () => {
  it('k when the step is under a million, tr otherwise', () => {
    expect(axisLabels(niceTicks(850_000))).toEqual(['0', '250k', '500k', '750k', '1000k']);
    expect(axisLabels(niceTicks(350_000_000))).toEqual(['0', '100tr', '200tr', '300tr', '400tr']);
    expect(axisLabels(niceTicks(9_000_000))).toEqual(['0', '2,5tr', '5tr', '7,5tr', '10tr']);
    expect(axisLabels(niceTicks(999))).toEqual(['0', '250', '500', '750', '1000']);
  });
});
