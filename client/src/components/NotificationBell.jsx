import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Icon } from './Icon';
import { useAuth } from '../context/AuthContext';
import useNotifications from '../hooks/useNotifications';
import { fmtDate, fmtDateTime } from '../utils/format';

const TYPE_ICON = { transaction: 'swap', security: 'shield', loan: 'loan', zakat: 'moon' };
const TONE = {
  success: 'bg-pine-50 text-pine-700', info: 'bg-info-50 text-info-700', warn: 'bg-warn-50 text-warn-700', danger: 'bg-danger-50 text-danger-600',
};

/** "3 min ago" for fresh items, otherwise a normal date. Date-only values (due dates) stay dates. */
function when(s) {
  if (!/\d{2}:\d{2}/.test(s)) return fmtDate(s);
  const diff = (Date.now() - Date.parse(s.replace(' ', 'T'))) / 60000;
  if (diff >= 0 && diff < 1) return 'just now';
  if (diff >= 0 && diff < 60) return `${Math.floor(diff)} min ago`;
  return fmtDateTime(s);
}

export default function NotificationBell() {
  const { user } = useAuth();
  const nav = useNavigate();
  const { items, unreadIds, unread, ring, loading, markAllRead } = useNotifications(user);
  const [open, setOpen] = useState(false);
  const [fresh, setFresh] = useState(new Set());
  const [perm, setPerm] = useState(typeof Notification === 'undefined' ? 'unsupported' : Notification.permission);
  const box = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const away = (e) => { if (box.current && !box.current.contains(e.target)) setOpen(false); };
    const esc = (e) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', away); document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', away); document.removeEventListener('keydown', esc); };
  }, [open]);

  const toggle = () => {
    if (!open) { setFresh(new Set(unreadIds)); markAllRead(); }   // keep the highlight for this visit, then count them as read
    setOpen(!open);
  };
  const go = (n) => { setOpen(false); if (n.link) nav(n.link); };
  const enableDesktop = async () => setPerm(await Notification.requestPermission());

  return (
    <div className="relative no-print" ref={box}>
      <button onClick={toggle} aria-label={`Notifications${unread ? `, ${unread} unread` : ''}`} aria-expanded={open}
        className="relative grid h-10 w-10 place-items-center rounded-full border border-line bg-white text-ink transition hover:bg-pine-50 active:scale-95">
        <span key={ring} className={ring ? 'anim-bell inline-grid' : 'inline-grid'}><Icon name="bell" className="h-5 w-5" /></span>
        {unread > 0 && <span key={unread} className="anim-pop absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-danger-600 px-1 text-[11px] font-bold text-white">{unread > 9 ? '9+' : unread}</span>}
      </button>

      {open && (
        <div className="anim-modal absolute right-0 top-12 z-40 w-[min(92vw,24rem)] origin-top-right overflow-hidden rounded-xl border border-line bg-white shadow-xl" role="dialog" aria-label="Notifications">
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <p className="font-display font-bold">Notifications</p>
            <span className="flex items-center gap-1.5 text-xs text-mute"><i className="live-dot h-2 w-2 rounded-full bg-pine-500" /> Live</span>
          </div>
          <ul className="max-h-[26rem] divide-y divide-line overflow-y-auto">
            {loading && [0, 1, 2].map((i) => <li key={i} className="flex gap-3 px-4 py-3"><div className="skeleton h-9 w-9 rounded-full" /><div className="flex-1 space-y-2"><div className="skeleton h-3 w-1/2" /><div className="skeleton h-3 w-full" /></div></li>)}
            {!loading && !items.length && (
              <li className="px-6 py-10 text-center"><span className="mx-auto mb-2 grid h-11 w-11 place-items-center rounded-full bg-pine-50 text-pine-600"><Icon name="check" /></span>
                <p className="font-semibold">You're all caught up</p><p className="text-sm text-mute">New activity will appear here instantly.</p></li>)}
            {items.map((n, i) => (
              <li key={n.id} style={{ animation: `slide-up .35s ${Math.min(i, 8) * 0.04}s both` }}>
                <button onClick={() => go(n)} className={`flex w-full gap-3 px-4 py-3 text-left transition hover:bg-paper ${fresh.has(n.id) ? 'bg-pine-50/60' : ''}`}>
                  <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-full ${TONE[n.tone]}`}><Icon name={TYPE_ICON[n.type] || 'info'} className="h-[18px] w-[18px]" /></span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-start justify-between gap-2"><span className="text-sm font-semibold">{n.title}</span>{fresh.has(n.id) && <i className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-pine-600" aria-label="new" />}</span>
                    <span className="block text-sm text-ink/80">{n.message}</span>
                    <span className="mt-0.5 block text-xs text-mute">{when(n.at)}</span>
                  </span>
                </button>
              </li>))}
          </ul>
          {perm === 'default' && (
            <button onClick={enableDesktop} className="flex w-full items-center justify-center gap-2 border-t border-line bg-paper px-4 py-2.5 text-sm font-semibold text-pine-700 hover:bg-pine-50">
              <Icon name="bell" className="h-4 w-4" /> Turn on desktop alerts
            </button>)}
        </div>)}
    </div>
  );
}
