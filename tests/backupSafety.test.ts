// Q5/Q7/Q8 of "Nhắc sao lưu" (qa/ba/nhac-sao-luu.md §9.1): broken createdAt, export of fewer
// transactions than the last backup, restore bookkeeping.
import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach } from 'vitest';
import { MoneyDB } from '../src/core/db';
import { createBackup, parseBackup, restoreBackup } from '../src/core/backup';
import { exportDecision, oldestCreatedAt, repairCreatedAt, isValidCreatedAt } from '../src/core/reminder';

(globalThis as any).CustomEvent ??= class<T> extends Event {
  detail: T;
  constructor(type: string, init?: CustomEventInit<T>) {
    super(type, init);
    this.detail = init?.detail as T;
  }
};

const DAY = 24 * 60 * 60 * 1000;
const now = Date.UTC(2026, 11, 16);
const tx = (createdAt: unknown) => ({
  source: 'cash' as const,
  accountId: 'cash',
  amount: -1000,
  datetime: '2026-12-15T10:00:00',
  memo: '',
  categoryId: 'an-uong',
  createdAt: createdAt as number,
  updatedAt: 0,
});

let db: MoneyDB;
let n = 0;
beforeEach(async () => {
  db = new MoneyDB('safety-' + n++);
  await db.open();
});

describe('Q7: broken createdAt', () => {
  it('valid = finite number, not before 2020, not more than a day in the future', () => {
    expect(isValidCreatedAt(now - DAY, now)).toBe(true);
    expect(isValidCreatedAt(now + DAY / 2, now)).toBe(true);
    for (const bad of [undefined, null, NaN, 'abc', Infinity, 0, Date.UTC(2019, 0, 1), now + 2 * DAY])
      expect(isValidCreatedAt(bad, now)).toBe(false);
  });

  it('oldest createdAt ignores broken values; none valid -> null', () => {
    expect(oldestCreatedAt([tx(null), tx(now - 8 * DAY), tx(NaN)], now)).toBe(now - 8 * DAY);
    expect(oldestCreatedAt([tx(null), tx('x')], now)).toBeNull();
    expect(oldestCreatedAt([], now)).toBeNull();
  });

  it('repairCreatedAt stores the detection time on broken rows only', async () => {
    await db.transactions.bulkAdd([tx(undefined), tx(null), tx(now + 300 * DAY), tx(now - 3 * DAY)] as any);
    expect(await repairCreatedAt(db, now)).toBe(3);
    const all = await db.transactions.toArray();
    expect(all.map((t) => t.createdAt).sort()).toEqual([now - 3 * DAY, now, now, now].sort());
    expect(await repairCreatedAt(db, now + DAY)).toBe(0); // persisted: nothing left to repair
  });

  it('restoring a file with broken createdAt repairs it right away', async () => {
    await db.transactions.bulkAdd([tx(null), tx(now - 3 * DAY)] as any);
    const file = JSON.stringify(await createBackup(db));
    const other = new MoneyDB('safety-other-' + n++);
    await other.open();
    const before = Date.now();
    await restoreBackup(other, parseBackup(file, other.verno));
    const all = await other.transactions.toArray();
    expect(all.every((t) => isValidCreatedAt(t.createdAt, Date.now()))).toBe(true);
    expect(all.some((t) => t.createdAt >= before)).toBe(true);
  });
});

describe('Q8: exporting fewer transactions than the last backup', () => {
  it('0 transactions -> blocked; fewer than last -> warn; otherwise ok', () => {
    expect(exportDecision(0, null)).toBe('empty');
    expect(exportDecision(0, 50)).toBe('empty');
    expect(exportDecision(3, null)).toBe('ok'); // first export
    expect(exportDecision(49, 50)).toBe('fewer');
    expect(exportDecision(50, 50)).toBe('ok');
    expect(exportDecision(51, 50)).toBe('ok');
  });

  it('restore sets lastBackupTxCount to the number of transactions in the file', async () => {
    await db.transactions.bulkAdd([tx(now), tx(now), tx(now)] as any);
    const file = JSON.stringify(await createBackup(db));
    const other = new MoneyDB('safety-other-' + n++);
    await other.open();
    await other.settings.put({ key: 'lastBackupTxCount', value: 50 });
    await restoreBackup(other, parseBackup(file, other.verno));
    expect((await other.settings.get('lastBackupTxCount'))?.value).toBe(3);
  });
});

describe('BUG-04/05: a prepared backup file must match the data when delivered', () => {
  it('backupSignature changes on any add / edit / delete of backed-up data, not on settings', async () => {
    const { backupSignature } = await import('../src/core/backup');
    await db.transactions.bulkAdd([tx(now), tx(now)] as any);
    const s1 = await backupSignature(db);
    expect(await backupSignature(db)).toBe(s1);
    await db.settings.bulkPut([{ key: 'lastBackupAt', value: now }, { key: 'lastBackupTxCount', value: 2 }]);
    expect(await backupSignature(db)).toBe(s1); // recording a backup must not make it stale
    const id = await db.transactions.add({ ...tx(now), updatedAt: now } as any);
    const s2 = await backupSignature(db);
    expect(s2).not.toBe(s1);
    await db.transactions.update(id, { note: 'chỉ đổi ghi chú' });
    const s3 = await backupSignature(db);
    expect(s3).not.toBe(s2);
    await db.transactions.delete(id);
    const s4 = await backupSignature(db);
    expect(s4).not.toBe(s3);
    await db.accounts.update('cash', { initialBalance: 123 });
    expect(await backupSignature(db)).not.toBe(s4);
  });
});
