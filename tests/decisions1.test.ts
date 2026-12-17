// Decisions of 17/12/2026 ("Làm theo đề xuất"), batch 1: small rule changes.
// Source: section "Quyết định của người dùng" in qa/ba/*.md.
import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach } from 'vitest';
import { MoneyDB } from '../src/core/db';
import { suggestCategory } from '../src/core/categorize';
import { DEFAULT_CATEGORIES, LOAN_CATEGORY, WITHDRAW_CATEGORY } from '../src/core/categories';
import { budgetStatus, loanBalances } from '../src/core/stats';
import { followMonth, parseMoney } from '../src/ui/format';
import { importParsed } from '../src/core/importer';
import type { ParsedTx } from '../src/core/vcbParser';
import type { Category, Rule, Transaction } from '../src/core/types';

const kinds = new Map(DEFAULT_CATEGORIES.map((c) => [c.id, c.kind]));
const kindOf = (id: string) => kinds.get(id);
const FB = { expense: 'chuyen-khoan-di', income: 'nhan-tien' };
const rule = (pattern: string, categoryId: string, extra: Partial<Rule> = {}): Rule => ({
  pattern, categoryId, learned: false, updatedAt: 0, ...extra,
});

describe('C3: learned rule without direction pointing to a transfer category', () => {
  it('is ignored (old data), so it cannot hide real spending', () => {
    const rules = [rule('nguyen van a', 'thu-chi-ho', { learned: true })];
    expect(suggestCategory({ counterparty: 'NGUYEN VAN A', memo: 'tien an', amount: -50000 }, rules, FB, kindOf)).toBe(FB.expense);
    expect(suggestCategory({ counterparty: 'NGUYEN VAN A', memo: 'tien an', amount: 50000 }, rules, FB, kindOf)).toBe(FB.income);
  });
  it('a learned rule without direction to an expense category still applies', () => {
    const rules = [rule('pho bo', 'an-uong', { learned: true })];
    expect(suggestCategory({ memo: 'PHO BO HA NOI', amount: -45000 }, rules, FB, kindOf)).toBe('an-uong');
  });
  it('a learned rule WITH direction to a transfer category still applies', () => {
    const rules = [rule('nguyen van a', 'thu-chi-ho', { learned: true, direction: 'in' })];
    expect(suggestCategory({ counterparty: 'NGUYEN VAN A', memo: 'x', amount: 50000 }, rules, FB, kindOf)).toBe('thu-chi-ho');
  });
});

describe('C5: ATM fee is spending, not a cash withdrawal', () => {
  const rules = [rule('atm', WITHDRAW_CATEGORY), rule('rut tien', WITHDRAW_CATEGORY)];
  it('memo with "phí" is not put in Rút tiền mặt', () => {
    expect(suggestCategory({ memo: 'Thu phí rút tiền ATM', amount: -3300 }, rules, FB, kindOf)).toBe(FB.expense);
    expect(suggestCategory({ memo: 'PHI RUT TIEN ATM', amount: -1100 }, rules, FB, kindOf)).toBe(FB.expense);
  });
  it('a plain withdrawal still is', () => {
    expect(suggestCategory({ memo: 'Rút tiền ATM 123', amount: -2000000 }, rules, FB, kindOf)).toBe(WITHDRAW_CATEGORY);
  });
  it('"phi" only as a whole word', () => {
    expect(suggestCategory({ memo: 'ATM PHILIPS', amount: -500000 }, rules, FB, kindOf)).toBe(WITHDRAW_CATEGORY);
  });
});

describe('R2: parseMoney reads "1tr5" and a currency suffix', () => {
  it('reads unit + trailing digits', () => {
    expect(parseMoney('1tr5')).toBe(1_500_000);
    expect(parseMoney('2tr3')).toBe(2_300_000);
    expect(parseMoney('1tr25')).toBe(1_250_000);
    expect(parseMoney('1k5')).toBe(1_500);
  });
  it('reads đ / vnd suffix', () => {
    expect(parseMoney('500.000đ')).toBe(500_000);
    expect(parseMoney('500,000 VND')).toBe(500_000);
    expect(parseMoney('50kđ')).toBe(50_000);
  });
  it('still rejects garbage', () => {
    expect(parseMoney('abc')).toBeNaN();
    expect(parseMoney('1tr5tr')).toBeNaN();
  });
});

describe('R3: only spending above the limit is "over"', () => {
  const cats = new Map<string, Category>(DEFAULT_CATEGORIES.map((c) => [c.id, c]));
  const tx = (amount: number): Transaction => ({
    source: 'cash', accountId: 'cash', amount, datetime: '2026-12-10T12:00:00', memo: '', categoryId: 'an-uong', createdAt: 0, updatedAt: 0,
  });
  it('exactly at the limit is not over; one đồng more is', () => {
    expect(budgetStatus([tx(-100000)], [{ id: 'an-uong', limit: 100000 }], cats)[0].over).toBe(false);
    expect(budgetStatus([tx(-100001)], [{ id: 'an-uong', limit: 100000 }], cats)[0].over).toBe(true);
  });
});

describe('A5: Sổ nợ groups names that differ only by case/spaces', () => {
  const loan = (person: string, amount: number, datetime: string): Transaction => ({
    source: 'cash', accountId: 'cash', amount, datetime, memo: '', categoryId: LOAN_CATEGORY, person, createdAt: 0, updatedAt: 0,
  });
  it('"Anh Nam", "anh  nam ", "ANH NAM" are one person; newest spelling shown', () => {
    const r = loanBalances([
      loan('Anh Nam', -500000, '2026-12-01T10:00:00'),
      loan('anh  nam ', 200000, '2026-12-05T10:00:00'),
      loan('ANH NAM', -100000, '2026-12-03T10:00:00'),
    ]);
    expect(r).toEqual([{ person: 'anh nam', balance: 400000 }]);
  });
  it('different diacritics stay different people', () => {
    const r = loanBalances([loan('Nam', -100000, '2026-12-01T10:00:00'), loan('Năm', -200000, '2026-12-01T10:00:00')]);
    expect(r).toHaveLength(2);
  });
});

describe('R5: follow the new month when the app comes back', () => {
  it('moves on when viewing what was the current month', () => {
    expect(followMonth('2026-12', '2026-12', '2027-01')).toBe('2027-01');
  });
  it('keeps a month the user picked', () => {
    expect(followMonth('2026-10', '2026-12', '2027-01')).toBe('2026-10');
  });
  it('no change within the same month', () => {
    expect(followMonth('2026-12', '2026-12', '2026-12')).toBe('2026-12');
  });
});

describe('I3: impossible dates are not saved, future dates are flagged', () => {
  let db: MoneyDB;
  let n = 0;
  beforeEach(async () => {
    db = new MoneyDB('dec1-' + n++);
    await db.open();
    await db.accounts.add({ id: 'acc-v', name: 'VCB', type: 'bank', bankId: 'vcb', number: '0123456789012', initialBalance: 0, order: 1 });
  });
  const p = (datetime: string, amount: number, balance: number): ParsedTx => ({
    account: '0123456789012', amount, datetime, balance, ref: 'MBVCB.' + datetime, memo: 'x', counterparty: '', maybeTruncated: false,
  });
  it('drops 31/02 and month 13, counts them, keeps the rest', async () => {
    const r = await importParsed(db, [p('2026-02-31T10:00:00', -1000, 9000), p('2026-13-01T10:00:00', -1000, 8000), p('2026-12-01T10:00:00', -1000, 7000)], 'acc-v');
    expect(r.badDates).toBe(2);
    expect(r.added).toHaveLength(1);
    expect(await db.transactions.count()).toBe(1);
  });
  it('a date after today is saved but counted as future', async () => {
    const r = await importParsed(db, [p('2099-01-01T10:00:00', -1000, 9000)], 'acc-v');
    expect(r.added).toHaveLength(1);
    expect(r.future).toBe(1);
  });
});
