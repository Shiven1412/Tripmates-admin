import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';

type ProfileRow = {
  id: string;
  full_name: string;
  email: string;
  role: string;
  created_at: string;
  identity_verified: boolean;
  account_status: 'ACTIVE' | 'SUSPENDED';
};

const pageSize = 25;

export default function Users() {
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const [rows, setRows] = useState<ProfileRow[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [workingId, setWorkingId] = useState('');

  useEffect(() => {
    let active = true;
    const load = async () => {
      if (!supabase) return;
      setLoading(true);
      const escaped = search.trim().replace(/[\\%_]/g, '\\$&');
      let query = supabase.from('profiles')
        .select('id, full_name, email, role, created_at, identity_verified, account_status', { count: 'exact' })
        .order('created_at', { ascending: false })
        .range(page * pageSize, (page + 1) * pageSize - 1);
      if (escaped) {
        if (/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(search.trim())) {
          query = query.eq('id', search.trim());
        } else if (search.includes('@')) {
          query = query.ilike('email', `%${escaped}%`);
        } else {
          query = query.ilike('full_name', `%${escaped}%`);
        }
      }
      const { data, count, error } = await query;
      if (!active) return;
      if (error) {
        setRows([]);
        setTotal(0);
        setErrorMessage(error.message);
      } else {
        setRows((data ?? []) as ProfileRow[]);
        setTotal(count ?? 0);
        setErrorMessage('');
      }
      setLoading(false);
    };
    void load();
    return () => { active = false; };
  }, [page, search, refreshKey]);

  const setAccountStatus = async (profile: ProfileRow, status: 'ACTIVE' | 'SUSPENDED') => {
    if (!supabase) return;
    const reason = reasons[profile.id]?.trim() ?? '';
    if (reason.length < 3) {
      setErrorMessage('A reason of at least three characters is required for account status changes.');
      return;
    }
    setWorkingId(profile.id);
    setErrorMessage('');
    const { error } = await supabase.rpc('admin_set_account_status', {
      p_user_id: profile.id,
      p_status: status,
      p_reason: reason,
    });
    if (error) {
      setErrorMessage(`Account status update failed: ${error.message}`);
    } else {
      setReasons((current) => ({ ...current, [profile.id]: '' }));
      setRefreshKey((value) => value + 1);
    }
    setWorkingId('');
  };

  return (
    <section>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">User directory</h1>
          <p className="mt-1 text-sm text-slate-600">Profile lookup and reason-required account suspension through an audited database action. Role assignment remains unavailable.</p>
        </div>
        <div className="flex items-end gap-2">
          <label className="text-sm font-medium text-slate-700">
            Search name, email, or ID
            <input value={search} onChange={(event) => { setSearch(event.target.value); setPage(0); }} className="mt-1 block w-72 max-w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm" />
          </label>
          <button type="button" disabled={loading} onClick={() => setRefreshKey((value) => value + 1)} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-700 disabled:opacity-50">Refresh</button>
        </div>
      </div>
      {errorMessage && <p role="alert" className="mt-5 rounded-lg bg-rose-50 p-3 text-sm text-rose-700">Could not load profiles: {errorMessage}</p>}
      <div className="mt-5 overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[980px] text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
              <tr><th className="px-4 py-3">Name / email</th><th className="px-4 py-3">Profile ID</th><th className="px-4 py-3">Role</th><th className="px-4 py-3">Account status</th><th className="px-4 py-3">Identity status</th><th className="px-4 py-3">Joined</th><th className="px-4 py-3">Action</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((profile) => (
                <tr key={profile.id}>
                  <td className="px-4 py-3"><p className="font-semibold text-slate-900">{profile.full_name || 'Unnamed profile'}</p><p className="mt-0.5 text-xs text-slate-500">{profile.email}</p></td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-600">{profile.id}</td>
                  <td className="px-4 py-3">{profile.role}</td>
                  <td className="px-4 py-3">{profile.account_status}</td>
                  <td className="px-4 py-3">{profile.identity_verified ? 'Verified' : 'Not verified'}</td>
                  <td className="px-4 py-3 text-slate-600">{new Date(profile.created_at).toLocaleDateString()}</td>
                  <td className="px-4 py-3">
                    <label className="sr-only" htmlFor={`account-reason-${profile.id}`}>Reason for account status change</label>
                    <input id={`account-reason-${profile.id}`} value={reasons[profile.id] ?? ''} maxLength={1000} onChange={(event) => setReasons((current) => ({ ...current, [profile.id]: event.target.value }))} placeholder="Required reason" className="mb-2 w-40 rounded border border-slate-300 px-2 py-1.5 text-xs" />
                    <button type="button" disabled={Boolean(workingId)} onClick={() => void setAccountStatus(profile, profile.account_status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE')} className={`block rounded px-2.5 py-1.5 text-xs font-semibold disabled:opacity-50 ${profile.account_status === 'ACTIVE' ? 'border border-rose-300 text-rose-700' : 'bg-emerald-700 text-white'}`}>
                      {workingId === profile.id ? 'Saving…' : profile.account_status === 'ACTIVE' ? 'Suspend account' : 'Reinstate account'}
                    </button>
                  </td>
                </tr>
              ))}
              {!loading && rows.length === 0 && <tr><td colSpan={7} className="px-4 py-10 text-center text-slate-500">No matching profiles.</td></tr>}
              {loading && <tr><td colSpan={7} className="px-4 py-10 text-center text-slate-500">Loading profiles…</td></tr>}
            </tbody>
          </table>
        </div>
        <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3 text-xs text-slate-600">
          <span>{total.toLocaleString()} matching profiles</span>
          <div className="flex gap-2">
            <button type="button" disabled={page === 0 || loading} onClick={() => setPage((value) => value - 1)} className="rounded border border-slate-300 px-3 py-1.5 disabled:opacity-40">Previous</button>
            <button type="button" disabled={(page + 1) * pageSize >= total || loading} onClick={() => setPage((value) => value + 1)} className="rounded border border-slate-300 px-3 py-1.5 disabled:opacity-40">Next</button>
          </div>
        </div>
      </div>
    </section>
  );
}
