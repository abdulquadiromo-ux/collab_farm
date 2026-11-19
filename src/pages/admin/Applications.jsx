import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Inbox, Clock, MailQuestion, AlarmClock, ArrowRight, Timer, Check, X, PencilLine, ChevronLeft, ChevronRight } from 'lucide-react';
import { useApp, useSimulatedLoad } from '../../context/AppContext.jsx';
import { PageHeader, PageSkeleton, DataTable, StatusPill, Banner, KpiStrip, Tabs, LinkButton, Chip, Button } from '../../components/ui/index.js';
import { formatNaira, formatDate } from '../../utils/format.js';
import { slaInfo, isMaterialChange, APP_STAGES, SLA_TARGET_DAYS } from '../../components/adma/helpers.js';
import { API_BASE_URL, apiErrorMessage } from '../../utils/api.js';
import { ReasonDialog } from '../../components/adma/Dialogs.jsx';
import '../../styles/pages/adma.css';

export default function Applications() {
  const { data, user, accessToken, toast } = useApp();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const loading = useSimulatedLoad(350);
  const [pendingPackages, setPendingPackages] = useState([]);
  const [pendingMeta, setPendingMeta] = useState({ page: 1, page_size: 12, total: 0, total_pages: 0 });
  const [pendingLoading, setPendingLoading] = useState(false);
  const [pendingError, setPendingError] = useState('');
  const [packageReview, setPackageReview] = useState(null);
  const [reviewBusy, setReviewBusy] = useState(false);
  const stage = APP_STAGES.includes(params.get('stage')) ? params.get('stage') : 'All';

  const rows = useMemo(() => data.applications.map((a) => {
    const pkg = data.packages.find((p) => p.id === a.packageId);
    const coop = data.cooperatives.find((c) => c.id === a.coopId);
    return {
      ...a, pkg, coop, sla: slaInfo(a), material: isMaterialChange(a, pkg),
      pkgName: pkg?.name || a.packageId, coopName: coop?.name || a.coopId,
      text: `${pkg?.name || ''} ${coop?.name || ''} ${a.id} ${a.packageId} ${a.type}`,
    };
  }), [data.applications, data.packages, data.cooperatives]);

  const countOf = (st) => rows.filter((r) => r.stage === st).length;
  const tabs = [{ id: 'All', label: 'All', count: rows.length }, ...APP_STAGES.map((s) => ({ id: s, label: s, count: countOf(s) }))];
  const shown = stage === 'All' ? rows : rows.filter((r) => r.stage === stage);
  const overdue = rows.filter((r) => r.sla.state === 'overdue').length;
  const setStage = (id) => setParams(id === 'All' ? {} : { stage: id }, { replace: true });

  const loadPendingPackages = async (page = pendingMeta.page) => {
    if (!accessToken) { setPendingError('Sign in with an admin account to load packages awaiting review.'); return; }
    setPendingLoading(true); setPendingError('');
    try {
      const response = await fetch(`${API_BASE_URL}/admin/packages/pending?page=${page}&page_size=12`, {
        headers: { Authorization: `Bearer ${accessToken}`, Accept: 'application/json' },
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(apiErrorMessage(payload, 'Could not load packages awaiting review.'));
      setPendingPackages(Array.isArray(payload.items) ? payload.items : []);
      setPendingMeta({ page: payload.page || page, page_size: payload.page_size || 12, total: payload.total || 0, total_pages: payload.total_pages || 0 });
    } catch (error) { setPendingError(error.message || 'Could not load packages awaiting review.'); }
    finally { setPendingLoading(false); }
  };

  useEffect(() => { loadPendingPackages(1); }, [accessToken]);

  const submitPackageReview = async (note) => {
    if (!packageReview || !accessToken) return;
    setReviewBusy(true);
    try {
      const response = await fetch(`${API_BASE_URL}/admin/packages/${encodeURIComponent(packageReview.item.id)}/review`, {
        method: 'PATCH', headers: { Authorization: `Bearer ${accessToken}`, Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: packageReview.action, note: note.trim() || null, changes: null }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(apiErrorMessage(payload, 'Could not submit the package review.'));
      const labels = { APPROVE: 'approved', REJECT: 'rejected', PROPOSE_EDITS: 'returned with proposed edits' };
      toast(`Package ${labels[packageReview.action]}.`);
      const reviewedId = packageReview.item.id;
      setPackageReview(null);
      setPendingPackages((current) => current.filter((item) => item.id !== reviewedId));
      setPendingMeta((current) => ({ ...current, total: Math.max(0, current.total - 1) }));
      // Keep the decision responsive while the API refreshes the queue in the background.
      loadPendingPackages(pendingMeta.page);
    } catch (error) { toast(error.message || 'Could not submit the package review.', 'error'); }
    finally { setReviewBusy(false); }
  };

  const packageReviewCopy = {
    APPROVE: ['Approve', 'Approve package', 'green', 'Confirm that this package meets the review requirements.'],
    REJECT: ['Reject', 'Reject package', 'danger', 'Record why this package is not accepted.'],
    PROPOSE_EDITS: ['Propose edits for', 'Send edit proposal', 'amber', 'Tell the cooperative what should be changed.'],
  };

  if (loading) return <PageSkeleton />;

  const columns = [
    {
      key: 'pkgName', header: 'Application', sortable: true,
      render: (r) => (
        <div>
          <div className="strong">{r.pkgName}</div>
          <div className="cell-sub">{r.coopName}</div>
          <div className="cell-sub adma-nowrap">{r.id} {r.material && <Chip bg="#fffaeb" fg="#dc6803" border="#f8cd42">Material change</Chip>}</div>
        </div>
      ),
    },
    { key: 'type', header: 'Type', sortable: true, render: (r) => <span className="adma-role">{r.type}</span> },
    { key: 'amount', header: 'Amount', align: 'right', sortable: true, render: (r) => <strong>{formatNaira(r.amount)}</strong> },
    { key: 'submittedAt', header: 'Submitted', sortable: true, render: (r) => <span className="adma-nowrap">{formatDate(r.submittedAt)}</span> },
    {
      key: 'sla', header: 'Age and target', sortable: true, sortValue: (r) => (r.sla.state === 'closed' || r.sla.state === 'waiting' ? -1 : r.sla.days),
      render: (r) => <span className={`adma-sla adma-sla--${r.sla.state}`}><Timer size={14} aria-hidden="true" />{r.sla.label}</span>,
    },
    { key: 'stage', header: 'Stage', sortable: true, render: (r) => <StatusPill>{r.stage}</StatusPill> },
    {
      key: 'reviewer', header: 'Reviewer', sortable: true,
      render: (r) => (
        <div>
          <div>{r.reviewer || <span className="muted">Unassigned</span>}{r.reviewer === user.name && <span className="adma-you"> (you)</span>}</div>
          {r.secondApprover && <div className="cell-sub">Second: {r.secondApprover}</div>}
        </div>
      ),
    },
    { key: 'go', header: '', align: 'right', render: (r) => <LinkButton to={`/admin/applications/${r.id}`} variant="outline" size="sm" onClick={(e) => e.stopPropagation()}>{['Approved', 'Rejected'].includes(r.stage) ? 'View' : 'Review'} <ArrowRight size={14} /></LinkButton> },
  ];

  return (
    <div className="page adma-page">
      <PageHeader
        title="Project applications"
        subtitle="Funding applications and budget changes from cooperatives. Nothing opens for funding until it is reviewed here."
      />

      <KpiStrip
        cells={[
          { icon: <Inbox size={18} />, label: 'Submitted', value: countOf('Submitted'), sub: 'Waiting for a reviewer' },
          { icon: <Clock size={18} />, label: 'Under review', value: countOf('Under Review'), sub: 'A reviewer is working on it' },
          { icon: <MailQuestion size={18} />, label: 'Changes requested', value: countOf('Changes Requested'), sub: 'Waiting for the cooperative' },
          { icon: <AlarmClock size={18} />, label: 'Past review target', value: overdue, sub: `Target is ${SLA_TARGET_DAYS} days (illustrative)` },
        ]}
      />

      <section className="stack" aria-labelledby="pending-package-reviews-title" style={{ marginBottom: 24 }}>
        <div className="row-wrap" style={{ justifyContent: 'space-between' }}>
          <div><h2 id="pending-package-reviews-title" style={{ margin: 0 }}>Packages pending admin review</h2><p className="small muted">Live package submissions awaiting a decision.</p></div>
          <span className="small muted">{pendingMeta.total} pending</span>
        </div>
        {pendingError && <Banner tone="danger" title="Pending packages unavailable">{pendingError}<Button size="sm" variant="outline" onClick={() => loadPendingPackages(pendingMeta.page)}>Try again</Button></Banner>}
        <div className="table-card"><div className="table-wrap"><table className="data-table">
          <thead><tr><th>Package</th><th>Cooperative</th><th>Funding amount</th><th>Category</th><th>Submitted</th><th>Status</th><th style={{ textAlign: 'right' }}>Review</th></tr></thead>
          <tbody>{pendingLoading && pendingPackages.length === 0 ? <tr><td colSpan="7">Loading packages pending review…</td></tr> : pendingPackages.map((item) => <tr key={item.id}>
            <td><div className="strong">{item.title || 'Untitled package'}</div><div className="cell-sub">{item.package_type || '—'}</div></td>
            <td><div>{item.cooperative_name || '—'}</div><div className="cell-sub">{item.cooperative_verification_status || ''}</div></td>
            <td><strong>{Number.isFinite(Number(item.fund_amount)) ? formatNaira(Number(item.fund_amount)) : '—'}</strong></td>
            <td>{item.category || '—'}</td><td>{item.created_at ? formatDate(item.created_at) : item.submitted_at ? formatDate(item.submitted_at) : '—'}</td>
            <td><StatusPill>{item.review_status || item.status || 'Pending'}</StatusPill></td>
            <td style={{ textAlign: 'right' }}><div className="row-wrap" style={{ justifyContent: 'flex-end', gap: 6 }}>
              <Button size="sm" onClick={() => setPackageReview({ item, action: 'APPROVE' })}><Check size={14} />Approve</Button>
              <Button size="sm" variant="outline" onClick={() => setPackageReview({ item, action: 'PROPOSE_EDITS' })}><PencilLine size={14} />Propose edits</Button>
              <Button size="sm" variant="danger-outline" onClick={() => setPackageReview({ item, action: 'REJECT' })}><X size={14} />Reject</Button>
            </div></td>
          </tr>)}{!pendingLoading && !pendingError && pendingPackages.length === 0 && <tr><td colSpan="7" className="muted">No packages are pending admin review.</td></tr>}</tbody>
        </table></div>{pendingMeta.total_pages > 1 && <div className="pagination-bar"><span className="muted">Page {pendingMeta.page} of {pendingMeta.total_pages}</span><div className="row-wrap"><Button size="sm" variant="outline" disabled={pendingLoading || pendingMeta.page <= 1} onClick={() => loadPendingPackages(pendingMeta.page - 1)}><ChevronLeft size={14} />Previous</Button><Button size="sm" variant="outline" disabled={pendingLoading || pendingMeta.page >= pendingMeta.total_pages} onClick={() => loadPendingPackages(pendingMeta.page + 1)}>Next<ChevronRight size={14} /></Button></div></div>}</div>
      </section>

      <ReasonDialog
        open={!!packageReview} onClose={() => !reviewBusy && setPackageReview(null)} onConfirm={submitPackageReview}
        title={`${packageReview ? packageReviewCopy[packageReview.action][0] : ''} ${packageReview?.item?.title || 'package'}?`}
        message={packageReview ? packageReviewCopy[packageReview.action][3] : ''}
        summary={packageReview ? [['Cooperative', packageReview.item.cooperative_name || '—'], ['Funding amount', formatNaira(Number(packageReview.item.fund_amount) || 0)]] : undefined}
        label="Review note" placeholder={packageReview?.action === 'APPROVE' ? 'Add an optional note.' : 'Explain the decision and next steps.'}
        required={packageReview?.action !== 'APPROVE'} minLength={10}
        confirmLabel={packageReview ? packageReviewCopy[packageReview.action][1] : 'Confirm'} tone={packageReview ? packageReviewCopy[packageReview.action][2] : 'green'}
      />

      <Banner tone="info" title="Two people for a material change">
        A budget change that moves money between lines or changes the total after approval is a material change. It needs a second reviewer who is not the first reviewer. Approval is a decision to proceed, not a guarantee of success or returns.
      </Banner>

      <Tabs items={tabs} value={stage} onChange={setStage} label="Application stage" auto />

      <DataTable
        key={stage}
        rows={shown}
        columns={columns}
        rowKey="id"
        pageSize={10}
        searchKeys={['text']}
        searchPlaceholder="Search by project, cooperative or reference"
        totalLabel="applications"
        onRowClick={(r) => navigate(`/admin/applications/${r.id}`)}
        defaultSort={{ key: 'sla', dir: 'desc' }}
        emptyTitle={stage === 'All' ? 'No applications yet' : `Nothing in ${stage}`}
        emptyText="Applications appear here when a cooperative submits a funding request or a budget change."
        filters={[
          { key: 'type', allLabel: 'All types', options: ['Funding application', 'Budget change'] },
          { key: 'coopName', allLabel: 'All cooperatives', options: [...new Set(rows.map((r) => r.coopName))].sort() },
          { key: 'sla', allLabel: 'Any age', options: [{ value: 'overdue', label: 'Past target' }, { value: 'due', label: 'Due soon' }, { value: 'ok', label: 'Within target' }, { value: 'waiting', label: 'Waiting on cooperative' }], match: (r, v) => r.sla.state === v },
          { key: 'reviewer', allLabel: 'Any reviewer', options: [{ value: 'me', label: 'Assigned to me' }, { value: 'none', label: 'Unassigned' }, { value: 'other', label: 'Assigned to someone else' }], match: (r, v) => (v === 'me' ? r.reviewer === user.name : v === 'none' ? !r.reviewer : !!r.reviewer && r.reviewer !== user.name) },
        ]}
      />
    </div>
  );
}
