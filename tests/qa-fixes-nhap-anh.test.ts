// Bugs from qa/reports/nhap-anh-chong-trung-2026-12-17.md, reproduced before the fix.
import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach } from 'vitest';
import { MoneyDB } from '../src/core/db';
import { importParsed } from '../src/core/importer';
import { parseVcbText, type ParsedTx } from '../src/core/vcbParser';
import { unpairTransfer } from '../src/core/manual';

let db: MoneyDB;
let n = 0;
beforeEach(async () => {
  db = new MoneyDB('qafix1-' + n++);
  await db.open();
  await db.accounts.add({ id: 'acc-1', name: 'VCB chính', type: 'bank', bankId: 'vcb', number: '0123456789012', initialBalance: 0, order: 1 });
  await db.accounts.add({ id: 'acc-2', name: 'VCB phụ', type: 'bank', bankId: 'vcb', number: '0987654321098', initialBalance: 0, order: 2 });
});
const card = (dt: string, amount: string, bal: string) =>
  `So du TK VCB 0123456789012 ${amount} VND luc ${dt}. So du ${bal} VND. Ref MBVCB.1000${dt.slice(0, 2)}.x thanh toan`;

describe('BUG-NACT-01: impossible dates other than 31/02 are counted, not silently dropped', () => {
  it.each(['15-13-2026 10:00:00', '00-12-2026 10:00:00', '32-12-2026 10:00:00', '15-12-2026 25:00:00'])('%s', async (dt) => {
    const text = [card(dt, '-10,000', '90,000'), card('14-12-2026 09:00:00', '-10,000', '100,000')].join('\n');
    const r = await importParsed(db, parseVcbText(text), 'acc-1');
    expect(r.badDates).toBe(1);
    expect(r.added).toHaveLength(1);
  });
});

describe('BUG-NACT-02: un-pair only touches rows that are still paired', () => {
  it('a second un-pair does not overwrite a category picked since', async () => {
    const id = await db.transactions.add({
      source: 'bank', accountId: 'acc-1', amount: -1000, datetime: '2026-12-10T10:00:00', memo: '', categoryId: 'an-uong', categoryManual: true, createdAt: 0, updatedAt: 0,
    });
    await unpairTransfer(db, id);
    expect((await db.transactions.get(id))!.categoryId).toBe('an-uong');
  });
});

describe('BUG-NACT-04: a screenshot of another account names that account', () => {
  it('says which account owns the number', async () => {
    const p: ParsedTx = { account: '0987654321098', amount: -1000, datetime: '2026-12-10T10:00:00', balance: 1, ref: 'r', memo: '', counterparty: '', maybeTruncated: false };
    await expect(importParsed(db, [p], 'acc-1')).rejects.toThrow('VCB phụ');
  });
});
