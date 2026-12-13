import { useState } from 'react';
import api, { apiError } from '../../api/client';
import useFetch from '../../hooks/useFetch';
import { useToast } from '../../context/ToastContext';
import { Badge, Card, CardSkeleton, EmptyState, ErrorBanner, Money, Notice, PageHeader, ProgressBar, SubmitButton, Table } from '../../components/ui';
import { fmtDate, fmtDateTime, fmtPKR } from '../../utils/format';


function Guardian({ g }) {
  const tone = { PROTECTED: ['green', 'Protected'], WAITING: ['amber', 'Not yet eligible'], EXEMPT: ['gray', 'Exempt'], INACTIVE: ['gray', 'Inactive'] };
  return (
    <section aria-label="Zakat Guardian" className="rounded-xl border border-pine-600/25 bg-white shadow-panel">
      <div className="border-b border-line px-5 py-4">
        <h2 className="text-lg font-bold">Zakat Guardian</h2>
        <p className="text-sm text-mute">Your Zakat year restarts if any transaction leaves an account below the Nisab ({fmtPKR(g.nisab)}). Here is how much you can spend safely, and what happens if you don't.</p>
      </div>
      <div className="grid gap-px bg-line md:grid-cols-2">
        {g.accounts.map((a) => (
          <div key={a.account_id} className="bg-white p-5">
            <div className="flex items-start justify-between gap-2"><div><p className="font-semibold">{a.type_name}</p><p className="text-xs text-mute">…{a.account_no.slice(-6)}</p></div><Badge tone={tone[a.state][0]}>{tone[a.state][1]}</Badge></div>
            {a.state === 'PROTECTED' && (<>
              <p className="mt-3 text-xs font-semibold text-mute">Safe to spend without resetting your Zakat year</p>
              <p className="font-display text-2xl font-bold text-pine-700">{fmtPKR(a.safe_to_spend)}</p>
              <div className="mt-2"><ProgressBar value={Number(a.balance) > 0 ? (Number(a.nisab) / Number(a.balance)) * 100 : 0} tone="brass" /></div>
              <p className="mt-1 text-xs text-mute">The bar shows the part of your balance that must stay (the Nisab).</p>
            </>)}
            {a.state === 'WAITING' && (<>
              <p className="mt-3 text-xs font-semibold text-mute">Qualifies again on</p>
              <p className="font-display text-2xl font-bold text-warn-700">{fmtDate(a.eligible_from)} <span className="text-sm font-medium text-mute">· in {a.days_left} day{a.days_left === 1 ? '' : 's'}</span></p>
              {Number(a.shortfall) > 0 && <p className="mt-1 text-sm">Balance is <b>{fmtPKR(a.shortfall)}</b> below the Nisab; top up first.</p>}
              {a.cause && <p className="mt-2 rounded-lg bg-warn-50 px-3 py-2 text-xs text-warn-700">What reset it: a {a.cause.txn_type.replace('_', ' ').toLowerCase()} of {fmtPKR(a.cause.amount)} on {fmtDateTime(a.cause.txn_date)} took the balance down to {fmtPKR(a.cause.balance_after)}. Topping up now does not undo this.</p>}
              {!a.cause && a.last_dip && <p className="mt-2 rounded-lg bg-warn-50 px-3 py-2 text-xs text-warn-700">The balance has stayed below the Nisab throughout this period; no single transaction crossed it.</p>}
              {a.last_dip && (!a.cause || a.cause.txn_id !== a.last_dip.txn_id) && <p className="mt-2 rounded-lg bg-paper px-3 py-2 text-xs text-mute">The date moves back whenever a transaction is recorded while the balance is below the Nisab. The latest one was a {a.last_dip.txn_type.replace('_', ' ').toLowerCase()} of {fmtPKR(a.last_dip.amount)} on {fmtDateTime(a.last_dip.txn_date)}.</p>}
              {Number(a.safe_to_spend) > 0 && <p className="mt-2 text-xs text-mute">Spending more than {fmtPKR(a.safe_to_spend)} would push the date further out.</p>}
            </>)}
            {(a.state === 'EXEMPT' || a.state === 'INACTIVE') && <p className="mt-3 text-sm text-mute">{a.message}</p>}
          </div>))}
      </div>
    </section>
  );
}

export default function Zakat() {
  const toast = useToast();
  const { data, loading, error, reload } = useFetch('/my/zakat');
  const guard = useFetch('/my/zakat/guardian');
  const [busy, setBusy] = useState(null); const [results, setResults] = useState({});

  const calc = async (a) => {
    setBusy(a.account_id);
    try {
      const r = await api.post(`/my/zakat/${a.account_id}/calculate`);
      setResults((x) => ({ ...x, [a.account_id]: r.data })); if (r.data.success) toast.success('Zakat recorded'); reload(); guard.reload();
    } catch (e) { setResults((x) => ({ ...x, [a.account_id]: { success: false, status: 'ERROR', message: apiError(e).message, reasons: [] } })); toast.error('Zakat could not be calculated'); }
    finally { setBusy(null); }
  };

  return (
    <>
      <PageHeader title="Zakat" subtitle="2.5% of the balance of every eligible account, once a year." />
      <ErrorBanner message={error || guard.error} onRetry={() => { reload(); guard.reload(); }} />
      {loading || guard.loading ? <CardSkeleton rows={5} /> : data && (
        <div className="space-y-5">
          {guard.data && <Guardian g={guard.data} />}
          <div className="rounded-xl border border-brass-500/30 bg-brass-50 p-5">
            <p className="text-sm font-semibold text-brass-700">Current Nisab (from the bank's rules)</p>
            <p className="font-display text-3xl font-bold text-brass-700">{fmtPKR(data.nisab)}</p>
            <p className="mt-1 text-sm text-brass-700/90">An account is eligible when it is active, Zakat-applicable, at least one lunar year (354 days) old, and its balance stayed at or above the Nisab for that whole year.</p>
          </div>
          <div className="stagger grid gap-4 md:grid-cols-2">
            {data.accounts.map((a) => {
              const r = results[a.account_id];
              return (
                <Card key={a.account_id}>
                  <div className="flex items-start justify-between gap-2"><div><h3 className="font-bold">{a.type_name}</h3><p className="text-xs text-mute">{a.account_no}</p></div>
                    {a.already_calculated ? <Badge tone="blue">Calculated for {data.year}</Badge> : a.eligible ? <Badge tone="green">Eligible</Badge> : <Badge tone="gray">Not eligible</Badge>}</div>
                  <p className="mt-3 text-sm text-mute">Balance <Money value={a.balance} className="font-semibold text-ink" /></p>
                  {a.eligible && !a.already_calculated && <p className="mt-1 text-sm">Zakat due if calculated: <Money value={a.zakat_if_eligible} className="font-bold text-pine-700" /></p>}
                  {a.already_calculated && <p className="mt-1 text-sm">Recorded Zakat for {data.year}: <Money value={a.this_year_amount} className="font-bold text-pine-700" /></p>}
                  {!a.eligible && a.reasons.length > 0 && <ul className="mt-3 list-disc space-y-1 rounded-lg bg-paper px-8 py-3 text-xs text-ink">{a.reasons.map((x) => <li key={x}>{x}</li>)}</ul>}
                  {a.eligible && !a.already_calculated && <form className="mt-4" onSubmit={(e) => { e.preventDefault(); calc(a); }}><SubmitButton loading={busy === a.account_id} className="btn-primary">Calculate Zakat</SubmitButton></form>}
                  {r && <div className="mt-3"><Notice tone={r.success ? 'success' : r.status === 'NOT_ELIGIBLE' || r.status === 'ALREADY_RECORDED' ? 'warn' : 'error'}>{r.message}</Notice></div>}
                </Card>);
            })}
          </div>
          <Card title="Zakat history" pad={false}>
            {data.history.length ? (
              <Table><thead><tr><th className="th">Year</th><th className="th">Account</th><th className="th text-right">Balance assessed</th><th className="th text-right">Nisab then</th><th className="th text-right">Zakat</th><th className="th">Status</th><th className="th">Date</th></tr></thead>
                <tbody className="divide-y divide-line">{data.history.map((h) => (
                  <tr key={h.zakat_id}><td className="td font-semibold">{h.zakat_year}</td><td className="td text-xs">…{h.account_no.slice(-6)}</td><td className="td text-right"><Money value={h.balance_assessed} /></td><td className="td text-right text-mute"><Money value={h.nisab_value} /></td>
                    <td className="td text-right font-semibold"><Money value={h.zakat_amount} /></td><td className="td"><Badge tone={h.status === 'PAID' ? 'green' : 'blue'}>{h.status === 'PAID' ? 'Paid' : 'Calculated'}</Badge></td><td className="td text-mute">{fmtDate(h.calculated_on)}</td></tr>))}</tbody></Table>
            ) : <EmptyState icon="moon" title="No Zakat records yet">Records appear here once Zakat is calculated.</EmptyState>}
          </Card>
        </div>)}
    </>
  );
}
