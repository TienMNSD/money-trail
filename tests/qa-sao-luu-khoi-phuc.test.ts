// QA sao-luu-khoi-phuc: TC-SLKP-001..011, 013..015, 017 (vitest). UI cases 018..020 run in the browser pane.
// All numbers/names are fake.
import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { describe, it, expect, beforeEach } from 'vitest';
import { MoneyDB } from '../src/core/db';
import { createBackup, parseBackup, restoreBackup, fewerTransactionsWarning } from '../src/core/backup';
import { DEFAULT_CATEGORIES, DEFAULT_RULES } from '../src/core/categories';
import { importParsed } from '../src/core/importer';
import { totals, accountBalances, loanBalances, budgetStatus } from '../src/core/stats';
import { backupReminder, oldestCreatedAt } from '../src/core/reminder';
import type { ParsedTx } from '../src/core/vcbParser';
import { dedupeKey } from '../src/core/vcbParser';

(globalThis as any).CustomEvent ??= class<T> extends Event {
  detail: T;
  constructor(type: string, init?: CustomEventInit<T>) {
    super(type, init);
    this.detail = init?.detail as T;
  }
};

const V = 7;
const ACC = '0123456789012';
const VCB = `vcb-${ACC}`;
let n = 0;
const fresh = async () => {
  const d = new MoneyDB('qa-slkp-' + n++);
  await d.open();
  return d;
};

const tx = (o: any = {}) => ({
  source: 'cash', accountId: 'cash', amount: -50000, datetime: '2026-11-03T09:15:00', memo: 'an trua',
  categoryId: 'an-uong', categoryManual: true, createdAt: 1_700_000_000_000, updatedAt: 1_700_000_000_000, ...o,
});

/** A valid v7 file as a plain object. */
function baseFile(): any {
  return {
    app: 'money-trail', format: 1, dbVersion: V, exportedAt: '2026-12-01T10:00:00.000Z',
    data: {
      transactions: [
        tx({ id: 1 }),
        tx({ id: 2, source: 'bank', accountId: VCB, account: ACC, amount: -120000, datetime: '2026-11-03T09:15:42', balance: 4880000, categoryId: 'an-uong', dedupeKey: `${ACC}|2026-11-03T09:15:42|-120000`, ref: 'MBVCB.1' }),
        tx({ id: 10, source: 'bank', accountId: VCB, account: ACC, amount: -1000000, datetime: '2026-11-06T10:00:00', balance: 3880000, categoryId: 'chuyen-noi-bo', transferPeer: 11, dedupeKey: `${ACC}|2026-11-06T10:00:00|-1000000` }),
        tx({ id: 11, amount: 1000000, datetime: '2026-11-06T10:05:00', categoryId: 'chuyen-noi-bo', transferPeer: 10 }),
      ],
      categories: [...DEFAULT_CATEGORIES.map((c) => ({ ...c })), { id: 'cat-tu-tao', name: 'Tự tạo', icon: '⭐', kind: 'expense', color: '#000', order: 99 }],
      rules: [
        { id: 1, pattern: 'grab', categoryId: 'di-chuyen', learned: true, direction: 'out', updatedAt: 1 },
        { id: 2, pattern: 'grab', categoryId: 'thu-khac', learned: true, direction: 'in', updatedAt: 1 },
      ],
      budgets: [{ id: 'total', limit: 10_000_000 }],
      settings: [{ key: 'cashInitial', value: 500000 }],
      images: [{ hash: 'h1', importedAt: 1, found: 2 }],
      accounts: [
        { id: 'cash', name: 'Tiền mặt', type: 'cash', initialBalance: 500000, order: 0 },
        { id: VCB, name: 'VCB •••9012', type: 'bank', bankId: 'vcb', number: ACC, initialBalance: 5000000, order: 1 },
        { id: 'acc-a', name: 'A', type: 'bank', bankId: 'bidv', number: '0987654321', initialBalance: 0, hidden: true, order: 2 },
      ],
      recurring: [{ id: 'rec-1', name: 'Tiền nhà', amount: 1500000, direction: 'out', categoryId: 'an-uong', accountId: 'cash', day: 5, startMonth: '2026-10', interval: 1, active: true, createdAt: 1 }],
      recurringMarks: [{ key: 'rec-1|2026-11', recurringId: 'rec-1', status: 'recorded', txId: 1, at: 1 }],
    },
  };
}
const mutate = (fn: (f: any) => void) => {
  const f = baseFile();
  fn(f);
  return JSON.stringify(f);
};
const parse = (text: string) => parseBackup(text, V);
const BROKEN = 'File sao lưu bị hỏng (';
const rejectsWith = (text: string, msg: string | RegExp) => expect(() => parse(text)).toThrow(msg);

async function snapshot(d: MoneyDB) {
  const b = await createBackup(d);
  return b.data;
}

// ---------------------------------------------------------------- TC-001
describe('TC-SLKP-001 round trip of all 9 tables', () => {
  it('restoring an export gives identical rows; junk is gone', async () => {
    const src = await fresh();
    await restoreBackup(src, parse(JSON.stringify(baseFile())));
    // extra user state on top: hidden default category, learned rules
    await src.categories.update('cafe', { hidden: true });
    await src.settings.put({ key: 'extra', value: 'x' });
    const exported = await createBackup(src);
    expect(exported.dbVersion).toBe(7);
    expect(Object.keys(exported.data).sort()).toEqual(['accounts', 'budgets', 'categories', 'images', 'recurring', 'recurringMarks', 'rules', 'settings', 'transactions']);
    const text = JSON.stringify(exported);

    const dst = await fresh();
    await dst.transactions.add(tx() as any);
    await dst.accounts.put({ id: 'junk', name: 'J', type: 'bank', initialBalance: 1, order: 9 });
    await dst.settings.put({ key: 'junk', value: 1 });
    await dst.budgets.put({ id: 'junk', limit: 1 });
    await restoreBackup(dst, parse(text));
    const a = await snapshot(src);
    const b = await snapshot(dst);
    const volatile = ['onboardingDone', 'lastBackupAt', 'lastBackupTxCount'];
    for (const t of Object.keys(a) as (keyof typeof a)[]) {
      if (t === 'settings') {
        const f = (rows: any[]) => rows.filter((s) => !volatile.includes(s.key)).sort((x, y) => x.key.localeCompare(y.key));
        expect(f(b[t])).toEqual(f(a[t]));
      } else expect(b[t], t).toEqual(a[t]);
    }
    expect(await dst.accounts.get('junk')).toBeUndefined();
    expect(await dst.budgets.get('junk')).toBeUndefined();
    expect((await dst.transactions.get(10))?.transferPeer).toBe(11);
    expect((await dst.accounts.get('acc-a'))?.hidden).toBe(true);
    expect((await dst.categories.get('cafe'))?.hidden).toBe(true);
    expect(await dst.rules.where('pattern').equals('grab').count()).toBe(2);
  });
});

// ---------------------------------------------------------------- TC-002
describe('TC-SLKP-002 figures and dedupe unchanged after restore', () => {
  const rows: ParsedTx[] = [
    { account: ACC, amount: 15000000, datetime: '2026-11-02T08:00:00', balance: 20000000, ref: 'MBVCB.10000000001', memo: 'Luong thang 11', counterparty: 'CONG TY X', maybeTruncated: false },
    { account: ACC, amount: -120000, datetime: '2026-11-03T09:15:42', balance: 19880000, ref: 'MBVCB.10000000002', memo: 'Thanh toan QR', counterparty: '', maybeTruncated: false },
    { account: ACC, amount: -250000, datetime: '2026-11-05T12:30:10', balance: 19630000, ref: 'MBVCB.10000000003', memo: 'Chuyen khoan', counterparty: '', maybeTruncated: false },
  ];
  it('same totals / balances / loans / budgets; re-import adds nothing', async () => {
    const d = await fresh();
    await d.accounts.put({ id: VCB, name: 'VCB •••9012', type: 'bank', bankId: 'vcb', number: ACC, initialBalance: 5000000, order: 1 });
    await d.accounts.update('cash', { initialBalance: 500000 });
    const r = await importParsed(d, rows, VCB);
    expect(r.added.length).toBe(3);
    await d.images.put({ hash: 'hash-old', importedAt: 1, found: 3 });
    await d.transactions.bulkAdd([
      tx({ amount: -30000, datetime: '2026-11-04T08:00:00' }),
      tx({ amount: 200000, datetime: '2026-11-04T09:00:00', categoryId: 'thu-khac' }),
      tx({ amount: -2000000, datetime: '2026-11-08T09:00:00', categoryId: 'vay-no', person: 'A. Nguyen' }),
      tx({ amount: 700000, datetime: '2026-11-09T09:00:00', categoryId: 'vay-no', person: 'B. Tran' }),
      tx({ amount: -1000000, datetime: '2026-11-10T09:00:00', categoryId: 'rut-tien-mat' }),
    ] as any);
    await d.budgets.bulkPut([{ id: 'total', limit: 5_000_000 }, { id: 'an-uong', limit: 100_000 }]);
    const figures = async (x: MoneyDB) => {
      const txs = (await x.transactions.toArray()).filter((t) => t.datetime.startsWith('2026-11'));
      const all = await x.transactions.toArray();
      const cats = new Map((await x.categories.toArray()).map((c) => [c.id, c]));
      return {
        totals: totals(txs, cats),
        balances: accountBalances(all, await x.accounts.toArray()).map((b) => [b.account.id, b.balance]),
        loans: loanBalances(all),
        budget: budgetStatus(txs, await x.budgets.toArray(), cats),
      };
    };
    const before = await figures(d);
    expect(before.totals.income).toBeGreaterThan(0);
    const dst = await fresh();
    await restoreBackup(dst, parse(JSON.stringify(await createBackup(d))));
    expect(await figures(dst)).toEqual(before);
    const again = await importParsed(dst, rows, VCB);
    expect(again.added.length).toBe(0);
    expect(await dst.transactions.count()).toBe(await d.transactions.count());
    expect(await dst.images.get('hash-old')).toBeTruthy();
    // the stored dedupe key is untouched
    const row = await dst.transactions.filter((t) => t.amount === -120000).first();
    expect(row?.dedupeKey).toBe(dedupeKey(rows[1]));
  });
});

// ---------------------------------------------------------------- TC-003
describe('TC-SLKP-003 not a backup / from a newer app', () => {
  const NOTJSON = 'File không phải file sao lưu hợp lệ (không đọc được JSON).';
  const NOTAPP = 'Đây không phải file sao lưu của app Money Trail.';
  const NEWER = 'File sao lưu được tạo từ phiên bản app mới hơn. Hãy cập nhật app trước.';
  it.each([
    ['jpeg bytes', 'ÿØÿà\u0000\u0010JFIF', NOTJSON],
    ['empty', '', NOTJSON],
    ['brace', '{', NOTJSON],
    ['other app', JSON.stringify({ ...baseFile(), app: 'other' }), NOTAPP],
    ['format string', JSON.stringify({ app: 'money-trail', format: '1' }), NOTAPP],
    ['null', 'null', NOTAPP],
    ['dbVersion 8', mutate((f) => (f.dbVersion = 8)), NEWER],
    ['format 2', mutate((f) => (f.format = 2)), NEWER],
    ['dbVersion missing', mutate((f) => delete f.dbVersion), NEWER],
    ['dbVersion string', mutate((f) => (f.dbVersion = 'x')), NEWER],
  ])('%s', async (_n, text, msg) => {
    const d = await fresh();
    const before = await d.transactions.count();
    expect(() => parse(text)).toThrow(msg);
    expect(await d.transactions.count()).toBe(before);
  });
});

// ---------------------------------------------------------------- TC-004
describe('TC-SLKP-004 missing tables', () => {
  it('v7 file missing a table / table not an array is rejected', () => {
    rejectsWith(mutate((f) => delete f.data.recurring), 'File sao lưu bị thiếu dữ liệu (recurring).');
    rejectsWith(mutate((f) => delete f.data.accounts), 'File sao lưu bị thiếu dữ liệu (accounts).');
    rejectsWith(mutate((f) => (f.data.rules = {})), 'File sao lưu bị thiếu dữ liệu (rules).');
  });
  it('v3 file without accounts and v5 file without recurring are accepted and migrated', () => {
    const v3 = baseFile();
    v3.dbVersion = 3;
    delete v3.data.accounts; delete v3.data.recurring; delete v3.data.recurringMarks;
    v3.data.transactions = [tx({ id: 1, accountId: undefined })];
    const b3 = parse(JSON.stringify(v3));
    expect(b3.dbVersion).toBe(7);
    expect(b3.data.accounts.some((a) => a.id === 'cash')).toBe(true);
    const v5 = baseFile();
    v5.dbVersion = 5;
    delete v5.data.recurring; delete v5.data.recurringMarks;
    const b5 = parse(JSON.stringify(v5));
    expect(b5.data.recurring).toEqual([]);
    expect(b5.data.recurringMarks).toEqual([]);
  });
});

// ---------------------------------------------------------------- TC-005
describe('TC-SLKP-005 broken transaction fields', () => {
  const withTx = (o: any) => mutate((f) => Object.assign(f.data.transactions[0], o));
  it.each([
    ['amount string', { amount: '5000' }],
    ['amount fractional', { amount: 12500.5 }],
    ['amount zero', { amount: 0 }],
    ['amount null', { amount: null }],
    ['datetime dd/mm/yyyy', { datetime: '03/11/2026 09:15' }],
    ['datetime date only', { datetime: '2026-11-03' }],
    ['datetime with Z', { datetime: '2026-11-03T09:15:42Z' }],
    ['datetime with ms', { datetime: '2026-11-03T09:15:42.000' }],
    ['datetime empty', { datetime: '' }],
    ['source momo', { source: 'momo' }],
  ])('rejects %s', (_n, o) => {
    rejectsWith(withTx(o), /^File sao lưu (bị hỏng \(|có giao dịch bị hỏng)/);
  });
  it.each([
    ['negative', { amount: -120000 }],
    ['positive', { amount: 3000000 }],
    ['no seconds', { datetime: '2026-11-03T09:15' }],
    ['with seconds', { datetime: '2026-11-03T09:15:42' }],
  ])('accepts %s', (_n, o) => {
    expect(() => parse(withTx(o))).not.toThrow();
  });
  it('a rejected file leaves the DB untouched (parse is pure)', async () => {
    const d = await fresh();
    await d.transactions.add(tx() as any);
    expect(() => parse(withTx({ amount: 0 }))).toThrow();
    expect(await d.transactions.count()).toBe(1);
  });
  it('OBS: datetime that matches the pattern but is not a real date (month 13)', () => {
    // BA: "datetime sai dạng"; a nonsense date would sort/aggregate into a month that does not exist.
    expect(() => parse(withTx({ datetime: '2026-13-45T25:61:99' }))).toThrow(BROKEN);
  });
});

// ---------------------------------------------------------------- TC-006
describe('TC-SLKP-006 categoryId', () => {
  it('unknown category is rejected; null / hidden are accepted', () => {
    rejectsWith(mutate((f) => (f.data.transactions[0].categoryId = 'khong-co')), BROKEN);
    expect(() => parse(mutate((f) => (f.data.transactions[0].categoryId = null)))).not.toThrow();
    expect(() => parse(mutate((f) => {
      f.data.categories.find((c: any) => c.id === 'cafe').hidden = true;
      f.data.transactions[0].categoryId = 'cafe';
    }))).not.toThrow();
  });
  it('v3 file pointing at a category only added by migration (vay-no) is accepted', () => {
    const f = baseFile();
    f.dbVersion = 3;
    delete f.data.accounts; delete f.data.recurring; delete f.data.recurringMarks;
    f.data.categories = f.data.categories.filter((c: any) => !['vay-no', 'thu-chi-ho', 'chuyen-noi-bo'].includes(c.id));
    f.data.transactions = [tx({ id: 1, categoryId: 'vay-no', person: 'A. Nguyen', accountId: undefined })];
    const b = parse(JSON.stringify(f));
    expect(b.data.categories.some((c) => c.id === 'vay-no')).toBe(true);
  });
});

// ---------------------------------------------------------------- TC-007
describe('TC-SLKP-007 accounts', () => {
  it('orphan accountId / no cash -> thiếu tài khoản', () => {
    rejectsWith(mutate((f) => (f.data.transactions[0].accountId = 'acc-khong-ton-tai')), `${BROKEN}thiếu tài khoản).`);
    rejectsWith(mutate((f) => (f.data.accounts = f.data.accounts.filter((a: any) => a.id !== 'cash').concat([]))), `${BROKEN}thiếu tài khoản).`);
  });
  it.each([
    ['missing', undefined], ['string', '100'], ['fractional', 1.5], ['NaN->null', null],
  ])('initialBalance %s rejected', (_n, v) => {
    rejectsWith(mutate((f) => {
      const a = f.data.accounts.find((x: any) => x.id === 'acc-a');
      if (v === undefined) delete a.initialBalance; else a.initialBalance = v;
    }), BROKEN);
  });
  it('negative and zero balances accepted', () => {
    for (const v of [-2000000, 0]) expect(() => parse(mutate((f) => (f.data.accounts[2].initialBalance = v)))).not.toThrow();
  });
  it('v3 file: accounts are rebuilt, a missing initialBalance in file is irrelevant', () => {
    const f = baseFile();
    f.dbVersion = 3;
    f.data.accounts = [{ id: 'cash', name: 'x', type: 'cash', order: 0 }];
    delete f.data.recurring; delete f.data.recurringMarks;
    f.data.transactions = [tx({ id: 1, accountId: undefined })];
    const b = parse(JSON.stringify(f));
    expect(b.data.accounts.every((a) => Number.isInteger(a.initialBalance))).toBe(true);
  });
});

// ---------------------------------------------------------------- TC-008
describe('TC-SLKP-008 transferPeer', () => {
  it('valid pair accepted and survives restore with id + peer', async () => {
    const d = await fresh();
    await restoreBackup(d, parse(JSON.stringify(baseFile())));
    expect((await d.transactions.get(10))!.transferPeer).toBe(11);
    expect((await d.transactions.get(11))!.transferPeer).toBe(10);
  });
  it('(a) pointing outside the file is rejected', () => {
    rejectsWith(mutate((f) => (f.data.transactions.find((t: any) => t.id === 10).transferPeer = 999)), BROKEN);
  });
  it('(b) null / absent accepted', () => {
    expect(() => parse(mutate((f) => (f.data.transactions[0].transferPeer = null)))).not.toThrow();
  });
  it('(c) pointing at itself is rejected', () => {
    rejectsWith(mutate((f) => (f.data.transactions.find((t: any) => t.id === 10).transferPeer = 10)), `${BROKEN}liên kết chuyển tiền).`);
  });
  it('(d) v6 file without the field: accepted, no field added', () => {
    const f = baseFile();
    f.dbVersion = 6;
    for (const t of f.data.transactions) delete t.transferPeer;
    const b = parse(JSON.stringify(f));
    expect(b.data.transactions.some((t) => 'transferPeer' in t)).toBe(false);
  });
});

// ---------------------------------------------------------------- TC-009
describe('TC-SLKP-009 recurring thresholds', () => {
  const rec = (o: any) => mutate((f) => Object.assign(f.data.recurring[0], o));
  it.each([
    ['day 1', { day: 1 }], ['day 31', { day: 31 }], ['amount 1', { amount: 1 }], ['interval 1', { interval: 1 }],
    ['interval 12', { interval: 12 }], ['startMonth 2026-11', { startMonth: '2026-11' }],
  ])('accepts %s', (_n, o) => expect(() => parse(rec(o))).not.toThrow());
  it('accepts missing interval', () => {
    expect(() => parse(mutate((f) => delete f.data.recurring[0].interval))).not.toThrow();
  });
  it.each([
    ['day 0', { day: 0 }], ['day 32', { day: 32 }], ['day 15.5', { day: 15.5 }],
    ['amount -100000', { amount: -100000 }], ['amount 0', { amount: 0 }], ['amount 1500000.5', { amount: 1500000.5 }],
    ['interval 0', { interval: 0 }], ['interval 13', { interval: 13 }],
    ['startMonth 2026-1', { startMonth: '2026-1' }],
    ['accountId unknown', { accountId: 'acc-khong-co' }], ['categoryId unknown', { categoryId: 'khong-co' }],
  ])('rejects %s', (_n, o) => rejectsWith(rec(o), `${BROKEN}khoản cố định).`));
  it('mark key as number rejected', () => {
    rejectsWith(mutate((f) => (f.data.recurringMarks[0].key = 5)), `${BROKEN}khoản cố định).`);
  });
});

// ---------------------------------------------------------------- TC-010
describe('TC-SLKP-010 old files v1 / v4 / v5', () => {
  it('(a) v1: user edits kept, missing defaults added, cash account from cashInitial', async () => {
    const f: any = {
      app: 'money-trail', format: 1, dbVersion: 1, exportedAt: '2026-01-01T00:00:00.000Z',
      data: {
        transactions: [
          { id: 1, source: 'cash', amount: -50000, datetime: '2026-01-02T10:00:00', memo: 'x', categoryId: 'an-uong', createdAt: 1, updatedAt: 1 },
          { id: 2, source: 'cash', amount: 100000, datetime: '2026-01-03T10:00:00', memo: 'y', categoryId: 'thu-khac', createdAt: 1, updatedAt: 1 },
        ],
        categories: DEFAULT_CATEGORIES.filter((c) => c.id !== 'cafe' && c.order < 20).map((c) => ({ ...c, ...(c.id === 'an-uong' ? { name: 'Ăn ngoài' } : {}), ...(c.id === 'giai-tri' ? { hidden: true } : {}) })),
        rules: [
          { id: 1, pattern: 'grab', categoryId: 'chi-khac', learned: true, updatedAt: 1 },
          { id: 2, pattern: 'pho bo', categoryId: 'an-uong', learned: true, updatedAt: 1 },
        ],
        budgets: [], settings: [{ key: 'cashInitial', value: 500000 }], images: [],
      },
    };
    const d = await fresh();
    await restoreBackup(d, parse(JSON.stringify(f)));
    expect((await d.categories.get('an-uong'))!.name).toBe('Ăn ngoài');
    expect((await d.categories.get('giai-tri'))!.hidden).toBe(true);
    expect((await d.categories.get('giai-tri'))!.kind).toBe('expense');
    for (const c of DEFAULT_CATEGORIES) expect(await d.categories.get(c.id), c.id).toBeTruthy();
    // user's own 'grab' rule is kept as the user left it (not overwritten by the default)
    const grab = await d.rules.where('pattern').equals('grab').toArray();
    expect(grab.length).toBe(1);
    expect(grab[0].categoryId).toBe('chi-khac');
    expect(await d.rules.where('pattern').equals('pho bo').count()).toBe(1);
    expect((await d.accounts.get('cash'))!.initialBalance).toBe(500000);
    expect((await d.transactions.toArray()).every((t) => t.accountId === 'cash')).toBe(true);
    expect(await d.recurring.count()).toBe(0);
    expect(await d.recurringMarks.count()).toBe(0);
    // the re-export is itself a valid backup
    const reexp = JSON.stringify(await createBackup(d));
    expect(() => parse(reexp)).not.toThrow();
  });
  it('(b) v4: bank account without bankId becomes vcb', async () => {
    const f = baseFile();
    f.dbVersion = 4;
    delete f.data.recurring; delete f.data.recurringMarks;
    delete f.data.accounts[1].bankId;
    delete f.data.accounts[2].bankId; // acc-a hidden bank: also legacy, defaults to vcb in v5 step
    const b = parse(JSON.stringify(f));
    expect(b.data.accounts.find((a) => a.id === VCB)!.bankId).toBe('vcb');
    expect(b.data.recurring).toEqual([]);
  });
  it('(c) v5: recurring tables empty', async () => {
    const f = baseFile();
    f.dbVersion = 5;
    delete f.data.recurring; delete f.data.recurringMarks;
    const d = await fresh();
    await restoreBackup(d, parse(JSON.stringify(f)));
    expect(await d.recurring.count()).toBe(0);
    expect(await d.recurringMarks.count()).toBe(0);
    const reexp = JSON.stringify(await createBackup(d));
    expect(() => parse(reexp)).not.toThrow();
  });
});

// ---------------------------------------------------------------- TC-011
describe('TC-SLKP-011 v3 file derives accounts from account numbers', () => {
  it('cash + vcb-<number>, every tx tagged, integer initial balances', async () => {
    const bank = (id: number, amount: number, balance: number, account = ACC) =>
      ({ id, source: 'bank', amount, datetime: `2026-11-0${id}T09:00:00`, memo: 'm', categoryId: 'an-uong', account, balance, ref: 'R' + id, dedupeKey: `${account}|2026-11-0${id}T09:00:00|${amount}`, createdAt: 1, updatedAt: 1 });
    const f: any = {
      app: 'money-trail', format: 1, dbVersion: 3, exportedAt: '2026-11-30T00:00:00.000Z',
      data: {
        transactions: [
          bank(1, -120000, 4760000), bank(2, -10000, 4750000), bank(3, 20000, 4770000),
          tx({ id: 4, accountId: undefined }), tx({ id: 5, accountId: undefined, amount: 20000 }),
          bank(6, -5000, 1000, '12'),
        ],
        categories: DEFAULT_CATEGORIES.map((c) => ({ ...c })), rules: [], budgets: [],
        settings: [{ key: 'cashInitial', value: 500000 }], images: [],
      },
    };
    const d = await fresh();
    await restoreBackup(d, parse(JSON.stringify(f)));
    const accs = await d.accounts.toArray();
    expect((await d.accounts.get('cash'))!.initialBalance).toBe(500000);
    const vcb = await d.accounts.get(VCB);
    expect(vcb).toBeTruthy();
    expect(vcb!.bankId).toBe('vcb');
    expect(vcb!.name).toBe('VCB •••9012');
    expect(accs.every((a) => Number.isInteger(a.initialBalance))).toBe(true);
    const txs = await d.transactions.toArray();
    expect(txs.filter((t) => t.account === ACC).every((t) => t.accountId === VCB)).toBe(true);
    expect(txs.filter((t) => t.source === 'cash').every((t) => t.accountId === 'cash')).toBe(true);
    const ids = new Set(accs.map((a) => a.id));
    expect(txs.every((t) => ids.has(t.accountId!))).toBe(true);
    // record actual handling of the 2-digit number
    console.log('TC-011 short-number row accountId =', txs.find((t) => t.id === 6)!.accountId, '| accounts =', accs.map((a) => a.id).join(','));
  });
});

// ---------------------------------------------------------------- TC-013
describe('TC-SLKP-013 v6 backup on v7 and DB upgrade v1..v6 -> v7', () => {
  it('(A) v6 file restores and re-exports as v7, rows intact', async () => {
    const f = baseFile();
    f.dbVersion = 6;
    f.data.rules = [{ id: 1, pattern: 'grab', categoryId: 'di-chuyen', learned: true, updatedAt: 1 }];
    for (const t of f.data.transactions) delete t.transferPeer;
    const d = await fresh();
    await restoreBackup(d, parse(JSON.stringify(f)));
    const out = await createBackup(d);
    expect(out.dbVersion).toBe(7);
    expect(out.data.transactions).toEqual(f.data.transactions);
    expect(out.data.recurring).toEqual(f.data.recurring);
    expect(out.data.recurringMarks).toEqual(f.data.recurringMarks);
    expect(out.data.rules).toEqual(f.data.rules);
  });

  const V1 = { transactions: '++id, source, datetime, categoryId, dedupeKey, [source+datetime]', categories: 'id, kind, order', rules: '++id, &pattern, categoryId', budgets: 'id', settings: 'key', images: 'hash' };
  const V4 = { ...V1, transactions: '++id, source, accountId, datetime, categoryId, dedupeKey, [source+datetime]', accounts: 'id, type, order' };
  const V6 = { ...V4, recurring: 'id, accountId, categoryId', recurringMarks: 'key, recurringId' };
  it.each([1, 3, 4, 5, 6])('(B) DB at v%i upgrades to v7 with data intact', async (ver) => {
    const name = `qa-slkp-up-${ver}-${n++}`;
    const old = new Dexie(name);
    old.version(ver).stores(ver >= 6 ? V6 : ver >= 4 ? V4 : V1);
    await old.open();
    const withAcc = ver >= 4;
    await old.table('categories').bulkAdd(DEFAULT_CATEGORIES.filter((c) => ['an-uong', 'cafe', 'luong', 'thu-khac'].includes(c.id)).map((c) => ({ ...c, ...(c.id === 'an-uong' ? { name: 'Ăn ngoài' } : {}), ...(c.id === 'cafe' ? { hidden: true } : {}) })));
    await old.table('rules').add({ pattern: 'pho bo', categoryId: 'an-uong', learned: true, updatedAt: 1 });
    await old.table('settings').put({ key: 'cashInitial', value: 500000 });
    if (withAcc) await old.table('accounts').bulkAdd([
      { id: 'cash', name: 'Tiền mặt', type: 'cash', initialBalance: 500000, order: 0 },
      { id: VCB, name: 'VCB', type: 'bank', bankId: 'vcb', number: ACC, initialBalance: 0, order: 1 },
    ]);
    const mk = (o: any) => ({ memo: '', categoryId: 'an-uong', createdAt: 1, updatedAt: 1, ...(withAcc ? { accountId: 'cash' } : {}), ...o });
    await old.table('transactions').bulkAdd([
      mk({ source: 'cash', amount: -10000, datetime: '2026-11-01T10:00:00' }),
      mk({ source: 'cash', amount: -20000, datetime: '2026-11-02T10:00:00' }),
      mk({ source: 'cash', amount: 30000, datetime: '2026-11-03T10:00:00', categoryId: 'thu-khac' }),
      mk({ source: 'bank', amount: -40000, datetime: '2026-11-04T10:00:00', account: ACC, balance: 960000, ...(withAcc ? { accountId: VCB } : {}) }),
      mk({ source: 'bank', amount: 50000, datetime: '2026-11-05T10:00:00', account: ACC, balance: 1010000, categoryId: 'thu-khac', ...(withAcc ? { accountId: VCB } : {}) }),
    ]);
    if (ver >= 6) {
      await old.table('recurring').add({ id: 'rec-1', name: 'R', amount: 1500000, direction: 'out', categoryId: 'an-uong', accountId: 'cash', day: 5, startMonth: '2026-10', interval: 1, active: true, createdAt: 1 });
      await old.table('recurringMarks').add({ key: 'rec-1|2026-11', recurringId: 'rec-1', status: 'skipped', at: 1 });
    }
    old.close();

    const d = new MoneyDB(name);
    await d.open();
    const txs = await d.transactions.toArray();
    expect(txs.map((t) => t.amount).sort((a, b) => a - b)).toEqual([-40000, -20000, -10000, 30000, 50000]);
    const accIds = new Set((await d.accounts.toArray()).map((a) => a.id));
    expect(accIds.has('cash')).toBe(true);
    expect(txs.every((t) => t.accountId && accIds.has(t.accountId))).toBe(true);
    expect(txs.some((t) => 'transferPeer' in t)).toBe(false);
    expect((await d.categories.get('an-uong'))!.name).toBe('Ăn ngoài');
    expect((await d.categories.get('cafe'))!.hidden).toBe(true);
    expect(await d.rules.where('pattern').equals('pho bo').count()).toBe(1);
    if (ver >= 6) { expect(await d.recurring.count()).toBe(1); expect(await d.recurringMarks.count()).toBe(1); }
    // v7: pattern is no longer unique
    await d.rules.bulkAdd([
      { pattern: 'dup', categoryId: 'an-uong', learned: true, direction: 'in', updatedAt: 1 },
      { pattern: 'dup', categoryId: 'an-uong', learned: true, direction: 'out', updatedAt: 1 },
    ]);
    expect(await d.rules.where('pattern').equals('dup').count()).toBe(2);
    expect(d.rules.schema.idxByName.pattern.unique).toBeFalsy();
    // and the migrated DB exports a valid file
    const reexp = JSON.stringify(await createBackup(d));
    expect(() => parse(reexp)).not.toThrow();
    d.close();
  });
});

// ---------------------------------------------------------------- TC-014
describe('TC-SLKP-014 atomic restore', () => {
  async function seedFull(d: MoneyDB) {
    await restoreBackup(d, parse(JSON.stringify(baseFile())));
    await d.transactions.bulkAdd(Array.from({ length: 30 }, (_, i) => tx({ amount: -(i + 1) * 1000 })) as any);
    await d.settings.put({ key: 'lastBackupAt', value: 12345 });
  }
  it.each([
    ['duplicate transaction ids', (f: any) => { f.data.transactions[1].id = f.data.transactions[0].id; }],
    ['duplicate category ids', (f: any) => { f.data.categories.push({ ...f.data.categories[0] }); }],
    ['duplicate account ids', (f: any) => { f.data.accounts.push({ ...f.data.accounts[1] }); }],
  ])('%s -> throws, nothing changed', async (_n, fn) => {
    const d = await fresh();
    await seedFull(d);
    const before = await snapshot(d);
    const f = baseFile();
    fn(f);
    // Duplicate transaction ids are now refused by parseBackup itself; the write is still atomic if
    // such a file gets past it, so restore the raw object directly to test the rollback.
    const parsed = _n === 'duplicate transaction ids' ? (() => { expect(() => parse(JSON.stringify(f))).toThrow('File sao lưu bị hỏng ('); return f; })() : parse(JSON.stringify(f));
    await expect(restoreBackup(d, parsed)).rejects.toBeTruthy();
    const after = await snapshot(d);
    expect(after).toEqual(before);
    expect((await d.settings.get('lastBackupAt'))!.value).toBe(12345);
  });
});

// ---------------------------------------------------------------- TC-015
describe('TC-SLKP-015 settings after restore', () => {
  it('onboardingDone, lastBackupAt, lastBackupTxCount, createdAt repaired, no reminder', async () => {
    const f = baseFile();
    f.data.transactions = Array.from({ length: 120 }, (_, i) => tx({ id: i + 1, createdAt: i === 0 ? 'abc' : 1_700_000_000_000 }));
    f.data.settings = [{ key: 'cashInitial', value: 500000 }, { key: 'backupSnoozeUntil', value: Date.now() + 400 * 24 * 3600 * 1000 }];
    f.data.recurringMarks[0].txId = 1;
    const d = await fresh();
    const t0 = Date.now();
    await restoreBackup(d, parse(JSON.stringify(f)));
    expect((await d.settings.get('onboardingDone'))!.value).toBe(true);
    const last = (await d.settings.get('lastBackupAt'))!.value as number;
    expect(last).toBeGreaterThanOrEqual(t0);
    expect(last).toBeLessThan(Date.now() + 1000);
    expect((await d.settings.get('lastBackupTxCount'))!.value).toBe(120);
    const rows = await d.transactions.toArray();
    expect(rows.every((t) => typeof t.createdAt === 'number' && Number.isFinite(t.createdAt))).toBe(true);
    const first = oldestCreatedAt(rows, Date.now());
    expect(first).not.toBeNull();
    const snooze = ((await d.settings.get('backupSnoozeUntil'))?.value as number) ?? null;
    expect(backupReminder({ now: Date.now(), firstDataAt: first, lastBackupAt: last, snoozeUntil: snooze })).toBeNull();
  });
});

// ---------------------------------------------------------------- TC-017
describe('TC-SLKP-017 identity and table list', () => {
  it('names and tables', async () => {
    expect(new MoneyDB().name).toBe('money-trail');
    const d = await fresh();
    const b = await createBackup(d);
    expect(b.app).toBe('money-trail');
    expect(b.format).toBe(1);
    expect(b.dbVersion).toBe(7);
    expect(Object.keys(b.data).sort()).toEqual(d.tables.map((t) => t.name).sort());
  });
  it('fewerTransactionsWarning text (QĐ1)', () => {
    expect(fewerTransactionsWarning(300, 300)).toBeNull();
    expect(fewerTransactionsWarning(450, 300)).toBeNull();
    const w = fewerTransactionsWarning(120, 300)!;
    expect(w).toContain('180');
    expect(w).toContain('xuất sao lưu');
  });
  it('DEFAULT_RULES sanity: default rule patterns are unique (migration relies on it)', () => {
    const p = DEFAULT_RULES.map((r) => r.pattern);
    expect(new Set(p).size).toBe(p.length);
  });
});
