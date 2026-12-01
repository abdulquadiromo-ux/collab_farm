import { useEffect, useMemo, useState } from 'react';
import { Check, X, Eye, ChevronLeft, ChevronRight, Package, Clock3, CircleCheck, CircleX } from 'lucide-react';
import { useApp, useSimulatedLoad } from '../../context/AppContext.jsx';
import { PageHeader, PageSkeleton, DataTable, StatusPill, Banner, Button, Modal, TextField, TextAreaField, KpiStrip } from '../../components/ui/index.js';
import { formatNaira, formatDate } from '../../utils/format.js';
import { API_BASE_URL, apiErrorMessage } from '../../utils/api.js';
import '../../styles/pages/adma.css';

const packageLabel = (key = '') => key
  .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
  .replaceAll('_', ' ')
  .replace(/\b\w/g, (letter) => letter.toUpperCase())
  .replace(/^Whats Included$/, "What's Included");

const PACKAGE_LABELS = {
  expected_roi: 'Expected return on investment', expected_roi_pct: 'Expected return on investment', expectedRoiPct: 'Expected return on investment',
  cooperative_share: 'Cooperative share', cooperative_share_pct: 'Cooperative share', cooperativeShare: 'Cooperative share', coopSharePct: 'Cooperative share',
  current_tranche: 'Current tranche', currentTranche: 'Current tranche', package_type: 'Package type', fund_amount: 'Funding amount',
  minimum_funding_target: 'Minimum funding target', funding_closes_on: 'Funding closes', farming_cycle: 'Farming cycle', short_description: 'Description',
  expected_return_min: 'Minimum expected return', expected_return_max: 'Maximum expected return',
};
const packageFieldLabel = (key) => PACKAGE_LABELS[key] || packageLabel(key);
const EDITABLE_PACKAGE_FIELDS = new Set(['expected_roi', 'expected_roi_pct', 'expectedRoiPct', 'cooperative_share', 'cooperative_share_pct', 'cooperativeShare', 'coopSharePct']);

const formatCategory = (category = '') => ({
  CROP_FARMING: 'Crop Farming',
  CROP: 'Crop Farming',
  FISHERY: 'Fishery',
  MIXED_FARMING: 'Mixed Farming',
  LIVESTOCK: 'Livestock',
  POULTRY: 'Poultry',
  CUSTOM: 'Custom',
}[String(category).trim().toUpperCase()] || packageLabel(String(category)));

function PackageValue({ value, field = '' }) {
  if (value == null || value === '') return <span className="muted">Not provided</span>;
  if (typeof value === 'boolean') return <span>{value ? 'Yes' : 'No'}</span>;
  if (typeof value === 'number') {
    if (/tranche/i.test(field)) return <span>Tranche {value}</span>;
    if (/amount|fund|cost|price|target|investment|budget|allocation/i.test(field)) return <span>{formatNaira(value)}</span>;
    if (/percent|roi|share|return/i.test(field)) return <span>{value}%</span>;
    return <span>{value.toLocaleString()}</span>;
  }
  if (Array.isArray(value)) {
    if (!value.length) return <span className="muted">None provided</span>;
    return <div className="stack-sm" style={{ width: '100%' }}>{value.map((item, index) => (
      <div key={item?.id || index} style={{ border: '1px solid var(--grey-200)', borderRadius: 8, padding: 12 }}>
        {typeof item === 'object' && item !== null
          ? <dl className="info-list info-list--compact" style={{ margin: 0 }}>{Object.entries(item).map(([key, entry]) => <div className="info-row" key={key}><dt>{packageLabel(key)}</dt><dd><PackageValue value={entry} field={key} /></dd></div>)}</dl>
          : <PackageValue value={item} field={field} />}
      </div>
    ))}</div>;
  }
  if (typeof value === 'object') {
    return <dl className="info-list info-list--compact" style={{ margin: 0 }}>{Object.entries(value).map(([key, entry]) => <div className="info-row" key={key}><dt>{packageLabel(key)}</dt><dd><PackageValue value={entry} field={key} /></dd></div>)}</dl>;
  }
  const text = String(value);
  if (/^(https?:\/\/|\/)/i.test(text) && /(document|file|url|image|proof|attachment)/i.test(field)) return <a href={text} target="_blank" rel="noreferrer">View document</a>;
  if (/date|_at$/i.test(field) && !Number.isNaN(Date.parse(text))) return <span>{formatDate(text)}</span>;
  if (/^[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)+$/.test(text)) return <span>{packageLabel(text)}</span>;
  if (/^\d{1,2}$/.test(text) && /tranche/i.test(field)) return <span>Tranche {text}</span>;
  return <span style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{text}</span>;
}

function PackageSection({ kind, value }) {
  if (kind === 'funding_plan' || kind === 'whats_included') {
    const steps = Array.isArray(value) ? value : [];
    if (!steps.length) return <span className="muted">No funding plan provided.</span>;
    return <ol className="stack-sm" style={{ listStyle: 'none', padding: 0, margin: 0, counterReset: 'funding-step' }}>
      {steps.map((step, index) => {
        const details = typeof step === 'object' && step ? step : { purpose: step };
        const title = details.title || details.name || details.category || details.item || `Step ${index + 1}`;
        return <li key={details.id || index} style={{ display: 'grid', gridTemplateColumns: '36px minmax(0, 1fr)', gap: 12, border: '1px solid var(--grey-200)', borderRadius: 10, padding: 14 }}>
          <span aria-hidden="true" style={{ display: 'grid', placeItems: 'center', width: 32, height: 32, borderRadius: '50%', background: 'var(--primary-50)', color: 'var(--primary-700)', fontWeight: 700 }}>{index + 1}</span>
          <div className="stack-sm">
            <div className="row-wrap" style={{ justifyContent: 'space-between' }}><strong>{String(title)}</strong>{details.status && <StatusPill>{packageLabel(String(details.status))}</StatusPill>}</div>
            {['description', 'purpose', 'item'].filter((key) => details[key] && details[key] !== title).map((key) => <p key={key} className="small" style={{ margin: 0 }}>{details[key]}</p>)}
            {details.amount != null && <div className="small"><span className="muted">Amount: </span><strong><PackageValue value={details.amount} field="amount" /></strong></div>}
            {Array.isArray(details.conditions || details.requirements) && <div className="small"><span className="muted">Conditions: </span>{(details.conditions || details.requirements).map((condition) => typeof condition === 'string' ? condition : condition?.description || condition?.name).filter(Boolean).join(' · ') || 'None'}</div>}
            {(details.document || details.supporting_document || details.docs) && <div><PackageValue value={details.document || details.supporting_document || details.docs} field="document" /></div>}
          </div>
        </li>;
      })}
    </ol>;
  }
  if (kind === 'financial_summary') {
    if (!value || typeof value !== 'object') return <PackageValue value={value} field={kind} />;
    return <div className="table-card"><dl className="info-list info-list--compact" style={{ margin: 0 }}>{Object.entries(value).map(([key, entry]) => <div className="info-row" key={key}><dt>{packageLabel(key)}</dt><dd><PackageValue value={entry} field={key} /></dd></div>)}</dl></div>;
  }
  const farmers = Array.isArray(value) ? value : [];
  if (!farmers.length) return <span className="muted">No farmers listed.</span>;
  return <div className="stack-sm">{farmers.map((farmer, index) => {
    const record = typeof farmer === 'object' && farmer ? farmer : { name: farmer };
    const name = record.name || record.full_name || record.farmer_name || record.farmer_id || record.farmerId || `Farmer ${index + 1}`;
    return <div key={record.id || record.farmer_id || index} className="row-wrap" style={{ justifyContent: 'space-between', border: '1px solid var(--grey-200)', borderRadius: 8, padding: '12px 14px' }}>
      <div><strong>{name}</strong>{(record.phone || record.email) && <div className="cell-sub">{[record.phone, record.email].filter(Boolean).join(' · ')}</div>}</div>
      {(record.allocated_amount != null || record.allocatedAmount != null) && <div className="small"><span className="muted">Allocation: </span><strong><PackageValue value={record.allocated_amount ?? record.allocatedAmount} field="allocated_amount" /></strong></div>}
    </div>;
  })}</div>;
}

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
    return source.filter((pkg) => pkg?.id && !seen.has(String(pkg.id)) && seen.add(String(pkg.id))).map((pkg) => ({
      ...pkg, coopName: coopName(pkg), name: pkg.title || pkg.name || 'Untitled package',
      category: pkg.category ? formatCategory(pkg.category) : '—', status: pkg.review_status || pkg.current_status || pkg.status || 'Unknown',
      amount: Number(pkg.fund_amount ?? pkg.amount) || 0,
      search: `${pkg.title || pkg.name || ''} ${coopName(pkg)} ${pkg.category || ''} ${pkg.id}`,
    }));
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
            <td><div className="strong">{item.title || 'Untitled package'}</div><div className="cell-sub">{item.package_type || '—'}</div></td>
            <td><div>{item.cooperative_name || '—'}</div><div className="cell-sub">{item.cooperative_verification_status || ''}</div></td>
            <td><strong>{Number.isFinite(Number(item.fund_amount)) ? formatNaira(Number(item.fund_amount)) : '—'}</strong></td>
            <td>{item.category ? formatCategory(item.category) : '—'}</td><td>{item.created_at ? formatDate(item.created_at) : item.submitted_at ? formatDate(item.submitted_at) : '—'}</td>
            <td><StatusPill>{item.review_status || item.status || 'Pending'}</StatusPill></td>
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
            { key: 'status', header: 'Status', sortable: true, render: (r) => <StatusPill>{String(r.status).replaceAll('_', ' ')}</StatusPill> },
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

      <Modal open={!!packageDetail} wide onClose={() => { if (!packageDecisionBusy) { setPackageDetail(null); setPackageDraft(null); } }} title={packageDetail?.name || 'Package details'}>
        {packageDetail && packageDraft && <div className="modal__body stack">
          <div className="row-wrap"><StatusPill>{String(packageDetail.review_status || packageDetail.current_status || packageDetail.status || 'Unknown').replaceAll('_', ' ')}</StatusPill><span className="small muted">Cooperative: {packageDetail.cooperative_name || packageDetail.coopName || '—'}</span><span className="small muted">Submitted: {packageDetail.created_at || packageDetail.submitted_at ? formatDate(packageDetail.created_at || packageDetail.submitted_at) : '—'}</span></div>
          <h3 style={{ marginBottom: 0 }}>Package information</h3>
          {packageDetail.__editable && <p className="small muted">Only expected return on investment and cooperative share can be changed. You can approve the package as submitted if no changes are needed.</p>}
          <div className="form-grid">
            {Object.entries(packageDraft).filter(([key, value]) => !['id', 'cooperative_id', 'coopId', 'cooperative_name', 'created_at', 'updated_at', 'review_status', 'current_status', 'status', 'apiPayload', '__apiBacked', 'funding_plan', 'financial_summary', 'farmers', 'farmers_count', 'farmersCount', 'assigned_farmers', 'investors', 'investors_count', 'investorsCount', 'cooperative_verification_status', 'cooperativeVerificationStatus', 'cooperative_verified', 'cooperativeVerified', 'cooperative_year_established', 'cooperativeYearEstablished', 'verified_farmers_count', 'verifiedFarmersCount'].includes(key) && value != null).map(([key, value]) => {
              const label = packageFieldLabel(key);
              if (['funding_plan', 'whats_included'].includes(key)) return <section key={key} style={{ gridColumn: '1 / -1' }}>
                <h4 className="field__label" style={{ marginBottom: 10 }}>{label}</h4>
                <PackageSection kind={key} value={value} />
              </section>;
              if (packageDetail.__editable && EDITABLE_PACKAGE_FIELDS.has(key)) return <TextField key={key} label={label} type="number" min="0" step="0.01" value={value} onChange={(e) => setPackageDraft((d) => ({ ...d, [key]: e.target.value === '' ? '' : Number(e.target.value) }))} />;
              if (typeof packageDetail[key] === 'object') {
                const json = typeof value === 'string' ? value : JSON.stringify(value, null, 2);
                return <div key={key} style={{ gridColumn: '1 / -1' }}>
                  <div><div className="field__label">{label}</div><PackageValue value={value} field={key} /></div>
                </div>;
              }
              if (typeof value === 'string' && /^https?:\/\//i.test(value) && /(document|file|url|image|proof|attachment)/i.test(key)) return <div key={key}><div className="field__label">{label}</div><PackageValue value={value} field={key} /></div>;
              return <div key={key}><div className="field__label">{label}</div><PackageValue value={value} field={key} /></div>;
            })}
          </div>
          {packageDetail.__editable && <>
            <TextAreaField label="Review note" hint="A note is required when rejecting or requesting changes. Only expected return and cooperative share can be changed." rows={3} value={packageNote} onChange={(e) => setPackageNote(e.target.value)} placeholder="Add a note for the cooperative" />
            <div className="row-wrap" style={{ justifyContent: 'flex-end' }}>
              <Button variant="outline" loading={packageDecisionBusy} onClick={() => decidePackage('PROPOSE_EDITS')}>Request changes</Button>
              <Button variant="danger-outline" loading={packageDecisionBusy} onClick={() => decidePackage('REJECT')}><X size={14} />Reject</Button>
              <Button loading={packageDecisionBusy} onClick={() => decidePackage('APPROVE')}><Check size={14} />Approve</Button>
            </div>
          </>}
        </div>}
      </Modal>

    </div>
  );
}
