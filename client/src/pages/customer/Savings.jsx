import { useState } from 'react';
import api, { apiError } from '../../api/client';
import useFetch from '../../hooks/useFetch';
import { useToast } from '../../context/ToastContext';
import { Card, CardSkeleton, EmptyState, ErrorBanner, Field, Modal, Money, PageHeader, ProgressBar, Select, StatusBadge, SubmitButton, TextInput } from '../../components/ui';
import { Icon } from '../../components/Icon';
import { amountError, collect, required } from '../../utils/validators';
import { fmtDate } from '../../utils/format';

function GoalForm({ accounts, onDone, onClose }) {
  const toast = useToast();
  const [f, setF] = useState({ account_id: accounts[0]?.account_id || '', goal_name: '', target_amount: '', target_date: '', roundup_enabled: true });
  const [errs, setErrs] = useState({}); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  const submit = async (e) => {
    e.preventDefault();
    const v = collect([['goal_name', required(f.goal_name, 'Goal name')], ['target_amount', amountError(f.target_amount)], ['account_id', f.account_id ? '' : 'Choose an account']]);
    setErrs(v); if (Object.keys(v).length) return;
    setBusy(true); setErr('');
    try { await api.post('/my/savings', { account_id: Number(f.account_id), goal_name: f.goal_name.trim(), target_amount: f.target_amount.trim(), roundup_enabled: f.roundup_enabled, target_date: f.target_date || undefined });
      toast.success('Savings goal created'); onDone(); onClose(); }
    catch (x) { const e2 = apiError(x); setErr(e2.message); setErrs(e2.fields || {}); } finally { setBusy(false); }
  };
  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <ErrorBanner message={err} />
      <Field label="Goal name" htmlFor="gn" error={errs.goal_name}><TextInput id="gn" value={f.goal_name} error={errs.goal_name} onChange={(e) => setF({ ...f, goal_name: e.target.value })} placeholder="e.g. Umrah fund" /></Field>
      <Field label="Linked account" htmlFor="ga" error={errs.account_id}><Select id="ga" value={f.account_id} onChange={(e) => setF({ ...f, account_id: e.target.value })}>
        {accounts.map((a) => <option key={a.account_id} value={a.account_id}>{a.type_name} · …{a.account_no.slice(-6)}</option>)}</Select></Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Target (PKR)" htmlFor="gt" error={errs.target_amount}><TextInput id="gt" inputMode="decimal" value={f.target_amount} error={errs.target_amount} onChange={(e) => setF({ ...f, target_amount: e.target.value })} /></Field>
        <Field label="Target date (optional)" htmlFor="gd"><TextInput id="gd" type="date" value={f.target_date} onChange={(e) => setF({ ...f, target_date: e.target.value })} /></Field>
      </div>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="h-4 w-4 accent-pine-600" checked={f.roundup_enabled} onChange={(e) => setF({ ...f, roundup_enabled: e.target.checked })} /> Save the round-up from each payment into this goal</label>
      <div className="flex justify-end gap-2"><button type="button" className="btn-secondary" onClick={onClose}>Cancel</button><SubmitButton loading={busy}>Create goal</SubmitButton></div>
    </form>
  );
}

export default function Savings() {
  const toast = useToast();
  const goals = useFetch('/my/savings'); const acc = useFetch('/my/accounts');
  const [open, setOpen] = useState(false); const [busyId, setBusyId] = useState(null);
  const items = goals.data?.items || [];

  const patch = async (g, body, msg) => {
    setBusyId(g.goal_id);
    try { await api.put(`/my/savings/${g.goal_id}`, body); toast.success(msg); goals.reload(); }
    catch (e) { toast.error(apiError(e).message); } finally { setBusyId(null); }
  };

  return (
    <>
      <PageHeader title="Savings goals" subtitle="Round-up saving: a Rs. 1,240 payment becomes Rs. 1,300 and the Rs. 60 difference moves into your goal automatically."
        actions={<button className="btn-primary" onClick={() => setOpen(true)} disabled={!acc.data?.items?.length}><Icon name="plus" className="h-4 w-4" /> New goal</button>} />
      <ErrorBanner message={goals.error || acc.error} onRetry={() => { goals.reload(); acc.reload(); }} />
      {goals.loading ? <CardSkeleton rows={4} /> : !items.length ? <Card><EmptyState icon="target" title="No savings goals yet" action={<button className="btn-primary" onClick={() => setOpen(true)}>Create your first goal</button>}>Set a target and let round-ups do the saving.</EmptyState></Card> : (
        <div className="stagger grid gap-4 md:grid-cols-2">
          {items.map((g) => (
            <Card key={g.goal_id} className="hover-lift">
              <div className="flex items-start justify-between gap-2"><div><h3 className="text-lg font-bold">{g.goal_name}</h3><p className="text-xs text-mute">…{g.account_no.slice(-6)}{g.target_date ? ` · by ${fmtDate(g.target_date)}` : ''}</p></div><StatusBadge value={g.status} /></div>
              <div className="mt-4 flex items-end justify-between"><p className="font-display text-2xl font-bold"><Money value={g.saved_amount} /></p><p className="text-sm text-mute">of <Money value={g.target_amount} /></p></div>
              <div className="mt-2"><ProgressBar value={g.progress_pct} tone={g.status === 'ACHIEVED' ? 'brass' : 'pine'} /></div>
              <p className="mt-1.5 text-xs text-mute">{g.progress_pct}% saved · <Money value={g.remaining} /> to go</p>
              {g.status !== 'ACHIEVED' && (
                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3">
                  <label className="flex items-center gap-2 text-sm font-medium">
                    <input type="checkbox" className="h-4 w-4 accent-pine-600" checked={g.roundup_enabled} disabled={busyId === g.goal_id || g.status === 'CANCELLED'}
                      onChange={(e) => patch(g, { roundup_enabled: e.target.checked }, e.target.checked ? 'Round-up turned on' : 'Round-up turned off')} /> Round-up
                  </label>
                  {g.status === 'ACTIVE'
                    ? <button className="btn-ghost text-danger-600" disabled={busyId === g.goal_id} onClick={() => patch(g, { status: 'CANCELLED' }, 'Goal cancelled')}>Cancel goal</button>
                    : <button className="btn-ghost" disabled={busyId === g.goal_id} onClick={() => patch(g, { status: 'ACTIVE' }, 'Goal reactivated')}>Reactivate</button>}
                </div>)}
            </Card>))}
        </div>)}
      <Modal open={open} onClose={() => setOpen(false)} title="New savings goal">{open && <GoalForm accounts={acc.data?.items || []} onDone={goals.reload} onClose={() => setOpen(false)} />}</Modal>
    </>
  );
}
