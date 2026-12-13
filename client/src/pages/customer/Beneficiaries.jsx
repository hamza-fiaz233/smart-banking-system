import { useState } from 'react';
import api, { apiError } from '../../api/client';
import useFetch from '../../hooks/useFetch';
import { useToast } from '../../context/ToastContext';
import { Card, ConfirmDialog, EmptyState, ErrorBanner, Field, PageHeader, StatusBadge, SubmitButton, Table, TableSkeleton, TextInput } from '../../components/ui';
import { Icon } from '../../components/Icon';
import { collect, IBAN_RE, required } from '../../utils/validators';
import { fmtDate } from '../../utils/format';

export default function Beneficiaries() {
  const toast = useToast();
  const { data, loading, error, reload } = useFetch('/my/beneficiaries');
  const blank = { beneficiary_name: '', beneficiary_account_no: '', bank_name: 'SmartBank', nickname: '' };
  const [f, setF] = useState(blank); const [errs, setErrs] = useState({}); const [busy, setBusy] = useState(false); const [formErr, setFormErr] = useState('');
  const [del, setDel] = useState(null); const [delBusy, setDelBusy] = useState(false);

  const add = async (e) => {
    e.preventDefault();
    const no = f.beneficiary_account_no.trim().toUpperCase();
    const v = collect([['beneficiary_name', required(f.beneficiary_name, 'Name')], ['bank_name', required(f.bank_name, 'Bank')],
      ['beneficiary_account_no', IBAN_RE.test(no) ? '' : 'Must be 24 characters, e.g. PK36SBNK0101000000000001']]);
    setErrs(v); setFormErr(''); if (Object.keys(v).length) return;
    setBusy(true);
    try { await api.post('/my/beneficiaries', { ...f, beneficiary_account_no: no, nickname: f.nickname.trim() || undefined }); toast.success('Beneficiary saved'); setF(blank); reload(); }
    catch (x) { const e2 = apiError(x); setFormErr(e2.status === 409 ? 'You already saved this account number.' : e2.message); setErrs(e2.fields || {}); } finally { setBusy(false); }
  };
  const remove = async () => {
    setDelBusy(true);
    try { await api.delete(`/my/beneficiaries/${del.beneficiary_id}`); toast.success('Beneficiary removed'); setDel(null); reload(); }
    catch (x) { toast.error(apiError(x).message); } finally { setDelBusy(false); }
  };
  const items = data?.items || [];

  return (
    <>
      <PageHeader title="Beneficiaries" subtitle="People and businesses you pay regularly." />
      <ErrorBanner message={error} onRetry={reload} />
      <div className="grid gap-5 lg:grid-cols-3">
        <Card title="Saved beneficiaries" pad={false} className="lg:col-span-2">
          {loading ? <TableSkeleton rows={4} cols={4} /> : !items.length ? <EmptyState icon="users" title="No beneficiaries">Add one using the form to pay them faster next time.</EmptyState> : (
            <Table><thead><tr><th className="th">Name</th><th className="th">Account</th><th className="th">Bank</th><th className="th">Added</th><th className="th" /></tr></thead>
              <tbody className="divide-y divide-line">{items.map((b) => (
                <tr key={b.beneficiary_id}><td className="td"><p className="font-medium">{b.beneficiary_name}</p>{b.nickname && <p className="text-xs text-mute">“{b.nickname}”</p>}</td>
                  <td className="td break-all text-xs">{b.beneficiary_account_no}</td>
                  <td className="td">{b.bank_name} {!b.is_smartbank && <StatusBadge value="CLOSED" />}</td><td className="td text-mute">{fmtDate(b.added_on)}</td>
                  <td className="td text-right"><button className="rounded p-1.5 text-danger-600 hover:bg-danger-50" aria-label={`Remove ${b.beneficiary_name}`} onClick={() => setDel(b)}><Icon name="trash" className="h-4 w-4" /></button></td></tr>))}</tbody></Table>)}
          {items.some((b) => !b.is_smartbank) && <p className="border-t border-line px-4 py-3 text-xs text-mute">Grey “Closed” tags mark accounts at other banks; they can be saved but not paid from SmartBank.</p>}
        </Card>
        <Card title="Add a beneficiary">
          <form onSubmit={add} className="space-y-4" noValidate>
            <ErrorBanner message={formErr} />
            <Field label="Full name" htmlFor="bn" error={errs.beneficiary_name}><TextInput id="bn" value={f.beneficiary_name} error={errs.beneficiary_name} onChange={(e) => setF({ ...f, beneficiary_name: e.target.value })} /></Field>
            <Field label="Account number" htmlFor="ba" error={errs.beneficiary_account_no}><TextInput id="ba" maxLength={24} value={f.beneficiary_account_no} error={errs.beneficiary_account_no} onChange={(e) => setF({ ...f, beneficiary_account_no: e.target.value.toUpperCase() })} /></Field>
            <Field label="Bank" htmlFor="bb" error={errs.bank_name}><TextInput id="bb" value={f.bank_name} error={errs.bank_name} onChange={(e) => setF({ ...f, bank_name: e.target.value })} /></Field>
            <Field label="Nickname (optional)" htmlFor="bk"><TextInput id="bk" maxLength={30} value={f.nickname} onChange={(e) => setF({ ...f, nickname: e.target.value })} /></Field>
            <SubmitButton loading={busy} className="btn-primary w-full">Save beneficiary</SubmitButton>
          </form>
        </Card>
      </div>
      <ConfirmDialog open={!!del} danger title="Remove beneficiary?" confirmLabel="Remove" loading={delBusy} onConfirm={remove} onCancel={() => setDel(null)}>
        {del && <>Remove <b>{del.beneficiary_name}</b> from your saved beneficiaries? Past transfers are not affected.</>}
      </ConfirmDialog>
    </>
  );
}
