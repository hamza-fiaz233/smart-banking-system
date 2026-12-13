import { useState } from 'react';
import api, { apiError } from '../../api/client';
import useFetch from '../../hooks/useFetch';
import { useToast } from '../../context/ToastContext';
import { Card, CardSkeleton, ConfirmDialog, ErrorBanner, Field, Notice, PageHeader, Select, SubmitButton, TextInput } from '../../components/ui';
import { Icon } from '../../components/Icon';
import { amountError, IBAN_RE, collect } from '../../utils/validators';
import { fmtPKR } from '../../utils/format';

export default function Transfer() {
  const toast = useToast();
  const acc = useFetch('/my/accounts'); const ben = useFetch('/my/beneficiaries'); const guard = useFetch('/my/zakat/guardian');
  const [f, setF] = useState({ from: '', mode: 'beneficiary', beneficiary: '', own: '', number: '', amount: '' });
  const [errs, setErrs] = useState({});
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const accounts = (acc.data?.items || []).filter((a) => a.status !== 'CLOSED');
  const sbBens = (ben.data?.items || []).filter((b) => b.is_smartbank);
  const from = accounts.find((a) => String(a.account_id) === String(f.from));
  const ownOthers = accounts.filter((a) => String(a.account_id) !== String(f.from));

  const destination = () => {
    if (f.mode === 'beneficiary') { const b = sbBens.find((x) => String(x.beneficiary_id) === String(f.beneficiary)); return b && { label: `${b.beneficiary_name} (${b.beneficiary_account_no})`, body: { beneficiary_id: b.beneficiary_id } }; }
    if (f.mode === 'own') { const a = ownOthers.find((x) => String(x.account_id) === String(f.own)); return a && { label: `Your ${a.type_name} (${a.account_no})`, body: { to_account_no: a.account_no } }; }
    return IBAN_RE.test(f.number.trim().toUpperCase()) ? { label: f.number.trim().toUpperCase(), body: { to_account_no: f.number.trim().toUpperCase() } } : null;
  };

  const review = (e) => {
    e.preventDefault();
    const dest = destination();
    const v = collect([
      ['from', f.from ? '' : 'Choose the account to pay from'],
      ['amount', amountError(f.amount) || (from && Number(f.amount) > Number(from.balance) ? `Exceeds available balance (${fmtPKR(from.balance)})` : '')],
      [f.mode === 'beneficiary' ? 'beneficiary' : f.mode === 'own' ? 'own' : 'number', dest ? '' : f.mode === 'number' ? 'Enter a valid 24-character account number, e.g. PK36SBNK0101000000000001' : 'Choose a destination'],
    ]);
    setErrs(v); setResult(null);
    if (!Object.keys(v).length) setConfirm(true);
  };

  const send = async () => {
    setBusy(true);
    try {
      const r = await api.post('/my/transfer', { from_account_id: Number(f.from), amount: f.amount.trim(), ...destination().body });
      setResult({ ok: true, message: r.data.message });
      toast.success('Transfer completed');
      setF({ ...f, amount: '' }); acc.reload(); guard.reload();
    } catch (err) {
      const e = apiError(err);
      setResult({ ok: false, message: e.message });
      toast.error('Transfer failed');
      acc.reload(); guard.reload();
    } finally { setBusy(false); setConfirm(false); }
  };

  const dest = destination();
  // Zakat Guardian: would this payment leave the account under the Nisab and restart the Zakat year?
  const gAcc = guard.data?.accounts.find((x) => String(x.account_id) === String(f.from));
  const amt = Number(f.amount);
  const breaks = !!gAcc && ['PROTECTED', 'WAITING'].includes(gAcc.state) && Number(gAcc.balance) >= Number(gAcc.nisab) && amt > 0 && Number(gAcc.balance) - amt < Number(gAcc.nisab);
  const zakatWarning = breaks && (
    <Notice tone="warn" title="This transfer would restart your Zakat year">
      It leaves this account below the Nisab ({fmtPKR(gAcc.nisab)}).{' '}
      {gAcc.state === 'PROTECTED' ? `Your Zakat-safe amount is ${fmtPKR(gAcc.safe_to_spend)}.` : `The date you qualify again (${gAcc.eligible_from}) would move back.`} You can still send it.
    </Notice>);
  return (
    <>
      <PageHeader title="Transfer money" subtitle="Move funds to your own accounts, a saved SmartBank beneficiary, or any SmartBank account number." />
      <ErrorBanner message={acc.error || ben.error} onRetry={() => { acc.reload(); ben.reload(); }} />
      <div className="mx-auto mt-2 max-w-2xl space-y-4">
        {result && (result.ok
          ? <Notice tone="success" title="Transfer successful">{result.message}</Notice>
          : <Notice tone="error" title="Transfer failed — no money was moved">{result.message}</Notice>)}
        {acc.loading ? <CardSkeleton rows={5} /> : (
          <Card>
            <form onSubmit={review} className="space-y-5" noValidate>
              <Field label="From account" htmlFor="from" error={errs.from}>
                <Select id="from" value={f.from} error={errs.from} onChange={set('from')}>
                  <option value="">Select an account…</option>
                  {accounts.map((a) => <option key={a.account_id} value={a.account_id}>{a.type_name} · …{a.account_no.slice(-6)} · {fmtPKR(a.balance)}{a.status !== 'ACTIVE' ? ` (${a.status})` : ''}</option>)}
                </Select>
              </Field>
              <div>
                <p className="mb-1.5 text-sm font-semibold">To</p>
                <div className="mb-3 inline-flex rounded-lg border border-line p-0.5 text-sm">
                  {[['beneficiary', 'Beneficiary'], ['own', 'My accounts'], ['number', 'Account number']].map(([k, l]) => (
                    <button type="button" key={k} onClick={() => setF({ ...f, mode: k })} className={`rounded-md px-3 py-1.5 font-semibold ${f.mode === k ? 'bg-pine-600 text-white' : 'text-mute hover:text-ink'}`}>{l}</button>))}
                </div>
                {f.mode === 'beneficiary' && (
                  <Field label="Saved beneficiary" htmlFor="ben" error={errs.beneficiary} hint="Beneficiaries at other banks can't be paid from here.">
                    <Select id="ben" value={f.beneficiary} error={errs.beneficiary} onChange={set('beneficiary')}><option value="">Select…</option>
                      {sbBens.map((b) => <option key={b.beneficiary_id} value={b.beneficiary_id}>{b.nickname || b.beneficiary_name} · {b.beneficiary_name}</option>)}</Select>
                  </Field>)}
                {f.mode === 'own' && (
                  <Field label="Your other account" htmlFor="own" error={errs.own}>
                    <Select id="own" value={f.own} error={errs.own} onChange={set('own')}><option value="">Select…</option>
                      {ownOthers.map((a) => <option key={a.account_id} value={a.account_id}>{a.type_name} · …{a.account_no.slice(-6)}</option>)}</Select>
                  </Field>)}
                {f.mode === 'number' && (
                  <Field label="Account number" htmlFor="num" error={errs.number}><TextInput id="num" placeholder="PK36SBNK0101000000000001" maxLength={24} value={f.number} error={errs.number} onChange={(e) => setF({ ...f, number: e.target.value.toUpperCase() })} /></Field>)}
              </div>
              <Field label="Amount (PKR)" htmlFor="amt" error={errs.amount}>
                <TextInput id="amt" inputMode="decimal" placeholder="0.00" value={f.amount} error={errs.amount} onChange={set('amount')} />
              </Field>
              {zakatWarning}
              <SubmitButton loading={false} className="btn-primary w-full sm:w-auto"><Icon name="swap" className="h-4 w-4" /> Review transfer</SubmitButton>
            </form>
          </Card>
        )}
      </div>
      <ConfirmDialog open={confirm} title="Confirm transfer" confirmLabel="Send money" loading={busy} onConfirm={send} onCancel={() => setConfirm(false)}>
        {dest && from && (
          <dl className="space-y-2">
            <div className="flex justify-between gap-4"><dt className="text-mute">Amount</dt><dd className="font-display text-lg font-bold">{fmtPKR(f.amount)}</dd></div>
            <div className="flex justify-between gap-4"><dt className="text-mute">From</dt><dd className="text-right">{from.type_name} …{from.account_no.slice(-6)}</dd></div>
            <div className="flex justify-between gap-4"><dt className="text-mute">To</dt><dd className="break-all text-right">{dest.label}</dd></div>
            {breaks && <div className="pt-1">{zakatWarning}</div>}
            <p className="pt-2 text-xs text-mute">Transfers are final once sent. If any step fails, the bank reverses both sides automatically.</p>
          </dl>)}
      </ConfirmDialog>
    </>
  );
}
