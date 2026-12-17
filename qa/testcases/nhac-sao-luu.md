# Test case: Nhắc sao lưu (`nhac-sao-luu`)

## 1. Phạm vi

- **Tài liệu BA nguồn**: `qa/ba/nhac-sao-luu.md` (BR-NSL-01…22, AC-NSL-01…21, rủi ro R1–R15, quyết định của người dùng ở mục 9 và chi tiết đã chốt cho Q5, Q7, Q8 ở mục 9.1, ngày 2026-12-16).
- **Phiên bản đang kiểm**: app `money-trail` 0.1.0 (package.json), cơ sở dữ liệu Dexie **v5** (`src/core/db.ts`), định dạng file sao lưu `FORMAT = 1`.
- **Code liên quan**: `src/core/reminder.ts` (`backupReminder`, `BACKUP_REMIND_DAYS = 7`, `BACKUP_SNOOZE_DAYS = 3`), `src/screens/Home.tsx` (tính `firstDataAt`, thẻ 💾, nút "Để sau"), `src/screens/BackupControls.tsx` (`BACKUP_FILE_NAME`, `markBackedUp`, xuất / chia sẻ / tải / khôi phục), `src/core/backup.ts` (`createBackup`, `parseBackup`, `restoreBackup`), `src/screens/Settings.tsx` (thẻ "ℹ️ Dữ liệu").
- **Test đã có** (không lặp lại nguyên văn, chỉ bổ sung ranh giới): `tests/reminder.test.ts`, `tests/backup.test.ts`.
- **Môi trường**:
  - `vitest`: `environment: 'node'` (không có jsdom / testing-library), nên chỉ test được `src/core/*` và hằng số; giao diện (`Home.tsx`, `BackupControls.tsx`) test bằng Browser pane.
  - `UI-Browser`: `npm run dev` → `http://localhost:5173`, Browser pane khung 390×844. Dữ liệu được nạp thẳng vào IndexedDB `money-trail` và `navigator.share` / `navigator.canShare` / `Date.now` được giả lập bằng JS (đoạn mã ở mục 4).
  - `Manual-iPhone`: iPhone thật, app đã "Thêm vào MH chính" từ bản build (GitHub Pages hoặc `vite preview` qua HTTPS).
- **Tên màn hình trong app**: tab "🏠 Tổng quan" (BA gọi là "Trang chủ"), tab "⚙️ Cài đặt" → thẻ "ℹ️ Dữ liệu".
- **Quy ước**: `D` = 86 400 000 ms (24 giờ); `T0` = `Date.now()` lúc nạp dữ liệu; `≈ T0` = lệch không quá 5 giây.

### Quy tắc đã chốt cho Q5, Q7, Q8 (mục 9.1 của BA)

Q5, Q7, Q8 là yêu cầu đã chốt, đang được làm. Các TC liên quan kiểm đúng hành vi ở mục 9.1, và kết quả mong đợi trong TC là điều kiện chấp nhận. Mục 9.1 không đặt mã BR nên tài liệu này đặt mã `Q5-n`, `Q7-n`, `Q8-n` để truy vết (mục 2.4). Ký hiệu: K = số giao dịch sắp xuất (= `data.transactions.length` trong file), P = setting `lastBackupTxCount`.

| Mã | Quy tắc |
|---|---|
| Q5-1 | Xuất **thành công từ thẻ nhắc** ở Tổng quan (bảng Chia sẻ resolve, tải file, chạm "📤 File đã sẵn sàng — chạm để lưu" thành công, hoặc "Vẫn sao lưu (K giao dịch)" rồi thành công): thẻ biến mất, Tổng quan hiện "✅ Đã sao lưu" trong khoảng 4 giây rồi tự ẩn. |
| Q5-2 | Không hiện "✅ Đã sao lưu" khi xuất không thành công (AbortError, lỗi chia sẻ khác, NotAllowedError chưa chạm 📤, lỗi tạo file) hoặc khi bấm "Huỷ" ở cảnh báo Q8. |
| Q5-3 | Cài đặt giữ thông báo hiện có ("Đã tạo file sao lưu." / "Đã tải file money-trail-sao-luu.json (K giao dịch)."); xuất hay khôi phục ở Cài đặt không làm Tổng quan hiện "✅ Đã sao lưu". |
| Q7-1 | `createdAt` **hỏng** khi: không phải số hữu hạn (thiếu, `null`, `NaN`, `±Infinity`, chuỗi, kể cả chuỗi chữ số), **nhỏ hơn 01/01/2020**, hoặc **lớn hơn `now` + 1 ngày**. Đúng `now + 1D` vẫn hợp lệ, `now + 1D + 1 ms` là hỏng. |
| Q7-2 | Khi mở app, mọi giao dịch có `createdAt` hỏng được sửa và **lưu lại** với `createdAt` = thời điểm phát hiện. Giao dịch hợp lệ và các trường khác không đổi; dòng đã sửa thì lần mở sau không đổi nữa. Hệ quả: người chưa sao lưu vẫn được nhắc sau 7 ngày. |
| Q7-3 | Ngay sau khi khôi phục file (không cần mở lại app), giao dịch có `createdAt` hỏng trong file được sửa như Q7-2. |
| Q7-4 | Khi tính "giao dịch cũ nhất" (`firstDataAt`), app bỏ qua giá trị hỏng. |
| Q8-1 | Xuất **thành công** (mọi đường: share, tải file, chạm 📤) ghi `lastBackupTxCount = K` cùng lúc với `lastBackupAt`. Xuất không thành công thì không ghi. |
| Q8-2 | Khôi phục thành công đặt `lastBackupTxCount` = số giao dịch trong file. Không lấy `lastBackupTxCount` có sẵn trong file, không giữ giá trị cũ của máy. |
| Q8-3 | K = 0: **chặn hẳn**, không tạo file, không chia sẻ / tải, không cập nhật setting nào; hiện "Chưa có giao dịch nào để sao lưu. Không xuất để tránh ghi đè bản sao lưu cũ." (kể cả khi chưa có P). |
| Q8-4 | Có P và K < P → cảnh báo. K ≥ P hoặc chưa có P → xuất ngay, không cảnh báo. |
| Q8-5 | Cảnh báo **không dùng `confirm()`**: lần bấm đầu chỉ hiện ngay dưới nút dòng "⚠️ Bản này có K giao dịch, ít hơn lần sao lưu trước (P). Nếu lưu đè, bản cũ sẽ mất." kèm nút "Vẫn sao lưu (K giao dịch)" và "Huỷ"; chưa chia sẻ / tải file. Áp dụng ở cả thẻ nhắc và Cài đặt. |
| Q8-6 | "Vẫn sao lưu (K giao dịch)" xuất file K giao dịch (là thao tác chạm mới nên trên iPhone bảng Chia sẻ mở được). "Huỷ" ẩn cảnh báo, không xuất, không đổi setting nào. |
| Q8-7 | Bắt đầu khôi phục (chọn file ở "⬇️ Nhập từ file") xoá cảnh báo "ít hơn" đang chờ và file đang chờ chia sẻ (nút "📤 File đã sẵn sàng — chạm để lưu"), nên sau khi khôi phục không bao giờ giao đi file tạo từ dữ liệu cũ. *Nguồn: quy tắc đã cài đặt, do điều phối viên báo (chưa có trong BA mục 9.1).* |

Ranh giới "01/01/2020" chưa nói rõ theo giờ địa phương hay UTC, nên các TC dùng giá trị cách ranh giới ít nhất 1 ngày (TC-NSL-064).

## 2. Ma trận truy vết

### 2.1 Quy tắc nghiệp vụ

| BR | TC dương | TC âm / ranh giới |
|---|---|---|
| BR-NSL-01 (≥ 7 ngày) | 001, 003, 004, 020, 021 | 003 (6 ngày, 7D − 1 ms), 004 (7D − 1 ms), 021 |
| BR-NSL-02 (floor 24 giờ) | 004, 005 | 004, 005, 012 (số ngày âm), 021 |
| BR-NSL-03 (mốc đếm) | 003, 004, 006, 007 | 007 (`lastBackupAt = now + 1`), 038 |
| BR-NSL-04 (`firstDataAt` mọi giao dịch) | 036, 065 | 036 (giao dịch mới hơn không được dùng), 044 / 065 (giá trị `createdAt` hỏng không được dùng) |
| BR-NSL-05 (không giao dịch → không nhắc) | 002, 019 | 002, 019, 038 |
| BR-NSL-06 (tiêu đề) | 003, 004, 020, 021, 039 | 011 / 033 (`never = false` khi `lastBackupAt` ở tương lai) |
| BR-NSL-07 ("Để sau" = +3D) | 001, 031 | 031 (`lastBackupAt` không đổi) |
| BR-NSL-08 (ẩn trong thời gian snooze) | 008, 009, 032 | 008, 009 (đúng tại `snoozeUntil` thì hiện) |
| BR-NSL-09 (snooze > 3D bị bỏ qua) | 008, 010, 033 | 008 (đúng 3D vẫn ẩn) |
| BR-NSL-10 (`lastBackupAt > now` bị bỏ qua) | 007, 011, 033 | 007 (`lastBackupAt = now` hợp lệ) |
| BR-NSL-11 (ghi sau khi share resolve) | 023, 024, 057, 059 | 024 (đang chờ resolve thì chưa ghi), 058 |
| BR-NSL-12 (AbortError / lỗi khác) | 025, 027 | 025, 027 |
| BR-NSL-13 (NotAllowedError) | 026 | 026 (chạm lại vẫn lỗi → chưa ghi), 067 (file chờ bị xoá khi khôi phục) |
| BR-NSL-14 (tải file ghi ngay) | 029 | — (Q1 chấp nhận; không có nhánh âm để kiểm trong trình duyệt) |
| BR-NSL-15 (lỗi tạo file) | 028 | 028 |
| BR-NSL-16 (khôi phục ghi `lastBackupAt`) | 014, 017, 034, 056, 067 | 017 (giá trị trong file bị ghi đè), 056 (`lastBackupTxCount` trong file bị thay) |
| BR-NSL-17 (huỷ / lỗi khôi phục giữ nguyên) | 015, 016, 035 | 015, 016, 035, 056 (bước 4), 067 (c) |
| BR-NSL-18 (tên file cố định) | 013, 023, 029, 057 | 013 |
| BR-NSL-19 (thẻ chỉ có Xuất + Để sau) | 022 | 022 (Cài đặt thì có đủ) |
| BR-NSL-20 (xuất ở Cài đặt cũng đặt lại) | 029, 030 | 030 |
| BR-NSL-21 (cập nhật không cần tải lại) | 023, 030, 031 | 024 |
| BR-NSL-22 (không đổi giao dịch; snooze không bị xoá) | 018, 031, 037 | 018, 037, 064 (sửa `createdAt` chỉ đổi đúng trường đó, chỉ ở dòng hỏng) |

### 2.2 Tiêu chí chấp nhận

| AC | TC |
|---|---|
| AC-NSL-01 | 002, 019 |
| AC-NSL-02 | 002, 019 |
| AC-NSL-03 | 003, 020 |
| AC-NSL-04 | 003, 020 |
| AC-NSL-05 | 004, 021 |
| AC-NSL-06 | 004, 021 |
| AC-NSL-07 | 023, 057 |
| AC-NSL-08 | 025 |
| AC-NSL-09 | 026 |
| AC-NSL-10 | 029 |
| AC-NSL-11 | 028 |
| AC-NSL-12 | 031 |
| AC-NSL-13 | 009, 032 |
| AC-NSL-14 | 010, 033 |
| AC-NSL-15 | 011, 033 |
| AC-NSL-16 | 014, 034 |
| AC-NSL-17 | 015, 016, 035 |
| AC-NSL-18 | 022 |
| AC-NSL-19 | 030 |
| AC-NSL-20 | 036 |
| AC-NSL-21 | 018, 037 |

### 2.3 Rủi ro và câu hỏi mở

| Mục | TC | Ghi chú |
|---|---|---|
| R1 / Q1 (tải file = đã sao lưu) | 029 | Q1 chấp nhận: kiểm đúng hành vi hiện tại. |
| R1 / Q2 (mọi đích share = đã sao lưu; "Lưu vào Tệp" → Huỷ) | 058, 059 | Chỉ kiểm được trên iPhone thật. |
| R2 / Q5 (thông báo khi xuất từ thẻ) | 040, 041, 042, 043, 051, 062 | Đã chốt (9.1): "✅ Đã sao lưu" khoảng 4 giây trên Tổng quan. |
| R3 / Q6 (người dùng nâng cấp) | 039 | Q6 chấp nhận câu chữ. |
| R4 / Q3 (`createdAt` ≠ `datetime`) | 020 | Dữ liệu 020 cố ý đặt `datetime` khác `createdAt`. |
| R5 (đồng hồ lùi) | 012, 048 | `createdAt > now + 1 ngày` bị coi là hỏng và được sửa (Q7, TC-048); 012 chỉ kiểm hàm thuần `backupReminder`. |
| R6 (snooze ngắn khi đồng hồ sai) | 008 | |
| R7 / Q7 (`createdAt` hỏng) | 044, 045, 046, 047, 048, 064, 065, 066 | Đã chốt (9.1): định nghĩa "hỏng", sửa và lưu khi mở app và sau khi khôi phục. |
| R8 (app mở liên tục) | — | **Cố ý không test**: chấp nhận trong BA (rủi ro thấp, chỉ trễ, không mất dữ liệu). Các TC dùng đổi tab để buộc render lại. |
| R9 (Safari vs MH chính) | 060 | |
| R10 (khôi phục mang snooze từ máy khác) | 017, 056 | |
| R11 (khôi phục tính là sao lưu) | 014, 034 | |
| R12 / Q8 (tên file cố định, cảnh báo bản ít giao dịch hơn) | 049–056, 063, 067 | Đã chốt (9.1): ngưỡng K < P, chặn K = 0, cảnh báo ngay dưới nút, không dùng `confirm()`; khôi phục xoá cảnh báo / file đang chờ (Q8-7). |
| R13 (xoá hết rồi thêm lại) | 006, 038 | |
| R14 | — | Không áp dụng (tính năng không đọc số tiền / danh mục). |
| R15 (offline) | 061 | |
| Q4 (chỉ nhắc khi có giao dịch) | 002, 019 | |
| Q9 (24 giờ trọn) | 005 | |

### 2.4 Quy tắc đã chốt ở mục 9.1

| Mã | TC dương | TC âm / ranh giới |
|---|---|---|
| Q5-1 ("✅ Đã sao lưu" khi xuất thành công từ thẻ) | 040, 041, 042 (bước 5), 051, 062 | 040, 041 (tự ẩn sau khoảng 4 giây) |
| Q5-2 (không báo khi chưa sao lưu) | 042 (bước 1–4), 050 | 042, 050 |
| Q5-3 (Cài đặt giữ thông báo cũ) | 043 | 043 (Tổng quan không hiện "✅ Đã sao lưu") |
| Q7-1 (định nghĩa `createdAt` hỏng) | 044, 045, 048, 064 | 064 (ranh giới `now + 1D`, 2020, chuỗi chữ số), 048 (b) |
| Q7-2 (sửa và lưu khi mở app) | 044, 045, 046, 048, 064 | 046 / 064 (dòng đã sửa không bị sửa lại), 064 (dòng hợp lệ không đổi) |
| Q7-3 (sửa ngay sau khi khôi phục) | 047, 066 | 047, 066 (dòng hợp lệ trong file giữ nguyên) |
| Q7-4 (giao dịch cũ nhất bỏ qua giá trị hỏng) | 044, 065 | 065 |
| Q8-1 (`lastBackupTxCount` khi xuất thành công) | 049, 051, 054, 055 | 054 (xuất thất bại không ghi) |
| Q8-2 (khôi phục đặt `lastBackupTxCount`) | 056, 066, 067 | 056 (khôi phục lỗi giữ nguyên) |
| Q8-3 (chặn xuất 0 giao dịch) | 053 | 053 (có và không có P) |
| Q8-4 (ngưỡng K < P) | 050, 052 | 049 (chưa có P), 052 (K = P, K = P + 1) |
| Q8-5 (cảnh báo ngay dưới nút, không `confirm()`) | 050, 055, 063 | 050 (không gọi `confirm`, chưa chia sẻ) |
| Q8-6 ("Vẫn sao lưu" / "Huỷ") | 051, 055, 063 | 050, 055 ("Huỷ" không xuất gì) |
| Q8-7 (khôi phục xoá cảnh báo / file đang chờ) | 067 | 067 (không còn nút để giao file cũ; khôi phục bị huỷ cũng không giao file sai dữ liệu) |

## 3. Danh sách test case

### 3.1 Unit – `backupReminder` và hằng số (vitest)

Tất cả TC trong 3.1 và 3.2 viết chung trong `tests/qa-nhac-sao-luu.test.ts`. Dùng `now = Date.UTC(2026, 11, 16)` cố định, `DAY = 86_400_000`.

#### TC-NSL-001 – Hằng số chu kỳ nhắc 7 ngày, "Để sau" 3 ngày
- **Liên kết**: BR-NSL-01, BR-NSL-07
- **Loại**: Unit · **Ưu tiên**: P2
- **Tiền điều kiện**: không.
- **Dữ liệu test**: không.
- **Các bước**: 1. Import `BACKUP_REMIND_DAYS`, `BACKUP_SNOOZE_DAYS` từ `src/core/reminder.ts`.
- **Kết quả mong đợi**: `BACKUP_REMIND_DAYS === 7`, `BACKUP_SNOOZE_DAYS === 3`.
- **Tự động hoá**: `vitest`

#### TC-NSL-002 – Không có giao dịch thì không bao giờ nhắc, mọi tổ hợp
- **Liên kết**: BR-NSL-05, AC-NSL-01, AC-NSL-02
- **Loại**: Unit · **Ưu tiên**: P2
- **Tiền điều kiện**: không.
- **Dữ liệu test**: `firstDataAt = null`, kết hợp `lastBackupAt ∈ {null, now − 30·DAY, now + 300·DAY}` × `snoozeUntil ∈ {null, now − DAY, now + DAY, now + 300·DAY}` (12 tổ hợp).
- **Các bước**: 1. Gọi `backupReminder({ now, firstDataAt: null, lastBackupAt, snoozeUntil })` cho từng tổ hợp.
- **Kết quả mong đợi**: cả 12 lần trả về `null`.
- **Tự động hoá**: `vitest`

#### TC-NSL-003 – Chưa sao lưu: ranh giới 7 ngày tính từ giao dịch đầu tiên
- **Liên kết**: BR-NSL-01, 02, 03, 06; AC-NSL-03, AC-NSL-04
- **Loại**: Unit · **Ưu tiên**: P1
- **Tiền điều kiện**: không.
- **Dữ liệu test**: `lastBackupAt = null`, `snoozeUntil = null`, `firstDataAt` lần lượt: `now − 6·DAY`, `now − 7·DAY − 1` … xem bảng.

  | `firstDataAt` | Mong đợi |
  |---|---|
  | `now − 6·DAY` | `null` |
  | `now − 7·DAY + 1` | `null` |
  | `now − 7·DAY` | `{ days: 7, never: true }` |
  | `now − 8·DAY` | `{ days: 8, never: true }` |
  | `now − 400·DAY` | `{ days: 400, never: true }` |
- **Các bước**: 1. Gọi `backupReminder` với từng dòng.
- **Kết quả mong đợi**: như bảng; `never` luôn `true`.
- **Tự động hoá**: `vitest`

#### TC-NSL-004 – Đã sao lưu: ranh giới đúng 7 × 24 giờ
- **Liên kết**: BR-NSL-01, 02, 06; AC-NSL-05, AC-NSL-06
- **Loại**: Unit · **Ưu tiên**: P1
- **Tiền điều kiện**: không.
- **Dữ liệu test**: `firstDataAt = now − 100·DAY`, `snoozeUntil = null`.

  | `lastBackupAt` | Mong đợi |
  |---|---|
  | `now − 7·DAY` | `{ days: 7, never: false }` |
  | `now − 7·DAY + 1` (thiếu 1 ms) | `null` |
  | `now − 7·DAY + 60_000` (thiếu 1 phút, AC-06) | `null` |
  | `now − 3·DAY` | `null` |
- **Các bước**: 1. Gọi `backupReminder` với từng dòng.
- **Kết quả mong đợi**: như bảng (kết quả không phụ thuộc `firstDataAt` khi `lastBackupAt` hợp lệ).
- **Tự động hoá**: `vitest`

#### TC-NSL-005 – Số ngày làm tròn xuống, theo 24 giờ trọn (không theo ngày lịch)
- **Liên kết**: BR-NSL-02 (Q9)
- **Loại**: Unit · **Ưu tiên**: P2
- **Tiền điều kiện**: không.
- **Dữ liệu test**: `firstDataAt = now − 100·DAY`, `snoozeUntil = null`; `lastBackupAt` = `now − (8·DAY − 1)` → mong đợi `days: 7`; `now − (13·DAY + 23·3_600_000)` → `days: 13`. Ví dụ ngày lịch (Q9): `lastBackupAt = Date.UTC(2026,11,7,23)` (23:00 thứ Hai), `now = Date.UTC(2026,11,14,22)` (22:00 thứ Hai tuần sau) → `null` (6 ngày 23 giờ).
- **Các bước**: 1. Gọi `backupReminder` với từng giá trị.
- **Kết quả mong đợi**: như mô tả; không bao giờ làm tròn lên.
- **Tự động hoá**: `vitest`

#### TC-NSL-006 – `lastBackupAt` hợp lệ được dùng kể cả khi cũ hơn giao dịch đầu (xoá hết rồi thêm lại)
- **Liên kết**: BR-NSL-03, R13
- **Loại**: Unit · **Ưu tiên**: P2
- **Tiền điều kiện**: không.
- **Dữ liệu test**: `firstDataAt = now − 2·DAY`, `lastBackupAt = now − 30·DAY`, `snoozeUntil = null`.
- **Các bước**: 1. Gọi `backupReminder`.
- **Kết quả mong đợi**: `{ days: 30, never: false }` (mốc là `lastBackupAt`, không phải giao dịch mới).
- **Tự động hoá**: `vitest`

#### TC-NSL-007 – Ranh giới `lastBackupAt` hợp lệ: bằng `now` và lớn hơn `now` 1 ms
- **Liên kết**: BR-NSL-03, BR-NSL-10
- **Loại**: Unit · **Ưu tiên**: P2
- **Tiền điều kiện**: không.
- **Dữ liệu test**: `firstDataAt = now − 30·DAY`, `snoozeUntil = null`.
- **Các bước**: 1. `lastBackupAt = now`. 2. `lastBackupAt = now + 1`.
- **Kết quả mong đợi**: 1 → `null` (hợp lệ, 0 ngày). 2 → `{ days: 30, never: false }` (bị bỏ qua, đếm từ `firstDataAt`, `never` vẫn `false`).
- **Tự động hoá**: `vitest`

#### TC-NSL-008 – Ranh giới thời gian "Để sau"
- **Liên kết**: BR-NSL-08, BR-NSL-09, R6
- **Loại**: Unit · **Ưu tiên**: P1
- **Tiền điều kiện**: không.
- **Dữ liệu test**: `firstDataAt = now − 100·DAY`, `lastBackupAt = now − 30·DAY`.

  | `snoozeUntil` | Mong đợi |
  |---|---|
  | `now + 1` | `null` |
  | `now` (vừa hết hạn) | `{ days: 30, never: false }` |
  | `now − 100·DAY` (hết hạn lâu) | `{ days: 30, never: false }` |
  | `now + 3·DAY` (đúng 3 ngày) | `null` |
  | `now + 3·DAY + 1` (quá 3 ngày 1 ms) | `{ days: 30, never: false }` |
  | `now + 2·DAY` (đồng hồ đi nhanh < 3 ngày, R6) | `null` |
- **Các bước**: 1. Gọi `backupReminder` với từng dòng.
- **Kết quả mong đợi**: như bảng.
- **Tự động hoá**: `vitest`

#### TC-NSL-009 – Chuỗi "Để sau" lúc T0, hết hạn sau đúng 3 ngày
- **Liên kết**: BR-NSL-08, AC-NSL-13
- **Loại**: Unit · **Ưu tiên**: P1
- **Tiền điều kiện**: không.
- **Dữ liệu test**: `T0 = now`; `firstDataAt = T0 − 8·DAY`; `lastBackupAt = null`; `snoozeUntil = T0 + 3·DAY`.
- **Các bước**: 1. Gọi với `now = T0` (ngay sau khi bấm). 2. `now = T0 + 3·DAY − 60_000`. 3. `now = T0 + 3·DAY`.
- **Kết quả mong đợi**: 1 → `null`. 2 → `null`. 3 → `{ days: 11, never: true }` (8 + 3).
- **Tự động hoá**: `vitest`

#### TC-NSL-010 – Snooze ghi lúc đồng hồ đi nhanh (+300 ngày) bị bỏ qua
- **Liên kết**: BR-NSL-09, AC-NSL-14
- **Loại**: Unit · **Ưu tiên**: P1
- **Tiền điều kiện**: không.
- **Dữ liệu test**: `firstDataAt = now − 30·DAY`, `lastBackupAt = null`, `snoozeUntil = now + 300·DAY`.
- **Các bước**: 1. Gọi `backupReminder`.
- **Kết quả mong đợi**: `{ days: 30, never: true }`.
- **Tự động hoá**: `vitest`

#### TC-NSL-011 – `lastBackupAt` ở tương lai (+300 ngày) bị bỏ qua, tiêu đề "Đã N ngày"
- **Liên kết**: BR-NSL-10, BR-NSL-06, AC-NSL-15
- **Loại**: Unit · **Ưu tiên**: P1
- **Tiền điều kiện**: không.
- **Dữ liệu test**: `firstDataAt = now − 30·DAY`, `lastBackupAt = now + 300·DAY`, `snoozeUntil = null`.
- **Các bước**: 1. Gọi `backupReminder`.
- **Kết quả mong đợi**: `{ days: 30, never: false }`.
- **Tự động hoá**: `vitest`

#### TC-NSL-012 – Đồng hồ lùi: giao dịch đầu "ở tương lai" không gây lỗi
- **Liên kết**: BR-NSL-02, R5
- **Loại**: Unit · **Ưu tiên**: P3
- **Tiền điều kiện**: không.
- **Dữ liệu test**: `firstDataAt = now + 5·DAY`, `lastBackupAt = null`, `snoozeUntil = null`; và `firstDataAt = now + 5·DAY`, `lastBackupAt = now + 1·DAY`.
- **Các bước**: 1. Gọi `backupReminder` với hai bộ dữ liệu.
- **Kết quả mong đợi**: cả hai trả về `null`, không ném lỗi (số ngày âm < 7). Ghi nhận: TC này chỉ kiểm hàm thuần `backupReminder`. Ở cấp app, `createdAt > now + 1 ngày` bị coi là hỏng và được sửa khi mở app (Q7-1, Q7-2, xem TC-NSL-048), nên `firstDataAt` ở tương lai quá 1 ngày không còn xảy ra với dữ liệu thật.
- **Tự động hoá**: `vitest`

#### TC-NSL-013 – Tên file sao lưu cố định
- **Liên kết**: BR-NSL-18
- **Loại**: Unit · **Ưu tiên**: P2
- **Tiền điều kiện**: `import 'fake-indexeddb/auto'` ở đầu file test (vì `BackupControls.tsx` import `db`).
- **Dữ liệu test**: không.
- **Các bước**: 1. `import { BACKUP_FILE_NAME } from '../src/screens/BackupControls'`.
- **Kết quả mong đợi**: `BACKUP_FILE_NAME === 'money-trail-sao-luu.json'`. Nếu môi trường `node` không import được file `.tsx`, chuyển phần kiểm tên file sang TC-NSL-023/029 (đã kiểm tên file khi chia sẻ / tải).
- **Tự động hoá**: `vitest`

### 3.2 Integration – sao lưu / khôi phục với IndexedDB giả (vitest + fake-indexeddb)

Mỗi TC tạo `new MoneyDB('qa-nsl-' + n++)` rồi `await db.open()` như `tests/backup.test.ts`. Dữ liệu: bộ **DS-CORE** (mục 4.2).

#### TC-NSL-014 – Khôi phục thành công ghi `lastBackupAt = now`, `onboardingDone = true`, hết nhắc
- **Liên kết**: BR-NSL-16, AC-NSL-16, R11
- **Loại**: Integration · **Ưu tiên**: P1
- **Tiền điều kiện**: DB đã nạp DS-CORE; `settings.lastBackupAt = now − 30·DAY`.
- **Dữ liệu test**: file A = `createBackup(db)` của chính DB; file B = file A nhưng bỏ hai dòng settings `lastBackupAt` và `onboardingDone` (giả file từ bản cũ).
- **Các bước**: 1. `before = Date.now()`. 2. `restoreBackup(db, parseBackup(JSON.stringify(fileA), db.verno))`. 3. Đọc settings. 4. Tính `backupReminder({ now: Date.now(), firstDataAt: min(createdAt), lastBackupAt, snoozeUntil })`. 5. Lặp 1–4 với file B.
- **Kết quả mong đợi**: với cả hai file: `lastBackupAt ≥ before` và `≤ Date.now()`; `onboardingDone === true`; bước 4 trả về `null`; số giao dịch = 3.
- **Tự động hoá**: `vitest`

#### TC-NSL-015 – Khôi phục lỗi giữa chừng không đổi `lastBackupAt` và dữ liệu
- **Liên kết**: BR-NSL-17, AC-NSL-17
- **Loại**: Integration · **Ưu tiên**: P1
- **Tiền điều kiện**: DB đã nạp DS-CORE; `lastBackupAt = now − 30·DAY`.
- **Dữ liệu test**: file hợp lệ từ `createBackup(db)` nhưng mảng `transactions` có **hai dòng cùng `id: 1`** (làm `bulkAdd` ném `ConstraintError` sau khi đã `clear`).
- **Các bước**: 1. Chụp snapshot mọi bảng. 2. `await expect(restoreBackup(db, file)).rejects.toThrow()`. 3. Chụp snapshot lại.
- **Kết quả mong đợi**: snapshot trước = sau (kể cả `transactions` 3 dòng, `settings.lastBackupAt = now − 30·DAY`, `backupSnoozeUntil` nếu có).
- **Tự động hoá**: `vitest`

#### TC-NSL-016 – File hỏng bị `parseBackup` từ chối, không ghi gì
- **Liên kết**: BR-NSL-17
- **Loại**: Integration · **Ưu tiên**: P2
- **Tiền điều kiện**: như TC-NSL-015.
- **Dữ liệu test**: chuỗi `'{"app":"money-trail"'` (JSON cắt cụt); chuỗi `'{"app":"khac","format":1}'`.
- **Các bước**: 1. Gọi `parseBackup(text, db.verno)` cho từng chuỗi. 2. Đọc `lastBackupAt`.
- **Kết quả mong đợi**: lần lượt ném "File không phải file sao lưu hợp lệ (không đọc được JSON)." và "Đây không phải file sao lưu của app Money Trail."; `lastBackupAt` vẫn `now − 30·DAY`.
- **Tự động hoá**: `vitest`

#### TC-NSL-017 – File sao lưu mang theo `lastBackupAt` cũ và `backupSnoozeUntil`; khôi phục chỉ ghi đè `lastBackupAt`
- **Liên kết**: BR-NSL-16, BR-NSL-22, mục 5 (BA), R10
- **Loại**: Integration · **Ưu tiên**: P2
- **Tiền điều kiện**: DB nguồn có DS-CORE, `lastBackupAt = now − 10·DAY`, `backupSnoozeUntil = now + 1·DAY`.
- **Dữ liệu test**: như trên.
- **Các bước**: 1. `b = createBackup(src)`. 2. Kiểm `b.data.settings`. 3. Khôi phục `b` vào DB đích mới. 4. Đọc settings của DB đích.
- **Kết quả mong đợi**: bước 2: settings trong file có `lastBackupAt = now − 10·DAY` (giá trị **trước** lần xuất này) và `backupSnoozeUntil = now + 1·DAY`. Bước 4: `lastBackupAt ≈ now` (bị ghi đè), `backupSnoozeUntil = now + 1·DAY` (giữ theo file).
- **Tự động hoá**: `vitest`

#### TC-NSL-018 – Tạo file sao lưu không thay đổi dữ liệu
- **Liên kết**: BR-NSL-22, AC-NSL-21
- **Loại**: Integration · **Ưu tiên**: P2
- **Tiền điều kiện**: DB có DS-CORE, `backupSnoozeUntil = now + 1·DAY`.
- **Dữ liệu test**: DS-CORE.
- **Các bước**: 1. Snapshot mọi bảng. 2. `createBackup(db)` hai lần. 3. Snapshot lại. 4. `setSetting('lastBackupAt', Date.now(), db)` (mô phỏng `markBackedUp`). 5. Snapshot lần 3.
- **Kết quả mong đợi**: snapshot 1 = 2; giữa 2 và 3 chỉ khác `settings.lastBackupAt`; `transactions` không đổi (3 dòng, cùng `amount`, `createdAt`); `backupSnoozeUntil` vẫn còn.
- **Tự động hoá**: `vitest`

### 3.3 UI-Browser – hành vi hiện tại

Chung cho 3.3–3.6: Browser pane 390×844, `http://localhost:5173`, đã mở app một lần (để Dexie tạo DB và danh mục mặc định), nạp dữ liệu bằng đoạn mã ở mục 4.3 rồi `location.reload()`. Đọc setting bằng `getSetting` ở mục 4.3.

#### TC-NSL-019 – Không có giao dịch thì không có thẻ 💾 (kể cả đã có tài khoản, ngân sách, sao lưu cũ)
- **Liên kết**: BR-NSL-05, AC-NSL-01, AC-NSL-02 (Q4)
- **Loại**: UI-Browser · **Ưu tiên**: P2
- **Tiền điều kiện**: DB rỗng giao dịch, `onboardingDone = true`.
- **Dữ liệu test**: (a) không thêm gì. (b) DS-ACC (tài khoản `cash` số dư ban đầu 500 000 và `acc-test01` VCB số TK `0123456789012` số dư 1 000 000), ngân sách `total = 3 000 000`, `lastBackupAt = T0 − 30D`, `backupSnoozeUntil` không có.
- **Các bước**: 1. Nạp (a), tải lại, mở "🏠 Tổng quan". 2. Nạp (b), tải lại, mở "🏠 Tổng quan".
- **Kết quả mong đợi**: cả hai lần không có phần tử `.backup-reminder`, không có chữ "💾"; ô "Gần đây" hiện "Bấm nút + để thêm ảnh chụp ngân hàng hoặc nhập tay.".
- **Tự động hoá**: `browser`

#### TC-NSL-020 – Thẻ nhắc lần đầu: 6 ngày không hiện, 8 ngày hiện đúng nội dung và vị trí
- **Liên kết**: BR-NSL-01, 03, 06; AC-NSL-03, AC-NSL-04; R4 / Q3
- **Loại**: UI-Browser · **Ưu tiên**: P1
- **Tiền điều kiện**: không có `lastBackupAt`, không có snooze.
- **Dữ liệu test**: DS-ACC + DS-TX với giao dịch cũ nhất `createdAt = T0 − 6D`, **`datetime` cố ý là 2 tháng trước** (`2026-10-15T09:00:00`) để chứng minh đếm theo `createdAt`. Thêm 1 giao dịch thứ 4 (`acc-test01`, bank, −10 000, `partial: true`, `memo: ''`, `createdAt = T0 − 1D`) để có dòng "⚠️ … giao dịch cần kiểm tra".
- **Các bước**: 1. Nạp, tải lại, mở "Tổng quan". 2. Đổi `createdAt` dòng cũ nhất thành `T0 − 8D`, tải lại.
- **Kết quả mong đợi**: bước 1: không có thẻ 💾. Bước 2: có `section.backup-reminder` với tiêu đề đúng "💾 Bạn chưa sao lưu lần nào (8 ngày)" và đoạn "Dữ liệu chỉ nằm trên điện thoại này. Xuất file và lưu vào iCloud Drive để không mất khi đổi máy hay xoá app."; thẻ nằm **sau** `section.summary` (Thu / Chi / Còn lại) và **trước** nút "⚠️ N giao dịch cần kiểm tra …" (N ≥ 1, không kiểm giá trị N ở TC này).
- **Tự động hoá**: `browser`

#### TC-NSL-021 – "Đã 7 ngày chưa sao lưu" và ranh giới thiếu 1 phút
- **Liên kết**: BR-NSL-01, 02, 06; AC-NSL-05, AC-NSL-06
- **Loại**: UI-Browser · **Ưu tiên**: P1
- **Tiền điều kiện**: DS-ACC + DS-TX, giao dịch cũ nhất `createdAt = T0 − 100D`.
- **Dữ liệu test**: (a) `lastBackupAt = T0 − 7D − 10_000` (trừ thêm 10 giây để bù thời gian tải lại). (b) `lastBackupAt = T0 − 7D + 60_000`.
- **Các bước**: 1. Nạp (a), tải lại, xem "Tổng quan". 2. Nạp (b), tải lại.
- **Kết quả mong đợi**: (a) tiêu đề đúng "💾 Đã 7 ngày chưa sao lưu". (b) không có thẻ.
- **Tự động hoá**: `browser`

#### TC-NSL-022 – Thẻ chỉ có "⬆️ Xuất file sao lưu" và "Để sau"
- **Liên kết**: BR-NSL-19, AC-NSL-18
- **Loại**: UI-Browser · **Ưu tiên**: P2
- **Tiền điều kiện**: thẻ đang hiện (dữ liệu của TC-NSL-020 bước 2).
- **Dữ liệu test**: như trên.
- **Các bước**: 1. Liệt kê các `button` trong `section.backup-reminder`. 2. Tìm chữ "Lưu file vào Tệp" trong thẻ. 3. Mở "⚙️ Cài đặt" → thẻ "ℹ️ Dữ liệu" và lặp 1–2.
- **Kết quả mong đợi**: trong thẻ: đúng 2 nút "⬆️ Xuất file sao lưu" và "Để sau"; không có "⬇️ Nhập từ file"; không có dòng hướng dẫn. Ở Cài đặt: có cả "⬆️ Xuất file sao lưu", "⬇️ Nhập từ file" và dòng "Lưu file vào Tệp → iCloud Drive, cùng một thư mục mỗi lần; …".
- **Tự động hoá**: `browser`

#### TC-NSL-023 – Xuất từ thẻ qua bảng Chia sẻ thành công: ghi mốc, thẻ biến mất không cần tải lại
- **Liên kết**: BR-NSL-11, 18, 21; AC-NSL-07
- **Loại**: UI-Browser · **Ưu tiên**: P1
- **Tiền điều kiện**: thẻ đang hiện ("Bạn chưa sao lưu lần nào (8 ngày)"); cài stub **SHARE-OK** (mục 4.4).
- **Dữ liệu test**: DS-ACC + DS-TX (3 giao dịch, cũ nhất `T0 − 8D`).
- **Các bước**: 1. Bấm "⬆️ Xuất file sao lưu" trong thẻ. 2. Chờ 1 giây. 3. Đọc `window.__shared`, `getSetting('lastBackupAt')`. 4. Đọc nội dung file `await window.__shared[0].text()`.
- **Kết quả mong đợi**: `navigator.share` được gọi đúng 1 lần với 1 file `name === 'money-trail-sao-luu.json'`, `type === 'application/json'`; JSON có `app === 'money-trail'`, `data.transactions.length === 3`; `lastBackupAt ≈ now`; thẻ 💾 biến mất mà không tải lại trang; `transactions` vẫn 3 dòng.
- **Tự động hoá**: `browser`

#### TC-NSL-024 – `lastBackupAt` chỉ được ghi sau khi `navigator.share` resolve
- **Liên kết**: BR-NSL-11, BR-NSL-21
- **Loại**: UI-Browser · **Ưu tiên**: P1
- **Tiền điều kiện**: thẻ đang hiện; `lastBackupAt` chưa có; stub **SHARE-DEFER**.
- **Dữ liệu test**: như TC-NSL-023.
- **Các bước**: 1. Bấm "⬆️ Xuất file sao lưu". 2. Chờ 2 giây (share đang treo). 3. Đọc `lastBackupAt`, kiểm thẻ. 4. Gọi `window.__resolveShare()`. 5. Chờ 1 giây, đọc lại.
- **Kết quả mong đợi**: bước 3: `lastBackupAt` vẫn không có, thẻ vẫn hiện. Bước 5: `lastBackupAt ≈ thời điểm bước 4`, thẻ biến mất.
- **Tự động hoá**: `browser`

#### TC-NSL-025 – Đóng bảng Chia sẻ (AbortError): không ghi, không báo lỗi, thẻ còn
- **Liên kết**: BR-NSL-12, AC-NSL-08
- **Loại**: UI-Browser · **Ưu tiên**: P1
- **Tiền điều kiện**: thẻ đang hiện; `lastBackupAt = T0 − 30D`; stub **SHARE-ABORT**.
- **Dữ liệu test**: DS-ACC + DS-TX.
- **Các bước**: 1. Bấm "⬆️ Xuất file sao lưu" trong thẻ. 2. Chờ 1 giây.
- **Kết quả mong đợi**: `lastBackupAt` vẫn `T0 − 30D`; thẻ vẫn hiện "Đã 30 ngày chưa sao lưu"; trong thẻ không có `small.neg` hay `small.pos`; không có nút "📤 File đã sẵn sàng — chạm để lưu".
- **Tự động hoá**: `browser`

#### TC-NSL-026 – NotAllowedError: hiện "📤 File đã sẵn sàng — chạm để lưu", chỉ ghi khi chạm thành công
- **Liên kết**: BR-NSL-13, AC-NSL-09
- **Loại**: UI-Browser · **Ưu tiên**: P1
- **Tiền điều kiện**: thẻ đang hiện; `lastBackupAt = T0 − 30D`; stub **SHARE-NOTALLOWED**.
- **Dữ liệu test**: DS-ACC + DS-TX.
- **Các bước**: 1. Bấm "⬆️ Xuất file sao lưu". 2. Kiểm nút và `lastBackupAt`. 3. Bấm "📤 File đã sẵn sàng — chạm để lưu" (stub vẫn NotAllowed). 4. Kiểm lại. 5. Đổi sang stub **SHARE-OK**, bấm nút lần nữa.
- **Kết quả mong đợi**: bước 2 và 4: nút "📤 File đã sẵn sàng — chạm để lưu" hiện, `lastBackupAt` vẫn `T0 − 30D`, không có thông báo lỗi. Bước 5: `window.__shared[0].name === 'money-trail-sao-luu.json'`, `lastBackupAt ≈ now`, nút biến mất, thẻ 💾 biến mất.
- **Tự động hoá**: `browser`

#### TC-NSL-027 – Lỗi chia sẻ khác: báo "Không chia sẻ được: …", không ghi mốc
- **Liên kết**: BR-NSL-12 (luồng A3)
- **Loại**: UI-Browser · **Ưu tiên**: P2
- **Tiền điều kiện**: `lastBackupAt = T0 − 30D`; stub **SHARE-ERROR** (`TypeError('Lỗi thử')`).
- **Dữ liệu test**: DS-ACC + DS-TX.
- **Các bước**: 1. Bấm "⬆️ Xuất file sao lưu" trong thẻ. 2. Lặp lại ở "⚙️ Cài đặt" → "ℹ️ Dữ liệu".
- **Kết quả mong đợi**: cả hai nơi hiện chữ đỏ (`small.neg`) đúng "Không chia sẻ được: Lỗi thử"; `lastBackupAt` vẫn `T0 − 30D`; thẻ ở Tổng quan vẫn hiện.
- **Tự động hoá**: `browser`

#### TC-NSL-028 – Lỗi tạo file: báo "Không tạo được file sao lưu: …", không ghi mốc, không chia sẻ
- **Liên kết**: BR-NSL-15, AC-NSL-11
- **Loại**: UI-Browser · **Ưu tiên**: P2
- **Tiền điều kiện**: `lastBackupAt = T0 − 30D`; stub **SHARE-OK** và stub **FILE-FAIL** (`File` ném `Error('Hết bộ nhớ')`).
- **Dữ liệu test**: DS-ACC + DS-TX.
- **Các bước**: 1. Bấm "⬆️ Xuất file sao lưu" trong thẻ. 2. Đọc `window.__shared`, `lastBackupAt`.
- **Kết quả mong đợi**: chữ đỏ đúng "Không tạo được file sao lưu: Hết bộ nhớ"; `window.__shared.length === 0`; `lastBackupAt` vẫn `T0 − 30D`; thẻ vẫn hiện.
- **Tự động hoá**: `browser`

#### TC-NSL-029 – Trình duyệt không chia sẻ được file: tải file và ghi mốc ngay (xuất ở Cài đặt)
- **Liên kết**: BR-NSL-14, 18, 20; AC-NSL-10; R1 / Q1
- **Loại**: UI-Browser · **Ưu tiên**: P1
- **Tiền điều kiện**: `lastBackupAt = T0 − 30D`; stub **NO-SHARE** (không có `canShare`, bắt `a.click()`).
- **Dữ liệu test**: DS-ACC + DS-TX (đúng 3 giao dịch).
- **Các bước**: 1. Mở "⚙️ Cài đặt" → "ℹ️ Dữ liệu", bấm "⬆️ Xuất file sao lưu". 2. Đọc `window.__dl`, `lastBackupAt`. 3. Quay lại "Tổng quan".
- **Kết quả mong đợi**: `window.__dl.length === 1`, `__dl[0].name === 'money-trail-sao-luu.json'`, `href` bắt đầu bằng `blob:`; `lastBackupAt ≈ now`; chữ xanh (`small.pos`) đúng "Đã tải file money-trail-sao-luu.json (3 giao dịch)."; Tổng quan không có thẻ 💾.
- **Tự động hoá**: `browser`

#### TC-NSL-030 – Xuất thành công ở Cài đặt đặt lại số ngày
- **Liên kết**: BR-NSL-20, BR-NSL-21, AC-NSL-19
- **Loại**: UI-Browser · **Ưu tiên**: P1
- **Tiền điều kiện**: `lastBackupAt = T0 − 30D`; thẻ hiện "Đã 30 ngày chưa sao lưu"; stub **SHARE-OK**.
- **Dữ liệu test**: DS-ACC + DS-TX.
- **Các bước**: 1. Mở "⚙️ Cài đặt", bấm "⬆️ Xuất file sao lưu". 2. Đọc thông báo và `lastBackupAt`. 3. Bấm tab "🏠 Tổng quan" (không tải lại).
- **Kết quả mong đợi**: bước 2: chữ xanh đúng "Đã tạo file sao lưu.", `lastBackupAt ≈ now`. Bước 3: không có thẻ 💾. Đối chứng âm: lặp với stub SHARE-ABORT thì thẻ vẫn hiện "Đã 30 ngày chưa sao lưu".
- **Tự động hoá**: `browser`

#### TC-NSL-031 – "Để sau": ghi snooze 3 ngày, thẻ biến mất ngay, không đổi gì khác
- **Liên kết**: BR-NSL-07, 21, 22; AC-NSL-12
- **Loại**: UI-Browser · **Ưu tiên**: P1
- **Tiền điều kiện**: thẻ hiện; `lastBackupAt = T0 − 30D`; không có snooze.
- **Dữ liệu test**: DS-ACC + DS-TX.
- **Các bước**: 1. Ghi `t = Date.now()`, bấm "Để sau". 2. Đọc `backupSnoozeUntil`, `lastBackupAt`, đếm `transactions`. 3. Tải lại trang.
- **Kết quả mong đợi**: `backupSnoozeUntil − t ∈ [259 200 000; 259 205 000]` ms; `lastBackupAt` vẫn `T0 − 30D`; số giao dịch không đổi; thẻ biến mất ngay ở bước 1 và vẫn không hiện sau khi tải lại.
- **Tự động hoá**: `browser`

#### TC-NSL-032 – Hết hạn "Để sau" thì thẻ hiện lại với số ngày tăng thêm 3
- **Liên kết**: BR-NSL-08, AC-NSL-13
- **Loại**: UI-Browser · **Ưu tiên**: P2
- **Tiền điều kiện**: dữ liệu như TC-NSL-020 bước 2 (cũ nhất `T0 − 8D`, chưa sao lưu); đã bấm "Để sau" lúc `t`.
- **Dữ liệu test**: như trên; stub **CLOCK** (mục 4.4).
- **Các bước**: 1. Đặt `Date.now` lệch `+3D − 60_000` so với `t`, bấm tab "⚙️ Cài đặt" rồi "🏠 Tổng quan". 2. Đặt lệch `+3D + 1_000`, đổi tab lại.
- **Kết quả mong đợi**: bước 1: không có thẻ. Bước 2: thẻ "💾 Bạn chưa sao lưu lần nào (11 ngày)".
- **Tự động hoá**: `browser`

#### TC-NSL-033 – Đồng hồ từng đi nhanh: snooze và `lastBackupAt` ở tương lai bị bỏ qua
- **Liên kết**: BR-NSL-09, BR-NSL-10, BR-NSL-06; AC-NSL-14, AC-NSL-15
- **Loại**: UI-Browser · **Ưu tiên**: P2
- **Tiền điều kiện**: DS-ACC + DS-TX, cũ nhất `createdAt = T0 − 30D`.
- **Dữ liệu test**: (a) `backupSnoozeUntil = T0 + 300D`, không có `lastBackupAt`. (b) `lastBackupAt = T0 + 300D`, không có snooze.
- **Các bước**: 1. Nạp (a), tải lại. 2. Nạp (b), tải lại.
- **Kết quả mong đợi**: (a) "💾 Bạn chưa sao lưu lần nào (30 ngày)". (b) "💾 Đã 30 ngày chưa sao lưu".
- **Tự động hoá**: `browser`

#### TC-NSL-034 – Khôi phục từ Cài đặt tính là đã sao lưu
- **Liên kết**: BR-NSL-16, AC-NSL-16, R11
- **Loại**: UI-Browser · **Ưu tiên**: P1
- **Tiền điều kiện**: `lastBackupAt = T0 − 30D`, thẻ đang hiện; đã có chuỗi JSON file sao lưu hợp lệ `window.__backupJson` (lấy từ TC-NSL-023 bằng `await window.__shared[0].text()`, rồi xoá dòng `lastBackupAt` trong `data.settings` để giả file cũ); stub **CONFIRM-OK**.
- **Dữ liệu test**: file 3 giao dịch.
- **Các bước**: 1. Mở "⚙️ Cài đặt", nạp file bằng **FILE-INPUT** (mục 4.4). 2. Đọc `window.__confirm`. 3. Đọc thông báo, `lastBackupAt`, `onboardingDone`. 4. Mở "Tổng quan".
- **Kết quả mong đợi**: hộp xác nhận bắt đầu bằng "Khôi phục từ file sao lưu lúc " và chứa "(3 giao dịch)?" và "sẽ bị THAY THẾ và không thể hoàn tác."; chữ xanh "Đã khôi phục 3 giao dịch."; `lastBackupAt ≈ now`; `onboardingDone === true`; không hiện hướng dẫn lần đầu; Tổng quan không có thẻ 💾.
- **Tự động hoá**: `browser`

#### TC-NSL-035 – Huỷ khôi phục hoặc file hỏng: không đổi `lastBackupAt`, thẻ còn
- **Liên kết**: BR-NSL-17, AC-NSL-17
- **Loại**: UI-Browser · **Ưu tiên**: P1
- **Tiền điều kiện**: `lastBackupAt = T0 − 30D`, thẻ hiện, DS-TX 3 giao dịch.
- **Dữ liệu test**: (a) file hợp lệ 1 giao dịch + stub **CONFIRM-CANCEL**. (b) file nội dung `{"app":"money-trail"` (hỏng).
- **Các bước**: 1. Ở Cài đặt nạp file (a). 2. Nạp file (b). 3. Sau mỗi bước đọc `lastBackupAt`, đếm giao dịch, xem Tổng quan.
- **Kết quả mong đợi**: (a) không có thông báo; (b) chữ đỏ "File không phải file sao lưu hợp lệ (không đọc được JSON)."; sau cả hai: `lastBackupAt` vẫn `T0 − 30D`, vẫn 3 giao dịch, thẻ "Đã 30 ngày chưa sao lưu" vẫn hiện.
- **Tự động hoá**: `browser`

#### TC-NSL-036 – Giao dịch cũ nhất thuộc tài khoản ẩn / danh mục Vay nợ vẫn được tính
- **Liên kết**: BR-NSL-04, AC-NSL-20
- **Loại**: UI-Browser · **Ưu tiên**: P2
- **Tiền điều kiện**: chưa sao lưu, không snooze.
- **Dữ liệu test**: DS-ACC + tài khoản ẩn `acc-test02` (`hidden: true`); giao dịch (a) `accountId: 'acc-test02'`, `createdAt = T0 − 10D`; (b) `accountId: 'cash'`, `categoryId: 'vay-no'`, `person: 'NGUYEN VAN A'`, `createdAt = T0 − 9D`; (c) `cash`, `an-uong`, `createdAt = T0 − 1D`.
- **Các bước**: 1. Nạp (a)(b)(c), tải lại. 2. Xoá dòng (a), tải lại. 3. Xoá dòng (b), tải lại.
- **Kết quả mong đợi**: bước 1: "💾 Bạn chưa sao lưu lần nào (10 ngày)". Bước 2: "… (9 ngày)". Bước 3: không có thẻ (1 ngày).
- **Tự động hoá**: `browser`

#### TC-NSL-037 – Xuất / "Để sau" / huỷ khôi phục không đổi số liệu
- **Liên kết**: BR-NSL-22, AC-NSL-21
- **Loại**: UI-Browser · **Ưu tiên**: P2
- **Tiền điều kiện**: thẻ hiện; ngân sách `total = 3 000 000`; tháng đang xem = tháng có DS-TX (12/2026).
- **Dữ liệu test**: DS-ACC + DS-TX.
- **Các bước**: 1. Ghi lại: số dư từng ví ở `section.wallets`, Thu / Chi / Còn lại, dòng ngân sách "Tổng chi". 2. Bấm "Để sau". 3. Xoá snooze, tải lại, xuất từ thẻ (SHARE-OK). 4. Ở Cài đặt nạp một file rồi bấm Huỷ (CONFIRM-CANCEL). 5. Ghi lại số liệu như bước 1.
- **Kết quả mong đợi**: số liệu bước 5 trùng bước 1 (với DS-TX: Thu 150 000 ₫, Chi 65 000 ₫, Còn lại 85 000 ₫ — xem mục 4.2); số giao dịch không đổi.
- **Tự động hoá**: `browser`

#### TC-NSL-038 – Xoá hết giao dịch rồi thêm lại
- **Liên kết**: BR-NSL-03, BR-NSL-05, R13
- **Loại**: UI-Browser · **Ưu tiên**: P3
- **Tiền điều kiện**: `lastBackupAt = T0 − 30D`, DS-TX, thẻ hiện.
- **Dữ liệu test**: giao dịch nhập tay mới: Chi 25 000 ₫, "Cà phê", ví tiền mặt.
- **Các bước**: 1. Ở "📋 Giao dịch" xoá lần lượt cả 3 giao dịch. 2. Mở Tổng quan. 3. Bấm "+" → nhập tay giao dịch mới, lưu. 4. Mở Tổng quan.
- **Kết quả mong đợi**: bước 2: không có thẻ. Bước 4: thẻ hiện ngay "💾 Đã 30 ngày chưa sao lưu" (mốc là `lastBackupAt`).
- **Tự động hoá**: `browser`

#### TC-NSL-039 – Người dùng nâng cấp từ bản cũ (có dữ liệu, chưa có `lastBackupAt`)
- **Liên kết**: BR-NSL-06, R3 / Q6 (đã chấp nhận)
- **Loại**: UI-Browser · **Ưu tiên**: P3
- **Tiền điều kiện**: không có `lastBackupAt`, không có snooze.
- **Dữ liệu test**: DS-TX với giao dịch cũ nhất `createdAt = T0 − 200D`.
- **Các bước**: 1. Nạp, tải lại, mở Tổng quan.
- **Kết quả mong đợi**: "💾 Bạn chưa sao lưu lần nào (200 ngày)"; không có lỗi console.
- **Tự động hoá**: `browser`

### 3.4 Q5 (BA mục 9.1) – thông báo "✅ Đã sao lưu" khi xuất từ thẻ

Chung: đo thời gian bằng `t = performance.now()` ngay khi bấm; kiểm thông báo bằng `document.body.innerText.includes('✅ Đã sao lưu')` và phần tử chứa chữ đó phải hiển thị (`offsetParent !== null`), nằm trong khung 390×844 khi trang đang ở đầu. Chưa có `lastBackupTxCount` trừ khi TC ghi khác (để không có cảnh báo Q8).

#### TC-NSL-040 – Chia sẻ thành công từ thẻ: thẻ biến mất, "✅ Đã sao lưu" hiện khoảng 4 giây
- **Liên kết**: Q5-1, R2, BR-NSL-11, BR-NSL-21
- **Loại**: UI-Browser · **Ưu tiên**: P2
- **Tiền điều kiện**: thẻ hiện "💾 Bạn chưa sao lưu lần nào (8 ngày)"; stub **SHARE-OK**.
- **Dữ liệu test**: DS-ACC + DS-TX, chưa sao lưu, cũ nhất `T0 − 8D`.
- **Các bước**: 1. Bấm "⬆️ Xuất file sao lưu" trong thẻ. 2. Kiểm trang tại `t + 1 s`. 3. Kiểm tại `t + 3 s`. 4. Kiểm tại `t + 6 s`.
- **Kết quả mong đợi**: bước 2: không còn `section.backup-reminder`; Tổng quan có đúng 1 thông báo "✅ Đã sao lưu", nhìn thấy được; `lastBackupAt ≈ now`; `lastBackupTxCount === 3`. Bước 3: thông báo vẫn còn. Bước 4: thông báo đã tự ẩn (không còn chữ "✅ Đã sao lưu"), thẻ 💾 không hiện lại.
- **Tự động hoá**: `browser`

#### TC-NSL-041 – Tải file từ thẻ (không chia sẻ được): vẫn thấy "✅ Đã sao lưu"
- **Liên kết**: Q5-1, BR-NSL-14
- **Loại**: UI-Browser · **Ưu tiên**: P2
- **Tiền điều kiện**: thẻ hiện; stub **NO-SHARE**.
- **Dữ liệu test**: như TC-NSL-040.
- **Các bước**: 1. Bấm "⬆️ Xuất file sao lưu" trong thẻ. 2. Kiểm tại `t + 1 s`. 3. Kiểm tại `t + 6 s`.
- **Kết quả mong đợi**: bước 2: `window.__dl.length === 1`, `__dl[0].name === 'money-trail-sao-luu.json'`; thẻ biến mất; có thông báo "✅ Đã sao lưu"; `lastBackupAt ≈ now`; `lastBackupTxCount === 3`. Bước 3: thông báo đã tự ẩn.
- **Tự động hoá**: `browser`

#### TC-NSL-042 – Không hiện "✅ Đã sao lưu" khi chưa sao lưu; NotAllowedError rồi chạm thành công thì hiện
- **Liên kết**: Q5-1, Q5-2, BR-NSL-12, BR-NSL-13, BR-NSL-15
- **Loại**: UI-Browser · **Ưu tiên**: P2
- **Tiền điều kiện**: thẻ hiện "Đã 30 ngày chưa sao lưu" (`lastBackupAt = T0 − 30D`).
- **Dữ liệu test**: DS-ACC + DS-TX.
- **Các bước**: 1. Stub SHARE-ABORT, bấm xuất trong thẻ. 2. Stub SHARE-ERROR, bấm xuất. 3. Stub FILE-FAIL, bấm xuất (gỡ FILE-FAIL sau bước này). 4. Stub SHARE-NOTALLOWED, bấm xuất. 5. Đổi stub SHARE-OK, bấm "📤 File đã sẵn sàng — chạm để lưu". Kiểm trang 1 giây sau mỗi bước.
- **Kết quả mong đợi**: bước 1–4: **không** có chữ "✅ Đã sao lưu" ở đâu trên trang; thẻ còn; `lastBackupAt` vẫn `T0 − 30D`. Bước 5: thẻ biến mất và có thông báo "✅ Đã sao lưu"; `lastBackupAt ≈ now`.
- **Tự động hoá**: `browser`

#### TC-NSL-043 – Cài đặt giữ nguyên thông báo cũ; Tổng quan không hiện "✅ Đã sao lưu"
- **Liên kết**: Q5-3, BR-NSL-14, BR-NSL-20
- **Loại**: UI-Browser · **Ưu tiên**: P3
- **Tiền điều kiện**: `lastBackupAt = T0 − 30D`; chưa có `lastBackupTxCount`.
- **Dữ liệu test**: DS-ACC + DS-TX; file khôi phục 3 giao dịch lấy từ bước 1 (`await window.__shared[0].text()`); CONFIRM-OK.
- **Các bước**: 1. Ở Cài đặt xuất với SHARE-OK. 2. Xuất lại với NO-SHARE. 3. Trong vòng 2 giây bấm tab "🏠 Tổng quan". 4. Quay lại Cài đặt, khôi phục file bằng FILE-INPUT, trong vòng 2 giây bấm tab "🏠 Tổng quan".
- **Kết quả mong đợi**: bước 1: đúng 1 thông báo xanh "Đã tạo file sao lưu.", không có "✅ Đã sao lưu" trên Cài đặt. Bước 2: đúng 1 thông báo "Đã tải file money-trail-sao-luu.json (3 giao dịch).", không có "✅ Đã sao lưu", không có cảnh báo Q8 (K = P = 3). Bước 3 và 4: Tổng quan không có "✅ Đã sao lưu" và không có thẻ 💾.
- **Tự động hoá**: `browser`

### 3.5 Q7 (BA mục 9.1) – giao dịch có `createdAt` hỏng

Chung cho UI-Browser: "mở app" = tải lại trang sau khi nạp dữ liệu thẳng vào IndexedDB (mô phỏng dữ liệu cũ nằm sẵn trên máy). Ghi `tLoad = Date.now()` ngay trước `location.reload()` và `tReady = Date.now()` khi Tổng quan đã hiện; giá trị sửa phải là số hữu hạn trong `[tLoad, tReady]`. Đọc lại giao dịch bằng `idb.transaction('transactions').objectStore('transactions').getAll()` (mục 4.3).

#### TC-NSL-044 – Giao dịch có `createdAt` hỏng không làm thẻ nhắc im lặng và được sửa khi mở app
- **Liên kết**: Q7-1, Q7-2, Q7-4, R7, BR-NSL-04
- **Loại**: UI-Browser · **Ưu tiên**: P1 (người chưa sao lưu không bao giờ được nhắc → nguy cơ mất dữ liệu)
- **Tiền điều kiện**: chưa sao lưu, không snooze.
- **Dữ liệu test**: DS-ACC; giao dịch hợp lệ (DS-TX #1) `createdAt = T0 − 10D`; cộng **một** giao dịch hỏng (DS-TX #3, chỉ đổi `createdAt`), lần lượt từng biến thể: (a) không có trường `createdAt`; (b) `createdAt: NaN`; (c) `createdAt: 'abc'`; (d) `createdAt: Date.UTC(2019, 5, 1)` (trước 2020); (e) `createdAt: '1765843200000'` (chuỗi chữ số).
- **Các bước**: 1. Nạp giao dịch hợp lệ + biến thể (a), tải lại, xem Tổng quan, đọc lại 2 giao dịch từ IndexedDB. 2. Lặp với (b) … (e).
- **Kết quả mong đợi**: cả năm lần: thẻ "💾 Bạn chưa sao lưu lần nào (10 ngày)" (với (d) không được là "(2 000+ ngày)"); `createdAt` của dòng hỏng trong IndexedDB đã thành số (`typeof === 'number'`) trong `[tLoad, tReady]`; dòng hợp lệ vẫn `T0 − 10D`; `amount`, `datetime`, `accountId`, `categoryId`, `note` của dòng hỏng không đổi; không có lỗi console.
- **Tự động hoá**: `browser` (phần tính toán kiểm thêm bằng `vitest` ở TC-NSL-064, 065)

#### TC-NSL-045 – `createdAt: null` hoặc `0` không bị hiểu là năm 1970
- **Liên kết**: Q7-1, Q7-2, R7
- **Loại**: UI-Browser · **Ưu tiên**: P2
- **Tiền điều kiện**: như TC-NSL-044.
- **Dữ liệu test**: giao dịch hợp lệ `createdAt = T0 − 10D` + giao dịch hỏng (a) `createdAt: null`; (b) `createdAt: 0`.
- **Các bước**: 1. Nạp hợp lệ + (a), tải lại, xem Tổng quan, đọc lại giao dịch. 2. Lặp với (b).
- **Kết quả mong đợi**: cả hai lần: "💾 Bạn chưa sao lưu lần nào (10 ngày)" (không phải số ngày kể từ 01/01/1970); `createdAt` dòng hỏng đã thành số trong `[tLoad, tReady]`.
- **Tự động hoá**: `browser`

#### TC-NSL-046 – Chỉ có giao dịch hỏng: không nhắc ngay, nhắc sau 7 ngày, mốc được giữ sau khi tải lại
- **Liên kết**: Q7-2, R7, BR-NSL-01
- **Loại**: UI-Browser · **Ưu tiên**: P1
- **Tiền điều kiện**: chưa sao lưu, không snooze, không có giao dịch hợp lệ nào.
- **Dữ liệu test**: DS-ACC + **một** giao dịch không có `createdAt` (mô phỏng dữ liệu bản cũ đã nằm sẵn trong IndexedDB).
- **Các bước**: 1. Nạp, tải lại, xem Tổng quan; đọc `createdAt` của giao dịch (= `c1`). 2. Stub CLOCK lệch `+8D + 1h` so với `tReady`; bấm tab "⚙️ Cài đặt" rồi "🏠 Tổng quan". 3. Tải lại trang (giờ thật), đọc `createdAt` (= `c2`); đặt lại stub CLOCK như bước 2, đổi tab.
- **Kết quả mong đợi**: bước 1: không có thẻ; `c1` là số hữu hạn trong `[tLoad, tReady]`. Bước 2: thẻ "💾 Bạn chưa sao lưu lần nào (8 ngày)". Bước 3: `c2 === c1` (không bị sửa lại); thẻ vẫn "… (8 ngày)".
- **Tự động hoá**: `browser`

#### TC-NSL-047 – Khôi phục file có giao dịch hỏng: nhận file, sửa ngay sau khi khôi phục
- **Liên kết**: Q7-3, Q7-1, BR-NSL-16, R7
- **Loại**: Integration · **Ưu tiên**: P2
- **Tiền điều kiện**: DB mới.
- **Dữ liệu test**: file từ `createBackup` của DS-CORE; giao dịch #1 xoá trường `createdAt`; giao dịch #2 đặt `createdAt = Date.now() + 300·DAY`; giao dịch #3 giữ nguyên.
- **Các bước**: 1. `t = Date.now()`; khôi phục theo đúng đường app dùng: `restoreBackup(db, parseBackup(json, db.verno))`, rồi gọi bước sửa `createdAt` mà Cài đặt chạy ngay sau khôi phục (nếu bước sửa không nằm trong `restoreBackup`). 2. Đọc 3 giao dịch. 3. Tính `firstDataAt` bằng hàm của TC-NSL-065.
- **Kết quả mong đợi**: bước 1 không ném lỗi (file không bị từ chối vì thiếu `createdAt`); có 3 giao dịch; `createdAt` của #1 và #2 là số hữu hạn trong `[t, Date.now()]`; #3 giữ nguyên giá trị trong file; bước 3: `firstDataAt` = `createdAt` của #3.
- **Tự động hoá**: `vitest`

#### TC-NSL-048 – `createdAt` ở tương lai quá 1 ngày là hỏng; trong vòng 1 ngày thì được giữ
- **Liên kết**: Q7-1, Q7-2, R5
- **Loại**: UI-Browser · **Ưu tiên**: P2 (giá trị +300 ngày làm thẻ nhắc im lặng gần 1 năm)
- **Tiền điều kiện**: chưa sao lưu, không snooze.
- **Dữ liệu test**: (a) chỉ một giao dịch `createdAt = T0 + 300D` (nhập lúc đồng hồ đi nhanh). (b) chỉ một giao dịch `createdAt = T0 + 1D − 60_000` (hợp lệ).
- **Các bước**: 1. Nạp (a), tải lại, đọc `createdAt`, xem Tổng quan. 2. Stub CLOCK lệch `+8D + 1h` so với `tReady`, đổi tab. 3. Nạp (b), tải lại, đọc `createdAt`, xem Tổng quan. 4. Stub CLOCK lệch `+8D + 1h` so với `tReady`, đổi tab.
- **Kết quả mong đợi**: bước 1: `createdAt` đã sửa thành số trong `[tLoad, tReady]`; không có thẻ. Bước 2: "💾 Bạn chưa sao lưu lần nào (8 ngày)". Bước 3: `createdAt` vẫn đúng `T0 + 1D − 60_000` (không bị sửa); không có thẻ. Bước 4: "💾 Bạn chưa sao lưu lần nào (7 ngày)" (đếm từ giá trị gốc, khoảng 7 ngày 1 giờ).
- **Tự động hoá**: `browser`

#### TC-NSL-064 – Sửa `createdAt` hỏng: bảng giá trị, ranh giới, chạy lại không đổi
- **Liên kết**: Q7-1, Q7-2, BR-NSL-22
- **Loại**: Integration · **Ưu tiên**: P1
- **Tiền điều kiện**: DB mới (`new MoneyDB('qa-nsl-' + n++)`) có `cash`, `acc-test01`. Gọi thẳng hàm sửa `createdAt` mà app chạy khi mở (nằm trong `src/core/`, tên do dev đặt). Cố định giờ bằng `vi.useFakeTimers({ toFake: ['Date'] })` + `vi.setSystemTime(now)` (chỉ giả `Date` để fake-indexeddb vẫn chạy).
- **Dữ liệu test**: `now = Date.UTC(2026, 11, 16)`; 14 giao dịch nhân bản từ DS-TX #3, chỉ khác `createdAt`:

  | # | `createdAt` | Hỏng? | Sau khi sửa |
  |---|---|---|---|
  | 1 | (không có trường) | có | `now` |
  | 2 | `null` | có | `now` |
  | 3 | `NaN` | có | `now` |
  | 4 | `Infinity` | có | `now` |
  | 5 | `'abc'` | có | `now` |
  | 6 | `'1765843200000'` (chuỗi chữ số) | có | `now` |
  | 7 | `0` | có | `now` |
  | 8 | `-5` | có | `now` |
  | 9 | `Date.UTC(2020,0,1) − DAY` (31/12/2019) | có | `now` |
  | 10 | `Date.UTC(2020,0,1) + DAY` (02/01/2020) | không | giữ nguyên |
  | 11 | `now − 100·DAY` | không | giữ nguyên |
  | 12 | `now + DAY` (đúng 1 ngày) | không | giữ nguyên |
  | 13 | `now + DAY + 1` | có | `now` |
  | 14 | `now + 300·DAY` | có | `now` |
- **Các bước**: 1. Nạp 14 giao dịch, snapshot mọi bảng. 2. `vi.setSystemTime(now)`, gọi hàm sửa. 3. Đọc lại. 4. `vi.setSystemTime(now + 10·DAY)`, gọi hàm sửa lần nữa, đọc lại. 5. DB khác: 2 000 giao dịch hợp lệ (`createdAt = now − i·60_000`) + 5 giao dịch không có `createdAt`; gọi hàm sửa, đếm số dòng đổi.
- **Kết quả mong đợi**: bước 3: `createdAt` như cột cuối, mọi giá trị là số (`typeof === 'number'`, `Number.isFinite`); ngoài `createdAt`, các trường `id`, `accountId`, `amount`, `datetime`, `categoryId`, `note`, `categoryManual` của cả 14 dòng giống snapshot (không kiểm `updatedAt`, BA chưa nói); vẫn 14 giao dịch; `accounts`, `settings` không đổi. Bước 4: không dòng nào đổi (dòng đã sửa và dòng 12 giờ đều hợp lệ). Bước 5: đúng 5 dòng đổi, 2 000 dòng giữ nguyên, không ném lỗi.
- **Tự động hoá**: `vitest`

#### TC-NSL-065 – Tính giao dịch cũ nhất bỏ qua `createdAt` hỏng
- **Liên kết**: Q7-4, BR-NSL-04, BR-NSL-05
- **Loại**: Unit · **Ưu tiên**: P2
- **Tiền điều kiện**: hàm thuần tính `firstDataAt` từ danh sách giao dịch (tách khỏi `Home.tsx` khi làm Q7; tên và vị trí do dev đặt, ví dụ `src/core/reminder.ts`). Nếu logic vẫn nằm trong `Home.tsx` thì TC này chỉ được kiểm gián tiếp qua TC-NSL-044/045 và phải ghi rõ trong báo cáo.
- **Dữ liệu test**: `now = Date.UTC(2026, 11, 16)`.

  | Danh sách `createdAt` | `firstDataAt` mong đợi |
  |---|---|
  | `[now − 10·DAY, undefined]` | `now − 10·DAY` |
  | `[now − 10·DAY, NaN, 'abc', null]` | `now − 10·DAY` |
  | `[now − 10·DAY, 0, Date.UTC(2019,5,1)]` | `now − 10·DAY` |
  | `[now − 10·DAY, now + 300·DAY]` | `now − 10·DAY` |
  | `[now − 3·DAY, now + DAY]` | `now − 3·DAY` |
  | `[now + DAY]` (hợp lệ, ở tương lai ≤ 1 ngày) | `now + DAY` |
  | `[]` | `null` |
  | `[undefined, NaN]` (chỉ có giá trị hỏng) | không phải `NaN`, không ném lỗi; `backupReminder` với kết quả đó trả `null` (mốc chỉ có sau khi sửa theo Q7-2, xem TC-NSL-046) |
- **Các bước**: 1. Gọi hàm với từng dòng (truyền `now` nếu hàm cần).
- **Kết quả mong đợi**: như bảng; không dòng nào trả `NaN`, `0` hay giá trị trước 2020.
- **Tự động hoá**: `vitest`

#### TC-NSL-066 – Khôi phục ở Cài đặt sửa `createdAt` hỏng ngay, không cần mở lại app
- **Liên kết**: Q7-3, Q8-2, BR-NSL-16
- **Loại**: UI-Browser · **Ưu tiên**: P2
- **Tiền điều kiện**: `lastBackupAt = T0 − 30D`, DS-ACC + DS-TX; stub CONFIRM-OK.
- **Dữ liệu test**: `window.__backupJson` = file sao lưu 3 giao dịch (lấy như TC-NSL-034), sửa tay: giao dịch #1 xoá `createdAt`, giao dịch #2 `createdAt = Date.now() + 300·D`, #3 giữ nguyên.
- **Các bước**: 1. Ghi `t1 = Date.now()`; ở "⚙️ Cài đặt" nạp file bằng FILE-INPUT. 2. Khi hiện "Đã khôi phục 3 giao dịch.", ghi `t2 = Date.now()`, **không tải lại**, đọc 3 giao dịch từ IndexedDB. 3. Mở "🏠 Tổng quan".
- **Kết quả mong đợi**: bước 2: `createdAt` của #1, #2 là số hữu hạn trong `[t1, t2]`; #3 giữ nguyên giá trị trong file; `lastBackupAt ≈ now`; `lastBackupTxCount === 3`. Bước 3: không có thẻ 💾; không có lỗi console.
- **Tự động hoá**: `browser`

### 3.6 Q8 (BA mục 9.1) – cảnh báo khi bản xuất có ít giao dịch hơn bản trước

Quy tắc: K = số giao dịch sắp xuất, P = `lastBackupTxCount`. Có P và K < P thì lần bấm đầu chỉ hiện cảnh báo ngay dưới nút xuất (trong thẻ hoặc ở Cài đặt). Với K = 3, P = 50, chữ chính xác là "⚠️ Bản này có 3 giao dịch, ít hơn lần sao lưu trước (50). Nếu lưu đè, bản cũ sẽ mất.", kèm nút "Vẫn sao lưu (3 giao dịch)" và "Huỷ". K = 0 thì chặn xuất. Đặt P bằng `put('settings', [{ key: 'lastBackupTxCount', value: P }])`. Mọi TC trong 3.6 chạy kèm stub **CONFIRM-SPY** (mục 4.4), và kết quả mong đợi luôn gồm `window.__confirmCalls.length === 0` (không dùng `confirm()`). Riêng TC-NSL-067 dùng CONFIRM-OK / CONFIRM-CANCEL cho hộp xác nhận khôi phục (hộp này vẫn là `confirm()`, theo luồng A8).

#### TC-NSL-049 – Chưa có P (lần xuất đầu / người dùng nâng cấp): không cảnh báo, ghi `lastBackupTxCount`
- **Liên kết**: Q8-1, Q8-4, R12, BR-NSL-11
- **Loại**: UI-Browser · **Ưu tiên**: P2
- **Tiền điều kiện**: chưa có `lastBackupTxCount`; (a) chưa có `lastBackupAt` (người dùng mới); (b) `lastBackupAt = T0 − 30D` (người dùng nâng cấp, đã xuất bằng bản cũ).
- **Dữ liệu test**: DS-ACC + DS-TX (3 giao dịch); stub SHARE-OK, CONFIRM-SPY.
- **Các bước**: 1. Ở Cài đặt bấm "⬆️ Xuất file sao lưu" (một lần). 2. Đọc trang, `window.__shared`, settings. 3. Lặp với (b).
- **Kết quả mong đợi**: cả hai: không có dòng "⚠️ Bản này có …" và nút "Vẫn sao lưu"; `window.__shared.length === 1` ngay sau lần bấm đầu; chữ xanh "Đã tạo file sao lưu."; `lastBackupAt ≈ now`; `lastBackupTxCount === 3` (kiểu số); `__confirmCalls.length === 0`.
- **Tự động hoá**: `browser`

#### TC-NSL-050 – K < P: lần bấm đầu chỉ hiện cảnh báo ngay dưới nút; "Huỷ" không xuất gì
- **Liên kết**: Q8-4, Q8-5, Q8-6, Q5-2, R12, BR-NSL-22
- **Loại**: UI-Browser · **Ưu tiên**: P1 (chặn việc ghi đè bản sao lưu tốt duy nhất)
- **Tiền điều kiện**: `lastBackupTxCount = 50`, `lastBackupAt = T0 − 30D`, thẻ đang hiện "Đã 30 ngày chưa sao lưu".
- **Dữ liệu test**: DS-ACC + DS-TX (3 giao dịch); stub SHARE-OK, CONFIRM-SPY.
- **Các bước**: 1. Bấm "⬆️ Xuất file sao lưu" **trong thẻ**. 2. Đọc trang, `window.__shared`, settings. 3. Bấm "Huỷ" trong cảnh báo. 4. Đọc lại. 5. Bấm "⬆️ Xuất file sao lưu" lần nữa, rồi "Huỷ". 6. Lặp bước 1–4 ở "⚙️ Cài đặt" → "ℹ️ Dữ liệu".
- **Kết quả mong đợi**: bước 2: trong `section.backup-reminder`, ngay dưới nút xuất có đúng dòng "⚠️ Bản này có 3 giao dịch, ít hơn lần sao lưu trước (50). Nếu lưu đè, bản cũ sẽ mất." và 2 nút "Vẫn sao lưu (3 giao dịch)", "Huỷ"; `window.__shared.length === 0`; `__confirmCalls.length === 0`; `lastBackupAt` vẫn `T0 − 30D`; `lastBackupTxCount` vẫn 50; thẻ vẫn hiện. Bước 4: dòng cảnh báo và 2 nút biến mất; `__shared.length === 0`; settings không đổi; không có "Đã tạo file sao lưu." hay "✅ Đã sao lưu"; thẻ vẫn "Đã 30 ngày chưa sao lưu". Bước 5: cảnh báo hiện lại (không nhớ lần Huỷ trước), Huỷ xong vẫn không xuất. Bước 6: kết quả như bước 2 và 4, cảnh báo nằm ngay dưới nút xuất ở Cài đặt. Số giao dịch luôn là 3.
- **Tự động hoá**: `browser`

#### TC-NSL-051 – "Vẫn sao lưu": xuất K giao dịch, cập nhật P, thẻ biến mất kèm "✅ Đã sao lưu"
- **Liên kết**: Q8-6, Q8-1, Q5-1, BR-NSL-11, BR-NSL-18
- **Loại**: UI-Browser · **Ưu tiên**: P2
- **Tiền điều kiện**: như TC-NSL-050.
- **Dữ liệu test**: stub SHARE-OK, CONFIRM-SPY.
- **Các bước**: 1. Bấm "⬆️ Xuất file sao lưu" trong thẻ. 2. Bấm "Vẫn sao lưu (3 giao dịch)". 3. Đọc kết quả trong vòng 1 giây. 4. Ở Cài đặt bấm xuất lần nữa (vẫn 3 giao dịch).
- **Kết quả mong đợi**: bước 1: có cảnh báo, `__shared.length === 0`. Bước 3: `__shared.length === 1`, file `money-trail-sao-luu.json` có `data.transactions.length === 3`; `lastBackupAt ≈ now`; `lastBackupTxCount === 3`; thẻ biến mất; có thông báo "✅ Đã sao lưu" (Q5-1). Bước 4: **không** cảnh báo (3 = 3), chia sẻ ngay ở lần bấm đầu, chữ xanh "Đã tạo file sao lưu.". `__confirmCalls.length === 0`.
- **Tự động hoá**: `browser`

#### TC-NSL-052 – Ranh giới ngưỡng K < P
- **Liên kết**: Q8-4, Q8-5
- **Loại**: UI-Browser · **Ưu tiên**: P2
- **Tiền điều kiện**: có đúng K giao dịch (nhân bản giao dịch nhập tay DS-TX #3, đổi `datetime` từng dòng).
- **Dữ liệu test**: stub SHARE-OK, CONFIRM-SPY.

  | P (`lastBackupTxCount`) | K | Mong đợi |
  |---|---|---|
  | 50 | 50 | không cảnh báo, chia sẻ ngay, P → 50 |
  | 50 | 51 | không cảnh báo, chia sẻ ngay, P → 51 |
  | 50 | 49 | cảnh báo "⚠️ Bản này có 49 giao dịch, ít hơn lần sao lưu trước (50). Nếu lưu đè, bản cũ sẽ mất.", nút "Vẫn sao lưu (49 giao dịch)"; chưa chia sẻ, P vẫn 50 |
  | 2 | 1 | cảnh báo "⚠️ Bản này có 1 giao dịch, ít hơn lần sao lưu trước (2). Nếu lưu đè, bản cũ sẽ mất.", nút "Vẫn sao lưu (1 giao dịch)" |
  | không có | 1 | không cảnh báo, chia sẻ ngay, P → 1 |
  | bất kỳ | 0 | chặn, xem TC-NSL-053 |
- **Các bước**: 1. Với mỗi dòng: đặt P (hoặc xoá setting), nạp K giao dịch, tải lại, cài stub, ở Cài đặt bấm "⬆️ Xuất file sao lưu" một lần. 2. Đọc trang, `__shared`, `lastBackupTxCount`.
- **Kết quả mong đợi**: như bảng; `__confirmCalls.length === 0` ở mọi dòng.
- **Tự động hoá**: `browser`

#### TC-NSL-053 – Không có giao dịch: chặn xuất, không ghi đè bản cũ
- **Liên kết**: Q8-3, R12, BR-NSL-05
- **Loại**: UI-Browser · **Ưu tiên**: P1
- **Tiền điều kiện**: không có giao dịch nào (Tổng quan không có thẻ nên xuất ở Cài đặt).
- **Dữ liệu test**: DS-ACC, 0 giao dịch; (a) `lastBackupTxCount = 50`, `lastBackupAt = T0 − 30D`, stub NO-SHARE + SPY-BLOB; (b) không có `lastBackupTxCount`, không có `lastBackupAt`, stub SHARE-OK. Cả hai kèm CONFIRM-SPY.
- **Các bước**: 1. Nạp (a), tải lại, cài stub, ở Cài đặt bấm "⬆️ Xuất file sao lưu". 2. Bấm thêm lần nữa. 3. Nạp (b), lặp 1–2.
- **Kết quả mong đợi**: mỗi lần bấm: hiện đúng 1 dòng "Chưa có giao dịch nào để sao lưu. Không xuất để tránh ghi đè bản sao lưu cũ." (bấm lần hai không nhân đôi); không có cảnh báo "⚠️ Bản này có …" và nút "Vẫn sao lưu"; không có "Đã tải file …" hay "Đã tạo file sao lưu."; `__confirmCalls.length === 0`. (a): `window.__dl.length === 0`, `window.__blobs === 0`, `lastBackupAt` vẫn `T0 − 30D`, `lastBackupTxCount` vẫn 50. (b): `window.__shared.length === 0`, `lastBackupAt` và `lastBackupTxCount` vẫn không có.
- **Tự động hoá**: `browser`

#### TC-NSL-054 – Xuất không thành công sau "Vẫn sao lưu" không cập nhật P
- **Liên kết**: Q8-1, Q8-6, BR-NSL-12, BR-NSL-13, BR-NSL-15
- **Loại**: UI-Browser · **Ưu tiên**: P2
- **Tiền điều kiện**: `lastBackupTxCount = 50`, `lastBackupAt = T0 − 30D`.
- **Dữ liệu test**: DS-TX (3 giao dịch); CONFIRM-SPY; lần lượt SHARE-ABORT, SHARE-ERROR, FILE-FAIL (kèm SHARE-OK), SHARE-NOTALLOWED.
- **Các bước**: 1. Với mỗi stub: ở Cài đặt bấm xuất → "Vẫn sao lưu (3 giao dịch)" → đọc `lastBackupTxCount`, `lastBackupAt`, thông báo. 2. Bấm xuất lần nữa, đọc trang, rồi "Huỷ". 3. Với SHARE-NOTALLOWED: khi nút "📤 File đã sẵn sàng — chạm để lưu" hiện, đổi sang SHARE-OK và chạm nút đó.
- **Kết quả mong đợi**: bước 1, sau mỗi lần thất bại: `lastBackupTxCount` vẫn 50, `lastBackupAt` vẫn `T0 − 30D`; thông báo đúng như hành vi hiện có (AbortError: không có; lỗi khác: "Không chia sẻ được: Lỗi thử"; FILE-FAIL: "Không tạo được file sao lưu: Hết bộ nhớ", có thể hiện ngay ở lần bấm đầu nếu app tạo file trước khi cảnh báo; NotAllowedError: nút 📤). Bước 2: cảnh báo hiện lại. Bước 3: không hỏi lại cảnh báo; `__shared.length === 1` với file 3 giao dịch; `lastBackupTxCount === 3`; `lastBackupAt ≈ now`. `__confirmCalls.length === 0`.
- **Tự động hoá**: `browser`

#### TC-NSL-055 – Đường tải file (Android / máy tính) cũng cảnh báo
- **Liên kết**: Q8-4, Q8-5, Q8-6, Q8-1, BR-NSL-14
- **Loại**: UI-Browser · **Ưu tiên**: P2
- **Tiền điều kiện**: `lastBackupTxCount = 50`, `lastBackupAt = T0 − 30D`, DS-TX 3 giao dịch.
- **Dữ liệu test**: stub NO-SHARE, CONFIRM-SPY.
- **Các bước**: 1. Ở Cài đặt bấm "⬆️ Xuất file sao lưu". 2. Bấm "Huỷ". 3. Bấm xuất lần nữa, rồi "Vẫn sao lưu (3 giao dịch)".
- **Kết quả mong đợi**: bước 1: cảnh báo đúng chữ (K = 3, P = 50), `__dl.length === 0`. Bước 2: cảnh báo ẩn, `__dl.length === 0`, `lastBackupAt` vẫn `T0 − 30D`, `lastBackupTxCount` vẫn 50. Bước 3: `__dl.length === 1`, `__dl[0].name === 'money-trail-sao-luu.json'`; chữ xanh "Đã tải file money-trail-sao-luu.json (3 giao dịch)."; `lastBackupAt ≈ now`; `lastBackupTxCount === 3`. `__confirmCalls.length === 0`.
- **Tự động hoá**: `browser`

#### TC-NSL-056 – Khôi phục đặt `lastBackupTxCount` = số giao dịch trong file
- **Liên kết**: Q8-2, BR-NSL-16, BR-NSL-17, R10
- **Loại**: Integration · **Ưu tiên**: P2 (P sai làm cảnh báo nhầm mãi hoặc bỏ sót cảnh báo)
- **Tiền điều kiện**: DB nguồn có DS-CORE (3 giao dịch) và `lastBackupTxCount = 50`; DB đích có 1 giao dịch và `lastBackupTxCount = 10`.
- **Dữ liệu test**: file A = `createBackup(nguồn)`; file B = file A bỏ dòng `lastBackupTxCount` trong `data.settings` (giả file bản cũ); file C = file A với hai giao dịch cùng `id: 1` (khôi phục lỗi như TC-NSL-015).
- **Các bước**: 1. Kiểm `fileA.data.settings`. 2. Khôi phục A vào DB đích, đọc `lastBackupTxCount`, `lastBackupAt`. 3. Đặt lại DB đích như tiền điều kiện, khôi phục B, đọc. 4. Đặt lại DB đích, `await expect(restoreBackup(dich, C)).rejects.toThrow()`, đọc.
- **Kết quả mong đợi**: bước 1: file có `lastBackupTxCount = 50` (giá trị của lần xuất trước, giống `lastBackupAt` ở TC-NSL-017). Bước 2: `lastBackupTxCount === 3` (không phải 50 từ file, không phải 10 của máy); `lastBackupAt ≈ now`. Bước 3: `lastBackupTxCount === 3`. Bước 4: `lastBackupTxCount` vẫn 10, DB đích vẫn 1 giao dịch.
- **Tự động hoá**: `vitest`

#### TC-NSL-067 – Bắt đầu khôi phục xoá cảnh báo "ít hơn" và file đang chờ chia sẻ: không giao file cũ sau khôi phục
- **Liên kết**: Q8-7, Q8-2, BR-NSL-13, BR-NSL-16, BR-NSL-17, R12
- **Loại**: UI-Browser · **Ưu tiên**: P1 (giao đi file tạo trước khi khôi phục sẽ ghi đè bản sao lưu bằng dữ liệu đã bị thay)
- **Tiền điều kiện**: ở "⚙️ Cài đặt" → "ℹ️ Dữ liệu"; DS-ACC + DS-TX (3 giao dịch); `lastBackupAt = T0 − 30D`.
- **Dữ liệu test**: file R (`json`) = file sao lưu 3 giao dịch (lấy như TC-NSL-034) thêm 2 giao dịch nhập tay (`cash`, Chi 30 000 ₫ "Ăn trưa" và Chi 12 000 ₫ "Gửi xe", `id` mới, `createdAt = T0 − 1D`) → **5 giao dịch**. Biến thể: (a) `lastBackupTxCount = 50` (cảnh báo đang chờ), stub CONFIRM-SPY rồi CONFIRM-OK khi khôi phục; (b) không có `lastBackupTxCount`, stub SHARE-NOTALLOWED (file đang chờ ở nút 📤), CONFIRM-OK; (c) như (a) nhưng khôi phục bị huỷ (CONFIRM-CANCEL).
- **Các bước**:
  1. (a) Cài SHARE-OK; bấm "⬆️ Xuất file sao lưu" → thấy cảnh báo "⚠️ Bản này có 3 giao dịch, ít hơn lần sao lưu trước (50). …" và nút "Vẫn sao lưu (3 giao dịch)". Không bấm gì thêm.
  2. Đặt CONFIRM-OK, nạp file R bằng FILE-INPUT. Chờ "Đã khôi phục 5 giao dịch.".
  3. Kiểm trang, `window.__shared`, settings.
  4. Bấm "⬆️ Xuất file sao lưu", đọc `await window.__shared[0].text()`.
  5. (b) Nạp lại DS-TX 3 giao dịch, xoá `lastBackupTxCount`, tải lại, vào Cài đặt; cài SHARE-NOTALLOWED; bấm xuất → thấy nút "📤 File đã sẵn sàng — chạm để lưu".
  6. Nạp file R (CONFIRM-OK), chờ "Đã khôi phục 5 giao dịch.". Kiểm trang.
  7. Đổi sang SHARE-OK; bấm "⬆️ Xuất file sao lưu"; đọc file được chia sẻ.
  8. (c) Nạp lại như (a), làm bước 1; đặt CONFIRM-CANCEL, nạp file R; nếu còn nút "Vẫn sao lưu (3 giao dịch)" thì bấm nó, nếu không thì bấm "⬆️ Xuất file sao lưu" rồi "Vẫn sao lưu (3 giao dịch)"; đọc file được chia sẻ.
- **Kết quả mong đợi**:
  - Bước 3: không còn dòng "⚠️ Bản này có 3 giao dịch …" và nút "Vẫn sao lưu (3 giao dịch)"; `__shared.length === 0` (không tự giao file); `lastBackupTxCount === 5` (Q8-2); `lastBackupAt ≈ now`.
  - Bước 4: không cảnh báo (K = P = 5); đúng 1 file được chia sẻ, `data.transactions.length === 5` (không phải 3).
  - Bước 6: không còn nút "📤 File đã sẵn sàng — chạm để lưu"; `__shared.length === 0`.
  - Bước 7: đúng 1 file, `data.transactions.length === 5`; `lastBackupTxCount === 5`.
  - Bước 8 (khôi phục bị huỷ): dữ liệu vẫn 3 giao dịch, `lastBackupAt` vẫn `T0 − 30D`; cảnh báo còn hay đã bị xoá đều chấp nhận (BA chưa nói "bắt đầu khôi phục" có tính cả lần huỷ), nhưng file được giao đi phải có `data.transactions.length === 3`, khớp dữ liệu hiện có.
  - Mọi lúc: không có file nào được giao chứa dữ liệu khác với dữ liệu đang có trong IndexedDB tại thời điểm giao.
- **Tự động hoá**: `browser`

### 3.7 Manual-iPhone

Tiền điều kiện chung: iPhone thật, app đã "Thêm vào MH chính", có iCloud Drive. Cách tạo dữ liệu "cũ 8 ngày" không cần công cụ: Cài đặt iPhone → Cài đặt chung → Ngày & Giờ → tắt "Đặt tự động", lùi ngày 8 ngày → mở app, nhập tay 1 khoản chi 25 000 ₫ "Cà phê" → bật lại "Đặt tự động" → mở lại app.

#### TC-NSL-057 – Luồng đầy đủ trên iPhone: "Lưu vào Tệp" → iCloud Drive → Thay thế
- **Liên kết**: BR-NSL-11, 18, 21; AC-NSL-07; R12
- **Loại**: Manual-iPhone · **Ưu tiên**: P1
- **Tiền điều kiện**: thẻ "💾 Bạn chưa sao lưu lần nào (8 ngày)" đang hiện.
- **Dữ liệu test**: dữ liệu nhập tay như trên (không dùng dữ liệu thật).
- **Các bước**: 1. Bấm "⬆️ Xuất file sao lưu" trong thẻ. 2. Bảng Chia sẻ iOS → "Lưu vào Tệp" → iCloud Drive → tạo thư mục "Money Trail QA" → Lưu. 3. Quay lại app. 4. Ở Cài đặt xuất lần nữa, lưu cùng thư mục, chọn **Thay thế**. 5. Mở app Tệp kiểm thư mục.
- **Kết quả mong đợi**: bước 3: thẻ đã biến mất. Bước 5: thư mục có đúng 1 file `money-trail-sao-luu.json` (không có bản "… 2"), ngày sửa = lần xuất thứ hai.
- **Tự động hoá**: `manual`

#### TC-NSL-058 – "Lưu vào Tệp" rồi Huỷ trong trình chọn thư mục
- **Liên kết**: BR-NSL-11, R1, Q2 (mục 9: cần kiểm trên iPhone thật)
- **Loại**: Manual-iPhone · **Ưu tiên**: P1
- **Tiền điều kiện**: thẻ đang hiện.
- **Dữ liệu test**: như TC-NSL-057.
- **Các bước**: 1. Bấm "⬆️ Xuất file sao lưu" trong thẻ. 2. Chọn "Lưu vào Tệp", ở trình chọn thư mục bấm **Huỷ**. 3. Quay lại app.
- **Kết quả mong đợi**: mong muốn: thẻ vẫn hiện (không ghi "đã sao lưu" khi file chưa được lưu). **Ghi lại kết quả thực tế** (thẻ còn hay mất, phiên bản iOS); nếu thẻ mất thì báo là phát hiện R1 cho người dùng quyết định, không chặn phát hành (Q2 đã chấp nhận mọi đích chia sẻ).
- **Tự động hoá**: `manual`

#### TC-NSL-059 – Chọn đích khác trong bảng Chia sẻ (Ghi chú / AirDrop) được tính là đã sao lưu
- **Liên kết**: BR-NSL-11, Q2 (chấp nhận)
- **Loại**: Manual-iPhone · **Ưu tiên**: P3
- **Tiền điều kiện**: thẻ đang hiện.
- **Dữ liệu test**: như TC-NSL-057.
- **Các bước**: 1. Bấm xuất trong thẻ. 2. Chọn "Ghi chú" (hoặc AirDrop tới máy của người kiểm), gửi. 3. Quay lại app.
- **Kết quả mong đợi**: thẻ biến mất (đúng quyết định Q2).
- **Tự động hoá**: `manual`

#### TC-NSL-060 – Safari và app màn hình chính đếm riêng
- **Liên kết**: R9, BR-NSL-03
- **Loại**: Manual-iPhone · **Ưu tiên**: P3
- **Tiền điều kiện**: app MH chính có thẻ hiện; cùng link mở trong Safari có dữ liệu riêng (tạo theo cách lùi ngày ở trên) và cũng có thẻ.
- **Dữ liệu test**: như trên.
- **Các bước**: 1. Xuất thành công trong Safari. 2. Mở app từ màn hình chính.
- **Kết quả mong đợi**: Safari hết thẻ; app MH chính **vẫn** có thẻ (hai kho dữ liệu riêng).
- **Tự động hoá**: `manual`

#### TC-NSL-061 – Xuất khi không có mạng
- **Liên kết**: R15, BR-NSL-11
- **Loại**: Manual-iPhone · **Ưu tiên**: P2
- **Tiền điều kiện**: thẻ đang hiện; bật Chế độ máy bay.
- **Dữ liệu test**: như TC-NSL-057.
- **Các bước**: 1. Mở app (từ cache), bấm xuất trong thẻ → "Lưu vào Tệp" → iCloud Drive → Lưu. 2. Tắt Chế độ máy bay, chờ đồng bộ.
- **Kết quả mong đợi**: bước 1: app mở được, bảng Chia sẻ mở, lưu được, thẻ biến mất. Bước 2: file xuất hiện trên iCloud Drive (kiểm ở máy khác hoặc icloud.com).
- **Tự động hoá**: `manual`

#### TC-NSL-062 – Thấy "✅ Đã sao lưu" sau khi quay lại từ bảng Chia sẻ
- **Liên kết**: Q5-1, R2
- **Loại**: Manual-iPhone · **Ưu tiên**: P2
- **Tiền điều kiện**: thẻ đang hiện.
- **Dữ liệu test**: như TC-NSL-057.
- **Các bước**: 1. Bấm xuất trong thẻ → "Lưu vào Tệp" → Lưu (chọn Thay thế nếu được hỏi). 2. Quan sát Tổng quan ngay khi bảng Chia sẻ đóng. 3. Đếm thời gian tới khi thông báo tự ẩn.
- **Kết quả mong đợi**: thẻ biến mất; khi bảng Chia sẻ đóng và về lại Tổng quan vẫn **nhìn thấy** "✅ Đã sao lưu" đủ lâu để đọc (thông báo không bị chạy hết trong lúc bảng Chia sẻ còn che màn hình); thông báo tự ẩn sau khoảng 4 giây (chấp nhận 3–6 giây khi đếm tay).
- **Tự động hoá**: `manual`

#### TC-NSL-063 – Cảnh báo Q8 trên iPhone: không có hộp thoại hệ thống, "Vẫn sao lưu" mở được bảng Chia sẻ
- **Liên kết**: Q8-5, Q8-6, BR-NSL-13
- **Loại**: Manual-iPhone · **Ưu tiên**: P1 (bảng Chia sẻ phải mở được từ lần chạm "Vẫn sao lưu", nếu không người dùng không sao lưu được)
- **Tiền điều kiện**: đã xuất thành công 1 lần khi có 3 khoản nhập tay (P = 3) vào thư mục "Money Trail QA", sau đó xoá bớt còn 1 khoản.
- **Dữ liệu test**: dữ liệu nhập tay, không dùng dữ liệu thật.
- **Các bước**: 1. Ở Cài đặt bấm "⬆️ Xuất file sao lưu". 2. Đọc cảnh báo. 3. Bấm "Huỷ"; mở app Tệp xem ngày sửa của `money-trail-sao-luu.json`. 4. Quay lại app, bấm xuất, rồi "Vẫn sao lưu (1 giao dịch)". 5. "Lưu vào Tệp" → cùng thư mục → Thay thế. 6. Bấm xuất lần nữa.
- **Kết quả mong đợi**: bước 1–2: không có hộp thoại hệ thống (kiểu `confirm`); ngay dưới nút có "⚠️ Bản này có 1 giao dịch, ít hơn lần sao lưu trước (3). Nếu lưu đè, bản cũ sẽ mất." và 2 nút "Vẫn sao lưu (1 giao dịch)", "Huỷ". Bước 3: cảnh báo ẩn, bảng Chia sẻ không mở, file trong Tệp giữ ngày sửa cũ. Bước 4: bảng Chia sẻ mở **ngay** từ lần chạm "Vẫn sao lưu", không có "Không chia sẻ được: …". Nếu phải qua nút "📤 File đã sẵn sàng — chạm để lưu" thì ghi nhận là lỗi P2 (thêm một chạm, không mất dữ liệu). Bước 5: lưu thành công, Cài đặt hiện "Đã tạo file sao lưu.". Bước 6: không còn cảnh báo (K = P = 1).
- **Tự động hoá**: `manual`

## 4. Dữ liệu test dùng chung

### 4.1 Ghi chú dữ liệu
- Tính năng chỉ đọc `createdAt` của giao dịch và các setting `lastBackupAt`, `backupSnoozeUntil`, `lastBackupTxCount` (Q8). **Không cần chuỗi OCR**: không TC nào cần nhập ảnh. Nếu muốn có dòng từ ảnh thật trong UI-Browser, dùng `tests/fixtures/vcb_ocr_eng.txt` (đã ẩn danh, số TK `0123456789012`, chuỗi số dư khớp, ví dụ 1 372 218 − 40 000 = 1 332 218) qua `importAs` ở `tests/helpers.ts`; không dùng `samples/`.
- Mọi tên người, số tài khoản dưới đây là giả.

### 4.2 Bộ dữ liệu

**DS-ACC** (bảng `accounts`):

| id | name | type | bankId | number | initialBalance | hidden | order |
|---|---|---|---|---|---|---|---|
| `cash` | Tiền mặt (có sẵn) | cash | — | — | 500 000 | — | 0 |
| `acc-test01` | VCB •••9012 | bank | `vcb` | `0123456789012` | 1 000 000 | — | 1 |
| `acc-test02` | Ví ẩn (chỉ TC-NSL-036) | bank | `vcb` | `0987654321098` | 0 | `true` | 2 |

**DS-TX** (bảng `transactions`, `memo: ''` trừ khi ghi khác, `updatedAt = createdAt`):

| # | accountId | source | amount | datetime | categoryId | khác | createdAt |
|---|---|---|---|---|---|---|---|
| 1 | `acc-test01` | bank | −40 000 | `2026-12-15T12:53:41` | `an-uong` | `account: '0123456789012'`, `balance: 1332218`, `dedupeKey: '0123456789012\|2026-12-15T12:53:41\|-40000'`, `memo: 'NGUYEN VAN A chuyen tien'` | theo TC (mặc định `T0 − 8D`) |
| 2 | `acc-test01` | bank | +150 000 | `2026-12-15T12:39:44` | `nhan-tien` | `account: '0123456789012'`, `balance: 1372218`, `dedupeKey: '0123456789012\|2026-12-15T12:39:44\|150000'`, `memo: 'Tien gui xe'` | `T0 − 2D` |
| 3 | `cash` | cash | −25 000 | `2026-12-15T18:22:00` | `cafe` | `note: 'Cà phê'`, `categoryManual: true` | `T0 − 1D` |

Tháng 12/2026: Thu 150 000 ₫, Chi 65 000 ₫, Còn lại 85 000 ₫.

**DS-CORE** (vitest): như DS-TX nhưng `createdAt` tính từ `now` cố định của test và chỉ dùng `cash` + `acc-test01`; nạp bằng `db.transactions.bulkAdd` + `db.accounts.add` như hàm `seed` trong `tests/backup.test.ts`.

**Setting**: `onboardingDone = true` luôn được đặt trong UI-Browser (trừ khi TC kiểm hướng dẫn lần đầu). `lastBackupTxCount` chỉ đặt khi TC ghi rõ; mặc định xoá bằng `delSetting('lastBackupTxCount')`.

### 4.3 Nạp / đọc IndexedDB trong Browser pane

Chạy bằng `javascript_tool` sau khi app đã mở ít nhất một lần, rồi `location.reload()`:

```js
const D = 86_400_000, T0 = Date.now();
const idb = await new Promise((ok, ko) => { const r = indexedDB.open('money-trail'); r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); });
const run = (store, fn) => new Promise((ok, ko) => { const tx = idb.transaction(store, 'readwrite'); const res = fn(tx.objectStore(store)); tx.oncomplete = () => ok(res?.result); tx.onerror = () => ko(tx.error); });
const clear = (s) => run(s, (os) => os.clear());
const put = (s, rows) => run(s, (os) => rows.forEach((r) => os.put(r)));
const delSetting = (k) => run('settings', (os) => os.delete(k));
window.getSetting = (k) => new Promise((ok) => { const r = idb.transaction('settings').objectStore('settings').get(k); r.onsuccess = () => ok(r.result?.value ?? null); });
// ví dụ TC-NSL-020 bước 2:
await clear('transactions');
await put('accounts', [{ id: 'cash', name: 'Tiền mặt', type: 'cash', initialBalance: 500000, order: 0 }, { id: 'acc-test01', name: 'VCB •••9012', type: 'bank', bankId: 'vcb', number: '0123456789012', initialBalance: 1000000, order: 1 }]);
await put('transactions', [ /* DS-TX, createdAt: T0 - 8*D cho dòng 1 */ ]);
await put('settings', [{ key: 'onboardingDone', value: true }]);
await delSetting('lastBackupAt'); await delSetting('backupSnoozeUntil'); await delSetting('lastBackupTxCount');
idb.close();
```

Sau khi tải lại, mở lại `idb` để dùng `getSetting` (không giữ được qua reload). Với Q7: giao dịch "không có `createdAt`" là object không có khoá `createdAt` (không đặt `createdAt: undefined`); `NaN`, `null`, chuỗi, `Infinity` lưu được nguyên trong IndexedDB.

### 4.4 Stub trình duyệt (chạy lại sau mỗi lần tải trang)

| Tên | Mã |
|---|---|
| SHARE-OK | `Object.defineProperty(navigator,'canShare',{value:()=>true,configurable:true}); window.__shared=[]; Object.defineProperty(navigator,'share',{value:async(d)=>{window.__shared.push(d.files[0]);},configurable:true});` |
| SHARE-DEFER | như SHARE-OK nhưng `value:(d)=>new Promise((r)=>{window.__shared.push(d.files[0]); window.__resolveShare=r;})` |
| SHARE-ABORT | `share` = `()=>Promise.reject(new DOMException('Share canceled','AbortError'))` (kèm `canShare` trả `true`) |
| SHARE-NOTALLOWED | `share` = `()=>Promise.reject(new DOMException('not allowed','NotAllowedError'))` |
| SHARE-ERROR | `share` = `()=>Promise.reject(new TypeError('Lỗi thử'))` |
| NO-SHARE | `Object.defineProperty(navigator,'canShare',{value:undefined,configurable:true}); window.__dl=[]; HTMLAnchorElement.prototype.click=function(){window.__dl.push({name:this.download,href:this.href});};` |
| FILE-FAIL | `window.__File=window.File; window.File=class{constructor(){throw new Error('Hết bộ nhớ');}};` (gỡ: `window.File=window.__File`) |
| CONFIRM-OK / CONFIRM-CANCEL | `window.confirm=(m)=>{window.__confirm=m; return true /* hoặc false */;};` (chỉ dùng cho hộp xác nhận khôi phục: TC-034, 035, 037, 043, 066, 067) |
| CONFIRM-SPY | `window.__confirmCalls=[]; window.confirm=(m)=>{window.__confirmCalls.push(m); return false;};` (Q8: cảnh báo không được gọi `confirm`) |
| SPY-BLOB | `window.__blobs=0; const __o=URL.createObjectURL.bind(URL); URL.createObjectURL=(b)=>{window.__blobs++; return __o(b);};` (kiểm "không tạo file" ở đường tải) |
| CLOCK | `const real=Date.now.bind(Date); window.__off=0; Date.now=()=>real()+window.__off;` rồi đặt `window.__off = …`; bấm tab "⚙️ Cài đặt" rồi "🏠 Tổng quan" để Tổng quan render lại với giờ mới |
| FILE-INPUT | `const i=document.querySelector('input[type=file]'); const dt=new DataTransfer(); dt.items.add(new File([json],'money-trail-sao-luu.json',{type:'application/json'})); i.files=dt.files; i.dispatchEvent(new Event('change',{bubbles:true}));` (chạy khi đang ở Cài đặt) |

Lưu ý: stub CLOCK chỉ đổi `Date.now` trong trang; `new Date()` (ví dụ `exportedAt`) vẫn theo giờ thật, không ảnh hưởng các TC trên. Bước sửa `createdAt` lúc mở app (Q7) chạy trước khi cài stub CLOCK, nên luôn dùng giờ thật.

## 5. Tổng hợp

| Loại | Số TC | P1 | P2 | P3 |
|---|---|---|---|---|
| Unit | 14 | 6 | 7 | 1 |
| Integration | 8 | 3 | 5 | 0 |
| UI-Browser | 38 | 16 | 19 | 3 |
| Manual-iPhone | 7 | 3 | 2 | 2 |
| **Tổng** | **67** | **28** | **33** | **6** |

TC cho quyết định mục 9.1: Q5 = 040, 041, 042, 043, 051, 062; Q7 = 044, 045, 046, 047, 048, 064, 065, 066; Q8 = 049–056, 063, 067. Không còn TC nào chờ xác nhận. Phần bảo vệ hành vi không được đổi khi làm 9.1: 042 bước 1–4, 043, các dòng K ≥ P của 052, và 064 (dòng hợp lệ giữ nguyên).
