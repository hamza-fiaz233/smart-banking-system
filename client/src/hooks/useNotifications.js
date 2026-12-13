import { useCallback, useEffect, useRef, useState } from 'react';
import api from '../api/client';
import { useToast } from '../context/ToastContext';

const POLL_MS = 10000;
const key = (uid) => `smartbank.notif.seen.${uid}`;
const load = (uid) => { try { const r = localStorage.getItem(key(uid)); return r ? new Set(JSON.parse(r)) : null; } catch { return null; } };
const save = (uid, set) => { try { localStorage.setItem(key(uid), JSON.stringify([...set].slice(-300))); } catch { /* private mode: fine */ } };

/**
 * Polls GET /notifications. What counts as "read" is remembered in this browser only (per user).
 * Items that appear AFTER the first load pop up as a toast, ring the bell, and (if allowed) become a desktop notification.
 */
export default function useNotifications(user) {
  const toast = useToast();
  const [items, setItems] = useState([]);
  const [seen, setSeen] = useState(() => load(user.id));
  const [ring, setRing] = useState(0);
  const [loading, setLoading] = useState(true);
  const known = useRef(null);

  const fetchNow = useCallback(async () => {
    try {
      const list = (await api.get('/notifications')).data.items;
      if (known.current === null) {
        known.current = new Set(list.map((n) => n.id));
        setSeen((prev) => {
          if (prev) return prev;
          // first ever visit: routine items start as read, anything needing attention starts unread
          const s = new Set(list.filter((n) => !['warn', 'danger'].includes(n.tone)).map((n) => n.id));
          save(user.id, s); return s;
        });
      } else {
        const fresh = list.filter((n) => !known.current.has(n.id));
        fresh.forEach((n) => known.current.add(n.id));
        if (fresh.length) {
          setRing((r) => r + 1);
          fresh.slice(0, 3).forEach((n) => {
            const msg = `${n.title}: ${n.message}`;
            if (n.tone === 'success') toast.success(msg); else if (n.tone === 'info') toast.info(msg); else toast.error(msg);
            if ('Notification' in window && Notification.permission === 'granted' && document.hidden) new Notification(n.title, { body: n.message });
          });
          if (fresh.length > 3) toast.info(`${fresh.length - 3} more new notifications`);
        }
      }
      setItems(list);
    } catch { /* the bell must never break the page; keep what we have */ } finally { setLoading(false); }
  }, [toast, user.id]);

  useEffect(() => {
    fetchNow();
    const id = setInterval(() => { if (!document.hidden) fetchNow(); }, POLL_MS);
    const onVis = () => { if (!document.hidden) fetchNow(); };
    let t;
    const onChange = () => { clearTimeout(t); t = setTimeout(fetchNow, 700); };
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('notifications:refresh', onChange);
    return () => { clearInterval(id); clearTimeout(t); document.removeEventListener('visibilitychange', onVis); window.removeEventListener('notifications:refresh', onChange); };
  }, [fetchNow]);

  const unreadIds = items.filter((n) => !(seen && seen.has(n.id))).map((n) => n.id);
  const markAllRead = useCallback(() => {
    setSeen((prev) => { const s = new Set([...(prev || []), ...items.map((n) => n.id)]); save(user.id, s); return s; });
  }, [items, user.id]);

  return { items, unreadIds, unread: unreadIds.length, ring, loading, markAllRead, refresh: fetchNow };
}
