# Test case: Nhập ảnh Vietcombank và chống trùng (`nhap-anh-chong-trung`)

## 1. Phạm vi
- Nguồn: `qa/ba/nhap-anh-chong-trung.md` (gồm mục "Quyết định của người dùng" 17/12/2026: Q1 bỏ ghép, Q2 xác nhận số TK lần đầu, Q3 ngày sai bị loại / ngày tương lai cảnh báo). Khi BR/AC mâu thuẫn quyết định thì theo quyết định: **AC-IMP-14 theo Q3** (ngày không tồn tại bị loại, không lưu nguyên), BR-IMP-06 theo Q2 (phải hỏi trước khi lưu), BR-IMP-16 bổ sung `transferPeer` và bỏ ghép.
- Đang kiểm: bản app có code Q1/Q2/Q3 (đang code song song), DB hiện hành (sau v6, có thể có trường `transferPeer` mới trên giao dịch; nếu dev tăng version DB thì TC-NACT-020 phải kiểm nâng cấp).
- Quy ước: tên hàm/field lấy từ CLAUDE.md (`importParsed`, `parseVcb`, `resolveUndated`, `sortChain`, `chainBreaks`, `transferPeer`). Chỗ API Q1/Q2/Q3 chưa chốt (cách trả "số thẻ bỏ vì ngày sai", "cảnh báo ngày tương lai", "cần xác nhận số TK", hàm bỏ ghép) ghi theo hành vi; tester khớp tên thật khi tự động hoá.
- Slug: `NACT`. File vitest gợi ý: `tests/qa-nhap-anh-chong-trung.test.ts`.

## 2. Ma trận truy vết
| BR/AC | TC |
|---|---|
| BR-IMP-01, AC-IMP-01 | 003 (chặn khi chưa chọn tài khoản), 001 (không tự tạo tài khoản) |
| BR-IMP-02 | 001 |
| BR-IMP-03, AC-IMP-03 | 001 |
| BR-IMP-04, BR-IMP-05, AC-IMP-02 | 001 |
| BR-IMP-06, AC-IMP-04 | 002, 003 (theo Q2) |
| BR-IMP-07, AC-IMP-05 | 004, 006 |
| BR-IMP-08, AC-IMP-14 | 005, 006, 007 |
| BR-IMP-09 | 005, 010 |
| BR-IMP-10, AC-IMP-06 | 008 |
| BR-IMP-11, AC-IMP-07, AC-IMP-08 | 009 |
| BR-IMP-12 | 009 |
| BR-IMP-13, AC-IMP-09 | 010 |
| BR-IMP-14, AC-IMP-13 | 011 |
| BR-IMP-15, AC-IMP-10, AC-IMP-11 | 012 |
| BR-IMP-16, AC-IMP-12 | 013 |
| Q1 (bỏ ghép, `transferPeer`) | 013, 014, 015, 016 |
| Q2 (xác nhận số TK) | 002, 003 |
| Q3 (ngày sai/tương lai) | 005, 006, 007 |
| BR-IMP-17 | 017 |
| BR-IMP-18, AC-IMP-15 | 018 |
| BR-IMP-19 | 019 |
| Quy tắc dữ liệu §5 (khoá cũ, `images` trong sao lưu, `transferPeer` trong sao lưu) | 020 |
| Cố ý không test riêng | Hash FNV dự phòng khi không có `crypto.subtle` (P3, hiếm; HTTPS luôn có). Chất lượng OCR ảnh thật (thuộc `doc-anh-bidv-techcombank`/chạy thủ công). Đóng app giữa lô trên iPhone thật: được TC-019 (transaction) đại diện. |

## 3. Danh sách test case

### TC-NACT-001 – Từ chối ảnh: tài khoản không hỗ trợ, nhiều số TK, số không khớp, số thuộc TK khác
- **Liên kết**: BR-IMP-01, 02, 03, 04, 05; AC-IMP-02, 03
- **Loại**: Integration | **Ưu tiên**: P1
- **Tiền điều kiện**: DB trống (chỉ `cash`); tạo tài khoản qua `createAccount`.
- **Dữ liệu test**: VCB-A `number` = `0123456789012`; VCB-B `number` = `9876543210987`; ví "Momo" (không có parser); TK VCB-C không số. Ảnh OCR mẫu (mục 4) với số `9876543210987`; ảnh trộn hai số `0123456789012` + `9876543210987`; ảnh số `0123456789012`.
- **Các bước**:
  1. `importParsed` ảnh số `9876543210987` vào VCB-A.
  2. Như trên nhưng ảnh trộn hai số, vào VCB-A.
  3. Ảnh số `0123456789012` vào ví Momo; vào `cash`.
  4. Ảnh số `0123456789012` vào VCB-B (số lưu `…0987`, ảnh `…9012`).
  5. Ảnh số lưu ngắn: VCB-C lưu `6789` (4 số) + ảnh `0123456789012` kết thúc `…9012` ≠ `6789`.
- **Kết quả mong đợi**: mỗi bước ném lỗi/trả lỗi, **0 giao dịch mới, 0 dòng `images`, số tài khoản không đổi, không có tài khoản mới**. Bước 1: thông báo nêu tên "VCB-B" và không nêu tên A. Bước 2: "Ảnh có giao dịch của nhiều tài khoản khác nhau. Không có gì được lưu." Bước 3: "Tài khoản này chưa hỗ trợ đọc ảnh, hãy nhập tay." Bước 4–5: thông báo có 4 số cuối của cả hai số (•••0987 / •••9012; •••6789 / •••9012).
- **Tự động hoá**: vitest (`tests/qa-nhap-anh-chong-trung.test.ts`)

### TC-NACT-002 – Lần nhập đầu: xác nhận số TK trước khi lưu (Q2)
- **Liên kết**: BR-IMP-06, AC-IMP-04, Q2
- **Loại**: Integration | **Ưu tiên**: P1
- **Tiền điều kiện**: VCB-C chưa có số; VCB-D lưu `6789012` (số ngắn hơn, ≥ 4 số); VCB-E số `0123456789012` đã lưu.
- **Dữ liệu test**: ảnh mẫu 3 giao dịch số `0123456789012`.
- **Các bước**:
  1. Nhập ảnh vào VCB-C ở bước "chưa xác nhận" (lõi/giao diện trả "cần xác nhận số TK" với 4 số cuối `9012`).
  2. Kiểm DB ngay lúc đó.
  3. Chạy lại với xác nhận **Huỷ**.
  4. Chạy lại với **Đồng ý**.
  5. Ảnh số `0123456789012` vào VCB-D (số lưu `6789012` là đuôi của số ảnh).
  6. Ảnh số `0123456789012` vào VCB-E (khớp hệt, đã có số).
- **Kết quả mong đợi**: bước 2 và 3: 0 giao dịch, `number` của VCB-C vẫn trống, không ghi hash. Bước 4: 3 giao dịch lưu vào VCB-C, `number` = `0123456789012`, số và giao dịch cùng một transaction (kiểm bằng TC-019). Bước 5: số hợp lệ ngắn hơn thì quyết định theo cách chốt của dev (hoặc hỏi xác nhận, hoặc nâng lên số đầy đủ); ghi rõ kết quả thực tế, giao dịch không vào tài khoản khác. Bước 6: **không hỏi**, lưu thẳng. Số TK che (SMS) không bao giờ được hỏi/lưu (không áp dụng cho bộ đọc VCB ảnh).
- **Tự động hoá**: vitest

### TC-NACT-003 – Giao diện: chọn tài khoản bắt buộc + hộp xác nhận số TK
- **Liên kết**: BR-IMP-01, BR-IMP-06, AC-IMP-01, Q2
- **Loại**: UI-Browser (390×844) | **Ưu tiên**: P1
- **Tiền điều kiện**: Cài đặt có 2 tài khoản VCB "VCB A" (chưa có số) và "VCB B" (đã có số `0123456789012`).
- **Dữ liệu test**: một ảnh mẫu `samples/IMG_*.PNG` của VCB (chỉ dùng cục bộ, không đưa vào tài liệu); nếu số trong ảnh khác, tạo VCB B theo đúng số đó.
- **Các bước**:
  1. Tổng quan → "🏦 Nhập từ ảnh".
  2. Quan sát nút chọn ảnh khi chưa chọn tài khoản.
  3. Chọn "VCB A", chọn ảnh.
  4. Quan sát hộp thoại, bấm **Huỷ**; kiểm Tổng quan.
  5. Nhập lại cùng ảnh, bấm đồng ý.
- **Kết quả mong đợi**: bước 2 nút ghi "Chọn tài khoản trước" và bị khoá. Bước 4: hộp hiện "Ảnh có số TK …<4 số cuối>. Lưu số này cho VCB A?" **trước** mọi thay đổi; Huỷ → không có giao dịch mới, ảnh không báo "đã nhập trước đó" khi chọn lại (bước 5 vẫn OCR). Bước 5: "✓ n GD", Cài đặt hiện số TK đã lưu cho VCB A.
- **Tự động hoá**: browser

### TC-NACT-004 – Hash ảnh: trùng trong lần chọn, đã nhập trước đó, không ghi khi chưa lưu hết
- **Liên kết**: BR-IMP-07, AC-IMP-05, AC-IMP-02
- **Loại**: Integration | **Ưu tiên**: P1
- **Tiền điều kiện**: VCB-A có số; hàm hash/lớp điều phối nhập ảnh gọi được (nếu logic chỉ nằm trong `ImportSheet.tsx`, tester trích hàm hoặc dùng browser; ghi lại khi chuyển).
- **Dữ liệu test**: file X (bytes bất kỳ cố định) và file X' (bytes khác, ảnh chụp lại cùng màn hình).
- **Các bước**:
  1. Chọn X, X cùng lúc (hai file giống hệt byte).
  2. Nhập thành công X; chọn lại X.
  3. Chọn X' (cùng nội dung giao dịch).
  4. Nhập một ảnh bị từ chối (TC-001 bước 1); ảnh có mục chưa suy được ngày rồi bấm "Bỏ qua".
- **Kết quả mong đợi**: 1: file thứ hai "Ảnh này đã có trong lần chọn", không OCR. 2: "Ảnh này đã nhập trước đó", OCR không chạy, 0 thay đổi. 3: OCR chạy, toàn bộ giao dịch tính "trùng", 0 dòng mới. 4: bảng `images` không có hash của các ảnh đó, chọn lại vẫn OCR được.
- **Tự động hoá**: vitest (phần hash/`images`); phần "không OCR" quan sát bằng mock OCR đếm số lần gọi.

### TC-NACT-005 – Parser VCB: dấu, giá trị không hợp lệ, ngày không tồn tại (Q3), thẻ cuối bị cắt
- **Liên kết**: BR-IMP-08, BR-IMP-09, AC-IMP-14, Q3
- **Loại**: Unit | **Ưu tiên**: P1
- **Tiền điều kiện**: `parseVcb` (+ chỉ số "thẻ bị bỏ vì ngày sai" mới từ Q3).
- **Dữ liệu test** (mỗi dòng một thẻ, số TK `0123456789012`):

  | Thẻ | Mong đợi |
  |---|---|
  | `-50,000 VND` 15-12-2026 10:00:00, thẻ khác `+120,000` | −50 000 / +120 000 |
  | dấu `–`, `—`, `~` | tiền ra (âm) |
  | số tiền 0 | bỏ |
  | ngày `31-02-2026`; tháng `13`; ngày `00`/`32` | **không lưu**, đếm vào "bỏ vì ngày sai" |
  | giờ `24:00:00`, phút `60`, giây `60` | bỏ |
  | năm OCR `2062` / `2028` (sau hôm nay) | vẫn trả về giao dịch, có cờ "tương lai" (xem TC-006) |
  | thẻ cuối có số dư nhưng không có tên người nhận | `partial: true`; thẻ đủ cả hai → không `partial` |
- **Các bước**: gọi parser với từng dòng; so kết quả.
- **Kết quả mong đợi**: như cột "Mong đợi"; chuỗi sai ngày **không** còn "lưu nguyên" như hành vi cũ (AC-IMP-14 theo Q3). Thẻ không đọc được dấu/ngày giờ không ra giao dịch, không ném lỗi.
- **Tự động hoá**: vitest

### TC-NACT-006 – Nhập ảnh có ngày sai / ngày tương lai: kết quả, hash, cảnh báo (Q3)
- **Liên kết**: BR-IMP-07, Q3
- **Loại**: Integration | **Ưu tiên**: P1
- **Tiền điều kiện**: VCB-A có số; đồng hồ giả hôm nay = 2026-12-17.
- **Dữ liệu test**: ảnh 1: 2 thẻ hợp lệ + 1 thẻ `31-02-2026`. Ảnh 2: 1 thẻ 20-12-2026 (tương lai) + 1 thẻ hợp lệ. Ảnh 3: toàn thẻ hợp lệ ≤ hôm nay.
- **Các bước**: nhập lần lượt từng ảnh; đọc kết quả và bảng `images`; nhập lại ảnh 1 sau khi (giả lập) người dùng đưa ảnh đã sửa.
- **Kết quả mong đợi**: ảnh 1: lưu 2 thẻ hợp lệ, **thẻ ngày sai không lưu**, kết quả báo "1 thẻ bỏ vì ngày sai", **hash ảnh 1 không ghi** (chọn lại vẫn OCR; lần sau 2 thẻ hợp lệ tính "trùng" không nhân đôi). Ảnh 2: **cả hai** thẻ lưu (kể cả ngày 20-12), kết quả cảnh báo "kiểm tra lại" nêu số giao dịch có ngày sau hôm nay (1), hash ghi (mọi thẻ đã lưu). Ảnh 3: không cảnh báo, hash ghi. Ranh giới: thẻ ngày đúng hôm nay (17-12) **không** cảnh báo; 18-12 00:00 có cảnh báo.
- **Tự động hoá**: vitest

### TC-NACT-007 – Giao diện kết quả: cảnh báo ngày sai và ngày tương lai (Q3)
- **Liên kết**: Q3, BR-IMP-07
- **Loại**: UI-Browser (390×844) | **Ưu tiên**: P1
- **Tiền điều kiện**: VCB A có số, OCR chạy thật hoặc dùng hook nhập chữ OCR giả của dev (không có thì dùng ảnh `samples/IMG_*.PNG` đã được đổi ngày cục bộ; nếu không làm được, chuyển `manual`).
- **Dữ liệu test**: như TC-006 ảnh 1 và 2.
- **Các bước**: Nhập từ ảnh → VCB A → chọn ảnh 1 → xem kết quả; chọn lại cùng ảnh; làm tiếp với ảnh 2.
- **Kết quả mong đợi**: ảnh 1 hiện dòng báo số thẻ bỏ vì ngày sai, chọn lại thì không có "Ảnh này đã nhập trước đó". Ảnh 2 hiện cảnh báo ngày tương lai kèm số giao dịch; giao dịch xuất hiện trong danh sách đúng ngày; không chữ nào bị tràn khung 390 px.
- **Tự động hoá**: browser

### TC-NACT-008 – Hai ảnh chồng nhau: mỗi giao dịch đúng một dòng; hai thẻ giống hệt trong một ảnh
- **Liên kết**: BR-IMP-10, AC-IMP-06
- **Loại**: Integration | **Ưu tiên**: P1
- **Tiền điều kiện**: VCB-A có số `0123456789012`.
- **Dữ liệu test**: chuỗi số dư (mục 4): G1..G5; ảnh 1 = G1–G3, ảnh 2 = G2–G5 (chồng G2, G3). Phụ: ảnh có 2 thẻ cùng giây, cùng số tiền, cùng số dư (hai lần mua giống nhau).
- **Các bước**: nhập ảnh 1 rồi ảnh 2; nhập ảnh 2 trước rồi ảnh 1 (thứ tự ngược); nhập cả hai cùng một lần; kiểm trường hợp phụ.
- **Kết quả mong đợi**: ở cả 3 thứ tự: đúng 5 dòng, mỗi dòng có `dedupeKey` duy nhất; ảnh sau báo 2 "trùng" hoặc "bổ sung" (không "mới"). Số dư hiện tại và tổng thu chi bằng nhau giữa các thứ tự. Trường hợp phụ: ghi lại hành vi thực tế (BA §7 cảnh báo thẻ thứ hai có thể bị coi là trùng); nếu chỉ 1 dòng lưu thì báo lỗi P2 cho dev (mất giao dịch, vì số dư chuỗi sẽ lệch qua `chainBreaks`).
- **Tự động hoá**: vitest

### TC-NACT-009 – Khớp gần đúng và khớp theo phút: gộp đúng, không gộp nhầm
- **Liên kết**: BR-IMP-11, BR-IMP-12, AC-IMP-07, AC-IMP-08
- **Loại**: Integration | **Ưu tiên**: P1
- **Tiền điều kiện**: VCB-A có số; ngân hàng có giây = VCB.
- **Dữ liệu test**:

  | Ca | Đã có | Ảnh mới | Mong đợi |
  |---|---|---|---|
  | a | −50 000 12:39:10 số dư 1 000 000 | −50 000 12:59:10 cùng số dư | trùng, 1 dòng |
  | b | như a, khác ngày | ngày khác | thêm dòng mới |
  | c | như a, số dư khác | số dư khác | thêm dòng mới |
  | d | chi 50 000 / nhận 50 000 / chi 50 000 cùng ngày, số dư lặp | nhập cả 3 một ảnh | đủ 3 dòng |
  | e | `ref` lệch 3 ký tự | | dòng mới |
  | f | dòng có giây 10:00:05, −30 000, số dư 500 000 | cùng giao dịch 10:00 (không giây), thiếu số dư | cùng giao dịch: 1 dòng; bên có giây giữ `datetime` + `dedupeKey` |
  | g | hai khoản −30 000 cùng phút nhưng số dư khác nhau | | 2 dòng |
  | h | dòng cũ chuẩn `precision: 'minute'` (BIDV/TCB) | giờ lệch 2 ký tự | **không** ghép gần đúng |
- **Các bước**: mỗi ca nhập ảnh "đã có" rồi ảnh "mới", đếm dòng.
- **Kết quả mong đợi**: theo cột "Mong đợi"; mỗi dòng đã có chỉ khớp tối đa 1 giao dịch trong một lần nhập (ca d không bị gộp về 1).
- **Tự động hoá**: vitest

### TC-NACT-010 – Bổ sung nội dung bị cắt; không đổi danh mục người dùng/chuyển nội bộ/ẩn
- **Liên kết**: BR-IMP-13, BR-IMP-09, AC-IMP-09
- **Loại**: Integration | **Ưu tiên**: P1
- **Tiền điều kiện**: VCB-A có số.
- **Dữ liệu test**: dòng cũ `partial`, memo "CK toi 0123456..." (cắt), `balance` null, danh mục tự gợi ý. Ảnh sau cùng giao dịch memo "CK toi 0123456 RUT TIEN ATM", có số dư. Biến thể: dòng cũ `categoryManual`; dòng cũ `chuyen-noi-bo` (đã ghép); danh mục dòng cũ đã ẩn; memo mới ngắn hơn; 10 ký tự đầu khác nhau và dòng không `partial`.
- **Các bước**: nhập ảnh đầy đủ lên từng biến thể.
- **Kết quả mong đợi**: bản thường: memo đầy đủ, số dư điền, danh mục gợi ý lại, tính "bổ sung". `categoryManual`/`chuyen-noi-bo`/danh mục ẩn: memo cập nhật, **danh mục giữ nguyên**. Memo ngắn hơn hoặc 10 ký tự đầu khác (không partial): memo giữ nguyên, tính "trùng".
- **Tự động hoá**: vitest

### TC-NACT-011 – Sửa dòng ngày đoán (`dateGuessed`)
- **Liên kết**: BR-IMP-14, AC-IMP-13
- **Loại**: Integration | **Ưu tiên**: P2
- **Tiền điều kiện**: VCB-A có số.
- **Dữ liệu test**: dòng `dateGuessed` 12-12-2026 10:00, −80 000, số dư 920 000. Ảnh ngày thật: 15-12 (3 ngày), 19-12 (7 ngày), 20-12 (8 ngày), giờ khác 10:01, số dư khác.
- **Các bước**: nhập lần lượt từng ảnh trên bản sao dữ liệu ban đầu.
- **Kết quả mong đợi**: 3 ngày và 7 ngày: dòng cũ chuyển sang ngày thật, bỏ `dateGuessed`, vẫn 1 dòng. 8 ngày, giờ lệch, số dư lệch: dòng mới, dòng cũ giữ nguyên. Hai dòng ngày đoán cách nhau: chọn dòng gần nhất.
- **Tự động hoá**: vitest

### TC-NACT-012 – Nối dòng nhập tay với dòng từ ảnh; không ghép cặp dòng nhập tay
- **Liên kết**: BR-IMP-15, BR-IMP-16, AC-IMP-10, AC-IMP-11
- **Loại**: Integration | **Ưu tiên**: P1
- **Tiền điều kiện**: VCB-A (`0123456789012`), VCB-B có số khác; dùng `addManual`.
- **Dữ liệu test**: nhập tay −200 000, "Ăn uống" (do người dùng chọn), hôm qua 20:00, vào VCB-A. Ảnh VCB-A: −200 000 hôm nay 08:00 (12 giờ). Biến thể: ảnh lúc 25 giờ sau; nhập tay ở tài khoản khác; số tiền khác dấu; hai dòng nhập tay cùng số tiền (chọn gần nhất); nhập tay −200 000 ở A và ảnh VCB-B +200 000 sau 3 phút.
- **Các bước**: nhập ảnh vào từng biến thể.
- **Kết quả mong đợi**: ≤ 24 giờ: **1 dòng**, có `dedupeKey`, giờ/số dư/memo từ ảnh, danh mục "Ăn uống" và `categoryManual` giữ nguyên, tính "bổ sung"; 25 giờ, khác tài khoản, khác dấu: 2 dòng. Hai nhập tay: chỉ dòng gần giờ nhất được nối. Biến thể cuối: dòng nhập tay **không** thành `chuyen-noi-bo`, cũng không có `transferPeer`; tổng chi vẫn gồm khoản nhập tay.
- **Tự động hoá**: vitest

### TC-NACT-013 – Ghép cặp chuyển nội bộ, có `transferPeer`
- **Liên kết**: BR-IMP-16, AC-IMP-12, Q1
- **Loại**: Integration | **Ưu tiên**: P1
- **Tiền điều kiện**: VCB-A, BIDV-B có số.
- **Dữ liệu test**: A −500 000 10:00:00; B +500 000 10:09:00 (ghép) và 10:11:00 (không ghép, quá 10 phút); thêm trường hợp ba dòng ứng viên (chọn gần giờ nhất); dòng `categoryManual`; cùng tài khoản; số tiền lệch 1 đồng.
- **Các bước**: nhập ảnh A rồi ảnh B; lặp với 10:11; thêm ca ba ứng viên; nhập lại ảnh B (khoá chống trùng).
- **Kết quả mong đợi**: 10:09: cả hai `chuyen-noi-bo`, `transferPeer` mỗi vế = id vế kia (đối xứng), tổng thu chi của kỳ không đổi, kết quả "🔁 1 lần chuyển tiền…". 10:11 / cùng tài khoản / lệch 1 đồng / `categoryManual`: không ghép, không có `transferPeer`, cả hai tính vào thu chi. Ba ứng viên: chọn giờ gần nhất, mỗi dòng tối đa 1 cặp. Nhập lại: không ghép lại, không thêm dòng.
- **Tự động hoá**: vitest

### TC-NACT-014 – Bỏ ghép (Q1): trạng thái dữ liệu và không bị ghép lại
- **Liên kết**: Q1, BR-IMP-16, BR-IMP-13
- **Loại**: Integration | **Ưu tiên**: P1
- **Tiền điều kiện**: một cặp đã ghép từ TC-013 (A −500 000 / B +500 000).
- **Dữ liệu test**: như trên; mốc tháng có thêm chi tiêu để so tổng.
- **Các bước**:
  1. Ghi tổng thu chi trước khi bỏ ghép.
  2. Bỏ ghép qua một vế.
  3. Đọc 2 dòng; tính lại tổng.
  4. Nhập lại cùng ảnh A và B (hash ảnh đã bị bỏ → dùng ảnh `X'` khác byte); nhập thêm ảnh mới có dòng +500 000 trong 10 phút.
  5. Bỏ ghép khi vế kia đã bị xoá / `transferPeer` trỏ id không tồn tại.
  6. Gọi bỏ ghép hai lần.
- **Kết quả mong đợi**: sau bước 2 cả hai vế: A → `chuyen-khoan-di`, B → `nhan-tien`, `categoryManual: true`, `transferPeer` xoá ở **cả hai**. Tổng chi tăng 500 000 và tổng thu tăng 500 000 (khoản không còn bị ẩn). Bước 4: không ghép lại, không tự phân loại lại, vẫn 2 dòng (không nhân đôi). Bước 5: không ném lỗi, vế còn lại được trả về mục dự phòng theo dấu, không để `transferPeer` mồ côi. Bước 6: không đổi gì lần hai (idempotent), danh mục không bị ghi đè sai.
- **Tự động hoá**: vitest

### TC-NACT-015 – Giao diện kết quả nhập: danh sách cặp vừa ghép + nút Bỏ ghép (Q1)
- **Liên kết**: Q1, BR-IMP-16, AC-IMP-12
- **Loại**: UI-Browser (390×844) | **Ưu tiên**: P1
- **Tiền điều kiện**: VCB A và BIDV B có số; đã có dòng VCB A −500 000 10:00 (nhập tay hoặc từ ảnh); dùng ảnh BIDV (`samples/IMG_*.PNG`) hoặc giả lập OCR để có +500 000 lúc 10:09.
- **Dữ liệu test**: như TC-013.
- **Các bước**: Nhập từ ảnh → BIDV B → chọn ảnh → xem màn kết quả → bấm **Bỏ ghép** ở cặp → xem Tổng quan.
- **Kết quả mong đợi**: kết quả có dòng "🔁 1 lần chuyển tiền" và danh sách cặp "Chuyển giữa tài khoản" với hai vế (tên tài khoản, số tiền, giờ) và nút "Bỏ ghép". Sau khi bấm: cặp biến khỏi danh sách (hoặc báo đã bỏ ghép), Tổng quan tăng cả thu lẫn chi 500 000, hai dòng hiện danh mục "Chuyển khoản đi"/"Nhận tiền".
- **Tự động hoá**: browser

### TC-NACT-016 – Giao diện sheet sửa giao dịch: Bỏ ghép một vế (Q1)
- **Liên kết**: Q1
- **Loại**: UI-Browser (390×844) | **Ưu tiên**: P1
- **Tiền điều kiện**: có sẵn cặp đã ghép (tạo từ TC-013 hoặc seed bằng dữ liệu cục bộ); một giao dịch thường chưa ghép.
- **Dữ liệu test**: như TC-013.
- **Các bước**: Giao dịch → mở dòng vế A đã ghép → quan sát sheet → "Bỏ ghép" → mở vế B; mở một giao dịch thường.
- **Kết quả mong đợi**: sheet vế đã ghép có nút "Bỏ ghép" (giao dịch thường không có). Sau khi bấm cả hai vế đổi danh mục dự phòng, vế B không còn nút "Bỏ ghép", số liệu Tổng quan khớp TC-014.
- **Tự động hoá**: browser

### TC-NACT-017 – `resolveUndated`: chỉ gán ngày khi đúng một khả năng
- **Liên kết**: BR-IMP-17
- **Loại**: Unit | **Ưu tiên**: P2
- **Tiền điều kiện**: dữ liệu mẫu có giao dịch đã lưu và chuỗi số dư.
- **Dữ liệu test**: mục `undated` khớp đúng 1 giao dịch đã có (số tiền, số dư, HH:MM); khớp 2 giao dịch; khớp chuỗi số dư đúng 1 mốc; 2 mốc; không khớp gì.
- **Các bước**: gọi `resolveUndated` với từng ca; sau đó gọi `importParsed` với mục còn `undated`.
- **Kết quả mong đợi**: đúng 1 → gán ngày và `dateGuessed: true`; ≥ 2 hoặc 0 → vẫn `undated`; `importParsed` từ chối mục còn `undated` (0 dòng lưu cho mục đó).
- **Tự động hoá**: vitest

### TC-NACT-018 – `sortChain` và `chainBreaks`
- **Liên kết**: BR-IMP-18, AC-IMP-15
- **Loại**: Unit | **Ưu tiên**: P2
- **Tiền điều kiện**: —
- **Dữ liệu test**: chuyển tiền −1 000 000 và phí −7 700 cùng giây: 5 000 000 → 4 000 000 → 3 992 300 (đưa vào ngược thứ tự); chuỗi có lệch 1 đồng; một giao dịch thiếu số dư.
- **Các bước**: `sortChain`, rồi `chainBreaks`.
- **Kết quả mong đợi**: thứ tự chuỗi đúng, `chainBreaks` rỗng, số dư hiện tại = 3 992 300; chuỗi lệch báo đúng vị trí; thiếu số dư thì bỏ qua cặp đó, không ném lỗi. Nhóm > 5 giao dịch cùng giây: không treo, ghi lại thứ tự thực tế.
- **Tự động hoá**: vitest

### TC-NACT-019 – Lỗi giữa chừng: không lưu dòng nào (cả số TK, ghép cặp)
- **Liên kết**: BR-IMP-19, BR-IMP-06, Q2
- **Loại**: Integration | **Ưu tiên**: P1
- **Tiền điều kiện**: VCB-C chưa có số, đã có vài giao dịch; fake IndexedDB.
- **Dữ liệu test**: ảnh 3 giao dịch số `0123456789012`; ép lỗi (ném lỗi trong bước thứ 3, ví dụ mock `db.transactions.add`).
- **Các bước**: nhập với lỗi ép; kiểm DB; bỏ ép lỗi, nhập lại.
- **Kết quả mong đợi**: sau lỗi: số giao dịch bằng trước đó, `number` VCB-C vẫn trống, không có `transferPeer`/danh mục đổi dở, `images` không có hash. Nhập lại: lưu đủ 3, đúng một lần.
- **Tự động hoá**: vitest

### TC-NACT-020 – Nâng cấp DB và sao lưu: khoá cũ, `images`, `transferPeer`
- **Liên kết**: §5 quy tắc dữ liệu, BR-IMP-07, BR-IMP-10, Q1
- **Loại**: Integration | **Ưu tiên**: P1
- **Tiền điều kiện**: dựng DB phiên bản trước (v4 hoặc dữ liệu `vcb-<số TK>`), và file sao lưu cũ; nếu dev thêm `transferPeer` bằng version mới thì cả `upgrade`.
- **Dữ liệu test**: dữ liệu có giao dịch VCB với `dedupeKey` đã có + bảng `images`; một cặp chuyển nội bộ đã ghép (id hai vế).
- **Các bước**:
  1. Mở DB cũ bằng phiên bản mới, nhập lại ảnh cũ (giả lập OCR).
  2. Xuất sao lưu; nhập (thay thế toàn bộ) trên DB trống; nhập lại ảnh cũ.
  3. Nhập file sao lưu cũ (trước khi có `transferPeer`).
  4. Bỏ ghép sau khi khôi phục.
- **Kết quả mong đợi**: 1 và 2: 0 dòng mới (khoá không đổi), ảnh đã nhập vẫn báo "đã nhập trước đó" sau khôi phục. 2: `transferPeer` giữ đủ hai vế (id tham chiếu không vỡ). 3: khôi phục được, các dòng `chuyen-noi-bo` cũ không có `transferPeer` không làm app lỗi; bỏ ghép không ném lỗi với dòng kiểu này. 4: hoạt động như TC-014.
- **Tự động hoá**: vitest

## 4. Dữ liệu test dùng chung
- **Tài khoản**: `cash`; VCB-A `0123456789012`; VCB-B `9876543210987`; VCB-C chưa số; VCB-D `6789012`; BIDV-B có số giả `1122334455`; "Momo" (ví, không parser). Tất cả số là giả.
- **Danh mục**: "Ăn uống", `chuyen-khoan-di`, `nhan-tien`, `chuyen-noi-bo`, một danh mục đã ẩn.
- **Chuỗi OCR mẫu VCB (ẩn danh, định dạng thẻ)** — mỗi thẻ gồm ngày giờ, số tiền, số dư, tên người nhận giả, mã Ref giả; ví dụ:
  ```
  TK VCB 0123456789012
  -50,000 VND   15-12-2026 12:39:10
  So du: 1,000,000 VND
  Noi dung: NGUYEN VAN A chuyen tien
  Ref: FT26349000001

  +120,000 VND   15-12-2026 13:05:42
  So du: 1,120,000 VND
  Noi dung: TRAN THI B tra tien
  Ref: FT26349000002
  ```
- **Chuỗi số dư phải khớp** (số dư trước + số tiền = số dư sau), bắt đầu 1 000 000:

  | G | Giờ (15-12-2026) | Số tiền | Số dư |
  |---|---|---|---|
  | G1 | 09:00:00 | −50 000 | 950 000 |
  | G2 | 10:00:00 | +200 000 | 1 150 000 |
  | G3 | 11:30:15 | −30 000 | 1 120 000 |
  | G4 | 12:39:10 | −50 000 | 1 070 000 |
  | G5 | 14:00:00 | −120 000 | 950 000 |
- Đồng hồ giả: hôm nay = 2026-12-17 cho TC liên quan Q3. Ảnh thật `samples/IMG_*.PNG` chỉ dùng cục bộ trong TC giao diện, không sao chép nội dung vào tài liệu/fixture.
