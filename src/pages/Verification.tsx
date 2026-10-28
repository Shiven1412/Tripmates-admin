import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';

type ReviewItem = {
  id: string;
  user_id: string;
  legal_name: string;
  aadhaar_last4: string;
  aadhaar_image_path: string;
  selfie_image_path: string;
  submitted_at: string;
  aadhaarUrl: string;
  selfieUrl: string;
};

export default function Verification() {
  const [items, setItems] = useState<ReviewItem[]>([]);
  const [page, setPage] = useState(0);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [reviewingId, setReviewingId] = useState('');

  const loadQueue = useCallback(async () => {
    const client = supabase;
    if (!client) return;
    setLoading(true);
    setErrorMessage('');
    const { data, count, error } = await client
      .from('identity_verifications')
      .select('id, user_id, legal_name, aadhaar_last4, aadhaar_image_path, selfie_image_path, submitted_at', { count: 'exact' })
      .eq('status', 'PENDING')
      .order('submitted_at', { ascending: true })
      .range(page * 25, (page + 1) * 25 - 1);
    if (error) {
      setItems([]);
      setTotal(0);
      setErrorMessage(`Could not load identity reviews: ${error.message}`);
      setLoading(false);
      return;
    }

    try {
      const signedItems = await Promise.all((data ?? []).map(async (item) => {
        const [aadhaar, selfie] = await Promise.all([
          client.storage.from('identity-verification').createSignedUrl(item.aadhaar_image_path, 120),
          client.storage.from('identity-verification').createSignedUrl(item.selfie_image_path, 120),
        ]);
        if (aadhaar.error) throw new Error(`Could not authorize a private document preview: ${aadhaar.error.message}`);
        if (selfie.error) throw new Error(`Could not authorize a private selfie preview: ${selfie.error.message}`);
        if (!aadhaar.data?.signedUrl || !selfie.data?.signedUrl) throw new Error('Supabase did not return a private document preview URL.');
        return { ...item, aadhaarUrl: aadhaar.data.signedUrl, selfieUrl: selfie.data.signedUrl } as ReviewItem;
      }));
      setItems(signedItems);
      setTotal(count ?? 0);
    } catch (error) {
      setItems([]);
      setErrorMessage(error instanceof Error ? error.message : 'Could not load secure identity document previews.');
    } finally {
      setLoading(false);
    }
  }, [page]);

  useEffect(() => { void loadQueue(); }, [loadQueue]);

  const decide = async (item: ReviewItem, status: 'APPROVED' | 'REJECTED') => {
    if (!supabase) return;
    const note = notes[item.id]?.trim() ?? '';
    if (status === 'REJECTED' && note.length < 3) {
      setErrorMessage('A rejection reason of at least three characters is required.');
      return;
    }
    setReviewingId(item.id);
    setErrorMessage('');
    const { error } = await supabase.rpc('review_identity_verification', {
      p_submission_id: item.id,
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
          <h1 className="text-2xl font-bold">Identity verification</h1>
          <p className="mt-1 text-sm text-slate-600">Private document previews expire after two minutes. Review only the minimum evidence required.</p>
        </div>
        <button type="button" onClick={() => void loadQueue()} disabled={loading} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-700 disabled:opacity-50">Refresh queue</button>
      </div>
      {errorMessage && <p role="alert" className="mt-5 rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{errorMessage}</p>}
      {loading && <p className="mt-5 rounded-lg bg-white p-6 text-center text-sm text-slate-500">Loading authorized submissions…</p>}
      {!loading && !items.length && !errorMessage && <p className="mt-5 rounded-lg bg-white p-6 text-center text-sm text-slate-500">No identity submissions are waiting for review.</p>}
      <div className="mt-5 space-y-4">
        {items.map((item) => (
          <article key={item.id} className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="font-semibold text-slate-900">{item.legal_name}</h2>
                <p className="mt-1 text-xs text-slate-500">Document ending {item.aadhaar_last4} · Submitted {new Date(item.submitted_at).toLocaleString()}</p>
              </div>
              {total > 25 && <div className="mt-4 flex items-center justify-between rounded-lg bg-white px-4 py-3 text-xs text-slate-600">
                <span>{total.toLocaleString()} pending submissions</span>
                <div className="flex gap-2">
                  <button type="button" disabled={page === 0 || loading} onClick={() => setPage((value) => value - 1)} className="rounded border border-slate-300 px-3 py-1.5 disabled:opacity-40">Previous</button>
                  <button type="button" disabled={(page + 1) * 25 >= total || loading} onClick={() => setPage((value) => value + 1)} className="rounded border border-slate-300 px-3 py-1.5 disabled:opacity-40">Next</button>
                </div>
              </div>}
              <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-800">Pending</span>
            </div>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <a href={item.aadhaarUrl} target="_blank" rel="noreferrer" className="rounded-lg border border-slate-200 p-2 text-xs font-medium text-blue-700 underline">
                {item.aadhaar_image_path.toLowerCase().endsWith('.pdf')
                  ? <span className="flex h-40 items-center justify-center">Open private identity document</span>
                  : <img src={item.aadhaarUrl} alt="Private identity document preview" className="h-40 w-full object-contain" />}
                Identity document · private link
              </a>
              <a href={item.selfieUrl} target="_blank" rel="noreferrer" className="rounded-lg border border-slate-200 p-2 text-xs font-medium text-blue-700 underline">
                <img src={item.selfieUrl} alt="Private verification selfie preview" className="h-40 w-full object-contain" />
                Verification selfie · private link
              </a>
            </div>
            <label className="mt-4 block text-xs font-medium text-slate-700">
              Review note (required to reject)
              <input value={notes[item.id] ?? ''} maxLength={500} onChange={(event) => setNotes((current) => ({ ...current, [item.id]: event.target.value }))} className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </label>
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" disabled={Boolean(reviewingId)} onClick={() => void decide(item, 'REJECTED')} className="rounded-lg border border-rose-300 px-3 py-2 text-xs font-semibold text-rose-700 disabled:opacity-50">Reject</button>
              <button type="button" disabled={Boolean(reviewingId)} onClick={() => void decide(item, 'APPROVED')} className="rounded-lg bg-emerald-700 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">
                {reviewingId === item.id ? 'Saving…' : 'Approve verification'}
              </button>
            </div>
          </article>
        ))}
      </div>
      <p className="mt-5 text-xs leading-5 text-slate-500">A database trigger prevents an administrator from approving their own identity submission. Document access still depends on the staged Storage policy migration.</p>
    </section>
  );
}
