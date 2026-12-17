# Báo cáo kiểm thử: Tổng quan, báo cáo, ngân sách, so sánh tháng (`bao-cao-ngan-sach`) – 2026-12-17

## Tóm tắt
- Tổng 20 TC: **Đạt 18 (TC-001..018, trong đó TC-008, TC-009 chỉ một phần) / Lỗi 2 (TC-019, TC-020: lỗi nhỏ giao diện) / Bị chặn 0 (phần giao diện của TC-009) / Chưa chạy (manual) 0**. TC-001..017 là vitest, TC-018..020 là trình duyệt.
- Không có TC Manual-iPhone riêng; phần tự chuyển tháng khi quay lại từ nền (Q5) chỉ kiểm được qua unit test `followMonth` (không giả lập được `visibilitychange` + đổi giờ trên trình duyệt): ghi **Bị chặn (phần giao diện)**.
- Baseline: `npx vitest run` 28 file / 497 test đạt (gồm 17 test mới); chạy lại riêng file QA dưới `TZ=America/New_York` vẫn đạt 17/17; `npx tsc --noEmit` sạch; `npm run build` thành công.
- Tệp test: `tests/qa-bao-cao-ngan-sach.test.ts`.

## Kết quả
| TC | Trạng thái | Bằng chứng |
|---|---|---|
| TC-RPT-001 | Đạt | vitest "TC-RPT-001" (Thu 10tr, Chi 100k, bỏ mọi transfer, tính tài khoản ẩn; đổi tên/ẩn transfer không đổi) |
| TC-RPT-002 | Đạt | vitest, chạy ở Asia/Ho_Chi_Minh và America/New_York |
| TC-RPT-003 | Đạt | vitest; ca C: Chi = −200.000, Thu = 0 (đúng câu trả lời Q1) |
| TC-RPT-004 | Đạt | vitest (250k/80k, không có giai-tri, ▼ 250k (−50%), "mới", dropped = Cà phê 60k) |
| TC-RPT-005 | Đạt | vitest (Tổng 650.000, mua-sam 300.000, an-uong 50.000) |
| TC-RPT-006 | Đạt (mức logic) | vitest: spent = limit không over, ratio 1; +1đ over. Chữ "Đã dùng hết"/"Vượt" kiểm ở TC-018 |
| TC-RPT-007 | Đạt | vitest. Lưu ý: `"500.000đ"` = 500.000 (hợp lệ theo `decisions1.test.ts`), TC cũ ghi NaN là lỗi thời |
| TC-RPT-008 | Đạt (một phần) | vitest: bảng quyết định + sao lưu/khôi phục giữ `budgets`. `setBudget` nằm trong `Settings.tsx` không tách được, nên logic đọc/ghi được tái hiện trong test và kiểm thật ở TC-018 |
| TC-RPT-009 | Đạt (unit) / Bị chặn (UI) | vitest `followMonth` 5 ca A-E |
| TC-RPT-010 | Đạt | vitest |
| TC-RPT-011 | Đạt | vitest (29/2/2028, 28/2/2027, T1 so T12, 1/12) |
| TC-RPT-012 | Đạt | vitest |
| TC-RPT-013 | Đạt | vitest (acc-a: 100k, ▲ 50k +100%; cash 30k; tất cả 130k/70k) |
| TC-RPT-014 | Đạt | vitest + trình duyệt: không có chip "Ví Ẩn"; Chi Tổng quan gồm 70k của tài khoản ẩn; "Tất cả tài khoản" Báo cáo = 400.000 gồm cả ẩn |
| TC-RPT-015 | Đạt | vitest trên DB giả (6 dòng, dòng đầu 2027-01-05, có chuyen-noi-bo) |
| TC-RPT-016 | Đạt | vitest. Ghi nhận: `shiftMonth('0001-01',-1)` cho năm 1900 (Date coi năm 0-99 là 19xx), không có ý nghĩa thực tế |
| TC-RPT-017 | Đạt | vitest `bankGaps` 4 ca |
| TC-RPT-018 | Đạt | Trình duyệt 390×844: "1tr/1tr/1tr5" lưu 1.000.000/1.000.000/1.500.000; gõ "abc" blur: lỗi "Không đọc được số tiền, vẫn giữ hạn mức cũ. Ví dụ: 500k, 1tr5, 2.000.000", ô giữ 1.000.000; xoá trắng Đi lại xoá khỏi `budgets`, dòng biến khỏi thẻ. Tổng quan: Ăn uống "1.000.000 / 1.000.000" thanh vàng (near), chữ xám, "Đã dùng hết"; Mua sắm "Vượt 250.000 ₫" đỏ. (Dùng "abc" thay "500.000đ" vì "đ" nay hợp lệ) |
| TC-RPT-019 | Lỗi nhẹ | Tổng quan: Thu 10.000.000, Chi 400.000 (đúng ròng), Còn lại 9.600.000. Báo cáo: Mua sắm 300.000, không transfer, không chip ẩn; chip Ví A: tổng 330.000. Nhưng **BUG-BCNS-01** ở "Chi theo ngày" |
| TC-RPT-020 | Lỗi nhẹ | "›" → Tháng 1/2027, Chi 80.000; Báo cáo cùng tháng; chọn 2025-03 cả hai màn là Tháng 3/2025, số 0; tải lại về 12/2026. Nhưng **BUG-BCNS-02** |

## Lỗi
### BUG-BCNS-01 – Trung bình / Thấp–Trung bình
"Chi theo ngày" ở Báo cáo không dùng chi ròng (Q1): hoàn tiền không trừ vào ngày nào, mức chi từng ngày là tổng chi gộp.
- TC: TC-RPT-019 (Q1 nhất quán).
- Tái hiện: tháng 12/2026 có Mua sắm −500.000 (9/12) và +200.000 hoàn (10/12), Ăn uống −30.000, −70.000. Báo cáo, chip Ví A: "Chi theo danh mục · 330.000 ₫" nhưng "Chi theo ngày: cao nhất 500.000 ₫, trung bình 265.000 ₫/ngày". Tất cả tài khoản: Chi 400.000 nhưng cao nhất 500.000, TB 200.000 (tổng các ngày 600.000, không khớp).
- Mong đợi: tổng các cột ngày khớp Chi tháng (hoặc ít nhất hoàn tiền trừ vào ngày của nó).
- Nguyên nhân: `src/screens/Reports.tsx:40-43` bỏ qua dòng `amount >= 0` và cộng `-t.amount` thô cho mọi dòng chi, không theo `sideOf` ròng như `totals`/`byCategory` (`src/core/stats.ts:15-33`).
- Gợi ý: tính theo ngày bằng cùng `sideOf` (hoàn tiền trừ vào ngày hoàn, kẹp ≥ 0 khi vẽ cột) hoặc tách hàm `dailyExpense` trong `stats.ts` để test.

### BUG-BCNS-02 – Thấp
Báo cáo của tháng tương lai vẫn hiện nhãn "So với tháng 12/2026" dù không có dữ liệu so sánh (TC mong đợi không có dòng "So với…").
- TC: TC-RPT-020.
- Tái hiện: Tổng quan bấm "›" tới Tháng 1/2027 (hôm nay 17/12/2026) có chi 80.000, sang Báo cáo: dưới "Chi theo danh mục" hiện "So với tháng 12/2026" nhưng các danh mục không có dòng thay đổi.
- Nguyên nhân: `src/screens/Reports.tsx:130` hiển thị `So với {vsLabel}` chỉ dựa `cats.length > 0`, không kiểm `cmp.byCategory.size`/tháng tương lai (`compareWithPrevMonth` trả map rỗng ở `stats.ts:68-70`).
- Gợi ý: ẩn nhãn khi `month > today.slice(0,7)`.

## Ghi chú không phải lỗi app
- TC-RPT-007/008 trong file test case còn ghi "500.000đ" là không hợp lệ: đã cũ so với `decisions1.test.ts` (hợp lệ = 500.000). Nên sửa tài liệu test case.
- Câu hỏi mở 1-4 đã được trả lời; xác nhận hành vi thực tế khớp: Chi âm khi hoàn lớn hơn chi, `byCategory` bỏ ròng ≤ 0, "0"/trống xoá hạn mức (`Settings.tsx:34`), chi = hạn mức ở trạng thái near, tài khoản ẩn gồm trong "Tất cả" và không có chip (trừ khi đang chọn).
- Chưa kiểm trên giao diện: nhập hoàn tiền qua mục "Hoàn tiền của một khoản chi?" (dữ liệu hoàn tiền được nạp thẳng vào DB); nút "0" ở ô hạn mức (logic có trong test quyết định).

## Checklist thủ công trên iPhone (chủ dự án)
1. Ô nhập hạn mức ở Cài đặt: gõ "1tr5", chạm ra ngoài; bàn phím số (`inputMode=decimal`) có gõ được chữ "tr/k" không.
2. Ô chọn tháng (`<input type="month">`) trên Safari iOS: chọn tháng, nhấn "Xoá" không làm đổi tháng.
3. Để app ở nền qua nửa đêm ngày cuối tháng, mở lại: nếu đang xem tháng hiện tại thì tự sang tháng mới, nếu đã chọn tháng khác thì giữ nguyên (Q5).
4. Thẻ Ngân sách trên màn hẹp: dòng "Đã dùng hết"/"Vượt …" không tràn; biểu đồ 6 tháng và "Chi theo ngày" chạm cột xem chú giải.
5. Nhập một khoản hoàn tiền (Nhập tay, tab Thu, "Hoàn tiền của một khoản chi?") rồi đối chiếu Chi ở Tổng quan, Báo cáo, Ngân sách.

## Lần chạy lại (sau sửa BUG-BCNS-01, BUG-BCNS-02)
- `npx vitest run`: 28 file, 498 test đạt (có thêm test của phiên chính); `npx tsc --noEmit` sạch.
- **BUG-BCNS-01: đã sửa.** `dailyExpense` (`stats.ts:37`) tính ròng. Với dữ liệu cũ, "Tất cả tài khoản": Chi 400.000, trung bình 133.333 ₫/ngày (= 400.000 / 3 ngày có chi dương), cao nhất 500.000 (ngày 9/12, Mua sắm). Chip Ví A: Chi 330.000, trung bình 165.000, cao nhất 500.000. Hoàn 200.000 ngày 10/12 làm ngày đó âm nên cột vẽ 0 và không tính vào số ngày có chi. Số liệu nhất quán với Chi tháng.
- **BUG-BCNS-02: đã sửa.** Tháng 1/2027 (tương lai) ở Báo cáo không còn "So với …" (kiểm cả "Tất cả tài khoản").
- **Nhập hoàn tiền qua form: đạt.** Nhập tay → Thu → 100k, mục "Hoàn tiền của một khoản chi?" chọn Ăn uống, lưu: giao dịch +100.000 `an-uong`; Chi tháng 12 từ 400.000 còn 300.000; Ăn uống ròng 0 nên biến khỏi danh sách và không nằm trong "tháng này chưa có".
- **Ô hạn mức "0": đạt.** Gõ "0" rồi blur: bản ghi `budgets` bị xoá, không hiện lỗi.
- Quan sát nhỏ (không phải lỗi): trung bình ngày chia tổng Chi ròng cho số ngày có chi ròng dương, nên ngày hoàn tiền âm bị loại khỏi mẫu số.
- Kết quả lần chạy lại: **Đạt hết**, không lỗi mở. Dev server đã tắt, viewport đã trả về desktop.
