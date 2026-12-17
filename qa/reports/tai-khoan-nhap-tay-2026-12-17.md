# Báo cáo kiểm thử: Tài khoản, nhập tay, chuyển tiền, Vay nợ (ACC) – 17/12/2026

Test case: `qa/testcases/tai-khoan-nhap-tay.md` | BA: `qa/ba/tai-khoan-nhap-tay.md` | Test tự động: `tests/qa-tai-khoan-nhap-tay.test.ts`

## Lần chạy lại (sau khi sửa BUG-ACC-01, BUG-ACC-02)
- `npx vitest run`: **442/442 pass** (26 file), gồm TC-ACC-001 nay xanh (BUG-ACC-01 đã sửa). `npx tsc --noEmit` sạch, `npm run build` thành công.
- Trình duyệt 390×844, đúng các bước cũ: Chi, tài khoản "VCB phụ", chọn "Rút tiền mặt", gõ 12k, đổi sang "Tiền mặt" → danh mục bị bỏ chọn và **Lưu khoá** (trước đó Lưu bật). Chiều Thu: "Nộp tiền mặt" ở VCB phụ rồi đổi sang "Tiền mặt" → bỏ chọn, Lưu khoá. **BUG-ACC-02 đã sửa, cả hai chiều.**
- Hồi quy TC-ACC-018 qua ManualForm: Vay nợ + tên "Nam" vẫn lưu `person:'Nam'`, −12.000 trên tiền mặt. TC-ACC-019 đi qua TxEditor, không bị ảnh hưởng nên không chạy lại.
- Kiểm tra phía lõi `addManual` từ chối danh mục transfer không hợp: chỉ xác nhận qua toàn bộ vitest xanh, tôi chưa viết test riêng.
- Kết luận lần chạy lại: 20 Đạt, 0 Lỗi, 1 Chưa chạy (TC-ACC-021, manual). Hai lỗi bên dưới đều **Đã sửa**.

## Tóm tắt (lần chạy đầu)
- Tổng 21 TC: **Đạt 19, Lỗi 1 (TC-ACC-001, mức Thấp), Chưa chạy (manual) 1 (TC-ACC-021)**, Bị chặn 0.
- TC-ACC-018 đạt về từng bước của test case, nhưng khi thăm dò thêm phát hiện **1 lỗi Nghiêm trọng ngoài TC** (BUG-ACC-02).
- `npx vitest run`: 438 pass, 1 fail (chính là TC-ACC-001 để đỏ có chủ ý); 24/25 file pass. `npx tsc --noEmit`: sạch. `npm run build`: thành công.
- Vitest: 16 test (TC 001, 002, 004–013, 015, 016, 017, 020). Trình duyệt 390×844: TC 003, 014, 018, 019.

## Kết quả
| TC | Trạng thái | Bằng chứng |
|---|---|---|
| TC-ACC-001 | **Lỗi** | `it('TC-ACC-001 …')`: `createAccount` với tên toàn khoảng trắng vẫn tạo tài khoản (xem BUG-ACC-01). Các phần khác (cash duy nhất, không xoá được cash, `acc-…`, số 12-34-56 → 123456, "123" → không lưu số, order) đạt |
| TC-ACC-002 | Đạt | `it('TC-ACC-002 …')` (số đầy đủ, số cuối 9012, số 55556666, sửa lại số của chính mình, 3 chữ số) |
| TC-ACC-003 | Đạt | Trình duyệt: số "123" khoá Lưu + chữ gợi ý; số của A báo "thuộc tài khoản “VCB chính”", B không đổi; đổi số A → hộp xác nhận (Huỷ: số giữ nguyên; Đồng ý: thành 99998888); Thêm tài khoản "123" khoá Lưu |
| TC-ACC-004 | Đạt | `it('TC-ACC-004 …')` |
| TC-ACC-005 | Đạt | `it('TC-ACC-005 …')` (lọc `!hidden` giống Home.tsx/ManualForm.tsx) |
| TC-ACC-006 | Đạt | `it('TC-ACC-006 …')` DB y hệt sau 3 lần bị từ chối |
| TC-ACC-007 | Đạt | `it('TC-ACC-007 …')` gồm cả atomic (làm `accounts.delete` ném lỗi ở bước cuối → DB nguyên vẹn) |
| TC-ACC-008 | Đạt | `it('TC-ACC-008 …')` p1/p2/p3, initialBalance 1.300.000 |
| TC-ACC-009 | Đạt | `it('TC-ACC-009 …')` nâng cấp v3, danh mục ẩn/đổi tên giữ nguyên |
| TC-ACC-010 | Đạt | `it('TC-ACC-010 …')` |
| TC-ACC-011 | Đạt | `it('TC-ACC-011 …')` (`transferAllowed` + bộ lọc ô chọn của ManualForm loại `chuyen-noi-bo`) |
| TC-ACC-012 | Đạt | `it('TC-ACC-012 …')` |
| TC-ACC-013 | Đạt | `it('TC-ACC-013 …')` (sửa tiền/giờ qua `syncTransferPeer`, xoá cả hai, cặp ảnh có `transferPeer`, cặp cũ giữ hành vi cũ) |
| TC-ACC-014 | Đạt | Trình duyệt: vế chuyển chỉ hiện "Chuyển giữa tài khoản" + chữ "Sửa số tiền hoặc thời gian sẽ sửa cả dòng bên kia"; 450k → vế kia −450.000; confirm "Xoá lần chuyển này? Cả hai dòng … sẽ bị xoá"; Huỷ giữ cả hai, Đồng ý xoá cả hai; cặp cũ: xoá một vế |
| TC-ACC-015 | Đạt | `it('TC-ACC-015 …')` cash 250.000, B 4.850.000, Thu/Chi 0 |
| TC-ACC-016 | Đạt | `it('TC-ACC-016 …')` B 4.950.000, B2 900.000 |
| TC-ACC-017 | Đạt | `it('TC-ACC-017 …')`. Ghi nhận: dòng `vay-no` không có person không làm hỏng người khác (xem Ghi nhận 2) |
| TC-ACC-018 | Đạt (+ lỗi ngoài TC) | Trình duyệt: 1) khoá khi trống/"0"; 2) "50k"=50.000, "1,5tr"=1.500.000, "1.5"=15 (đúng ghi nhận); 3) Vay nợ rỗng/khoảng trắng khoá Lưu; 4) lưu `person:'Nam'`, −1.500.000; 5) cash không có Rút/Nộp/Chuyển nội bộ, VCB phụ có "Rút tiền mặt"; 6) "Nhập tiếp" giữ tài khoản/danh mục/giờ, xoá tiền + ghi chú; 7) ô "Sang" không liệt kê tài khoản nguồn. Lỗi ngoài TC: BUG-ACC-02 |
| TC-ACC-019 | Đạt | Trình duyệt: "0" khoá Lưu; "70k" → −70.000; Vay nợ trống tên khoá, "Nam" lưu `vay-no`/`person`/`categoryManual`; về Ăn uống → person bị xoá; đổi giờ → `dateGuessed:false`, tài khoản và chiều tiền giữ |
| TC-ACC-020 | Đạt | `it('TC-ACC-020 …')` |
| TC-ACC-021 | Chưa chạy (Manual-iPhone) | Xem checklist |

## Lỗi

### BUG-ACC-02 [ĐÃ SỬA, xác nhận lại 17/12] – Nghiêm trọng (giấu chi tiêu): Nhập tay đổi tài khoản sau khi chọn danh mục, danh mục không hợp lệ vẫn được lưu
- TC liên quan: TC-ACC-011, TC-ACC-018 (BR-ACC-12). Phát hiện khi thăm dò, không phải bước của test case.
- Tái hiện: Nhập tay → tab Chi → tài khoản "VCB phụ" (ngân hàng) → chọn "Rút tiền mặt" → gõ 12k → đổi ô Tài khoản sang "Tiền mặt". Danh sách danh mục không còn "Rút tiền mặt" nhưng `cat` vẫn là `rut-tien-mat`, nút **Lưu vẫn bật**. Lưu → giao dịch `{accountId:'cash', source:'cash', categoryId:'rut-tien-mat', amount:-12000}`.
- Thực tế: một khoản chi tiền mặt mang danh mục kind `transfer` nên **bị loại khỏi Chi/ngân sách/báo cáo**, và không có đối ứng nạp vào tài khoản khác. Mong đợi: danh mục không thuộc ô chọn của tài khoản hiện tại thì phải bị bỏ chọn (hoặc Lưu bị khoá). Tương tự chiều Thu với `nop-tien-mat` rồi đổi sang tiền mặt.
- Nguyên nhân gốc: `src/screens/ManualForm.tsx:89` `onChange={(e) => setAccountId(e.target.value)}` không `setCat(null)`; `valid` (ManualForm.tsx:31-34) chỉ kiểm `!!cat`, không kiểm `transferAllowed`. (`RecurringSheet.tsx:94` đã làm đúng: `setAccountId(...); setCat(null)`.)
- Gợi ý sửa: reset `cat` khi đổi tài khoản nếu danh mục không còn hợp lệ (hoặc luôn `setCat(null)` như RecurringSheet), và/hoặc thêm kiểm `transferAllowed` trong `valid`/`save`. Nên bảo vệ cả ở `addManual` (từ chối `rut-tien-mat`/`nop-tien-mat` cho tài khoản `cash`).

### BUG-ACC-01 [ĐÃ SỬA, TC-ACC-001 xanh] – Thấp: `createAccount` không từ chối tên rỗng / toàn khoảng trắng
- TC liên quan: TC-ACC-001 (test `TC-ACC-001` đang đỏ).
- Tái hiện: `createAccount(db, {bankId:'vcb', name:'   ', initialBalance:0})` trả về tài khoản có `name:''`, không ném lỗi.
- Ảnh hưởng thực tế thấp: giao diện đã chặn (`AccountSheet.tsx:35` `valid` yêu cầu `name.trim()`), nên chỉ lộ ra nếu gọi từ chỗ khác.
- Nguyên nhân gốc: `src/core/accounts.ts` hàm `createAccount` chỉ `a.name.trim()` mà không kiểm rỗng.
- Gợi ý sửa: ném `Error('Nhập tên tài khoản.')` khi tên sau trim rỗng. Hoặc, nếu chủ dự án coi lớp lõi không cần kiểm, đổi kỳ vọng của TC-ACC-001 (và bỏ test đỏ).

## Ghi nhận (không phải lỗi)
1. "1.5" trong ô số tiền = 15 ₫ (dấu chấm là phân cách nghìn kiểu VN), đúng ghi nhận ở TC-018.
2. `loanBalances` gom dòng `vay-no` không có person vào người tên rỗng `''`: nếu số dư khác 0 sẽ hiện một dòng tên trống trong Sổ nợ. Form chặn nên chỉ xảy ra với dữ liệu cũ/backup; cân nhắc lọc hoặc gắn nhãn "Không tên".
3. Cặp chuyển cũ không có `transferPeer`: sửa số tiền một vế không đổi vế kia (đúng hành vi cũ đã định).
4. Dữ liệu trình duyệt đã dùng là bản giả ẩn danh (tên "VCB chính", số `0123456789012` giả); không dùng dữ liệu thật trong `samples/`.

## Checklist kiểm thử thủ công trên iPhone (TC-ACC-021, P3)
Điều kiện: app đã Thêm vào MH chính, có 2 tài khoản cùng ngân hàng.
- [ ] Mở Nhập tay, xoá ô ngày giờ (nếu iOS cho phép): nút Lưu khoá.
- [ ] Xoá một vế chuyển nhập tay: hộp xác nhận hiện được (nói rõ xoá cả hai); Huỷ không đổi gì, Đồng ý xoá cả hai.
- [ ] Gộp hai tài khoản: hộp xác nhận/kết quả hiện được ở chế độ màn hình chính.
- [ ] Sửa số TK của tài khoản có giao dịch ảnh: hộp xác nhận cảnh báo hiện được, Huỷ không đổi.
- [ ] Gõ "50k", "1,5tr" bằng bàn phím số của iPhone (ô `inputMode="decimal"` có thể không có chữ k/t/r): kiểm tra có gõ được.
