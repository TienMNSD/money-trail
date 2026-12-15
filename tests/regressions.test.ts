// Regression tests for issues found in code review.
import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach } from 'vitest';
import { MoneyDB } from '../src/core/db';
import { importParsed } from '../src/core/importer';
import { parseVcbText } from '../src/core/vcbParser';
import { bankBalance, bankGaps, cashBalance } from '../src/core/stats';
import { learnCategory } from '../src/core/learn';
import { suggestCategory, learnKey } from '../src/core/categorize';
import { WITHDRAW_CATEGORY, DEPOSIT_CATEGORY } from '../src/core/categories';

const A = '0123456789012';
let refN = 1000;
const card = (amt: string, dt: string, bal: string, memo: string) =>
  `Hôm nay - 12:00\nS6 du TK VCB ${A} ${amt} VND luc ${dt}. S6 du ${bal} VND. Ref MBVCB.${refN++}.${memo}\n`;

let db: MoneyDB;
let n = 0;
beforeEach(async () => {
  db = new MoneyDB('reg-' + n++);
  await db.open();
});

describe('review fixes', () => {
  it('#1 pay / refund / pay on one day (same balance twice) keeps all three', async () => {
    const t =
      card('-50,000', '15-12-2026 18:00:00', '950,000', 'grab') +
      card('+50,000', '15-12-2026 12:30:00', '1,000,000', 'hoan tien') +
      card('-50,000', '15-12-2026 09:00:00', '950,000', 'grab');
    const r = await importParsed(db, parseVcbText(t));
    expect(r.added).toHaveLength(3);
  });

  it('#1 OCR time misread (1 digit) is still a duplicate', async () => {
    const t = card('-50,000', '15-12-2026 12:39:25', '950,000', 'x');
    await importParsed(db, parseVcbText(t));
    const r = await importParsed(db, parseVcbText(t.replace('12:39:25', '12:59:25')));
    expect(r.added).toHaveLength(0);
  });

  it('#2 transfer + fee in the same second: no false gap, correct latest balance', async () => {
    const t =
      card('-1,100', '15-12-2026 10:00:05', '998,900', 'phi') +
      card('-100,000', '15-12-2026 10:00:05', '1,000,000', 'x') +
      card('+1,100,000', '15-12-2026 09:00:00', '1,100,000', 'luong');
    await importParsed(db, parseVcbText(t));
    const all = await db.transactions.toArray();
    expect([...bankGaps(all)]).toEqual([]);
    expect(bankBalance(all)!.balance).toBe(998900);
  });

  it('#3 completing a truncated memo re-categorizes (ATM) and updates cash', async () => {
    await importParsed(db, parseVcbText(`S6 du TK VCB ${A} -2,000,000 VND luc 15-12-2026 10:00:05. S6 du 1,000,000 VND. Ref MBVCB.123.`));
    await importParsed(
      db,
      parseVcbText(
        `S6 du TK VCB ${A} -2,000,000 VND luc 15-12-2026 10:00:05. S6 du 1,000,000 VND. Ref MBVCB.123.RUT TIEN ATM tai 123\n` +
          `S6 du TK VCB ${A} -1 VND luc 14-12-2026 10:00:05. S6 du 3,000,001 VND. Ref MBVCB.1.x`,
      ),
    );
    const all = await db.transactions.toArray();
    expect(all.find((x) => x.amount === -2000000)!.categoryId).toBe(WITHDRAW_CATEGORY);
    expect(cashBalance(all, 0)).toBe(2000000);
  });

  it('#3 a manual category is never overwritten by memo completion', async () => {
    await importParsed(db, parseVcbText(`S6 du TK VCB ${A} -2,000,000 VND luc 15-12-2026 10:00:05. S6 du 1,000,000 VND. Ref MBVCB.123.`));
    const t = (await db.transactions.toArray())[0];
    await db.transactions.update(t.id!, { categoryId: 'gia-dinh', categoryManual: true });
    await importParsed(db, parseVcbText(`S6 du TK VCB ${A} -2,000,000 VND luc 15-12-2026 10:00:05. S6 du 1,000,000 VND. Ref MBVCB.123.RUT TIEN ATM\nS6 du TK VCB ${A} -1 VND luc 14-12-2026 10:00:05. S6 du 3,000,001 VND. Ref MBVCB.1.x`));
    expect((await db.transactions.get(t.id!))!.categoryId).toBe('gia-dinh');
  });

  it('#4 does not learn from own-name transfer memos without recipient', async () => {
    await importParsed(db, parseVcbText(card('-45,000', '14-12-2026 13:07:24', '6,492,218', 'NGUYEN VAN A chuyen')));
    const tx = (await db.transactions.toArray())[0];
    expect(learnKey(tx)).toBe('');
    expect(await learnCategory(db, tx, 'gia-dinh')).toBe(false);
    const rules = await db.rules.toArray();
    const kinds = new Map((await db.categories.toArray()).map((c) => [c.id, c.kind]));
    expect(suggestCategory({ memo: 'NGUYEN VAN A rut tien atm', amount: -1 }, rules, { expense: 'x', income: 'y' }, (id) => kinds.get(id))).toBe(WITHDRAW_CATEGORY);
  });

  it('#4 still learns from incoming memos and counterparties', () => {
    expect(learnKey({ memo: 'Tien gui xe Thang 12 nam 2026' })).toBe('tien gui xe');
    expect(learnKey({ memo: 'x toi 1 GRAB', counterparty: 'GRAB' })).toBe('grab');
  });

  it('#7 glued year+hour parses; invalid times are rejected', () => {
    expect(parseVcbText(`S6 du TK VCB ${A} -5,000 VND luc 15-12-202610:00:05. S6 du 1 VND. Ref MBVCB.1.x`)).toHaveLength(1);
    expect(parseVcbText(`S6 du TK VCB ${A} -5,000 VND luc 15-12-2026 25:61:05. S6 du 1 VND. Ref MBVCB.1.x`)).toHaveLength(0);
  });

  it('amounts >= 1 billion', () => {
    const t = parseVcbText(`S6 du TK VCB ${A} +1,250,000,000 VND luc 15-12-2026 10:00:05. S6 du 1,251,000,000 VND. Ref MBVCB.1.x`);
    expect(t[0]).toMatchObject({ amount: 1250000000, balance: 1251000000 });
  });

  it('cash deposit into bank reduces the cash wallet', async () => {
    const r = await importParsed(db, parseVcbText(card('+300,000', '15-12-2026 10:00:00', '1,300,000', 'NOP TIEN MAT TAI QUAY')));
    expect(r.added[0].categoryId).toBe(DEPOSIT_CATEGORY);
    expect(cashBalance(await db.transactions.toArray(), 500000)).toBe(200000);
  });

  it('last card with full recipient is not marked partial', () => {
    const t = parseVcbText(card('-40,000', '15-12-2026 12:53:41', '1,332,218', 'A chuyen tien.CT tu 1 A toi #TKP#X#HKD B'));
    expect(t[0].maybeTruncated).toBe(false);
  });
});

describe('db upgrade', () => {
  // Node 18 has no global CustomEvent (Dexie uses it on version change); browsers do.
  (globalThis as any).CustomEvent ??= class<T> extends Event {
    detail: T;
    constructor(type: string, init?: CustomEventInit<T>) {
      super(type, init);
      this.detail = init?.detail as T;
    }
  };
  it('v1 database gains new default categories on upgrade', async () => {
    const Dexie = (await import('dexie')).default;
    const name = 'upgrade-test';
    const old = new Dexie(name);
    old.version(1).stores({ transactions: '++id, source, datetime, categoryId, dedupeKey, [source+datetime]', categories: 'id, kind, order', rules: '++id, &pattern, categoryId', budgets: 'id', settings: 'key', images: 'hash' });
    await old.open();
    await old.table('categories').add({ id: 'an-uong', name: 'Ăn', icon: '🍜', kind: 'expense', color: '#000', order: 1 });
    old.close();
    const upgraded = new MoneyDB(name);
    await upgraded.open();
    expect(await upgraded.categories.get(DEPOSIT_CATEGORY)).toBeTruthy();
    expect((await upgraded.categories.get('an-uong'))!.name).toBe('Ăn'); // user edit preserved
  });
});
