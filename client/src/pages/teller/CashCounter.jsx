import { useEffect, useState } from 'react';
import api, { apiError } from '../../api/client';
import { useToast } from '../../context/ToastContext';
import CustomerPicker from '../../components/CustomerPicker';
import { Card, ConfirmDialog, ErrorBanner, Field, Notice, PageHeader, Select, StatusBadge, SubmitButton, TextInput } from '../../components/ui';
import { amountError, collect } from '../../utils/validators';
import { fmtPKR } from '../../utils/format';

const KINDS = [['DEPOSIT', 'Cash deposit'], ['WITHDRAWAL', 'Cash withdrawal'], ['PAYMENT', 'Payment (POS)']];

export default function CashCounter() {
  const toast = useToast();
  const [cust, setCust] = useState(null); const [accounts, setAccounts] = useState([]); const [acct, setAcct] = useState('');
  const [kind, setKind] = useState('DEPOSIT'); const [amount, setAmount] = useState(''); const [desc, setDesc] = useState('');
  const [errs, setErrs] = useState({}); const [confirm, setConfirm] = useState(false); const [busy, setBusy] = useState(false); const [result, setResult] = useState(null); const [loadErr, setLoadErr] = useState('');

  useEffect(() => {
    setAccounts([]); setAcct(''); setLoadErr('');
    if (!cust) return;
    api.get(`/customers/${cust.customer_id}`).then((r) => { setAccounts(r.data.accounts); setAcct(r.data.accounts[0]?.account_id || ''); }).catch((e) => setLoadErr(apiError(e).message));
  }, [cust]);
  const a = accounts.find((x) => String(x.account_id) === String(acct));

  const review = (e) => {
    e.preventDefault();
    const v = collect([['cust', cust ? '' : 'Choose a customer'], ['acct', acct ? '' : 'Choose an account'], ['amount', amountError(amount)]]);
    setErrs(v); setResult(null); if (!Object.keys(v).length) setConfirm(true);
  };
  const post = async () => {
    setBusy(true);
    try {
      const r = await api.post('/transactions', { account_id: Number(acct), type: kind, amount: amount.trim(), description: desc.trim() || undefined });
      setResult({ ok: true, message: r.data.message, balance: r.data.balance }); toast.success('Transaction posted');
      setAmount(''); setDesc(''); setAccounts((l) => l.map((x) => (String(x.account_id) === String(acct) ? { ...x, balance: r.data.balance } : x)));
    } catch (x) { setResult({ ok: false, message: apiError(x).message }); toast.error('Transaction failed'); } finally { setBusy(false); setConfirm(false); }
  };

  return (
    <>
      <PageHeader title="Cash counter" subtitle="Post deposits, withdrawals and payments on behalf of a customer. Balance checks, round-up savings and fraud rules run in the database." />
      <div className="mx-auto max-w-2xl space-y-4">
        {result && (result.ok ? <Notice tone="success" title="Posted">{result.message}. New balance {fmtPKR(result.balance)}.</Notice> : <Notice tone="error" title="Not posted">{result.message}</Notice>)}
        <Card>
          <form onSubmit={review} className="space-y-5" noValidate>
            <ErrorBanner message={loadErr} />
            <Field label="Customer" error={errs.cust}><CustomerPicker picked={cust} onPick={(c) => { setCust(c); setResult(null); }} error={errs.cust} /></Field>
            {cust && (accounts.length ? (
              <Field label="Account" htmlFor="ac" error={errs.acct}><Select id="ac" value={acct} onChange={(e) => setAcct(e.target.value)}>
                {accounts.map((x) => <option key={x.account_id} value={x.account_id}>{x.type_name} · …{x.account_no.slice(-6)} · {fmtPKR(x.balance)} · {x.status}</option>)}</Select></Field>
            ) : !loadErr && <p className="text-sm text-mute">This customer has no accounts yet.</p>)}
            {a && ['FROZEN', 'CLOSED'].includes(a.status) && <Notice tone="warn">This account is <StatusBadge value={a.status} />. The database will refuse any transaction on it.</Notice>}
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Type" htmlFor="kd"><Select id="kd" value={kind} onChange={(e) => setKind(e.target.value)}>{KINDS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select></Field>
              <Field label="Amount (PKR)" htmlFor="am" error={errs.amount}><TextInput id="am" inputMode="decimal" value={amount} error={errs.amount} onChange={(e) => setAmount(e.target.value)} /></Field>
            </div>
            <Field label="Note (optional)" htmlFor="nt"><TextInput id="nt" maxLength={150} value={desc} onChange={(e) => setDesc(e.target.value)} /></Field>
            <SubmitButton loading={false} disabled={!acct}>Review</SubmitButton>
          </form>
        </Card>
      </div>
      <ConfirmDialog open={confirm} title="Confirm transaction" confirmLabel="Post transaction" loading={busy} onConfirm={post} onCancel={() => setConfirm(false)}>
        {a && <dl className="space-y-2"><div className="flex justify-between"><dt className="text-mute">Customer</dt><dd>{cust?.full_name}</dd></div><div className="flex justify-between"><dt className="text-mute">Account</dt><dd>…{a.account_no.slice(-8)}</dd></div>
          <div className="flex justify-between"><dt className="text-mute">Type</dt><dd>{KINDS.find((k) => k[0] === kind)[1]}</dd></div><div className="flex justify-between"><dt className="text-mute">Amount</dt><dd className="font-display text-lg font-bold">{fmtPKR(amount)}</dd></div></dl>}
      </ConfirmDialog>
    </>
  );
}
