import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../core/db';
import { learnCategory } from '../core/learn';
import { learnKey } from '../core/categorize';
import { rekey } from '../core/vcbParser';
import type { Transaction } from '../core/types';
import { useCategories } from '../ui/hooks';
import { CategoryPicker, RefundPicker } from '../ui/CategoryPicker';
import { formatVnd, groupDigits, parseMoney, parseSignedMoney, storedDatetime } from '../ui/format';
import { INTERNAL_CATEGORY, LOAN_CATEGORY, transferAllowed } from '../core/categories';
import { PersonField } from '../ui/PersonField';
import { MoneyInput } from '../ui/MoneyInput';
import { deleteTransaction, syncTransferPeer, unpairTransfer } from '../core/manual';

export const VALID_DT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/;

/** Always edits the latest stored row (never a stale copy from a list). */
export function TxEditor({ id, onClose }: { id: number; onClose: () => void }) {
  const tx = useLiveQuery(() => db.transactions.get(id), [id], null);
  useEffect(() => {
    if (tx === undefined) onClose(); // row was deleted
  }, [tx, onClose]);
  if (!tx) return null; // loading or gone
  return <EditorForm key={tx.updatedAt} tx={tx} onClose={onClose} />;
}

function EditorForm({ tx, onClose }: { tx: Transaction; onClose: () => void }) {
  const { list, map } = useCategories();
  const [cat, setCat] = useState(tx.categoryId);
  const [note, setNote] = useState(tx.note ?? '');
  const initPerson = tx.person ?? tx.counterparty ?? '';
  const [person, setPerson] = useState(initPerson);
  const initAmount = groupDigits(Math.abs(tx.amount));
  const initBalance = tx.balance != null ? groupDigits(tx.balance) : '';
  const initWhen = tx.datetime.slice(0, 16);
  const [amountText, setAmountText] = useState(initAmount);
  const [balanceText, setBalanceText] = useState(initBalance);
  const [when, setWhen] = useState(initWhen);
  // Rows read from a screenshot (have a dedupeKey); hand-entered rows on bank accounts are not.
  const fromScreenshot = !!tx.dedupeKey;
  // One row of a linked transfer between own accounts: its category is fixed (see unpair()).
  const linked = tx.transferPeer != null && tx.categoryId === INTERNAL_CATEGORY;
  const peer = useLiveQuery(() => (tx.transferPeer != null ? db.transactions.get(tx.transferPeer) : undefined), [tx.transferPeer]);
  // Both rows read from screenshots: can be un-paired. Both typed by hand: edited/deleted together.
  // Mixed (a hand-entered transfer whose bank side later matched a screenshot): neither.
  const bothScreens = linked && fromScreenshot && !!peer?.dedupeKey;
  const bothHand = linked && !fromScreenshot && !!peer && !peer.dedupeKey;
  const canLearn = fromScreenshot && !!learnKey(tx);
  const [remember, setRemember] = useState(canLearn);
  const sign = tx.amount < 0 ? -1 : 1;
  const amount = parseMoney(amountText);
  const dtValid = VALID_DT.test(when);
  const amountValid = amountText === initAmount || amount > 0;
  const isLoan = cat === LOAN_CATEGORY;
  const valid = dtValid && amountValid && (!isLoan || !!person.trim());

  async function save() {
    if (!valid) return;
    // Only write what the user actually changed.
    const patch: Partial<Transaction> = { updatedAt: Date.now() };
    if (cat !== tx.categoryId) {
      patch.categoryId = cat;
      patch.categoryManual = true;
    }
    if ((note.trim() || undefined) !== tx.note) {
      patch.note = note.trim() || undefined;
      if (!fromScreenshot) patch.memo = note.trim();
    }
    if (isLoan && person.trim() !== (tx.person ?? '')) patch.person = person.trim();
    if (!isLoan && tx.person) patch.person = undefined;
    if (amountText !== initAmount) patch.amount = sign * amount;
    if (fromScreenshot && balanceText !== initBalance) {
      const b = parseSignedMoney(balanceText); // a balance may be negative
      patch.balance = balanceText.trim() === '' || Number.isNaN(b) ? null : b;
    }
    if (when !== initWhen) {
      patch.datetime = storedDatetime(when, tx.datetime.slice(17, 19) || '00');
      patch.dateGuessed = false; // the user set it: a later screenshot must not move it
    }
    if (fromScreenshot && (patch.amount != null || patch.datetime || patch.balance !== undefined) && tx.account) {
      patch.dedupeKey = rekey(tx.dedupeKey!, {
        datetime: patch.datetime ?? tx.datetime,
        amount: patch.amount ?? tx.amount,
        balance: patch.balance !== undefined ? patch.balance : tx.balance,
      });
    }
    await db.transactions.update(tx.id!, patch);
    if (bothHand && (patch.amount != null || patch.datetime)) await syncTransferPeer(db, tx.id!);
    if (patch.categoryId && remember && canLearn) await learnCategory(db, tx, patch.categoryId);
    onClose();
  }

  async function remove() {
    const text = !linked
      ? 'Xoá giao dịch này? Không thể hoàn tác.'
      : bothHand
        ? 'Xoá lần chuyển này? Cả hai dòng (tài khoản đi và tài khoản đến) sẽ bị xoá. Không thể hoàn tác.'
        : 'Xoá giao dịch này? Dòng bên kia của lần chuyển vẫn giữ lại và thành khoản thu/chi bình thường (tính vào thu chi). Không thể hoàn tác.';
    if (!confirm(text)) return;
    await deleteTransaction(db, tx.id!);
    onClose();
  }

  async function unpair() {
    if (!confirm('Bỏ ghép? Hai dòng sẽ thành khoản chi và khoản thu bình thường (tính vào thu chi), bạn tự chọn lại danh mục.')) return;
    await unpairTransfer(db, tx.id!);
    onClose();
  }

  const out = tx.amount < 0;
  const pickList = list.filter((c) => c.kind !== 'transfer' || transferAllowed(c.id, tx.amount, tx.source));

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head">
          <button className="link" onClick={onClose}>Đóng</button>
          <h3>{fromScreenshot ? '🏦 Giao dịch từ ảnh' : '✍️ Giao dịch nhập tay'}</h3>
          <button className="link strong" disabled={!valid} onClick={save}>Lưu</button>
        </div>
        <div className={`editor-amount ${tx.amount >= 0 ? 'pos' : 'neg'}`}>{formatVnd(tx.amount, true)}</div>
        {fromScreenshot && (
          <div className="memo-box">
            <small className="muted">Nội dung gốc{tx.partial ? ' (có thể bị cắt trong ảnh)' : ''}</small>
            <p>{tx.memo || '—'}</p>
            {tx.ref && <small className="muted">Ref {tx.ref}</small>}
          </div>
        )}
        {linked ? (
          <div className="memo-box">
            <p>🔁 Chuyển giữa tài khoản của bạn (không tính vào thu chi)</p>
            {bothScreens ? (
              <button className="link" onClick={unpair}>Bỏ ghép (đây là hai khoản khác nhau)</button>
            ) : bothHand ? (
              <small className="muted">Sửa số tiền hoặc thời gian sẽ sửa cả dòng bên kia.</small>
            ) : (
              <small className="muted">Dòng bên kia đã khớp với ảnh ngân hàng: sửa ở đây không sửa dòng đó.</small>
            )}
          </div>
        ) : (
        <CategoryPicker
          list={pickList}
          value={cat}
          onChange={setCat}
          keep={tx.categoryId}
          exclude={INTERNAL_CATEGORY} // only pairing makes a transfer between own accounts
          kinds={out ? ['expense', 'transfer'] : ['income', 'transfer']}
        />
        )}
        {!linked && !out && <RefundPicker list={list} value={cat} onChange={setCat} keep={tx.categoryId} />}
        {isLoan && <PersonField value={person} onChange={setPerson} />}
        {canLearn && cat !== tx.categoryId && cat !== INTERNAL_CATEGORY && !(!out && map.get(cat ?? '')?.kind === 'expense') && (
          <label className="check">
            <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
            Nhớ: lần sau “{tx.counterparty || learnKey(tx)}” → {map.get(cat ?? '')?.name}
          </label>
        )}
        <label className="field">
          <span>Ghi chú</span>
          <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Thêm ghi chú…" />
        </label>
        <details className="advanced">
          <summary>Sửa số liệu (khi app đọc sai)</summary>
          <label className="field">
            <span>Số tiền</span>
            <MoneyInput value={amountText} onChange={setAmountText} />
            {!amountValid && <small className="neg">Số tiền không hợp lệ</small>}
          </label>
          {fromScreenshot && (
            <label className="field">
              <span>Số dư sau giao dịch</span>
              <MoneyInput value={balanceText} onChange={setBalanceText} />
            </label>
          )}
          <label className="field">
            <span>Thời gian</span>
            <input type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} />
            {!dtValid && <small className="neg">Chọn ngày giờ</small>}
          </label>
        </details>
        <button className="danger" onClick={remove}>Xoá giao dịch</button>
      </div>
    </div>
  );
}
