# Báo cáo kiểm thử: Nhập ảnh và chống trùng (`nhap-anh-chong-trung`) - 17/12/2026

Test case: `qa/testcases/nhap-anh-chong-trung.md` (theo mục "Quyết định của người dùng" Q1/Q2/Q3). Lần chạy đầu (đầy đủ).
Vitest: `tests/qa-nhap-anh-chong-trung.test.ts` (69 `it`). Trình duyệt: Browser pane 390x844, dev server, ảnh giả vẽ bằng canvas rồi cho OCR thật đọc (không dùng ảnh trong `samples/`, số TK giả).

## Tóm tắt
- 20 TC: **Đạt 17** (trong đó 001, 008, 015 kèm ghi chú lỗi nhẹ), **Lỗi 3** (005, 007, 014), **Bị chặn 0**, **Chưa chạy (manual) 0** (không có TC Manual-iPhone; xem checklist cuối).
- Vitest cả bộ: 417 test, **412 đạt, 5 lỗi**, cả 5 đều là test của file QA này và thể hiện lỗi ứng dụng (không làm yếu assertion). 22 file test còn lại sạch.
- `npx tsc --noEmit`: sạch. `npm run build`: thành công (PWA precache 17 mục).
- 5 lỗi (1 Trung bình, 4 Thấp) (xem mục Lỗi).

## Bảng kết quả
| TC | Trạng thái | Bằng chứng |
|---|---|---|
| 001 | Đạt (lệch nhỏ về câu chữ, BUG-NACT-04) | vitest `TC-NACT-001` step 1, 1b, 2, 3, 4, 5: 0 GD, 0 `images`, không tạo tài khoản. Thông báo "nhiều tài khoản" và "chưa hỗ trợ đọc ảnh" đúng chữ. Bước 1 khi tài khoản đã chọn có số khác: thông báo nêu tên tài khoản đang chọn + 4 số cuối hai bên, không nêu tên chủ của số trong ảnh (tên chủ chỉ nêu khi tài khoản chọn chưa có số: test 1b đạt) |
| 002 | Đạt | vitest `TC-NACT-002`: `numberToConfirm` trả `0123456789012` khi tài khoản chưa số, DB nguyên vẹn đến khi gọi `importParsed`; hết xác nhận mới lưu 3 GD + số; số đầy đủ trùng: không hỏi; số ngắn hợp lệ `6789012` (đuôi của số ảnh): **không hỏi, lặng lẽ nâng lên số đầy đủ** và lưu 3 GD vào chính tài khoản đó (hành vi thực tế, ghi lại theo TC) |
| 003 | Đạt | Trình duyệt: nút "Chọn tài khoản trước" và bị khoá khi chưa chọn; chọn VCB A + ảnh -> `confirm` "Ảnh có số tài khoản •••9012 (...). Lưu số này cho “VCB A”?" trước khi lưu; Huỷ -> "Đã huỷ, chưa lưu gì", 0 GD, 0 `images`; chọn lại ảnh vẫn OCR; đồng ý -> "✓ 2 GD", số TK lưu cho VCB A; chọn lại lần nữa -> "Ảnh này đã nhập trước đó" |
| 004 | Đạt (phần vitest) + quan sát UI | vitest: cùng byte -> cùng hash, khác byte -> khác hash, ảnh X' (cùng GD) -> 2 trùng 0 mới, ảnh bị từ chối không ghi `images`. Trình duyệt: "đã nhập trước đó", Huỷ/ảnh lỗi ngày không ghi hash. Bước "hai file giống hệt trong một lần chọn" và "không OCR" không tự động hoá được (logic trong `ImportSheet.run`), đã đọc code: `seen` Set + `db.images.get(hash)` chạy trước OCR |
| 005 | **Lỗi** (BUG-NACT-01) | vitest: dấu `-`/`–`/`—`/`~`/`+`, số tiền 0, giờ 24:00/phút 60/giây 60, `maybeTruncated`, năm 2062/2028, 31-02 (badDates=1) đạt. **3 ca lỗi**: tháng 13, ngày 00, ngày 32 bị parser bỏ lặng lẽ, `badDates` = 0 |
| 006 | Đạt | vitest: ảnh 1 lưu 2, `badDates` 1, nhập lại ảnh đã sửa không nhân đôi; ảnh 2 lưu cả hai, `future` 1; ranh giới 17-12 23:59 không cảnh báo, 18-12 00:00 cảnh báo (đồng hồ giả 2026-12-17); ảnh 3 sạch |
| 007 | Đạt một phần (BUG-NACT-01 qua giao diện) | Trình duyệt, OCR thật trên ảnh canvas: ảnh có 31-02 -> lưu 2 GD, hàng file "✗ ... 1 giao dịch có ngày không tồn tại ... chưa lưu", cảnh báo vàng ở kết quả, chọn lại ảnh vẫn OCR (không "đã nhập"), 2 trùng; ảnh có 20-12 -> lưu cả hai, "⚠️ 1 giao dịch có ngày sau hôm nay"; không tràn ngang 390 px. Ảnh có tháng 13: **hiện "✓ 1 GD", không cảnh báo, ảnh bị đánh dấu đã nhập** (thẻ thứ hai mất im lặng) |
| 008 | Đạt (ca phụ ghi nhận: BUG-NACT-03) | vitest: 3 thứ tự nhập (1 rồi 2, 2 rồi 1, gộp) đều đúng 5 dòng, khoá duy nhất, số dư 950.000, chi 250.000, thu 200.000; ảnh sau báo 2 trùng/bổ sung. Ca phụ (hai thẻ cùng giây, cùng số tiền, khác số dư): **chỉ lưu 1 dòng** |
| 009 | Đạt | vitest a..h: a trùng; b, c dòng mới; d 3 dòng, nhập lại 3 trùng; d2 dòng thứ hai khác ref -> mới; e ref lệch 3 ký tự -> mới (lệch 1 ký tự -> gộp); f 1 dòng giữ giây + khoá; g 2 dòng, ổn định khi nhập lại; h không ghép gần đúng |
| 010 | Đạt | vitest: bản thường điền memo/số dư và đổi danh mục; `categoryManual`, `chuyen-noi-bo`, danh mục ẩn giữ danh mục; memo ngắn hơn / 10 ký tự đầu khác: giữ memo, tính trùng |
| 011 | Đạt | vitest: 3 và 7 ngày sửa lại dòng cũ (1 dòng, bỏ `dateGuessed`); 8 ngày, giờ lệch, số dư lệch: dòng mới; hai dòng ngày đoán: chọn dòng gần nhất |
| 012 | Đạt | vitest: ≤ 24 giờ nối 1 dòng giữ danh mục "Ăn uống" + `categoryManual`, giờ/số dư từ ảnh; 25 giờ, khác tài khoản, khác dấu: 2 dòng; hai dòng nhập tay: nối dòng gần nhất; nhập tay A / ảnh B +3 phút: không ghép, không `transferPeer`, tổng chi vẫn gồm khoản nhập tay |
| 013 | Đạt | vitest: 10:09 ghép đối xứng `transferPeer`, thu chi bằng 0; nhập lại không ghép lại; 10:11 / lệch 1 đồng / cùng tài khoản / nhập tay: không ghép; ba ứng viên: chọn gần nhất, dòng còn lại không ghép |
| 014 | **Lỗi nhẹ** (BUG-NACT-02) | vitest: bước 2-4 đạt (hai vế về `chuyen-khoan-di`/`nhan-tien`, `categoryManual`, `transferPeer` xoá cả hai, tổng chi và thu cùng +500.000, nhập lại và ảnh mới +500.000 trong 10 phút không ghép lại, không nhân đôi); bước 5 vế kia bị xoá không ném lỗi, `deleteTransaction` một vế giải phóng vế kia; bước 6 gọi hai lần liên tiếp idempotent; **gọi lần hai sau khi người dùng đã đổi danh mục: danh mục bị ghi đè** |
| 015 | Đạt (ghi chú BUG-NACT-05) | Trình duyệt: VCB A -500.000 10:00 rồi ảnh VCB B +500.000 10:09 -> "🔁 1 lần chuyển tiền..." + danh sách "500.000 ₫: VCB A 10:00 16/12 → VCB B 10:09 16/12" + nút Bỏ ghép; bấm -> cặp biến mất, DB: -500.000 `chuyen-khoan-di`, +500.000 `nhan-tien`, `categoryManual`, không còn `transferPeer`. Dòng "🔁 1 lần chuyển tiền... (không tính vào thu chi)" vẫn còn trên màn kết quả sau khi bỏ ghép. Dùng VCB B thay BIDV B (logic ghép không phụ thuộc ngân hàng) |
| 016 | Đạt | Trình duyệt, Giao dịch: sheet vế A đã ghép có "Bỏ ghép (đây là hai khoản khác nhau)"; sau khi bấm hai vế thành "Chuyển khoản"/"Nhận tiền" và Tổng thu +300.000, Tổng chi +300.000; mở vế B: không còn nút "Bỏ ghép". Chưa mở "một giao dịch thường" bằng tay (mã `TxEditor.tsx:133` chỉ hiện nút khi đã ghép) |
| 017 | Đạt | vitest: khớp đúng 1 giao dịch -> gán ngày + `dateGuessed`; 2 khớp -> chưa giải; chuỗi số dư: 1 mốc gán, 2 mốc / không mốc -> chưa giải; `importParsed` từ chối mục còn `undated`, 0 dòng lưu |
| 018 | Đạt | vitest: phí cùng giây ra đúng thứ tự dù đưa ngược, `chainBreaks` rỗng, số dư cuối 3.992.300; lệch 1 đồng báo đúng chỉ số; thiếu số dư bỏ qua; 8 giao dịch cùng giây không treo |
| 019 | Đạt | vitest: ép lỗi ở lần `add` thứ 3: số GD không đổi, `number` không lưu, 0 `images`; bỏ ép lỗi nhập lại: đúng 3 GD, số được lưu |
| 020 | Đạt | vitest: DB v4 (`vcb-<số>`) mở bằng bản mới nhập lại ảnh: 0 dòng mới, `images` còn; sao lưu giữ `images` và `transferPeer` hai vế, nhập lại sau khôi phục 0 dòng mới, bỏ ghép chạy được; file sao lưu v6 không có `transferPeer` khôi phục được, bỏ ghép không ném lỗi. Không có version DB mới (vẫn v7) |

## Lỗi
### BUG-NACT-01 - Trung bình (mất giao dịch im lặng) - TC-005, TC-007
- Tái hiện: nhập ảnh VCB có một thẻ ngày "15-13-2026" (hoặc "00-12-2026", "32-12-2026") cùng thẻ hợp lệ. Vitest: `TC-NACT-005 > month 13 / day 00 / day 32`.
- Thực tế: thẻ bị bỏ lặng lẽ, `badDates` = 0, màn kết quả không cảnh báo, hàng file "✓ 1 GD", ảnh bị đánh dấu đã nhập (hash ghi) nên nhập lại không OCR nữa. Mong đợi (Q3): báo "n thẻ bỏ vì ngày sai", ảnh không đánh dấu đã nhập. Chỉ 31-02 (tháng/ngày trong 1-12/1-31 nhưng không tồn tại) được xử lý đúng.
- Nguyên nhân: `src/core/vcbParser.ts:113` (`month < 1 || month > 12 || day < 1 || day > 31` -> `return`) loại thẻ trước khi `importParsed` đếm `badDates` (`importer.ts` `realDate`).
- Gợi ý: parser trả thẻ cùng ngày sai (để `realDate` ở importer loại và đếm), hoặc trả thêm số thẻ bỏ vì ngày sai; test trước, rồi sửa. Giờ/phút/giây không hợp lệ (24:00:00...) cũng bị bỏ ở cùng chỗ (dòng 114) với cùng hậu quả, nên xử lý cùng.

### BUG-NACT-02 - Thấp - TC-014
- Tái hiện: ghép cặp, bỏ ghép, đổi danh mục dòng chi sang "Ăn uống", gọi `unpairTransfer` lần nữa (giao diện cũ/bấm đúp). Vitest: `TC-014 step 6`.
- Thực tế: danh mục "Ăn uống" bị ghi đè thành `chuyen-khoan-di`. Mong đợi: không đổi gì nếu giao dịch không còn ghép.
- Nguyên nhân: `src/core/manual.ts:94-101` `unpairTransfer` luôn áp `unpairedPatch`, không kiểm tra dòng đang ghép (`categoryId === chuyen-noi-bo` / `transferPeer`). Giao diện hiện chỉ hiện nút khi đang ghép nên khó gặp.
- Gợi ý: thoát sớm khi `t.categoryId !== INTERNAL_CATEGORY && !t.transferPeer`.

### BUG-NACT-03 - Thấp (giới hạn thiết kế đã biết, BA §7) - TC-008 ca phụ
- Tái hiện: ảnh có hai thẻ cùng giây, cùng số tiền -50.000, số dư khác nhau (950.000 / 900.000). Vitest: `TC-008 side case`.
- Thực tế: chỉ 1 dòng lưu (khoá giây không có số dư), mất 50.000 và số dư chuỗi sẽ lệch. Hiếm với VCB (có giây), nên để mức Thấp; ghi lại để chủ dự án quyết định có thêm số dư vào khoá khi hai thẻ cùng giây hay không.
- Nguyên nhân: `src/core/vcbParser.ts` `dedupeKey` (chỉ dùng số dư với `precision: 'minute'`).

### BUG-NACT-04 - Thấp (lệch TC, chỉ câu chữ) - TC-001 bước 1
- Khi tài khoản đã chọn có số khác số trong ảnh, thông báo không nêu tên tài khoản sở hữu số đó (TC mong đợi nêu "VCB-B"); chỉ khi tài khoản đã chọn chưa có số mới nêu. Nguyên nhân: nhánh kiểm số lệch chạy trước nhánh tìm chủ sở hữu, `src/core/importer.ts` `importChecked` (đoạn `accountNumberMatches` trước `owner`). Không ảnh hưởng dữ liệu.

### BUG-NACT-05 - Thấp (giao diện) - TC-015
- Sau khi bấm "Bỏ ghép" trong màn kết quả, danh sách cặp biến mất nhưng dòng "🔁 1 lần chuyển tiền giữa các tài khoản của bạn (không tính vào thu chi)" vẫn hiện (và số tiền đã được tính vào thu chi): gây hiểu lầm. Nguyên nhân: `src/screens/ImportSheet.tsx` `refreshResult` chỉ làm mới `added`/`updated`, không trừ `result.paired`.

## Ghi chú rủi ro (không phải lỗi)
- `sameTxFuzzy` gộp hai thẻ nếu ref lệch ≤ 2 ký tự, giờ lệch ≤ 2 ký tự, cùng ngày/số tiền/số dư (ví dụ chi 50k rồi thu 50k rồi chi 50k ở hai ảnh khác nhau). Ref thật thường lệch nhiều hơn nên hiếm.
- Số TK hiển thị đầy đủ 13 chữ số trong hộp xác nhận (TC chỉ yêu cầu 4 số cuối): chấp nhận được.
- Số TK ngắn hợp lệ (≥ 4 số, là đuôi số ảnh) được nâng lên số đầy đủ không hỏi lại (TC-002 bước 5).

## Checklist thủ công trên iPhone (cho chủ dự án)
Không có TC Manual-iPhone trong tài liệu này; các mục nên thử một lần bằng ảnh thật:
1. Hộp xác nhận số TK (`confirm()`) hiển thị tốt trong PWA đã "Thêm vào MH chính", nút Huỷ không lưu gì.
2. Chọn nhiều ảnh chồng nhau từ Thư viện ảnh: không GD nào bị nhân đôi, ảnh đã nhập báo "đã nhập trước đó".
3. Ảnh thật có thẻ bị cắt cuối ảnh: lần sau chụp rõ hơn thì nội dung được bổ sung.
4. Chuyển tiền giữa hai tài khoản thật (VCB -> BIDV/TCB): ghép cặp, nút "Bỏ ghép" trong kết quả và trong sheet sửa dễ chạm.
5. Đóng app giữa lúc đang nhập một lô ảnh: mở lại không có giao dịch dở (TC-019 đã kiểm bằng transaction).

## Lần chạy lại (sau khi sửa lỗi)
Phạm vi: toàn bộ vitest + `tsc` + trình duyệt TC-007 (ảnh tháng 13) và TC-015 (bỏ ghép ở màn kết quả).
- `npx vitest run`: 24 file, **423/423 đạt**. `npx tsc --noEmit`: sạch. (Phiên chính đã đổi 3 assertion theo hành vi mới: TC-005 thời gian sai, TC-020 unpair dòng cũ không liên kết là no-op, regressions #7; side case TC-008 đổi thành khẳng định giới hạn đã biết.)
- TC-007 (trình duyệt, OCR thật): ảnh có thẻ tháng 15-13-2026 -> lưu thẻ hợp lệ, hàng file "✗ 1 giao dịch có ngày không tồn tại ... chưa lưu", cảnh báo vàng ở kết quả; chọn lại ảnh vẫn OCR (không "đã nhập trước đó"). **Đạt**.
- TC-015 (trình duyệt): ghép VCB A -400.000 14:00 / VCB B +400.000 14:06, bấm "Bỏ ghép" -> danh sách cặp **và** dòng "🔁 n lần chuyển tiền" cùng biến mất. **Đạt**.

| Lỗi | Trạng thái |
|---|---|
| BUG-NACT-01 | Đã sửa, xác nhận bằng vitest + trình duyệt |
| BUG-NACT-02 | Đã sửa, vitest đạt |
| BUG-NACT-03 | Chủ dự án giữ nguyên (giới hạn đã biết) |
| BUG-NACT-04 | Đã sửa, vitest đạt |
| BUG-NACT-05 | Đã sửa, xác nhận bằng trình duyệt |

Kết luận: 20/20 TC đạt, không còn lỗi mở (BUG-NACT-03 là chấp nhận rủi ro).
