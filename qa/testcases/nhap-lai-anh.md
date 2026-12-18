# Test case: Nhập lại ảnh đã nhập (`nhap-lai-anh`)

## 1. Phạm vi
- Tài liệu BA nguồn: `qa/ba/nhap-lai-anh.md`. Áp dụng mục cuối **"Quyết định cuối của người dùng (18/12/2026)"**, thay D2 và Q1–Q5: chỉ có hộp hỏi ở mức ảnh; giao dịch trùng bị loại ngay như cơ chế hiện có; không có danh sách trùng, không có "Vẫn thêm".
- Cơ sở dữ liệu đang kiểm: IndexedDB hiện tại (không đổi schema, không bump version). Không có test nâng cấp.
- Hộp hỏi nằm trong `src/screens/ImportSheet.tsx` (`run()`, nhánh `db.images.get(hash)`), dùng `confirm()`. Nội dung hộp theo quyết định cuối: "Ảnh này đã nhập trước đó. Vẫn nhập lại?" (BA D1 ghi "Vẫn đọc lại?", lấy theo quyết định cuối).
- Quy mô: 10 TC (7 vitest, 3 trình duyệt).
- Lưu ý cho tester: logic lọc theo hash và `confirm()` nằm trong component, không gọi được từ vitest. Vitest chỉ kiểm `importParsed` nhập lại cùng dữ liệu (giả lập "đọc lại"), phần hộp hỏi do 3 TC trình duyệt kiểm.
- Test cũ phải đổi cùng lúc với code (BA mục 7): các test đang kiểm "Ảnh này đã nhập trước đó" bị chặn trong `tests/qa-nhap-anh-chong-trung.test.ts`, `qa-doc-anh-bidv-techcombank.test.ts`, `qa-doc-chung-va-dan-chu.test.ts` (chỉ những test phụ thuộc UI/hash-chặn; test `importParsed` giữ nguyên).

## 2. Ma trận truy vết
| BR / AC | TC | Ghi chú |
|---|---|---|
| BR-RIMG-01 (hỏi khi trùng hash; Huỷ = bỏ qua) | TC-RIMG-008, TC-RIMG-009 | |
| BR-RIMG-02 (đọc lại qua đủ kiểm tra từ chối) | TC-RIMG-006, TC-RIMG-010 | |
| BR-RIMG-03 (trùng hash trong cùng lần chọn: không hỏi) | TC-RIMG-008 | |
| BR-RIMG-04 (ghi lại hash khi mọi giao dịch đã lưu) | TC-RIMG-004, TC-RIMG-006, TC-RIMG-010 | |
| BR-RIMG-05 (dòng đã xoá được thêm lại như ảnh mới) | TC-RIMG-001, 002, 003 | |
| BR-RIMG-06 (dòng trùng không tự thêm, liệt kê + Vẫn thêm) | **Bỏ theo quyết định cuối** | Phần "không tự thêm" được giữ và kiểm ở TC-001..004; phần liệt kê/"Vẫn thêm" bỏ. |
| BR-RIMG-07 (khác giờ: thêm bình thường) | TC-RIMG-005 | Hành vi cũ, kiểm hồi quy. |
| BR-RIMG-08 (sửa ngày đoán, nối dòng nhập tay giữ nguyên) | TC-RIMG-005 | Hồi quy nối dòng nhập tay; sửa ngày đoán đã có TC ở `nhap-anh-chong-trung`. |
| BR-RIMG-09 (Vẫn thêm đúng 1 dòng) | **Bỏ theo quyết định cuối** | |
| BR-RIMG-10 (bản thêm là dòng từ ảnh) | **Bỏ theo quyết định cuối** | |
| BR-RIMG-11 (không Vẫn thêm thì không lưu) | **Bỏ theo quyết định cuối** | |
| BR-RIMG-12 (transaction, lỗi thì không lưu, hash không ghi) | TC-RIMG-006 | |
| AC-RIMG-01 | TC-RIMG-001, 002, 003 | Chỉ phần "1 mới, tổng dòng = 3, 2 trùng" (bỏ "có Vẫn thêm"). |
| AC-RIMG-02 | TC-RIMG-009 | |
| AC-RIMG-03 | TC-RIMG-008 | |
| AC-RIMG-04 | TC-RIMG-004 | Chỉ phần "0 mới, tổng thu chi không đổi" (bỏ "danh sách trùng"). |
| AC-RIMG-05 | **Bỏ theo quyết định cuối** | Cảnh báo + Vẫn thêm. |
| AC-RIMG-06 | TC-RIMG-005 | |
| AC-RIMG-07 | TC-RIMG-005 | |
| AC-RIMG-08 | **Bỏ theo quyết định cuối** | Cần "Vẫn thêm". |
| AC-RIMG-09 | TC-RIMG-006 | |
| AC-RIMG-10 | TC-RIMG-003, TC-RIMG-010 | Bỏ phần "danh sách trùng". |
| AC-RIMG-11 | **Bỏ theo quyết định cuối** | Chỉ có khi tồn tại hai dòng chung khoá do "Vẫn thêm"; khôi phục sao lưu đã có TC ở `sao-luu-khoi-phuc`. |
| AC-RIMG-12 | **Bỏ theo quyết định cuối** | |
| Hạn chế đã biết (Q2, ghi trong quyết định cuối) | TC-RIMG-007 | Ghi nhận hành vi, không phải lỗi. |

Không có BR/AC nào bị bỏ sót ngoài các mục "bỏ theo quyết định cuối" ở trên.

## 3. Danh sách test case

### TC-RIMG-001 – VCB (có giây): xoá 1 dòng, nhập lại cùng ảnh chỉ thêm lại đúng dòng đó
- **Liên kết**: BR-RIMG-05, AC-RIMG-01
- **Loại**: Integration | **Ưu tiên**: P1
- **Tiền điều kiện**: DB giả trống; tài khoản VCB `acc-vcb-test` (số TK giả 0011223344).
- **Dữ liệu test**: chuỗi OCR VCB ẩn danh 3 giao dịch (mục 4): T1 -50.000 lúc 10:15:20 (dư 950.000), T2 -30.000 lúc 11:20:45 (dư 920.000), T3 +200.000 lúc 14:05:10 (dư 1.120.000).
- **Các bước**:
  1. `parseVcbText(text)` rồi `importParsed(db, parsed, 'acc-vcb-test')`. Ghi lại `totals` và số dòng.
  2. `deleteTransaction` dòng T2.
  3. Gọi lại `importParsed` với cùng `parsed` (giả lập đọc lại cùng ảnh).
- **Kết quả mong đợi**: Bước 1: 3 mới. Bước 3: `added.length = 1` và đó là T2 (giờ 11:20:45, -30.000, dư 920.000); `duplicates = 2`; tổng 3 dòng của tài khoản; không có dòng nào xuất hiện hai lần (đếm theo `dedupeKey`: mỗi khoá đúng 1 dòng); `totals` và `accountBalances` bằng đúng giá trị trước khi xoá.
- **Tự động hoá**: vitest `tests/qa-nhap-lai-anh.test.ts`

### TC-RIMG-002 – Ngân hàng chỉ có phút (Techcombank): xoá 1 dòng, nhập lại
- **Liên kết**: BR-RIMG-05, AC-RIMG-01
- **Loại**: Integration | **Ưu tiên**: P1
- **Tiền điều kiện**: tài khoản TCB `acc-tcb-test` (`precision: 'minute'`, khoá `acct|datetime|amount|balance`).
- **Dữ liệu test**: fixture TCB ẩn danh có sẵn trong `tests/fixtures/` (hoặc 3 giao dịch phút: -50.000 08:10 dư 950.000; -30.000 08:10 dư 920.000 (cùng phút, cùng số tiền khác, khác số dư); +200.000 12:30 dư 1.120.000).
- **Các bước**: như TC-001 (nhập, xoá dòng thứ hai, nhập lại cùng `parsed`).
- **Kết quả mong đợi**: Chỉ dòng đã xoá được thêm lại (`added.length = 1`, đúng số dư 920.000), `duplicates = 2`, tổng 3 dòng; hai dòng cùng phút khác số dư vẫn là hai dòng riêng, không gộp; `totals` như ban đầu.
- **Tự động hoá**: vitest `tests/qa-nhap-lai-anh.test.ts`

### TC-RIMG-003 – Bộ đọc chung / dán chữ: xoá 1 dòng, lưu lại cùng dòng xem lại
- **Liên kết**: BR-RIMG-05, AC-RIMG-01, AC-RIMG-10
- **Loại**: Integration | **Ưu tiên**: P1
- **Tiền điều kiện**: tài khoản ngân hàng không có bộ đọc riêng `acc-gen-test` (khoá `acc:acc-gen-test|datetime|amount|balance`).
- **Dữ liệu test**: chữ dán SMS ẩn danh 3 dòng (mục 4), sinh `GenericRow` bằng `parseGenericText` → `rowsToParsed`.
- **Các bước**:
  1. Lưu 3 dòng qua `importParsed(db, rowsToParsed(rows), 'acc-gen-test')`.
  2. Xoá dòng thứ hai.
  3. Lưu lại cùng bộ dòng (giả lập đọc lại ảnh/dán lại, bấm Lưu ở màn xem lại).
- **Kết quả mong đợi**: Bước 3: `added.length = 1` (đúng dòng đã xoá), `duplicates = 2`, tổng 3 dòng, `totals` như ban đầu. Số TK che trong SMS không được lưu làm số TK của tài khoản.
- **Tự động hoá**: vitest `tests/qa-nhap-lai-anh.test.ts`

### TC-RIMG-004 – Nhập lại cùng ảnh, không xoá gì: 0 mới, không đếm hai lần, hash không nhân đôi
- **Liên kết**: BR-RIMG-04, BR-RIMG-06 (phần "không tự thêm"), AC-RIMG-04
- **Loại**: Integration | **Ưu tiên**: P1
- **Tiền điều kiện**: dữ liệu TC-001 đã nhập; `db.images` có 1 bản ghi `hash H` (đặt thủ công như `ImportSheet` làm: `put({hash, importedAt: t0, found: 3})`).
- **Các bước**:
  1. Gọi lại `importParsed` cùng `parsed`, rồi `db.images.put({hash:H, importedAt: t1, found: 3})` (như `ImportSheet`).
  2. Lặp lần nữa (đọc lại lần thứ ba).
- **Kết quả mong đợi**: mỗi lần `added = []`, `duplicates = 3`; số dòng giao dịch 3; `totals` và `accountBalances` không đổi; `db.images.count() = 1`, `importedAt = t1` (ghi đè, không tạo bản thứ hai).
- **Tự động hoá**: vitest `tests/qa-nhap-lai-anh.test.ts`

### TC-RIMG-005 – Hồi quy: khác giờ vẫn là hai dòng; OCR lệch giờ vẫn bị loại; nối dòng nhập tay không đếm hai lần
- **Liên kết**: BR-RIMG-07, BR-RIMG-08, AC-RIMG-06, AC-RIMG-07
- **Loại**: Integration | **Ưu tiên**: P2
- **Tiền điều kiện**: tài khoản VCB `acc-vcb-test`, DB trống cho mỗi ca (bảng dữ liệu).
- **Dữ liệu test**:
  | Ca | Dòng đang có | Ảnh đọc lại | Kỳ vọng |
  |---|---|---|---|
  | a | -50.000 lúc 09:00:00, dư 1.000.000→950.000 | -50.000 lúc 15:00:00, dư 950.000→900.000, cùng ngày | `added = 1`, tổng 2 dòng |
  | b | -50.000 lúc 12:39:10, dư 950.000 | -50.000 lúc 12:59:10 (OCR lệch giờ, cùng ngày, cùng dư 950.000) | `added = 0`, `duplicates = 1`, tổng 1 dòng |
  | c | dòng nhập tay -200.000 hôm qua 20:00 (`categoryManual`) | ảnh -200.000 hôm nay 08:00 (≤ 24 giờ) | nối: 1 dòng, lấy giờ/số dư/nội dung từ ảnh, giữ danh mục tay, không thêm dòng mới |
- **Các bước**: dựng dữ liệu "đang có", chạy `importParsed` với dòng ảnh của từng ca.
- **Kết quả mong đợi**: như cột Kỳ vọng; `totals` ca c chỉ tính 200.000 một lần.
- **Tự động hoá**: vitest `tests/qa-nhap-lai-anh.test.ts`

### TC-RIMG-006 – Đọc lại bị từ chối (số TK khác): 0 thay đổi, hash giữ nguyên
- **Liên kết**: BR-RIMG-02, BR-RIMG-04, BR-RIMG-12, AC-RIMG-09
- **Loại**: Integration | **Ưu tiên**: P1
- **Tiền điều kiện**: TC-001 đã nhập vào `acc-vcb-test` (số 0011223344); `images` có `hash H` với `importedAt = t0`.
- **Dữ liệu test**: ảnh đọc lại có số TK 5566778899 (khác), cùng 3 giao dịch; thêm ca ảnh lẫn hai số TK.
- **Các bước**: `importParsed(db, parsedKhacSo, 'acc-vcb-test')` (mong bị từ chối), kiểm DB.
- **Kết quả mong đợi**: ném lỗi/từ chối đúng thông báo hiện có của app (xem `importer.ts`); số dòng và `totals` không đổi; `images` vẫn 1 bản ghi `importedAt = t0` (UI không được `put` khi `importParsed` lỗi: tester xác nhận ở TC-RIMG-010 nếu chạy được).
- **Tự động hoá**: vitest `tests/qa-nhap-lai-anh.test.ts`

### TC-RIMG-007 – Hạn chế đã biết: nhập lại vế đã xoá của cặp chuyển nội bộ không tự ghép lại
- **Liên kết**: Hạn chế Q2 (quyết định cuối)
- **Loại**: Integration | **Ưu tiên**: P2
- **Tiền điều kiện**: hai tài khoản ảnh A (VCB) và B (BIDV); đã nhập hai vế -500.000 ở A và +500.000 ở B cách nhau 2 phút, được `pairInternalTransfers` ghép (cả hai `chuyen-noi-bo`, có `transferPeer`).
- **Các bước**:
  1. Xoá vế ở A (`deleteTransaction`): vế B trở thành thu thường, `categoryManual: true`.
  2. Nhập lại ảnh vế A vào tài khoản A.
- **Kết quả mong đợi**: vế A được thêm lại (`added = 1`) nhưng **không** ghép với vế B (không có `transferPeer`, danh mục là mục dự phòng/gợi ý, không phải `chuyen-noi-bo`); không có giao dịch mồ côi `transferPeer`; ghi nhận trong báo cáo là hành vi đã biết (không báo lỗi). Bonus: nếu vế A trước đó có danh mục tay/người (Vay nợ) thì dòng mới dùng danh mục gợi ý.
- **Tự động hoá**: vitest `tests/qa-nhap-lai-anh.test.ts`

### TC-RIMG-008 – Giao diện: chọn ảnh đã nhập thì hiện hộp "Ảnh này đã nhập trước đó. Vẫn nhập lại?"; cùng ảnh hai lần trong một lần chọn thì không hỏi
- **Liên kết**: BR-RIMG-01, BR-RIMG-03, AC-RIMG-03
- **Loại**: UI-Browser (390×844) | **Ưu tiên**: P1
- **Tiền điều kiện**: tài khoản VCB đã tạo; ảnh `samples/IMG_*.PNG` (ảnh VCB, chỉ dùng cục bộ) đã nhập một lần thành công (hash đã trong `images`); ghi số giao dịch hiện có.
- **Các bước**:
  1. Tổng quan → **🏦 Nhập từ ảnh** → chọn tài khoản VCB → **Chọn ảnh chụp màn hình** → chọn lại cùng ảnh. Cài trước `window.confirm` bắt lại nội dung và trả `false`.
  2. Làm mới, chọn một ảnh **chưa nhập** hai lần trong cùng một lần chọn (file input nhiều file, cùng file lặp).
- **Kết quả mong đợi**: Bước 1: `confirm` được gọi đúng 1 lần với nội dung "Ảnh này đã nhập trước đó. Vẫn nhập lại?" (trước khi có thanh tiến trình OCR). Bước 2: ảnh thứ hai hiện "Ảnh này đã có trong lần chọn" và `confirm` **không** được gọi cho nó.
- **Tự động hoá**: browser

### TC-RIMG-009 – Giao diện: Huỷ thì bỏ qua ảnh, không OCR, dữ liệu không đổi
- **Liên kết**: BR-RIMG-01, AC-RIMG-02
- **Loại**: UI-Browser (390×844) | **Ưu tiên**: P1
- **Tiền điều kiện**: như TC-008; ghi số dòng giao dịch, số dư tài khoản, `importedAt` của ảnh (đọc qua DevTools/IndexedDB).
- **Các bước**: chọn lại ảnh đã nhập; ở hộp hỏi bấm **Huỷ** (`confirm` trả `false`).
- **Kết quả mong đợi**: dòng của ảnh chuyển sang trạng thái "Bỏ qua" (không có thanh tiến trình/"Đang đọc"); worker OCR không chạy (không có mạng/tác vụ Tesseract mới); số dòng, số dư, `images.importedAt` không đổi; màn kết quả không báo "mới/bổ sung" nào. Nội dung thông báo ở trạng thái bỏ qua do code quyết định, ghi lại để đối chiếu.
- **Tự động hoá**: browser

### TC-RIMG-010 – Giao diện: đồng ý thì OCR lại, lấy lại dòng đã xoá, trùng thì "trùng (bỏ qua)", ghi lại hash
- **Liên kết**: BR-RIMG-02, BR-RIMG-04, BR-RIMG-05, AC-RIMG-01, AC-RIMG-10
- **Loại**: UI-Browser (390×844) | **Ưu tiên**: P1
- **Tiền điều kiện**: như TC-008; ảnh có ≥ 3 giao dịch; xoá thủ công 1 giao dịch của ảnh (Giao dịch → mở dòng → Xoá). Ghi số dòng N và `totals` trước khi nhập lại.
- **Các bước**:
  1. Chọn lại ảnh, ở hộp hỏi bấm **OK**.
  2. Chờ OCR xong; đọc màn kết quả.
  3. Mở danh sách giao dịch kiểm tra; chọn lại ảnh lần nữa, bấm **OK**, kiểm kết quả.
- **Kết quả mong đợi**: Bước 2: "1 mới", số còn lại tính "trùng (bỏ qua)", không có danh sách dòng trùng hay nút "Vẫn thêm"; giao dịch đã xoá xuất hiện lại. Bước 3: số dòng = N ban đầu (không đếm hai lần), `totals` như ban đầu, và lần chọn thứ ba lại hiện hộp hỏi (ảnh vẫn là "đã nhập", hash được ghi lại); lần này "0 mới, tất cả trùng".
- **Tự động hoá**: browser

## 4. Dữ liệu test dùng chung
- **Tài khoản**: `acc-vcb-test` (Vietcombank, số TK giả 0011223344, `initialBalance` 1.000.000); `acc-tcb-test` (Techcombank, số giả 9988776655); `acc-gen-test` (ngân hàng không có bộ đọc riêng, không số TK); BIDV `acc-bidv-test` (số giả 1122334455, cho TC-007).
- **Danh mục**: mặc định của app (`an-uong`, `chuyen-noi-bo`, `chuyen-khoan-di`, `nhan-tien`, `vay-no`).
- **Chuỗi OCR VCB ẩn danh (mẫu, chuỗi số dư khớp: 1.000.000 − 50.000 = 950.000; − 30.000 = 920.000; + 200.000 = 1.120.000)**: tạo theo đúng định dạng thẻ VCB của `tests/fixtures/` (số TK 0011223344; nội dung "CT DEN:123456 TEST NGUOI A chuyen tien"; mã Ref giả). Ba thẻ:
  - 10:15:20 ngày 10/12/2026, -50.000 VND, SD 950.000
  - 11:20:45 ngày 10/12/2026, -30.000 VND, SD 920.000
  - 14:05:10 ngày 10/12/2026, +200.000 VND, SD 1.120.000
- **Chuỗi dán chữ (TC-003)**: 3 SMS giả, ví dụ "TK ***4321 -50,000VND luc 10-12-2026 10:15. SD: 950,000VND", "... -30,000VND luc 10-12-2026 11:20. SD: 920,000VND", "... +200,000VND luc 10-12-2026 14:05. SD: 1,120,000VND".
- **Ảnh thật cho UI-Browser**: `samples/IMG_*.PNG` (tham chiếu theo đường dẫn, không đưa nội dung vào tài liệu).
- Không dùng dữ liệu cá nhân thật. Đặt `webcrypto` như `tests/qa-nhap-anh-chong-trung.test.ts` nếu cần `hashFile`.
