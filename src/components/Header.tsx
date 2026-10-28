export default function Header({ email, onSignOut }: { email: string; onSignOut: () => void }) {
  return (
    <header className="flex min-h-16 items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 sm:px-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">TripMates</p>
        <p className="text-sm font-bold text-slate-900">Administrator console</p>
      </div>
      <div className="flex min-w-0 items-center gap-3">
        <span className="hidden max-w-64 truncate text-xs text-slate-600 sm:inline" title={email}>{email}</span>
        <button type="button" onClick={onSignOut} className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50">Sign out</button>
      </div>
    </header>
  );
}
