# Test case: Bộ đọc chung và ô dán chữ (`doc-chung-va-dan-chu`)

## 1. Phạm vi
- Nguồn: `qa/ba/doc-chung-va-dan-chu.md` (gồm §9 Quyết định 17/12/2026). Kiểm: bộ đọc chung, màn hình duyệt `ReviewRows.tsx` (nút "Lưu N giao dịch", "Huỷ", cảnh báo "Số dư không nối với dòng trước…"), ô "Dán chữ" trong `ImportSheet.tsx`. Không đổi schema IndexedDB (BA Q8), nên không có TC nâng cấp.
- **Không có ảnh thật của ngân hàng khác** (Agribank, MB, ví...). Mọi fixture là **tổng hợp**: `tests/fixtures/generic_sms.txt`, `generic_agribank.txt`, `generic_app_nosign.txt`. Bộ đọc chung chưa được kiểm trên OCR thật; TC-DCDC-013 là cách duy nhất dùng ảnh thật (VCB, chỉ để kiểm luồng, không để kiểm độ chính xác).
- Phần parser/định dạng/chiều/chuỗi số dư/khoá chống trùng/số TK che **đã có test** trong `tests/genericParser.test.ts`, nên không lặp lại (xem ma trận). Chỗ trống ở đây: màn hình duyệt, chọn luồng theo tài khoản, hash ảnh, nhập tay, ghép chuyển nội bộ.

## 2. Ma trận truy vết
| BR/AC | TC | Đã có (genericParser.test.ts) |
|---|---|---|
| BR-01, AC-01 | TC-DCDC-001, TC-DCDC-013 | |
| BR-02 | TC-DCDC-002, TC-DCDC-013 | `generic import works for any bank account, but not for the cash wallet` |
| BR-03, AC-08 | TC-DCDC-003, TC-DCDC-014 | |
| BR-04, AC-03, AC-04, AC-05 | (không viết mới) | `SMS with "|" separators…`, `Agribank-style…`, `decimals are dropped…` |
| BR-05 | (không viết mới) | `date without year…future…last year`, `SMS with "|"…` |
| BR-06, AC-11 | TC-DCDC-008 | `keys on the chosen account, minute precision; same SMS pasted twice is a duplicate` |
| BR-07, AC-06, AC-13 | TC-DCDC-004 | `rowsToParsed refuses rows without direction or with a future date` |
| BR-08, AC-07 | (không viết mới) | `fills an unknown direction from the balance difference…`, `#7 …nearest EARLIER balance` |
| BR-09 | TC-DCDC-004 | |
| BR-10, AC-09 | TC-DCDC-005 | |
| BR-11, AC-12 | TC-DCDC-007 | `masked tail is checked…`, `#8 a masked tail matching another account…` |
| BR-12, AC-10 | TC-DCDC-009 | `#3 first saved without time…` |
| BR-13, AC-02 | TC-DCDC-006, TC-DCDC-011, TC-DCDC-013 | |
| BR-14 | TC-DCDC-010 | |
| Chuyển nội bộ với dòng chung (rủi ro BA §7) | TC-DCDC-012 | |
| Q6 cảnh báo số dư | TC-DCDC-015 | `flags rows whose balance does not follow…` |
| Q9 lưu bị từ chối | TC-DCDC-007, TC-DCDC-014 | |

Cố ý không viết mới: BR-04, BR-05, BR-08 (đã phủ đầy đủ ở test có sẵn).

## 3. Danh sách test case

### TC-DCDC-001 – Dán chữ vào tài khoản VCB/BIDV/TCB dùng bộ đọc riêng, lưu ngay
- **Liên kết**: BR-01, BR-03 (đề xuất Q2)
- **Loại**: Integration. **Ưu tiên**: P1
- **Tiền điều kiện**: DB giả; 3 tài khoản `bankId` = `vcb`, `bidv`, `techcombank`, không có số TK.
- **Dữ liệu**: văn bản mẫu ẩn danh đúng định dạng riêng của từng ngân hàng (lấy từ `tests/fixtures/` hiện có của VCB/BIDV/TCB).
- **Các bước**: 1) Gọi luồng dán chữ (hàm chọn bộ đọc, giống `readPaste`) với từng tài khoản. 2) Đếm giao dịch trong DB.
- **Mong đợi**: bộ đọc riêng được dùng (số dòng, giây/độ chính xác như khi nhập ảnh), lưu ngay, **không** vào màn hình duyệt; số dòng giống kết quả khi đọc bằng parser riêng.
- **Tự động hoá**: vitest `tests/qa-doc-chung-va-dan-chu.test.ts`

### TC-DCDC-002 – Tài khoản không có bộ đọc riêng được chọn để nhập ảnh; ví tiền mặt thì không
- **Liên kết**: BR-02, Q1
- **Loại**: Unit. **Ưu tiên**: P2
- **Dữ liệu**: tài khoản `agribank`, `other-bank`, `other-wallet`, `cash`.
- **Các bước**: 1) Gọi hàm quyết định luồng (riêng/chung/không cho) cho từng tài khoản.
- **Mong đợi**: 3 tài khoản đầu = bộ đọc chung + duyệt; `cash` = không có ảnh, không có dán chữ.
- **Tự động hoá**: vitest

### TC-DCDC-003 – Dán chữ VCB không phải dạng VCB thì chuyển sang bộ đọc chung
- **Liên kết**: BR-03, AC-08
- **Loại**: Integration. **Ưu tiên**: P1
- **Dữ liệu**: nội dung `generic_sms.txt` dán vào tài khoản VCB (parser VCB ra 0 dòng).
- **Các bước**: 1) Chạy luồng dán chữ. 2) Kiểm DB.
- **Mong đợi**: có 2 dòng ở trạng thái duyệt, DB **chưa** có giao dịch nào.
- **Tự động hoá**: vitest

### TC-DCDC-004 – Màn hình duyệt: dòng thiếu chiều/ngày khoá nút Lưu, sửa xong mới mở
- **Liên kết**: BR-07, BR-09, AC-06, AC-13
- **Loại**: UI-Browser. **Ưu tiên**: P1
- **Tiền điều kiện**: tài khoản Agribank; Nhập từ ảnh → chọn tài khoản → ô "Dán chữ".
- **Dữ liệu**: nội dung `generic_app_nosign.txt` (dòng không dấu, không suy được chiều) + 1 dòng không ngày thêm tay vào chữ dán.
- **Các bước**: 1) Dán, bấm "Đọc nội dung đã dán". 2) Xem nút Lưu. 3) Chọn Vào/Ra cho từng dòng thiếu chiều. 4) Nhập ngày cho dòng không ngày (chọn ngày tương lai trước, rồi ngày hợp lệ).
- **Mong đợi**: bước 2 nút ghi "Còn N dòng cần điền" và bị khoá; ngày tương lai không cho Lưu; sau khi đủ, nút ghi "Lưu N giao dịch" và mở.
- **Tự động hoá**: browser

### TC-DCDC-005 – Lưu dùng giá trị đã sửa, dòng đã bỏ không được lưu
- **Liên kết**: BR-10, AC-09
- **Loại**: UI-Browser. **Ưu tiên**: P1
- **Dữ liệu**: `generic_sms.txt` (+50 000 và −20 000) trên tài khoản Agribank.
- **Các bước**: 1) Đọc. 2) Sửa số tiền dòng 1 từ 50 000 thành 75 000, đổi chiều dòng 2 từ Ra sang Vào, sửa số dư dòng 1. 3) Bỏ dòng 2 trong một lần chạy khác; lần này giữ cả hai. 4) Lưu. 5) Mở Giao dịch.
- **Mong đợi**: (lần A, bỏ dòng 2) DB có đúng 1 dòng +75 000, `dedupeKey` chứa `75000` và số dư đã sửa; (lần B) dòng 2 lưu là +20 000. Kết quả hiện "1 mới" / "2 mới".
- **Tự động hoá**: browser (phần dedupeKey kiểm thêm bằng vitest: `rowsToParsed` với giá trị đã sửa)

### TC-DCDC-006 – Huỷ khi đang duyệt không lưu gì và ảnh không bị đánh dấu đã nhập
- **Liên kết**: BR-13, AC-02
- **Loại**: Integration. **Ưu tiên**: P1
- **Dữ liệu**: văn bản tổng hợp `generic_agribank.txt` + ảnh giả có hash H (mô phỏng nhập ảnh) cho tài khoản Agribank.
- **Các bước**: 1) Đọc, vào trạng thái duyệt. 2) Bấm "Huỷ" (hoặc bỏ hết dòng). 3) Đọc lại cùng ảnh/hash H, lưu.
- **Mong đợi**: sau bước 2: bảng `transactions` và `images` không đổi. Sau bước 3: không có thông báo "Ảnh này đã nhập trước đó"; lưu thành công và hash H vào `images`.
- **Tự động hoá**: vitest

### TC-DCDC-007 – Lưu bị từ chối thì không lưu dòng nào và giữ màn hình duyệt
- **Liên kết**: BR-11, AC-12, Q9
- **Loại**: UI-Browser. **Ưu tiên**: P1
- **Tiền điều kiện**: tài khoản A (Agribank, số `1234567890`) và B (MB, số `9876543210`).
- **Dữ liệu**: chữ dán có `TK 012xxx789` (đuôi 789 không khớp A) với 2 dòng hợp lệ; và biến thể có 2 số TK khác nhau.
- **Các bước**: 1) Chọn A, dán, Đọc, điền đủ, Lưu. 2) Quan sát lỗi. 3) Chuyển tài khoản (hoặc sửa chữ) rồi Lưu lại.
- **Mong đợi**: bước 2 hiện lý do từ chối, DB không có dòng nào (kể cả dòng hợp lệ trước đó trong lô), vẫn thấy danh sách dòng đã sửa. Biến thể 2 số TK cũng bị từ chối. Bước 3 với tài khoản khớp: lưu thành công. Số che không được lưu làm số TK nào.
- **Tự động hoá**: browser (phần từ chối đã có `masked tail…`, `#8…`: chỉ kiểm giữ màn hình duyệt)

### TC-DCDC-008 – Dán lại cùng chữ sau khi sửa tay: không đếm hai lần
- **Liên kết**: BR-06, AC-11
- **Loại**: Integration. **Ưu tiên**: P1
- **Dữ liệu**: `generic_sms.txt`, tài khoản Agribank.
- **Các bước**: 1) Lưu lần 1 (chiều đã duyệt). 2) Dán lại và Lưu lần 2. 3) Dán lại với giờ lệch 1 phút ở dòng 1 (đọc sai OCR).
- **Mong đợi**: lần 2: 0 mới, 2 trùng; số dư tài khoản và tổng chi không đổi. Lần 3 (khác phút, có số dư) = giao dịch mới (khoá phút theo số dư, không ghép gần đúng): ghi rõ là hành vi chủ ý, người dùng thấy ở màn hình duyệt.
- **Tự động hoá**: vitest (phần dán 2 lần đã có; thêm ca lệch phút)

### TC-DCDC-009 – Nối với dòng nhập tay khi lưu từ bộ đọc chung
- **Liên kết**: BR-12, AC-10
- **Loại**: Integration. **Ưu tiên**: P1
- **Dữ liệu**: dòng nhập tay −20 000 cùng tài khoản, ngày 20/09/25, danh mục "Ăn uống", `categoryManual`; dòng 2 của `generic_sms.txt` (−20 000, 21/09/25 15:40); thêm ca số tiền khác (−21 000) và ca lệch 3 ngày.
- **Các bước**: 1) Lưu dòng chung. 2) Đếm dòng và tổng chi.
- **Mong đợi**: ca cùng số tiền: vẫn 1 dòng, có `dedupeKey`, giờ/số dư/nội dung từ SMS, danh mục "Ăn uống" giữ; tổng chi không tăng. Ca −21 000 và ca lệch 3 ngày: thêm dòng mới (tổng chi tăng).
- **Tự động hoá**: vitest

### TC-DCDC-010 – Dấu `dateGuessed` theo nguồn ngày
- **Liên kết**: BR-14, Q3
- **Loại**: Integration. **Ưu tiên**: P2
- **Dữ liệu**: (a) dòng có ngày trong chữ, (b) dòng không ngày, người dùng nhập ngày, (c) dòng không ngày được suy theo chuỗi số dư, (d) dòng `17/12` không năm.
- **Mong đợi**: (a) (b) (d) không có `dateGuessed`; (c) có `dateGuessed: true`.
- **Tự động hoá**: vitest

### TC-DCDC-011 – Lưu hỏng giữa chừng thì ảnh không được đánh dấu đã nhập
- **Liên kết**: BR-13
- **Loại**: Integration. **Ưu tiên**: P1
- **Dữ liệu**: 3 dòng duyệt, dòng thứ 3 làm `importParsed` ném lỗi (ví dụ tài khoản bị xoá giữa chừng hoặc số TK khác).
- **Các bước**: 1) Lưu. 2) Kiểm `images` và `transactions`.
- **Mong đợi**: không có hash trong `images`, không có dòng nào lưu; sửa lỗi rồi lưu lại thành công, hash được ghi một lần.
- **Tự động hoá**: vitest

### TC-DCDC-012 – Ghép chuyển nội bộ giữa dòng từ bộ đọc chung và dòng của ngân hàng khác
- **Liên kết**: BR-11 + quy tắc `chuyen-noi-bo` của CLAUDE.md
- **Loại**: Integration. **Ưu tiên**: P1
- **Dữ liệu**: tài khoản VCB có dòng −500 000 lúc 10:00:00 (từ ảnh VCB, đã lưu); tài khoản Agribank lưu từ chữ dán +500 000 lúc 10:04 (chỉ phút). Ca 2: +500 000 lúc 10:12 (ngoài cửa sổ 10 phút).
- **Các bước**: 1) Lưu dòng chung. 2) Chạy ghép cặp (`pairInternalTransfers`). 3) Tính tổng thu/chi.
- **Mong đợi**: ca 1: hai vế thành `chuyen-noi-bo`, tổng thu chi không đếm; ca 2: không ghép (đúng quy tắc 10 phút), +500 000 tính là thu. Dòng nhập tay không bao giờ bị ghép. Chiều sai (người dùng chọn nhầm Ra) làm ra cặp không ghép được: chỉ ghi nhận, không mong đợi tự sửa.
- **Tự động hoá**: vitest

### TC-DCDC-013 – Luồng thật với ảnh: VCB lưu ngay, ngân hàng khác vào màn hình duyệt, hash chỉ sau Lưu
- **Liên kết**: BR-01, BR-02, BR-13, AC-01, AC-02
- **Loại**: UI-Browser. **Ưu tiên**: P1
- **Tiền điều kiện**: Browser 390×844; hai tài khoản: VCB và "Agribank" (không có bộ đọc riêng); ảnh `samples/IMG_*.PNG` (ảnh VCB thật, giữ trong máy, không đưa vào repo).
- **Các bước**: 1) Chọn tài khoản VCB, chọn ảnh: quan sát. 2) Chọn tài khoản Agribank, chọn cùng ảnh (chữ VCB đi qua bộ đọc chung). 3) Bấm "Huỷ". 4) Chọn lại ảnh, điền chiều/ngày còn thiếu, Lưu.
- **Mong đợi**: bước 1 lưu ngay, báo mới/trùng, không duyệt. Bước 2: vào màn hình duyệt, DB không đổi. Bước 3: DB không đổi, không có "Ảnh này đã nhập trước đó" ở bước 4. Bước 4: lưu thành công; chạy lại ảnh = "Ảnh này đã nhập trước đó".
- **Tự động hoá**: browser

### TC-DCDC-014 – Tài khoản có bộ đọc riêng mà ảnh/chữ ra 0 dòng
- **Liên kết**: BR-03, A4 (ảnh), A1
- **Loại**: Integration. **Ưu tiên**: P2
- **Dữ liệu**: (a) ảnh/chữ rỗng nhận vào tài khoản VCB; (b) chữ chỉ có tin tức không có giao dịch vào tài khoản Agribank.
- **Mong đợi**: (a) ảnh: báo lỗi như hiện nay, không dùng bộ đọc chung; chữ dán: sang bộ đọc chung, vẫn 0 dòng thì báo không tìm thấy giao dịch. (b) báo không tìm thấy. Không lưu gì, không đánh dấu hash.
- **Tự động hoá**: vitest

### TC-DCDC-015 – Màn hình duyệt cảnh báo số dư không nối chuỗi, nhưng không chặn Lưu
- **Liên kết**: Q6, Q7
- **Loại**: Unit (logic `chainWarnings`) + kiểm giao diện thủ công trong Browser pane. **Ưu tiên**: P2
- **Dữ liệu**: `generic_sms.txt` sửa số dư dòng 2 thành 1 000 000 (không nối).
- **Mong đợi**: dòng 2 tô vàng kèm chữ "⚠️ Số dư không nối với dòng trước: có thể đọc sai hoặc tin nhắn giả. Kiểm tra lại."; sửa số dư về 1 214 567 thì cảnh báo mất; nút Lưu vẫn mở được khi còn cảnh báo.
- **Tự động hoá**: vitest cho `chainWarnings` (đã có: `flags rows whose balance does not follow…`); phần giao diện: manual (ngân sách UI-Browser đã dùng hết cho 004, 005, 007, 013).

## 4. Dữ liệu test dùng chung
- Tài khoản: `cash`; `vcb` số `0011223344`; `bidv`; `techcombank`; `agribank` số `1234567890` hoặc chưa có số; `other-bank` số `9876543210`. Tất cả giả.
- OCR/chữ mẫu: `tests/fixtures/generic_sms.txt` (chuỗi số dư: 1 234 567 − 20 000 sau khi +50 000 từ 1 184 567 → khớp: 1 184 567 + 50 000 = 1 234 567, 1 234 567 − 20 000 = 1 214 567), `generic_agribank.txt`, `generic_app_nosign.txt` (không dấu, chiều lấy từ từ chỉ chiều hoặc để trống).
- Số TK che luôn dạng `012xxx789`; ảnh thật chỉ tham chiếu bằng đường dẫn `samples/IMG_*.PNG`.
- Không còn câu hỏi mở của BA chặn thiết kế test (Q1–Q11 đã có quyết định).
