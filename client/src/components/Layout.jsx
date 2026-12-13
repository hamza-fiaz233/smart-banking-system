import { useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { Icon, Logo } from './Icon';
import NotificationBell from './NotificationBell';
import { useAuth } from '../context/AuthContext';
import { titleCase } from '../utils/format';

const NAV = {
  CUSTOMER: [
    ['/dashboard', 'Dashboard', 'home'], ['/accounts', 'Accounts & Statements', 'wallet'], ['/transfer', 'Transfer', 'swap'], ['/spending', 'Spending', 'chart'],
    ['/savings', 'Savings Goals', 'target'], ['/cards', 'Cards', 'card'], ['/beneficiaries', 'Beneficiaries', 'users'], ['/loans', 'Loans', 'loan'],
    ['/zakat', 'Zakat', 'moon'], ['/profile', 'My Profile', 'user'],
  ],
  TELLER: [
    ['/teller/customers', 'Customers', 'search'], ['/teller/register', 'Register Customer', 'plus'], ['/teller/open-account', 'Open Account', 'wallet'], ['/teller/cash', 'Cash Counter', 'cash'],
  ],
  ADMIN: [
    ['/admin', 'Dashboard', 'home'], ['/admin/fraud', 'Fraud Alerts', 'shield'], ['/admin/loans', 'Loan Portfolio', 'loan'], ['/admin/audit', 'Audit Log', 'list'],
    ['/admin/zakat', 'Zakat Run', 'moon'], ['/admin/ratings', 'Credit Ratings', 'star'], ['/admin/users', 'Users', 'key'],
  ],
};
const STAFF_EXTRA = [['/teller/customers', 'Customers', 'search'], ['/teller/register', 'Register Customer', 'plus'], ['/teller/open-account', 'Open Account', 'wallet'], ['/teller/cash', 'Cash Counter', 'cash']];

function NavItem({ to, label, icon, end, onClick }) {
  return (
    <NavLink to={to} end={end} onClick={onClick}
      className={({ isActive }) => `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${isActive ? 'bg-white/12 text-white ring-1 ring-brass-400/40' : 'text-pine-100/80 hover:bg-white/8 hover:text-white'}`}>
      <Icon name={icon} className="h-[18px] w-[18px]" />{label}
    </NavLink>
  );
}

export default function Layout() {
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const loc = useLocation();
  const groups = user.role === 'ADMIN'
    ? [['Administration', NAV.ADMIN], ['Counter', STAFF_EXTRA]] : [[null, NAV[user.role]]];
  const name = user.profile?.fullName || user.username;

  const sidebar = (
    <div className="khatam flex h-full flex-col text-white">
      <div className="px-5 pb-4 pt-6"><Logo light /></div>
      <nav className="flex-1 space-y-5 overflow-y-auto px-3 pb-4" aria-label="Main">
        {groups.map(([label, items]) => (
          <div key={label || 'main'} className="space-y-1">
            {label && <p className="px-3 pb-1 text-xs font-semibold text-brass-400">{label}</p>}
            {items.map(([to, l, ic]) => <NavItem key={to} to={to} label={l} icon={ic} end={to === '/admin' || to === '/dashboard'} onClick={() => setOpen(false)} />)}
          </div>
        ))}
      </nav>
      <div className="border-t border-white/10 bg-pine-950/60 p-4">
        <p className="truncate text-sm font-semibold">{name}</p>
        <p className="mb-3 text-xs text-pine-200/80">{titleCase(user.role)} · @{user.username}</p>
        <button onClick={() => logout()} className="flex w-full items-center justify-center gap-2 rounded-lg border border-white/20 px-3 py-2 text-sm font-medium hover:bg-white/10">
          <Icon name="logout" className="h-4 w-4" /> Sign out
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[17rem_1fr]">
      <aside className="sticky top-0 hidden h-screen lg:block">{sidebar}</aside>
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden no-print">
          <div className="absolute inset-0 bg-pine-950/60" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-72 shadow-xl">{sidebar}</aside>
        </div>
      )}
      <div className="min-w-0">
        <header className="sticky top-0 z-30 flex items-center gap-3 border-b border-line bg-paper/90 px-4 py-2.5 backdrop-blur sm:px-6 lg:px-8">
          <button onClick={() => setOpen(true)} className="rounded-lg p-2 hover:bg-white lg:hidden" aria-label="Open menu"><Icon name="menu" /></button>
          <span className="lg:hidden"><Logo size="text-lg" /></span>
          <div className="flex-1" />
          <NotificationBell />
        </header>
        <main key={loc.pathname} className="anim-page mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8"><Outlet /></main>
      </div>
    </div>
  );
}
