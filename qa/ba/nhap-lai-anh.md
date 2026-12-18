# Phân tích nghiệp vụ: Nhập lại ảnh đã nhập và cảnh báo giao dịch trùng (`nhap-lai-anh`)

Nguồn: yêu cầu người dùng (18/12/2026); `CLAUDE.md`; code `src/screens/ImportSheet.tsx`, `src/core/importer.ts`, `src/core/vcbParser.ts`, `src/core/genericParser.ts:315-337`, `src/core/manual.ts:66-84`. Nền chống trùng hiện có (BR-IMP-07..16): `qa/ba/nhap-anh-chong-trung.md`; bộ đọc chung / ô dán chữ: `qa/ba/doc-chung-va-dan-chu.md`. Tài liệu này chỉ phân tích phần thay đổi.

## 1. Tổng quan
**Mục tiêu.** Người dùng lỡ xoá giao dịch phải lấy lại được bằng ảnh cũ. Hiện tại không làm được vì ảnh trùng hash bị chặn trước OCR (`ImportSheet.tsx:128-131`). Khi đọc lại, giao dịch đã bị xoá được thêm lại. Giao dịch còn trong máy và trùng giờ + số tiền thì không thêm, chỉ cảnh báo, và người dùng có thể "Vẫn thêm" từng dòng.
**Người dùng.** Chủ dự án và bạn bè, dữ liệu trên máy từng người.
**Phạm vi.** Hỏi lại khi ảnh trùng hash; danh sách cảnh báo trùng ở màn kết quả; nút "Vẫn thêm"; ghi lại hash.
**Ngoài phạm vi.** Đổi định dạng `dedupeKey`, khớp gần đúng, nối dòng nhập tay, sửa ngày đoán (giữ như BR-IMP-11..15), nhập tay, sao lưu.

### Quyết định của người dùng (đã chốt, không hỏi lại)
- **D1.** Ảnh có hash trong `images` → hỏi "Ảnh này đã nhập trước đó. Vẫn đọc lại?". Đồng ý thì đọc như ảnh mới, Huỷ thì bỏ qua ảnh đó.
- **D2.** Giao dịch trong ảnh trùng giờ + trùng số tiền với giao dịch đang có → cảnh báo, liệt kê ở màn kết quả, mỗi dòng có "Vẫn thêm" (cho hai khoản giống hệt thật). Trùng ngày + số tiền nhưng khác giờ → không cảnh báo, nhập bình thường.
- **D3.** Kiểm thử đủ chuỗi BA → test case → tester.

## 2. Thuật ngữ
| Thuật ngữ | Định nghĩa |
|---|---|
| Ảnh đã nhập | Hash file nằm trong bảng `images` (ghi khi mọi giao dịch của ảnh đã lưu, BR-IMP-07). |
| Đọc lại | Người dùng chọn "Vẫn đọc lại" cho ảnh đã nhập: OCR + `importParsed` như ảnh mới. |
| Dòng trùng | Giao dịch trong ảnh mà `importParsed` khớp với một dòng đang có qua (a) `dedupeKey`, (b) `findSameMinute`, hoặc (c) `sameTxFuzzy`. Hiện tại các dòng này được tính vào "trùng (bỏ qua)" hoặc "bổ sung". |
| "Trùng giờ" theo từng kiểu khớp | (a) VCB/BIDV có giây: cùng giây. Ngân hàng `precision: 'minute'` và dòng bộ đọc chung: cùng phút **và** cùng số dư (khoá có số dư). (b) cùng phút, một bên không có giây; hoặc dòng 00:00 (không có giờ) cùng ngày + cùng số dư. (c) **khác giờ** (OCR đọc lệch ≤ 2 ký tự), cùng ngày + số dư → xem Q1. |
| Không phải trùng | Sửa dòng ngày đoán (khác ngày, BR-IMP-14), nối dòng nhập tay (≤ 24 giờ, BR-IMP-15): giữ hành vi cũ, không cảnh báo. |
| Bản thêm ("Vẫn thêm") | Dòng mới tạo từ một dòng trùng theo yêu cầu người dùng. |

## 3. Luồng nghiệp vụ
**3.1 Chính (lấy lại giao dịch đã xoá).** 1) Tổng quan → **🏦 Nhập từ ảnh** → chọn tài khoản → **Chọn ảnh chụp màn hình** → chọn ảnh X đã nhập. 2) Hash X có trong `images` → hộp thoại "Ảnh này đã nhập trước đó. Vẫn đọc lại?". 3) Đồng ý → OCR → parser → `importParsed`. Giao dịch đã xoá không còn gì để khớp nên được thêm ("mới"). Các giao dịch còn lại khớp → vào danh sách cảnh báo trùng. 4) Màn kết quả: "n mới / n bổ sung / n trùng" + danh sách dòng trùng (giờ, số tiền, nội dung), mỗi dòng có **Vẫn thêm**. 5) Hash X được ghi lại (BR-RIMG-04).
**3.2 Thay thế.** A1) Huỷ ở bước 2 → trạng thái "Bỏ qua", không OCR, không thay đổi dữ liệu. A2) Cùng file chọn 2 lần trong một lần chọn → vẫn "Ảnh này đã có trong lần chọn", không hỏi. A3) Bấm **Vẫn thêm** → thêm đúng 1 dòng, nút của dòng đó biến mất/khoá. A4) Tài khoản không có bộ đọc riêng: ảnh đọc lại đi vào màn xem lại (`ReviewRows`), bấm Lưu thì dòng trùng xử lý như bước 3–4. A5) Ô dán chữ không có hash, nên chỉ áp dụng phần cảnh báo trùng (bước 3–4). A6) Nhiều ảnh đã nhập trong một lần chọn → hỏi từng ảnh.

## 4. Quy tắc nghiệp vụ
| Mã | Quy tắc | Nguồn |
|---|---|---|
| BR-RIMG-01 | Ảnh có hash trong `images` không còn bị bỏ qua tự động. App hỏi "Ảnh này đã nhập trước đó. Vẫn đọc lại?" trước khi OCR. Huỷ → không OCR, 0 thay đổi, trạng thái "Bỏ qua". | D1; thay `ImportSheet.tsx:128-131` |
| BR-RIMG-02 | Đọc lại chạy đúng luồng ảnh mới: mọi kiểm tra từ chối (BR-IMP-02..05), xác nhận số TK, loại ngày không tồn tại, hỏi ngày `undated` vẫn áp dụng. | D1 |
| BR-RIMG-03 | Hash trùng trong **cùng một lần chọn** vẫn bị bỏ qua mà không hỏi ("Ảnh này đã có trong lần chọn"). | `ImportSheet.tsx:123-126` |
| BR-RIMG-04 | Sau khi đọc lại, hash chỉ được ghi (ghi đè `importedAt`, `found`) khi mọi giao dịch của ảnh đã lưu, theo đúng BR-IMP-07. Ảnh vẫn là "đã nhập", nên lần chọn sau lại hỏi. | CLAUDE.md; `ImportSheet.tsx:167,189,248,276` |
| BR-RIMG-05 | Giao dịch trong ảnh không khớp dòng nào (kể cả dòng đã bị xoá) được thêm như ảnh mới: gợi ý danh mục, có `dedupeKey`, `accountId` là tài khoản đã chọn. | D2; `importer.ts:280-301` |
| BR-RIMG-06 | Dòng trùng (khớp kiểu a/b theo Thuật ngữ) **không** tự thêm. Nó vẫn bổ sung dòng cũ như hiện tại (nội dung, số dư, giây), và được liệt kê ở màn kết quả kèm nút "Vẫn thêm". Kiểu (c) chờ Q1. | D2; `importer.ts:175-235` |
| BR-RIMG-07 | Trùng ngày + số tiền nhưng khác giờ, không khớp kiểu a/b/c → thêm bình thường, không cảnh báo. Ví dụ: −50 000 lúc 09:00 và −50 000 lúc 15:00 cùng ngày → 2 dòng. | D2 |
| BR-RIMG-08 | Sửa dòng ngày đoán và nối dòng nhập tay giữ nguyên hành vi, không vào danh sách cảnh báo, không có "Vẫn thêm". | CLAUDE.md (chống đếm hai lần); BR-IMP-14/15 |
| BR-RIMG-09 | Mỗi lần bấm "Vẫn thêm" tạo **đúng 1** giao dịch cho đúng dòng đó. Bấm lặp hoặc chạm hai lần không tạo dòng thứ hai. Không có nút "thêm tất cả". | D2 ("từng dòng") |
| BR-RIMG-10 | Bản thêm là dòng từ ảnh: `source 'bank'`, có `dedupeKey`, cùng `accountId`, cùng số tiền/giờ/số dư/nội dung với dòng trong ảnh, không `categoryManual`. Khoá cụ thể và việc có ghép cặp hay không: chờ Q3. | CLAUDE.md ("dòng từ ảnh có `dedupeKey`") |
| BR-RIMG-11 | Không bấm "Vẫn thêm" (đóng sheet, chọn ảnh khác) → dòng trùng không được lưu. Danh sách cảnh báo không giữ lại sau khi đóng sheet. | D2 |
| BR-RIMG-12 | Một lần đọc lại vẫn nằm trong transaction của `importParsed`: lỗi giữa chừng → không lưu dòng nào của ảnh đó, hash không ghi. | BR-IMP-19 |

## 5. Quy tắc dữ liệu
- Không đổi schema, không bump DB version. Bảng `images` giữ `hash` làm khoá; ghi lại dùng `put` (ghi đè, không tạo bản thứ hai).
- `dedupeKey` không unique (`db.ts:20,42`), nên bản thêm có thể dùng chung khoá với dòng cũ. **Không** được thêm hậu tố có `|` vào khoá: `findSameMinute` coi khoá > 3 phần là khoá theo phút (`importer.ts:374`), nên thêm `|` sẽ phá chống trùng của khoá có giây.
- Bản thêm tính vào tổng thu chi, ngân sách và số dư như mọi dòng (trừ khi danh mục kind `transfer`). Sao lưu/khôi phục: `checkMigrated` không kiểm tra trùng `dedupeKey`, nên file có hai dòng chung khoá vẫn khôi phục được (cần test). Bảng `images` đã có trong `TABLES`.

## 6. Tiêu chí chấp nhận
| Mã | Given / When / Then | BR |
|---|---|---|
| AC-RIMG-01 | Đã nhập ảnh X (3 giao dịch), xoá 1 dòng / Chọn lại X, bấm đồng ý / 1 mới, 2 trùng có "Vẫn thêm", tổng số dòng của tài khoản = 3. | 01, 05, 06 |
| AC-RIMG-02 | Đã nhập ảnh X / Chọn lại X, bấm Huỷ / "Bỏ qua", không OCR, số dòng và `images` không đổi. | 01 |
| AC-RIMG-03 | Chọn X hai lần trong một lần chọn (X chưa nhập) / Nhập / Lần thứ hai "Ảnh này đã có trong lần chọn", không hỏi. | 03 |
| AC-RIMG-04 | Đọc lại X, không xoá gì / Nhập / 0 mới, mọi dòng ở danh sách trùng, tổng thu chi không đổi. | 06 |
| AC-RIMG-05 | Có −50 000 lúc 10:15:20 / Ảnh có −50 000 lúc 10:15:20 / Cảnh báo trùng; bấm "Vẫn thêm" → đúng 2 dòng; bấm lại hoặc chạm hai lần → vẫn 2 dòng. | 06, 09 |
| AC-RIMG-06 | Có −50 000 lúc 09:00:00 / Ảnh có −50 000 lúc 15:00:00 cùng ngày, khác số dư / Thêm 1 dòng, không cảnh báo. | 07 |
| AC-RIMG-07 | Dòng nhập tay −200 000 hôm qua 20:00 / Đọc lại ảnh có −200 000 hôm nay 08:00 / Nối như BR-IMP-15, không cảnh báo, 1 dòng. | 08 |
| AC-RIMG-08 | Có 2 dòng chung khoá (sau "Vẫn thêm") / Đọc lại ảnh đó lần nữa / Không tạo dòng thứ ba tự động. | 06, 10 |
| AC-RIMG-09 | Ảnh đọc lại bị từ chối vì số TK khác / Nhập / 0 thay đổi; `images.importedAt` không đổi. | 02, 04 |
| AC-RIMG-10 | Tài khoản bộ đọc chung, ảnh đã nhập / Đồng ý đọc lại, Lưu ở màn xem lại / Dòng khớp dòng đang có → danh sách trùng; dòng đã xoá → mới. | 06, A4 |
| AC-RIMG-11 | Sao lưu có 2 dòng chung `dedupeKey` / Khôi phục / Thành công, đủ 2 dòng. | 5 |
| AC-RIMG-12 | Đọc lại X, có dòng trùng, không bấm "Vẫn thêm" / Đóng sheet / Không thêm dòng nào. | 11 |

## 7. Trường hợp biên & rủi ro
- **Đếm hai lần (rủi ro chính).** Cách làm thường ngày là chụp nhiều ảnh chồng nhau, nên lần nhập nào cũng sinh nhiều dòng trùng có nút "Vẫn thêm". Chỉ một lần chạm nhầm là một khoản chi bị tính hai lần, và không có gì tự phát hiện (chuỗi số dư không báo vì cùng số dư). → Q4.
- **Đọc lại cả ảnh khi chỉ mất một dòng** là an toàn: dòng còn lại không tự thêm (BR-RIMG-06).
- **Xoá một vế đã ghép cặp rồi nhập lại.** Khi xoá, vế kia thành thu/chi thường và mang `categoryManual: true` (`manual.ts:67,82`). Vế nhập lại được thêm, nhưng không ghép lại được vì vế kia không còn ghép được (`importer.ts:319-321`). Kết quả: một khoản chuyển giữa tài khoản của mình bị tính thành cả Chi lẫn Thu. → Q2.
- **Dòng đã sửa tay bị xoá rồi nhập lại** thì mất danh mục tự chọn và người (Vay nợ): dòng mới dùng danh mục gợi ý. Đây là hành vi chấp nhận được nhưng phải biết.
- **Khớp gần đúng (c)** chỉ có ở ngân hàng có giây, khi OCR đọc lệch giờ. Nếu làm đúng từng chữ D2 ("khác giờ thì nhập bình thường") sẽ đếm hai lần mỗi khi OCR đọc sai giờ. → Q1.
- **Cùng phút, cùng số tiền, khác số dư** (TCB/bộ đọc chung), hoặc VCB cùng phút khác giây: app hiện coi là hai giao dịch và thêm cả hai, không cảnh báo. BUG-NACT-03 (hai thẻ VCB cùng giây, cùng số tiền bị gộp) giờ có lối thoát là "Vẫn thêm".
- **Bộ đọc chung / dán chữ.** Hai dòng giống hệt trong một lần xem lại vẫn là hai giao dịch (lọc `touched`). Khi đọc lại, mỗi dòng trong ảnh chỉ khớp tối đa một dòng đang có, nên hai dòng giống hệt đã lưu không bị cảnh báo thừa.
- **iPhone.** Hộp thoại xác nhận dùng `confirm()` giống `confirmNumber`. Nếu một lần chọn có 10 ảnh cũ thì phải bấm 10 hộp thoại. Đóng app giữa lô: ảnh đã xong đã lưu, ảnh đang dở thì đọc lại được.
- **Sao lưu/khôi phục.** Khôi phục file cũ thì danh sách ảnh đã nhập đi theo; sau đó đọc lại ảnh vẫn hỏi (BR-RIMG-01). Khôi phục là cách khác để lấy lại dòng đã xoá, nhưng thay cả dữ liệu.
- **Test cũ phải đổi:** AC-IMP-05 (`qa/ba/nhap-anh-chong-trung.md`) và các test trong `tests/qa-nhap-anh-chong-trung.test.ts`, `qa-doc-anh-bidv-techcombank.test.ts`, `qa-doc-chung-va-dan-chu.test.ts` đang kiểm tra "Ảnh này đã nhập trước đó" bị chặn.

## 8. Câu hỏi mở / điểm chưa rõ
- **Q1.** Dòng khớp gần đúng vì OCR đọc lệch giờ (vd đã có 12:39:10, ảnh đọc 12:59:10, cùng ngày, cùng số tiền, cùng số dư) là khác giờ. Theo đúng chữ thì phải "nhập bình thường", nhưng app hiện coi đó là cùng một giao dịch để tránh đếm hai lần. Giữ là trùng (không thêm, vào danh sách cảnh báo có "Vẫn thêm"), hay thêm như giao dịch mới? *Đề xuất an toàn: giữ là trùng và liệt kê.*
- **Q2.** Xoá một vế của lần chuyển giữa hai tài khoản của bạn rồi nhập lại ảnh vế đó: vế mới không ghép lại được với vế còn lại (vế đó đã thành thu/chi thường), nên tiền chuyển bị tính thành cả Chi lẫn Thu. Có cần ghép lại tự động trong trường hợp này không? *Đề xuất an toàn: không tự ghép, mà hiện cảnh báo ở màn kết quả ("có thể là chuyển giữa tài khoản: kiểm tra vế …").*
- **Q3.** Dòng "Vẫn thêm" có được tự ghép cặp chuyển giữa tài khoản (≤ 10 phút, số tiền đối nhau) như dòng mới khác không, và có dùng chung khoá chống trùng với dòng cũ không? *Đề xuất an toàn: chung khoá (không thêm hậu tố), gợi ý danh mục như dòng mới, **không** tự ghép cặp. Muốn ghép thì người dùng dùng "Chuyển" nhập tay.*
- **Q4.** Nhập ảnh chồng nhau (cách dùng thường ngày) sẽ luôn có nhiều dòng trùng. Danh sách trùng nên hiện thế nào? *Đề xuất an toàn: thu gọn dưới "n trùng (bỏ qua) – Xem"; mỗi dòng hiện cả giao dịch đang có (giờ, số tiền, danh mục); bấm "Vẫn thêm" phải xác nhận "Thêm giao dịch thứ hai giống hệt? Chỉ chọn nếu bạn thật sự trả/nhận hai lần."*
- **Q5.** Dòng trùng chỉ khớp để **bổ sung** dòng cũ (nội dung đầy đủ hơn, thêm giây/số dư; hiện được đếm vào "bổ sung") cũng có nút "Vẫn thêm" không? *Đề xuất an toàn: có, liệt kê như dòng trùng; dòng cũ vẫn được bổ sung.*

### Quyết định cuối của người dùng (18/12/2026) — thay D2 và các câu hỏi Q1–Q5
- **Chỉ cảnh báo ở mức ảnh**: chọn ảnh đã nhập (trùng hash) → hộp "Ảnh này đã nhập trước đó. Vẫn nhập lại?"; đồng ý thì OCR và nhập như ảnh mới, Huỷ thì bỏ qua ảnh đó (như trước).
- **Giao dịch trùng với giao dịch đã có bị loại ngay, không cảnh báo, không có "Vẫn thêm"**: giữ nguyên toàn bộ cơ chế chống trùng hiện có (khớp chính xác, `findSameMinute`, khớp gần đúng do OCR lệch giờ, bổ sung nội dung, sửa ngày đoán, nối dòng nhập tay). Màn kết quả vẫn đếm "n trùng (bỏ qua)".
- Q1–Q5 không còn áp dụng (không có danh sách trùng, không có "Vẫn thêm"). Hạn chế đã biết (Q2): nhập lại một vế đã xoá của cặp chuyển nội bộ thì vế đó không tự ghép lại với vế còn lại.
- Ảnh đọc lại thành công vẫn ghi lại hash như cũ (đánh dấu đã nhập khi mọi giao dịch của nó đã lưu).

### Bổ sung sau review (18/12/2026): so khớp rộng khi đọc lại ảnh
Review tìm ra các trường hợp đọc lại ảnh cũ sẽ đếm trùng vì chống trùng thường không nhận ra: tiêu đề "Hôm nay/Hôm qua" đọc vào ngày khác (H1), dòng đã sửa tay số tiền/ngày/số dư (H2: OCR đọc lại đúng con số sai cũ), màn xem lại bộ đọc chung bắt chọn lại chiều (M2), hai ảnh cũ chồng nhau đọc lại cùng lúc (M1). Quy tắc (chỉ khi đọc lại ảnh đã nhập, `matchStored`/`dropStored`/`storedMatch` trong `src/core/importer.ts`): một dòng là "đã có" nếu cùng tài khoản có giao dịch (1) cùng Ref, hoặc (2) cùng số tiền (bỏ dấu) và cùng giờ:phút trong ±7 ngày, hoặc (3) cùng ngày, cùng số tiền và cùng số dư (hoặc dòng không giờ). Dòng "đã có" bị loại trước bước tìm ngày và trước màn xem lại; dòng trùng y hệt giữa các ảnh đọc lại cùng lúc chỉ giữ một. Đánh đổi: hai khoản giống hệt cùng giờ:phút cách nhau ≤ 7 ngày mà một khoản đã xoá thì không được thêm lại (nhập tay) — không bao giờ đếm hai lần. Câu hỏi: "Giao dịch app nhận ra là đã có (kể cả đã sửa tay) sẽ tự bỏ qua. Giao dịch đã xoá, kể cả xoá cố ý, sẽ được thêm lại." Test: `tests/reimport.test.ts`.
