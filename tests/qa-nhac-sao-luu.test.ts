// QA – "Nhắc sao lưu" (qa/testcases/nhac-sao-luu.md). One it() per TC, named with the TC id.
// Unit: backupReminder + constants + Q7/Q8 helpers. Integration: backup/restore/repair with fake-indexeddb.
// UI cases (Home.tsx / BackupControls.tsx) are run in the Browser pane, see qa/reports/.
// Run 2 (2026-12-16, lần 2): TC-047 rewritten for Q7-3, TC-056 implemented, TC-064 / TC-065 added,
// plus unit checks of exportDecision backing the UI cases TC-052 / TC-053.
import 'fake-indexeddb/auto';
import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  BACKUP_REMIND_DAYS,
  BACKUP_SNOOZE_DAYS,
  backupReminder,
  exportDecision,
  isValidCreatedAt,
  oldestCreatedAt,
  repairCreatedAt,
} from '../src/core/reminder';
import { MoneyDB, getSetting, setSetting } from '../src/core/db';
import { createBackup, parseBackup, restoreBackup, type Backup } from '../src/core/backup';
import { BACKUP_FILE_NAME } from '../src/screens/BackupControls';
import type { Transaction } from '../src/core/types';

const DAY = 86_400_000;
const NOW = Date.UTC(2026, 11, 16);
const r = (now: number, firstDataAt: number | null, lastBackupAt: number | null, snoozeUntil: number | null) =>
  backupReminder({ now, firstDataAt, lastBackupAt, snoozeUntil });

let n = 0;
async function freshDb() {
  const d = new MoneyDB('qa-nsl-' + n++);
  await d.open();
  return d;
}

/** DS-CORE: cash + acc-test01 (fake numbers), 3 transactions; createdAt relative to `now`. */
async function seedCore(d: MoneyDB, now: number, oldest = now - 8 * DAY) {
  await d.accounts.put({ id: 'cash', name: 'Tiền mặt', type: 'cash', initialBalance: 500000, order: 0 });
  await d.accounts.add({ id: 'acc-test01', name: 'VCB •••9012', type: 'bank', bankId: 'vcb', number: '0123456789012', initialBalance: 1000000, order: 1 });
  const tx: Transaction[] = [
    { source: 'bank', accountId: 'acc-test01', amount: -40000, datetime: '2026-12-15T12:53:41', categoryId: 'an-uong', account: '0123456789012', balance: 1332218, dedupeKey: '0123456789012|2026-12-15T12:53:41|-40000', memo: 'NGUYEN VAN A chuyen tien', createdAt: oldest, updatedAt: oldest },
    { source: 'bank', accountId: 'acc-test01', amount: 150000, datetime: '2026-12-15T12:39:44', categoryId: 'nhan-tien', account: '0123456789012', balance: 1372218, dedupeKey: '0123456789012|2026-12-15T12:39:44|150000', memo: 'Tien gui xe', createdAt: now - 2 * DAY, updatedAt: now - 2 * DAY },
    { source: 'cash', accountId: 'cash', amount: -25000, datetime: '2026-12-15T18:22:00', categoryId: 'cafe', note: 'Cà phê', categoryManual: true, memo: '', createdAt: now - DAY, updatedAt: now - DAY },
  ] as Transaction[];
  await d.transactions.bulkAdd(tx);
  await d.budgets.put({ id: 'total', limit: 3000000 });
}

async function snapshotAll(d: MoneyDB) {
  return {
    transactions: await d.transactions.toArray(),
    categories: await d.categories.toArray(),
    rules: await d.rules.toArray(),
    budgets: await d.budgets.toArray(),
    settings: await d.settings.toArray(),
    images: await d.images.toArray(),
    accounts: await d.accounts.toArray(),
  };
}

/** Home.tsx now computes firstDataAt with oldestCreatedAt(all, Date.now()). */
const firstDataAtLikeHome = (all: Transaction[]) => oldestCreatedAt(all, Date.now());

describe('QA nhắc sao lưu – Unit (backupReminder)', () => {
  it('TC-NSL-001 hằng số 7 ngày / 3 ngày', () => {
    expect(BACKUP_REMIND_DAYS).toBe(7);
    expect(BACKUP_SNOOZE_DAYS).toBe(3);
  });

  it('TC-NSL-002 không có giao dịch thì không nhắc ở cả 12 tổ hợp', () => {
    let count = 0;
    for (const last of [null, NOW - 30 * DAY, NOW + 300 * DAY])
      for (const snooze of [null, NOW - DAY, NOW + DAY, NOW + 300 * DAY]) {
        expect(r(NOW, null, last, snooze)).toBeNull();
        count++;
      }
    expect(count).toBe(12);
  });

  it('TC-NSL-003 chưa sao lưu: ranh giới 7 ngày từ giao dịch đầu', () => {
    expect(r(NOW, NOW - 6 * DAY, null, null)).toBeNull();
    expect(r(NOW, NOW - 7 * DAY + 1, null, null)).toBeNull();
    expect(r(NOW, NOW - 7 * DAY, null, null)).toEqual({ days: 7, never: true });
    expect(r(NOW, NOW - 8 * DAY, null, null)).toEqual({ days: 8, never: true });
    expect(r(NOW, NOW - 400 * DAY, null, null)).toEqual({ days: 400, never: true });
  });

  it('TC-NSL-004 đã sao lưu: ranh giới đúng 7 × 24 giờ', () => {
    const f = NOW - 100 * DAY;
    expect(r(NOW, f, NOW - 7 * DAY, null)).toEqual({ days: 7, never: false });
    expect(r(NOW, f, NOW - 7 * DAY + 1, null)).toBeNull();
    expect(r(NOW, f, NOW - 7 * DAY + 60_000, null)).toBeNull();
    expect(r(NOW, f, NOW - 3 * DAY, null)).toBeNull();
  });

  it('TC-NSL-005 làm tròn xuống theo 24 giờ trọn (không theo ngày lịch)', () => {
    const f = NOW - 100 * DAY;
    expect(r(NOW, f, NOW - (8 * DAY - 1), null)).toEqual({ days: 7, never: false });
    expect(r(NOW, f, NOW - (13 * DAY + 23 * 3_600_000), null)).toEqual({ days: 13, never: false });
    const mon23 = Date.UTC(2026, 11, 7, 23);
    const nextMon22 = Date.UTC(2026, 11, 14, 22);
    expect(r(nextMon22, nextMon22 - 100 * DAY, mon23, null)).toBeNull();
  });

  it('TC-NSL-006 lastBackupAt hợp lệ được dùng kể cả khi cũ hơn giao dịch đầu', () => {
    expect(r(NOW, NOW - 2 * DAY, NOW - 30 * DAY, null)).toEqual({ days: 30, never: false });
  });

  it('TC-NSL-007 lastBackupAt = now hợp lệ; now + 1 ms bị bỏ qua', () => {
    expect(r(NOW, NOW - 30 * DAY, NOW, null)).toBeNull();
    expect(r(NOW, NOW - 30 * DAY, NOW + 1, null)).toEqual({ days: 30, never: false });
  });

  it('TC-NSL-008 ranh giới thời gian "Để sau"', () => {
    const f = NOW - 100 * DAY;
    const l = NOW - 30 * DAY;
    const shown = { days: 30, never: false };
    expect(r(NOW, f, l, NOW + 1)).toBeNull();
    expect(r(NOW, f, l, NOW)).toEqual(shown);
    expect(r(NOW, f, l, NOW - 100 * DAY)).toEqual(shown);
    expect(r(NOW, f, l, NOW + 3 * DAY)).toBeNull();
    expect(r(NOW, f, l, NOW + 3 * DAY + 1)).toEqual(shown);
    expect(r(NOW, f, l, NOW + 2 * DAY)).toBeNull();
  });

  it('TC-NSL-009 "Để sau" lúc T0 hết hạn sau đúng 3 ngày', () => {
    const T0 = NOW;
    const f = T0 - 8 * DAY;
    const snooze = T0 + 3 * DAY;
    expect(r(T0, f, null, snooze)).toBeNull();
    expect(r(T0 + 3 * DAY - 60_000, f, null, snooze)).toBeNull();
    expect(r(T0 + 3 * DAY, f, null, snooze)).toEqual({ days: 11, never: true });
  });

  it('TC-NSL-010 snooze +300 ngày bị bỏ qua', () => {
    expect(r(NOW, NOW - 30 * DAY, null, NOW + 300 * DAY)).toEqual({ days: 30, never: true });
  });

  it('TC-NSL-011 lastBackupAt +300 ngày bị bỏ qua, never = false', () => {
    expect(r(NOW, NOW - 30 * DAY, NOW + 300 * DAY, null)).toEqual({ days: 30, never: false });
  });

  it('TC-NSL-012 đồng hồ lùi: firstDataAt ở tương lai không gây lỗi', () => {
    expect(() => r(NOW, NOW + 5 * DAY, null, null)).not.toThrow();
    expect(r(NOW, NOW + 5 * DAY, null, null)).toBeNull();
    expect(r(NOW, NOW + 5 * DAY, NOW + DAY, null)).toBeNull();
  });

  it('TC-NSL-013 tên file sao lưu cố định', () => {
    expect(BACKUP_FILE_NAME).toBe('money-trail-sao-luu.json');
  });

  it('TC-NSL-065 tính giao dịch cũ nhất bỏ qua createdAt hỏng', () => {
    const c = (...v: unknown[]) => v.map((createdAt) => ({ createdAt }));
    const cases: [unknown[], number | null][] = [
      [[NOW - 10 * DAY, undefined], NOW - 10 * DAY],
      [[NOW - 10 * DAY, NaN, 'abc', null], NOW - 10 * DAY],
      [[NOW - 10 * DAY, 0, Date.UTC(2019, 5, 1)], NOW - 10 * DAY],
      [[NOW - 10 * DAY, NOW + 300 * DAY], NOW - 10 * DAY],
      [[NOW - 3 * DAY, NOW + DAY], NOW - 3 * DAY],
      [[NOW + DAY], NOW + DAY],
      [[], null],
    ];
    for (const [vals, want] of cases) expect(oldestCreatedAt(c(...vals), NOW), JSON.stringify(vals)).toBe(want);
    let only!: number | null;
    expect(() => (only = oldestCreatedAt(c(undefined, NaN), NOW))).not.toThrow();
    expect(Number.isNaN(only)).toBe(false);
    expect(backupReminder({ now: NOW, firstDataAt: only, lastBackupAt: null, snoozeUntil: null })).toBeNull();
    // isValidCreatedAt boundaries behind Q7-1 (2020 boundary tested ≥ 1 day away, see TC-064 note)
    expect(isValidCreatedAt(NOW + DAY, NOW)).toBe(true);
    expect(isValidCreatedAt(NOW + DAY + 1, NOW)).toBe(false);
    expect(isValidCreatedAt('1765843200000', NOW)).toBe(false);
    expect(isValidCreatedAt(-Infinity, NOW)).toBe(false);
  });

  it('TC-NSL-052 [bổ sung vitest] exportDecision: ngưỡng K < P', () => {
    expect(exportDecision(50, 50)).toBe('ok');
    expect(exportDecision(51, 50)).toBe('ok');
    expect(exportDecision(49, 50)).toBe('fewer');
    expect(exportDecision(1, 2)).toBe('fewer');
    expect(exportDecision(1, null)).toBe('ok');
  });

  it('TC-NSL-053 [bổ sung vitest] exportDecision: 0 giao dịch luôn bị chặn', () => {
    expect(exportDecision(0, 50)).toBe('empty');
    expect(exportDecision(0, null)).toBe('empty');
    expect(exportDecision(0, 0)).toBe('empty');
  });
});

describe('QA nhắc sao lưu – Integration (backup / restore)', () => {
  afterEach(() => vi.useRealTimers());

  it('TC-NSL-014 khôi phục thành công ghi lastBackupAt = now, onboardingDone = true, hết nhắc (file mới và file cũ)', async () => {
    const db = await freshDb();
    const now = Date.now();
    await seedCore(db, now);
    await setSetting('lastBackupAt', now - 30 * DAY, db);
    const fileA = await createBackup(db);
    const fileB: Backup = JSON.parse(JSON.stringify(fileA));
    fileB.data.settings = fileB.data.settings.filter((s) => s.key !== 'lastBackupAt' && s.key !== 'onboardingDone');
    expect(fileB.data.settings.some((s) => s.key === 'lastBackupAt')).toBe(false);

    for (const file of [fileA, fileB]) {
      await setSetting('lastBackupAt', now - 30 * DAY, db);
      const before = Date.now();
      await restoreBackup(db, parseBackup(JSON.stringify(file), db.verno));
      const last = await getSetting<number | null>('lastBackupAt', null, db);
      expect(last).not.toBeNull();
      expect(last!).toBeGreaterThanOrEqual(before);
      expect(last!).toBeLessThanOrEqual(Date.now());
      expect(await getSetting('onboardingDone', false, db)).toBe(true);
      const all = await db.transactions.toArray();
      expect(all).toHaveLength(3);
      const snooze = await getSetting<number | null>('backupSnoozeUntil', null, db);
      expect(backupReminder({ now: Date.now(), firstDataAt: firstDataAtLikeHome(all), lastBackupAt: last, snoozeUntil: snooze })).toBeNull();
    }
  });

  it('TC-NSL-015 khôi phục lỗi giữa chừng không đổi lastBackupAt và dữ liệu', async () => {
    const db = await freshDb();
    const now = Date.now();
    await seedCore(db, now);
    await setSetting('lastBackupAt', now - 30 * DAY, db);
    await setSetting('backupSnoozeUntil', now + DAY, db);
    const file: Backup = JSON.parse(JSON.stringify(await createBackup(db)));
    file.data.transactions = [{ ...file.data.transactions[0], id: 1 }, { ...file.data.transactions[1], id: 1 }];
    const before = await snapshotAll(db);
    await expect(restoreBackup(db, file)).rejects.toThrow();
    const after = await snapshotAll(db);
    expect(after).toEqual(before);
    expect(after.transactions).toHaveLength(3);
    expect(await getSetting('lastBackupAt', null, db)).toBe(now - 30 * DAY);
    expect(await getSetting('backupSnoozeUntil', null, db)).toBe(now + DAY);
  });

  it('TC-NSL-016 file hỏng bị parseBackup từ chối, không ghi gì', async () => {
    const db = await freshDb();
    const now = Date.now();
    await seedCore(db, now);
    await setSetting('lastBackupAt', now - 30 * DAY, db);
    expect(() => parseBackup('{"app":"money-trail"', db.verno)).toThrow('File không phải file sao lưu hợp lệ (không đọc được JSON).');
    expect(() => parseBackup('{"app":"khac","format":1}', db.verno)).toThrow('Đây không phải file sao lưu của app Money Trail.');
    expect(await getSetting('lastBackupAt', null, db)).toBe(now - 30 * DAY);
  });

  it('TC-NSL-017 file mang lastBackupAt cũ và snooze; khôi phục chỉ ghi đè lastBackupAt', async () => {
    const src = await freshDb();
    const now = Date.now();
    await seedCore(src, now);
    await setSetting('lastBackupAt', now - 10 * DAY, src);
    await setSetting('backupSnoozeUntil', now + DAY, src);
    const b = await createBackup(src);
    const inFile = Object.fromEntries(b.data.settings.map((s) => [s.key, s.value]));
    expect(inFile.lastBackupAt).toBe(now - 10 * DAY);
    expect(inFile.backupSnoozeUntil).toBe(now + DAY);

    const dst = await freshDb();
    const before = Date.now();
    await restoreBackup(dst, parseBackup(JSON.stringify(b), dst.verno));
    const last = await getSetting<number>('lastBackupAt', 0, dst);
    expect(last).toBeGreaterThanOrEqual(before);
    expect(last).toBeLessThanOrEqual(Date.now());
    expect(await getSetting('backupSnoozeUntil', null, dst)).toBe(now + DAY);
  });

  it('TC-NSL-018 tạo file sao lưu không thay đổi dữ liệu; markBackedUp chỉ đổi lastBackupAt', async () => {
    const db = await freshDb();
    const now = Date.now();
    await seedCore(db, now);
    await setSetting('backupSnoozeUntil', now + DAY, db);
    const s1 = await snapshotAll(db);
    await createBackup(db);
    await createBackup(db);
    const s2 = await snapshotAll(db);
    expect(s2).toEqual(s1);
    await setSetting('lastBackupAt', Date.now(), db);
    const s3 = await snapshotAll(db);
    const strip = (s: typeof s1) => ({ ...s, settings: s.settings.filter((x) => x.key !== 'lastBackupAt') });
    expect(strip(s3)).toEqual(strip(s2));
    expect(s3.settings.find((x) => x.key === 'lastBackupAt')).toBeDefined();
    expect(s3.transactions).toHaveLength(3);
    expect(s3.transactions.map((t) => [t.amount, t.createdAt])).toEqual(s1.transactions.map((t) => [t.amount, t.createdAt]));
    expect(await getSetting('backupSnoozeUntil', null, db)).toBe(now + DAY);
  });

  it('TC-NSL-047 khôi phục file có createdAt hỏng: nhận file, sửa ngay trong restoreBackup', async () => {
    const src = await freshDb();
    const now = Date.now();
    await seedCore(src, now);
    const b: Backup = JSON.parse(JSON.stringify(await createBackup(src)));
    const ids = b.data.transactions.map((t) => t.id);
    delete (b.data.transactions[0] as Partial<Transaction>).createdAt;
    b.data.transactions[1].createdAt = Date.now() + 300 * DAY;
    const c3 = b.data.transactions[2].createdAt;

    const db = await freshDb();
    const t = Date.now();
    let parsed!: Backup;
    expect(() => (parsed = parseBackup(JSON.stringify(b), db.verno))).not.toThrow();
    await restoreBackup(db, parsed); // repairCreatedAt runs inside restoreBackup (backup.ts)
    const t2 = Date.now();
    const all = await db.transactions.toArray();
    expect(all).toHaveLength(3);
    const byId = new Map(all.map((x) => [x.id, x]));
    for (const id of [ids[0], ids[1]]) {
      const v = byId.get(id)!.createdAt;
      expect(typeof v).toBe('number');
      expect(Number.isFinite(v)).toBe(true);
      expect(v).toBeGreaterThanOrEqual(t);
      expect(v).toBeLessThanOrEqual(t2);
    }
    expect(byId.get(ids[2])!.createdAt).toBe(c3);
    expect(oldestCreatedAt(all, Date.now())).toBe(c3);
  });

  it('TC-NSL-056 khôi phục đặt lastBackupTxCount = số giao dịch trong file (không lấy từ file, không giữ của máy)', async () => {
    const src = await freshDb();
    const now = Date.now();
    await seedCore(src, now);
    await setSetting('lastBackupTxCount', 50, src);
    const fileA = await createBackup(src);
    // 1. the file carries the count of the previous export
    expect(fileA.data.settings.find((s) => s.key === 'lastBackupTxCount')?.value).toBe(50);
    const fileB: Backup = JSON.parse(JSON.stringify(fileA));
    fileB.data.settings = fileB.data.settings.filter((s) => s.key !== 'lastBackupTxCount');
    const fileC: Backup = JSON.parse(JSON.stringify(fileA));
    fileC.data.transactions = [{ ...fileC.data.transactions[0], id: 1 }, { ...fileC.data.transactions[1], id: 1 }, fileC.data.transactions[2]];

    /** Target DB: 1 transaction, lastBackupTxCount = 10. */
    const target = async () => {
      const d = await freshDb();
      await d.accounts.put({ id: 'cash', name: 'Tiền mặt', type: 'cash', initialBalance: 0, order: 0 });
      await d.transactions.add({ source: 'cash', accountId: 'cash', amount: -12000, datetime: '2026-12-14T08:00:00', categoryId: 'cafe', note: 'Gửi xe', categoryManual: true, memo: '', createdAt: now - DAY, updatedAt: now - DAY } as Transaction);
      await setSetting('lastBackupTxCount', 10, d);
      return d;
    };

    // 2. file A
    let d = await target();
    let before = Date.now();
    await restoreBackup(d, parseBackup(JSON.stringify(fileA), d.verno));
    expect(await getSetting('lastBackupTxCount', null, d)).toBe(3);
    const last = await getSetting<number>('lastBackupAt', 0, d);
    expect(last).toBeGreaterThanOrEqual(before);
    expect(last).toBeLessThanOrEqual(Date.now());

    // 3. file B (old file without the key)
    d = await target();
    await restoreBackup(d, parseBackup(JSON.stringify(fileB), d.verno));
    expect(await getSetting('lastBackupTxCount', null, d)).toBe(3);

    // 4. file C fails half way: nothing changes
    d = await target();
    await expect(restoreBackup(d, fileC)).rejects.toThrow();
    expect(await getSetting('lastBackupTxCount', null, d)).toBe(10);
    expect(await d.transactions.count()).toBe(1);
  });

  it('TC-NSL-064 sửa createdAt hỏng: bảng 14 giá trị, ranh giới, chạy lại không đổi, 2 000 dòng', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(NOW);
    const db = await freshDb();
    await db.accounts.put({ id: 'cash', name: 'Tiền mặt', type: 'cash', initialBalance: 500000, order: 0 });
    await db.accounts.add({ id: 'acc-test01', name: 'VCB •••9012', type: 'bank', bankId: 'vcb', number: '0123456789012', initialBalance: 1000000, order: 1 });
    const MISSING = Symbol('missing');
    const table: [unknown, boolean][] = [
      [MISSING, true],
      [null, true],
      [NaN, true],
      [Infinity, true],
      ['abc', true],
      ['1765843200000', true],
      [0, true],
      [-5, true],
      [Date.UTC(2020, 0, 1) - DAY, true],
      [Date.UTC(2020, 0, 1) + DAY, false],
      [NOW - 100 * DAY, false],
      [NOW + DAY, false],
      [NOW + DAY + 1, true],
      [NOW + 300 * DAY, true],
    ];
    const base = { source: 'cash', accountId: 'cash', amount: -25000, categoryId: 'cafe', note: 'Cà phê', categoryManual: true, memo: '', updatedAt: NOW - DAY };
    const rows = table.map(([v], i) => {
      const r: Record<string, unknown> = { ...base, datetime: `2026-12-15T18:${String(i).padStart(2, '0')}:00` };
      if (v !== MISSING) r.createdAt = v;
      return r as unknown as Transaction;
    });
    await db.transactions.bulkAdd(rows);
    const snap = await snapshotAll(db);
    const pick = (t: Transaction) => ({ id: t.id, accountId: t.accountId, amount: t.amount, datetime: t.datetime, categoryId: t.categoryId, note: t.note, categoryManual: t.categoryManual });

    // 2–3. repair at NOW
    const fixed = await repairCreatedAt(db, Date.now());
    expect(fixed).toBe(table.filter(([, broken]) => broken).length);
    const after = await db.transactions.orderBy('id').toArray();
    expect(after).toHaveLength(14);
    after.forEach((t, i) => {
      expect(typeof t.createdAt).toBe('number');
      expect(Number.isFinite(t.createdAt)).toBe(true);
      const [v, broken] = table[i];
      expect(t.createdAt, `dòng ${i + 1}`).toBe(broken ? NOW : v);
    });
    expect(after.map(pick)).toEqual([...snap.transactions].sort((a, b) => a.id! - b.id!).map(pick));
    expect(await db.accounts.toArray()).toEqual(snap.accounts);
    expect(await db.settings.toArray()).toEqual(snap.settings);

    // 4. ten days later nothing changes
    vi.setSystemTime(NOW + 10 * DAY);
    expect(await repairCreatedAt(db, Date.now())).toBe(0);
    expect(await db.transactions.orderBy('id').toArray()).toEqual(after);

    // 5. 2 000 valid + 5 missing
    vi.setSystemTime(NOW);
    const big = await freshDb();
    await big.accounts.put({ id: 'cash', name: 'Tiền mặt', type: 'cash', initialBalance: 0, order: 0 });
    const valid = Array.from({ length: 2000 }, (_, i) => ({ ...base, datetime: '2026-12-15T18:00:00', createdAt: NOW - i * 60_000 }) as unknown as Transaction);
    const missing = Array.from({ length: 5 }, () => ({ ...base, datetime: '2026-12-15T19:00:00' }) as unknown as Transaction);
    await big.transactions.bulkAdd([...valid, ...missing]);
    const beforeBig = await big.transactions.toArray();
    await expect(repairCreatedAt(big, Date.now())).resolves.toBe(5);
    const afterBig = await big.transactions.toArray();
    const changed = afterBig.filter((t, i) => t.createdAt !== beforeBig[i].createdAt);
    expect(changed).toHaveLength(5);
    expect(changed.every((t) => t.datetime === '2026-12-15T19:00:00' && t.createdAt === NOW)).toBe(true);
  });
});

// Run 3 (2026-12-16, lần 3): re-test of BUG-NHAC-SAO-LUU-04. BackupControls.tsx keeps the prepared
// "fewer" / "pending" file together with contentSignature(file data) and drops it when the live
// backupSignature(db) differs (API changed when fixing BUG-05; expectations unchanged). The UI part is
// checked in the Browser pane; these tests pin the signature the component relies on.
describe('QA nhắc sao lưu – lần 3 (BUG-04: file tạo sẵn phải khớp dữ liệu lúc giao)', () => {
  afterEach(() => vi.useRealTimers());

  it('TC-NSL-067 [lần 3 – BUG-04] dataSignature: khớp giữa file và dữ liệu sống; đổi khi thêm / sửa / xoá; không đổi khi chỉ đọc hay xuất', async () => {
    const { backupSignature, contentSignature } = await import('../src/core/backup');
    const { addManual } = await import('../src/core/manual');
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(NOW);
    const db = await freshDb();
    await seedCore(db, NOW);
    const live = () => backupSignature(db);

    // The file's signature (computed from createBackup in exportFile) equals the live one.
    const backup = await createBackup(db);
    const s0 = await live();
    expect(contentSignature(backup.data)).toBe(s0);
    // Reading / exporting / marking the backup (settings only) keeps it: no false "Dữ liệu vừa thay đổi".
    await createBackup(db);
    await db.settings.bulkPut([
      { key: 'lastBackupAt', value: NOW },
      { key: 'lastBackupTxCount', value: 3 },
    ]);
    expect(await live()).toBe(s0);

    // Add (hand entry, the path of "+" → "Nhập tay").
    vi.setSystemTime(NOW + 1000);
    const added = await addManual(db, { accountId: 'cash', amount: -25000, datetime: '2026-12-16T09:00:00', categoryId: 'cafe', note: 'QA them' });
    const s1 = await live();
    expect(s1).not.toBe(s0);

    // Edit only the note / category (amount unchanged), as TxEditor does: patch carries updatedAt.
    vi.setSystemTime(NOW + 2000);
    await db.transactions.update(added.id!, { note: 'QA da sua', categoryId: 'mua-sam', updatedAt: Date.now() });
    const s2 = await live();
    expect(s2).not.toBe(s1);

    // Delete.
    await db.transactions.delete(added.id!);
    const s3 = await live();
    expect(s3).not.toBe(s2);

    // Delete one + add an identical one: same count, same amounts, new auto-increment id.
    const third = (await db.transactions.orderBy('id').last())!;
    await db.transactions.delete(third.id!);
    const { id: _old, ...copy } = third;
    await db.transactions.add(copy as Transaction);
    expect(await db.transactions.count()).toBe(3);
    expect(await live()).not.toBe(s3);

    // Merging accounts moves rows with a new updatedAt (accounts.ts:99/105): also detected.
    const { mergeAccounts } = await import('../src/core/accounts');
    await db.accounts.add({ id: 'acc-test02', name: 'VCB •••9013', type: 'bank', bankId: 'vcb', initialBalance: 0, order: 2 });
    vi.setSystemTime(NOW + 3000);
    await addManual(db, { accountId: 'acc-test02', amount: -1000, datetime: '2026-12-16T10:00:00', categoryId: 'cafe' });
    const s4 = await live();
    vi.setSystemTime(NOW + 4000);
    await mergeAccounts(db, 'acc-test02', 'acc-test01');
    expect(await live()).not.toBe(s4);
  });

  it('TC-NSL-067 [lần 3 – BUG-04] khôi phục đổi dấu dữ liệu (file chờ bị bỏ) và đặt P đúng', async () => {
    const { backupSignature } = await import('../src/core/backup');
    const src = await freshDb();
    await seedCore(src, NOW);
    await src.transactions.add({ source: 'cash', accountId: 'cash', amount: -30000, datetime: '2026-12-15T11:30:00', categoryId: 'an-uong', note: 'Ăn trưa', memo: '', createdAt: NOW - DAY, updatedAt: NOW - DAY } as Transaction);
    const file = parseBackup(JSON.stringify(await createBackup(src)));
    const dst = await freshDb();
    await seedCore(dst, NOW);
    const before = await backupSignature(dst);
    await restoreBackup(dst, file);
    expect(await backupSignature(dst)).not.toBe(before);
    expect(await getSetting('lastBackupTxCount', null, dst)).toBe(4);
  });

  // BUG-NHAC-SAO-LUU-05 (lần 3): the backup file holds 7 tables (backup.ts:27) but the stale check
  // only fingerprints transactions (backup.ts:138, BackupControls.tsx:31). Editing an account's
  // opening balance, a budget or a category while "Vẫn sao lưu" / 📤 is waiting still delivers the
  // old file. Expected: the fingerprint the component compares changes whenever backup content
  // changes. Fails until fixed (if the fix changes the API, adapt the call, not the expectation).
  it('BUG-NHAC-SAO-LUU-05 dấu dữ liệu dùng để bỏ file tạo sẵn phải đổi khi tài khoản / ngân sách / danh mục đổi', async () => {
    const { backupSignature } = await import('../src/core/backup');
    const db = await freshDb();
    await seedCore(db, NOW);
    const liveLikeBackupControls = () => backupSignature(db);
    const s0 = await liveLikeBackupControls();
    const fileBefore = await createBackup(db);

    await db.accounts.update('cash', { initialBalance: 600000 });
    await db.budgets.put({ id: 'total', limit: 2000000 });
    await db.categories.add({ id: 'qa-cat', name: 'QA danh muc', icon: '🏷️', kind: 'expense', color: '#7d8794', order: 200 });
    const fileAfter = await createBackup(db);
    // The backup content really differs...
    expect(fileAfter.data.accounts).not.toEqual(fileBefore.data.accounts);
    expect(fileAfter.data.budgets).not.toEqual(fileBefore.data.budgets);
    // ...so the prepared (old) file must be detected as stale.
    expect(await liveLikeBackupControls()).not.toBe(s0);
  });
});
