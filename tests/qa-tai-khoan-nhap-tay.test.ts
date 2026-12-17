// QA: Tài khoản, nhập tay, chuyển giữa tài khoản, Vay nợ (qa/testcases/tai-khoan-nhap-tay.md)
import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach } from 'vitest';
import Dexie from 'dexie';
import { MoneyDB } from '../src/core/db';
import { addManual, addTransfer, deleteTransaction, syncTransferPeer } from '../src/core/manual';
import { createAccount, deleteAccount, mergeAccounts, numberOwner, hasScreenshotRows } from '../src/core/accounts';
import { importParsed } from '../src/core/importer';
import { accountBalances, cashBalance, loanBalances, totals } from '../src/core/stats';
import { createBackup, parseBackup, restoreBackup } from '../src/core/backup';
import { DEFAULT_CATEGORIES, INTERNAL_CATEGORY, transferAllowed } from '../src/core/categories';
import type { ParsedTx } from '../src/core/vcbParser';
import type { Account, Transaction } from '../src/core/types';

(globalThis as any).CustomEvent ??= class<T> extends Event {
  detail: T | undefined;
  constructor(type: string, init?: CustomEventInit<T>) {
    super(type, init);
    this.detail = init?.detail;
  }
};

let db: MoneyDB;
let n = 0;
beforeEach(async () => {
  db = new MoneyDB('qa-acc-' + n++);
  await db.open();
});

const cats = new Map(DEFAULT_CATEGORIES.map((c) => [c.id, c]));
const acct = (id: string, over: Partial<Account> = {}) =>
  db.accounts.add({ id, name: id, type: 'bank', bankId: 'vcb', initialBalance: 0, order: 1, ...over });
const card = (account: string, amount: number, datetime: string, balance: number): ParsedTx => ({
  account, amount, datetime, balance, ref: `R.${account}.${datetime}`, memo: 'chuyen tien', counterparty: '', maybeTruncated: false,
});
const row = (over: Partial<Transaction>): Transaction => ({
  source: 'bank', accountId: 'cash', amount: -1000, datetime: '2026-12-10T10:00:00', memo: '', categoryId: 'an-uong', createdAt: 0, updatedAt: 0, ...over,
});
const month = async (m = '2026-12') => (await db.transactions.toArray()).filter((t) => t.datetime.startsWith(m));

describe('QA tai-khoan-nhap-tay', () => {
  it('TC-ACC-001 CSDL mới chỉ có cash; tạo tài khoản hợp lệ', async () => {
    const list = await db.accounts.toArray();
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ id: 'cash', type: 'cash' });
    await expect(deleteAccount(db, 'cash')).rejects.toThrow('Không xoá được ví tiền mặt.');
    expect(await db.accounts.get('cash')).toBeTruthy();
    const a = await createAccount(db, { bankId: 'vcb', name: '  Lương VCB  ', initialBalance: 0, number: '12-34-56' });
    expect(a.id.startsWith('acc-')).toBe(true);
    expect(a).toMatchObject({ type: 'bank', name: 'Lương VCB', number: '123456', order: 1 });
    const b = await createAccount(db, { bankId: 'vcb', name: 'B', initialBalance: 0, number: '123' });
    expect(b.number).toBeUndefined();
    expect(b.order).toBe(2);
    // tên rỗng / chỉ khoảng trắng: phải bị từ chối, và không có tài khoản mới
    const before = await db.accounts.count();
    let rejected = true;
    try { await createAccount(db, { bankId: 'vcb', name: '   ', initialBalance: 0 }); rejected = false; } catch { /* ok */ }
    expect(rejected, 'createAccount phải từ chối tên chỉ có khoảng trắng').toBe(true);
    expect(await db.accounts.count()).toBe(before);
  });

  it('TC-ACC-002 chặn số TK trùng khi tạo/sửa', async () => {
    await acct('acc-a', { name: 'VCB chính', number: '0123456789012' });
    await acct('acc-b', { name: 'VCB phụ' });
    const count = await db.accounts.count();
    await expect(createAccount(db, { bankId: 'vcb', name: 'C', initialBalance: 0, number: '0123456789012' })).rejects.toThrow('VCB chính');
    await expect(createAccount(db, { bankId: 'vcb', name: 'C', initialBalance: 0, number: '9012' })).rejects.toThrow('VCB chính');
    expect(await db.accounts.count()).toBe(count);
    // sửa B: kiểm bằng numberOwner (hàm dùng bởi AccountSheet)
    expect((await numberOwner(db, '0123456789012', 'acc-b'))?.name).toBe('VCB chính');
    expect(await numberOwner(db, '55556666', 'acc-b')).toBeUndefined();
    expect(await numberOwner(db, '0123456789012', 'acc-a')).toBeUndefined();
    expect(await numberOwner(db, '901', 'acc-b')).toBeUndefined();
    await expect(createAccount(db, { bankId: 'vcb', name: 'D', initialBalance: 0, number: '901' })).resolves.toBeTruthy();
  });

  it('TC-ACC-004 xoá tài khoản chỉ khi trống', async () => {
    await acct('x'); await acct('y'); await acct('z');
    await db.transactions.add(row({ accountId: 'x' }));
    await db.recurring.add({ id: 'r1', name: 'r', amount: 1000, direction: 'out', categoryId: 'an-uong', accountId: 'y', day: 1, startMonth: '2026-12', active: true, createdAt: 0 });
    await expect(deleteAccount(db, 'x')).rejects.toThrow();
    await expect(deleteAccount(db, 'y')).rejects.toThrow();
    expect(await db.accounts.get('x')).toBeTruthy();
    expect(await db.accounts.get('y')).toBeTruthy();
    expect(await db.transactions.count()).toBe(1);
    expect(await db.recurring.count()).toBe(1);
    await deleteAccount(db, 'z');
    expect(await db.accounts.get('z')).toBeUndefined();
  });

  it('TC-ACC-005 ẩn tài khoản: loại khỏi số dư/Tổng/ô chọn, vẫn tính thu chi và Sổ nợ', async () => {
    await acct('a', { hidden: true });
    await acct('b', { initialBalance: 2000000, order: 2 });
    await db.transactions.bulkAdd([
      row({ accountId: 'a', amount: -100000, datetime: '2026-12-05T10:00:00', categoryId: 'an-uong' }),
      row({ accountId: 'a', amount: -500000, datetime: '2026-12-06T10:00:00', categoryId: 'vay-no', person: 'Nam' }),
    ]);
    const all = await db.transactions.toArray();
    expect(totals(all, cats).expense).toBe(100000);
    expect(loanBalances(all)).toEqual([{ person: 'Nam', balance: 500000 }]);
    // lọc y hệt Home.tsx / ManualForm.tsx
    const list = await db.accounts.toArray();
    const visible = list.filter((x) => !x.hidden);
    expect(visible.map((x) => x.id)).not.toContain('a');
    const bal = accountBalances(all, visible);
    expect(bal.reduce((s, x) => s + x.balance, 0)).toBe(2000000);
    await db.accounts.update('a', { hidden: false });
    const vis2 = (await db.accounts.toArray()).filter((x) => !x.hidden);
    expect(vis2.map((x) => x.id)).toContain('a');
    expect(await db.transactions.count()).toBe(2);
  });

  it('TC-ACC-006 gộp bị từ chối khi vi phạm ràng buộc', async () => {
    await acct('x'); await acct('y', { order: 2 });
    await db.transactions.bulkAdd([row({ accountId: 'x' }), row({ accountId: 'x', datetime: '2026-12-11T10:00:00' })]);
    const snap = async () => JSON.stringify([await db.accounts.toArray(), await db.transactions.toArray(), await db.recurring.toArray()]);
    const before = await snap();
    await expect(mergeAccounts(db, 'x', 'cash')).rejects.toThrow();
    await expect(mergeAccounts(db, 'cash', 'y')).rejects.toThrow();
    await expect(mergeAccounts(db, 'x', 'x')).rejects.toThrow();
    expect(await snap()).toBe(before);
  });

  it('TC-ACC-007 gộp: dòng trùng chỉ còn 1, nhập tay chuyển sang, khoản cố định theo, atomic', async () => {
    const mk = async () => {
      const d = new MoneyDB('qa-acc-m' + n++);
      await d.open();
      await d.accounts.bulkAdd([
        { id: 'A', name: 'A', type: 'bank', bankId: 'vcb', number: '0123456789012', initialBalance: 0, order: 1 },
        { id: 'B', name: 'B', type: 'bank', bankId: 'vcb', initialBalance: 0, order: 2 },
      ]);
      const key = (t: string, a: number) => `0123456789012|${t}|${a}`;
      const img = (id: number, acc: string, t: string, a: number) =>
        row({ id, accountId: acc, account: '0123456789012', datetime: t, amount: a, dedupeKey: key(t, a), balance: 1000000 });
      await d.transactions.bulkAdd([
        img(1, 'A', '2026-12-10T10:00:00', -1000), img(2, 'A', '2026-12-10T11:00:00', -2000), img(3, 'A', '2026-12-10T12:00:00', -3000),
        row({ id: 4, accountId: 'A', datetime: '2026-12-10T13:00:00' }),
        img(5, 'B', '2026-12-10T10:00:00', -1000), img(6, 'B', '2026-12-10T14:00:00', -4000),
      ]);
      await d.recurring.add({ id: 'r1', name: 'r', amount: 1000, direction: 'out', categoryId: 'an-uong', accountId: 'A', day: 1, startMonth: '2026-12', active: true, createdAt: 0 });
      return d;
    };
    const d = await mk();
    await mergeAccounts(d, 'A', 'B');
    const rows = await d.transactions.toArray();
    expect(rows.map((t) => t.id).sort()).toEqual([2, 3, 4, 5, 6]);
    expect(rows.every((t) => t.accountId === 'B')).toBe(true);
    expect((await d.recurring.get('r1'))!.accountId).toBe('B');
    expect(await d.accounts.get('A')).toBeUndefined();
    expect((await d.accounts.get('B'))!.number).toBe('0123456789012');
    // atomic: lỗi giữa chừng -> DB nguyên vẹn
    const d2 = await mk();
    const snap = async () => JSON.stringify([await d2.accounts.toArray(), await d2.transactions.toArray(), await d2.recurring.toArray()]);
    const before = await snap();
    // làm bước cuối (xoá tài khoản nguồn) thất bại, sau khi các dòng đã bị chuyển/xoá
    (d2.accounts as any).delete = async () => { throw new Error('boom'); };
    await expect(mergeAccounts(d2, 'A', 'B')).rejects.toThrow('boom');
    expect(await snap()).toBe(before);
  });

  it('TC-ACC-008 gộp giữ sửa tay và số dư ban đầu', async () => {
    await acct('A', { number: '0123456789012', initialBalance: 300000 });
    await acct('B', { initialBalance: 1000000, order: 2 });
    const k = (i: number) => `0123456789012|2026-12-10T1${i}:00:00|-1000`;
    const base = (i: number, acc: string) => row({ accountId: acc, account: '0123456789012', datetime: `2026-12-10T1${i}:00:00`, amount: -1000, dedupeKey: k(i), balance: null, memo: '' });
    await db.transactions.bulkAdd([
      { ...base(1, 'A'), categoryManual: true, categoryId: 'an-uong', note: 'pho' }, { ...base(1, 'B'), categoryManual: false, categoryId: 'khac' },
      { ...base(2, 'A'), categoryManual: false, categoryId: 'khac' }, { ...base(2, 'B'), categoryManual: true, categoryId: 'cafe', note: 'cf' },
      { ...base(3, 'A'), person: 'Nam', note: 'ghi A' }, { ...base(3, 'B'), note: 'ghi B' },
    ]);
    await mergeAccounts(db, 'A', 'B');
    const all = await db.transactions.toArray();
    expect(all).toHaveLength(3);
    const at = (h: number) => all.find((t) => t.datetime.includes(`T1${h}:`))!;
    expect(at(1)).toMatchObject({ categoryId: 'an-uong', categoryManual: true, note: 'pho' });
    expect(at(2)).toMatchObject({ categoryId: 'cafe', note: 'cf' });
    expect(at(3).person).toBe('Nam');
    expect(at(3).note).toBe('ghi B');
    expect((await db.accounts.get('B'))!.initialBalance).toBe(1300000);
  });

  it('TC-ACC-009 nâng cấp từ DB v3', async () => {
    const name = 'qa-acc-v3';
    const old = new Dexie(name);
    old.version(3).stores({
      transactions: '++id, source, datetime, categoryId, dedupeKey, [source+datetime]',
      categories: 'id, kind, order', rules: '++id, &pattern, categoryId', budgets: 'id', settings: 'key', images: 'hash',
    });
    await old.open();
    const v3 = (p: any) => ({ amount: -1, datetime: '2026-12-15T10:00:00', memo: '', categoryId: null, createdAt: 0, updatedAt: 0, ...p });
    await old.table('settings').put({ key: 'cashInitial', value: 250000 });
    await old.table('categories').put({ ...DEFAULT_CATEGORIES.find((c) => c.id === 'an-uong')!, name: 'Ăn đổi tên', hidden: true });
    await old.table('transactions').bulkAdd([
      v3({ source: 'bank', account: '0123456789012' }), v3({ source: 'bank', account: '0123456789012' }),
      v3({ source: 'cash' }), v3({ source: 'bank' }),
    ]);
    old.close();
    const up = new MoneyDB(name);
    await up.open();
    const cash = await up.accounts.get('cash');
    expect(cash!.initialBalance).toBe(250000);
    expect(await up.accounts.get('vcb-0123456789012')).toMatchObject({ bankId: 'vcb', name: 'VCB •••9012' });
    const txs = await up.transactions.toArray();
    expect(txs.filter((t) => t.accountId === 'vcb-0123456789012')).toHaveLength(2);
    expect(txs.filter((t) => t.accountId === 'cash')).toHaveLength(2);
    expect(txs.every((t) => !!t.accountId)).toBe(true);
    expect(await up.categories.count()).toBe(DEFAULT_CATEGORIES.length);
    expect(await up.categories.get('an-uong')).toMatchObject({ name: 'Ăn đổi tên', hidden: true });
  });

  it('TC-ACC-010 addManual Chi/Thu: dữ liệu lưu và ảnh hưởng số dư', async () => {
    await db.accounts.update('cash', { initialBalance: 1000000 });
    await acct('B');
    const a = await addManual(db, { accountId: 'cash', amount: -50000, datetime: '2026-12-10T08:30:00', categoryId: 'an-uong', note: '  pho  ' });
    const stored = (await db.transactions.get(a.id!))!;
    expect(stored).toMatchObject({ amount: -50000, source: 'cash', categoryManual: true, memo: 'pho', datetime: '2026-12-10T08:30:00' });
    expect(stored.dedupeKey).toBeUndefined();
    expect(stored.balance).toBeUndefined();
    const b = await addManual(db, { accountId: 'B', amount: 200000, datetime: '2026-12-10T09:00:00', categoryId: 'thu-khac' });
    expect(b).toMatchObject({ amount: 200000, source: 'bank' });
    const all = await db.transactions.toArray();
    expect(cashBalance(all, 1000000)).toBe(950000);
    expect(totals(all, cats)).toMatchObject({ expense: 50000, income: 200000 });
    const before = await db.transactions.count();
    await expect(addManual(db, { accountId: 'acc-khong-ton-tai', amount: -1, datetime: '2026-12-10T08:30:00', categoryId: 'an-uong' })).rejects.toThrow('Không tìm thấy tài khoản.');
    expect(await db.transactions.count()).toBe(before);
    expect((await addManual(db, { accountId: 'cash', amount: -1, datetime: '2026-12-10T08:30:00', categoryId: 'vay-no', person: '  ' })).person).toBeUndefined();
    expect((await addManual(db, { accountId: 'cash', amount: -1, datetime: '2026-12-10T08:30:00', categoryId: 'vay-no', person: 'Nam' })).person).toBe('Nam');
  });

  it('TC-ACC-011 danh mục chuyển tiền theo ngữ cảnh', () => {
    const cases: [number, 'cash' | 'bank', string, boolean][] = [
      [-1, 'cash', 'rut-tien-mat', false], [-1, 'cash', 'nop-tien-mat', false], [-1, 'cash', 'chuyen-noi-bo', false], [-1, 'cash', 'thu-chi-ho', true], [-1, 'cash', 'vay-no', true],
      [-1, 'bank', 'rut-tien-mat', true], [-1, 'bank', 'nop-tien-mat', false], [-1, 'bank', 'thu-chi-ho', true], [-1, 'bank', 'vay-no', true],
      [1, 'cash', 'rut-tien-mat', false], [1, 'cash', 'nop-tien-mat', false], [1, 'cash', 'thu-chi-ho', true],
      [1, 'bank', 'rut-tien-mat', false], [1, 'bank', 'nop-tien-mat', true], [1, 'bank', 'thu-chi-ho', true], [1, 'bank', 'vay-no', true],
    ];
    for (const [amt, src, cat, ok] of cases) expect(transferAllowed(cat, amt, src), `${src} ${amt} ${cat}`).toBe(ok);
    // ô chọn của ManualForm loại hẳn chuyen-noi-bo (ManualForm.tsx:118)
    const pick = (amt: number, src: 'cash' | 'bank') =>
      DEFAULT_CATEGORIES.filter((c) => c.kind !== 'transfer' || (c.id !== INTERNAL_CATEGORY && transferAllowed(c.id, amt, src))).map((c) => c.id);
    for (const [amt, src] of [[-1, 'cash'], [-1, 'bank'], [1, 'cash'], [1, 'bank']] as const) expect(pick(amt, src)).not.toContain(INTERNAL_CATEGORY);
  });

  it('TC-ACC-012 addTransfer: hai dòng liên kết, số dư, tổng, từ chối đầu vào xấu', async () => {
    await acct('B', { initialBalance: 1000000 });
    const [o, i] = await addTransfer(db, { fromId: 'B', toId: 'cash', amount: 300000, datetime: '2026-12-10T09:00:00', note: 'rut' });
    const s = (await db.transactions.toArray());
    expect(s).toHaveLength(2);
    const so = s.find((t) => t.id === o.id)!, si = s.find((t) => t.id === i.id)!;
    expect(so).toMatchObject({ amount: -300000, accountId: 'B', categoryId: INTERNAL_CATEGORY, categoryManual: true, transferPeer: si.id });
    expect(si).toMatchObject({ amount: 300000, accountId: 'cash', categoryId: INTERNAL_CATEGORY, categoryManual: true, transferPeer: so.id });
    expect(so.datetime).toBe(si.datetime);
    expect(so.note).toBe(si.note);
    const bal = accountBalances(s, await db.accounts.toArray());
    expect(bal.find((b) => b.account.id === 'B')!.balance).toBe(700000);
    expect(bal.find((b) => b.account.id === 'cash')!.balance).toBe(300000);
    expect(totals(s, cats)).toMatchObject({ income: 0, expense: 0 });
    await expect(addTransfer(db, { fromId: 'B', toId: 'B', amount: 1, datetime: '2026-12-10T09:00:00' })).rejects.toThrow('Chọn hai tài khoản khác nhau.');
    await expect(addTransfer(db, { fromId: 'B', toId: 'cash', amount: 0, datetime: '2026-12-10T09:00:00' })).rejects.toThrow();
    await expect(addTransfer(db, { fromId: 'B', toId: 'cash', amount: -5, datetime: '2026-12-10T09:00:00' })).rejects.toThrow();
    expect(await db.transactions.count()).toBe(2);
  });

  it('TC-ACC-013 sửa/xoá một vế chuyển có transferPeer; dòng cũ không có peer', async () => {
    await acct('B', { initialBalance: 1000000 });
    const [o, i] = await addTransfer(db, { fromId: 'B', toId: 'cash', amount: 300000, datetime: '2026-12-10T09:00:00' });
    // 1) sửa số tiền vế cash (cách TxEditor: update rồi syncTransferPeer)
    await db.transactions.update(i.id!, { amount: 450000 });
    await syncTransferPeer(db, i.id!);
    expect((await db.transactions.get(o.id!))!.amount).toBe(-450000);
    expect((await db.transactions.get(i.id!))!.amount).toBe(450000);
    // 2) sửa thời gian vế B
    await db.transactions.update(o.id!, { datetime: '2026-12-11T10:15:00', dateGuessed: false });
    await syncTransferPeer(db, o.id!);
    expect((await db.transactions.get(i.id!))!.datetime).toBe('2026-12-11T10:15:00');
    expect((await db.transactions.get(o.id!))!.datetime).toBe('2026-12-11T10:15:00');
    // 3) xoá vế cash -> cả hai
    await deleteTransaction(db, i.id!);
    expect(await db.transactions.count()).toBe(0);
    // cặp ghép từ ảnh có transferPeer
    await acct('p1', { number: '1111111111', order: 2 });
    await acct('p2', { number: '2222222222', order: 3 });
    await importParsed(db, [card('1111111111', -500000, '2026-12-10T10:00:00', 1000000)], 'p1');
    await importParsed(db, [card('2222222222', 500000, '2026-12-10T10:02:00', 800000)], 'p2');
    const paired = await db.transactions.toArray();
    expect(paired).toHaveLength(2);
    expect(paired[0].transferPeer).toBe(paired[1].id);
    expect(paired[1].transferPeer).toBe(paired[0].id);
    await db.transactions.clear();
    // 4-5) cặp cũ không transferPeer
    const x = await addManual(db, { accountId: 'cash', amount: -1000, datetime: '2026-12-10T10:00:00', categoryId: INTERNAL_CATEGORY });
    const y = await addManual(db, { accountId: 'B', amount: 1000, datetime: '2026-12-10T10:00:00', categoryId: INTERNAL_CATEGORY });
    await db.transactions.update(x.id!, { amount: -2000 });
    await syncTransferPeer(db, x.id!);
    expect((await db.transactions.get(y.id!))!.amount).toBe(1000);
    await deleteTransaction(db, x.id!);
    expect(await db.transactions.get(y.id!)).toBeTruthy();
  });

  it('TC-ACC-015 rút/nộp tiền mặt', async () => {
    await db.accounts.update('cash', { initialBalance: 100000 });
    await acct('B', { initialBalance: 5000000 });
    await addManual(db, { accountId: 'B', amount: -200000, datetime: '2026-12-10T10:00:00', categoryId: 'rut-tien-mat' });
    await addManual(db, { accountId: 'B', amount: 50000, datetime: '2026-12-10T11:00:00', categoryId: 'nop-tien-mat' });
    const all = await db.transactions.toArray();
    expect(cashBalance(all, 100000)).toBe(250000);
    const bal = accountBalances(all, await db.accounts.toArray());
    expect(bal.find((b) => b.account.id === 'B')!.balance).toBe(4850000);
    expect(totals(all, cats)).toMatchObject({ income: 0, expense: 0 });
  });

  it('TC-ACC-016 số dư bank: dòng nhập tay trước/sau ảnh mới nhất', async () => {
    await acct('B');
    await acct('B2', { initialBalance: 1000000, order: 2 });
    await db.transactions.add(row({ accountId: 'B', account: '1111', amount: -20000, balance: 5000000, dedupeKey: '1111|2026-12-10T10:00:00|-20000', datetime: '2026-12-10T10:00:00' }));
    await addManual(db, { accountId: 'B', amount: -100000, datetime: '2026-12-10T09:00:00', categoryId: 'an-uong' });
    await addManual(db, { accountId: 'B', amount: -50000, datetime: '2026-12-10T11:00:00', categoryId: 'an-uong' });
    await addManual(db, { accountId: 'B', amount: -30000, datetime: '2026-12-10T10:00:00', categoryId: 'an-uong' });
    await addManual(db, { accountId: 'B2', amount: -100000, datetime: '2026-12-10T09:00:00', categoryId: 'an-uong' });
    const all = await db.transactions.toArray();
    const bal = accountBalances(all, await db.accounts.toArray());
    expect(bal.find((b) => b.account.id === 'B')!.balance).toBe(4950000);
    expect(bal.find((b) => b.account.id === 'B2')!.balance).toBe(900000);
    expect(await hasScreenshotRows(db, 'B')).toBe(true);
  });

  it('TC-ACC-017 Sổ nợ: chuẩn hoá tên, triệt tiêu, thứ tự', () => {
    const L = (amount: number, person: string | undefined, at: string): Transaction =>
      row({ id: Math.floor(Math.random() * 1e9), accountId: 'cash', source: 'cash', categoryId: 'vay-no', amount, person, datetime: `2026-12-${at}T10:00:00` });
    const base = [
      L(-1000000, 'NGUYEN VAN A', '01'), L(400000, 'nguyen van a ', '02'), L(100000, 'Nguyen  Van A', '03'),
      L(-300000, 'Năm', '04'), L(-700000, 'Nam', '05'), L(500000, 'nguyen van a', '06'),
    ];
    const r1 = loanBalances(base);
    expect(r1).toEqual([{ person: 'Nam', balance: 700000 }, { person: 'Năm', balance: 300000 }]);
    const r2 = loanBalances([...base, L(500000, 'NGUYEN VAN A', '07')]);
    expect(r2.find((p) => p.balance < 0)).toEqual({ person: 'NGUYEN VAN A', balance: -500000 });
    // dòng không person
    const r3 = loanBalances([...base, L(-50000, undefined, '08')]);
    // ghi nhận hành vi: không được làm hỏng các dòng khác
    expect(r3.filter((p) => p.person === 'Nam')).toHaveLength(1);
    // Thu/Chi không gồm vay-no
    expect(totals(base, cats)).toMatchObject({ income: 0, expense: 0 });
  });

  it('TC-ACC-020 sao lưu/khôi phục giữ transferPeer, hidden, person, số TK', async () => {
    await acct('A', { number: '0123456789012', hidden: true });
    const [o, i] = await addTransfer(db, { fromId: 'A', toId: 'cash', amount: 1000, datetime: '2026-12-10T09:00:00' });
    await addManual(db, { accountId: 'cash', amount: -5000, datetime: '2026-12-10T10:00:00', categoryId: 'vay-no', person: 'Nam' });
    const b = await createBackup(db);
    const d2 = new MoneyDB('qa-acc-restore' + n++);
    await d2.open();
    await restoreBackup(d2, parseBackup(JSON.stringify(b), d2.verno));
    const o2 = (await d2.transactions.get(o.id!))!, i2 = (await d2.transactions.get(i.id!))!;
    expect(o2.transferPeer).toBe(i.id);
    expect(i2.transferPeer).toBe(o.id);
    expect(await d2.accounts.get('A')).toMatchObject({ hidden: true, number: '0123456789012' });
    expect((await d2.transactions.toArray()).find((t) => t.person)!.person).toBe('Nam');
    // file v3
    const v3 = {
      ...b, dbVersion: 3,
      data: {
        transactions: [
          { id: 1, source: 'bank', account: '0123456789012', amount: -1, datetime: '2026-12-15T10:00:00', memo: '', categoryId: null, createdAt: 0, updatedAt: 0 },
          { id: 2, source: 'cash', amount: -1, datetime: '2026-12-15T10:00:00', memo: '', categoryId: null, createdAt: 0, updatedAt: 0 },
        ],
        categories: b.data.categories, rules: b.data.rules, budgets: [], settings: [], images: [],
      },
    };
    const d3 = new MoneyDB('qa-acc-restore' + n++);
    await d3.open();
    await restoreBackup(d3, parseBackup(JSON.stringify(v3), d3.verno));
    expect((await d3.accounts.toArray()).map((a) => a.id).sort()).toEqual(['cash', 'vcb-0123456789012']);
    expect((await d3.transactions.toArray()).every((t) => !!t.accountId)).toBe(true);
    // accountId không tồn tại
    const bad = JSON.parse(JSON.stringify(b));
    bad.data.transactions[0].accountId = 'acc-khong-co';
    expect(() => parseBackup(JSON.stringify(bad), d2.verno)).toThrow();
    expect(await d2.transactions.count()).toBe(3);
  });
});
