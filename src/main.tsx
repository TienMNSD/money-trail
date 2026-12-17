import React from 'react';
import ReactDOM from 'react-dom/client';
import { App } from './App';
import { db } from './core/db';
import './styles.css';

const root = ReactDOM.createRoot(document.getElementById('root')!);

// Another tab still has the old version open: the upgrade waits (open() neither resolves nor fails).
db.on('blocked', () =>
  root.render(
    <div className="db-error" role="alert">
      <h1>Đang chờ cập nhật dữ liệu</h1>
      <p>App đang mở ở một tab hoặc cửa sổ khác. Hãy đóng các tab đó, app sẽ tự tiếp tục.</p>
    </div>,
  ),
);

// Opening the database runs the upgrades: if that fails, say so instead of a blank screen.
// Nothing is deleted here: the data stays as it was.
db.open()
  .then(() =>
    root.render(
      <React.StrictMode>
        <App />
      </React.StrictMode>,
    ),
  )
  .catch((e: unknown) => {
    console.error(e);
    const newer = (e as { name?: string })?.name === 'VersionError';
    root.render(
      <div className="db-error" role="alert">
        <h1>Không mở được dữ liệu</h1>
        <p>
          {newer
            ? 'Dữ liệu trên máy được tạo bởi phiên bản app mới hơn bản đang chạy. Hãy mở app khi có mạng để cập nhật, rồi thử lại.'
            : 'App không đọc được dữ liệu trên máy. Hãy đóng các tab khác đang mở app này rồi tải lại.'}
        </p>
        <p className="muted small">Dữ liệu của bạn chưa bị xoá. Lỗi: {String((e as Error)?.message ?? e)}</p>
        <button className="primary" onClick={() => location.reload()}>Tải lại</button>
      </div>,
    );
  });
