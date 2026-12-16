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

type OrganizerAccount = {
  id: string;
  user_id: string;
  organization_name: string;
  status: 'APPROVED' | 'SUSPENDED';
  reviewer_note: string | null;
};

export default function Organizers() {
  const [items, setItems] = useState<Application[]>([]);
  const [managedOrganizers, setManagedOrganizers] = useState<OrganizerAccount[]>([]);
  const [page, setPage] = useState(0);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [reviewingId, setReviewingId] = useState('');
  const [managementReasons, setManagementReasons] = useState<Record<string, string>>({});

  const loadQueue = useCallback(async () => {
    if (!supabase) return;
    setLoading(true);
    const [queueResult, managedResult] = await Promise.all([
      supabase.from('organizer_applications')
        .select('id, user_id, applicant_name, contact_email, organization_name, experience, website, submitted_at', { count: 'exact' })
        .eq('status', 'PENDING')
        .order('submitted_at', { ascending: true })
        .range(page * 25, (page + 1) * 25 - 1),
      supabase.from('organizer_applications')
        .select('id, user_id, organization_name, status, reviewer_note')
        .in('status', ['APPROVED', 'SUSPENDED'])
        .order('reviewed_at', { ascending: false })
        .limit(100),
    ]);
    if (queueResult.error || managedResult.error) {
      setItems([]);
      setManagedOrganizers([]);
      setTotal(0);
      setErrorMessage(`Could not load organizer applications: ${queueResult.error?.message ?? managedResult.error?.message}`);
    } else {
      setItems((queueResult.data ?? []) as Application[]);
      setManagedOrganizers((managedResult.data ?? []) as OrganizerAccount[]);
      setTotal(queueResult.count ?? 0);
      setErrorMessage('');
    }
    setLoading(false);
  }, [page]);

  useEffect(() => { void loadQueue(); }, [loadQueue]);

  const decide = async (item: Application, status: 'APPROVED' | 'REJECTED' | 'NEEDS_INFORMATION') => {
    if (!supabase) return;
    const note = notes[item.id]?.trim() ?? '';
    if (status !== 'APPROVED' && note.length < 3) {
      setErrorMessage('A reason of at least three characters is required for this decision.');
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

  const setOrganizerStatus = async (item: OrganizerAccount, action: 'SUSPEND' | 'REINSTATE') => {
    if (!supabase) return;
    const reason = managementReasons[item.id]?.trim() ?? '';
    if (reason.length < 3) {
      setErrorMessage('A reason of at least three characters is required to suspend or reinstate an organizer.');
      return;
    }
    setReviewingId(item.id);
    setErrorMessage('');
    const { error } = await supabase.rpc('admin_set_organizer_status', {
      p_application_id: item.id,
      p_action: action,
      p_reason: reason,
    });
    if (error) {
      setErrorMessage(`Organizer status update failed: ${error.message}`);
    } else {
      setManagementReasons((current) => ({ ...current, [item.id]: '' }));
      await loadQueue();
    }
    setReviewingId('');
  };

  return (
    <section>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Organizer applications</h1>
          <p className="mt-1 text-sm text-slate-600">Application decisions, suspension, and reinstatement are enforced and audited by database functions.</p>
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
              Review note (required to reject or request information)
              <input value={notes[item.id] ?? ''} maxLength={500} onChange={(event) => setNotes((current) => ({ ...current, [item.id]: event.target.value }))} className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </label>
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" disabled={Boolean(reviewingId)} onClick={() => void decide(item, 'REJECTED')} className="rounded-lg border border-rose-300 px-3 py-2 text-xs font-semibold text-rose-700 disabled:opacity-50">Reject</button>
              <button type="button" disabled={Boolean(reviewingId)} onClick={() => void decide(item, 'NEEDS_INFORMATION')} className="rounded-lg border border-sky-300 px-3 py-2 text-xs font-semibold text-sky-700 disabled:opacity-50">Request information</button>
              <button type="button" disabled={Boolean(reviewingId)} onClick={() => void decide(item, 'APPROVED')} className="rounded-lg bg-emerald-700 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">
                {reviewingId === item.id ? 'Saving…' : 'Approve organizer'}
              </button>
            </div>
          </article>
        ))}
      </div>
      <section className="mt-10">
        <h2 className="text-lg font-bold">Approved and suspended organizers</h2>
        {!loading && !managedOrganizers.length && <p className="mt-4 rounded-lg bg-white p-6 text-center text-sm text-slate-500">No approved organizers.</p>}
        <div className="mt-4 space-y-3">
          {managedOrganizers.map((item) => (
            <article key={item.id} className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div><h3 className="font-semibold">{item.organization_name}</h3><p className="text-xs text-slate-500">User {item.user_id}</p></div>
                <span className={`rounded-full px-3 py-1 text-xs font-semibold ${item.status === 'APPROVED' ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'}`}>{item.status}</span>
              </div>
              {item.reviewer_note && <p className="mt-2 text-sm text-slate-600">Last review note: {item.reviewer_note}</p>}
              <label className="mt-3 block text-xs font-medium text-slate-700">
                Reason (required)
                <input value={managementReasons[item.id] ?? ''} maxLength={1000} onChange={(event) => setManagementReasons((current) => ({ ...current, [item.id]: event.target.value }))} className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              </label>
              <div className="mt-3 flex justify-end">
                <button type="button" disabled={Boolean(reviewingId)} onClick={() => void setOrganizerStatus(item, item.status === 'APPROVED' ? 'SUSPEND' : 'REINSTATE')} className={`rounded-lg px-3 py-2 text-xs font-semibold disabled:opacity-50 ${item.status === 'APPROVED' ? 'border border-rose-300 text-rose-700' : 'bg-emerald-700 text-white'}`}>
                  {reviewingId === item.id ? 'Saving…' : item.status === 'APPROVED' ? 'Suspend organizer' : 'Reinstate organizer'}
                </button>
              </div>
            </article>
          ))}
        </div>
      </section>
    </section>
  );
}
