import { createContext, useCallback, useContext, useState } from 'react';
import { Icon } from '../components/Icon';

const ToastCtx = createContext(null);
export const useToast = () => useContext(ToastCtx);

const TONE = {
  success: 'border-pine-500 bg-white text-ink', error: 'border-danger-600 bg-white text-ink', info: 'border-info-700 bg-white text-ink',
};

export function ToastProvider({ children }) {
  const [items, setItems] = useState([]);
  const dismiss = useCallback((id) => setItems((l) => l.filter((t) => t.id !== id)), []);
  const push = useCallback((type, message) => {
    const id = Math.random().toString(36).slice(2);
    setItems((l) => [...l.slice(-3), { id, type, message }]);
    setTimeout(() => dismiss(id), type === 'error' ? 7000 : 4500);
  }, [dismiss]);
  const api = { success: (m) => push('success', m), error: (m) => push('error', m), info: (m) => push('info', m) };
  return (
    <ToastCtx.Provider value={api}>
      {children}
      <div className="fixed bottom-4 right-4 z-[60] flex w-[min(92vw,22rem)] flex-col gap-2 no-print" aria-live="polite">
        {items.map((t) => (
          <div key={t.id} role="status" className={`anim-toast flex items-start gap-3 rounded-lg border-l-4 px-4 py-3 text-sm shadow-lg ring-1 ring-black/5 ${TONE[t.type]}`}>
            <Icon name={t.type === 'error' ? 'alert' : t.type === 'success' ? 'check' : 'info'} className={`mt-0.5 h-4 w-4 shrink-0 ${t.type === 'error' ? 'text-danger-600' : 'text-pine-600'}`} />
            <p className="flex-1">{t.message}</p>
            <button onClick={() => dismiss(t.id)} className="text-mute hover:text-ink" aria-label="Dismiss"><Icon name="x" className="h-4 w-4" /></button>
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}
