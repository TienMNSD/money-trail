import type { MoneyDB } from './db';
import type { Transaction } from './types';
import { INTERNAL_CATEGORY, transferAllowed } from './categories';

async function sourceOf(db: MoneyDB, accountId: string) {
  const a = await db.accounts.get(accountId);
  if (!a) throw new Error('Không tìm thấy tài khoản.');
  return a.type;
}

/** A hand-entered income/expense on any account (cash, or a bank/e-wallet without screenshots). */
export async function addManual(
  db: MoneyDB,
  e: { accountId: string; amount: number; datetime: string; categoryId: string; note?: string; person?: string },
): Promise<Transaction> {
  const now = Date.now();
  const note = e.note?.trim() || undefined;
  const source = await sourceOf(db, e.accountId);
  // E.g. "Rút tiền mặt" on the cash wallet: a transfer category there would hide real spending.
  // ("Chuyển giữa tài khoản" is made by addTransfer, cash leg included.)
  if (e.categoryId !== INTERNAL_CATEGORY && !transferAllowed(e.categoryId, e.amount, source)) throw new Error('Danh mục này không dùng được cho tài khoản / chiều tiền đã chọn.');
  const tx: Transaction = {
    source,
    accountId: e.accountId,
    amount: e.amount,
    datetime: e.datetime,
    memo: note ?? '',
    note,
    categoryId: e.categoryId,
    person: e.person?.trim() || undefined,
    // Picked by the user: never auto-recategorized or paired.
    categoryManual: true,
    createdAt: now,
    updatedAt: now,
  };
  tx.id = await db.transactions.add(tx);
  return tx;
}

/** Money moved between two of your own accounts: two linked rows, not income or spending. */
export async function addTransfer(
  db: MoneyDB,
  e: { fromId: string; toId: string; amount: number; datetime: string; note?: string },
): Promise<[Transaction, Transaction]> {
  if (e.fromId === e.toId) throw new Error('Chọn hai tài khoản khác nhau.');
  if (!(e.amount > 0)) throw new Error('Số tiền không hợp lệ.');
  return db.transaction('rw', db.transactions, db.accounts, async () => {
    const a = await addManual(db, { accountId: e.fromId, amount: -e.amount, datetime: e.datetime, categoryId: INTERNAL_CATEGORY, note: e.note });
    const b = await addManual(db, { accountId: e.toId, amount: e.amount, datetime: e.datetime, categoryId: INTERNAL_CATEGORY, note: e.note });
    await db.transactions.update(a.id!, { transferPeer: b.id });
    await db.transactions.update(b.id!, { transferPeer: a.id });
    a.transferPeer = b.id;
    b.transferPeer = a.id;
    return [a, b] as [Transaction, Transaction];
  });
}

/** The linked other row of a transfer, if it still exists. */
async function peerOf(db: MoneyDB, t: Transaction): Promise<Transaction | undefined> {
  if (t.transferPeer == null) return undefined;
  const p = await db.transactions.get(t.transferPeer);
  return p && p.transferPeer === t.id ? p : undefined;
}

/** Back to ordinary income/spending: the fallback category by sign, picked by hand so never re-paired. */
export function unpairedPatch(t: Transaction): Partial<Transaction> {
  return { categoryId: t.amount < 0 ? 'chuyen-khoan-di' : 'nhan-tien', categoryManual: true, transferPeer: undefined, updatedAt: Date.now() };
}

/**
 * Delete a row. A hand-entered transfer goes as a whole (both rows); a row paired from screenshots
 * goes alone and its other side becomes ordinary money in/out again (it is still real money).
 */
export async function deleteTransaction(db: MoneyDB, id: number): Promise<void> {
  await db.transaction('rw', db.transactions, async () => {
    const t = await db.transactions.get(id);
    if (!t) return;
    const peer = await peerOf(db, t);
    await db.transactions.delete(id);
    if (!peer) return;
    if (!t.dedupeKey && !peer.dedupeKey) await db.transactions.delete(peer.id!);
    else await db.transactions.update(peer.id!, unpairedPatch(peer));
  });
}

/** After editing a hand-entered transfer row: the other row gets the opposite amount and the same time. */
export async function syncTransferPeer(db: MoneyDB, id: number): Promise<void> {
  await db.transaction('rw', db.transactions, async () => {
    const t = await db.transactions.get(id);
    const peer = t && (await peerOf(db, t));
    if (!t || !peer || t.dedupeKey || peer.dedupeKey) return;
    if (peer.amount !== -t.amount || peer.datetime !== t.datetime)
      await db.transactions.update(peer.id!, { amount: -t.amount, datetime: t.datetime, updatedAt: Date.now() });
  });
}

/** Undo a pairing (two unrelated payments with the same amount): both rows become ordinary money in/out. */
export async function unpairTransfer(db: MoneyDB, id: number): Promise<void> {
  await db.transaction('rw', db.transactions, async () => {
    const t = await db.transactions.get(id);
    // Only a row that is still paired: never overwrite a category picked since.
    if (!t || t.transferPeer == null || t.categoryId !== INTERNAL_CATEGORY) return;
    const peer = await peerOf(db, t);
    await db.transactions.update(id, unpairedPatch(t));
    if (peer) await db.transactions.update(peer.id!, unpairedPatch(peer));
  });
}
