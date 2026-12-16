import { Suspense, lazy, useCallback, useEffect, useState, type ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router';
import AdminLayout from './components/AdminLayout';
import SignIn from './components/SignIn';
import { hasSupabaseConfig, supabase } from './lib/supabase';
import { hasAdministratorRole } from './lib/adminAuthorization';

const Audit = lazy(() => import('./pages/Audit'));
const Agencies = lazy(() => import('./pages/Agencies'));
const Dashboard = lazy(() => import('./pages/Dashboard'));
const Organizers = lazy(() => import('./pages/Organizers'));
const OrganizerDetail = lazy(() => import('./pages/OrganizerDetail'));
const Operations = lazy(() => import('./pages/Operations'));
const Trips = lazy(() => import('./pages/Trips'));
const Users = lazy(() => import('./pages/Users'));
const Verification = lazy(() => import('./pages/Verification'));

type AdminAccess =
  | { status: 'checking' }
  | { status: 'signed-out' }
  | { status: 'denied'; email: string }
  | { status: 'unavailable'; message: string }
  | { status: 'allowed'; email: string };

export default function App() {
  const [access, setAccess] = useState<AdminAccess>({ status: 'checking' });

  const verifyAdmin = useCallback(async () => {
    if (!supabase) return;
    setAccess({ status: 'checking' });
    try {
      const { data: authData, error: authError } = await supabase.auth.getUser();
      if (authError) {
        setAccess({ status: 'unavailable', message: 'Could not verify the current Supabase session. Check your connection and retry.' });
        return;
      }
      if (!authData.user) {
        setAccess({ status: 'signed-out' });
        return;
      }

      const { data: profile, error: profileError } = await supabase
        .from('profiles')
        .select('role')
        .eq('id', authData.user.id)
        .maybeSingle();

      if (profileError) {
        setAccess({ status: 'unavailable', message: 'Administrator permission could not be verified. Access is denied until the database check succeeds.' });
        return;
      }
      if (!hasAdministratorRole(profile?.role)) {
        setAccess({ status: 'denied', email: authData.user.email ?? '' });
        return;
      }

      setAccess({ status: 'allowed', email: authData.user.email ?? '' });
    } catch (error) {
      setAccess({
        status: 'unavailable',
        message: error instanceof Error ? `Administrator permission check failed: ${error.message}` : 'Administrator permission check failed unexpectedly.',
      });
    }
  }, []);

  useEffect(() => {
    if (!hasSupabaseConfig || !supabase) return;
    void verifyAdmin();
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT') {
        setAccess({ status: 'signed-out' });
      } else {
        window.setTimeout(() => { void verifyAdmin(); }, 0);
      }
    });
    return () => subscription.unsubscribe();
  }, [verifyAdmin]);

  const signOut = async () => {
    if (!supabase) return;
    try {
      const { error } = await supabase.auth.signOut();
      if (error) {
        setAccess({ status: 'unavailable', message: `Could not end the Supabase session: ${error.message}` });
        return;
      }
      setAccess({ status: 'signed-out' });
    } catch (error) {
      setAccess({
        status: 'unavailable',
        message: error instanceof Error ? `Could not end the Supabase session: ${error.message}` : 'Could not end the Supabase session.',
      });
    }
  };

  if (!hasSupabaseConfig || !supabase) {
    return (
      <Notice title="Admin sign-in is not configured">
        Set <code>VITE_SUPABASE_URL</code> and <code>VITE_SUPABASE_ANON_KEY</code> from the shared Supabase project. Never use a service-role key in this app.
      </Notice>
    );
  }

  if (access.status === 'checking') {
    return <Notice title="Checking administrator access">Verifying the Supabase session and database-backed admin role…</Notice>;
  }
  if (access.status === 'signed-out') return <SignIn onSignedIn={verifyAdmin} />;
  if (access.status === 'denied') {
    return (
      <Notice title="Administrator access denied">
        {access.email ? `The signed-in account (${access.email})` : 'This account'} is not authorized. Ask an authorized administrator to review access.
        <button type="button" onClick={() => void signOut()} className="mt-5 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white">Sign out</button>
      </Notice>
    );
  }
  if (access.status === 'unavailable') {
    return (
      <Notice title="Admin access is unavailable">
        <p>{access.message}</p>
        <button type="button" onClick={() => void verifyAdmin()} className="mt-5 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white">Retry authorization check</button>
      <button type="button" onClick={() => void signOut()} className="ml-2 mt-5 rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700">Sign out</button>
      </Notice>
    );
  }

  return (
    <BrowserRouter>
      <Suspense fallback={<Notice title="Loading admin module">Loading the selected administration workflow…</Notice>}>
        <Routes>
          <Route element={<AdminLayout email={access.email} onSignOut={() => void signOut()} />}>
            <Route index element={<Navigate to="/dashboard" replace />} />
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="/users" element={<Users />} />
            <Route path="/trips" element={<Trips />} />
            <Route path="/verification" element={<Verification />} />
            <Route path="/organizers" element={<Organizers />} />
            <Route path="/organizers/:applicationId" element={<OrganizerDetail />} />
            <Route path="/agencies" element={<Agencies />} />
            <Route path="/finance" element={<Operations kind="finance" />} />
            <Route path="/subscriptions" element={<Operations kind="subscriptions" />} />
            <Route path="/support" element={<Operations kind="support" />} />
            <Route path="/abuse" element={<Operations kind="abuse" />} />
            <Route path="/disputes" element={<Operations kind="disputes" />} />
            <Route path="/fraud" element={<Operations kind="risk" />} />
            <Route path="/audit" element={<Audit />} />
            <Route path="*" element={<Navigate to="/dashboard" replace />} />
          </Route>
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}

function Notice({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-100 p-6">
      <section className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-blue-700">TripMates Admin</p>
        <h1 className="mt-3 text-2xl font-bold text-slate-900">{title}</h1>
        <div className="mt-3 text-sm leading-6 text-slate-600">{children}</div>
      </section>
    </main>
  );
}
