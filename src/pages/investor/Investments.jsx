import { useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { BarChart3, CircleDollarSign, Download, HandCoins, Hourglass, Package } from 'lucide-react';
import { Button, DataTable, KpiCard, PageHeader, PageSkeleton, Progress, SearchInput, StatusPill } from '../../components/ui/index.js';
import { LinkButton } from '../../components/ui/Button.jsx';
import { formatNaira, formatDate, pluralise } from '../../utils/format.js';
import { packageFunding } from '../../utils/rules.js';
import { useInvestor } from '../../components/inv/useInvestor.js';
import { useInvestorInvestmentsApi } from '../../components/inv/useInvestorInvestmentsApi.js';
import { InvSelect } from '../../components/inv/InvSelect.jsx';
import { downloadCsv } from '../../components/inv/invData.js';
import '../../styles/pages/inv.css';

const SORTS = [
  { value: 'newest', label: 'Newest' },
  { value: 'oldest', label: 'Oldest' },
  { value: 'amount_desc', label: 'Amount, high to low' },
  { value: 'amount_asc', label: 'Amount, low to high' },
  { value: 'settlement', label: 'Settlement, soonest' },
];

export default function Investments() {
  const navigate = useNavigate();
  const { investor, pkgById } = useInvestor();
  const [params, setParams] = useSearchParams();
  const q = params.get('q') || '';
  const status = params.get('status') || '';
  const pkgFilter = params.get('package') || '';
  const sort = params.get('sort') || 'newest';
  const { investments, summary, totalCount, loading, error } = useInvestorInvestmentsApi({ status, search: q });
  const setParam = (key, value) => {
    const next = new URLSearchParams(params);
    if (!value || (key === 'sort' && value === 'newest')) next.delete(key); else next.set(key, value);
    setParams(next, { replace: true });
  };
  const packageFor = (investment) => pkgById[investment.packageId] || investment.package || {};
  const statuses = useMemo(() => [...new Set(investments.map((item) => item.status).filter(Boolean))].map((value) => ({ value, label: value })), [investments]);
  const packageOptions = useMemo(() => [...new Map(investments.map((item) => [item.packageId, { value: item.packageId, label: packageFor(item).name || item.packageId }])).values()], [investments, pkgById]);

  const rows = useMemo(() => {
    let filtered = investments.filter((item) => !pkgFilter || item.packageId === pkgFilter);
    const sorters = {
      newest: (a, b) => String(b.dateInvested).localeCompare(String(a.dateInvested)),
      oldest: (a, b) => String(a.dateInvested).localeCompare(String(b.dateInvested)),
      amount_desc: (a, b) => b.committed - a.committed,
      amount_asc: (a, b) => a.committed - b.committed,
      settlement: (a, b) => String(a.expectedSettlementDate).localeCompare(String(b.expectedSettlementDate)),
    };
    filtered = [...filtered].sort(sorters[sort] || sorters.newest);
    return filtered;
  }, [investments, pkgFilter, sort]);

  if (loading) return <PageSkeleton />;

  const exportCsv = () => downloadCsv('investments.csv', [
    { header: 'Reference', value: (item) => item.ref },
    { header: 'Package', value: (item) => packageFor(item).name },
    { header: 'Category', value: (item) => packageFor(item).category },
    { header: 'Amount invested', value: (item) => item.committed },
    { header: 'Expected returns (estimate)', value: (item) => item.expectedReturns },
    { header: 'Expected settlement', value: (item) => item.expectedSettlementDate },
    { header: 'Date invested', value: (item) => item.dateInvested },
    { header: 'Status', value: (item) => item.status },
  ], rows);

  const columns = [
    { key: 'package', header: 'Package', render: (item) => { const pkg = packageFor(item); return (<><div className="strong">{pkg.name || 'Funding package'}</div><div className="cell-sub">{pkg.category || '—'} · {item.ref}</div></>); } },
    { key: 'type', header: 'Package Type', render: (item) => packageFor(item).tier || '—' },
    { key: 'amount', header: 'Amount Invested', render: (item) => <div className="strong">{formatNaira(item.committed)}</div> },
    { key: 'progress', header: 'Package Progress', render: (item) => { const pkg = packageFor(item); const funding = packageFunding(pkg); return pkg.amount ? <div style={{ minWidth: 110 }}><div className="caption strong">{funding.pct}%</div><Progress value={funding.pct} label={`Package funding ${funding.pct} percent`} /></div> : '—'; } },
    { key: 'settle', header: 'Expected Settlement', render: (item) => <><div>{formatDate(item.expectedSettlementDate)}</div><div className="cell-sub">Estimate</div></> },
    { key: 'date', header: 'Date Invested', render: (item) => formatDate(item.dateInvested) },
    { key: 'status', header: 'Status', render: (item) => <StatusPill>{item.status}</StatusPill> },
    { key: 'actions', header: 'Actions', render: (item) => <LinkButton to={`/investor/investments/${item.id}`} variant="outline" size="sm" onClick={(event) => event.stopPropagation()}>View</LinkButton> },
  ];
  const hasFilter = q || status || pkgFilter;
  const fundedCount = Number(summary?.packages_funded) || 0;
  const activeCount = Number(summary?.active_investments) || 0;

  return (
    <div className="page">
      <PageHeader title="Investments" subtitle="Track and manage your active and completed investments" actions={<LinkButton to="/investor/packages" variant="outline-green"><Package size={18} />Browse packages</LinkButton>} />


      <div className="kpi-grid">
        <KpiCard icon={<CircleDollarSign size={20} />} tone="dark" label="Total Invested" value={formatNaira(summary?.total_invested || 0)} />
        <KpiCard icon={<BarChart3 size={20} />} label="Active Investments" value={activeCount}>
          <span className="inv-kpi-sub">{pluralise(activeCount, 'active investment')}</span>
        </KpiCard>
        <KpiCard icon={<HandCoins size={20} />} label="Packages Funded" value={fundedCount}>
          <span className="inv-kpi-sub">Packages with your investments</span>
        </KpiCard>
        <KpiCard icon={<Hourglass size={20} />} tone="gold" label="Pending Settlement" value={formatNaira(summary?.pending_settlement || 0)}>
          <span className="inv-kpi-sub">Expected amount pending settlement</span>
        </KpiCard>
      </div>


      <DataTable
        rows={rows}
        columns={columns}
        pageSize={8}
        totalLabel="Investments"
        onRowClick={(item) => navigate(`/investor/investments/${item.id}`)}
        emptyTitle={hasFilter || totalCount ? 'No investments match your filters' : 'You have no investments yet'}
        emptyText="When you invest in a funding package, it will appear here with its status and settlement details."
        emptyAction={hasFilter ? <Button variant="outline-green" onClick={() => setParams(new URLSearchParams(), { replace: true })}>Clear filters</Button> : <LinkButton to="/investor/packages">Browse packages</LinkButton>}
        toolbarLeft={<SearchInput value={q} onChange={(value) => setParam('q', value)} placeholder="Search investments" />}
        toolbarExtra={(
          <>
            <InvSelect label="Status" value={status} onChange={(value) => setParam('status', value)} allLabel="All Status" options={statuses} />
            <InvSelect label="Package" value={pkgFilter} onChange={(value) => setParam('package', value)} allLabel="All Packages" options={packageOptions} />
            <InvSelect label="Sort by" prefix="Sort by: " value={sort} onChange={(value) => setParam('sort', value)} options={SORTS} />
            <Button variant="outline-green" onClick={exportCsv} disabled={rows.length === 0} aria-label={`Export ${rows.length} rows to CSV`}><Download size={16} />Export CSV</Button>
          </>
        )}
      />
    </div>
  );
}
