// QA nhap-lai-anh: TC-RIMG-001..007 (vitest). UI cases (008..010) are driven in the browser pane.
// All account numbers and amounts are fake.
import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach } from 'vitest';
import { MoneyDB } from '../src/core/db';
import { importParsed, dropStored } from '../src/core/importer';
import { parseVcbText, type ParsedTx } from '../src/core/vcbParser';
import { createAccount } from '../src/core/accounts';
import { addManual, deleteTransaction } from '../src/core/manual';
import { inferDirections, parseGenericText, rowsToParsed } from '../src/core/genericParser';
import { totals } from '../src/core/stats';

(globalThis as any).CustomEvent ??= class<T> extends Event {
  detail: T;
  constructor(type: string, init?: CustomEventInit<T>) {
    super(type, init);
    this.detail = init?.detail as T;
  }
};

const A = '0011223344';
const A2 = '5566778899';
const B = '1122334455';
let db: MoneyDB;
let n = 0;
beforeEach(async () => {
  db = new MoneyDB('qa-rimg-' + n++);
  await db.open();
});

const card = (acc: string, amt: string, dt: string, bal: string, ref: string) =>
  `S6 du TK VCB ${acc} ${amt} VND luc ${dt}. S6 du ${bal} VND. Ref ${ref}.CT DEN:123456 TEST NGUOI A chuyen tien\n`;
const vcbText = (acc = A) =>
  card(acc, '-50,000', '10-12-2026 10:15:20', '950,000', 'MBVCB.1001') +
  card(acc, '-30,000', '10-12-2026 11:20:45', '920,000', 'MBVCB.1002') +
  card(acc, '+200,000', '10-12-2026 14:05:10', '1,120,000', 'MBVCB.1003');
const rowsOf = (id: string) => db.transactions.where('accountId').equals(id).toArray();
const keyCounts = (ts: { dedupeKey?: string }[]) => {
  const m = new Map<string, number>();
  for (const t of ts) if (t.dedupeKey) m.set(t.dedupeKey, (m.get(t.dedupeKey) ?? 0) + 1);
  return [...m.values()];
};
const px = (o: Partial<ParsedTx> & { amount: number; datetime: string }): ParsedTx => ({
  account: A, balance: null, ref: '', memo: 'x', counterparty: '', maybeTruncated: false, ...o,
});

describe('TC-RIMG-001 VCB (giay): xoa 1 dong, nhap lai chi them dong do', () => {
  it('works', async () => {
    const acc = await createAccount(db, { bankId: 'vcb', name: 'VCB test', initialBalance: 1_000_000, number: A });
    const parsed = parseVcbText(vcbText());
    expect(parsed).toHaveLength(3);
    const r1 = await importParsed(db, parsed, acc.id);
    expect(r1.added).toHaveLength(3);
    const cats = new Map((await db.categories.toArray()).map((c) => [c.id, c]));
    const t0 = totals(await db.transactions.toArray(), cats);
    const victim = (await rowsOf(acc.id)).find((t) => t.amount === -30000)!;
    await deleteTransaction(db, victim.id!);
    const r2 = await importParsed(db, parseVcbText(vcbText()), acc.id);
    expect(r2.added).toHaveLength(1);
    expect(r2.added[0].amount).toBe(-30000);
    expect(r2.added[0].datetime).toBe('2026-12-10T11:20:45');
    expect(r2.added[0].balance).toBe(920000);
    expect(r2.duplicates).toBe(2);
    const rows = await rowsOf(acc.id);
    expect(rows).toHaveLength(3);
    expect(keyCounts(rows).every((c) => c === 1)).toBe(true);
    expect(totals(await db.transactions.toArray(), cats)).toEqual(t0);
  });
});

describe('TC-RIMG-002 phut (Techcombank): xoa 1 dong, nhap lai', () => {
  it('two same-minute rows with different balance stay separate', async () => {
    const acc = await createAccount(db, { bankId: 'techcombank', name: 'TCB test', initialBalance: 1_000_000, number: '9988776655' });
    const mk = () => [
      px({ account: '9988776655', amount: -50000, datetime: '2026-12-10T08:10:00', balance: 950000, precision: 'minute', ref: '' }),
      px({ account: '9988776655', amount: -30000, datetime: '2026-12-10T08:10:00', balance: 920000, precision: 'minute', ref: '' }),
      px({ account: '9988776655', amount: 200000, datetime: '2026-12-10T12:30:00', balance: 1120000, precision: 'minute', ref: '' }),
    ];
    const r1 = await importParsed(db, mk(), acc.id);
    expect(r1.added).toHaveLength(3);
    const victim = (await rowsOf(acc.id)).find((t) => t.balance === 920000)!;
    await deleteTransaction(db, victim.id!);
    const r2 = await importParsed(db, mk(), acc.id);
    expect(r2.added).toHaveLength(1);
    expect(r2.added[0].balance).toBe(920000);
    expect(r2.duplicates).toBe(2);
    expect(await rowsOf(acc.id)).toHaveLength(3);
  });
});

describe('TC-RIMG-003 bo doc chung / dan chu: xoa 1 dong, luu lai', () => {
  it('works and masked number is not saved', async () => {
    const acc = await createAccount(db, { bankId: 'mb', name: 'Gen test', initialBalance: 1_000_000 });
    const NOW = new Date(2026, 11, 17, 9, 0);
    const text =
      'TK ***4321 -50,000VND luc 10-12-2026 10:15. SD: 950,000VND\n' +
      'TK ***4321 -30,000VND luc 10-12-2026 11:20. SD: 920,000VND\n' +
      'TK ***4321 +200,000VND luc 10-12-2026 14:05. SD: 1,120,000VND\n';
    const mk = () => rowsToParsed(inferDirections(parseGenericText(text, NOW), []).filter((r) => r.direction && r.date), acc.id, NOW);
    const r1 = await importParsed(db, mk(), acc.id, { generic: true, accountTail: '4321' });
    expect(r1.added).toHaveLength(3);
    const victim = (await rowsOf(acc.id)).find((t) => t.balance === 920000)!;
    await deleteTransaction(db, victim.id!);
    const r2 = await importParsed(db, mk(), acc.id, { generic: true, accountTail: '4321' });
    expect(r2.added).toHaveLength(1);
    expect(r2.added[0].balance).toBe(920000);
    expect(r2.duplicates).toBe(2);
    expect(await rowsOf(acc.id)).toHaveLength(3);
    expect((await db.accounts.get(acc.id))!.number).toBeUndefined();
  });
});

describe('TC-RIMG-004 nhap lai khong xoa gi: 0 moi, hash khong nhan doi', () => {
  it('plain and with reread flag', async () => {
    const acc = await createAccount(db, { bankId: 'vcb', name: 'VCB test', initialBalance: 1_000_000, number: A });
    await importParsed(db, parseVcbText(vcbText()), acc.id);
    await db.images.put({ hash: 'H', importedAt: 1, found: 3 });
    const before = await rowsOf(acc.id);
    for (const opts of [{}, { reread: true }, {}]) {
      const r = await importParsed(db, parseVcbText(vcbText()), acc.id, opts);
      expect(r.added).toHaveLength(0);
      expect(r.duplicates).toBe(3);
      await db.images.put({ hash: 'H', importedAt: 2, found: 3 });
    }
    expect(await rowsOf(acc.id)).toHaveLength(3);
    expect((await rowsOf(acc.id)).map((t) => [t.id, t.amount, t.balance])).toEqual(before.map((t) => [t.id, t.amount, t.balance]));
    expect(await db.images.count()).toBe(1);
    expect((await db.images.get('H'))!.importedAt).toBe(2);
  });
  it('dropStored on a fully stored image keeps nothing', async () => {
    const acc = await createAccount(db, { bankId: 'vcb', name: 'VCB test', initialBalance: 1_000_000, number: A });
    await importParsed(db, parseVcbText(vcbText()), acc.id);
    const { keep, dropped } = await dropStored(db, acc.id, parseVcbText(vcbText()));
    expect(keep).toHaveLength(0);
    expect(dropped).toBe(3);
  });
});

describe('TC-RIMG-005 hoi quy', () => {
  it('a: same amount, different time same day -> two rows', async () => {
    const acc = await createAccount(db, { bankId: 'vcb', name: 'V', initialBalance: 1_000_000, number: A });
    await importParsed(db, [px({ amount: -50000, datetime: '2026-12-10T09:00:00', balance: 950000, ref: 'R1' })], acc.id);
    const r = await importParsed(db, [px({ amount: -50000, datetime: '2026-12-10T15:00:00', balance: 900000, ref: 'R2' })], acc.id);
    expect(r.added).toHaveLength(1);
    expect(await rowsOf(acc.id)).toHaveLength(2);
  });
  it('b: OCR time skew still a duplicate', async () => {
    const acc = await createAccount(db, { bankId: 'vcb', name: 'V', initialBalance: 1_000_000, number: A });
    await importParsed(db, [px({ amount: -50000, datetime: '2026-12-10T12:39:10', balance: 950000, ref: 'R1' })], acc.id);
    const r = await importParsed(db, [px({ amount: -50000, datetime: '2026-12-10T12:59:10', balance: 950000, ref: '' })], acc.id);
    expect(r.added).toHaveLength(0);
    expect(r.duplicates).toBe(1);
    expect(await rowsOf(acc.id)).toHaveLength(1);
  });
  it('c: manual row within 24h is merged, counted once', async () => {
    const acc = await createAccount(db, { bankId: 'vcb', name: 'V', initialBalance: 1_000_000, number: A });
    await addManual(db, { amount: -200000, datetime: '2026-12-09T20:00:00', categoryId: 'an-uong', memo: 'tay', accountId: acc.id } as any);
    const r = await importParsed(db, [px({ amount: -200000, datetime: '2026-12-10T08:00:00', balance: 800000, ref: 'R9', memo: 'CK' })], acc.id);
    expect(r.added).toHaveLength(0);
    const rows = await rowsOf(acc.id);
    expect(rows).toHaveLength(1);
    expect(rows[0].datetime).toBe('2026-12-10T08:00:00');
    expect(rows[0].balance).toBe(800000);
    expect(rows[0].categoryId).toBe('an-uong');
    expect(rows[0].categoryManual).toBe(true);
  });
});

describe('TC-RIMG-006 doc lai bi tu choi: 0 thay doi', () => {
  async function setup() {
    const acc = await createAccount(db, { bankId: 'vcb', name: 'V', initialBalance: 1_000_000, number: A });
    await importParsed(db, parseVcbText(vcbText()), acc.id);
    await db.images.put({ hash: 'H', importedAt: 100, found: 3 });
    return { acc, before: await rowsOf(acc.id) };
  }
  const unchanged = async (accId: string, before: unknown) => {
    expect(await rowsOf(accId)).toEqual(before);
    expect(await db.images.count()).toBe(1);
    expect((await db.images.get('H'))!.importedAt).toBe(100);
  };
  it('different account number (same rows) is rejected', async () => {
    const { acc, before } = await setup();
    await expect(importParsed(db, parseVcbText(vcbText(A2)), acc.id, { reread: true })).rejects.toThrow();
    await unchanged(acc.id, before);
  });
  it('different account number with a new row is rejected', async () => {
    const { acc, before } = await setup();
    const extra = card(A2, '-10,000', '11-12-2026 09:00:00', '910,000', 'MBVCB.1004');
    await expect(importParsed(db, parseVcbText(vcbText(A2) + extra), acc.id, { reread: true })).rejects.toThrow();
    await unchanged(acc.id, before);
  });
  it('mixed account numbers are rejected', async () => {
    const { acc, before } = await setup();
    const mixed = [...parseVcbText(vcbText()), ...parseVcbText(card(A2, '-10,000', '11-12-2026 09:00:00', '910,000', 'MBVCB.1004'))];
    await expect(importParsed(db, mixed, acc.id, { reread: true })).rejects.toThrow();
    await unchanged(acc.id, before);
  });
});

describe('TC-RIMG-007 han che da biet: ve da xoa cua cap chuyen noi bo khong tu ghep lai', () => {
  it('re-added leg is not re-paired', async () => {
    const a = await createAccount(db, { bankId: 'vcb', name: 'A', initialBalance: 5_000_000, number: A });
    const b = await createAccount(db, { bankId: 'bidv', name: 'B', initialBalance: 0, number: B });
    const legA = px({ amount: -500000, datetime: '2026-12-10T10:00:00', balance: 4500000, ref: 'MBVCB.77', memo: 'chuyen' });
    await importParsed(db, [legA], a.id);
    const rb = await importParsed(db, [px({ account: B, amount: 500000, datetime: '2026-12-10T10:02:00', balance: 500000, ref: 'BIDV1', memo: 'nhan' })], b.id);
    expect(rb.paired).toBeGreaterThan(0);
    const aRow = (await rowsOf(a.id))[0];
    expect(aRow.categoryId).toBe('chuyen-noi-bo');
    await deleteTransaction(db, aRow.id!);
    const bRow = (await rowsOf(b.id))[0];
    expect(bRow.categoryId).not.toBe('chuyen-noi-bo');
    expect(bRow.transferPeer).toBeUndefined();
    const r = await importParsed(db, [legA], a.id);
    expect(r.added).toHaveLength(1);
    const again = (await rowsOf(a.id))[0];
    expect(again.transferPeer).toBeUndefined();
    expect(again.categoryId).not.toBe('chuyen-noi-bo');
    const all = [...(await rowsOf(a.id)), ...(await rowsOf(b.id))];
    expect(all.filter((t) => t.transferPeer != null)).toHaveLength(0);
  });
});
