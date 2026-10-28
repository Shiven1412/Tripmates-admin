import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';

type TripRow = {
  id: string;
  title: string;
  destination: string;
  description: string | null;
  category: string;
  status: string;
  visibility: string;
  created_by: string;
  created_at: string;
  start_date: string | null;
  end_date: string | null;
  organizer_name: string;
};

const pageSize = 25;

export default function Trips() {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [page, setPage] = useState(0);
  const [rows, setRows] = useState<TripRow[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');
  const [reasonByTrip, setReasonByTrip] = useState<Record<string, string>>({});
  const [moderatingId, setModeratingId] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);

  const loadTrips = async (active: () => boolean = () => true) => {
    if (!supabase) return;
    setLoading(true);
    const text = search.trim().replace(/[\\%_]/g, '\\$&');
    let query = supabase.from('trips')
      .select('id, title, destination, description, category, status, visibility, created_by, created_at, start_date, end_date', { count: 'exact' })
      .order('created_at', { ascending: false })
      .range(page * pageSize, (page + 1) * pageSize - 1);
    if (statusFilter !== 'all') query = query.eq('status', statusFilter);
    if (text) {
      if (/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(search.trim())) {
        query = query.eq('id', search.trim());
      } else {
        query = query.ilike('title', `%${text}%`);
      }
    }
    const { data, count, error } = await query;
    if (!active()) return;
    if (error) {
      setRows([]);
      setTotal(0);
      setErrorMessage(error.message);
    } else {
      const trips = data ?? [];
      const creatorIds = [...new Set(trips.map((trip) => trip.created_by))];
      const { data: creators, error: creatorsError } = creatorIds.length
        ? await supabase.from('profiles').select('id, full_name').in('id', creatorIds)
        : { data: [], error: null };
      if (creatorsError) {
        setRows([]);
        setTotal(0);
        setErrorMessage(`Could not load trip organizer details: ${creatorsError.message}`);
        setLoading(false);
        return;
      }
      if (!active()) return;
      const names = new Map((creators ?? []).map((creator) => [creator.id, creator.full_name]));
      setRows(trips.map((trip) => ({ ...trip, organizer_name: names.get(trip.created_by) ?? 'Unknown organizer' })) as TripRow[]);
      setTotal(count ?? 0);
      setErrorMessage('');
    }
    setLoading(false);
  };

  useEffect(() => {
    let active = true;
    void loadTrips(() => active);
    return () => { active = false; };
  }, [page, search, statusFilter, refreshKey]);

  const archiveTrip = async (trip: TripRow) => {
    if (!supabase) return;
    const reason = reasonByTrip[trip.id]?.trim() ?? '';
    if (reason.length < 3) {
      setErrorMessage('Provide a moderation reason of at least three characters.');
      return;
    }
    setModeratingId(trip.id);
    setErrorMessage('');
    const { error } = await supabase.rpc('moderate_trip', {
      p_trip_id: trip.id,
      p_action: 'ARCHIVE',
      p_reason: reason,
    });
    if (error) {
      setErrorMessage(`Trip moderation failed: ${error.message}`);
    } else {
      setReasonByTrip((current) => { const next = { ...current }; delete next[trip.id]; return next; });
      await loadTrips();
    }
    setModeratingId('');
  };

  return (
    <section>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Trip moderation</h1>
          <p className="mt-1 text-sm text-slate-600">Inspect real trip records. Archiving requires a reason and is recorded in the database audit log.</p>
        </div>
        <div className="flex flex-wrap gap-3">
          <label className="text-sm font-medium text-slate-700">
            Search title or trip ID
            <input value={search} onChange={(event) => { setSearch(event.target.value); setPage(0); }} className="mt-1 block w-64 max-w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm" />
          </label>
          <button type="button" disabled={loading} onClick={() => setRefreshKey((value) => value + 1)} className="self-end rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-700 disabled:opacity-50">Refresh</button>
          <label className="text-sm font-medium text-slate-700">
            Status
            <select value={statusFilter} onChange={(event) => { setStatusFilter(event.target.value); setPage(0); }} className="mt-1 block rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm">
              <option value="all">All statuses</option>
              <option value="OPEN">Open</option>
              <option value="FULL">Full</option>
              <option value="DRAFT">Draft</option>
              <option value="ARCHIVED">Archived</option>
            </select>
          </label>
        </div>
      </div>
      {errorMessage && <p role="alert" className="mt-5 rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{errorMessage}</p>}
      <div className="mt-5 overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[800px] text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
              <tr><th className="px-4 py-3">Trip</th><th className="px-4 py-3">Organizer ID</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Dates</th><th className="px-4 py-3">Moderation</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((trip) => (
                <tr key={trip.id} className="align-top">
                  <td className="px-4 py-4">
                    <p className="font-semibold text-slate-900">{trip.title}</p>
                    <p className="mt-1 text-xs text-slate-500">{trip.destination} · {trip.category} · {trip.visibility}</p>
                    {trip.description && <p className="mt-2 max-w-md text-xs leading-5 text-slate-600">{trip.description}</p>}
                    <p className="mt-1 font-mono text-[10px] text-slate-400">{trip.id}</p>
                  </td>
                  <td className="px-4 py-4"><p className="text-slate-800">{trip.organizer_name}</p><p className="mt-1 font-mono text-[10px] text-slate-500">{trip.created_by}</p></td>
                  <td className="px-4 py-4">{trip.status}</td>
                  <td className="px-4 py-4 text-slate-600">{trip.start_date ?? '—'}{trip.end_date ? ` – ${trip.end_date}` : ''}</td>
                  <td className="px-4 py-4">
                    {trip.status === 'ARCHIVED' ? <span className="text-xs text-slate-500">Archived</span> : (
                      <div className="flex min-w-52 flex-col gap-2">
                        <textarea
                          aria-label={`Moderation reason for ${trip.title}`}
                          value={reasonByTrip[trip.id] ?? ''}
                          onChange={(event) => setReasonByTrip((current) => ({ ...current, [trip.id]: event.target.value }))}
                          maxLength={500}
                          rows={2}
                          placeholder="Reason required"
                          className="rounded border border-slate-300 px-2 py-1.5 text-xs"
                        />
                        <button type="button" disabled={Boolean(moderatingId)} onClick={() => void archiveTrip(trip)} className="self-start rounded bg-rose-700 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50">
                          {moderatingId === trip.id ? 'Archiving…' : 'Archive trip'}
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
              {!loading && rows.length === 0 && <tr><td colSpan={5} className="px-4 py-10 text-center text-slate-500">No matching trips.</td></tr>}
              {loading && <tr><td colSpan={5} className="px-4 py-10 text-center text-slate-500">Loading trips…</td></tr>}
            </tbody>
          </table>
        </div>
        <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3 text-xs text-slate-600">
          <span>{total.toLocaleString()} trips</span>
          <div className="flex gap-2">
            <button type="button" disabled={page === 0 || loading} onClick={() => setPage((value) => value - 1)} className="rounded border border-slate-300 px-3 py-1.5 disabled:opacity-40">Previous</button>
            <button type="button" disabled={(page + 1) * pageSize >= total || loading} onClick={() => setPage((value) => value + 1)} className="rounded border border-slate-300 px-3 py-1.5 disabled:opacity-40">Next</button>
          </div>
        </div>
      </div>
    </section>
  );
}
