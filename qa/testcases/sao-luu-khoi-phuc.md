# Test case: Sao lưu, khôi phục và nâng cấp cơ sở dữ liệu (`sao-luu-khoi-phuc`)

## 1. Phạm vi
- Tài liệu BA nguồn: `qa/ba/sao-luu-khoi-phuc.md` (gồm mục "Quyết định của người dùng" 17/12/2026, **ưu tiên hơn** BR/AC mâu thuẫn). Nhắc sao lưu / chặn xuất rỗng nằm ở `qa/testcases/nhac-sao-luu.md`, không lặp lại.
- Phiên bản kiểm: app có **DB v7** (`rules.pattern` bỏ ràng buộc duy nhất; giao dịch có trường tuỳ chọn `transferPeer`), `format = 1`, `dbVersion` khi xuất = 7. File sao lưu v1–v6 phải khôi phục được trên v7.
- Quy ước các quyết định (QĐ):
  - QĐ1: file có ít giao dịch hơn hiện có -> hộp xác nhận thứ hai (nêu số giao dịch sẽ mất, khuyên xuất sao lưu trước).
  - QĐ2: từ chối cả file với `categoryId` (khác null) không có trong `categories`; `datetime` sai dạng `YYYY-MM-DDTHH:mm(:ss)`; `amount` không phải số nguyên khác 0; tài khoản thiếu `initialBalance` số nguyên (chỉ file v4+); `transferPeer` không trỏ tới giao dịch trong file. Thông báo bắt đầu bằng "File sao lưu bị hỏng (" và kết thúc bằng ")"; chữ trong ngoặc do code quyết định, test chỉ kiểm tiền tố `File sao lưu bị hỏng (`.
  - QĐ3: không mở được DB -> màn hình lỗi tiếng Việt kèm nút "Tải lại", không màn hình trắng, dữ liệu không bị xoá.
- Lưu ý điều kiện v7: file v7 hợp lệ có thể có nhiều luật trùng `pattern`; không được coi là lỗi (khác hành vi cũ).

## 2. Ma trận truy vết
| BR/AC | TC |
|---|---|
| BR-BAK-01 | 017 |
| BR-BAK-02, AC-BAK-01 | 001, 017 |
| BR-BAK-03, AC-BAK-02 | 003 |
| BR-BAK-04, AC-BAK-03 | 003 |
| BR-BAK-05 | 004 |
| BR-BAK-06 (+QĐ2) | 005, 006 |
| BR-BAK-07, AC-BAK-04 (+QĐ2 `initialBalance`) | 007 |
| (QĐ2 `transferPeer`) | 008 |
| BR-BAK-08, AC-BAK-05 | 009 |
| BR-BAK-09, AC-BAK-06, AC-BAK-07 | 010, 011 |
| BR-BAK-10 | 003, 005-009 (kiểm "DB không đổi"), 018 |
| BR-BAK-11, AC-BAK-08 (+QĐ1) | 018, 019 |
| BR-BAK-12, AC-BAK-09 | 001, 002, 014 |
| BR-BAK-13, AC-BAK-10 | 015 |
| BR-BAK-14, AC-BAK-11 | 019 |
| BR-BAK-15 | 012, 013, 017 |
| BR-BAK-16, AC-BAK-12 | 013 |
| (QĐ3) | 020 |
| BR-BAK-17, AC-BAK-13 | 016 (Manual-iPhone; cần service worker thật, không dùng được trong vitest) |
| BR-BAK-18, AC-BAK-14 | 016 (Manual-iPhone) |
| R3, R4, R11 | Cố ý không test riêng: R3/R11 mức Thấp, ngoài ngân sách; R4 gộp vào TC-003 (bảng dữ liệu). |

## 3. Danh sách test case

### TC-SLKP-001 – Khứ hồi: xuất rồi khôi phục giống hệt 9 bảng
- **Liên kết**: BR-BAK-02, BR-BAK-12, AC-BAK-01
- **Loại**: Integration | **Ưu tiên**: P1
- **Tiền điều kiện**: DB giả mới (v7).
- **Dữ liệu test**: 2 tài khoản (`cash`, `acc-a` ẩn), 1 tài khoản `vcb-0123456789012`; giao dịch từ ảnh (có `dedupeKey`), nhập tay, cặp chuyển nội bộ có `transferPeer`; danh mục có sẵn bị ẩn + 1 danh mục tự tạo; 2 luật **cùng `pattern`** khác `direction`; ngân sách; 1 khoản cố định + 1 `recurringMarks` (`<id>|2026-11`); `images` 1 hash; settings `cashInitial = 500000`.
- **Các bước**: 1) `createBackup(db)`, `JSON.stringify`. 2) Tạo DB trống thứ hai (có dữ liệu rác trước). 3) `parseBackup(text, 7)` rồi `restoreBackup`.
- **Kết quả mong đợi**: `dbVersion = 7`, đủ 9 khoá `data`. Mọi bảng trên DB đích bằng từng dòng với nguồn (so `toEqual`, giữ nguyên `id`, `transferPeer`, `dedupeKey`, tài khoản/danh mục ẩn); chỉ 3 khoá settings (`onboardingDone`, `lastBackupAt`, `lastBackupTxCount`) được phép khác. Dữ liệu rác cũ biến mất (không gộp).
- **Tự động hoá**: vitest `tests/qa-sao-luu-khoi-phuc.test.ts`

### TC-SLKP-002 – Số tiền và chống trùng không đổi sau khôi phục
- **Liên kết**: BR-BAK-12 (và mục "Chống trùng sau khôi phục")
- **Loại**: Integration | **Ưu tiên**: P1
- **Tiền điều kiện**: dữ liệu như TC-001 đã khôi phục.
- **Dữ liệu test**: tổng thu/chi tháng 11/2026 và số dư `cash` tính trước khi xuất (ghi lại số cụ thể, vd. thu 15.000.000, chi 4.250.000, `cash` 500.000 + giao dịch tiền mặt); 1 dòng ảnh có `dedupeKey = acct|2026-11-03T09:15:42|-120000|4880000`.
- **Các bước**: 1) So `stats` (tổng thu chi, số dư ví, ngân sách, `loanBalances`) trước và sau khôi phục. 2) `importParsed` lại đúng dòng ảnh đó và hash ảnh cũ.
- **Kết quả mong đợi**: mọi con số bằng nhau tuyệt đối (giao dịch `chuyen-noi-bo`/`transfer` vẫn bị loại khỏi tổng). Nhập lại thêm 0 giao dịch, ảnh cũ bị coi "đã nhập".
- **Tự động hoá**: vitest

### TC-SLKP-003 – Từ chối file không phải sao lưu / từ app mới hơn
- **Liên kết**: BR-BAK-03, BR-BAK-04, BR-BAK-10, AC-BAK-02, AC-BAK-03
- **Loại**: Unit | **Ưu tiên**: P1
- **Dữ liệu test** (gọi `parseBackup(text, 7)`):

| Đầu vào | Thông báo đúng |
|---|---|
| chuỗi nhị phân kiểu ảnh JPEG / `""` / `"{"` | `File không phải file sao lưu hợp lệ (không đọc được JSON).` |
| `{app:"other",format:1,...}` ; `{app:"money-trail",format:"1"}` ; `null` | `Đây không phải file sao lưu của app Money Trail.` |
| `dbVersion: 8`; `format: 2`; `dbVersion` thiếu (R4) ; `dbVersion: "x"` | `File sao lưu được tạo từ phiên bản app mới hơn. Hãy cập nhật app trước.` |

- **Các bước**: gọi cho từng dòng; ở mức Integration (cùng file test) đếm giao dịch DB trước/sau.
- **Kết quả mong đợi**: ném lỗi đúng văn bản; DB không đổi (không ghi gì).
- **Tự động hoá**: vitest

### TC-SLKP-004 – Bảng thiếu trong file
- **Liên kết**: BR-BAK-05
- **Loại**: Unit | **Ưu tiên**: P2
- **Dữ liệu test**: (a) file v7 thiếu `data.recurring`; (b) file v7 thiếu `data.accounts`; (c) `data.rules` là object; (d) file v3 thiếu `accounts` (được phép); (e) file v5 thiếu `recurring`/`recurringMarks` (được phép).
- **Kết quả mong đợi**: (a) `File sao lưu bị thiếu dữ liệu (recurring).`; (b) `(accounts)`; (c) `(rules)`; (d), (e) parse thành công và migrate thêm bảng. Lưu ý: file v7 không có bảng mới nào khác 9 bảng, nên không có ngoại lệ thiếu nào cho v7.
- **Tự động hoá**: vitest

### TC-SLKP-005 – Giao dịch hỏng: kiểu, `datetime`, `amount`
- **Liên kết**: BR-BAK-06, QĐ2
- **Loại**: Unit | **Ưu tiên**: P1
- **Dữ liệu test** (file v7 hợp lệ, sửa 1 giao dịch):

| Sửa | Kết quả |
|---|---|
| `amount: "5000"` (chuỗi) | `File sao lưu có giao dịch bị hỏng.` hoặc tiền tố `File sao lưu bị hỏng (` |
| `amount: 12500.5` (lẻ) | `File sao lưu bị hỏng (` ... |
| `amount: 0` | từ chối |
| `amount: -120000`, `amount: 3000000` | chấp nhận (âm = chi) |
| `datetime: "03/11/2026 09:15"`, `"2026-11-03"`, `"2026-11-03T09:15:42Z"`, `""` | từ chối |
| `datetime: "2026-11-03T09:15"` và `"2026-11-03T09:15:42"` | chấp nhận |
| `source: "momo"` | từ chối |

- **Kết quả mong đợi**: như bảng; từ chối thì `restoreBackup` không được gọi, DB không đổi. Ghi chú: `"...Z"` kiểm tra đúng định nghĩa QĐ2 (không có múi giờ); nếu code chấp nhận thì báo BA làm rõ.
- **Tự động hoá**: vitest

### TC-SLKP-006 – `categoryId` không tồn tại
- **Liên kết**: QĐ2, BR-BAK-06, BR-BAK-10
- **Loại**: Unit | **Ưu tiên**: P1
- **Dữ liệu test**: file v7 với giao dịch `categoryId: "khong-co"`; giao dịch `categoryId: null`; giao dịch trỏ tới danh mục **ẩn** có trong file; file v3 (migrate) có giao dịch trỏ danh mục mặc định chỉ được thêm bởi migrate (vd. `vay-no`).
- **Kết quả mong đợi**: dòng 1 từ chối `File sao lưu bị hỏng (`; dòng 2, 3 chấp nhận; dòng 4 chấp nhận (kiểm tra danh mục phải xảy ra **sau** `migrateBackup` hoặc coi danh mục mặc định là có), vì từ chối nhầm file cũ hợp lệ = người dùng không khôi phục được.
- **Tự động hoá**: vitest

### TC-SLKP-007 – Tài khoản: thiếu `cash`, `accountId` mồ côi, `initialBalance`
- **Liên kết**: BR-BAK-07, AC-BAK-04, QĐ2
- **Loại**: Unit | **Ưu tiên**: P1
- **Dữ liệu test**: file v7: (a) giao dịch `accountId: "acc-khong-ton-tai"`; (b) `accounts` không có `cash`; (c) `acc-a` thiếu `initialBalance`; (d) `initialBalance: "100"` / `1.5` / `NaN`(null); (e) `initialBalance: -2000000`, `0`; (f) file v3 có `accounts` thiếu `initialBalance` (bị bỏ qua vì dựng lại).
- **Kết quả mong đợi**: (a), (b) `File sao lưu bị hỏng (thiếu tài khoản).`; (c), (d) `File sao lưu bị hỏng (` ...; (e) chấp nhận (số dư âm hợp lệ); (f) chấp nhận.
- **Tự động hoá**: vitest

### TC-SLKP-008 – `transferPeer` trỏ ra ngoài file
- **Liên kết**: QĐ2, BR-BAK-12
- **Loại**: Unit | **Ưu tiên**: P1
- **Dữ liệu test**: file v7 có cặp giao dịch id 10 và 11, `transferPeer` lần lượt 11 và 10 (hợp lệ); biến thể: (a) 10 trỏ tới `999` không tồn tại; (b) `transferPeer: null`/không có; (c) giao dịch trỏ chính nó (10 -> 10); (d) file v6 (không có trường) .
- **Kết quả mong đợi**: (a) từ chối `File sao lưu bị hỏng (`; (b) chấp nhận; (c) ghi nhận kết quả thực tế (BA không quy định; đề xuất từ chối, báo lại nếu code chấp nhận); (d) chấp nhận, không thêm trường. Sau khôi phục hợp lệ, `transferPeer` giữ nguyên giá trị và `id`.
- **Tự động hoá**: vitest

### TC-SLKP-009 – Ngưỡng khoản cố định
- **Liên kết**: BR-BAK-08, AC-BAK-05
- **Loại**: Unit | **Ưu tiên**: P2
- **Dữ liệu test** (bảng giá trị biên): `day` 0 / 1 / 31 / 32 / 15.5; `amount` -100000 / 0 / 1 / 1500000.5; `interval` 0 / 1 / 12 / 13 / thiếu; `startMonth` `2026-1` / `2026-11`; `accountId` không có; `categoryId` không có; `recurringMarks[].key` là số.
- **Kết quả mong đợi**: giá trị biên hợp lệ chấp nhận, giá trị còn lại `File sao lưu bị hỏng (khoản cố định).`; DB không đổi.
- **Tự động hoá**: vitest

### TC-SLKP-010 – Khôi phục file cũ v1 và v4/v5 (chuyển đổi, chỉ thêm nếu thiếu)
- **Liên kết**: BR-BAK-09, AC-BAK-06
- **Loại**: Integration | **Ưu tiên**: P1
- **Dữ liệu test**: (a) file v1: danh mục mặc định `an-uong` đổi tên "Ăn ngoài", 1 danh mục mặc định bị xoá khỏi file, 1 danh mục `kind` giữ nguyên, 1 luật người dùng đã xoá bớt, 2 giao dịch tiền mặt, `cashInitial = 500000`, không có `accounts`. (b) file v4: tài khoản `bank` không có `bankId`. (c) file v5: không có `recurring`.
- **Các bước**: `parseBackup` + `restoreBackup` lên DB v7 rồi đọc lại.
- **Kết quả mong đợi**: (a) tên "Ăn ngoài" giữ; danh mục thiếu được thêm; không đổi `kind`/ẩn; luật người dùng đã xoá không sống lại ngoài luật mặc định thiếu theo `pattern`; có `cash` `initialBalance = 500000`; `recurring`/`recurringMarks` rỗng; mọi giao dịch có `accountId = cash`. (b) `bankId = 'vcb'`. (c) hai bảng rỗng. Sau khôi phục chạy `parseBackup(createBackup)` thành công (file xuất lại hợp lệ theo QĐ2, đặc biệt `initialBalance` có mặt ở mọi tài khoản dựng lại).
- **Tự động hoá**: vitest

### TC-SLKP-011 – Khôi phục file v3 dựng tài khoản từ số TK
- **Liên kết**: BR-BAK-09, AC-BAK-07
- **Loại**: Integration | **Ưu tiên**: P1
- **Dữ liệu test**: file v3, 3 giao dịch `source: 'bank'` có `accountNumber = "0123456789012"` (mỗi dòng có số dư; chuỗi `4880000 - 120000 = 4760000` đúng), 2 giao dịch tiền mặt, `cashInitial = 500000`; thêm 1 giao dịch ngân hàng số TK ngắn `"12"`.
- **Kết quả mong đợi**: có `cash` (500.000) và `vcb-0123456789012` (`bankId: 'vcb'`, tên `VCB •••9012`); mọi giao dịch có `accountId` đúng; `initialBalance` của tài khoản dựng lại là số nguyên (đạt QĐ2); dòng số TK ngắn về `cash` hoặc theo quy tắc `deriveAccounts` hiện có (ghi nhận thực tế).
- **Tự động hoá**: vitest

### TC-SLKP-012 – (đã gộp vào TC-010; số này bỏ trống có chủ đích)
- **Ghi chú**: giữ đánh số liền mạch với các tài liệu tham chiếu, không có nội dung test.

### TC-SLKP-013 – File sao lưu v6 khôi phục được trên v7 và DB v1–v6 nâng cấp lên v7
- **Liên kết**: BR-BAK-15, BR-BAK-16, AC-BAK-12 (và các thay đổi v7)
- **Loại**: Integration | **Ưu tiên**: P1
- **Tiền điều kiện**: dựng file/DB mô phỏng v6 (xem dữ liệu); DB nâng cấp bằng Dexie có sẵn version cũ rồi mở bằng lớp `MoneyDB` v7 (fake-indexeddb).
- **Dữ liệu test**: (A) file v6 `dbVersion: 6` với luật không trùng `pattern`, giao dịch không có `transferPeer`, 1 khoản cố định, 1 `recurringMarks`. (B) DB thật ở v1, v3, v4, v5, v6 có dữ liệu: 5 giao dịch, danh mục "Ăn ngoài" đã đổi tên/ẩn, 1 luật người dùng, 1 khoản cố định (v6).
- **Các bước**: (A) `parseBackup(text, 7)` -> `restoreBackup` -> `createBackup`. (B) mở DB bằng app v7; đọc lại; thêm 2 luật cùng `pattern` (bảng `rules` sau v7).
- **Kết quả mong đợi**: (A) parse thành công, mọi dòng nguyên vẹn, `dbVersion` xuất mới = 7. (B) số giao dịch, `amount`, tên/ẩn danh mục, luật, khoản cố định không đổi; mọi giao dịch có `accountId` hợp lệ; trường `transferPeer` tuỳ chọn không bị thêm vào dữ liệu cũ; thêm 2 luật cùng `pattern` không lỗi; không có ràng buộc duy nhất cũ nào còn tồn tại; bước nâng cấp v7 không `bulkPut` đè danh mục.
- **Tự động hoá**: vitest

### TC-SLKP-014 – Khôi phục atomic: lỗi giữa chừng thì dữ liệu cũ còn nguyên
- **Liên kết**: BR-BAK-12, AC-BAK-09
- **Loại**: Integration | **Ưu tiên**: P1
- **Tiền điều kiện**: DB có 300 giao dịch (có thể rút gọn 30), mọi bảng có dữ liệu.
- **Dữ liệu test**: file hợp lệ (qua `parseBackup`) nhưng 2 giao dịch trùng `id`; biến thể khác: `categories` trùng `id`; `accounts` trùng `id`. Lưu ý: 2 luật trùng `pattern` **không** còn là lỗi ở v7, không dùng làm nguồn lỗi.
- **Các bước**: gọi `restoreBackup`, bắt lỗi, so snapshot 9 bảng và settings (kể cả `lastBackupAt`) trước/sau.
- **Kết quả mong đợi**: ném lỗi; mọi bảng và settings giống hệt trước; không tạo `lastBackupAt` mới.
- **Tự động hoá**: vitest

### TC-SLKP-015 – Cài đặt sau khôi phục
- **Liên kết**: BR-BAK-13, AC-BAK-10
- **Loại**: Integration | **Ưu tiên**: P2
- **Dữ liệu test**: file không có `onboardingDone`; settings có `createdAt: "abc"` và `backupSnoozeUntil` xa; file 120 giao dịch.
- **Kết quả mong đợi**: `onboardingDone = true`; `lastBackupAt` ≈ now; `lastBackupTxCount = 120`; `createdAt` hợp lệ (= now); nhắc sao lưu `shouldRemind` trả false ngay sau khôi phục.
- **Tự động hoá**: vitest

### TC-SLKP-016 – Cập nhật app, offline thật, chia sẻ file trên iPhone
- **Liên kết**: BR-BAK-17, BR-BAK-18, AC-BAK-13, AC-BAK-14, R7
- **Loại**: Manual-iPhone | **Ưu tiên**: P2
- **Tiền điều kiện**: bản build đã deploy lên GitHub Pages, app đã Thêm vào MH chính.
- **Các bước**: 1) Mở app có mạng một lần; có dữ liệu. 2) Push bản mới; mở lại app có mạng; mở form nhập tay: banner "✨ Có bản cập nhật mới" không hiện; đóng form: banner hiện, app không tự tải lại. 3) Chạm banner: app tải lại, dữ liệu còn. 4) Bật chế độ máy bay, mở từ MH chính, nhập 1 ảnh (OCR). 5) Xuất file -> Lưu vào Tệp -> chọn file từ Safari app và từ MH chính khôi phục lại.
- **Kết quả mong đợi**: như từng bước; OCR chạy offline; file khôi phục thành công từ kho Safari sang MH chính với số giao dịch trong hộp xác nhận bằng số đã xuất.
- **Tự động hoá**: manual

### TC-SLKP-017 – Danh định và danh sách bảng khớp schema
- **Liên kết**: BR-BAK-01, BR-BAK-02, BR-BAK-15, R8, R9
- **Loại**: Unit | **Ưu tiên**: P1
- **Các bước**: 1) Đọc `new MoneyDB().name`, `createBackup().app`. 2) So tập `Object.keys(createBackup().data)` với tên mọi bảng trong `db.tables`.
- **Kết quả mong đợi**: tên DB `money-trail`; `app = 'money-trail'`; `format = 1`; tập khoá `data` đúng bằng tập bảng DB (bảng mới mà quên `TABLES` thì test đỏ); `BASE_PATH`/`vite.config` giữ `/money-trail/` nếu dùng biến mặc định.
- **Tự động hoá**: vitest

### TC-SLKP-018 – Giao diện: file có ÍT giao dịch hơn -> hai lần xác nhận
- **Liên kết**: QĐ1, BR-BAK-10, BR-BAK-11, AC-BAK-08
- **Loại**: UI-Browser | **Ưu tiên**: P1
- **Tiền điều kiện**: Browser pane 390×844, app chạy `npm run dev`, DB có 300 giao dịch (nạp bằng khôi phục file test anonymous), file `ngan.json` hợp lệ có 120 giao dịch.
- **Các bước**: 1) Cài đặt -> thẻ "ℹ️ Dữ liệu" -> "⬇️ Nhập từ file", chọn `ngan.json`. 2) Hộp 1: kiểm nội dung, bấm Đồng ý. 3) Hộp 2: kiểm nội dung, bấm Huỷ. 4) Lặp lại, tới hộp 2 bấm Đồng ý. 5) Thử bấm Huỷ ở hộp 1.
- **Kết quả mong đợi**: hộp 1 nêu giờ xuất, "(120 giao dịch)" và "hiện tại (300 giao dịch)", "THAY THẾ và không thể hoàn tác"; hộp 2 nêu sẽ mất 180 giao dịch và khuyên xuất sao lưu trước. Huỷ ở hộp 1 hoặc 2: vẫn 300 giao dịch, `lastBackupAt` không đổi, không có thông báo thành công. Đồng ý cả hai: "Đã khôi phục 120 giao dịch." và còn đúng 120 giao dịch.
- **Tự động hoá**: browser

### TC-SLKP-019 – Giao diện: file không ít hơn -> chỉ một xác nhận; chọn file huỷ file xuất đang chờ; file lỗi không ghi gì
- **Liên kết**: QĐ1, BR-BAK-10, BR-BAK-14, AC-BAK-02, AC-BAK-11
- **Loại**: UI-Browser | **Ưu tiên**: P1
- **Tiền điều kiện**: như TC-018; DB có 300 giao dịch; có file `bang.json` 300 giao dịch, `nhieu.json` 450 giao dịch, `hong.json` (đổi tên từ ảnh), `moihon.json` (`dbVersion: 8`).
- **Các bước**: 1) Tạo trạng thái có "Vẫn sao lưu (N giao dịch)"/nút "File đã sẵn sàng" (theo `nhac-sao-luu.md`). 2) Chọn `hong.json`. 3) Chọn `moihon.json`. 4) Chọn `bang.json`, rồi `nhieu.json`.
- **Kết quả mong đợi**: 2) thông báo đỏ "File không phải file sao lưu hợp lệ (không đọc được JSON)." hoặc "Đây không phải file sao lưu...", không có hộp xác nhận, vẫn 300 giao dịch; 3) "…phiên bản app mới hơn. Hãy cập nhật app trước."; cảnh báo/nút "File đã sẵn sàng" biến mất ngay khi chọn file (cả khi file lỗi). 4) đúng **một** hộp xác nhận cho 300 và 450 (không có hộp thứ hai); đồng ý thì số giao dịch bằng số trong file.
- **Tự động hoá**: browser

### TC-SLKP-020 – Giao diện: không mở được cơ sở dữ liệu -> màn hình lỗi, không màn hình trắng
- **Liên kết**: QĐ3, R5
- **Loại**: UI-Browser | **Ưu tiên**: P1
- **Tiền điều kiện**: bản build/dev; dữ liệu có sẵn. Dexie nhân version với 10, nên tạo DB "mới hơn" bằng `indexedDB.open('money-trail', 800)` (cao hơn mọi version hiện tại) từ console trên cùng origin rồi đóng kết nối. Biến thể (b): mở kết nối giữ ở tab khác làm chặn nâng cấp (nếu tái hiện được).
- **Các bước**: 1) Tải lại app. 2) Đọc màn hình. 3) Bấm "Tải lại". 4) Kiểm tra dữ liệu IndexedDB còn (số object store/số bản ghi `transactions`).
- **Kết quả mong đợi**: màn hình lỗi tiếng Việt có nút "Tải lại" (không trắng, không "undefined"/chuỗi tiếng Anh thô); bấm "Tải lại" tải lại trang mà không xoá DB; số bản ghi giao dịch không đổi; không xuất hiện hộp nhập file/dữ liệu bị xoá.
- **Tự động hoá**: browser

## 4. Dữ liệu test dùng chung
- **Tài khoản**: `cash` (`type: 'cash'`, `initialBalance: 500000`); `vcb-0123456789012` (`bank`, `bankId: 'vcb'`, tên `VCB •••9012`, `initialBalance: 5000000`); `acc-b1` (`bank`, `bankId: 'bidv'`, số `0987654321`, ẩn). Mọi số là giả, không lấy từ `samples/`.
- **OCR/giao dịch mẫu (VCB ẩn danh)**: chuỗi số dư phải khớp, ví dụ
  - `2026-11-02T08:00:00` +15.000.000, số dư 20.000.000 (trước 5.000.000)
  - `2026-11-03T09:15:42` -120.000 `Thanh toan QR`, số dư 19.880.000
  - `2026-11-05T12:30:10` -250.000 `Chuyen khoan`, số dư 19.630.000
- **Cặp chuyển nội bộ**: id 10 (`vcb-…`, -1.000.000, `chuyen-noi-bo`, `transferPeer: 11`) và id 11 (`cash`, +1.000.000, `transferPeer: 10`), cách nhau ≤ 10 phút.
- **Danh mục**: mặc định (`an-uong` đổi tên "Ăn ngoài", `cho-an` ẩn), `vay-no` (kind `transfer`, giao dịch có `person: "A. Nguyen"`), 1 danh mục tự tạo `cat-tu-tao` (kind `expense`).
- **Luật**: 2 luật cùng `pattern: "grab"` khác `direction` (hợp lệ ở v7).
- **Khoản cố định**: `id: "rec-1"`, `accountId: "cash"`, `categoryId: "an-uong"`, `day: 5`, `amount: 1500000`, `startMonth: "2026-10"`, `interval: 1`; `recurringMarks`: `rec-1|2026-11`.
- **Settings**: `cashInitial: 500000`, `onboardingDone: false` (trong file cũ để kiểm tra BR-13).
- **File lỗi mẫu**: dựng từ file hợp lệ bằng hàm trợ giúp trong test (`mutate(file, fn)`), tránh lưu nhiều JSON tĩnh; file cho UI-Browser tạo bằng script/`createBackup` rồi lưu vào thư mục tạm, không đưa vào repo nếu có dữ liệu thật.
