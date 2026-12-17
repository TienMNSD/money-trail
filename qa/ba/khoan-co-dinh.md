# Phân tích nghiệp vụ: Khoản cố định hằng tháng (`khoan-co-dinh`)

Nguồn: `CLAUDE.md`, 4 quyết định của người dùng (ghi là **[QĐ1–4]**), code hiện tại `src/core/manual.ts`, `importer.ts`, `stats.ts`, `categoryEdit.ts`, `accounts.ts`, `db.ts`, `backup.ts`, `src/screens/Home.tsx`, `ManualForm.tsx`. Tính năng **chưa có code**: tài liệu mô tả hành vi cần làm và chỗ đụng vào code cũ.

## 1. Tổng quan
**Mục tiêu.** Người dùng khai báo các khoản lặp lại mỗi tháng (chi: tiền nhà, điện, internet; thu: lương, tiền cho thuê) để Trang chủ nhắc khi đến hạn và ghi bằng một chạm, không phải nhập tay lại.
**Người dùng.** Chủ dự án và bạn bè; mỗi người có danh sách khoản riêng trên máy mình (không đồng bộ giữa các máy).
**Phạm vi.** Tạo / sửa / tạm dừng / xoá khoản; tính kỳ đến hạn; thẻ nhắc trên Trang chủ với "Ghi" / "Bỏ qua"; nhớ trạng thái từng kỳ; bảng mới trong IndexedDB v6 + sao lưu/khôi phục.
**Ngoài phạm vi.** Tự tạo giao dịch [QĐ1]; chu kỳ khác tháng (tuần, quý, năm) [QĐ4]; thông báo đẩy khi app đóng (PWA iPhone không có, chỉ nhắc khi mở app); đồng bộ giữa nhiều máy; dự báo "sắp chi" trong ngân sách.

## 2. Thuật ngữ
- **Khoản cố định**: mẫu gồm tên, số tiền, chiều (chi/thu), danh mục, tài khoản, ngày trong tháng (1–31), tháng bắt đầu, trạng thái đang chạy/tạm dừng.
- **Kỳ**: một lần đến hạn của khoản, định danh bằng `<id khoản>|YYYY-MM` (tháng của kỳ), **không** theo ngày hay số tiền.
- **Ngày đến hạn của kỳ**: ngày `day` của tháng đó; tháng ngắn hơn thì là ngày cuối tháng (31 → 30/4, 28 hoặc 29/2) [QĐ4].
- **Kỳ chờ**: kỳ đã đến hạn (ngày hiện tại theo giờ máy ≥ ngày đến hạn), chưa Ghi, chưa Bỏ qua.
- **Ghi**: tạo một giao dịch nhập tay qua `addManual` (`categoryManual: true`, không `dedupeKey`) [QĐ1]. **Bỏ qua**: đánh dấu kỳ đã xử lý, không tạo giao dịch.
- **Danh mục kind `transfer`**: Rút/Nộp tiền mặt, Thu chi hộ, Vay nợ (bắt buộc `person`), Chuyển giữa tài khoản; không tính vào tổng thu chi/ngân sách (`stats.ts:63-71`).
- **Dòng từ ảnh vs nhập tay**: dòng từ ảnh có `dedupeKey`; khi nhập ảnh, dòng nhập tay cùng tài khoản, cùng số tiền, lệch ≤ 24 giờ bị **nối** vào dòng ảnh (`importer.ts:223-239`, `307-319`).

## 3. Luồng nghiệp vụ
**Luồng A – Tạo khoản.** 1) Cài đặt → "Khoản cố định" → "Thêm". 2) Nhập tên, số tiền, chọn Chi/Thu, danh mục (lọc theo chiều như `ManualForm.tsx:117`), tài khoản (không ẩn), ngày 1–31, tháng bắt đầu; nếu danh mục Vay nợ thì nhập tên người. 3) Lưu → khoản ở trạng thái đang chạy; không tạo giao dịch nào.
**Luồng B – Ghi kỳ đến hạn.** 1) Mở app, Trang chủ tính kỳ chờ của mọi khoản đang chạy. 2) Mỗi kỳ một thẻ "Đến hạn: <tên> <số tiền> — Ghi / Bỏ qua"; kỳ của tháng trước ghi kèm tháng ("Tiền nhà tháng 10") [QĐ3]. 3) Người dùng sửa số tiền nếu cần (chỉ áp dụng cho kỳ này) [QĐ1]. 4) Bấm "Ghi" → một giao dịch được tạo ngày = ngày đến hạn của kỳ, kỳ được đánh dấu đã ghi, thẻ biến mất. Số dư / tổng thu chi cập nhật như giao dịch nhập tay.
**Luồng C – Bỏ qua.** Bấm "Bỏ qua" → kỳ đánh dấu đã bỏ qua, thẻ biến mất, không có giao dịch.
**Luồng D – Sửa / tạm dừng / xoá khoản.** Sửa trường bất kỳ; tạm dừng → không nhắc nữa; xoá → mất khoản và mọi thẻ chờ của nó. Giao dịch đã ghi giữ nguyên trong mọi trường hợp.
**Luồng E – Lỡ nhiều tháng.** Mở app sau nhiều tháng → tối đa 3 thẻ cho 3 kỳ gần nhất [QĐ3], mỗi thẻ Ghi/Bỏ qua riêng, ghi vào đúng ngày đến hạn của kỳ đó.

## 4. Quy tắc nghiệp vụ
| Mã | Quy tắc | Nguồn |
|---|---|---|
| BR-KCD-01 | App không bao giờ tự tạo giao dịch từ khoản cố định; chỉ bấm "Ghi" mới tạo đúng **1** giao dịch. | QĐ1 |
| BR-KCD-02 | Giao dịch được ghi đi qua `addManual`: `categoryManual: true`, không `dedupeKey`, `accountId`/`categoryId`/`person` lấy từ khoản; chi lưu `amount < 0`, thu lưu `amount > 0`. | QĐ1, `manual.ts:12-34` |
| BR-KCD-03 | Ngày giao dịch = ngày đến hạn của kỳ (không phải ngày bấm Ghi); giờ: xem Câu hỏi Q1. | QĐ1, QĐ3 |
| BR-KCD-04 | Ngày đến hạn = `min(day, số ngày của tháng)`; ví dụ `day=31`: 28/2/2027, 30/4/2027, 31/5/2027. | QĐ4 |
| BR-KCD-05 | Kỳ tháng `M` trở thành kỳ chờ khi ngày hiện tại (giờ địa phương của máy, so theo ngày) ≥ ngày đến hạn, `M` ≥ tháng bắt đầu, khoản đang chạy, và kỳ chưa có trạng thái đã ghi/bỏ qua. | QĐ1, QĐ4 |
| BR-KCD-06 | Mỗi khoản hiện tối đa 3 thẻ: chỉ xét 3 kỳ đến hạn gần nhất (tính cả kỳ đã xử lý); kỳ cũ hơn không bao giờ hiện, kể cả sau khi xử lý các kỳ mới hơn. (Cách hiểu đề xuất, xem Q2.) | QĐ3 |
| BR-KCD-07 | Trạng thái được nhớ theo khoá `<id khoản>|YYYY-MM`: một kỳ đã ghi hoặc bỏ qua không bao giờ nhắc lại, kể cả khi sau đó sửa ngày, số tiền, danh mục, tài khoản của khoản. | Yêu cầu phiên chính |
| BR-KCD-08 | Sửa số tiền trên thẻ chỉ đổi giao dịch của kỳ đó, không đổi số tiền của khoản; số tiền phải > 0 (số nguyên VND), không hợp lệ thì nút "Ghi" bị khoá. | QĐ1 |
| BR-KCD-09 | Sửa hoặc xoá khoản không đổi, không xoá bất kỳ giao dịch nào đã ghi; xoá khoản thì xoá luôn trạng thái các kỳ của nó. | Yêu cầu phiên chính |
| BR-KCD-10 | Danh mục của khoản phải hợp với chiều: chi → kind `expense` hoặc `transfer`, thu → `income` hoặc `transfer`, và qua `transferAllowed`; **không bao giờ** dùng `chuyen-noi-bo`. Vay nợ bắt buộc có `person` trên khoản. | CLAUDE.md, `categories.ts:13-18`, `ManualForm.tsx:35,117` |
| BR-KCD-11 | Giao dịch ghi từ khoản có danh mục kind `transfer` không vào tổng thu chi, ngân sách, báo cáo; kind `expense`/`income` thì vào đúng tháng của ngày đến hạn. Kỳ chờ chưa ghi không ảnh hưởng số liệu nào. | `stats.ts:63-71,167-177` |
| BR-KCD-12 | Xoá danh mục người dùng tạo đang được khoản dùng: khoản chuyển sang danh mục đích như giao dịch và luật; danh mục đang được khoản dùng tính là "đang dùng" (bắt buộc chọn đích). | `categoryEdit.ts:547-565` (cần mở rộng) |
| BR-KCD-13 | `deleteAccount` từ chối tài khoản còn khoản cố định trỏ tới (thông báo tiếng Việt), giống quy tắc "chỉ xoá khi trống". | `accounts.ts:37-44` (cần mở rộng), CLAUDE.md |
| BR-KCD-14 | Bảng mới thêm bằng `this.version(6)` (không sửa v1–v5) và thêm vào `TABLES` trong `backup.ts`; khôi phục thay toàn bộ cả bảng khoản và trạng thái kỳ, trong một transaction. | CLAUDE.md, `db.ts`, `backup.ts:327,415-420` |
| BR-KCD-15 | File sao lưu `dbVersion` ≤ 5 (không có bảng khoản) vẫn khôi phục được, với danh sách khoản rỗng; file `dbVersion` 6 nhập vào app cũ bị từ chối với thông báo "phiên bản app mới hơn", dữ liệu cũ nguyên vẹn. | CLAUDE.md, `backup.ts:356-362` |

## 5. Quy tắc dữ liệu
- **Khoản** (bắt buộc): `id` (không tái sử dụng), `name` (khác rỗng sau trim), `amount` (> 0, số nguyên), `direction` (`in`/`out`), `categoryId` (tồn tại), `accountId` (tồn tại), `day` (1–31), `startMonth` (`YYYY-MM`), `active` (boolean); `person` bắt buộc khi `categoryId = vay-no`.
- **Trạng thái kỳ**: khoá `<id khoản>|YYYY-MM`, `status` (`recorded`/`skipped`), `txId` khi đã ghi (tuỳ chọn, chỉ để tham chiếu).
- **Số dư**: giao dịch ghi không có `balance`; tài khoản ngân hàng chỉ cộng dòng này nếu ngày của nó **sau** giao dịch ảnh mới nhất (`stats.ts:198-211`); ví tiền mặt luôn cộng.
- **Nâng cấp v5 → v6**: không đổi giao dịch, tài khoản, danh mục hiện có; bảng mới rỗng. Cần test nâng cấp và test khôi phục file v5.
- **Sao lưu**: `contentSignature` tự gồm bảng mới (sửa khoản làm file đã chuẩn bị bị coi là cũ); `exportDecision` vẫn chỉ đếm giao dịch.

## 6. Tiêu chí chấp nhận
| Mã | Given / When / Then | BR |
|---|---|---|
| AC-KCD-01 | Given khoản "Tiền nhà" chi 5.000.000, ngày 5, bắt đầu 2026-12, hôm nay 04/12/2026 When mở Trang chủ Then không có thẻ; hôm nay 05/12/2026 Then có đúng 1 thẻ và chưa có giao dịch mới. | 01, 05 |
| AC-KCD-02 | Given thẻ kỳ 2026-12 When bấm "Ghi" Then có 1 giao dịch `amount = -5000000`, ngày 2026-12-05, `categoryManual: true`, không `dedupeKey`, đúng `accountId`; thẻ biến mất và không hiện lại sau khi tải lại app. | 02, 03, 07 |
| AC-KCD-03 | Given thẻ kỳ 2026-12 When sửa số tiền thành 5.200.000 rồi "Ghi" Then giao dịch `-5200000`, khoản vẫn 5.000.000. When nhập 0 hoặc rỗng Then "Ghi" bị khoá. | 08 |
| AC-KCD-04 | Given thẻ kỳ 2026-12 When "Bỏ qua" Then không có giao dịch, tổng chi tháng 12 không đổi, thẻ không hiện lại. | 05, 07, 11 |
| AC-KCD-05 | Given kỳ 2026-12 đã ghi When sửa ngày của khoản từ 5 thành 20 (hoặc sửa số tiền) Then không có thẻ cho 2026-12. | 07 |
| AC-KCD-06 | Given khoản ngày 31, bắt đầu 2027-02 When hôm nay 28/02/2027 Then có thẻ; Ghi thì giao dịch ngày 2027-02-28. | 04 |
| AC-KCD-07 | Given khoản ngày 5 bắt đầu 2026-08, chưa xử lý kỳ nào, hôm nay 17/12/2026 Then đúng 3 thẻ (tháng 10, 11, 12). When Ghi thẻ tháng 10 Then giao dịch ngày 2026-10-05, thẻ tháng 9 **không** xuất hiện. | 03, 06 |
| AC-KCD-08 | Given khoản đang tạm dừng When qua ngày đến hạn Then không có thẻ. | 05 |
| AC-KCD-09 | Given 3 giao dịch đã ghi từ khoản When xoá khoản Then 3 giao dịch còn nguyên, các thẻ chờ của khoản biến mất. | 09 |
| AC-KCD-10 | Given khoản chi danh mục Vay nợ Then không lưu được khi thiếu tên người; Ghi thì giao dịch có `person`, Sổ nợ thay đổi, tổng chi tháng không đổi. Danh sách danh mục không có "Chuyển giữa tài khoản". | 10, 11 |
| AC-KCD-11 | Given khoản chi "Hoá đơn" 300.000 và ngân sách Hoá đơn When Ghi Then "đã chi" của ngân sách tháng của ngày đến hạn tăng 300.000. | 11 |
| AC-KCD-12 | Given danh mục tự tạo "Nhà" dùng cho 1 khoản, chưa có giao dịch When xoá danh mục mà không chọn đích Then bị từ chối; chọn đích "Hoá đơn" Then khoản chuyển sang "Hoá đơn". | 12 |
| AC-KCD-13 | Given tài khoản không có giao dịch nhưng có 1 khoản cố định When xoá tài khoản Then bị từ chối, tài khoản và khoản còn nguyên. | 13 |
| AC-KCD-14 | Given DB v5 có giao dịch When mở app bản mới Then nâng lên v6, số giao dịch/tài khoản/danh mục không đổi, danh sách khoản rỗng. | 14 |
| AC-KCD-15 | Given file sao lưu v5 When khôi phục trên app mới Then thành công, khoản rỗng. Given file v6 có 2 khoản + 1 kỳ đã ghi When khôi phục Then đủ 2 khoản và kỳ đó không nhắc lại. Given file v6 When nhập vào app v5 Then báo "phiên bản app mới hơn", dữ liệu cũ nguyên vẹn. | 14, 15 |

## 7. Trường hợp biên & rủi ro
- **Đếm hai lần với ảnh chụp (rủi ro chính).** Nối chỉ xảy ra khi lệch ≤ 24 giờ (`importer.ts:307`). Tiền nhà đến hạn ngày 5 nhưng trả ngày 7 → ảnh không nối vào dòng đã Ghi → chi 2 lần trong báo cáo. Ngược lại, nhập ảnh **trước** rồi mới Ghi kỳ cũ → không có cơ chế nối nào (nối chỉ chạy lúc nhập ảnh) → đếm hai lần. Xem Q3, Q4.
- **Nối nhầm.** Hai khoản cùng tài khoản, cùng số tiền, cùng ngày (ví dụ hai phòng thuê 3.000.000), hoặc một khoản chi khác trùng số tiền trong 24 giờ: ảnh có thể nối vào sai dòng; danh mục của dòng nhập tay được giữ → phân loại sai nhưng không sai tổng.
- **Nối đổi ngày.** Sau khi nối, giao dịch lấy giờ từ ảnh; nếu ảnh khác tháng (đến hạn 31/12, trả 01/01) giao dịch chuyển tháng; kỳ vẫn là "đã ghi" (đúng, không nhắc lại).
- **Số dư tài khoản ngân hàng.** Ghi một kỳ cũ có ngày trước giao dịch ảnh mới nhất → không đổi số dư hiện tại nhưng vẫn vào tổng chi; nếu giao dịch thật đã có trong ảnh thì là chi tiêu giả.
- **Giấu chi tiêu thật.** Khoản chi đặt danh mục Thu chi hộ / Vay nợ → mỗi tháng tiền ra không vào báo cáo. Đúng theo quy tắc kind `transfer`, nhưng ghi một chạm làm việc này lặp lại âm thầm.
- **Mất dữ liệu.** Thiếu bảng mới trong `TABLES` → khôi phục giữ lại khoản của máy hiện tại trộn với giao dịch của file, hoặc file mới bị từ chối vì thiếu bảng; file v5 phải được miễn kiểm tra bảng mới như `accounts` trước v4 (`backup.ts:360`).
- **Khôi phục bản cũ hơn.** Kỳ đã ghi sau thời điểm sao lưu sẽ nhắc lại (giao dịch tương ứng cũng mất, nên nhất quán); không phải lỗi.
- **Đồng hồ máy sai.** Ngày máy nhảy tới tương lai → tối đa 3 thẻ/khoản, không tạo giao dịch tự động nên không hỏng dữ liệu; Ghi nhầm vẫn xoá được như giao dịch thường.
- **iPhone.** Không có thông báo đẩy: chỉ nhắc khi mở app. Safari và app màn hình chính có IndexedDB riêng → khoản tạo ở Safari không có trong app màn hình chính.
- **Tài khoản bị ẩn / danh mục bị ẩn** sau khi tạo khoản: xem Q5.
- **Xoá giao dịch đã Ghi**: kỳ vẫn "đã ghi", không nhắc lại (xem Q6).

## 8. Câu hỏi mở / điểm chưa rõ
1. **Q1 – Giờ của giao dịch được Ghi?** Đề xuất: `12:00:00` ngày đến hạn, để cửa sổ nối 24 giờ phủ cả ngày trước và ngày sau.
2. **Q2 – "Tối đa 3 kỳ chờ" tính thế nào?** (a) xét 3 kỳ đến hạn gần nhất, kỳ cũ hơn không bao giờ hiện; (b) luôn hiện 3 kỳ chờ cũ nhất/gần nhất chưa xử lý, xử lý xong lại lộ kỳ cũ hơn. Đề xuất: (a) (BR-KCD-06).
3. **Q3 – Cho sửa ngày trên thẻ trước khi Ghi không** (mặc định ngày đến hạn), để khớp ngày trả thật và để nối với ảnh? Đề xuất: có, mặc định ngày đến hạn, giới hạn trong tháng của kỳ.
4. **Q4 – Cảnh báo trùng khi Ghi?** Khi đã có giao dịch cùng tài khoản, cùng số tiền trong ±3 ngày quanh ngày đến hạn, thẻ hỏi "Có vẻ đã có giao dịch này — vẫn ghi?". Đề xuất: có (chỉ cảnh báo, không chặn).
5. **Q5 – Khoản của tài khoản bị ẩn / danh mục bị ẩn?** Đề xuất: tài khoản ẩn → không nhắc khoản đó (hiện "tạm ngưng vì tài khoản bị ẩn" trong danh sách khoản); danh mục ẩn → vẫn nhắc và ghi bình thường, nhưng ô chọn danh mục khi sửa khoản không đưa danh mục ẩn.
6. **Q6 – Xoá giao dịch đã Ghi có làm kỳ nhắc lại?** Đề xuất: không (trạng thái kỳ độc lập với giao dịch); muốn ghi lại thì nhập tay.
7. **Q7 – Kỳ đầu tiên khi tạo giữa tháng** (ví dụ tạo ngày 17/12, ngày đến hạn 5)? Đề xuất: tháng bắt đầu mặc định = tháng này nếu `day` ≥ hôm nay, ngược lại tháng sau; người dùng có thể chọn tháng sớm hơn (khi đó kỳ đã qua hiện ngay, tối đa 3).
8. **Q8 – Tạm dừng rồi chạy lại: các kỳ đến hạn trong thời gian tạm dừng?** Đề xuất: không nhắc (chỉ xét kỳ có ngày đến hạn ≥ ngày bật lại), để tránh dồn thẻ sau khi bật lại.

## 9. Quyết định (17/12/2026, người dùng chọn "Theo đề xuất" cho cả 8 câu)
- Q1: giờ `12:00:00`. Q2: (a) chỉ xét 3 kỳ đến hạn gần nhất. Q3: sửa được ngày trên thẻ, trong tháng của kỳ. Q4: cảnh báo trùng ±3 ngày, không chặn.
- Q5: tài khoản ẩn → không nhắc, danh sách ghi "tạm ngưng vì tài khoản bị ẩn"; danh mục ẩn → vẫn nhắc. Q6: xoá giao dịch đã ghi không làm kỳ nhắc lại.
- Q7: tháng bắt đầu mặc định = tháng này nếu ngày đến hạn chưa qua, ngược lại tháng sau; chọn được tháng sớm hơn. Q8: bật lại sau tạm dừng chỉ nhắc kỳ có ngày đến hạn ≥ ngày bật lại.
- Sau review: Q8 được làm theo nghĩa "chỉ bỏ các kỳ đến hạn **trong** thời gian tạm dừng" (`pausedFrom` ≤ ngày đến hạn < `activeFrom`); kỳ đến hạn trước khi tạm dừng vẫn nhắc, nên tạm dừng rồi chạy lại ngay không làm mất thẻ đang chờ. Khôi phục file v6 kiểm tra khoản (tài khoản/danh mục có trong file, ngày 1–31, tháng `YYYY-MM`).
- Bổ sung (17/12/2026): chu kỳ "mỗi N tháng" (1–12) tính từ tháng bắt đầu. Người dùng chốt: chỉ nhắc kỳ đến hạn trong **3 tháng gần đây** (tối đa 3 kỳ), để khoản hằng năm không nhắc các năm cũ. Đổi chu kỳ/tháng bắt đầu của khoản đã có kỳ xử lý thì chỉ nhắc từ ngày sửa.
