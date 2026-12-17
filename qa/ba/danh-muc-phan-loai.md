# Phân tích nghiệp vụ: Danh mục, phân loại tự động và luật học (`danh-muc-phan-loai`)

Nguồn: `CLAUDE.md`, code hiện tại `src/core/categories.ts`, `categorize.ts`, `learn.ts`, `categoryEdit.ts`, `importer.ts` (chỉ phần gợi ý), `db.ts`, `backup.ts` (chỉ phần thêm danh mục mặc định), `src/screens/Settings.tsx`, `CategoryEditor.tsx`, `TxEditor.tsx`, `ManualForm.tsx`, `RecurringSheet.tsx`, `src/ui/CategoryPicker.tsx`; test có sẵn `tests/categoryEdit.test.ts`, `sharedLoans.test.ts`, `importer.test.ts`, `accounts.test.ts`, `regressions.test.ts`.

## 1. Tổng quan
**Mục tiêu.** Mỗi giao dịch có đúng một danh mục; giao dịch từ ảnh được gợi ý tự động, người dùng sửa thì app nhớ (luật học) cho lần sau; người dùng tự quản lý danh sách danh mục (thêm, đổi tên/icon, ẩn, xoá) mà **không làm đổi tổng thu chi các tháng cũ** và **không để chi tiêu thật biến mất** khỏi báo cáo.
**Người dùng.** Chủ dự án và bạn bè; danh mục/luật của mỗi người nằm trên máy họ; mọi bản cập nhật danh mục mặc định tới tất cả mọi người.
**Phạm vi.** Danh mục mặc định + `kind`; `transferAllowed`; gợi ý danh mục (`suggestCategory`) khi nhập ảnh; luật học (`learnCategory`, `learnKey`, `Rule.direction`); sửa/ẩn/xoá/thêm danh mục; ô chọn danh mục; thêm danh mục mặc định khi nâng cấp DB/khôi phục sao lưu cũ.
**Ngoài phạm vi.** Chống trùng/nhập ảnh nói chung, ghép cặp chuyển nội bộ (chỉ nêu điều kiện liên quan danh mục), tài khoản/nhập tay, báo cáo/ngân sách (chỉ: kind `transfer` bị loại khỏi tổng), sao lưu nói chung.

## 2. Thuật ngữ
- **Kind**: `expense` (chi), `income` (thu), `transfer` (không phải thu/chi cá nhân, bị loại khỏi tổng thu chi, ngân sách, báo cáo). 19 danh mục mặc định: 11 chi, 3 thu, 5 transfer (`rut-tien-mat`, `nop-tien-mat`, `thu-chi-ho`, `vay-no`, `chuyen-noi-bo`) (`categories.ts:20-40`).
- **Danh mục dự phòng**: `chuyen-khoan-di` (chi) / `nhan-tien` (thu), dùng khi không luật nào khớp lúc nhập ảnh (`importer.ts:21`).
- **Luật** (`Rule`): `pattern` (chữ thường, không dấu, duy nhất trong bảng) → `categoryId`; `learned=false` là luật có sẵn (47 luật, không hiện trong giao diện), `learned=true` là luật học; `direction` `in`/`out` chỉ có ở luật học.
- **Giao dịch từ ảnh vs nhập tay**: từ ảnh có `dedupeKey`, được gợi ý và học luật; nhập tay không có `dedupeKey`, luôn `categoryManual=true`, không bao giờ được gợi ý lại hay dạy luật.
- **`categoryManual`**: người dùng đã tự chọn danh mục; app không được tự đổi danh mục của dòng này.

## 3. Luồng nghiệp vụ
**A – Gợi ý khi nhập ảnh.** 1) Ghép `counterparty` + `memo`, bỏ dấu, chữ thường, ký tự khác `a-z0-9#` thành dấu cách. 2) Lọc luật khớp **nguyên cụm từ** và hợp chiều tiền/kind. 3) Chọn: luật học thắng luật có sẵn; cùng loại thì pattern dài hơn thắng. 4) Không luật nào khớp → dự phòng theo dấu số tiền. 5) Kết quả là danh mục đang ẩn → dùng dự phòng. 6) Ảnh sau có nội dung dài hơn: gợi ý lại cho dòng cũ, trừ khi dòng đó `categoryManual`, là `chuyen-noi-bo`, hoặc đang ở danh mục ẩn (`importer.ts:179`).
**B – Sửa danh mục và học.** 1) Chạm giao dịch → sheet `TxEditor`, chọn danh mục (dòng tiền ra: chi + transfer hợp lệ; dòng tiền vào: thu + transfer hợp lệ). 2) Nếu là dòng từ ảnh có khoá học, hiện ô "Nhớ: lần sau “<khoá>” → <danh mục>" (bật sẵn; ẩn khi chọn `chuyen-noi-bo`). 3) Bấm Lưu → giao dịch đổi danh mục + `categoryManual=true`; nếu "Nhớ" bật thì tạo/ghi đè luật học. Luật chỉ áp dụng cho lần nhập ảnh **sau**, không sửa lại giao dịch đã có.
**C – Quản lý danh mục** (Cài đặt → danh sách danh mục). 1) Thêm: icon, tên, loại Chi/Thu → "Thêm". 2) Chạm danh mục → sửa tên/icon → "Lưu". 3) "🙈 Ẩn (giữ giao dịch cũ)" / "👁️ Hiện lại". 4) "🗑️ Xoá" (chỉ danh mục tự tạo) → nếu có giao dịch/khoản cố định thì bắt chọn mục đích cùng loại → "Xoá “<tên>”". 5) Mục "🧠 Phân loại đã học": xem và "Xoá" từng luật học.
**D – Nâng cấp/khôi phục.** DB mới: thêm đủ danh mục + luật mặc định. Nâng cấp lên v2/v3/v4 và khôi phục file sao lưu `dbVersion` < 4: thêm danh mục mặc định còn thiếu theo `id`, không đụng danh mục đã có (`db.ts:28-47`, `backup.ts:103-121`).

## 4. Quy tắc nghiệp vụ
| Mã | Quy tắc | Nguồn |
|---|---|---|
| BR-CAT-01 | `kind` của danh mục không bao giờ đổi được (sửa chỉ đổi `name`/`icon`; giao diện ghi "không đổi được"). | CLAUDE.md; `categoryEdit.ts:20-25` |
| BR-CAT-02 | Mọi giao dịch có danh mục kind `transfer` bị loại khỏi tổng thu chi, ngân sách, báo cáo, kể cả khi danh mục đang ẩn hoặc đã đổi tên. | CLAUDE.md |
| BR-CAT-03 | `transferAllowed`: `rut-tien-mat` chỉ khi nguồn `bank` và số tiền < 0; `nop-tien-mat` chỉ khi `bank` và ≥ 0; `chuyen-noi-bo` chỉ khi `bank`; `thu-chi-ho`, `vay-no` mọi chiều, mọi nguồn. | `categories.ts:13-18` |
| BR-CAT-04 | Gợi ý tự động chỉ trả về danh mục cùng chiều: tiền vào (≥ 0) → `income` hoặc transfer hợp lệ; tiền ra → `expense` hoặc transfer hợp lệ. | `categorize.ts:22-28` |
| BR-CAT-05 | Luật khớp khi ` <pattern> ` (có dấu cách hai đầu) nằm trong văn bản đã chuẩn hoá: "com" khớp "an com" nhưng không khớp "combo". | `categorize.ts:6-8,32` |
| BR-CAT-06 | Thứ tự ưu tiên: luật học > luật có sẵn; cùng loại thì pattern dài hơn thắng; không luật nào khớp → `chuyen-khoan-di` (tiền ra) / `nhan-tien` (tiền vào). | `categorize.ts:34-42` |
| BR-CAT-07 | `chuyen-noi-bo` không bao giờ được gợi ý từ luật và không bao giờ được học (`learnCategory` trả `false`). | CLAUDE.md; `categorize.ts:25`; `learn.ts:13` |
| BR-CAT-08 | Luật học lưu `direction` = `in` nếu số tiền giao dịch ≥ 0, `out` nếu < 0; luật có `direction` không áp dụng cho giao dịch chiều ngược lại. | CLAUDE.md; `learn.ts:18`; `categorize.ts:33` |
| BR-CAT-09 | Chỉ học từ dòng từ ảnh (`dedupeKey`). Khoá học = `counterparty` đã chuẩn hoá; không có thì 3 từ đầu của `memo` (bỏ từ toàn số và `thang`/`nam`/`ngay`); không học nếu `memo` bị cắt (`partial`), chứa "chuyen tien"/"CT tu" mà không có `counterparty`, hoặc khoá < 3 ký tự. | `TxEditor.tsx:40`; `categorize.ts:51-58`; `learn.ts:14-15` |
| BR-CAT-10 | Mỗi `pattern` chỉ có 1 luật: học lại cùng khoá thì ghi đè `categoryId`, `direction`, đặt `learned=true` (kể cả khi khoá trùng pattern luật có sẵn). | `learn.ts:19-21`; `db.ts:22` (`&pattern`) |
| BR-CAT-11 | Đổi danh mục trong `TxEditor` luôn đặt `categoryManual=true`; dòng `categoryManual` không bao giờ bị gợi ý lại, kể cả khi ảnh sau bổ sung nội dung. | CLAUDE.md; `TxEditor.tsx:53-56`; `importer.ts:179` |
| BR-CAT-12 | Dòng đã ở `chuyen-noi-bo` không bị gợi ý lại khi ảnh sau bổ sung nội dung (tránh sinh chi tiêu giả). | CLAUDE.md; `importer.ts:179` |
| BR-CAT-13 | Danh mục ẩn: không hiện trong ô chọn (trừ khi là giá trị hiện tại/`keep` của dòng đang sửa), không được gợi ý (luật trỏ tới nó vẫn "thắng" lượt khớp nhưng kết quả thay bằng dự phòng), giao dịch cũ giữ nguyên danh mục và vẫn tính vào tổng. | CLAUDE.md; `CategoryPicker.tsx:20`; `importer.ts:113-119` |
| BR-CAT-14 | Không ẩn được 5 danh mục transfer và `chuyen-khoan-di`, `nhan-tien`; mọi danh mục khác (mặc định hoặc tự tạo) ẩn/hiện lại được. | CLAUDE.md; `categoryEdit.ts:9-15` |
| BR-CAT-15 | Danh mục mặc định (19 `id` trong `DEFAULT_CATEGORIES`) không xoá được, chỉ ẩn; chỉ danh mục tự tạo xoá được. | CLAUDE.md; `categoryEdit.ts:17` |
| BR-CAT-16 | Xoá danh mục tự tạo đang có ≥ 1 giao dịch hoặc khoản cố định: bắt buộc chọn mục đích **cùng kind, không ẩn, khác chính nó**; giao dịch, luật, khoản cố định chuyển sang mục đích; ngân sách của mục bị xoá bị bỏ; tất cả trong 1 transaction (lỗi thì không đổi gì). | CLAUDE.md; `categoryEdit.ts:36-55` |
| BR-CAT-17 | Xoá danh mục tự tạo không có giao dịch/khoản cố định và không chọn mục đích: luật trỏ tới nó bị xoá theo. | `categoryEdit.ts:50-51` |
| BR-CAT-18 | Đổi tên: tên sau khi cắt khoảng trắng không được rỗng (báo "Tên danh mục không được trống."); icon rỗng thì giữ icon cũ. Đổi tên được cả 5 danh mục transfer. | CLAUDE.md; `categoryEdit.ts:20-25` |
| BR-CAT-19 | Thêm danh mục: chỉ chọn được kind Chi/Thu (không tạo được transfer); tên rỗng thì không làm gì; `id` = tên bỏ dấu + `-` + thời điểm (base36). | `Settings.tsx:37-43,142` |
| BR-CAT-20 | Nâng cấp DB và khôi phục sao lưu cũ chỉ **thêm danh mục mặc định còn thiếu theo `id`**; không ghi đè tên, icon, trạng thái ẩn đã sửa; nâng cấp sau này phải giữ kiểu này (không `bulkPut`). | CLAUDE.md; `db.ts:28-47`; `backup.ts:103-121` |
| BR-CAT-21 | `ManualForm` và `RecurringSheet` không cho chọn `chuyen-noi-bo` (chỉ có qua chế độ "Chuyển" tạo 2 vế). | `ManualForm.tsx:117`; `RecurringSheet.tsx:101` |

## 5. Quy tắc dữ liệu
- `Category`: `id` (bất biến), `name` (bắt buộc, không rỗng), `icon`, `kind` ∈ {`expense`,`income`,`transfer`} (bất biến), `color`, `order`, `hidden?`. `Rule`: `pattern` (duy nhất), `categoryId` (phải trỏ tới danh mục có thật), `learned`, `direction?` ∈ {`in`,`out`}, `updatedAt`.
- **Số dư tài khoản**: không phụ thuộc danh mục (đổi/xoá/ẩn danh mục không đổi số dư).
- **Tổng thu chi/ngân sách**: phụ thuộc `kind` của danh mục giao dịch → đổi danh mục của 1 giao dịch giữa chi ↔ transfer làm đổi tổng của tháng đó; xoá danh mục chỉ chuyển sang mục cùng kind nên tổng không đổi; ngân sách của mục bị xoá mất.
- **Vay nợ**: chọn/gợi ý `vay-no` phải kèm `person` (sheet bắt buộc nhập; nhập ảnh tự điền tên đã dùng trước cho cùng `counterparty`, không có thì tên đối tác).
- **Sao lưu**: bảng `categories` và `rules` (kèm `hidden`, `direction`) đi qua sao lưu/khôi phục; file `dbVersion` < 2 được thêm luật có sẵn còn thiếu, ≥ 2 thì luật người dùng đã xoá vẫn bị xoá.
- **Nâng cấp DB**: luật có sẵn chỉ được thêm ở v2 (và khi tạo DB mới); v5, v6 không thêm danh mục/luật.

## 6. Tiêu chí chấp nhận
- **AC-CAT-01** (BR-04, 06): Given không luật nào khớp, When nhập ảnh có dòng −50.000 và +50.000, Then dòng ra = `chuyen-khoan-di`, dòng vào = `nhan-tien`.
- **AC-CAT-02** (BR-05, 06): Given luật có sẵn `shopee`→`mua-sam` và `com`→`an-uong`, When memo "SHOPEE.COM", Then danh mục = `mua-sam` (pattern dài hơn); memo "COMBO" không khớp `com`.
- **AC-CAT-03** (BR-06): Given luật học `grab food`→`an-uong` và luật có sẵn `grab`→`di-chuyen`, When memo "GRAB FOOD", Then = `an-uong`.
- **AC-CAT-04** (BR-08): Given dòng +200.000 từ ảnh, đối tác `NGUYEN VAN A`, người dùng đổi sang `thu-chi-ho` với "Nhớ" bật, When nhập ảnh có dòng −200.000 cùng đối tác, Then dòng mới **không** là `thu-chi-ho` (là luật chi khác hoặc `chuyen-khoan-di`) và vẫn tính vào tổng chi.
- **AC-CAT-05** (BR-07): Given người dùng đổi 1 dòng từ ảnh sang `chuyen-noi-bo`, When Lưu, Then không có ô "Nhớ" và bảng `rules` không thêm/đổi dòng nào.
- **AC-CAT-06** (BR-09): Given dòng `partial=true` không `counterparty`, hoặc memo "… CHUYEN TIEN …" không `counterparty`, When đổi danh mục, Then không hiện ô "Nhớ" và không tạo luật.
- **AC-CAT-07** (BR-03, 04): Given dòng +1.000.000 memo "NOP TIEN", When nhập ảnh, Then = `nop-tien-mat`; dòng −1.000.000 memo "NOP TIEN" không được gán `nop-tien-mat`.
- **AC-CAT-08** (BR-11): Given dòng từ ảnh `partial` đã được người dùng đổi sang `an-uong`, When ảnh sau có memo đầy đủ chứa "RUT TIEN", Then danh mục vẫn `an-uong`, memo được bổ sung.
- **AC-CAT-09** (BR-13): Given ẩn `cafe` và có luật `highlands`→`cafe`, When nhập ảnh −45.000 memo "HIGHLANDS", Then = `chuyen-khoan-di`; giao dịch cũ ở `cafe` giữ nguyên và vẫn tính vào tổng chi; ô chọn của giao dịch mới không có `cafe`, của giao dịch cũ thuộc `cafe` vẫn có.
- **AC-CAT-10** (BR-14, 15): Given Cài đặt, When mở `vay-no`, `nhan-tien`, `an-uong`, Then `vay-no`/`nhan-tien` không có nút Ẩn; `an-uong` có Ẩn nhưng không có Xoá; gọi `setCategoryHidden`/`deleteCategory` trực tiếp cũng bị từ chối.
- **AC-CAT-11** (BR-16, 02): Given danh mục tự tạo chi X có 3 giao dịch, 1 luật, 1 khoản cố định, ngân sách 1.000.000, When xoá và chọn `an-uong`, Then 3 giao dịch + luật + khoản chuyển sang `an-uong`, ngân sách X mất, tổng chi tháng không đổi.
- **AC-CAT-12** (BR-16): Given X có giao dịch, When xoá với mục đích khác kind / đang ẩn / không tồn tại / chính X / không chọn, Then báo lỗi, nút Xoá bị khoá (khi không chọn), dữ liệu không đổi.
- **AC-CAT-13** (BR-01, 18): Given sửa `luong` tên "  " , When Lưu, Then báo "Tên danh mục không được trống."; sửa tên hợp lệ thì `kind` giữ `income`.
- **AC-CAT-14** (BR-20): Given DB v1 có `an-uong` đổi tên "Ăn" và `cafe` ẩn, When mở app bản mới, Then có đủ 19 danh mục mặc định, "Ăn" và trạng thái ẩn của `cafe` giữ nguyên. Tương tự khi khôi phục file sao lưu `dbVersion` 1–3.
- **AC-CAT-15** (BR-10): Given luật học `abc`→`an-uong` (`out`), When người dùng học lại `abc`→`thu-chi-ho` từ dòng tiền vào, Then còn đúng 1 luật `abc` với `direction=in` (hành vi hiện tại; xem Câu hỏi 2).

## 7. Trường hợp biên & rủi ro
- **Giấu chi tiêu thật (cao)**: luật có sẵn `atm`/`rut tien` → `rut-tien-mat` cho mọi dòng tiền ra chứa từ đó, kể cả phí dịch vụ (VD memo "PHI RUT TIEN ATM 3.300") → phí bị loại khỏi tổng chi. Luật học chiều `out` sang `thu-chi-ho`/`vay-no` cho một đối tác hay giao dịch cả hai kiểu sẽ giấu mọi khoản chi sau đó tới đối tác đó.
- **Luật cũ thiếu `direction`**: luật học trước khi có trường `direction` không có bước nâng cấp gán chiều → áp dụng **cả hai chiều**; nếu trỏ tới `thu-chi-ho`/`vay-no` thì có thể biến khoản chi thật thành transfer (Câu hỏi 3).
- **`chuyen-noi-bo` chọn tay trên 1 vế**: `TxEditor` cho chọn `chuyen-noi-bo` với mọi dòng nguồn `bank` (`TxEditor.tsx:91`, `transferAllowed` trả `true`), không cần vế đối ứng → một khoản chi thật có thể bị loại khỏi tổng. Khác với quy tắc "chỉ đến từ ghép cặp" (Câu hỏi 1).
- **Ghi đè luật ngược chiều**: vì `pattern` duy nhất, học chiều vào sẽ xoá hiệu lực luật chiều ra của cùng đối tác (AC-CAT-15) → khoản chi sau đó rơi về `chuyen-khoan-di` (vẫn tính chi, nhưng sai danh mục/ngân sách).
- **Ghi đè luật có sẵn**: khoá học trùng pattern có sẵn (VD `grab`) biến luật có sẵn thành luật học; người dùng xoá luật đó ở Cài đặt thì luật có sẵn cũng mất vĩnh viễn (không bước nâng cấp nào thêm lại sau v2).
- **Luật có sẵn mới không tới người dùng cũ**: luật thêm vào `DEFAULT_RULES` sau v2 chỉ có ở máy cài mới; bạn bè đã cài từ trước không nhận (Câu hỏi 4).
- **OCR đọc sai**: từ ngắn (`com`, `pho`, `bun`, `atm`) dễ khớp nhầm tên đường/tên người ("PHO HUE"); OCR mất dấu cách làm luật không khớp → dự phòng. Không mất tiền, chỉ sai danh mục; người dùng sửa được.
- **Đổi tổng tháng cũ**: đổi danh mục của giao dịch cũ (chi ↔ transfer) qua `TxEditor` làm đổi tổng tháng đó — hợp lệ vì người dùng chủ động; nhưng ảnh sau bổ sung nội dung có thể tự đổi danh mục của dòng không `categoryManual` ở tháng cũ (VD `chuyen-khoan-di` → `rut-tien-mat`), làm tổng chi tháng cũ giảm mà người dùng không thấy.
- **Xoá danh mục**: không mất giao dịch (bắt buộc chuyển); `categoryManual` giữ nguyên trên dòng được chuyển. Danh mục tự tạo bị ẩn hết các mục đích cùng kind là không thể (luôn còn `chuyen-khoan-di`/`nhan-tien`).
- **Tên trùng**: hai danh mục cùng tên được phép (khác `id`) → dễ chọn nhầm trong ô chọn và khi xoá.
- **Chữ giao diện cũ**: "Khi bạn đổi danh mục một giao dịch VCB…" (`Settings.tsx:151`) trong khi học áp dụng cho mọi ngân hàng/dòng từ ảnh — dễ gây hiểu lầm cho bạn bè dùng ngân hàng khác.

## 8. Câu hỏi mở / điểm chưa rõ
1. Sheet sửa giao dịch (`TxEditor`) hiện cho chọn "Chuyển giữa tài khoản" cho **một** dòng ngân hàng không có vế đối ứng, làm dòng đó biến khỏi tổng thu chi. `CLAUDE.md` nói danh mục này "chỉ đến từ ghép cặp". Giữ nguyên (cho người dùng tự đánh dấu) hay bỏ "Chuyển giữa tài khoản" khỏi ô chọn của sheet sửa (trừ dòng đang ở danh mục đó)?
2. Một đối tác chỉ có **một** luật học: học "tiền vào từ A → Thu chi hộ" sẽ ghi đè luật "tiền ra cho A → Ăn uống" đã học trước. Giữ như hiện tại, hay cho mỗi đối tác hai luật riêng theo chiều vào/ra?
3. Luật học tạo trước khi có `direction` (nếu có ở máy bạn bè) đang áp dụng cho cả hai chiều. Có cần bước nâng cấp xử lý chúng không (VD: luật không chiều trỏ tới Thu chi hộ/Vay nợ thì bỏ qua với tiền ra), hay chấp nhận như hiện tại?
4. Luật từ khoá có sẵn thêm sau này (sau DB v2) chỉ đến máy cài mới, không đến người đã cài. Có muốn mỗi lần thêm luật có sẵn thì thêm bước nâng cấp "thêm nếu thiếu" (không thêm lại luật người dùng đã xoá thì cần nhớ danh sách đã xoá) không?
5. Luật có sẵn `atm` / `rut tien` xếp mọi khoản tiền ra có chữ đó vào "Rút tiền mặt" (không tính chi), kể cả phí rút tiền. Có chấp nhận rủi ro phí bị giấu, hay cần loại trừ memo có "phi"/"phí"?

### Quyết định của người dùng (17/12/2026: "Làm theo đề xuất")
1. **Bỏ "Chuyển giữa tài khoản" khỏi ô chọn của sheet sửa giao dịch**, trừ dòng đang ở danh mục đó.
2. **Mỗi đối tác hai luật theo chiều.** Luật học là duy nhất theo (`pattern`, `direction`); học chiều vào không ghi đè luật chiều ra. Luật có sẵn cùng `pattern` không bị biến thành luật học (giữ nguyên, luật học thêm bên cạnh). DB v7 bỏ ràng buộc duy nhất của `pattern` trong bảng `rules`.
3. **Luật học không có chiều** (dữ liệu cũ) trỏ tới danh mục kind `transfer` thì không được áp dụng (dùng mục dự phòng / luật khác). Luật học không chiều trỏ tới chi/thu vẫn áp dụng như cũ. Xử lý lúc áp dụng, không đổi dữ liệu.
4. **Chưa làm** (chưa có luật có sẵn nào thêm sau v2).
5. **Luật `atm`/`rut tien` không áp dụng khi nội dung có "phi"** (sau khi bỏ dấu, so nguyên từ): khoản phí rút tiền được tính là chi.
