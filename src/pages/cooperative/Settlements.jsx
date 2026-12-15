import { useEffect, useMemo, useState } from 'react';
import { CalendarDays, Clock3, Eye, Files, Landmark, Send } from 'lucide-react';
import { useApp } from '../../context/AppContext.jsx';
import {
  Avatar,
  Banner,
  Button,
  Card,
  CardHeader,
  DataTable,
  FilterSelect,
  InfoList,
  KpiStrip,
  Modal,
  PageHeader,
  PageSkeleton,
  SearchInput,
  StatusPill,
  TextAreaField,
} from '../../components/ui/index.js';
import { formatDate, formatDateTime, formatNaira } from '../../utils/format.js';
import { API_BASE_URL, apiErrorMessage } from '../../utils/api.js';
import { cleanBackendText, formatCategory, formatPackageStatus } from '../../components/adma/PackageDetails.jsx';
import { buildFarmersBreakdown, fetchPackageDetailsMap } from '../../utils/packageBreakdown.js';
import '../../styles/pages/coopc.css';

const num = (value) => {
  const parsed = Number(String(value ?? 0).replace(/[^\d.-]/g, ''));
  return Number.isFinite(parsed) ? parsed : 0;
};

function listFrom(payload) {
  const body = payload?.data || payload;
  return Array.isArray(body) ? body : Array.isArray(body?.items) ? body.items : [];
}

function statusOfSettlement(item = {}) {
  if (item.investors_paid) return 'PAID';
  if (item.receipt_verified) return 'VERIFIED';
  const raw = String(item.status || '').trim().toUpperCase();
  if (raw === 'REVIEWING' || item.return_reported_at) return 'REPORTED';
  if (raw === 'REJECTED') return 'REJECTED';
  if (raw === 'SETTLED' || raw === 'DISBURSED') return 'VERIFIED';
  return raw || 'PENDING';
}

function statusLabel(code = '') {
  return {
    PAID: 'Paid to Investor',
    VERIFIED: 'Verified by Admin',
    REPORTED: 'Reported',
    REJECTED: 'Rejected',
    PENDING: 'Not Returned',
    ONGOING: 'Ongoing',
    OVERDUE: 'Overdue',
  }[code] || formatPackageStatus(code);
}

function statusTone(code = '') {
  if (code === 'PAID') return 'blue';
  if (code === 'VERIFIED') return 'green';
  if (code === 'REPORTED') return 'amber';
  if (code === 'REJECTED' || code === 'OVERDUE') return 'red';
  return 'gray';
}

function summarizeFarmers(transactions = []) {
  const map = new Map();
  transactions.forEach((tx) => {
    const key = tx.farmerId || tx.farmerName;
    if (!map.has(key)) {
      map.set(key, { id: key, name: tx.farmerName, code: tx.farmerCode, totalToSettle: 0, count: 0 });
    }
    const f = map.get(key);
    f.totalToSettle += tx.amountToSettle;
    f.count += 1;
  });
  return [...map.values()];
}

export default function Settlements() {
  const { accessToken, toast } = useApp();

  const [metrics, setMetrics] = useState(null);
  const [packageSettlements, setPackageSettlements] = useState([]);
  const [rawSettlements, setRawSettlements] = useState([]);
  const [packagesById, setPackagesById] = useState({});
  const [packageDetails, setPackageDetails] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [packageFilter, setPackageFilter] = useState('');

  const [selectedKey, setSelectedKey] = useState(null);
  const [detailRecord, setDetailRecord] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState('');
  const [returnNote, setReturnNote] = useState('');
  const [reportingId, setReportingId] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    const loadAll = async () => {
      if (!accessToken) {
        setError('Your session has expired. Sign in again to view settlements.');
        setLoading(false);
        return;
      }
      setLoading(true);
      setError('');
      const headers = { Authorization: `Bearer ${accessToken}`, Accept: 'application/json' };
      try {
        const fetchAllPages = async (path) => {
          const collected = [];
          let page = 1;
          let totalPages = 1;
          while (page <= totalPages) {
            const response = await fetch(`${API_BASE_URL}${path}?page=${page}&page_size=100`, { headers, signal: controller.signal });
            const payload = await response.json().catch(() => ({}));
            if (!response.ok) throw new Error(apiErrorMessage(payload, `Could not load ${path} (${response.status}).`));
            const items = listFrom(payload);
            collected.push(...items);
            const total = Number(payload?.total ?? items.length) || 0;
            totalPages = Math.max(page, Math.ceil(total / 100) || 1);
            if (items.length < 100) break;
            page += 1;
          }
          return collected;
        };

        const [metricsRes, pkgRes, stlList, pkgList] = await Promise.all([
          fetch(`${API_BASE_URL}/settlements/metrics`, { headers, signal: controller.signal })
            .then(async (res) => (res.ok ? res.json().catch(() => null) : null))
            .catch(() => null),
          fetchAllPages('/settlements/packages').catch(() => []),
          fetchAllPages('/settlements'),
          fetch(`${API_BASE_URL}/packages/`, { headers, signal: controller.signal })
            .then(async (res) => (res.ok ? listFrom(await res.json().catch(() => [])) : []))
            .catch(() => []),
        ]);

        if (!controller.signal.aborted) {
          setMetrics(metricsRes);
          setPackageSettlements(pkgRes);
          setRawSettlements(stlList);
          setPackagesById(Object.fromEntries(pkgList.filter((p) => p?.id).map((p) => [String(p.id), p])));
          const pkgRefs = [
            ...pkgRes.map((p) => ({ id: p?.package_id, title: p?.package_name })),
            ...stlList.map((s) => ({ id: s?.package?.id || s?.package_id, title: s?.package?.title || s?.package_title })),
          ].filter((r) => r.id || r.title);
          fetchPackageDetailsMap(pkgRefs, accessToken, controller.signal).then((details) => {
            if (!controller.signal.aborted) setPackageDetails(details);
          });
        }
      } catch (loadError) {
        if (loadError.name !== 'AbortError') {
          setError(loadError.message || 'Could not load settlements.');
          setPackageSettlements([]);
          setRawSettlements([]);
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    };
    loadAll();
    return () => controller.abort();
  }, [accessToken, reloadKey]);

  // Group all individual farmer/tranche settlements by package so the main table NEVER repeats per tranche/farmer.
  const packageGroups = useMemo(() => {
    const pkgSummaryById = new Map(
      packageSettlements.filter((p) => p?.package_id).map((p) => [String(p.package_id), p]),
    );
    const groups = new Map();

    const ensureGroup = (pkgId, fallback = {}) => {
      const key = pkgId || fallback.packageTitle || fallback.id || 'unknown';
      if (!groups.has(key)) {
        const summary = pkgId ? pkgSummaryById.get(pkgId) : null;
        const pkgMeta = pkgId ? packagesById[pkgId] || {} : {};
        groups.set(key, {
          key,
          packageId: pkgId || '',
          packageTitle: cleanBackendText(summary?.package_name || fallback.packageTitle) || 'Package',
          category: summary?.package_category || fallback.category || pkgMeta.category || '',
          cooperativeSharePct: pkgMeta.cooperative_share != null ? Number(pkgMeta.cooperative_share) : null,
          expectedReturnPct: summary?.expected_return_percentage ?? null,
          expectedSettlementAmount: summary?.expected_settlement_amount ?? null,
          investors: Array.isArray(summary?.investors) ? summary.investors : [],
          transactions: [],
        });
      }
      return groups.get(key);
    };

    packageSettlements.forEach((pkg) => {
      ensureGroup(String(pkg.package_id || ''), {
        packageTitle: pkg.package_name,
        category: pkg.package_category,
      });
    });

    rawSettlements.forEach((stl) => {
      const pkgId = String(stl.package?.id || stl.package_id || '');
      const g = ensureGroup(pkgId, {
        id: stl.id,
        packageTitle: stl.package?.title || stl.package_title,
        category: stl.category || stl.package?.category,
      });
      const f = stl.farmer || {};
      g.transactions.push({
        id: stl.id,
        reference: stl.reference || stl.transaction_reference || '—',
        farmerId: String(f.id || stl.farmer_id || ''),
        farmerName: cleanBackendText(f.full_name) || 'Farmer',
        farmerCode: f.farmer_code || '',
        amountToSettle: num(stl.amount_to_be_settled),
        dueDate: stl.settlement_due_date || '',
        statusCode: statusOfSettlement(stl),
        raw: stl,
      });
    });

    return [...groups.values()].map((g) => {
      const pkgDetail = g.packageId ? packageDetails[g.packageId] || null : null;
      const totalFromTx = g.transactions.reduce((sum, tx) => sum + tx.amountToSettle, 0);
      const totalAmount = totalFromTx || num(g.expectedSettlementAmount) || num(pkgDetail?.expected_settlement_amount);
      const farmers = buildFarmersBreakdown({
        pkgDetail,
        transactions: g.transactions,
        totalAmount,
        getFarmerId: (tx) => tx.farmerId,
        getFarmerName: (tx) => tx.farmerName,
        getFarmerCode: (tx) => tx.farmerCode,
        getTxAmount: (tx) => tx.amountToSettle,
      });
      const fallbackFarmers = farmers.length ? farmers : summarizeFarmers(g.transactions).map((f) => ({
        ...f,
        location: '',
        allocatedAmount: 0,
        amountMeant: f.totalToSettle,
      }));
      const dueDate = g.transactions.map((t) => t.dueDate).filter(Boolean).sort().pop() || pkgDetail?.expected_payback_date || '';
      const overallStatus = g.transactions.length
        ? (g.transactions.every((t) => t.statusCode === 'PAID')
          ? 'PAID'
          : g.transactions.every((t) => ['VERIFIED', 'PAID'].includes(t.statusCode))
            ? 'VERIFIED'
            : g.transactions.some((t) => t.statusCode === 'REPORTED')
              ? 'REPORTED'
              : g.transactions.some((t) => t.statusCode === 'REJECTED')
                ? 'REJECTED'
                : g.transactions[0].statusCode)
        : 'PENDING';
      const reportableIds = g.transactions
        .filter((t) => !t.raw.receipt_verified && !t.raw.investors_paid && ['PENDING', 'ONGOING', 'OVERDUE', 'REJECTED'].includes(t.statusCode))
        .map((t) => t.id);
      const primarySettlementId = reportableIds[0] || g.transactions[0]?.id || null;

      return {
        ...g,
        pkgDetail,
        cooperativeSharePct: g.cooperativeSharePct ?? (pkgDetail?.cooperative_share != null ? Number(pkgDetail.cooperative_share) : null),
        totalAmount,
        farmers: fallbackFarmers,
        dueDate,
        statusCode: overallStatus,
        reportableIds,
        primarySettlementId,
      };
    });
  }, [packageSettlements, rawSettlements, packagesById, packageDetails]);

  // One row per investor per package (if /settlements/packages returns investors) OR one total row per package.
  const rows = useMemo(() => {
    const list = [];
    packageGroups.forEach((g) => {
      if (g.investors.length > 0) {
        g.investors.forEach((inv, idx) => {
          const principal = num(inv.amount_invested);
          const interest = num(inv.expected_return_amount);
          const netToSettle = num(inv.expected_settlement_amount) || (principal + interest);
          list.push({
            key: `${g.key}::inv:${inv.investor_id || idx}`,
            packageId: g.packageId,
            packageTitle: g.packageTitle,
            category: g.category,
            investorName: cleanBackendText(inv.investor_name) || 'Investor',
            principalAmount: principal,
            interestAmount: interest,
            expectedReturnPct: g.expectedReturnPct,
            cooperativeSharePct: g.cooperativeSharePct,
            totalAmount: netToSettle,
            farmers: g.farmers,
            transactions: g.transactions,
            dueDate: g.dueDate,
            statusCode: g.statusCode,
            reportableIds: g.reportableIds,
            primarySettlementId: g.primarySettlementId,
          });
        });
      } else {
        list.push({
          key: `pkg:${g.key}`,
          packageId: g.packageId,
          packageTitle: g.packageTitle,
          category: g.category,
          investorName: g.packageTitle,
          principalAmount: null,
          interestAmount: null,
          expectedReturnPct: g.expectedReturnPct,
          cooperativeSharePct: g.cooperativeSharePct,
          totalAmount: g.totalAmount,
          farmers: g.farmers,
          transactions: g.transactions,
          dueDate: g.dueDate,
          statusCode: g.statusCode,
          reportableIds: g.reportableIds,
          primarySettlementId: g.primarySettlementId,
        });
      }
    });
    return list;
  }, [packageGroups]);

  const selected = useMemo(
    () => rows.find((r) => r.key === selectedKey) || null,
    [rows, selectedKey],
  );

  const packageOptions = useMemo(
    () => [...new Set(rows.map((item) => item.packageTitle))].sort(),
    [rows],
  );

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return rows.filter((row) => {
      if (packageFilter && row.packageTitle !== packageFilter) return false;
      if (statusFilter && row.statusCode !== statusFilter) return false;
      if (!term) return true;
      return [row.investorName, row.packageTitle, row.category]
        .join(' ')
        .toLowerCase()
        .includes(term);
    });
  }, [rows, search, statusFilter, packageFilter]);

  const openDetail = async (row) => {
    setSelectedKey(row.key);
    setDetailRecord(null);
    setDetailError('');
    setReturnNote('');
    if (!accessToken || !row.primarySettlementId) return;
    setDetailLoading(true);
    try {
      const response = await fetch(`${API_BASE_URL}/settlements/${encodeURIComponent(row.primarySettlementId)}`, {
        headers: { Authorization: `Bearer ${accessToken}`, Accept: 'application/json' },
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok) throw new Error(apiErrorMessage(payload, `Could not load settlement details (${response.status}).`));
      setDetailRecord(payload);
    } catch (loadError) {
      setDetailError(loadError.message || 'Could not load full settlement details.');
    } finally {
      setDetailLoading(false);
    }
  };

  const closeDetail = () => {
    if (reportingId) return;
    setSelectedKey(null);
    setDetailRecord(null);
    setDetailError('');
    setReturnNote('');
  };

  const reportReturnForSettlements = async (settlementIds) => {
    if (!accessToken || !settlementIds.length || reportingId) return;
    setReportingId(settlementIds[0]);
    setDetailError('');
    try {
      for (const id of settlementIds) {
        const response = await fetch(`${API_BASE_URL}/settlements/${encodeURIComponent(id)}/return`, {
          method: 'PATCH',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            Accept: 'application/json',
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ note: returnNote.trim() || null }),
        });
        const payload = await response.json().catch(() => null);
        if (!response.ok) throw new Error(apiErrorMessage(payload, `Could not report settlement return (${response.status}).`));
      }
      toast('Total settlement return reported to admin for verification.');
      setReloadKey((k) => k + 1);
      setSelectedKey(null);
      setDetailRecord(null);
      setReturnNote('');
    } catch (reportError) {
      setDetailError(reportError.message || 'Could not report settlement return.');
    } finally {
      setReportingId('');
    }
  };

  const resetFilters = () => {
    setSearch('');
    setStatusFilter('');
    setPackageFilter('');
  };

  const columns = [
    {
      key: 'investorName',
      header: 'Investor / Package',
      sortable: true,
      render: (row) => (
        <div className="cell-person">
          <Avatar name={row.investorName} />
          <div>
            <div className="strong">{row.investorName}</div>
            {row.category && <div className="cell-sub">{formatCategory(row.category)}</div>}
          </div>
        </div>
      ),
    },
    {
      key: 'packageTitle',
      header: 'Package',
      sortable: true,
      render: (row) => <div className="strong">{row.packageTitle}</div>,
    },
    {
      key: 'farmers',
      header: 'Farmers & transactions',
      render: (row) => (
        <div>
          <div className="strong">{row.farmers.length} {row.farmers.length === 1 ? 'farmer' : 'farmers'}</div>
          <div className="cell-sub">{row.transactions.length} {row.transactions.length === 1 ? 'transaction' : 'transactions'}</div>
        </div>
      ),
    },
    {
      key: 'totalAmount',
      header: 'Total settlement',
      sortable: true,
      align: 'right',
      render: (row) => (
        <div>
          <strong>{formatNaira(row.totalAmount)}</strong>
          {row.cooperativeSharePct != null && (
            <div className="cell-sub">Excl. {row.cooperativeSharePct}% coop share</div>
          )}
        </div>
      ),
    },
    {
      key: 'dueDate',
      header: 'Expected payback',
      sortable: true,
      render: (row) => (row.dueDate ? formatDate(row.dueDate) : '—'),
    },
    {
      key: 'statusCode',
      header: 'Status',
      render: (row) => <StatusPill tone={statusTone(row.statusCode)}>{statusLabel(row.statusCode)}</StatusPill>,
    },
    {
      key: 'action',
      header: '',
      align: 'right',
      render: (row) => (
        <Button
          variant="outline"
          size="sm"
          onClick={(event) => { event.stopPropagation(); openDetail(row); }}
        >
          <Eye size={14} />View
        </Button>
      ),
    },
  ];

  if (loading) return <PageSkeleton />;

  return (
    <div className="page coopc-page">
      <PageHeader
        title="Settlements"
        subtitle="Total settlement amounts per package (excluding your cooperative share). Open any record to view individual farmer and installment transactions."
      />

      {error && (
        <Banner tone="danger" title="Settlements unavailable">
          {error}{' '}
          <Button size="sm" variant="outline" onClick={() => setReloadKey((k) => k + 1)}>Try again</Button>
        </Banner>
      )}

      <KpiStrip
        cells={[
          { icon: <Landmark size={18} />, label: 'Total settled', value: metrics ? formatNaira(num(metrics.total_settled)) : '—', sub: metrics ? `${Number(metrics.total_settled_growth_pct) || 0}% growth` : 'Verified settlements' },
          { icon: <Clock3 size={18} />, label: 'Pending settlement', value: metrics ? formatNaira(num(metrics.pending_settlement_amount)) : '—', sub: `${Number(metrics?.pending_settlement_count) || 0} pending settlements` },
          { icon: <CalendarDays size={18} />, label: 'This month', value: metrics ? formatNaira(num(metrics.this_month_amount)) : '—', sub: metrics ? `${Number(metrics.this_month_growth_pct) || 0}% growth this month` : 'Current month' },
          { icon: <Files size={18} />, label: 'Total settlements', value: rows.length, sub: `${rawSettlements.length} individual entries` },
        ]}
      />

      <Card>
        <CardHeader
          title="Investor settlements"
          subtitle="Total net amount to settle per investment (excluding cooperative share). Click View to see individual farmer and installment transactions and report money settled back."
        />
        <div className="table-toolbar">
          <div className="row-wrap grow">
            <SearchInput
              value={search}
              onChange={setSearch}
              placeholder="Search investor or package"
            />
          </div>
          <div className="table-toolbar__filters">
            <FilterSelect
              label="Filter by package"
              value={packageFilter}
              onChange={setPackageFilter}
              allLabel="All packages"
              options={packageOptions}
            />
            <FilterSelect
              label="Filter by status"
              value={statusFilter}
              onChange={setStatusFilter}
              allLabel="All statuses"
              options={[
                { value: 'PENDING', label: 'Not returned' },
                { value: 'REPORTED', label: 'Reported' },
                { value: 'VERIFIED', label: 'Verified by admin' },
                { value: 'REJECTED', label: 'Rejected' },
                { value: 'PAID', label: 'Paid to investor' },
              ]}
            />
            {(search || statusFilter || packageFilter) && (
              <Button variant="outline" size="sm" onClick={resetFilters}>Clear</Button>
            )}
          </div>
        </div>

        <DataTable
          columns={columns}
          rows={filtered}
          rowKey="key"
          bare
          pageSize={10}
          totalLabel="settlements"
          emptyTitle="No settlements yet"
          emptyText={search || statusFilter || packageFilter ? 'Try clearing your search or status filter.' : 'Settlement records from your funded packages will appear here.'}
          onRowClick={openDetail}
        />
      </Card>

      <Modal
        open={Boolean(selected)}
        wide
        onClose={closeDetail}
        title={selected ? `${selected.packageTitle} · settlement details` : 'Settlement details'}
        footer={selected && selected.reportableIds.length > 0 ? (
          <>
            <Button variant="outline" disabled={Boolean(reportingId)} onClick={closeDetail}>Close</Button>
            <Button loading={Boolean(reportingId)} onClick={() => reportReturnForSettlements(selected.reportableIds)}>
              <Send size={15} />Report money settled back ({formatNaira(selected.totalAmount)})
            </Button>
          </>
        ) : (
          <Button variant="outline" onClick={closeDetail}>Close</Button>
        )}
      >
        {selected && (
          <div className="stack">
            {detailError && <Banner tone="danger" title="Settlement action failed">{detailError}</Banner>}
            {detailLoading && <p className="small muted">Loading latest settlement details...</p>}

            <section className="stack-sm">
              <h3 className="adma-minor">Total settlement summary</h3>
              <InfoList
                compact
                items={[
                  ['Package', selected.packageTitle],
                  ...(selected.investorName !== selected.packageTitle ? [['Investor', selected.investorName]] : []),
                  ...(selected.category ? [['Category', formatCategory(selected.category)]] : []),
                  ['Farmers invested in', `${selected.farmers.length} ${selected.farmers.length === 1 ? 'farmer' : 'farmers'}`],
                  ['Individual transactions', `${selected.transactions.length} ${selected.transactions.length === 1 ? 'transaction' : 'transactions'}`],
                  ...(selected.principalAmount != null ? [['Amount invested (principal)', formatNaira(selected.principalAmount)]] : []),
                  ...(selected.interestAmount != null ? [[`Investor interest${selected.expectedReturnPct ? ` (${selected.expectedReturnPct}%)` : ''}`, formatNaira(selected.interestAmount)]] : []),
                  ...(selected.cooperativeSharePct != null ? [['Cooperative share (excluded)', `${selected.cooperativeSharePct}% retained by cooperative`]] : []),
                  ['Total amount to settle', <strong key="net">{formatNaira(selected.totalAmount)}</strong>],
                  ['Expected payback date', selected.dueDate ? formatDate(selected.dueDate) : 'Not set'],
                  ['Status', <StatusPill key="st" tone={statusTone(selected.statusCode)}>{statusLabel(selected.statusCode)}</StatusPill>],
                  ...(detailRecord?.return_reported_at ? [['Return reported on', formatDateTime(detailRecord.return_reported_at)]] : []),
                  ...(detailRecord?.return_note ? [['Transfer note', cleanBackendText(detailRecord.return_note)]] : []),
                  ...(detailRecord?.review_note ? [['Admin review note', cleanBackendText(detailRecord.review_note)]] : []),
                ]}
              />
            </section>

            {selected.farmers.length > 0 && (
              <section className="stack-sm">
                <h3 className="adma-minor">Farmers under this package ({selected.farmers.length})</h3>
                <div className="table-wrap" style={{ border: '1px solid var(--grey-200)', borderRadius: 10, background: 'var(--white)' }}>
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Farmer</th>
                        <th style={{ textAlign: 'right' }}>Allocated</th>
                        <th style={{ textAlign: 'right' }}>Amount to settle</th>
                      </tr>
                    </thead>
                    <tbody>
                      {selected.farmers.map((farmer) => (
                        <tr key={farmer.id}>
                          <td>
                            <div className="strong">{farmer.name}</div>
                            {(farmer.code || farmer.location) && (
                              <div className="cell-sub">{[farmer.code, farmer.location].filter(Boolean).join(' · ')}</div>
                            )}
                          </td>
                          <td style={{ textAlign: 'right' }}>{farmer.allocatedAmount > 0 ? formatNaira(farmer.allocatedAmount) : '—'}</td>
                          <td style={{ textAlign: 'right' }}><strong>{formatNaira(farmer.amountMeant ?? farmer.totalToSettle)}</strong></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )}

            {selected.transactions.length > 0 && (
              <section className="stack-sm">
                <h3 className="adma-minor">Individual settlement transactions ({selected.transactions.length})</h3>
                <div className="table-wrap" style={{ border: '1px solid var(--grey-200)', borderRadius: 10, background: 'var(--white)' }}>
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Reference</th>
                        <th>Farmer</th>
                        <th>Due date</th>
                        <th style={{ textAlign: 'right' }}>Amount</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {selected.transactions.map((tx) => (
                        <tr key={tx.id}>
                          <td className="coopc-mono">{tx.reference}</td>
                          <td>
                            <div className="strong">{tx.farmerName}</div>
                            {tx.farmerCode && <div className="cell-sub">{tx.farmerCode}</div>}
                          </td>
                          <td>{tx.dueDate ? formatDate(tx.dueDate) : '—'}</td>
                          <td style={{ textAlign: 'right' }}><strong>{formatNaira(tx.amountToSettle)}</strong></td>
                          <td><StatusPill tone={statusTone(tx.statusCode)}>{statusLabel(tx.statusCode)}</StatusPill></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )}

            {selected.reportableIds.length > 0 ? (
              <section className="stack-sm" style={{ paddingTop: 12, borderTop: '1px solid var(--grey-200)' }}>
                <h3 className="adma-minor">Report money settled back</h3>
                <p className="small muted">
                  Remove your cooperative share before returning the remaining investor principal and interest to the admin. The admin will verify receipt before settling to investors.
                </p>
                <TextAreaField
                  label="Transfer reference or note"
                  value={returnNote}
                  onChange={(event) => setReturnNote(event.target.value)}
                  rows={3}
                  placeholder="Enter the bank transfer reference or a short note for the admin"
                />
              </section>
            ) : selected.statusCode === 'REPORTED' ? (
              <Banner tone="warn" title="Awaiting admin verification">
                Your settlement return has been reported and is waiting for admin receipt verification.
              </Banner>
            ) : ['VERIFIED', 'PAID'].includes(selected.statusCode) ? (
              <Banner tone="green" title={selected.statusCode === 'PAID' ? 'Settled to investor wallet' : 'Verified by admin'}>
                {selected.statusCode === 'PAID'
                  ? 'Admin verified the return and credited the investor wallet.'
                  : 'Admin verified receipt of the returned funds.'}
              </Banner>
            ) : null}
          </div>
        )}
      </Modal>
    </div>
  );
}
