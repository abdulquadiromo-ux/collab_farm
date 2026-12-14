import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { PackageCheck, Truck, Receipt } from 'lucide-react';
import { useApp, useSimulatedLoad } from '../../context/AppContext.jsx';
import { PageHeader, DataTable, StatusPill, Button, LinkButton, Banner, FilterSelect, KpiStrip, PageSkeleton } from '../../components/ui/index.js';
import { useCoop, trancheShort } from '../../components/coopc/helpers.js';
import { formatDate } from '../../utils/format.js';
import { API_BASE_URL, apiErrorMessage } from '../../utils/api.js';
import '../../styles/pages/coopc.css';

const MS_STATUSES = ['Under Review', 'Approved', 'Rejected'];

export default function FarmingProgress() {
  const { accessToken } = useApp();
  const { packages, pkgById } = useCoop();
  const loading = useSimulatedLoad(350);
  const [params, setParams] = useSearchParams();
  const pkgFilter = params.get('package') || '';
  const [apiMilestones, setApiMilestones] = useState([]);
  const [milestonesLoading, setMilestonesLoading] = useState(true);
  const [milestonesError, setMilestonesError] = useState('');
  const [reloadMilestones, setReloadMilestones] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const load = async () => {
      setMilestonesLoading(true); setMilestonesError('');
      if (!accessToken) { setMilestonesError('Sign in again to load your cooperative milestones.'); setMilestonesLoading(false); return; }
      const query = new URLSearchParams({ page: '1', page_size: '100' });
      if (pkgFilter) query.set('package_id', pkgFilter);
      try {
        const response = await fetch(`${API_BASE_URL}/disbursements/milestones?${query}`, { headers: { Authorization: `Bearer ${accessToken}`, Accept: 'application/json' }, signal: controller.signal });
        const payload = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(apiErrorMessage(payload, 'Could not load milestones.'));
        setApiMilestones(Array.isArray(payload.items) ? payload.items : []);
      } catch (error) { if (error.name !== 'AbortError') { setApiMilestones([]); setMilestonesError(error.message || 'Could not load milestones.'); } }
      finally { if (!controller.signal.aborted) setMilestonesLoading(false); }
    };
    load();
    return () => controller.abort();
  }, [accessToken, pkgFilter, reloadMilestones]);

  const setParam = (key, value) => setParams((p) => {
    const n = new URLSearchParams(p);
    if (value) n.set(key, value); else n.delete(key);
    return n;
  }, { replace: true });

  const milestoneRows = useMemo(() => apiMilestones.map((m) => {
    const rawStatus = String(m.status || '').toUpperCase();
    const status = rawStatus === 'APPROVED' || m.is_approved ? 'Approved' : rawStatus === 'REJECTED' ? 'Rejected' : rawStatus === 'PENDING' || rawStatus === 'UNDER_REVIEW' ? 'Under Review' : rawStatus.replaceAll('_', ' ');
    const packageId = m.package_id || m.packageId;
    const evidence = (m.evidence || []).map((ev, index) => ({
      ...ev, id: ev.id || `${m.id}-evidence-${index}`, name: ev.file_name || ev.filename || ev.name || ev.url || `Evidence ${index + 1}`,
      type: ev.content_type || ev.type || 'Submitted evidence', uploadedBy: ev.uploaded_by_name || m.submitted_by_name || 'Cooperative', uploadedAt: ev.created_at || m.created_at,
      verified: status === 'Approved',
    }));
    return {
      ...m, packageId, status, title: m.title || 'Milestone', description: m.description || '', pkgName: m.package_title || pkgById[packageId]?.name || 'Package',
      tranche: { number: m.tranche_number, name: m.tranche_name, status, amount: m.tranche_amount },
      trancheNo: String(m.tranche_number || ''), dueDate: null, evidence, evidenceCount: evidence.length, returned: rawStatus === 'REJECTED',
      reviewNotes: m.review_note || '', reviewedBy: m.reviewed_by_name || '', submittedBy: m.submitted_by_name || '', submittedAt: m.created_at || null,
    };
  }), [apiMilestones, pkgById]);

  const milestoneReviewCounts = useMemo(() => ({
    pending: milestoneRows.filter((m) => m.status === 'Under Review').length,
    approved: milestoneRows.filter((m) => m.status === 'Approved').length,
    changes: milestoneRows.filter((m) => m.returned).length,
  }), [milestoneRows]);

  const refreshMilestones = () => setReloadMilestones((key) => key + 1);

  if (loading) return <PageSkeleton />;

  const milestoneColumns = [
    {
      key: 'title', header: 'Milestone', sortable: true,
      render: (m) => (<div><div className="strong">{m.title}</div><div className="cell-sub">{m.description}</div></div>),
    },
    { key: 'pkgName', header: 'Package', sortable: true },
    { key: 'trancheNo', header: 'Installment', sortable: true, render: (m) => (m.tranche ? <div><div>{trancheShort(m.tranche)}</div><div className="cell-sub">{m.tranche.status}</div></div> : '-') },
    { key: 'submittedAt', header: 'Submitted', sortable: true, className: 'nowrap', render: (m) => m.submittedAt ? formatDate(m.submittedAt) : '—' },
    { key: 'status', header: 'Status', render: (m) => (<div className="stack-sm" style={{ alignItems: 'flex-start', gap: 4 }}><StatusPill>{m.status}</StatusPill>{m.returned && <span className="cell-sub">Returned for changes</span>}</div>) },
    { key: 'adminDecision', header: 'Admin review', render: (m) => {
      const decision = m.status === 'Approved' ? 'Approved' : m.returned ? 'Changes requested' : m.status === 'Under Review' ? 'In review' : 'Not submitted';
      return <div><StatusPill>{decision}</StatusPill>{m.reviewedBy && <div className="cell-sub">By {m.reviewedBy}</div>}{m.reviewNotes && <div className="cell-sub admb-clamp">{m.reviewNotes}</div>}</div>;
    } },
    { key: 'evidenceCount', header: 'Evidence', sortable: true, align: 'center', render: (m) => `${m.evidenceCount} ${m.evidenceCount === 1 ? 'file' : 'files'}` },
    { key: 'submittedBy', header: 'Submitted by', render: (m) => m.submittedBy || <span className="muted">Not submitted</span> },
    {
      key: 'action', header: 'Action',
      render: (m) => (['Approved', 'Under Review'].includes(m.status)
        ? <LinkButton variant="outline" size="sm" to={`/coop/milestones/${m.id}`}>View</LinkButton>
        : <LinkButton variant="outline-green" size="sm" to={`/coop/milestones/${m.id}`}>{m.returned ? 'Resubmit evidence' : 'View milestone'}</LinkButton>),
    },
  ];

  return (
    <div className="page coopc-page">
      <PageHeader
        title="Milestones"
        subtitle="Submit milestone evidence and follow admin decisions for your packages."
        actions={<div className="row-wrap"><FilterSelect label="Choose a package" allLabel="All packages" value={pkgFilter} options={packages.map((p) => ({ value: p.id, label: p.name }))} onChange={(v) => setParam('package', v)} /><LinkButton to="/coop/milestones/new"><PackageCheck size={16} />Submit milestone</LinkButton></div>}
      />

      <KpiStrip columns={3} cells={[
        { icon: <Truck size={18} />, label: 'Awaiting admin review', value: milestoneReviewCounts.pending, sub: 'Evidence submitted' },
        { icon: <PackageCheck size={18} />, label: 'Approved by admin', value: milestoneReviewCounts.approved, sub: 'Approval does not release funds' },
        { icon: <Receipt size={18} />, label: 'Changes requested', value: milestoneReviewCounts.changes, sub: 'Reviewer notes are available on each milestone' },
      ]} />

      {milestonesError && <Banner tone="danger" title="Milestones unavailable">{milestonesError}<Button size="sm" variant="outline" onClick={refreshMilestones}>Try again</Button></Banner>}

      <DataTable
        columns={milestoneColumns}
        rows={milestoneRows}
        loading={milestonesLoading}
        searchKeys={['title', 'description', 'pkgName', 'submittedBy']}
        searchPlaceholder="Search milestones"
        filters={[
          { key: 'status', allLabel: 'All statuses', options: MS_STATUSES },
          { key: 'trancheNo', allLabel: 'All installments', options: [1, 2, 3].map((n) => ({ value: String(n), label: `Installment ${n}` })) },
        ]}
        defaultSort={{ key: 'submittedAt', dir: 'desc' }}
        totalLabel="milestones"
        emptyTitle="No milestones yet"
        emptyText="Submit a milestone for the next installment. The submission automatically requests disbursement review from admins."
      />
    </div>
  );
}
