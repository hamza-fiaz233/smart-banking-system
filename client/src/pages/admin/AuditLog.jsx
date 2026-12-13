import { useState } from 'react';
import useFetch from '../../hooks/useFetch';
import { Card, EmptyState, ErrorBanner, Field, PageHeader, Pagination, Select, StatusBadge, Table, TableSkeleton, TextInput } from '../../components/ui';
import { fmtDateTime } from '../../utils/format';

/** old/new are "k=v, k=v" strings written by the triggers; highlight only what changed */
function Diff({ a, b }) {
  const parse = (s) => Object.fromEntries((s || '').split(', ').filter(Boolean).map((p) => { const i = p.indexOf('='); return [p.slice(0, i), p.slice(i + 1)]; }));
  const o = parse(a); const n = parse(b);
  const keys = [...new Set([...Object.keys(o), ...Object.keys(n)])];
  if (!keys.length) return <span className="text-mute">—</span>;
  return <ul className="space-y-0.5 text-xs">{keys.map((k) => { const ch = o[k] !== n[k]; return <li key={k} className={ch ? 'font-semibold' : 'text-mute'}>{k}: {ch ? <><s className="text-danger-600">{o[k] ?? '∅'}</s> → <span className="text-pine-700">{n[k] ?? '∅'}</span></> : n[k] ?? o[k]}</li>; })}</ul>;
}

export default function AuditLog() {
  const [f, setF] = useState({ table: '', from: '', to: '' }); const [page, setPage] = useState(1);
  const { data, loading, error, reload } = useFetch('/admin/audit-log', { params: { page, pageSize: 15, table: f.table || undefined, from: f.from || undefined, to: f.to || undefined } });
  const items = data?.items || [];
  const set = (k) => (e) => { setPage(1); setF({ ...f, [k]: e.target.value }); };
  return (
    <>
      <PageHeader title="Audit log" subtitle="Every change to customers, accounts and loans, written by database triggers." />
      <div className="panel mb-4 grid gap-4 p-4 sm:grid-cols-4">
        <Field label="Table" htmlFor="at"><Select id="at" value={f.table} onChange={set('table')}><option value="">All tables</option>{data?.tables.map((t) => <option key={t}>{t}</option>)}</Select></Field>
        <Field label="From" htmlFor="af"><TextInput id="af" type="date" value={f.from} onChange={set('from')} /></Field>
        <Field label="To" htmlFor="ato"><TextInput id="ato" type="date" value={f.to} onChange={set('to')} /></Field>
        <div className="flex items-end"><button className="btn-secondary w-full" onClick={() => { setF({ table: '', from: '', to: '' }); setPage(1); }}>Reset filters</button></div>
      </div>
      <ErrorBanner message={error} onRetry={reload} />
      <Card pad={false}>
        {loading ? <TableSkeleton rows={8} cols={5} /> : !items.length ? <EmptyState icon="list" title="No audit entries">No entries match these filters.</EmptyState> : (
          <>
            <Table><thead><tr><th className="th">#</th><th className="th">When</th><th className="th">Record</th><th className="th">Action</th><th className="th">Change</th><th className="th">DB user</th></tr></thead>
              <tbody className="divide-y divide-line">{items.map((r) => (
                <tr key={r.log_id} className="align-top"><td className="td text-mute">{r.log_id}</td><td className="td whitespace-nowrap text-xs">{fmtDateTime(r.changed_at)}</td><td className="td"><p className="font-medium">{r.table_name}</p><p className="text-xs text-mute">id {r.record_id}</p></td>
                  <td className="td"><StatusBadge value={r.action_type === 'UPDATE' ? 'REVIEWED' : r.action_type === 'DELETE' ? 'REJECTED' : 'APPROVED'} /><p className="mt-0.5 text-xs">{r.action_type}</p></td>
                  <td className="td"><Diff a={r.old_value} b={r.new_value} /></td><td className="td text-xs text-mute">{r.changed_by}</td></tr>))}</tbody></Table>
            <Pagination page={data.page} pages={data.pages} total={data.total} onPage={setPage} />
          </>)}
      </Card>
    </>
  );
}
