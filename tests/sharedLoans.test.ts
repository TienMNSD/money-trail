// Thu chi hộ (on behalf of others) and Vay nợ (loans): excluded from personal totals,
// loans tracked per person.
import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach } from 'vitest';
import { MoneyDB } from '../src/core/db';
import { importAs } from './helpers';
import { parseVcbText } from '../src/core/vcbParser';
import { learnCategory } from '../src/core/learn';
import { cashBalance, loanBalances, totals, budgetStatus } from '../src/core/stats';
import { createBackup, parseBackup, restoreBackup } from '../src/core/backup';
import {
  DEPOSIT_CATEGORY,
  LOAN_CATEGORY,
  SHARED_CATEGORY,
  WITHDRAW_CATEGORY,
  transferAllowed,
} from '../src/core/categories';
import type { Transaction } from '../src/core/types';

(globalThis as any).CustomEvent ??= class<T> extends Event {
  detail: T;
  constructor(type: string, init?: CustomEventInit<T>) {
    super(type, init);
    this.detail = init?.detail as T;
  }
};

const A = '0123456789012';
let db: MoneyDB;
let n = 0;
beforeEach(async () => {
  db = new MoneyDB('shared-' + n++);
  await db.open();
});

const tx = (p: Partial<Transaction>): Transaction => ({
  source: 'cash',
  accountId: 'cash',
  amount: 0,
  datetime: '2026-12-15T10:00:00',
  memo: '',
  categoryId: null,
  createdAt: 0,
  updatedAt: 0,
  ...p,
});

describe('categories', () => {
  it('new databases have the two new categories', async () => {
    expect((await db.categories.get(SHARED_CATEGORY))!.kind).toBe('transfer');
    expect((await db.categories.get(LOAN_CATEGORY))!.kind).toBe('transfer');
  });

  it('direction/source rules for transfer categories', () => {
    expect(transferAllowed(WITHDRAW_CATEGORY, -1, 'bank')).toBe(true);
    expect(transferAllowed(WITHDRAW_CATEGORY, 1, 'bank')).toBe(false);
    expect(transferAllowed(WITHDRAW_CATEGORY, -1, 'cash')).toBe(false);
    expect(transferAllowed(DEPOSIT_CATEGORY, 1, 'bank')).toBe(true);
    expect(transferAllowed(DEPOSIT_CATEGORY, -1, 'bank')).toBe(false);
    for (const id of [SHARED_CATEGORY, LOAN_CATEGORY])
      for (const amount of [1, -1])
        for (const source of ['bank', 'cash'] as const) expect(transferAllowed(id, amount, source)).toBe(true);
  });
});

describe('totals and budgets exclude Thu chi hộ and Vay nợ', () => {
  it('both directions, both sources', async () => {
    const cats = new Map((await db.categories.toArray()).map((c) => [c.id, c]));
    const txs = [
      tx({ source: 'bank', amount: 730000, categoryId: SHARED_CATEGORY }),
      tx({ source: 'bank', amount: -700000, categoryId: SHARED_CATEGORY }),
      tx({ source: 'cash', amount: -500000, categoryId: LOAN_CATEGORY, person: 'Nam' }),
      tx({ source: 'cash', amount: -30000, categoryId: 'an-uong' }),
    ];
    expect(totals(txs, cats)).toEqual({ income: 0, expense: 30000, net: -30000 });
    expect(budgetStatus(txs, [{ id: 'total', limit: 100000 }], cats)[0].spent).toBe(30000);
  });

  it('cash on-behalf/loan transactions still move the cash wallet', () => {
    const txs = [tx({ amount: -500000, categoryId: LOAN_CATEGORY, person: 'Nam' }), tx({ amount: 200000, categoryId: SHARED_CATEGORY })];
    expect(cashBalance(txs, 1000000)).toBe(700000);
  });
});

describe('loanBalances', () => {
  it('positive = they owe you, negative = you owe them; settled people are hidden', () => {
    const txs = [
      tx({ amount: -500000, categoryId: LOAN_CATEGORY, person: 'Nam' }), // lend Nam 500k
      tx({ source: 'bank', amount: 200000, categoryId: LOAN_CATEGORY, person: 'Nam ' }), // Nam repays 200k
      tx({ amount: 300000, categoryId: LOAN_CATEGORY, person: 'Hùng' }), // borrow 300k from Hùng
      tx({ amount: -100000, categoryId: LOAN_CATEGORY, person: 'Lan' }),
      tx({ amount: 100000, categoryId: LOAN_CATEGORY, person: 'Lan' }), // settled
      tx({ amount: -50000, categoryId: 'an-uong', person: 'Nam' }), // not a loan
    ];
    expect(loanBalances(txs)).toEqual([
      { person: 'Nam', balance: 300000 },
      { person: 'Hùng', balance: -300000 },
    ]);
  });

  it('loans without a name are grouped under an empty name', () => {
    expect(loanBalances([tx({ amount: -1000, categoryId: LOAN_CATEGORY })])).toEqual([{ person: '', balance: 1000 }]);
  });
});

describe('auto-learn', () => {
  const card = (amt: string, dt: string, bal: string, memo: string) =>
    `S6 du TK VCB ${A} ${amt} VND luc ${dt}. S6 du ${bal} VND. Ref IBVCB.${dt.replace(/\D/g, '')}.1.${memo}\n`;

  it('incoming "Tien an thang 12" marked as Thu chi hộ once -> next month is auto-marked', async () => {
    // Not the last card of the screenshot, so its memo is complete and can be learned from.
    const r = await importAs(
      db,
      parseVcbText(
        card('+730,000', '15-12-2026 12:39:25', '1,000,000', 'Tien an thang 12 nam 2026') +
          card('-1,000', '14-12-2026 08:00:00', '270,000', 'x'),
      ),
    );
    const tienAn = r.added.find((t) => t.amount === 730000)!;
    expect(tienAn.partial).toBe(false);
    expect(await learnCategory(db, tienAn, SHARED_CATEGORY)).toBe(true);
    const r2 = await importAs(db, parseVcbText(card('+730,000', '15-01-2027 12:00:00', '2,000,000', 'Tien an thang 1 nam 2027')));
    expect(r2.added[0].categoryId).toBe(SHARED_CATEGORY);
  });

  it('a bank transaction auto-assigned to Vay nợ reuses the name typed for that counterparty', async () => {
    const out = (dt: string, bal: string) =>
      `S6 du TK VCB ${A} -500,000 VND luc ${dt}. S6 du ${bal} VND. Ref MBVCB.1.NGUYEN VAN A chuyen tien.CT tu ${A} NGUYEN VAN A toi 9988776655 TRAN VAN NAM`;
    const r = await importAs(db, parseVcbText(out('15-12-2026 10:00:00', '1,000,000')));
    await db.transactions.update(r.added[0].id!, { categoryId: LOAN_CATEGORY, person: 'Nam' });
    await learnCategory(db, r.added[0], LOAN_CATEGORY);
    const r2 = await importAs(db, parseVcbText(out('16-12-2026 10:00:00', '500,000')));
    expect(r2.added[0]).toMatchObject({ categoryId: LOAN_CATEGORY, person: 'Nam' });
  });

  it('incoming money can never be auto-assigned to Rút tiền mặt', async () => {
    const r = await importAs(db, parseVcbText(card('+100,000', '15-12-2026 12:00:00', '1,000,000', 'rut tien hoan lai')));
    expect(r.added[0].categoryId).not.toBe(WITHDRAW_CATEGORY);
  });
});

describe('upgrade and backup compatibility (v2 -> v3)', () => {
  it('a v2 database gains the new categories, keeping user edits', async () => {
    const Dexie = (await import('dexie')).default;
    const name = 'shared-upgrade';
    const old = new Dexie(name);
    old.version(2).stores({ transactions: '++id, source, datetime, categoryId, dedupeKey, [source+datetime]', categories: 'id, kind, order', rules: '++id, &pattern, categoryId', budgets: 'id', settings: 'key', images: 'hash' });
    await old.open();
    await old.table('categories').add({ id: 'an-uong', name: 'Ăn', icon: '🍜', kind: 'expense', color: '#000', order: 1 });
    old.close();
    const upgraded = new MoneyDB(name);
    await upgraded.open();
    expect(await upgraded.categories.get(LOAN_CATEGORY)).toBeTruthy();
    expect(await upgraded.categories.get(SHARED_CATEGORY)).toBeTruthy();
    expect((await upgraded.categories.get('an-uong'))!.name).toBe('Ăn');
  });

  it('a v2 backup file restores with the new categories', async () => {
    const b = await createBackup(db);
    const v2 = {
      ...b,
      dbVersion: 2,
      data: { ...b.data, categories: b.data.categories.filter((c) => c.id !== LOAN_CATEGORY && c.id !== SHARED_CATEGORY) },
    };
    await restoreBackup(db, parseBackup(JSON.stringify(v2), db.verno));
    expect(await db.categories.get(LOAN_CATEGORY)).toBeTruthy();
    expect(await db.categories.get(SHARED_CATEGORY)).toBeTruthy();
  });

  it('person survives a backup round-trip', async () => {
    await db.transactions.add(tx({ amount: -1, categoryId: LOAN_CATEGORY, person: 'Nam' }));
    const json = JSON.stringify(await createBackup(db));
    const other = new MoneyDB('shared-other-' + n++);
    await other.open();
    await restoreBackup(other, parseBackup(json, other.verno));
    expect((await other.transactions.toArray())[0].person).toBe('Nam');
  });
});

describe('review fixes', () => {
  const ib = (amt: string, dt: string, bal: string, memo: string) =>
    `S6 du TK VCB ${A} ${amt} VND luc ${dt}. S6 du ${bal} VND. Ref IBVCB.${dt.replace(/\D/g, '')}.1.${memo}\n`;
  const filler = ib('-1,000', '01-12-2026 08:00:00', '1', 'x');

  it('#1 a rule learned from incoming money never applies to outgoing money', async () => {
    const r = await importAs(db, parseVcbText(ib('+730,000', '15-12-2026 12:39:25', '1,000,000', 'Tien an thang 12 nam 2026') + filler));
    await learnCategory(db, r.added.find((t) => t.amount === 730000)!, SHARED_CATEGORY);
    const r2 = await importAs(db, parseVcbText(ib('-150,000', '16-12-2026 12:00:00', '850,000', 'Tien an trua') + filler));
    expect(r2.added.find((t) => t.amount === -150000)!.categoryId).toBe('an-uong');
    const r3 = await importAs(db, parseVcbText(ib('+730,000', '15-01-2027 12:00:00', '2,000,000', 'Tien an thang 1 nam 2027') + filler));
    expect(r3.added.find((t) => t.amount === 730000)!.categoryId).toBe(SHARED_CATEGORY);
  });

  const mb = (amt: string, dt: string, bal: string, who: string) =>
    `S6 du TK VCB ${A} ${amt} VND luc ${dt}. S6 du ${bal} VND. Ref MBVCB.${dt.replace(/\D/g, '')}.NGUYEN VAN A chuyen tien.CT tu ${A} NGUYEN VAN A toi 9988776655 ${who}\n`;

  it('#2 an auto-assigned loan reuses the name you typed for that counterparty', async () => {
    const r = await importAs(db, parseVcbText(mb('-500,000', '15-12-2026 10:00:00', '1,000,000', 'TRAN VAN NAM')));
    await db.transactions.update(r.added[0].id!, { categoryId: LOAN_CATEGORY, person: 'Nam' });
    await learnCategory(db, r.added[0], LOAN_CATEGORY);
    await importAs(db, parseVcbText(mb('-200,000', '16-12-2026 10:00:00', '800,000', 'TRAN VAN NAM')));
    expect(loanBalances(await db.transactions.toArray())).toEqual([{ person: 'Nam', balance: 700000 }]);
  });

  it('#3 completing a cut-off memo that reveals a loan sets the person', async () => {
    const r = await importAs(db, parseVcbText(mb('-500,000', '15-12-2026 10:00:00', '1,000,000', 'TRAN VAN NAM') + filler));
    await learnCategory(db, r.added.find((t) => t.amount === -500000)!, LOAN_CATEGORY);
    // First seen cut off (no recipient yet), later complete.
    const cut = `S6 du TK VCB ${A} -300,000 VND luc 17-12-2026 10:00:00. S6 du 700,000 VND. Ref MBVCB.1.NGUYEN VAN A chuyen`;
    await importAs(db, parseVcbText(cut));
    await importAs(db, parseVcbText(mb('-300,000', '17-12-2026 10:00:00', '700,000', 'TRAN VAN NAM') + filler));
    const t = (await db.transactions.toArray()).find((x) => x.amount === -300000)!;
    expect(t).toMatchObject({ categoryId: LOAN_CATEGORY, person: 'TRAN VAN NAM' });
  });

  it('#4 restoring a v2 backup does not bring back built-in rules the user deleted', async () => {
    const b = await createBackup(db);
    const v2 = {
      ...b,
      dbVersion: 2,
      data: {
        ...b.data,
        categories: b.data.categories.filter((c) => c.id !== LOAN_CATEGORY && c.id !== SHARED_CATEGORY),
        rules: b.data.rules.filter((r) => r.pattern !== 'com'),
      },
    };
    await restoreBackup(db, parseBackup(JSON.stringify(v2), db.verno));
    expect(await db.rules.where('pattern').equals('com').first()).toBeUndefined();
    expect(await db.categories.get(LOAN_CATEGORY)).toBeTruthy();
  });
});
