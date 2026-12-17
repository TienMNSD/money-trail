# Báo cáo QA: Bộ đọc chung và ô dán chữ (17/12/2026)

Tài liệu test case: `qa/testcases/doc-chung-va-dan-chu.md` (15 TC). Chạy đầy đủ lần đầu.

## Tóm tắt
- **15 TC: Đạt 15, Lỗi 0, Bị chặn 0.** Không có TC Manual-iPhone; phần giao diện của TC-015 đã kiểm luôn trong trình duyệt (xem dưới).
- Nền: `npm test` 226/226 pass (205 cũ + 21 mới trong `tests/qa-doc-chung-va-dan-chu.test.ts`), `npx tsc --noEmit` sạch, `npm run build` thành công.
- **Không có lỗi ứng dụng.** Có 5 điểm lệch giữa tài liệu test case và hành vi thật (mục "Vấn đề tài liệu"), không vi phạm BR nào.

## Kết quả
| TC | Trạng thái | Bằng chứng |
|---|---|---|
| 001 | Đạt | vitest `TC-DCDC-001 vcb/bidv/techcombank`: dùng parser riêng, lưu ngay, không ra màn hình duyệt |
| 002 | Đạt | vitest: agribank/other-bank/momo không có parser; `cash` bị `importParsed` từ chối |
| 003 | Đạt | vitest: tài khoản VCB + chữ SMS chung ra 2 dòng duyệt, DB trống |
| 004 | Đạt | Trình duyệt 390×844 (xem ghi chú 1) |
| 005 | Đạt | Trình duyệt: lần A (sửa 75 000, số dư 1 259 567, bỏ dòng 2) lưu "1 mới", `dedupeKey` = `acc:…\|2025-09-21T13:12:00\|75000\|1259567`; lần B (đổi dòng 2 Ra thành Vào) lưu 2 mới, dòng 2 = +20 000. Thêm vitest `TC-DCDC-005` |
| 006 | Đạt | vitest + trình duyệt (bước Huỷ của TC-013) |
| 007 | Đạt | Trình duyệt: số đuôi 789 vs tài khoản MB bị từ chối, DB 0 dòng, vẫn ở màn hình duyệt; 2 số TK khác nhau (…789, …321) bị từ chối tương tự; tài khoản khớp lưu được 2 mới, số TK không bị ghi đè bởi số che |
| 008 | Đạt | vitest: dán 2 lần = 2 trùng, tổng không đổi; lệch 1 phút = dòng mới (đúng CLAUDE.md, xem ghi chú 3) |
| 009 | Đạt | vitest: cùng số tiền trong 24 giờ = nối 1 dòng, giữ danh mục `an-uong`, lấy giờ/số dư SMS, tổng chi không tăng; −21 000 và lệch 3 ngày = dòng mới (xem ghi chú 4) |
| 010 | Đạt | vitest (a)(b)(d) không có `dateGuessed`; ghi chú 5 về (c) |
| 011 | Đạt | vitest: số TK sai làm lưu ném lỗi, 0 giao dịch, 0 hash; lưu lại đúng thì thành công |
| 012 | Đạt | vitest: ca 1 (10:04) ghép thành `chuyen-noi-bo`, thu chi = 0; ca 2 (10:12) không ghép, thu 500 000; dòng nhập tay không bị ghép |
| 013 | Đạt | Trình duyệt với `/samples/IMG_3200.PNG` (xem ghi chú 2) |
| 014 | Đạt | vitest: VCB rỗng = 0 dòng; chữ dán không có giao dịch = "Không tìm thấy…"; không lưu, không hash |
| 015 | Đạt | vitest có sẵn `chainWarnings`; trình duyệt: dòng lệch số dư có class `warn` và chữ "⚠️ Số dư không nối…", nút Lưu vẫn mở và lưu được |

## Ghi chú thực thi
1. **TC-004**: chữ `generic_app_nosign.txt` nguyên bản lại suy được chiều từ chuỗi số dư (`inferDirections`), nên không "thiếu chiều". Dùng 2 dòng `GD: 30,000 VND 09:00 ND: ca phe` (không ngày) và `GD: 45,000 VND 16/12/2026 10:00 ND: tra sua`. Kết quả: nút "Còn 2 dòng cần điền" (khoá) → "Còn 1 dòng cần điền" → sau khi nhập ngày tương lai nút mở thành "Lưu 2 giao dịch" nhưng bấm Lưu bị từ chối ("Dòng 1: ngày ở tương lai.", DB 0 dòng) → ngày hợp lệ lưu được. Ngày tương lai chặn ở lúc bấm Lưu, không khoá nút.
2. **TC-013**: bước 1 VCB lưu ngay 4 mới, không duyệt. Để thực hiện bước 2 phải xoá bảng `images` trước, vì sau bước 1 ảnh đã được đánh dấu và app báo "Ảnh này đã nhập trước đó" (đúng, không phải lỗi; thứ tự các bước trong TC mâu thuẫn). Bước 2 (Agribank): vào duyệt, 4 dòng, DB không đổi; bước 3 Huỷ: DB không đổi, `images` = 0, không có thông báo "đã nhập"; bước 4: chọn lại ảnh, điền ngày dòng đầu (không có ngày), Lưu 4 mới, hash ghi; chạy lại = "Ảnh này đã nhập trước đó". Quan sát phụ: bộ đọc chung đọc ảnh VCB kém hơn parser riêng (3 dòng bị cảnh báo số dư, 1 dòng không ngày). Đây là hành vi dự kiến (không dùng cho VCB), chỉ ghi lại.
3. **TC-008 ca 3**: lệch 1 phút (khác phút, cùng số dư) ra dòng mới, khớp quy tắc "ngân hàng không có giây ... không ghép gần đúng theo giờ lệch" trong CLAUDE.md. Người dùng thấy dòng này ở màn hình duyệt. Không phải lỗi.
4. **TC-009**: tài liệu ghi "chênh ≤ 1 ngày", nhưng code (`findHandEntered`, `importer.ts` ~dòng 297) so theo 24 giờ đồng hồ. Dòng nhập tay lúc 20/09 18:00 nối với SMS 21/09 15:40; dòng nhập tay lúc 20/09 00:00 thì **không** nối (khoảng cách ~39 giờ) và sinh dòng thứ hai. Có test `TC-DCDC-009 extra` ghi lại hành vi này. Hành vi đã có từ trước và phục vụ cả nhập ảnh, không do tính năng này; không vi phạm BR-12 vì BR không nêu giờ. Nên làm rõ lại chữ trong tài liệu/CLAUDE.md.
5. **TC-010 (c)**: bộ đọc chung không tự suy ngày theo chuỗi số dư; dòng không ngày bị khoá tới khi người dùng nhập, nên không có dòng `dateGuessed` nào từ nhánh này (chỉ parser riêng như Techcombank mới có). Test ghi nhận đúng điều đó.
6. **TC-007 bước 3**: ô chọn tài khoản bị khoá khi đang duyệt, nên "chuyển tài khoản" nghĩa là Huỷ rồi dán lại. Không ảnh hưởng.
7. `readPaste()` nằm trong component React nên test vitest dùng bản sao logic quyết định (`parserFor` rồi chung). Nếu `ImportSheet.tsx` đổi cách chọn luồng, các test 001/003/014 không bắt được; nên tách hàm ra `src/core` nếu muốn phủ chắc.

## Vấn đề tài liệu (không phải lỗi)
- TC-004: dữ liệu `generic_app_nosign.txt` không thiếu chiều (xem ghi chú 1).
- TC-013: thứ tự bước 1 rồi 2 cùng một ảnh bị chặn bởi hash (ghi chú 2).
- TC-009: "≤ 1 ngày" thực tế là 24 giờ đồng hồ (ghi chú 4).
- TC-007: số TK `1234567890` + đuôi 789 không khớp; tài khoản khớp đuôi 789 phải là `…0789` (đã dùng `1234560789`).
- TC-010 (c) không áp dụng cho bộ đọc chung (ghi chú 5).

## Lỗi
Không có.

## Checklist thủ công trên iPhone (chủ dự án)
- Dán SMS thật của một ngân hàng chưa có parser (vào Safari/PWA đã Thêm vào MH chính): mở "Nhập từ ảnh" → chọn tài khoản → dán, kiểm tra bố cục màn hình duyệt (nút Vào/Ra, ô ngày/giờ, "Lưu N giao dịch") không bị tràn ở 390 px, bàn phím số hiện đúng cho ô Số tiền/Số dư.
- Ô ngày `type=date` và giờ `type=time` trên iOS Safari: chọn ngày tương lai bị từ chối khi bấm Lưu.
- Chụp thật một ảnh Agribank/MB/ví: so từng số tiền, số dư, chiều, ngày với ảnh gốc ở màn hình duyệt (bộ đọc chung chưa từng chạy trên OCR thật của các ngân hàng này).
- Huỷ giữa chừng rồi chọn lại cùng ảnh: không báo "đã nhập trước đó".
- Chạy offline (chế độ máy bay) luồng ảnh và dán chữ.
