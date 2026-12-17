# Phân tích nghiệp vụ: Nhắc sao lưu (`nhac-sao-luu`)

Nguồn: `CLAUDE.md`, yêu cầu người dùng đã xác nhận, code `src/core/reminder.ts`, `src/screens/Home.tsx`, `src/screens/BackupControls.tsx`, `src/core/backup.ts`, test `tests/reminder.test.ts`, `tests/backup.test.ts` (19 test đang pass, chạy ngày 2026-12-16).

---

## 1. Tổng quan

**Mục tiêu.** Money Trail không có server: dữ liệu chỉ nằm trong IndexedDB trên máy, và mất hẳn nếu người dùng xoá app khỏi màn hình chính, xoá dữ liệu Safari hoặc đổi máy. Tính năng nhắc người dùng xuất file sao lưu đều đặn, để lúc nào cũng có một bản gần đây trong Tệp / iCloud Drive.

**Người dùng.** Chủ dự án và bạn bè, cùng cài từ một link GitHub Pages; mỗi người có dữ liệu và trạng thái nhắc riêng trên máy mình. Chủ dự án không nhìn thấy dữ liệu của người khác, nên nhắc sai (im lặng mãi hoặc nhắc liên tục) không ai báo lại được.

**Phạm vi.**
- Quyết định khi nào hiện thẻ nhắc ở Trang chủ (`backupReminder`).
- Thẻ nhắc: nội dung, nút "⬆️ Xuất file sao lưu" ngay trong thẻ, nút "Để sau".
- Ghi mốc "đã sao lưu" (`lastBackupAt`) khi xuất thành công (từ thẻ hoặc từ Cài đặt) và khi khôi phục thành công.
- Tên file sao lưu cố định `money-trail-sao-luu.json`.

**Ngoài phạm vi.**
- Định dạng, kiểm tra và chuyển đổi nội dung file sao lưu (`parseBackup`, `migrateBackup`): thuộc tính năng Sao lưu/Khôi phục.
- Thông báo đẩy (push notification), nhắc khi app đang đóng, tự động sao lưu, sao lưu lên cloud: không có (dự án không có server, không gọi API ngoài).
- Cho người dùng chỉnh chu kỳ nhắc: không có (7 ngày và 3 ngày là hằng số).

## 2. Thuật ngữ

| Thuật ngữ | Định nghĩa |
|---|---|
| Giao dịch | Một dòng trong bảng `transactions`, mọi tài khoản (kể cả tài khoản ẩn), mọi danh mục (kể cả kind `transfer`). Gồm dòng từ ảnh (có `dedupeKey`) và dòng nhập tay (không có `dedupeKey`, luôn `categoryManual`). |
| `createdAt` | Thời điểm (ms, theo đồng hồ máy) giao dịch được **ghi vào app**, không phải ngày giao dịch (`datetime`). Nhập ảnh và nhập tay đều đặt `createdAt = now` (`importer.ts:168`, `manual.ts:29`). Khôi phục giữ nguyên `createdAt` từ file. |
| `firstDataAt` | `createdAt` nhỏ nhất trong tất cả giao dịch; `null` khi không có giao dịch nào (`Home.tsx:31`). |
| `lastBackupAt` | Setting (bảng `settings`, key `lastBackupAt`), ms: lần cuối xuất hoặc khôi phục thành công. `null` = chưa bao giờ. |
| `backupSnoozeUntil` | Setting, ms: thẻ nhắc bị ẩn tới thời điểm này do bấm "Để sau". |
| Mốc đếm | Thời điểm bắt đầu đếm số ngày: `lastBackupAt` nếu hợp lệ, ngược lại `firstDataAt`. |
| Số ngày (`days`) | `floor((now − mốc) / 86 400 000)`: số khoảng 24 giờ trọn vẹn, **không** phải số ngày lịch. |
| `never` | `true` khi `lastBackupAt` là `null` (chưa sao lưu lần nào). |
| Đồng hồ sai | Giờ của máy từng bị chỉnh sai (đi nhanh / lùi), làm các mốc lưu trong settings nằm ở tương lai. |
| Sao lưu thành công | Một trong: (a) `navigator.share` resolve; (b) đã kích hoạt tải file ở trình duyệt không chia sẻ được file; (c) `restoreBackup` commit xong. |
| Safari vs app màn hình chính | Trên iPhone hai môi trường có kho dữ liệu riêng: dữ liệu, `lastBackupAt`, `backupSnoozeUntil` không dùng chung. |

## 3. Luồng nghiệp vụ

### 3.1 Luồng chính: nhắc và xuất từ thẻ (iPhone, app màn hình chính)
1. Người dùng mở **Trang chủ**. App đọc tất cả giao dịch, `lastBackupAt`, `backupSnoozeUntil`.
2. App tính `firstDataAt` và gọi `backupReminder({ now: Date.now(), firstDataAt, lastBackupAt, snoozeUntil })`.
3. Nếu kết quả khác `null`, thẻ **💾** hiện ngay dưới thẻ Thu / Chi / Còn lại, trên thông báo "⚠️ … giao dịch cần kiểm tra":
   - tiêu đề "Bạn chưa sao lưu lần nào (N ngày)" (chưa từng sao lưu) hoặc "Đã N ngày chưa sao lưu";
   - đoạn "Dữ liệu chỉ nằm trên điện thoại này. Xuất file và lưu vào iCloud Drive để không mất khi đổi máy hay xoá app.";
   - nút **⬆️ Xuất file sao lưu** (không có nút Nhập, không có dòng hướng dẫn: `exportOnly`);
   - nút chữ **Để sau**.
4. Người dùng bấm **⬆️ Xuất file sao lưu**. App tạo file `money-trail-sao-luu.json` chứa toàn bộ dữ liệu.
5. Trình duyệt hỗ trợ chia sẻ file → mở share sheet iOS. Người dùng chọn "Lưu vào Tệp" → iCloud Drive, cùng thư mục như các lần trước, chọn **Thay thế**.
6. `navigator.share` resolve → app ghi `lastBackupAt = now` → thẻ nhắc biến mất (dữ liệu settings đổi, Trang chủ tính lại).

### 3.2 Luồng thay thế
- **A1. Đóng share sheet** (AbortError): không ghi gì, không báo lỗi, thẻ vẫn hiện.
- **A2. iOS từ chối share vì đọc dữ liệu quá lâu sau lần chạm** (NotAllowedError): hiện nút "📤 File đã sẵn sàng — chạm để lưu". Chạm nút → bước 5–6 của 3.1. Chưa chạm thì chưa ghi `lastBackupAt`.
- **A3. Lỗi chia sẻ khác**: hiện "Không chia sẻ được: <thông báo>" (chữ đỏ), không ghi `lastBackupAt`.
- **A4. Lỗi tạo file** (đọc IndexedDB lỗi): hiện "Không tạo được file sao lưu: <thông báo>", không ghi `lastBackupAt`.
- **A5. Trình duyệt không chia sẻ được file** (Android Chrome / máy tính, hoặc `navigator.canShare` không có): app kích hoạt tải file tên `money-trail-sao-luu.json`, **ghi `lastBackupAt = now` ngay**, hiện "Đã tải file money-trail-sao-luu.json (K giao dịch)." (khi xuất từ Cài đặt; xuất từ thẻ thì thẻ biến mất, xem mục 7).
- **A6. "Để sau"**: ghi `backupSnoozeUntil = now + 3 × 24 giờ`; thẻ biến mất. Sau 3 ngày, nếu vẫn đủ điều kiện nhắc, thẻ hiện lại.
- **A7. Xuất từ Cài đặt** (thẻ "ℹ️ Dữ liệu" → **⬆️ Xuất file sao lưu**): giống 3.1 bước 4–6 và A1–A5; cũng đặt lại số ngày.
- **A8. Khôi phục từ Cài đặt** (**⬇️ Nhập từ file** → chọn file → hộp xác nhận "Khôi phục từ file sao lưu lúc … (K giao dịch)? … sẽ bị THAY THẾ và không thể hoàn tác." → OK): `restoreBackup` thay toàn bộ dữ liệu và, trong cùng transaction, ghi `lastBackupAt = now`, `onboardingDone = true`. Số ngày đặt lại về 0.
- **A9. Khôi phục bị huỷ** (bấm Huỷ ở hộp xác nhận) hoặc **thất bại** (file hỏng, lỗi giữa chừng): không đổi gì, kể cả `lastBackupAt`.
- **A10. Không có giao dịch**: không bao giờ hiện thẻ, dù đã có tài khoản, ngân sách hay đã từng/chưa từng sao lưu.

## 4. Quy tắc nghiệp vụ

| Mã | Quy tắc | Nguồn |
|---|---|---|
| BR-NSL-01 | Thẻ nhắc hiện khi số ngày kể từ mốc đếm **≥ 7** (`BACKUP_REMIND_DAYS = 7`); 6 ngày thì không hiện. | Yêu cầu người dùng; `reminder.ts:2,21`; CLAUDE.md |
| BR-NSL-02 | Số ngày = `floor((now − mốc) / 86 400 000 ms)`, tức khoảng 24 giờ trọn vẹn, không làm tròn lên, không theo ngày lịch hay múi giờ. | `reminder.ts:20` |
| BR-NSL-03 | Mốc đếm = `lastBackupAt` nếu khác `null` và `≤ now`; ngược lại = `firstDataAt`. | Yêu cầu người dùng; `reminder.ts:18-19` |
| BR-NSL-04 | `firstDataAt` = `createdAt` nhỏ nhất trong **mọi** giao dịch (mọi tài khoản, kể cả tài khoản ẩn và danh mục kind `transfer`). | `Home.tsx:31` |
| BR-NSL-05 | Không có giao dịch nào (`firstDataAt = null`) → không bao giờ nhắc, bất kể `lastBackupAt` và `backupSnoozeUntil`. | Yêu cầu người dùng; `reminder.ts:14` |
| BR-NSL-06 | Tiêu đề thẻ: khi `lastBackupAt = null` là "Bạn chưa sao lưu lần nào (N ngày)", ngược lại "Đã N ngày chưa sao lưu"; N = số ngày theo BR-NSL-02. | `reminder.ts:21`; `Home.tsx:83` |
| BR-NSL-07 | Bấm "Để sau" ghi `backupSnoozeUntil = now + 259 200 000 ms` (3 × 24 giờ, `BACKUP_SNOOZE_DAYS = 3`). | Yêu cầu người dùng; `reminder.ts:4`; `Home.tsx:88` |
| BR-NSL-08 | Thẻ bị ẩn khi `now < backupSnoozeUntil` **và** `backupSnoozeUntil − now ≤ 3 × 24 giờ`. Tại `now ≥ backupSnoozeUntil` thẻ hiện lại nếu vẫn thoả BR-NSL-01. | `reminder.ts:16` |
| BR-NSL-09 | `backupSnoozeUntil` cách `now` hơn 3 × 24 giờ (ghi lúc đồng hồ đi nhanh) bị bỏ qua: không ẩn thẻ. | `reminder.ts:15-16`; `tests/reminder.test.ts:38` |
| BR-NSL-10 | `lastBackupAt > now` (ghi lúc đồng hồ đi nhanh) bị bỏ qua: đếm từ `firstDataAt`; `never` vẫn là `false`, nên tiêu đề là "Đã N ngày chưa sao lưu". | `reminder.ts:17-18,21`; `tests/reminder.test.ts:35` |
| BR-NSL-11 | Xuất qua share sheet: `lastBackupAt = now` chỉ được ghi **sau khi** `navigator.share` resolve; kèm thông báo "Đã tạo file sao lưu.". | Yêu cầu người dùng; `BackupControls.tsx:21-24` |
| BR-NSL-12 | Share sheet bị đóng (AbortError) hoặc lỗi khác NotAllowedError: không ghi `lastBackupAt`; AbortError không hiện thông báo, lỗi khác hiện "Không chia sẻ được: …". | `BackupControls.tsx:25-28` |
| BR-NSL-13 | NotAllowedError: hiện nút "📤 File đã sẵn sàng — chạm để lưu"; `lastBackupAt` chỉ được ghi khi lần chạm đó share thành công. | `BackupControls.tsx:27,103-107` |
| BR-NSL-14 | Trình duyệt không chia sẻ được file: tải file qua liên kết `download` và ghi `lastBackupAt = now` ngay sau khi kích hoạt tải (không chờ xác nhận đã lưu); thông báo "Đã tải file money-trail-sao-luu.json (K giao dịch).". | `BackupControls.tsx:45-56` |
| BR-NSL-15 | Tạo file sao lưu lỗi: không ghi `lastBackupAt`, hiện "Không tạo được file sao lưu: …". | `BackupControls.tsx:36-43` |
| BR-NSL-16 | Khôi phục thành công ghi `lastBackupAt = now` và `onboardingDone = true` **trong cùng transaction** với việc thay dữ liệu; giá trị `lastBackupAt` có trong file bị ghi đè. | Yêu cầu người dùng; `backup.ts:114-126`; `tests/backup.test.ts:119` |
| BR-NSL-17 | Khôi phục bị huỷ ở hộp xác nhận hoặc thất bại: `lastBackupAt` (và mọi dữ liệu) giữ nguyên. | CLAUDE.md (transaction); `backup.ts:115`; `BackupControls.tsx:69,73-74` |
| BR-NSL-18 | File sao lưu luôn tên `money-trail-sao-luu.json`, kiểu `application/json`, ở mọi đường xuất (share và tải). | Yêu cầu người dùng; `BackupControls.tsx:6,39,52` |
| BR-NSL-19 | Thẻ nhắc chỉ có nút "⬆️ Xuất file sao lưu" và "Để sau": không có "⬇️ Nhập từ file", không có dòng hướng dẫn lưu vào Tệp. | `Home.tsx:85-91`; `BackupControls.tsx:86,109` |
| BR-NSL-20 | Xuất thành công ở **Cài đặt** cũng đặt lại số ngày (dùng chung `markBackedUp`). | Yêu cầu người dùng; `BackupControls.tsx:9`; `Settings.tsx:110` |
| BR-NSL-21 | Khi `lastBackupAt` hoặc `backupSnoozeUntil` đổi, Trang chủ tính lại ngay mà không cần tải lại trang (thẻ biến mất sau khi xuất / "Để sau"). | `Home.tsx:16-19,32` (`useLiveQuery`) |
| BR-NSL-22 | Xuất / khôi phục / "Để sau" không xoá hay thay đổi giao dịch nào; `backupSnoozeUntil` không bị xoá khi sao lưu thành công. | `BackupControls.tsx`, `Home.tsx:88`, `backup.ts:122-125` |

## 5. Quy tắc dữ liệu

| Dữ liệu | Kiểu / giá trị hợp lệ | Bắt buộc | Ghi chú |
|---|---|---|---|
| `settings.lastBackupAt` | số ms (epoch) hoặc không có | Không | Không có = chưa sao lưu (`getSetting(…, null)`). Giá trị `> now` coi như không hợp lệ cho việc đếm (BR-NSL-10). |
| `settings.backupSnoozeUntil` | số ms hoặc không có | Không | Chỉ có hiệu lực trong khoảng `(now, now + 3 ngày]`. |
| `transactions[].createdAt` | số ms | Có (theo `types.ts`) | Là nguồn duy nhất của `firstDataAt`. `parseBackup` **không** kiểm tra trường này (xem mục 7, rủi ro R7). |
| Tên file | `money-trail-sao-luu.json` | — | Hằng `BACKUP_FILE_NAME`; khác với mã `APP = 'money-trail'` trong nội dung file (không được đổi theo CLAUDE.md). |

Ảnh hưởng:
- **Số dư / tổng thu chi / ngân sách / báo cáo**: không ảnh hưởng. Tính năng chỉ đọc giao dịch để lấy `createdAt` nhỏ nhất.
- **Sao lưu**: hai key trên nằm trong bảng `settings`, nên **có trong file sao lưu**. File xuất chứa `lastBackupAt` của lần **trước** (ghi sau khi tạo file). Khi khôi phục: `backupSnoozeUntil` lấy theo file; `lastBackupAt` bị ghi đè bằng `now`.
- **Nâng cấp cơ sở dữ liệu**: tính năng không đổi schema (settings là key/value), không cần `this.version(n)` mới. Người dùng nâng cấp từ bản chưa có tính năng sẽ không có `lastBackupAt` → đếm từ giao dịch cũ nhất (xem câu hỏi Q6).

## 6. Tiêu chí chấp nhận

Quy ước: `D` = 24 giờ; `T0` = thời điểm hiện tại.

| Mã | Given / When / Then | BR |
|---|---|---|
| AC-NSL-01 | **Given** chưa có giao dịch nào, `lastBackupAt` trống, **When** mở Trang chủ, **Then** không có thẻ 💾. | BR-NSL-05 |
| AC-NSL-02 | **Given** chỉ có tài khoản `cash` và một tài khoản ngân hàng (số TK `0123456789012`) với số dư ban đầu, không có giao dịch, đã cài 30 ngày, **When** mở Trang chủ, **Then** không có thẻ 💾. | BR-NSL-05 |
| AC-NSL-03 | **Given** giao dịch cũ nhất có `createdAt = T0 − 6D`, chưa sao lưu, **When** mở Trang chủ, **Then** không có thẻ. | BR-NSL-01, 03, 04 |
| AC-NSL-04 | **Given** giao dịch cũ nhất có `createdAt = T0 − 8D`, chưa sao lưu, **When** mở Trang chủ, **Then** thẻ hiện "💾 Bạn chưa sao lưu lần nào (8 ngày)". | BR-NSL-01, 03, 06 |
| AC-NSL-05 | **Given** `lastBackupAt = T0 − 7D` (đúng 7 × 24 giờ), giao dịch cũ nhất `T0 − 100D`, **When** mở Trang chủ, **Then** thẻ hiện "💾 Đã 7 ngày chưa sao lưu". | BR-NSL-01, 02, 06 |
| AC-NSL-06 | **Given** `lastBackupAt = T0 − 7D + 1 phút`, **When** mở Trang chủ, **Then** không có thẻ (mới 6 ngày trọn). | BR-NSL-02 |
| AC-NSL-07 | **Given** thẻ đang hiện (iPhone, app màn hình chính), **When** bấm "⬆️ Xuất file sao lưu" và lưu vào Tệp thành công, **Then** `lastBackupAt ≈ T0`, thẻ biến mất không cần tải lại, file lưu có tên `money-trail-sao-luu.json`. | BR-NSL-11, 18, 21 |
| AC-NSL-08 | **Given** thẻ đang hiện, **When** bấm "⬆️ Xuất file sao lưu" rồi đóng share sheet, **Then** `lastBackupAt` không đổi, thẻ vẫn hiện, không có thông báo lỗi. | BR-NSL-12 |
| AC-NSL-09 | **Given** `navigator.share` ném NotAllowedError, **When** bấm xuất, **Then** hiện nút "📤 File đã sẵn sàng — chạm để lưu" và `lastBackupAt` chưa đổi; **When** chạm nút và lưu thành công, **Then** `lastBackupAt ≈ T0`, nút biến mất. | BR-NSL-13 |
| AC-NSL-10 | **Given** trình duyệt không chia sẻ được file (Android Chrome / máy tính), **When** bấm xuất ở Cài đặt, **Then** trình duyệt tải `money-trail-sao-luu.json`, `lastBackupAt ≈ T0`, hiện "Đã tải file money-trail-sao-luu.json (K giao dịch)." với K = số giao dịch. | BR-NSL-14, 18, 20 |
| AC-NSL-11 | **Given** tạo file lỗi, **When** bấm xuất, **Then** hiện "Không tạo được file sao lưu: …", `lastBackupAt` không đổi. | BR-NSL-15 |
| AC-NSL-12 | **Given** thẻ đang hiện, **When** bấm "Để sau", **Then** `backupSnoozeUntil = T0 + 3D` (sai số vài ms), thẻ biến mất ngay. | BR-NSL-07, 21 |
| AC-NSL-13 | **Given** đã bấm "Để sau" lúc `T0`, chưa sao lưu, **When** mở Trang chủ lúc `T0 + 3D − 1 phút`, **Then** không có thẻ; **When** mở lúc `T0 + 3D`, **Then** thẻ hiện lại với số ngày tăng thêm 3. | BR-NSL-08 |
| AC-NSL-14 | **Given** `backupSnoozeUntil = T0 + 300D` (đồng hồ từng đi nhanh), giao dịch cũ nhất `T0 − 30D`, chưa sao lưu, **When** mở Trang chủ, **Then** thẻ hiện "Bạn chưa sao lưu lần nào (30 ngày)". | BR-NSL-09 |
| AC-NSL-15 | **Given** `lastBackupAt = T0 + 300D`, giao dịch cũ nhất `T0 − 30D`, **When** mở Trang chủ, **Then** thẻ hiện "Đã 30 ngày chưa sao lưu". | BR-NSL-10 |
| AC-NSL-16 | **Given** `lastBackupAt = T0 − 30D`, **When** khôi phục thành công một file hợp lệ ở Cài đặt (kể cả file cũ không có `lastBackupAt`), **Then** `lastBackupAt ≈ T0`, `onboardingDone = true`, và Trang chủ không có thẻ. | BR-NSL-16 |
| AC-NSL-17 | **Given** `lastBackupAt = T0 − 30D`, **When** chọn file rồi bấm Huỷ ở hộp xác nhận, hoặc khôi phục lỗi giữa chừng, **Then** `lastBackupAt` vẫn là `T0 − 30D`, dữ liệu không đổi, thẻ vẫn hiện. | BR-NSL-17 |
| AC-NSL-18 | **Given** thẻ đang hiện, **When** xem thẻ, **Then** chỉ có nút "⬆️ Xuất file sao lưu" và "Để sau"; không có "⬇️ Nhập từ file". | BR-NSL-19 |
| AC-NSL-19 | **Given** `lastBackupAt = T0 − 30D`, **When** xuất thành công ở Cài đặt rồi quay về Trang chủ, **Then** không có thẻ. | BR-NSL-20 |
| AC-NSL-20 | **Given** giao dịch cũ nhất thuộc một tài khoản ẩn hoặc danh mục kind `transfer` (vd. Vay nợ với `person = NGUYEN VAN A`), `createdAt = T0 − 10D`, chưa sao lưu, **When** mở Trang chủ, **Then** thẻ hiện "Bạn chưa sao lưu lần nào (10 ngày)". | BR-NSL-04 |
| AC-NSL-21 | **Given** bất kỳ, **When** xuất, khôi phục hoặc bấm "Để sau", **Then** số dư, tổng Thu/Chi/Còn lại và ngân sách không đổi (trừ khôi phục, vốn thay toàn bộ dữ liệu theo file). | BR-NSL-22 |

## 7. Trường hợp biên & rủi ro

| # | Tình huống | Hành vi hiện tại | Mức rủi ro |
|---|---|---|---|
| R1 | **Đánh dấu "đã sao lưu" khi file thật ra chưa được lưu** (mất dữ liệu): đường tải file (Android/máy tính) ghi `lastBackupAt` ngay khi kích hoạt tải, kể cả khi người dùng huỷ hộp thoại "Lưu thành" hoặc tải lỗi. Trên iOS, `navigator.share` resolve khi người dùng chọn **bất kỳ** đích nào (Tin nhắn, AirDrop, Ghi chú…), không chắc file vào Tệp; hành vi khi chọn "Lưu vào Tệp" rồi bấm Huỷ trong trình chọn thư mục cần kiểm trên iPhone thật. | Thẻ im lặng thêm 7 ngày trong khi không có bản sao lưu mới. | Cao (Q1, Q2) |
| R2 | **Thông báo thành công không được thấy**: xuất từ thẻ thành công → `lastBackupAt` đổi → thẻ (chứa `BackupControls`) bị gỡ ngay, nên "Đã tạo file sao lưu." / "Đã tải file …" không hiện. | Người dùng không có xác nhận trên màn hình. | Thấp–TB (Q5) |
| R3 | **Người dùng nâng cấp từ bản cũ** (đã có dữ liệu, không có `lastBackupAt`, có thể đã xuất file trước khi có tính năng): thấy ngay "Bạn chưa sao lưu lần nào (N ngày)" với N có thể rất lớn. | Câu "chưa sao lưu lần nào" có thể sai sự thật. | TB (Q6) |
| R4 | **`createdAt` ≠ ngày giao dịch**: nhập ảnh chụp các giao dịch từ 2 tháng trước → `firstDataAt` = lúc nhập, không phải 2 tháng trước. | Đếm từ lúc nhập vào app. | Thấp (Q3) |
| R5 | **Đồng hồ máy lùi lại** sau khi sao lưu (vd. vừa sao lưu khi giờ sai, sau đó máy tự chỉnh về đúng): `lastBackupAt > now` → đếm từ `firstDataAt` → có thể nhắc ngay sau khi vừa sao lưu. Ngược lại, đồng hồ lùi đủ xa làm `firstDataAt > now` → số ngày âm → không nhắc. | Chấp nhận theo test hiện có; cần test tay đồng hồ lùi. | Thấp |
| R6 | **Snooze > 3 ngày** bị bỏ qua; nhưng snooze ghi lúc đồng hồ đi nhanh ít hơn 3 ngày vẫn có hiệu lực (ẩn tối đa 3 ngày thêm). | Đúng thiết kế. | Thấp |
| R7 | **Giao dịch thiếu `createdAt`** (file sao lưu sửa tay hoặc từ phiên bản cũ nếu từng có giao dịch không có trường này): `Math.min(…, undefined)` = `NaN` → `firstDataAt = NaN` (không phải `null`) → `days = NaN` → `NaN >= 7` là `false` → **không bao giờ nhắc** khi chưa sao lưu, và nếu `lastBackupAt` hợp lệ thì vẫn đếm đúng. `parseBackup` không kiểm tra `createdAt`. | Im lặng mãi mãi với người dùng chưa từng sao lưu. | TB (Q7) |
| R8 | **App mở liên tục** qua mốc 7 ngày (iPhone giữ app trong bộ nhớ): thẻ chỉ xuất hiện khi Trang chủ render lại (đổi tab, đổi dữ liệu, mở lại app). | Có thể trễ; không mất dữ liệu. | Thấp |
| R9 | **Safari vs app màn hình chính** trên iPhone: hai kho IndexedDB riêng. Sao lưu ở Safari không đặt lại số ngày của app màn hình chính và ngược lại. | Đúng về kỹ thuật; dễ gây hiểu nhầm khi kiểm thử. | Thấp |
| R10 | **Khôi phục file từ máy khác**: `backupSnoozeUntil` trong file được khôi phục; nếu nó ở tương lai ≤ 3 ngày so với giờ máy mới thì thẻ bị ẩn tới lúc đó. Không ảnh hưởng thực tế vì khôi phục cũng đặt `lastBackupAt = now`. | Không đáng kể. | Thấp |
| R11 | **Khôi phục được tính là sao lưu** (theo yêu cầu): sau khi khôi phục một file cũ 6 tháng, app coi như vừa sao lưu, dù dữ liệu trên máy giống hệt file — hợp lý vì file đó vẫn đang tồn tại. Nhưng nếu người dùng nhập thêm giao dịch ngay sau khi khôi phục, phải 7 ngày sau mới được nhắc. | Đúng yêu cầu. | Thấp |
| R12 | **Tên file cố định**: iOS Tệp hỏi Thay thế/Giữ cả hai; Android/máy tính thường tự đổi thành `money-trail-sao-luu (1).json`. Chọn "Thay thế" đè lên bản tốt duy nhất bằng bản mới: nếu bản mới hỏng/rỗng (vd. vừa xoá nhầm dữ liệu rồi xuất) thì mất bản cũ. Không có test kiểm tra `BACKUP_FILE_NAME`. | Đúng yêu cầu, nhưng là rủi ro mất dữ liệu cần người dùng biết. | TB (Q8) |
| R13 | **Xoá hết giao dịch** (xoá từng dòng): thẻ biến mất (không có dữ liệu). Thêm lại giao dịch mới thì `firstDataAt` = giao dịch mới; nếu `lastBackupAt` cũ hơn 7 ngày thì thẻ hiện ngay. | Đúng quy tắc. | Thấp |
| R14 | **Đếm hai lần / giấu chi tiêu / OCR đọc sai / nhiều tài khoản**: tính năng không đọc số tiền hay danh mục, chỉ `createdAt`; nhiều tài khoản chỉ ảnh hưởng qua BR-NSL-04 (lấy min của tất cả). | Không áp dụng. | — |
| R15 | **Offline**: toàn bộ chạy trên máy; share sheet "Lưu vào Tệp → iCloud Drive" khi offline vẫn lưu cục bộ và đồng bộ sau. | Không cần mạng. | — |

Độ phủ test hiện có: `tests/reminder.test.ts` phủ BR-NSL-01, 03 (một phần), 05, 06 (`never`), 08 (một phần), 09, 10. `tests/backup.test.ts:119` phủ BR-NSL-16. **Chưa có test** cho: ranh giới đúng 7 × 24 giờ trừ 1 ms, ranh giới hết snooze đúng tại `snoozeUntil`, BR-NSL-04 (tính `firstDataAt` ở `Home.tsx`), BR-NSL-11 đến 15 (luồng xuất / `markBackedUp`), BR-NSL-17, BR-NSL-18 (tên file), BR-NSL-19, 21 (giao diện thẻ), R7.

## 8. Câu hỏi mở / điểm chưa rõ

- **Q1.** Trên Android/máy tính (không chia sẻ được file), app ghi "đã sao lưu" ngay khi bấm tải, kể cả khi người dùng huỷ hộp thoại lưu hoặc tải lỗi, và thẻ nhắc im lặng 7 ngày. Có chấp nhận như vậy không, hay chỉ nên tính là đã sao lưu khi có xác nhận nào đó?
- **Q2.** Trên iPhone, chọn bất kỳ đích nào trong share sheet (Tin nhắn, AirDrop, Ghi chú…, không chỉ "Lưu vào Tệp") đều được tính là đã sao lưu. Có chấp nhận không? (Cần kiểm trên iPhone thật xem chọn "Lưu vào Tệp" rồi Huỷ trong trình chọn thư mục thì `navigator.share` resolve hay reject.)
- **Q3.** "Tính từ giao dịch cũ nhất" được code hiểu là thời điểm giao dịch **được nhập vào app** (`createdAt`), không phải ngày giao dịch (`datetime`). Đúng ý bạn không?
- **Q4.** "Không có dữ liệu" được code hiểu là **không có giao dịch**. Người đã tạo tài khoản (kèm số dư hiện tại), ngân sách, danh mục nhưng chưa có giao dịch nào sẽ không bao giờ được nhắc. Đúng ý bạn không?
- **Q5.** Khi xuất ngay từ thẻ nhắc thành công, thẻ biến mất ngay nên người dùng không thấy thông báo "Đã tạo file sao lưu.". Có cần giữ một xác nhận (vd. thông báo ngắn) không?
- **Q6.** Người dùng (bạn bè) đã có dữ liệu từ trước khi có tính năng này sẽ thấy ngay "Bạn chưa sao lưu lần nào (N ngày)", kể cả khi họ đã từng xuất file bằng bản cũ. Có chấp nhận câu chữ này không?
- **Q7.** Nếu có giao dịch thiếu `createdAt` (vd. từ file sao lưu bị sửa hoặc phiên bản rất cũ, nếu từng có), thẻ nhắc sẽ không bao giờ hiện với người chưa sao lưu. Có cần xử lý trường hợp này không, và các phiên bản cũ có từng tạo giao dịch thiếu `createdAt` không?
- **Q8.** Tên file cố định + chọn "Thay thế" nghĩa là chỉ giữ một bản: nếu xuất sau khi lỡ xoá/làm hỏng dữ liệu thì bản tốt cũ bị đè. Bạn chấp nhận rủi ro này (đổi lại không bị đầy file), hay muốn cảnh báo khi bản xuất có ít giao dịch hơn hẳn bản trước?
- **Q9.** Số ngày tính theo khoảng 24 giờ trọn, không theo ngày lịch: sao lưu lúc 23:00 thứ Hai thì 22:00 thứ Hai tuần sau vẫn là 6 ngày (chưa nhắc). Đúng ý bạn không?

---

## 9. Quyết định của người dùng cho câu hỏi mở (2026-12-16)

| Câu | Quyết định | Ảnh hưởng |
|---|---|---|
| Q1 | **Chấp nhận**: bấm tải file (Android/máy tính) là tính đã sao lưu; trình duyệt không cho biết người dùng có lưu thật không. | Giữ hành vi hiện tại. |
| Q2 | **Chấp nhận**: chọn bất kỳ đích nào trong bảng Chia sẻ đều tính là đã sao lưu. Cần kiểm trên iPhone thật trường hợp mở "Lưu vào Tệp" rồi bấm Huỷ. | Giữ; thêm 1 test thủ công trên iPhone. |
| Q3 | **Giữ**: "giao dịch cũ nhất" tính theo thời điểm nhập vào app (`createdAt`). | Giữ. |
| Q4 | **Giữ**: chỉ nhắc khi đã có ít nhất một giao dịch. | Giữ. |
| Q5 | **Thêm thông báo ngắn "Đã sao lưu"** khi xuất thành công từ thẻ nhắc (thẻ biến mất nhưng người dùng vẫn thấy xác nhận). | **Yêu cầu mới** – chưa có trong code. |
| Q6 | **Chấp nhận** câu "Bạn chưa sao lưu lần nào (N ngày)" cho người dùng cũ. | Giữ. |
| Q7 | **Vá**: giao dịch thiếu/sai `createdAt` được coi như vừa nhập (không làm thẻ nhắc im lặng mãi). | **Yêu cầu mới** – chưa có trong code. |
| Q8 | **Cảnh báo** trước khi xuất nếu bản sắp xuất có ít giao dịch hơn hẳn bản xuất trước (vì tên file cố định, bản cũ sẽ bị ghi đè). Ngưỡng cụ thể: chưa chốt – đề xuất "ít hơn bản trước" về số giao dịch, cần ghi lại số giao dịch của lần xuất trước. | **Yêu cầu mới** – chưa có trong code; ngưỡng cần xác nhận khi làm. |
| Q9 | **Giữ**: đếm theo khoảng 24 giờ trọn. | Giữ. |

Các mục Q5, Q7, Q8 là thay đổi code nhỏ, sẽ làm sau báo cáo kiểm thử: test case cho chúng được thiết kế theo hành vi mong muốn và dự kiến **thất bại** cho tới khi code được sửa.

### 9.1 Chi tiết đã chốt cho Q5, Q7, Q8 (2026-12-16, người dùng chọn "theo đề xuất")

**Q7 – `createdAt` hỏng.** `createdAt` bị coi là hỏng khi: không phải số hữu hạn (thiếu, `null`, `NaN`, chuỗi), nhỏ hơn 01/01/2020, hoặc lớn hơn hiện tại quá 1 ngày (ở tương lai – trả lời câu TC-NSL-048: **có**, tương lai là hỏng). Giao dịch hỏng được **sửa và lưu lại** `createdAt = thời điểm app phát hiện` (khi mở app và ngay sau khi khôi phục file), nên sau 7 ngày thẻ nhắc vẫn hiện. Khi tính "giao dịch cũ nhất", app bỏ qua giá trị hỏng.

**Q8 – xuất ít giao dịch hơn.**
- App lưu `lastBackupTxCount` = số giao dịch của lần xuất **thành công** gần nhất (cùng lúc với `lastBackupAt`). Khôi phục file thì đặt `lastBackupTxCount` = số giao dịch trong file (trả lời TC-NSL-056).
- Xuất **0 giao dịch**: **chặn hẳn**, không tạo file, không cập nhật gì, hiện: "Chưa có giao dịch nào để sao lưu. Không xuất để tránh ghi đè bản sao lưu cũ."
- Ngưỡng: cảnh báo khi số giao dịch sắp xuất **K < P** (P = `lastBackupTxCount`). Không có P (chưa từng xuất) thì không cảnh báo.
- Hình thức: **không dùng `confirm()`** (có thể làm iPhone từ chối mở bảng Chia sẻ). Lần bấm đầu chỉ hiện cảnh báo ngay dưới nút: "⚠️ Bản này có K giao dịch, ít hơn lần sao lưu trước (P). Nếu lưu đè, bản cũ sẽ mất." kèm nút **"Vẫn sao lưu (K giao dịch)"** và **"Huỷ"**. Bấm "Vẫn sao lưu" (lần bấm thứ hai, là một thao tác mới của người dùng) mới xuất.

**Q5 – xác nhận.** Xuất thành công từ thẻ nhắc ở Tổng quan: thẻ biến mất và Tổng quan hiện thông báo **"✅ Đã sao lưu"** trong khoảng 4 giây. Ở Cài đặt giữ thông báo hiện có.
