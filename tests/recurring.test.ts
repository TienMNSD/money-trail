// Khoản cố định hằng tháng (qa/ba/khoan-co-dinh.md).
import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach } from 'vitest';
import { MoneyDB } from '../src/core/db';
import { createBackup, parseBackup, restoreBackup } from '../src/core/backup';
import { addManual } from '../src/core/manual';
import { createAccount, deleteAccount, mergeAccounts } from '../src/core/accounts';
import { deleteCategory } from '../src/core/categoryEdit';
import { loanBalances, totals } from '../src/core/stats';
import {
  defaultStartMonth,
  deleteRecurring,
  dueDate,
  loadPending,
  nextDue,
  occurrencesDue,
  possibleDuplicate,
  recordOccurrence,
  saveRecurring,
  setRecurringActive,
  skipOccurrence,
  type Recurring,
} from '../src/core/recurring';

(globalThis as any).CustomEvent ??= class<T> extends Event {
  detail: T;
  constructor(type: string, init?: CustomEventInit<T>) {
    super(type, init);
    this.detail = init?.detail as T;
  }
};

let db: MoneyDB;
let n = 0;
beforeEach(async () => {
  db = new MoneyDB('recurring-' + n++);
  await db.open();
});

const rent = (p: Partial<Recurring> = {}) =>
  saveRecurring(
    db,
    { name: 'Tiền nhà', amount: 5_000_000, direction: 'out', categoryId: 'nha-cua', accountId: 'cash', day: 5, startMonth: '2026-12', ...p },
  );

const item = (p: Partial<Recurring> = {}): Recurring => ({
  id: 'r1', name: 'x', amount: 1000, direction: 'out', categoryId: 'nha-cua', accountId: 'cash', day: 5, startMonth: '2026-01', active: true, createdAt: 0, ...p,
});

describe('ngày đến hạn và kỳ chờ', () => {
  it('ngày lớn hơn số ngày của tháng → ngày cuối tháng (BR-04)', () => {
    expect(dueDate(31, '2027-02')).toBe('2027-02-28');
    expect(dueDate(31, '2028-02')).toBe('2028-02-29');
    expect(dueDate(31, '2027-04')).toBe('2027-04-30');
    expect(dueDate(5, '2026-12')).toBe('2026-12-05');
  });

  it('chưa tới ngày thì không nhắc, tới ngày thì nhắc (AC-01)', () => {
    const it1 = item({ startMonth: '2026-12' });
    expect(occurrencesDue([it1], new Set(), new Set(), '2026-12-04')).toEqual([]);
    expect(occurrencesDue([it1], new Set(), new Set(), '2026-12-05')).toEqual([{ item: it1, month: '2026-12', due: '2026-12-05' }]);
  });

  it('lỡ nhiều tháng: chỉ 3 kỳ gần nhất; xử lý xong không lộ kỳ cũ hơn (AC-07, Q2)', () => {
    const it1 = item({ startMonth: '2026-08' });
    const months = (marks: string[]) => occurrencesDue([it1], new Set(marks), new Set(), '2026-12-17').map((o) => o.month);
    expect(months([])).toEqual(['2026-10', '2026-11', '2026-12']);
    expect(months(['r1|2026-10'])).toEqual(['2026-11', '2026-12']);
  });

  it('không nhắc trước tháng bắt đầu, khi tạm dừng, khi tài khoản ẩn (AC-08, Q5)', () => {
    expect(occurrencesDue([item({ startMonth: '2026-12' })], new Set(), new Set(), '2026-11-30')).toEqual([]);
    expect(occurrencesDue([item({ active: false })], new Set(), new Set(), '2026-12-17')).toEqual([]);
    expect(occurrencesDue([item()], new Set(), new Set(['cash']), '2026-12-17')).toEqual([]);
  });

  it('bật lại sau tạm dừng: chỉ kỳ có ngày đến hạn ≥ ngày bật lại (Q8)', () => {
    const it1 = item({ pausedFrom: '2026-12-01', activeFrom: '2026-12-10' });
    expect(occurrencesDue([it1], new Set(), new Set(), '2026-12-17').map((o) => o.month)).toEqual(['2026-10', '2026-11']);
    const it2 = item({ pausedFrom: '2026-12-01', activeFrom: '2026-12-03' });
    expect(occurrencesDue([it2], new Set(), new Set(), '2026-12-17').map((o) => o.month)).toEqual(['2026-10', '2026-11', '2026-12']);
  });

  it('tháng bắt đầu mặc định (Q7)', () => {
    expect(defaultStartMonth(5, '2026-12-17')).toBe('2027-01');
    expect(defaultStartMonth(17, '2026-12-17')).toBe('2026-12');
    expect(defaultStartMonth(31, '2026-12-17')).toBe('2026-12');
  });
});

describe('Ghi / Bỏ qua', () => {
  it('Ghi tạo 1 giao dịch nhập tay đúng ngày đến hạn lúc 12:00, kỳ không nhắc lại (AC-02, Q1)', async () => {
    const r = await rent();
    await recordOccurrence(db, r, '2026-12', { amount: 5_000_000, date: '2026-12-05' });
    const all = await db.transactions.toArray();
    expect(all).toHaveLength(1);
    expect(all[0]).toMatchObject({ amount: -5_000_000, datetime: '2026-12-05T12:00:00', accountId: 'cash', categoryId: 'nha-cua', categoryManual: true });
    expect(all[0].dedupeKey).toBeUndefined();
    expect(await loadPending(db, '2026-12-17')).toEqual([]);
  });

  it('bấm Ghi hai lần không tạo hai giao dịch', async () => {
    const r = await rent();
    await recordOccurrence(db, r, '2026-12', { amount: 5_000_000, date: '2026-12-05' });
    await expect(recordOccurrence(db, r, '2026-12', { amount: 5_000_000, date: '2026-12-05' })).rejects.toThrow();
    expect(await db.transactions.count()).toBe(1);
  });

  it('khoản thu ghi số dương; sửa số tiền và ngày trên thẻ chỉ ảnh hưởng kỳ đó (AC-03, Q3)', async () => {
    const r = await saveRecurring(
      db,
      { name: 'Lương', amount: 20_000_000, direction: 'in', categoryId: 'luong', accountId: 'cash', day: 10, startMonth: '2026-12' },
    );
    await recordOccurrence(db, r, '2026-12', { amount: 21_000_000, date: '2026-12-12' });
    expect((await db.transactions.toArray())[0]).toMatchObject({ amount: 21_000_000, datetime: '2026-12-12T12:00:00' });
    expect((await db.recurring.get(r.id))!.amount).toBe(20_000_000);
  });

  it('số tiền không hợp lệ hoặc ngày ngoài tháng của kỳ: từ chối, không lưu gì', async () => {
    const r = await rent();
    for (const bad of [{ amount: 0, date: '2026-12-05' }, { amount: -5, date: '2026-12-05' }, { amount: 1.5, date: '2026-12-05' }, { amount: 100, date: '2027-01-02' }])
      await expect(recordOccurrence(db, r, '2026-12', bad)).rejects.toThrow();
    expect(await db.transactions.count()).toBe(0);
    expect(await loadPending(db, '2026-12-17')).toHaveLength(1);
  });

  it('Bỏ qua: không có giao dịch, không nhắc lại (AC-04)', async () => {
    const r = await rent();
    await skipOccurrence(db, r, '2026-12');
    expect(await db.transactions.count()).toBe(0);
    expect(await loadPending(db, '2026-12-17')).toEqual([]);
  });

  it('kỳ đã ghi không nhắc lại sau khi sửa ngày/số tiền của khoản; xoá giao dịch cũng không (AC-05, Q6)', async () => {
    const r = await rent();
    const tx = await recordOccurrence(db, r, '2026-12', { amount: 5_000_000, date: '2026-12-05' });
    await saveRecurring(db, { ...r, day: 15, amount: 6_000_000 });
    await db.transactions.delete(tx.id!);
    expect(await loadPending(db, '2026-12-17')).toEqual([]);
  });

  it('Vay nợ: bắt buộc tên người; giao dịch có person, không vào tổng chi (AC-10)', async () => {
    await expect(rent({ categoryId: 'vay-no' })).rejects.toThrow();
    const r = await rent({ categoryId: 'vay-no', person: 'An', amount: 1_000_000 });
    await recordOccurrence(db, r, '2026-12', { amount: 1_000_000, date: '2026-12-05' });
    const all = await db.transactions.toArray();
    expect(all[0].person).toBe('An');
    const cats = new Map((await db.categories.toArray()).map((c) => [c.id, c]));
    expect(totals(all, cats).expense).toBe(0);
    expect(loanBalances(all)).toEqual([{ person: 'An', balance: 1_000_000 }]);
  });

  it('cảnh báo trùng: cùng tài khoản, cùng số tiền trong ±3 ngày (Q4)', async () => {
    const r = await rent();
    expect(await possibleDuplicate(db, r, 5_000_000, '2026-12-05')).toBe(false);
    await addManual(db, { accountId: 'cash', amount: -5_000_000, datetime: '2026-12-08T09:00:00', categoryId: 'nha-cua' });
    expect(await possibleDuplicate(db, r, 5_000_000, '2026-12-05')).toBe(true);
    expect(await possibleDuplicate(db, r, 5_000_000, '2026-12-01')).toBe(false);
    expect(await possibleDuplicate(db, r, 4_000_000, '2026-12-05')).toBe(false);
  });
});

describe('lưu, tạm dừng, xoá khoản', () => {
  it('kiểm tra dữ liệu: tên, số tiền, ngày, danh mục hợp chiều, không dùng Chuyển giữa tài khoản (BR-10)', async () => {
    await expect(rent({ name: ' ' })).rejects.toThrow();
    await expect(rent({ amount: 0 })).rejects.toThrow();
    await expect(rent({ day: 0 })).rejects.toThrow();
    await expect(rent({ day: 32 })).rejects.toThrow();
    await expect(rent({ categoryId: 'luong' })).rejects.toThrow();
    await expect(rent({ categoryId: 'chuyen-noi-bo' })).rejects.toThrow();
    await expect(rent({ categoryId: 'rut-tien-mat' })).rejects.toThrow(); // tiền mặt không rút ATM
    await expect(rent({ accountId: 'khong-co' })).rejects.toThrow();
    expect(await db.recurring.count()).toBe(0);
  });

  it('tạm dừng rồi bật lại ghi ngày bật lại (Q8)', async () => {
    const r = await rent({ startMonth: '2026-10' });
    await setRecurringActive(db, r.id, false, '2026-11-01');
    expect(await loadPending(db, '2026-12-17')).toEqual([]);
    await setRecurringActive(db, r.id, true, '2026-12-17');
    expect((await db.recurring.get(r.id))!.activeFrom).toBe('2026-12-17');
    // Tháng 10 đến hạn trước khi tạm dừng: vẫn nhắc; tháng 11, 12 rơi vào lúc tạm dừng: không.
    expect((await loadPending(db, '2026-12-17')).map((o) => o.month)).toEqual(['2026-10']);
    expect((await loadPending(db, '2027-01-05')).map((o) => o.month)).toEqual(['2027-01']);
  });

  it('xoá khoản giữ giao dịch đã ghi, xoá trạng thái kỳ (AC-09)', async () => {
    const r = await rent({ startMonth: '2026-10' });
    await recordOccurrence(db, r, '2026-10', { amount: 5_000_000, date: '2026-10-05' });
    await recordOccurrence(db, r, '2026-11', { amount: 5_000_000, date: '2026-11-05' });
    await deleteRecurring(db, r.id);
    expect(await db.transactions.count()).toBe(2);
    expect(await db.recurring.count()).toBe(0);
    expect(await db.recurringMarks.count()).toBe(0);
    expect(await loadPending(db, '2026-12-17')).toEqual([]);
  });
});

describe('đụng tới code cũ', () => {
  it('xoá danh mục tự tạo đang được khoản dùng: bắt buộc chọn đích, khoản chuyển theo (AC-12)', async () => {
    await db.categories.add({ id: 'nha-x', name: 'Nhà', icon: '🏠', kind: 'expense', color: '#000', order: 100 });
    const r = await rent({ categoryId: 'nha-x' });
    await expect(deleteCategory(db, 'nha-x')).rejects.toThrow();
    await deleteCategory(db, 'nha-x', 'hoa-don');
    expect((await db.recurring.get(r.id))!.categoryId).toBe('hoa-don');
  });

  it('xoá tài khoản còn khoản cố định: từ chối (AC-13); gộp tài khoản: khoản chuyển theo', async () => {
    const a = await createAccount(db, { bankId: 'mb', name: 'MB', initialBalance: 0 });
    const b = await createAccount(db, { bankId: 'mb', name: 'MB 2', initialBalance: 0 });
    const r = await rent({ accountId: a.id });
    await expect(deleteAccount(db, a.id)).rejects.toThrow();
    expect(await db.accounts.get(a.id)).toBeTruthy();
    await mergeAccounts(db, a.id, b.id);
    expect((await db.recurring.get(r.id))!.accountId).toBe(b.id);
  });

  it('nâng cấp DB v5 → v6: dữ liệu cũ giữ nguyên, bảng khoản rỗng (AC-14)', async () => {
    const Dexie = (await import('dexie')).default;
    const name = 'recurring-upgrade-' + n++;
    const old = new Dexie(name);
    old.version(5).stores({
      transactions: '++id, source, accountId, datetime, categoryId, dedupeKey, [source+datetime]',
      categories: 'id, kind, order',
      rules: '++id, &pattern, categoryId',
      budgets: 'id',
      settings: 'key',
      images: 'hash',
      accounts: 'id, type, order',
    });
    await old.open();
    await old.table('accounts').add({ id: 'cash', name: 'Tiền mặt', type: 'cash', initialBalance: 0, order: 0 });
    await old.table('transactions').add({ source: 'cash', accountId: 'cash', amount: -1000, datetime: '2026-12-01T10:00:00', memo: '', categoryId: 'an-uong', createdAt: 1, updatedAt: 1 });
    old.close();
    const up = new MoneyDB(name);
    await up.open();
    expect(up.verno).toBeGreaterThanOrEqual(6); // v7+ keeps the v6 upgrade result
    expect(await up.transactions.count()).toBe(1);
    expect(await up.recurring.count()).toBe(0);
  });

  it('sao lưu: file v5 khôi phục được (khoản rỗng); file v6 giữ khoản và kỳ đã ghi; app cũ từ chối file v6 (AC-15)', async () => {
    const r = await rent({ startMonth: '2026-11' });
    await recordOccurrence(db, r, '2026-11', { amount: 5_000_000, date: '2026-11-05' });
    const b = await createBackup(db);
    expect(b.dbVersion).toBeGreaterThanOrEqual(6);

    const db2 = new MoneyDB('recurring-restore-' + n++);
    await db2.open();
    await rent(); // không ảnh hưởng db2
    await db2.recurring.add({ ...r, id: 'se-bi-thay' });
    await restoreBackup(db2, parseBackup(JSON.stringify(b), db2.verno));
    expect((await db2.recurring.toArray()).map((x) => x.id)).toEqual([r.id]);
    expect((await loadPending(db2, '2026-12-17')).map((o) => o.month)).toEqual(['2026-12']);

    const { recurring, recurringMarks, ...v5data } = b.data;
    void recurring; void recurringMarks;
    await restoreBackup(db2, parseBackup(JSON.stringify({ ...b, dbVersion: 5, data: v5data }), db2.verno));
    expect(await db2.recurring.count()).toBe(0);
    expect(await db2.recurringMarks.count()).toBe(0);

    expect(() => parseBackup(JSON.stringify(b), 5)).toThrow(/mới hơn/);
  });
});

describe('sửa lỗi review', () => {
  it('khôi phục: từ chối khoản trỏ tới danh mục/tài khoản không có, ngày hoặc tháng sai', async () => {
    const r = await rent();
    const b = await createBackup(db);
    const bad = (p: object) => JSON.stringify({ ...b, data: { ...b.data, recurring: [{ ...r, ...p }] } });
    for (const p of [{ categoryId: 'khong-co' }, { accountId: 'khong-co' }, { day: 'x' }, { day: 40 }, { startMonth: '12/2026' }])
      expect(() => parseBackup(bad(p), db.verno)).toThrow(/khoản cố định/);
    expect(() => parseBackup(JSON.stringify(b), db.verno)).not.toThrow();
  });

  it('Ghi đọc lại khoản trong transaction: khoản đã xoá hoặc danh mục mất thì từ chối', async () => {
    const r = await rent();
    await deleteRecurring(db, r.id);
    await expect(recordOccurrence(db, r, '2026-12', { amount: 5_000_000, date: '2026-12-05' })).rejects.toThrow();
    const r2 = await rent();
    await db.categories.delete('nha-cua');
    await expect(recordOccurrence(db, r2, '2026-12', { amount: 5_000_000, date: '2026-12-05' })).rejects.toThrow();
    expect(await db.transactions.count()).toBe(0);
    expect(await db.recurringMarks.count()).toBe(0);
  });

  it('Bỏ qua sau khi đã Ghi không đổi kỳ thành "bỏ qua"', async () => {
    const r = await rent();
    await recordOccurrence(db, r, '2026-12', { amount: 5_000_000, date: '2026-12-05' });
    await skipOccurrence(db, r, '2026-12');
    expect((await db.recurringMarks.get(`${r.id}|2026-12`))!.status).toBe('recorded');
  });

  it('tạm dừng rồi chạy lại cùng ngày: thẻ đang chờ vẫn còn; chỉ bỏ các kỳ đến hạn trong lúc tạm dừng', async () => {
    const r = await rent({ startMonth: '2026-12' });
    await setRecurringActive(db, r.id, false, '2026-12-17');
    await setRecurringActive(db, r.id, true, '2026-12-17');
    expect((await loadPending(db, '2026-12-17')).map((o) => o.month)).toEqual(['2026-12']);
  });

  it('sửa khoản giữ tháng bắt đầu cũ (không tự dời)', async () => {
    const r = await rent({ startMonth: '2026-10' });
    const saved = await saveRecurring(db, { ...r, name: 'Nhà' });
    expect(saved.startMonth).toBe('2026-10');
  });
});

describe('chu kỳ mỗi N tháng', () => {
  const due = (it1: Recurring, today: string, marks: string[] = []) =>
    occurrencesDue([it1], new Set(marks), new Set(), today).map((o) => o.month);

  it('3 tháng/lần: chỉ nhắc tháng 1, 4, 7, 10 tính từ tháng bắt đầu', () => {
    const it1 = item({ startMonth: '2027-01', interval: 3 });
    expect(due(it1, '2027-01-05')).toEqual(['2027-01']);
    expect(due(it1, '2027-03-20', ['r1|2027-01'])).toEqual([]);
    expect(due(it1, '2027-04-05', ['r1|2027-01'])).toEqual(['2027-04']);
  });

  it('lỡ lâu: chỉ kỳ đến hạn trong 3 tháng gần đây', () => {
    const it1 = item({ startMonth: '2026-01', interval: 3 });
    expect(due(it1, '2026-12-17')).toEqual(['2026-10']);
    expect(due(it1, '2026-10-04')).toEqual(['2026-07']);
  });

  it('khoản hằng năm bắt đầu từ 2 năm trước: không nhắc các năm cũ', () => {
    const it1 = item({ startMonth: '2024-03', interval: 12 });
    expect(due(it1, '2026-12-17')).toEqual([]);
    expect(due(it1, '2026-04-01')).toEqual(['2026-03']);
  });

  it('hằng tháng vẫn nhắc đủ 3 kỳ, kể cả ngày 31 và đầu tháng', () => {
    expect(due(item({ startMonth: '2026-01' }), '2026-12-03')).toEqual(['2026-09', '2026-10', '2026-11']);
    expect(due(item({ startMonth: '2026-01', day: 31 }), '2027-03-01')).toEqual(['2026-12', '2027-01', '2027-02']);
  });

  it('khoản cũ không có interval = hằng tháng', () => {
    expect(due(item({ startMonth: '2026-11' }), '2026-12-17')).toEqual(['2026-11', '2026-12']);
  });

  it('kỳ đến hạn tiếp theo', () => {
    expect(nextDue(item({ startMonth: '2027-01', interval: 3 }), '2027-01-06')).toBe('2027-04-05');
    expect(nextDue(item({ startMonth: '2027-01', interval: 3 }), '2027-01-05')).toBe('2027-01-05');
    expect(nextDue(item({ startMonth: '2027-01', interval: 3 }), '2026-12-17')).toBe('2027-01-05');
    expect(nextDue(item({ startMonth: '2026-01', day: 31, interval: 2 }), '2026-12-17')).toBe('2027-01-31');
  });

  it('lưu: chu kỳ 1–12, số nguyên', async () => {
    await expect(rent({ interval: 0 })).rejects.toThrow();
    await expect(rent({ interval: 13 })).rejects.toThrow();
    await expect(rent({ interval: 1.5 })).rejects.toThrow();
    expect((await rent({ interval: 3 })).interval).toBe(3);
  });

  it('khôi phục: từ chối chu kỳ sai, chấp nhận khoản không có chu kỳ (file cũ)', async () => {
    const r = await rent({ interval: 3 });
    const b = await createBackup(db);
    const withItem = (p: object) => JSON.stringify({ ...b, data: { ...b.data, recurring: [{ ...r, ...p }] } });
    expect(() => parseBackup(withItem({ interval: 0 }), db.verno)).toThrow(/khoản cố định/);
    expect(() => parseBackup(withItem({ interval: undefined }), db.verno)).not.toThrow();
  });

  it('Ghi một kỳ không đúng chu kỳ: từ chối', async () => {
    const r = await rent({ startMonth: '2026-10', interval: 3 });
    await expect(recordOccurrence(db, r, '2026-11', { amount: 5_000_000, date: '2026-11-05' })).rejects.toThrow();
    await recordOccurrence(db, r, '2026-10', { amount: 5_000_000, date: '2026-10-05' });
    expect(await db.transactions.count()).toBe(1);
  });
});

describe('chu kỳ: sửa lỗi review', () => {
  it('đổi chu kỳ của khoản đã có kỳ ghi: không hiện lại kỳ đã qua trước lúc sửa', async () => {
    const r = await rent({ startMonth: '2026-01', interval: 3 });
    for (const m of ['2026-04', '2026-07', '2026-10']) await recordOccurrence(db, r, m, { amount: 5_000_000, date: `${m}-05` });
    await skipOccurrence(db, r, '2026-01');
    await saveRecurring(db, { ...r, interval: 2 }, '2026-12-17');
    expect(await loadPending(db, '2026-12-17')).toEqual([]);
    expect((await loadPending(db, '2027-01-05')).map((o) => o.month)).toEqual(['2027-01']);
  });

  it('khoản chưa có kỳ nào được xử lý: sửa chu kỳ vẫn nhắc các kỳ đã qua (đang thiết lập)', async () => {
    const r = await rent({ startMonth: '2026-06', interval: 3 });
    await saveRecurring(db, { ...r, interval: 2 }, '2026-12-17');
    // Tháng 8 cũ hơn 3 tháng: không nhắc.
    expect((await loadPending(db, '2026-12-17')).map((o) => o.month)).toEqual(['2026-10', '2026-12']);
  });

  it('Bỏ qua một tháng không đúng chu kỳ (thẻ cũ): không ghi gì', async () => {
    const r = await rent({ startMonth: '2026-10', interval: 3 });
    await skipOccurrence(db, r, '2026-11');
    expect(await db.recurringMarks.count()).toBe(0);
  });
});

