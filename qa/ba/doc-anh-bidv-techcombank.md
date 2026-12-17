# Phân tích nghiệp vụ: Đọc ảnh BIDV và Techcombank (`doc-anh-bidv-techcombank`)

Nguồn: `CLAUDE.md`, yêu cầu + quyết định của người dùng (mô tả bố cục ảnh đã ẩn danh), code `src/core/banks.ts`, `vcbParser.ts`, `importer.ts`, `src/screens/ImportSheet.tsx`, test `tests/vcbParser.test.ts`, `tests/importer.test.ts`. Luồng nhập ảnh Vietcombank giữ nguyên; tài liệu này chỉ phân tích phần thêm/đổi.

## 1. Tổng quan
**Mục tiêu.** Thêm bộ đọc ảnh cho tài khoản có `bankId` `bidv` và `techcombank` (giai đoạn 2b), dùng chung luồng chọn tài khoản → OCR trên máy → chống trùng → lưu.
**Người dùng.** Chủ dự án và bạn bè; mỗi người một máy, lỗi parse/chống trùng không ai thấy để báo lại.
**Phạm vi.** Parser BIDV (tab "Biến động"), parser Techcombank ("Biến động số dư", tab "Tài khoản"), khoá chống trùng riêng cho Techcombank, suy ra ngày cho giao dịch Techcombank không có ngày trong ảnh, hỏi người dùng chọn ngày khi không suy ra được.
**Ngoài phạm vi.** Ngân hàng khác; tự nhận diện ngân hàng từ ảnh (ngân hàng do tài khoản đã chọn quyết định); đổi model OCR; sửa giao dịch VCB đã có.

## 2. Thuật ngữ
| Thuật ngữ | Định nghĩa |
|---|---|
| Thẻ BIDV | Một giao dịch BIDV: dòng giờ đầu thẻ `HH:MM:SS`, "Thời gian giao dịch: HH:MM dd/mm/yyyy", "Tài khoản thanh toán", "Số tiền GD: ±… VND", "Số dư cuối", "Nội dung giao dịch", "Mã giao dịch". |
| Mục Techcombank | Một giao dịch TCB: "Tài khoản <số>" + "Sao chép", "Số tiền GD: ± …", "Số dư: …", nội dung, giờ `HH:MM` ở cuối dòng nội dung cuối. Không có mã giao dịch. |
| Tiêu đề nhóm ngày | Dòng ngày giữa các thẻ/mục: BIDV `dd/mm/yyyy`; TCB "Thứ …, dd Thg mm, yyyy". |
| Nhóm chưa có ngày | Các mục TCB nằm trên tiêu đề nhóm ngày đầu tiên của một ảnh (có thể là cả ảnh). Cả nhóm thuộc **một** ngày. |
| X (giao dịch kế sau) | Giao dịch đã có trong DB, cùng tài khoản, ngay sau (mới hơn) mục mới nhất của nhóm chưa có ngày. |
| Dòng từ ảnh / nhập tay | Như `CLAUDE.md`: dòng từ ảnh có `dedupeKey`; nhập tay không có, luôn `categoryManual`. |

## 3. Luồng nghiệp vụ
**3.1 Chính (BIDV hoặc TCB, ảnh có đủ ngày).** 1) Trang chủ → **🏦 Nhập từ ảnh**. 2) Chọn tài khoản ở "Ảnh của tài khoản nào? (bắt buộc)" (danh sách gồm tài khoản không ẩn có `bankId` thuộc `PARSERS`). 3) **Chọn ảnh chụp màn hình** (nhiều ảnh). 4) Mỗi ảnh: bỏ qua nếu hash đã nhập; OCR; parser theo `bankId` của tài khoản; `importParsed` (kiểm tra số TK, chống trùng, nối dòng nhập tay, gợi ý danh mục, ghép chuyển nội bộ). 5) Hiện kết quả "mới / bổ sung / trùng (bỏ qua)".
**3.2 TCB có nhóm chưa có ngày.** 4a) Với nhóm chưa có ngày, app thử (a) khớp giao dịch đã có cùng tài khoản (số tiền, số dư, `HH:MM`), rồi (b) chuỗi số dư với X. 4b) Suy ra được → gán ngày, nhập như 3.1. 4c) Không suy ra được và đang nhập nhiều ảnh → để lại, thử lại sau khi các ảnh khác đã nhập. 4d) Vẫn không suy ra được → hỏi người dùng chọn ngày cho nhóm (có gợi ý) **trước khi lưu** nhóm đó.
**3.3 Thay thế.** A1) Ảnh không ra giao dịch nào → "Không tìm thấy giao dịch <BIDV/Techcombank> nào trong ảnh…". A2) Ảnh nhiều số TK / số không khớp / số thuộc tài khoản khác → từ chối cả ảnh, không lưu gì. A3) Ảnh của ngân hàng khác với tài khoản đã chọn → parser không nhận ra (A1). A4) Người dùng huỷ chọn ngày → xem Câu hỏi mở Q3.

## 4. Quy tắc nghiệp vụ
| Mã | Quy tắc | Nguồn |
|---|---|---|
| BR-DABT-01 | `canReadScreenshots('bidv')` và `canReadScreenshots('techcombank')` là `true`; parser chạy được quyết định **chỉ** bởi `bankId` của tài khoản đã chọn. | Yêu cầu; `banks.ts:73-87` |
| BR-DABT-02 | Các quy tắc từ chối hiện có (tài khoản không đọc được ảnh, nhiều số TK trong ảnh, số không khớp, số thuộc tài khoản khác) áp dụng y nguyên cho BIDV/TCB; bị từ chối thì không lưu gì của ảnh đó. | CLAUDE.md; `importer.ts:324-342` |
| BR-DABT-03 | BIDV: ngày + giờ phút lấy từ "Thời gian giao dịch" của chính thẻ; giây lấy từ dòng giờ `HH:MM:SS` đầu **cùng** thẻ nếu thấy, không thì giây = `00`. | Yêu cầu |
| BR-DABT-04 | BIDV: chuỗi OCR dính `16:4126/06/2026` được đọc là `16:41` ngày `26/06/2026`. | Yêu cầu |
| BR-DABT-05 | BIDV: số tiền có dấu theo "Số tiền GD" (`-` = tiền ra, `+` = tiền vào), số dư = "Số dư cuối", `ref` = "Mã giao dịch", `memo` = "Nội dung giao dịch" nối mọi dòng bị xuống dòng. | Yêu cầu |
| BR-DABT-06 | BIDV: thẻ không đọc được số tiền hoặc ngày/giờ hợp lệ (tháng 1–12, ngày 1–31, giờ ≤ 23, phút/giây ≤ 59) bị bỏ, như VCB. | `vcbParser.ts:186-187` |
| BR-DABT-07 | TCB: số tiền đọc cả khi có khoảng trắng sau dấu (`- 5,000` = −5 000), số dư = "Số dư", giờ = `HH:MM` cuối dòng nội dung cuối, giây = `00`; chữ "Sao chép" không vào `memo`/số TK. | Yêu cầu |
| BR-DABT-08 | TCB: mục dưới tiêu đề "Thứ …, dd Thg mm, yyyy" lấy ngày đó (tới tiêu đề kế tiếp). | Yêu cầu |
| BR-DABT-09 | TCB: mọi mục trên tiêu đề nhóm ngày đầu tiên của một ảnh thuộc **một** nhóm chưa có ngày, và nhận chung một ngày. | Quyết định người dùng |
| BR-DABT-10 | Suy ngày (a): mục trong nhóm khớp đúng một giao dịch đã có cùng tài khoản về số tiền, số dư và `HH:MM` → cả nhóm lấy ngày của giao dịch đó. | Quyết định người dùng |
| BR-DABT-11 | Suy ngày (b): có X với `X.balance − X.amount` = số dư mục mới nhất của nhóm và `HH:MM` của mục đó ≤ `HH:MM` của X → cả nhóm lấy ngày của X. | Quyết định người dùng |
| BR-DABT-12 | Nhập nhiều ảnh: nhóm chưa suy ra được ngày được thử lại (a)/(b) sau khi mọi ảnh khác trong lần chọn đã nhập. | Quyết định người dùng |
| BR-DABT-13 | Nhóm vẫn chưa có ngày → app hỏi người dùng chọn một ngày (có gợi ý) cho cả nhóm; không mục nào của nhóm được lưu trước khi có ngày. | Quyết định người dùng |
| BR-DABT-14 | `dedupeKey` TCB gồm tài khoản + thời điểm (phút) + số tiền + **số dư**: hai mục cùng số tiền, cùng phút, khác số dư là hai giao dịch. | Quyết định người dùng |
| BR-DABT-15 | `dedupeKey` của dòng VCB đã lưu không đổi định dạng (`account|datetime|amount`); dữ liệu cũ vẫn chống trùng đúng. | `vcbParser.ts:203-205`; CLAUDE.md |
| BR-DABT-16 | Nối dòng nhập tay (cùng tài khoản, cùng số tiền, chênh ≤ 24 giờ), bổ sung nội dung bị cắt, ghép chuyển nội bộ (≤ 10 phút) áp dụng cho dòng BIDV/TCB như VCB. | CLAUDE.md; `importer.ts:404-421,455-499` |
| BR-DABT-17 | Thông báo khi chưa có tài khoản đọc được ảnh và hướng dẫn chụp ở `ImportSheet` không còn nói "chỉ Vietcombank"; hướng dẫn theo ngân hàng của tài khoản đã chọn. | `ImportSheet.tsx:100,122` (hiện chỉ nói VCB) |
| BR-DABT-18 | Trước khi phát hành, mọi con số (số tiền, số dư, giờ, ngày) đọc bằng model `eng` từ ảnh mẫu thật BIDV/TCB được so khớp từng con số; fixture test ẩn danh giữ chuỗi số dư khớp. | CLAUDE.md |

## 5. Quy tắc dữ liệu
- Mỗi dòng mới: `source='bank'`, `accountId` = tài khoản đã chọn, `amount` ≠ 0 có dấu, `datetime` đầy đủ `YYYY-MM-DDTHH:MM:SS` (TCB/BIDV thiếu giây → `:00`), `account` = số TK trong ảnh, `balance` (hoặc `null` nếu không đọc được), `dedupeKey` bắt buộc. BIDV có `ref`; TCB `ref` rỗng.
- Số dư tài khoản ở Trang chủ = số dư của dòng mới nhất (`stats.ts:39-41,111-121`): ngày suy/chọn sai có thể làm số dư cũ thành "mới nhất".
- Tổng thu chi, ngân sách tính theo tháng của `datetime`: ngày sai chuyển chi tiêu sang tháng khác.
- Không cần bảng/trường mới nếu nhóm chờ chọn ngày chỉ nằm trong bộ nhớ; nếu lưu vào DB (bảng/trường mới) thì phải có `version(6)` + test nâng cấp + thêm vào `TABLES` sao lưu (xem Q3).
- Hash ảnh (`images`) hiện được ghi sau khi `importParsed` thành công (`ImportSheet.tsx:62`); ảnh đã ghi hash bị bỏ qua lần sau (`ImportSheet.tsx:46-47`).

## 6. Tiêu chí chấp nhận
| Mã | Given / When / Then | BR |
|---|---|---|
| AC-DABT-01 | Given có tài khoản BIDV và tài khoản TCB không ẩn, When mở Nhập từ ảnh, Then cả hai có trong danh sách chọn và thông báo không nói "chỉ Vietcombank". | 01, 17 |
| AC-DABT-02 | Given tài khoản BIDV `•••9012`, When nhập ảnh có thẻ "Số tiền GD: -20,478,000 VND", "Thời gian giao dịch: 15:42 01/07/2026", đầu thẻ `15:42:55`, Then lưu `amount = -20478000`, `datetime = 2026-07-01T15:42:55`, đúng `balance`, `ref`, `memo` nối đủ dòng. | 03, 05 |
| AC-DABT-03 | Given OCR trả `16:4126/06/2026`, When parse BIDV, Then `datetime` bắt đầu `2026-06-26T16:41`. | 04 |
| AC-DABT-04 | Given thẻ BIDV nằm đầu ảnh bị cắt mất dòng giờ có giây, When đã nhập trước đó cùng thẻ có giây, Then không tạo dòng thứ hai. | 03 |
| AC-DABT-05 | Given ảnh TCB có tiêu đề "Thứ Bảy, 12 Thg 12, 2026" và mục "- 5,000" giờ `09:15`, When nhập, Then lưu `amount = -5000`, `datetime = 2026-12-12T09:15:00`, `memo` không chứa "Sao chép". | 07, 08 |
| AC-DABT-06 | Given hai mục TCB cùng `09:15`, cùng −50 000, số dư khác nhau, When nhập, Then lưu 2 dòng; nhập một ảnh khác chụp lại hai mục đó Then 0 mới, 2 trùng. | 14 |
| AC-DABT-07 | Given DB có dòng TCB ngày `2026-12-12` khớp số tiền, số dư, `HH:MM` với một mục trong nhóm chưa có ngày, When nhập ảnh, Then cả nhóm mang ngày `2026-12-12` và mục khớp được tính trùng. | 09, 10 |
| AC-DABT-08 | Given DB có X ngày `2026-12-13 10:00`, `X.balance − X.amount` = số dư mục mới nhất của nhóm, mục đó lúc `08:30`, When nhập, Then cả nhóm mang ngày `2026-12-13`, không hỏi ngày. | 11 |
| AC-DABT-09 | Given chọn 2 ảnh, ảnh 1 chỉ có nhóm chưa có ngày, ảnh 2 chứa X của nhóm đó, When nhập, Then ảnh 1 được gán ngày của X mà không hỏi người dùng. | 12 |
| AC-DABT-10 | Given nhóm không suy ra được ngày, When hết các ảnh, Then app hỏi một ngày (có gợi ý) cho nhóm và chưa có mục nào của nhóm trong DB trước khi xác nhận. | 13 |
| AC-DABT-11 | Given tài khoản TCB đã lưu số `01234567890123`, When nhập ảnh có số `98765432109876`, Then báo lỗi, không lưu gì. | 02 |
| AC-DABT-12 | Given DB đã có dòng VCB từ phiên bản trước, When cập nhật app và nhập lại ảnh VCB cũ, Then 0 dòng mới. | 15 |
| AC-DABT-13 | Given dòng nhập tay −200 000 ở tài khoản BIDV hôm qua, When nhập ảnh BIDV có −200 000 hôm nay, Then dòng nhập tay được nối (giữ danh mục), không thêm dòng. | 16 |

## 7. Trường hợp biên & rủi ro
- **Ngày suy (b) sai → đếm hai lần.** Điều kiện "giờ mục ≤ giờ X" không loại trừ mục ở ngày **trước** X (ví dụ mục 09:00 ngày D, X 10:00 ngày D+1, giữa hai ngày không có giao dịch). Ngày sai → `dedupeKey` sai; lần sau nhập ảnh có tiêu đề ngày đúng sẽ không khớp (khớp gần đúng cũng đòi cùng ngày, `vcbParser.ts:208-211`) → dòng thứ hai, chi tiêu bị nhân đôi. Tương tự nếu người dùng chọn ngày sai. Xem Q1.
- **Ràng buộc từ chính ảnh:** nhóm chưa có ngày nằm trên tiêu đề đầu tiên nên ngày của nó phải **sau** ngày của tiêu đề đó; app hiện không dùng điều này để kiểm tra (Q2).
- **Mất giao dịch nhóm chờ ngày.** Nếu hash ảnh được ghi khi nhóm chưa lưu, hoặc iOS tắt app màn hình chính khi đang chờ chọn ngày, ảnh đó bị "Bỏ qua" lần sau → chi tiêu thật biến mất (Q3).
- **Khớp gần đúng không có mã giao dịch (TCB).** `sameTxFuzzy` gộp hai dòng cùng ngày, cùng số tiền, cùng số dư, giờ lệch ≤ 2 ký tự; VCB/BIDV có `ref` để chặn, TCB không. Trả 50k 10:05 / hoàn 50k / trả 50k 10:15 có thể bị gộp → giấu một khoản chi (Q4).
- **BIDV giờ đầu thẻ khác phút giao dịch** (thông báo lúc `15:43:02`, giao dịch `15:42`): lấy giây từ đầu thẻ có thể tạo thời điểm sai; giây của đầu thẻ phải không bao giờ gán cho thẻ trước (Q5).
- **TCB không đọc được số dư hoặc giờ** (mục cuối ảnh bị cắt trước dòng giờ, số dư mờ): khoá có `balance = null` khác khoá lần sau có số dư → đếm hai lần (Q6).
- **Parser nhận nhầm ngân hàng:** BIDV và TCB cùng nhãn "Số tiền GD". Chọn nhầm tài khoản TCB rồi đưa ảnh BIDV: nếu parser TCB vẫn ra giao dịch và tài khoản chưa có số → app **học sai số TK** và lưu vào sai tài khoản (Q7).
- **OCR:** dấu `-` đọc thành `~`/`—` hoặc mất → đổi chiều thu/chi; chuỗi số dư (`bankGaps`) phải gắn cờ "cần kiểm tra". Tiêu đề "Thứ Bảy" có dấu đọc lệch với model `eng`: neo vào `Thg` và năm. Model `eng` mới chỉ được kiểm chứng trên font VCB (BR-DABT-18).
- **Ảnh chồng nhau, cùng phút:** `sortChain` sắp lại tối đa 5 dòng cùng thời điểm theo chuỗi số dư; TCB nhiều mục cùng phút > 5 thì không sắp lại được.
- **iPhone:** Safari và app màn hình chính có kho dữ liệu riêng; hộp chọn ngày phải dùng được ở 390×844 khi màn nhập đang "busy".
- **Sao lưu/nâng cấp:** không đổi schema thì file sao lưu cũ khôi phục nguyên vẹn; nếu thêm cờ "ngày do suy/chọn" hoặc bảng chờ thì cần `version(6)` + bước chuyển đổi sao lưu.

## 8. Câu hỏi mở
- **Q1.** Ngày suy theo chuỗi số dư (b) hoặc do người dùng chọn có thể sai (mục ở ngày trước X). Có cần đánh dấu dòng "ngày suy ra/được chọn" để lần nhập sau (ảnh có tiêu đề ngày) **sửa ngày** thay vì thêm dòng mới không? Hay chấp nhận rủi ro đếm hai lần?
- **Q2.** Ngày gợi ý trong hộp chọn ngày là gì (hôm nay, ngày của tiêu đề đầu tiên + 1, ngày của X gần nhất…)? App có từ chối ngày ≤ ngày của tiêu đề nhóm đầu tiên trong cùng ảnh không?
- **Q3.** Người dùng huỷ/đóng hộp chọn ngày (hoặc iOS tắt app lúc đang chờ): các mục **có ngày** của cùng ảnh vẫn lưu hay chờ cả ảnh? Hash ảnh có được ghi không (ghi thì nhóm chờ không bao giờ nhập lại được)?
- **Q4.** Với TCB (không có mã giao dịch), có tắt khớp gần đúng theo giờ lệch (`sameTxFuzzy`) không, để hai khoản chi thật cùng số tiền, cùng số dư trong ngày không bị gộp?
- **Q5.** BIDV: khi giờ:phút ở đầu thẻ khác "Thời gian giao dịch", lấy giây hay bỏ (giây = `00`)? Khoá chống trùng BIDV có nên dùng "Mã giao dịch" (duy nhất) thay vì thời điểm?
- **Q6.** TCB: mục không đọc được số dư hoặc giờ thì bỏ qua (như VCB bỏ thẻ thiếu số tiền) hay vẫn lưu?
- **Q7.** Parser có nên chỉ nhận số TK đúng độ dài (BIDV 10, TCB 14 chữ số) để chặn ảnh nhầm ngân hàng? Có tài khoản BIDV/TCB nào của bạn bè dài khác không?
- **Q8.** TCB có tiêu đề nhóm dạng "Hôm nay"/"Hôm qua" không? Nếu có, ảnh mẫu hiện tại không thể hiện, cần ảnh thêm.

## 9. Quyết định (2026-12-16, người dùng chọn "theo đề xuất") và bổ sung sau review

| Câu | Quyết định |
|---|---|
| Q1 | Dòng có ngày suy ra (chuỗi số dư) hoặc do người dùng chọn được đánh dấu `dateGuessed`. Ảnh sau có ngày thật của **cùng** giao dịch (cùng tài khoản, số tiền, số dư, giờ:phút, ngày lệch ≤ 7 ngày, gần nhất) thì **sửa ngày** dòng đó, không thêm dòng. Khớp đúng khoá bằng ảnh có ngày thì bỏ dấu. Người dùng tự sửa ngày thì bỏ dấu. |
| Q2 | Gợi ý = hôm nay; chỉ cho chọn từ `notBefore` (ngày tiêu đề bên dưới + 1) đến hôm nay. |
| Q3 | Bỏ qua / đóng hộp chọn ngày: các dòng có ngày của ảnh vẫn lưu, **không** ghi hash ảnh (nhập lại ảnh để chọn ngày). Cùng một ảnh hai lần trong một lần chọn: chỉ xử lý một lần. |
| Q4 | Không ghép gần đúng (lệch giờ do OCR) cho ngân hàng chỉ có giờ:phút (Techcombank). |
| Q5 | BIDV: giây lấy từ đầu thẻ khi giờ:phút khớp, không thì giây = 00 (độ chính xác phút). Không dùng mã giao dịch làm khoá. Cùng một giao dịch đọc lần có giây, lần không giây = một dòng (khớp theo phút, cùng số tiền, số dư). |
| Q6 | TCB: thiếu giờ → bỏ; thiếu số dư → vẫn lưu, ảnh sau có số dư thì bổ sung vào cùng dòng. |
| Q7 | Không ràng buộc độ dài số tài khoản; mỗi bộ đọc bỏ qua ảnh của ngân hàng kia. |
| Q8 | Hỗ trợ tiêu đề "Hôm nay"/"Hôm qua" nhưng ngày đó tính theo lúc nhập nên đánh dấu `dateGuessed`; chưa có ảnh mẫu thật. Chỉ coi là tiêu đề khi không nằm giữa nội dung một giao dịch chưa có giờ. |

Bổ sung từ review code: suy ngày theo chuỗi số dư chỉ dùng khi có **đúng một** mốc hợp lệ (ngày trong khoảng cho phép, mốc chưa có giao dịch nối ngay trước); nhiều mốc → hỏi người dùng, không thu hẹp khoảng ngày. TCB: giờ của giao dịch là giờ **cuối cùng** trong nội dung (nội dung xuống dòng có thể chứa giờ khác); giờ đứng riêng một dòng vẫn đọc được.
