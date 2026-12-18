// Several purposes per account, stored in the existing `purpose` text as "A, B" (no schema change).
import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach } from 'vitest';
import { MoneyDB } from '../src/core/db';
import { createAccount, joinPurposes, parsePurposes, PURPOSES } from '../src/core/accounts';

describe('purposes', () => {
  it('built-in list has no "Khác" (typing your own replaces it)', () => {
    expect(PURPOSES).toEqual(['Chi tiêu', 'Nhận lương', 'Tiết kiệm']);
  });
  it('parse: old single values, comma lists, blanks', () => {
    expect(parsePurposes(undefined)).toEqual([]);
    expect(parsePurposes('Khác')).toEqual(['Khác']);
    expect(parsePurposes(' Chi tiêu ,Tiết kiệm,, ')).toEqual(['Chi tiêu', 'Tiết kiệm']);
  });
  it('parse drops duplicates in stored text (any case), keeping the first spelling', () => {
    expect(parsePurposes('Quỹ, quỹ ,Chi tiêu')).toEqual(['Quỹ', 'Chi tiêu']);
  });
  it('join: trims, splits typed commas, drops duplicates (any case), empty → undefined', () => {
    expect(joinPurposes(['Chi tiêu', ' Quỹ du lịch ', 'chi tiêu'])).toBe('Chi tiêu, Quỹ du lịch');
    expect(joinPurposes(['A, B', 'b'])).toBe('A, B');
    expect(joinPurposes([' ', ''])).toBeUndefined();
  });
});

describe('createAccount stores several purposes', () => {
  let db: MoneyDB;
  let n = 0;
  beforeEach(async () => {
    db = new MoneyDB('purposes-' + n++);
    await db.open();
  });
  it('keeps them as one comma-separated text', async () => {
    const a = await createAccount(db, { bankId: 'vcb', name: 'VCB', initialBalance: 0, purpose: joinPurposes(['Nhận lương', 'Tiết kiệm']) });
    expect((await db.accounts.get(a.id))!.purpose).toBe('Nhận lương, Tiết kiệm');
  });
});
