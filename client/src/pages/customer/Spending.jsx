import { useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import useFetch from '../../hooks/useFetch';
import { Card, CardSkeleton, EmptyState, ErrorBanner, Money, PageHeader, Select, Table } from '../../components/ui';
import { fmtCompact, fmtPKR, monShort, monthName } from '../../utils/format';

export const PALETTE = ['#0F6B55', '#B58B2A', '#2B5C8A', '#B42318', '#6B4E9B', '#3E9C86', '#8A5A0B', '#66756F'];

export default function Spending() {
  const { data, loading, error, reload } = useFetch('/my/spending');
  const rows = data?.items || [];
  const months = useMemo(() => [...new Set(rows.map((r) => r.spend_year * 100 + r.spend_month))].sort((a, b) => a - b), [rows]);
  const cats = useMemo(() => [...new Set(rows.map((r) => r.category_name))], [rows]);
  const [pick, setPick] = useState(null);
  const sel = pick ?? months[months.length - 1];

  const stacked = months.map((k) => {
    const o = { month: `${monShort(k % 100)} ${String(Math.floor(k / 100)).slice(2)}` };
    rows.filter((r) => r.spend_year * 100 + r.spend_month === k).forEach((r) => { o[r.category_name] = Number(r.total_spent); });
    return o;
  });
  const pie = rows.filter((r) => r.spend_year * 100 + r.spend_month === sel).map((r) => ({ name: r.category_name, value: Number(r.total_spent), count: r.txn_count }));
  const total = pie.reduce((s, p) => s + p.value, 0);

  return (
    <>
      <PageHeader title="Spending analytics" subtitle="Card, bill and cash spending by category (income and transfers are excluded)." />
      <ErrorBanner message={error} onRetry={reload} />
      {loading ? <CardSkeleton rows={6} /> : !rows.length ? <Card><EmptyState icon="chart" title="Nothing to analyse yet">Once you make payments or withdrawals, they'll be grouped by category here.</EmptyState></Card> : (
        <div className="grid gap-5 lg:grid-cols-5">
          <Card title="Monthly spending by category" className="lg:col-span-3">
            <div className="h-72"><ResponsiveContainer>
              <BarChart data={stacked} margin={{ left: 0, right: 8, top: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#DCE1D8" vertical={false} /><XAxis dataKey="month" tick={{ fontSize: 12 }} /><YAxis tickFormatter={fmtCompact} tick={{ fontSize: 12 }} width={56} />
                <Tooltip formatter={(v) => fmtPKR(v)} /><Legend wrapperStyle={{ fontSize: 12 }} />
                {cats.map((c, i) => <Bar key={c} dataKey={c} stackId="a" fill={PALETTE[i % PALETTE.length]} />)}
              </BarChart></ResponsiveContainer></div>
          </Card>
          <Card title="Category split" className="lg:col-span-2" action={
            <Select aria-label="Month" value={sel} onChange={(e) => setPick(Number(e.target.value))}>{months.map((k) => <option key={k} value={k}>{monthName(k % 100)} {Math.floor(k / 100)}</option>)}</Select>}>
            <div className="h-56"><ResponsiveContainer><PieChart><Pie data={pie} dataKey="value" nameKey="name" innerRadius={52} outerRadius={86} paddingAngle={2} stroke="none">
              {pie.map((p, i) => <Cell key={p.name} fill={PALETTE[cats.indexOf(p.name) % PALETTE.length]} />)}</Pie><Tooltip formatter={(v) => fmtPKR(v)} /></PieChart></ResponsiveContainer></div>
            <p className="mt-1 text-center text-sm text-mute">Total <span className="font-display text-lg font-bold text-ink">{fmtPKR(total)}</span></p>
          </Card>
          <Card title="Breakdown" className="lg:col-span-5" pad={false}>
            <Table><thead><tr><th className="th">Category</th><th className="th text-right">Transactions</th><th className="th text-right">Spent</th><th className="th text-right">Share</th></tr></thead>
              <tbody className="divide-y divide-line">{[...pie].sort((a, b) => b.value - a.value).map((p) => (
                <tr key={p.name}><td className="td"><span className="mr-2 inline-block h-2.5 w-2.5 rounded-sm" style={{ background: PALETTE[cats.indexOf(p.name) % PALETTE.length] }} />{p.name}</td>
                  <td className="td text-right">{p.count}</td><td className="td text-right font-medium"><Money value={p.value} /></td><td className="td text-right text-mute">{total ? Math.round((p.value / total) * 100) : 0}%</td></tr>))}</tbody></Table>
          </Card>
        </div>
      )}
    </>
  );
}
