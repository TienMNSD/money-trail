import { useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, getSetting } from '../core/db';
import { exportDecision } from '../core/reminder';
import { backupSignature, contentSignature, createBackup, fewerTransactionsWarning, parseBackup, restoreBackup } from '../core/backup';

/** Fixed name: saving to the same Files folder offers to replace the old backup instead of piling up copies. */
export const BACKUP_FILE_NAME = 'money-trail-sao-luu.json';

/**
 * Starts the "days since last backup" count again (see core/reminder.ts) and remembers how many
 * transactions that backup had, to warn before a smaller export overwrites it.
 */
const markBackedUp = (count: number) =>
  db.settings.bulkPut([
    { key: 'lastBackupAt', value: Date.now() },
    { key: 'lastBackupTxCount', value: count },
  ]);

/** Export all data to a JSON file / restore (replace everything) from one. */
export function BackupControls({ exportOnly = false, onExported }: { exportOnly?: boolean; onExported?: () => void }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  /** File built but not yet shared: iOS refused share() because reading the data took too long after the tap. */
  const [pending, setPending] = useState<{ file: File; count: number; sig: string } | null>(null);
  /** Export with fewer transactions than the last backup, waiting for a second tap to confirm. */
  const [fewer, setFewer] = useState<{ file: File; count: number; last: number; sig: string } | null>(null);
  // A prepared file is a snapshot: if the data changes before the second tap, drop it (the user
  // taps Xuất again). Rebuilding on that tap could cost iOS the user activation share() needs.
  const liveSig = useLiveQuery(() => backupSignature(db), []);
  useEffect(() => {
    if (liveSig === undefined) return;
    const stale = (fewer && fewer.sig !== liveSig) || (pending && pending.sig !== liveSig);
    if (!stale) return;
    setFewer(null);
    setPending(null);
    setMsg({ ok: false, text: 'Dữ liệu vừa thay đổi. Hãy bấm “Xuất file sao lưu” lại để sao lưu bản mới nhất.' });
  }, [liveSig, fewer, pending]);

  async function share(file: File, count: number, sig: string) {
    try {
      await navigator.share({ files: [file] });
    } catch (e) {
      const name = (e as Error).name;
      if (name === 'NotAllowedError') setPending({ file, count, sig });
      else if (name !== 'AbortError') setMsg({ ok: false, text: `Không chia sẻ được: ${(e as Error).message}` });
      return;
    }
    setPending(null);
    await done(count, 'Đã tạo file sao lưu.');
  }

  /** The file left the app: record it (a failed write must not look like a failed share). */
  async function done(count: number, text: string) {
    try {
      await markBackedUp(count);
    } catch {
      /* the backup file exists anyway; the reminder may just show again */
    }
    onExported?.();
    setMsg({ ok: true, text });
  }

  async function exportFile() {
    setMsg(null);
    setFewer(null);
    let file: File;
    let count: number;
    let last: number | null;
    let sig: string;
    try {
      const backup = await createBackup(db);
      count = backup.data.transactions.length;
      sig = contentSignature(backup.data);
      last = await getSetting<number | null>('lastBackupTxCount', null);
      file = new File([JSON.stringify(backup)], BACKUP_FILE_NAME, { type: 'application/json' });
    } catch (e) {
      setMsg({ ok: false, text: `Không tạo được file sao lưu: ${(e as Error).message}` });
      return;
    }
    const decision = exportDecision(count, last);
    if (decision === 'empty') {
      setMsg({ ok: false, text: 'Chưa có giao dịch nào để sao lưu. Không xuất để tránh ghi đè bản sao lưu cũ.' });
      return;
    }
    if (decision === 'fewer') {
      // No confirm(): on iPhone it can cost the tap that share() needs. The second tap delivers.
      setFewer({ file, count, last: last!, sig });
      return;
    }
    await deliver(file, count, sig);
  }

  async function deliver(file: File, count: number, sig: string) {
    setFewer(null);
    // iPhone: the share sheet offers "Save to Files"; elsewhere fall back to a download.
    if (navigator.canShare?.({ files: [file] })) {
      await share(file, count, sig);
      return;
    }
    const url = URL.createObjectURL(file);
    const a = document.createElement('a');
    a.href = url;
    a.download = file.name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    await done(count, `Đã tải file ${file.name} (${count} giao dịch).`);
  }

  async function importFile(file: File) {
    setMsg(null);
    // A backup file built before this restore holds the old data: never deliver it afterwards.
    setFewer(null);
    setPending(null);
    try {
      const backup = parseBackup(await file.text(), db.verno);
      const current = await db.transactions.count();
      const when = new Date(backup.exportedAt).toLocaleString('vi-VN');
      const ok = confirm(
        `Khôi phục từ file sao lưu lúc ${when} (${backup.data.transactions.length} giao dịch)?\n\n` +
          `Toàn bộ dữ liệu hiện tại (${current} giao dịch) sẽ bị THAY THẾ và không thể hoàn tác.`,
      );
      if (!ok) return;
      // Fewer rows than now: probably an older file picked by mistake. Ask again, separately.
      const warning = fewerTransactionsWarning(backup.data.transactions.length, current);
      if (warning && !confirm(`⚠️ ${warning}`)) return;
      setBusy(true);
      await restoreBackup(db, backup);
      setMsg({ ok: true, text: `Đã khôi phục ${backup.data.transactions.length} giao dịch.` });
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="backup">
      <div className="backup-buttons">
        <button className="primary small" onClick={exportFile} disabled={busy}>
          ⬆️ Xuất file sao lưu
        </button>
        {!exportOnly && (
          <button className="secondary small" onClick={() => inputRef.current?.click()} disabled={busy}>
            ⬇️ Nhập từ file
          </button>
        )}
      </div>
      <input
        ref={inputRef}
        type="file"
        accept=".json,application/json"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) importFile(f);
        }}
      />
      {pending && (
        <button className="primary small" disabled={busy} onClick={() => share(pending.file, pending.count, pending.sig)}>
          📤 File đã sẵn sàng — chạm để lưu
        </button>
      )}
      {fewer && (
        <div className="backup-warning" role="alert">
          <small>
            ⚠️ Bản này có {fewer.count} giao dịch, ít hơn lần sao lưu trước ({fewer.last}). Nếu lưu đè, bản cũ sẽ mất.
          </small>
          <div className="backup-buttons">
            <button className="primary small" disabled={busy} onClick={() => deliver(fewer.file, fewer.count, fewer.sig)}>
              Vẫn sao lưu ({fewer.count} giao dịch)
            </button>
            <button className="secondary small" onClick={() => setFewer(null)}>
              Huỷ
            </button>
          </div>
        </div>
      )}
      {msg && <small className={msg.ok ? 'pos' : 'neg'}>{msg.text}</small>}
      {!exportOnly && (
        <small className="muted">
          Lưu file vào Tệp → iCloud Drive, cùng một thư mục mỗi lần; khi iPhone hỏi thì chọn Thay thế để chỉ giữ bản mới nhất.
          Nhập file sẽ thay thế toàn bộ dữ liệu hiện có.
        </small>
      )}
    </div>
  );
}
