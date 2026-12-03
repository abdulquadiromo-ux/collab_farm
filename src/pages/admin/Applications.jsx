import { useEffect, useMemo, useState } from 'react';
import { Check, X, Eye, ChevronLeft, ChevronRight, Package, Clock3, CircleCheck, CircleX } from 'lucide-react';
import { useApp, useSimulatedLoad } from '../../context/AppContext.jsx';
import { PageHeader, PageSkeleton, DataTable, StatusPill, Banner, Button, Modal, KpiStrip } from '../../components/ui/index.js';
import { formatNaira, formatDate } from '../../utils/format.js';
import { API_BASE_URL, apiErrorMessage } from '../../utils/api.js';
import PackageDetails, {
  EDITABLE_PACKAGE_FIELDS,
  formatCategory,
  formatPackageStatus,
  formatPackageType,
} from '../../components/adma/PackageDetails.jsx';
import '../../styles/pages/adma.css';

export default function Applications() {
  const { data, accessToken, toast } = useApp();
  const loading = useSimulatedLoad(350);
  const [pendingPackages, setPendingPackages] = useState([]);
  const [apiPackages, setApiPackages] = useState([]);
  const [pendingMeta, setPendingMeta] = useState({ page: 1, page_size: 12, total: 0, total_pages: 0 });
  const [pendingLoading, setPendingLoading] = useState(false);
  const [pendingError, setPendingError] = useState('');
  const [packageDetail, setPackageDetail] = useState(null);
  const [packageDraft, setPackageDraft] = useState(null);
  const [packageNote, setPackageNote] = useState('');
  const [packageDecisionBusy, setPackageDecisionBusy] = useState(false);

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

  const allPackages = useMemo(() => {
    const coopName = (pkg) => pkg.cooperative_name || data.cooperatives.find((c) => c.id === (pkg.cooperative_id || pkg.coopId))?.name || '—';
    const source = [...apiPackages, ...pendingPackages, ...data.packages];
    const seen = new Set();
    return source.filter((pkg) => pkg?.id && !seen.has(String(pkg.id)) && seen.add(String(pkg.id))).map((pkg) => {
      const formattedStatus = formatPackageStatus(pkg.review_status || pkg.current_status || pkg.status || 'Unknown');
      return {
        ...pkg,
        apiPayload: pkg.apiPayload || pkg,
        coopName: coopName(pkg),
        name: pkg.title || pkg.name || 'Untitled package',
        category: pkg.category ? formatCategory(pkg.category) : '—',
        status: formattedStatus,
        amount: Number(pkg.fund_amount ?? pkg.amount) || 0,
        search: `${pkg.title || pkg.name || ''} ${coopName(pkg)} ${pkg.category || ''} ${formattedStatus} ${pkg.id}`,
      };
    });
  }, [data.packages, apiPackages, data.cooperatives, pendingPackages]);

  useEffect(() => { loadPendingPackages(1); }, [accessToken]);
  useEffect(() => {
    if (!accessToken) return undefined;
    const controller = new AbortController();
    fetch(`${API_BASE_URL}/packages/`, { headers: { Authorization: `Bearer ${accessToken}`, Accept: 'application/json' }, signal: controller.signal })
      .then(async (response) => {
        const payload = await response.json().catch(() => null);
        if (!response.ok) throw new Error(apiErrorMessage(payload, 'Could not load all packages.'));
        const list = Array.isArray(payload) ? payload : Array.isArray(payload?.items) ? payload.items : [];
        setApiPackages(list.map((item) => ({ ...item, __apiBacked: true })));
      })
      .catch(() => { if (!controller.signal.aborted) setApiPackages([]); });
    return () => controller.abort();
  }, [accessToken]);

  const decidePackage = async (action) => {
    if (!packageDetail || !accessToken) return;
    if (['REJECT', 'PROPOSE_EDITS'].includes(action) && packageNote.trim().length < 10) { toast(`Add a note of at least 10 characters to ${action === 'REJECT' ? 'explain the rejection' : 'describe the requested changes'}.`, 'error'); return; }
    setPackageDecisionBusy(true);
    try {
      const original = packageDetail.apiPayload || packageDetail;
      const packageValue = (...keys) => {
        for (const key of keys) {
          if (packageDraft[key] !== undefined && packageDraft[key] !== null) return packageDraft[key];
          if (original[key] !== undefined && original[key] !== null) return original[key];
        }
        return null;
      };
      // The review endpoint validates `changes` as a full package payload, even
      // when the reviewer only wants to approve the existing values.
      const packageChanges = {
        title: packageValue('title', 'name'),
        package_type: packageValue('package_type', 'tier'),
        category: packageValue('category'),
        fund_amount: packageValue('fund_amount', 'amount'),
        start_date: packageValue('start_date', 'startDate'),
        end_date: packageValue('end_date', 'endDate'),
        funding_closes_on: packageValue('funding_closes_on', 'closing_date', 'closingDate'),
        minimum_funding_target: packageValue('minimum_funding_target', 'min_target', 'minTarget'),
        maximum_investment: packageValue('maximum_investment', 'max_investment', 'maxInvestment'),
        minimum_investment: packageValue('minimum_investment', 'min_investment', 'minInvestment'),
        expected_output: packageValue('expected_output', 'expectedOutput'),
        expected_return_min: packageValue('expected_return_min', 'return_low', 'returnLow'),
        expected_return_max: packageValue('expected_return_max', 'return_high', 'returnHigh'),
        farming_cycle: packageValue('farming_cycle', 'farmingCycle'),
        short_description: packageValue('short_description', 'description'),
        tenure_months: packageValue('tenure_months', 'tenureMonths'),
        expected_roi: packageValue('expected_roi', 'expected_roi_pct', 'expectedRoiPct'),
        cooperative_share: packageValue('cooperative_share', 'cooperative_share_pct', 'cooperativeShare', 'coopSharePct'),
        whats_included: packageValue('whats_included', 'budget'),
        farmers: packageValue('farmers', 'assigned_farmers'),
      };
      const editableChanges = Object.fromEntries(Object.entries(packageDraft)
        .filter(([key, value]) => EDITABLE_PACKAGE_FIELDS.has(key) && JSON.stringify(value) !== JSON.stringify(original[key])));
      const changes = Object.keys(editableChanges).length || action === 'PROPOSE_EDITS' ? packageChanges : null;
      const response = await fetch(`${API_BASE_URL}/admin/packages/${encodeURIComponent(packageDetail.id)}/review`, {
        method: 'PATCH', headers: { Authorization: `Bearer ${accessToken}`, Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, note: packageNote.trim() || null, changes }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(apiErrorMessage(payload, 'Could not submit the package review.'));
      const reviewedPackage = payload.data || payload;
      setApiPackages((current) => {
        const exists = current.some((item) => String(item.id) === String(packageDetail.id));
        return exists
          ? current.map((item) => String(item.id) === String(packageDetail.id) ? { ...item, ...reviewedPackage } : item)
          : [{ ...reviewedPackage, __apiBacked: true }, ...current];
      });
      toast(action === 'APPROVE' ? 'Package approved.' : action === 'REJECT' ? 'Package rejected.' : 'Changes requested from the cooperative.');
      setPendingPackages((current) => current.filter((item) => String(item.id) !== String(packageDetail.id)));
      setPendingMeta((current) => ({ ...current, total: Math.max(0, current.total - 1) }));
      setPackageDetail(null); setPackageDraft(null); setPackageNote('');
      loadPendingPackages(pendingMeta.page);
    } catch (error) { toast(error.message || 'Could not submit the package review.', 'error'); }
    finally { setPackageDecisionBusy(false); }
  };

  const openPackage = async (pkg, editable = false) => {
    setPackageDetail({ ...pkg, __editable: editable });
    setPackageDraft({ ...(pkg.apiPayload || pkg) });
    setPackageNote('');
    if (pkg.__apiBacked) {
      try {
        const response = await fetch(`${API_BASE_URL}/packages/${encodeURIComponent(pkg.id)}`, { headers: { Authorization: `Bearer ${accessToken}`, Accept: 'application/json' } });
        const payload = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(apiErrorMessage(payload, 'Could not load the complete package details.'));
        setPackageDetail((current) => current?.id === pkg.id ? { ...current, ...payload, __editable: editable } : current);
        setPackageDraft({ ...payload });
      } catch (error) { toast(error.message || 'Could not load the complete package details.', 'error'); }
    }
  };

  const pendingIds = new Set(pendingPackages.map((p) => String(p.id)));
  const isPendingPackage = (pkg) => pendingIds.has(String(pkg.id)) || ['PENDING', 'PENDING_ADMIN', 'SUBMITTED', 'UNDER_REVIEW'].includes(String(pkg.review_status || pkg.current_status || pkg.status || '').toUpperCase());
  const statusOf = (pkg) => String(pkg.review_status || pkg.current_status || pkg.status || '').toUpperCase().replace(/[\s-]+/g, '_');
  const packageSummary = [
    { icon: <Package size={18} />, label: 'Total packages', value: allPackages.length, sub: 'All cooperative packages' },
    { icon: <Clock3 size={18} />, label: 'Pending review', value: allPackages.filter(isPendingPackage).length, sub: 'Awaiting an admin decision' },
    { icon: <CircleCheck size={18} />, label: 'Approved', value: allPackages.filter((pkg) => ['APPROVED', 'APPROVED_ADMIN', 'APPROVED_BY_ADMIN', 'OPEN_FOR_FUNDING', 'ACTIVE'].includes(statusOf(pkg))).length, sub: 'Approved packages' },
    { icon: <CircleX size={18} />, label: 'Rejected', value: allPackages.filter((pkg) => statusOf(pkg) === 'REJECTED').length, sub: 'Rejected packages' },
  ];

  if (loading) return <PageSkeleton />;

  return (
    <div className="page adma-page">
      <PageHeader
        title="Cooperative packages"
        subtitle="Review package submissions and browse packages created by cooperatives."
      />

      <KpiStrip cells={packageSummary} />

      <section className="stack" aria-labelledby="pending-package-reviews-title" style={{ marginBottom: 24 }}>
        <div className="row-wrap" style={{ justifyContent: 'space-between' }}>
          <div><h2 id="pending-package-reviews-title" style={{ margin: 0 }}>Packages pending admin review</h2><p className="small muted">Live package submissions awaiting a decision.</p></div>
          <span className="small muted">{pendingMeta.total} pending</span>
        </div>
        {pendingError && <Banner tone="danger" title="Pending packages unavailable">{pendingError}<Button size="sm" variant="outline" onClick={() => loadPendingPackages(pendingMeta.page)}>Try again</Button></Banner>}
        <div className="table-card"><div className="table-wrap"><table className="data-table">
          <thead><tr><th>Package</th><th>Cooperative</th><th>Funding amount</th><th>Category</th><th>Submitted</th><th>Status</th><th style={{ textAlign: 'right' }}>Review</th></tr></thead>
          <tbody>{pendingLoading && pendingPackages.length === 0 ? <tr><td colSpan="7">Loading packages pending review…</td></tr> : pendingPackages.map((item) => <tr key={item.id}>
            <td><div className="strong">{item.title || 'Untitled package'}</div><div className="cell-sub">{item.package_type ? formatPackageType(item.package_type) : '—'}</div></td>
            <td><div>{item.cooperative_name || '—'}</div><div className="cell-sub">{item.cooperative_verification_status ? formatPackageStatus(item.cooperative_verification_status) : ''}</div></td>
            <td><strong>{Number.isFinite(Number(item.fund_amount)) ? formatNaira(Number(item.fund_amount)) : '—'}</strong></td>
            <td>{item.category ? formatCategory(item.category) : '—'}</td><td>{item.created_at ? formatDate(item.created_at) : item.submitted_at ? formatDate(item.submitted_at) : '—'}</td>
            <td><StatusPill>{formatPackageStatus(item.review_status || item.status || 'Pending')}</StatusPill></td>
            <td style={{ textAlign: 'right' }}><Button size="sm" onClick={() => openPackage(item, true)}><Eye size={14} />View and review</Button></td>
          </tr>)}{!pendingLoading && !pendingError && pendingPackages.length === 0 && <tr><td colSpan="7" className="muted">No packages are pending admin review.</td></tr>}</tbody>
        </table></div>{pendingMeta.total_pages > 1 && <div className="pagination-bar"><span className="muted">Page {pendingMeta.page} of {pendingMeta.total_pages}</span><div className="row-wrap"><Button size="sm" variant="outline" disabled={pendingLoading || pendingMeta.page <= 1} onClick={() => loadPendingPackages(pendingMeta.page - 1)}><ChevronLeft size={14} />Previous</Button><Button size="sm" variant="outline" disabled={pendingLoading || pendingMeta.page >= pendingMeta.total_pages} onClick={() => loadPendingPackages(pendingMeta.page + 1)}>Next<ChevronRight size={14} /></Button></div></div>}</div>
      </section>

      <section className="stack" aria-labelledby="all-packages-title" style={{ marginBottom: 24 }}>
        <div className="row-wrap" style={{ justifyContent: 'space-between' }}>
          <div><h2 id="all-packages-title" style={{ margin: 0 }}>All packages</h2><p className="small muted">Browse and filter packages. Open any package to see its full details.</p></div>
          <span className="small muted">{allPackages.length} packages</span>
        </div>
        <DataTable
          rows={allPackages}
          columns={[
            { key: 'name', header: 'Package', sortable: true, render: (r) => <div className="strong">{r.name}</div> },
            { key: 'coopName', header: 'Cooperative', sortable: true },
            { key: 'amount', header: 'Funding amount', align: 'left', sortable: true, render: (r) => <strong>{formatNaira(r.amount)}</strong> },
            { key: 'category', header: 'Category', sortable: true, render: (r) => formatCategory(r.category) },
            { key: 'status', header: 'Status', sortable: true, render: (r) => <StatusPill>{formatPackageStatus(r.status)}</StatusPill> },
            { key: 'view', header: '', align: 'right', render: (r) => <Button size="sm" variant="outline" onClick={(e) => { e.stopPropagation(); openPackage(r, isPendingPackage(r)); }}><Eye size={14} />View</Button> },
          ]}
          rowKey="id" pageSize={10} searchKeys={['search']} searchPlaceholder="Search packages or cooperatives" totalLabel="packages"
          onRowClick={(r) => openPackage(r, isPendingPackage(r))}
          filters={[
            { key: 'category', allLabel: 'All categories', options: [...new Set(allPackages.map((p) => p.category).filter((x) => x !== '—'))].sort().map((value) => ({ value, label: formatCategory(value) })) },
            { key: 'coopName', allLabel: 'All cooperatives', options: [...new Set(allPackages.map((p) => p.coopName).filter((x) => x !== '—'))].sort() },
            { key: 'status', allLabel: 'All statuses', options: [...new Set(allPackages.map((p) => p.status))].sort() },
          ]}
          emptyTitle="No packages yet" emptyText="Packages will appear here when cooperatives create them."
        />
      </section>

      <Modal
        open={!!packageDetail}
        wide
        onClose={() => { if (!packageDecisionBusy) { setPackageDetail(null); setPackageDraft(null); } }}
        title={packageDetail ? `${packageDetail.title || packageDetail.name || 'Package'} · package details` : 'Package details'}
        footer={packageDetail?.__editable ? (
          <>
            <Button variant="outline" loading={packageDecisionBusy} onClick={() => decidePackage('PROPOSE_EDITS')}>Request changes</Button>
            <Button variant="danger-outline" loading={packageDecisionBusy} onClick={() => decidePackage('REJECT')}><X size={14} />Reject</Button>
            <Button loading={packageDecisionBusy} onClick={() => decidePackage('APPROVE')}><Check size={14} />Approve</Button>
          </>
        ) : (
          <Button variant="outline" onClick={() => { setPackageDetail(null); setPackageDraft(null); }}>Close</Button>
        )}
      >
        {packageDetail && packageDraft && (
          <PackageDetails
            record={packageDetail}
            draft={packageDraft}
            editable={packageDetail.__editable}
            onDraftChange={(key, value) => setPackageDraft((current) => ({ ...current, [key]: value }))}
            note={packageNote}
            onNoteChange={setPackageNote}
          />
        )}
      </Modal>

    </div>
  );
}
