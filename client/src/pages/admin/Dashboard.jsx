import { Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Link } from 'react-router-dom';
import useFetch from '../../hooks/useFetch';
import { Card, CardSkeleton, ErrorBanner, PageHeader, Stat, Table } from '../../components/ui';
import { fmtCompact, fmtInt, fmtPKR } from '../../utils/format';
import { PALETTE } from '../customer/Spending';

export default function AdminDashboard() {
  const { data, loading, error, reload } = useFetch('/admin/dashboard');
  const t = data?.totals;
  const branches = (data?.branches || []).map((b) => ({ ...b, name: b.branch_name.replace(' Branch', ''), deposits: Number(b.total_deposits) }));
  const types = (data?.accountsByType || []).map((x) => ({ name: x.type_name, value: Number(x.total) }));
  return (
    <>
      <PageHeader title="Branch dashboard" subtitle="Live position across all branches." />
      <ErrorBanner message={error} onRetry={reload} />
      {loading ? <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"><CardSkeleton /><CardSkeleton /><CardSkeleton /><CardSkeleton /></div> : data && (
        <div className="space-y-5">
          <div className="stagger grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Stat label="Total deposits" value={`Rs. ${fmtCompact(t.total_deposits)}`} sub={fmtPKR(t.total_deposits)} />
            <Stat label="Customers · Accounts" value={`${fmtInt(t.customers)} · ${fmtInt(t.accounts)}`} sub={`${fmtInt(t.txns_today)} transactions today`} />
            <Stat label="Active loans" value={fmtInt(t.active_loans)} sub={`${fmtPKR(t.loans_outstanding)} outstanding`} />
            <Link to="/admin/fraud" className="block"><Stat label="Open fraud alerts" value={fmtInt(t.open_alerts)} tone={Number(t.open_alerts) ? 'danger' : undefined} sub="Review queue →" /></Link>
          </div>
          <div className="grid gap-5 lg:grid-cols-5">
            <Card title="Deposits by branch" className="lg:col-span-3"><div className="h-72"><ResponsiveContainer>
              <BarChart data={branches} margin={{ left: 0, right: 8 }}><CartesianGrid strokeDasharray="3 3" stroke="#DCE1D8" vertical={false} /><XAxis dataKey="name" tick={{ fontSize: 11 }} interval={0} /><YAxis tickFormatter={fmtCompact} tick={{ fontSize: 12 }} width={56} />
                <Tooltip formatter={(v) => fmtPKR(v)} /><Bar dataKey="deposits" name="Deposits" fill="#0F6B55" radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer></div></Card>
            <Card title="Deposits by account type" className="lg:col-span-2"><div className="h-72"><ResponsiveContainer>
              <PieChart><Pie data={types} dataKey="value" nameKey="name" innerRadius={50} outerRadius={80} paddingAngle={2} stroke="none">{types.map((_, i) => <Cell key={i} fill={PALETTE[i % PALETTE.length]} />)}</Pie><Tooltip formatter={(v) => fmtPKR(v)} /><Legend wrapperStyle={{ fontSize: 12 }} /></PieChart></ResponsiveContainer></div></Card>
          </div>
          <Card title="Branch performance" pad={false}>
            <Table><thead><tr><th className="th">Branch</th><th className="th">City</th><th className="th text-right">Customers</th><th className="th text-right">Accounts</th><th className="th text-right">Total deposits</th></tr></thead>
              <tbody className="divide-y divide-line">{data.branches.map((b) => <tr key={b.branch_id}><td className="td font-medium">{b.branch_name}</td><td className="td text-mute">{b.city}</td><td className="td text-right">{b.customers}</td><td className="td text-right">{b.accounts}</td><td className="td text-right font-semibold">{fmtPKR(b.total_deposits)}</td></tr>)}</tbody></Table>
          </Card>
        </div>)}
    </>
  );
}
