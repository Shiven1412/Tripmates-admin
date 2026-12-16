import { Outlet } from 'react-router';
import Header from './Header';
import Sidebar from './Sidebar';
import { NavLink } from 'react-router';

const mobileNavigation = [
  ['/dashboard', 'Overview'],
  ['/users', 'Users'],
  ['/trips', 'Trips'],
  ['/verification', 'Identity'],
  ['/organizers', 'Organizers'],
  ['/agencies', 'Agencies'],
  ['/finance', 'Finance'],
  ['/subscriptions', 'Subscriptions'],
  ['/support', 'Support'],
  ['/abuse', 'Reports'],
  ['/disputes', 'Disputes'],
  ['/fraud', 'Risk'],
  ['/audit', 'Audit'],
] as const;

export default function AdminLayout({ email, onSignOut }: { email: string; onSignOut: () => void }) {
  return (
    <div className="flex min-h-screen bg-slate-100 text-slate-900">
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <Header email={email} onSignOut={onSignOut} />
        <nav aria-label="Admin navigation" className="flex gap-1 overflow-x-auto border-b border-slate-200 bg-white px-3 py-2 md:hidden">
          {mobileNavigation.map(([to, label]) => (
            <NavLink key={to} to={to} className={({ isActive }) => `shrink-0 rounded px-3 py-2 text-xs font-semibold ${isActive ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'}`}>
              {label}
            </NavLink>
          ))}
        </nav>
        <main className="flex-1 overflow-y-auto p-4 sm:p-6">
          <Outlet />
        </main>
        <footer className="border-t border-slate-200 bg-white px-6 py-3 text-xs text-slate-500">
          Financial actions require provider confirmation. Risk indicators are advisory and never restrict accounts automatically.
        </footer>
      </div>
    </div>
  );
}
