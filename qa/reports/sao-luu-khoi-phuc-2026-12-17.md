# Báo cáo kiểm thử: Sao lưu, khôi phục, nâng cấp dữ liệu (`sao-luu-khoi-phuc`)

Ngày: 2026-12-17 | Test case: `qa/testcases/sao-luu-khoi-phuc.md` | DB v7, `format = 1`
Test tự động: `tests/qa-sao-luu-khoi-phuc.test.ts` (80 `it`, mọi dữ liệu giả).

## Tóm tắt
- Tổng 19 TC (TC-012 là số bỏ trống có chủ đích): **Đạt 18, Lỗi 0, Bị chặn 0, Chưa chạy (Manual-iPhone) 1** (TC-016).
- 1 quan sát ngoài danh sách TC bị đánh dấu lỗi mức **Thấp** (BUG-SLKP-01, test `OBS` đang đỏ).
- Baseline: `npx vitest run` 577 pass / **1 fail** (đúng test OBS của BUG-SLKP-01) trên 29 file; `npx tsc --noEmit` sạch; `npm run build` thành công.

## Bảng kết quả
| TC | Trạng thái | Bằng chứng |
|---|---|---|
| 001 Khứ hồi 9 bảng | Đạt | vitest `TC-SLKP-001`: mọi bảng `toEqual` từng dòng (id, `transferPeer`, `dedupeKey`, tài khoản/danh mục ẩn, 2 luật cùng `pattern`); dữ liệu rác biến mất |
| 002 Số liệu + chống trùng | Đạt | vitest `TC-SLKP-002`: tổng thu chi, số dư tài khoản, sổ nợ, ngân sách bằng nhau; nhập lại 3 dòng ảnh = 0 dòng mới; hash ảnh còn; `dedupeKey` giữ nguyên |
| 003 Không phải sao lưu / app mới hơn | Đạt | vitest `TC-SLKP-003` (10 dòng): đúng 3 loại thông báo; DB không đổi |
| 004 Bảng thiếu | Đạt | vitest `TC-SLKP-004`: (a)(b)(c) đúng thông báo; v3 thiếu `accounts` và v5 thiếu `recurring` được migrate |
| 005 Giao dịch hỏng | Đạt | vitest `TC-SLKP-005`: từ chối `amount` chuỗi/lẻ/0/null, 4 dạng `datetime` sai (kể cả `Z` và mili giây), `source: momo`; chấp nhận âm/dương, có/không giây |
| 006 `categoryId` | Đạt | vitest `TC-SLKP-006`: `khong-co` bị từ chối; `null`, danh mục ẩn chấp nhận; file v3 trỏ `vay-no` (thêm bởi migrate) chấp nhận (kiểm sau migrate) |
| 007 Tài khoản | Đạt | vitest `TC-SLKP-007`: (a)(b) `thiếu tài khoản`; (c)(d) `số dư ban đầu`; (e) số dư âm/0 chấp nhận; (f) v3 chấp nhận |
| 008 `transferPeer` | Đạt | vitest `TC-SLKP-008`: cặp hợp lệ khôi phục giữ id + peer; 999 bị từ chối; null OK; tự trỏ chính nó bị từ chối `(liên kết chuyển tiền)`; v6 không thêm trường |
| 009 Khoản cố định | Đạt | vitest `TC-SLKP-009`: mọi giá trị biên đúng bảng; key số bị từ chối |
| 010 File cũ v1/v4/v5 | Đạt | vitest `TC-SLKP-010`: tên "Ăn ngoài" và ẩn giữ nguyên, danh mục thiếu thêm lại, luật `grab` do người dùng đặt không bị ghi đè, `cash.initialBalance = 500000`, bảng cố định rỗng, bankId=vcb, file xuất lại parse được |
| 011 File v3 dựng tài khoản | Đạt | vitest `TC-SLKP-011`: có `cash` (500.000) và `vcb-0123456789012` (tên `VCB •••9012`); mọi giao dịch có `accountId` hợp lệ. Ghi nhận: số TK ngắn `"12"` tạo thêm tài khoản `vcb-12` (hành vi `deriveAccounts` cũ, xem Quan sát 2) |
| 013 v6 trên v7 + DB v1/3/4/5/6 lên v7 | Đạt | vitest `TC-SLKP-013`: (A) file v6 khôi phục, xuất lại `dbVersion = 7`, dòng nguyên vẹn; (B) 5 DB thật (fake-indexeddb) mở bằng `MoneyDB` v7: số giao dịch/số tiền, tên/ẩn danh mục, luật, khoản cố định không đổi; không thêm `transferPeer`; thêm 2 luật cùng `pattern` được; index `pattern` không unique |
| 014 Atomic | Đạt | vitest `TC-SLKP-014`: trùng id giao dịch/danh mục/tài khoản làm `restoreBackup` ném lỗi, 9 bảng + settings (`lastBackupAt`) giống hệt trước |
| 015 Cài đặt sau khôi phục | Đạt | vitest `TC-SLKP-015`: `onboardingDone = true`, `lastBackupAt ≈ now`, `lastBackupTxCount = 120`, `createdAt` "abc" được sửa, `backupReminder` = null |
| 016 Cập nhật app / offline / chia sẻ file | Chưa chạy (Manual-iPhone) | xem checklist |
| 017 Danh định + danh sách bảng | Đạt | vitest `TC-SLKP-017`: tên DB `money-trail`, `app`, `format = 1`, `dbVersion = 7`, khoá `data` = tên bảng `db.tables`; thêm kiểm tra chữ `fewerTransactionsWarning` |
| 018 UI: ít giao dịch hơn -> hai xác nhận | Đạt | Browser 390×844, gọi đúng `BackupControls.importFile` qua ô chọn file. Hộp 1: "(120 giao dịch)", "hiện tại (300 giao dịch)", "THAY THẾ ... không thể hoàn tác". Hộp 2: "⚠️ File này có ít hơn 180 giao dịch ... Nên xuất sao lưu dữ liệu hiện tại trước. Vẫn khôi phục?". Huỷ hộp 2 / huỷ hộp 1: vẫn 300 giao dịch, `lastBackupAt` không đổi, không có thông báo thành công. Đồng ý cả hai: "Đã khôi phục 120 giao dịch.", đúng 120, `lastBackupTxCount = 120` |
| 019 UI: một xác nhận, file lỗi, huỷ file xuất chờ | Đạt (một phần, xem ghi chú) | Tạo cảnh báo "Vẫn sao lưu (100 giao dịch)" (bấm Xuất khi ít hơn lần trước). Chọn file nhị phân: đỏ "File không phải file sao lưu hợp lệ (không đọc được JSON).", không hộp xác nhận, 100 giao dịch, cảnh báo biến mất ngay. Tạo lại cảnh báo, chọn file `dbVersion: 8`: "…phiên bản app mới hơn. Hãy cập nhật app trước.", cảnh báo biến mất. File bằng số hiện có (100): đúng 1 hộp, khôi phục OK. File 450 (nhiều hơn): đúng 1 hộp, khôi phục 450 |
| 020 UI: không mở được DB | Đạt (với cách tái hiện khác, xem ghi chú) | (a) Nâng cấp lỗi (DB cũ v3 có `account` kiểu số làm `newBankAccount` ném `number.slice is not a function`): màn "Không mở được dữ liệu" tiếng Việt + nút "Tải lại"; bấm "Tải lại" tải lại trang, IndexedDB giữ nguyên (version 30, 5 giao dịch, nâng cấp được rollback). (b) Tab khác giữ kết nối cũ: màn "Đang chờ cập nhật dữ liệu"; đóng kết nối tab kia thì app tự tiếp tục, 5 giao dịch còn, DB lên v70 |

Ghi chú TC-019: nút "File đã sẵn sàng" (iOS `NotAllowedError` khi share) không thể tái hiện trong trình duyệt desktop; dùng cảnh báo "Vẫn sao lưu" (cùng đoạn `setFewer(null); setPending(null)` đầu `importFile`). Hộp thoại `confirm()` được thay bằng hàm ghi lại nội dung và trả lời theo kịch bản (trình duyệt trong pane không điều khiển được hộp thoại gốc).

Ghi chú TC-020: cách tái hiện trong test case (`indexedDB.open('money-trail', 800)`) **không gây lỗi**: Dexie 4.4.7 mở được DB có version cao hơn khi lược đồ tương thích, app chạy bình thường, dữ liệu còn (không phải bug, nhưng nhánh `VersionError` ở `src/main.tsx:30` gần như không bao giờ chạy với Dexie 4). Màn lỗi vì vậy được kiểm bằng nâng cấp lỗi như ở bảng.

## Lỗi và quan sát

### BUG-SLKP-01 – `datetime` đúng dạng nhưng không phải ngày giờ thật vẫn được khôi phục (Thấp)
- TC liên quan: 005 (QĐ2). Test đỏ: `TC-SLKP-005 > OBS: datetime that matches the pattern but is not a real date (month 13)`.
- Tái hiện: file sao lưu v7 có một giao dịch `datetime: "2026-13-45T25:61:99"` -> `parseBackup` chấp nhận, `restoreBackup` ghi vào DB.
- Thực tế: khôi phục thành công; mong đợi: từ chối `File sao lưu bị hỏng (ngày giờ giao dịch).` Dòng này sẽ không thuộc tháng nào hợp lệ trong thống kê (nằm ngoài tổng thu chi các tháng) và sắp xếp lệch. Chỉ xảy ra với file sửa tay, nên mức Thấp. Quy tắc QĐ2 chỉ định regex, nên đây là việc cần chủ dự án quyết định có siết hay không.
- Gốc: `src/core/backup.ts:98` (`DATETIME` chỉ kiểm hình dạng) và `:111`.
- Gợi ý: sau regex, kiểm tháng 1–12, ngày hợp lệ theo tháng, giờ 0–23, phút/giây 0–59 (ví dụ qua `new Date(...)` so ngược).

### Quan sát (không phải lỗi, để chủ dự án cân nhắc)
1. **Không có error boundary**: nếu DB mở được nhưng truy vấn lỗi lúc chạy (ví dụ lược đồ cài sẵn thiếu index, `SchemaError`), React gỡ cả cây và màn hình **trắng** (tái hiện bằng DB v90 giả có store `transactions` sai keyPath). `src/main.tsx` chỉ bắt lỗi `db.open()`. Kịch bản này khó xảy ra ở người dùng thật.
2. Màn "Không mở được dữ liệu" hiển thị câu lỗi tiếng Anh thô sau "Lỗi:" (ví dụ `number.slice is not a function`) cỡ chữ nhỏ. Chấp nhận được, nhưng TC-020 mong đợi không có chuỗi tiếng Anh thô.
3. File v3 có giao dịch số TK ngắn "12" tạo thêm tài khoản `vcb-12` ("VCB •••12"), trái tinh thần quy tắc "số tài khoản tối thiểu 4 chữ số" (do `deriveAccounts`/`accountIdOf` cũ, tồn tại từ trước, không thuộc phạm vi sửa nhỏ).
4. Chữ hộp xác nhận thứ hai "File này có ít hơn 180 giao dịch so với dữ liệu hiện có (120 so với 300)" hơi khó hiểu ("ít hơn 180" so với "ít hơn 180 giao dịch"); phần còn lại rõ ràng.
5. File có trùng `id` (giao dịch, danh mục, tài khoản) qua được `parseBackup`; `restoreBackup` ném lỗi và rollback đúng, nhưng người dùng thấy thông báo thô của Dexie (BulkError) thay vì câu tiếng Việt. Dữ liệu an toàn (TC-014 đạt).

## Checklist thủ công trên iPhone (TC-SLKP-016, chủ dự án thực hiện)
Điều kiện: bản đã deploy GitHub Pages, app đã Thêm vào MH chính, có dữ liệu.
1. Mở app có mạng một lần. Push bản mới, mở lại app có mạng.
2. Mở form nhập tay: banner "✨ Có bản cập nhật mới" **không** hiện. Đóng form: banner hiện, app **không** tự tải lại.
3. Chạm banner: app tải lại, dữ liệu còn nguyên.
4. Bật chế độ máy bay, mở từ MH chính, nhập 1 ảnh: OCR chạy được offline.
5. Cài đặt -> Xuất file -> Lưu vào Tệp. Khôi phục file đó từ Safari **và** từ app MH chính; số giao dịch trong hộp xác nhận bằng số đã xuất; đủ hai hộp xác nhận khi file ít giao dịch hơn.
6. (Bổ sung) Khi file có ít giao dịch hơn, kiểm tra hộp thoại gốc của iOS hiện đúng chữ có tiền tố ⚠️ và cả hai hộp đều hiện (trình duyệt pane chỉ kiểm bằng `confirm()` giả).
7. (Bổ sung) Mở app ở hai nơi (Safari và MH chính) khi có bản mới: nếu thấy màn "Đang chờ cập nhật dữ liệu", đóng nơi còn lại thì app có tự tiếp tục không.

## Sửa sau lần chạy (phiên chính, 17/12/2026)
- BUG-SLKP-01 đã sửa: `checkMigrated` kiểm thêm `realDate` (tháng 1–12, ngày theo tháng, giờ ≤ 23, phút/giây ≤ 59). Test `OBS` nay xanh.
- Quan sát 5 đã sửa: file có giao dịch trùng `id` bị từ chối ở `parseBackup` ("File sao lưu bị hỏng (giao dịch trùng mã)."); TC-014 vẫn kiểm rollback bằng cách gọi thẳng `restoreBackup`.
- Quan sát 4 đã sửa: câu cảnh báo thứ hai: "File này có N giao dịch, trong khi máy đang có M. Khôi phục sẽ mất M−N giao dịch…".
- Quan sát 1–3 giữ nguyên (hiếm, hoặc hành vi cũ của `deriveAccounts`).
- `npx vitest run`: 581/581 đạt; `tsc` sạch; build thành công.
