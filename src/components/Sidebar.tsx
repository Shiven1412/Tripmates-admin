import { NavLink } from 'react-router';

const navigation = [
  { to: '/dashboard', label: 'Dashboard' },
  { to: '/users', label: 'Users' },
  { to: '/trips', label: 'Trips' },
  { to: '/verification', label: 'Identity review' },
  { to: '/organizers', label: 'Organizer applications' },
  { to: '/agencies', label: 'Travel agencies' },
  { to: '/finance', label: 'Finance' },
  { to: '/subscriptions', label: 'Subscriptions' },
  { to: '/support', label: 'Support cases' },
  { to: '/abuse', label: 'Abuse reports' },
  { to: '/disputes', label: 'Disputes' },
  { to: '/fraud', label: 'Fraud analytics' },
  { to: '/audit', label: 'Review and moderation audit' },
];

export default function Sidebar() {
  return (
    <aside className="hidden w-64 shrink-0 flex-col bg-slate-900 text-white md:flex">
      <div className="border-b border-slate-700 px-5 py-5">
        <p className="text-base font-bold">TripMates</p>
        <p className="mt-1 text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-400">Admin workspace</p>
      </div>
      <nav aria-label="Admin navigation" className="flex-1 space-y-1 px-3 py-4">
        {navigation.map(({ to, label }) => (
          <NavLink
            key={to}
            to={to}
            className={({ isActive }) => `block rounded-lg px-3 py-2.5 text-sm font-medium ${isActive ? 'bg-slate-700 text-white' : 'text-slate-300 hover:bg-slate-800 hover:text-white'}`}
          >
            {label}
          </NavLink>
        ))}
      </nav>
      <div className="border-t border-slate-700 px-4 py-4 text-xs leading-5 text-slate-400">
        This console uses the shared Supabase project. Database policies authorize every data operation.
      </div>
    </aside>
  );
}
