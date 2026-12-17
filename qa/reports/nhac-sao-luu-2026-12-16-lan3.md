# Báo cáo kiểm thử lần 3 (kiểm lại có mục tiêu): Nhắc sao lưu (`nhac-sao-luu`) – 2026-12-16

- **Mục đích**: kiểm lại BUG-NHAC-SAO-LUU-04 sau khi sửa, và chạy lại hồi quy các TC giao diện Q5 / Q8 (TC-NSL-040…043, 049…055, 067). Báo cáo lần 2: `qa/reports/nhac-sao-luu-2026-12-16-lan2.md`.
- **Phần sửa được kiểm**: `src/core/backup.ts:138` `dataSignature(txs)` (`count:maxId:sum updatedAt:sum amount`); `src/screens/BackupControls.tsx:26-39` lưu dấu này cùng file "fewer" / "pending" và `useLiveQuery` (`:31`) bỏ file khi dấu sống khác, hiện "Dữ liệu vừa thay đổi. Hãy bấm “Xuất file sao lưu” lại để sao lưu bản mới nhất."
- **Môi trường**: Node 18, vitest 2.1.9; Browser pane 390×844, cấu hình `dev`. Dữ liệu test giả, ẩn danh; không dùng `samples/`.
- **Ảnh bằng chứng**: `qa/reports/nhac-sao-luu-2026-12-16-lan3/` (dữ liệu test giả).

## 1. Tóm tắt

| Hạng mục | Kết quả |
|---|---|
| Kiểm lại BUG-04 (6 tổ hợp: "Vẫn sao lưu" / 📤 × thêm / sửa / xoá) | **6/6 Đạt**, thêm 1 tổ hợp ở Cài đặt (thêm qua "+"): Đạt |
| Hồi quy UI-Browser Q5 / Q8 (13 TC: 040–043, 049–055, 067) | **13/13 Đạt** |
| Không báo nhầm "Dữ liệu vừa thay đổi" | Đạt: xuất thành công (thẻ và Cài đặt), sửa dữ liệu sau khi xuất xong, khôi phục (có / không có file chờ), đóng trình sửa không lưu, thêm giao dịch rồi bấm Xuất ngay (0 / 50 / 200 ms) |
| `npm test` | 11 file, **137 pass / 1 fail** (138). Lỗi duy nhất là test mới `BUG-NHAC-SAO-LUU-05` (lỗi app, cố ý để đỏ). Trước khi thêm test lần 3: 135/135 pass |
| `npx tsc --noEmit` | 0 lỗi (file test QA kiểm thêm bằng tsconfig tạm trong scratchpad: 0 lỗi) |
| `npm run build` | Thành công (PWA precache 17 mục) |
| **BUG-04** | **Đã sửa, đã xác nhận** cho giao dịch (phạm vi đã báo) |
| Lỗi mới | **BUG-NHAC-SAO-LUU-05 (Thấp)**: dấu chỉ tính bảng `transactions`; đổi tài khoản / ngân sách / danh mục khi file đang chờ thì file cũ vẫn được giao |
| Manual-iPhone | 7 TC (057–063) vẫn **chưa chạy**, checklist ở lần 2 mục 5 không đổi; thêm 1 mục ở mục 5 dưới đây |

## 2. Kiểm lại BUG-04 (Browser pane, click chuột thật)

Dữ liệu: 2 tài khoản, 3 giao dịch, `lastBackupAt = T0 − 30D`. Nhánh "Vẫn sao lưu": `lastBackupTxCount = 50`. Nhánh 📤: không có P, `share()` ném `NotAllowedError`. Thay đổi dữ liệu làm bằng giao diện: "+" → "Nhập tay" → Lưu (thêm), mở giao dịch → đổi **chỉ ghi chú** hoặc **chỉ danh mục** (số tiền giữ nguyên) → Lưu (sửa), "Xoá giao dịch" (xoá).

| # | Nhánh | Thay đổi | Sau thay đổi | Xuất lại | Kết quả |
|---|---|---|---|---|---|
| 1 | "Vẫn sao lưu" (thẻ Tổng quan) | thêm Chi 25 000 ₫ | cảnh báo + nút biến mất, hiện dòng "Dữ liệu vừa thay đổi…", `__shared` 0, `lastBackupAt` / P không đổi (ảnh `bug04-the-them-gd-canh-bao-bi-xoa.jpg`) | Xuất → cảnh báo mới "4 giao dịch … (50)", dòng cũ bị xoá → "Vẫn sao lưu (4 giao dịch)" → file 4 giao dịch (có giao dịch mới), P = 4, "✅ Đã sao lưu" | Đạt |
| 2 | "Vẫn sao lưu" (thẻ) | sửa chỉ ghi chú | như #1 | file 4 giao dịch, ghi chú mới | Đạt |
| 3 | "Vẫn sao lưu" (thẻ) | xoá 1 giao dịch | như #1 | cảnh báo "3 giao dịch" → file 3, P = 3 | Đạt |
| 4 | 📤 (thẻ) | thêm Chi 12 000 ₫ | nút 📤 biến mất, có dòng "Dữ liệu vừa thay đổi…", không giao file (ảnh `bug04-nut-chia-se-cho-bi-xoa.jpg`) | SHARE-OK, Xuất → file 4 giao dịch (gồm `id` mới), P = 4 | Đạt |
| 5 | 📤 (thẻ) | sửa chỉ danh mục | như #4 | file 4 giao dịch, danh mục mới | Đạt |
| 6 | 📤 (thẻ) | xoá 1 giao dịch | như #4 | file 3 giao dịch, P = 3 | Đạt |
| 7 | "Vẫn sao lưu" (Cài đặt) | thêm qua "+" (sheet mở trên Cài đặt) | như #1 | file 4 giao dịch, P = 4, "Đã tạo file sao lưu." | Đạt |

Ở mọi tổ hợp: không có file nào được giao trước khi bấm Xuất lại; `lastBackupAt` và `lastBackupTxCount` giữ nguyên cho tới lần xuất mới thành công.

## 3. Hồi quy UI-Browser Q5 / Q8

Dữ liệu nạp bằng Dexie của chính app (`import('/src/core/db.ts')`), đổi tab để render lại; nút bấm bằng `button.click()` trong trang (riêng TC-040 click chuột thật); stub theo mục 4.4 của tài liệu test case.

| TC | Trạng thái | Bằng chứng |
|---|---|---|
| TC-NSL-040 | Đạt | click thật, SHARE-OK: t+1 s thẻ mất, 1 "✅ Đã sao lưu", file 3 giao dịch, P = 3; t+3 s còn; t+6 s ẩn, thẻ không hiện lại |
| TC-NSL-041 | Đạt | NO-SHARE: 1 lượt tải `money-trail-sao-luu.json` (3 giao dịch), thẻ mất, "✅" rồi ẩn sau 6 s, P = 3 |
| TC-NSL-042 | Đạt | Abort / lỗi khác / lỗi tạo file / NotAllowed: không "✅", thẻ còn, `lastBackupAt` = T0 − 30D; chạm 📤 với SHARE-OK: file 3, thẻ mất, có "✅" (không báo nhầm "Dữ liệu vừa thay đổi") |
| TC-NSL-043 | Đạt | "Đã tạo file sao lưu." → "Đã tải file … (3 giao dịch)." (không cảnh báo); khôi phục: chỉ "Đã khôi phục 3 giao dịch."; Tổng quan không "✅", không thẻ |
| TC-NSL-049 | Đạt | (a), (b): chia sẻ ngay, "Đã tạo file sao lưu.", P = 3 (số), `confirm` 0 lần |
| TC-NSL-050 | Đạt | thẻ và Cài đặt: đúng chữ cảnh báo, 2 nút; Huỷ không xuất, settings không đổi; bấm lại hiện lại |
| TC-NSL-051 | Đạt | "Vẫn sao lưu" → file 3, P = 3, thẻ mất, "✅"; Cài đặt xuất lại không cảnh báo |
| TC-NSL-052 | Đạt | 50/50 → 50, 50/51 → 51 (chia sẻ ngay); 50/49 và 2/1 cảnh báo đúng chữ và nút "(49 giao dịch)" / "(1 giao dịch)"; không P/1 → P = 1; `confirm` 0 |
| TC-NSL-053 | Đạt | (a) và (b): đúng 1 dòng "Chưa có giao dịch nào…" sau 2 lần bấm; `__dl` 0, `__blobs` 0; settings không đổi / không tạo khoá |
| TC-NSL-054 | Đạt | Abort / lỗi khác / NotAllowed sau "Vẫn sao lưu": P = 50, `lastBackupAt` không đổi; FILE-FAIL báo ngay ở lần bấm đầu; bấm lại cảnh báo hiện lại; chạm 📤 (SHARE-OK): file 3, P = 3 |
| TC-NSL-055 | Đạt | NO-SHARE: cảnh báo, Huỷ, rồi "Vẫn sao lưu" → 1 lượt tải (3 giao dịch), "Đã tải file … (3 giao dịch).", P = 3 |
| TC-NSL-067 | Đạt | (a) cảnh báo chờ → khôi phục 5: cảnh báo mất, không tự giao, P = 5, chỉ "Đã khôi phục 5 giao dịch." (không có "Dữ liệu vừa thay đổi"); xuất: file 5. (b) 📤 chờ → khôi phục: nút mất; xuất: file 5, P = 5. (c) huỷ khôi phục: vẫn 3, cảnh báo bị xoá (chấp nhận), xuất → "Vẫn sao lưu" → file 3 |

### 3.1 Vitest bổ sung (`tests/qa-nhac-sao-luu.test.ts`, khối "lần 3")

| Test | Trạng thái |
|---|---|
| `TC-NSL-067 [lần 3 – BUG-04] dataSignature: khớp giữa file và dữ liệu sống; đổi khi thêm / sửa / xoá; không đổi khi chỉ đọc hay xuất` – dấu của `createBackup` = dấu sống; không đổi sau `createBackup` và ghi `lastBackupAt` / P; đổi khi `addManual`, sửa chỉ ghi chú + danh mục, xoá, xoá + thêm bản giống hệt (cùng số lượng, cùng tổng tiền), `mergeAccounts` | Đạt |
| `TC-NSL-067 [lần 3 – BUG-04] khôi phục đổi dấu dữ liệu … và đặt P đúng` | Đạt |
| `BUG-NHAC-SAO-LUU-05 dấu dữ liệu dùng để bỏ file tạo sẵn phải đổi khi tài khoản / ngân sách / danh mục đổi` | **Lỗi** (lỗi app, để đỏ có chủ đích) |

## 4. Lỗi

### BUG-NHAC-SAO-LUU-04 – **Đã sửa, đã xác nhận**
File tạo sẵn ("Vẫn sao lưu" / 📤) không còn được giao sau khi giao dịch bị thêm / sửa / xoá; người dùng được báo bấm Xuất lại; xuất lại giao đúng dữ liệu hiện có. Không có hồi quy ở các TC Q5 / Q8.

### BUG-NHAC-SAO-LUU-05 – File tạo sẵn vẫn được giao sau khi đổi tài khoản / ngân sách / danh mục (phần còn lại của BUG-04)
- **Mức độ**: **Thấp**. Giao dịch (dữ liệu chính) đã an toàn. Nhưng file vừa lưu (thường "Thay thế" bản cũ) mang cấu hình cũ trong khi app ghi "đã sao lưu": khôi phục file đó sẽ mất tài khoản / danh mục / ngân sách vừa thêm hoặc sửa. Đổi **số dư ban đầu** của tài khoản thì số dư ví sau khi khôi phục bị sai (có thể coi là Trung bình nếu chủ dự án xem số dư là dữ liệu chính). Cần đúng chuỗi thao tác: đang có cảnh báo "ít hơn" hoặc nút 📤, rồi sửa cấu hình trên cùng màn hình.
- **TC liên quan**: TC-NSL-067 (quy tắc "không có file nào được giao chứa dữ liệu khác với dữ liệu đang có trong IndexedDB tại thời điểm giao"), Q8-6, BR-NSL-13.
- **Tái hiện** (Browser pane 390×844, click thật):
  1. 3 giao dịch, `lastBackupTxCount = 50`, ngân sách "Tổng chi" 3 000 000, tiền mặt số dư ban đầu 500 000.
  2. "⚙️ Cài đặt" → "⬆️ Xuất file sao lưu" → hiện cảnh báo "⚠️ Bản này có 3 giao dịch, ít hơn lần sao lưu trước (50)…".
  3. Cùng màn hình: sửa ngân sách "Tổng chi" thành 2 000 000 (rời ô); chạm "Tiền mặt" → "Số dư lúc thêm vào app" 600 000 → Lưu.
  4. Bấm "Vẫn sao lưu (3 giao dịch)".
- **Thực tế**: cảnh báo không bị bỏ, không có dòng "Dữ liệu vừa thay đổi"; file được giao có `budgets` = 3 000 000 và tiền mặt `initialBalance` = 500 000 (IndexedDB: 2 000 000 và 600 000); `lastBackupAt = now`, P = 3, "Đã tạo file sao lưu.". Nhánh 📤 giống hệt (kiểm thêm: đổi số dư, ngân sách, thêm danh mục khi nút 📤 đang chờ → chạm 📤 → file không có các thay đổi đó, danh mục mới không có trong file).
- **Mong đợi**: như BUG-04, file tạo sẵn bị bỏ khi **bất kỳ** dữ liệu nào trong file đổi.
- **Nguyên nhân gốc**:
  - `src/core/backup.ts:27` – file sao lưu gồm 7 bảng (`transactions, categories, rules, budgets, settings, images, accounts`).
  - `src/core/backup.ts:138-148` – `dataSignature` chỉ nhận và tính trên `Transaction[]`.
  - `src/screens/BackupControls.tsx:31` – dấu sống chỉ đọc `db.transactions`; `:75` dấu của file cũng chỉ tính trên `backup.data.transactions`.
  - Các thao tác không chạm `transactions` nhưng chạy khi `BackupControls` còn mounted: `src/screens/Settings.tsx:21-25` (ngân sách), `:27-33` (thêm danh mục), `:99` (xoá luật đã học); `src/screens/AccountSheet.tsx:48-55` (sửa / thêm tài khoản; sheet mở bằng `src/App.tsx:95` nên Cài đặt và Tổng quan vẫn mounted).
- **Gợi ý sửa**: tính dấu trên mọi bảng có trong file trừ `settings` (để `markBackedUp` / snooze không làm bỏ file), ví dụ thêm vào chuỗi: số dòng + một hash rẻ (`JSON.stringify` rồi cộng mã ký tự, hoặc tổng `initialBalance` + tên) của `accounts`, `budgets`, `categories`, `rules`, `images` (số dòng); `useLiveQuery` đọc các bảng này để tự chạy lại khi chúng đổi. Hoặc đơn giản hơn: `useLiveQuery` trả về một bộ đếm tăng mỗi khi bất kỳ bảng nào (trừ `settings`) đổi. Cập nhật test `BUG-NHAC-SAO-LUU-05` theo API mới nếu đổi chữ ký hàm, giữ nguyên kỳ vọng.

### Quan sát (không phải lỗi)
- Sửa `createdAt` lúc mở app (`reminder.ts:47`) không đổi `updatedAt` nên không làm bỏ file tạo sẵn; không ảnh hưởng vì chỉ chạy lúc mở app và trong khôi phục (khôi phục đã tự xoá file chờ).
- Dấu dùng tổng `updatedAt`: nếu đồng hồ máy lùi đúng lúc sửa thì về lý thuyết hai lần sửa có thể triệt tiêu; trên thực tế không đáng kể.

## 5. Checklist iPhone

Giữ nguyên checklist ở `qa/reports/nhac-sao-luu-2026-12-16-lan2.md` mục 5 (TC-NSL-057…063, chưa chạy). Thay mục "(đề xuất, BUG-04)" bằng:

- [ ] **(BUG-04, kiểm lại)** Có cảnh báo "ít hơn" trong thẻ ở Tổng quan → "+" → nhập tay 1 khoản → về Tổng quan: cảnh báo đã mất, thấy "Dữ liệu vừa thay đổi. Hãy bấm “Xuất file sao lưu” lại…" → bấm Xuất → "Vẫn sao lưu" → bảng Chia sẻ mở **ngay** → Lưu vào Tệp (Thay thế) → mở file (hoặc khôi phục thử trên máy khác): có khoản vừa nhập.
