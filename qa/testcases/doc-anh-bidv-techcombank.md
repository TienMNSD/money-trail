# Test case: Đọc ảnh BIDV và Techcombank (`doc-anh-bidv-techcombank`)

## 1. Phạm vi
- Nguồn: `qa/ba/doc-anh-bidv-techcombank.md` (gồm mục 9 – quyết định Q1–Q8, đã triển khai). Kiểm: app giai đoạn 2b, schema DB hiện hành (kiểm tra cả nâng cấp từ DB cũ có dòng VCB).
- Test tự động hiện có: `tests/bankParsers.test.ts` (ghi "đã có: <tên it>"). TC mới chỉ lấp khoảng trống, gợi ý đặt trong `tests/qa-doc-anh-bidv-techcombank.test.ts`.
- Tổng 19 TC: 14 vitest (phần lớn "đã có"; mới hoàn toàn: 002 một phần, 005, 006 một phần, 009, 012 một phần, 017, 018), 4 UI-Browser (P1: 013–016), 1 Manual-iPhone (019).

## 2. Ma trận truy vết
| BR/AC | TC |
|---|---|
| BR-01, AC-01 | 001, 013 |
| BR-02, AC-11 | 002 |
| BR-03, AC-02, AC-04 | 003, 014 |
| BR-04, AC-03 | 004 |
| BR-05 | 003 |
| BR-06 | 005 |
| BR-07, BR-08, AC-05 | 006 |
| BR-09, 10, AC-07 | 007 |
| BR-11, AC-08 | 008 |
| BR-12, AC-09 | 009 |
| BR-13, AC-10, Q2, Q3 | 010, 015, 016 |
| BR-14, AC-06 | 011 |
| BR-15, AC-12 | 012 |
| BR-16, AC-13 | 017 |
| BR-17 | 013 |
| BR-18 | 014, 015, 018, 019 |
| Q1 (dateGuessed) | 008, 012, 018 |
| Q4, Q5, Q6, Q7, Q8 | 011, 003, 006, 002, 006 |
Cố ý không test thêm: giới hạn >5 mục cùng phút (`sortChain`, BA §7, rủi ro đã biết).

## 3. Danh sách test case

### TC-DABT-001 – Đăng ký ngân hàng đọc được ảnh
- Liên kết: BR-01. Loại: Unit. P2. Dữ liệu: bankId `bidv`, `techcombank`, `vcb`, `other`.
- Bước: gọi `canReadScreenshots`. Mong đợi: bidv/techcombank/vcb = true, khác = false.
- Tự động hoá: **đã có**: `banks registry › BIDV and Techcombank can now read screenshots`.

### TC-DABT-002 – Từ chối ảnh sai tài khoản; mỗi bộ đọc bỏ qua ảnh ngân hàng kia
- Liên kết: BR-02, AC-11, Q7. Loại: Integration. P1.
- Dữ liệu: TK TCB lưu số `01234567890123`; ảnh có số `98765432109876` (sửa từ `tcb_ocr_1`); ảnh có 2 số TK khác nhau; TK BIDV gán ảnh TCB và ngược lại (dùng `bidv_ocr_1`, `tcb_ocr_1`).
- Bước: 1) `importParsed` với từng trường hợp. 2) Đếm dòng `transactions` và `images`.
- Mong đợi: 3 trường hợp đầu báo lỗi, 0 dòng lưu; chéo ngân hàng: parser trả 0 giao dịch, TK chưa có số **không** bị gán số.
- Tự động hoá: vitest. Phần chéo ngân hàng **đã có**: `Q7: each reader ignores the other bank's screenshot`; phần số TK sai/nhiều số là mới.

### TC-DABT-003 – BIDV: số tiền, ngày giờ, giây, số dư, ref, memo
- Liên kết: BR-03, BR-05, AC-02, Q5. Loại: Unit. P1.
- Bước/dữ liệu: `bidv_ocr_1.txt`. Mong đợi: mọi thẻ đúng dấu tiền, `datetime` có giây từ đầu thẻ, ref, memo nối đủ dòng; không có giây thì `:00`.
- Tự động hoá: **đã có**: `BIDV parser › reads every card…`, `without the header seconds, the time is minute precision`.

### TC-DABT-004 – BIDV: OCR dính giờ và ngày
- Liên kết: BR-04, AC-03. Loại: Unit. P2.
- Dữ liệu: `16:4126/06/2026`. Mong đợi: `2026-06-26T16:41`.
- Tự động hoá: **đã có**: `handles OCR gluing time and date…`.

### TC-DABT-005 – BIDV: thẻ có ngày/giờ/số tiền không hợp lệ bị bỏ
- Liên kết: BR-06. Loại: Unit. P2.
- Dữ liệu: bản sao thẻ với `31/13/2026`, `25:10 01/07/2026`, `15:61 01/07/2026`, thiếu "Số tiền GD" xen giữa 2 thẻ hợp lệ.
- Mong đợi: chỉ 2 thẻ hợp lệ được trả; không ném lỗi.
- Tự động hoá: vitest (mới).

### TC-DABT-006 – TCB: số tiền có khoảng trắng, ngày nhóm, bỏ "Sao chép", giờ cuối, thiếu giờ/số dư, "Hôm nay/Hôm qua"
- Liên kết: BR-07, BR-08, AC-05, Q6, Q8. Loại: Unit. P1.
- Dữ liệu: `tcb_ocr_1.txt`, `tcb_ocr_2.txt`. Mong đợi: `- 5,000` = −5000, memo không chứa "Sao chép", mục giữa/cuối bị cắt bị bỏ, memo xuống dòng lấy giờ cuối, tiêu đề tương đối gắn `dateGuessed`, dòng memo bắt đầu "Hôm nay" không phải tiêu đề.
- Tự động hoá: **đã có**: `Techcombank parser › reads items…`, `skips the item cut…`, `#4` (2 test), `#5`. Mới: mục thiếu giờ bị bỏ, thiếu số dư vẫn lưu (vitest).

### TC-DABT-007 – TCB: nhóm chưa ngày khớp đúng giao dịch đã có
- Liên kết: BR-09, BR-10, AC-07. Loại: Integration. P1.
- Mong đợi: cả nhóm nhận ngày giao dịch khớp; mục khớp tính trùng.
- Tự động hoá: **đã có**: `exact overlap: an undated item equal to a stored one…`.

### TC-DABT-008 – TCB: suy ngày theo chuỗi số dư, một mốc duy nhất
- Liên kết: BR-11, AC-08, Q1. Loại: Integration. P1.
- Mong đợi: nhận ngày X, `dateGuessed`; mục muộn hơn X cùng ngày → hỏi; nhiều mốc → hỏi, không thu hẹp khoảng; mốc đã có tiền nhiệm → bỏ.
- Tự động hoá: **đã có**: `balance chain: image 2 continues…`, `chain hit but the newest undated…`, `#2` (2 test), `Q1: the chain resolver marks…`.

### TC-DABT-009 – Nhiều ảnh: nhóm chưa ngày thử lại sau khi ảnh khác nhập
- Liên kết: BR-12, AC-09. Loại: Integration. P1.
- Dữ liệu: ảnh 1 = chỉ nhóm chưa ngày (`tcb_ocr_2`), ảnh 2 chứa X (`tcb_ocr_1`), nhập theo thứ tự ảnh 1 trước. Mong đợi: ảnh 1 được ngày của X, không hỏi. Đây là logic ở tầng `ImportSheet` (vòng thử lại) nên cần tách hàm điều phối nếu muốn vitest; nếu chưa tách thì chạy ở TC-018.
- Tự động hoá: vitest (mới, gap) hoặc browser.

### TC-DABT-010 – Không lưu nhóm chờ ngày; giới hạn ngày chọn
- Liên kết: BR-13, AC-10, Q2. Loại: Integration. P1.
- Mong đợi: `resolveUndated` không tìm được ngày → trả nhóm chưa giải quyết có gợi ý = hôm nay và `notBefore` = ngày tiêu đề dưới + 1; `importParsed` từ chối mục chưa ngày; DB không có mục nào của nhóm.
- Tự động hoá: **đã có**: `nothing to anchor on…`, `importParsed refuses undated items`.

### TC-DABT-011 – TCB: hai mục cùng phút khác số dư; không ghép gần đúng
- Liên kết: BR-14, AC-06, Q4. Loại: Integration. P1.
- Tự động hoá: **đã có**: `two identical payments in the same minute…`, `minute-precision dedupe key includes the balance`, `Q4: no fuzzy…`.

### TC-DABT-012 – Khoá VCB không đổi; nâng cấp DB cũ; dateGuessed được sửa ngày
- Liên kết: BR-15, AC-12, Q1. Loại: Integration. P1.
- Dữ liệu: DB tạo bằng schema cũ (hoặc dòng VCB có `dedupeKey` dạng `account|datetime|amount`); ảnh VCB cũ nhập lại.
- Bước: 1) Mở DB bằng code hiện tại (nâng cấp). 2) Nhập lại ảnh. 3) Ảnh TCB có ngày thật của dòng `dateGuessed` (lệch ≤ 7 ngày, và lệch 8 ngày).
- Mong đợi: 0 dòng VCB mới; dòng guessed lệch ≤ 7 ngày được sửa ngày, không thêm dòng, `dateGuessed` bỏ; lệch 8 ngày thì thêm dòng mới.
- Tự động hoá: vitest. Phần sửa ngày **đã có**: `Q1: a chain-inferred date is marked guessed…`, `#7…`; khoá VCB `vcbParser.test.ts` (key format) — phần nâng cấp DB cũ + ngưỡng 8 ngày là mới.

### TC-DABT-013 – Danh sách tài khoản và thông báo trong Nhập từ ảnh
- Liên kết: BR-01, BR-17, AC-01. Loại: UI-Browser. P1.
- Tiền điều kiện: DB có TK BIDV, TK TCB, TK VCB, một TK TCB ẩn, một TK `other`. Viewport 390×844.
- Bước: 1) Trang chủ → **🏦 Nhập từ ảnh**. 2) Mở "Ảnh của tài khoản nào? (bắt buộc)". 3) Xoá hết TK đọc được rồi mở lại.
- Mong đợi: danh sách có BIDV, TCB, VCB; không có TK ẩn/`other`; không có chữ "chỉ Vietcombank"; hướng dẫn chụp đổi theo ngân hàng đã chọn; khi không có TK, thông báo không nhắc "chỉ Vietcombank". Nút hiện "Chọn tài khoản trước" đến khi chọn.
- Tự động hoá: browser.

### TC-DABT-014 – BIDV chạy thật: số liệu OCR khớp ảnh mẫu
- Liên kết: BR-03, BR-18, AC-02, AC-04. Loại: UI-Browser. P1.
- Dữ liệu: `samples/IMG_3220.PNG`, `IMG_3221.PNG` (chọn riêng từng lần), TK BIDV.
- Bước: 1) Chọn TK, chọn cả 2 ảnh. 2) Đối chiếu từng số tiền/số dư/giờ/ngày với ảnh bằng mắt. 3) Chọn lại cùng ảnh.
- Mong đợi: kết quả "mới" cho lần 1, số dòng và mọi con số khớp ảnh; chuỗi số dư không gắn cờ "cần kiểm tra"; lần 2 "Bỏ qua" (hash); thẻ chồng giữa 2 ảnh không tạo dòng thứ hai.
- Tự động hoá: browser (+ so mắt).

### TC-DABT-015 – TCB chạy thật: suy ngày và hộp chọn ngày
- Liên kết: BR-09–13, BR-18, AC-07–10. Loại: UI-Browser. P1.
- Dữ liệu: `samples/IMG_3224.JPG`, `IMG_3225.JPG`, TK TCB.
- Bước: 1) Chọn riêng ảnh chứa nhóm chưa ngày (nếu cả 2 chọn cùng lúc, đảo thứ tự) khi DB trống. 2) Quan sát hộp "Chọn ngày của chúng". 3) Chọn ngày hợp lệ, xác nhận. 4) Mở Giao dịch.
- Mong đợi: hộp hiện giờ của các mục, ngày gợi ý = hôm nay, không cho chọn trước `notBefore`/sau hôm nay; trước khi xác nhận DB chưa có mục của nhóm; sau xác nhận các dòng mang ngày chọn, không có "Sao chép" trong memo; hộp dùng được ở 390×844 (không tràn, nút bấm được).
- Tự động hoá: browser.

### TC-DABT-016 – Bỏ qua hộp chọn ngày: dòng có ngày vẫn lưu, ảnh không ghi hash; cùng ảnh hai lần
- Liên kết: BR-13, Q3. Loại: UI-Browser. P1.
- Dữ liệu: ảnh TCB có cả nhóm chưa ngày lẫn mục có ngày (IMG_3224/3225); chọn cùng 1 ảnh hai lần trong một lần chọn.
- Bước: 1) Khi hộp hiện, bấm **Bỏ qua**. 2) Xem kết quả và Giao dịch. 3) Chọn lại cùng ảnh, lần này chọn ngày.
- Mong đợi: các dòng có ngày đã lưu, nhóm chờ chưa lưu; lần 1 ảnh không bị "Bỏ qua" ở lần 3; lần 3 nhập đủ nhóm, mục có ngày tính trùng; ảnh trùng trong cùng lần chọn chỉ xử lý một lần.
- Tự động hoá: browser.

### TC-DABT-017 – Nối dòng nhập tay và ghép chuyển nội bộ với dòng BIDV/TCB
- Liên kết: BR-16, AC-13. Loại: Integration. P1.
- Dữ liệu: dòng nhập tay −200 000 hôm qua ở TK BIDV (có danh mục tay) rồi dòng ảnh −200 000 hôm nay; tương tự TCB; cặp chuyển nội bộ BIDV→TCB trong 10 phút.
- Mong đợi: dòng nhập tay được nối, giữ danh mục, không thêm dòng; cặp chuyển nội bộ ghép; lần nhập lại ảnh = 0 mới.
- Tự động hoá: vitest (mới).

### TC-DABT-018 – Sao lưu và khôi phục dòng BIDV/TCB (dateGuessed, ref, dedupeKey)
- Liên kết: BR-18 (chống mất dữ liệu), Q1. Loại: Integration. P1.
- Dữ liệu: DB có dòng BIDV (ref), dòng TCB `dateGuessed`, dòng VCB. Bước: 1) Xuất sao lưu. 2) Khôi phục vào DB trống. 3) Nhập lại ảnh TCB có ngày thật. 4) Khôi phục file sao lưu cũ (trước 2b).
- Mong đợi: mọi trường giữ nguyên gồm `dateGuessed`, `dedupeKey`; bước 3 sửa ngày thay vì thêm dòng; file cũ khôi phục không lỗi.
- Tự động hoá: vitest (mới).

### TC-DABT-019 – iPhone thật: OCR BIDV/TCB và hộp chọn ngày trong app màn hình chính
- Liên kết: BR-18, BA §7 (iPhone). Loại: Manual-iPhone. P2.
- Bước: 1) Thêm vào MH chính. 2) Chọn ảnh BIDV, TCB từ thư viện ảnh. 3) Khi hộp chọn ngày hiện, vuốt thoát app rồi mở lại. 4) Chọn lại ảnh.
- Mong đợi: số liệu khớp, hộp dùng được; sau khi app bị tắt, ảnh vẫn nhập lại được (không bị "Bỏ qua"); thời gian OCR chấp nhận được.
- Tự động hoá: manual.

## 4. Dữ liệu test dùng chung
- Fixture: `tests/fixtures/bidv_ocr_1.txt`, `bidv_ocr_2.txt`, `tcb_ocr_1.txt`, `tcb_ocr_2.txt` (đã ẩn danh, chuỗi số dư khớp: số dư trước + số tiền = số dư sau; `chainBreaks` phải rỗng).
- Tài khoản giả: BIDV `1234567890` (hiển thị `•••7890`), TCB `01234567890123`, VCB `0123456789`; sai: `98765432109876`.
- Thời gian cố định trong test: `NOW = 2026-12-16 12:00` (local). Danh mục dùng bộ mặc định của app.
- Dùng ảnh `samples/IMG_3220/3221.PNG` (BIDV) và `IMG_3224/3225.JPG` (TCB) chỉ bằng đường dẫn cục bộ, không trích số thật vào tài liệu.
