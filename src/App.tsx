import { useEffect, useRef, useState } from 'react';
import { Home } from './screens/Home';
import { TransactionList } from './screens/TransactionList';
import { Reports } from './screens/Reports';
import { Settings } from './screens/Settings';
import { ImportSheet } from './screens/ImportSheet';
import { ManualForm } from './screens/ManualForm';
import { AccountSheet } from './screens/AccountSheet';
import { TxEditor } from './screens/TxEditor';
import { db, getSetting, requestPersistence, setSetting } from './core/db';
import { repairCreatedAt } from './core/reminder';
import { Onboarding } from './screens/Onboarding';
import { useLiveQuery } from 'dexie-react-hooks';
import { nowLocalIso } from './core/text';
import type { Account, Transaction } from './core/types';
import { useUpdatePrompt } from './ui/update';
import { followMonth } from './ui/format';

export type Tab = 'home' | 'list' | 'reports' | 'settings';
type Sheet = null | 'add' | 'import' | 'manual' | 'account';

export function App() {
  const [tab, setTab] = useState<Tab>('home');
  const [month, setMonth] = useState(nowLocalIso().slice(0, 7));
  // The app can stay open across the 1st: follow the new month if the user was on the current one.
  const currentMonth = useRef(month);
  useEffect(() => {
    const onShow = () => {
      if (document.visibilityState !== 'visible') return;
      const now = nowLocalIso().slice(0, 7);
      const prev = currentMonth.current;
      currentMonth.current = now;
      setMonth((m) => followMonth(m, prev, now));
    };
    document.addEventListener('visibilitychange', onShow);
    return () => document.removeEventListener('visibilitychange', onShow);
  }, []);
  const [sheet, setSheet] = useState<Sheet>(null);
  const [editing, setEditing] = useState<number | null>(null);
  /** Account being edited in the account sheet (undefined = adding a new one). */
  const [editAccount, setEditAccount] = useState<Account | undefined>(undefined);
  const openAccount = (a?: Account) => {
    setEditAccount(a);
    setSheet('account');
  };
  const needRefresh = useUpdatePrompt();

  // Shown once on first run (and again from Settings). undefined = still loading.
  const onboardingDone = useLiveQuery(() => getSetting<boolean>('onboardingDone', false));
  const [showGuide, setShowGuide] = useState(false);
  const [guideDismissed, setGuideDismissed] = useState(false);
  const closeGuide = () => {
    setShowGuide(false);
    setGuideDismissed(true); // close now even if saving the flag fails
    setSetting('onboardingDone', true).catch(() => {});
  };

  useEffect(() => {
    requestPersistence();
    // Broken createdAt (hand-edited backup, bad clock) would silence the backup reminder forever.
    repairCreatedAt(db, Date.now()).catch(() => {});
  }, []);

  const onEdit = (t: Transaction) => setEditing(t.id ?? null);
  const nav = { month, setMonth, onEdit, goTo: setTab, onAddAccount: () => openAccount(), onEditAccount: openAccount };

  return (
    <div className="app">
      <main className="content">
        {tab === 'home' && <Home {...nav} />}
        {tab === 'list' && <TransactionList {...nav} />}
        {tab === 'reports' && <Reports {...nav} />}
        {tab === 'settings' && <Settings onShowGuide={() => setShowGuide(true)} onOpenAccount={openAccount} />}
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
                <b>Ảnh chụp ngân hàng</b>
                <small>Chọn tài khoản rồi chọn ảnh màn hình biến động, app tự đọc</small>
              </div>
            </button>
            <button className="big-choice" onClick={() => setSheet('manual')}>
              <span>✍️</span>
              <div>
                <b>Nhập tay</b>
                <small>Thu / chi / chuyển tiền, cho tiền mặt hoặc bất kỳ tài khoản nào</small>
              </div>
            </button>
          </div>
        </div>
      )}
      {sheet === 'import' && <ImportSheet onClose={() => setSheet(null)} onEdit={onEdit} onAddAccount={() => openAccount()} />}
      {sheet === 'manual' && <ManualForm onClose={() => setSheet(null)} />}
      {sheet === 'account' && <AccountSheet account={editAccount} onClose={() => setSheet(null)} />}
      {editing != null && <TxEditor id={editing} onClose={() => setEditing(null)} />}
      {needRefresh && !sheet && editing == null && (
        <button className="update-banner" onClick={needRefresh}>
          ✨ Có bản cập nhật mới — chạm để tải lại
        </button>
      )}
      {(showGuide || (onboardingDone === false && !guideDismissed)) && <Onboarding onDone={closeGuide} />}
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
  onAddAccount: () => void;
  onEditAccount: (a: Account) => void;
}
