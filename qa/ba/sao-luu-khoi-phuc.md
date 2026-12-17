# Phân tích nghiệp vụ: Sao lưu, khôi phục và nâng cấp cơ sở dữ liệu (`sao-luu-khoi-phuc`)

Nguồn: `CLAUDE.md`; code `src/core/backup.ts`, `src/core/db.ts`, `src/core/accounts.ts`, `src/screens/BackupControls.tsx`, `src/ui/update.ts`, `src/App.tsx`, `vite.config.ts`; test `tests/backup.test.ts`, `backupSafety.test.ts`, `accounts.test.ts`, `accounts2a.test.ts`, `sharedLoans.test.ts`, `recurring.test.ts`, `regressions.test.ts` (123 test pass, 2026-12-17). Nhắc sao lưu, chặn xuất rỗng / ít hơn lần trước, chữ ký nội dung: xem [`nhac-sao-luu.md`](nhac-sao-luu.md) (BR-NSL-…), không lặp lại ở đây.

## 1. Tổng quan
**Mục tiêu.** Dữ liệu chỉ nằm trong IndexedDB trên máy; file JSON là cách duy nhất để giữ dữ liệu khi đổi máy, xoá app, hoặc chuyển giữa Safari và app màn hình chính. Mỗi lần push lên `main` cập nhật app cho mọi người, nên nâng cấp schema và đọc file cũ phải không bao giờ làm mất/đổi dữ liệu.
**Người dùng.** Chủ dự án và bạn bè, mỗi người một máy, có thể đang ở các phiên bản app khác nhau.
**Phạm vi.** Xuất file (nội dung), nhập file (kiểm tra, chuyển đổi file cũ, thay thế toàn bộ), nâng cấp DB v1→v6, cập nhật app qua service worker, chạy offline, tách dữ liệu Safari / màn hình chính.
**Ngoài phạm vi.** Thời điểm nhắc, chặn xuất rỗng/ít hơn, tên file (xem `nhac-sao-luu.md`); gộp (merge) file với dữ liệu hiện có (không có: nhập luôn thay thế); sao lưu tự động / lên cloud (không có server).

## 2. Thuật ngữ
| Thuật ngữ | Định nghĩa |
|---|---|
| File sao lưu | JSON `{ app: 'money-trail', format: 1, dbVersion, exportedAt, data }`, `data` gồm 9 bảng trong `TABLES`: `transactions, categories, rules, budgets, settings, images, accounts, recurring, recurringMarks`. |
| `dbVersion` | Version schema Dexie lúc xuất (`db.verno`, hiện là 6). File cũ = `dbVersion` < 6. |
| Khôi phục | Xoá sạch 9 bảng rồi ghi lại từ file, trong **một** transaction. Không gộp. |
| Chuyển đổi file cũ | `migrateBackup`: đưa file `dbVersion` < 6 lên v6, mô phỏng các bước `upgrade` trong `db.ts` (khôi phục ghi thẳng nên các bước Dexie không chạy). |
| Nâng cấp DB | Dexie chạy `upgrade` của mọi version mới hơn khi app mới mở DB cũ trên máy. |
| Giao dịch từ ảnh / nhập tay | Có / không có `dedupeKey`; cả hai đều nằm trong `transactions` và đều được sao lưu như nhau. |
| `images` | Chỉ lưu hash ảnh đã nhập (`hash, importedAt, found`), không lưu ảnh. |
| Safari vs MH chính | Trên iPhone là hai kho dữ liệu riêng; chỉ chuyển qua lại được bằng file sao lưu. |

## 3. Luồng nghiệp vụ
**A. Xuất** (Cài đặt → thẻ "ℹ️ Dữ liệu" → "⬆️ Xuất file sao lưu", hoặc nút trong thẻ nhắc): 1) Đọc 9 bảng trong một transaction chỉ đọc. 2) Kiểm tra rỗng/ít hơn (BR-NSL). 3) iPhone: bảng chia sẻ → "Lưu vào Tệp"; máy khác: tải file. 4) Ghi `lastBackupAt`, `lastBackupTxCount`.
**B. Khôi phục** (Cài đặt → "⬇️ Nhập từ file"): 1) Chọn file `.json`. 2) `parseBackup`: đọc JSON → kiểm tra → chuyển đổi file cũ; lỗi → thông báo đỏ, dừng, không ghi gì. 3) Hộp `confirm` hiện giờ xuất, số giao dịch trong file và hiện có. 4) Huỷ → dừng. 5) Đồng ý → thay thế toàn bộ → "Đã khôi phục N giao dịch."
- B-alt: file từ app mới hơn → báo "cập nhật app trước", không ghi gì. Lỗi giữa chừng khi ghi → rollback, hiện thông báo lỗi.
**C. Nâng cấp app**: 1) Service worker tải bản mới ở nền. 2) Banner "✨ Có bản cập nhật mới — chạm để tải lại" (ẩn khi đang mở sheet/sửa giao dịch). 3) Chạm → kích hoạt + tải lại. 4) Nếu bản mới có version DB lớn hơn: Dexie chạy `upgrade` lần lượt từng version.
**D. Lần đầu**: DB mới → thêm danh mục mặc định, luật mặc định, ví `cash` (`populate`); gọi `navigator.storage.persist()`.

## 4. Quy tắc nghiệp vụ
| Mã | Quy tắc | Nguồn |
|---|---|---|
| BR-BAK-01 | Tên DB `money-trail`, mã `APP = 'money-trail'` và `BASE_PATH=/money-trail/` không bao giờ đổi. | CLAUDE.md; `backup.ts:7`; `db.ts:17` |
| BR-BAK-02 | File xuất chứa đủ 9 bảng `TABLES` (kể cả `settings`, tài khoản ẩn, danh mục ẩn), `format = 1`, `dbVersion = db.verno`, `exportedAt` ISO; đọc trong một transaction `r` (ảnh chụp nhất quán). Bảng mới phải thêm vào `TABLES`. | `backup.ts:29-49`; CLAUDE.md |
| BR-BAK-03 | Không phải JSON → "File không phải file sao lưu hợp lệ (không đọc được JSON)."; `app` ≠ `money-trail` hoặc `format` không phải số → "Đây không phải file sao lưu của app Money Trail." | `backup.ts:54-59` |
| BR-BAK-04 | `format` > 1, hoặc `dbVersion` > version DB đang chạy, hoặc `dbVersion` thiếu/không so sánh được → "File sao lưu được tạo từ phiên bản app mới hơn. Hãy cập nhật app trước." | `backup.ts:60-61` |
| BR-BAK-05 | Mỗi bảng trong `TABLES` phải là mảng, trừ: `accounts` được thiếu khi `dbVersion` < 4; `recurring`, `recurringMarks` được thiếu khi `dbVersion` < 6. Thiếu → "File sao lưu bị thiếu dữ liệu (<bảng>)." | `backup.ts:62-68` |
| BR-BAK-06 | Mọi giao dịch phải có `amount` kiểu số, `datetime` kiểu chuỗi, `source` ∈ {`bank`, `cash`}; sai một dòng → từ chối cả file ("…giao dịch bị hỏng."). | `backup.ts:69-75` |
| BR-BAK-07 | `dbVersion` ≥ 4: `accounts` phải có id `cash` và mọi `transaction.accountId` phải trỏ tới một id trong `accounts`; sai → "File sao lưu bị hỏng (thiếu tài khoản)." | CLAUDE.md; `backup.ts:76-80` |
| BR-BAK-08 | `dbVersion` ≥ 6: mỗi khoản cố định có `id` chuỗi, `accountId`/`categoryId` tồn tại trong file, `day` nguyên 1–31, `amount` nguyên > 0, `startMonth` dạng `YYYY-MM`, `interval` thiếu hoặc nguyên 1–12; mỗi `recurringMarks` có `key` chuỗi. Sai → "…(khoản cố định)." | `backup.ts:81-94` |
| BR-BAK-09 | Chuyển đổi file cũ chỉ **thêm nếu thiếu**: < 2 thêm danh mục mặc định thiếu (theo `id`) và luật mặc định thiếu (theo `pattern`); < 3 thêm danh mục; < 4 thêm danh mục + dựng `accounts` từ giao dịch (`cash` với `initialBalance = settings.cashInitial` hoặc 0; mỗi số TK một `vcb-<số>`, tên `VCB •••<4 số cuối>`); < 5 tài khoản `bank` thiếu `bankId` → `vcb`; < 6 thêm `recurring`, `recurringMarks` rỗng. Không đổi tên/ẩn/`kind` danh mục đã có. | `backup.ts:102-138`; CLAUDE.md |
| BR-BAK-10 | Mọi kiểm tra (BR-03…09) xong **trước** hộp xác nhận; file lỗi không thay đổi gì trong DB. | `BackupControls.tsx:117-124` |
| BR-BAK-11 | Hộp xác nhận ghi: thời điểm xuất (`vi-VN`), số giao dịch trong file, số giao dịch hiện có, và "sẽ bị THAY THẾ và không thể hoàn tác"; bấm Huỷ → DB không đổi. | `BackupControls.tsx:120-124` |
| BR-BAK-12 | Khôi phục xoá rồi ghi lại cả 9 bảng trong **một** transaction `rw`; lỗi bất kỳ (vd. trùng `id`, trùng `pattern` luật) → rollback, dữ liệu cũ còn nguyên. Giữ nguyên `id` giao dịch từ file. Không gộp với dữ liệu cũ. | CLAUDE.md; `backup.ts:141-158` |
| BR-BAK-13 | Sau khôi phục, trong cùng transaction: `onboardingDone = true`, `lastBackupAt = now`, `lastBackupTxCount` = số giao dịch trong file; `createdAt` không hợp lệ đặt thành `now`. | `backup.ts:149-156` |
| BR-BAK-14 | Chọn file để khôi phục huỷ mọi file xuất đang chờ (nút "File đã sẵn sàng", cảnh báo "Vẫn sao lưu"), để không giao file chứa dữ liệu trước khôi phục. | `BackupControls.tsx:113-115` |
| BR-BAK-15 | Đổi schema = thêm `this.version(n)` mới kèm `upgrade`, không sửa version cũ; kèm bước `migrateBackup` tương ứng và test nâng cấp DB + khôi phục file version trước. | CLAUDE.md |
| BR-BAK-16 | Nâng cấp DB: v2/v3/v4 chỉ `add` danh mục mặc định thiếu (không `bulkPut` đè); v2 thêm luật mặc định thiếu theo `pattern`; v4 gắn `accountId` cho **mọi** giao dịch; v5 gán `bankId = 'vcb'` cho tài khoản `bank` thiếu `bankId`; v6 chỉ thêm 2 bảng mới, không đổi dữ liệu cũ. | `db.ts:28-68` |
| BR-BAK-17 | Cập nhật app chỉ áp dụng khi người dùng chạm banner (`registerType: 'prompt'`), không tự tải lại; banner không hiện khi đang mở sheet hoặc đang sửa giao dịch. | `vite.config.ts:11`; `App.tsx:97-101`; `update.ts` |
| BR-BAK-18 | Mọi tài nguyên `js, css, html, png, svg, wasm, gz` ≤ 8 MB/file được precache; điều hướng offline trả `index.html`; không tải từ CDN. Hiện file OCR lớn nhất ~3,9 MB. | CLAUDE.md; `vite.config.ts:30-35` |

## 5. Quy tắc dữ liệu
- **Bắt buộc trong file**: `app`, `format` (số), `dbVersion`, `data.<bảng>` (BR-BAK-05). `exportedAt` không được kiểm tra (chỉ để hiển thị).
- **Không được kiểm tra hiện nay**: `categoryId` của giao dịch có tồn tại không; định dạng `datetime`; `amount` nguyên; trường của `accounts`/`categories`/`rules`/`budgets`/`settings`/`images`; `person` với Vay nợ (xem Câu hỏi 2).
- **Số dư / tổng thu chi / ngân sách**: khôi phục đúng file → giống hệt lúc xuất (test round-trip). File v<4: số dư ví tiền mặt lấy từ `cashInitial`; tài khoản VCB dựng lại có `initialBalance = 0`.
- **Chống trùng sau khôi phục**: `dedupeKey` và hash `images` được giữ, nên nhập lại ảnh cũ không đếm hai lần.
- **`settings` trong file** ghi đè cài đặt hiện có (kể cả `backupSnoozeUntil`), rồi BR-BAK-13 ghi đè 3 khoá.

## 6. Tiêu chí chấp nhận
| Mã | Given / When / Then | BR |
|---|---|---|
| AC-BAK-01 | **Given** DB có giao dịch ở 2 tài khoản (1 ẩn), danh mục ẩn, khoản cố định, **When** xuất rồi khôi phục vào DB trống, **Then** 9 bảng giống hệt từng dòng (trừ 3 khoá settings của BR-13). | 02, 12 |
| AC-BAK-02 | **Given** file `photo.jpg` đổi tên `.json` / file JSON có `app: "other"`, **When** nhập, **Then** hiện đúng thông báo BR-03, số giao dịch hiện có không đổi, không có hộp xác nhận. | 03, 10 |
| AC-BAK-03 | **Given** app đang ở v6, file `dbVersion: 7` hoặc `format: 2`, **When** nhập, **Then** "…phiên bản app mới hơn. Hãy cập nhật app trước.", DB không đổi. | 04 |
| AC-BAK-04 | **Given** file v6 có 1 giao dịch `accountId: "acc-khong-ton-tai"` / thiếu `cash`, **When** nhập, **Then** "File sao lưu bị hỏng (thiếu tài khoản).", DB không đổi. | 07, 10 |
| AC-BAK-05 | **Given** file v6 có khoản cố định `day: 32` / `amount: -100000` / `interval: 13`, **When** nhập, **Then** "…(khoản cố định).", DB không đổi. | 08 |
| AC-BAK-06 | **Given** file v1 có danh mục mặc định đã đổi tên và thiếu danh mục mới, **When** khôi phục, **Then** tên đã đổi giữ nguyên, danh mục thiếu được thêm, có `cash`, bảng khoản cố định rỗng. | 09 |
| AC-BAK-07 | **Given** file v3 có giao dịch số TK `0123456789012` và tiền mặt, `cashInitial = 500000`, **When** khôi phục, **Then** có `cash` (500.000) và `vcb-0123456789012` (`bankId: vcb`), mọi giao dịch có `accountId` đúng. | 09, 16 |
| AC-BAK-08 | **Given** hộp xác nhận hiện "(120 giao dịch)… hiện tại (300 giao dịch)", **When** bấm Huỷ, **Then** vẫn 300 giao dịch, `lastBackupAt` không đổi. | 11 |
| AC-BAK-09 | **Given** file có 2 giao dịch trùng `id`, **When** đồng ý khôi phục, **Then** hiện lỗi, dữ liệu cũ còn nguyên mọi bảng. | 12 |
| AC-BAK-10 | **Given** file cũ không có `onboardingDone`, có `createdAt` hỏng, **When** khôi phục, **Then** không hiện hướng dẫn lần đầu, không hiện thẻ nhắc, `createdAt` = lúc khôi phục, `lastBackupTxCount` = số giao dịch file. | 13 |
| AC-BAK-11 | **Given** đang có cảnh báo "Vẫn sao lưu (N giao dịch)", **When** chọn file để khôi phục, **Then** cảnh báo và nút "File đã sẵn sàng" biến mất. | 14 |
| AC-BAK-12 | **Given** DB thật ở v1/v3/v4/v5 có dữ liệu, **When** mở app v6, **Then** số giao dịch, số tiền, danh mục người dùng sửa không đổi; mọi giao dịch có `accountId` hợp lệ. | 15, 16 |
| AC-BAK-13 | **Given** có bản cập nhật chờ và đang mở form nhập tay, **When** đóng form, **Then** banner mới hiện; app không tự tải lại. | 17 |
| AC-BAK-14 | **Given** app đã mở 1 lần có mạng, **When** bật chế độ máy bay và mở lại từ MH chính, **Then** app mở được và đọc được ảnh (OCR). | 18 |

## 7. Trường hợp biên & rủi ro
| # | Tình huống | Hiện trạng | Mức |
|---|---|---|---|
| R1 | **Mất dữ liệu khi chọn nhầm file cũ** (ít giao dịch hơn hiện tại). | Chỉ có số liệu trong `confirm`; không tự sao lưu trước, không cảnh báo riêng khi file ít hơn. Không hoàn tác được. | Cao (Câu hỏi 1) |
| R2 | **File sửa tay / giả mạo**: `categoryId` không tồn tại, `datetime` sai dạng, `amount` lẻ, tài khoản thiếu `initialBalance`, Vay nợ thiếu `person`. | Được nhận (BR-06 chỉ kiểm kiểu) → số dư `NaN`, giao dịch không vào tháng nào, chi tiêu thật có thể bị giấu khỏi báo cáo. | TB (Câu hỏi 2) |
| R3 | File `dbVersion` < 4 nhưng có sẵn `accounts` (sửa tay). | `accounts` trong file bị bỏ, dựng lại từ giao dịch (`backup.ts:123`): mất tên/số dư ban đầu tự đặt. | Thấp |
| R4 | `dbVersion` thiếu trong file. | Báo nhầm "phiên bản app mới hơn". | Thấp |
| R5 | **Nâng cấp DB lỗi** giữa chừng, hoặc app cũ (tab Chrome Android chưa tải lại) mở DB đã lên version mới. | Dexie huỷ nâng cấp (dữ liệu cũ giữ), nhưng không có `catch`/thông báo hay ErrorBoundary (`main.tsx`): nhiều khả năng màn hình trắng (chưa kiểm chứng), người dùng không xuất được file. | TB (Câu hỏi 3) |
| R6 | Bạn bè ở **phiên bản cũ** nhập file từ máy đã cập nhật. | Bị từ chối đúng (BR-04); cần chạm banner cập nhật trước. | OK |
| R7 | **Safari vs MH chính**: nhập dữ liệu trong tab Safari rồi cài app → app trống. | Hướng dẫn lần đầu cảnh báo "hai nơi riêng"; chuyển bằng xuất/khôi phục. `persist()` được gọi nhưng kết quả không báo cho người dùng. | TB |
| R8 | Đổi một trong ba định danh `money-trail`. | Mất DB trên iPhone hoặc file cũ bị BR-03 từ chối; có test khoá tên (`backup.test.ts:78`). | Cao |
| R9 | Thêm bảng mới nhưng quên `TABLES` / quên bước `migrateBackup`. | File thiếu bảng đó (mất khi khôi phục) hoặc file cũ không nhập được. Chỉ chặn bằng review + test BR-15. | Cao |
| R10 | Đếm hai lần sau khôi phục. | Không xảy ra: giữ `dedupeKey`, `images`. Khôi phục không gộp nên không trùng với dữ liệu cũ. | OK |
| R11 | File rất lớn trên iPhone cũ. | `JSON.parse` + một transaction lớn; chưa đo. | Thấp |

Độ phủ test: đã có cho BR-03 (một phần), 04, 05, 06, 07, 09 (v1, v2, v3, v4, v5), 12, 13, 16 (v1, v3, v4, v5→6). **Chưa có**: BR-08 từng ngưỡng (day 0/32, interval 0/13), R3, R4, BR-14, BR-17, BR-18 (cần kiểm tay trên iPhone).

## 8. Câu hỏi mở / điểm chưa rõ
1. Khi file sao lưu có **ít giao dịch hơn** dữ liệu hiện có (có thể chọn nhầm file cũ), app chỉ hiện số liệu trong hộp xác nhận rồi thay thế không hoàn tác được. Có muốn thêm bảo vệ không: (a) giữ như hiện tại; (b) thêm cảnh báo riêng, phải bấm xác nhận lần hai; (c) bắt buộc xuất bản sao lưu dữ liệu hiện tại trước khi khôi phục?
2. File sao lưu chỉ được kiểm tra kiểu cơ bản; file bị sửa tay có `categoryId` không tồn tại, `datetime` sai định dạng, số tiền lẻ hoặc tài khoản thiếu số dư ban đầu vẫn được nhập và có thể làm sai số dư/báo cáo. Có muốn từ chối cả file trong các trường hợp này không (giống quy tắc khoản cố định), hay chấp nhận như hiện nay?
3. Khi nâng cấp cơ sở dữ liệu thất bại hoặc app cũ mở cơ sở dữ liệu mới hơn, app hiện không báo gì (màn hình trống). Có cần một thông báo lỗi tiếng Việt (vd. "Hãy đóng các tab khác / tải lại app") không?

### Quyết định của người dùng (17/12/2026: "Làm theo đề xuất")
1. **(b) Cảnh báo riêng + xác nhận lần hai** khi file có ít giao dịch hơn dữ liệu hiện có: hộp thứ hai nêu số giao dịch sẽ mất, khuyên xuất sao lưu trước.
2. **Từ chối cả file** khi: `categoryId` (khác null) không có trong `categories` của file; `datetime` không đúng dạng `YYYY-MM-DDTHH:mm(:ss)`; `amount` không phải số nguyên khác 0; tài khoản thiếu `initialBalance` số nguyên (chỉ với file v4+); `transferPeer` (nếu có) không trỏ tới giao dịch có trong file. Thông báo "File sao lưu bị hỏng (…)", dữ liệu hiện có giữ nguyên.
3. **Thông báo lỗi tiếng Việt** khi không mở được cơ sở dữ liệu (nâng cấp lỗi, bị chặn bởi tab khác, app cũ gặp dữ liệu mới hơn): màn hình báo lỗi kèm nút "Tải lại", không màn hình trắng; dữ liệu không bị xoá.
