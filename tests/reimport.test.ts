// Re-importing an image that was imported before (qa/ba/nhap-lai-anh.md): after the user
// deleted a transaction by mistake, the same screenshot adds back only what is missing;
// transactions still stored are dropped silently as duplicates, never counted twice.
import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach } from 'vitest';
import fs from 'node:fs';
import { MoneyDB } from '../src/core/db';
import { importParsed } from '../src/core/importer';
import { deleteTransaction } from '../src/core/manual';
import { parseVcbText, type ParsedTx } from '../src/core/vcbParser';
import { inferDirections, parseGenericText, rowsToParsed } from '../src/core/genericParser';

const vcb = fs.readFileSync(new URL('./fixtures/vcb_ocr_eng.txt', import.meta.url), 'utf8');
const sms = fs.readFileSync(new URL('./fixtures/generic_sms.txt', import.meta.url), 'utf8');
const NOW = new Date(2026, 11, 17, 9, 0);
let db: MoneyDB;
let n = 0;
beforeEach(async () => {
  db = new MoneyDB('reimport-' + n++);
  await db.open();
  await db.accounts.add({ id: 'acc-v', name: 'VCB', type: 'bank', bankId: 'vcb', number: '0123456789012', initialBalance: 0, order: 1 });
  await db.accounts.add({ id: 'acc-g', name: 'Khác', type: 'bank', bankId: 'mb', initialBalance: 0, order: 2 });
});

describe('re-import after deleting a transaction', () => {
  it('dedicated reader (seconds): only the deleted one comes back', async () => {
    const first = await importParsed(db, parseVcbText(vcb), 'acc-v');
    const before = await db.transactions.count();
    expect(first.added.length).toBe(before);
    const victim = (await db.transactions.toArray()).find((t) => t.amount === -45000)!;
    await deleteTransaction(db, victim.id!);
    const again = await importParsed(db, parseVcbText(vcb), 'acc-v');
    expect(again.added.map((t) => t.amount)).toEqual([-45000]);
    expect(again.duplicates).toBe(before - 1);
    expect(await db.transactions.count()).toBe(before);
  });
  it('re-import with nothing deleted adds nothing', async () => {
    await importParsed(db, parseVcbText(vcb), 'acc-v');
    const count = await db.transactions.count();
    const again = await importParsed(db, parseVcbText(vcb), 'acc-v');
    expect(again.added).toHaveLength(0);
    expect(await db.transactions.count()).toBe(count);
  });
  it('generic reader / pasted text (minute precision): same', async () => {
    const rows = () => inferDirections(parseGenericText(sms, NOW), []).filter((r) => r.direction && r.date);
    const parsed = () => rowsToParsed(rows(), 'acc-g', NOW);
    const first = await importParsed(db, parsed(), 'acc-g', { generic: true });
    expect(first.added.length).toBeGreaterThan(1);
    const victim = first.added[0];
    await deleteTransaction(db, victim.id!);
    const again = await importParsed(db, parsed(), 'acc-g', { generic: true });
    expect(again.added).toHaveLength(1);
    expect(again.added[0].amount).toBe(victim.amount);
    expect(await db.transactions.count()).toBe(first.added.length);
  });
});

// Review findings: a re-read image must not double count rows the plain dedupe misses.
describe('re-read image: rows already stored are dropped with a wider match', () => {
  const T = (o: Partial<import('../src/core/types').Transaction>) => ({
    source: 'bank' as const, accountId: 'acc-v', memo: '', categoryId: 'an-uong', createdAt: 0, updatedAt: 0, amount: -45000, datetime: '2026-12-14T13:07:24', ...o,
  });
  const P = (o: Partial<ParsedTx>): ParsedTx => ({
    account: '0123456789012', amount: -45000, datetime: '2026-12-14T13:07:24', balance: 492218, ref: 'MBVCB.4', memo: 'x', counterparty: '', maybeTruncated: false, ...o,
  });
  it('H2: amount corrected by hand (VCB) — same Ref', async () => {
    await db.transactions.add(T({ amount: -45000, ref: 'MBVCB.4', dedupeKey: 'k-edited', balance: 492218 }));
    const r = await importParsed(db, [P({ amount: -46000 })], 'acc-v', { reread: true });
    expect(r.added).toHaveLength(0);
    expect(r.duplicates).toBe(1);
  });
  it('H1: "Hôm nay" read on a later day — same amount and HH:MM within 7 days', async () => {
    await db.accounts.update('acc-v', { number: undefined, bankId: 'techcombank' });
    await db.transactions.add(T({ amount: -5000, datetime: '2026-12-13T20:46:00', balance: 1051636, dateGuessed: true, dedupeKey: 'old' }));
    const p = P({ account: '19000000000001', amount: -5000, datetime: '2026-12-16T20:46:00', balance: 1051636, ref: '', precision: 'minute', dateGuessed: true });
    const r = await importParsed(db, [p], 'acc-v', { reread: true });
    expect(r.added).toHaveLength(0);
  });
  it('H2: balance corrected by hand — same amount and HH:MM same day', async () => {
    await db.transactions.add(T({ amount: -5000, datetime: '2026-12-13T20:46:00', balance: 1051000, ref: '', dedupeKey: 'old' }));
    const r = await importParsed(db, [P({ amount: -5000, datetime: '2026-12-13T20:46:00', balance: 1051636, ref: '' })], 'acc-v', { reread: true });
    expect(r.added).toHaveLength(0);
  });
  it('M2: the opposite direction picked again on review is still the stored row', async () => {
    await db.transactions.add(T({ ref: '', dedupeKey: 'old' }));
    const r = await importParsed(db, [P({ amount: 45000, ref: '' })], 'acc-v', { reread: true });
    expect(r.added).toHaveLength(0);
  });
  it('same day, same amount, other time, other balance → a different transaction, added', async () => {
    await db.transactions.add(T({ ref: '', datetime: '2026-12-14T09:00:00', balance: 100000, dedupeKey: 'old' }));
    const r = await importParsed(db, [P({ ref: '' })], 'acc-v', { reread: true });
    expect(r.added).toHaveLength(1);
  });
  it('a deleted row still comes back on re-read', async () => {
    const r = await importParsed(db, [P({})], 'acc-v', { reread: true });
    expect(r.added).toHaveLength(1);
  });
  it('generic review rows already stored are found before the review screen', async () => {
    const { storedMatch } = await import('../src/core/importer');
    await db.transactions.add(T({ ref: '', accountId: 'acc-g', dedupeKey: 'old' }));
    expect(await storedMatch(db, 'acc-g', { amount: 45000, date: '2026-12-14', time: '13:07:00', balance: null })).toBe(true);
    expect(await storedMatch(db, 'acc-g', { amount: 45000, date: '2026-12-14', time: '18:00:00', balance: null })).toBe(false);
  });
});
