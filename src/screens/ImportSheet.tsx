import { useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { formatVnd } from '../ui/format';
import { db } from '../core/db';
import { checkScreenshotAccount, dropStored, importParsed, numberToConfirm, storedMatch, type ImportResult } from '../core/importer';
import type { ParsedTx } from '../core/vcbParser';
import { unpairTransfer } from '../core/manual';
import { INTERNAL_CATEGORY } from '../core/categories';
import { bankById, canReadScreenshots, parserFor, readableBankNames } from '../core/banks';
import { applyDate, resolveUndated, type UndatedGroup } from '../core/dateResolve';
import { inferDirections, parseGenericText, rowsToParsed, type GenericRow } from '../core/genericParser';
import { ReviewRows } from './ReviewRows';
import { hashFile, ocrImage } from '../ocr/ocr';
import type { Transaction } from '../core/types';
import { useAccounts, useCategories } from '../ui/hooks';
import { TxRow } from '../ui/components';

/** Undated screenshot items still waiting for a date from the user (Techcombank). */
interface Ask {
  file: number;
  hash: string;
  found: number;
  group: UndatedGroup;
  date: string;
}

const READABLE_BANKS = readableBankNames();

interface FileState {
  name: string;
  status: 'waiting' | 'reading' | 'done' | 'skipped' | 'error';
  progress: number;
  found?: number;
  message?: string;
}

export function ImportSheet({ onClose, onEdit, onAddAccount }: { onClose: () => void; onEdit: (t: Transaction) => void; onAddAccount: () => void }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<FileState[]>([]);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [asks, setAsks] = useState<Ask[]>([]);
  /** Rows from the generic reader waiting for the user's review (+ the images they came from). */
  const [review, setReview] = useState<{ rows: GenericRow[]; images: { hash: string; file: number; found: number }[] } | null>(null);
  const [reviewError, setReviewError] = useState('');
  const [pasteText, setPasteText] = useState('');
  const { map } = useCategories();
  const { list: allAccounts, map: accounts } = useAccounts();
  // Any bank / e-wallet account (not the cash wallet): dedicated reader if there is one, else the
  // generic reader with a mandatory review.
  const readable = allAccounts.filter((a) => !a.hidden && a.type === 'bank');
  const [picked, setPicked] = useState<string>('');
  // One readable account: pick it for the user; several: they must choose.
  const accountId = readable.length === 1 ? readable[0].id : readable.some((a) => a.id === picked) ? picked : '';
  const account = accounts.get(accountId);
  const bankName = bankById(account?.bankId)?.short ?? 'ngân hàng';
  const dedicated = canReadScreenshots(account?.bankId);

  const add = (total: ImportResult, r: ImportResult) => {
    total.added.push(...r.added);
    total.updated.push(...r.updated);
    total.duplicates += r.duplicates;
    total.paired += r.paired;
    total.badDates = (total.badDates ?? 0) + (r.badDates ?? 0);
    total.future = (total.future ?? 0) + (r.future ?? 0);
  };
  /** OCR misread a date (31/02): those rows are not saved, so the image is not marked as imported. */
  /** First number read for an account without one: the user confirms it before anything is saved. */
  const confirmedNumbers = useRef(new Set<string>());
  const confirmNumber = async (parsed: ParsedTx[]) => {
    const n = await numberToConfirm(db, account!.id, parsed);
    if (!n || confirmedNumbers.current.has(n)) return true;
    const ok = confirm(`Ảnh có số tài khoản •••${n.slice(-4)} (${n}). Lưu số này cho “${account!.name}”?\n\nChọn Huỷ nếu bạn chọn nhầm tài khoản: không có gì được lưu.`);
    if (ok) confirmedNumbers.current.add(n);
    return ok;
  };
  /** After an un-pair: show the rows as they are stored now. */
  const refreshResult = async () => {
    if (!result) return;
    const added = await fresh(result.added);
    const updated = await fresh(result.updated);
    // Un-paired rows are ordinary money in/out again: drop them from the "🔁 n lần chuyển" count.
    const unpaired = [...result.added, ...result.updated].filter(
      (t) => t.categoryId === INTERNAL_CATEGORY && [...added, ...updated].find((x) => x.id === t.id)?.categoryId !== INTERNAL_CATEGORY,
    );
    const legsSeen = new Set(unpaired.map((t) => t.id));
    const pairsGone = unpaired.filter((t) => t.transferPeer == null || !legsSeen.has(t.transferPeer) || t.id! < t.transferPeer).length;
    setResult({ ...result, added, updated, paired: Math.max(0, result.paired - pairsGone) });
  };
  const badDateMsg = (n: number) => `${n} giao dịch có ngày không tồn tại (ảnh đọc sai), chưa lưu. Hãy chụp lại rõ hơn rồi nhập lại ảnh này.`;
  // Pairing / date fixes may have changed rows imported earlier: show what is stored now.
  const fresh = async (list: Transaction[]) =>
    (await db.transactions.bulkGet(list.map((t) => t.id!))).filter((t): t is Transaction => !!t);

  async function openReview(rows: GenericRow[], images: { hash: string; file: number; found: number }[]) {
    if (!account || !rows.length) return;
    const stored = await db.transactions.where('accountId').equals(account.id).toArray();
    setReviewError('');
    // Stable ids: removing a row must not shift another row's (uncontrolled) inputs onto it.
    const withIds = rows.map((r, i) => ({ ...r, id: `${Date.now().toString(36)}-${i}` }));
    setReview({ rows: inferDirections(withIds, stored), images });
  }

  async function run(list: FileList) {
    if (!account) return;
    const parse = parserFor(account.bankId);
    const generic: GenericRow[] = [];
    const genericImages: { hash: string; file: number; found: number }[] = [];
    const arr = [...list];
    setBusy(true);
    setResult(null);
    setAsks([]);
    setFiles(arr.map((f) => ({ name: f.name, status: 'waiting', progress: 0 })));
    const total: ImportResult = { added: [], updated: [], duplicates: 0, paired: 0 };
    const upd = (i: number, p: Partial<FileState>) => setFiles((fs) => fs.map((f, j) => (j === i ? { ...f, ...p } : f)));
    // Files whose undated group could not be placed yet: retried after the other files are in.
    const deferred: (Omit<Ask, 'date' | 'group'> & { items: UndatedGroup['items'] })[] = [];
    const seen = new Set<string>();
    const rereadSeen = new Set<string>(); // rows of re-read images already queued for review
    for (let i = 0; i < arr.length; i++) {
      const f = arr[i];
      try {
        const hash = await hashFile(f);
        if (seen.has(hash)) {
          upd(i, { status: 'skipped', message: 'Ảnh này đã có trong lần chọn' });
          continue;
        }
        seen.add(hash);
        // Imported before: ask (e.g. a transaction was deleted by mistake). Re-reading is safe:
        // transactions still stored are dropped as duplicates, only missing ones come back.
        const before = await db.images.get(hash);
        if (
          before &&
          !confirm(
            `Ảnh “${f.name}” đã nhập trước đó (${new Date(before.importedAt).toLocaleDateString('vi-VN')}). Vẫn nhập lại?\n\n` +
              'Giao dịch app nhận ra là đã có (kể cả đã sửa tay) sẽ tự bỏ qua. Giao dịch đã xoá, kể cả xoá cố ý, sẽ được thêm lại.',
          )
        ) {
          upd(i, { status: 'skipped', message: 'Ảnh này đã nhập trước đó (đã bỏ qua)' });
          continue;
        }
        upd(i, { status: 'reading' });
        const text = await ocrImage(f, (p) => upd(i, { progress: p }));
        if (!parse) {
          let rows = parseGenericText(text);
          if (!rows.length) {
            upd(i, { status: 'error', message: 'Không tìm thấy giao dịch nào trong ảnh.' });
            continue;
          }
          if (before) {
            // Re-read: rows already stored never reach the review screen (no second answer asked).
            // ... nor twice when two overlapping old images are re-read in one go.
            const fresh: typeof rows = [];
            for (const r of rows) {
              const k = `${r.amount}|${r.date}|${r.time}|${r.balance}`;
              if (rereadSeen.has(k) || (await storedMatch(db, account.id, { amount: r.amount, date: r.date, time: r.time, balance: r.balance }))) continue;
              rereadSeen.add(k);
              fresh.push(r);
            }
            total.duplicates += rows.length - fresh.length;
            if (!fresh.length) {
              upd(i, { status: 'done', progress: 1, found: 0, message: `Không có giao dịch mới (${rows.length} đã có)` });
              continue;
            }
            rows = fresh;
          }
          generic.push(...rows);
          genericImages.push({ hash, file: i, found: rows.length });
          upd(i, { status: 'waiting', progress: 1, message: `${rows.length} giao dịch chờ bạn xem lại (bên dưới)` });
          continue;
        }
        let parsed = parse(text);
        if (parsed.length === 0) {
          upd(i, { status: 'error', message: `Không tìm thấy giao dịch ${bankName} nào trong ảnh. Ảnh có đúng của tài khoản đã chọn không?` });
          continue;
        }
        if (!(await confirmNumber(parsed))) {
          upd(i, { status: 'skipped', progress: 1, message: 'Đã huỷ, chưa lưu gì' });
          continue;
        }
        const foundAll = parsed.length; // rows in the image, for the image record
        if (before) {
          // Re-read: drop rows already stored (wide match: hand-corrected rows, "Hôm nay" read another day),
          // after the account check so a screenshot of another account is still refused.
          await checkScreenshotAccount(db, parsed, account.id);
          const { keep, dropped } = await dropStored(db, account.id, parsed);
          total.duplicates += dropped;
          if (!keep.length) {
            await db.images.put({ hash, importedAt: Date.now(), found: foundAll });
            upd(i, { status: 'done', progress: 1, found: 0, message: `Không có giao dịch mới (${dropped} đã có)` });
            continue;
          }
          parsed = keep;
        }
        const { parsed: ready, unresolved } = await resolveUndated(db, account.id, parsed);
        const r = ready.length ? await importParsed(db, ready, account.id) : null;
        if (r) add(total, r);
        if (r?.badDates) {
          upd(i, { status: 'error', progress: 1, message: badDateMsg(r.badDates) });
          continue;
        }
        if (unresolved) {
          // The image is not marked as imported until its undated items are saved too.
          deferred.push({ file: i, hash, found: foundAll, items: unresolved.items });
          upd(i, { status: 'waiting', progress: 1, message: `Đang tìm ngày cho ${unresolved.items.length} giao dịch…` });
          continue;
        }
        await db.images.put({ hash, importedAt: Date.now(), found: foundAll });
        upd(i, { status: 'done', progress: 1, found: foundAll });
      } catch (e) {
        console.error(e);
        upd(i, { status: 'error', message: (e as Error).message ?? String(e) });
      }
    }
    // Second chance: another image of this batch may now be the anchor for the date.
    const stillUndated: Ask[] = [];
    for (const d of deferred) {
      try {
        const { parsed: ready, unresolved } = await resolveUndated(db, account.id, d.items);
        const r = ready.length ? await importParsed(db, ready, account.id) : null;
        if (r) add(total, r);
        if (r?.badDates) {
          upd(d.file, { status: 'error', message: badDateMsg(r.badDates) });
          continue;
        }
        if (unresolved) {
          stillUndated.push({ file: d.file, hash: d.hash, found: d.found, group: unresolved, date: unresolved.suggestion });
          upd(d.file, { message: `Cần chọn ngày cho ${unresolved.items.length} giao dịch (xem bên dưới)` });
        } else {
          await db.images.put({ hash: d.hash, importedAt: Date.now(), found: d.found });
          upd(d.file, { status: 'done', found: d.found, message: undefined });
        }
      } catch (e) {
        upd(d.file, { status: 'error', message: (e as Error).message ?? String(e) });
      }
    }
    total.added = await fresh(total.added);
    total.updated = await fresh(total.updated);
    setResult(total);
    setAsks(stillUndated);
    setBusy(false);
    await openReview(generic, genericImages);
  }

  /** Pasted SMS / notification text: dedicated reader if it finds something, else generic + review. */
  async function readPaste() {
    if (!account || !pasteText.trim()) return;
    setResult(null);
    setReviewError('');
    const parse = parserFor(account.bankId);
    const parsed = parse ? parse(pasteText) : [];
    if (!parsed.length) {
      const rows = parseGenericText(pasteText);
      if (!rows.length) {
        setReviewError('Không tìm thấy giao dịch nào trong nội dung đã dán.');
        return;
      }
      await openReview(rows, []);
      return;
    }
    setBusy(true);
    try {
      if (!(await confirmNumber(parsed))) return;
      const total: ImportResult = { added: [], updated: [], duplicates: 0, paired: 0 };
      const { parsed: ready, unresolved } = await resolveUndated(db, account.id, parsed);
      if (ready.length) add(total, await importParsed(db, ready, account.id));
      total.added = await fresh(total.added);
      total.updated = await fresh(total.updated);
      setResult(total);
      if (unresolved) setAsks([{ file: -1, hash: '', found: parsed.length, group: unresolved, date: unresolved.suggestion }]);
      setPasteText('');
    } catch (e) {
      setReviewError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function saveReview() {
    if (!account || !review) return;
    setBusy(true);
    setReviewError('');
    try {
      const tails = [...new Set(review.rows.map((r) => r.accountTail).filter((t): t is string => !!t))];
      if (tails.length > 1) throw new Error(`Các dòng có số tài khoản khác nhau (…${tails.join(', …')}). Hãy nhập riêng từng tài khoản.`);
      const accountTail = tails[0] ?? null;
      const r = await importParsed(db, rowsToParsed(review.rows, account.id), account.id, { generic: true, accountTail });
      for (const img of r.badDates ? [] : review.images) {
        await db.images.put({ hash: img.hash, importedAt: Date.now(), found: img.found });
        setFiles((fs) => fs.map((f, j) => (j === img.file ? { ...f, status: 'done', found: img.found, message: undefined } : f)));
      }
      const added = await fresh(r.added);
      const updated = await fresh(r.updated);
      setResult((prev) => ({
        added: [...(prev?.added ?? []), ...added],
        updated: [...(prev?.updated ?? []), ...updated],
        duplicates: (prev?.duplicates ?? 0) + r.duplicates,
        paired: (prev?.paired ?? 0) + r.paired,
        badDates: (prev?.badDates ?? 0) + (r.badDates ?? 0),
        future: (prev?.future ?? 0) + (r.future ?? 0),
      }));
      setReview(null);
      setPasteText('');
    } catch (e) {
      // Keep the review open so the user can fix it or pick another account.
      setReviewError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function confirmDate(ask: Ask) {
    if (!account) return;
    setBusy(true);
    try {
      const r = await importParsed(db, applyDate(ask.group.items, ask.date), account.id);
      if (ask.hash) await db.images.put({ hash: ask.hash, importedAt: Date.now(), found: ask.found });
      setFiles((fs) => fs.map((f, j) => (j === ask.file ? { ...f, status: 'done', found: ask.found, message: undefined } : f)));
      const added = await fresh(r.added);
      const updated = await fresh(r.updated);
      setResult((prev) => ({
        added: [...(prev?.added ?? []), ...added],
        updated: [...(prev?.updated ?? []), ...updated],
        duplicates: (prev?.duplicates ?? 0) + r.duplicates,
        paired: (prev?.paired ?? 0) + r.paired,
        badDates: (prev?.badDates ?? 0) + (r.badDates ?? 0),
        future: (prev?.future ?? 0) + (r.future ?? 0),
      }));
      setAsks((as) => as.filter((a) => a !== ask));
    } catch (e) {
      setFiles((fs) => fs.map((f, j) => (j === ask.file ? { ...f, status: 'error', message: (e as Error).message } : f)));
    } finally {
      setBusy(false);
    }
  }

  function skipDate(ask: Ask) {
    setAsks((as) => as.filter((a) => a !== ask));
    setFiles((fs) =>
      fs.map((f, j) =>
        j === ask.file
          ? { ...f, status: 'skipped', message: `Đã bỏ qua ${ask.group.items.length} giao dịch chưa có ngày. Nhập lại ảnh này để chọn ngày.` }
          : f,
      ),
    );
  }

  return (
    <div className="sheet-backdrop" onClick={busy ? undefined : onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head">
          <button className="link" disabled={busy} onClick={onClose}>Đóng</button>
          <h3>🏦 Nhập từ ảnh</h3>
          <span />
        </div>
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          multiple
          hidden
          onChange={(e) => {
            if (e.target.files?.length) run(e.target.files);
            e.target.value = '';
          }}
        />
        {readable.length === 0 ? (
          <div className="memo-box">
            <p>
              Chưa có tài khoản ngân hàng / ví nào. Thêm tài khoản trước. App đọc tự động ảnh của <b>{READABLE_BANKS}</b>; ngân hàng khác được đọc rồi cho bạn xem lại trước khi lưu.
            </p>
            <button className="primary small" onClick={onAddAccount}>+ Thêm tài khoản</button>
          </div>
        ) : (
          <>
            <label className="field">
              <span>Của tài khoản nào? (bắt buộc)</span>
              <select value={accountId} disabled={busy || !!review || readable.length === 1} onChange={(e) => setPicked(e.target.value)}>
                {readable.length > 1 && <option value="">— Chọn tài khoản —</option>}
                {readable.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                    {a.number ? ` •••${a.number.slice(-4)}` : ''}
                  </option>
                ))}
              </select>
            </label>
            <button className="primary" disabled={busy || !account} onClick={() => inputRef.current?.click()}>
              {busy ? 'Đang đọc ảnh…' : !account ? 'Chọn tài khoản trước' : files.length ? 'Chọn thêm ảnh' : 'Chọn ảnh chụp màn hình'}
            </button>
            <p className="muted small">
              {account && !dedicated
                ? `${bankName}: chụp màn hình lịch sử / biến động giao dịch. App chưa có bộ đọc riêng cho ngân hàng này nên sẽ cho bạn xem lại trước khi lưu.`
                : account?.bankId === 'bidv'
                ? 'BIDV: mở SmartBanking → Thông báo → tab “Biến động”, chụp màn hình.'
                : account?.bankId === 'techcombank'
                  ? 'Techcombank: mở “Biến động số dư” → tab “Tài khoản”, chụp màn hình; nên để thấy dòng ngày (VD “Thứ Bảy, 12 Thg 12, 2026”).'
                  : 'Vietcombank: mở VCB Digibank → Thông tin Vietcombank → tab “Biến động”, chụp màn hình.'}{' '}
              Nhiều ảnh, chồng lên nhau cũng được: app tự bỏ giao dịch trùng. Ảnh được xử lý ngay trên máy, không gửi đi đâu.
            </p>
          </>
        )}

        {account && !review && (
          <div className="paste-box">
            <label className="field">
              <span>Hoặc dán nội dung tin nhắn / thông báo biến động</span>
              <textarea
                rows={3}
                placeholder="VD: TK 012xxx789 |GD: -50,000 VND 17/12/26 10:00 |SD: 1,234,567VND|ND: ..."
                value={pasteText}
                onChange={(e) => setPasteText(e.target.value)}
              />
            </label>
            <button className="secondary small" disabled={busy || !pasteText.trim()} onClick={readPaste}>
              Đọc nội dung đã dán
            </button>
          </div>
        )}
        {reviewError && !review && <small className="neg">{reviewError}</small>}
        {review && (
          <ReviewRows
            rows={review.rows}
            onChange={(rows) => setReview({ ...review, rows })}
            onSave={saveReview}
            onCancel={() => {
              setReview(null);
              setReviewError('');
              for (const img of review.images)
                setFiles((fs) => fs.map((f, j) => (j === img.file ? { ...f, status: 'skipped', message: 'Đã huỷ, chưa lưu gì' } : f)));
            }}
            busy={busy}
            error={reviewError}
          />
        )}

        {files.map((f, i) => (
          <div key={i} className="file-row">
            <span className="file-name">{f.name}</span>
            <span className={`file-status ${f.status}`}>
              {f.status === 'waiting' && 'Chờ'}
              {f.status === 'reading' && `Đang đọc ${Math.round(f.progress * 100)}%`}
              {f.status === 'done' && `✓ ${f.found} GD`}
              {f.status === 'skipped' && 'Bỏ qua'}
              {f.status === 'error' && '✗'}
            </span>
            {f.message && <small className="file-msg">{f.message}</small>}
          </div>
        ))}
        {busy && files.every((f) => f.status !== 'reading' || f.progress === 0) && (
          <p className="muted small">Lần đầu có thể mất vài giây để nạp bộ đọc chữ…</p>
        )}

        {asks.map((ask) => (
          <div key={ask.hash || 'paste'} className="memo-box date-ask">
            <p className="small">
              📅 <b>{files[ask.file]?.name ?? 'Nội dung đã dán'}</b>: {ask.group.items.length} giao dịch không có ngày trong ảnh (giờ{' '}
              {ask.group.items.map((t) => t.datetime.slice(11, 16)).join(', ')}). Chọn ngày của chúng:
            </p>
            <input
              type="date"
              value={ask.date}
              min={ask.group.min ?? undefined}
              max={ask.group.max}
              onChange={(e) => setAsks((as) => as.map((a) => (a === ask ? { ...a, date: e.target.value } : a)))}
            />
            <div className="backup-buttons">
              <button
                className="primary small"
                disabled={busy || !ask.date || ask.date > ask.group.max || (!!ask.group.min && ask.date < ask.group.min)}
                onClick={() => confirmDate(ask)}
              >
                Lưu với ngày này
              </button>
              <button className="secondary small" disabled={busy} onClick={() => skipDate(ask)}>
                Bỏ qua
              </button>
            </div>
          </div>
        ))}

        {result && (
          <div className="import-result">
            <div className="result-stats">
              <span><b>{result.added.length}</b> mới</span>
              <span><b>{result.updated.length}</b> bổ sung</span>
              <span><b>{result.duplicates}</b> trùng (bỏ qua)</span>
            </div>
            {result.paired > 0 && (
              <p className="small">🔁 {result.paired} lần chuyển tiền giữa các tài khoản của bạn (không tính vào thu chi).</p>
            )}
            <PairedRows rows={[...result.added, ...result.updated]} onUnpaired={refreshResult} />
            {!!result.badDates && <p className="small warn-text">⚠️ {badDateMsg(result.badDates)}</p>}
            {!!result.future && (
              <p className="small warn-text">⚠️ {result.future} giao dịch có ngày sau hôm nay: kiểm tra lại ngày (có thể ảnh đọc sai năm).</p>
            )}
            {result.added.length > 0 && <small className="muted">Chạm để đổi danh mục nếu app đoán sai:</small>}
            {[...result.added, ...result.updated]
              .sort((a, b) => b.datetime.localeCompare(a.datetime))
              .map((t) => (
                <TxRow key={t.id} t={t} cat={map.get(t.categoryId ?? '')} accountName={accounts.get(t.accountId ?? '')?.name} onClick={() => onEdit(t)} />
              ))}
          </div>
        )}
      </div>
    </div>
  );
}

/** Transfers this import paired, both sides shown, each with "Bỏ ghép" when they are two unrelated payments. */
function PairedRows({ rows, onUnpaired }: { rows: Transaction[]; onUnpaired: () => void }) {
  const accounts = useAccounts();
  const legs = rows.filter((t) => t.categoryId === INTERNAL_CATEGORY && t.transferPeer != null);
  const peers = useLiveQuery(() => db.transactions.bulkGet(legs.map((t) => t.transferPeer!)), [legs.map((t) => t.id).join()], []);
  const shown = new Set<number>();
  const pairs: [Transaction, Transaction][] = [];
  legs.forEach((t, i) => {
    const p = peers[i];
    // Only pairs made from two screenshots: a hand-entered transfer the screenshot joined is not one.
    if (!p || p.transferPeer !== t.id || p.categoryId !== INTERNAL_CATEGORY || !t.dedupeKey || !p.dedupeKey || shown.has(t.id!)) return;
    shown.add(t.id!).add(p.id!);
    pairs.push(t.amount < 0 ? [t, p] : [p, t]);
  });
  if (!pairs.length) return null;
  const leg = (t: Transaction) => `${accounts.map.get(t.accountId ?? '')?.name ?? '?'} ${t.datetime.slice(11, 16)} ${t.datetime.slice(8, 10)}/${t.datetime.slice(5, 7)}`;
  return (
    <div className="paired-list">
      <small className="muted">Đã ghép thành chuyển tiền giữa tài khoản. Nếu là hai khoản khác nhau, bấm Bỏ ghép:</small>
      {pairs.map(([out, inn]) => (
        <div key={out.id} className="paired-row">
          <span>
            {formatVnd(-out.amount)}: {leg(out)} → {leg(inn)}
          </span>
          <button
            className="link small"
            onClick={async () => {
              if (!confirm('Bỏ ghép? Hai dòng sẽ thành khoản chi và khoản thu bình thường (tính vào thu chi).')) return;
              await unpairTransfer(db, out.id!);
              onUnpaired();
            }}
          >
            Bỏ ghép
          </button>
        </div>
      ))}
    </div>
  );
}
