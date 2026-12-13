import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import api, { tokenStore } from '../api/client';
import { useToast } from './ToastContext';

const AuthCtx = createContext(null);
export const useAuth = () => useContext(AuthCtx);

const expiryOf = (token) => {
  try { return JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).exp * 1000; } catch { return 0; }
};
export const homeFor = (role) => (role === 'ADMIN' ? '/admin' : role === 'TELLER' ? '/teller/customers' : '/dashboard');

export function AuthProvider({ children }) {
  const toast = useToast();
  const [user, setUser] = useState(null);
  const [booting, setBooting] = useState(!!tokenStore.get());
  const timer = useRef();

  const logout = useCallback((message) => {
    clearTimeout(timer.current);
    tokenStore.clear(); setUser(null);
    if (message) toast.info(message);
  }, [toast]);

  const armExpiry = useCallback((token) => {
    clearTimeout(timer.current);
    const ms = expiryOf(token) - Date.now();
    if (ms > 0) timer.current = setTimeout(() => logout('Your session has expired. Please sign in again.'), Math.min(ms, 2 ** 31 - 1));
  }, [logout]);

  useEffect(() => { // restore session
    const t = tokenStore.get();
    if (!t) return;
    if (expiryOf(t) <= Date.now()) { tokenStore.clear(); setBooting(false); return; }
    api.get('/auth/me').then((r) => { setUser(r.data.user); armExpiry(t); }).catch(() => tokenStore.clear()).finally(() => setBooting(false));
  }, [armExpiry]);

  useEffect(() => { // any API call that comes back 401 ends the session
    const h = (e) => logout(e.detail || 'Your session has expired. Please sign in again.');
    window.addEventListener('auth:expired', h);
    return () => window.removeEventListener('auth:expired', h);
  }, [logout]);

  const login = async (username, password) => {
    const r = await api.post('/auth/login', { username, password });
    tokenStore.set(r.data.token); armExpiry(r.data.token); setUser(r.data.user);
    return r.data.user;
  };
  const refreshUser = async () => setUser((await api.get('/auth/me')).data.user);

  return <AuthCtx.Provider value={{ user, booting, login, logout, refreshUser }}>{children}</AuthCtx.Provider>;
}
