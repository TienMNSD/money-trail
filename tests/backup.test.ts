import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach } from 'vitest';
import { MoneyDB } from '../src/core/db';
import { createBackup, parseBackup, restoreBackup } from '../src/core/backup';
import { DEPOSIT_CATEGORY } from '../src/core/categories';

let db: MoneyDB;
let n = 0;
beforeEach(async () => {
  db = new MoneyDB('backup-' + n++);
  await db.open();
});

// Realistic createdAt: values before 2020 count as broken and are repaired on restore (Q7).
const base = { memo: '', createdAt: Date.UTC(2026, 11, 15), updatedAt: Date.UTC(2026, 11, 15) };

async function seed(d: MoneyDB) {
  await d.transactions.bulkAdd([
    { ...base, source: 'bank', accountId: 'vcb-0123', amount: -40000, datetime: '2026-12-15T12:53:41', categoryId: 'an-uong', account: '0123', balance: 1000, dedupeKey: '0123|2026-12-15T12:53:41|-40000' },
    { ...base, source: 'cash', accountId: 'cash', amount: -25000, datetime: '2026-12-15T18:22:00', categoryId: 'cafe', note: 'Cà phê', categoryManual: true },
  ]);
  await d.accounts.add({ id: 'vcb-0123', name: 'VCB •••0123', type: 'bank', bank: 'VCB', number: '0123', initialBalance: 0, order: 1 });
  await d.categories.add({ id: 'moi', name: 'Mới', icon: '🏷️', kind: 'expense', color: '#000', order: 100 });
  await d.rules.add({ pattern: 'grab food', categoryId: 'an-uong', learned: true, updatedAt: 1 });
  await d.budgets.put({ id: 'total', limit: 3000000 });
  await d.settings.put({ key: 'cashInitial', value: 500000 });
  await d.images.put({ hash: 'abc', importedAt: 1, found: 4 });
}

async function snapshot(d: MoneyDB) {
  return {
    transactions: await d.transactions.toArray(),
    categories: await d.categories.toArray(),
    rules: await d.rules.toArray(),
    budgets: await d.budgets.toArray(),
    // restoreBackup always sets these (app set up, just backed up, size of that backup); everything else must match.
    settings: (await d.settings.toArray()).filter((x) => !['onboardingDone', 'lastBackupAt', 'lastBackupTxCount'].includes(x.key)),
    images: await d.images.toArray(),
  };
}

describe('backup', () => {
  it('round-trips every table exactly (export -> JSON -> import into another DB)', async () => {
    await seed(db);
    const json = JSON.stringify(await createBackup(db));
    const other = new MoneyDB('backup-other-' + n++);
    await other.open();
    await restoreBackup(other, parseBackup(json));
    expect(await snapshot(other)).toEqual(await snapshot(db));
  });

  it('replaces existing data instead of merging', async () => {
    await seed(db);
    const backup = await createBackup(db);
    await db.transactions.add({ ...base, source: 'cash', amount: -1, datetime: '2026-12-16T00:00:00', categoryId: null });
    await db.budgets.put({ id: 'cafe', limit: 1 });
    await restoreBackup(db, backup);
    expect(await db.transactions.count()).toBe(2);
    expect(await db.budgets.get('cafe')).toBeUndefined();
  });

  it('reports counts in the parsed backup for the confirm dialog', async () => {
    await seed(db);
    const b = parseBackup(JSON.stringify(await createBackup(db)));
    expect(b.data.transactions).toHaveLength(2);
    expect(b.exportedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });

  it.each([
    ['not JSON', 'hello'],
    ['another app', JSON.stringify({ app: 'other', format: 1, data: {} })],
    ['missing tables', JSON.stringify({ app: 'money-trail', format: 1, dbVersion: 2, exportedAt: 'x', data: { transactions: [] } })],
    ['bad transaction', JSON.stringify({ app: 'money-trail', format: 1, dbVersion: 2, exportedAt: 'x', data: { transactions: [{ amount: 'x' }], categories: [], rules: [], budgets: [], settings: [], images: [] } })],
  ])('rejects invalid file: %s', (_name, text) => {
    expect(() => parseBackup(text)).toThrow();
  });

  it('uses the money-trail identifiers for the database and backup files', async () => {
    const { MoneyDB: DB } = await import('../src/core/db');
    expect(new DB().name).toBe('money-trail');
    expect((await createBackup(db)).app).toBe('money-trail');
  });

  it('rejects a backup from a newer app version', async () => {
    const b = await createBackup(db);
    expect(() => parseBackup(JSON.stringify({ ...b, dbVersion: db.verno + 1 }), db.verno)).toThrow();
    expect(() => parseBackup(JSON.stringify(b), db.verno)).not.toThrow();
  });

  it('leaves current data untouched if the restore fails midway', async () => {
    await seed(db);
    const before = await snapshot(db);
    const bad = await createBackup(db);
    // Duplicate primary key makes bulkAdd fail after the tables were cleared.
    bad.data.budgets = [{ id: 'x', limit: 1 }, { id: 'x', limit: 2 }];
    await expect(restoreBackup(db, bad)).rejects.toThrow();
    expect(await snapshot(db)).toEqual(before);
  });

  it('migrates a v1 backup: adds default categories/rules introduced in v2, keeps user edits', async () => {
    await seed(db);
    const b = await createBackup(db);
    const v1 = {
      ...b,
      dbVersion: 1,
      data: {
        ...b.data,
        categories: b.data.categories.filter((c) => c.id !== DEPOSIT_CATEGORY).map((c) => (c.id === 'an-uong' ? { ...c, name: 'Ăn' } : c)),
        rules: b.data.rules.filter((r) => r.pattern !== 'nop tien'),
      },
    };
    await restoreBackup(db, parseBackup(JSON.stringify(v1), db.verno));
    expect(await db.categories.get(DEPOSIT_CATEGORY)).toBeTruthy();
    expect(await db.rules.where('pattern').equals('nop tien').first()).toBeTruthy();
    expect((await db.categories.get('an-uong'))!.name).toBe('Ăn');
  });
});

describe('restore marks the app as set up', () => {
  it('restoring an old backup (no onboardingDone/lastBackupAt) does not bring the guide back', async () => {
    const b = await createBackup(db); // fresh DB: settings has no onboardingDone
    await db.settings.put({ key: 'onboardingDone', value: true });
    const before = Date.now();
    await restoreBackup(db, parseBackup(JSON.stringify(b), db.verno));
    expect((await db.settings.get('onboardingDone'))?.value).toBe(true);
    expect((await db.settings.get('lastBackupAt'))?.value).toBeGreaterThanOrEqual(before);
  });
});
