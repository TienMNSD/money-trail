# Phân tích nghiệp vụ: Nhập ảnh Vietcombank và chống trùng (`nhap-anh-chong-trung`)

Nguồn: `CLAUDE.md`; code `src/screens/ImportSheet.tsx`, `src/core/vcbParser.ts`, `importer.ts`, `dateResolve.ts`, `accounts.ts:49-58`, `banks.ts:75-91`; test `tests/vcbParser.test.ts`, `importer.test.ts`, `regressions.test.ts`, `accounts.test.ts`, `accounts2a.test.ts`, `bankParsers.test.ts`. Parser BIDV/TCB và chi tiết hỏi ngày TCB: xem `qa/ba/doc-anh-bidv-techcombank.md`. Bộ đọc chung / ô dán chữ / màn xem lại: xem `qa/ba/doc-chung-va-dan-chu.md`.

## 1. Tổng quan
**Mục tiêu.** Đưa giao dịch từ ảnh chụp "Biến động" VCB (và qua cùng `importParsed`: BIDV, TCB) vào **đúng tài khoản người dùng chọn**, mỗi giao dịch thật đúng **một** dòng: không đếm hai lần, không mất, không gộp nhầm hai giao dịch khác nhau.
**Người dùng.** Chủ dự án và bạn bè; mỗi người một máy, lỗi chống trùng không ai nhìn thấy để báo.
**Phạm vi.** Chọn tài khoản + các lý do từ chối; hash ảnh; parser VCB, `dedupeKey`/`rekey`/`balanceKey`, `sortChain`, `chainBreaks`; khớp chính xác / gần đúng / theo phút; bổ sung nội dung bị cắt; sửa ngày đoán (`dateGuessed`); nối dòng nhập tay; ghép cặp chuyển nội bộ; `resolveUndated`.
**Ngoài phạm vi.** Tạo/xoá/gộp tài khoản, nhập tay, luật phân loại, báo cáo, sao lưu (nhóm khác); bố cục ảnh BIDV/TCB; bộ đọc chung.

## 2. Thuật ngữ
| Thuật ngữ | Định nghĩa |
|---|---|
| Tài khoản đọc được ảnh | `type === 'bank'`, `bankId` có trong `PARSERS` (`vcb`, `bidv`, `techcombank`). |
| Số TK trong ảnh (`account`) | Dãy ≥ 6 chữ số sau "TK VCB"; số đã lưu (`Account.number`) hợp lệ khi ≥ 4 chữ số. |
| `dedupeKey` | VCB (có giây): `<số TK>|YYYY-MM-DDTHH:MM:SS|<số tiền có dấu>`. `precision: 'minute'`: thêm `|<số dư>`. |
| Khớp gần đúng | Cùng `balanceKey` (TK + ngày + số tiền + số dư), giờ lệch ≤ 2 ký tự, `ref` lệch ≤ 2 ký tự (nếu cả hai có). |
| Dòng từ ảnh / nhập tay | Từ ảnh có `dedupeKey`; nhập tay không có, luôn `categoryManual`. |
| Cặp chuyển nội bộ | Hai dòng từ ảnh, khác tài khoản, số tiền đối nhau, cách ≤ 10 phút → cả hai `chuyen-noi-bo` (kind `transfer`). |
| Ảnh đã nhập | Hash SHA-256 của file (dự phòng FNV khi không có `crypto.subtle`) trong bảng `images`. |

## 3. Luồng nghiệp vụ
**3.1 Chính.** 1) Tổng quan → **🏦 Nhập từ ảnh**. 2) "Của tài khoản nào? (bắt buộc)": danh sách tài khoản `bank` không ẩn; chỉ có 1 → tự chọn và khoá ô; nhiều → nút ghi "Chọn tài khoản trước" tới khi chọn. 3) **Chọn ảnh chụp màn hình** (nhiều ảnh). 4) Từng ảnh: hash trùng trong lần chọn → "Ảnh này đã có trong lần chọn"; hash có trong `images` → "Ảnh này đã nhập trước đó"; còn lại OCR → parser theo `bankId` → `resolveUndated` → `importParsed` → ghi hash → "✓ n GD". 5) Kết quả: "mới / bổ sung / trùng (bỏ qua)", dòng "🔁 n lần chuyển tiền…", chạm dòng để sửa danh mục.
**3.2 Trong `importParsed`, mỗi giao dịch theo thứ tự:** a) khớp `dedupeKey` → b) `findSameMinute` → c) khớp gần đúng (chỉ dòng `source 'bank'` cùng ngày) → nếu khớp: bổ sung (nội dung, số dư, giây, bỏ `dateGuessed`) hoặc đếm "trùng"; d) sửa dòng ngày đoán (≤ 7 ngày) → e) nối dòng nhập tay (≤ 24 giờ) → f) thêm mới + gợi ý danh mục. Cuối lô: ghép cặp chuyển nội bộ cho các dòng **mới thêm**.
**3.3 Thay thế.** A1) Parser không ra giao dịch → "Không tìm thấy giao dịch VCB nào trong ảnh. Ảnh có đúng của tài khoản đã chọn không?", không ghi hash. A2) Từ chối cả ảnh (BR-IMP-03..05), không lưu gì, không ghi hash. A3) Ảnh có mục `undated` chưa suy được ngày → thử lại sau các ảnh khác trong lô → hỏi ngày ("Lưu với ngày này" / "Bỏ qua"); hash chỉ ghi khi đã lưu hết. A4) Tài khoản không có parser → bộ đọc chung (tài liệu khác).

## 4. Quy tắc nghiệp vụ
| Mã | Quy tắc | Nguồn |
|---|---|---|
| BR-IMP-01 | Không chọn tài khoản thì không chọn được ảnh; mọi giao dịch lưu vào `accountId` đã chọn, nhập ảnh không bao giờ tạo tài khoản. | CLAUDE.md; `ImportSheet.tsx:49,297` |
| BR-IMP-02 | Tài khoản không phải `bank` hoặc `bankId` không có trong `PARSERS` → lỗi "Tài khoản này chưa hỗ trợ đọc ảnh, hãy nhập tay.", 0 dòng lưu. | `importer.ts:76-77` |
| BR-IMP-03 | Ảnh có ≥ 2 số TK khác nhau → "Ảnh có giao dịch của nhiều tài khoản khác nhau. Không có gì được lưu." | CLAUDE.md; `importer.ts:79-80` |
| BR-IMP-04 | Số đã lưu hợp lệ: khớp khi bằng hệt số trong ảnh, hoặc (số lưu ngắn hơn) số trong ảnh kết thúc bằng số lưu; không khớp → từ chối, báo •••4 số cuối của cả hai. | `accounts.ts:54-58`; `importer.ts:82-85` |
| BR-IMP-05 | Số trong ảnh khớp số hợp lệ của **tài khoản khác** → từ chối, chỉ tên tài khoản đó. | CLAUDE.md; `importer.ts:86-94` |
| BR-IMP-06 | Lần nhập đầu khi tài khoản chưa có số hợp lệ, hoặc số lưu ngắn hơn số trong ảnh → lưu số đầy đủ trong ảnh, trong cùng transaction với giao dịch. | `importer.ts:95,134` |
| BR-IMP-07 | Ảnh có hash đã nằm trong `images` bị bỏ qua, không OCR; hash chỉ được ghi sau khi mọi giao dịch của ảnh đã lưu (bị từ chối / lỗi / mục chưa có ngày / bấm "Bỏ qua" → không ghi). | CLAUDE.md; `ImportSheet.tsx:97-127,246-255` |
| BR-IMP-08 | Parser VCB: số tiền âm trừ khi dấu đọc được là `+` (`-`, `–`, `—`, `~` đều là tiền ra); thẻ có số tiền 0, tháng ∉ 1–12, ngày ∉ 1–31, giờ > 23, phút/giây > 59 bị bỏ; thẻ không đọc được dấu/ngày giờ không ra giao dịch. | `vcbParser.ts:46-47,110-114` |
| BR-IMP-09 | Thẻ cuối ảnh bị đánh dấu `partial` trừ khi có cả số dư và tên người nhận. | `vcbParser.ts:123` |
| BR-IMP-10 | Trùng `dedupeKey` → không thêm dòng; tính "trùng" nếu không có gì để bổ sung, ngược lại tính "bổ sung". | `importer.ts:137-195` |
| BR-IMP-11 | Khớp gần đúng chỉ khi cùng TK, cùng ngày, cùng số tiền, cùng số dư (cả hai có), giờ lệch ≤ 2 ký tự và `ref` lệch ≤ 2 ký tự (khi cả hai có); không áp dụng cho `precision: 'minute'`; mỗi dòng đã có chỉ khớp tối đa 1 giao dịch mỗi lần nhập. | CLAUDE.md; `importer.ts:37-46,147-153` |
| BR-IMP-12 | `findSameMinute`: cùng tài khoản, cùng số tiền, cùng phút, ít nhất một bên không có giây, số dư bằng nhau hoặc một bên trống → cùng giao dịch; bên có giây cập nhật `datetime` + `dedupeKey`. Dòng 00:00 khớp cùng ngày khi số dư bằng nhau. | CLAUDE.md; `importer.ts:159-169,325-341` |
| BR-IMP-13 | Bổ sung nội dung khi nội dung mới dài hơn và (dòng cũ `partial` hoặc 10 ký tự đầu trùng); gợi ý lại danh mục **trừ khi** `categoryManual`, đang là `chuyen-noi-bo`, hoặc danh mục đang ẩn. Số dư trống được điền. | CLAUDE.md; `importer.ts:171-187` |
| BR-IMP-14 | Giao dịch có ngày thật + số dư sửa dòng `dateGuessed` cùng tài khoản, cùng số tiền, số dư, `HH:MM`, lệch ≤ 7 ngày (gần nhất) thay vì thêm dòng; lệch 8 ngày → dòng mới. Khớp chính xác với ngày thật thì bỏ dấu `dateGuessed`. | CLAUDE.md; `importer.ts:158,199-221` |
| BR-IMP-15 | Dòng nhập tay cùng tài khoản, cùng số tiền có dấu, lệch ≤ 24 giờ (gần nhất) được nối: lấy giờ/nội dung/số dư/`ref`/`dedupeKey` từ ảnh, giữ danh mục và `categoryManual`; tính "bổ sung". | CLAUDE.md; `importer.ts:223-241,307-319` |
| BR-IMP-16 | Ghép cặp chỉ xét dòng **mới thêm** trong lần nhập với dòng có `dedupeKey`, `source 'bank'`, không `categoryManual`, danh mục không kind `transfer`, khác tài khoản, số tiền đối nhau, lệch ≤ 10 phút; chọn dòng gần giờ nhất; mỗi dòng thuộc tối đa 1 cặp. | CLAUDE.md; `importer.ts:19,275-304` |
| BR-IMP-17 | `resolveUndated` chỉ gán ngày khi đúng **một** giao dịch đã có khớp (số tiền, số dư, `HH:MM`) hoặc đúng **một** mốc chuỗi số dư; ngày gán luôn `dateGuessed`; `importParsed` từ chối mục còn `undated`. | CLAUDE.md; `dateResolve.ts:36-84`; `importer.ts:78` |
| BR-IMP-18 | `sortChain` xếp các giao dịch cùng giây (≤ 5) theo thứ tự làm chuỗi số dư khớp; `chainBreaks` báo vị trí có `số dư trước + số tiền ≠ số dư sau` (bỏ qua khi thiếu số dư). | `vcbParser.ts:168-213` |
| BR-IMP-19 | Mỗi lần `importParsed` là một transaction IndexedDB: lỗi giữa chừng thì không lưu dòng nào của lần đó. | `importer.ts:132` |

## 5. Quy tắc dữ liệu
- Dòng từ ảnh bắt buộc: `accountId` (tài khoản đã chọn), `source 'bank'`, `amount` ≠ 0 có dấu, `datetime` `YYYY-MM-DDTHH:MM:SS`, `dedupeKey`, `categoryId`; tuỳ chọn `balance` (null nếu bị cắt), `ref`, `memo`, `counterparty`, `partial`, `dateGuessed`.
- `dedupeKey` VCB không đổi định dạng giữa các phiên bản: dữ liệu cũ (`vcb-<số TK>`) và file sao lưu cũ nhập lại ảnh cũ phải ra 0 dòng mới. Bảng `images` có trong `TABLES` sao lưu: khôi phục thì danh sách ảnh đã nhập đi theo.
- Số dư ngân hàng hiển thị = số dư của giao dịch mới nhất theo `sortChain`; tổng thu chi bỏ `chuyen-noi-bo`: ghép sai cặp làm **mất** một khoản chi/thu khỏi báo cáo, không ghép làm tổng thu chi bị đếm cả hai vế.

## 6. Tiêu chí chấp nhận
| Mã | Given / When / Then | BR |
|---|---|---|
| AC-IMP-01 | Có 2 tài khoản `bank` / Mở Nhập từ ảnh, chưa chọn / Nút ghi "Chọn tài khoản trước" và bị khoá. | 01 |
| AC-IMP-02 | VCB A lưu `0123456789012`, VCB B lưu `9876543210987` / Nhập ảnh số `9876543210987` vào A / Báo lỗi chỉ "B", 0 dòng mới, hash không ghi. | 04, 05, 07 |
| AC-IMP-03 | Ảnh có thẻ của 2 số TK / Nhập / Báo "nhiều tài khoản", 0 dòng mới. | 03 |
| AC-IMP-04 | Tài khoản VCB chưa có số / Nhập ảnh số `0123456789012` / Giao dịch lưu, `number` = `0123456789012`. | 06 |
| AC-IMP-05 | Đã nhập ảnh X / Chọn lại đúng file X / "Ảnh này đã nhập trước đó", không OCR, 0 thay đổi. | 07 |
| AC-IMP-06 | Ảnh 1 và ảnh 2 chồng 2 thẻ / Nhập cả hai / Mỗi giao dịch đúng 1 dòng; ảnh 2 báo 2 trùng hoặc bổ sung. | 10 |
| AC-IMP-07 | Đã có −50 000 lúc 12:39:10 số dư 1 000 000 / Ảnh đọc 12:59:10, cùng số dư, cùng ngày / Trùng, không thêm. | 11 |
| AC-IMP-08 | Chi 50 000 → nhận 50 000 → chi 50 000 cùng ngày (số dư lặp) / Nhập / Đủ 3 dòng. | 11 |
| AC-IMP-09 | Dòng cũ `partial` "CK toi 01234…" danh mục tự gợi ý / Ảnh sau có "…RUT TIEN ATM" / Nội dung đầy đủ, danh mục gợi ý lại; nếu dòng là `categoryManual` hoặc `chuyen-noi-bo` thì danh mục giữ nguyên. | 13 |
| AC-IMP-10 | Nhập tay −200 000 hôm qua 20:00 cùng tài khoản, danh mục do người dùng chọn / Ảnh có −200 000 hôm nay 08:00 / 1 dòng, có `dedupeKey`, giữ danh mục; ở 25 giờ → 2 dòng. | 15 |
| AC-IMP-11 | Nhập tay −200 000 / Ảnh của tài khoản kia có +200 000 sau 3 phút / Không ghép cặp dòng nhập tay. | 16 |
| AC-IMP-12 | VCB −500 000 10:00 đã có / Nhập ảnh BIDV +500 000 10:09 / Cả hai `chuyen-noi-bo`, tổng thu chi không đổi; ở 10:11 → không ghép. | 16 |
| AC-IMP-13 | Dòng `dateGuessed` 12/12 / Ảnh ngày thật 15/12 cùng số tiền, số dư, giờ phút / Dòng chuyển sang 15/12, bỏ dấu; ngày thật 20/12 (8 ngày) → dòng mới. | 14 |
| AC-IMP-14 | Ảnh có thẻ ngày `31-02-2026` hoặc năm OCR sai `2062` / Nhập / Hành vi hiện tại: lưu nguyên. Kết quả mong muốn: chờ Q3. | 08 |
| AC-IMP-15 | Chuyển tiền + phí cùng giây / Xem chuỗi số dư / `chainBreaks` rỗng, số dư hiện tại là của dòng cuối chuỗi. | 18 |

## 7. Trường hợp biên & rủi ro
- **Giấu chi tiêu thật (ghép nhầm cặp):** trả bạn 500 000 từ VCB và nhận 500 000 từ người khác vào BIDV trong 10 phút → cả hai thành `chuyen-noi-bo`, khoản chi biến mất khỏi báo cáo; không xét nội dung/người nhận, chỉ báo "🔁 n lần". → Q1.
- **Nhập vào sai tài khoản:** 2 tài khoản VCB đều chưa có số, chọn nhầm → giao dịch vào A, A học số của B (BR-IMP-06), ảnh đúng sau đó bị từ chối cho B. Xoá các dòng sai rồi nhập lại cùng file bị chặn bởi hash (BR-IMP-07). → Q2.
- **OCR đọc sai số TK một chữ số trong ảnh đầu** → số sai được học; mọi ảnh đúng sau bị từ chối với cùng 4 số cuối (thông báo khó hiểu). → Q2.
- **Đếm hai lần:** OCR đọc sai **ngày** hoặc **số tiền** → không khớp chính xác/gần đúng (khác ngày) → thêm dòng thứ hai; chỉ `chainBreaks` báo lệch, không tự gộp. Dấu `+` đọc thành `-`/`~` → thu thành chi (BR-IMP-08), chỉ lộ qua lệch số dư.
- **Gộp nhầm:** hai giao dịch VCB cùng giây cùng số tiền trong **một** ảnh → khoá chính xác không loại dòng vừa thêm → thẻ thứ hai bị coi là trùng. Khớp gần đúng khi một bên thiếu `ref` (thẻ cuối bị cắt) có thể gộp chi/hoàn/chi lệch ≤ 2 ký tự giờ. `findSameMinute` với một bên thiếu số dư có thể gộp 2 khoản bằng nhau cùng phút.
- **Nối nhập tay sai:** dòng nhập tay cho khoản A bị nối vào khoản B cùng số tiền trong 24 giờ (lấy dòng gần giờ nhất của **giao dịch được xử lý trước**, không tối ưu toàn lô); tổng vẫn đúng khi A cũng có trong ảnh sau, sai nếu A không bao giờ xuất hiện trong ảnh.
- **Mất giao dịch:** thẻ bị cắt phía trên / mất dấu / giờ sai → bị bỏ im lặng, ảnh vẫn ghi hash và "✓ n GD" → không nhập lại được file đó; chỉ ảnh chồng lấn khác cứu được. Đóng sheet khi còn câu hỏi ngày: mục chưa có ngày không lưu (xem Q3 của `doc-anh-bidv-techcombank.md`).
- **iPhone:** đóng app/khoá máy giữa lô: ảnh đã xong đã lưu + ghi hash, ảnh dở thì nhập lại được (BR-IMP-19). GitHub Pages là HTTPS nên dùng SHA-256; FNV chỉ khi không có `crypto.subtle`. Hash theo byte file: ảnh chụp lại cùng màn hình là file khác → OCR lại, dựa vào chống trùng.
- **Nâng cấp / sao lưu:** dữ liệu trước v4 và file sao lưu cũ nhập lại ảnh cũ phải ra 0 dòng mới (đã có test `TC-DABT-012a`, `TC-DABT-018`).

## 8. Câu hỏi mở / điểm chưa rõ
- **Q1.** Ghép cặp chuyển nội bộ hiện tự động, chỉ dựa vào số tiền đối nhau + ≤ 10 phút + khác tài khoản; hai giao dịch không liên quan trùng số tiền sẽ làm một khoản chi/thu thật biến mất khỏi báo cáo mà không hỏi. Giữ như hiện tại, hay hiện danh sách cặp vừa ghép trong màn kết quả để người dùng xác nhận/bỏ ghép?
- **Q2.** Lần nhập đầu vào tài khoản chưa có số, app tự học số trong ảnh mà không hỏi (chọn nhầm tài khoản hoặc OCR sai một chữ số sẽ khoá tài khoản vào số sai, và ảnh đó không nhập lại được vì đã có hash). Có cần hiện số đọc được để người dùng xác nhận trước khi lưu, và/hoặc cho phép nhập lại một ảnh đã nhập?
- **Q3.** Parser chấp nhận ngày không tồn tại (`31-02-2026`) và năm bất kỳ (OCR đọc `2026` thành `2028`), giao dịch được lưu với ngày đó. Có từ chối thẻ có ngày không hợp lệ hoặc ở tương lai (sau hôm nay) không?

### Quyết định của người dùng (17/12/2026: "Làm theo đề xuất")
- **Q1 → Có bỏ ghép.** Màn kết quả nhập ảnh liệt kê các cặp vừa ghép thành "Chuyển giữa tài khoản" (hai vế: tài khoản, số tiền, giờ), mỗi cặp có nút **Bỏ ghép**. Sheet sửa giao dịch của một vế đã ghép cũng có **Bỏ ghép**. Hai vế đã ghép được liên kết bằng `transferPeer` (id vế kia). Bỏ ghép: cả hai vế về mục dự phòng theo dấu (`chuyen-khoan-di`/`nhan-tien`), `categoryManual: true` (không bị ghép lại hay tự phân loại lại), xoá `transferPeer`.
- **Q2 → Xác nhận số TK lần đầu.** Khi tài khoản đã chọn chưa có số TK và ảnh đọc được số, app hỏi "Ảnh có số TK …<4 số cuối>. Lưu số này cho <tên tài khoản>?" trước khi lưu bất cứ gì; Huỷ thì không lưu gì (ảnh không bị đánh dấu đã nhập).
- **Q3 → Ngày không tồn tại bị loại, ngày tương lai bị cảnh báo.** Thẻ có ngày không tồn tại (31/02, tháng 13) không được lưu và màn kết quả báo số thẻ bị bỏ vì ngày sai (ảnh đó **không** đánh dấu đã nhập). Giao dịch có ngày sau hôm nay vẫn lưu nhưng màn kết quả cảnh báo kiểm tra lại.
- **BUG-NACT-03 (17/12/2026) → giữ nguyên, giới hạn đã biết:** hai thẻ cùng giây, cùng số tiền (khác số dư) gộp thành một, vì khoá chống trùng của ngân hàng có giây không gồm số dư; đổi khoá sẽ phải đổi khoá của dữ liệu đã lưu của mọi người.
