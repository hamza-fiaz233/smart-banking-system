import { Link } from 'react-router-dom';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import useFetch from '../../hooks/useFetch';
import { useAuth } from '../../context/AuthContext';
import { Card, CardSkeleton, EmptyState, ErrorBanner, Gauge, Money, PageHeader, Table, TableSkeleton, Skeleton } from '../../components/ui';
import { fmtDate, fmtPKR, monthName } from '../../utils/format';
import { PALETTE } from './Spending';
import useCountUp from '../../hooks/useCountUp';

export default function Dashboard() {
  const { user } = useAuth();
  const acc = useFetch('/my/accounts');
  const score = useFetch('/my/credit-score');
  const recent = useFetch('/my/transactions/recent', { params: { limit: 8 } });
  const spend = useFetch('/my/spending');

  const accounts = acc.data?.items || [];
  const total = accounts.filter((a) => a.status !== 'CLOSED').reduce((s, a) => s + Number(a.balance), 0);
  const shownTotal = useCountUp(total);

  // latest month that has spending
  const rows = spend.data?.items || [];
  const latest = rows.reduce((m, r) => (r.spend_year * 100 + r.spend_month > m ? r.spend_year * 100 + r.spend_month : m), 0);
  const ly = Math.floor(latest / 100); const lm = latest % 100;
  const pie = rows.filter((r) => r.spend_year === ly && r.spend_month === lm).map((r) => ({ name: r.category_name, value: Number(r.total_spent) }));

  return (
    <>
      <PageHeader title={`Assalam-o-Alaikum, ${user.profile?.fullName?.split(' ')[0] || ''}`} subtitle="Here is where your money stands today." />
      <ErrorBanner message={acc.error || score.error || recent.error} onRetry={() => { acc.reload(); score.reload(); recent.reload(); }} />

      <div className="stagger mt-4 grid gap-5 lg:grid-cols-3">
        <section className="khatam relative overflow-hidden rounded-2xl p-6 text-white shadow-panel lg:col-span-2">
          <p className="text-sm text-pine-100/80">Total balance across {accounts.length || '—'} account{accounts.length === 1 ? '' : 's'}</p>
          {acc.loading ? <Skeleton className="mt-3 h-10 w-64 !bg-white/20" /> : <p className="mt-2 font-display text-4xl font-bold sm:text-5xl">{fmtPKR(shownTotal)}</p>}
          <div className="mt-6 grid gap-3 sm:grid-cols-2">
            {acc.loading && <Skeleton className="h-16 !bg-white/15" />}
            {accounts.slice(0, 4).map((a) => (
              <Link key={a.account_id} to="/accounts" className="hover-lift rounded-xl bg-pine-950/45 px-4 py-3 ring-1 ring-white/10 hover:bg-pine-950/60">
                <p className="truncate text-xs text-pine-200/80">{a.type_name} · …{a.account_no.slice(-4)}</p>
                <p className="mt-0.5 font-display text-lg font-semibold">{fmtPKR(a.balance)}</p>
              </Link>
            ))}
          </div>
        </section>

        <Card title="Credit score">
          {score.loading ? <Skeleton className="mx-auto h-24 w-48" /> : score.data && (
            <>
              <Gauge score={score.data.live_score} rating={score.data.rating} />
              <p className="mt-4 text-center text-xs text-mute">Live score from your activity and repayments. Stored score on file: {score.data.stored_score}.</p>
            </>
          )}
        </Card>

        <Card title="Recent transactions" className="lg:col-span-2" pad={false} action={<Link to="/accounts" className="text-sm font-semibold text-pine-700">All accounts</Link>}>
          {recent.loading ? <TableSkeleton rows={5} cols={4} /> : (recent.data?.items.length ? (
            <Table><thead><tr><th className="th">Date</th><th className="th">Details</th><th className="th">Category</th><th className="th text-right">Amount</th></tr></thead>
              <tbody className="divide-y divide-line">
                {recent.data.items.map((t) => {
                  const credit = ['DEPOSIT', 'TRANSFER_IN'].includes(t.txn_type);
                  return (
                    <tr key={t.txn_id}>
                      <td className="td whitespace-nowrap text-mute">{fmtDate(t.txn_date)}</td>
                      <td className="td"><p className="font-medium">{t.description || t.txn_type}</p><p className="text-xs text-mute">…{t.account_no.slice(-4)}</p></td>
                      <td className="td text-mute">{t.category_name}</td>
                      <td className={`td whitespace-nowrap text-right font-semibold ${credit ? 'text-pine-700' : 'text-ink'}`}>{credit ? '+' : '−'} {fmtPKR(t.amount)}</td>
                    </tr>
                  );
                })}
              </tbody></Table>
          ) : <EmptyState icon="wallet" title="No transactions yet">Your activity will appear here.</EmptyState>)}
        </Card>

        <Card title={latest ? `Spending · ${monthName(lm)} ${ly}` : 'Spending'}>
          {spend.loading ? <CardSkeleton rows={4} /> : pie.length ? (
            <>
              <div className="h-48">
                <ResponsiveContainer><PieChart><Pie data={pie} dataKey="value" nameKey="name" innerRadius={48} outerRadius={78} paddingAngle={2} stroke="none">
                  {pie.map((_, i) => <Cell key={i} fill={PALETTE[i % PALETTE.length]} />)}</Pie><Tooltip formatter={(v) => fmtPKR(v)} /></PieChart></ResponsiveContainer>
              </div>
              <ul className="mt-2 space-y-1 text-sm">
                {pie.slice(0, 4).map((p, i) => <li key={p.name} className="flex items-center justify-between"><span className="flex items-center gap-2"><i className="h-2.5 w-2.5 rounded-sm" style={{ background: PALETTE[i % PALETTE.length] }} />{p.name}</span><Money value={p.value} /></li>)}
              </ul>
            </>
          ) : <EmptyState icon="chart" title="No spending yet">Card and bill payments will be charted here.</EmptyState>}
        </Card>
      </div>
    </>
  );
}
