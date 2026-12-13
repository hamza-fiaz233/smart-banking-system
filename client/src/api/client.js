import axios from 'axios';

const TOKEN_KEY = 'smartbank.token';
export const tokenStore = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (t) => localStorage.setItem(TOKEN_KEY, t),
  clear: () => localStorage.removeItem(TOKEN_KEY),
};

const api = axios.create({ baseURL: `${import.meta.env.VITE_API_URL || ''}/api`, timeout: 20000 });

api.interceptors.request.use((cfg) => {
  const t = tokenStore.get();
  if (t) cfg.headers.Authorization = `Bearer ${t}`;
  return cfg;
});

// Token expiry / revoked login: tell the app once, it logs out and redirects.
api.interceptors.response.use(
  (r) => {
    // after any successful change, let the notification bell look for news straight away
    if (r.config.method && r.config.method !== 'get') window.dispatchEvent(new Event('notifications:refresh'));
    return r;
  },
  (err) => {
    const isLogin = err.config?.url?.includes('/auth/login');
    if (err.response?.status === 401 && !isLogin && tokenStore.get()) {
      window.dispatchEvent(new CustomEvent('auth:expired', { detail: err.response.data?.error?.message }));
    }
    return Promise.reject(err);
  },
);

/** Normalise any failure into { message, fields, status, data } for banners, toasts and inline errors. */
export function apiError(err) {
  if (err.response) {
    const e = err.response.data?.error;
    return { message: e?.message || err.response.data?.message || `Request failed (${err.response.status})`, fields: e?.fields || {}, status: err.response.status, data: err.response.data };
  }
  if (err.code === 'ECONNABORTED') return { message: 'The server took too long to respond.', fields: {}, status: 0 };
  return { message: 'Cannot reach the server. Check that the API is running on port 5000.', fields: {}, status: 0 };
}

export default api;
