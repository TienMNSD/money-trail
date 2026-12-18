# Báo cáo kiểm thử: Nhập lại ảnh đã nhập (2026-12-18)

Nguồn: `qa/testcases/nhap-lai-anh.md` (BA: `qa/ba/nhap-lai-anh.md`, áp dụng "Quyết định cuối" và "Bổ sung sau review").

## Tóm tắt
- Tổng 10 TC: **Đạt 9 / Lỗi 1 / Bị chặn 0 / Chưa chạy (manual) 0**. (TC-006 có 3 ca con, 2 đạt, 1 lỗi.)
- Toàn bộ vitest: 634 test, 633 đạt, 1 lỗi (chính là test QA của BUG-NLA-01, giữ đỏ có chủ đích). `npx tsc --noEmit`: sạch. `npm run build`: thành công.
- Không còn test cũ nào mong đợi ảnh bị chặn theo hash (đã grep `tests/qa-*.test.ts`).
- Trình duyệt 390x844, ảnh `samples/IMG_3200.PNG` chỉ dùng cục bộ, `window.confirm` được thay bằng bản ghi kịch bản. Đã xoá IndexedDB `money-trail`, trả viewport về desktop, tắt dev server.

## Kết quả
| TC | Trạng thái | Bằng chứng |
|---|---|---|
| TC-RIMG-001 VCB có giây | Đạt | `tests/qa-nhap-lai-anh.test.ts` "TC-RIMG-001" |
| TC-RIMG-002 Techcombank (phút) | Đạt | "TC-RIMG-002" (hai dòng cùng phút khác số dư không gộp) |
| TC-RIMG-003 Bộ đọc chung / dán chữ | Đạt | "TC-RIMG-003" (số TK che không lưu) |
| TC-RIMG-004 Nhập lại không xoá gì | Đạt | "TC-RIMG-004" (cả không có và có `reread`, `dropStored`; `images` giữ 1 bản ghi, `importedAt` ghi đè) |
| TC-RIMG-005 Hồi quy a/b/c | Đạt | "TC-RIMG-005 a, b, c" |
| TC-RIMG-006 Đọc lại bị từ chối | **Lỗi** | Ca "số TK khác, các dòng đều đã có" không bị từ chối (BUG-NLA-01). Ca "số khác có dòng mới" và "lẫn hai số" đạt: ném lỗi, DB và `images` không đổi |
| TC-RIMG-007 Hạn chế đã biết (cặp chuyển nội bộ) | Đạt | Vế A thêm lại, không `transferPeer`, không `chuyen-noi-bo`, không có `transferPeer` mồ côi. Ghi nhận là hành vi đã biết, không phải lỗi |
| TC-RIMG-008 Hộp hỏi / trùng trong lần chọn | Đạt | Chọn lại ảnh đã nhập: `confirm` gọi đúng 1 lần, nội dung "Ảnh “IMG_3200.PNG” đã nhập trước đó (18/12/2026). Vẫn nhập lại?" + dòng giải thích. Chọn cùng ảnh 2 lần: `confirm` 1 lần, file thứ hai "Ảnh này đã có trong lần chọn" |
| TC-RIMG-009 Huỷ thì bỏ qua | Đạt | Trạng thái "Bỏ qua / Ảnh này đã nhập trước đó (đã bỏ qua)", không có "Đang đọc", `0 mới 0 bổ sung 0 trùng`; số giao dịch, tổng và `images.importedAt` không đổi |
| TC-RIMG-010 Đồng ý thì OCR lại | Đạt | Xoá 1 dòng qua giao diện (4 thành 3). Nhập lại + OK: "1 mới, 3 trùng (bỏ qua)", dòng đã xoá quay lại, số dòng 4 và tổng đúng như ban đầu, không có "Vẫn thêm". Lần 3: hộp hỏi lại hiện, "Không có giao dịch mới (4 đã có)", "0 mới, 4 trùng" |

Lưu ý nhỏ (không tính lỗi): hộp hỏi ghi tên file và ngày nhập, không đúng nguyên văn "Ảnh này đã nhập trước đó. Vẫn nhập lại?" trong TC; khớp mô tả của phiên chính.

## Lỗi
### BUG-NLA-01 – Trung bình – Đọc lại ảnh: số TK khác không bị từ chối khi mọi dòng đều "đã có"
- TC: TC-RIMG-006 (BR-RIMG-02). Test: `TC-RIMG-006 ... different account number (same rows) is rejected`.
- Tái hiện: tài khoản VCB số …3344 đã nhập 3 dòng. Gọi `importParsed(db, parsedCủaSốKhác, id, { reread: true })` với cùng 3 dòng nhưng số TK khác (5566778899).
- Thực tế: trả về `{ added: [], duplicates: 3 }`, không ném lỗi. Trên giao diện: nhánh đọc lại không từ chối, hiện "Không có giao dịch mới (n đã có)" và ghi lại `images` (hash). Mong đợi: từ chối "Ảnh này là của tài khoản …, nhưng bạn đang chọn …. Không có gì được lưu."
- Nguyên nhân gốc: `src/core/importer.ts:145` chạy `dropStored` trước khi `importChecked` (kiểm số TK, dòng 160-190); khi mọi dòng bị loại thì không bao giờ tới bước kiểm. Giao diện có cùng thứ tự: `src/screens/ImportSheet.tsx:183-189` (`dropStored` rồi `images.put`), `confirmNumber` (dòng 70-76) chỉ hỏi khi tài khoản chưa có số.
- Ảnh hưởng: không mất/sai dữ liệu giao dịch; chỉ nuốt cảnh báo chọn nhầm tài khoản và ghi lại hash. Điều kiện hẹp (cùng hash ảnh nhưng số TK tài khoản đã đổi, hoặc dòng vô tình khớp rộng).
- Gợi ý: kiểm số TK (phần của `importChecked`) trước `dropStored`, hoặc gọi kiểm đó trong `ImportSheet` trước nhánh `before`. Với `importParsed` thì chuyển `dropStored` vào sau `importChecked`-validation.

### Quan sát (thấp, không tính lỗi)
- Sau lần đọc lại có dòng mới, `images.found` bị ghi bằng số dòng còn lại (1) thay vì tổng dòng của ảnh (4): `ImportSheet.tsx` `images.put({... found: parsed.length})` sau khi `parsed = keep`. Lần đọc lại tiếp theo ghi lại 4. Chỉ là số thống kê.

## Checklist thủ công trên iPhone
- [ ] Chọn lại ảnh đã nhập từ Thư viện ảnh: hộp "Vẫn nhập lại?" hiện đúng một lần, bấm Huỷ thì ảnh được bỏ qua, không thấy OCR chạy.
- [ ] Bấm OK: OCR chạy xong, chỉ giao dịch đã xoá quay lại, các giao dịch còn lại tính "trùng (bỏ qua)".
- [ ] Chọn 2 lần cùng một ảnh trong một lần chọn nhiều ảnh: không có hộp hỏi lần hai.
- [ ] Hộp `confirm()` hiển thị đủ nội dung (dài hơn bình thường) trong PWA đã thêm vào màn hình chính.

## Lần chạy lại (sau khi sửa BUG-NLA-01 và quan sát `images.found`)
- `npx vitest run`: 35 file, **634/634 đạt** (test BUG-NLA-01 "different account number (same rows) is rejected" nay xanh). `npx tsc --noEmit` sạch, `npm run build` thành công.
- Trình duyệt 390x844 (ảnh `samples/IMG_3200.PNG` cục bộ, `confirm` giả lập), hai tài khoản VCB thử: A chưa có số (học số từ ảnh), B có số khác.
  - **TC-RIMG-010 đạt**: xoá 1 dòng (4 thành 3), đọc lại vào A + OK: "1 mới, 3 trùng (bỏ qua)", số dòng 4, tổng như ban đầu. `images.found` giờ là 4 (tổng dòng của ảnh), quan sát cũ đã hết.
  - **Kiểm thêm (BUG-NLA-01) đạt**: chọn lại ảnh đó vào tài khoản B (số khác): hiện hộp "Vẫn nhập lại?", OK thì báo lỗi "Ảnh này là của tài khoản •••2296 (“VCB A”), nhưng bạn đang chọn “VCB B” … Không có gì được lưu." Số dòng, tổng, `images` (`importedAt`, `found`) không đổi.
- Kết luận cuối: **10/10 TC đạt, BUG-NLA-01 đã đóng**. Đã xoá dữ liệu thử, trả viewport desktop, tắt dev server.
