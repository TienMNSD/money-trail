// Bug (18/12/2026): a VCB history screenshot imported into another bank's account goes through
// the generic reader, which took each card's date from the card ABOVE ("lúc dd-mm-yyyy" comes
// after the amount there). First row had no date, the rest were shifted → false chain warnings.
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import { chainWarnings, parseGenericText } from '../src/core/genericParser';

const vcb = fs.readFileSync(new URL('./fixtures/vcb_ocr_eng.txt', import.meta.url), 'utf8');
const NOW = new Date(2026, 11, 17, 9, 0);

describe('generic reader: date/time written after the amount', () => {
  it('each card gets its own "lúc dd-mm-yyyy hh:mm:ss"', () => {
    const rows = parseGenericText(vcb, NOW);
    expect(rows.map((r) => `${r.date} ${r.time}`)).toEqual([
      '2026-12-15 12:53:41',
      '2026-12-15 12:39:44',
      '2026-12-15 12:39:25',
      '2026-12-14 13:07:24',
    ]);
  });
  it('so the balance chain of the screenshot has no false warning', () => {
    expect(chainWarnings(parseGenericText(vcb, NOW))).toEqual([false, false, false, false]);
  });
});

describe('generic reader: "Hôm nay / Hôm qua" header when nothing else gives the date', () => {
  it('today / yesterday from the device date', () => {
    const text = 'Hôm nay - 12:53\nChuyển tiền -50,000 VND\nSố dư 100,000 VND\nHôm qua - 08:10\nNhận tiền +20,000 VND\nSố dư 150,000 VND';
    const rows = parseGenericText(text, NOW);
    expect(rows.map((r) => `${r.date} ${r.time}`)).toEqual(['2026-12-17 12:53:00', '2026-12-16 08:10:00']);
  });
  it('OCR spellings of the header ("H6m nay", "Hém qua") too', () => {
    const rows = parseGenericText('H6m nay - 12:53\nCK -50,000 VND\nHém qua - 08:10\nCK +20,000 VND', NOW);
    expect(rows.map((r) => r.date)).toEqual(['2026-12-17', '2026-12-16']);
  });
  it('"hôm nay" inside a memo is not a date', () => {
    const rows = parseGenericText('15/12/2026 10:00\nChuyển tiền -50,000 VND\nND: tien an hom nay', NOW);
    expect(rows[0].date).toBe('2026-12-15');
    expect(rows[0].memo).toContain('hom nay');
  });
});

describe('review screen: say what each row is missing', () => {
  it('lists the missing fields in Vietnamese', async () => {
    const { rowProblems } = await import('../src/core/genericParser');
    const base = { amount: 50000, direction: 'out' as const, date: '2026-12-15', time: null, balance: null, memo: '', accountTail: null };
    expect(rowProblems(base)).toEqual([]);
    expect(rowProblems({ ...base, date: null })).toEqual(['Chọn ngày']);
    expect(rowProblems({ ...base, direction: null, amount: 0 })).toEqual(['Chọn Vào hoặc Ra', 'Nhập số tiền']);
  });
});

// Review of the fix (18/12/2026): the date after the amount must not steal a memo/other date.
describe('review: a date after the amount is used only for the VCB "lúc" continuation', () => {
  it('a date inside the memo does not replace the real date above', () => {
    const r = parseGenericText('Vietcombank 15/12/2026 10:00\nTK 1234 -50,000 VND\nND: hoc phi thang 01/12/2026\nSD 100,000 VND', NOW)[0];
    expect(`${r.date} ${r.time}`).toBe('2026-12-15 10:00:00');
  });
  it('an effective-date line does not replace the real date above', () => {
    const r = parseGenericText('BIDV 15/12/2026 10:00\nTK 1234 GD: -50,000VND\nNgay hieu luc 20/12/2026\nSo du: 100,000VND', NOW)[0];
    expect(r.date).toBe('2026-12-15');
  });
  it('the next record\'s date is not taken when this record has no balance', () => {
    const r = parseGenericText('GD: -50,000VND\nND: an trua\n16/12/2026 10:00\nSố dư: 200,000VND\nGD: +20,000VND\nND: luong', NOW)[0];
    expect(r.date).toBeNull();
  });
  it('a VCB card without a readable balance still gets its own "lúc" date', () => {
    const r = parseGenericText('H6m nay - 12:53 v4\nS6 du TK VCB 0123456789012 -40,000 VND luc\n15-12-2026 12:53:41. Ref x', NOW)[0];
    expect(`${r.date} ${r.time}`).toBe('2026-12-15 12:53:41');
    expect(r.dateGuessed).toBeFalsy();
  });
});

describe('review: "Hôm nay/Hôm qua" dates are guesses (like the Techcombank reader)', () => {
  it('rows dated from the header carry dateGuessed, through rowsToParsed', async () => {
    const { rowsToParsed } = await import('../src/core/genericParser');
    const rows = parseGenericText('Hôm nay - 10:00\nChuyển tiền -50,000 VND\nSố dư 100,000 VND', NOW);
    expect(rows[0].dateGuessed).toBe(true);
    expect(rowsToParsed(rows, 'acc-x', NOW)[0].dateGuessed).toBe(true);
  });
  it('a later row with the real date corrects the guess instead of adding a copy', async () => {
    await import('fake-indexeddb/auto');
    const { MoneyDB } = await import('../src/core/db');
    const { importParsed } = await import('../src/core/importer');
    const { rowsToParsed } = await import('../src/core/genericParser');
    const db = new MoneyDB('generic-guess-' + Date.now());
    await db.open();
    await db.accounts.add({ id: 'acc-x', name: 'X', type: 'bank', bankId: 'mb', initialBalance: 0, order: 1 });
    // screenshot taken late on 16/12, imported on 17/12: "Hôm nay" reads as 17/12
    const guessed = parseGenericText('Hôm nay - 23:10\nChuyển tiền -50,000 VND\nSố dư 100,000 VND', NOW);
    await importParsed(db, rowsToParsed(guessed, 'acc-x', NOW), 'acc-x', { generic: true });
    // the same payment with its real date
    const real = parseGenericText('16/12/2026 23:10\nChuyển tiền -50,000 VND\nSố dư 100,000 VND', NOW);
    await importParsed(db, rowsToParsed(real, 'acc-x', NOW), 'acc-x', { generic: true });
    const all = await db.transactions.toArray();
    expect(all).toHaveLength(1);
    expect(all[0].datetime.slice(0, 10)).toBe('2026-12-16');
    expect(all[0].dateGuessed).toBeFalsy();
  });
});
