import { useState } from 'react';
import useFetch from '../../hooks/useFetch';
import { Card, CardSkeleton, EmptyState, ErrorBanner, Modal, Money, PageHeader, Select, Stat, StatusBadge, Table, TableSkeleton } from '../../components/ui';
import { fmtDate, fmtPKR, titleCase } from '../../utils/format';

function Detail({ id, onClose }) {
  const { data, loading, error, reload } = useFetch(`/admin/loans/${id}`);
  const l = data?.loan;
  return (
    <Modal open onClose={onClose} wide title={`Loan #${id}`}>
      <ErrorBanner message={error} onRetry={reload} />
      {loading ? <CardSkeleton rows={6} /> : data && (
        <div className="space-y-4">
          <dl className="grid gap-2 text-sm sm:grid-cols-2">{[['Customer', `${l.full_name} (#${l.customer_id})`], ['Type', titleCase(l.loan_type)], ['Principal', fmtPKR(l.principal)], ['Rate · tenure', `${l.annual_rate}% · ${l.tenure_months} months`],
            ['Monthly installment', fmtPKR(l.monthly_installment)], ['Outstanding', fmtPKR(l.outstanding_amount)], ['Applied', fmtDate(l.applied_on)], ['Decision by', l.approved_by_name || '—']].map(([k, v]) => <div key={k} className="flex justify-between border-b border-line/60 py-1.5"><dt className="text-mute">{k}</dt><dd className="font-medium">{v}</dd></div>)}</dl>
          {l.remarks && <p className="rounded-lg bg-paper px-3 py-2 text-sm">{l.remarks}</p>}
          {data.installments.length > 0 && <div className="max-h-72 overflow-y-auto rounded-lg border border-line"><Table><thead className="sticky top-0"><tr><th className="th">#</th><th className="th">Due</th><th className="th text-right">Due amount</th><th className="th">Status</th><th className="th">Paid on</th></tr></thead>
            <tbody className="divide-y divide-line">{data.installments.map((r) => <tr key={r.installment_no}><td className="td">{r.installment_no}</td><td className="td">{fmtDate(r.due_date)}</td><td className="td text-right">{fmtPKR(r.amount_due)}</td><td className="td"><StatusBadge value={r.status} /></td><td className="td text-mute">{fmtDate(r.paid_on)}</td></tr>)}</tbody></Table></div>}
        </div>)}
    </Modal>
  );
}

export default function LoanPortfolio() {
  const [status, setStatus] = useState('');
  const { data, loading, error, reload } = useFetch('/admin/loans', { params: { status: status || undefined } });
  const [open, setOpen] = useState(null);
  const items = data?.items || [];
  const active = items.filter((l) => l.status === 'ACTIVE');
  return (
    <>
      <PageHeader title="Loan portfolio" subtitle="Applications, decisions and repayment progress." actions={<Select aria-label="Filter by status" value={status} onChange={(e) => setStatus(e.target.value)}><option value="">All statuses</option>{['ACTIVE', 'PENDING', 'REJECTED', 'CLOSED'].map((s) => <option key={s} value={s}>{titleCase(s)}</option>)}</Select>} />
      <ErrorBanner message={error} onRetry={reload} />
      <div className="mb-5 grid gap-4 sm:grid-cols-3">
        <Stat label="Loans shown" value={items.length} /><Stat label="Active principal" value={fmtPKR(active.reduce((s, l) => s + Number(l.principal), 0))} /><Stat label="Active outstanding" value={fmtPKR(active.reduce((s, l) => s + Number(l.outstanding_amount), 0))} />
      </div>
      <Card pad={false}>
        {loading ? <TableSkeleton rows={6} cols={7} /> : !items.length ? <EmptyState icon="loan" title="No loans">No loans match this filter.</EmptyState> : (
          <Table><thead><tr><th className="th">Loan</th><th className="th">Customer</th><th className="th text-right">Principal</th><th className="th text-right">Outstanding</th><th className="th text-right">Paid / missed</th><th className="th">Status</th><th className="th" /></tr></thead>
            <tbody className="divide-y divide-line">{items.map((l) => (
              <tr key={l.loan_id}><td className="td"><p className="font-medium">#{l.loan_id} {titleCase(l.loan_type)}</p><p className="text-xs text-mute">{l.tenure_months} months</p></td><td className="td">{l.full_name}</td><td className="td text-right"><Money value={l.principal} /></td>
                <td className="td text-right"><Money value={l.outstanding_amount} /></td><td className="td text-right">{l.installments_paid} / <span className={Number(l.installments_missed) ? 'font-semibold text-danger-600' : ''}>{l.installments_missed}</span></td>
                <td className="td"><StatusBadge value={l.status} /></td><td className="td text-right"><button className="btn-ghost" onClick={() => setOpen(l.loan_id)}>Details</button></td></tr>))}</tbody></Table>)}
      </Card>
      {open && <Detail id={open} onClose={() => setOpen(null)} />}
    </>
  );
}
