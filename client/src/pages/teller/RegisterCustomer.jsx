import { useState } from 'react';
import { Link } from 'react-router-dom';
import api, { apiError } from '../../api/client';
import useFetch from '../../hooks/useFetch';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { Card, ErrorBanner, Field, Notice, PageHeader, Select, SubmitButton, TextInput } from '../../components/ui';
import { amountError, collect, EMAIL_RE, CNIC_RE, MAX_DOB, maskCnicInput, maskPhoneInput, PHONE_RE, required } from '../../utils/validators';

const blank = { full_name: '', cnic: '', dob: '', gender: 'M', phone: '', email: '', city: '', address: '', occupation: '', monthly_income: '', branch_id: '', account_type_id: '', initial_deposit: '' };

export default function RegisterCustomer() {
  const { user } = useAuth(); const toast = useToast();
  const types = useFetch('/meta/account-types'); const branches = useFetch('/meta/branches');
  const [f, setF] = useState(blank); const [errs, setErrs] = useState({}); const [busy, setBusy] = useState(false); const [err, setErr] = useState(''); const [done, setDone] = useState(null);
  const set = (k, fn) => (e) => setF({ ...f, [k]: fn ? fn(e.target.value) : e.target.value });
  const isAdmin = user.role === 'ADMIN';

  const submit = async (e) => {
    e.preventDefault();
    const inc = Number(f.monthly_income);
    const v = collect([
      ['full_name', required(f.full_name, 'Full name')], ['cnic', CNIC_RE.test(f.cnic) ? '' : 'CNIC must look like 35202-1234567-1'],
      ['dob', !f.dob ? 'Date of birth is required' : f.dob > MAX_DOB ? `Must be on or before ${MAX_DOB}` : ''],
      ['phone', PHONE_RE.test(f.phone) ? '' : 'Phone must look like 0300-1234567'], ['email', EMAIL_RE.test(f.email) ? '' : 'Enter a valid email'],
      ['city', required(f.city, 'City')], ['address', required(f.address, 'Address')],
      ['monthly_income', f.monthly_income === '' || Number.isNaN(inc) || inc < 0 ? 'Enter income (0 or more)' : ''],
      ['initial_deposit', f.initial_deposit && !f.account_type_id ? 'Choose an account type first' : f.initial_deposit ? amountError(f.initial_deposit) : ''],
    ]);
    setErrs(v); setErr(''); if (Object.keys(v).length) return;
    setBusy(true);
    try {
      const body = { ...f, monthly_income: inc, branch_id: f.branch_id ? Number(f.branch_id) : undefined, account_type_id: f.account_type_id ? Number(f.account_type_id) : undefined, initial_deposit: f.initial_deposit.trim() || undefined, occupation: f.occupation.trim() || undefined };
      const r = await api.post('/customers', body);
      setDone(r.data); setF(blank); toast.success(`Customer #${r.data.customer_id} registered`);
    } catch (x) { const e2 = apiError(x); setErr(e2.status === 409 ? 'A customer with this CNIC or email already exists.' : e2.message); setErrs(e2.fields || {}); } finally { setBusy(false); }
  };

  return (
    <>
      <PageHeader title="Register customer" subtitle="Creates the customer (credit score starts at 500) and, optionally, their first account in one step." />
      <div className="mx-auto max-w-3xl space-y-4">
        {done && <Notice tone="success" title={`Customer #${done.customer_id} registered`}>
          {done.account ? <>Account <b>{done.account.account_no}</b> opened. {done.initial_deposit && (done.initial_deposit.success ? 'Opening deposit posted.' : `Opening deposit NOT posted: ${done.initial_deposit.message}`)} </> : 'No account opened yet.'}
          {' '}<Link className="font-semibold underline" to="/teller/customers">Go to customers</Link>. Ask an admin to create an online login.</Notice>}
        <Card>
          <form onSubmit={submit} className="space-y-5" noValidate>
            <ErrorBanner message={err} />
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Full name" htmlFor="fn" error={errs.full_name}><TextInput id="fn" value={f.full_name} error={errs.full_name} onChange={set('full_name')} /></Field>
              <Field label="CNIC" htmlFor="cn" error={errs.cnic} hint="13 digits; dashes are added for you"><TextInput id="cn" inputMode="numeric" placeholder="35202-1234567-1" value={f.cnic} error={errs.cnic} onChange={set('cnic', maskCnicInput)} /></Field>
              <Field label="Date of birth" htmlFor="db" error={errs.dob} hint="Customers must be born on or before 31 Dec 2008"><TextInput id="db" type="date" max={MAX_DOB} value={f.dob} error={errs.dob} onChange={set('dob')} /></Field>
              <Field label="Gender" htmlFor="gd"><Select id="gd" value={f.gender} onChange={set('gender')}><option value="M">Male</option><option value="F">Female</option></Select></Field>
              <Field label="Mobile number" htmlFor="ph" error={errs.phone}><TextInput id="ph" inputMode="numeric" placeholder="0300-1234567" value={f.phone} error={errs.phone} onChange={set('phone', maskPhoneInput)} /></Field>
              <Field label="Email" htmlFor="em" error={errs.email}><TextInput id="em" type="email" value={f.email} error={errs.email} onChange={set('email')} /></Field>
              <Field label="City" htmlFor="ci" error={errs.city}><TextInput id="ci" value={f.city} error={errs.city} onChange={set('city')} /></Field>
              <Field label="Occupation (optional)" htmlFor="oc"><TextInput id="oc" value={f.occupation} onChange={set('occupation')} /></Field>
              <div className="sm:col-span-2"><Field label="Address" htmlFor="ad" error={errs.address}><TextInput id="ad" value={f.address} error={errs.address} onChange={set('address')} /></Field></div>
              <Field label="Monthly income (PKR)" htmlFor="mi" error={errs.monthly_income}><TextInput id="mi" inputMode="decimal" value={f.monthly_income} error={errs.monthly_income} onChange={set('monthly_income')} /></Field>
              {isAdmin && <Field label="Branch" htmlFor="br" hint="Defaults to your branch"><Select id="br" value={f.branch_id} onChange={set('branch_id')}><option value="">My branch</option>{branches.data?.items.map((b) => <option key={b.branch_id} value={b.branch_id}>{b.branch_name}</option>)}</Select></Field>}
            </div>
            <fieldset className="rounded-lg border border-line p-4"><legend className="px-1 text-sm font-bold">First account (optional)</legend>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Account type" htmlFor="at"><Select id="at" value={f.account_type_id} onChange={set('account_type_id')}><option value="">Don't open one now</option>{types.data?.items.map((t) => <option key={t.type_id} value={t.type_id}>{t.type_name}</option>)}</Select></Field>
                <Field label="Opening deposit (PKR)" htmlFor="id" error={errs.initial_deposit}><TextInput id="id" inputMode="decimal" value={f.initial_deposit} error={errs.initial_deposit} onChange={set('initial_deposit')} /></Field>
              </div></fieldset>
            <SubmitButton loading={busy}>Register customer</SubmitButton>
          </form>
        </Card>
      </div>
    </>
  );
}
