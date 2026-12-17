# Money Trail — quản lý thu chi cá nhân (PWA offline)

Web-app chạy trên iPhone (Thêm vào Màn hình chính), **không server, không gửi dữ liệu đi đâu**.
Dữ liệu nằm trong IndexedDB của chính iPhone.

## Hai luồng thu chi
1. **Vietcombank** — chụp màn hình VCB Digibank → *Thông tin Vietcombank* → tab **Biến động**, rồi trong app bấm **+ → Ảnh chụp Vietcombank**, chọn 1 hoặc nhiều ảnh.
   - Đọc chữ (OCR) chạy ngay trên máy bằng Tesseract (model tiếng Anh — đọc số chính xác hơn model tiếng Việt với font của VCB).
   - Tự bỏ giao dịch trùng: cùng tài khoản + thời điểm (đến giây) + số tiền; nếu OCR đọc lệch giờ thì so thêm theo ngày + số tiền + số dư.
   - Ảnh đã nhập rồi (trùng nội dung file) được bỏ qua ngay.
   - Giao dịch cuối ảnh bị cắt nội dung vẫn được lưu (gắn nhãn *thiếu nội dung*) và tự bổ sung khi ảnh sau có đủ.
   - **Kiểm tra chuỗi số dư**: số dư sau mỗi giao dịch phải = số dư trước + số tiền. Nếu lệch → nhãn *lệch số dư* (thường do thiếu ảnh ở khoảng đó, hoặc OCR đọc sai — sửa trong mục “Sửa số liệu”).
2. **Tiền mặt** — **+ → Tiền mặt**, gõ số tiền (hỗ trợ `50k`, `1.2tr`), chọn danh mục.
   - Số dư ví tiền mặt = số dư ban đầu (Cài đặt) + thu/chi tiền mặt + các giao dịch VCB thuộc danh mục **Rút tiền mặt** (ATM).

Khác: tự gợi ý danh mục (và **học** khi bạn sửa), ngân sách tháng (tổng + theo danh mục), báo cáo 6 tháng / theo danh mục / theo ngày.

## Phát triển
```bash
npm install        # tự chép bộ OCR vào public/tesseract
npm run dev        # http://localhost:5173
npm test           # vitest: parser, chống trùng, phân loại, thống kê
npm run build
```

## Đưa lên iPhone (GitHub Pages, miễn phí)
1. Tạo repo **public** tên `money-trail` trên GitHub (Pages miễn phí yêu cầu public; repo chỉ chứa code, **không** chứa dữ liệu chi tiêu. `.gitignore` đã chặn ảnh chụp thật).
2. Đẩy code lên nhánh `main`.
3. Repo → **Settings → Pages → Build and deployment → Source: GitHub Actions**. Workflow `.github/workflows/deploy.yml` tự test + build + deploy.
4. Trên iPhone mở **Safari** → `https://<username>.github.io/money-trail/` → nút Chia sẻ → **Thêm vào MH chính**.
5. Mở app từ màn hình chính một lần khi có mạng (để tải ~11MB bộ OCR vào bộ nhớ đệm). Sau đó dùng offline hoàn toàn.

Cập nhật app: push code mới → mở app khi có mạng là tự cập nhật.

> ⚠️ Dữ liệu chỉ ở trên máy. Xoá app khỏi màn hình chính hoặc xoá dữ liệu website trong Safari sẽ mất dữ liệu.
