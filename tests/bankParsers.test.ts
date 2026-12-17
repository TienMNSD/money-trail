// Phase 2b: BIDV + Techcombank screenshot readers, date inference for undated Techcombank items,
// minute-precision dedupe. Fixtures are anonymised real OCR output (amounts/balances changed,
// balance chains kept consistent).
import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach } from 'vitest';
import fs from 'node:fs';
import { MoneyDB } from '../src/core/db';
import { parseBidvText } from '../src/core/bidvParser';
import { parseTcbText } from '../src/core/tcbParser';
import { dedupeKey, rekey, chainBreaks } from '../src/core/vcbParser';
import { resolveUndated } from '../src/core/dateResolve';
import { importParsed } from '../src/core/importer';
import { createAccount } from '../src/core/accounts';
import { canReadScreenshots } from '../src/core/banks';

(globalThis as any).CustomEvent ??= class<T> extends Event {
  detail: T;
  constructor(type: string, init?: CustomEventInit<T>) {
    super(type, init);
    this.detail = init?.detail as T;
  }
};

const fx = (name: string) => fs.readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8');
const NOW = new Date(2026, 11, 16, 12, 0, 0); // local time

let db: MoneyDB;
let n = 0;
beforeEach(async () => {
  db = new MoneyDB('banks-' + n++);
  await db.open();
});

describe('banks registry', () => {
  it('BIDV and Techcombank can now read screenshots', () => {
    expect(canReadScreenshots('bidv')).toBe(true);
    expect(canReadScreenshots('techcombank')).toBe(true);
  });
});

describe('BIDV parser', () => {
  it('reads every card: account, signed amount, date+time (seconds from the card header), balance, ref, memo', () => {
    const t = parseBidvText(fx('bidv_ocr_1.txt'));
    expect(t).toHaveLength(2);
    expect(t[0]).toMatchObject({
      account: '1234567890',
      amount: -2000000,
      datetime: '2026-07-01T15:42:55',
      balance: 70,
      ref: '1111AAAA-8AGs70xkQ',
      precision: 'second',
    });
    expect(t[0].memo).toContain('SMB-TkThe');
    expect(t[0].memo).toContain('NGUYEN VAN A');
    expect(t[1]).toMatchObject({ amount: 1999000, datetime: '2026-07-01T13:58:13', balance: 2000070, memo: '1205 CONG TY TNHH ABC THANHTOAN LUONG 6.26.' });
    expect(t.every((x) => !x.undated)).toBe(true);
  });

  it('handles OCR gluing time and date ("16:4126/06/2026") and garbled labels', () => {
    const t = parseBidvText(fx('bidv_ocr_2.txt'));
    expect(t.map((x) => [x.datetime, x.amount, x.balance])).toEqual([
      ['2026-06-26T16:41:16', -1000000, 3865],
      ['2026-06-26T16:14:12', 1000500, 1003865],
    ]);
  });

  it('balance chain of the fixtures is consistent', () => {
    const asc = [...parseBidvText(fx('bidv_ocr_1.txt'))].sort((a, b) => a.datetime.localeCompare(b.datetime));
    expect(chainBreaks(asc)).toEqual([]);
  });

  it('a card cut before its "Mã giao dịch" line is marked possibly truncated', () => {
    const cut = fx('bidv_ocr_1.txt').split('Ma giao dich: 08222Ukm')[0];
    const t = parseBidvText(cut);
    expect(t[1].maybeTruncated).toBe(true);
    expect(t[0].maybeTruncated).toBe(false);
  });

  it('without the header seconds, the time is minute precision', () => {
    const t = parseBidvText(fx('bidv_ocr_1.txt').replace('15:42:55 :', ''));
    expect(t[0]).toMatchObject({ datetime: '2026-07-01T15:42:00', precision: 'minute' });
  });
});

describe('Techcombank parser', () => {
  it('reads items; dates come from group headers; items above the first header are undated', () => {
    const t = parseTcbText(fx('tcb_ocr_1.txt'), NOW);
    expect(t).toHaveLength(6);
    const undated = t.filter((x) => x.undated);
    expect(undated.map((x) => [x.datetime.slice(11, 16), x.amount, x.balance])).toEqual([
      ['20:46', -5000, 1051636],
      ['20:25', 20000, 1056636],
      ['14:17', -42000, 1036636],
      ['14:01', -65000, 1078636],
      ['07:18', -150000, 1143636],
    ]);
    // The group sits above the "12 Thg 12" header, so it is on a later day.
    expect(undated.every((x) => x.notBefore === '2026-12-13')).toBe(true);
    const fuji = t.find((x) => !x.undated)!;
    expect(fuji).toMatchObject({ account: '19000000000001', datetime: '2026-12-12T18:10:00', amount: -561328, balance: 1293636, precision: 'minute' });
    expect(fuji.memo).toBe('THANH TOAN TAI FUJIMART. Ma tham chieu 444444');
  });

  it('skips the item cut at the top and the one cut at the bottom; a memo with a date inside keeps its own time', () => {
    const t = parseTcbText(fx('tcb_ocr_2.txt'), NOW);
    expect(t.map((x) => [x.datetime.slice(11, 16), x.amount, x.balance])).toEqual([
      ['17:56', -5000, 1854964],
      ['17:28', -29100, 1859964],
      ['15:52', -859000, 1889064],
      ['13:18', -188830, 2748064],
      ['13:16', -45000, 2936894],
      ['11:36', -50000, 2981894],
    ]);
    expect(t.every((x) => x.undated && !x.notBefore)).toBe(true);
    expect(t[3].memo).toContain('Nuoc sach Ha Noi');
  });

  it('minute-precision dedupe key includes the balance', () => {
    const [a] = parseTcbText(fx('tcb_ocr_1.txt'), NOW).filter((x) => !x.undated);
    expect(dedupeKey(a)).toBe('19000000000001|2026-12-12T18:10:00|-561328|1293636');
  });
});

describe('rekey', () => {
  it('rebuilds a key keeping extra parts (balance) and changing only what is given', () => {
    expect(rekey('1900|2026-12-12T18:10:00|-561328|1293636', { account: '1901' })).toBe('1901|2026-12-12T18:10:00|-561328|1293636');
    expect(rekey('0123|2026-12-15T12:00:00|-40000', { amount: -41000 })).toBe('0123|2026-12-15T12:00:00|-41000');
  });
});

describe('date inference for undated Techcombank items', () => {
  async function tcbAccount() {
    return createAccount(db, { bankId: 'techcombank', name: 'Techcombank', initialBalance: 0 });
  }

  it('balance chain: image 2 continues right before a known transaction (FUJIMART 12/12) -> 12/12', async () => {
    const acc = await tcbAccount();
    const img1 = parseTcbText(fx('tcb_ocr_1.txt'), NOW);
    await importParsed(db, img1.filter((x) => !x.undated), acc.id); // FUJIMART, dated 12/12
    const r = await resolveUndated(db, acc.id, parseTcbText(fx('tcb_ocr_2.txt'), NOW));
    expect(r.unresolved).toBeNull();
    expect(r.parsed.map((x) => x.datetime)).toEqual([
      '2026-12-12T17:56:00',
      '2026-12-12T17:28:00',
      '2026-12-12T15:52:00',
      '2026-12-12T13:18:00',
      '2026-12-12T13:16:00',
      '2026-12-12T11:36:00',
    ]);
    expect(r.parsed.every((x) => !x.undated)).toBe(true);
  });

  it('exact overlap: an undated item equal to a stored one (amount, balance, HH:MM) gives the date', async () => {
    const acc = await tcbAccount();
    const img2 = parseTcbText(fx('tcb_ocr_2.txt'), NOW).map((x) => ({ ...x, undated: false, datetime: `2026-12-12T${x.datetime.slice(11)}` }));
    await importParsed(db, img2, acc.id);
    const again = parseTcbText(fx('tcb_ocr_2.txt'), NOW);
    const r = await resolveUndated(db, acc.id, again);
    expect(r.unresolved).toBeNull();
    expect(r.parsed[0].datetime).toBe('2026-12-12T17:56:00');
  });

  it('nothing to anchor on -> unresolved group with a suggestion and bounds; dated items pass through', async () => {
    const acc = await tcbAccount();
    const r = await resolveUndated(db, acc.id, parseTcbText(fx('tcb_ocr_1.txt'), NOW), NOW);
    expect(r.parsed).toHaveLength(1); // FUJIMART only
    expect(r.unresolved!.items).toHaveLength(5);
    expect(r.unresolved!.min).toBe('2026-12-13');
    expect(r.unresolved!.max).toBe('2026-12-16');
    expect(r.unresolved!.suggestion).toBe('2026-12-16');
  });

  it('chain hit but the newest undated item is later in the day than the anchor -> not same day: ask', async () => {
    const acc = await tcbAccount();
    const img1 = parseTcbText(fx('tcb_ocr_1.txt'), NOW);
    await importParsed(db, img1.filter((x) => !x.undated), acc.id);
    const shifted = parseTcbText(fx('tcb_ocr_2.txt').replace('chieu 555555 17:56', 'chieu 555555 19:56'), NOW);
    const r = await resolveUndated(db, acc.id, shifted, NOW);
    expect(r.unresolved).not.toBeNull();
    expect(r.unresolved!.max).toBe('2026-12-11');
  });

  it('importParsed refuses undated items (must be resolved first)', async () => {
    const acc = await tcbAccount();
    await expect(importParsed(db, parseTcbText(fx('tcb_ocr_2.txt'), NOW), acc.id)).rejects.toThrow();
  });

  it('two identical payments in the same minute with different balances are both kept', async () => {
    const acc = await tcbAccount();
    const text =
      'Thi Bay, 12 Thg 12, 2026\n' +
      'Tai khoan 19000000000001 Sao chép\nS6 tién GD: - 5,000\nSO du: 990,000\nA chuyen tien 10:00\n' +
      'Tai khoan 19000000000001 Sao chép\nS6 tién GD: - 5,000\nSO du: 995,000\nA chuyen tien 10:00\n';
    const r = await importParsed(db, parseTcbText(text, NOW), acc.id);
    expect(r.added).toHaveLength(2);
  });
});

describe('decisions after BA (doc-anh-bidv-techcombank §Q1-Q7)', () => {
  const tcb = () => createAccount(db, { bankId: 'techcombank', name: 'Techcombank', initialBalance: 0 });

  it('Q7: each reader ignores the other bank\'s screenshot', () => {
    expect(parseBidvText(fx('tcb_ocr_1.txt'))).toEqual([]);
    expect(parseTcbText(fx('bidv_ocr_1.txt'), NOW)).toEqual([]);
  });

  it('Q1: a chain-inferred date is marked guessed; a later screenshot with the real date fixes it instead of adding a row', async () => {
    const acc = await tcb();
    await importParsed(db, parseTcbText(fx('tcb_ocr_1.txt'), NOW).filter((x) => !x.undated), acc.id);
    // Pretend the chain pointed at the wrong day: group of image 2 saved as guessed 2026-12-11.
    const { applyDate } = await import('../src/core/dateResolve');
    const guessed = applyDate(parseTcbText(fx('tcb_ocr_2.txt'), NOW), '2026-12-11');
    expect(guessed.every((x) => x.dateGuessed)).toBe(true);
    await importParsed(db, guessed, acc.id);
    expect((await db.transactions.toArray()).filter((t) => t.dateGuessed)).toHaveLength(6);
    // Same items later seen under their real header (12/12).
    const real = parseTcbText('Thi Bay, 12 Thg 12, 2026\n' + fx('tcb_ocr_2.txt'), NOW);
    expect(real.every((x) => !x.undated)).toBe(true);
    const r = await importParsed(db, real, acc.id);
    expect(r.added).toHaveLength(0);
    expect(r.updated).toHaveLength(6);
    const all = await db.transactions.toArray();
    expect(all).toHaveLength(7);
    expect(all.filter((t) => t.dateGuessed)).toHaveLength(0);
    expect(all.filter((t) => t.datetime.startsWith('2026-12-12'))).toHaveLength(7);
  });

  it('Q1: the chain resolver marks its result as guessed', async () => {
    const acc = await tcb();
    await importParsed(db, parseTcbText(fx('tcb_ocr_1.txt'), NOW).filter((x) => !x.undated), acc.id);
    const r = await resolveUndated(db, acc.id, parseTcbText(fx('tcb_ocr_2.txt'), NOW));
    expect(r.parsed.every((x) => x.dateGuessed)).toBe(true);
  });

  it('Q4: no fuzzy (time-misread) merge for Techcombank: pay / refund / pay with equal balance stays 3 rows', async () => {
    const acc = await tcb();
    const h = 'Thi Bay, 12 Thg 12, 2026\n';
    const item = (amt: string, bal: string, t: string) => `Tai khoan 19000000000001 Sao chép\nS6 tién GD: ${amt}\nSO du: ${bal}\nX ${t}\n`;
    await importParsed(db, parseTcbText(h + item('- 50,000', '950,000', '18:10') + item('+ 50,000', '1,000,000', '18:05'), NOW), acc.id);
    // Later screenshot: an earlier payment, same day, same amount and balance, time one digit apart.
    const r = await importParsed(db, parseTcbText(h + item('- 50,000', '950,000', '18:00'), NOW), acc.id);
    expect(r.added).toHaveLength(1);
  });
});

describe('review fixes (phase 2b)', () => {
  const tcb = () => createAccount(db, { bankId: 'techcombank', name: 'Techcombank', initialBalance: 0 });
  const bidv = () => createAccount(db, { bankId: 'bidv', name: 'BIDV', initialBalance: 0 });
  const H = 'Thi Bay, 12 Thg 12, 2026\n';
  const item = (amt: string, bal: string | null, memo: string) =>
    `Tai khoan 19000000000001 Sao chép\nS6 tién GD: ${amt}\n${bal ? `SO du: ${bal}\n` : ''}${memo}\n`;

  it('#1 BIDV: same card seen again with its header cut off (no seconds) is a duplicate, not a new row', async () => {
    const acc = await bidv();
    await importParsed(db, parseBidvText(fx('bidv_ocr_1.txt')), acc.id);
    const r = await importParsed(db, parseBidvText(fx('bidv_ocr_1.txt').replace('15:42:55 :', '')), acc.id);
    expect(r.added).toHaveLength(0);
    expect(await db.transactions.count()).toBe(2);
  });

  it('#1 reverse: first seen without seconds, later with seconds -> one row, upgraded to seconds', async () => {
    const acc = await bidv();
    await importParsed(db, parseBidvText(fx('bidv_ocr_1.txt').replace('15:42:55 :', '')), acc.id);
    const r = await importParsed(db, parseBidvText(fx('bidv_ocr_1.txt')), acc.id);
    expect(r.added).toHaveLength(0);
    const t = (await db.transactions.toArray()).find((x) => x.amount === -2000000)!;
    expect(t.datetime).toBe('2026-07-01T15:42:55');
  });

  it('#2 chain with several candidate anchors: no guess, ask, and do not shrink the allowed range', async () => {
    const acc = await tcb();
    // Two old deposits both ending at balance 1,000,000 (on different days).
    await importParsed(db, parseTcbText('Thu Nam, 5 Thg 3, 2026\n' + item('+ 1,000,000', '1,000,000', 'nap 08:00'), NOW), acc.id);
    await importParsed(db, parseTcbText('Thu Ba, 15 Thg 12, 2026\n' + item('+ 1,000,000', '1,000,000', 'nap 08:00'), NOW), acc.id);
    const r = await resolveUndated(db, acc.id, parseTcbText(item('- 50,000', '0', 'an 07:00'), NOW), NOW);
    expect(r.unresolved).not.toBeNull();
    expect(r.unresolved!.max).toBe('2026-12-16');
  });

  it('#2 chain ignores an anchor whose predecessor is already stored', async () => {
    const acc = await tcb();
    // X (12/12 10:00, -561,328 -> 1,293,636) already has its predecessor stored (09:00 balance 1,854,964).
    await importParsed(db, parseTcbText(H + item('- 561,328', '1,293,636', 'X 10:00') + item('- 5,000', '1,854,964', 'Y 09:00'), NOW), acc.id);
    const r = await resolveUndated(db, acc.id, parseTcbText(item('- 1', '1,854,964', 'dup? 08:00'), NOW), NOW);
    expect(r.unresolved).not.toBeNull();
  });

  it('#3 TCB item first read without balance, later with balance -> same row, balance filled', async () => {
    const acc = await tcb();
    await importParsed(db, parseTcbText(H + item('- 10,000', null, 'A 10:00'), NOW), acc.id);
    const r = await importParsed(db, parseTcbText(H + item('- 10,000', '990,000', 'A 10:00'), NOW), acc.id);
    expect(r.added).toHaveLength(0);
    const all = await db.transactions.toArray();
    expect(all).toHaveLength(1);
    expect(all[0].balance).toBe(990000);
    expect(all[0].dedupeKey).toBe('19000000000001|2026-12-12T10:00:00|-10000|990000');
  });

  it('#4 a memo line that starts like "Hôm nay" is not a date header', () => {
    const t = parseTcbText(H + item('- 30,000', '970,000', 'Hom nay an trua\nquan com 12:05') + item('- 5,000', '1,000,000', 'B 11:00'), NOW);
    expect(t.map((x) => [x.datetime, x.memo])).toEqual([
      ['2026-12-12T12:05:00', 'Hom nay an trua quan com'],
      ['2026-12-12T11:00:00', 'B'],
    ]);
  });

  it('#4 items under a relative header ("Hôm nay") get dateGuessed', () => {
    const t = parseTcbText('H6m nay\n' + item('- 30,000', '970,000', 'A 12:05'), NOW);
    expect(t[0]).toMatchObject({ datetime: '2026-12-16T12:05:00', dateGuessed: true });
  });

  it('#5 a wrapped memo whose first line ends with a time keeps the real (last) time; a time alone on its line works', () => {
    const t = parseTcbText(H + item('- 30,000', '970,000', 'CK luc 09:30\nthanh toan 10:00') + item('- 5,000', '1,000,000', 'B\n08:15'), NOW);
    expect(t.map((x) => [x.datetime.slice(11, 16), x.memo])).toEqual([
      ['10:00', 'CK luc 09:30 thanh toan'],
      ['08:15', 'B'],
    ]);
  });

  it('#6 rekey can replace the balance part', () => {
    expect(rekey('1900|2026-12-12T18:10:00|-561328|1293636', { balance: 1293637 })).toBe('1900|2026-12-12T18:10:00|-561328|1293637');
    expect(rekey('0123|2026-12-15T12:00:00|-40000', { balance: 5 })).toBe('0123|2026-12-15T12:00:00|-40000');
  });

  it('#7 a dated exact match clears dateGuessed; correction only moves a guessed row from a nearby date', async () => {
    const acc = await tcb();
    const { applyDate } = await import('../src/core/dateResolve');
    // Guessed row far away (March) must not be "corrected" by a December transaction with the same values.
    await importParsed(db, applyDate(parseTcbText(item('- 50,000', '950,000', 'A 10:00'), NOW), '2026-03-01'), acc.id);
    const r = await importParsed(db, parseTcbText(H + item('- 50,000', '950,000', 'A 10:00'), NOW), acc.id);
    expect(r.added).toHaveLength(1);
    // Same values seen dated on the guessed day itself: exact key match clears the flag.
    await importParsed(db, parseTcbText('Chu Nhat, 1 Thg 3, 2026\n' + item('- 50,000', '950,000', 'A 10:00'), NOW), acc.id);
    expect((await db.transactions.toArray()).filter((t) => t.dateGuessed)).toHaveLength(0);
  });
});
