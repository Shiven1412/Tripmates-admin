import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { supabase } from '../lib/supabase';

export type OperationsKind = 'finance' | 'subscriptions' | 'support' | 'abuse' | 'disputes' | 'risk';

type Row = Record<string, unknown> & { id: string };
type SupportEvent = { id: string; case_id: string; actor_id: string; event_type: string; body: string | null; created_at: string };

const config: Record<OperationsKind, { title: string; description: string; table: string; columns: string }> = {
  finance: {
    title: 'Finance',
    description: 'Provider-backed creator payment records and reason-required refund requests. Refund processing remains disabled until the refund policy is approved.',
    table: 'creator_payment_orders',
    columns: 'id, creator_id, plan_id, amount_paise, currency, status, razorpay_order_id, razorpay_payment_id, paid_at, created_at',
  },
  subscriptions: {
    title: 'Creator subscriptions',
    description: 'Active plan configuration and database-confirmed creator entitlements. Checkout remains unavailable until a paid plan and provider secrets are configured.',
    table: 'creator_subscriptions',
    columns: 'id, creator_id, plan_id, status, starts_at, expires_at, provider, provider_subscription_id, created_at',
  },
  support: {
    title: 'Support cases',
    description: 'Customer-submitted cases with auditable status, priority, assignment, and resolution updates.',
    table: 'support_cases',
    columns: 'id, customer_id, category, subject, description, status, priority, assigned_to, resolution, created_at, updated_at',
  },
  abuse: {
    title: 'Abuse reports',
    description: 'User-submitted reports are reviewed and dispositioned by an administrator. A report does not automatically restrict an account.',
    table: 'abuse_reports',
    columns: 'id, reporter_id, reported_user_id, trip_id, category, description, status, severity, reviewer_note, created_at',
  },
  disputes: {
    title: 'Disputes',
    description: 'Tracked customer/provider disputes with reasoned status and outcome updates.',
    table: 'platform_disputes',
    columns: 'id, source, external_reference, payment_order_id, opened_by, counterparty_id, amount_paise, currency, category, description, status, outcome, resolution, created_at',
  },
  risk: {
    title: 'Fraud analytics',
    description: 'Advisory risk signals only. Signals require human review and never trigger automated restrictions.',
    table: 'platform_risk_signals',
    columns: 'id, source, subject_user_id, related_report_id, related_dispute_id, signal_code, severity, summary, status, first_seen_at, last_seen_at, review_note',
  },
};

const formatValue = (value: unknown) => {
  if (value === null || value === undefined || value === '') return '—';
  if (typeof value === 'string' && /^\d{4}-\d\d-\d\dT/.test(value)) return new Date(value).toLocaleString();
  return String(value);
};

function rowsFrom(value: unknown): Row[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is Row =>
    typeof item === 'object' && item !== null && 'id' in item && typeof item.id === 'string',
  );
}

export default function Operations({ kind }: { kind: OperationsKind }) {
  const definition = config[kind];
  const [rows, setRows] = useState<Row[]>([]);
  const [refunds, setRefunds] = useState<Row[]>([]);
  const [supportEvents, setSupportEvents] = useState<Record<string, SupportEvent[]>>({});
  const [plans, setPlans] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');
  const [notice, setNotice] = useState('');
  const [workingId, setWorkingId] = useState('');
  const [fields, setFields] = useState<Record<string, Record<string, string>>>({});

  const load = useCallback(async () => {
    if (!supabase) return;
    setLoading(true);
    setErrorMessage('');
    let result;
    if (kind === 'subscriptions') {
      const [subs, planResult] = await Promise.all([
        supabase.from(definition.table).select(definition.columns).order('created_at', { ascending: false }).limit(100),
        supabase.from('creator_subscription_plans').select('id, plan_code, name, price_amount, currency, duration_days, publication_limit, active').order('created_at'),
      ]);
      if (subs.error || planResult.error) {
        setRows([]);
        setPlans([]);
        setErrorMessage(subs.error?.message ?? planResult.error?.message ?? 'Could not load subscription records.');
      } else {
        setRows(rowsFrom(subs.data));
        setPlans(rowsFrom(planResult.data));
      }
      setLoading(false);
      return;
    }

    if (kind === 'finance') {
      const [payments, refundRows] = await Promise.all([
        supabase.from(definition.table).select(definition.columns).order('created_at', { ascending: false }).limit(100),
        supabase.from('creator_refund_requests').select('id, payment_order_id, requested_by, amount_paise, reason, status, razorpay_refund_id, failure_reason, created_at, updated_at').order('created_at', { ascending: false }).limit(100),
      ]);
      if (payments.error || refundRows.error) {
        setRows([]);
        setRefunds([]);
        setErrorMessage(payments.error?.message ?? refundRows.error?.message ?? 'Could not load finance records.');
      } else {
        setRows(rowsFrom(payments.data));
        setRefunds(rowsFrom(refundRows.data));
      }
      setLoading(false);
      return;
    } else if (kind === 'support') {
      const [cases, events] = await Promise.all([
        supabase.from(definition.table).select(definition.columns).order('created_at', { ascending: false }).limit(100),
        supabase.from('support_case_events').select('id, case_id, actor_id, event_type, body, created_at').order('created_at', { ascending: false }).limit(500),
      ]);
      if (cases.error || events.error) {
        setRows([]);
        setSupportEvents({});
        setErrorMessage(cases.error?.message ?? events.error?.message ?? 'Could not load support history.');
      } else {
        setRows(rowsFrom(cases.data));
        const grouped: Record<string, SupportEvent[]> = {};
        for (const event of (events.data ?? []) as SupportEvent[]) {
          grouped[event.case_id] = [...(grouped[event.case_id] ?? []), event];
        }
        setSupportEvents(grouped);
      }
      setLoading(false);
      return;
    } else {
      result = await supabase.from(definition.table).select(definition.columns).order('created_at', { ascending: false }).limit(100);
    }
    if (result.error) {
      setRows([]);
      setErrorMessage(result.error.message);
    } else {
      setRows(rowsFrom(result.data));
    }
    setLoading(false);
  }, [definition, kind]);

  useEffect(() => { void load(); }, [load]);

  const setField = (id: string, key: string, value: string) => {
    setFields((current) => ({ ...current, [id]: { ...current[id], [key]: value } }));
  };

  const runRpc = async (id: string, name: string, args: Record<string, unknown>, successMessage: string) => {
    if (!supabase) return;
    setWorkingId(id);
    setErrorMessage('');
    setNotice('');
    const { error } = await supabase.rpc(name, args);
    if (error) setErrorMessage(error.message);
    else {
      setNotice(successMessage);
      setFields((current) => { const next = { ...current }; delete next[id]; return next; });
      await load();
    }
    setWorkingId('');
  };

  const updateCase = (row: Row) => runRpc(row.id, 'admin_update_support_case', {
    p_case_id: row.id,
    p_status: fields[row.id]?.status ?? String(row.status),
    p_priority: fields[row.id]?.priority ?? String(row.priority),
    p_assigned_to: fields[row.id]?.assigned_to || row.assigned_to || null,
    p_note: fields[row.id]?.note?.trim() || null,
    p_reason: fields[row.id]?.reason?.trim() ?? '',
  }, 'Support case update was saved and audited.');

  const reviewAbuse = (row: Row) => runRpc(row.id, 'admin_review_abuse_report', {
    p_report_id: row.id,
    p_status: fields[row.id]?.status ?? String(row.status),
    p_severity: fields[row.id]?.severity ?? String(row.severity),
    p_reviewer_note: fields[row.id]?.note?.trim() || null,
    p_reason: fields[row.id]?.reason?.trim() ?? '',
  }, 'Abuse report review was saved and audited.');

  const updateDispute = (row: Row) => runRpc(row.id, 'admin_update_dispute', {
    p_dispute_id: row.id,
    p_status: fields[row.id]?.status ?? String(row.status),
    p_outcome: fields[row.id]?.outcome || row.outcome || null,
    p_resolution: fields[row.id]?.resolution?.trim() || null,
    p_reason: fields[row.id]?.reason?.trim() ?? '',
  }, 'Dispute update was saved and audited.');

  const reviewSignal = (row: Row, status: 'REVIEWED' | 'DISMISSED') => runRpc(row.id, 'admin_review_risk_signal', {
    p_signal_id: row.id, p_status: status, p_review_note: fields[row.id]?.note?.trim() ?? '',
  }, `Risk signal marked ${status.toLowerCase()}. No automated account action was taken.`);

  const requestRefund = async (row: Row) => {
    if (!supabase) return;
    const field = fields[row.id] ?? {};
    const amount = Math.round(Number(field.amount) * 100);
    const reason = field.reason?.trim() ?? '';
    if (!Number.isSafeInteger(amount) || amount <= 0 || reason.length < 3) {
      setErrorMessage('Enter a positive refund amount and a reason of at least three characters.');
      return;
    }
    setWorkingId(row.id);
    setErrorMessage('');
    setNotice('');
    const { data: requestId, error } = await supabase.rpc('admin_request_creator_refund', {
      p_payment_order_id: row.id,
      p_amount_paise: amount,
      p_reason: reason,
    });
    if (error) {
      setErrorMessage(error.message);
      setWorkingId('');
      return;
    }
    await processRefund(String(requestId));
  };

  const processRefund = async (requestId: string) => {
    if (!supabase) return;
    setWorkingId(requestId);
    setErrorMessage('');
    setNotice('');
    const { data: result, error: functionError } = await supabase.functions.invoke('process-creator-refund', {
      body: { refund_request_id: requestId },
    });
    if (functionError) {
      setErrorMessage(`Refund request ${requestId} remains recorded. Provider processing was not confirmed: ${functionError.message}`);
    } else if (result?.status === 'FAILED') {
      setErrorMessage('Razorpay confirmed that this refund failed. Review the provider record before taking further action.');
    } else if (result?.status === 'SUCCEEDED') {
      setNotice('Razorpay confirmed the refund. The provider refund reference is recorded.');
    } else {
      setNotice('The refund is processing with Razorpay. Refresh or reconcile its provider status before considering it complete.');
    }
    await load();
    setWorkingId('');
  };

  const createRiskSignal = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const summary = String(values.get('summary') ?? '').trim();
    const signalCode = String(values.get('signal_code') ?? '').trim().toUpperCase().replace(/[^A-Z0-9_]/g, '_');
    const severity = String(values.get('severity') ?? 'LOW');
    const userId = String(values.get('subject_user_id') ?? '').trim() || null;
    const reason = String(values.get('reason') ?? '').trim();
    const { error } = await supabase!.rpc('admin_create_risk_signal', {
      p_subject_user_id: userId,
      p_signal_code: signalCode,
      p_severity: severity,
      p_summary: summary,
      p_reason: reason,
    });
    if (error) setErrorMessage(error.message);
    else {
      setNotice('Advisory signal recorded and audited. It does not change account access.');
      event.currentTarget.reset();
      await load();
    }
  };

  const refundable = (row: Row) => row.status === 'PAID' || row.status === 'PARTIALLY_REFUNDED';

  const createDispute = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!supabase) return;
    const form = event.currentTarget;
    const values = new FormData(form);
    const paymentOrderId = String(values.get('payment_order_id') ?? '').trim() || null;
    const amount = String(values.get('amount') ?? '').trim();
    const source = String(values.get('source'));
    const currency = String(values.get('currency') ?? '').trim().toUpperCase();
    if ((amount && (!Number.isFinite(Number(amount)) || Number(amount) < 0))
      || (source === 'CREATOR_PAYMENT' && !paymentOrderId)
      || (amount && !/^[A-Z]{3}$/.test(currency))) {
      setErrorMessage('Provide valid dispute amount/currency and the required creator payment order ID.');
      return;
    }
    const { error } = await supabase.rpc('admin_create_dispute', {
      p_source: source,
      p_external_reference: String(values.get('external_reference') ?? '').trim() || null,
      p_payment_order_id: paymentOrderId,
      p_opened_by: String(values.get('opened_by') ?? '').trim() || null,
      p_counterparty_id: String(values.get('counterparty_id') ?? '').trim() || null,
      p_amount_paise: amount ? Math.round(Number(amount) * 100) : null,
      p_currency: amount ? currency : null,
      p_category: String(values.get('category')),
      p_description: String(values.get('description') ?? '').trim(),
      p_reason: String(values.get('reason') ?? '').trim(),
    });
    if (error) setErrorMessage(error.message);
    else {
      setNotice('Dispute record created and audited. An advisory risk signal was also recorded.');
      form.reset();
      await load();
    }
  };

  return (
    <section>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">{definition.title}</h1>
          <p className="mt-1 max-w-3xl text-sm text-slate-600">{definition.description}</p>
        </div>
        <button type="button" onClick={() => void load()} disabled={loading} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-700 disabled:opacity-50">Refresh</button>
      </div>
      {errorMessage && <p role="alert" className="mt-5 break-words rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{errorMessage}</p>}
      {notice && <p role="status" className="mt-5 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}
      {kind === 'subscriptions' && (
        <section className="mt-5 rounded-xl border border-slate-200 bg-white p-4">
          <h2 className="font-semibold">Creator plans</h2>
          {!plans.length && <p className="mt-2 text-sm text-slate-500">No plans are configured.</p>}
          <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {plans.map((plan) => (
              <article key={plan.id} className="rounded-lg border border-slate-200 p-3 text-sm">
                <p className="font-semibold">{formatValue(plan.name)} <span className="text-xs text-slate-500">({formatValue(plan.plan_code)})</span></p>
                <p className="mt-1 text-slate-600">{formatValue(plan.currency)} {formatValue(plan.price_amount)} · {formatValue(plan.duration_days)} days</p>
                <p className="mt-1 text-xs text-slate-500">Publication limit: {formatValue(plan.publication_limit)} · {plan.active ? 'Active' : 'Inactive'}</p>
              </article>
            ))}
          </div>
          {!plans.some((plan) => plan.active && Number(plan.price_amount) > 0) && (
            <p className="mt-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">Paid checkout is disabled: no active, priced creator plan is configured. Set and review plan terms before activating checkout.</p>
          )}
        </section>
      )}
      {kind === 'risk' && (
        <form onSubmit={(event) => void createRiskSignal(event)} className="mt-5 grid gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-2">
          <h2 className="sm:col-span-2 font-semibold">Record a manual advisory signal</h2>
          <input name="signal_code" required maxLength={60} placeholder="SIGNAL_CODE" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          <select name="severity" className="rounded-lg border border-slate-300 px-3 py-2 text-sm"><option>LOW</option><option>MEDIUM</option><option>HIGH</option><option>URGENT</option></select>
          <input name="subject_user_id" placeholder="Subject profile UUID (optional)" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          <input name="reason" required minLength={3} maxLength={1000} placeholder="Reason for recording this signal" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          <textarea name="summary" required minLength={3} maxLength={500} placeholder="Evidence summary; avoid unnecessary personal data" className="rounded-lg border border-slate-300 px-3 py-2 text-sm sm:col-span-2" />
          <button type="submit" className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white sm:col-span-2 sm:justify-self-start">Record advisory signal</button>
        </form>
      )}
      {kind === 'disputes' && (
        <form onSubmit={(event) => void createDispute(event)} className="mt-5 grid gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-2">
          <h2 className="sm:col-span-2 font-semibold">Record a dispute</h2>
          <select name="source" required className="rounded-lg border border-slate-300 px-3 py-2 text-sm"><option value="CREATOR_PAYMENT">Creator payment</option><option value="TRIP_MEMBERSHIP">Trip membership</option><option value="OTHER">Other</option></select>
          <select name="category" required className="rounded-lg border border-slate-300 px-3 py-2 text-sm">{['UNAUTHORIZED','DUPLICATE','NOT_RECEIVED','QUALITY','OTHER'].map((value) => <option key={value}>{value}</option>)}</select>
          <input name="payment_order_id" placeholder="Payment order UUID (required for creator payment)" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          <input name="external_reference" placeholder="Provider/external case ID (optional)" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          <input name="opened_by" placeholder="Customer profile UUID (optional)" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          <input name="counterparty_id" placeholder="Counterparty profile UUID (optional)" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          <input name="amount" type="number" min="0" step="0.01" placeholder="Amount (optional)" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          <input name="currency" defaultValue="INR" maxLength={3} className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          <textarea name="description" required minLength={10} maxLength={3000} placeholder="Dispute details and evidence summary" className="rounded-lg border border-slate-300 px-3 py-2 text-sm sm:col-span-2" />
          <input name="reason" required minLength={3} maxLength={1000} placeholder="Reason for recording this dispute" className="rounded-lg border border-slate-300 px-3 py-2 text-sm sm:col-span-2" />
          <button type="submit" className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white sm:col-span-2 sm:justify-self-start">Create dispute record</button>
        </form>
      )}
      {kind === 'risk' && !loading && rows.length > 0 && (
        <section className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-5" aria-label="Recent advisory signal counts">
          {['UNREVIEWED', 'LOW', 'MEDIUM', 'HIGH', 'URGENT'].map((value) => (
            <article key={value} className="rounded-lg border border-slate-200 bg-white p-3">
              <p className="text-xs font-semibold text-slate-500">{value === 'UNREVIEWED' ? 'Unreviewed' : `${value} severity`}</p>
              <p className="mt-1 text-xl font-bold">{value === 'UNREVIEWED' ? rows.filter((row) => row.status === value).length : rows.filter((row) => row.severity === value).length}</p>
            </article>
          ))}
          <p className="text-xs text-slate-500 sm:col-span-2 lg:col-span-5">Counts cover the most recent 100 signals only; they are descriptive and not predictive scores.</p>
        </section>
      )}
      {loading && <p className="mt-5 rounded-lg bg-white p-6 text-center text-sm text-slate-500">Loading authoritative records…</p>}
      {!loading && rows.length === 0 && !errorMessage && <p className="mt-5 rounded-lg bg-white p-6 text-center text-sm text-slate-500">No records are available in this queue.</p>}
      <div className="mt-5 space-y-4">
        {rows.map((row) => (
          <article key={row.id} className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
              {Object.entries(row).filter(([key]) => key !== 'description' && key !== 'resolution' && key !== 'reviewer_note' && key !== 'review_note').map(([key, value]) => (
                <div key={key} className="min-w-0">
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">{key.replace(/_/g, ' ')}</p>
                  <p className="break-all text-xs text-slate-800">{key === 'amount_paise' ? `${formatValue((Number(value) / 100).toFixed(2))} ${formatValue(row.currency)}` : formatValue(value)}</p>
                </div>
              ))}
            </div>
            {['description', 'summary', 'resolution', 'reviewer_note', 'review_note'].map((key) => row[key] ? (
              <p key={key} className="mt-3 whitespace-pre-wrap text-sm text-slate-700"><strong>{key.replace(/_/g, ' ')}:</strong> {String(row[key])}</p>
            ) : null)}
            {kind === 'support' && supportEvents[row.id]?.length > 0 && (
              <details className="mt-4 border-t border-slate-100 pt-3">
                <summary className="cursor-pointer text-xs font-semibold text-slate-700">Case event history ({supportEvents[row.id].length})</summary>
                <ul className="mt-2 space-y-2">
                  {supportEvents[row.id].map((event) => <li key={event.id} className="rounded bg-slate-50 p-2 text-xs">
                    <p className="font-semibold">{event.event_type} · {new Date(event.created_at).toLocaleString()}</p>
                    <p className="mt-1 break-all text-slate-500">Actor {event.actor_id}</p>
                    {event.body && <p className="mt-1 whitespace-pre-wrap">{event.body}</p>}
                  </li>)}
                </ul>
              </details>
            )}

            {kind === 'finance' && refundable(row) && (
              <div className="mt-4 grid gap-2 border-t border-slate-100 pt-4 sm:grid-cols-[10rem_1fr_auto]">
                <input aria-label="Refund amount in currency units" type="number" min="0.01" step="0.01" max={(Number(row.amount_paise) / 100).toFixed(2)} value={fields[row.id]?.amount ?? ''} onChange={(event) => setField(row.id, 'amount', event.target.value)} placeholder="Amount" className="rounded border border-slate-300 px-2 py-2 text-sm" />
                <input aria-label="Refund reason" value={fields[row.id]?.reason ?? ''} onChange={(event) => setField(row.id, 'reason', event.target.value)} placeholder="Reason required" className="rounded border border-slate-300 px-2 py-2 text-sm" />
                <button type="button" disabled={Boolean(workingId)} onClick={() => void requestRefund(row)} className="rounded bg-rose-700 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">{workingId === row.id ? 'Submitting…' : 'Request Razorpay refund'}</button>
              </div>
            )}
            {kind === 'support' && row.status !== 'CLOSED' && (
              <div className="mt-4 grid gap-2 border-t border-slate-100 pt-4 sm:grid-cols-2">
                <select aria-label="Case status" value={fields[row.id]?.status ?? String(row.status)} onChange={(event) => setField(row.id, 'status', event.target.value)} className="rounded border border-slate-300 px-2 py-2 text-sm">{['OPEN','IN_PROGRESS','WAITING_FOR_CUSTOMER','RESOLVED','CLOSED'].map((value) => <option key={value}>{value}</option>)}</select>
                <select aria-label="Case priority" value={fields[row.id]?.priority ?? String(row.priority)} onChange={(event) => setField(row.id, 'priority', event.target.value)} className="rounded border border-slate-300 px-2 py-2 text-sm">{['LOW','NORMAL','HIGH','URGENT'].map((value) => <option key={value}>{value}</option>)}</select>
                <input aria-label="Internal note or customer-visible response" value={fields[row.id]?.note ?? ''} onChange={(event) => setField(row.id, 'note', event.target.value)} placeholder="Internal note / response when waiting or resolved" className="rounded border border-slate-300 px-2 py-2 text-sm" />
                <input aria-label="Reason for update" required value={fields[row.id]?.reason ?? ''} onChange={(event) => setField(row.id, 'reason', event.target.value)} placeholder="Audit reason required" className="rounded border border-slate-300 px-2 py-2 text-sm" />
                <button type="button" disabled={Boolean(workingId)} onClick={() => void updateCase(row)} className="rounded bg-slate-900 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50 sm:col-span-2">Save case update</button>
              </div>
            )}
            {kind === 'abuse' && row.status !== 'ACTIONED' && row.status !== 'DISMISSED' && (
              <div className="mt-4 grid gap-2 border-t border-slate-100 pt-4 sm:grid-cols-2">
                <select aria-label="Report status" value={fields[row.id]?.status ?? String(row.status)} onChange={(event) => setField(row.id, 'status', event.target.value)} className="rounded border border-slate-300 px-2 py-2 text-sm">{['OPEN','INVESTIGATING','ACTIONED','DISMISSED'].map((value) => <option key={value}>{value}</option>)}</select>
                <select aria-label="Report severity" value={fields[row.id]?.severity ?? String(row.severity)} onChange={(event) => setField(row.id, 'severity', event.target.value)} className="rounded border border-slate-300 px-2 py-2 text-sm">{['UNASSESSED','LOW','MEDIUM','HIGH','URGENT'].map((value) => <option key={value}>{value}</option>)}</select>
                <input aria-label="Reviewer note" value={fields[row.id]?.note ?? ''} onChange={(event) => setField(row.id, 'note', event.target.value)} placeholder="Reviewer note" className="rounded border border-slate-300 px-2 py-2 text-sm" />
                <input aria-label="Audit reason" value={fields[row.id]?.reason ?? ''} onChange={(event) => setField(row.id, 'reason', event.target.value)} placeholder="Audit reason required" className="rounded border border-slate-300 px-2 py-2 text-sm" />
                <button type="button" disabled={Boolean(workingId)} onClick={() => void reviewAbuse(row)} className="rounded bg-slate-900 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50 sm:col-span-2">Save review decision</button>
              </div>
            )}
            {kind === 'disputes' && row.status !== 'RESOLVED' && row.status !== 'CLOSED' && (
              <div className="mt-4 grid gap-2 border-t border-slate-100 pt-4 sm:grid-cols-2">
                <select aria-label="Dispute status" value={fields[row.id]?.status ?? String(row.status)} onChange={(event) => setField(row.id, 'status', event.target.value)} className="rounded border border-slate-300 px-2 py-2 text-sm">{['OPEN','INVESTIGATING','WAITING_FOR_EVIDENCE','RESOLVED','CLOSED'].map((value) => <option key={value}>{value}</option>)}</select>
                <select aria-label="Dispute outcome" value={fields[row.id]?.outcome ?? String(row.outcome ?? '')} onChange={(event) => setField(row.id, 'outcome', event.target.value)} className="rounded border border-slate-300 px-2 py-2 text-sm"><option value="">No outcome yet</option>{['CUSTOMER_FAVOUR','MERCHANT_FAVOUR','PARTIAL','NO_ACTION'].map((value) => <option key={value}>{value}</option>)}</select>
                <input aria-label="Dispute resolution" value={fields[row.id]?.resolution ?? ''} onChange={(event) => setField(row.id, 'resolution', event.target.value)} placeholder="Resolution" className="rounded border border-slate-300 px-2 py-2 text-sm" />
                <input aria-label="Audit reason" value={fields[row.id]?.reason ?? ''} onChange={(event) => setField(row.id, 'reason', event.target.value)} placeholder="Audit reason required" className="rounded border border-slate-300 px-2 py-2 text-sm" />
                <button type="button" disabled={Boolean(workingId)} onClick={() => void updateDispute(row)} className="rounded bg-slate-900 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50 sm:col-span-2">Save dispute update</button>
              </div>
            )}
            {kind === 'risk' && row.status === 'UNREVIEWED' && (
              <div className="mt-4 grid gap-2 border-t border-slate-100 pt-4 sm:grid-cols-[1fr_auto_auto]">
                <input aria-label="Risk review note" value={fields[row.id]?.note ?? ''} onChange={(event) => setField(row.id, 'note', event.target.value)} placeholder="Human review note required" className="rounded border border-slate-300 px-2 py-2 text-sm" />
                <button type="button" disabled={Boolean(workingId)} onClick={() => void reviewSignal(row, 'REVIEWED')} className="rounded bg-emerald-700 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">Mark reviewed</button>
                <button type="button" disabled={Boolean(workingId)} onClick={() => void reviewSignal(row, 'DISMISSED')} className="rounded border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 disabled:opacity-50">Dismiss signal</button>
              </div>
            )}
          </article>
        ))}
      </div>
      {kind === 'finance' && !loading && (
        <section className="mt-8 rounded-xl border border-slate-200 bg-white">
          <h2 className="border-b border-slate-200 px-4 py-3 font-semibold">Refund requests</h2>
          {!refunds.length && <p className="p-4 text-sm text-slate-500">No refund requests have been recorded.</p>}
          {refunds.map((refund) => <article key={refund.id} className="grid gap-2 border-b border-slate-100 p-4 text-xs sm:grid-cols-3">
            <p><strong>Status:</strong> {formatValue(refund.status)} · <strong>Amount:</strong> {formatValue((Number(refund.amount_paise) / 100).toFixed(2))} · {formatValue(refund.created_at)}</p>
            <p className="break-all"><strong>Payment:</strong> {formatValue(refund.payment_order_id)} · <strong>Requested by:</strong> {formatValue(refund.requested_by)} · <strong>Provider refund:</strong> {formatValue(refund.razorpay_refund_id)}</p>
            <p className="break-words"><strong>Reason:</strong> {formatValue(refund.reason)}{refund.failure_reason ? ` · ${String(refund.failure_reason)}` : ''}</p>
            {(refund.status === 'REQUESTED' || (refund.status === 'PROCESSING' && Boolean(refund.razorpay_refund_id))) && <button type="button" disabled={Boolean(workingId)} onClick={() => void processRefund(refund.id)} className="rounded bg-rose-700 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">{refund.status === 'REQUESTED' ? 'Process with Razorpay' : 'Reconcile provider status'}</button>}
            {refund.status === 'PROCESSING' && !refund.razorpay_refund_id && <p className="text-amber-800">Provider outcome is unknown. Reconcile in Razorpay dashboard; do not retry.</p>}
          </article>)}
        </section>
      )}
    </section>
  );
}
