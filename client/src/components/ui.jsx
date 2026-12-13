import { useEffect } from 'react';
import { Icon } from './Icon';
import { fmtPKR, titleCase } from '../utils/format';

export const Skeleton = ({ className = 'h-4 w-full' }) => <div className={`skeleton ${className}`} />;
export const CardSkeleton = ({ rows = 3 }) => (
  <div className="panel space-y-3 p-5">{Array.from({ length: rows }).map((_, i) => <Skeleton key={i} className={`h-4 ${i === 0 ? 'w-1/3' : 'w-full'}`} />)}</div>
);
export const TableSkeleton = ({ rows = 5, cols = 5 }) => (
  <div className="divide-y divide-line">
    {Array.from({ length: rows }).map((_, r) => (
      <div key={r} className="flex gap-4 px-4 py-3.5">{Array.from({ length: cols }).map((__, c) => <Skeleton key={c} className="h-4 flex-1" />)}</div>
    ))}
  </div>
);

export function EmptyState({ icon = 'info', title, children, action }) {
  return (
    <div className="flex flex-col items-center px-6 py-12 text-center">
      <span className="mb-3 grid h-12 w-12 place-items-center rounded-full bg-pine-50 text-pine-600"><Icon name={icon} className="h-6 w-6" /></span>
      <p className="font-display text-base font-semibold">{title}</p>
      {children && <p className="mt-1 max-w-sm text-sm text-mute">{children}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorBanner({ message, onRetry }) {
  if (!message) return null;
  return (
    <div role="alert" className="flex items-start gap-3 rounded-lg border border-danger-600/30 bg-danger-50 px-4 py-3 text-sm text-danger-700">
      <Icon name="alert" className="mt-0.5 h-4 w-4 shrink-0" />
      <p className="flex-1">{message}</p>
      {onRetry && <button onClick={onRetry} className="font-semibold underline underline-offset-2">Retry</button>}
    </div>
  );
}

export function SuccessMark({ className = 'h-9 w-9' }) {
  return (
    <svg viewBox="0 0 40 40" className={className} fill="none" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle className="check-circle" cx="20" cy="20" r="16" stroke="#0F6B55" strokeWidth="3" pathLength="100" />
      <path className="check-tick" d="M12.500 20.500l5 5 10-11" stroke="#0F6B55" strokeWidth="3.500" pathLength="30" />
    </svg>
  );
}

export function Notice({ tone = 'info', children, title }) {
  const t = { info: 'bg-info-50 text-info-700 border-info-700/20', warn: 'bg-warn-50 text-warn-700 border-warn-700/20', success: 'bg-pine-50 text-pine-800 border-pine-600/20', error: 'bg-danger-50 text-danger-700 border-danger-600/30' }[tone];
  return (
    <div className={`flex items-start gap-3 rounded-lg border px-4 py-3 text-sm ${t} ${tone === 'error' ? 'anim-shake' : 'anim-modal'}`} role={tone === 'error' ? 'alert' : 'status'}>
      {tone === 'success' && <SuccessMark className="-my-0.5 h-8 w-8 shrink-0" />}
      {tone === 'error' && <Icon name="alert" className="mt-0.5 h-5 w-5 shrink-0" />}
      <div>{title && <p className="font-semibold">{title}</p>}<div>{children}</div></div>
    </div>
  );
}

const TONES = {
  green: 'bg-pine-50 text-pine-800 ring-pine-600/20', red: 'bg-danger-50 text-danger-700 ring-danger-600/20', amber: 'bg-warn-50 text-warn-700 ring-warn-700/20',
  blue: 'bg-info-50 text-info-700 ring-info-700/20', gray: 'bg-gray-100 text-gray-700 ring-gray-500/20', brass: 'bg-brass-50 text-brass-700 ring-brass-500/30',
};
export const Badge = ({ tone = 'gray', children }) => (
  <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${TONES[tone]}`}>{children}</span>
);
const STATUS_TONE = {
  ACTIVE: 'green', PAID: 'green', ACHIEVED: 'green', APPROVED: 'green', CALCULATED: 'blue', REVIEWED: 'blue', PENDING: 'amber', OPEN: 'amber', LATE: 'amber', DORMANT: 'amber',
  MISSED: 'red', REJECTED: 'red', FROZEN: 'red', CLOSED: 'gray', CONFIRMED: 'red', BLOCKED: 'red', EXPIRED: 'gray', CANCELLED: 'gray', SUSPENDED: 'amber',
  FALSE_POSITIVE: 'gray', HIGH: 'red', MEDIUM: 'amber', LOW: 'blue', ISLAMIC: 'brass', CONVENTIONAL: 'gray', CREDIT: 'brass', DEBIT: 'blue', PREPAID: 'gray',
  EXCELLENT: 'green', GOOD: 'green', FAIR: 'amber', POOR: 'red',
};
export const StatusBadge = ({ value }) => <Badge tone={STATUS_TONE[value] || 'gray'}>{titleCase(value)}</Badge>;

export function PageHeader({ title, subtitle, actions }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-bold text-ink sm:text-[1.7rem]">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-mute">{subtitle}</p>}
      </div>
      {actions && <div className="no-print flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function Field({ label, error, hint, children, htmlFor }) {
  return (
    <div>
      <label htmlFor={htmlFor} className="mb-1.5 block text-sm font-semibold text-ink">{label}</label>
      {children}
      {error ? <p className="mt-1 text-xs font-medium text-danger-600" role="alert">{error}</p> : hint ? <p className="mt-1 text-xs text-mute">{hint}</p> : null}
    </div>
  );
}
export const TextInput = ({ error, className = '', ...p }) => <input className={`input ${error ? 'input-error' : ''} ${className}`} aria-invalid={!!error} {...p} />;
export const Select = ({ error, children, ...p }) => <select className={`input ${error ? 'input-error' : ''}`} aria-invalid={!!error} {...p}>{children}</select>;

export function Spinner({ className = 'h-4 w-4' }) {
  return <svg className={`animate-spin ${className}`} viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity=".25" strokeWidth="3" /><path d="M21 12a9 9 0 00-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" /></svg>;
}
export const SubmitButton = ({ loading, children, className = 'btn-primary', ...p }) => (
  <button type="submit" disabled={loading || p.disabled} className={className} {...p}>{loading && <Spinner />}{children}</button>
);

export function Modal({ open, onClose, title, children, footer, wide }) {
  useEffect(() => {
    if (!open) return undefined;
    const h = (e) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', h);
    return () => document.removeEventListener('keydown', h);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="anim-backdrop fixed inset-0 z-50 grid place-items-center bg-pine-950/50 p-4 no-print" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-label={title} className={`panel anim-modal max-h-[90vh] w-full overflow-y-auto ${wide ? 'max-w-3xl' : 'max-w-md'}`}>
        <div className="flex items-center justify-between border-b border-line px-5 py-4">
          <h2 className="text-lg font-bold">{title}</h2>
          <button onClick={onClose} className="rounded p-1 text-mute hover:bg-paper" aria-label="Close"><Icon name="x" /></button>
        </div>
        <div className="px-5 py-4">{children}</div>
        {footer && <div className="flex justify-end gap-2 border-t border-line bg-paper/50 px-5 py-3">{footer}</div>}
      </div>
    </div>
  );
}

export function ConfirmDialog({ open, title, children, confirmLabel = 'Confirm', danger, loading, onConfirm, onCancel }) {
  return (
    <Modal open={open} onClose={onCancel} title={title}
      footer={<><button className="btn-secondary" onClick={onCancel} disabled={loading}>Cancel</button>
        <button className={danger ? 'btn-danger' : 'btn-primary'} onClick={onConfirm} disabled={loading}>{loading && <Spinner />}{confirmLabel}</button></>}>
      <div className="text-sm text-ink">{children}</div>
    </Modal>
  );
}

export function Pagination({ page, pages, total, onPage }) {
  if (!pages || pages <= 1) return total != null ? <p className="px-4 py-3 text-xs text-mute">{total} record{total === 1 ? '' : 's'}</p> : null;
  return (
    <div className="no-print flex items-center justify-between border-t border-line px-4 py-3 text-sm">
      <span className="text-mute">Page {page} of {pages}{total != null && ` · ${total} records`}</span>
      <div className="flex gap-1">
        <button className="btn-secondary px-2.5 py-1.5" disabled={page <= 1} onClick={() => onPage(page - 1)} aria-label="Previous page"><Icon name="left" className="h-4 w-4" /></button>
        <button className="btn-secondary px-2.5 py-1.5" disabled={page >= pages} onClick={() => onPage(page + 1)} aria-label="Next page"><Icon name="right" className="h-4 w-4" /></button>
      </div>
    </div>
  );
}

export function ProgressBar({ value, tone = 'pine' }) {
  const v = Math.max(0, Math.min(100, Number(value) || 0));
  return (
    <div className="h-2.5 w-full overflow-hidden rounded-full bg-pine-100" role="progressbar" aria-valuenow={v} aria-valuemin={0} aria-valuemax={100}>
      <div className={`bar-fill h-full rounded-full ${tone === 'brass' ? 'bg-brass-500' : 'bg-pine-600'}`} style={{ width: `${v}%` }} />
    </div>
  );
}

export const Money = ({ value, className = '' }) => <span className={`tabular-nums ${className}`}>{fmtPKR(value)}</span>;

export function Stat({ label, value, sub, tone }) {
  return (
    <div className="panel p-5">
      <p className="text-sm font-medium text-mute">{label}</p>
      <p className={`mt-1 font-display text-2xl font-bold ${tone === 'danger' ? 'text-danger-600' : ''}`}>{value}</p>
      {sub && <p className="mt-0.5 text-xs text-mute">{sub}</p>}
    </div>
  );
}

/** Semi-circular credit score gauge, 300-900 */
export function Gauge({ score, rating }) {
  const s = Math.max(300, Math.min(900, Number(score) || 300));
  const pct = (s - 300) / 600;
  const R = 70; const C = Math.PI * R;
  const color = s >= 750 ? '#0F6B55' : s >= 650 ? '#1C8566' : s >= 500 ? '#B58B2A' : '#B42318';
  return (
    <div className="relative mx-auto w-48">
      <svg viewBox="0 0 180 100" className="w-full" role="img" aria-label={`Credit score ${s} out of 900`}>
        <path d="M20 90 A70 70 0 0 1 160 90" fill="none" stroke="#D3E8E0" strokeWidth="14" strokeLinecap="round" />
        <path d="M20 90 A70 70 0 0 1 160 90" fill="none" stroke={color} strokeWidth="14" strokeLinecap="round" strokeDasharray={C} strokeDashoffset={C * (1 - pct)}
          style={{ '--len': C, '--off': C * (1 - pct), animation: 'gauge 1.2s cubic-bezier(.2,.8,.2,1) .2s both' }} />
      </svg>
      <div className="absolute inset-x-0 bottom-0 text-center">
        <p className="font-display text-3xl font-bold leading-none">{s}</p>
        {rating && <p className="mt-1 text-xs font-semibold" style={{ color }}>{titleCase(rating)}</p>}
      </div>
    </div>
  );
}

export const Card = ({ title, action, children, className = '', pad = true }) => (
  <section className={`panel ${className}`}>
    {(title || action) && <div className="flex items-center justify-between border-b border-line px-5 py-3.5"><h2 className="text-base font-bold">{title}</h2>{action}</div>}
    <div className={pad ? 'p-5' : ''}>{children}</div>
  </section>
);

export const Table = ({ children }) => <div className="overflow-x-auto"><table className="w-full min-w-[34rem]">{children}</table></div>;
