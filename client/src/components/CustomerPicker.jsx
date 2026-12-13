import { useEffect, useState } from 'react';
import api, { apiError } from '../api/client';
import { Spinner, TextInput } from './ui';

/** Search customers by name / CNIC / phone / id and pick one. onPick(customer|null) */
export default function CustomerPicker({ onPick, picked, error }) {
  const [q, setQ] = useState(''); const [rows, setRows] = useState([]); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  useEffect(() => {
    if (q.trim().length < 2 || picked) { setRows([]); return undefined; }
    const t = setTimeout(async () => {
      setBusy(true); setErr('');
      try { setRows((await api.get('/customers', { params: { search: q.trim(), pageSize: 6 } })).data.items); } catch (e) { setErr(apiError(e).message); } finally { setBusy(false); }
    }, 300);
    return () => clearTimeout(t);
  }, [q, picked]);

  if (picked) return (
    <div className="flex items-center justify-between rounded-lg border border-pine-600/30 bg-pine-50 px-4 py-3 text-sm">
      <span><b>{picked.full_name}</b> <span className="text-mute">· #{picked.customer_id} · {picked.city} · {picked.cnic}</span></span>
      <button type="button" className="font-semibold text-pine-700 underline" onClick={() => { onPick(null); setQ(''); }}>Change</button>
    </div>);
  return (
    <div className="relative">
      <div className="relative"><TextInput placeholder="Search name, CNIC, phone or customer #" value={q} error={error} onChange={(e) => setQ(e.target.value)} aria-label="Search customers" />
        {busy && <span className="absolute right-3 top-3 text-pine-600"><Spinner /></span>}</div>
      {err && <p className="mt-1 text-xs text-danger-600">{err}</p>}
      {rows.length > 0 && (
        <ul className="absolute z-20 mt-1 w-full overflow-hidden rounded-lg border border-line bg-white shadow-lg">
          {rows.map((c) => <li key={c.customer_id}><button type="button" onClick={() => onPick(c)} className="flex w-full justify-between gap-3 px-4 py-2.5 text-left text-sm hover:bg-pine-50"><span className="font-medium">{c.full_name}</span><span className="text-mute">#{c.customer_id} · {c.city} · {c.cnic}</span></button></li>)}
        </ul>)}
      {q.trim().length >= 2 && !busy && !rows.length && !err && <p className="mt-1 text-xs text-mute">No customer matches “{q}”.</p>}
    </div>
  );
}
