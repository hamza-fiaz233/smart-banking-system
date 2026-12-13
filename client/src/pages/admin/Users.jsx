import { useState } from 'react';
import api, { apiError } from '../../api/client';
import useFetch from '../../hooks/useFetch';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { Badge, Card, EmptyState, ErrorBanner, Field, Modal, PageHeader, Select, StatusBadge, SubmitButton, Table, TableSkeleton, TextInput } from '../../components/ui';
import { Icon } from '../../components/Icon';
import { collect } from '../../utils/validators';
import { fmtDate, titleCase } from '../../utils/format';

function NewUser({ lookups, onDone, onClose }) {
  const toast = useToast();
  const [f, setF] = useState({ username: '', password: '', role: 'CUSTOMER', link: '' });
  const [errs, setErrs] = useState({}); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  const submit = async (e) => {
    e.preventDefault();
    const v = collect([['username', /^[A-Za-z0-9_.-]{3,40}$/.test(f.username) ? '' : 'Use 3–40 letters, digits, . _ -'], ['password', f.password.length >= 8 ? '' : 'At least 8 characters'], ['link', f.link ? '' : f.role === 'CUSTOMER' ? 'Choose a customer' : 'Choose an employee']]);
    setErrs(v); setErr(''); if (Object.keys(v).length) return;
    setBusy(true);
    try { await api.post('/admin/users', { username: f.username, password: f.password, role: f.role, ...(f.role === 'CUSTOMER' ? { customer_id: Number(f.link) } : { emp_id: Number(f.link) }) }); toast.success('Login created'); onDone(); onClose(); }
    catch (x) { const e2 = apiError(x); setErr(e2.status === 409 ? 'That username, customer or employee already has a login.' : e2.message); } finally { setBusy(false); }
  };
  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <ErrorBanner message={err} />
      <Field label="Role" htmlFor="nr"><Select id="nr" value={f.role} onChange={(e) => setF({ ...f, role: e.target.value, link: '' })}>{['CUSTOMER', 'TELLER', 'ADMIN'].map((r) => <option key={r} value={r}>{titleCase(r)}</option>)}</Select></Field>
      <Field label={f.role === 'CUSTOMER' ? 'Customer' : 'Employee'} htmlFor="nl" error={errs.link}><Select id="nl" value={f.link} error={errs.link} onChange={(e) => setF({ ...f, link: e.target.value })}><option value="">Select…</option>
        {f.role === 'CUSTOMER' ? lookups.customers.map((c) => <option key={c.customer_id} value={c.customer_id}>#{c.customer_id} {c.full_name}</option>) : lookups.employees.map((c) => <option key={c.emp_id} value={c.emp_id}>#{c.emp_id} {c.full_name} ({titleCase(c.emp_role)})</option>)}</Select></Field>
      <Field label="Username" htmlFor="nu" error={errs.username}><TextInput id="nu" value={f.username} error={errs.username} onChange={(e) => setF({ ...f, username: e.target.value })} /></Field>
      <Field label="Temporary password" htmlFor="np" error={errs.password}><TextInput id="np" type="password" autoComplete="new-password" value={f.password} error={errs.password} onChange={(e) => setF({ ...f, password: e.target.value })} /></Field>
      <div className="flex justify-end gap-2"><button type="button" className="btn-secondary" onClick={onClose}>Cancel</button><SubmitButton loading={busy}>Create login</SubmitButton></div>
    </form>
  );
}

function ResetPassword({ user, onClose }) {
  const toast = useToast(); const [pw, setPw] = useState(''); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault(); if (pw.length < 8) { setErr('At least 8 characters'); return; }
    setBusy(true);
    try { await api.patch(`/admin/users/${user.user_id}`, { password: pw }); toast.success(`Password reset for ${user.username}`); onClose(); } catch (x) { setErr(apiError(x).message); } finally { setBusy(false); }
  };
  return <form onSubmit={submit} className="space-y-4" noValidate><Field label={`New password for ${user.username}`} htmlFor="rp" error={err}><TextInput id="rp" type="password" autoComplete="new-password" value={pw} error={err} onChange={(e) => setPw(e.target.value)} /></Field>
    <div className="flex justify-end gap-2"><button type="button" className="btn-secondary" onClick={onClose}>Cancel</button><SubmitButton loading={busy}>Reset password</SubmitButton></div></form>;
}

export default function Users() {
  const { user: me } = useAuth(); const toast = useToast();
  const { data, loading, error, reload } = useFetch('/admin/users');
  const [add, setAdd] = useState(false); const [reset, setReset] = useState(null); const [busyId, setBusyId] = useState(null);
  const items = data?.items || [];
  const toggle = async (u) => {
    setBusyId(u.user_id);
    try { await api.patch(`/admin/users/${u.user_id}`, { is_active: !u.is_active }); toast.success(`${u.username} ${u.is_active ? 'disabled' : 'enabled'}`); reload(); }
    catch (e) { toast.error(apiError(e).message); } finally { setBusyId(null); }
  };
  return (
    <>
      <PageHeader title="Users" subtitle="Online banking logins. Disabling a login takes effect immediately." actions={<button className="btn-primary" onClick={() => setAdd(true)} disabled={!data}><Icon name="plus" className="h-4 w-4" /> New login</button>} />
      <ErrorBanner message={error} onRetry={reload} />
      <Card pad={false}>
        {loading ? <TableSkeleton rows={8} cols={5} /> : !items.length ? <EmptyState icon="key" title="No users" /> : (
          <Table><thead><tr><th className="th">Username</th><th className="th">Person</th><th className="th">Role</th><th className="th">Status</th><th className="th">Created</th><th className="th" /></tr></thead>
            <tbody className="divide-y divide-line">{items.map((u) => (
              <tr key={u.user_id}><td className="td font-semibold">{u.username}{u.user_id === me.id && <span className="ml-2"><Badge tone="brass">you</Badge></span>}</td><td className="td">{u.full_name}<span className="ml-1 text-xs text-mute">{u.customer_id ? `customer #${u.customer_id}` : `employee #${u.emp_id}`}</span></td>
                <td className="td"><Badge tone={u.role === 'ADMIN' ? 'red' : u.role === 'TELLER' ? 'blue' : 'gray'}>{titleCase(u.role)}</Badge></td><td className="td"><StatusBadge value={u.is_active ? 'ACTIVE' : 'CLOSED'} /></td><td className="td text-mute">{fmtDate(u.created_at)}</td>
                <td className="td text-right"><div className="flex justify-end gap-1"><button className="btn-ghost" onClick={() => setReset(u)}>Reset password</button>
                  <button className="btn-ghost" disabled={busyId === u.user_id || u.user_id === me.id} onClick={() => toggle(u)}>{u.is_active ? 'Disable' : 'Enable'}</button></div></td></tr>))}</tbody></Table>)}
      </Card>
      <Modal open={add} onClose={() => setAdd(false)} title="New login">{add && <NewUser lookups={data} onDone={reload} onClose={() => setAdd(false)} />}</Modal>
      <Modal open={!!reset} onClose={() => setReset(null)} title="Reset password">{reset && <ResetPassword user={reset} onClose={() => setReset(null)} />}</Modal>
    </>
  );
}
