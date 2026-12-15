import { useEffect, useState } from 'react';
import { Home } from './screens/Home';
import { TransactionList } from './screens/TransactionList';
import { Reports } from './screens/Reports';
import { Settings } from './screens/Settings';
import { ImportSheet } from './screens/ImportSheet';
import { CashForm } from './screens/CashForm';
import { TxEditor } from './screens/TxEditor';
import { requestPersistence } from './core/db';
import { nowLocalIso } from './core/text';
import type { Transaction } from './core/types';
import { useUpdatePrompt } from './ui/update';

export type Tab = 'home' | 'list' | 'reports' | 'settings';
type Sheet = null | 'add' | 'import' | 'cash';

export function App() {
  const [tab, setTab] = useState<Tab>('home');
  const [month, setMonth] = useState(nowLocalIso().slice(0, 7));
  const [sheet, setSheet] = useState<Sheet>(null);
  const [editing, setEditing] = useState<number | null>(null);
  const needRefresh = useUpdatePrompt();

  useEffect(() => {
    requestPersistence();
  }, []);

  const onEdit = (t: Transaction) => setEditing(t.id ?? null);
  const nav = { month, setMonth, onEdit, goTo: setTab };

  return (
    <div className="app">
      <main className="content">
        {tab === 'home' && <Home {...nav} />}
        {tab === 'list' && <TransactionList {...nav} />}
        {tab === 'reports' && <Reports {...nav} />}
        {tab === 'settings' && <Settings />}
      </main>

      <nav className="tabbar">
        <TabBtn icon="🏠" label="Tổng quan" active={tab === 'home'} onClick={() => setTab('home')} />
        <TabBtn icon="📋" label="Giao dịch" active={tab === 'list'} onClick={() => setTab('list')} />
        <button className="tab-add" aria-label="Thêm giao dịch" onClick={() => setSheet('add')}>
          +
        </button>
        <TabBtn icon="📊" label="Báo cáo" active={tab === 'reports'} onClick={() => setTab('reports')} />
        <TabBtn icon="⚙️" label="Cài đặt" active={tab === 'settings'} onClick={() => setTab('settings')} />
      </nav>

      {sheet === 'add' && (
        <div className="sheet-backdrop" onClick={() => setSheet(null)}>
          <div className="sheet sheet-small" onClick={(e) => e.stopPropagation()}>
            <h3>Thêm giao dịch</h3>
            <button className="big-choice" onClick={() => setSheet('import')}>
              <span>🏦</span>
              <div>
                <b>Ảnh chụp Vietcombank</b>
                <small>Chọn ảnh màn hình “Biến động”, app tự đọc</small>
              </div>
            </button>
            <button className="big-choice" onClick={() => setSheet('cash')}>
              <span>💵</span>
              <div>
                <b>Tiền mặt</b>
                <small>Nhập tay khoản thu / chi tiền mặt</small>
              </div>
            </button>
          </div>
        </div>
      )}
      {sheet === 'import' && <ImportSheet onClose={() => setSheet(null)} onEdit={onEdit} />}
      {sheet === 'cash' && <CashForm onClose={() => setSheet(null)} />}
      {editing != null && <TxEditor id={editing} onClose={() => setEditing(null)} />}
      {needRefresh && !sheet && editing == null && (
        <button className="update-banner" onClick={needRefresh}>
          ✨ Có bản cập nhật mới — chạm để tải lại
        </button>
      )}
    </div>
  );
}

function TabBtn(p: { icon: string; label: string; active: boolean; onClick: () => void }) {
  return (
    <button className={`tab ${p.active ? 'active' : ''}`} onClick={p.onClick}>
      <span className="tab-icon">{p.icon}</span>
      <span className="tab-label">{p.label}</span>
    </button>
  );
}

export interface NavProps {
  month: string;
  setMonth: (m: string) => void;
  onEdit: (t: Transaction) => void;
  goTo: (t: Tab) => void;
}
