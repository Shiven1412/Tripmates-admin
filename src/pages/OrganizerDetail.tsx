import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router';
import { supabase } from '../lib/supabase';

type Application = {
  id: string;
  user_id: string;
  applicant_name: string;
  contact_email: string;
  organization_name: string;
  experience: string;
  website: string | null;
  status: string;
  reviewer_note: string | null;
  submitted_at: string;
  reviewed_at: string | null;
  reviewed_by: string | null;
};

type Profile = { id: string; full_name: string; email: string; role: string; created_at: string };
type Trip = { id: string; title: string; destination: string; status: string; created_at: string };

export default function OrganizerDetail() {
  const { applicationId = '' } = useParams();
  const [application, setApplication] = useState<Application | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [trips, setTrips] = useState<Trip[]>([]);
  const [tripCount, setTripCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    let active = true;
    const load = async () => {
      if (!supabase) return;
      setLoading(true);
      const { data: applicationData, error: applicationError } = await supabase
        .from('organizer_applications')
        .select('id, user_id, applicant_name, contact_email, organization_name, experience, website, status, reviewer_note, submitted_at, reviewed_at, reviewed_by')
        .eq('id', applicationId)
        .maybeSingle();
      if (applicationError || !applicationData) {
        if (active) {
          setErrorMessage(applicationError?.message ?? 'Organizer application was not found or is not accessible.');
          setApplication(null);
          setLoading(false);
        }
        return;
      }

      const [profileResult, tripResult] = await Promise.all([
        supabase.from('profiles').select('id, full_name, email, role, created_at').eq('id', applicationData.user_id).maybeSingle(),
        supabase.from('trips').select('id, title, destination, status, created_at', { count: 'exact' })
          .eq('created_by', applicationData.user_id).order('created_at', { ascending: false }).limit(10),
      ]);
      if (!active) return;
      if (profileResult.error || tripResult.error) {
        setErrorMessage(profileResult.error?.message ?? tripResult.error?.message ?? 'Could not load applicant details.');
      } else {
        setErrorMessage('');
        setApplication(applicationData as Application);
        setProfile(profileResult.data as Profile | null);
        setTrips((tripResult.data ?? []) as Trip[]);
        setTripCount(tripResult.count ?? 0);
      }
      setLoading(false);
    };
    void load();
    return () => { active = false; };
  }, [applicationId]);

  return (
    <section>
      <Link to="/organizers" className="text-sm font-semibold text-blue-700 underline">← Organizer applications</Link>
      <h1 className="mt-3 text-2xl font-bold">Organizer applicant details</h1>
      {errorMessage && <p role="alert" className="mt-5 rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{errorMessage}</p>}
      {loading && <p className="mt-5 text-sm text-slate-500">Loading verified application and profile details…</p>}
      {!loading && application && (
        <div className="mt-5 grid gap-5 lg:grid-cols-2">
          <section className="rounded-xl border border-slate-200 bg-white p-5">
            <h2 className="font-bold">{application.organization_name}</h2>
            <p className="mt-2 text-sm text-slate-600">{application.applicant_name} · <a className="text-blue-700 underline" href={`mailto:${application.contact_email}`}>{application.contact_email}</a></p>
            {application.website && <p className="mt-2 break-all text-sm"><a className="text-blue-700 underline" href={application.website} target="_blank" rel="noreferrer">{application.website}</a></p>}
            <p className="mt-3 text-xs text-slate-500">Application {application.status} · submitted {new Date(application.submitted_at).toLocaleString()}</p>
            {application.reviewed_at && <p className="mt-1 text-xs text-slate-500">Reviewed {new Date(application.reviewed_at).toLocaleString()} by {application.reviewed_by}</p>}
            {application.reviewer_note && <p className="mt-3 rounded bg-slate-50 p-3 text-sm">{application.reviewer_note}</p>}
            <h3 className="mt-5 text-sm font-semibold">Experience and statement</h3>
            <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-700">{application.experience}</p>
          </section>
          <div className="space-y-5">
            <section className="rounded-xl border border-slate-200 bg-white p-5">
              <h2 className="font-bold">Account</h2>
              {profile ? (
                <dl className="mt-3 grid gap-2 text-sm">
                  <Detail label="Name" value={profile.full_name} />
                  <Detail label="Email" value={profile.email} />
                  <Detail label="Role" value={profile.role} />
                  <Detail label="Account created" value={new Date(profile.created_at).toLocaleDateString()} />
                  <Detail label="Profile ID" value={profile.id} />
                </dl>
              ) : <p className="mt-2 text-sm text-slate-500">Profile not found.</p>}
            </section>
            <section className="rounded-xl border border-slate-200 bg-white p-5">
              <h2 className="font-bold">Created trips <span className="text-sm font-normal text-slate-500">({tripCount})</span></h2>
              {!trips.length ? <p className="mt-3 text-sm text-slate-500">No trips have been created.</p> : (
                <ul className="mt-3 divide-y divide-slate-100">
                  {trips.map((trip) => <li key={trip.id} className="py-3 first:pt-0">
                    <p className="text-sm font-semibold">{trip.title}</p>
                    <p className="mt-1 text-xs text-slate-500">{trip.destination} · {trip.status} · {new Date(trip.created_at).toLocaleDateString()}</p>
                  </li>)}
                </ul>
              )}
            </section>
          </div>
        </div>
      )}
    </section>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return <div className="grid grid-cols-[7rem_1fr] gap-3"><dt className="text-slate-500">{label}</dt><dd className="break-all font-medium">{value || '—'}</dd></div>;
}
