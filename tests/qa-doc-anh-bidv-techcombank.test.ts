// QA: doc-anh-bidv-techcombank. Only the gaps of qa/testcases/doc-anh-bidv-techcombank.md
// (TC-002 wrong number, 005, 006 extras, 012 upgrade + 7/8 days, 017, 018). Others are covered by bankParsers.test.ts.
import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { describe, it, expect, beforeEach } from 'vitest';
import fs from 'node:fs';
import { MoneyDB } from '../src/core/db';
import { parseBidvText } from '../src/core/bidvParser';
import { parseTcbText } from '../src/core/tcbParser';
import { parseVcbText, dedupeKey } from '../src/core/vcbParser';
import { applyDate } from '../src/core/dateResolve';
import { importParsed } from '../src/core/importer';
import { createAccount } from '../src/core/accounts';
import { addManual } from '../src/core/manual';
import { createBackup, parseBackup, restoreBackup } from '../src/core/backup';
import { importAs } from './helpers';

(globalThis as any).CustomEvent ??= class<T> extends Event {
  detail: T;
  constructor(type: string, init?: CustomEventInit<T>) {
    super(type, init);
    this.detail = init?.detail as T;
  }
};

const fx = (name: string) => fs.readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8');
const NOW = new Date(2026, 11, 16, 12, 0, 0);
let db: MoneyDB;
let n = 0;
beforeEach(async () => {
  db = new MoneyDB('qa-dabt-' + n++);
  await db.open();
});
const tcb = (number?: string) => createAccount(db, { bankId: 'techcombank', name: 'TCB', initialBalance: 0, number });
const bidv = (number?: string) => createAccount(db, { bankId: 'bidv', name: 'BIDV', initialBalance: 0, number });
const H = 'Thi Bay, 12 Thg 12, 2026\n';
const item = (amt: string, bal: string | null, memo: string, acct = '19000000000001') =>
  `Tai khoan ${acct} Sao chép\nS6 tién GD: ${amt}\n${bal ? `SO du: ${bal}\n` : ''}${memo}\n`;
const card = (hdr: string, when: string, amt: string, bal: string, memo = 'MEMO', acct = '1234567890') =>
  `${hdr}\nBIDV xin thong bao tdi Quy khach\nThai gian giao dich: ${when}\nTai khoan thanh toan: ${acct}\nS6 tien GD: ${amt} VND\nSo du cuoi: ${bal} VND\nNoi dung giao dich: ${memo}\nMa giao dich: REF${Math.abs(parseInt(amt.replace(/\D/g, '')))}\n`;
const counts = async () => [await db.transactions.count(), await db.images.count()];

describe('TC-DABT-002 wrong account number / cross bank', () => {
  it('TC-DABT-002a TCB account rejects an image with a different number; nothing saved', async () => {
    const acc = await tcb('01234567890123');
    const parsed = parseTcbText(fx('tcb_ocr_1.txt').replace(/19000000000001/g, '98765432109876'), NOW).filter((x) => !x.undated);
    expect(parsed.length).toBeGreaterThan(0);
    await expect(importParsed(db, parsed, acc.id)).rejects.toThrow();
    expect(await counts()).toEqual([0, 0]);
  });
  it('TC-DABT-002b image with two different numbers is rejected', async () => {
    const acc = await tcb();
    const txt = H + item('- 5,000', '100,000', 'A 10:00', '19000000000001') + item('- 6,000', '94,000', 'B 09:00', '19000000000002');
    const parsed = parseTcbText(txt, NOW);
    expect(new Set(parsed.map((p) => p.account)).size).toBe(2);
    await expect(importParsed(db, parsed, acc.id)).rejects.toThrow();
    expect(await db.transactions.count()).toBe(0);
  });
  it('TC-DABT-002c cross bank: parsers return nothing, account without number is not given one', async () => {
    const a = await bidv();
    const t = await tcb();
    expect(parseTcbText(fx('bidv_ocr_1.txt'), NOW)).toEqual([]);
    expect(parseBidvText(fx('tcb_ocr_1.txt'))).toEqual([]);
    await importParsed(db, parseTcbText(fx('bidv_ocr_1.txt'), NOW), a.id).catch(() => {});
    await importParsed(db, parseBidvText(fx('tcb_ocr_1.txt')), t.id).catch(() => {});
    expect((await db.accounts.get(a.id))!.number).toBeUndefined();
    expect((await db.accounts.get(t.id))!.number).toBeUndefined();
    expect(await db.transactions.count()).toBe(0);
  });
  it('TC-DABT-002d a number already owned by another account is rejected', async () => {
    await tcb('19000000000001');
    const other = await tcb();
    await expect(importParsed(db, parseTcbText(H + item('- 5,000', '100,000', 'A 10:00'), NOW), other.id)).rejects.toThrow();
    expect(await db.transactions.count()).toBe(0);
  });
});

describe('TC-DABT-005 BIDV invalid cards skipped', () => {
  it('TC-DABT-005 only the 2 valid cards of 6 are returned, no throw', () => {
    const txt = [
      card('10:00:01 :', '10:00 01/07/2026', '-1,000', '9,000'),
      card('10:01:01 :', '10:01 31/13/2026', '-2,000', '7,000'),
      card('10:02:01 :', '25:10 01/07/2026', '-3,000', '4,000'),
      card('10:03:01 :', '15:61 01/07/2026', '-4,000', '0'),
      card('10:04:01 :', '10:04 01/07/2026', '', '0').replace(/S6 tien GD: {2}VND\n/, ''),
      card('10:05:01 :', '10:05 01/07/2026', '-5,000', '-5,000'),
    ].join('');
    let r: ReturnType<typeof parseBidvText> = [];
    expect(() => (r = parseBidvText(txt))).not.toThrow();
    expect(r.map((x) => x.amount)).toEqual([-1000, -5000]);
  });
});

describe('TC-DABT-006 TCB extras', () => {
  it('TC-DABT-006a item without time is skipped; item without balance still saved (balance null)', async () => {
    const acc = await tcb();
    const txt = H + item('- 5,000', '100,000', 'NO TIME HERE') + item('- 7,000', null, 'OK 10:00') + item('- 9,000', '50,000', 'FINE 09:00');
    const p = parseTcbText(txt, NOW);
    expect(p.map((x) => x.amount)).toEqual([-7000, -9000]);
    expect(p[0].balance).toBeNull();
    const r = await importParsed(db, p, acc.id);
    expect(r.added).toHaveLength(2);
  });
});

describe('TC-DABT-012 legacy DB upgrade, VCB key, 7/8 day guess window', () => {
  it('TC-DABT-012a old v4 DB with VCB rows upgrades; re-importing the VCB image adds 0 rows', async () => {
    const name = 'qa-dabt-old-' + n++;
    const old = new Dexie(name);
    old.version(4).stores({
      transactions: '++id, source, accountId, datetime, categoryId, dedupeKey, [source+datetime]',
      categories: 'id, kind, order',
      rules: '++id, &pattern, categoryId',
      budgets: 'id',
      settings: 'key',
      images: 'hash',
      accounts: 'id, type, order',
    });
    await old.open();
    const parsed = parseVcbText(fx('vcb_ocr_eng.txt'));
    const accId = 'vcb-' + parsed[0].account;
    await old.table('accounts').bulkAdd([
      { id: 'cash', name: 'Tiền mặt', type: 'cash', initialBalance: 0, order: 0 },
      { id: accId, name: 'VCB', type: 'bank', bank: 'VCB', number: parsed[0].account, initialBalance: 0, order: 1 },
    ]);
    await old.table('transactions').bulkAdd(
      parsed.map((p) => ({
        source: 'bank', accountId: accId, amount: p.amount, datetime: p.datetime, memo: p.memo, account: p.account,
        balance: p.balance, ref: p.ref, counterparty: p.counterparty, dedupeKey: dedupeKey(p), categoryId: 'chi-khac',
        createdAt: 1, updatedAt: 1,
      })),
    );
    old.close();
    const upgraded = new MoneyDB(name);
    await upgraded.open();
    expect((await upgraded.accounts.get(accId))!.bankId).toBe('vcb');
    const before = await upgraded.transactions.count();
    const r = await importParsed(upgraded, parsed, accId);
    expect(r.added).toHaveLength(0);
    expect(await upgraded.transactions.count()).toBe(before);
    // key format unchanged: account|datetime|amount
    expect(dedupeKey(parsed[0])).toBe(`${parsed[0].account}|${parsed[0].datetime}|${parsed[0].amount}`);
  });

  async function guessedAt(date: string) {
    const acc = await tcb();
    await importParsed(db, applyDate(parseTcbText(item('- 50,000', '950,000', 'A 10:00'), NOW), date), acc.id);
    const r = await importParsed(db, parseTcbText(H + item('- 50,000', '950,000', 'A 10:00'), NOW), acc.id);
    return { r, rows: await db.transactions.toArray() };
  }
  it('TC-DABT-012b guessed date 7 days off is corrected in place', async () => {
    const { r, rows } = await guessedAt('2026-12-05');
    expect(r.added).toHaveLength(0);
    expect(r.updated).toHaveLength(1);
    expect(rows).toHaveLength(1);
    expect(rows[0].datetime.startsWith('2026-12-12')).toBe(true);
    expect(rows[0].dateGuessed).toBeFalsy();
  });
  it('TC-DABT-012c guessed date 8 days off is NOT corrected: a new row is added', async () => {
    const { r, rows } = await guessedAt('2026-12-04');
    expect(r.added).toHaveLength(1);
    expect(rows).toHaveLength(2);
  });
});

describe('TC-DABT-017 manual rows and internal transfers with BIDV/TCB', () => {
  it('TC-DABT-017a BIDV: hand-entered -200,000 yesterday is merged with the image row, category kept', async () => {
    const acc = await bidv();
    const m = await addManual(db, { accountId: acc.id, amount: -200000, datetime: '2026-06-30T20:00:00', categoryId: 'giai-tri' });
    const txt = card('15:42:55 :', '15:42 01/07/2026', '-200,000', '1,000,000', 'SHOP');
    const r = await importParsed(db, parseBidvText(txt), acc.id);
    expect(r.added).toHaveLength(0);
    expect(r.updated).toHaveLength(1);
    const rows = await db.transactions.toArray();
    expect(rows).toHaveLength(1);
    expect(rows[0].id).toBe(m.id);
    expect(rows[0].categoryId).toBe('giai-tri');
    expect(rows[0].dedupeKey).toBeTruthy();
    const again = await importParsed(db, parseBidvText(txt), acc.id);
    expect(again.added).toHaveLength(0);
    expect(await db.transactions.count()).toBe(1);
  });
  it('TC-DABT-017b TCB: same merge with a dated item', async () => {
    const acc = await tcb();
    const m = await addManual(db, { accountId: acc.id, amount: -200000, datetime: '2026-12-11T20:00:00', categoryId: 'mua-sam' });
    const r = await importParsed(db, parseTcbText(H + item('- 200,000', '800,000', 'SHOP 10:00'), NOW), acc.id);
    expect(r.added).toHaveLength(0);
    const rows = await db.transactions.toArray();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ id: m.id, categoryId: 'mua-sam' });
  });
  it('TC-DABT-017c BIDV -> TCB transfer within 10 minutes is paired (both internal); re-import adds 0', async () => {
    const b = await bidv();
    const t = await tcb();
    const bTxt = card('10:00:05 :', '10:00 12/12/2026', '-300,000', '700,000', 'CK');
    const tTxt = H + item('+ 300,000', '1,300,000', 'CK NHAN 10:03');
    await importParsed(db, parseBidvText(bTxt), b.id);
    const r = await importParsed(db, parseTcbText(tTxt, NOW), t.id);
    expect(r.paired).toBe(1);
    const rows = await db.transactions.toArray();
    expect(rows.map((x) => x.categoryId)).toEqual(['chuyen-noi-bo', 'chuyen-noi-bo']);
    const a1 = await importParsed(db, parseBidvText(bTxt), b.id);
    const a2 = await importParsed(db, parseTcbText(tTxt, NOW), t.id);
    expect(a1.added.length + a2.added.length).toBe(0);
    expect(await db.transactions.count()).toBe(2);
  });
});

describe('TC-DABT-018 backup / restore', () => {
  it('TC-DABT-018 round trip keeps dateGuessed/ref/dedupeKey; then real date fixes guessed row; old backup restores', async () => {
    const b = await bidv();
    const t = await tcb();
    await importParsed(db, parseBidvText(fx('bidv_ocr_1.txt')), b.id);
    await importParsed(db, applyDate(parseTcbText(item('- 50,000', '950,000', 'A 10:00'), NOW), '2026-12-10'), t.id);
    await importAs(db, parseVcbText(fx('vcb_ocr_eng.txt')));
    const before = await db.transactions.orderBy('id').toArray();
    const backup = await createBackup(db);
    const file = JSON.stringify(backup);

    const db2 = new MoneyDB('qa-dabt-restore-' + n++);
    await db2.open();
    await restoreBackup(db2, parseBackup(file, db2.verno));
    const after = await db2.transactions.orderBy('id').toArray();
    expect(after).toEqual(before);
    expect(after.filter((x) => x.dateGuessed)).toHaveLength(1);
    expect(after.filter((x) => x.ref && x.source === 'bank').length).toBeGreaterThan(0);
    expect(after.every((x) => x.source === 'cash' || !!x.dedupeKey)).toBe(true);

    const r = await importParsed(db2, parseTcbText(H + item('- 50,000', '950,000', 'A 10:00'), NOW), t.id);
    expect(r.added).toHaveLength(0);
    expect(r.updated).toHaveLength(1);
    expect(await db2.transactions.count()).toBe(after.length);

    // pre-2b backup (v5 file without the new optional fields) restores fine
    const old = JSON.parse(file);
    for (const x of old.data.transactions) delete x.dateGuessed;
    const db3 = new MoneyDB('qa-dabt-restore-' + n++);
    await db3.open();
    await expect(restoreBackup(db3, parseBackup(JSON.stringify(old), db3.verno))).resolves.toBeUndefined();
    expect(await db3.transactions.count()).toBe(before.length);
  });
});
