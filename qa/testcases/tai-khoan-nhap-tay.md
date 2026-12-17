# Test case: Tài khoản, nhập tay, chuyển giữa tài khoản, Vay nợ (slug `ACC`)

## 1. Phạm vi
- Tài liệu BA nguồn: `qa/ba/tai-khoan-nhap-tay.md` (BR-ACC-01..20, AC-ACC-01..16 và mục "Quyết định của người dùng" 17/12/2026).
- Đang kiểm: app Money Trail, CSDL IndexedDB `money-trail` phiên bản hiện hành (v6) kèm thay đổi đang code song song: trường `transferPeer`, chặn số TK trùng, gộp giữ sửa tay + `initialBalance`, Sổ nợ chuẩn hoá tên.
- **Các BR/AC mâu thuẫn với quyết định thì theo quyết định**: AC-ACC-16 (xoá một vế, vế kia còn) và BR-ACC-04 (không kiểm tra số TK trùng), BR-ACC-08 (mất `initialBalance`, xoá dòng nguồn không giữ sửa tay), BR-ACC-20 (phân biệt hoa/thường) được thay bằng hành vi mới ở TC-ACC-002, 008, 013, 017. Dòng chuyển cũ không có `transferPeer` giữ hành vi cũ.
- Hành vi chưa đổi (Q4): ẩn tài khoản vẫn tính thu chi + Sổ nợ, số dư không vào Tổng.
- Hiệu lực với Q1 cho "cặp ghép từ ảnh" (`pairInternalTransfers` gắn `transferPeer`) chỉ kiểm ở mức phần liên kết (TC-ACC-013), logic ghép thuộc tài liệu `doc-anh-bidv-techcombank`.

## 2. Ma trận truy vết
| BR/AC | TC |
|---|---|
| BR-ACC-01, AC-ACC-01 | 001 |
| BR-ACC-02, BR-ACC-03, AC-ACC-02 | 001, 002, 003 |
| BR-ACC-04 (thay bằng Q2) | 002, 003 |
| BR-ACC-05, AC-ACC-03 | 004 |
| BR-ACC-06, AC-ACC-04, Q4 | 005 |
| BR-ACC-07, AC-ACC-06 | 006 |
| BR-ACC-08, AC-ACC-05, Q3 | 007, 008 |
| BR-ACC-09, AC-ACC-07 | 009 |
| BR-ACC-10, AC-ACC-08 | 010 |
| BR-ACC-11, AC-ACC-13 | 010, 018 |
| BR-ACC-12, AC-ACC-09 | 011 |
| BR-ACC-13, BR-ACC-14, AC-ACC-10 | 012 |
| BR-ACC-15, AC-ACC-11 | 015 |
| BR-ACC-16, AC-ACC-12 | 016 |
| BR-ACC-17, AC-ACC-15 | 013, 019 |
| BR-ACC-18, AC-ACC-13 | 018, 019 |
| BR-ACC-19, AC-ACC-16 (thay bằng Q1) | 013, 014 |
| BR-ACC-20, AC-ACC-14, Q5 | 017 |
| Q1 | 013, 014, 020 |
| Q2 | 002, 003 |
| Q3 | 008 |
| Q5 | 017 |
| Rủi ro biên 8 (parseMoney, thời gian tương lai), 9 (iPhone) | 018, 021 |
| Rủi ro biên 10 (sao lưu) | 020 |

Cố ý không test riêng: rủi ro biên 2 (đếm hai lần rút ATM) và 5 (dòng nhập tay sớm hơn ảnh): BA coi là hạn chế đã biết, TC-016 chỉ ghi nhận hành vi hiện tại.

## 3. Danh sách test case

### TC-ACC-001 – CSDL mới chỉ có `cash`; tạo tài khoản hợp lệ
- **Liên kết**: BR-ACC-01, 02, 03; AC-ACC-01, 02
- **Loại**: Integration | **Ưu tiên**: P2
- **Tiền điều kiện**: CSDL mới (fake IndexedDB).
- **Dữ liệu test**: bankId `vcb` tên "  Lương VCB  "; số TK "12-34-56"; lần khác số "123"; lần khác tên "   ".
- **Các bước**: 1) Đọc `accounts`. 2) `deleteAccount('cash')`. 3) `createAccount` với từng bộ dữ liệu ở trên.
- **Kết quả mong đợi**: 1) Đúng 1 tài khoản `cash`, `type:'cash'`. 2) Ném lỗi "Không xoá được ví tiền mặt.", `cash` còn. 3) Bộ 1: id bắt đầu `acc-`, `type:'bank'`, `name:'Lương VCB'`, `number:'123456'`, `order` = max+1. Bộ "123": không lưu `number` (undefined). Tên rỗng/chỉ khoảng trắng: bị từ chối, số tài khoản không đổi.
- **Tự động hoá**: vitest `tests/qa-tai-khoan-nhap-tay.test.ts`

### TC-ACC-002 – Chặn số TK trùng khi tạo/sửa (Q2)
- **Liên kết**: BR-ACC-03, 04 (thay bằng Q2); Q2
- **Loại**: Integration | **Ưu tiên**: P1
- **Tiền điều kiện**: tài khoản A tên "VCB chính" số `0123456789012`; tài khoản B tên "VCB phụ" không số.
- **Dữ liệu test**: số mới `0123456789012`, số cuối `9012` (khớp A theo `accountNumberMatches`), số `55556666`, số 3 chữ số `901`.
- **Các bước**: 1) Tạo tài khoản C với số `0123456789012`. 2) Tạo C với `9012`. 3) Sửa B đặt số `0123456789012`. 4) Sửa B đặt số `55556666`. 5) Sửa A đặt lại đúng số của chính nó.
- **Kết quả mong đợi**: 1-3) Bị từ chối, thông báo có tên "VCB chính", không có tài khoản mới, B không đổi. 4) Thành công. 5) Thành công (không tự trùng với mình). Số 3 chữ số không bị coi là trùng (chưa có số).
- **Tự động hoá**: vitest

### TC-ACC-003 – Form sửa số TK: cảnh báo khi tài khoản đã có giao dịch từ ảnh (Q2)
- **Liên kết**: BR-ACC-03; Q2
- **Loại**: UI-Browser | **Ưu tiên**: P1
- **Tiền điều kiện**: tài khoản A số `0123456789012` có 2 dòng ảnh (có `dedupeKey`); tài khoản B chưa ảnh, tên "VCB phụ".
- **Các bước**: 1) Cài đặt → chạm B → nhập số "123" → quan sát nút Lưu. 2) Nhập số của A → Lưu. 3) Chạm A → đổi số thành `99998888` → Lưu → bấm Huỷ ở hộp xác nhận. 4) Lặp lại, bấm Đồng ý. 5) Cài đặt → Thêm tài khoản, nhập "123".
- **Kết quả mong đợi**: 1) Lưu khoá, hiện "Nhập ít nhất 4 số cuối, hoặc để trống.". 2) Báo lỗi có tên "Tiền mặt" không (đúng: tên tài khoản A), B không đổi. 3) Hiện cảnh báo có tác động chống trùng; Huỷ thì số A vẫn `0123456789012`. 4) Số A thành `99998888`. 5) Lưu khoá với cùng thông báo.
- **Tự động hoá**: browser (390×844)

### TC-ACC-004 – Xoá tài khoản chỉ khi trống
- **Liên kết**: BR-ACC-05; AC-ACC-03
- **Loại**: Integration | **Ưu tiên**: P1
- **Tiền điều kiện**: tài khoản X có 1 giao dịch; Y có 1 khoản cố định, 0 giao dịch; Z trống.
- **Các bước**: 1) `deleteAccount(X)`. 2) `deleteAccount(Y)`. 3) `deleteAccount(Z)`. 4) Đếm lại giao dịch/khoản cố định/tài khoản.
- **Kết quả mong đợi**: 1, 2) Ném lỗi, tài khoản + giao dịch + khoản cố định còn nguyên (đếm bằng trước). 3) Xoá được. Thông báo UI cho X: "Không xoá được: đã có 1 giao dịch (hãy ẩn)" (kiểm trong TC-014 nếu cần).
- **Tự động hoá**: vitest

### TC-ACC-005 – Ẩn tài khoản: loại khỏi số dư/Tổng/ô chọn, vẫn tính thu chi và Sổ nợ
- **Liên kết**: BR-ACC-06; AC-ACC-04; Q4
- **Loại**: Integration | **Ưu tiên**: P1
- **Tiền điều kiện**: A (ẩn, `hidden:true`) có Chi −100.000 trong tháng 2026-12, và Vay nợ `Nam` −500.000; B bình thường có số dư 2.000.000; `cash` 0.
- **Các bước**: 1) `totals` tháng 2026-12. 2) `loanBalances`. 3) Lấy danh sách tài khoản cho ô chọn Nhập tay và danh sách số dư + Tổng trên Tổng quan (hàm/lọc dùng trong `Home.tsx`, `ManualForm.tsx`). 4) Bỏ `hidden` rồi so lại.
- **Kết quả mong đợi**: 1) Chi gồm 100.000 (vay-no không tính). 2) `Nam` = +500.000 ("nợ bạn"). 3) A không có trong ô chọn, số dư, Tổng; Tổng = số dư B + cash. 4) Hiện lại thì A xuất hiện, giao dịch không đổi.
- **Tự động hoá**: vitest

### TC-ACC-006 – Gộp bị từ chối khi vi phạm ràng buộc
- **Liên kết**: BR-ACC-07; AC-ACC-06
- **Loại**: Integration | **Ưu tiên**: P1
- **Tiền điều kiện**: `cash`, tài khoản bank X (`bankId:'vcb'`) với 2 giao dịch, Y bank khác.
- **Các bước**: 1) `mergeAccounts(X,'cash')`. 2) `mergeAccounts('cash',Y)`. 3) `mergeAccounts(X,X)`. 4) Chụp lại toàn bộ DB so với trước.
- **Kết quả mong đợi**: cả 3 lời gọi ném lỗi, DB y hệt trước (accounts, transactions, recurring).
- **Tự động hoá**: vitest

### TC-ACC-007 – Gộp: dòng trùng chỉ còn 1, nhập tay chuyển sang, khoản cố định theo, atomic
- **Liên kết**: BR-ACC-07, 08; AC-ACC-05
- **Loại**: Integration | **Ưu tiên**: P1
- **Tiền điều kiện**: A (`vcb`, số `0123456789012`) có 3 dòng ảnh `a1,a2,a3` (a1 trùng khoá với dòng `b1` của B sau rekey), 1 dòng nhập tay `m1`, 1 khoản cố định `r1`. B (`vcb`, chưa số) có `b1` và `b2`.
- **Các bước**: 1) `mergeAccounts(A,B)`. 2) Đọc kết quả. 3) Lặp lại kịch bản trên một bản sao DB nhưng làm hàm ghi thất bại giữa chừng (ví dụ đưa `to` không tồn tại sau khi kiểm hợp lệ, hoặc mock lỗi ở bước `bulkPut`).
- **Kết quả mong đợi**: 1-2) B có đúng 4 dòng ảnh khoá khác nhau + `m1` (B = `b1,b2,a2,a3,m1`), a1 không còn dòng nào; mọi dòng có `accountId=B`; `r1.accountId=B`; A bị xoá; B nhận số `0123456789012`. 3) Lỗi giữa chừng: DB y hệt trước (toàn bộ trong 1 transaction).
- **Tự động hoá**: vitest

### TC-ACC-008 – Gộp giữ sửa tay và số dư ban đầu (Q3)
- **Liên kết**: BR-ACC-08 (thay bằng Q3); Q3
- **Loại**: Integration | **Ưu tiên**: P1
- **Tiền điều kiện**: A `initialBalance` 300.000, B `initialBalance` 1.000.000 (cả hai chưa có `balance` trong dòng). Cặp dòng trùng:

| Cặp | Dòng A | Dòng B (đích) |
|---|---|---|
| p1 | `categoryManual:true`, `categoryId:'an-uong'`, note "pho" | `categoryManual:false`, `categoryId:'khac'`, note rỗng |
| p2 | `categoryManual:false` | `categoryManual:true`, `categoryId:'cafe'`, note "cf" |
| p3 | `person:'Nam'`, note "ghi A" | `person` rỗng, note "ghi B" |

- **Các bước**: 1) `mergeAccounts(A,B)`. 2) Đọc p1,p2,p3 ở B và `initialBalance` của B.
- **Kết quả mong đợi**: p1 B nhận `categoryId='an-uong'`, `categoryManual:true`, note "pho" (đích rỗng thì nhận; note đích rỗng nên lấy từ nguồn). p2 giữ `cafe`/note "cf". p3: `person` = "Nam" (đích trống), note vẫn "ghi B" (đích đã có, không đè). Mỗi cặp còn 1 dòng. `initialBalance` B = 1.300.000.
- **Tự động hoá**: vitest

### TC-ACC-009 – Nâng cấp từ DB v3 lên bản hiện hành
- **Liên kết**: BR-ACC-09; AC-ACC-07
- **Loại**: Integration | **Ưu tiên**: P1
- **Tiền điều kiện**: tạo DB `money-trail` ở schema v3 (Dexie raw) với: `settings.cashInitial = 250000`; giao dịch VCB số `0123456789012` (2 dòng), giao dịch `source:'cash'` (1 dòng), 1 dòng thiếu `account`.
- **Các bước**: 1) Mở bằng `db.ts` hiện hành (chạy upgrade). 2) Đọc `accounts`, `transactions`.
- **Kết quả mong đợi**: có `cash` (`initialBalance` 250.000) và `vcb-0123456789012` (`bankId:'vcb'`, tên "VCB •••9012"); dòng VCB → tài khoản vcb, dòng cash và dòng thiếu `account` → `cash`; không dòng nào thiếu `accountId`; danh mục mặc định còn đủ, không đè tên/ẩn (kiểm thêm 1 danh mục đã ẩn vẫn ẩn).
- **Tự động hoá**: vitest

### TC-ACC-010 – `addManual` Chi/Thu: dữ liệu lưu và ảnh hưởng số dư
- **Liên kết**: BR-ACC-10, 11; AC-ACC-08
- **Loại**: Integration | **Ưu tiên**: P1
- **Tiền điều kiện**: `cash` `initialBalance` 1.000.000; tài khoản bank B.
- **Dữ liệu test**: (a) Chi 50.000 "an-uong" cash ghi chú "  pho  " lúc `2026-12-10T08:30`; (b) Thu 200.000 "thu-khac" vào B; (c) accountId `acc-khong-ton-tai`; (d) vay-no có person "  ", rồi person "Nam".
- **Các bước**: 1) `addManual` cho (a), (b). 2) `addManual` cho (c), (d).
- **Kết quả mong đợi**: (a) `amount:-50000`, `source:'cash'`, `categoryManual:true`, `memo:'pho'`, `datetime:'2026-12-10T08:30:00'`, không `dedupeKey`, không `balance`; số dư cash 950.000, Chi tháng 50.000. (b) `amount:200000`, `source:'bank'`, Thu tháng 200.000. (c) ném "Không tìm thấy tài khoản.", không lưu gì. (d) person rỗng/khoảng trắng: không lưu `person` (hoặc bị từ chối ở form, xem TC-018); person "Nam": lưu `person:'Nam'`.
- **Tự động hoá**: vitest

### TC-ACC-011 – Danh mục chọn được theo ngữ cảnh nhập tay
- **Liên kết**: BR-ACC-12; AC-ACC-09
- **Loại**: Unit | **Ưu tiên**: P2
- **Dữ liệu test**: bảng (tab, loại tài khoản).

| Tab | Tài khoản | `rut-tien-mat` | `nop-tien-mat` | `chuyen-noi-bo` | `thu-chi-ho`/`vay-no` |
|---|---|---|---|---|---|
| Chi | cash | không | không | không | có |
| Chi | bank | có | không | không | có |
| Thu | cash | không | không | không | có |
| Thu | bank | không | có | không | có |

- **Các bước**: gọi `transferAllowed` (hoặc hàm lọc danh mục của `ManualForm`) cho từng dòng.
- **Kết quả mong đợi**: đúng như bảng.
- **Tự động hoá**: vitest

### TC-ACC-012 – `addTransfer`: hai dòng liên kết, số dư, tổng thu chi, từ chối đầu vào xấu
- **Liên kết**: BR-ACC-13, 14, 16; AC-ACC-10; Q1
- **Loại**: Integration | **Ưu tiên**: P1
- **Tiền điều kiện**: bank B `initialBalance` 1.000.000 (chưa ảnh), `cash` `initialBalance` 0; tháng 2026-12 chưa có giao dịch khác.
- **Các bước**: 1) `addTransfer(B,'cash',300000,'2026-12-10T09:00',note)`. 2) `totals` tháng và số dư hai tài khoản. 3) Thử `addTransfer(B,B,…)`, số tiền 0, số tiền -5.
- **Kết quả mong đợi**: 1) Đúng 2 dòng `chuyen-noi-bo`: B −300.000, cash +300.000, cùng thời gian/ghi chú, `categoryManual:true`, và **`transferPeer` của mỗi dòng = id dòng kia**. 2) B = 700.000, cash = 300.000, Thu = 0, Chi = 0. 3) "Chọn hai tài khoản khác nhau." cho nguồn = đích; số tiền ≤ 0 bị từ chối; không dòng mới (vẫn đúng 2 dòng) và không dòng mồ côi một vế.
- **Tự động hoá**: vitest

### TC-ACC-013 – Sửa/xoá một vế chuyển có `transferPeer`; dòng cũ không có peer
- **Liên kết**: BR-ACC-17, 19; AC-ACC-15, 16 (thay bằng Q1); Q1
- **Loại**: Integration | **Ưu tiên**: P1
- **Tiền điều kiện**: cặp chuyển từ TC-012 (B −300.000 / cash +300.000, 2026-12-10T09:00) và cặp thứ hai do `pairInternalTransfers` từ hai dòng ảnh (kiểm có `transferPeer`). Một cặp "cũ" (2 dòng `chuyen-noi-bo` không `transferPeer`).
- **Các bước**: 1) Sửa vế cash số tiền thành 450.000 (qua hàm lõi/Dexie như `TxEditor`). 2) Sửa thời gian vế B thành `2026-12-11T10:15`. 3) Xoá vế cash. 4) Với cặp cũ: xoá một vế. 5) Với cặp cũ: sửa số tiền một vế.
- **Kết quả mong đợi**: 1) Vế cash +450.000, vế B −450.000. 2) Cả hai `datetime` = `2026-12-11T10:15:00`, `dateGuessed:false`. 3) Cả hai dòng bị xoá. 4) Chỉ dòng đó bị xoá, vế kia còn (hành vi cũ). 5) Chỉ dòng đó đổi. Chiều tiền được giữ ở mọi bước sửa (vế nguồn luôn âm).
- **Tự động hoá**: vitest (nếu logic nằm trong `TxEditor.tsx` thì tester yêu cầu tách hàm hoặc kiểm bằng TC-014)

### TC-ACC-014 – UI Sửa giao dịch chuyển: không đổi danh mục, xác nhận xoá cả hai
- **Liên kết**: BR-ACC-17, 19; Q1
- **Loại**: UI-Browser | **Ưu tiên**: P1
- **Tiền điều kiện**: cặp chuyển nhập tay B→Tiền mặt 300.000; một cặp cũ không `transferPeer`.
- **Các bước**: 1) Giao dịch → chạm vế Tiền mặt. 2) Xem mục danh mục. 3) "Sửa số liệu" → số tiền "450k" → Lưu; mở lại vế B. 4) Chạm "Xoá giao dịch" → đọc hộp xác nhận → Huỷ. 5) Xoá lại → Đồng ý. 6) Mở một vế của cặp cũ, xem danh mục và nút xoá.
- **Kết quả mong đợi**: 2) Chỉ hiện "Chuyển giữa tài khoản" (không có danh sách để đổi). 3) Vế B −450.000. 4) Hộp xác nhận nói rõ sẽ xoá cả giao dịch ở tài khoản kia; Huỷ thì cả hai còn. 5) Cả hai biến mất, số dư hai tài khoản về như chưa chuyển. 6) Cặp cũ: hành vi cũ (xoá chỉ một vế).
- **Tự động hoá**: browser

### TC-ACC-015 – Rút tiền mặt từ bank cộng ví tiền mặt, không tính chi
- **Liên kết**: BR-ACC-15, 14; AC-ACC-11
- **Loại**: Integration | **Ưu tiên**: P1
- **Tiền điều kiện**: `cash` initial 100.000; bank B initial 5.000.000, chưa ảnh.
- **Các bước**: 1) `addManual` Chi `rut-tien-mat` 200.000 trên B. 2) `addManual` Thu `nop-tien-mat` 50.000 trên B. 3) Đọc `cashBalance`, `accountBalances(B)`, `totals`.
- **Kết quả mong đợi**: cash = 100.000 + 200.000 − 50.000 = 250.000; B = 5.000.000 − 200.000 + 50.000 = 4.850.000; Thu/Chi tháng đều 0.
- **Tự động hoá**: vitest

### TC-ACC-016 – Số dư bank: dòng nhập tay trước/sau ảnh mới nhất
- **Liên kết**: BR-ACC-16; AC-ACC-12
- **Loại**: Integration | **Ưu tiên**: P1
- **Tiền điều kiện**: bank B có 1 dòng ảnh `2026-12-10T10:00:00` `amount −20.000`, `balance 5.000.000`. Một bank khác B2 chỉ có `initialBalance` 1.000.000 và 1 dòng nhập tay −100.000.
- **Các bước**: 1) Nhập tay Chi 100.000 lúc `2026-12-10T09:00` và Chi 50.000 lúc `2026-12-10T11:00` vào B. 2) Thêm dòng nhập tay đúng `10:00`, −30.000. 3) Đọc số dư B và B2.
- **Kết quả mong đợi**: B = 5.000.000 − 50.000 = 4.950.000 (dòng 09:00 và 10:00 bị bỏ qua theo BR-16). B2 = 900.000.
- **Tự động hoá**: vitest

### TC-ACC-017 – Sổ nợ: chuẩn hoá tên (Q5), triệt tiêu, thứ tự
- **Liên kết**: BR-ACC-20; AC-ACC-14; Q5
- **Loại**: Integration | **Ưu tiên**: P1
- **Dữ liệu test**: `vay-no` Chi −1.000.000 person `NGUYEN VAN A`; Thu +400.000 `nguyen van a `; Thu +100.000 `Nguyen  Van A` (hai khoảng trắng); Chi −300.000 `Năm`; Chi −700.000 `Nam`; Thu +500.000 `nguyen van a` mới nhất (tên hiển thị tên của dòng này); một dòng `vay-no` không person.
- **Các bước**: 1) `loanBalances`. 2) Thêm Thu 500.000 `NGUYEN VAN A`. 3) Xem lại.
- **Kết quả mong đợi**: 1) "nguyen van a" gộp 1 người: −(−1.000.000 + 400.000 + 100.000 + 500.000) = 0 → ẩn (tên hiển thị khi có số dư là của dòng mới nhất); `Năm` ≠ `Nam` (hai người khác nhau, +300.000 và +700.000), sắp theo |số dư| giảm: `Nam` 700.000 trước `Năm` 300.000. Dòng không person không làm hỏng (gom tên rỗng hoặc bị bỏ, ghi nhận hành vi). 2) Thêm Thu 500.000 `NGUYEN VAN A` (mới nhất): số dư = −(0 + 500.000) = −500.000 ("bạn nợ 500.000"), tên hiển thị `NGUYEN VAN A` (tên của dòng mới nhất). Tổng Thu/Chi tháng không gồm các dòng này.
- **Tự động hoá**: vitest

### TC-ACC-018 – UI Nhập tay: điều kiện khoá nút Lưu, Vay nợ cần tên, parseMoney
- **Liên kết**: BR-ACC-11, 12, 18; AC-ACC-13; rủi ro biên 8
- **Loại**: UI-Browser | **Ưu tiên**: P1
- **Tiền điều kiện**: CSDL mới + 1 tài khoản bank B; 390×844.
- **Các bước**: 1) Mở nhập tay, tab Chi: số tiền trống/"0" → xem nút Lưu. 2) Nhập "1.5" rồi "50k" rồi "1,5tr" và đọc số hiển thị/xem trước. 3) Chọn danh mục Vay nợ, để trống rồi nhập chỉ dấu cách ở "Vay / cho vay với ai". 4) Nhập tên "Nam", Lưu. 5) Tab Chi với Tiền mặt: kiểm danh mục (không có Rút/Nộp/Chuyển); đổi sang B: có "Rút tiền mặt". 6) Bật "Nhập tiếp khoản khác", Lưu một khoản. 7) Tab Chuyển: chọn Từ = Sang.
- **Kết quả mong đợi**: 1) Lưu khoá. 2) "50k" = 50.000; "1,5tr" = 1.500.000; "1.5" = 15 (ghi nhận, không phải lỗi). 3) Lưu khoá khi tên rỗng/khoảng trắng. 4) Lưu thành công; giao dịch có `person:'Nam'`, amount âm. 5) Đúng như BR-12. 6) Form giữ tài khoản/danh mục/thời gian, xoá số tiền + ghi chú. 7) "Sang tài khoản" không cho chọn trùng nguồn (hoặc Lưu khoá).
- **Tự động hoá**: browser

### TC-ACC-019 – UI Sửa giao dịch thường: số tiền giữ chiều, Vay nợ cần tên, đổi danh mục
- **Liên kết**: BR-ACC-17, 18; AC-ACC-13, 15
- **Loại**: UI-Browser | **Ưu tiên**: P1
- **Tiền điều kiện**: dòng nhập tay Chi −50.000 "an-uong" lúc `2026-12-10T08:30`, `dateGuessed:true`.
- **Các bước**: 1) Chạm dòng → "Sửa số liệu" → số tiền "0" → quan sát Lưu. 2) Nhập "70k" → Lưu. 3) Đổi danh mục sang Vay nợ, để trống tên → quan sát Lưu; nhập "Nam" → Lưu. 4) Đổi danh mục về "Ăn uống" → Lưu, mở lại. 5) Đổi thời gian → Lưu.
- **Kết quả mong đợi**: 1) Lưu khoá. 2) `amount:-70000`. 3) Lưu khoá khi tên trống; sau đó `categoryId:'vay-no'`, `person:'Nam'`, `categoryManual:true`. 4) `person` bị xoá, `categoryId:'an-uong'`. 5) `dateGuessed:false`, tài khoản/chiều tiền không đổi được (không có ô chọn).
- **Tự động hoá**: browser

### TC-ACC-020 – Sao lưu/khôi phục giữ `transferPeer`, `hidden`, `person`, tài khoản
- **Liên kết**: Q1; rủi ro biên 10; BR-ACC-09
- **Loại**: Integration | **Ưu tiên**: P1
- **Tiền điều kiện**: DB có: cặp chuyển có `transferPeer`, tài khoản ẩn, dòng `vay-no` có `person`, tài khoản số `0123456789012`.
- **Các bước**: 1) Xuất sao lưu. 2) Nhập vào DB trống. 3) So `transferPeer` hai dòng, `hidden`, `person`, số TK. 4) Nhập thêm một file sao lưu v3 tối thiểu (có VCB + tiền mặt). 5) Nhập file có giao dịch trỏ `accountId` không tồn tại.
- **Kết quả mong đợi**: 3) Mọi trường giống hệt, `transferPeer` vẫn trỏ đúng id dòng kia (id không bị đổi lúc nhập). 4) Sinh `cash` + `vcb-…`, mọi dòng có `accountId`. 5) Bị từ chối, dữ liệu cũ nguyên vẹn.
- **Tự động hoá**: vitest

### TC-ACC-021 – iPhone thật: `datetime-local` trống và hộp xác nhận ở chế độ màn hình chính
- **Liên kết**: rủi ro biên 9; BR-ACC-11, 19, 07
- **Loại**: Manual-iPhone | **Ưu tiên**: P3
- **Tiền điều kiện**: app đã Thêm vào MH chính trên iPhone, có 2 tài khoản cùng ngân hàng.
- **Các bước**: 1) Mở nhập tay, xoá ô ngày giờ (nếu có thể) → xem nút Lưu. 2) Xoá một vế chuyển. 3) Gộp tài khoản.
- **Kết quả mong đợi**: 1) Lưu khoá, nhắc "Chọn ngày giờ". 2, 3) Hộp xác nhận hiện được, bấm Huỷ không đổi gì, bấm Đồng ý thực hiện.
- **Tự động hoá**: manual

## 4. Dữ liệu test dùng chung
- **Tài khoản**: `cash` ("Tiền mặt"); A "VCB chính" `bankId:'vcb'` số giả `0123456789012`; B "VCB phụ" `bankId:'vcb'` không số; C ví điện tử bất kỳ từ danh sách (`bankId` ví). Số dư đầu: ghi rõ trong từng TC.
- **Người (Sổ nợ)**: `Nam`, `Năm`, `NGUYEN VAN A` (tên giả).
- **Danh mục**: `an-uong`, `cafe`, `thu-khac`, `khac`, `rut-tien-mat`, `nop-tien-mat`, `thu-chi-ho`, `vay-no`, `chuyen-noi-bo`.
- **Chuỗi số dư ảnh** (nếu cần dựng dòng ảnh): số dư trước + số tiền = số dư sau, ví dụ 5.020.000 −20.000 = 5.000.000 lúc `2026-12-10T10:00:00`; không dùng dữ liệu thật trong `samples/`. TC của nhóm này dựng dòng ảnh trực tiếp ở mức bản ghi (có `dedupeKey`, `balance`) nên không cần chuỗi OCR.
- **Mốc thời gian**: tháng kiểm `2026-12`; luôn truyền `datetime` cố định, không dùng `new Date()`.
