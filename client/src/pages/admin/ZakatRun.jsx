import { useState } from 'react';
import api, { apiError } from '../../api/client';
import { useToast } from '../../context/ToastContext';
import { Card, ConfirmDialog, EmptyState, ErrorBanner, Money, Notice, PageHeader, StatusBadge, Table } from '../../components/ui';
import { Icon } from '../../components/Icon';
import { fmtDate, fmtPKR } from '../../utils/format';

export default function ZakatRun() {
  const toast = useToast();
  const [confirm, setConfirm] = useState(false); const [busy, setBusy] = useState(false); const [res, setRes] = useState(null); const [err, setErr] = useState('');
  const run = async () => {
    setBusy(true); setErr('');
    try { const r = await api.post('/admin/zakat/run'); setRes(r.data); toast.success(`${r.data.recorded} new Zakat record(s) created`); }
    catch (e) { setErr(apiError(e).message); } finally { setBusy(false); setConfirm(false); }
  };
  return (
    <>
      <PageHeader title="Zakat run" subtitle="Calculates Zakat for every active account that qualifies and has no record for this year yet." actions={<button className="btn-primary" onClick={() => setConfirm(true)}><Icon name="moon" className="h-4 w-4" /> Run Zakat for all accounts</button>} />
      <ErrorBanner message={err} />
      {res ? (
        <div className="space-y-4">
          <Notice tone={res.recorded ? 'success' : 'info'} title={res.recorded ? `${res.recorded} new record(s) created` : 'Nothing new to record'}>
            {res.recorded ? 'The records below include every Zakat record for ' : 'All eligible accounts already have a record for '}{res.year}. Nisab applied: {fmtPKR(res.nisab)}.</Notice>
          <Card title={`Zakat records ${res.year}`} pad={false}>
            {res.records.length ? <Table><thead><tr><th className="th">Account</th><th className="th">Customer</th><th className="th text-right">Balance assessed</th><th className="th text-right">Zakat (2.5%)</th><th className="th">Status</th><th className="th">Date</th></tr></thead>
              <tbody className="divide-y divide-line">{res.records.map((r) => <tr key={r.account_id}><td className="td text-xs">{r.account_no}</td><td className="td">{r.full_name}</td><td className="td text-right"><Money value={r.balance_assessed} /></td><td className="td text-right font-semibold"><Money value={r.zakat_amount} /></td><td className="td"><StatusBadge value={r.status} /></td><td className="td text-mute">{fmtDate(r.calculated_on)}</td></tr>)}</tbody></Table>
              : <EmptyState icon="moon" title="No records for this year" />}
          </Card>
        </div>
      ) : <Card><EmptyState icon="moon" title="No run yet in this session">The run is safe to repeat: accounts that already have this year's Zakat are skipped.</EmptyState></Card>}
      <ConfirmDialog open={confirm} title="Run Zakat for all accounts?" confirmLabel="Run now" loading={busy} onConfirm={run} onCancel={() => setConfirm(false)}>
        This creates Zakat records for each eligible account that has none for the current year. Each record is committed individually by the database.
      </ConfirmDialog>
    </>
  );
}
