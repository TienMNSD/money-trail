# Báo cáo kiểm thử: Nhắc sao lưu (`nhac-sao-luu`) – 2026-12-16

- **Test case**: `qa/testcases/nhac-sao-luu.md` (63 TC) · **BA**: `qa/ba/nhac-sao-luu.md` (quyết định người dùng ở mục 9).
- **Phiên bản**: money-trail 0.1.0, Dexie v5, file sao lưu `FORMAT = 1`.
- **Môi trường**: Node 18.20.8, vitest 2.1.9 (`environment: node`, fake-indexeddb); Browser pane 390×844, `npm run dev` (cấu hình `dev`, cổng 5173). Dữ liệu test giả, ẩn danh (`0123456789012`, `NGUYEN VAN A`), không dùng `samples/`.
- **Test tự động mới**: `tests/qa-nhac-sao-luu.test.ts` (19 `it()` + 1 `it.todo`).
- **Ảnh bằng chứng**: `qa/reports/nhac-sao-luu-2026-12-16/` (chỉ chứa dữ liệu test giả).

## 1. Tóm tắt

| Hạng mục | Kết quả |
|---|---|
| Tổng số TC | **63** |
| Đạt | **41** |
| Lỗi – hồi quy thật (hành vi hiện có bị hỏng) | **0** |
| Lỗi – **Yêu cầu mới (chưa làm)** (Q5, Q7, Q8; dự kiến FAIL) | **12** (040, 041, 042, 044, 045, 046, 049, 050, 051, 053, 054, 055) |
| Bị chặn: chờ chốt yêu cầu | **3** (048, 052, 056) |
| Chưa chạy (Manual-iPhone) | **7** (057–063) |
| `npm test` (trước khi thêm test QA) | 9 file, **104/104 pass** |
| `npm test` (sau khi thêm test QA) | 10 file, **123 pass + 1 todo** (TC-NSL-056 bị chặn) |
| `npx tsc --noEmit` | **0 lỗi** (kiểm thêm riêng file test QA bằng tsconfig tạm: 0 lỗi) |
| `npm run build` | **Thành công** (PWA precache 17 mục) |

Kết luận: toàn bộ hành vi **đang có** của tính năng nhắc sao lưu (ngưỡng 7 ngày, "Để sau" 3 ngày, đồng hồ sai, xuất / chia sẻ / tải / khôi phục, cập nhật không cần tải lại, không đổi số liệu) **đạt**. Mọi TC lỗi đều thuộc ba yêu cầu mới Q5, Q7, Q8 chưa được code, đúng như dự đoán trong tài liệu test case; không phát hiện lỗi hồi quy.

## 2. Bảng kết quả

Ký hiệu: **Đạt** · **Lỗi – YCM** = Yêu cầu mới (chưa làm), không phải hồi quy · **Bị chặn** = chờ chốt yêu cầu · **Chưa chạy** = thủ công trên iPhone.

### 2.1 Unit / Integration (vitest – `tests/qa-nhac-sao-luu.test.ts`)

| TC | Trạng thái | Bằng chứng |
|---|---|---|
| TC-NSL-001 | Đạt | `it('TC-NSL-001 hằng số 7 ngày / 3 ngày')` |
| TC-NSL-002 | Đạt | `TC-NSL-002 …` – 12 tổ hợp đều `null` |
| TC-NSL-003 | Đạt | `TC-NSL-003 …` – 6D, 7D−1ms → `null`; 7D/8D/400D → `never: true` |
| TC-NSL-004 | Đạt | `TC-NSL-004 …` – đúng 7×24h hiện; thiếu 1 ms / 1 phút không hiện |
| TC-NSL-005 | Đạt | `TC-NSL-005 …` – làm tròn xuống; ví dụ 23:00 thứ Hai → 22:00 thứ Hai sau = không nhắc |
| TC-NSL-006 | Đạt | `TC-NSL-006 …` |
| TC-NSL-007 | Đạt | `TC-NSL-007 …` – `= now` hợp lệ; `now + 1` bị bỏ qua, `never: false` |
| TC-NSL-008 | Đạt | `TC-NSL-008 …` – 6 ranh giới snooze |
| TC-NSL-009 | Đạt | `TC-NSL-009 …` – hết hạn đúng tại `T0 + 3D`, `days: 11` |
| TC-NSL-010 | Đạt | `TC-NSL-010 …` |
| TC-NSL-011 | Đạt | `TC-NSL-011 …` |
| TC-NSL-012 | Đạt | `TC-NSL-012 …` – không ném lỗi, `null` |
| TC-NSL-013 | Đạt | `TC-NSL-013 …` – import `.tsx` trong môi trường node chạy được |
| TC-NSL-014 | Đạt | `TC-NSL-014 …` – file mới và file cũ (thiếu `lastBackupAt`, `onboardingDone`) |
| TC-NSL-015 | Đạt | `TC-NSL-015 …` – trùng `id` → `ConstraintError`, snapshot trước = sau |
| TC-NSL-016 | Đạt | `TC-NSL-016 …` – đúng 2 thông báo lỗi |
| TC-NSL-017 | Đạt | `TC-NSL-017 …` – file mang `lastBackupAt` cũ + snooze; khôi phục chỉ ghi đè `lastBackupAt` |
| TC-NSL-018 | Đạt | `TC-NSL-018 …` |
| TC-NSL-047 | Đạt (YCM – hồi quy) | `TC-NSL-047 …` – file thiếu `createdAt` được nhận; `backupReminder` tại `t + 7D` = `{days: 7, never: false}`. Ghi chú: `firstDataAt` được tính bằng bản sao công thức `Home.tsx:31` (không export) và ra `NaN`; TC đạt chỉ vì khôi phục ghi `lastBackupAt`. |
| TC-NSL-056 | **Bị chặn** | `it.todo('TC-NSL-056 …')` – chờ chốt Q8: khôi phục đặt lại số đối chiếu hay giữ theo file; tên setting chưa chốt. |

### 2.2 UI-Browser – hành vi hiện tại (Browser pane 390×844, thao tác bằng click thật)

Dữ liệu nạp thẳng vào IndexedDB `money-trail` rồi tải lại; `navigator.share`/`canShare`/`confirm`/`Date.now` giả lập theo mục 4.4 của tài liệu test case.

| TC | Trạng thái | Bằng chứng |
|---|---|---|
| TC-NSL-019 | Đạt | (a) DB rỗng; (b) 2 tài khoản + ngân sách + `lastBackupAt = T0−30D`, 0 giao dịch: không có `.backup-reminder`, không có "💾", có dòng "Bấm nút + để thêm…" |
| TC-NSL-020 | Đạt | 6D (datetime 2 tháng trước) → không thẻ; 8D → "💾 Bạn chưa sao lưu lần nào (8 ngày)", đúng đoạn mô tả; thẻ nằm sau `section.summary`, trước "⚠️ 1 giao dịch cần kiểm tra" |
| TC-NSL-021 | Đạt | `T0−7D−10s` → "💾 Đã 7 ngày chưa sao lưu"; `T0−7D+1 phút` → không thẻ |
| TC-NSL-022 | Đạt | Thẻ: đúng 2 nút "⬆️ Xuất file sao lưu", "Để sau", không có hướng dẫn. Cài đặt: có "⬇️ Nhập từ file" và dòng "Lưu file vào Tệp → iCloud Drive…" |
| TC-NSL-023 | Đạt | `share` gọi 1 lần, file `money-trail-sao-luu.json`, `application/json`, `app = money-trail`, 3 giao dịch; `lastBackupAt` lệch ~1 s; thẻ biến mất không tải lại; vẫn 3 giao dịch |
| TC-NSL-024 | Đạt | Khi `share` đang treo 2 s: `lastBackupAt` vẫn trống, thẻ còn; sau resolve: `lastBackupAt` = thời điểm resolve (lệch 0 ms), thẻ mất |
| TC-NSL-025 | Đạt | AbortError: `lastBackupAt` giữ `T0−30D`, thẻ "Đã 30 ngày…" còn, không `small.neg/pos`, không nút 📤 |
| TC-NSL-026 | Đạt | NotAllowedError: nút "📤 File đã sẵn sàng — chạm để lưu" hiện, chạm lại vẫn lỗi → chưa ghi; đổi SHARE-OK chạm → file đúng tên, `lastBackupAt` mới, nút và thẻ mất |
| TC-NSL-027 | Đạt | Thẻ và Cài đặt đều hiện chữ đỏ "Không chia sẻ được: Lỗi thử"; `lastBackupAt` không đổi; thẻ còn |
| TC-NSL-028 | Đạt | Chữ đỏ "Không tạo được file sao lưu: Hết bộ nhớ"; `__shared` rỗng; `lastBackupAt` không đổi; thẻ còn |
| TC-NSL-029 | Đạt | 1 lượt tải `money-trail-sao-luu.json`, `href` `blob:`; `lastBackupAt` mới; chữ xanh "Đã tải file money-trail-sao-luu.json (3 giao dịch)."; Tổng quan hết thẻ |
| TC-NSL-030 | Đạt | Đối chứng SHARE-ABORT: không thông báo, thẻ "Đã 30 ngày…" còn. SHARE-OK: "Đã tạo file sao lưu.", `lastBackupAt` mới, về Tổng quan không thẻ (không tải lại) |
| TC-NSL-031 | Đạt | `backupSnoozeUntil − t` = 259 200 150 ms (trong khoảng cho phép); `lastBackupAt` không đổi; 3 giao dịch; thẻ mất ngay và vẫn mất sau tải lại |
| TC-NSL-032 | Đạt | `t + 3D − 60 s`: không thẻ; `t + 3D + 1 s`: "💾 Bạn chưa sao lưu lần nào (11 ngày)" (đổi tab để render lại) |
| TC-NSL-033 | Đạt | (a) "Bạn chưa sao lưu lần nào (30 ngày)"; (b) "Đã 30 ngày chưa sao lưu". Ghi chú: lần chạy đầu của (a) ra "27 ngày" do **lỗi của người test** (nạp dữ liệu khi stub `Date.now +3D` của TC-032 còn hiệu lực); nạp lại sạch → 30 ngày. |
| TC-NSL-034 | Đạt | Hộp xác nhận "Khôi phục từ file sao lưu lúc … (3 giao dịch)? … sẽ bị THAY THẾ và không thể hoàn tác."; "Đã khôi phục 3 giao dịch."; `lastBackupAt` trong [trước; sau]; `onboardingDone = true`; không hiện hướng dẫn lần đầu; Tổng quan không thẻ |
| TC-NSL-035 | Đạt | (a) Huỷ: có hỏi, không thông báo; (b) file hỏng: "File không phải file sao lưu hợp lệ (không đọc được JSON)."; cả hai: `lastBackupAt` không đổi, 3 giao dịch, thẻ "Đã 30 ngày…" còn |
| TC-NSL-036 | Đạt | 10 ngày (tài khoản ẩn) → 9 ngày (Vay nợ) → không thẻ (1 ngày) |
| TC-NSL-037 | Đạt | Trước / sau ("Để sau", xuất từ thẻ, huỷ khôi phục) giống hệt: ví 475 000 ₫ / 1 332 218 ₫; Thu 150 000 ₫, Chi 65 000 ₫, Còn lại 85 000 ₫; "Tổng chi 65 000 ₫ / 3 000 000 ₫"; 3 giao dịch |
| TC-NSL-038 | Đạt | Xoá 3 giao dịch qua "📋 Giao dịch" → "Xoá giao dịch": Tổng quan không thẻ; nhập tay Chi 25 000 ₫ "Cà phê" (tiền mặt) → thẻ "💾 Đã 30 ngày chưa sao lưu" hiện ngay |
| TC-NSL-039 | Đạt | "💾 Bạn chưa sao lưu lần nào (200 ngày)"; không có lỗi console ở lần tải hiện tại |

### 2.3 Yêu cầu mới Q5 – thông báo "Đã sao lưu" khi xuất từ thẻ

| TC | Trạng thái | Bằng chứng |
|---|---|---|
| TC-NSL-040 | **Lỗi – YCM** | SHARE-OK từ thẻ: thẻ mất, `lastBackupAt` mới, nhưng trang **không có bất kỳ thông báo nào** ("Đã sao lưu" / "Đã tạo file sao lưu." đều không có). Ảnh: `tc040-sau-khi-xuat-tu-the.jpg`. Chữ chính xác của thông báo còn chờ chốt, nhưng TC lỗi không phụ thuộc chữ (không có thông báo nào). |
| TC-NSL-041 | **Lỗi – YCM** | NO-SHARE từ thẻ: tải `money-trail-sao-luu.json`, thẻ mất, không có thông báo nào (kể cả "Đã tải file…"). Ảnh: `tc041-tai-file-tu-the.jpg` (giống hệt ảnh TC-040 vì màn hình sau khi xuất y như nhau). |
| TC-NSL-042 | **Lỗi – YCM (một phần)** | Bước 1–4 (Abort, lỗi khác, lỗi tạo file, NotAllowed) **đạt**: không có "Đã sao lưu", thẻ còn, thông báo lỗi đúng. Bước 5 (chạm 📤 thành công) **lỗi**: thẻ mất, không có thông báo. |
| TC-NSL-043 | Đạt (YCM – hồi quy) | Cài đặt: SHARE-OK đúng 1 thông báo "Đã tạo file sao lưu."; NO-SHARE đúng 1 thông báo "Đã tải file money-trail-sao-luu.json (3 giao dịch)."; về Tổng quan không có thông báo nào. |

### 2.4 Yêu cầu mới Q7 – giao dịch thiếu / sai `createdAt`

| TC | Trạng thái | Bằng chứng |
|---|---|---|
| TC-NSL-044 | **Lỗi – YCM** | Giao dịch hợp lệ `T0−10D` + 1 giao dịch lỗi: (a) thiếu `createdAt`, (b) `NaN`, (c) `'abc'` → **cả ba không có thẻ**. Đối chứng chỉ có giao dịch hợp lệ → "(10 ngày)". Không có lỗi console. |
| TC-NSL-045 | **Lỗi – YCM** | `createdAt: null` → thẻ "💾 Bạn chưa sao lưu lần nào (**20803 ngày**)" (đếm từ 01/01/1970). Ảnh: `tc045-createdAt-null-20803-ngay.jpg`. |
| TC-NSL-046 | **Lỗi – YCM** | Chỉ có 1 giao dịch thiếu `createdAt`: bước 1 không thẻ (đúng); bước 2 (`Date.now` + 8D 1h, đổi tab) **không thẻ**; bước 3 (tải lại, giữ +8D) **không thẻ**; `createdAt` vẫn `undefined` (không được ghi bù). Ảnh: `tc046-sau-8-ngay-khong-nhac.jpg`. |
| TC-NSL-047 | Đạt | xem 2.1 |
| TC-NSL-048 | **Bị chặn** | Chờ chốt Q7: `createdAt` ở tương lai có tính là "sai" không. Hành vi hiện tại đã được kiểm ở TC-NSL-012 (không nhắc, không lỗi). |

### 2.5 Yêu cầu mới Q8 – cảnh báo khi bản xuất có ít giao dịch hơn bản trước

Ghi chú: tên setting `lastBackupTxCount` chỉ là **tên tạm** trong tài liệu test case. Các TC 050–055 nạp tên tạm đó làm số đối chiếu. Kết quả lỗi **không phụ thuộc tên**: đường xuất (`BackupControls.tsx:32-57`) không gọi `confirm()` ở bất kỳ nhánh nào (`window.confirm` bị gọi 0 lần trong mọi lần chạy), và lần xuất thành công không ghi thêm setting nào ngoài `lastBackupAt`.

| TC | Trạng thái | Bằng chứng |
|---|---|---|
| TC-NSL-049 | **Lỗi – YCM** | Cả hai biến thể (chưa từng sao lưu / đã có `lastBackupAt`): không cảnh báo (phần này đạt), file được chia sẻ, `lastBackupAt` mới; nhưng **không có setting mới nào** được ghi (so khoá settings trước/sau: chỉ `lastBackupAt`), tức không lưu số giao dịch của lần xuất. |
| TC-NSL-050 | **Lỗi – YCM** | Số đối chiếu 50, có 3 giao dịch, CONFIRM-CANCEL: từ thẻ và từ Cài đặt đều **không cảnh báo**, file được chia sẻ ngay, `lastBackupAt` bị ghi, thẻ mất, Cài đặt hiện "Đã tạo file sao lưu.". |
| TC-NSL-051 | **Lỗi – YCM** | CONFIRM-OK: không cảnh báo; file chia sẻ; số đối chiếu vẫn 50 (không cập nhật thành 3). |
| TC-NSL-052 | **Bị chặn** | Ngưỡng chưa chốt. Hai dòng hồi quy đã chạy và **đạt**: P = 50, K = 50 và K = 51 → không cảnh báo, xuất đủ 50 / 51 giao dịch. Dòng K = 49 không chạy (phụ thuộc ngưỡng). |
| TC-NSL-053 | **Lỗi – YCM** | 0 giao dịch, số đối chiếu 50, NO-SHARE, CONFIRM-CANCEL: **không cảnh báo**, tải ngay file rỗng, hiện "Đã tải file money-trail-sao-luu.json (0 giao dịch).", **`lastBackupAt` bị ghi** (tính là đã sao lưu). Ảnh: `tc053-xuat-0-giao-dich.png`. |
| TC-NSL-054 | **Lỗi – YCM** | Abort / lỗi khác / NotAllowed: số đối chiếu vẫn 50 (đạt một cách hiển nhiên), nhưng không lần nào cảnh báo; chạm 📤 thành công: số đối chiếu **không** thành 3. |
| TC-NSL-055 | **Lỗi – YCM** | NO-SHARE: lần "Huỷ" vẫn tải file và ghi `lastBackupAt` (không có hộp cảnh báo để huỷ); lần "OK" tải file, số đối chiếu vẫn 50. |
| TC-NSL-056 | **Bị chặn** | xem 2.1 |

### 2.6 Manual-iPhone

| TC | Trạng thái |
|---|---|
| TC-NSL-057 … TC-NSL-063 | **Chưa chạy** – xem checklist mục 4 |

## 3. Lỗi

Không có lỗi hồi quy. Ba mục dưới đây là **yêu cầu mới (chưa làm)** theo quyết định Q5, Q7, Q8 ở mục 9 tài liệu BA; ghi theo mẫu lỗi để phiên chính sửa (viết test tái hiện trước).

### BUG-NHAC-SAO-LUU-01 – Giao dịch thiếu / sai `createdAt` làm thẻ nhắc im lặng mãi (hoặc hiện số ngày vô lý)
- **Mức độ**: **Cao** (người chưa từng sao lưu không bao giờ được nhắc → nguy cơ mất toàn bộ dữ liệu khi xoá app / đổi máy; không trực tiếp làm sai dữ liệu). Loại: Yêu cầu mới Q7 (chưa làm).
- **TC liên quan**: TC-NSL-044, 045, 046 (lỗi); 047 (đạt, nhưng chỉ nhờ khôi phục ghi `lastBackupAt`).
- **Tái hiện**: chưa sao lưu; IndexedDB có giao dịch hợp lệ `createdAt = now − 10 ngày` và một giao dịch không có `createdAt` (hoặc `NaN`, `'abc'`) → mở Tổng quan → không có thẻ. Với `createdAt: null` → thẻ "(20803 ngày)".
- **Thực tế**: không có thẻ (thiếu / NaN / chuỗi); "(20803 ngày)" (null); chỉ có dòng lỗi thì sau 8 ngày vẫn không nhắc, `createdAt` không được ghi bù.
- **Mong đợi** (Q7): dòng lỗi coi như vừa nhập; thẻ "(10 ngày)" theo giao dịch hợp lệ cũ nhất; nếu chỉ có dòng lỗi thì nhắc sau 7 ngày kể từ lần đầu app thấy dòng đó (mốc phải được cố định).
- **Nguyên nhân gốc**:
  - `src/screens/Home.tsx:31` – `all.reduce((m, t) => Math.min(m, t.createdAt), Infinity)`: `Math.min(x, undefined | NaN | 'abc')` = `NaN`; `Math.min(x, null)` = `0`.
  - `src/core/reminder.ts:14` – `if (s.firstDataAt == null)` không chặn `NaN`; `reminder.ts:20-21` – `days = NaN`, `NaN >= 7` là `false` → `null`.
  - `src/core/backup.ts:62-68` – `parseBackup` không kiểm `createdAt`, nên file sửa tay / bản cũ đưa được dòng lỗi vào DB.
- **Gợi ý sửa**: tách phép tính `firstDataAt` vào `src/core/reminder.ts` (để test được bằng vitest), chỉ lấy `createdAt` là số hữu hạn (`Number.isFinite`); với dòng lỗi, ghi bù `createdAt = Date.now()` một lần (ví dụ trong một bước sửa dữ liệu lúc mở app, hoặc trong `migrateBackup`/`restoreBackup` cho file), để mốc "vừa nhập" cố định qua các lần tải lại. Cần chốt `createdAt` ở tương lai có tính là "sai" không (TC-NSL-048).

### BUG-NHAC-SAO-LUU-02 – Xuất file ít giao dịch hơn hẳn (kể cả 0) không cảnh báo và vẫn tính là đã sao lưu
- **Mức độ**: **Cao** (tên file cố định + "Thay thế" → một bản xuất rỗng / thiếu đè lên bản sao lưu tốt duy nhất, đồng thời làm thẻ nhắc im lặng 7 ngày; nguy cơ mất dữ liệu, R12). Loại: Yêu cầu mới Q8 (chưa làm).
- **TC liên quan**: TC-NSL-049, 050, 051, 053, 054, 055 (lỗi); 052 (bị chặn – ngưỡng); 056 (bị chặn); 063 (thủ công).
- **Tái hiện**: (cách nhanh nhất, TC-053) xoá hết giao dịch sau khi đã từng xuất bản có 50 giao dịch → Cài đặt → "⬆️ Xuất file sao lưu".
- **Thực tế**: không hỏi gì; tải / chia sẻ ngay file 0 giao dịch; hiện "Đã tải file money-trail-sao-luu.json (0 giao dịch)."; `lastBackupAt = now`. App cũng không lưu số giao dịch của lần xuất trước nên không có gì để so.
- **Mong đợi** (Q8): lưu số giao dịch của lần xuất thành công; trước lần xuất sau, nếu ít hơn (ngưỡng chờ chốt) thì cảnh báo nêu cả hai con số và việc bản cũ sẽ bị ghi đè; Huỷ thì không xuất, không ghi gì.
- **Nguyên nhân gốc**: `src/screens/BackupControls.tsx:32-57` (`exportFile`) đi thẳng từ `createBackup` sang `navigator.share` / tải file, không có bước so sánh; `BackupControls.tsx:9` (`markBackedUp`) chỉ ghi `lastBackupAt`, không ghi số giao dịch.
- **Gợi ý sửa**: trong `exportFile`, sau khi có `count`, đọc số đối chiếu và `confirm(...)` nếu `count` dưới ngưỡng; ghi số đối chiếu cùng chỗ với `markBackedUp` (chỉ khi share resolve / đã kích hoạt tải). Lưu ý iOS: `confirm()` trước `navigator.share` có thể làm mất "lần chạm" → `NotAllowedError`; nhánh này đã có nút "📤 File đã sẵn sàng" nhưng cần kiểm trên iPhone thật (TC-NSL-063). Cần chốt: ngưỡng, tên setting, và khôi phục có đặt lại số đối chiếu không (TC-NSL-056; đề xuất đặt = số giao dịch của file như cách đặt `lastBackupAt = now`).

### BUG-NHAC-SAO-LUU-03 – Xuất thành công từ thẻ nhắc không để lại xác nhận nào
- **Mức độ**: **Thấp** (không mất dữ liệu; người dùng không chắc đã sao lưu được chưa). Loại: Yêu cầu mới Q5 (chưa làm).
- **TC liên quan**: TC-NSL-040, 041, 042 bước 5 (lỗi); 043 (đạt – hồi quy); 062 (thủ công).
- **Tái hiện**: có thẻ 💾 → bấm "⬆️ Xuất file sao lưu" trong thẻ → chia sẻ thành công (hoặc trình duyệt tải file).
- **Thực tế**: thẻ biến mất ngay, không có thông báo nào trên Tổng quan.
- **Mong đợi** (Q5): thẻ biến mất nhưng vẫn thấy thông báo ngắn "Đã sao lưu" (chữ, vị trí, thời gian tự ẩn chờ chốt).
- **Nguyên nhân gốc**: `src/screens/BackupControls.tsx:23-24` (và `:55-56` cho đường tải) gọi `markBackedUp()` rồi mới `setMsg(...)`; `markBackedUp` đổi `lastBackupAt` → `useLiveQuery` ở `src/screens/Home.tsx:16-19,32` tính lại `remind = null` → `src/screens/Home.tsx:81` gỡ cả `section.backup-reminder` (chứa `BackupControls` và `msg` của nó), nên thông báo bị gỡ cùng thẻ.
- **Gợi ý sửa**: đưa trạng thái thông báo lên `Home` (ví dụ callback `onBackedUp` từ `BackupControls` khi dùng `exportOnly`, hiện một dòng/toast ngoài `section.backup-reminder`), giữ nguyên thông báo hiện có ở Cài đặt (TC-NSL-043 bảo vệ việc không nhân đôi).

### Quan sát khác (không phải lỗi)
- `firstDataAt` được tính trong `Home.tsx:31`, không export, nên vitest không kiểm trực tiếp được (TC-NSL-047 phải chép công thức). Nên tách khi sửa BUG-01.
- Lỗi console `net::ERR_CONNECTION_REFUSED` trong Browser pane đều thuộc các lần tải **trước** khi server QA khởi động (tab cũ); lần tải hiện tại không có lỗi.

## 4. Checklist kiểm thử thủ công trên iPhone (cho chủ dự án)

Chuẩn bị: iPhone thật, app đã "Thêm vào MH chính" từ bản build (GitHub Pages hoặc `vite preview` qua HTTPS), có iCloud Drive. Tạo dữ liệu "cũ 8 ngày": Cài đặt iPhone → Cài đặt chung → Ngày & Giờ → tắt "Đặt tự động", lùi 8 ngày → mở app, nhập tay Chi 25 000 ₫ "Cà phê" → bật lại "Đặt tự động" → mở lại app. Chỉ dùng dữ liệu giả.

- [ ] **TC-NSL-057 (P1)** – Thẻ "💾 Bạn chưa sao lưu lần nào (8 ngày)" → "⬆️ Xuất file sao lưu" → "Lưu vào Tệp" → iCloud Drive → thư mục "Money Trail QA" → Lưu → quay lại app: thẻ đã mất. Xuất lần 2 ở Cài đặt, cùng thư mục, chọn **Thay thế** → app Tệp: đúng 1 file `money-trail-sao-luu.json`, ngày sửa = lần 2.
- [ ] **TC-NSL-058 (P1)** – Thẻ đang hiện → xuất → "Lưu vào Tệp" → **Huỷ** trong trình chọn thư mục → quay lại app. Ghi lại: thẻ còn hay mất, phiên bản iOS. (Mất thì báo là phát hiện R1; Q2 đã chấp nhận nên không chặn phát hành.)
- [ ] **TC-NSL-059 (P3)** – Xuất → chọn "Ghi chú" (hoặc AirDrop) → gửi → quay lại app: thẻ mất.
- [ ] **TC-NSL-060 (P3)** – Safari và app MH chính đều có thẻ → xuất thành công trong Safari → mở app MH chính: app **vẫn** có thẻ.
- [ ] **TC-NSL-061 (P2)** – Bật Chế độ máy bay → mở app → xuất → "Lưu vào Tệp" → iCloud Drive → Lưu: app mở được, lưu được, thẻ mất. Tắt Chế độ máy bay → file lên iCloud Drive.
- [ ] **TC-NSL-062 (P2, YCM Q5 – hiện dự kiến lỗi)** – Xuất từ thẻ → Lưu → quan sát ngay khi bảng Chia sẻ đóng: thẻ mất và thấy "Đã sao lưu" đủ lâu để đọc.
- [ ] **TC-NSL-063 (P1, YCM Q8 – hiện dự kiến lỗi)** – Đã xuất 3 khoản, xoá còn 1 → Cài đặt → xuất: có cảnh báo nêu 1 và 3 → OK → bảng Chia sẻ mở được (trực tiếp hoặc qua nút 📤, tối đa 1 chạm thêm), không có "Không chia sẻ được"; Huỷ (lần thử riêng) → file trong Tệp giữ ngày sửa cũ.
