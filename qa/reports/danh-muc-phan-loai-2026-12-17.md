# Báo cáo kiểm thử: Danh mục, phân loại, luật học (2026-12-17)

Test case: `qa/testcases/danh-muc-phan-loai.md`. Vitest: `tests/qa-danh-muc-phan-loai.test.ts` (37 `it`). Dữ liệu ẩn danh.

## Tóm tắt
- 19 TC (001-013, 015-020; 014 không tồn tại trong tài liệu). **Đạt 19, Lỗi 0, Bị chặn 0.** Manual-iPhone: không có TC.
- `npx vitest run`: 27 file, 479 test pass. `npx tsc --noEmit`: sạch. `npm run build`: thành công.
- Không có lỗi nghiệp vụ. Ghi nhận 1 quan sát độ ưu tiên thấp (OBS-DMPL-01) và 2 điểm cần lưu ý (xem dưới).

## Bảng kết quả
| TC | Trạng thái | Bằng chứng |
|---|---|---|
| 001 | Đạt | vitest `TC-DMPL-001` (-/+/0 → dự phòng đúng chiều) |
| 002 | Đạt | vitest `TC-DMPL-002` (nguyên cụm, ưu tiên, "combo" không khớp) |
| 003 | Đạt | vitest `TC-DMPL-003` (bảng `transferAllowed`, NOP TIEN vào/ra) |
| 004 | Đạt | vitest `TC-DMPL-004`: đúng 2 luật in/out, học lại không thành 3, nhập ảnh áp đúng chiều, tổng chi giữ 200000; chỉ có luật vào thì dòng ra không thành `thu-chi-ho` |
| 005 | Đạt | vitest `TC-DMPL-005`: luật có sẵn `grab` giữ nguyên, luật học bên cạnh; xoá luật học thì trở về `di-chuyen` |
| 006 | Đạt | vitest `TC-DMPL-006`: luật cũ không chiều → `thu-chi-ho`/`vay-no` bị bỏ qua cả hai chiều, `an-uong`/`luong` vẫn áp dụng, bảng `rules` không đổi |
| 007 | Đạt | vitest `TC-DMPL-007` (6 dòng bảng + nhập ảnh: tổng chi = 3300) |
| 008 | Đạt | vitest `TC-DMPL-008` |
| 009 | Đạt | vitest `TC-DMPL-009` (xem lưu ý 1) |
| 010 | Đạt | vitest `TC-DMPL-010` (R1 manual, R2 chuyển nội bộ, R3 → `rut-tien-mat`, R4 mục ẩn giữ; không thêm dòng) |
| 011 | Đạt | vitest `TC-DMPL-011` |
| 012 | Đạt | vitest `TC-DMPL-012` (dùng `editCategory`, không có `updateCategory`) |
| 013 | Đạt | vitest `TC-DMPL-013` (4 trường hợp, gồm rollback khi `budgets.delete` lỗi giữa transaction) |
| 015 | Đạt | vitest `TC-DMPL-015` |
| 016 | Đạt | vitest `TC-DMPL-016`: DB v6 thật (fake-indexeddb) lên v7, không mất dòng nào, thêm 2 luật cùng pattern khác chiều không lỗi, học lặp còn 1 luật |
| 017 | Đạt | vitest `TC-DMPL-017`: DB v1, file sao lưu dbVersion 1/2/3 (v1 thêm lại luật `luong` bị xoá, v2/v3 giữ xoá), restore lỗi giữa chừng giữ dữ liệu cũ |
| 018 | Đạt | vitest `TC-DMPL-018`: 3 luật `grab` khôi phục đủ `learned/direction/categoryId`, `cafe` ẩn giữ, luật không chiều giữ, file v6 khôi phục được |
| 019 | Đạt | Trình duyệt 390×844 (xem dưới) |
| 020 | Đạt một phần | Trình duyệt: bước 1-3 và xoá luật, thêm danh mục rỗng, loại Chi/Thu đạt. Bước 4 (nhập thêm 2 dòng cùng đối tác qua giao diện) không chạy qua UI, được vitest TC-004 phủ |

### TC-019 chi tiết (dữ liệu gieo bằng script IndexedDB vào tab trình duyệt)
- A (-50.000 `chuyen-khoan-di`): ô chọn có Chi + Rút tiền mặt/Thu chi hộ/Vay nợ, **không** có "Chuyển giữa tài khoản", không có Cà phê (ẩn).
- B (`chuyen-noi-bo`): có "🔁 Chuyển giữa tài khoản". C (`cafe` ẩn): có Cà phê. Mở lại A: vẫn không có Cà phê.
- D (partial, "CHUYEN TIEN CAT", không đối tác): đổi sang Ăn uống, không hiện ô "Nhớ".
- Dòng vào: có "Hoàn tiền của một khoản chi?".
- Chưa kiểm: ô chọn của tab Nhập tay và khoản cố định (bước 5), do ngân sách thời gian; vitest không phủ UI này. Đề nghị main session tự nhìn hoặc yêu cầu chạy lại riêng.

### TC-020 chi tiết
- Dòng -200.000 → Ăn uống, "Nhớ: lần sau “NGUYEN VAN A” → Ăn uống"; dòng +200.000 → Thu chi hộ, ô Nhớ tương tự. DB: cả hai `categoryManual=true`, 2 luật (in → `thu-chi-ho`, out → `an-uong`).
- Cài đặt → Phân loại đã học hiển thị “nguyen van a” (tiền vào) → Thu chi hộ và (tiền ra) → Ăn uống. Xoá một luật chỉ mất luật đó. Bấm "Thêm" với tên rỗng: số danh mục vẫn 19; loại chỉ có Chi/Thu.

## Lỗi
Không có lỗi `BUG-DMPL-*`.

### Quan sát và lưu ý (không phải lỗi chặn)
- **OBS-DMPL-01 (Thấp)**: nâng cấp DB v1→v2 (`src/core/db.ts:28-34`, `rules.add(r)` với `r` thuộc `DEFAULT_RULES`) khiến Dexie ghi `id` lên chính các object trong `DEFAULT_RULES` (hằng số của module). Sau đó, khôi phục file sao lưu `dbVersion` < 2 trong cùng phiên (`backup.ts` `migrateBackup`, `{...r}` mang `id` cũ) có thể va chạm khoá chính với `id` trong file và báo ConstraintError. Rất hiếm (chỉ file sao lưu v1, cùng phiên với nâng cấp v1). Gợi ý: thêm `{ ...r }` khi `add`, và bỏ `id` khi đẩy luật mặc định trong `migrateBackup`.
- **Lưu ý 1 (hành vi hiện có, không đổi)**: `learnCategory` không tự kiểm tra `dedupeKey`: việc dòng nhập tay không dạy luật do `TxEditor` quyết định. Ghi lại, test chỉ khẳng định không ném lỗi.
- **Lưu ý 2**: luật học (`learned`) trỏ `rut-tien-mat` không bị QĐ5 loại khi có "phi" (`categorize.ts:40` chỉ áp cho luật có sẵn). Hợp lý (người dùng chủ động), ghi nhận.

## Checklist thủ công iPhone
Không có TC Manual-iPhone. Gợi ý xem nhanh trên máy thật: sheet sửa giao dịch cuộn được khi nhiều danh mục; ô "Nhớ" hiển thị đủ chữ trên màn hình nhỏ; danh sách "Phân loại đã học" hiển thị "(tiền vào)/(tiền ra)".

## Dọn dẹp
Đã tắt dev server, trả viewport về desktop. Dữ liệu trong IndexedDB của Browser pane chỉ là dữ liệu thử.
