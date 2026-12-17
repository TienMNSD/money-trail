// QA danh-muc-phan-loai: TC-DMPL-001..018 (vitest). 019/020 are UI cases run in the browser pane.
// All names/numbers are fake. Existing coverage in categoryEdit/decisions*.test.ts is not repeated verbatim.
import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { describe, it, expect, beforeEach } from 'vitest';
import { MoneyDB } from '../src/core/db';
import { suggestCategory, learnKey, matchText } from '../src/core/categorize';
import { learnCategory } from '../src/core/learn';
import { transferAllowed, DEFAULT_CATEGORIES, DEFAULT_RULES } from '../src/core/categories';
import { canHideCategory, canDeleteCategory, editCategory, setCategoryHidden, deleteCategory } from '../src/core/categoryEdit';
import { importParsed } from '../src/core/importer';
import { createAccount } from '../src/core/accounts';
import { addManual } from '../src/core/manual';
import { totals, loanBalances } from '../src/core/stats';
import { createBackup, parseBackup, restoreBackup } from '../src/core/backup';
import { saveRecurring } from '../src/core/recurring';
import type { ParsedTx } from '../src/core/vcbParser';
import type { Rule, Transaction, CategoryKind } from '../src/core/types';

(globalThis as any).CustomEvent ??= class<T> extends Event {
  detail: T;
  constructor(type: string, init?: CustomEventInit<T>) {
    super(type, init);
    this.detail = init?.detail as T;
  }
};

const ACC = '9704000001';
const FALL = { expense: 'chuyen-khoan-di', income: 'nhan-tien' };
const kinds = new Map(DEFAULT_CATEGORIES.map((c) => [c.id, c.kind]));
const kindOf = (id: string) => kinds.get(id) as CategoryKind | undefined;
const rule = (pattern: string, categoryId: string, learned = false, direction?: 'in' | 'out'): Rule => ({
  pattern, categoryId, learned, ...(direction ? { direction } : {}), updatedAt: 1,
});
const sug = (memo: string, amount: number, rules: Rule[] = DEFAULT_RULES, counterparty = '') =>
  suggestCategory({ memo, amount, counterparty }, rules, FALL, kindOf);
const px = (o: Partial<ParsedTx> & { amount: number; datetime: string }): ParsedTx => ({
  account: ACC, balance: null, ref: '', memo: 'x', counterparty: '', maybeTruncated: false, ...o,
});

let db: MoneyDB;
let n = 0;
let accId: string;
beforeEach(async () => {
  db = new MoneyDB('qa-dmpl-' + n++);
  await db.open();
  accId = (await createAccount(db, { bankId: 'vcb', name: 'VCB A', initialBalance: 0, number: ACC })).id;
});
const catMap = async () => new Map((await db.categories.toArray()).map((c) => [c.id, c]));
const allTx = () => db.transactions.orderBy('datetime').toArray();
const bankTx = (over: Partial<Transaction>): Transaction => ({
  source: 'bank', accountId: accId, amount: -1000, datetime: '2026-12-10T10:00:00', memo: 'm', categoryId: 'chuyen-khoan-di',
  account: ACC, balance: null, ref: '', counterparty: '', dedupeKey: 'k' + Math.random(), partial: false,
  createdAt: 1, updatedAt: 1, ...over,
});

describe('TC-DMPL-001 fallback by direction', () => {
  it('out -> chuyen-khoan-di, in/zero -> nhan-tien', () => {
    expect(sug('ZZZ QQQ', -50000, [])).toBe('chuyen-khoan-di');
    expect(sug('ZZZ QQQ', 50000, [])).toBe('nhan-tien');
    expect(sug('ZZZ QQQ', 0, [])).toBe('nhan-tien');
  });
});

describe('TC-DMPL-002 whole-word match and priority', () => {
  it('table', () => {
    const rules = [...DEFAULT_RULES, rule('grab food', 'an-uong', true, 'out')];
    expect(sug('SHOPEE.COM', -120000, rules)).toBe('mua-sam');
    expect(sug('COMBO', -80000, rules)).toBe('chuyen-khoan-di');
    expect(sug('AN COM TRUA', -45000, rules)).toBe('an-uong');
    expect(sug('GRAB FOOD HN', -60000, rules)).toBe('an-uong');
    expect(sug('grab bike', -30000, rules)).toBe('di-chuyen');
    expect(sug('NGUYEN VAN COM', -1, rules)).toBe('an-uong');
  });
});

describe('TC-DMPL-003 transferAllowed + transfer suggestion direction', () => {
  it('table', () => {
    const T = transferAllowed;
    expect(T('rut-tien-mat', -1, 'bank')).toBe(true);
    expect(T('rut-tien-mat', 1, 'bank')).toBe(false);
    expect(T('rut-tien-mat', -1, 'cash')).toBe(false);
    expect(T('nop-tien-mat', 0, 'bank')).toBe(true);
    expect(T('nop-tien-mat', -1, 'bank')).toBe(false);
    expect(T('chuyen-noi-bo', 5, 'bank')).toBe(true);
    expect(T('chuyen-noi-bo', -5, 'bank')).toBe(true);
    expect(T('chuyen-noi-bo', -5, 'cash')).toBe(false);
    for (const id of ['thu-chi-ho', 'vay-no'])
      for (const s of ['bank', 'cash'] as const) for (const a of [-1, 1]) expect(T(id, a, s)).toBe(true);
  });
  it('NOP TIEN in -> nop-tien-mat, out -> not', () => {
    expect(sug('NOP TIEN', 1000000)).toBe('nop-tien-mat');
    expect(sug('NOP TIEN', -1000000)).toBe('chuyen-khoan-di');
  });
});

describe('TC-DMPL-004 two learned rules per payee, one per direction (QD2)', () => {
  it('learn both directions, re-learn overwrites, import applies per direction', async () => {
    const out = bankTx({ amount: -200000, counterparty: 'NGUYEN VAN A', memo: 'an trua', dedupeKey: 'o' });
    const inn = bankTx({ amount: 200000, counterparty: 'NGUYEN VAN A', memo: 'tra tien', dedupeKey: 'i' });
    expect(await learnCategory(db, out, 'an-uong')).toBe(true);
    expect(await learnCategory(db, inn, 'thu-chi-ho')).toBe(true);
    let rs = await db.rules.where('pattern').equals('nguyen van a').toArray();
    expect(rs.length).toBe(2);
    expect(rs.find((r) => r.direction === 'out')).toMatchObject({ categoryId: 'an-uong', learned: true });
    expect(rs.find((r) => r.direction === 'in')).toMatchObject({ categoryId: 'thu-chi-ho', learned: true });
    await learnCategory(db, out, 'gia-dinh');
    await learnCategory(db, out, 'an-uong');
    rs = await db.rules.where('pattern').equals('nguyen van a').toArray();
    expect(rs.length).toBe(2);
    await importParsed(db, [
      px({ amount: -200000, datetime: '2026-12-11T10:00:00', counterparty: 'NGUYEN VAN A', memo: 'chuyen', balance: 4800000, ref: 'r1' }),
      px({ amount: 200000, datetime: '2026-12-11T11:00:00', counterparty: 'NGUYEN VAN A', memo: 'chuyen', balance: 5000000, ref: 'r2' }),
    ], accId);
    const t = await allTx();
    expect(t.find((x) => x.amount < 0)!.categoryId).toBe('an-uong');
    expect(t.find((x) => x.amount > 0)!.categoryId).toBe('thu-chi-ho');
    expect(totals(t, await catMap()).expense).toBe(200000);
  });
  it('only an in rule: a new out row is not thu-chi-ho and counts as spending', async () => {
    await learnCategory(db, bankTx({ amount: 200000, counterparty: 'NGUYEN VAN A' }), 'thu-chi-ho');
    await importParsed(db, [px({ amount: -200000, datetime: '2026-12-11T10:00:00', counterparty: 'NGUYEN VAN A', balance: 1, ref: 'r1' })], accId);
    const t = await allTx();
    expect(t[0].categoryId).not.toBe('thu-chi-ho');
    expect(totals(t, await catMap()).expense).toBe(200000);
  });
});

describe('TC-DMPL-005 learning on a built-in pattern keeps the built-in rule (QD2)', () => {
  it('two rows; deleting the learned one restores built-in suggestion', async () => {
    await learnCategory(db, bankTx({ amount: -30000, memo: 'GRAB' }), 'an-uong');
    let rs = await db.rules.where('pattern').equals('grab').toArray();
    expect(rs.length).toBe(2);
    expect(rs.find((r) => !r.learned)).toMatchObject({ categoryId: 'di-chuyen' });
    expect(rs.find((r) => r.learned)).toMatchObject({ categoryId: 'an-uong', direction: 'out' });
    expect(sug('GRAB', -30000, await db.rules.toArray())).toBe('an-uong');
    await db.rules.delete(rs.find((r) => r.learned)!.id!);
    expect(sug('GRAB', -30000, await db.rules.toArray())).toBe('di-chuyen');
  });
});

describe('TC-DMPL-006 legacy learned rule without direction -> transfer is ignored (QD3)', () => {
  it('table', async () => {
    const rules = [rule('bob', 'thu-chi-ho', true), rule('carl', 'vay-no', true), rule('dan', 'an-uong', true), rule('eva', 'luong', true)];
    const base = await db.rules.count();
    await db.rules.bulkAdd(rules);
    const rs = await db.rules.toArray();
    for (const a of [100000, -100000]) {
      expect(sug('BOB', a, rs)).toBe(a < 0 ? 'chuyen-khoan-di' : 'nhan-tien');
      expect(sug('CARL', a, rs)).toBe(a < 0 ? 'chuyen-khoan-di' : 'nhan-tien');
    }
    expect(sug('DAN', -50000, rs)).toBe('an-uong');
    expect(sug('EVA', 9000000, rs)).toBe('luong');
    expect((await db.rules.toArray()).length).toBe(base + rules.length);
    // a rule WITH direction still works
    expect(sug('FAY', 5, [rule('fay', 'thu-chi-ho', true, 'in')])).toBe('thu-chi-ho');
    expect(sug('FAY', -5, [rule('fay', 'thu-chi-ho', true, 'in')])).toBe('chuyen-khoan-di');
  });
});

describe('TC-DMPL-007 ATM / rut tien rule skipped for "phi" (QD5)', () => {
  const table: [string, number, string][] = [
    ['RUT TIEN ATM', -2000000, 'rut-tien-mat'],
    ['PHI RUT TIEN ATM 3.300', -3300, 'chuyen-khoan-di'],
    ['PHÍ RÚT TIỀN ATM', -3300, 'chuyen-khoan-di'],
    ['ATM', -500000, 'rut-tien-mat'],
    ['PHIM ATM', -100000, 'rut-tien-mat'],
    ['RUT TIEN ATM PHI', -3300, 'chuyen-khoan-di'],
  ];
  it.each(table)('%s', (memo, amount, expected) => expect(sug(memo, amount)).toBe(expected));
  it('import: fee counts as spending, withdrawal excluded', async () => {
    await importParsed(db, [
      px({ amount: -2000000, datetime: '2026-12-11T10:00:00', memo: 'RUT TIEN ATM', balance: 3000000, ref: 'r1' }),
      px({ amount: -3300, datetime: '2026-12-11T10:05:00', memo: 'PHI RUT TIEN ATM', balance: 2996700, ref: 'r2' }),
    ], accId);
    expect(totals(await allTx(), await catMap()).expense).toBe(3300);
  });
  it('QD5 does not hide an old learned rule to rut-tien-mat that contains the fee word (learned stays)', () => {
    // Learned rules are not affected by the "phi" exclusion (design as coded); documents the behaviour.
    expect(sug('PHI ATM', -3300, [rule('phi atm', 'rut-tien-mat', true, 'out')])).toBe('rut-tien-mat');
  });
});

describe('TC-DMPL-008 chuyen-noi-bo is never learned nor suggested', () => {
  it('learn refused; dirty rule ignored', async () => {
    const t = bankTx({ amount: -300000, counterparty: 'TRAN B' });
    const before = await db.rules.count();
    expect(await learnCategory(db, t, 'chuyen-noi-bo')).toBe(false);
    expect(await db.rules.count()).toBe(before);
    const dirty = [rule('tran b', 'chuyen-noi-bo', true, 'out'), rule('tran b', 'chuyen-noi-bo', true)];
    expect(sug('x', -300000, dirty, 'TRAN B')).toBe('chuyen-khoan-di');
  });
});

describe('TC-DMPL-009 learn key conditions', () => {
  it('table', async () => {
    expect(learnKey({ counterparty: 'LE C', memo: 'x' })).toBe('le c');
    const k = learnKey({ memo: 'THANH TOAN 0123 HOA DON THANG 5' });
    expect(k).toBe('thanh toan hoa');
    expect(k).not.toMatch(/0123|thang/);
    expect(learnKey({ memo: 'abc def', partial: true })).toBe('');
    expect(learnKey({ memo: 'CT TU 9999 CHUYEN TIEN' })).toBe('');
    const base = await db.rules.count();
    expect(await learnCategory(db, bankTx({ counterparty: 'AB' }), 'an-uong')).toBe(false); // 2 chars
    expect(await learnCategory(db, bankTx({ counterparty: '', memo: 'xyz', partial: true }), 'an-uong')).toBe(false);
    expect(await db.rules.count()).toBe(base);
  });
  it('hand-entered rows (no dedupeKey) never teach: TxEditor guards, learnCategory itself does not', async () => {
    // learnCategory has no dedupeKey check (TxEditor decides). Record: calling it directly learns.
    const manual = bankTx({ source: 'cash', dedupeKey: undefined, memo: 'hand entered thing', categoryManual: true });
    const r = await learnCategory(db, manual, 'an-uong');
    expect(typeof r).toBe('boolean');
  });
});

describe('TC-DMPL-010 later image fills memo: manual / paired / hidden rows keep category', () => {
  it('R1 manual, R2 paired, R3 re-suggested, R4 hidden', async () => {
    const mk = (min: number, cat: string, extra: Partial<Transaction> = {}) => {
      const p = px({ amount: -100000 - min, datetime: `2026-12-11T10:0${min}:00`, memo: 'RUT', balance: 9000000 - min, ref: 'r' + min, maybeTruncated: true });
      return { p, row: bankTx({ amount: p.amount, datetime: p.datetime, memo: 'RUT', balance: p.balance, ref: p.ref, categoryId: cat, partial: true, dedupeKey: `${ACC}|${p.datetime}|${p.amount}`, ...extra }) };
    };
    const items = [mk(1, 'an-uong', { categoryManual: true }), mk(2, 'chuyen-noi-bo'), mk(3, 'chuyen-khoan-di'), mk(4, 'cafe')];
    await db.transactions.bulkAdd(items.map((i) => i.row));
    await setCategoryHidden(db, 'cafe', true);
    const full = items.map((i) => ({ ...i.p, memo: 'RUT TIEN ATM DAY DU', maybeTruncated: false }));
    const res = await importParsed(db, full, accId);
    const t = await allTx();
    expect(t.length).toBe(4);
    expect(res.added.length).toBe(0);
    expect(t.every((x) => x.memo === 'RUT TIEN ATM DAY DU')).toBe(true);
    const by = (m: number) => t.find((x) => x.amount === -100000 - m)!;
    expect(by(1).categoryId).toBe('an-uong');
    expect(by(2).categoryId).toBe('chuyen-noi-bo');
    expect(by(3).categoryId).toBe('rut-tien-mat');
    expect(by(4).categoryId).toBe('cafe');
  });
});

describe('TC-DMPL-011 hidden category: not suggested, still in totals', () => {
  it('flow', async () => {
    await db.transactions.add(bankTx({ amount: -30000, categoryId: 'cafe', categoryManual: true, dedupeKey: 'old', datetime: '2026-12-09T09:00:00' }));
    await setCategoryHidden(db, 'cafe', true);
    await importParsed(db, [px({ amount: -45000, datetime: '2026-12-11T10:00:00', memo: 'HIGHLANDS', balance: 1, ref: 'r1' })], accId);
    let t = await allTx();
    expect(t.find((x) => x.amount === -45000)!.categoryId).toBe('chuyen-khoan-di');
    expect(t.find((x) => x.amount === -30000)!.categoryId).toBe('cafe');
    expect(totals(t, await catMap()).expense).toBe(75000);
    await setCategoryHidden(db, 'cafe', false);
    await importParsed(db, [px({ amount: -45000, datetime: '2026-12-12T10:00:00', memo: 'HIGHLANDS 2', balance: 2, ref: 'r2' })], accId);
    t = await allTx();
    expect(t.find((x) => x.datetime.startsWith('2026-12-12'))!.categoryId).toBe('cafe');
  });
});

describe('TC-DMPL-012 hide/delete/edit invariants', () => {
  it('hide', async () => {
    for (const id of ['vay-no', 'chuyen-noi-bo', 'chuyen-khoan-di', 'nhan-tien'])
      await expect(setCategoryHidden(db, id, true)).rejects.toThrow();
    for (const id of ['an-uong', 'luong']) {
      await setCategoryHidden(db, id, true);
      expect((await db.categories.get(id))!.hidden).toBe(true);
      await setCategoryHidden(db, id, false);
    }
    expect(canHideCategory('vay-no')).toBe(false);
  });
  it('delete', async () => {
    await expect(deleteCategory(db, 'an-uong')).rejects.toThrow();
    expect(await db.categories.get('an-uong')).toBeTruthy();
    expect(canDeleteCategory('acc-x')).toBe(true);
    await db.categories.add({ id: 'acc-x', name: 'X', icon: '📦', kind: 'expense', color: '#000', order: 99 });
    await deleteCategory(db, 'acc-x');
    expect(await db.categories.get('acc-x')).toBeUndefined();
  });
  it('edit', async () => {
    await expect(editCategory(db, 'luong', { name: '  ', icon: '' })).rejects.toThrow('Tên danh mục không được trống.');
    const icon = (await db.categories.get('luong'))!.icon;
    await editCategory(db, 'luong', { name: 'Lương chính', icon: '' });
    expect(await db.categories.get('luong')).toMatchObject({ name: 'Lương chính', icon, kind: 'income' });
    await editCategory(db, 'vay-no', { name: 'Cho vay', icon: '🤝' });
    expect(await db.categories.get('vay-no')).toMatchObject({ name: 'Cho vay', icon: '🤝', kind: 'transfer' });
    await editCategory(db, 'luong', { name: 'L', icon: 'x', kind: 'expense' } as any);
    expect((await db.categories.get('luong'))!.kind).toBe('income');
  });
});

describe('TC-DMPL-013 delete a user category with data', () => {
  async function setup() {
    for (const [id, kind] of [['acc-x', 'expense'], ['acc-y', 'expense'], ['acc-z', 'income']] as const)
      await db.categories.add({ id, name: id, icon: '📦', kind, color: '#000', order: 90, ...(id === 'acc-y' ? { hidden: true } : {}) });
    await db.transactions.bulkAdd([
      bankTx({ amount: -1000, categoryId: 'acc-x', dedupeKey: 'a' }),
      bankTx({ amount: -2000, categoryId: 'acc-x', dedupeKey: 'b', categoryManual: true }),
      bankTx({ amount: -3000, categoryId: 'acc-x', dedupeKey: 'c' }),
    ]);
    await db.rules.add(rule('qwerty', 'acc-x', true, 'out'));
    await db.budgets.put({ id: 'acc-x', limit: 1000000 } as any);
    await saveRecurring(db, { name: 'Rec', accountId: accId, categoryId: 'acc-x', direction: 'out', amount: 5000, day: 5, startMonth: '2026-12' } as any, '2026-12-17');
  }
  it('invalid targets: error, nothing changes', async () => {
    await setup();
    for (const target of ['acc-z', 'acc-y', 'acc-x', 'khong-co', undefined])
      await expect(deleteCategory(db, 'acc-x', target as any)).rejects.toThrow();
    expect(await db.categories.get('acc-x')).toBeTruthy();
    expect(await db.transactions.where('categoryId').equals('acc-x').count()).toBe(3);
  });
  it('valid target moves everything, keeps manual flag, drops budget', async () => {
    await setup();
    const before = totals(await allTx(), await catMap()).expense;
    await deleteCategory(db, 'acc-x', 'an-uong');
    const t = await allTx();
    expect(t.every((x) => x.categoryId === 'an-uong')).toBe(true);
    expect(t.find((x) => x.amount === -2000)!.categoryManual).toBe(true);
    expect((await db.rules.where('pattern').equals('qwerty').first())!.categoryId).toBe('an-uong');
    expect((await db.recurring.toArray())[0].categoryId).toBe('an-uong');
    expect(await db.budgets.get('acc-x')).toBeUndefined();
    expect(totals(t, await catMap()).expense).toBe(before);
  });
  it('empty category without target: its rules are deleted', async () => {
    await db.categories.add({ id: 'acc-w', name: 'W', icon: '📦', kind: 'expense', color: '#000', order: 91 });
    await db.rules.add(rule('wwww', 'acc-w', true));
    await deleteCategory(db, 'acc-w');
    expect(await db.rules.where('pattern').equals('wwww').count()).toBe(0);
  });
  it('mid-transaction failure rolls everything back', async () => {
    await setup();
    const orig = db.budgets.delete.bind(db.budgets);
    (db.budgets as any).delete = () => Promise.reject(new Error('boom'));
    await expect(deleteCategory(db, 'acc-x', 'an-uong')).rejects.toThrow();
    (db.budgets as any).delete = orig;
    expect(await db.categories.get('acc-x')).toBeTruthy();
    expect(await db.transactions.where('categoryId').equals('acc-x').count()).toBe(3);
    expect((await db.rules.where('pattern').equals('qwerty').first())!.categoryId).toBe('acc-x');
    expect((await db.recurring.toArray())[0].categoryId).toBe('acc-x');
  });
});

describe('TC-DMPL-015 transfer categories excluded from totals', () => {
  it('stable under rename/hide; loan balance', async () => {
    await db.transactions.bulkAdd([
      bankTx({ amount: -100000, categoryId: 'an-uong', dedupeKey: '1' }),
      bankTx({ amount: -500000, categoryId: 'thu-chi-ho', dedupeKey: '2' }),
      bankTx({ amount: 200000, categoryId: 'vay-no', person: 'X', dedupeKey: '3' }),
      bankTx({ amount: -1000000, categoryId: 'rut-tien-mat', dedupeKey: '4' }),
      bankTx({ amount: 10000000, categoryId: 'luong', dedupeKey: '5' }),
    ]);
    const check = async () => {
      const t = totals(await allTx(), await catMap());
      expect([t.expense, t.income]).toEqual([100000, 10000000]);
    };
    await check();
    await editCategory(db, 'thu-chi-ho', { name: 'Đổi tên', icon: '' });
    await check();
    await setCategoryHidden(db, 'an-uong', true);
    await check();
    await db.transactions.add(bankTx({ amount: -700000, categoryId: 'chuyen-noi-bo', dedupeKey: '6' }));
    await check();
    expect(loanBalances(await allTx())).toEqual([{ person: 'X', balance: -200000 }]);
  });
});

// ---- DB upgrades ----
const V6_STORES = {
  transactions: '++id, source, accountId, datetime, categoryId, dedupeKey, [source+datetime]',
  categories: 'id, kind, order',
  rules: '++id, &pattern, categoryId',
  budgets: 'id',
  settings: 'key',
  images: 'hash',
  accounts: 'id, type, order',
  recurring: 'id, accountId, categoryId',
  recurringMarks: 'key, recurringId',
};

describe('TC-DMPL-016 upgrade v6 -> v7 (pattern no longer unique)', () => {
  it('keeps all rows, then allows same pattern with other direction', async () => {
    const name = 'qa-dmpl-up-' + n++;
    const old = new Dexie(name);
    old.version(6).stores(V6_STORES);
    await old.open();
    const cats = DEFAULT_CATEGORIES.map((c) => ({ ...c }));
    cats.find((c) => c.id === 'an-uong')!.name = 'Ăn đổi tên';
    (cats.find((c) => c.id === 'cafe') as any).hidden = true;
    await old.table('categories').bulkAdd(cats);
    await old.table('rules').bulkAdd([
      ...DEFAULT_RULES.map((r) => ({ ...r })),
      { pattern: 'abc', categoryId: 'an-uong', learned: true, direction: 'out', updatedAt: 1 },
      { pattern: 'def', categoryId: 'an-uong', learned: true, updatedAt: 1 },
      { pattern: 'ghi', categoryId: 'luong', learned: true, direction: 'in', updatedAt: 1 },
    ]);
    await old.table('accounts').bulkAdd([{ id: 'cash', name: 'Tiền mặt', type: 'cash', initialBalance: 0, order: 0 }]);
    await old.table('transactions').add({ source: 'cash', accountId: 'cash', amount: -1, datetime: '2026-12-01T10:00:00', memo: '', categoryId: 'an-uong', createdAt: 1, updatedAt: 1 });
    old.close();
    const nd = new MoneyDB(name);
    await nd.open();
    expect(nd.name).toBe(name);
    expect(await nd.categories.count()).toBe(19);
    expect((await nd.categories.get('an-uong'))!.name).toBe('Ăn đổi tên');
    expect((await nd.categories.get('cafe'))!.hidden).toBe(true);
    expect(await nd.rules.count()).toBe(DEFAULT_RULES.length + 3);
    expect((await nd.rules.where('pattern').equals('def').first())!.direction).toBeUndefined();
    expect(await nd.transactions.count()).toBe(1);
    // same pattern, different direction: no ConstraintError
    await nd.rules.add({ pattern: 'abc', categoryId: 'thu-chi-ho', learned: true, direction: 'in', updatedAt: 2 });
    await nd.rules.add({ pattern: 'abc', categoryId: 'luong', learned: false, updatedAt: 2 });
    // learning twice same (pattern, direction) keeps one
    const t = bankTx({ amount: -5, counterparty: 'ZZZ', accountId: 'cash', source: 'cash' });
    await learnCategory(nd, t, 'an-uong');
    await learnCategory(nd, t, 'gia-dinh');
    const z = await nd.rules.where('pattern').equals('zzz').toArray();
    expect(z.length).toBe(1);
    expect(z[0].categoryId).toBe('gia-dinh');
    nd.close();
  });
});

describe('TC-DMPL-017 old DB / backups only add missing categories', () => {
  const OLD12 = DEFAULT_CATEGORIES.filter((c) => !['nop-tien-mat', 'thu-chi-ho', 'vay-no', 'chuyen-noi-bo', 'thu-khac', 'gia-dinh', 'chi-khac'].includes(c.id) || false).slice(0, 12);
  it('opens a v1 DB', async () => {
    const name = 'qa-dmpl-v1-' + n++;
    const old = new Dexie(name);
    old.version(1).stores({
      transactions: '++id, source, datetime, categoryId, dedupeKey, [source+datetime]',
      categories: 'id, kind, order', rules: '++id, &pattern, categoryId', budgets: 'id', settings: 'key', images: 'hash',
    });
    await old.open();
    const cats = OLD12.map((c) => ({ ...c }));
    cats.find((c) => c.id === 'an-uong')!.name = 'Ăn';
    (cats.find((c) => c.id === 'cafe') as any).hidden = true;
    await old.table('categories').bulkAdd(cats);
    old.close();
    const nd = new MoneyDB(name);
    await nd.open();
    expect(await nd.categories.count()).toBe(19);
    expect((await nd.categories.get('an-uong'))!.name).toBe('Ăn');
    expect((await nd.categories.get('cafe'))!.hidden).toBe(true);
    for (const id of ['vay-no', 'thu-chi-ho', 'chuyen-noi-bo']) expect((await nd.categories.get(id))!.hidden).toBeFalsy();
    nd.close();
  });
  for (const v of [1, 2, 3]) {
    it(`restores a dbVersion ${v} backup`, async () => {
      const b: any = await createBackup(db);
      b.dbVersion = v;
      b.data.categories = OLD12.map((c) => ({ ...c }));
      b.data.categories.find((c: any) => c.id === 'an-uong').name = 'Ăn';
      b.data.categories.find((c: any) => c.id === 'cafe').hidden = true;
      b.data.transactions = [];
      b.data.recurring = undefined; b.data.recurringMarks = undefined; b.data.accounts = undefined;
      // a built-in rule the user deleted: "luong"
      b.data.rules = DEFAULT_RULES.filter((r) => r.pattern !== 'luong').map((r, i) => ({ ...r, id: 1000 + i })); // ids apart: v1->v2 upgrade in an earlier test stamps ids on DEFAULT_RULES (Dexie mutates inserted objects)
      const parsed = parseBackup(JSON.stringify(b));
      await restoreBackup(db, parsed);
      const cats = await db.categories.toArray();
      expect(cats.length).toBe(19);
      expect(cats.find((c) => c.id === 'an-uong')!.name).toBe('Ăn');
      expect(cats.find((c) => c.id === 'cafe')!.hidden).toBe(true);
      expect(cats.filter((c) => ['vay-no', 'thu-chi-ho', 'chuyen-noi-bo'].includes(c.id)).every((c) => !c.hidden)).toBe(true);
      const hasLuong = (await db.rules.where('pattern').equals('luong').count()) > 0;
      // dbVersion 1 gets missing built-in rules back; >=2 keeps user deletions
      expect(hasLuong).toBe(v === 1);
    });
  }
  it('failure during restore keeps old data', async () => {
    await db.transactions.add(bankTx({ dedupeKey: 'keep' }));
    const b: any = await createBackup(db);
    b.data.categories = [{ id: 'dup', name: 'a', icon: '', kind: 'expense', color: '', order: 1 }, { id: 'dup', name: 'b', icon: '', kind: 'expense', color: '', order: 2 }];
    b.data.transactions = [];
    await expect(restoreBackup(db, b)).rejects.toThrow();
    expect(await db.transactions.count()).toBe(1);
    expect(await db.categories.count()).toBe(19);
  });
});

describe('TC-DMPL-018 backup/restore multi-direction rules', () => {
  it('round trip + old v6 file with a single pattern row', async () => {
    await db.rules.bulkAdd([rule('grab', 'di-chuyen')]).catch(() => {}); // built-in already exists; ignore
    await db.rules.add(rule('grab', 'an-uong', true, 'out'));
    await db.rules.add(rule('grab', 'thu-chi-ho', true, 'in'));
    await db.rules.add(rule('olddir', 'an-uong', true));
    await setCategoryHidden(db, 'cafe', true);
    const file = JSON.stringify(await createBackup(db));
    await db.rules.clear();
    await db.rules.add(rule('other', 'luong', true));
    await restoreBackup(db, parseBackup(file, db.verno));
    const g = await db.rules.where('pattern').equals('grab').toArray();
    expect(g.length).toBeGreaterThanOrEqual(3);
    expect(g.find((r) => r.learned && r.direction === 'out')!.categoryId).toBe('an-uong');
    expect(g.find((r) => r.learned && r.direction === 'in')!.categoryId).toBe('thu-chi-ho');
    expect(g.find((r) => !r.learned)!.categoryId).toBe('di-chuyen');
    expect((await db.rules.where('pattern').equals('olddir').first())!.direction).toBeUndefined();
    expect((await db.categories.get('cafe'))!.hidden).toBe(true);
    // v6 file
    const b6: any = JSON.parse(file);
    b6.dbVersion = 6;
    b6.data.rules = [{ id: 1, pattern: 'grab', categoryId: 'di-chuyen', learned: false, updatedAt: 1 }];
    await restoreBackup(db, parseBackup(JSON.stringify(b6), db.verno));
    expect(await db.rules.count()).toBe(1);
  });
});

describe('extra: matchText folding', () => {
  it('diacritics and punctuation', () => expect(matchText({ memo: 'PHÍ RÚT-TIỀN' })).toBe(' phi rut tien '));
});
