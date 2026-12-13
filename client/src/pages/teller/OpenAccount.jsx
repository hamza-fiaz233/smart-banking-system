import { useState } from 'react';
import api, { apiError } from '../../api/client';
import useFetch from '../../hooks/useFetch';
import { useToast } from '../../context/ToastContext';
import CustomerPicker from '../../components/CustomerPicker';
import { Card, ErrorBanner, Field, Notice, PageHeader, Select, StatusBadge, SubmitButton, TextInput } from '../../components/ui';
import { amountError, collect } from '../../utils/validators';
import { fmtPKR } from '../../utils/format';

export default function OpenAccount() {
  const toast = useToast();
  const types = useFetch('/meta/account-types');
  const [cust, setCust] = useState(null); const [type, setType] = useState(''); const [dep, setDep] = useState('');
  const [errs, setErrs] = useState({}); const [busy, setBusy] = useState(false); const [err, setErr] = useState(''); const [done, setDone] = useState(null);
  const t = types.data?.items.find((x) => String(x.type_id) === String(type));

  const submit = async (e) => {
    e.preventDefault();
    const v = collect([['cust', cust ? '' : 'Choose a customer'], ['type', type ? '' : 'Choose an account type'], ['dep', dep ? amountError(dep) : '']]);
    setErrs(v); setErr(''); setDone(null); if (Object.keys(v).length) return;
    setBusy(true);
    try { const r = await api.post('/accounts', { customer_id: cust.customer_id, type_id: Number(type), initial_deposit: dep.trim() || undefined }); setDone(r.data); toast.success('Account opened'); setDep(''); setType(''); }
    catch (x) { setErr(apiError(x).message); } finally { setBusy(false); }
  };

  return (
    <>
      <PageHeader title="Open account" subtitle="The 24-character account number is generated inside the database transaction." />
      <div className="mx-auto max-w-2xl space-y-4">
        {done && <Notice tone="success" title="Account opened">Account number <b>{done.account_no}</b> for {cust?.full_name}. {done.initial_deposit && (done.initial_deposit.success ? 'Opening deposit posted.' : `Opening deposit NOT posted: ${done.initial_deposit.message}`)}</Notice>}
        <Card>
          <form onSubmit={submit} className="space-y-5" noValidate>
            <ErrorBanner message={err} />
            <Field label="Customer" error={errs.cust}><CustomerPicker picked={cust} onPick={setCust} error={errs.cust} /></Field>
            <Field label="Account type" htmlFor="ty" error={errs.type}><Select id="ty" value={type} error={errs.type} onChange={(e) => setType(e.target.value)}><option value="">Select…</option>{types.data?.items.map((x) => <option key={x.type_id} value={x.type_id}>{x.type_name}</option>)}</Select></Field>
            {t && <div className="rounded-lg bg-paper p-3 text-sm"><p className="flex items-center gap-2"><StatusBadge value={t.category} /> Profit/interest {t.profit_rate}% · minimum balance {fmtPKR(t.min_balance)} · {t.zakat_applicable ? 'Zakat applicable' : 'Exempt from Zakat'}</p></div>}
            <Field label="Opening deposit (optional, PKR)" htmlFor="dp" error={errs.dep}><TextInput id="dp" inputMode="decimal" value={dep} error={errs.dep} onChange={(e) => setDep(e.target.value)} /></Field>
            <SubmitButton loading={busy}>Open account</SubmitButton>
          </form>
        </Card>
      </div>
    </>
  );
}
