# Báo cáo kiểm thử lần 2: Nhắc sao lưu (`nhac-sao-luu`) – 2026-12-16

- **Test case**: `qa/testcases/nhac-sao-luu.md` (67 TC, đã cập nhật theo BA mục 9.1) · **BA**: `qa/ba/nhac-sao-luu.md` (mục 9 và 9.1).
- **Phiên bản**: money-trail 0.1.0, Dexie v5, file sao lưu `FORMAT = 1`. Code đã có Q5 / Q7 / Q8: `src/core/reminder.ts` (`isValidCreatedAt`, `oldestCreatedAt`, `repairCreatedAt`, `exportDecision`), `src/core/backup.ts` (`restoreBackup` gọi `repairCreatedAt` và ghi `lastBackupTxCount`), `src/screens/BackupControls.tsx` (cảnh báo ngay dưới nút, chặn 0 giao dịch), `src/screens/Home.tsx` ("✅ Đã sao lưu" 4 giây), `src/App.tsx:47` (sửa `createdAt` lúc mở app).
- **Môi trường**: Node 18.20.8, vitest 2.1.9 (`environment: node`, fake-indexeddb); Browser pane 390×844, cấu hình `dev` (`vite --port 5173`). Dữ liệu test giả, ẩn danh (`0123456789012`, `NGUYEN VAN A`), không dùng `samples/`.
- **Test tự động**: `tests/qa-nhac-sao-luu.test.ts` (24 `it()`, không còn `it.todo`).
- **Ảnh bằng chứng**: `qa/reports/nhac-sao-luu-2026-12-16-lan2/` (chỉ dữ liệu test giả).
- Báo cáo lần 1 giữ nguyên: `qa/reports/nhac-sao-luu-2026-12-16.md`.

## 1. Tóm tắt

| Hạng mục | Lần 1 (63 TC) | **Lần 2 (67 TC)** |
|---|---|---|
| Đạt | 41 | **60** |
| Lỗi | 12 (đều là yêu cầu mới Q5/Q7/Q8 chưa làm) | **0** |
| Bị chặn | 3 (048, 052, 056: chờ chốt yêu cầu) | **0** |
| Chưa chạy (Manual-iPhone) | 7 (057–063) | **7** (057–063) |
| `npm test` | 10 file, 123 pass + 1 todo | **11 file, 134/134 pass** (trước khi sửa file test QA: 129 pass + 1 todo) |
| `npx tsc --noEmit` | 0 lỗi | **0 lỗi** (file test QA kiểm thêm bằng tsconfig tạm: 0 lỗi) |
| `npm run build` | Thành công | **Thành công** (PWA precache 17 mục) |
| Lỗi mở | BUG-01 (Cao), BUG-02 (Cao), BUG-03 (Thấp) | **BUG-04 (Trung bình)** – lỗi mới, tìm khi kiểm thăm dò |

Phân loại 67 TC: Unit 14 (đạt 14), Integration 8 (đạt 8), UI-Browser 38 (đạt 38), Manual-iPhone 7 (chưa chạy).

**So với lần 1**:
- BUG-NHAC-SAO-LUU-01 (Q7, `createdAt` hỏng) – **đã sửa**: TC-044, 045, 046 chuyển từ Lỗi sang Đạt; 048, 064, 065, 066 (mới / hết bị chặn) đạt.
- BUG-NHAC-SAO-LUU-02 (Q8, xuất ít giao dịch hơn / 0 giao dịch) – **đã sửa**: TC-049, 050, 051, 053, 054, 055 chuyển sang Đạt; 052, 056, 067 đạt.
- BUG-NHAC-SAO-LUU-03 (Q5, không có xác nhận khi xuất từ thẻ) – **đã sửa**: TC-040, 041, 042 đạt; "✅ Đã sao lưu" hiện 29–80 ms sau lần bấm, nhìn thấy trong khung 390×844, tự ẩn sau đúng 4,0 giây.
- Không có hồi quy ở 41 TC đã đạt lần 1.
- **Lỗi mới BUG-NHAC-SAO-LUU-04**: file đã tạo sẵn (cảnh báo "ít hơn" hoặc nút 📤) có thể được giao đi sau khi dữ liệu đã đổi, trong khi app vẫn ghi "đã sao lưu". Tìm bằng kiểm thử thăm dò, vi phạm quy tắc chung nêu trong kết quả mong đợi của TC-067 ("không có file nào được giao chứa dữ liệu khác với dữ liệu đang có trong IndexedDB tại thời điểm giao").

## 2. Bảng kết quả

Cách thao tác trong Browser pane: dữ liệu nạp thẳng vào IndexedDB `money-trail` rồi tải lại trang; `navigator.share` / `canShare` / `confirm` / `File` / `Date.now` / `URL.createObjectURL` được giả lập theo mục 4.4 của tài liệu test case. Các nút chính (xuất trong thẻ và ở Cài đặt, "Để sau", "Huỷ", "Vẫn sao lưu", 📤, đổi tab, xoá giao dịch, nhập tay) được bấm bằng **click chuột thật**; các vòng lặp nhiều biến thể (TC-044/045, 052, 053, 054, 066, 067) dùng `button.click()` trong trang (cùng sự kiện click của React). Chọn file khôi phục dùng `DataTransfer` + sự kiện `change` (không mở được hộp chọn file).

### 2.1 Unit / Integration (vitest – `tests/qa-nhac-sao-luu.test.ts`)

| TC | Trạng thái | Bằng chứng |
|---|---|---|
| TC-NSL-001 … 013 | Đạt | 13 `it()` như lần 1, không đổi |
| TC-NSL-014 | Đạt | `TC-NSL-014 …` – giờ tính `firstDataAt` bằng `oldestCreatedAt(all, Date.now())` như `Home.tsx:39` |
| TC-NSL-015 … 018 | Đạt | như lần 1 |
| TC-NSL-047 | Đạt | `TC-NSL-047 khôi phục file có createdAt hỏng …` – #1 (thiếu) và #2 (+300 ngày) thành số trong `[t, t2]` ngay trong `restoreBackup`; #3 giữ nguyên; `oldestCreatedAt` = #3. (Lần 1 chỉ đạt nhờ `lastBackupAt`; lần này kiểm đúng Q7-3.) |
| TC-NSL-056 | Đạt | `TC-NSL-056 …` – file mang `lastBackupTxCount = 50`; khôi phục A / B (bỏ khoá) đều cho 3 (không phải 50, không phải 10); khôi phục lỗi (trùng `id`) giữ 10 và 1 giao dịch. Thay `it.todo` của lần 1. |
| TC-NSL-064 | Đạt | `TC-NSL-064 …` – 14 giá trị: 11 dòng hỏng (thiếu, `null`, `NaN`, `Infinity`, `'abc'`, chuỗi chữ số, `0`, `-5`, 31/12/2019, `now+1D+1`, `now+300D`) → `now`; 02/01/2020, `now−100D`, `now+1D` giữ nguyên; các trường khác, `accounts`, `settings` không đổi; chạy lại sau 10 ngày: 0 dòng đổi; 2 000 hợp lệ + 5 thiếu: đúng 5 dòng đổi. |
| TC-NSL-065 | Đạt | `TC-NSL-065 …` – kiểm **trực tiếp** `oldestCreatedAt` (đã tách khỏi `Home.tsx`), 8 dòng của bảng; `[undefined, NaN]` → `null` (không `NaN`), `backupReminder` → `null`; thêm ranh giới `isValidCreatedAt` (`now+1D` hợp lệ, `now+1D+1` hỏng). |
| (bổ sung) TC-NSL-052 / 053 | Đạt | `TC-NSL-052 [bổ sung vitest] exportDecision …`, `TC-NSL-053 [bổ sung vitest] …` – hàm thuần sau các TC giao diện: 50/50, 51/50 → `ok`; 49/50, 1/2 → `fewer`; 1/không có P → `ok`; 0 → `empty` (kể cả P = 0, `null`). Kết quả chính của hai TC này lấy từ trình duyệt (2.4). |

### 2.2 UI-Browser – hành vi có sẵn (hồi quy)

| TC | Trạng thái | Bằng chứng |
|---|---|---|
| TC-NSL-019 | Đạt | (a) DB xoá sạch rồi mở app; (b) 2 tài khoản + ngân sách 3 000 000 + `lastBackupAt = T0−30D`, 0 giao dịch: không có `.backup-reminder`, không "💾", có "Bấm nút + để thêm…" |
| TC-NSL-020 | Đạt | cũ nhất 6D (`datetime` 15/10) → không thẻ; 8D → "💾 Bạn chưa sao lưu lần nào (8 ngày)", đúng đoạn mô tả, thẻ sau `section.summary`, trước "⚠️ 2 giao dịch cần kiểm tra…" |
| TC-NSL-021 | Đạt | `T0−7D−10s` → "💾 Đã 7 ngày chưa sao lưu"; `T0−7D+1 phút` → không thẻ |
| TC-NSL-022 | Đạt | Thẻ: đúng 2 nút "⬆️ Xuất file sao lưu", "Để sau", không có hướng dẫn / Nhập. Cài đặt: "⬆️ Xuất…", "⬇️ Nhập từ file", dòng "Lưu file vào Tệp → iCloud Drive…" |
| TC-NSL-023 | Đạt | click thật: `share` 1 lần, `money-trail-sao-luu.json`, `application/json`, `app = money-trail`, 3 giao dịch; `lastBackupAt` = lúc bấm; thẻ mất không tải lại; vẫn 3 giao dịch |
| TC-NSL-024 | Đạt | `share` treo 2 s: `lastBackupAt` trống, thẻ còn; resolve → `lastBackupAt` = thời điểm resolve (lệch 0 ms), thẻ mất |
| TC-NSL-025 | Đạt | AbortError: `lastBackupAt` giữ `T0−30D`, thẻ còn, không `small.neg/pos`, không 📤 |
| TC-NSL-026 | Đạt | NotAllowed: nút 📤 hiện, `lastBackupAt` không đổi; chạm 📤 khi vẫn NotAllowed → không ghi (`share` gọi lần 2); SHARE-OK chạm 📤 → đúng tên file, `lastBackupAt` mới, nút và thẻ mất |
| TC-NSL-027 | Đạt | thẻ và Cài đặt đều "Không chia sẻ được: Lỗi thử" (chữ đỏ); `lastBackupAt` không đổi; thẻ còn |
| TC-NSL-028 | Đạt | "Không tạo được file sao lưu: Hết bộ nhớ"; `__shared` rỗng; `lastBackupAt` không đổi; thẻ còn |
| TC-NSL-029 | Đạt | Cài đặt, NO-SHARE: 1 lượt tải `money-trail-sao-luu.json` (`blob:`), "Đã tải file money-trail-sao-luu.json (3 giao dịch).", `lastBackupAt` mới, Tổng quan không thẻ |
| TC-NSL-030 | Đạt | đối chứng SHARE-ABORT: thẻ "Đã 30 ngày…" còn; SHARE-OK: "Đã tạo file sao lưu.", `lastBackupAt` mới, về Tổng quan (không tải lại) không thẻ |
| TC-NSL-031 | Đạt | `backupSnoozeUntil − t` = 259 200 000 ms; `lastBackupAt` không đổi; 3 giao dịch; thẻ mất ngay và sau tải lại |
| TC-NSL-032 | Đạt | `t+3D−60s` → không thẻ; `t+3D+1s` → "(11 ngày)" (đổi tab bằng click thật) |
| TC-NSL-033 | Đạt | (a) "Bạn chưa sao lưu lần nào (30 ngày)"; (b) "Đã 30 ngày chưa sao lưu" (đã tải lại để gỡ stub CLOCK trước khi nạp, tránh lỗi người test của lần 1) |
| TC-NSL-034 | Đạt | hộp xác nhận đúng chữ "(3 giao dịch)? … THAY THẾ và không thể hoàn tác."; "Đã khôi phục 3 giao dịch."; `lastBackupAt` trong `[trước; sau]`; `onboardingDone = true`; không có `.onboarding`; Tổng quan không thẻ |
| TC-NSL-035 | Đạt | (a) Huỷ: có hỏi, không thông báo; (b) "File không phải file sao lưu hợp lệ (không đọc được JSON)."; `lastBackupAt` không đổi, 3 giao dịch, thẻ còn |
| TC-NSL-036 | Đạt | 10 ngày (tài khoản ẩn) → 9 ngày (Vay nợ) → không thẻ |
| TC-NSL-037 | Đạt | trước / sau ("Để sau", xuất từ thẻ, huỷ khôi phục) giống hệt: ví 475 000 ₫ / 1 332 218 ₫; Thu 150 000, Chi 65 000, Còn lại 85 000; "Tổng chi 65 000 ₫ / 3 000 000 ₫"; 3 giao dịch |
| TC-NSL-038 | Đạt | xoá 3 giao dịch qua "📋 Giao dịch" → "Xoá giao dịch" (click thật) → Tổng quan không thẻ; "+" → Nhập tay, Chi 25 000 ₫ "Cà phê", tiền mặt → "💾 Đã 30 ngày chưa sao lưu" |
| TC-NSL-039 | Đạt | "(200 ngày)"; không lỗi console |

### 2.3 Q5 – "✅ Đã sao lưu"

| TC | Trạng thái | Bằng chứng |
|---|---|---|
| TC-NSL-040 | Đạt | click thật, SHARE-OK: sau 29 ms thẻ mất, đúng 1 `.flash` "✅ Đã sao lưu", nhìn thấy, trong khung; ẩn sau 4 000 ms; thẻ không hiện lại; `lastBackupTxCount = 3`. Ảnh: `tc040-da-sao-luu.jpg` |
| TC-NSL-041 | Đạt | NO-SHARE từ thẻ: 1 lượt tải đúng tên; thẻ mất; "✅ Đã sao lưu" sau 82 ms, ẩn sau 4 000 ms; `lastBackupTxCount = 3` |
| TC-NSL-042 | Đạt | bước 1–4 (Abort, lỗi khác, lỗi tạo file, NotAllowed): không có "✅ Đã sao lưu", thẻ còn, `lastBackupAt` không đổi; bước 5 (chạm 📤 với SHARE-OK): thẻ mất, có "✅ Đã sao lưu" |
| TC-NSL-043 | Đạt | Cài đặt: đúng 1 "Đã tạo file sao lưu."; NO-SHARE: đúng 1 "Đã tải file… (3 giao dịch).", không cảnh báo (K = P = 3); về Tổng quan và sau khi khôi phục: không "✅ Đã sao lưu", không thẻ |

### 2.4 Q7 và Q8

| TC | Trạng thái | Bằng chứng |
|---|---|---|
| TC-NSL-044 | Đạt | 5 biến thể (thiếu, `NaN`, `'abc'`, 01/06/2019, `'1765843200000'`): đều "(10 ngày)"; `createdAt` dòng hỏng thành số trong `[tLoad, tReady]`; dòng hợp lệ giữ `T0−10D`; `amount`, `datetime`, `accountId`, `categoryId`, `note` không đổi; không lỗi console |
| TC-NSL-045 | Đạt | `null` và `0`: "(10 ngày)" (lần 1: "(20803 ngày)"); đã sửa thành số trong khoảng |
| TC-NSL-046 | Đạt | chỉ 1 giao dịch thiếu `createdAt`: không thẻ, `c1` trong `[tLoad, tReady]`; +8D 1h → "(8 ngày)"; tải lại: `c2 === c1`, vẫn "(8 ngày)" |
| TC-NSL-048 | Đạt | (a) `T0+300D` → sửa thành số trong khoảng, không thẻ; +8D 1h → "(8 ngày)". (b) `T0+1D−60s` giữ nguyên, không thẻ; +8D 1h → "(7 ngày)" (≈ 7,04 ngày) |
| TC-NSL-049 | Đạt | (a) và (b): không cảnh báo, chia sẻ ngay ở lần bấm đầu, "Đã tạo file sao lưu.", `lastBackupTxCount = 3` (number), `confirm` 0 lần |
| TC-NSL-050 | Đạt | click thật, thẻ: đúng chữ "⚠️ Bản này có 3 giao dịch, ít hơn lần sao lưu trước (50). Nếu lưu đè, bản cũ sẽ mất.", 2 nút "Vẫn sao lưu (3 giao dịch)", "Huỷ", nằm ngay sau hàng nút xuất; chưa chia sẻ; settings không đổi. "Huỷ" → ẩn, không xuất, không "✅". Bấm lại → cảnh báo hiện lại. Cài đặt: như trên. `confirm` 0 lần. Ảnh: `tc050-canh-bao-it-hon.jpg` |
| TC-NSL-051 | Đạt | "Vẫn sao lưu (3 giao dịch)" (click thật): 1 file 3 giao dịch, `lastBackupAt` mới, P = 3, thẻ mất, "✅ Đã sao lưu"; Cài đặt xuất lại: không cảnh báo, "Đã tạo file sao lưu." |
| TC-NSL-052 | Đạt | 50/50 và 50/51: chia sẻ ngay, file 50 / 51, P → 50 / 51; 50/49: cảnh báo đúng chữ, nút "(49 giao dịch)", P vẫn 50; 2/1: cảnh báo "(2)", nút "(1 giao dịch)"; không P/1: chia sẻ ngay, P → 1; `confirm` 0 lần |
| TC-NSL-053 | Đạt | (a) P = 50, NO-SHARE + SPY-BLOB: bấm 2 lần → đúng 1 dòng "Chưa có giao dịch nào để sao lưu. Không xuất để tránh ghi đè bản sao lưu cũ."; `__dl` 0, `__blobs` 0, `lastBackupAt` và P không đổi. (b) không có P / `lastBackupAt`: như trên, hai khoá vẫn không tồn tại |
| TC-NSL-054 | Đạt | Abort / lỗi khác / NotAllowed sau "Vẫn sao lưu": P vẫn 50, `lastBackupAt` không đổi, thông báo đúng; FILE-FAIL báo lỗi ngay ở lần bấm đầu (được TC chấp nhận); bấm lại → cảnh báo hiện lại; chạm 📤 với SHARE-OK → không hỏi lại, file 3 giao dịch, P = 3 |
| TC-NSL-055 | Đạt | click thật, NO-SHARE: cảnh báo, `__dl` 0; "Huỷ" → `__dl` 0, settings không đổi; "Vẫn sao lưu" → 1 lượt tải đúng tên, "Đã tải file… (3 giao dịch).", P = 3 |
| TC-NSL-066 | Đạt | khôi phục ở Cài đặt, không tải lại: #1, #2 thành số trong `[t1, t2]`; #3 giữ nguyên; `lastBackupAt` trong khoảng; P = 3; Tổng quan không thẻ; không lỗi console |
| TC-NSL-067 | Đạt | (a) cảnh báo đang chờ → khôi phục file 5 giao dịch: cảnh báo và nút "Vẫn sao lưu" biến mất, không tự chia sẻ, P = 5, `lastBackupAt` mới; xuất lại: không cảnh báo, file 5 giao dịch. (b) 📤 đang chờ → khôi phục: nút 📤 biến mất, không chia sẻ; xuất: file 5 giao dịch, P = 5. (c) khôi phục bị huỷ: vẫn 3 giao dịch, `lastBackupAt` và P không đổi, cảnh báo bị xoá (chấp nhận); "Vẫn sao lưu" giao file 3 giao dịch khớp dữ liệu. Xem thêm BUG-04 cho trường hợp ngoài các bước của TC này. |

### 2.5 Manual-iPhone

| TC | Trạng thái |
|---|---|
| TC-NSL-057 … TC-NSL-063 | **Chưa chạy** – checklist ở mục 5 |

## 3. Lỗi

### BUG-NHAC-SAO-LUU-04 – File sao lưu tạo sẵn (cảnh báo "ít hơn" hoặc nút 📤) được giao đi sau khi dữ liệu đã đổi, app vẫn ghi "đã sao lưu"
- **Mức độ**: **Trung bình**. Dữ liệu trong app không mất, nhưng bản sao lưu vừa lưu (thường là "Thay thế" lên bản cũ) **thiếu giao dịch mới**, trong khi app ghi `lastBackupAt = now`, hiện "✅ Đã sao lưu" và tắt nhắc 7 ngày. Mất điện thoại trong 7 ngày đó thì mất các giao dịch không có trong file. Cần một chuỗi thao tác cụ thể (dù có thể xảy ra tự nhiên: thấy cảnh báo "ít hơn" thì người dùng đi nhập bù giao dịch rồi bấm "Vẫn sao lưu").
- **TC liên quan**: TC-NSL-067 (quy tắc chung trong kết quả mong đợi: "không có file nào được giao chứa dữ liệu khác với dữ liệu đang có trong IndexedDB tại thời điểm giao"), Q8-6, Q8-7, BR-NSL-13. Các bước của TC-067 đều đạt; lỗi tìm được bằng kiểm thử thăm dò. Đề xuất thêm TC cho trường hợp này.
- **Tái hiện** (Browser pane 390×844, click thật):
  1. Có 3 giao dịch, `lastBackupTxCount = 50`, `lastBackupAt = T0 − 30D` → Tổng quan có thẻ "💾 Đã 30 ngày chưa sao lưu".
  2. Bấm "⬆️ Xuất file sao lưu" trong thẻ → hiện "⚠️ Bản này có 3 giao dịch, ít hơn lần sao lưu trước (50)…" và "Vẫn sao lưu (3 giao dịch)".
  3. Bấm "+" → "Nhập tay" → Chi 25 000 ₫, "Cà phê" → Lưu. Tổng quan giờ có 4 giao dịch (Chi 90 000 ₫), cảnh báo vẫn ghi 3 (ảnh `bug04-file-cu-3-giao-dich-khi-db-co-4.jpg`).
  4. Bấm "Vẫn sao lưu (3 giao dịch)".
- **Thực tế**: file được chia sẻ có **3** giao dịch (không có giao dịch vừa nhập); IndexedDB có 4; `lastBackupAt = now`, `lastBackupTxCount = 3`, thẻ mất, hiện "✅ Đã sao lưu". Đường 📤 cũng vậy: NotAllowedError → nút "📤 File đã sẵn sàng" → thêm 1 giao dịch → chạm 📤 (SHARE-OK) → file 3 giao dịch, DB 4, P = 3, "✅ Đã sao lưu".
- **Mong đợi**: file giao đi luôn khớp dữ liệu hiện có lúc giao. Nếu dữ liệu đã đổi kể từ lúc tạo file thì bỏ file cũ: ẩn cảnh báo / nút 📤 (người dùng bấm xuất lại), hoặc tạo lại file và đánh giá lại K so với P.
- **Nguyên nhân gốc**:
  - `src/screens/BackupControls.tsx:27` và `:75` – `fewer` giữ `File` tạo ở lần bấm đầu; `:155` – "Vẫn sao lưu" gọi `deliver(fewer.file, fewer.count)` với file và số đếm cũ.
  - `src/screens/BackupControls.tsx:25`, `:34`, `:145` – `pending` (📤) cũng giữ `File` cũ và giao đi khi chạm.
  - `src/screens/BackupControls.tsx:45` – `markBackedUp(count)` ghi `lastBackupTxCount` bằng số đếm cũ.
  - Chỉ `importFile` (`:100-101`) xoá hai trạng thái này (Q8-7); thay đổi dữ liệu bằng cách khác thì không. `src/App.tsx:56,93-96` giữ `Home` (và `BackupControls` trong thẻ) mounted khi mở sheet Nhập tay / Nhập ảnh / sửa giao dịch, nên trạng thái cũ còn sống sau khi dữ liệu đổi. (Ở Cài đặt, đổi tab sẽ unmount nên ít gặp hơn, nhưng sheet "+" vẫn mở được trên Cài đặt.)
- **Gợi ý sửa**: trong `BackupControls`, theo dõi một dấu thay đổi của dữ liệu (ví dụ `useLiveQuery(() => db.transactions.count())`, tốt hơn là thêm `max(updatedAt)` để bắt cả sửa / xoá + thêm cùng số lượng) và `setFewer(null)`, `setPending(null)` khi nó đổi, giống cách `importFile` đang làm. Tránh tạo lại file trong lần chạm "Vẫn sao lưu" / 📤 (iPhone có thể từ chối `share()` nếu đọc dữ liệu lâu sau lần chạm, đây là lý do file được tạo trước). Viết test tái hiện trước (logic so sánh có thể tách thành hàm thuần trong `src/core/` để vitest kiểm được).

### Lỗi của lần 1
| Lỗi | Trạng thái lần 2 |
|---|---|
| BUG-NHAC-SAO-LUU-01 (Cao) – `createdAt` hỏng làm nhắc im lặng | **Đã sửa, đã xác nhận** (TC-044, 045, 046, 047, 048, 064, 065, 066) |
| BUG-NHAC-SAO-LUU-02 (Cao) – xuất ít giao dịch hơn / 0 giao dịch không cảnh báo | **Đã sửa, đã xác nhận** (TC-049 … 056, 067) |
| BUG-NHAC-SAO-LUU-03 (Thấp) – không có xác nhận khi xuất từ thẻ | **Đã sửa, đã xác nhận** (TC-040, 041, 042, 043) |

## 4. Quan sát khác (không phải lỗi)

- **Đồng hồ máy lùi xa**: `repairCreatedAt` chạy lúc mở app với giờ máy. Nếu giờ máy lùi hơn 1 ngày, mọi giao dịch có `createdAt > now + 1 ngày` bị ghi đè thành giờ (sai) hiện tại; nếu giờ máy trước 01/01/2020 thì giá trị ghi vào vẫn "hỏng" (`src/core/reminder.ts:29-31,44-49`) và được sửa lại ở lần mở sau. Đúng quyết định ở BA 9.1 (tương lai là hỏng) và `createdAt` chỉ dùng cho nhắc sao lưu (không ảnh hưởng số dư / báo cáo), nên chỉ ghi nhận. Có thể cân nhắc bỏ qua bước sửa khi `now < 01/01/2020`.
- **Ảnh hưởng tới cách test thủ công**: cách "lùi ngày 8 ngày" trong checklist iPhone sẽ làm các giao dịch nhập trong ~7 ngày gần nhất (nếu có) bị đổi `createdAt` thành ngày đã lùi khi mở app. Không sao cho mục đích test (vẫn tạo được dữ liệu "cũ 8 ngày"), nhưng nên test trên app không có dữ liệu thật.
- **TC-067 (c)**: bắt đầu khôi phục rồi bấm Huỷ cũng xoá cảnh báo đang chờ; TC chấp nhận cả hai cách.
- **Thao tác của người test**: để type-check file test QA (tsconfig gốc chỉ có `src`), đã tạo tạm `tsconfig.qa-tmp.json` ở gốc dự án, chạy `tsc`, rồi xoá ngay. Trong Browser pane đã dùng vài khoá `localStorage` bắt đầu bằng `__` cho script test; cuối buổi đã xoá các khoá này và xoá DB `money-trail` trong Browser pane.

## 5. Checklist kiểm thử thủ công trên iPhone (cho chủ dự án)

Chuẩn bị: iPhone thật, app đã "Thêm vào MH chính" từ bản build (GitHub Pages hoặc `vite preview` qua HTTPS), có iCloud Drive. **Chỉ dùng dữ liệu giả, tốt nhất trên app chưa có dữ liệu thật** (xem mục 4). Tạo dữ liệu "cũ 8 ngày": Cài đặt iPhone → Cài đặt chung → Ngày & Giờ → tắt "Đặt tự động", lùi 8 ngày → mở app, nhập tay Chi 25 000 ₫ "Cà phê" → bật lại "Đặt tự động" → mở lại app.

- [ ] **TC-NSL-057 (P1)** – Thẻ "💾 Bạn chưa sao lưu lần nào (8 ngày)" → "⬆️ Xuất file sao lưu" → "Lưu vào Tệp" → iCloud Drive → thư mục "Money Trail QA" → Lưu → về app: thẻ đã mất. Xuất lần 2 ở Cài đặt, cùng thư mục, chọn **Thay thế** → app Tệp: đúng 1 file `money-trail-sao-luu.json`, ngày sửa = lần 2.
- [ ] **TC-NSL-058 (P1)** – Thẻ đang hiện → xuất → "Lưu vào Tệp" → **Huỷ** trong trình chọn thư mục → về app. Ghi lại: thẻ còn hay mất, phiên bản iOS. (Mất thì báo là phát hiện R1; Q2 đã chấp nhận nên không chặn phát hành.)
- [ ] **TC-NSL-059 (P3)** – Xuất → "Ghi chú" (hoặc AirDrop) → gửi → về app: thẻ mất.
- [ ] **TC-NSL-060 (P3)** – Safari và app MH chính đều có thẻ → xuất thành công trong Safari → mở app MH chính: app **vẫn** có thẻ.
- [ ] **TC-NSL-061 (P2)** – Bật Chế độ máy bay → mở app → xuất → "Lưu vào Tệp" → iCloud Drive → Lưu: app mở được, lưu được, thẻ mất. Tắt Chế độ máy bay → file lên iCloud Drive.
- [ ] **TC-NSL-062 (P2, Q5)** – Xuất từ thẻ → Lưu (Thay thế nếu được hỏi) → ngay khi bảng Chia sẻ đóng: thẻ mất và **nhìn thấy** "✅ Đã sao lưu" đủ lâu để đọc; tự ẩn sau khoảng 4 giây (3–6 giây khi đếm tay). Lưu ý: bộ đếm 4 giây bắt đầu khi `share()` resolve (`Home.tsx:18-23`); nếu iOS resolve trước khi bảng Chia sẻ đóng hẳn thì thông báo có thể đã chạy gần hết, đây là điểm chính cần quan sát.
- [ ] **TC-NSL-063 (P1, Q8)** – Đã xuất 3 khoản (P = 3), xoá còn 1 → Cài đặt → xuất: **không có hộp thoại hệ thống**; ngay dưới nút có "⚠️ Bản này có 1 giao dịch, ít hơn lần sao lưu trước (3). Nếu lưu đè, bản cũ sẽ mất." + "Vẫn sao lưu (1 giao dịch)" + "Huỷ". "Huỷ" → bảng Chia sẻ không mở, file trong Tệp giữ ngày sửa cũ. Xuất lại → "Vẫn sao lưu" → bảng Chia sẻ mở **ngay** (nếu phải qua nút 📤 thì ghi nhận lỗi P2) → Lưu vào Tệp, Thay thế → "Đã tạo file sao lưu." → xuất lần nữa: không còn cảnh báo.
- [ ] **(đề xuất, BUG-04)** – Có cảnh báo "ít hơn" trong thẻ ở Tổng quan → "+" → nhập tay 1 khoản → "Vẫn sao lưu" → mở file trong Tệp (hoặc khôi phục thử trên máy khác) xem có khoản vừa nhập không. Hiện tại dự kiến **thiếu**.
