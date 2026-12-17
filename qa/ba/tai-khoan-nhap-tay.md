# BA: Tài khoản, nhập tay, chuyển giữa tài khoản, Vay nợ (slug `ACC`)

## 1. Tổng quan
- **Mục tiêu**: mỗi người (chủ dự án và bạn bè, dữ liệu riêng trên máy) quản lý nhiều tài khoản (ví `cash` + ngân hàng/ví điện tử tự tạo), ghi thu/chi/chuyển bằng tay, sửa/xoá giao dịch, theo dõi Sổ nợ; số dư từng tài khoản và tổng thu chi phải đúng, chuyển tiền không bị tính là chi tiêu.
- **Phạm vi**: `src/core/accounts.ts`, `manual.ts`, `stats.ts` (`accountBalances`, `cashBalance`, `loanBalances`, `totals`), `AccountSheet.tsx`, phần tài khoản/gộp trong `Settings.tsx`, `ManualForm.tsx`, `TxEditor.tsx`, `TransactionList.tsx`, `ui/PersonField.tsx`, khối số dư + Sổ nợ ở `Home.tsx`.
- **Ngoài phạm vi**: nhập ảnh/chống trùng/ghép cặp (`qa/ba/doc-anh-bidv-techcombank.md`, `qa/ba/doc-chung-va-dan-chu.md`), danh mục/luật học, báo cáo/ngân sách, sao lưu, khoản cố định (`qa/ba/khoan-co-dinh.md`).

## 2. Thuật ngữ
- **Tài khoản**: `cash` (Tiền mặt, `type: 'cash'`, có sẵn, không xoá/ẩn được); tự tạo `acc-…` (luôn `type: 'bank'`, kể cả ví điện tử); cũ `vcb-<số TK>` (từ dữ liệu trước v4).
- **Giao dịch từ ảnh**: có `dedupeKey`, thường có `balance`. **Giao dịch nhập tay**: không `dedupeKey`, không `balance`, luôn `categoryManual: true`.
- **Danh mục kind `transfer`**: `rut-tien-mat`/`nop-tien-mat` (Rút/Nộp tiền mặt), `thu-chi-ho`, `vay-no`, `chuyen-noi-bo` (Chuyển giữa tài khoản). Không tính vào thu/chi.
- **Chuyển nhập tay**: `addTransfer` tạo 2 dòng nhập tay độc lập `chuyen-noi-bo` (−X ở nguồn, +X ở đích), không có liên kết giữa hai dòng.
- **Sổ nợ**: số dư nợ theo `person` = −tổng `amount` các dòng `vay-no`; dương = họ nợ bạn.

## 3. Luồng nghiệp vụ
**L1. Thêm tài khoản**: 1) Cài đặt → "Thêm tài khoản" mở `AccountSheet`. 2) Chọn ngân hàng/ví (3 nhóm: phổ biến / khác / ví điện tử; nhãn "(đọc được ảnh)"); tên tự điền `short` nếu chưa sửa tên. 3) Nhập "Số dư hiện tại" (cho phép âm, "50k", "1.2tr"), "Mục đích" (Chi tiêu/Nhận lương/Tiết kiệm/Khác/Không), số TK hoặc vài số cuối (tuỳ chọn). 4) Lưu → `createAccount`.
**L2. Sửa/ẩn/xoá**: chạm tài khoản ở Cài đặt → sửa tên, "Số dư lúc thêm vào app", mục đích, số TK (trừ `cash`). Nút "Ẩn tài khoản (giữ lịch sử)"/"Hiện lại". Nút "Xoá tài khoản" bị vô hiệu khi có giao dịch ("Không xoá được: đã có N giao dịch (hãy ẩn)").
**L3. Gộp**: ở dòng tài khoản `bank` trong Cài đặt, ô "Gộp vào…" (chỉ liệt kê tài khoản cùng `bankId`) → xác nhận "…Không thể hoàn tác." → `mergeAccounts(from, to)`.
**L4. Nhập tay Thu/Chi**: nút nhập tay → `ManualForm` tab Chi/Thu → chọn tài khoản (mặc định Tiền mặt, không hiện tài khoản ẩn) → số tiền → danh mục → (Vay nợ: ô "Vay / cho vay với ai") → ghi chú, thời gian (mặc định bây giờ) → Lưu. Tuỳ chọn "Nhập tiếp khoản khác": xoá số tiền + ghi chú, giữ phần còn lại.
**L5. Chuyển**: tab "Chuyển" → "Từ tài khoản" → "Sang tài khoản" (khác nguồn) → số tiền → Lưu → `addTransfer`.
**L6. Sửa/xoá giao dịch**: chạm dòng ở Tổng quan/Giao dịch → `TxEditor`: đổi danh mục, người (Vay nợ), ghi chú; mục "Sửa số liệu": số tiền (giữ chiều), thời gian; "Xoá giao dịch" có xác nhận.
**L7. Xem số dư & Sổ nợ**: Tổng quan hiện số dư từng tài khoản không ẩn, tổng (khi > 2 tài khoản) và Sổ nợ ("nợ bạn X" / "bạn nợ X").

## 4. Quy tắc nghiệp vụ
| Mã | Quy tắc | Nguồn |
|---|---|---|
| BR-ACC-01 | CSDL mới chỉ có đúng 1 tài khoản `cash`; `cash` không xoá được (lỗi "Không xoá được ví tiền mặt.") và không có nút ẩn/gộp. | CLAUDE.md; `accounts.ts:38`; `AccountSheet.tsx:157` |
| BR-ACC-02 | Tạo tài khoản bắt buộc chọn ngân hàng/ví và tên không rỗng (sau trim); id dạng `acc-…`, `type: 'bank'`, `order` = max + 1. | `accounts.ts:17-34`; `AccountSheet.tsx:35` |
| BR-ACC-03 | Số TK: bỏ ký tự không phải số; < 4 chữ số khi tạo → không lưu số; trên form, 1–3 chữ số làm nút Lưu bị khoá ("Nhập ít nhất 4 số cuối, hoặc để trống."). | CLAUDE.md; `accounts.ts:29,49`; `AccountSheet.tsx:34` |
| BR-ACC-04 | Tạo/sửa tài khoản **không** kiểm tra số TK trùng với tài khoản khác (chỉ bước nhập ảnh từ chối). | `AccountSheet.tsx:48-55`, `importer.ts:68-90` |
| BR-ACC-05 | Xoá tài khoản chỉ thành công khi có 0 giao dịch **và** 0 khoản cố định; nếu không, báo lỗi và không xoá gì. | CLAUDE.md; `accounts.ts:39-45` |
| BR-ACC-06 | Ẩn tài khoản: giữ nguyên giao dịch; bị loại khỏi ô chọn của Nhập tay, khỏi số dư và tổng ở Tổng quan; giao dịch của nó **vẫn** tính trong tổng thu chi tháng và Sổ nợ. | `ManualForm.tsx:17`; `Home.tsx:33-40` |
| BR-ACC-07 | Gộp chỉ cho phép đích `type: 'bank'`, nguồn ≠ `cash`, nguồn ≠ đích; UI chỉ đề xuất đích cùng `bankId`. Toàn bộ trong 1 transaction. | `accounts.ts:91-94`; `Settings.tsx:63` |
| BR-ACC-08 | Gộp: dòng từ ảnh được đổi khoá sang số TK/id đích; nếu đích đã có dòng cùng khoá thì **xoá dòng của nguồn**; dòng nhập tay chuyển sang đích không chống trùng; khoản cố định chuyển theo; tài khoản nguồn bị xoá (kể cả `initialBalance`). Đích chưa có số TK nhận số của nguồn. | `accounts.ts:95-118` |
| BR-ACC-09 | Nâng cấp từ v3: mỗi số TK VCB thành `vcb-<số>` tên "VCB •••<4 số cuối>", dòng `source: 'cash'` hoặc thiếu `account` → `cash` (số dư đầu lấy từ `cashInitial`); mọi giao dịch có `accountId`. v5: tài khoản bank thiếu `bankId` → `'vcb'`. | `accounts.ts:77-84`; `db.ts:40-63` |
| BR-ACC-10 | `addManual`: tài khoản phải tồn tại (lỗi "Không tìm thấy tài khoản."), `source` = `type` của tài khoản, `categoryManual: true`, `memo` = ghi chú đã trim, `person` chỉ lưu khi không rỗng. | CLAUDE.md; `manual.ts:4-34` |
| BR-ACC-11 | Form Nhập tay chỉ cho Lưu khi số tiền > 0, thời gian dạng `YYYY-MM-DDTHH:mm`, có danh mục (Thu/Chi) và có tên người khi danh mục là `vay-no`. Chi lưu `amount` âm, Thu dương; giây lưu `:00`. | `ManualForm.tsx:31-51` |
| BR-ACC-12 | Danh mục chọn được khi nhập tay: không bao giờ có `chuyen-noi-bo`; `rut-tien-mat` chỉ ở Chi + tài khoản bank; `nop-tien-mat` chỉ ở Thu + tài khoản bank; `thu-chi-ho`/`vay-no` cả hai chiều, mọi tài khoản. | CLAUDE.md; `categories.ts:13-18`; `ManualForm.tsx:116-118` |
| BR-ACC-13 | `addTransfer` từ chối khi nguồn = đích ("Chọn hai tài khoản khác nhau.") hoặc số tiền ≤ 0; tạo đúng 2 dòng `chuyen-noi-bo` (−X nguồn, +X đích, cùng thời gian, ghi chú) trong 1 transaction. | `manual.ts:37-47` |
| BR-ACC-14 | Tổng thu chi bỏ mọi dòng danh mục kind `transfer` (cả nhãn ròng theo ngày ở Giao dịch). | CLAUDE.md; `stats.ts:16-24`; `TransactionList.tsx:249` |
| BR-ACC-15 | Số dư `cash` = `initialBalance` + tổng `amount` dòng `source: 'cash'` + \|X\| dòng bank `rut-tien-mat` âm − X dòng bank `nop-tien-mat` dương. | `stats.ts:86-94` |
| BR-ACC-16 | Số dư tài khoản bank: chưa có dòng có `balance` → `initialBalance` + tổng dòng của nó; có → `balance` mới nhất + tổng dòng không `balance` có `datetime` **lớn hơn** thời điểm đó (dòng nhập tay cũ hơn/bằng bị bỏ qua). | `stats.ts:151-164` |
| BR-ACC-17 | `TxEditor` chỉ ghi trường đã đổi; đổi danh mục → `categoryManual: true`; số tiền phải > 0 và giữ chiều cũ; đổi thời gian → `dateGuessed: false`; không đổi được tài khoản/chiều tiền. | CLAUDE.md; `TxEditor.tsx:209-238` |
| BR-ACC-18 | Chọn `vay-no` khi sửa bắt buộc tên người (ô gợi ý sẵn `person` hoặc `counterparty`); bỏ `vay-no` thì xoá `person`. | CLAUDE.md; `TxEditor.tsx:197,214,228-229` |
| BR-ACC-19 | Xoá giao dịch sau xác nhận "Xoá giao dịch này? Không thể hoàn tác." chỉ xoá đúng 1 dòng (vế kia của chuyển không bị xoá). | `TxEditor.tsx:251-255` |
| BR-ACC-20 | Sổ nợ: gom theo `person` đã trim (phân biệt hoa/thường), số dư = −Σ`amount`; người có số dư 0 bị ẩn; sắp theo \|số dư\| giảm dần; tính trên mọi tài khoản. | CLAUDE.md; `stats.ts:137-148` |

## 5. Quy tắc dữ liệu
- `Account`: bắt buộc `id`, `name`, `type`, `initialBalance` (số, có thể âm), `order`; `bankId` bắt buộc với tài khoản tự tạo; `number` chỉ chữ số, ≥ 4 ký tự hoặc không có; `hidden` tuỳ chọn.
- `Transaction` nhập tay: bắt buộc `accountId` (tồn tại), `amount` ≠ 0, `datetime` `YYYY-MM-DDTHH:mm:ss`, `categoryId`, `categoryManual: true`; `person` bắt buộc khi `vay-no`.
- Ảnh hưởng: sửa `initialBalance` thay đổi số dư hiện tại (cash luôn; bank chỉ khi chưa có ảnh). Ẩn không ảnh hưởng tổng thu chi. Gộp xoá vĩnh viễn tài khoản nguồn và dòng trùng. Không đổi schema trong nhóm này; sao lưu phải giữ `accounts`, `person`, `hidden` (đã có test round-trip).

## 6. Tiêu chí chấp nhận
- **AC-ACC-01** (BR-01): Given CSDL mới, When mở Cài đặt, Then chỉ có "Tiền mặt", không có nút Ẩn/Xoá/Gộp; gọi `deleteAccount('cash')` báo lỗi.
- **AC-ACC-02** (BR-02,03): Given form Thêm tài khoản, When nhập số TK "123", Then nút Lưu khoá; When nhập "12-34-56", Then lưu `number: '123456'`.
- **AC-ACC-03** (BR-05): Given tài khoản có 1 giao dịch hoặc 1 khoản cố định, When xoá, Then lỗi, tài khoản + dữ liệu còn nguyên; Given trống, Then xoá được.
- **AC-ACC-04** (BR-06): Given tài khoản A (ẩn) có khoản chi 100.000 trong tháng, When xem Tổng quan, Then A không có trong số dư/tổng và không có trong ô chọn Nhập tay, nhưng Chi tháng vẫn gồm 100.000.
- **AC-ACC-05** (BR-07,08): Given A (số `0123456789012`) có 3 dòng ảnh, 1 trùng với B, và 1 dòng nhập tay, When gộp A vào B, Then B có thêm 2 dòng ảnh + 1 dòng nhập tay, dòng trùng còn đúng 1, A bị xoá, khoản cố định của A trỏ B.
- **AC-ACC-06** (BR-07): When `mergeAccounts(x,'cash')`, `('cash',y)` hoặc `(x,x)`, Then lỗi, không thay đổi gì.
- **AC-ACC-07** (BR-09): Given CSDL v3 có dòng VCB số `0123456789012` và dòng tiền mặt, When nâng cấp, Then có `cash` + `vcb-0123456789012` (`bankId: 'vcb'`), mọi dòng có `accountId`.
- **AC-ACC-08** (BR-10,11): Given Chi 50k "Ăn uống" từ Tiền mặt, When Lưu, Then 1 dòng `amount: -50000`, `source: 'cash'`, `categoryManual: true`, giây `:00`; số dư cash giảm 50.000; Chi tháng tăng 50.000.
- **AC-ACC-09** (BR-12): Given tab Chi + Tiền mặt, Then không có "Rút tiền mặt", "Nộp tiền mặt", "Chuyển giữa tài khoản"; Given tab Chi + tài khoản bank, Then có "Rút tiền mặt".
- **AC-ACC-10** (BR-13,14,15,16): Given bank B (chưa ảnh, đầu 1.000.000), When Chuyển 300k B → Tiền mặt, Then 2 dòng `chuyen-noi-bo`, B = 700.000, cash +300.000, Thu/Chi tháng không đổi.
- **AC-ACC-11** (BR-15): Given Chi "Rút tiền mặt" 200k trên bank, Then cash +200.000 và Chi tháng không đổi.
- **AC-ACC-12** (BR-16): Given bank có ảnh mới nhất 10:00 số dư 5.000.000, When nhập tay chi 100k lúc 09:00 và 50k lúc 11:00, Then số dư = 4.950.000.
- **AC-ACC-13** (BR-11,18): Given danh mục Vay nợ và tên rỗng/chỉ khoảng trắng, Then nút Lưu khoá ở cả `ManualForm` và `TxEditor`.
- **AC-ACC-14** (BR-20): Given Chi Vay nợ 1tr với `NGUYEN VAN A`, Thu Vay nợ 400k với `NGUYEN VAN A `, Then Sổ nợ một dòng "nợ bạn 600.000"; thêm Thu 600k → dòng biến mất.
- **AC-ACC-15** (BR-17): Given dòng nhập tay −50.000, When sửa số tiền "70k", Then `amount: -70000`; sửa "0" → Lưu khoá.
- **AC-ACC-16** (BR-19): Given cặp chuyển nhập tay, When xoá 1 vế, Then vế kia còn (hành vi hiện tại, xem Q1).

## 7. Trường hợp biên & rủi ro
1. **Chuyển lệch / chi tiêu giả**: 2 vế `addTransfer` không liên kết; sửa số tiền, đổi danh mục (vd vế cash sang "Ăn uống") hoặc xoá một vế làm số dư hai tài khoản lệch nhau, hoặc tạo chi tiêu/thu nhập giả (Q1).
2. **Đếm hai lần rút ATM**: người dùng vừa ghi Chi "Rút tiền mặt" trên bank (cash tự +X, BR-15) vừa ghi Thu "Thu khác" X vào Tiền mặt → cash +2X và Thu tăng giả. Không có cảnh báo.
3. **Gộp mất dữ liệu**: dòng trùng bị xoá luôn là dòng của nguồn, kể cả khi chỉ dòng đó có danh mục sửa tay/ghi chú/`person`; `initialBalance` của nguồn mất (số dư đích chưa có ảnh đổi); dòng nhập tay trùng nhau ở hai bên giữ cả hai → đếm hai lần; không hoàn tác (Q3).
4. **Số TK trùng / sửa số TK**: hai tài khoản cùng số cuối không bị chặn khi tạo/sửa; sửa số TK của tài khoản đã có dòng ảnh không đổi `dedupeKey` → ảnh cũ nhập lại có thể không khớp chống trùng (Q2).
5. **Số dư bank bỏ qua dòng nhập tay cùng/sớm hơn ảnh mới nhất** (BR-16): đúng khi ảnh đã gồm giao dịch đó; nếu người dùng ghi tay khoản ngân hàng chưa hiện trong ảnh nhưng giờ sớm hơn, số dư sai không báo.
6. **Ẩn tài khoản** làm giảm "Tổng" tài sản ở Tổng quan dù tiền vẫn còn; chuyển vào tài khoản ẩn trông như mất tiền (Q4).
7. **Sổ nợ**: "Anh Nam" vs "anh Nam" thành 2 người, số dư mỗi bên sai (Q5); dòng `vay-no` không tên (dữ liệu cũ/tự phân loại) gom vào tên rỗng.
8. **Nhập số tiền**: `parseMoney("1.5")` = 15 (dấu chấm là phân cách nghìn), "1,5tr" = 1.500.000; thời gian tương lai được chấp nhận và cộng ngay vào số dư.
9. **iPhone**: ô `datetime-local` có thể để trống trên Safari → Lưu khoá ("Chọn ngày giờ"); `confirm()` trong app màn hình chính phải hiển thị được trước khi xoá/gộp (Manual-iPhone).
10. **Sao lưu/nâng cấp**: khôi phục file v3/v4 phải sinh/giữ tài khoản và `accountId` (đã có test); giao dịch trỏ tài khoản không tồn tại → từ chối file.

## 8. Câu hỏi mở
- **Q1**: Hai dòng của "Chuyển" nhập tay hiện độc lập: xoá, sửa số tiền hay đổi danh mục một vế không đụng vế kia (gây lệch số dư hoặc chi tiêu giả). Có cần liên kết để xoá/sửa cùng lúc, hoặc chặn đổi danh mục vế chuyển, hay giữ nguyên?
- **Q2**: Khi tạo/sửa tài khoản có cần chặn số TK (hoặc số cuối) đã thuộc tài khoản khác, và chặn/ cảnh báo sửa số TK của tài khoản đã có giao dịch từ ảnh không? Hiện cả hai đều không chặn.
- **Q3**: Khi gộp, nếu dòng trùng bên tài khoản nguồn có danh mục/ghi chú/tên người đã sửa tay mà dòng đích không có, có cần giữ lại các sửa đó (hiện bị xoá cùng dòng)? Số dư ban đầu của tài khoản nguồn có cần cộng vào đích (hiện mất)?
- **Q4**: Tài khoản ẩn: giao dịch vẫn tính vào thu chi tháng và Sổ nợ, nhưng số dư bị loại khỏi Tổng ở Tổng quan. Đó có phải hành vi mong muốn?
- **Q5**: Sổ nợ có nên coi tên khác hoa/thường (và khác dấu) là cùng một người không?

### Quyết định của người dùng (17/12/2026: "Làm theo đề xuất")
- **Q1 → Liên kết hai vế.** `addTransfer` gắn `transferPeer` (id vế kia) cho cả hai dòng (cặp ghép từ ảnh cũng vậy). Sửa giao dịch một vế có `transferPeer`: xoá → xoá cả hai (hộp xác nhận nói rõ); sửa số tiền → vế kia thành số đối; ngày giờ → vế kia cùng ngày giờ; **không đổi được danh mục** (chỉ hiện "Chuyển giữa tài khoản", cặp từ ảnh có nút Bỏ ghép). Dòng cũ không có `transferPeer` giữ hành vi cũ.
- **Q2 → Chặn số TK trùng.** Tạo/sửa tài khoản với số TK (≥ 4 chữ số) đã thuộc tài khoản khác (`accountNumberMatches`) → từ chối, báo tên tài khoản kia. Sửa số TK của tài khoản đã có giao dịch từ ảnh → cảnh báo, phải xác nhận.
- **Q3 → Gộp giữ sửa tay và số dư ban đầu.** Khi dòng nguồn trùng dòng đích: nếu dòng nguồn `categoryManual` mà dòng đích không, chép `categoryId`/`categoryManual` sang đích; `note`/`person` của nguồn chép sang đích nếu đích trống. `initialBalance` của đích += `initialBalance` của nguồn.
- **Q4 → Giữ nguyên** (ẩn không phải xoá: giao dịch vẫn tính thu chi và Sổ nợ; số dư không vào Tổng).
- **Q5 → Gộp tên khác hoa/thường và khoảng trắng.** Sổ nợ nhóm theo tên đã chuẩn hoá (trim, gộp khoảng trắng, chữ thường); **vẫn phân biệt dấu** ("Nam" ≠ "Năm"). Tên hiển thị là tên của giao dịch mới nhất.
