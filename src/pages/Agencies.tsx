import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';

type AgencyApplication = {
  id: string;
  agency_id: string;
  submitted_by: string;
  submitted_at: string;
  agency: AgencyProfile;
  documents: AgencyDocument[];
};

type AgencyProfile = {
  id: string;
  owner_user_id: string;
  legal_business_name: string;
  display_name: string;
  gstin: string;
  pan_or_business_id: string | null;
  business_registration_id: string | null;
  registered_address: string;
  representative_name: string;
  business_email: string;
  business_phone: string;
  website: string | null;
  social_links: string[];
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'SUSPENDED';
  reviewer_note: string | null;
  submitted_at: string;
};

type AgencyDocument = {
  id: string;
  application_id: string;
  document_type: string;
  original_file_name: string;
  storage_path: string;
  signed_url: string;
};

export default function Agencies() {
  const [applications, setApplications] = useState<AgencyApplication[]>([]);
  const [managedAgencies, setManagedAgencies] = useState<AgencyProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [limits, setLimits] = useState<Record<string, string>>({});
  const [managementReasons, setManagementReasons] = useState<Record<string, string>>({});
  const [workingId, setWorkingId] = useState('');

  const loadQueues = useCallback(async () => {
    if (!supabase) {
      setErrorMessage('Supabase is not configured.');
      setLoading(false);
      return;
    }
    const client = supabase;
    setLoading(true);
    setErrorMessage('');
    const [applicationResult, agencyResult] = await Promise.all([
      supabase.from('agency_applications')
        .select('id, agency_id, submitted_by, submitted_at', { count: 'exact' })
        .eq('status', 'PENDING')
        .order('submitted_at', { ascending: true })
        .limit(50),
      supabase.from('agency_profiles')
        .select('id, owner_user_id, legal_business_name, display_name, gstin, pan_or_business_id, business_registration_id, registered_address, representative_name, business_email, business_phone, website, social_links, status, reviewer_note, submitted_at')
        .in('status', ['APPROVED', 'SUSPENDED'])
        .order('updated_at', { ascending: false })
        .limit(100),
    ]);
    if (applicationResult.error || agencyResult.error) {
      setApplications([]);
      setManagedAgencies([]);
      setErrorMessage(applicationResult.error?.message ?? agencyResult.error?.message ?? 'Could not load agency review queues.');
      setLoading(false);
      return;
    }

    const applicationRows = applicationResult.data ?? [];
    const agencyIds = [...new Set(applicationRows.map((application) => application.agency_id))];
    const applicationIds = applicationRows.map((application) => application.id);
    const [profileResult, documentResult] = applicationRows.length
      ? await Promise.all([
        supabase.from('agency_profiles')
          .select('id, owner_user_id, legal_business_name, display_name, gstin, pan_or_business_id, business_registration_id, registered_address, representative_name, business_email, business_phone, website, social_links, status, reviewer_note, submitted_at')
          .in('id', agencyIds),
        supabase.from('agency_verifications')
          .select('id, application_id, document_type, original_file_name, storage_path')
          .in('application_id', applicationIds)
          .order('submitted_at', { ascending: true }),
      ])
      : [{ data: [], error: null }, { data: [], error: null }];
    if (profileResult.error || documentResult.error) {
      setApplications([]);
      setManagedAgencies((agencyResult.data ?? []) as AgencyProfile[]);
      setErrorMessage(profileResult.error?.message ?? documentResult.error?.message ?? 'Could not load application documents.');
      setLoading(false);
      return;
    }

    try {
      const signedDocuments = await Promise.all((documentResult.data ?? []).map(async (document) => {
        const { data, error } = await client.storage
          .from('agency-verification')
          .createSignedUrl(document.storage_path, 120);
        if (error) throw new Error(`Could not authorize a private agency document preview: ${error.message}`);
        if (!data?.signedUrl) throw new Error('Supabase did not return a signed agency document URL.');
        return { ...document, signed_url: data.signedUrl } as AgencyDocument;
      }));
      const profiles = new Map((profileResult.data ?? []).map((profile) => [profile.id, profile as AgencyProfile]));
      const documentsByApplication = new Map<string, AgencyDocument[]>();
      for (const document of signedDocuments) {
        const current = documentsByApplication.get(document.application_id) ?? [];
        current.push(document);
        documentsByApplication.set(document.application_id, current);
      }
      setApplications(applicationRows.flatMap((application) => {
        const agency = profiles.get(application.agency_id);
        return agency ? [{
          ...application,
          agency,
          documents: documentsByApplication.get(application.id) ?? [],
        } as AgencyApplication] : [];
      }));
      setManagedAgencies((agencyResult.data ?? []) as AgencyProfile[]);
      setErrorMessage('');
    } catch (error) {
      setApplications([]);
      setManagedAgencies((agencyResult.data ?? []) as AgencyProfile[]);
      setErrorMessage(error instanceof Error ? error.message : 'Could not load secure agency document previews.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void loadQueues(); }, [loadQueues]);

  const decide = async (item: AgencyApplication, status: 'APPROVED' | 'REJECTED' | 'NEEDS_INFORMATION') => {
    if (!supabase) return;
    const note = notes[item.id]?.trim() ?? '';
    const publicationLimit = Number(limits[item.id] ?? '3');
    if (status !== 'APPROVED' && note.length < 3) {
      setErrorMessage('A reason of at least three characters is required for this decision.');
      return;
    }
    if (status === 'APPROVED' && (!Number.isInteger(publicationLimit) || publicationLimit < 1 || publicationLimit > 100)) {
      setErrorMessage('Set an annual beta publishing limit between 1 and 100 trips.');
      return;
    }
    setWorkingId(item.id);
    setErrorMessage('');
    const { error } = await supabase.rpc('review_agency_application', {
      p_application_id: item.id,
      p_status: status,
      p_note: note || null,
      p_beta_publication_limit: publicationLimit,
    });
    if (error) {
      setErrorMessage(`Agency review failed: ${error.message}`);
    } else {
      await loadQueues();
    }
    setWorkingId('');
  };

  const setStatus = async (agency: AgencyProfile, status: 'APPROVED' | 'SUSPENDED') => {
    if (!supabase) return;
    const reason = managementReasons[agency.id]?.trim() ?? '';
    if (reason.length < 3) {
      setErrorMessage('A reason of at least three characters is required for agency status changes.');
      return;
    }
    setWorkingId(agency.id);
    setErrorMessage('');
    const { error } = await supabase.rpc('admin_set_agency_status', {
      p_agency_id: agency.id,
      p_status: status,
      p_reason: reason,
    });
    if (error) {
      setErrorMessage(`Agency status update failed: ${error.message}`);
    } else {
      await loadQueues();
    }
    setWorkingId('');
  };

  return (
    <section>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Travel agencies</h1>
          <p className="mt-1 text-sm text-slate-600">Manually review private business documents. Approval creates an audited, configurable beta publishing entitlement; billing remains disabled.</p>
        </div>
        <button type="button" onClick={() => void loadQueues()} disabled={loading} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-700 disabled:opacity-50">Refresh queues</button>
      </div>
      {errorMessage && <p role="alert" className="mt-5 rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{errorMessage}</p>}

      <section className="mt-6">
        <h2 className="text-lg font-bold">Pending applications</h2>
        {loading && <p className="mt-4 rounded-lg bg-white p-6 text-center text-sm text-slate-500">Loading agency applications and signed document links…</p>}
        {!loading && !applications.length && !errorMessage && <p className="mt-4 rounded-lg bg-white p-6 text-center text-sm text-slate-500">No agency applications are waiting for review.</p>}
        <div className="mt-4 space-y-4">
          {applications.map((item) => (
            <article key={item.id} className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h3 className="text-lg font-semibold">{item.agency.display_name}</h3>
                  <p className="text-sm text-slate-600">{item.agency.legal_business_name}</p>
                  <p className="mt-1 text-xs text-slate-500">Submitted {new Date(item.submitted_at).toLocaleString()} · agency ID {item.agency_id}</p>
                </div>
                <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-800">Pending manual review</span>
              </div>
              <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
                <Detail label="GSTIN" value={item.agency.gstin} />
                <Detail label="PAN / business ID" value={item.agency.pan_or_business_id ?? 'Not provided'} />
                <Detail label="Registration number" value={item.agency.business_registration_id ?? 'Not provided'} />
                <Detail label="Authorised representative" value={item.agency.representative_name} />
                <Detail label="Business email" value={item.agency.business_email} />
                <Detail label="Business phone" value={item.agency.business_phone} />
                <Detail label="Registered address" value={item.agency.registered_address} />
                <Detail label="Website" value={item.agency.website ?? 'Not provided'} />
                <Detail label="Social links" value={item.agency.social_links.join(', ') || 'Not provided'} />
              </dl>
              <div className="mt-4">
                <h4 className="text-sm font-semibold">Private supporting documents</h4>
                {item.documents.length ? (
                  <ul className="mt-2 grid gap-2 sm:grid-cols-2">
                    {item.documents.map((document) => (
                      <li key={document.id}>
                        <a href={document.signed_url} target="_blank" rel="noreferrer" className="block rounded-lg border border-slate-200 p-3 text-sm text-blue-700 underline">
                          {document.original_file_name} · {document.document_type.replace(/_/g, ' ')}
                          <span className="mt-1 block text-xs text-slate-500">Private link expires in two minutes</span>
                        </a>
                      </li>
                    ))}
                  </ul>
                ) : <p className="mt-2 text-sm text-rose-700">No supporting documents were found; do not approve without required registration proof.</p>}
              </div>
              <label className="mt-4 block text-xs font-medium text-slate-700">
                Review note (required to reject or request information)
                <textarea value={notes[item.id] ?? ''} maxLength={1000} rows={2} onChange={(event) => setNotes((current) => ({ ...current, [item.id]: event.target.value }))} className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              </label>
              <label className="mt-3 block max-w-xs text-xs font-medium text-slate-700">
                Annual beta trip limit (configurable)
                <input type="number" min={1} max={100} value={limits[item.id] ?? '3'} onChange={(event) => setLimits((current) => ({ ...current, [item.id]: event.target.value }))} className="mt-1.5 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              </label>
              <div className="mt-4 flex justify-end gap-2">
                <button type="button" disabled={Boolean(workingId)} onClick={() => void decide(item, 'REJECTED')} className="rounded-lg border border-rose-300 px-3 py-2 text-xs font-semibold text-rose-700 disabled:opacity-50">Reject</button>
                <button type="button" disabled={Boolean(workingId)} onClick={() => void decide(item, 'NEEDS_INFORMATION')} className="rounded-lg border border-sky-300 px-3 py-2 text-xs font-semibold text-sky-700 disabled:opacity-50">Request information</button>
                <button type="button" disabled={Boolean(workingId)} onClick={() => void decide(item, 'APPROVED')} className="rounded-lg bg-emerald-700 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">
                  {workingId === item.id ? 'Saving…' : 'Approve agency'}
                </button>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="mt-10">
        <h2 className="text-lg font-bold">Approved and suspended agencies</h2>
        {!loading && !managedAgencies.length && <p className="mt-4 rounded-lg bg-white p-6 text-center text-sm text-slate-500">No agencies have been approved yet.</p>}
        <div className="mt-4 space-y-3">
          {managedAgencies.map((agency) => (
            <article key={agency.id} className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div><h3 className="font-semibold">{agency.display_name}</h3><p className="text-sm text-slate-600">{agency.legal_business_name} · {agency.gstin}</p></div>
                <span className={`rounded-full px-3 py-1 text-xs font-semibold ${agency.status === 'APPROVED' ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'}`}>{agency.status}</span>
              </div>
              <label className="mt-3 block text-xs font-medium text-slate-700">
                Reason (required)
                <input value={managementReasons[agency.id] ?? ''} maxLength={1000} onChange={(event) => setManagementReasons((current) => ({ ...current, [agency.id]: event.target.value }))} className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              </label>
              <div className="mt-3 flex justify-end">
                <button type="button" disabled={Boolean(workingId)} onClick={() => void setStatus(agency, agency.status === 'APPROVED' ? 'SUSPENDED' : 'APPROVED')} className={`rounded-lg px-3 py-2 text-xs font-semibold disabled:opacity-50 ${agency.status === 'APPROVED' ? 'border border-rose-300 text-rose-700' : 'bg-emerald-700 text-white'}`}>
                  {workingId === agency.id ? 'Saving…' : agency.status === 'APPROVED' ? 'Suspend agency' : 'Reinstate agency'}
                </button>
              </div>
            </article>
          ))}
        </div>
      </section>
    </section>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return <div><dt className="text-xs text-slate-500">{label}</dt><dd className="mt-1 break-words font-medium text-slate-800">{value}</dd></div>;
}
