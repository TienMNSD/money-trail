# Test case: Tổng quan, báo cáo, ngân sách, so sánh tháng (`bao-cao-ngan-sach`)

## 1. Phạm vi
- Tài liệu BA nguồn: `qa/ba/bao-cao-ngan-sach.md`, gồm cả mục **"Quyết định của người dùng (17/12/2026)"**. Các test dưới đây mô tả hành vi **mong muốn** sau quyết định; BR/AC mâu thuẫn thì theo quyết định:
  - **Q1 (chi ròng)** thay thế BR-RPT-02 và AC-RPT-03 (hành vi cũ "tiền vào trong danh mục chi là Thu" không còn đúng).
  - **Q2** sửa BR-RPT-09, BR-RPT-15 và AC-RPT-06: "1tr5" = 1.500.000, nên "2tr5" lưu 2.500.000 chứ không xoá; hạn mức không đọc được thì giữ giá trị cũ và báo lỗi; chỉ ô trống mới xoá.
  - **Q3** sửa BR-RPT-06/08 và AC-RPT-04: chi = hạn mức hiện "Đã dùng hết", không đỏ, không "Vượt 0 ₫".
  - **Q4**: Báo cáo không hiện chip tài khoản ẩn; Thu/Chi và Ngân sách ở Tổng quan vẫn tính tài khoản ẩn (BR-RPT-04 giữ nguyên).
  - **Q5**: tự chuyển sang tháng mới khi app quay lại từ nền (`visibilitychange`), chỉ khi người dùng đang xem "tháng hiện tại cũ".
- Phiên bản đang kiểm: app hiện tại trên `main`, DB Dexie v6 (không đổi schema; bảng `budgets` `{id, limit}`).
- Giả định của người thiết kế (cần dev xác nhận, ghi trong TC liên quan):
  - Chi đúng bằng hạn mức: thanh ở trạng thái `near` (không `over`), chữ "Đã dùng hết" không đỏ.
  - Thông báo lỗi hạn mức không đọc được: kiểm bằng sự có mặt của một thông báo lỗi hiển thị cạnh ô (tester ghi lại nguyên văn), không chốt chuỗi.
  - Logic tháng mặc định/chuyển tháng (Q5) được tách thành hàm thuần hoặc kiểm bằng test component để vitest chạy được; nếu không tách được thì TC-RPT-018 chuyển sang manual.
- Tên file vitest gợi ý: `tests/qa-bao-cao-ngan-sach.test.ts` (dùng chung cho các TC vitest).

## 2. Ma trận truy vết
| BR/AC | TC |
|---|---|
| BR-RPT-01, AC-RPT-01 | TC-RPT-001, TC-RPT-019 |
| BR-RPT-02 (thay bởi Q1), AC-RPT-03 (thay bởi Q1) | TC-RPT-003, TC-RPT-004 |
| BR-RPT-03, AC-RPT-02 | TC-RPT-002 |
| BR-RPT-04 | TC-RPT-001, TC-RPT-014 |
| BR-RPT-05, AC-RPT-13 | TC-RPT-015 |
| BR-RPT-06, BR-RPT-08, AC-RPT-04 (sửa bởi Q3) | TC-RPT-006, TC-RPT-018 |
| BR-RPT-07, AC-RPT-05 | TC-RPT-005 |
| BR-RPT-09, AC-RPT-06 (sửa bởi Q2) | TC-RPT-008, TC-RPT-018 |
| BR-RPT-10, AC-RPT-07, AC-RPT-08 | TC-RPT-010, TC-RPT-011 |
| BR-RPT-11, AC-RPT-09 | TC-RPT-012, TC-RPT-004 |
| BR-RPT-12, AC-RPT-10 | TC-RPT-013, TC-RPT-019 |
| BR-RPT-13, BR-RPT-14, BR-RPT-15, AC-RPT-11 | TC-RPT-007 |
| BR-RPT-16, AC-RPT-12 | TC-RPT-016, TC-RPT-020 |
| BR-RPT-17, AC-RPT-14 | TC-RPT-017 |
| Q1 | TC-RPT-003, TC-RPT-004, TC-RPT-005 |
| Q2 | TC-RPT-007, TC-RPT-008, TC-RPT-018 |
| Q3 | TC-RPT-006, TC-RPT-018 |
| Q4 | TC-RPT-014, TC-RPT-019 |
| Q5 | TC-RPT-009, TC-RPT-020 |

Cố ý không test: biểu đồ "Chi theo ngày" (trung bình/ngày cao nhất) và tooltip cột chỉ kiểm gián tiếp qua TC-RPT-019 (hiển thị); cảnh báo trùng chuyển tiền giữa tài khoản (BA mục 7) thuộc nhóm nhập ảnh/ghép cặp; chữ "tính cả VCB và tiền mặt" ở Cài đặt (P3, sửa chữ, nên kiểm bằng mắt khi chạy TC-RPT-018).

## 3. Danh sách test case

### TC-RPT-001 – Thu/Chi bỏ mọi danh mục transfer, tính cả tài khoản ẩn
- **Liên kết**: BR-RPT-01, BR-RPT-04, AC-RPT-01
- **Loại**: Unit — **Ưu tiên**: P1
- **Tiền điều kiện**: tháng 2026-12, tài khoản `cash`, `acc-a` (bình thường), `acc-h` (ẩn).
- **Dữ liệu test**: chi −30.000 `an-uong` (acc-a); −500.000 `rut-tien-mat`; +500.000 `nop-tien-mat`; 2 dòng `chuyen-noi-bo` ±1.000.000; +200.000 `thu-chi-ho`; −300.000 `vay-no` (person "A"); lương +10.000.000 `luong`; chi −70.000 `an-uong` ở `acc-h`.
- **Các bước**: 1) Gọi hàm tổng thu/chi của `stats.ts` cho 2026-12 trên toàn bộ giao dịch. 2) Đổi tên một danh mục transfer, ẩn một danh mục transfer, tính lại.
- **Kết quả mong đợi**: Thu = 10.000.000; Chi = 100.000 (30.000 + 70.000 từ tài khoản ẩn); Còn lại = 9.900.000. Kết quả giữ nguyên sau bước 2. Không dòng transfer nào xuất hiện trong theo danh mục / theo ngày / chuỗi 6 tháng.
- **Tự động hoá**: vitest (`tests/qa-bao-cao-ngan-sach.test.ts`)

### TC-RPT-002 – Gán tháng theo 7 ký tự đầu `datetime`, không phụ thuộc múi giờ
- **Liên kết**: BR-RPT-03, AC-RPT-02
- **Loại**: Unit — **Ưu tiên**: P1
- **Tiền điều kiện**: chạy cùng test dưới `TZ=Asia/Ho_Chi_Minh` và `TZ=America/New_York` (đặt `process.env.TZ` trước khi tạo `Date`, hoặc chạy vitest hai lần).
- **Dữ liệu test**: chi −10.000 lúc `2026-11-30T23:59:59`; chi −20.000 lúc `2026-12-01T00:00:00`; chi −5.000 lúc `2026-12-31T23:59:59`; chi −1.000 lúc `2027-01-01T00:00:00`.
- **Các bước**: tính tổng chi các tháng 2026-11, 2026-12, 2027-01.
- **Kết quả mong đợi**: 2026-11 Chi 10.000; 2026-12 Chi 25.000; 2027-01 Chi 1.000; giống nhau ở cả hai múi giờ.
- **Tự động hoá**: vitest

### TC-RPT-003 – Chi ròng: tiền vào trong danh mục chi trừ vào Chi, tiền ra trong danh mục thu trừ vào Thu (Q1)
- **Liên kết**: Q1 (thay BR-RPT-02, AC-RPT-03), BR-RPT-01
- **Loại**: Unit — **Ưu tiên**: P1
- **Tiền điều kiện**: tháng 2026-12; danh mục `mua-sam` (kind expense), `luong` (kind income).
- **Dữ liệu test** (bảng):
  | Ca | Dòng | Chi mong đợi | Thu mong đợi |
  |---|---|---|---|
  | A | `mua-sam` −500.000; `mua-sam` +200.000 | 300.000 | 0 |
  | B | `mua-sam` −500.000; `mua-sam` +500.000 | 0 | 0 |
  | C | `mua-sam` −100.000; `mua-sam` +300.000 (hoàn nhiều hơn chi) | 0 (không âm) | xem ghi chú |
  | D | `luong` +10.000.000; `luong` −1.000.000 (thu hồi lương) | 0 | 9.000.000 |
  | E | chưa phân loại (`categoryId = null`) +200.000 và −50.000 | 50.000 | 200.000 |
  | F | `mua-sam` +200.000 và `an-uong` −100.000 | 100.000 | 0 |
- **Các bước**: gọi hàm tổng thu/chi cho từng ca (dữ liệu độc lập).
- **Kết quả mong đợi**: như bảng; Còn lại = Thu − Chi. Ghi chú ca C: BA nói "ròng ≤ 0 không hiện trong danh sách theo danh mục" nhưng không nói phần dư (200.000) có chuyển thành Thu không. Test chỉ khẳng định Chi tháng = 0 và Chi danh mục không âm; phần Thu của ca C ghi nhận hành vi thực tế và đưa vào báo cáo cho dev xác nhận (xem câu hỏi mở cuối file). Ca E giữ nguyên tính theo dấu như cũ.
- **Tự động hoá**: vitest

### TC-RPT-004 – Danh sách theo danh mục và so sánh tháng dùng số ròng
- **Liên kết**: Q1, BR-RPT-10, BR-RPT-11, AC-RPT-09
- **Loại**: Unit — **Ưu tiên**: P1
- **Tiền điều kiện**: hôm nay giả lập 2026-12-17; tháng xem 2026-12.
- **Dữ liệu test**: tháng 11 (1–17/11): `mua-sam` −500.000; `ca-phe` −60.000. Tháng 12: `mua-sam` −400.000 và +150.000 (hoàn); `ca-phe` không có; `an-uong` −80.000 (mới); `giai-tri` −100.000 và +100.000 (ròng 0).
- **Các bước**: 1) Lấy danh sách "Chi theo danh mục" của 2026-12. 2) Lấy kết quả `compareWithPrevMonth`.
- **Kết quả mong đợi**: danh sách gồm `mua-sam` 250.000 và `an-uong` 80.000; **không** có `giai-tri` (ròng 0). Tổng Chi = 330.000, % `mua-sam` = round(250/330×100) = 76%. So sánh `mua-sam`: ▼ 250k (−50%); `an-uong`: "mới"; "tháng này chưa có": ☕ Cà phê (60k).
- **Tự động hoá**: vitest

### TC-RPT-005 – Ngân sách: Tổng chi gồm chưa phân loại, bỏ transfer, dùng chi ròng
- **Liên kết**: BR-RPT-07, AC-RPT-05, Q1
- **Loại**: Unit — **Ưu tiên**: P1
- **Tiền điều kiện**: bảng `budgets`: `total` = 1.000.000; `mua-sam` = 400.000; `an-uong` = 200.000.
- **Dữ liệu test**: chưa phân loại −300.000; `rut-tien-mat` −2.000.000; `mua-sam` −500.000 và +200.000; `an-uong` −50.000; tháng khác: `an-uong` −999.999 ở tháng 2026-11.
- **Các bước**: tính tiến độ ngân sách cho 2026-12.
- **Kết quả mong đợi**: Tổng chi đã dùng = 650.000 (300.000 + 300.000 + 50.000; rút ATM bị bỏ); `mua-sam` đã dùng 300.000 (75%); `an-uong` 50.000 (không lấy tháng 11). Hạn mức áp dụng như nhau cho tháng khác.
- **Tự động hoá**: vitest

### TC-RPT-006 – Ngưỡng ok / near / over và "Đã dùng hết" (Q3)
- **Liên kết**: BR-RPT-06, BR-RPT-08, AC-RPT-04, Q3
- **Loại**: Unit (hàm ratio/trạng thái của `ProgressBar` hoặc hàm trong `stats.ts`) — **Ưu tiên**: P1
- **Tiền điều kiện**: hạn mức `an-uong` = 1.000.000.
- **Dữ liệu test** (bảng): đã chi → trạng thái, chữ, độ rộng thanh
  | Đã chi | Trạng thái | Chữ trạng thái | Rộng |
  |---|---|---|---|
  | 0 | ok | không có | 0% |
  | 799.999 | ok | không có | ~80% (dưới) |
  | 800.000 | near | không có | 80% |
  | 999.999 | near | không có | ~100% |
  | 1.000.000 | near (không over) | "Đã dùng hết", không đỏ, **không** "Vượt 0 ₫" | 100% |
  | 1.000.001 | over | "Vượt 1 ₫" | 100% |
  | 1.250.000 | over | "Vượt 250.000 ₫" | 100% (không tràn) |
- **Các bước**: tính trạng thái cho từng giá trị.
- **Kết quả mong đợi**: như bảng. Hạn mức hợp lệ luôn > 0 nên không có chia cho 0.
- **Tự động hoá**: vitest

### TC-RPT-007 – `parseMoney`, `formatVnd`, `compact` (gồm "1tr5")
- **Liên kết**: BR-RPT-13, BR-RPT-14, BR-RPT-15, AC-RPT-11, Q2
- **Loại**: Unit — **Ưu tiên**: P1 (sai đọc số tiền là sai tiền)
- **Dữ liệu test** (bảng):
  | Hàm | Vào | Ra |
  |---|---|---|
  | parseMoney | "50k" | 50.000 |
  | parseMoney | "1.5tr" | 1.500.000 |
  | parseMoney | "1,5tr" | 1.500.000 |
  | parseMoney | "1tr5" | 1.500.000 (Q2) |
  | parseMoney | "2tr3" | 2.300.000 (Q2) |
  | parseMoney | "2tr5" | 2.500.000 (Q2) |
  | parseMoney | "45.000" / "45,000" | 45.000 |
  | parseMoney | "1,5" | 15 (hành vi BR-15 giữ nguyên) |
  | parseMoney | "abc", "1tr5x", "" | NaN (không hợp lệ) |
  | formatVnd | (−1234567, true) | "−1.234.567 ₫" (U+2212) |
  | formatVnd | (1234567.6) | "1.234.568 ₫" |
  | compact | 999 / 25.400 / 999.600 | "999" / "25k" / "1000k" (ghi nhận hành vi, BA nêu là điểm lạ) |
  | compact | 1.500.000 / 1.000.000 / 25.000.000 | "1.5tr" / "1tr" / "25tr" |
- **Các bước**: gọi từng hàm với dữ liệu trên.
- **Kết quả mong đợi**: như bảng. `parseMoney("1tr5")` không còn là NaN; các chuỗi có "đ" vẫn không hợp lệ.
- **Tự động hoá**: vitest (mở rộng `tests/format.test.ts` hoặc file QA)

### TC-RPT-008 – Lưu hạn mức: hợp lệ, trống = xoá, không đọc được = giữ cũ + báo lỗi; sao lưu giữ hạn mức
- **Liên kết**: BR-RPT-09, AC-RPT-06 (sửa), Q2
- **Loại**: Integration (core + IndexedDB giả; hàm lưu hạn mức tách khỏi `Settings.tsx` hoặc test component) — **Ưu tiên**: P1
- **Tiền điều kiện**: bảng `budgets` có `an-uong` = 2.000.000 và `total` = 5.000.000.
- **Dữ liệu test** (bảng, mỗi ca bắt đầu lại từ tiền điều kiện): ô `an-uong` nhập → kết quả
  | Nhập | Hạn mức `an-uong` sau | Lỗi hiển thị |
  |---|---|---|
  | "1,5tr" | 1.500.000 | không |
  | "2tr5" | 2.500.000 | không |
  | "" (xoá trắng) | xoá bản ghi | không |
  | "abc" | giữ 2.000.000 | có |
  | "abc" | giữ 2.000.000 | có |
  | "0" | giữ 2.000.000 hoặc xoá (hành vi chưa nêu rõ trong quyết định; ghi nhận thực tế, hỏi dev) | ghi nhận |
  | "-5" | giữ 2.000.000 | có |
- **Các bước**: 1) Chạy từng ca. 2) Xuất sao lưu sau ca "1,5tr", xoá bảng `budgets`, nhập lại file; 3) kiểm tra `total` và `an-uong` sau khôi phục.
- **Kết quả mong đợi**: như bảng; ô không đọc được không làm mất bất kỳ hạn mức nào khác. Sau khôi phục, `budgets` giống hệt thời điểm xuất (`an-uong` = 1.500.000, `total` = 5.000.000).
- **Tự động hoá**: vitest

### TC-RPT-009 – Tự chuyển sang tháng mới khi app quay lại từ nền (Q5)
- **Liên kết**: Q5, BR-RPT-03 (tháng mặc định)
- **Loại**: Integration (hàm quyết định tháng hoặc component `App` với đồng hồ giả và sự kiện `visibilitychange`) — **Ưu tiên**: P2
- **Tiền điều kiện**: đồng hồ giả 2026-12-31 23:50 lúc mở app.
- **Dữ liệu test** (bảng):
  | Ca | Tháng đang xem lúc ẩn | Hành động | Tháng sau khi quay lại |
  |---|---|---|---|
  | A | 2026-12 (tháng hiện tại cũ) | đồng hồ → 2027-01-01 00:10, `visibilitychange` → visible | 2027-01 |
  | B | 2026-10 (người dùng tự chọn) | như A | 2026-10 (giữ) |
  | C | 2026-12 | quay lại nhưng vẫn 2026-12-31 23:55 | 2026-12 |
  | D | 2026-12 | quay lại nhiều lần liên tiếp sau khi đã sang 2027-01 | 2027-01 (không nhảy tiếp/lặp) |
  | E | 2027-02 (người dùng chọn tương lai) | như A | 2027-02 |
- **Các bước**: đặt trạng thái, đổi đồng hồ, phát `visibilitychange` (document.visibilityState = 'visible').
- **Kết quả mong đợi**: như bảng; Tổng quan và Báo cáo cùng tháng sau khi chuyển.
- **Tự động hoá**: vitest (nếu không thực hiện được thì `manual`, báo lại)

### TC-RPT-010 – So sánh tháng đang chạy theo "cùng kỳ", tháng đã qua, tháng tương lai
- **Liên kết**: BR-RPT-10, AC-RPT-07
- **Loại**: Unit — **Ưu tiên**: P1
- **Tiền điều kiện**: hôm nay giả lập 2026-12-17.
- **Dữ liệu test**: `an-uong` −100.000 ngày 10/11, −200.000 ngày 25/11, −150.000 ngày 5/12; ngày 10/10 −40.000; dòng 17/11 23:59:59 −10.000 (biên cùng kỳ).
- **Các bước**: gọi `compareWithPrevMonth` cho 2026-12, 2026-11, 2027-01.
- **Kết quả mong đợi**: 2026-12: nhãn "So với cùng kỳ 1–17/11", kỳ trước = 110.000 (100.000 + 10.000; 25/11 loại), `an-uong` này 150.000 → ▲ 40k (+36%). 2026-11: so cả tháng 10 (nhãn "So với tháng 10/2026"). 2027-01: không có so sánh, không có danh sách "chưa có".
- **Tự động hoá**: vitest

### TC-RPT-011 – Biên ngày của kỳ so sánh: năm nhuận, tháng 1 so tháng 12, tháng trước ngắn hơn
- **Liên kết**: BR-RPT-10, AC-RPT-08
- **Loại**: Unit — **Ưu tiên**: P2
- **Dữ liệu test** (bảng): hôm nay → kỳ so sánh mong đợi
  | Hôm nay | Tháng xem | Kỳ so sánh |
  |---|---|---|
  | 2028-03-31 | 2028-03 | 1–29/2 (cả tháng 2, năm nhuận) |
  | 2027-03-31 | 2027-03 | 1–28/2 |
  | 2027-01-15 | 2027-01 | 1–15/12/2026 |
  | 2026-12-01 | 2026-12 | 1–1/11 |
- **Các bước**: gọi `compareWithPrevMonth` với từng cặp.
- **Kết quả mong đợi**: như bảng; dòng của ngày 29/2/2028 vào kỳ so sánh, dòng 1/3 không vào.
- **Tự động hoá**: vitest

### TC-RPT-012 – Quy tắc phần trăm: mới, không đổi, <1%, làm tròn, danh mục chưa có
- **Liên kết**: BR-RPT-11, AC-RPT-09
- **Loại**: Unit — **Ưu tiên**: P2
- **Dữ liệu test** (bảng): trước → này → `changeText`
  | Trước | Này | Mong đợi |
  |---|---|---|
  | 0 | 80.000 | "mới" |
  | 100.000 | 100.000 | "không đổi" |
  | 1.000.000 | 1.004.000 | "<1%" kèm ▲ và số chênh `compact` |
  | 1.000.000 | 996.000 | "<1%" kèm ▼ |
  | 100.000 | 150.000 | ▲ 50k (+50%) |
  | 300.000 | 100.000 | ▼ 200k (−67%) |
  | 60.000 | (không có) | không trong danh sách; nằm ở "tháng này chưa có: Cà phê (60k)" |
- **Các bước**: gọi hàm so sánh với dữ liệu từng dòng.
- **Kết quả mong đợi**: như bảng; không NaN/Infinity ở bất kỳ ca nào.
- **Tự động hoá**: vitest

### TC-RPT-013 – Lọc theo tài khoản áp dụng cho mọi phần của Báo cáo
- **Liên kết**: BR-RPT-12, AC-RPT-10
- **Loại**: Unit — **Ưu tiên**: P1
- **Dữ liệu test**: tháng 2026-12 và 2026-11; `cash`: chi −30.000 `an-uong`; `acc-a`: chi −100.000 `an-uong`, thu +1.000.000 `luong`; tháng 11 `acc-a` chi −50.000 `an-uong`; `cash` tháng 11 chi −20.000.
- **Các bước**: tính chuỗi 6 tháng, theo danh mục, so sánh tháng trước, chi theo ngày với bộ lọc: Tất cả / `acc-a` / `cash`.
- **Kết quả mong đợi**: `acc-a`: Chi 12 = 100.000, Thu = 1.000.000, so sánh với 50.000 (▲ 50k, +100%); `cash`: Chi 12 = 30.000, Thu = 0, so sánh 20.000; Tất cả: Chi 130.000, so sánh 70.000. Mọi phần đều theo cùng bộ lọc.
- **Tự động hoá**: vitest

### TC-RPT-014 – Tài khoản ẩn: có trong Thu/Chi/Ngân sách Tổng quan, không có chip ở Báo cáo (Q4)
- **Liên kết**: Q4, BR-RPT-04
- **Loại**: Integration (DB giả + hàm chọn danh sách chip, hoặc component) — **Ưu tiên**: P2
- **Tiền điều kiện**: `acc-a` bình thường; `acc-h` ẩn; cả hai có giao dịch tháng 2026-12 (`acc-h` chi −70.000 `an-uong`, `acc-a` chi −30.000 `an-uong`); hạn mức `an-uong` = 100.000.
- **Các bước**: 1) Lấy danh sách chip của Báo cáo. 2) Tính Chi và ngân sách Tổng quan. 3) Tính Báo cáo "Tất cả tài khoản". 4) Hiện lại `acc-h`, lấy lại chip.
- **Kết quả mong đợi**: chip gồm "Tất cả tài khoản", `cash`, `acc-a`, **không** `acc-h`; Chi Tổng quan = 100.000 và ngân sách `an-uong` đã dùng 100.000 ("Đã dùng hết"); "Tất cả tài khoản" ở Báo cáo gồm cả `acc-h` (BA không nói khác, ghi nhận thực tế). Bước 4: chip `acc-h` xuất hiện lại. Nếu đang chọn chip của tài khoản bị ẩn thì bộ lọc quay về "Tất cả" (hành vi chưa nêu, ghi nhận).
- **Tự động hoá**: vitest

### TC-RPT-015 – "Gần đây": đúng 6 giao dịch mới nhất, mọi tháng/tài khoản, gồm cả transfer
- **Liên kết**: BR-RPT-05, AC-RPT-13
- **Loại**: Integration — **Ưu tiên**: P3
- **Dữ liệu test**: 8 giao dịch ở các tháng/tài khoản khác nhau, trong đó 1 dòng `2027-01-05T09:00:00` (tương lai), 1 dòng `chuyen-noi-bo`, 2 dòng cùng `datetime`.
- **Các bước**: đặt tháng xem 2026-12, lấy dữ liệu "Gần đây".
- **Kết quả mong đợi**: đúng 6 dòng, theo thứ tự `datetime` giảm dần, dòng đầu là dòng 2027-01-05, có dòng `chuyen-noi-bo` nếu nằm trong top 6; ít hơn 6 giao dịch thì hiện đủ số đang có, không lỗi.
- **Tự động hoá**: vitest

### TC-RPT-016 – Điều hướng tháng: qua năm, ô chọn tháng, giá trị rỗng/không hợp lệ
- **Liên kết**: BR-RPT-16, AC-RPT-12
- **Loại**: Unit (hàm cộng/trừ tháng và kiểm tra `YYYY-MM` trong `format.ts`) — **Ưu tiên**: P2
- **Dữ liệu test** (bảng): tháng + thao tác → kết quả
  | Vào | Thao tác | Ra |
  |---|---|---|
  | 2026-12 | tiến 1 | 2027-01 |
  | 2027-01 | lùi 1 | 2026-12 |
  | 2026-12 | chọn "2025-03" | 2025-03 |
  | 2025-03 | chọn "" | 2025-03 (giữ) |
  | 2025-03 | chọn "2025-13", "0000-05", "abc" | 2025-03 (giữ) |
  | 0001-01 | lùi 1 | không bị năm 0/âm làm hỏng (ghi nhận hành vi) |
- **Các bước**: gọi hàm với từng dòng.
- **Kết quả mong đợi**: như bảng.
- **Tự động hoá**: vitest

### TC-RPT-017 – Cờ "lệch số dư" theo từng tài khoản
- **Liên kết**: BR-RPT-17, AC-RPT-14
- **Loại**: Unit — **Ưu tiên**: P2
- **Dữ liệu test**: tài khoản `acc-a` (chuỗi OCR/dòng ẩn danh, số dư giả): dòng 1 số dư 1.000.000; dòng 2 −100.000 số dư 850.000 (lệch 50.000). Ca 2: dòng 2 −100.000 số dư 900.000 (khớp). Ca 3: dòng 2 thiếu số dư. Ca 4: hai tài khoản xen kẽ, chuỗi mỗi tài khoản khớp nhưng chuỗi xen kẽ sẽ lệch nếu gộp.
- **Các bước**: gọi `bankGaps` cho từng ca.
- **Kết quả mong đợi**: ca 1 gắn cờ dòng 2 (số cần kiểm tra = 1); ca 2, 3, 4 không có cờ.
- **Tự động hoá**: vitest

### TC-RPT-018 – Cài đặt ngân sách và thẻ Ngân sách ở Tổng quan (luồng người dùng)
- **Liên kết**: BR-RPT-06, BR-RPT-08, BR-RPT-09, Q2, Q3
- **Loại**: UI-Browser (390×844) — **Ưu tiên**: P1
- **Tiền điều kiện**: dữ liệu mẫu: tháng hiện tại có chi `an-uong` 1.000.000 (một dòng), `mua-sam` 1.250.000 (một dòng), `di-chuyen` 100.000; chưa có hạn mức.
- **Các bước**: 1) Cài đặt → "🎯 Ngân sách hằng tháng": ô Ăn uống gõ "1tr", Mua sắm gõ "1tr", Di chuyển gõ "1tr5", rồi chạm ô khác (blur). 2) Mở lại ô Ăn uống, gõ "abc", blur. 3) Mở ô Di chuyển, xoá trắng, blur. 4) Sang Tổng quan, xem thẻ "Ngân sách MM/YYYY".
- **Kết quả mong đợi**: sau bước 1 ba ô giữ 1.000.000/1.000.000/1.500.000. Bước 2: hiện thông báo lỗi cạnh ô, ô trở về/giữ 1.000.000. Bước 3: hạn mức Di chuyển bị xoá, dòng này biến khỏi thẻ. Tổng quan: "Ăn uống" ghi "Đã dùng hết", **không** màu đỏ, không "Vượt 0 ₫"; "Mua sắm" "Vượt 250.000 ₫" màu đỏ; thanh không tràn. Ghi lại chữ thông báo lỗi nguyên văn cho báo cáo.
- **Tự động hoá**: browser

### TC-RPT-019 – Báo cáo: loại transfer, theo danh mục, chip tài khoản (không có tài khoản ẩn)
- **Liên kết**: BR-RPT-01, BR-RPT-12, AC-RPT-01, AC-RPT-10, Q4
- **Loại**: UI-Browser (390×844) — **Ưu tiên**: P1
- **Tiền điều kiện**: dữ liệu như TC-RPT-001 nhưng tạo bằng giao diện/nạp qua nhập sao lưu; thêm `acc-h` ẩn (Cài đặt → tài khoản → ẩn) có chi −70.000 `an-uong`; thêm 1 hoàn tiền +200.000 trong "Mua sắm" với chi −500.000.
- **Các bước**: 1) Mở Tổng quan, ghi Thu/Chi/Còn lại. 2) Mở Báo cáo, "Tất cả tài khoản", xem nút Chi và biểu đồ. 3) Xem hàng chip tài khoản. 4) Chạm chip `acc-a`.
- **Kết quả mong đợi**: Tổng quan Thu 10.000.000 ₫, Chi = 30.000 + 70.000 + 300.000 (Mua sắm ròng) = 400.000 ₫ (tuỳ dữ liệu thêm), Còn lại = Thu − Chi; không dòng transfer nào trong "theo danh mục" hay "Chi theo ngày". Chip: không có `acc-h`. Chip `acc-a` làm mọi số trên Báo cáo chỉ còn của `acc-a`; "Mua sắm" hiện 300.000 (không phải 500.000).
- **Tự động hoá**: browser

### TC-RPT-020 – Tháng dùng chung Tổng quan/Báo cáo và chuyển tháng thủ công
- **Liên kết**: BR-RPT-16, AC-RPT-12, Q5
- **Loại**: UI-Browser (390×844) — **Ưu tiên**: P1
- **Tiền điều kiện**: dữ liệu có giao dịch ở 2026-12 (Chi 30.000) và 2027-01 (Chi 80.000); đồng hồ máy 2026-12-17.
- **Các bước**: 1) Tổng quan, bấm "›". 2) Sang Báo cáo. 3) Chạm nhãn tháng, chọn 2025-03. 4) Quay về Tổng quan. 5) Mở lại app (tải lại trang).
- **Kết quả mong đợi**: bước 1 hiện "Tháng 1/2027", Chi 80.000 ₫; Báo cáo cũng "Tháng 1/2027" và không có dòng "So với…" (tương lai); sau bước 3-4 cả hai màn là "Tháng 3/2025", số liệu 0; sau bước 5 về tháng hiện tại 12/2026. (Phần tự chuyển khi quay lại từ nền kiểm ở TC-RPT-009; không tái tạo được trong trình duyệt nên không thêm vào đây.)
- **Tự động hoá**: browser

## 4. Dữ liệu test dùng chung
- **Tài khoản**: `cash` (ví tiền mặt có sẵn), `acc-a` (ví dụ "Vietcombank – chi tiêu", số TK giả `0011223344`), `acc-h` (ẩn, số TK giả `5566778899`). Giao dịch nhập tay không cần OCR; mọi giao dịch có `accountId` hợp lệ.
- **Danh mục** (id có sẵn): chi `an-uong`, `mua-sam`, `di-chuyen`, `ca-phe` (nếu có; không thì dùng danh mục chi bất kỳ), `giai-tri`; thu `luong`; transfer `rut-tien-mat`, `nop-tien-mat`, `thu-chi-ho`, `vay-no` (có `person`), `chuyen-noi-bo`.
- **Đồng hồ giả**: dùng `vi.setSystemTime` (vitest) hoặc tham số `today` của hàm so sánh. Mốc chính: 2026-12-17 12:00:00.
- **Chuỗi OCR/chuỗi số dư ẩn danh** (dùng cho TC-RPT-017 nếu cần dựng qua parser): định dạng thẻ VCB giả, ví dụ thẻ `15/12/2026 12:53:41`, số tiền `-100,000 VND`, số dư `850,000`; luôn giữ số dư trước + số tiền = số dư sau, trừ ca lệch cố ý (số dư trước 1.000.000, −100.000, số dư ghi 850.000 thay vì 900.000). Không dùng dữ liệu trong `samples/`.
- **Quy ước tiền**: số nguyên VND; tháng `YYYY-MM`; `datetime` dạng `YYYY-MM-DDTHH:mm:ss` giờ địa phương.

## 5. Câu hỏi cho BA/dev (không chặn thiết kế, cần xác nhận trước khi chạy)
1. Q1: khi hoàn tiền vượt chi của danh mục (TC-RPT-003 ca C) và khi tiền ra trong danh mục thu vượt Thu, phần dư có chuyển phía bên kia hay bị cắt ở 0?
2. Q2: ô nhập "0" hoặc số âm là "không đọc được" (giữ cũ + lỗi) hay là "xoá" như ô trống? (TC-RPT-008)
3. Q3: chi = hạn mức: trạng thái thanh là `near` hay trạng thái riêng? (TC-RPT-006)
4. Q4: "Tất cả tài khoản" ở Báo cáo có gồm tài khoản ẩn không (giả định: có)? Chọn chip của tài khoản vừa bị ẩn thì sao?
5. Q5: logic tháng mặc định có tách hàm thuần/kiểm được bằng vitest không?
- Ghi chú 17/12/2026: "500.000đ", "500,000 VND" nay là số hợp lệ (`parseMoney` bỏ hậu tố đ/vnd); ví dụ không hợp lệ dùng "abc".
