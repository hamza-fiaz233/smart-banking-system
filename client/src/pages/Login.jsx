import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth, homeFor } from '../context/AuthContext';
import { apiError } from '../api/client';
import { Logo } from '../components/Icon';
import { ErrorBanner, Field, SubmitButton, TextInput } from '../components/ui';

const DEMO = [
  ['admin', 'Admin@123', 'Admin', 'Imran Qureshi'], ['teller', 'Teller@123', 'Teller', 'Bilal Ahmed'],
  ['ali', 'Customer@123', 'Customer', 'Ali Raza'], ['ayesha', 'Customer@123', 'Customer', 'Ayesha Siddiqui'],
];

export default function Login() {
  const { login } = useAuth();
  const nav = useNavigate();
  const loc = useLocation();
  const [f, setF] = useState({ username: '', password: '' });
  const [errs, setErrs] = useState({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    const v = {};
    if (!f.username.trim()) v.username = 'Enter your username';
    if (!f.password) v.password = 'Enter your password';
    setErrs(v); setError('');
    if (Object.keys(v).length) return;
    setBusy(true);
    try {
      const u = await login(f.username.trim(), f.password);
      nav(loc.state?.from && u.role === 'CUSTOMER' ? loc.state.from : homeFor(u.role), { replace: true });
    } catch (err) { setError(apiError(err).message); } finally { setBusy(false); }
  };

  return (
    <div className="grid min-h-screen lg:grid-cols-[1.05fr_1fr]">
      <section className="khatam khatam-drift relative hidden flex-col justify-between p-12 text-white lg:flex">
        <Logo light size="text-2xl" />
        <div className="max-w-md">
          <h1 className="text-4xl font-bold leading-tight">Islamic and conventional banking, on one honest ledger.</h1>
          <p className="mt-4 text-pine-100/85">Every balance, loan and Zakat figure is computed by the database itself, so what you see here is what the bank holds.</p>
        </div>
        <p className="text-sm text-pine-200/70">Demo system · all data is fictional</p>
      </section>

      <section className="flex items-center justify-center px-5 py-10">
        <div className="w-full max-w-md">
          <div className="mb-8 lg:hidden"><Logo size="text-2xl" /></div>
          <h2 className="text-2xl font-bold">Sign in</h2>
          <p className="mt-1 text-sm text-mute">Use your SmartBank username and password.</p>
          <form onSubmit={submit} className="mt-6 space-y-4" noValidate>
            <ErrorBanner message={error} />
            <Field label="Username" htmlFor="u" error={errs.username}>
              <TextInput id="u" autoComplete="username" autoFocus value={f.username} error={errs.username} onChange={(e) => setF({ ...f, username: e.target.value })} />
            </Field>
            <Field label="Password" htmlFor="p" error={errs.password}>
              <TextInput id="p" type="password" autoComplete="current-password" value={f.password} error={errs.password} onChange={(e) => setF({ ...f, password: e.target.value })} />
            </Field>
            <SubmitButton loading={busy} className="btn-primary w-full">Sign in</SubmitButton>
          </form>

          <div className="mt-8 rounded-xl border border-line bg-white p-4">
            <p className="text-sm font-semibold">Demo logins <span className="font-normal text-mute">(click to fill)</span></p>
            <ul className="mt-2 divide-y divide-line text-sm">
              {DEMO.map(([u, p, role, name]) => (
                <li key={u}>
                  <button type="button" onClick={() => { setF({ username: u, password: p }); setErrs({}); setError(''); }} className="flex w-full items-center justify-between gap-2 py-2 text-left hover:text-pine-700">
                    <span><span className="font-semibold">{u}</span> <span className="text-mute">/ {p}</span></span>
                    <span className="text-xs text-mute">{role} · {name}</span>
                  </button>
                </li>
              ))}
            </ul>
            <p className="mt-2 text-xs text-mute">Every other seeded customer signs in with their lowercase first name and <span className="font-semibold">Customer@123</span>.</p>
          </div>
        </div>
      </section>
    </div>
  );
}
