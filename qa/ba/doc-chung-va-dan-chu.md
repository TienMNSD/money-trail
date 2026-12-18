# Phân tích nghiệp vụ: Bộ đọc chung và ô dán chữ (`doc-chung-va-dan-chu`)

Nguồn: `CLAUDE.md`, quyết định người dùng (17/12/2026), code `src/core/banks.ts`, `importer.ts`, `dateResolve.ts`, `vcbParser.ts`, `accounts.ts`, `src/screens/ImportSheet.tsx`. Luồng VCB/BIDV/TCB hiện có: xem `qa/ba/doc-anh-bidv-techcombank.md`; tài liệu này chỉ phân tích phần mới.

## 1. Tổng quan
**Mục tiêu.** (1) Đọc ảnh chụp của **mọi** ngân hàng/ví không có bộ đọc riêng bằng một bộ đọc chung, kết quả bắt buộc qua **màn hình duyệt** trước khi lưu. (2) Ô **dán chữ** (SMS, thông báo) cho mọi tài khoản.
**Người dùng.** Chủ dự án và bạn bè; ngân hàng của bạn bè không có ảnh mẫu thật, nên bộ đọc chung chỉ dựa trên quy tắc chung và người dùng là chốt chặn cuối.
**Phạm vi.** Bộ đọc chung (chữ từ OCR hoặc chữ dán), màn hình duyệt (sửa số tiền, chiều vào/ra, ngày/giờ, nội dung, bỏ dòng), suy chiều tiền từ số dư, ô dán chữ.
**Ngoài phạm vi.** Đổi bộ đọc VCB/BIDV/TCB; tự nhận diện ngân hàng; đọc SMS tự động (web-app không đọc được hộp thư); gọi dịch vụ ngoài.

## 2. Thuật ngữ
| Thuật ngữ | Định nghĩa |
|---|---|
| Bộ đọc riêng | Parser trong `PARSERS` (`vcb`, `bidv`, `techcombank`); kết quả lưu ngay như hiện nay. |
| Bộ đọc chung | Parser theo quy tắc chung (số tiền có dấu, nhãn `GD`/`Số tiền`/`SD`/`Số dư`/`ND`/`Nội dung`/`TK`, ngày `dd/mm/yy`, `dd/mm/yyyy`, `dd-mm-yyyy`, `dd/mm`, giờ `HH:MM(:SS)`, nghìn `,` hoặc `.`, `VND`/`VNĐ`/`đ`). |
| Màn hình duyệt | Danh sách dòng đọc được, chưa lưu gì; chỉ nút **Lưu** mới ghi vào DB. |
| Dòng chưa rõ chiều | Dòng không có `+`/`−`/`(+)`/`(-)` hay từ chỉ chiều, và không suy được từ số dư. |
| Số TK che | Số TK có ký tự che, VD `012xxx789`. |
| Dòng từ ảnh / nhập tay | Như `CLAUDE.md` (có / không có `dedupeKey`). Dòng lưu từ bộ đọc chung là dòng từ ảnh (`source: 'bank'`). |

## 3. Luồng nghiệp vụ
**3.1 Ảnh, tài khoản không có bộ đọc riêng.** 1) Trang chủ → **🏦 Nhập từ ảnh**. 2) Chọn tài khoản (danh sách nay gồm cả tài khoản ngân hàng/ví không có bộ đọc riêng). 3) **Chọn ảnh chụp màn hình**. 4) OCR (`eng`) → bộ đọc chung. 5) Màn hình duyệt: dòng chưa rõ chiều hoặc chưa có ngày được tô sáng; người dùng sửa/bỏ dòng. 6) **Lưu** → `importParsed` vào đúng tài khoản đã chọn (kiểm tra số TK, chống trùng, nối dòng nhập tay, gợi ý danh mục, ghép chuyển nội bộ). 7) Hiện kết quả "mới / bổ sung / trùng"; ảnh được đánh dấu đã nhập.
**3.2 Dán chữ.** 1) Chọn tài khoản → ô **Dán chữ** → dán → **Đọc**. 2) Tài khoản có bộ đọc riêng và bộ đọc đó ra ≥ 1 giao dịch → xử lý như luồng hiện có (xem Q2). 3) Ngược lại → bộ đọc chung → màn hình duyệt như 3.1 bước 5–7 (không có hash ảnh).
**3.3 Thay thế.** A1) Không ra dòng nào → báo không tìm thấy giao dịch, không lưu gì. A2) Đóng màn hình duyệt / bỏ hết dòng → không lưu gì, ảnh **không** bị đánh dấu đã nhập. A3) Lưu bị từ chối (nhiều số TK, số không khớp, số thuộc tài khoản khác) → không lưu dòng nào, giữ màn hình duyệt (xem Q9). A4) Ảnh của tài khoản có bộ đọc riêng mà bộ đọc riêng ra 0 dòng → giữ như hiện nay (báo lỗi, không dùng bộ đọc chung).

## 4. Quy tắc nghiệp vụ
| Mã | Quy tắc | Nguồn |
|---|---|---|
| BR-DCDC-01 | Ảnh của tài khoản có `bankId` ∈ `PARSERS` dùng bộ đọc riêng và lưu ngay, không qua màn hình duyệt (hành vi hiện tại không đổi). | Quyết định người dùng; `ImportSheet.tsx:84-98` |
| BR-DCDC-02 | Ảnh của tài khoản ngân hàng/ví có `bankId` ∉ `PARSERS` (kể cả `other-bank`, `other-wallet`) dùng bộ đọc chung và **không** lưu dòng nào trước khi bấm **Lưu**. | Quyết định người dùng |
| BR-DCDC-03 | Dán chữ: bộ đọc riêng chạy trước nếu có; ra 0 dòng thì chuyển sang bộ đọc chung (có màn hình duyệt). | Quyết định người dùng |
| BR-DCDC-04 | Số tiền đọc được các dạng `+50,000`, `-5.000 VND`, `(+) 50,000`, `−50.000đ` (dấu trừ Unicode `−`), với `VND`/`VNĐ`/`đ`; `50,000` và `50.000` đều = 50 000. | Quyết định người dùng |
| BR-DCDC-05 | Ngày `dd/mm/yy` hiểu là `20yy` (`21/09/25` = 2025-09-21); `dd/mm/yyyy`, `dd-mm-yyyy` giữ nguyên; luôn ngày trước tháng. Ngày/tháng/giờ/phút ngoài khoảng hợp lệ (tháng 1–12, ngày 1–31, giờ ≤ 23, phút/giây ≤ 59) → dòng coi như chưa có ngày. | Quyết định người dùng; như `vcbParser` |
| BR-DCDC-06 | Dòng có giây → `precision` giây; dòng chỉ `HH:MM` → `precision: 'minute'`, khoá chống trùng kèm số dư, không ghép gần đúng theo giờ lệch. | CLAUDE.md; `vcbParser.ts:133-138`, `importer.ts:39` |
| BR-DCDC-07 | Dòng chưa rõ chiều để trống chiều, tô sáng; **Lưu** bị khoá tới khi mọi dòng còn lại có chiều Vào/Ra. | Quyết định người dùng |
| BR-DCDC-08 | Hai dòng liên tiếp theo thời gian đều có số dư, `|SD sau − SD trước|` = số tiền dòng sau → chiều dòng sau = dấu của `SD sau − SD trước`; không bằng thì không suy. | Quyết định người dùng |
| BR-DCDC-09 | Dòng không có ngày phải được người dùng nhập ngày trên màn hình duyệt trước khi **Lưu** (`importParsed` từ chối dòng `undated`). | `importer.ts:60` |
| BR-DCDC-10 | Lưu dùng giá trị **sau khi sửa** (số tiền, chiều, ngày giờ, nội dung) để tạo `dedupeKey`, chống trùng, nối dòng nhập tay; dòng bị bỏ không được lưu. | Quyết định người dùng; `importer.ts` |
| BR-DCDC-11 | Mọi dòng lưu vào đúng `accountId` đã chọn; các quy tắc từ chối số TK (≥ 4 chữ số, một số một tài khoản, không lẫn nhiều số) vẫn áp dụng; không bao giờ tự tạo tài khoản. | CLAUDE.md; `importer.ts:58-77` |
| BR-DCDC-12 | Dòng nhập tay cùng tài khoản, cùng số tiền (sau sửa), lệch ≤ 24 giờ được nối, giữ danh mục, không thêm dòng mới. | CLAUDE.md; `importer.ts:263` |
| BR-DCDC-13 | Ảnh chỉ được đánh dấu đã nhập (hash vào `images`) sau khi **Lưu** thành công mọi dòng không bị bỏ. | CLAUDE.md; `ImportSheet.tsx:97` |
| BR-DCDC-14 | Dòng do người dùng tự sửa ngày trên màn hình duyệt không mang `dateGuessed`; dòng ngày suy (chuỗi số dư) thì có. | CLAUDE.md |

## 5. Quy tắc dữ liệu
- Mỗi dòng lưu: `accountId` (bắt buộc), `amount` ≠ 0 có dấu (âm = ra), `datetime` đủ ngày, `memo` (có thể rỗng), `balance` hoặc `null`, `dedupeKey`, `source: 'bank'`. Danh mục gợi ý như hiện nay; không gán `categoryManual` khi chỉ sửa số tiền/ngày.
- Số dư/tổng thu chi/ngân sách: chiều sai = khoản thu thành chi (sai gấp đôi số tiền trong báo cáo); ghép chuyển nội bộ chỉ đúng khi chiều đúng.
- Không cần bảng mới; nếu thêm trường (VD đánh dấu "từ bộ đọc chung") phải theo quy tắc schema + sao lưu (Q8). File sao lưu cũ vẫn khôi phục được vì không đổi cấu trúc.

## 6. Tiêu chí chấp nhận
| Mã | Given / When / Then | BR |
|---|---|---|
| AC-DCDC-01 | Given tài khoản VCB; When nhập ảnh VCB; Then lưu ngay, không có màn hình duyệt. | 01 |
| AC-DCDC-02 | Given tài khoản Agribank; When nhập ảnh có 2 giao dịch rồi đóng màn hình duyệt; Then DB không đổi và nhập lại ảnh đó không bị "đã nhập trước đó". | 02, 13 |
| AC-DCDC-03 | Given chữ dán `TK 012xxx789 |GD: +50,000 VND 21/09/25 13:12 |SD: 1,234,567VND|ND: NGUYEN VAN A CHUYEN TIEN`; When Đọc; Then 1 dòng: +50 000, `2025-09-21T13:12`, số dư 1 234 567, nội dung `NGUYEN VAN A CHUYEN TIEN`, `precision: 'minute'`. | 04, 05, 06 |
| AC-DCDC-04 | Given chữ `Agribank: 13:45 17/12 TK 012xxx789: (+) 50,000 VND (NGUYEN VAN A chuyen tien) SD: 1,234,567 VND`; When Đọc; Then +50 000, 17/12 lúc 13:45, năm theo Q3. | 04, 05 |
| AC-DCDC-05 | Given dòng `-5.000 VND` và dòng `−50.000đ`; Then số tiền −5 000 và −50 000. | 04 |
| AC-DCDC-06 | Given dòng không dấu, không từ chỉ chiều, không suy được từ số dư; Then dòng tô sáng, chiều trống, **Lưu** bị khoá tới khi chọn Vào/Ra. | 07 |
| AC-DCDC-07 | Given 2 dòng liên tiếp, SD 1 000 000 rồi 950 000, dòng sau số tiền 50 000 không dấu; Then dòng sau tự là Ra (−50 000). Nếu dòng sau là 40 000 thì chiều để trống. | 08 |
| AC-DCDC-08 | Given tài khoản VCB; When dán chữ không phải dạng VCB nhưng có `+50,000 VND 21/09/25 13:12`; Then chuyển sang bộ đọc chung + màn hình duyệt. | 03 |
| AC-DCDC-09 | Given dòng đọc 730 000, người dùng sửa thành 750 000 rồi Lưu; Then dòng lưu −/+750 000 và `dedupeKey` chứa 750000. | 10 |
| AC-DCDC-10 | Given dòng nhập tay −50 000 hôm qua cùng tài khoản; When Lưu dòng −50 000 từ chữ dán hôm nay; Then dòng nhập tay được nối, danh mục giữ nguyên, tổng chi không tăng. | 12 |
| AC-DCDC-11 | Given cùng chữ dán đã Lưu; When dán và Lưu lại; Then 0 mới, tất cả "trùng". | 06, 10 |
| AC-DCDC-12 | Given chữ có 2 số TK khác nhau; When Lưu; Then từ chối, không lưu dòng nào. | 11 |
| AC-DCDC-13 | Given dòng không có ngày; Then Lưu bị khoá tới khi nhập ngày; ngày tự nhập không có `dateGuessed`. | 09, 14 |

## 7. Trường hợp biên & rủi ro
- **Số TK che (`012xxx789`)**: `accountNumberMatches` so chuỗi nguyên văn, `validNumber` đếm cả `x` → số che có thể bị lưu làm số TK (`importer.ts:77`) rồi chặn ảnh sau có số đầy đủ, hoặc từ chối ngay. Khoá `dedupeKey` chứa số TK: cùng giao dịch đọc lần che / lần đầy đủ → **đếm hai lần** (Q4).
- **Đếm hai lần giữa ảnh và chữ dán**: cùng giao dịch nhập từ ảnh (có giây) và SMS (chỉ phút) → nhờ `findSameMinute`; nhưng khác số TK trong khoá (che/không che, có/không có) thì không khớp. Cần test.
- **Hai giao dịch giống hệt cùng phút, không có số dư**: khoá phút `acct|dt|amt|` trùng nhau → dòng thứ hai bị coi là trùng, **giấu chi tiêu thật**.
- **Chiều sai**: suy từ số dư khi thứ tự dòng không chắc (cùng phút, chữ dán ngược thứ tự) → đảo chiều. Bộ đọc chung nhận nhầm số dư thành số tiền (nhãn `SD` bị OCR đọc sai) → số tiền triệu đồng.
- **OCR đọc sai chữ số** (`3`→`5`) không có chuỗi số dư để kiểm: chỉ màn hình duyệt phát hiện được.
- **SMS giả biến động số dư**: dán SMS lừa đảo → thu nhập giả, số dư ảo. Màn hình duyệt là chốt; cảnh báo khi số dư không nối được với số dư đã lưu là đề xuất (Q6).
- **Ngày không năm** quanh Tết dương lịch (dán `30/12` vào ngày 02/01) → sai năm, lệch báo cáo tháng/năm (Q3). `dd/mm` vs `mm/dd` của ví nước ngoài.
- **Ví tiền mặt / dán chữ cho `cash`**: `importParsed` chỉ nhận tài khoản `type: 'bank'` (`importer.ts:58`) (Q1).
- **iPhone**: dán chữ dài từ Tin nhắn vào ô nhiều dòng (giữ xuống dòng); bàn phím che nút Lưu; đóng sheet/app bị iOS giết khi đang duyệt → mất phần đã sửa (chấp nhận được vì chưa lưu gì). Offline: không thêm tài nguyên mới.
- **Sao lưu/khôi phục, nâng cấp**: không đổi schema thì không ảnh hưởng; dòng cũ không đổi.

## 8. Câu hỏi mở
1. Ô dán chữ cho ví **Tiền mặt** (`cash`) có không? Nếu có, dòng đó là dòng từ ảnh (có `dedupeKey`, ghép chuyển nội bộ) hay nhập tay?
2. Dán chữ vào tài khoản VCB/BIDV/TCB mà bộ đọc riêng đọc được: lưu ngay như ảnh, hay cũng qua màn hình duyệt?
3. Ngày không năm (`17/12`): lấy năm hiện tại, và nếu ra ngày tương lai thì lùi về năm trước? Dòng đó có đánh dấu `dateGuessed` không?
4. Số TK che (`012xxx789`): so khớp theo các chữ số thấy được (đầu/cuối)? Có được lưu làm số TK của tài khoản không? Khoá chống trùng có dùng số TK đọc được hay bỏ số TK (chỉ dùng `accountId`)?
5. "Từ chỉ chiều" gồm những từ nào (VD `Ghi có`/`Ghi nợ`, `Nhận`, `Chuyển`, `Thanh toán`)? Người dùng chưa liệt kê.
6. Có cảnh báo trên màn hình duyệt khi (a) số dư các dòng không khớp chuỗi (SD trước ± số tiền ≠ SD sau) hoặc (b) không nối được với số dư đã lưu (dấu hiệu SMS giả / OCR sai)? Cảnh báo có chặn Lưu không?
7. Màn hình duyệt có cho sửa **số dư** không (sai số dư làm sai khoá chống trùng phút và suy ngày)?
8. Có cần lưu dấu "từ bộ đọc chung / chữ dán" trên giao dịch (thêm trường = đổi schema + sao lưu)?
9. Lưu bị từ chối (số TK không khớp): giữ màn hình duyệt để người dùng đổi tài khoản, hay đóng?
10. Dòng có ngày nhưng không có giờ: cho lưu với giờ `00:00` hay bắt nhập giờ? Ngày trong tương lai có chặn không?
11. Số có phần thập phân (`50,000.00`, `50.000,00`) có cần đọc không?

## 9. Quyết định (2026-12-17, người dùng chọn "theo đề xuất")

| Câu | Quyết định |
|---|---|
| 1 | Không có ô dán chữ cho ví Tiền mặt. Ảnh/dán chữ chỉ cho tài khoản ngân hàng/ví (type `bank`). |
| 2 | Dán chữ vào tài khoản có bộ đọc riêng (VCB/BIDV/TCB) mà bộ đọc riêng đọc được: lưu ngay như ảnh (cùng luồng suy ngày). Không đọc được thì sang bộ đọc chung + màn hình xem lại. |
| 3 | Ngày không năm: lấy năm hiện tại; nếu ra ngày tương lai thì lùi một năm. Không đánh dấu `dateGuessed`. |
| 4 | Số TK che: so khớp theo các chữ số **cuối** nhìn thấy (≥ 3 chữ số) với số TK đã lưu (nếu có); không bao giờ lưu số che làm số TK. Dòng từ bộ đọc chung có khoá chống trùng theo tài khoản đã chọn: `acc:<accountId>|datetime|amount|balance` (độ chính xác phút). |
| 5 | Từ chỉ chiều — vào: "Ghi có", "Nhận", "Tiền vào"; ra: "Ghi nợ", "Chuyển đi", "Thanh toán", "Tiền ra". Dấu `+`/`-`/`(+)`/`(-)` ưu tiên hơn từ. Chỉ dùng từ khi trong khối có đúng một chiều. |
| 6 | Màn hình xem lại tô vàng dòng có số dư không nối chuỗi, ghi "có thể đọc sai hoặc tin giả"; không chặn Lưu. |
| 7 | Màn hình xem lại cho sửa số dư. |
| 8 | Không thêm trường đánh dấu nguồn (không đổi schema). |
| 9 | Lưu bị từ chối: giữ màn hình xem lại, hiện lỗi, cho đổi tài khoản/sửa. |
| 10 | Có ngày không có giờ: cho lưu với 00:00. Chặn ngày tương lai. |
| 11 | Đọc số có phần thập phân (`50,000.00`, `50.000,00`): bỏ phần lẻ. |

### Sửa lỗi 18/12/2026: ngày giờ lấy nhầm của thẻ phía trên
- Ảnh lịch sử VCB nhập vào tài khoản ngân hàng khác (bộ đọc chung): ngày giờ "lúc dd-mm-yyyy hh:mm:ss" nằm ở dòng ngay sau số tiền nhưng bộ đọc lấy ngày của thẻ phía trên → dòng đầu thiếu ngày ("Còn 1 dòng cần điền"), các dòng sau lệch ngày → cảnh báo số dư giả.
- Quy tắc mới: dòng ngay sau số tiền **bắt đầu** bằng ngày + giờ là ngày của bản ghi đó, chỉ khi phía trên trong bản ghi không có ngày thật (ngày trong nội dung, ngày hiệu lực, ngày của bản ghi sau không bị lấy). Tiêu đề "Hôm nay/Hôm qua" đầu dòng cho ngày theo máy, là **ngày đoán** (`dateGuessed`): ảnh/tin sau có ngày thật sẽ sửa lại thay vì thêm bản sao. Màn xem lại ghi "Cần điền: …" từng dòng.
- Test: `tests/genericDates.test.ts`.
