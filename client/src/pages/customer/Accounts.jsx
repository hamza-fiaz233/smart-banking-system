import { useState } from 'react';
import useFetch from '../../hooks/useFetch';
import { Card, EmptyState, ErrorBanner, Money, Notice, PageHeader, Pagination, Select, StatusBadge, Table, TableSkeleton, CardSkeleton } from '../../components/ui';
import { Icon } from '../../components/Icon';
import { fmtDate, fmtDateTime, fmtPKR, monthName } from '../../utils/format';

export function StatementView({ base, accountId }) {
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);
  const st = useFetch(`${base}/${accountId}/statement`, { params: { year, month } });
  const years = Array.from({ length: 5 }, (_, i) => now.getFullYear() - i);
  const d = st.data;
  return (
    <div>
      <div className="no-print mb-4 flex flex-wrap items-end gap-3">
        <div><label className="mb-1 block text-xs font-semibold text-mute" htmlFor="sm">Month</label>
          <Select id="sm" value={month} onChange={(e) => setMonth(Number(e.target.value))}>{Array.from({ length: 12 }, (_, i) => <option key={i} value={i + 1}>{monthName(i + 1)}</option>)}</Select></div>
        <div><label className="mb-1 block text-xs font-semibold text-mute" htmlFor="sy">Year</label>
          <Select id="sy" value={year} onChange={(e) => setYear(Number(e.target.value))}>{years.map((y) => <option key={y}>{y}</option>)}</Select></div>
        <button className="btn-secondary" onClick={() => window.print()} disabled={!d}><Icon name="print" className="h-4 w-4" /> Print</button>
      </div>
      <ErrorBanner message={st.error} onRetry={st.reload} />
      {st.loading ? <CardSkeleton rows={5} /> : d && (
        <div className="panel">
          <div className="border-b border-line p-5">
            <p className="font-display text-lg font-bold">Statement of account · {d.header.statement_month}</p>
            <p className="mt-1 text-sm text-mute">{d.header.full_name} · {d.header.type_name}</p>
            <p className="text-sm text-mute">Account {d.header.account_no} · Current balance <span className="font-semibold text-ink">{fmtPKR(d.header.current_balance)}</span></p>
          </div>
          {d.transactions.length ? (
            <Table><thead><tr><th className="th">Date</th><th className="th">Description</th><th className="th">Category</th><th className="th text-right">Credit</th><th className="th text-right">Debit</th><th className="th text-right">Balance</th></tr></thead>
              <tbody className="divide-y divide-line">{d.transactions.map((t, i) => {
                const credit = ['DEPOSIT', 'TRANSFER_IN'].includes(t.txn_type);
                return <tr key={i}><td className="td whitespace-nowrap">{t.txn_time}</td><td className="td">{t.description || t.txn_type}</td><td className="td text-mute">{t.category_name}</td>
                  <td className="td text-right text-pine-700">{credit ? fmtPKR(t.amount) : ''}</td><td className="td text-right">{credit ? '' : fmtPKR(t.amount)}</td><td className="td text-right font-medium">{fmtPKR(t.balance_after)}</td></tr>;
              })}</tbody></Table>
          ) : <EmptyState icon="list" title="No transactions this month">Pick another month to see its activity.</EmptyState>}
          <div className="grid gap-px border-t border-line bg-line sm:grid-cols-3">
            {[['Transactions', d.summary.txn_count], ['Total credits', fmtPKR(d.summary.total_credits)], ['Total debits', fmtPKR(d.summary.total_debits)]].map(([l, v]) => (
              <div key={l} className="bg-white px-5 py-3"><p className="text-xs text-mute">{l}</p><p className="font-display text-lg font-bold">{v}</p></div>))}
          </div>
        </div>
      )}
    </div>
  );
}

export function TransactionList({ base, accountId }) {
  const [page, setPage] = useState(1);
  const tx = useFetch(`${base}/${accountId}/transactions`, { params: { page, pageSize: 10 } });
  return (
    <Card pad={false}>
      <ErrorBanner message={tx.error} onRetry={tx.reload} />
      {tx.loading ? <TableSkeleton rows={6} cols={5} /> : tx.data?.items.length ? (
        <>
          <Table><thead><tr><th className="th">Date</th><th className="th">Description</th><th className="th">Type</th><th className="th text-right">Amount</th><th className="th text-right">Balance after</th></tr></thead>
            <tbody className="divide-y divide-line">{tx.data.items.map((t) => {
              const credit = ['DEPOSIT', 'TRANSFER_IN'].includes(t.txn_type);
              return <tr key={t.txn_id}><td className="td whitespace-nowrap text-mute">{fmtDateTime(t.txn_date)}</td><td className="td"><p>{t.description || '—'}</p><p className="text-xs text-mute">{t.category_name}{t.city ? ` · ${t.city}` : ''}</p></td>
                <td className="td"><StatusBadge value={t.txn_type} /></td><td className={`td whitespace-nowrap text-right font-semibold ${credit ? 'text-pine-700' : ''}`}>{credit ? '+' : '−'} {fmtPKR(t.amount)}</td><td className="td text-right text-mute">{fmtPKR(t.balance_after)}</td></tr>;
            })}</tbody></Table>
          <Pagination page={tx.data.page} pages={tx.data.pages} total={tx.data.total} onPage={setPage} />
        </>
      ) : <EmptyState icon="wallet" title="No transactions">This account has no activity yet.</EmptyState>}
    </Card>
  );
}

export default function Accounts() {
  const acc = useFetch('/my/accounts');
  const [sel, setSel] = useState(null);
  const [tab, setTab] = useState('txns');
  const items = acc.data?.items || [];
  const current = sel ?? items[0]?.account_id;
  const a = items.find((x) => x.account_id === current);

  return (
    <>
      <PageHeader title="Accounts & Statements" subtitle="Browse activity and print monthly statements." />
      <ErrorBanner message={acc.error} onRetry={acc.reload} />
      {acc.loading ? <CardSkeleton rows={3} /> : !items.length ? <Card><EmptyState icon="wallet" title="No accounts yet">Visit a branch to open your first account.</EmptyState></Card> : (
        <>
          <div className="stagger no-print grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((x) => (
              <button key={x.account_id} onClick={() => setSel(x.account_id)} aria-pressed={x.account_id === current}
                className={`panel hover-lift p-4 text-left ${x.account_id === current ? 'ring-2 ring-pine-600' : ''}`}>
                <div className="flex items-start justify-between gap-2"><p className="font-semibold">{x.type_name}</p><StatusBadge value={x.status} /></div>
                <p className="mt-0.5 text-xs text-mute">{x.account_no}</p>
                <p className="mt-3 font-display text-xl font-bold"><Money value={x.balance} /></p>
                <p className="mt-1 text-xs text-mute">{x.branch_name} · open {x.age} · <StatusBadge value={x.category} /></p>
              </button>
            ))}
          </div>
          {a && a.status === 'FROZEN' && <div className="mt-4"><Notice tone="warn" title="This account is frozen">Debits and credits are blocked until the bank unfreezes it.</Notice></div>}
          <div className="no-print mt-6 flex gap-1 border-b border-line">
            {[['txns', 'Transactions'], ['statement', 'Monthly statement']].map(([k, l]) => (
              <button key={k} onClick={() => setTab(k)} className={`-mb-px border-b-2 px-4 py-2 text-sm font-semibold ${tab === k ? 'border-pine-600 text-pine-700' : 'border-transparent text-mute hover:text-ink'}`}>{l}</button>))}
          </div>
          <div className="mt-4">{tab === 'txns' ? <TransactionList key={current} base="/my/accounts" accountId={current} /> : <StatementView key={current} base="/my/accounts" accountId={current} />}</div>
        </>
      )}
    </>
  );
}
