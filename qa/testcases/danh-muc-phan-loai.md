# Test case: Danh mục, phân loại tự động và luật học (`danh-muc-phan-loai`)

## 1. Phạm vi
- Tài liệu BA nguồn: `qa/ba/danh-muc-phan-loai.md`, gồm mục "Quyết định của người dùng" (17/12/2026).
- Đang kiểm: app sau khi code xong các quyết định, **DB v7** (bỏ ràng buộc duy nhất của `rules.pattern`), file sao lưu có `dbVersion` 1 đến 7.
- Quy ước: **QĐ1** bỏ "Chuyển giữa tài khoản" khỏi ô chọn của sheet sửa (trừ dòng đang ở mục đó); **QĐ2** luật học duy nhất theo (`pattern`, `direction`), luật có sẵn không bị biến thành luật học; **QĐ3** luật học không chiều trỏ tới kind `transfer` thì không áp dụng; **QĐ5** luật `atm`/`rut tien` không áp dụng khi nội dung có từ "phi". QĐ4 chưa làm nên không test.
- Khi BA cũ mâu thuẫn quyết định thì theo quyết định: AC-CAT-15 (ghi đè luật ngược chiều) và BR-CAT-10 (1 luật/pattern, ghi đè luật có sẵn) được thay bằng hành vi QĐ2, kiểm trong TC-DMPL-004/005.
- Các hàm lõi chưa rõ chữ ký: tester đọc `src/core/categorize.ts`, `learn.ts`, `categoryEdit.ts`, `importer.ts` để gọi đúng.

## 2. Ma trận truy vết
| BR/AC | TC |
|---|---|
| BR-CAT-01, AC-13 | 012 |
| BR-CAT-02 | 015 |
| BR-CAT-03, AC-07 | 003 |
| BR-CAT-04, AC-01 | 001, 003 |
| BR-CAT-05, AC-02 | 002 |
| BR-CAT-06, AC-03 | 002, 001 |
| BR-CAT-07, AC-05 | 008 |
| BR-CAT-08, AC-04 | 004 |
| BR-CAT-09, AC-06 | 009, 019 |
| BR-CAT-10, AC-15 (theo QĐ2) | 004, 005, 016, 018 |
| BR-CAT-11, 12, AC-08 | 010 |
| BR-CAT-13, AC-09 | 011, 019 |
| BR-CAT-14, 15, AC-10 | 012 |
| BR-CAT-16, 17, AC-11, 12 | 013 |
| BR-CAT-18 | 012 |
| BR-CAT-19 | 020 |
| BR-CAT-20, AC-14 | 017 |
| BR-CAT-21 | 019 |
| QĐ1 | 019 |
| QĐ2 | 004, 005, 016, 018, 020 |
| QĐ3 | 006 |
| QĐ5 | 007 |

Cố ý không test: câu chữ giao diện cũ "VCB" ở Cài đặt (rủi ro hiển thị, không phải logic; ghi cho phiên chính); tên danh mục trùng (cho phép, chỉ UX).

## 3. Danh sách test case

### TC-DMPL-001 – Mục dự phòng theo chiều tiền
- **Liên kết**: BR-CAT-04, BR-CAT-06, AC-CAT-01
- **Loại**: Unit | **Ưu tiên**: P1
- **Tiền điều kiện**: không luật nào khớp.
- **Dữ liệu test**: bảng (counterparty, memo, amount): ("", "ZZZ QQQ", -50000), ("", "ZZZ QQQ", +50000), ("", "ZZZ QQQ", 0).
- **Các bước**: gọi `suggestCategory` cho từng dòng.
- **Kết quả mong đợi**: -50000 → `chuyen-khoan-di`; +50000 → `nhan-tien`; 0 → `nhan-tien` (số tiền >= 0 là chiều vào). Kết quả luôn cùng chiều (BR-04).
- **Tự động hoá**: vitest `tests/qa-danh-muc-phan-loai.test.ts`

### TC-DMPL-002 – Khớp nguyên cụm và thứ tự ưu tiên
- **Liên kết**: BR-CAT-05, BR-CAT-06, AC-CAT-02, AC-CAT-03
- **Loại**: Unit | **Ưu tiên**: P2
- **Tiền điều kiện**: luật có sẵn `shopee`→`mua-sam`, `com`→`an-uong`, `grab`→`di-chuyen`; luật học `grab food`→`an-uong` (chiều `out`).
- **Dữ liệu test**: memo "SHOPEE.COM" (-120000); "COMBO" (-80000); "AN COM TRUA" (-45000); "GRAB FOOD HN" (-60000); "grab bike" (-30000); "NGUYEN VAN COM" (-1).
- **Các bước**: gọi `suggestCategory`.
- **Kết quả mong đợi**: `mua-sam`; `chuyen-khoan-di` (không khớp "com"); `an-uong`; `an-uong` (luật học thắng và pattern dài hơn); `di-chuyen`; `an-uong` (từ nguyên "com" khớp, chấp nhận, ghi nhận rủi ro khớp nhầm).
- **Tự động hoá**: vitest

### TC-DMPL-003 – `transferAllowed` và gợi ý transfer đúng chiều
- **Liên kết**: BR-CAT-03, BR-CAT-04, AC-CAT-07
- **Loại**: Unit | **Ưu tiên**: P1
- **Dữ liệu test**: bảng (categoryId, source, amount) → cho phép: (`rut-tien-mat`, bank, -1) có; (`rut-tien-mat`, bank, +1) không; (`rut-tien-mat`, cash, -1) không; (`nop-tien-mat`, bank, 0) có; (`nop-tien-mat`, bank, -1) không; (`chuyen-noi-bo`, bank, ±) có; (`chuyen-noi-bo`, cash) không; (`thu-chi-ho`/`vay-no`, mọi nguồn, ±) có.
- **Các bước**: 1) gọi `transferAllowed` theo bảng; 2) gọi `suggestCategory` với memo "NOP TIEN" cho +1000000 và -1000000 (nguồn bank).
- **Kết quả mong đợi**: đúng bảng; +1000000 → `nop-tien-mat`; -1000000 **không** phải `nop-tien-mat` (→ `chuyen-khoan-di`).
- **Tự động hoá**: vitest

### TC-DMPL-004 – Luật học theo chiều, mỗi đối tác hai luật (QĐ2)
- **Liên kết**: BR-CAT-08, BR-CAT-10 (QĐ2), AC-CAT-04, AC-CAT-15 (QĐ2)
- **Loại**: Integration | **Ưu tiên**: P1
- **Tiền điều kiện**: DB giả v7, tài khoản bank; giao dịch từ ảnh có `dedupeKey`.
- **Dữ liệu test**: đối tác "NGUYEN VAN A" (khoá `nguyen van a`); dòng ra -200000 đã học → `an-uong`; dòng vào +200000 học → `thu-chi-ho`.
- **Các bước**: 1) `learnCategory` cho dòng -200000 → `an-uong`. 2) `learnCategory` cho dòng +200000 → `thu-chi-ho`. 3) Đọc bảng `rules` theo pattern `nguyen van a`. 4) Nhập ảnh có dòng -200000 và dòng +200000 cùng đối tác. 5) Tính tổng chi tháng.
- **Kết quả mong đợi**: bước 3 có **đúng 2 luật** (`out`→`an-uong`, `in`→`thu-chi-ho`, `learned=true`). Bước 4: dòng ra = `an-uong`, dòng vào = `thu-chi-ho`. Dòng ra vẫn nằm trong tổng chi (200000). Học lại cùng (pattern, chiều) thì ghi đè, vẫn 2 luật (không thành 3). Trường hợp chỉ học chiều vào (không có luật ra): dòng -200000 mới không thành `thu-chi-ho` (AC-CAT-04).
- **Tự động hoá**: vitest

### TC-DMPL-005 – Học trùng pattern luật có sẵn: giữ luật có sẵn (QĐ2)
- **Liên kết**: BR-CAT-10 (QĐ2), BR-CAT-06
- **Loại**: Integration | **Ưu tiên**: P1
- **Tiền điều kiện**: luật có sẵn `grab`→`di-chuyen` (`learned=false`, không chiều).
- **Các bước**: 1) học "GRAB" -30000 → `an-uong`. 2) đọc `rules` có pattern `grab`. 3) xoá luật học `grab` (như nút "Xoá" ở "Phân loại đã học"). 4) gợi ý lại memo "GRAB" -30000.
- **Kết quả mong đợi**: bước 2 có 2 dòng: luật có sẵn `learned=false`→`di-chuyen` nguyên vẹn và luật học `out`→`an-uong`. Trước bước 3 gợi ý = `an-uong` (luật học thắng). Sau bước 3 gợi ý = `di-chuyen` (luật có sẵn **không mất vĩnh viễn**).
- **Tự động hoá**: vitest

### TC-DMPL-006 – Luật học không chiều trỏ tới transfer không áp dụng (QĐ3)
- **Liên kết**: QĐ3, BR-CAT-04
- **Loại**: Unit | **Ưu tiên**: P1
- **Tiền điều kiện**: chèn trực tiếp luật học **không** có `direction`: `bob`→`thu-chi-ho`, `carl`→`vay-no`, `dan`→`an-uong`, `eva`→`luong`.
- **Dữ liệu test**: memo "BOB" ±100000; "CARL" ±100000; "DAN" -50000; "EVA" +9000000.
- **Các bước**: `suggestCategory` cho từng dòng; sau đó đọc lại bảng `rules`.
- **Kết quả mong đợi**: "BOB" và "CARL" cả hai chiều → mục dự phòng (`chuyen-khoan-di`/`nhan-tien`), **không** transfer, nên khoản chi -100000 vẫn tính chi; "DAN" → `an-uong`; "EVA" → `luong` (chi/thu vẫn áp dụng như cũ). Bảng `rules` không bị đổi (xử lý lúc áp dụng). Luật học **có** chiều trỏ `thu-chi-ho` vẫn áp dụng đúng chiều.
- **Tự động hoá**: vitest

### TC-DMPL-007 – Luật `atm`/`rut tien` bỏ qua khi có "phi" (QĐ5)
- **Liên kết**: QĐ5, BR-CAT-05, BR-CAT-02
- **Loại**: Unit + Integration | **Ưu tiên**: P1
- **Dữ liệu test**: bảng (memo, amount) → kỳ vọng: ("RUT TIEN ATM", -2000000) → `rut-tien-mat`; ("PHI RUT TIEN ATM 3.300", -3300) → không `rut-tien-mat` (→ `chuyen-khoan-di`); ("PHÍ RÚT TIỀN ATM", -3300) có dấu → như trên; ("ATM", -500000) → `rut-tien-mat`; ("PHIM ATM", -100000) → `rut-tien-mat` ("phim" không phải nguyên từ "phi"); ("RUT TIEN ATM PHI", -3300) → không `rut-tien-mat`.
- **Các bước**: 1) `suggestCategory` theo bảng. 2) nhập ảnh có hai dòng "RUT TIEN ATM" -2000000 và "PHI RUT TIEN ATM" -3300, tính tổng chi.
- **Kết quả mong đợi**: đúng bảng; tổng chi tháng = 3300 (phí tính chi, rút tiền mặt bị loại).
- **Tự động hoá**: vitest

### TC-DMPL-008 – `chuyen-noi-bo` không được học, không được gợi ý
- **Liên kết**: BR-CAT-07, AC-CAT-05
- **Loại**: Unit | **Ưu tiên**: P1
- **Dữ liệu test**: dòng từ ảnh -300000 đối tác "TRAN B"; thêm luật học chèn tay `tran b`→`chuyen-noi-bo` (dữ liệu bẩn).
- **Các bước**: 1) `learnCategory(dòng, 'chuyen-noi-bo')`; đếm `rules` trước/sau. 2) `suggestCategory` cho "TRAN B" -300000 khi có luật chèn tay.
- **Kết quả mong đợi**: 1) trả `false`, `rules` không đổi. 2) kết quả không bao giờ là `chuyen-noi-bo` (dự phòng/luật khác).
- **Tự động hoá**: vitest

### TC-DMPL-009 – Điều kiện của khoá học
- **Liên kết**: BR-CAT-09, AC-CAT-06
- **Loại**: Unit | **Ưu tiên**: P2
- **Dữ liệu test**: (a) có counterparty "LE C" → khoá `le c`; (b) không counterparty, memo "THANH TOAN 0123 HOA DON THANG 5" → 3 từ đầu bỏ từ toàn số/`thang`/`nam`/`ngay`; (c) `partial=true` không counterparty; (d) memo "CT TU 9999 CHUYEN TIEN" không counterparty; (e) khoá 2 ký tự ("AB"); (f) dòng nhập tay (không `dedupeKey`).
- **Các bước**: gọi hàm tạo khoá học (`learnKey` hoặc tương đương) và `learnCategory`.
- **Kết quả mong đợi**: (a) `le c`; (b) khoá theo quy tắc, không chứa "0123"/"thang"; (c), (d), (e), (f) không có khoá, không tạo luật.
- **Tự động hoá**: vitest

### TC-DMPL-010 – Nhập ảnh bổ sung nội dung không đổi dòng đã sửa tay/chuyển nội bộ/ẩn
- **Liên kết**: BR-CAT-11, BR-CAT-12, BR-CAT-13, AC-CAT-08
- **Loại**: Integration | **Ưu tiên**: P1
- **Tiền điều kiện**: 3 dòng từ ảnh có memo bị cắt (`partial`), cùng ngày: R1 `categoryManual` → `an-uong`; R2 `chuyen-noi-bo` (đã ghép cặp); R3 không manual → `chuyen-khoan-di`.
- **Các bước**: nhập ảnh thứ hai chứa cùng 3 giao dịch với memo đầy đủ có "RUT TIEN ATM" (không có "phi"); ẩn `an-uong` rồi lặp lại cho một dòng R4 thuộc mục ẩn.
- **Kết quả mong đợi**: memo cả 3 được bổ sung; R1 vẫn `an-uong`; R2 vẫn `chuyen-noi-bo`; R4 giữ mục ẩn; R3 được gợi ý lại → `rut-tien-mat` (hành vi hiện có; ghi nhận rủi ro đổi tổng tháng cũ). Không có giao dịch thêm mới (số dòng không đổi).
- **Tự động hoá**: vitest

### TC-DMPL-011 – Danh mục ẩn: không gợi ý, vẫn tính tổng
- **Liên kết**: BR-CAT-13, AC-CAT-09
- **Loại**: Integration | **Ưu tiên**: P1
- **Tiền điều kiện**: luật `highlands`→`cafe`; 1 giao dịch cũ -30000 ở `cafe`.
- **Các bước**: 1) `setCategoryHidden(cafe, true)`. 2) nhập ảnh -45000 memo "HIGHLANDS". 3) tính tổng chi tháng. 4) `setCategoryHidden(cafe, false)`, nhập ảnh khác -45000 memo "HIGHLANDS 2" (giờ khác).
- **Kết quả mong đợi**: 2) dòng mới = `chuyen-khoan-di`; giao dịch cũ vẫn `cafe`. 3) tổng chi = 30000 + 45000. 4) dòng mới = `cafe`.
- **Tự động hoá**: vitest

### TC-DMPL-012 – Ẩn/xoá/sửa danh mục: quy tắc bất biến
- **Liên kết**: BR-CAT-01, 14, 15, 18, AC-CAT-10, AC-CAT-13
- **Loại**: Unit | **Ưu tiên**: P2
- **Dữ liệu test**: danh mục `vay-no`, `chuyen-noi-bo`, `chuyen-khoan-di`, `nhan-tien`, `an-uong`, `luong`, và một mục tự tạo `acc-x`.
- **Các bước**: 1) `setCategoryHidden` cho từng mục. 2) `deleteCategory` cho `an-uong` và `acc-x` (trống). 3) `updateCategory` `luong` tên "  " rồi tên "Lương chính" icon "". 4) `updateCategory` `vay-no` đổi tên/icon. 5) thử truyền `kind` khác.
- **Kết quả mong đợi**: 1) từ chối với 4 mục transfer/dự phòng; `an-uong`, `luong`, `acc-x` ẩn/hiện được. 2) `an-uong` bị từ chối (còn nguyên); `acc-x` xoá được. 3) lỗi "Tên danh mục không được trống."; tên hợp lệ lưu, icon cũ giữ, `kind` vẫn `income`. 4) đổi được. 5) `kind` không đổi.
- **Tự động hoá**: vitest

### TC-DMPL-013 – Xoá danh mục tự tạo có dữ liệu
- **Liên kết**: BR-CAT-16, BR-CAT-17, AC-CAT-11, AC-CAT-12, BR-CAT-02
- **Loại**: Integration | **Ưu tiên**: P1
- **Tiền điều kiện**: mục chi tự tạo X: 3 giao dịch (một `categoryManual`), 1 luật, 1 khoản cố định, ngân sách 1.000.000; mục Y chi tự tạo đã ẩn; mục Z thu.
- **Các bước**: 1) xoá X với mục đích Z, Y(ẩn), X, id không tồn tại, không chọn. 2) xoá X với `an-uong`. 3) xoá mục tự tạo W (không dữ liệu, có 1 luật) không mục đích. 4) mô phỏng lỗi giữa transaction (ví dụ khoản cố định ghi lỗi) rồi xoá.
- **Kết quả mong đợi**: 1) mọi trường hợp báo lỗi, dữ liệu không đổi. 2) 3 giao dịch + luật + khoản cố định chuyển sang `an-uong`, `categoryManual` giữ, ngân sách X mất, tổng chi tháng không đổi. 3) W và luật của nó bị xoá. 4) rollback, mọi thứ còn nguyên.
- **Tự động hoá**: vitest

### TC-DMPL-015 – Danh mục transfer bị loại khỏi tổng
- **Liên kết**: BR-CAT-02
- **Loại**: Integration | **Ưu tiên**: P1
- **Dữ liệu test**: tháng có: chi `an-uong` -100000; `thu-chi-ho` -500000; `vay-no` +200000 (person "X"); `rut-tien-mat` -1000000; `luong` +10000000.
- **Các bước**: 1) tính tổng thu/chi. 2) đổi tên `thu-chi-ho`, rồi (lập lại) ẩn `an-uong`; tính lại. 3) `chuyen-noi-bo` một vế -700000, tính lại.
- **Kết quả mong đợi**: tổng chi = 100000, tổng thu = 10000000 ở mọi bước (ẩn/đổi tên không đổi tổng; transfer luôn bị loại). Sổ nợ X = -200000 theo `loanBalances` (không bị ảnh hưởng).
- **Tự động hoá**: vitest

### TC-DMPL-016 – Nâng cấp DB v6 lên v7 (bỏ unique `pattern`)
- **Liên kết**: QĐ2, BR-CAT-20
- **Loại**: Integration | **Ưu tiên**: P1
- **Tiền điều kiện**: tạo DB `money-trail` v6 bằng fake-indexeddb với: 19 danh mục (một đổi tên, một ẩn), 47 luật có sẵn, 3 luật học (một có `direction`, một không), giao dịch, tài khoản.
- **Các bước**: 1) mở bằng bản mới (v7). 2) đếm lại mọi bảng; đọc rules. 3) thêm 2 luật cùng `pattern` khác `direction`. 4) thêm 2 luật trùng cả (`pattern`, `direction`) qua đường học.
- **Kết quả mong đợi**: không mất/đổi dòng nào ở mọi bảng (danh mục tên/ẩn giữ nguyên; luật học có/không chiều giữ nguyên); bước 3 thành công (không `ConstraintError`); bước 4 chỉ còn 1 luật (ghi đè bởi `learnCategory`). Tên DB vẫn `money-trail`.
- **Tự động hoá**: vitest

### TC-DMPL-017 – Nâng cấp/khôi phục cũ: chỉ thêm danh mục còn thiếu
- **Liên kết**: BR-CAT-20, AC-CAT-14
- **Loại**: Integration | **Ưu tiên**: P1
- **Tiền điều kiện**: (a) DB v1 và (b) file sao lưu `dbVersion` 1, 2, 3 chỉ có 12 danh mục cũ; `an-uong` đổi tên "Ăn", `cafe` ẩn, 1 luật học đã xoá.
- **Các bước**: 1) mở DB v1 bằng bản mới. 2) nhập từng file sao lưu. 3) đọc `categories` và `rules`.
- **Kết quả mong đợi**: đủ 19 danh mục mặc định; "Ăn" và `cafe` ẩn giữ nguyên; danh mục thêm mới không ẩn; file `dbVersion` ≥ 2 thì luật có sẵn đã xoá vẫn bị xoá; `dbVersion` < 2 được thêm luật có sẵn còn thiếu. Lỗi giữa chừng khi nhập: dữ liệu cũ còn nguyên.
- **Tự động hoá**: vitest

### TC-DMPL-018 – Sao lưu và khôi phục luật nhiều chiều
- **Liên kết**: QĐ2, BR-CAT-08, BR-CAT-10
- **Loại**: Integration | **Ưu tiên**: P1
- **Tiền điều kiện**: DB v7 có luật có sẵn `grab`, luật học `grab` (`out`) và `grab` (`in`), danh mục ẩn `cafe`, luật học không chiều.
- **Các bước**: 1) `exportBackup`. 2) xoá sạch DB (hoặc dùng DB mới có dữ liệu khác). 3) `importBackup`. 4) đọc `rules`, `categories`. 5) nhập file sao lưu v6 cũ có luật trùng pattern một dòng (do cũ không chiều).
- **Kết quả mong đợi**: 3 luật `grab` được phục hồi đủ cả `learned`, `direction`, `categoryId`; `hidden` của `cafe` giữ; luật không chiều vẫn không chiều. File v6 khôi phục được không lỗi.
- **Tự động hoá**: vitest

### TC-DMPL-019 – Ô chọn danh mục trong sheet sửa (QĐ1) và form khác
- **Liên kết**: QĐ1, BR-CAT-13, BR-CAT-21, BR-CAT-09
- **Loại**: UI-Browser (390×844) | **Ưu tiên**: P1
- **Tiền điều kiện**: dữ liệu mẫu có: giao dịch ngân hàng A -50000 `chuyen-khoan-di`; giao dịch B thuộc `chuyen-noi-bo` (cặp ghép); giao dịch C thuộc `cafe` đã ẩn; giao dịch D `partial` không đối tác.
- **Các bước**: 1) Mở A → mở ô chọn danh mục. 2) Mở B → ô chọn. 3) Mở C → ô chọn; sau đó mở A lần nữa. 4) Mở D, đổi sang `an-uong`. 5) Tab Nhập tay → ô chọn danh mục; Cài đặt → khoản cố định → ô chọn.
- **Kết quả mong đợi**: 1) **không** có "Chuyển giữa tài khoản"; có Chi + Rút tiền mặt/Thu chi hộ/Vay nợ hợp lệ. 2) B vẫn thấy "Chuyển giữa tài khoản" (giá trị hiện tại). 3) C thấy `cafe` ẩn (giá trị hiện tại), A không có `cafe`. 4) không hiện ô "Nhớ…". 5) không có "Chuyển giữa tài khoản".
- **Tự động hoá**: browser

### TC-DMPL-020 – Luồng học luật trên giao diện, hai chiều
- **Liên kết**: QĐ2, BR-CAT-08, BR-CAT-09, BR-CAT-11
- **Loại**: UI-Browser (390×844) | **Ưu tiên**: P1
- **Tiền điều kiện**: dữ liệu mẫu có giao dịch từ ảnh -200000 và +200000 cùng đối tác "NGUYEN VAN A" (ẩn danh).
- **Các bước**: 1) Mở dòng -200000, chọn "Ăn uống", giữ ô "Nhớ" bật → Lưu. 2) Mở dòng +200000, chọn "Thu chi hộ", giữ "Nhớ" → Lưu. 3) Cài đặt → "🧠 Phân loại đã học". 4) Nhập thêm (ảnh/dán chữ mẫu) hai dòng mới cùng đối tác, chiều ra và vào.
- **Kết quả mong đợi**: 1-2) cả hai dòng mang `categoryManual`. 3) hiện **hai** luật cho "nguyen van a" (ra → Ăn uống, vào → Thu chi hộ). 4) dòng ra → Ăn uống, dòng vào → Thu chi hộ; xoá một luật chỉ mất luật đó. Thêm danh mục tự tạo mới với tên rỗng: bấm "Thêm" không làm gì; kiểm tra loại chỉ có Chi/Thu (BR-CAT-19).
- **Tự động hoá**: browser

## 4. Dữ liệu test dùng chung
- **Số TK giả**: `9704000001`, `9704000002` (ẩn danh). Ví: `cash`.
- **Chuỗi OCR/dán chữ mẫu** (ẩn danh, dạng thẻ VCB): `Nguyen Van A chuyen tien an trua` `-200,000 VND` số dư `5,000,000 → 4,800,000`; dòng vào `+200,000 VND` số dư `4,800,000 → 5,000,000` (số dư trước + số tiền = số dư sau). Dùng thêm: "PHI RUT TIEN ATM 3.300" (số dư 4,800,000 → 4,796,700), "RUT TIEN ATM" -2,000,000.
- **Danh mục tự tạo**: X (chi, `acc-x`), Y (chi, ẩn), Z (thu), W (chi, không dữ liệu).
- **Luật học**: `grab food`→`an-uong` (`out`), `nguyen van a` hai chiều, luật cũ không chiều `bob`/`carl`/`dan`/`eva`.
- Tham chiếu ảnh cho UI-Browser nếu cần OCR: `samples/IMG_*.PNG` (chỉ trỏ đường dẫn, không chép nội dung).
