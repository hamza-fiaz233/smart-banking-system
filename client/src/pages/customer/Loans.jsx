import { useMemo, useState } from 'react';
import api, { apiError } from '../../api/client';
import useFetch from '../../hooks/useFetch';
import { useToast } from '../../context/ToastContext';
import { Card, CardSkeleton, ConfirmDialog, EmptyState, ErrorBanner, Field, Modal, Money, Notice, PageHeader, ProgressBar, Select, StatusBadge, SubmitButton, Table, TextInput } from '../../components/ui';
import { Icon } from '../../components/Icon';
import { amountError, collect } from '../../utils/validators';
import { emi, fmtDate, fmtPKR, titleCase } from '../../utils/format';

function ApplyForm({ accounts, types, onDone }) {
  const [f, setF] = useState({ account_id: accounts[0]?.account_id || '', loan_type: 'PERSONAL', principal: '', tenure_months: 12 });
  const [errs, setErrs] = useState({}); const [busy, setBusy] = useState(false); const [res, setRes] = useState(null); const [err, setErr] = useState('');
  const rate = types.find((t) => t.loan_type === f.loan_type)?.annual_rate ?? 0;
  const preview = useMemo(() => (amountError(f.principal) || !f.tenure_months ? 0 : emi(f.principal, rate, f.tenure_months)), [f.principal, f.tenure_months, rate]);

  const submit = async (e) => {
    e.preventDefault();
    const t = Number(f.tenure_months);
    const v = collect([['principal', amountError(f.principal)], ['account_id', f.account_id ? '' : 'Choose the account to receive the loan'],
      ['tenure_months', Number.isInteger(t) && t >= 3 && t <= 360 ? '' : 'Tenure must be 3 to 360 months']]);
    setErrs(v); setErr(''); setRes(null); if (Object.keys(v).length) return;
    setBusy(true);
    try { const r = await api.post('/my/loans/apply', { account_id: Number(f.account_id), loan_type: f.loan_type, principal: f.principal.trim(), tenure_months: t }); setRes(r.data); onDone(); }
    catch (x) { setErr(apiError(x).message); } finally { setBusy(false); }
  };

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <ErrorBanner message={err} />
      {res && (res.approved
        ? <Notice tone="success" title="Loan approved">{res.decision}. The amount has been credited to your account.</Notice>
        : <Notice tone="error" title="Application rejected">{res.message}. This is the bank's decision based on your profile; nothing was disbursed.</Notice>)}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Loan type" htmlFor="lt"><Select id="lt" value={f.loan_type} onChange={(e) => setF({ ...f, loan_type: e.target.value })}>{types.map((t) => <option key={t.loan_type} value={t.loan_type}>{t.label} — {t.annual_rate}% p.a.</option>)}</Select></Field>
        <Field label="Receive money in" htmlFor="la" error={errs.account_id}><Select id="la" value={f.account_id} onChange={(e) => setF({ ...f, account_id: e.target.value })}>{accounts.map((a) => <option key={a.account_id} value={a.account_id}>{a.type_name} · …{a.account_no.slice(-6)}</option>)}</Select></Field>
        <Field label="Amount (PKR)" htmlFor="lp" error={errs.principal}><TextInput id="lp" inputMode="decimal" value={f.principal} error={errs.principal} onChange={(e) => setF({ ...f, principal: e.target.value })} /></Field>
        <Field label="Tenure (months)" htmlFor="ln" error={errs.tenure_months}><TextInput id="ln" type="number" min={3} max={360} value={f.tenure_months} error={errs.tenure_months} onChange={(e) => setF({ ...f, tenure_months: e.target.value })} /></Field>
      </div>
      <div className="rounded-lg bg-pine-50 p-4 ring-1 ring-pine-600/15">
        <p className="text-xs font-semibold text-pine-800">Estimated monthly installment</p>
        <p className="font-display text-2xl font-bold text-pine-800">{preview ? fmtPKR(preview) : '—'}</p>
        {preview > 0 && <p className="text-xs text-pine-800/80">Total repayable {fmtPKR(preview * Number(f.tenure_months))} at {rate}% p.a. The bank confirms the final decision.</p>}
      </div>
      <SubmitButton loading={busy} className="btn-primary w-full sm:w-auto">Submit application</SubmitButton>
    </form>
  );
}

function Schedule({ loan, accounts, onChanged }) {
  const toast = useToast();
  const s = useFetch(`/my/loans/${loan.loan_id}/installments`);
  const [pay, setPay] = useState(null); const [acct, setAcct] = useState(accounts[0]?.account_id || ''); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  const rows = s.data?.installments || [];
  const next = rows.find((r) => !r.paid_on && ['PENDING', 'MISSED'].includes(r.status));
  const doPay = async () => {
    setBusy(true); setErr('');
    try { const r = await api.post(`/my/loans/${loan.loan_id}/installments/${pay.installment_no}/pay`, { account_id: Number(acct) });
      toast.success(`${r.data.message}. Outstanding now ${fmtPKR(r.data.outstanding_amount)}`); setPay(null); s.reload(); onChanged(); }
    catch (x) { setErr(apiError(x).message); } finally { setBusy(false); }
  };
  return (
    <>
      <ErrorBanner message={s.error} onRetry={s.reload} />
      {s.loading ? <CardSkeleton rows={5} /> : (
        <div className="max-h-[55vh] overflow-y-auto rounded-lg border border-line">
          <Table><thead className="sticky top-0"><tr><th className="th">#</th><th className="th">Due</th><th className="th text-right">Amount</th><th className="th">Status</th><th className="th">Paid on</th><th className="th" /></tr></thead>
            <tbody className="divide-y divide-line">{rows.map((r) => (
              <tr key={r.installment_no} className={r === next ? 'bg-pine-50/60' : ''}><td className="td">{r.installment_no}</td><td className="td">{fmtDate(r.due_date)}</td><td className="td text-right">{fmtPKR(r.amount_due)}</td>
                <td className="td"><StatusBadge value={r.status} /></td><td className="td text-mute">{fmtDate(r.paid_on)}</td>
                <td className="td text-right">{r === next && loan.status === 'ACTIVE' && <button className="btn-primary px-3 py-1.5" onClick={() => { setErr(''); setPay(r); }}>Pay</button>}</td></tr>))}</tbody></Table>
        </div>)}
      <p className="mt-2 text-xs text-mute">Installments are paid in order; the highlighted one is next.</p>
      <ConfirmDialog open={!!pay} title={`Pay installment #${pay?.installment_no}`} confirmLabel={`Pay ${pay ? fmtPKR(pay.amount_due) : ''}`} loading={busy} onConfirm={doPay} onCancel={() => setPay(null)}>
        <div className="space-y-3"><ErrorBanner message={err} />
          <Field label="Pay from" htmlFor="pa"><Select id="pa" value={acct} onChange={(e) => setAcct(e.target.value)}>{accounts.map((a) => <option key={a.account_id} value={a.account_id}>{a.type_name} · …{a.account_no.slice(-6)} · {fmtPKR(a.balance)}</option>)}</Select></Field>
          <p className="text-xs text-mute">The payment is debited and the installment is marked paid as one step. If either fails, neither happens.</p></div>
      </ConfirmDialog>
    </>
  );
}

export default function Loans() {
  const loans = useFetch('/my/loans'); const acc = useFetch('/my/accounts'); const types = useFetch('/meta/loan-types');
  const [apply, setApply] = useState(false); const [view, setView] = useState(null);
  const accounts = (acc.data?.items || []).filter((a) => a.status === 'ACTIVE');
  const items = loans.data?.items || [];
  const refresh = () => { loans.reload(); acc.reload(); };

  return (
    <>
      <PageHeader title="Loans" subtitle="Apply, track repayment and pay installments." actions={<button className="btn-primary" disabled={!accounts.length || !types.data} onClick={() => setApply(true)}><Icon name="plus" className="h-4 w-4" /> Apply for a loan</button>} />
      <ErrorBanner message={loans.error || acc.error || types.error} onRetry={() => { loans.reload(); acc.reload(); types.reload(); }} />
      {loans.loading ? <CardSkeleton rows={4} /> : !items.length ? <Card><EmptyState icon="loan" title="No loans yet">Check your installment before you apply: the calculator updates as you type.</EmptyState></Card> : (
        <div className="stagger grid gap-4 md:grid-cols-2">
          {items.map((l) => {
            const pct = l.tenure_months ? Math.round((l.installments_paid / l.tenure_months) * 100) : 0;
            return (
              <Card key={l.loan_id} className="hover-lift">
                <div className="flex items-start justify-between"><div><h3 className="text-lg font-bold">{titleCase(l.loan_type)} loan #{l.loan_id}</h3><p className="text-xs text-mute">Applied {fmtDate(l.applied_on)} · {l.annual_rate}% p.a. · {l.tenure_months} months</p></div><StatusBadge value={l.status} /></div>
                <dl className="mt-4 grid grid-cols-2 gap-3 text-sm"><div><dt className="text-mute">Principal</dt><dd className="font-semibold"><Money value={l.principal} /></dd></div><div><dt className="text-mute">Monthly installment</dt><dd className="font-semibold"><Money value={l.monthly_installment} /></dd></div>
                  <div><dt className="text-mute">Outstanding</dt><dd className="font-semibold"><Money value={l.outstanding_amount} /></dd></div><div><dt className="text-mute">Next installment</dt><dd className="font-semibold">{l.next_installment_no ? `#${l.next_installment_no}` : '—'}</dd></div></dl>
                {l.status === 'REJECTED' && <p className="mt-3 rounded bg-danger-50 px-3 py-2 text-xs text-danger-700">{l.remarks}</p>}
                {['ACTIVE', 'CLOSED'].includes(l.status) && <><div className="mt-4"><ProgressBar value={pct} /></div><p className="mt-1 text-xs text-mute">{l.installments_paid} of {l.tenure_months} installments paid</p>
                  <button className="btn-secondary mt-4" onClick={() => setView(l)}>View schedule{l.status === 'ACTIVE' ? ' & pay' : ''}</button></>}
              </Card>);
          })}
        </div>)}
      <Modal open={apply} onClose={() => setApply(false)} wide title="Apply for a loan">{apply && types.data && <ApplyForm accounts={accounts} types={types.data.items} onDone={refresh} />}</Modal>
      <Modal open={!!view} onClose={() => setView(null)} wide title={view ? `Loan #${view.loan_id} schedule` : ''}>{view && <Schedule loan={view} accounts={accounts} onChanged={refresh} />}</Modal>
    </>
  );
}
