import { useState } from 'react';
import useFetch from '../../hooks/useFetch';
import { Card, EmptyState, ErrorBanner, PageHeader, Select, StatusBadge, Table, TableSkeleton } from '../../components/ui';

export default function CreditRatings() {
  const { data, loading, error, reload } = useFetch('/admin/credit-ratings');
  const [band, setBand] = useState('');
  const items = (data?.items || []).filter((r) => !band || r.rating === band);
  return (
    <>
      <PageHeader title="Credit ratings" subtitle="Live score (computed from behaviour) next to the score stored on the customer record."
        actions={<Select aria-label="Filter rating" value={band} onChange={(e) => setBand(e.target.value)}><option value="">All ratings</option>{['EXCELLENT', 'GOOD', 'FAIR', 'POOR'].map((b) => <option key={b}>{b}</option>)}</Select>} />
      <ErrorBanner message={error} onRetry={reload} />
      <Card pad={false}>
        {loading ? <TableSkeleton rows={8} cols={5} /> : !items.length ? <EmptyState icon="star" title="No customers in this band" /> : (
          <Table><thead><tr><th className="th">Customer</th><th className="th text-right">Stored score</th><th className="th">Live score (300–900)</th><th className="th">Rating</th><th className="th text-right">Drift</th></tr></thead>
            <tbody className="divide-y divide-line">{items.map((r) => { const d = r.live_score - r.stored_score; return (
              <tr key={r.customer_id}><td className="td font-medium">{r.full_name}<span className="ml-2 text-xs text-mute">#{r.customer_id}</span></td><td className="td text-right">{r.stored_score}</td>
                <td className="td"><div className="flex items-center gap-3"><div className="h-2 w-40 overflow-hidden rounded-full bg-pine-100"><div className="h-full rounded-full bg-pine-600" style={{ width: `${((r.live_score - 300) / 600) * 100}%` }} /></div><span className="w-9 font-semibold">{r.live_score}</span></div></td>
                <td className="td"><StatusBadge value={r.rating} /></td><td className={`td text-right font-medium ${d > 0 ? 'text-pine-700' : d < 0 ? 'text-danger-600' : 'text-mute'}`}>{d > 0 ? '+' : ''}{d}</td></tr>); })}</tbody></Table>)}
      </Card>
    </>
  );
}
