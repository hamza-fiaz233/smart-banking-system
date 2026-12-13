import useFetch from '../../hooks/useFetch';
import { Card, CardSkeleton, EmptyState, ErrorBanner, Money, PageHeader, StatusBadge } from '../../components/ui';
import { fmtDate } from '../../utils/format';

const FACE = { DEBIT: 'from-pine-700 to-pine-900', CREDIT: 'from-[#6B4E1A] to-[#2D2209]', PREPAID: 'from-slate-600 to-slate-800' };

export default function Cards() {
  const { data, loading, error, reload } = useFetch('/my/cards');
  const items = data?.items || [];
  return (
    <>
      <PageHeader title="Cards" subtitle="Only the last four digits are ever sent to your device." />
      <ErrorBanner message={error} onRetry={reload} />
      {loading ? <CardSkeleton rows={4} /> : !items.length ? <Card><EmptyState icon="card" title="No cards yet">Ask your branch to issue a debit or credit card.</EmptyState></Card> : (
        <div className="stagger grid gap-5 md:grid-cols-2">
          {items.map((c) => (
            <div key={c.card_id} className="hover-lift rounded-2xl">
              <div className={`khatam relative overflow-hidden rounded-2xl bg-gradient-to-br ${FACE[c.card_type]} p-5 text-white shadow-panel ${c.status !== 'ACTIVE' ? 'opacity-70 grayscale' : ''}`} style={{ backgroundColor: 'transparent' }}>
                <div className="flex items-start justify-between"><span className="text-sm font-semibold tracking-wide">SmartBank {c.card_type.charAt(0) + c.card_type.slice(1).toLowerCase()}</span><StatusBadge value={c.status} /></div>
                <p className="mt-8 font-display text-xl tracking-[0.18em]">{c.card_no_masked}</p>
                <div className="mt-4 flex justify-between text-xs text-pine-100/85"><span>Expires {fmtDate(c.expiry_date)}</span><span>Linked …{c.account_no.slice(-6)}</span></div>
              </div>
              <p className="mt-2 px-1 text-sm text-mute">Daily limit <Money value={c.daily_limit} className="font-semibold text-ink" /> · issued {fmtDate(c.issued_on)}</p>
            </div>))}
        </div>)}
    </>
  );
}
