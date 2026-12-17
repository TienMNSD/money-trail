# Báo cáo QA: Khoản cố định hằng tháng (2026-12-17)

## Tóm tắt
- 8 TC: **Đạt 8 / Lỗi 0 / Bị chặn 0 / Chưa chạy (manual) 0**. TC-KCD-007 biến thể B ghi nhận là **hạn chế đã biết** (không tính là lỗi).
- Baseline: `npm test` 18 file / 280 test xanh (trước khi thêm file QA); `npx tsc --noEmit` sạch; `npm run build` thành công.
- Sau khi thêm `tests/qa-khoan-co-dinh.test.ts`: 4 test (TC-005, 006, 007A, 007B) đều xanh.
- Trình duyệt: 4 phiên logic (001+003, 002, 004, 008), viewport 390x844, chỉ xoá IndexedDB `money-trail`. Không có lỗi nên không chụp ảnh.

## Kết quả
| TC | Trạng thái | Bằng chứng |
|---|---|---|
| TC-KCD-001 | Đạt | Tạo "Tiền nhà" 5.000.000 (ngày 17, Nhà cửa, `cash`) trong sheet, khoản vào danh sách, thẻ "Khoản cố định đến hạn" hiện "Tiền nhà 5.000.000", chưa có giao dịch. Bấm Ghi: đúng 1 giao dịch −5.000.000 `2026-12-17T12:00:00` `cash` `nha-cua`; Tổng quan: Tiền mặt −5.000.000, Chi 5.000.000. Tải lại: thẻ không hiện lại, vẫn 1 giao dịch. |
| TC-KCD-002 | Đạt | Khoản "Điện" bắt đầu 2026-07: đúng 3 thẻ (tháng 10, 11, 12). Bỏ qua tháng 10: thẻ mất, không có giao dịch. Thẻ tháng 11: ô tiền rỗng và 0 thì "Ghi" bị khoá; 850.000 + ngày 08/11 tạo −850.000 `2026-11-08T12:00`; khoản vẫn 800.000. Thẻ tháng 12 (có tay −800.000 ngày 07/12): hiện cảnh báo trùng, "Vẫn ghi" tạo −800.000 ngày 05/12. Hết thẻ. |
| TC-KCD-003 | Đạt | Chi không có Rút/Nộp tiền mặt/Chuyển giữa tài khoản/danh mục thu; Thu chỉ có Lương, Nhận tiền, Thu khác, Thu chi hộ, Vay nợ. Vay nợ để trống tên: nút Lưu bị khoá, hiện ô tên người, không có khoản nào được tạo (recurring = 0). Tháng bắt đầu mặc định: ngày 16 → 2027-01, ngày 17 và 18 → 2026-12 (đúng `defaultStartMonth`, hôm nay 17/12). |
| TC-KCD-004 | Đạt | Tạm dừng Internet: thẻ biến mất, danh sách ghi "tạm dừng". Chạy lại (cùng ngày): thẻ tháng 12 (đến hạn 05/12, trước ngày dừng) hiện lại. Ẩn TK-A: "Lương" có huy hiệu "tạm ngưng vì tài khoản bị ẩn", không thẻ. Xoá "Lương" (xác nhận): khoản và trạng thái kỳ mất, giao dịch +10.000.000 còn nguyên. |
| TC-KCD-005 | Đạt | vitest `TC-KCD-005 …`: `person='An'`, amount −2.000.000, số dư nợ An = +2.000.000, chi tháng chỉ 300.000, `vay-no` không có trong báo cáo theo danh mục. |
| TC-KCD-006 | Đạt | vitest `TC-KCD-006 …`: ngân sách Hoá đơn tháng 12 đã chi 400.000; tháng 11 chi 300.000 thu 15.000.000; tháng 10 (kỳ bỏ qua) không có dòng; kỳ lương tháng 12 chưa đến hạn không nhắc; số dư `cash` khớp tổng. |
| TC-KCD-007A | Đạt | vitest `TC-KCD-007A …`: ảnh VCB −5.000.000 05/12 08:15:30 sau khi Ghi (05/12 12:00): vẫn 1 giao dịch, lấy giờ/số dư từ ảnh, giữ `nha-cua` + `categoryManual`, tổng chi 5.000.000, kỳ không nhắc lại. |
| TC-KCD-007B | **Hạn chế đã biết** | vitest `TC-KCD-007B (HAN CHE DA BIET) …`: ảnh lệch ngày 07/12 (>24 giờ) → 2 dòng, tổng chi 10.000.000. Đúng như BA Q3/Q4 chấp nhận; chỉ giảm nhẹ bằng cảnh báo trùng ±3 ngày (khi Ghi sau, không phải khi nhập ảnh sau). Test khoá hành vi hiện tại, sẽ đỏ nếu sau này có cơ chế nối. |
| TC-KCD-008 | Đạt | Dữ liệu: Điện (chạy, kỳ 10 bỏ qua, 11 và 12 đã ghi), Tiền nhà (tạm dừng, đã ghi), Internet (thẻ chờ). Xuất sao lưu qua nút (chặn tải thật, lấy blob): 5 giao dịch. Xoá "Điện" + Ghi Internet (6 giao dịch). Nhập lại file qua ô chọn file: "Đã khôi phục 5 giao dịch". Điện về lại, Tiền nhà vẫn tạm dừng, kỳ bỏ qua/đã ghi giữ nguyên (không nhắc lại), thẻ Internet hiện lại, không báo lỗi. |

## Lỗi
Không có.

## Ghi chú
- Hạn chế đã biết (KCD-007B): trả trễ >24 giờ rồi nhập ảnh trước khi Ghi, hoặc Ghi rồi nhập ảnh lệch >24 giờ, đếm hai lần. Chỉ cảnh báo trùng ±3 ngày ở bước Ghi.
- Trong trình duyệt phải ghi đè `window.confirm` (Browser pane tự trả "Huỷ") để thử Nhập sao lưu; đây là giới hạn của pane, không phải lỗi app.
- Một số dữ liệu nền (khoản "Điện", "Internet", tài khoản TK-A, giao dịch nhập tay) được gieo thẳng vào IndexedDB để tiết kiệm thao tác; mọi hành động được kiểm (Ghi, Bỏ qua, Vẫn ghi, tạm dừng, ẩn, xoá, xuất/nhập) đều bấm qua giao diện.

## Checklist thủ công trên iPhone (chủ dự án)
- [ ] Sheet "Khoản cố định": bàn phím số cho ô số tiền/ngày, ô chọn tháng (`type=month`) dùng được trên Safari iOS.
- [ ] Thẻ đến hạn: ô ngày (`type=date`) chỉ chọn trong tháng của kỳ; nút Ghi/Bỏ qua đủ lớn để chạm.
- [ ] Mở app (PWA) sau một đêm: thẻ của ngày mới hiện khi quay lại app (sự kiện visibilitychange).
- [ ] Xuất sao lưu → Lưu vào Tệp, rồi Nhập lại file đó: khoản và kỳ đã xử lý đúng như trước khi xuất.
- [ ] Hộp xác nhận khi Nhập từ file hiện đúng trên iOS.
