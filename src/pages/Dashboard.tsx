import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';

type Summary = {
  users: number;
  trips: number;
  identityReviews: number;
  organizerApplications: number;
  agencyApplications: number;
  supportCases: number;
  abuseReports: number;
  openDisputes: number;
};

export default function Dashboard() {
  const [summary, setSummary] = useState<Summary | null>(null);
  const [errorMessage, setErrorMessage] = useState('');
  const [loading, setLoading] = useState(true);

  const loadSummary = useCallback(async () => {
    if (!supabase) {
      setErrorMessage('Supabase is not configured.');
      setLoading(false);
      return;
    }
    setLoading(true);
    const [users, trips, identityReviews, organizerApplications, agencyApplications, supportCases, abuseReports, openDisputes] = await Promise.all([
      supabase.from('profiles').select('id', { count: 'exact', head: true }),
      supabase.from('trips').select('id', { count: 'exact', head: true }).in('status', ['OPEN', 'FULL']),
      supabase.from('identity_verifications').select('id', { count: 'exact', head: true }).eq('status', 'PENDING'),
      supabase.from('organizer_applications').select('id', { count: 'exact', head: true }).eq('status', 'PENDING'),
      supabase.from('agency_applications').select('id', { count: 'exact', head: true }).eq('status', 'PENDING'),
      supabase.from('support_cases').select('id', { count: 'exact', head: true }).in('status', ['OPEN', 'IN_PROGRESS', 'WAITING_FOR_CUSTOMER']),
      supabase.from('abuse_reports').select('id', { count: 'exact', head: true }).in('status', ['OPEN', 'INVESTIGATING']),
      supabase.from('platform_disputes').select('id', { count: 'exact', head: true }).in('status', ['OPEN', 'INVESTIGATING', 'WAITING_FOR_EVIDENCE']),
    ]);
    const failed = [users, trips, identityReviews, organizerApplications, agencyApplications, supportCases, abuseReports, openDisputes].find((result) => result.error);
    if (failed?.error) {
      setErrorMessage(failed.error.message);
      setSummary(null);
    } else {
      setErrorMessage('');
      setSummary({
        users: users.count ?? 0,
        trips: trips.count ?? 0,
        identityReviews: identityReviews.count ?? 0,
        organizerApplications: organizerApplications.count ?? 0,
        agencyApplications: agencyApplications.count ?? 0,
        supportCases: supportCases.count ?? 0,
        abuseReports: abuseReports.count ?? 0,
        openDisputes: openDisputes.count ?? 0,
      });
    }
    setLoading(false);
  }, []);

  useEffect(() => { void loadSummary(); }, [loadSummary]);

  return (
    <section>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Platform overview</h1>
          <p className="mt-1 text-sm text-slate-600">Counts are queried from the shared Supabase database.</p>
        </div>
        <button type="button" onClick={() => void loadSummary()} disabled={loading} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-700 disabled:opacity-50">
          {loading ? 'Refreshing…' : 'Refresh'}
        </button>
      </div>
      {errorMessage && <p role="alert" className="mt-5 rounded-lg bg-rose-50 p-3 text-sm text-rose-700">Could not load platform counts: {errorMessage}</p>}
      {loading && !summary ? <p className="mt-6 text-sm text-slate-500">Loading database counts…</p> : summary && (
        <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Metric label="Registered profiles" value={summary.users} />
          <Metric label="Open/full trips" value={summary.trips} />
          <Metric label="Pending identity reviews" value={summary.identityReviews} />
          <Metric label="Pending organizer applications" value={summary.organizerApplications} />
          <Metric label="Pending agency applications" value={summary.agencyApplications} />
          <Metric label="Active support cases" value={summary.supportCases} />
          <Metric label="Open abuse reports" value={summary.abuseReports} />
          <Metric label="Open disputes" value={summary.openDisputes} />
        </div>
      )}
      <div className="mt-6 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm leading-6 text-amber-900">
        Checkout remains disabled until a paid plan is explicitly priced and activated. Finance reflects verified provider records; risk signals are advisory and require human review.
      </div>
    </section>
  );
}

function Metric({ label, value }: { label: string; value: number }) {
  return (
    <article className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <p className="text-sm font-medium text-slate-500">{label}</p>
      <p className="mt-2 text-3xl font-bold tabular-nums text-slate-900">{value.toLocaleString()}</p>
    </article>
  );
}
