# Phân tích nghiệp vụ: Tổng quan, báo cáo, ngân sách, so sánh tháng (`bao-cao-ngan-sach`)

Nguồn: `CLAUDE.md`; code hiện tại `src/core/stats.ts`, `src/screens/Home.tsx`, `Reports.tsx`, `Settings.tsx` (ngân sách), `src/ui/components.tsx` (`MonthPicker`, `ProgressBar`), `src/ui/format.ts`, `src/core/text.ts` (`formatVnd`, `nowLocalIso`); test có sẵn `tests/monthCompare.test.ts`, `tests/format.test.ts`, `tests/importer.test.ts:81-95`. Tính năng **đã có code**: tài liệu mô tả hành vi thực tế và chỗ nghi sai.

## 1. Tổng quan
**Mục tiêu.** Cho người dùng biết tháng này thu/chi bao nhiêu, chi vào đâu, có vượt ngân sách không, và thay đổi so với tháng trước, **không** bị thổi phồng bởi tiền chỉ di chuyển (rút/nộp tiền mặt, chuyển giữa tài khoản, thu chi hộ, vay nợ).
**Người dùng.** Chủ dự án và bạn bè; mỗi người xem số liệu từ dữ liệu trên máy mình.
**Phạm vi.** Thẻ Thu/Chi/Còn lại và "Gần đây" (Tổng quan); thẻ Ngân sách (Tổng quan) và cài hạn mức (Cài đặt); màn Báo cáo (biểu đồ 6 tháng, bảng, theo danh mục, so sánh tháng trước, "tháng này chưa có", chi theo ngày, lọc theo tài khoản); `MonthPicker`; định dạng/đọc số tiền; cờ "lệch số dư" (`bankGaps`).
**Ngoài phạm vi.** Số dư tài khoản, Sổ nợ; phân loại/luật; nhập ảnh, chống trùng; sao lưu (chỉ ghi ảnh hưởng tới bảng `budgets`).

## 2. Thuật ngữ
- **Tháng**: chuỗi `YYYY-MM`; giao dịch thuộc tháng khi `datetime` (giờ địa phương, không múi giờ, dạng `2026-12-15T12:53:41`) bắt đầu bằng chuỗi đó. Không có quy đổi múi giờ.
- **Danh mục kind `transfer`**: `rut-tien-mat`, `nop-tien-mat`, `thu-chi-ho`, `vay-no`, `chuyen-noi-bo`; không phải thu/chi cá nhân.
- **Thu / Chi**: tổng `amount > 0` / tổng `|amount|` với `amount < 0` (bằng 0 tính vào Thu), sau khi bỏ dòng kind `transfer`. **Còn lại** = Thu − Chi của tháng (không phải số dư).
- **Chưa phân loại**: `categoryId = null`, gom dưới khoá `_none`; vẫn tính vào Thu/Chi.
- **Tháng đang chạy**: tháng chứa ngày hôm nay của máy. **Cùng kỳ**: ngày 1 → min(hôm nay, số ngày tháng trước) của tháng trước.
- **Ngân sách**: hạn mức chi mỗi tháng, `id = 'total'` (Tổng chi) hoặc id danh mục kind `expense`; áp dụng như nhau cho mọi tháng.

## 3. Luồng nghiệp vụ
**A – Xem Tổng quan.** 1) Mở app → tháng mặc định = tháng hiện tại của máy (`App.tsx:23`, chỉ tính một lần khi mở). 2) Thẻ Thu/Chi/Còn lại cho tháng đang chọn, mọi tài khoản. 3) Thẻ "Ngân sách MM/YYYY" nếu có ít nhất 1 hạn mức > 0: dòng "Tổng chi" luôn đầu, sau đó danh mục theo tỉ lệ đã dùng giảm dần; mỗi dòng "đã chi / hạn mức" + thanh tiến độ, đủ hoặc vượt thì "Vượt X ₫". 4) "Gần đây": 6 giao dịch mới nhất theo `datetime`, **không** theo tháng đang chọn.
**B – Đổi tháng.** Nút "‹"/"›" lùi/tiến 1 tháng (qua năm đúng); chạm nhãn "Tháng M/YYYY" mở ô chọn tháng/năm (`<input type="month">`); giá trị rỗng/không hợp lệ (iOS "Xoá") bị bỏ qua, giữ tháng cũ. Tháng dùng chung giữa Tổng quan và Báo cáo.
**C – Báo cáo.** 1) Chip "Tất cả tài khoản" hoặc một tài khoản. 2) Biểu đồ Thu/Chi 6 tháng kết thúc ở tháng đang chọn; nút "Bảng" ↔ "Biểu đồ" (bảng có cột Chênh lệch); chạm cột → tooltip Thu/Chi/Còn. 3) "Chi/Thu theo danh mục · tổng" (nút Chi | Thu): mỗi danh mục số tiền, % trên tổng, dòng so sánh (`changeText`); nhãn "So với cùng kỳ 1–D/M" (tháng đang chạy) hoặc "So với tháng M/YYYY". 4) Danh mục có ở kỳ so sánh mà tháng này không có: "Có chi … tháng này chưa có: 🍜 Ăn uống (50k), …". 5) "Chi theo ngày": cột mỗi ngày, trung bình trên số ngày có chi, ngày cao nhất.
**D – Cài ngân sách.** Cài đặt → "🎯 Ngân sách hằng tháng" → ô "Tổng chi" và một ô cho mỗi danh mục `expense` chưa ẩn (hoặc ẩn nhưng đã có hạn mức). Gõ rồi rời ô (blur) → lưu; để trống, 0 hoặc không đọc được → **xoá** hạn mức.

## 4. Quy tắc nghiệp vụ
| Mã | Quy tắc | Nguồn |
|---|---|---|
| BR-RPT-01 | Thu, Chi, Còn lại, biểu đồ 6 tháng, theo danh mục, chi theo ngày, ngân sách và so sánh tháng đều bỏ mọi giao dịch có danh mục kind `transfer` (kể cả danh mục đã ẩn/đổi tên). | CLAUDE.md, `stats.ts:5-24`, `Reports.tsx:41` |
| BR-RPT-02 | Giao dịch chưa phân loại hoặc danh mục `expense`/`income` tính theo **dấu** `amount`, không theo kind: tiền vào trong "Mua sắm" là Thu, không trừ vào Chi. | `stats.ts:20-21,30` |
| BR-RPT-03 | Gán giao dịch vào tháng chỉ bằng 7 ký tự đầu `datetime`; `2026-11-30T23:59:59` thuộc 11/2026, `2026-12-01T00:00:00` thuộc 12/2026, không đổi theo múi giờ máy. | `Home.tsx:32`, `Reports.tsx:22` |
| BR-RPT-04 | Thu/Chi/Còn lại và Ngân sách ở Tổng quan tính trên giao dịch của **mọi** tài khoản, kể cả tài khoản ẩn. | `Home.tsx:32-38` |
| BR-RPT-05 | "Gần đây" hiện đúng 6 giao dịch có `datetime` lớn nhất, mọi tháng, mọi tài khoản, kể cả kind `transfer`. | `Home.tsx:39`, `hooks.ts:12` |
| BR-RPT-06 | Ngân sách: `ratio = đã chi / hạn mức`; thanh `ok` khi < 80%, `near` khi 80% ≤ ratio < 100%, `over` khi ≥ 100%; thanh tối đa 100% chiều rộng. | `components.tsx:57-63` |
| BR-RPT-07 | "Tổng chi" so với Chi của BR-RPT-01 (gồm cả chưa phân loại); hạn mức danh mục chỉ so với chi của đúng danh mục đó trong tháng đang chọn. | `stats.ts:120-130` |
| BR-RPT-08 | Ở Tổng quan, khi ratio ≥ 1 số "đã chi / hạn mức" chuyển đỏ và hiện "Vượt <đã chi − hạn mức> ₫" (ratio = 1 hiện "Vượt 0 ₫", xem Q3). | `Home.tsx:128-133` |
| BR-RPT-09 | Hạn mức lưu khi `parseMoney(ô) > 0`; ô trống, `0`, số âm hoặc chuỗi không đọc được thì **xoá** hạn mức đang có. | `Settings.tsx:31-35` |
| BR-RPT-10 | So sánh tháng đã qua: cả tháng với cả tháng trước. Tháng đang chạy (hôm nay ngày D): với ngày 1..min(D, số ngày tháng trước) của tháng trước. Tháng tương lai: không so sánh, không có danh sách "chưa có". Tháng 1 so với tháng 12 năm trước. | `stats.ts:50-76`, `monthCompare.test.ts` |
| BR-RPT-11 | `pct = round((này − trước)/trước × 100)`; tháng trước = 0 → "mới"; chênh 0 → "không đổi"; |pct| < 1 nhưng chênh ≠ 0 → "<1%"; tăng "▲", giảm "▼", số chênh dạng `compact`. | `stats.ts:71`, `format.ts:58-63` |
| BR-RPT-12 | Lọc tài khoản ở Báo cáo áp dụng cho cả biểu đồ, theo danh mục, so sánh và chi theo ngày (lọc theo `accountId`). | `Reports.tsx:21-33` |
| BR-RPT-13 | `formatVnd` làm tròn tới đồng, dấu chấm phân cách nghìn (`vi-VN`), hậu tố " ₫"; có dấu: "+" thu, "−" (U+2212) chi. | `text.ts` |
| BR-RPT-14 | `compact`: < 1.000 giữ nguyên; < 1 triệu → "<round(n/1000)>k"; 1–<10 triệu → 1 chữ số thập phân + "tr" (bỏ ".0"); ≥ 10 triệu → số nguyên + "tr". | `format.ts:51-55` |
| BR-RPT-15 | `parseMoney`: hậu tố `k/n/ng/nghin` ×1.000, `tr/trieu/m` ×1.000.000 (dấu phẩy là thập phân: "1,5tr" = 1.500.000); không hậu tố thì bỏ mọi "." và "," ("45.000" = "45,000" = 45.000; "1,5" = 15); ký tự khác (vd "đ", "1tr5") → không hợp lệ. | `format.ts:37-48` |
| BR-RPT-16 | `MonthPicker` chỉ nhận `YYYY-MM` với năm ≥ 1, tháng 01–12; không giới hạn tháng tương lai/quá khứ. | `format.ts:30-34`, `components.tsx:4-23` |
| BR-RPT-17 | Cờ "lệch số dư": trong mỗi tài khoản (theo trường `account`), dòng ngân hàng có số dư mà số dư dòng liền trước + `amount` ≠ số dư của nó; cặp có một dòng thiếu số dư thì không xét. | `stats.ts:97-111`, `vcbParser.ts:202-213` |

## 5. Quy tắc dữ liệu
- Báo cáo/ngân sách **chỉ đọc**, không ghi giao dịch; không có trường mới. Bảng `budgets` `{ id, limit }`: `id` ∈ {`total`, id danh mục `expense`}, `limit` > 0 (số nguyên VND sau `parseMoney`). Có trong `TABLES` sao lưu (`backup.ts:29`): khôi phục thay hạn mức. Xoá danh mục tự tạo → xoá hạn mức của nó (`categoryEdit.ts:53`).
- Tổng Thu/Chi phụ thuộc `categoryId` → đổi danh mục một dòng sang/khỏi kind `transfer` đổi số liệu mọi tháng của dòng đó; kind không đổi được nên tháng cũ ổn định.
- Không có bước nâng cấp DB riêng cho nhóm này; `month` không lưu (mở lại app về tháng hiện tại).

## 6. Tiêu chí chấp nhận
- **AC-RPT-01** (BR-01) Given tháng 12/2026 có chi 30.000 `an-uong`, rút ATM −500.000 `rut-tien-mat`, 2 dòng `chuyen-noi-bo` ±1.000.000, thu hộ +200.000 `thu-chi-ho`, lương +10.000.000; When mở Tổng quan và Báo cáo; Then Thu = 10.000.000 ₫, Chi = 30.000 ₫, Còn lại = 9.970.000 ₫, không danh mục transfer nào trong "theo danh mục", "Chi theo ngày" hay biểu đồ.
- **AC-RPT-02** (BR-03) Given dòng chi lúc `2026-11-30T23:59:59` và `2026-12-01T00:00:00`; When xem tháng 11 và 12; Then mỗi tháng có đúng 1 dòng, kết quả giống nhau với máy đặt múi giờ UTC+7 và UTC−5.
- **AC-RPT-03** (BR-02) Given "Mua sắm" −500.000 và một dòng +200.000 người dùng đặt "Mua sắm"; When Báo cáo bên Chi; Then Mua sắm = 500.000 ₫ và Thu tháng gồm 200.000 ₫ (hành vi hiện tại, chờ Q1).
- **AC-RPT-04** (BR-06, 07, 08) Given hạn mức Ăn uống 1.000.000; When đã chi 799.999 / 800.000 / 1.000.000 / 1.250.000; Then thanh lần lượt `ok` / `near` / `over` / `over` (rộng 100%), dòng cuối hiện "Vượt 250.000 ₫".
- **AC-RPT-05** (BR-07) Given hạn mức Tổng chi 1.000.000, tháng có chi chưa phân loại 300.000 và rút ATM 2.000.000; Then Tổng chi đã dùng = 300.000 ₫.
- **AC-RPT-06** (BR-09) Given hạn mức Ăn uống 2.000.000; When sửa ô thành "1,5tr" / "2tr5" / "" rồi rời ô; Then lần lượt lưu 1.500.000 / hạn mức bị xoá / hạn mức bị xoá.
- **AC-RPT-07** (BR-10) Given hôm nay 17/12/2026, chi Ăn uống 100.000 ngày 10/11 và 200.000 ngày 25/11, 150.000 ngày 5/12; When Báo cáo tháng 12; Then nhãn "So với cùng kỳ 1–17/11", Ăn uống "▲ 50k (+50%)"; tháng 11 thì nhãn "So với tháng 10/2026"; tháng 01/2027 thì không có dòng so sánh.
- **AC-RPT-08** (BR-10) Given hôm nay 31/03/2028 (năm nhuận); Then kỳ so sánh là 1–29/2, cả tháng 2.
- **AC-RPT-09** (BR-10, 11) Given tháng trước có Cà phê 60.000, tháng này không có; Then Cà phê không nằm trong danh sách mà ở dòng "tháng này chưa có: ☕ Cà phê (60k)"; danh mục mới tháng này hiện "mới".
- **AC-RPT-10** (BR-12) Given chọn chip một tài khoản; Then mọi số trên Báo cáo chỉ gồm giao dịch có `accountId` đó; chọn "Tất cả tài khoản" quay về tổng.
- **AC-RPT-11** (BR-13, 14, 15) `formatVnd(-1234567, true)` = "−1.234.567 ₫"; `compact(1_500_000)` = "1.5tr", `compact(25_000_000)` = "25tr", `compact(25_400)` = "25k"; `parseMoney("50k")` = 50.000, `parseMoney("1.5tr")` = 1.500.000, `parseMoney("500.000đ")` là NaN.
- **AC-RPT-12** (BR-16) Given đang xem 12/2026; When bấm "›" → 01/2027, chọn "2025-03" trong ô tháng → 3/2025, iOS bấm "Xoá" (giá trị rỗng) → vẫn 3/2025; Then Tổng quan và Báo cáo cùng tháng đó.
- **AC-RPT-13** (BR-05) Given 8 giao dịch, 1 có ngày tháng sau; When xem Tổng quan tháng bất kỳ; Then "Gần đây" có 6 dòng, dòng đầu là giao dịch tháng sau.
- **AC-RPT-14** (BR-17) Given 2 dòng ảnh cùng tài khoản: số dư 1.000.000, rồi −100.000 số dư 850.000; Then dòng sau gắn "lệch số dư" và thẻ "1 giao dịch cần kiểm tra" xuất hiện.

## 7. Trường hợp biên & rủi ro
- **Đếm hai lần chuyển tiền giữa tài khoản**: chỉ dòng `chuyen-noi-bo` bị loại; nếu chỉ một vế được nhập ảnh, hai vế lệch > 10 phút, hoặc người dùng nhập tay rồi chọn "Chuyển khoản"/"Nhận tiền" (kind `expense`/`income`), Chi và Thu cùng bị thổi phồng. Báo cáo không có cảnh báo nào.
- **Giấu chi tiêu thật**: dòng đặt nhầm `thu-chi-ho`/`vay-no` biến khỏi Chi và ngân sách mà không dấu hiệu gì trên Báo cáo.
- **Hoàn tiền** (BR-02): tăng Thu thay vì giảm Chi → ngân sách danh mục báo vượt dù chi ròng thấp hơn hạn mức.
- **Mất hạn mức âm thầm** (BR-09): gõ "500.000đ", "1tr5", lỡ chạm ô rồi xoá chữ → blur xoá hạn mức, không xác nhận, không hoàn tác. "1,5" không hậu tố thành 15 ₫ (ngân sách gần như luôn "Vượt").
- **App mở qua đêm cuối tháng (iPhone giữ PWA trong bộ nhớ)**: `month` không tự chuyển sang tháng mới (`App.tsx:23`), Tổng quan vẫn hiện tháng cũ tới khi đóng hẳn app; còn "hôm nay" của so sánh tính lại mỗi lần vẽ.
- **Giờ máy sai / đổi múi giờ**: "tháng đang chạy" và "cùng kỳ" theo đồng hồ máy; giao dịch theo giờ ngân hàng ghi → không lệch tháng, nhưng kỳ so sánh có thể lệch 1 ngày.
- **Dòng ngày tương lai** (nhập tay chọn ngày sau, ngày suy đoán sai): đứng đầu "Gần đây", tính vào tháng đang chạy nhưng kỳ so sánh tháng trước chỉ tới hôm nay → so sánh lệch.
- **Tài khoản ẩn**: số dư không hiện ở Tổng quan nhưng thu chi vẫn tính vào Thu/Chi/ngân sách (BR-04); chip tài khoản ẩn vẫn có ở Báo cáo.
- **Danh mục không tồn tại** (`categoryId` trỏ tới id đã mất, vd file sao lưu sửa tay): tính là thu/chi, hiện "❔ Chưa phân loại" thành dòng riêng, tách khỏi `_none`.
- **% theo danh mục** làm tròn riêng từng dòng → tổng có thể khác 100%. `compact(999_600)` = "1000k" thay vì "1tr".
- **Chữ cũ**: Cài đặt ghi "tính cả VCB và tiền mặt" — đúng hành vi là mọi tài khoản (sai với bạn bè không dùng VCB).
- **Khôi phục sao lưu**: thay toàn bộ `budgets`; file cũ không có bảng này thì hạn mức mất (thuộc nhóm sao lưu kiểm tra).

## 8. Câu hỏi mở / điểm chưa rõ
- **Q1.** Tiền vào đặt trong danh mục chi (vd hoàn tiền "Mua sắm" +200.000) hiện tính là Thu, không trừ vào Chi/ngân sách của danh mục đó. Giữ như vậy, hay trừ vào Chi của danh mục (chi ròng)?
- **Q2.** Gõ hạn mức không đọc được (vd "500.000đ", "1tr5") hiện **xoá** hạn mức đang có mà không báo. Giữ, hay giữ nguyên giá trị cũ và báo lỗi? Có cần đọc "1tr5" = 1.500.000 không?
- **Q3.** Chi đúng bằng hạn mức (100%) hiện tô đỏ và ghi "Vượt 0 ₫". Có coi 100% là "vượt" không, hay chỉ khi > hạn mức?
- **Q4.** Thu/Chi và ngân sách ở Tổng quan có nên bỏ giao dịch của tài khoản đã ẩn không (hiện đang tính), và chip tài khoản ẩn có nên ẩn ở Báo cáo không?
- **Q5.** Khi app mở liên tục qua ngày 1 tháng mới, Tổng quan có cần tự chuyển sang tháng mới không (hiện giữ tháng cũ tới khi mở lại app)?

### Quyết định của người dùng (17/12/2026: "Làm theo đề xuất")
- **Q1 → Chi ròng.** Tiền vào trong danh mục kind `expense` trừ vào Chi (tổng, theo danh mục, ngân sách, so sánh tháng) thay vì cộng vào Thu; tương tự tiền ra trong danh mục kind `income` trừ vào Thu. Dòng chưa phân loại tính theo dấu như cũ. Danh mục có tổng ròng ≤ 0 không hiện trong danh sách theo danh mục. Số liệu các tháng cũ có hoàn tiền sẽ đổi (chấp nhận).
- **Q2 → Hạn mức không đọc được thì giữ hạn mức cũ và báo lỗi.** Ô trống mới là xoá hạn mức. `parseMoney` đọc được "1tr5" = 1.500.000 (và "2tr3" = 2.300.000).
- **Q3 → Chỉ "vượt" khi chi > hạn mức.** Chi = hạn mức hiện "Đã dùng hết", không tô đỏ.
- **Q4 → Báo cáo không hiện nút lọc của tài khoản ẩn.** Thu/Chi ở Tổng quan vẫn tính giao dịch của tài khoản ẩn (giống quyết định Q4 nhóm tài khoản).
- **Q5 → Tự chuyển tháng.** Khi app quay lại từ nền (`visibilitychange`) mà đã sang tháng mới, và người dùng đang xem tháng cũ là "tháng hiện tại" lúc trước, thì chuyển sang tháng mới; nếu người dùng đang xem tháng khác thì giữ nguyên.
- **Bổ sung sau review (người dùng chọn "Cho chọn"):** tiền vào được chọn danh mục chi qua mục "Hoàn tiền của một khoản chi?" (sheet sửa giao dịch, nhập tay "Thu"); chỉ khi người dùng tự chọn, app không tự đoán và không học luật từ lựa chọn này. Chi âm (hoàn nhiều hơn chi) hiện "+…" ở Giao dịch, cột biểu đồ không âm; danh mục có giao dịch trong tháng nhưng ròng ≤ 0 không bị liệt kê là "tháng này chưa có".
