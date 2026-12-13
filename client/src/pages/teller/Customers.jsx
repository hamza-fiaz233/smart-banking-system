import { useState } from 'react';
import { Link } from 'react-router-dom';
import useFetch from '../../hooks/useFetch';
import { useAuth } from '../../context/AuthContext';
import { Card, CardSkeleton, EmptyState, ErrorBanner, Modal, Money, PageHeader, Pagination, StatusBadge, Table, TableSkeleton, TextInput } from '../../components/ui';
import { Icon } from '../../components/Icon';
import { StatementView, TransactionList } from '../customer/Accounts';
import { fmtDate } from '../../utils/format';

function Detail({ id, onClose }) {
  const { data, loading, error, reload } = useFetch(`/customers/${id}`);
  const [acct, setAcct] = useState(null); const [tab, setTab] = useState('txns');
  const c = data?.customer;
  return (
    <Modal open onClose={onClose} wide title={c ? c.full_name : 'Customer'}>
      <ErrorBanner message={error} onRetry={reload} />
      {loading ? <CardSkeleton rows={6} /> : data && (
        <div className="space-y-5">
          <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
            {[['Customer #', c.customer_id], ['CNIC', c.cnic], ['Phone', c.phone], ['Email', c.email], ['City', c.city], ['Address', c.address], ['Occupation', c.occupation || '—'], ['Monthly income', <Money value={c.monthly_income} />],
              ['Branch', c.branch_name], ['Joined', fmtDate(c.joined_on)], ['Status', <StatusBadge value={c.status} />], ['Credit score on file', c.credit_score]].map(([k, v]) => (
              <div key={k} className="flex justify-between gap-3 border-b border-line/60 py-1.5"><dt className="text-mute">{k}</dt><dd className="text-right font-medium">{v}</dd></div>))}
          </dl>
          <div><h3 className="mb-2 font-bold">Accounts</h3>
            {data.accounts.length ? <div className="overflow-hidden rounded-lg border border-line"><Table><tbody className="divide-y divide-line">{data.accounts.map((a) => (
              <tr key={a.account_id} className={acct === a.account_id ? 'bg-pine-50' : ''}><td className="td"><p className="font-medium">{a.type_name}</p><p className="text-xs text-mute">{a.account_no}</p></td><td className="td"><StatusBadge value={a.status} /></td>
                <td className="td text-right font-semibold"><Money value={a.balance} /></td><td className="td text-right"><button className="btn-ghost" onClick={() => setAcct(acct === a.account_id ? null : a.account_id)}>{acct === a.account_id ? 'Hide' : 'Activity'}</button></td></tr>))}</tbody></Table></div>
              : <p className="text-sm text-mute">No accounts yet. <Link className="font-semibold text-pine-700 underline" to="/teller/open-account">Open one</Link>.</p>}
          </div>
          {acct && (<div>
            <div className="mb-3 flex gap-1 border-b border-line">{[['txns', 'Transactions'], ['statement', 'Statement']].map(([k, l]) => <button key={k} onClick={() => setTab(k)} className={`-mb-px border-b-2 px-3 py-1.5 text-sm font-semibold ${tab === k ? 'border-pine-600 text-pine-700' : 'border-transparent text-mute'}`}>{l}</button>)}</div>
            {tab === 'txns' ? <TransactionList key={acct} base="/accounts" accountId={acct} /> : <StatementView key={acct} base="/accounts" accountId={acct} />}
          </div>)}
          <div className="grid gap-5 sm:grid-cols-2">
            <div><h3 className="mb-2 font-bold">Loans</h3>{data.loans.length ? <ul className="space-y-1.5 text-sm">{data.loans.map((l) => <li key={l.loan_id} className="flex justify-between rounded border border-line px-3 py-2"><span>#{l.loan_id} {l.loan_type.toLowerCase()} · <Money value={l.principal} /></span><StatusBadge value={l.status} /></li>)}</ul> : <p className="text-sm text-mute">No loans.</p>}</div>
            <div><h3 className="mb-2 font-bold">Cards</h3>{data.cards.length ? <ul className="space-y-1.5 text-sm">{data.cards.map((k) => <li key={k.card_id} className="flex justify-between rounded border border-line px-3 py-2"><span>{k.card_no_masked}</span><StatusBadge value={k.status} /></li>)}</ul> : <p className="text-sm text-mute">No cards.</p>}</div>
          </div>
        </div>)}
    </Modal>
  );
}

export default function Customers() {
  const { user } = useAuth();
  const [q, setQ] = useState(''); const [term, setTerm] = useState(''); const [page, setPage] = useState(1); const [open, setOpen] = useState(null);
  const { data, loading, error, reload } = useFetch('/customers', { params: { search: term, page, pageSize: 10 } });
  const items = data?.items || [];
  return (
    <>
      <PageHeader title="Customers" subtitle={`Signed in as ${user.profile?.fullName || user.username}. CNICs are masked in the list; open a customer to verify identity.`}
        actions={<Link to="/teller/register" className="btn-primary"><Icon name="plus" className="h-4 w-4" /> Register customer</Link>} />
      <form onSubmit={(e) => { e.preventDefault(); setPage(1); setTerm(q.trim()); }} className="mb-4 flex gap-2" role="search">
        <div className="relative flex-1"><span className="pointer-events-none absolute left-3 top-3 text-mute"><Icon name="search" className="h-4 w-4" /></span>
          <TextInput className="pl-9" aria-label="Search customers" placeholder="Search by name, CNIC, phone, email or customer #" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <button className="btn-primary">Search</button>
        {term && <button type="button" className="btn-secondary" onClick={() => { setQ(''); setTerm(''); setPage(1); }}>Clear</button>}
      </form>
      <ErrorBanner message={error} onRetry={reload} />
      <Card pad={false}>
        {loading ? <TableSkeleton rows={6} cols={5} /> : !items.length ? <EmptyState icon="search" title={term ? 'No customers found' : 'No customers'}>{term ? `Nothing matches “${term}”. Try a name, CNIC or phone number.` : 'Registered customers will be listed here.'}</EmptyState> : (
          <>
            <Table><thead><tr><th className="th">Customer</th><th className="th">CNIC</th><th className="th">Phone</th><th className="th">City</th><th className="th text-right">Accounts</th><th className="th text-right">Total balance</th><th className="th">Status</th></tr></thead>
              <tbody className="divide-y divide-line">{items.map((c) => (
                <tr key={c.customer_id} className="cursor-pointer hover:bg-pine-50/50" onClick={() => setOpen(c.customer_id)}>
                  <td className="td"><button className="text-left font-semibold text-pine-700 hover:underline" onClick={(e) => { e.stopPropagation(); setOpen(c.customer_id); }}>{c.full_name}</button><p className="text-xs text-mute">#{c.customer_id} · {c.email}</p></td>
                  <td className="td text-xs">{c.cnic}</td><td className="td">{c.phone}</td><td className="td">{c.city}</td><td className="td text-right">{c.accounts}</td><td className="td text-right font-medium"><Money value={c.total_balance} /></td><td className="td"><StatusBadge value={c.status} /></td></tr>))}</tbody></Table>
            <Pagination page={data.page} pages={data.pages} total={data.total} onPage={setPage} />
          </>)}
      </Card>
      {open && <Detail id={open} onClose={() => setOpen(null)} />}
    </>
  );
}
