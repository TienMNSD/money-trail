# Báo cáo kiểm thử: Đọc ảnh BIDV + Techcombank (2026-12-17)

Test case: `qa/testcases/doc-anh-bidv-techcombank.md`

## Tóm tắt
- Tổng 19 TC: **Đạt 18 / Lỗi 0 / Bị chặn 0 / Chưa chạy (manual) 1** (TC-019).
- Baseline: `npm test` 181/181 pass (13 file, gồm `tests/qa-doc-anh-bidv-techcombank.test.ts` 13 test); `npx tsc --noEmit` sạch; `npm run build` thành công.
- Không phát hiện lỗi. Có 2 ghi chú nhỏ (không phải lỗi) bên dưới.

## Kết quả
| TC | Loại | Trạng thái | Bằng chứng |
|---|---|---|---|
| TC-001..012, 017, 018 | vitest | Đạt | `tests/qa-doc-anh-bidv-techcombank.test.ts` (13 test) + test sẵn có, toàn bộ suite xanh |
| TC-013 | Browser | Đạt | Danh sách chỉ có BIDV/TCB/VCB (TK TCB ẩn và TK `other` không hiện). Nút "Chọn tài khoản trước" đến khi chọn. Hướng dẫn chụp đổi theo ngân hàng (BIDV/TCB/VCB). Khi không có TK đọc được: "Hiện app đọc được ảnh của Vietcombank, BIDV, Techcombank", không có chữ "chỉ Vietcombank" |
| TC-014 | Browser | Đạt | Chọn cả 2 ảnh BIDV: 4 mới; giờ, ngày, số tiền, số dư của 4 dòng khớp ảnh (đối chiếu bằng mắt); không có cờ "cần kiểm tra"; chọn lại: cả 2 ảnh "Bỏ qua – đã nhập trước đó", 0 mới. Hai ảnh mẫu không chồng nhau nên ý "thẻ chồng" chỉ được kiểm bằng vitest |
| TC-015 (+TC-009) | Browser | Đạt (xem ghi chú 1) | Nhập IMG_3225 rồi IMG_3224 cùng lúc: 3225 lưu 6 GD, 3224 hiện hộp "Chọn ngày" cho 5 GD (giờ 20:46, 20:25, 14:17, 14:01, 07:18). Ô ngày gợi ý = hôm nay, min = 13/12 (ngày tiêu đề + 1), max = hôm nay. Trước khi xác nhận DB chưa có 5 mục. Sau "Lưu với ngày này": 5 dòng mang ngày đã chọn, số tiền/số dư khớp ảnh, memo không có "Sao chép". 390px không tràn ngang, 2 nút bấm được |
| TC-016 | Browser | Đạt | "Bỏ qua": dòng có ngày vẫn lưu (7), nhóm chờ không lưu, ảnh 3224 không ghi hash ("Nhập lại ảnh này để chọn ngày"). Chọn cùng ảnh 2 lần trong 1 lần chọn: lần 2 "Ảnh này đã có trong lần chọn", chỉ hỏi ngày 1 lần. Chọn ngày: 5 mới, 1 trùng (dòng có ngày), tổng 12 dòng |
| TC-019 | Manual-iPhone | Chưa chạy | Checklist bên dưới |

## Lỗi
Không có.

## Ghi chú (không phải lỗi)
1. TC-009 (thử lại nhiều ảnh) không tái hiện được bằng ảnh mẫu thật: IMG_3224 vừa chứa nhóm chưa ngày vừa chứa tiêu đề "12 Thg 12", còn IMG_3225 không có mục chưa ngày. Hộp chọn ngày hiện ra là hành vi đúng (giờ 07:18 không xác định được là cùng ngày hay ngày sau). Logic thử lại được kiểm bằng vitest.
2. Khi chưa chọn tài khoản, đoạn hướng dẫn mặc định hiển thị hướng dẫn của Vietcombank (đầu danh sách). Không vi phạm yêu cầu, nhưng có thể gây hiểu nhầm với người dùng BIDV/TCB. Mức Thấp, tuỳ chủ dự án.

Số liệu thật trong ảnh mẫu không được chép vào báo cáo. Dữ liệu trình duyệt là dữ liệu thử, đã dọn; server dev đã dừng, viewport đã trả về desktop.

## Checklist thủ công trên iPhone (TC-019)
- [ ] Thêm vào MH chính, mở app từ icon.
- [ ] Tạo TK BIDV và TK TCB, chọn ảnh từ thư viện ảnh: OCR xong, số liệu khớp ảnh; thời gian chờ chấp nhận được.
- [ ] Ảnh TCB có nhóm chưa ngày: hộp "Chọn ngày" dùng được (bộ chọn ngày iOS, không tràn, nút bấm được).
- [ ] Khi hộp đang hiện, vuốt tắt app rồi mở lại: chọn lại ảnh vẫn nhập được (không bị "Bỏ qua"), chưa có dòng nào của nhóm chờ trong Giao dịch.
- [ ] Nhập lại ảnh đã nhập: "Bỏ qua".
