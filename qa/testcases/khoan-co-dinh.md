# Test case: Khoản cố định hằng tháng (`khoan-co-dinh`)

## 1. Phạm vi
- Nguồn: `qa/ba/khoan-co-dinh.md` (gồm §9 quyết định Q1–Q8 và ghi chú review Q8). Đang kiểm: app có DB v6 (bảng khoản + trạng thái kỳ), sao lưu v6.
- Đã có 26 case vitest trong `tests/recurring.test.ts` (logic lõi, DB, sao lưu). Tài liệu này **chỉ thêm** case còn thiếu: giao diện, tổng/ngân sách/báo cáo, Sổ nợ, nối với nhập ảnh, vòng sao lưu qua giao diện.
- Ngân sách: 8 TC (4 Integration/Unit vitest, 4 UI-Browser P1). Màn hình: Cài đặt → "Khoản cố định hằng tháng" (sheet `RecurringSheet`), thẻ "Khoản cố định đến hạn" ở Tổng quan (`RecurringCards`).

## 2. Ma trận truy vết
| BR/AC | Đã có trong `tests/recurring.test.ts` | TC mới |
|---|---|---|
| BR-01, AC-01 | "chưa tới ngày…", "Ghi tạo 1 giao dịch…", "bấm Ghi hai lần…" | TC-KCD-001 (qua UI) |
| BR-02, BR-03, AC-02 | "Ghi tạo 1 giao dịch nhập tay…" | TC-KCD-001 |
| BR-04, AC-06 | "ngày lớn hơn số ngày của tháng…" | không thêm (đã đủ) |
| BR-05, AC-08 | "không nhắc trước tháng bắt đầu, khi tạm dừng, khi tài khoản ẩn" | TC-KCD-004 (huy hiệu + tạm dừng qua UI) |
| BR-06, AC-07 | "lỡ nhiều tháng: chỉ 3 kỳ…" | TC-KCD-002 (hiển thị 3 thẻ có nhãn tháng) |
| BR-07, AC-05 | "kỳ đã ghi không nhắc lại…" | TC-KCD-001 (tải lại app) |
| BR-08, AC-03 | "khoản thu ghi số dương; sửa số tiền…", "số tiền không hợp lệ…" | TC-KCD-002 (nút Ghi bị khoá trên UI) |
| AC-04 | "Bỏ qua: không có giao dịch…" | TC-KCD-002 |
| BR-09, AC-09 | "xoá khoản giữ giao dịch…" | TC-KCD-004 (xoá qua sheet) |
| BR-10, AC-10 | "kiểm tra dữ liệu…", "Vay nợ: bắt buộc tên người…" | TC-KCD-005 (Sổ nợ), TC-KCD-003 (UI tạo khoản) |
| BR-11, AC-11 | một phần (Vay nợ không vào tổng chi) | TC-KCD-005, TC-KCD-006 |
| BR-12, AC-12, BR-13, AC-13 | "xoá danh mục…", "xoá tài khoản…" | không thêm |
| BR-14, AC-14 | "nâng cấp DB v5 → v6…" | không thêm |
| BR-15, AC-15 | "sao lưu: file v5/v6…", "khôi phục: từ chối khoản…" | TC-KCD-008 (vòng xuất → khôi phục qua UI) |
| Q4 cảnh báo trùng | "cảnh báo trùng…" | TC-KCD-002 (nút "Vẫn ghi") |
| Rủi ro đếm đôi với ảnh (§7) | chưa có | TC-KCD-007 (và câu hỏi cho BA, mục 5) |

## 3. Danh sách test case

### TC-KCD-001 – Tạo khoản trong Cài đặt, đến hạn, Ghi, tải lại (luồng chính)
- **Liên kết**: BR-01, 02, 03, 07; AC-01, AC-02
- **Loại**: UI-Browser (390×844) | **Ưu tiên**: P1
- **Tiền điều kiện**: dữ liệu trống (chỉ ví `cash`); đồng hồ giả hoặc ngày chọn sao cho hôm nay ≥ ngày đến hạn.
- **Dữ liệu**: "Tiền nhà", 5.000.000, Chi, danh mục Nhà ở/Hoá đơn, tài khoản `cash`, ngày = hôm nay (để đến hạn ngay), tháng bắt đầu = tháng này.
- **Các bước**: 1) Cài đặt → "Khoản cố định hằng tháng" → thêm khoản như trên → Lưu. 2) Sang Tổng quan: thấy thẻ. Mở Giao dịch: chưa có dòng nào. 3) Bấm "Ghi". 4) Tải lại trang (F5), xem Tổng quan và Giao dịch.
- **Kỳ vọng**: sau bước 1 khoản có trong danh sách, chưa có giao dịch; bước 2 thẻ "Khoản cố định đến hạn" hiện "Tiền nhà 5.000.000"; sau bước 3 thẻ biến mất, đúng 1 giao dịch −5.000.000 ngày hôm nay lúc 12:00; số dư `cash` giảm 5.000.000; sau tải lại không hiện lại thẻ, vẫn 1 giao dịch.
- **Tự động hoá**: browser

### TC-KCD-002 – Thẻ đến hạn: lỡ nhiều tháng, sửa số tiền/ngày, Bỏ qua, cảnh báo trùng "Vẫn ghi"
- **Liên kết**: BR-06, 08, AC-03, AC-04, AC-07, Q3, Q4
- **Loại**: UI-Browser | **Ưu tiên**: P1
- **Tiền điều kiện**: khoản "Điện" chi 800.000, ngày 5, tháng bắt đầu cách hôm nay 5 tháng (thêm qua sheet, chọn tháng sớm hơn); có sẵn 1 giao dịch nhập tay −800.000 cách ngày đến hạn của kỳ gần nhất 2 ngày, cùng tài khoản.
- **Các bước**: 1) Mở Tổng quan. 2) Đếm thẻ và đọc nhãn tháng. 3) Ở thẻ kỳ cũ nhất: bấm "Bỏ qua". 4) Ở thẻ giữa: xoá ô số tiền (rỗng), rồi nhập 0, rồi nhập 850.000, đổi ngày trong cùng tháng, bấm "Ghi". 5) Ở thẻ kỳ gần nhất (có giao dịch trùng): đọc cảnh báo, bấm "Vẫn ghi".
- **Kỳ vọng**: 2) đúng 3 thẻ, kỳ cũ hơn không hiện, thẻ của tháng trước có ghi tháng. 3) không tạo giao dịch, thẻ mất. 4) rỗng/0 thì "Ghi" bị khoá; 850.000 tạo giao dịch −850.000 ngày đã sửa; khoản vẫn 800.000 trong Cài đặt. 5) hiện "Có vẻ đã có giao dịch này … Vẫn ghi?"; "Vẫn ghi" tạo −800.000 (không bị chặn). Cuối cùng không còn thẻ; tải lại cũng không.
- **Tự động hoá**: browser

### TC-KCD-003 – Sheet tạo khoản: danh mục theo chiều, Vay nợ cần tên người
- **Liên kết**: BR-10, AC-10, Q7
- **Loại**: UI-Browser | **Ưu tiên**: P2 (gộp vào lượt chạy của TC-KCD-001, không tính thêm phiên)
- **Các bước**: 1) Mở sheet thêm khoản, chọn Chi rồi Thu, xem danh sách danh mục. 2) Chọn Vay nợ, để trống tên người, bấm Lưu. 3) Xem "tháng bắt đầu" mặc định khi ngày = hôm nay + 1 và ngày = hôm nay − 1.
- **Kỳ vọng**: danh mục không có "Chuyển giữa tài khoản"; Chi không có danh mục chỉ-thu và ngược lại; Lưu bị từ chối khi thiếu tên người, không tạo khoản; tháng bắt đầu mặc định = tháng này khi ngày chưa qua, tháng sau khi đã qua.
- **Tự động hoá**: browser (bước kiểm thử chung với TC-KCD-001)

### TC-KCD-004 – Sheet: tạm dừng/chạy lại, xoá khoản, huy hiệu tài khoản ẩn
- **Liên kết**: BR-05, 09, AC-08, AC-09, Q5, Q8
- **Loại**: UI-Browser | **Ưu tiên**: P1
- **Tiền điều kiện**: tài khoản ngân hàng "TK-A" (số dư 0, không có giao dịch) và ví `cash`; khoản "Lương" thu 10.000.000 ngày 1 trên TK-A (kỳ đã đến hạn, đã Ghi 1 lần ⇒ có 1 giao dịch); khoản "Internet" chi 250.000 trên `cash`, đến hạn chưa xử lý.
- **Các bước**: 1) Mở khoản "Internet" → "⏸️ Tạm dừng". Xem Tổng quan. 2) "▶️ Chạy lại (nhắc từ hôm nay)". Xem Tổng quan. 3) Ẩn tài khoản TK-A (Cài đặt), xem danh sách khoản. 4) Xoá khoản "Lương" (xác nhận).
- **Kỳ vọng**: 1) thẻ Internet biến mất; 2) thẻ chờ trước khi tạm dừng vẫn hiện lại nếu ngày đến hạn < ngày dừng (theo ghi chú review Q8) và không hiện kỳ đến hạn trong lúc dừng; 3) "Lương" có huy hiệu "tạm ngưng vì tài khoản bị ẩn", không có thẻ; 4) khoản biến mất, giao dịch "Lương" đã ghi còn nguyên trong Giao dịch.
- **Tự động hoá**: browser

### TC-KCD-005 – Khoản Vay nợ có tên người: Sổ nợ đổi, tổng chi không đổi
- **Liên kết**: BR-02, 10, 11; AC-10
- **Loại**: Integration | **Ưu tiên**: P1
- **Dữ liệu**: khoản "Cho An vay" chi 2.000.000 danh mục `vay-no`, person "An"; thêm 1 chi thường −300.000 trong tháng.
- **Các bước**: 1) `recordRecurring` kỳ đến hạn. 2) `loanBalances`, tổng chi tháng, tổng theo danh mục.
- **Kỳ vọng**: giao dịch có `person='An'`, `amount=-2000000`; số dư nợ của An = +2.000.000 (họ nợ bạn); tổng chi tháng chỉ còn 300.000; Vay nợ không xuất hiện trong báo cáo theo danh mục.
- **Tự động hoá**: vitest `tests/qa-khoan-co-dinh.test.ts`

### TC-KCD-006 – Ghi khoản chi/thu: tổng thu chi, ngân sách, Báo cáo đúng tháng của ngày đến hạn
- **Liên kết**: BR-03, 11; AC-11
- **Loại**: Integration | **Ưu tiên**: P1
- **Dữ liệu**: khoản "Hoá đơn" chi 300.000 (danh mục Hoá đơn, ngân sách Hoá đơn 1.000.000 tháng 12, đã chi 100.000); khoản "Lương" thu 15.000.000 ngày 31; bỏ qua một kỳ.
- **Các bước**: 1) Ghi kỳ tháng 12 và kỳ tháng 11 của "Hoá đơn". 2) Ghi "Lương" kỳ 11 (ngày 30). 3) Tính `stats` tổng thu/chi tháng 11 và 12, ngân sách, Bỏ qua một kỳ, kiểm tra số liệu.
- **Kỳ vọng**: "đã chi" ngân sách tháng 12 = 400.000 (+300.000); tháng 11 chi 300.000, thu 15.000.000; kỳ Bỏ qua và kỳ chưa Ghi không làm số liệu nào đổi; số dư `cash` khớp tổng các dòng đã ghi.
- **Tự động hoá**: vitest `tests/qa-khoan-co-dinh.test.ts`

### TC-KCD-007 – Nhập ảnh sau khi Ghi: nối trong 24 giờ, không đếm đôi; ngoài 24 giờ ghi nhận hành vi
- **Liên kết**: BR-01, 02, 03 và §7 (rủi ro đếm hai lần), Q1
- **Loại**: Integration | **Ưu tiên**: P1
- **Dữ liệu**: tài khoản VCB giả "TK 000111222"; khoản "Tiền nhà" chi 5.000.000 ngày 5; chuỗi OCR VCB ẩn danh gồm đúng 1 giao dịch −5.000.000 ngày 05/12 08:15:30 (số dư trước − 5.000.000 = số dư sau, khớp chuỗi). Biến thể B: giao dịch ảnh ngày 07/12 (lệch ~2 ngày).
- **Các bước**: 1) Ghi kỳ 12 (dòng nhập tay 05/12 12:00). 2) `importParsed` ảnh (A). 3) Lặp lại với biến thể B trên DB mới.
- **Kỳ vọng**: A: vẫn 1 giao dịch, lấy số dư/giờ/nội dung từ ảnh, giữ danh mục "Tiền nhà", `categoryManual` giữ nguyên; tổng chi 5.000.000, kỳ vẫn "đã ghi" (không nhắc lại). B: ghi nhận hành vi hiện tại (hai dòng, tổng chi 10.000.000) và đánh dấu **mở**, báo lại cho BA/chủ dự án (Q3 chỉ giảm nhẹ bằng cảnh báo trùng ±3 ngày).
- **Tự động hoá**: vitest `tests/qa-khoan-co-dinh.test.ts`

### TC-KCD-008 – Sao lưu → khôi phục qua giao diện giữ khoản và kỳ đã xử lý
- **Liên kết**: BR-14, 15; AC-15; BR-07
- **Loại**: UI-Browser | **Ưu tiên**: P1
- **Tiền điều kiện**: 2 khoản (1 đang chạy, 1 tạm dừng), 1 kỳ đã Ghi, 1 kỳ Bỏ qua, 1 thẻ chờ.
- **Các bước**: 1) Cài đặt → Xuất sao lưu, lưu file. 2) Sửa dữ liệu: xoá 1 khoản, Ghi thẻ chờ còn lại. 3) Cài đặt → Nhập sao lưu bằng file bước 1, xác nhận. 4) Xem Cài đặt và Tổng quan.
- **Kỳ vọng**: đủ 2 khoản đúng trạng thái đang chạy/tạm dừng; kỳ đã Ghi và đã Bỏ qua không nhắc lại; thẻ chờ ban đầu hiện lại (giao dịch ghi sau sao lưu đã mất, nhất quán); số giao dịch bằng lúc xuất; không báo lỗi.
- **Tự động hoá**: browser (phần dữ liệu đã có ở "sao lưu: file v5/v6…")

## 4. Dữ liệu test dùng chung
- Tài khoản: `cash`; "TK-A" (bank, số TK giả 000111222, số dư đầu 50.000.000); tất cả tên giả.
- Danh mục: Hoá đơn, Nhà ở, Lương (thu), Vay nợ (`vay-no`); không dùng `chuyen-noi-bo`.
- Ngày: dùng đồng hồ giả cố định 17/12/2026 trong vitest; trong trình duyệt chọn ngày đến hạn theo hôm nay.
- OCR VCB ẩn danh: dựng theo fixture trong `tests/fixtures/` (VCB), đổi số tiền/số dư, giữ chuỗi số dư trước ± số tiền = số dư sau.

## 5. Câu hỏi cho BA / người dùng (không chặn)
- TC-KCD-007 biến thể B: trả trễ hơn 24 giờ so với ngày đến hạn (cửa sổ nối) và nhập ảnh trước khi Ghi vẫn đếm đôi; cần xác nhận chấp nhận hay xin cơ chế nối cho dòng từ khoản cố định.
- Mục Loại/Ưu tiên: UI-Browser dùng 4 phiên (001, 002, 004, 008); TC-KCD-003 chạy chung phiên 001.

## 6. Tổng kết
8 TC: UI-Browser 5 (001, 002, 003, 004, 008; 003 chung phiên nên chỉ tính 4 phiên), Integration 3 (005, 006, 007). P1: 7, P2: 1. BR/AC không thêm vì đã có test: BR-04, 12, 13, 14, AC-06, 12, 13, 14.
