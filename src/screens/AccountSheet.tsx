import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../core/db';
import { BANKS, bankById, canReadScreenshots } from '../core/banks';
import { CASH_ACCOUNT, createAccount, deleteAccount, hasScreenshotRows, numberOwner, numberTakenMessage } from '../core/accounts';
import type { Account } from '../core/types';
import { formatVnd, parseMoney } from '../ui/format';

export const PURPOSES = ['Chi tiêu', 'Nhận lương', 'Tiết kiệm', 'Khác'];

const GROUPS: [string, string][] = [
  ['popular', 'Ngân hàng phổ biến'],
  ['other', 'Ngân hàng khác'],
  ['wallet', 'Ví điện tử'],
];

/** Add a new account (account undefined) or edit an existing one. */
export function AccountSheet({ account, onClose }: { account?: Account; onClose: () => void }) {
  const editing = !!account;
  const isCash = account?.id === CASH_ACCOUNT;
  const [bankId, setBankId] = useState(account?.bankId ?? '');
  const [name, setName] = useState(account?.name ?? '');
  const [nameTouched, setNameTouched] = useState(editing);
  const [balanceText, setBalanceText] = useState(account ? String(account.initialBalance) : '');
  const [purpose, setPurpose] = useState(account?.purpose ?? '');
  const [number, setNumber] = useState(account?.number ?? '');
  const [error, setError] = useState('');
  const txCount = useLiveQuery(() => (account ? db.transactions.where('accountId').equals(account.id).count() : 0), [account?.id], 0);

  // Negative allowed (e.g. a credit card or an overdraft).
  const negative = balanceText.trim().startsWith('-');
  const balance = balanceText.trim() === '' ? 0 : (negative ? -1 : 1) * parseMoney(balanceText.trim().replace(/^-/, ''));
  const digits = number.replace(/\D/g, '');
  const numberOk = digits === '' || digits.length >= 4;
  const valid = (editing || !!bankId) && !!name.trim() && !Number.isNaN(balance) && numberOk;
  const readable = canReadScreenshots(bankId);

  function pickBank(id: string) {
    setBankId(id);
    if (!nameTouched) setName(bankById(id)?.short ?? '');
  }

  async function save() {
    if (!valid) return;
    setError('');
    try {
      if (account) {
        if (!isCash && (digits || undefined) !== account.number) {
          const owner = await numberOwner(db, digits, account.id);
          if (owner) throw new Error(numberTakenMessage(owner));
          if (
            (await hasScreenshotRows(db, account.id)) &&
            !confirm('Tài khoản này đã có giao dịch nhập từ ảnh. Đổi số tài khoản có thể làm app không nhận ra ảnh cũ (nhập lại sẽ bị từ chối hoặc trùng). Vẫn đổi?')
          )
            return;
        }
        await db.accounts.update(account.id, {
          name: name.trim(),
          initialBalance: balance,
          purpose: purpose || undefined,
          ...(isCash ? {} : { number: digits || undefined }),
        });
      } else {
        await createAccount(db, { bankId, name, initialBalance: balance, purpose, number });
      }
      onClose();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function remove() {
    if (!account || !confirm(`Xoá tài khoản “${account.name}”?`)) return;
    try {
      await deleteAccount(db, account.id);
      onClose();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <form
        className="sheet"
        onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <div className="sheet-head">
          <button type="button" className="link" onClick={onClose}>Huỷ</button>
          <h3>{editing ? 'Sửa tài khoản' : 'Thêm tài khoản'}</h3>
          <button type="submit" className="link strong" disabled={!valid}>Lưu</button>
        </div>

        {!editing ? (
          <label className="field">
            <span>Ngân hàng / ví điện tử</span>
            <select value={bankId} onChange={(e) => pickBank(e.target.value)}>
              <option value="">— Chọn —</option>
              {GROUPS.map(([g, label]) => (
                <optgroup key={g} label={label}>
                  {BANKS.filter((b) => b.group === g).map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.short}
                      {canReadScreenshots(b.id) ? ' (đọc được ảnh)' : ''}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
            {bankId && (
              <small className="muted">
                {readable ? '📷 Nhập giao dịch bằng ảnh chụp màn hình hoặc nhập tay.' : '✍️ Hiện chỉ nhập tay; sẽ hỗ trợ đọc ảnh sau.'}
              </small>
            )}
          </label>
        ) : (
          !isCash && <p className="muted small">{bankById(account?.bankId)?.short ?? 'Ngân hàng'}</p>
        )}

        <label className="field">
          <span>Tên hiển thị</span>
          <input
            value={name}
            placeholder="VD: VCB Lương"
            onChange={(e) => {
              setName(e.target.value);
              setNameTouched(true);
            }}
          />
        </label>
        <label className="field">
          <span>{editing ? 'Số dư lúc thêm vào app' : 'Số dư hiện tại'}</span>
          <input inputMode="decimal" placeholder="0" value={balanceText} onChange={(e) => setBalanceText(e.target.value)} />
          {balance !== 0 && !Number.isNaN(balance) && <small className="muted">{formatVnd(balance)}</small>}
          {(readable || bankId === 'vcb') && (
            <small className="muted">Khi có ảnh chụp, app dùng số dư trong ảnh mới nhất.</small>
          )}
        </label>
        <label className="field">
          <span>Mục đích</span>
          <select value={purpose} onChange={(e) => setPurpose(e.target.value)}>
            <option value="">— Không —</option>
            {PURPOSES.map((p) => (
              <option key={p} value={p}>{p}</option>
            ))}
          </select>
        </label>
        {!isCash && (
          <label className="field">
            <span>Số tài khoản hoặc vài số cuối (không bắt buộc)</span>
            <input inputMode="numeric" placeholder="VD: 2296" value={number} onChange={(e) => setNumber(e.target.value)} />
            {numberOk ? (
              <small className="muted">Giúp app phát hiện khi bạn chọn nhầm tài khoản lúc nhập ảnh.</small>
            ) : (
              <small className="neg">Nhập ít nhất 4 số cuối, hoặc để trống.</small>
            )}
          </label>
        )}

        {error && <small className="neg">{error}</small>}

        {editing && !isCash && (
          <>
            <button
              type="button"
              className="secondary small"
              onClick={async () => {
                await db.accounts.update(account!.id, { hidden: !account!.hidden });
                onClose();
              }}
            >
              {account!.hidden ? '👁️ Hiện lại tài khoản' : '🙈 Ẩn tài khoản (giữ lịch sử)'}
            </button>
            <button type="button" className="danger" disabled={txCount > 0} onClick={remove}>
              {txCount > 0 ? `Không xoá được: đã có ${txCount} giao dịch (hãy ẩn)` : 'Xoá tài khoản'}
            </button>
          </>
        )}
      </form>
    </div>
  );
}
