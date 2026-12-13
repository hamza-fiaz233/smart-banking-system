import { useEffect, useState } from 'react';
import api, { apiError } from '../../api/client';
import useFetch from '../../hooks/useFetch';
import { useToast } from '../../context/ToastContext';
import { Card, CardSkeleton, ErrorBanner, Field, PageHeader, SubmitButton, TextInput } from '../../components/ui';
import { collect, EMAIL_RE, maskPhoneInput, PHONE_RE, required } from '../../utils/validators';
import { fmtDate } from '../../utils/format';

export default function Profile() {
  const toast = useToast();
  const { data, loading, error, reload } = useFetch('/my/profile');
  const [f, setF] = useState(null); const [errs, setErrs] = useState({}); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  useEffect(() => { if (data) setF({ phone: data.phone, email: data.email, city: data.city, address: data.address, occupation: data.occupation || '' }); }, [data]);

  const save = async (e) => {
    e.preventDefault();
    const v = collect([['phone', PHONE_RE.test(f.phone) ? '' : 'Phone must look like 0300-1234567'], ['email', EMAIL_RE.test(f.email) ? '' : 'Enter a valid email'],
      ['city', required(f.city, 'City')], ['address', required(f.address, 'Address')]]);
    setErrs(v); setErr(''); if (Object.keys(v).length) return;
    setBusy(true);
    try { await api.patch('/my/profile', f); toast.success('Profile updated. The change is recorded in the bank audit trail.'); reload(); }
    catch (x) { const e2 = apiError(x); setErr(e2.message); setErrs(e2.fields || {}); } finally { setBusy(false); }
  };
  const s = (k) => (e) => setF({ ...f, [k]: k === 'phone' ? maskPhoneInput(e.target.value) : e.target.value });

  return (
    <>
      <PageHeader title="My profile" subtitle="Your contact details. Name, CNIC and date of birth can only be changed at a branch." />
      <ErrorBanner message={error} onRetry={reload} />
      {loading || !f ? <CardSkeleton rows={6} /> : (
        <div className="grid gap-5 lg:grid-cols-3">
          <Card title="On file" className="h-fit">
            <dl className="space-y-3 text-sm">{[['Name', data.full_name], ['CNIC', data.cnic], ['Date of birth', fmtDate(data.dob)], ['Customer since', fmtDate(data.joined_on)], ['Status', data.status]].map(([k, v]) => (
              <div key={k} className="flex justify-between gap-4"><dt className="text-mute">{k}</dt><dd className="font-medium">{v}</dd></div>))}</dl>
          </Card>
          <Card title="Contact details" className="lg:col-span-2">
            <form onSubmit={save} className="space-y-4" noValidate>
              <ErrorBanner message={err} />
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Mobile number" htmlFor="ph" error={errs.phone}><TextInput id="ph" value={f.phone} error={errs.phone} onChange={s('phone')} placeholder="0300-1234567" /></Field>
                <Field label="Email" htmlFor="em" error={errs.email}><TextInput id="em" type="email" value={f.email} error={errs.email} onChange={s('email')} /></Field>
                <Field label="City" htmlFor="ci" error={errs.city}><TextInput id="ci" value={f.city} error={errs.city} onChange={s('city')} /></Field>
                <Field label="Occupation" htmlFor="oc"><TextInput id="oc" value={f.occupation} onChange={s('occupation')} /></Field>
              </div>
              <Field label="Address" htmlFor="ad" error={errs.address}><TextInput id="ad" value={f.address} error={errs.address} onChange={s('address')} /></Field>
              <SubmitButton loading={busy}>Save changes</SubmitButton>
            </form>
          </Card>
        </div>)}
    </>
  );
}
