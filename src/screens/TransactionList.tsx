import { useState } from 'react';
import type { NavProps } from '../App';
import { useAccounts, useAllTransactions, useCategories } from '../ui/hooks';
import { bankGaps, totals } from '../core/stats';
import { MonthPicker, TxRow } from '../ui/components';
import { dayLabel, formatVnd } from '../ui/format';
import { fold } from '../core/text';
import type { Transaction } from '../core/types';

/** 'all', 'review', or an account id. */
type Filter = string;

export function TransactionList({ month, setMonth, onEdit }: NavProps) {
  const all = useAllTransactions();
  const { map } = useCategories();
  const accounts = useAccounts();
  const [filter, setFilter] = useState<Filter>('all');
  const [q, setQ] = useState('');
  if (!all) return <div className="loading">Đang tải…</div>;

  const gaps = bankGaps(all);
  const fq = fold(q);
  const txs = all.filter((t) => {
    if (filter !== 'review' && !t.datetime.startsWith(month)) return false;
    if (filter !== 'all' && filter !== 'review' && t.accountId !== filter) return false;
    if (filter === 'review' && !(t.partial || gaps.has(t.id!))) return false;
    if (fq && !fold(`${t.memo} ${t.counterparty ?? ''} ${t.note ?? ''} ${map.get(t.categoryId ?? '')?.name ?? ''}`).includes(fq))
      return false;
    return true;
  });
  const tot = totals(txs, map);

  const groups = new Map<string, Transaction[]>();
  for (const t of txs) {
    const d = t.datetime.slice(0, 10);
    if (!groups.has(d)) groups.set(d, []);
    groups.get(d)!.push(t);
  }

  return (
    <>
      <header className="page-head">
        <h1>Giao dịch</h1>
        {filter !== 'review' && <MonthPicker month={month} setMonth={setMonth} />}
      </header>
      <div className="chips">
        {(
          [
            ['all', 'Tất cả'],
            ...accounts.list.map((a) => [a.id, `${a.type === 'cash' ? '💵' : '🏦'} ${a.name}`]),
            ['review', '⚠️ Cần kiểm tra'],
          ] as [Filter, string][]
        ).map(([k, l]) => (
          <button key={k} className={`chip ${filter === k ? 'active' : ''}`} onClick={() => setFilter(k)}>
            {l}
          </button>
        ))}
      </div>
      <input className="search" placeholder="Tìm nội dung, người nhận…" value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="mini-summary">
        <span className="pos">+{formatVnd(tot.income)}</span>
        <span className="neg">{tot.expense >= 0 ? `−${formatVnd(tot.expense)}` : `+${formatVnd(-tot.expense)}`}</span>
      </div>
      {filter === 'review' && txs.length > 0 && (
        <p className="muted small-pad">
          “Lệch số dư”: số dư sau giao dịch không khớp với giao dịch liền trước — thường do còn giao dịch chưa chụp ảnh,
          hoặc app đọc sai số. Hãy chụp bổ sung đoạn bị thiếu, hoặc sửa số tiền.
        </p>
      )}
      {txs.length === 0 && <p className="muted center">Không có giao dịch.</p>}
      {[...groups.entries()].map(([day, list]) => {
        const net = list.reduce((s, t) => s + (map.get(t.categoryId ?? '')?.kind === 'transfer' ? 0 : t.amount), 0);
        return (
          <section key={day} className="day-group">
            <div className="day-head">
              <span>{dayLabel(day)}</span>
              <span className={net >= 0 ? 'pos' : 'neg'}>{formatVnd(net, true)}</span>
            </div>
            {list.map((t) => (
              <TxRow key={t.id} t={t} cat={map.get(t.categoryId ?? '')} accountName={accounts.map.get(t.accountId ?? '')?.name} warn={gaps.has(t.id!)} onClick={() => onEdit(t)} />
            ))}
          </section>
        );
      })}
    </>
  );
}
