import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router';
import { supabase } from '../lib/supabase';

type Application = {
  id: string;
  user_id: string;
  applicant_name: string;
  contact_email: string;
  organization_name: string;
  experience: string;
  website: string | null;
  submitted_at: string;
};

export default function Organizers() {
  const [items, setItems] = useState<Application[]>([]);
  const [page, setPage] = useState(0);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [reviewingId, setReviewingId] = useState('');

  const loadQueue = useCallback(async () => {
    if (!supabase) return;
    setLoading(true);
    const { data, count, error } = await supabase
      .from('organizer_applications')
      .select('id, user_id, applicant_name, contact_email, organization_name, experience, website, submitted_at', { count: 'exact' })
      .eq('status', 'PENDING')
      .order('submitted_at', { ascending: true })
      .range(page * 25, (page + 1) * 25 - 1);
    if (error) {
      setItems([]);
      setTotal(0);
      setErrorMessage(`Could not load organizer applications: ${error.message}`);
    } else {
      setItems((data ?? []) as Application[]);
      setTotal(count ?? 0);
      setErrorMessage('');
    }
    setLoading(false);
  }, [page]);

  useEffect(() => { void loadQueue(); }, [loadQueue]);

  const decide = async (item: Application, status: 'APPROVED' | 'REJECTED') => {
    if (!supabase) return;
    const note = notes[item.id]?.trim() ?? '';
    if (status === 'REJECTED' && note.length < 3) {
      setErrorMessage('A rejection reason of at least three characters is required.');
      return;
    }
    setReviewingId(item.id);
    setErrorMessage('');
    const { error } = await supabase.rpc('review_organizer_application', {
      p_application_id: item.id,
      p_status: status,
      p_note: note || null,
    });
    if (error) {
      setErrorMessage(`Review decision failed: ${error.message}`);
    } else {
      setNotes((current) => { const next = { ...current }; delete next[item.id]; return next; });
      if (items.length === 1 && page > 0) setPage((value) => value - 1);
      else await loadQueue();
    }
    setReviewingId('');
  };

  return (
    <section>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Organizer applications</h1>
          <p className="mt-1 text-sm text-slate-600">Approval grants the applicant the database-backed organizer role; each decision is audited.</p>
        </div>
        <button type="button" onClick={() => void loadQueue()} disabled={loading} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-700 disabled:opacity-50">Refresh queue</button>
      </div>
      {errorMessage && <p role="alert" className="mt-5 rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{errorMessage}</p>}
      {loading && <p className="mt-5 rounded-lg bg-white p-6 text-center text-sm text-slate-500">Loading applications…</p>}
      {!loading && !items.length && !errorMessage && <p className="mt-5 rounded-lg bg-white p-6 text-center text-sm text-slate-500">No organizer applications are waiting for review.</p>}
      <div className="mt-5 space-y-4">
        {items.map((item) => (
          <article key={item.id} className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="font-semibold text-slate-900">{item.organization_name}</h2>
                <Link to={`/organizers/${item.id}`} className="mt-1 inline-block text-xs font-semibold text-blue-700 underline">Open applicant details</Link>
                <p className="mt-1 text-sm text-slate-600">{item.applicant_name} · <a href={`mailto:${item.contact_email}`} className="text-blue-700 underline">{item.contact_email}</a></p>
                <p className="mt-1 text-xs text-slate-500">Submitted {new Date(item.submitted_at).toLocaleString()}</p>
              </div>
              {total > 25 && <div className="mt-4 flex items-center justify-between rounded-lg bg-white px-4 py-3 text-xs text-slate-600">
                <span>{total.toLocaleString()} pending applications</span>
                <div className="flex gap-2">
                  <button type="button" disabled={page === 0 || loading} onClick={() => setPage((value) => value - 1)} className="rounded border border-slate-300 px-3 py-1.5 disabled:opacity-40">Previous</button>
                  <button type="button" disabled={(page + 1) * 25 >= total || loading} onClick={() => setPage((value) => value + 1)} className="rounded border border-slate-300 px-3 py-1.5 disabled:opacity-40">Next</button>
                </div>
              </div>}
              <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-800">Pending</span>
            </div>
            <p className="mt-4 whitespace-pre-wrap text-sm leading-6 text-slate-700">{item.experience}</p>
            {item.website && <a href={item.website} target="_blank" rel="noreferrer" className="mt-3 inline-block text-sm text-blue-700 underline">{item.website}</a>}
            <label className="mt-4 block text-xs font-medium text-slate-700">
              Review note (required to reject)
              <input value={notes[item.id] ?? ''} maxLength={500} onChange={(event) => setNotes((current) => ({ ...current, [item.id]: event.target.value }))} className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </label>
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" disabled={Boolean(reviewingId)} onClick={() => void decide(item, 'REJECTED')} className="rounded-lg border border-rose-300 px-3 py-2 text-xs font-semibold text-rose-700 disabled:opacity-50">Reject</button>
              <button type="button" disabled={Boolean(reviewingId)} onClick={() => void decide(item, 'APPROVED')} className="rounded-lg bg-emerald-700 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">
                {reviewingId === item.id ? 'Saving…' : 'Approve organizer'}
              </button>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
