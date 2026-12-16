import { useEffect, useState, type ReactNode } from 'react';
import { supabase } from '../lib/supabase';

type ReviewAuditRow = {
  id: string;
  review_type: string;
  subject_id: string;
  actor_id: string;
  previous_status: string;
  new_status: string;
  reviewer_note: string | null;
  created_at: string;
};

type ActionAuditRow = {
  id: string;
  action: string;
  target_type: string;
  target_id: string;
  actor_id: string;
  reason: string;
  previous_value: Record<string, unknown>;
  new_value: Record<string, unknown>;
  created_at: string;
};

type WorkflowAuditRow = {
  id: string;
  workflow: string;
  action: string;
  target_id: string;
  actor_id: string;
  reason: string;
  previous_value: Record<string, unknown>;
  new_value: Record<string, unknown>;
  created_at: string;
};

export default function Audit() {
  const [reviews, setReviews] = useState<ReviewAuditRow[]>([]);
  const [actions, setActions] = useState<ActionAuditRow[]>([]);
  const [workflows, setWorkflows] = useState<WorkflowAuditRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    let active = true;
    const load = async () => {
      if (!supabase) return;
      setLoading(true);
      const [reviewResult, actionResult, workflowResult] = await Promise.all([
        supabase.from('admin_review_audit')
          .select('id, review_type, subject_id, actor_id, previous_status, new_status, reviewer_note, created_at')
          .order('created_at', { ascending: false }).limit(100),
        supabase.from('admin_action_audit')
          .select('id, action, target_type, target_id, actor_id, reason, previous_value, new_value, created_at')
          .order('created_at', { ascending: false }).limit(100),
        supabase.from('admin_workflow_audit')
          .select('id, workflow, action, target_id, actor_id, reason, previous_value, new_value, created_at')
          .order('created_at', { ascending: false }).limit(100),
      ]);
      if (!active) return;
      if (reviewResult.error || actionResult.error || workflowResult.error) {
        setReviews([]);
        setActions([]);
        setWorkflows([]);
        setErrorMessage(`Could not load protected audit records: ${reviewResult.error?.message ?? actionResult.error?.message ?? workflowResult.error?.message}`);
      } else {
        setReviews((reviewResult.data ?? []) as ReviewAuditRow[]);
        setActions((actionResult.data ?? []) as ActionAuditRow[]);
        setWorkflows((workflowResult.data ?? []) as WorkflowAuditRow[]);
        setErrorMessage('');
      }
      setLoading(false);
    };
    void load();
    return () => { active = false; };
  }, []);

  return (
    <section>
      <h1 className="text-2xl font-bold">Review and moderation audit</h1>
      <p className="mt-1 text-sm text-slate-600">Recent database-recorded identity, organizer, and trip moderation decisions. Records are read-only to browser admins.</p>
      {errorMessage && <p role="alert" className="mt-5 rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{errorMessage}</p>}
      {loading && <p className="mt-5 text-sm text-slate-500">Loading audit records…</p>}
      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <AuditSection title="Identity and organizer reviews">
          {!loading && !reviews.length && <Empty />}
          {reviews.map((item) => (
            <article key={item.id} className="border-b border-slate-100 p-4 last:border-b-0">
              <div className="flex items-start justify-between gap-3">
                <p className="text-sm font-semibold text-slate-900">{item.review_type} · {item.previous_status} → {item.new_status}</p>
                <time className="shrink-0 text-xs text-slate-500">{new Date(item.created_at).toLocaleString()}</time>
              </div>
              <p className="mt-2 break-all font-mono text-[11px] text-slate-500">Subject {item.subject_id} · Reviewer {item.actor_id}</p>
              {item.reviewer_note && <p className="mt-2 text-sm text-slate-700">Reason/note: {item.reviewer_note}</p>}
            </article>
          ))}
        </AuditSection>
        <AuditSection title="Trip moderation">
          {!loading && !actions.length && <Empty />}
          {actions.map((item) => (
            <article key={item.id} className="border-b border-slate-100 p-4 last:border-b-0">
              <div className="flex items-start justify-between gap-3">
                <p className="text-sm font-semibold text-slate-900">{item.action}</p>
                <time className="shrink-0 text-xs text-slate-500">{new Date(item.created_at).toLocaleString()}</time>
              </div>
              <p className="mt-2 break-all font-mono text-[11px] text-slate-500">Target {item.target_type} {item.target_id} · Actor {item.actor_id}</p>
              <p className="mt-2 text-sm text-slate-700">Reason: {item.reason}</p>
              <p className="mt-1 text-xs text-slate-500">State: {JSON.stringify(item.previous_value)} → {JSON.stringify(item.new_value)}</p>
            </article>
          ))}
        </AuditSection>
        <AuditSection title="Finance, support, abuse, disputes, and risk operations">
          {!loading && !workflows.length && <Empty />}
          {workflows.map((item) => (
            <article key={item.id} className="border-b border-slate-100 p-4 last:border-b-0">
              <div className="flex items-start justify-between gap-3">
                <p className="text-sm font-semibold text-slate-900">{item.workflow} · {item.action}</p>
                <time className="shrink-0 text-xs text-slate-500">{new Date(item.created_at).toLocaleString()}</time>
              </div>
              <p className="mt-2 break-all font-mono text-[11px] text-slate-500">Target {item.target_id} · Actor {item.actor_id}</p>
              <p className="mt-2 text-sm text-slate-700">Reason: {item.reason}</p>
              <p className="mt-1 break-words text-xs text-slate-500">State: {JSON.stringify(item.previous_value)} → {JSON.stringify(item.new_value)}</p>
            </article>
          ))}
        </AuditSection>
      </div>
    </section>
  );
}

function AuditSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
      <h2 className="border-b border-slate-200 px-4 py-3 text-sm font-bold">{title}</h2>
      {children}
    </section>
  );
}

function Empty() {
  return <p className="p-5 text-sm text-slate-500">No recorded events.</p>;
}
