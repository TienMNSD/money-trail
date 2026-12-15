import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import { parseVcbText, chainBreaks, dedupeKey, extractCounterparty } from '../src/core/vcbParser';

const sample = fs.readFileSync(new URL('./fixtures/vcb_ocr_eng.txt', import.meta.url), 'utf8');

describe('parseVcbText', () => {
  const txs = parseVcbText(sample);

  it('finds all 4 transactions', () => {
    expect(txs).toHaveLength(4);
  });

  it('parses amount, sign, datetime, balance, ref, memo', () => {
    expect(txs[0]).toMatchObject({
      account: '0123456789012',
      amount: -40000,
      datetime: '2026-12-15T12:53:41',
      balance: 1332218,
      ref: 'MBVCB.10000000001',
      counterparty: 'HKD QUAN ANNGON',
      maybeTruncated: false,
    });
    expect(txs[1]).toMatchObject({
      amount: 150000,
      datetime: '2026-12-15T12:39:44',
      balance: 1372218,
      ref: 'IBVCB.202612150000000002.100',
      memo: 'Tien gui xe Thang 12 nam 2026',
    });
    expect(txs[2]).toMatchObject({ amount: 730000, balance: 1222218, memo: 'Tien an thang 12 nam 2026' });
    expect(txs[3]).toMatchObject({ amount: -45000, datetime: '2026-12-14T13:07:24', balance: 492218, maybeTruncated: true });
  });

  it('balance chain is consistent', () => {
    const asc = [...txs].sort((a, b) => a.datetime.localeCompare(b.datetime));
    expect(chainBreaks(asc)).toEqual([]);
  });

  it('detects chain break (OCR misread 730,000 as 750,000)', () => {
    const asc = [...txs].sort((a, b) => a.datetime.localeCompare(b.datetime));
    asc[1] = { ...asc[1], amount: 750000 };
    expect(chainBreaks(asc)).toEqual([1]);
  });

  it('tolerates Vietnamese-model OCR output and spaced sign', () => {
    const t = parseVcbText(
      'Hôm nay ° 12:53 v\nSố dư TKVCB 0123456789 - 40,000 VND lúc\n15-12-2026 12:53:41. Số dư 1,332,218 VND. Ref\nMBVCB.1.ABC',
    );
    expect(t).toHaveLength(1);
    expect(t[0].amount).toBe(-40000);
    expect(t[0].balance).toBe(1332218);
  });

  it('keeps a card whose balance/memo is cut off', () => {
    const t = parseVcbText('S6 du TK VCB 0123456789 -45,000 VND lic\n14-12-2026 13:07:24.');
    expect(t[0]).toMatchObject({ amount: -45000, balance: null, memo: '' });
  });

  it('skips a card cut off at the top (no amount line)', () => {
    const t = parseVcbText('15-12-2026 12:53:41. S6 du 1,332,218 VND. Ref MBVCB.1754 abc');
    expect(t).toHaveLength(0);
  });

  it('dedupe key is stable across screenshots', () => {
    const a = parseVcbText(sample);
    const b = parseVcbText(sample.split('\n').slice(10).join('\n'));
    const keysA = new Set(a.map(dedupeKey));
    expect(b.every((t) => keysA.has(dedupeKey(t)))).toBe(true);
  });
});

describe('extractCounterparty', () => {
  it('handles account-number recipient', () => {
    expect(extractCounterparty('A chuyen tien.CT tu 0123 A toi 9876543210 NGUYEN VAN B')).toBe('NGUYEN VAN B');
  });
  it('returns empty when no recipient', () => {
    expect(extractCounterparty('Tien an thang 12')).toBe('');
  });
});
