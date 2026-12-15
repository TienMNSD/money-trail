import { useRef, useState } from 'react';
import { db } from '../core/db';
import { importParsed, type ImportResult } from '../core/importer';
import { parseVcbText } from '../core/vcbParser';
import { hashFile, ocrImage } from '../ocr/ocr';
import type { Transaction } from '../core/types';
import { useCategories } from '../ui/hooks';
import { TxRow } from '../ui/components';

interface FileState {
  name: string;
  status: 'waiting' | 'reading' | 'done' | 'skipped' | 'error';
  progress: number;
  found?: number;
  message?: string;
}

export function ImportSheet({ onClose, onEdit }: { onClose: () => void; onEdit: (t: Transaction) => void }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<FileState[]>([]);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<ImportResult | null>(null);
  const { map } = useCategories();

  async function run(list: FileList) {
    const arr = [...list];
    setBusy(true);
    setResult(null);
    setFiles(arr.map((f) => ({ name: f.name, status: 'waiting', progress: 0 })));
    const total: ImportResult = { added: [], updated: [], duplicates: 0 };
    const upd = (i: number, p: Partial<FileState>) => setFiles((fs) => fs.map((f, j) => (j === i ? { ...f, ...p } : f)));
    for (let i = 0; i < arr.length; i++) {
      const f = arr[i];
      try {
        const hash = await hashFile(f);
        if (await db.images.get(hash)) {
          upd(i, { status: 'skipped', message: 'Ảnh này đã nhập trước đó' });
          continue;
        }
        upd(i, { status: 'reading' });
        const text = await ocrImage(f, (p) => upd(i, { progress: p }));
        const parsed = parseVcbText(text);
        if (parsed.length === 0) {
          upd(i, { status: 'error', message: 'Không tìm thấy giao dịch VCB nào trong ảnh' });
          continue;
        }
        const r = await importParsed(db, parsed);
        total.added.push(...r.added);
        total.updated.push(...r.updated);
        total.duplicates += r.duplicates;
        await db.images.put({ hash, importedAt: Date.now(), found: parsed.length });
        upd(i, { status: 'done', progress: 1, found: parsed.length });
      } catch (e) {
        console.error(e);
        upd(i, { status: 'error', message: `Lỗi: ${(e as Error).message ?? e}` });
      }
    }
    setResult(total);
    setBusy(false);
  }

  return (
    <div className="sheet-backdrop" onClick={busy ? undefined : onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head">
          <button className="link" disabled={busy} onClick={onClose}>Đóng</button>
          <h3>🏦 Nhập từ ảnh VCB</h3>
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
        <button className="primary" disabled={busy} onClick={() => inputRef.current?.click()}>
          {busy ? 'Đang đọc ảnh…' : files.length ? 'Chọn thêm ảnh' : 'Chọn ảnh chụp màn hình'}
        </button>
        <p className="muted small">
          Mở VCB Digibank → Thông tin Vietcombank → tab “Biến động”, chụp màn hình (có thể nhiều ảnh, chồng lên nhau
          cũng được — app tự bỏ giao dịch trùng). Ảnh được xử lý ngay trên máy, không gửi đi đâu.
        </p>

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

        {result && (
          <div className="import-result">
            <div className="result-stats">
              <span><b>{result.added.length}</b> mới</span>
              <span><b>{result.updated.length}</b> bổ sung</span>
              <span><b>{result.duplicates}</b> trùng (bỏ qua)</span>
            </div>
            {result.added.length > 0 && <small className="muted">Chạm để đổi danh mục nếu app đoán sai:</small>}
            {[...result.added, ...result.updated]
              .sort((a, b) => b.datetime.localeCompare(a.datetime))
              .map((t) => (
                <TxRow key={t.id} t={t} cat={map.get(t.categoryId ?? '')} onClick={() => onEdit(t)} />
              ))}
          </div>
        )}
      </div>
    </div>
  );
}
