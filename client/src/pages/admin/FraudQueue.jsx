import { useState } from 'react';
import api, { apiError } from '../../api/client';
import useFetch from '../../hooks/useFetch';
import { useToast } from '../../context/ToastContext';
import { Card, ConfirmDialog, EmptyState, ErrorBanner, Notice, PageHeader, Select, StatusBadge, Table, TableSkeleton } from '../../components/ui';
import { fmtDateTime, fmtPKR, titleCase } from '../../utils/format';

const ACTIONS = [['REVIEWED', 'Mark reviewed', 'btn-secondary'], ['FALSE_POSITIVE', 'False positive', 'btn-secondary'], ['CONFIRMED', 'Confirm fraud', 'btn-danger']];

export default function FraudQueue() {
  const toast = useToast();
  const [status, setStatus] = useState('OPEN');
  const { data, loading, error, reload } = useFetch('/admin/fraud-alerts', { params: { status } });
  const [pending, setPending] = useState(null); const [busy, setBusy] = useState(false);
  const items = data?.items || [];

  const apply = async () => {
    setBusy(true);
    try { await api.patch(`/admin/fraud-alerts/${pending.alert.alert_id}`, { status: pending.status }); toast.success(`Alert #${pending.alert.alert_id} marked ${titleCase(pending.status)}`); setPending(null); reload(); }
    catch (e) { toast.error(apiError(e).message); setPending(null); } finally { setBusy(false); }
  };

  return (
    <>
      <PageHeader title="Fraud alert queue" subtitle="Alerts are raised automatically by database triggers; they can only be reviewed here, never created."
        actions={<Select aria-label="Filter by status" value={status} onChange={(e) => setStatus(e.target.value)}>{['OPEN', 'REVIEWED', 'FALSE_POSITIVE', 'CONFIRMED', 'ALL'].map((s) => <option key={s} value={s}>{titleCase(s)}</option>)}</Select>} />
      <ErrorBanner message={error} onRetry={reload} />
      <Card pad={false}>
        {loading ? <TableSkeleton rows={5} cols={6} /> : !items.length ? <EmptyState icon="shield" title={status === 'OPEN' ? 'Queue is clear' : 'No alerts here'}>{status === 'OPEN' ? 'There are no open alerts to review.' : 'Nothing matches this filter.'}</EmptyState> : (
          <Table><thead><tr><th className="th">Severity</th><th className="th">Alert</th><th className="th">Customer / account</th><th className="th text-right">Amount</th><th className="th">Where & when</th><th className="th">Status</th><th className="th" /></tr></thead>
            <tbody className="divide-y divide-line">{items.map((a) => (
              <tr key={a.alert_id}><td className="td"><StatusBadge value={a.severity} /></td>
                <td className="td"><p className="font-medium">{titleCase(a.alert_type)}</p><p className="max-w-xs text-xs text-mute">{a.details}</p></td>
                <td className="td"><p>{a.full_name}</p><p className="text-xs text-mute">…{a.account_no.slice(-8)}</p></td><td className="td text-right font-semibold">{fmtPKR(a.amount)}</td>
                <td className="td text-xs text-mute">{a.city || '—'}<br />{fmtDateTime(a.txn_date || a.alert_time)}</td><td className="td"><StatusBadge value={a.status || 'OPEN'} /></td>
                <td className="td">{(a.status || 'OPEN') === 'OPEN' && <div className="flex flex-wrap justify-end gap-1.5">{ACTIONS.map(([s, l, c]) => <button key={s} className={`${c} px-2.5 py-1.5 text-xs`} onClick={() => setPending({ alert: a, status: s })}>{l}</button>)}</div>}</td></tr>))}</tbody></Table>)}
      </Card>
      <ConfirmDialog open={!!pending} danger={pending?.status === 'CONFIRMED'} title="Update alert" confirmLabel={pending ? titleCase(pending.status) : ''} loading={busy} onConfirm={apply} onCancel={() => setPending(null)}>
        {pending && <div className="space-y-3"><p>Mark alert <b>#{pending.alert.alert_id}</b> ({titleCase(pending.alert.alert_type)}, {fmtPKR(pending.alert.amount)}) as <b>{titleCase(pending.status)}</b>?</p>
          {pending.status === 'CONFIRMED' && <Notice tone="warn">Confirmed fraud lowers the customer's live credit score.</Notice>}</div>}
      </ConfirmDialog>
    </>
  );
}
