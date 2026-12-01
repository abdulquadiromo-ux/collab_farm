import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { PackageCheck, Truck, Receipt } from 'lucide-react';
import { useApp, useSimulatedLoad, simulate } from '../../context/AppContext.jsx';
import { PageHeader, Card, Tabs, DataTable, StatusPill, Button, LinkButton, Banner, ConfirmDialog, FilterSelect, EmptyState, KpiStrip, PageSkeleton } from '../../components/ui/index.js';
import { TODAY, useCoop, trancheShort, sumBy, fmtQty, farmerName } from '../../components/coopc/helpers.js';
import { formatNaira, formatDate } from '../../utils/format.js';
import { API_BASE_URL, apiErrorMessage } from '../../utils/api.js';
import '../../styles/pages/coopc.css';

const MS_STATUSES = ['Under Review', 'Approved', 'Rejected'];
const EXPENSE_STATUSES = ['Confirmed', 'Under Reconciliation', 'Pending'];

export default function FarmingProgress() {
  const { data, user, update, toast, accessToken } = useApp();
  const { packages, packageIds, pkgById } = useCoop();
  const loading = useSimulatedLoad(350);
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') || 'milestones';
  const pkgFilter = params.get('package') || '';
  const [deliver, setDeliver] = useState(null);
  const [saving, setSaving] = useState(false);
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
  const closeDeliver = useCallback(() => setDeliver(null), []);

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

  const inputRows = useMemo(
    () => data.inputRecords
      .filter((r) => packageIds.has(r.packageId) && (!pkgFilter || r.packageId === pkgFilter))
      .map((r) => ({ ...r, pkgName: pkgById[r.packageId]?.name || '-', farmer: r.farmerName || farmerName(data, r.farmerId), deliveredLabel: r.delivered ? 'Delivered' : 'Not delivered' })),
    [data, packageIds, pkgFilter, pkgById],
  );
  const expenseRows = useMemo(
    () => data.expenses
      .filter((r) => packageIds.has(r.packageId) && (!pkgFilter || r.packageId === pkgFilter))
      .map((r) => ({ ...r, pkgName: pkgById[r.packageId]?.name || '-' })),
    [data.expenses, packageIds, pkgFilter, pkgById],
  );
  const milestoneReviewCounts = useMemo(() => ({
    pending: milestoneRows.filter((m) => m.status === 'Under Review').length,
    approved: milestoneRows.filter((m) => m.status === 'Approved').length,
    changes: milestoneRows.filter((m) => m.returned).length,
  }), [milestoneRows]);

  const refreshMilestones = () => setReloadMilestones((key) => key + 1);

  const confirmDeliver = async () => {
    setSaving(true);
    await simulate(600);
    update('inputRecords', deliver.id, { delivered: true, deliveredAt: TODAY, deliveredRecordedBy: user.name }, {
      action: 'Input delivery recorded', entityType: 'Input record',
      summary: `${deliver.item} (${fmtQty(deliver.qty, deliver.unit)}) marked delivered to ${deliver.farmer}`,
      reason: `Cooperative confirmed delivery for ${deliver.pkgName}`,
    });
    setSaving(false);
    setDeliver(null);
    toast('Delivery recorded. Attach the signed receipt as evidence on the milestone page.');
  };

  if (loading) return <PageSkeleton />;

  const milestoneColumns = [
    {
      key: 'title', header: 'Milestone', sortable: true,
      render: (m) => (<div><div className="strong">{m.title}</div><div className="cell-sub">{m.description}</div></div>),
    },
    { key: 'pkgName', header: 'Package', sortable: true },
    { key: 'trancheNo', header: 'Tranche', sortable: true, render: (m) => (m.tranche ? <div><div>{trancheShort(m.tranche)}</div><div className="cell-sub">{m.tranche.status}</div></div> : '-') },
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

  const inputColumns = [
    { key: 'item', header: 'Item', sortable: true, render: (r) => (<div><div className="strong">{r.item}</div><div className="cell-sub">{formatDate(r.date)}</div></div>) },
    { key: 'farmer', header: 'Farmer', sortable: true },
    { key: 'qty', header: 'Quantity', sortable: true, render: (r) => fmtQty(r.qty, r.unit) },
    { key: 'cost', header: 'Cost', sortable: true, render: (r) => formatNaira(r.cost) },
    { key: 'supplier', header: 'Supplier' },
    { key: 'pkgName', header: 'Package' },
    { key: 'deliveredLabel', header: 'Delivered', render: (r) => <StatusPill tone={r.delivered ? 'green' : 'amber'}>{r.delivered ? 'Yes, delivered' : 'No, not yet'}</StatusPill> },
    {
      key: 'action', header: 'Action',
      render: (r) => (r.delivered
        ? <span className="cell-sub">{r.deliveredAt ? `Recorded ${formatDate(r.deliveredAt)}` : 'Recorded'}</span>
        : <Button variant="outline-green" size="sm" onClick={() => setDeliver(r)}>Mark delivered</Button>),
    },
  ];

  const expenseColumns = [
    { key: 'date', header: 'Date', sortable: true, className: 'nowrap', render: (r) => formatDate(r.date) },
    { key: 'description', header: 'Expense', sortable: true, render: (r) => (<div><div className="strong">{r.description}</div><div className="cell-sub">{r.category}</div></div>) },
    { key: 'supplier', header: 'Paid to' },
    { key: 'pkgName', header: 'Package' },
    { key: 'amount', header: 'Amount', sortable: true, render: (r) => formatNaira(r.amount) },
    { key: 'status', header: 'Status', render: (r) => <StatusPill>{r.status}</StatusPill> },
    { key: 'ref', header: 'Reference', render: (r) => <span className="coopc-mono">{r.ref}</span> },
  ];

  const confirmed = sumBy(expenseRows.filter((r) => r.status === 'Confirmed'), (r) => r.amount);
  const reconciling = sumBy(expenseRows.filter((r) => r.status === 'Under Reconciliation'), (r) => r.amount);
  const waiting = sumBy(expenseRows.filter((r) => r.status === 'Pending'), (r) => r.amount);
  const delivered = inputRows.filter((r) => r.delivered).length;

  return (
    <div className="page coopc-page">
      <PageHeader
        title="Milestones"
        subtitle="Submit milestone evidence and follow admin decisions for your packages."
        actions={<div className="row-wrap"><FilterSelect label="Choose a package" allLabel="All packages" value={pkgFilter} options={packages.map((p) => ({ value: p.id, label: p.name }))} onChange={(v) => setParam('package', v)} /><LinkButton to="/coop/milestones/new"><PackageCheck size={16} />Submit milestone</LinkButton></div>}
      />

      <Banner tone="green" title="Why this page matters">
        Funding is released in stages (tranches). Each stage opens only when a reviewer approves the evidence for the stage before it. Photos and GPS points help, but a reviewer decides. A late report is recorded as a delay and is not treated as misconduct, and a genuine crop failure is assessed separately from fraud.
      </Banner>

      <KpiStrip columns={3} cells={[
        { icon: <Truck size={18} />, label: 'Awaiting admin review', value: milestoneReviewCounts.pending, sub: 'Evidence submitted' },
        { icon: <PackageCheck size={18} />, label: 'Approved by admin', value: milestoneReviewCounts.approved, sub: 'Approval does not release funds' },
        { icon: <Receipt size={18} />, label: 'Changes requested', value: milestoneReviewCounts.changes, sub: 'Reviewer notes are available on each milestone' },
      ]} />

      {milestonesError && <Banner tone="danger" title="Milestones unavailable">{milestonesError}<Button size="sm" variant="outline" onClick={refreshMilestones}>Try again</Button></Banner>}

      <div className="stack">
        <Tabs
          auto
          label="Farming progress sections"
          value={tab}
          onChange={(v) => setParam('tab', v === 'milestones' ? '' : v)}
          items={[
            { id: 'milestones', label: 'Milestones', count: milestoneRows.length },
            { id: 'inputs', label: 'Inputs and deliveries', count: inputRows.length },
            { id: 'expenses', label: 'Expenses', count: expenseRows.length },
          ]}
        />

        {tab === 'milestones' && (
          <DataTable
            columns={milestoneColumns}
            rows={milestoneRows}
            loading={milestonesLoading}
            searchKeys={['title', 'description', 'pkgName', 'submittedBy']}
            searchPlaceholder="Search milestones"
            filters={[
              { key: 'status', allLabel: 'All statuses', options: MS_STATUSES },
              { key: 'trancheNo', allLabel: 'All tranches', options: [1, 2, 3, 4].map((n) => ({ value: String(n), label: `Tranche ${n}` })) },
            ]}
            defaultSort={{ key: 'submittedAt', dir: 'desc' }}
            totalLabel="milestones"
            emptyTitle="No milestones yet"
            emptyText="Submit a milestone for the next tranche. The submission automatically requests disbursement review from admins."
          />
        )}

        {tab === 'inputs' && (
          <>
            <KpiStrip columns={3} cells={[
              { icon: <Truck size={18} />, label: 'Input records', value: inputRows.length, sub: 'Seeds, fertiliser and other items' },
              { icon: <PackageCheck size={18} />, label: 'Delivered', value: `${delivered} of ${inputRows.length}`, sub: 'Confirmed as received by farmers' },
              { icon: <Receipt size={18} />, label: 'Cost of undelivered items', value: formatNaira(sumBy(inputRows.filter((r) => !r.delivered), (r) => r.cost)), sub: 'Check these with the supplier' },
            ]}
            />
            <DataTable
              columns={inputColumns}
              rows={inputRows}
              searchKeys={['item', 'farmer', 'supplier', 'pkgName']}
              searchPlaceholder="Search items, farmers or suppliers"
              filters={[
                { key: 'deliveredLabel', allLabel: 'Delivered or not', options: ['Delivered', 'Not delivered'] },
              ]}
              defaultSort={{ key: 'item', dir: 'asc' }}
              totalLabel="input records"
              emptyTitle="No input records yet"
              emptyText="Seeds, fertiliser and other items recorded against farmers will appear here."
            />
          </>
        )}

        {tab === 'expenses' && (
          <>
            <Banner tone="info" title="Spent only when confirmed">
              An expense counts as spent once the financial partner confirms it and a CollabFarm admin reconciles it. Reconciling means matching our record of a payment with the partner's record, line by line.
            </Banner>
            <KpiStrip columns={3} cells={[
              { icon: <Receipt size={18} />, label: 'Confirmed spending', value: formatNaira(confirmed), sub: 'Confirmed and reconciled' },
              { icon: <Receipt size={18} />, label: 'Under reconciliation', value: formatNaira(reconciling), sub: 'Paid, waiting to be matched' },
              { icon: <Receipt size={18} />, label: 'Pending', value: formatNaira(waiting), sub: 'Recorded, not yet confirmed' },
            ]}
            />
            <DataTable
              columns={expenseColumns}
              rows={expenseRows}
              searchKeys={['description', 'category', 'supplier', 'ref']}
              searchPlaceholder="Search expenses"
              filters={[{ key: 'status', allLabel: 'All Status', options: EXPENSE_STATUSES }]}
              defaultSort={{ key: 'date', dir: 'desc' }}
              totalLabel="expenses"
              emptyTitle="No expenses yet"
              emptyText="Payments made from the package budget will appear here."
            />
          </>
        )}
      </div>

      <ConfirmDialog
        open={!!deliver}
        onClose={closeDeliver}
        onConfirm={confirmDeliver}
        loading={saving}
        tone="green"
        title="Mark this input as delivered?"
        message="Only confirm once the farmer has really received the item. A signed receipt should be added as evidence on the milestone."
        summary={deliver ? [
          ['Farmer', deliver.farmer],
          ['Item', `${deliver.item}, ${fmtQty(deliver.qty, deliver.unit)}`],
          ['Cost', formatNaira(deliver.cost)],
          ['Supplier', deliver.supplier],
          ['Approval status', 'Recorded by the cooperative. A reviewer checks it against evidence'],
        ] : undefined}
        confirmLabel="Mark delivered"
      />
    </div>
  );
}
