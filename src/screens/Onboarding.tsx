import { useRef, useState } from 'react';
import { readableBankNames } from '../core/banks';

/** True when opened from the home-screen icon (not a Safari/Chrome tab). */
function isInstalled(): boolean {
  return (navigator as Navigator & { standalone?: boolean }).standalone === true || matchMedia('(display-mode: standalone)').matches;
}

// iPadOS reports a Mac user agent; a touch "Mac" is an iPad.
const isIos = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);

/** First-run guide: 4 swipeable pages. Shown once, and again from Settings. */
export function Onboarding({ onDone }: { onDone: () => void }) {
  const track = useRef<HTMLDivElement>(null);
  const [page, setPage] = useState(0);
  const installed = isInstalled();

  const pages = [
    {
      icon: '📲',
      title: 'Cài lên màn hình chính',
      body: installed ? (
        <p>✅ Bạn đang mở app từ màn hình chính. Mọi thứ chạy offline, không cần mạng.</p>
      ) : (
        <>
          <p className="warn-text">
            ⚠️ Bạn đang mở trong trình duyệt. Hãy cài app trước khi nhập dữ liệu: dữ liệu trong trình duyệt và trong app trên
            màn hình chính là <b>hai nơi riêng</b>.
          </p>
          {isIos ? (
            <ol>
              <li>Mở trang này bằng <b>Safari</b>.</li>
              <li>Bấm nút <b>Chia sẻ</b> (hình vuông có mũi tên lên).</li>
              <li>Chọn <b>Thêm vào MH chính</b> → Thêm.</li>
              <li>Mở app bằng icon <b>Money Trail</b> vừa tạo.</li>
            </ol>
          ) : (
            <ol>
              <li>Mở trang này bằng <b>Chrome</b>.</li>
              <li>Bấm menu <b>⋮</b> → <b>Thêm vào màn hình chính</b> (hoặc Cài đặt ứng dụng).</li>
              <li>Mở app bằng icon <b>Money Trail</b>.</li>
            </ol>
          )}
          <p className="muted">Mở app một lần khi có mạng để tải bộ đọc chữ, sau đó dùng offline hoàn toàn.</p>
        </>
      ),
    },
    {
      icon: '🏦',
      title: 'Tài khoản và ảnh chụp',
      body: (
        <>
          <p>
            Cài đặt → <b>+ Thêm tài khoản</b> cho mỗi tài khoản ngân hàng / ví của bạn: chọn ngân hàng, nhập số dư hiện tại và
            mục đích (chi tiêu, nhận lương…).
          </p>
          <p>
            Hiện app đọc được ảnh của <b>{readableBankNames()}</b>; ngân hàng khác bạn nhập tay, sẽ hỗ trợ đọc ảnh dần.
          </p>
          <ol>
            <li>Mở VCB Digibank → <b>Thông tin Vietcombank</b> → tab <b>Biến động</b>, chụp màn hình (nhiều ảnh, chồng nhau cũng được).</li>
            <li>Trong Money Trail bấm <b>+</b> → <b>Ảnh chụp ngân hàng</b> → <b>chọn tài khoản</b> → chọn các ảnh.</li>
          </ol>
          <p className="muted">
            Ảnh được đọc ngay trên điện thoại, không gửi đi đâu. App tự bỏ giao dịch trùng, và báo nếu ảnh không phải của tài khoản
            bạn chọn.
          </p>
        </>
      ),
    },
    {
      icon: '💵',
      title: 'Nhập tay và danh mục',
      body: (
        <>
          <p>
            Bấm <b>+</b> → <b>Nhập tay</b> để ghi thu / chi cho tiền mặt hoặc bất kỳ tài khoản nào (gõ nhanh: <b>50k</b>, <b>1.2tr</b>),
            hoặc <b>Chuyển</b> tiền giữa hai tài khoản của bạn (VD rút ATM).
          </p>
          <p>
            App tự đoán danh mục. Đoán sai thì chạm vào giao dịch để sửa, app sẽ <b>nhớ</b> cho lần sau.
          </p>
          <p>
            Tiền thu hộ, chi hộ người khác → <b>🤝 Thu chi hộ</b>. Cho vay, đi vay → <b>📒 Vay nợ</b> (xem ai nợ ai ở trang chính).
            Cả hai không bị tính vào thu chi của bạn.
          </p>
        </>
      ),
    },
    {
      icon: '💾',
      title: 'Sao lưu dữ liệu',
      body: (
        <>
          <p>
            Không có server: dữ liệu <b>chỉ nằm trên điện thoại này</b>. Xoá app hay đổi máy là mất, nếu không có file sao lưu.
          </p>
          <ol>
            <li>Cài đặt → <b>Xuất file sao lưu</b> → <b>Lưu vào Tệp</b> → chọn <b>iCloud Drive</b>.</li>
            <li>Lần sau lưu vào cùng thư mục, chọn <b>Thay thế</b> để chỉ giữ bản mới nhất (file rất nhẹ).</li>
            <li>Khi đổi máy: cài app rồi Cài đặt → <b>Nhập từ file</b>.</li>
          </ol>
          <p className="muted">App sẽ nhắc nếu đã 7 ngày chưa sao lưu.</p>
        </>
      ),
    },
  ];

  const go = (i: number) => track.current?.scrollTo({ left: i * track.current.clientWidth, behavior: 'smooth' });
  const last = page === pages.length - 1;

  return (
    <div className="onboarding" role="dialog" aria-label="Hướng dẫn sử dụng">
      <button className="link onboarding-skip" onClick={onDone}>Bỏ qua</button>
      <div
        className="onboarding-track"
        ref={track}
        onScroll={(e) => setPage(Math.round(e.currentTarget.scrollLeft / (e.currentTarget.clientWidth || 1)))}
      >
        {pages.map((p) => (
          <section key={p.title} className="onboarding-page">
            <div className="onboarding-icon">{p.icon}</div>
            <h2>{p.title}</h2>
            <div className="onboarding-body">{p.body}</div>
          </section>
        ))}
      </div>
      <div className="onboarding-foot">
        <div className="dots">
          {pages.map((p, i) => (
            <button key={p.title} aria-label={`Trang ${i + 1}`} className={i === page ? 'active' : ''} onClick={() => go(i)} />
          ))}
        </div>
        <button className="primary" onClick={() => (last ? onDone() : go(page + 1))}>
          {last ? 'Bắt đầu dùng' : 'Tiếp'}
        </button>
      </div>
    </div>
  );
}
