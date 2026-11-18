import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, ArrowRight, Banknote, BarChart3 as BarChart3Icon, Printer, ShieldCheck, TrendingUp as TrendingUpIcon, Wheat } from 'lucide-react';
import { Button, Card, CardHeader, EmptyState, PageHeader, PageSkeleton, StatusPill } from '../../components/ui/index.js';
import { LinkButton } from '../../components/ui/Button.jsx';
import { BarChart, DonutChart } from '../../components/charts/Charts.jsx';
import { ROI_SERIES } from '../../data/governance.js';
import { formatNaira, formatDate, relativeTime, cx } from '../../utils/format.js';
import { useInvestor } from '../../components/inv/useInvestor.js';
import { useInvestorDashboardApi } from '../../components/inv/useInvestorDashboardApi.js';
import { InvSelect } from '../../components/inv/InvSelect.jsx';
import { KpiLink } from '../../components/inv/Common.jsx';
import { appNow, cropOf, downloadCsv } from '../../components/inv/invData.js';
import '../../styles/pages/inv.css';

const ROI_WINDOWS = [{ value: '6m', label: 'In 6 months' }, { value: '12m', label: 'In 12 months' }];

function greeting() {
  const h = appNow().getHours();
  return h < 12 ? 'Good Morning' : h < 17 ? 'Good Afternoon' : 'Good Evening';
}

const firstValue = (item, keys, fallback = '') => keys.map((key) => item?.[key]).find((value) => value != null && value !== '') ?? fallback;
const metricValue = (value) => Number.isFinite(Number(value)) ? Number(value) : 0;
const rowTitle = (item) => firstValue(item, ['name', 'package_name', 'investment_name', 'title', 'activity', 'description', 'type'], 'Investment');
const rowDate = (item) => firstValue(item, ['date', 'created_at', 'investment_date', 'due_date', 'updated_at']);

export default function Dashboard() {
  const { dashboard, loading: dashboardLoading } = useInvestorDashboardApi();
  const { data, user, investments, pkgById, coopById, update } = useInvestor();
  const [win, setWin] = useState('6m');

  const notifications = useMemo(() => data.notifications.filter((n) => n.role === 'investor').sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt))), [data.notifications]);

  const allocation = useMemo(() => {
    const live = investments.filter((i) => ['Pending', 'Active', 'Overdue'].includes(i.status));
    const map = new Map();
    live.forEach((i) => { const crop = cropOf(pkgById[i.packageId]); map.set(crop, (map.get(crop) || 0) + i.committed); });
    const sorted = [...map.entries()].sort((a, b) => b[1] - a[1]);
    const top = sorted.slice(0, 4);
    const rest = sorted.slice(4).reduce((s, [, v]) => s + v, 0);
    const rows = rest ? [...top, ['Others', rest]] : top;
    const total = rows.reduce((s, [, v]) => s + v, 0);
    return { total, rows: rows.map(([label, value]) => ({ label, value, display: `${formatNaira(value, { compact: true })} (${total ? Math.round((value / total) * 100) : 0}%)` })) };
  }, [investments, pkgById]);

  const recent = useMemo(() => [...investments].sort((a, b) => String(b.dateInvested).localeCompare(String(a.dateInvested))).slice(0, 5), [investments]);

  if (dashboardLoading) return <PageSkeleton />;

  const metrics = dashboard?.metrics || {};
  const dashboardRecent = Array.isArray(dashboard?.recent_investments) ? dashboard.recent_investments : [];
  const dashboardActivities = Array.isArray(dashboard?.recent_activities) ? dashboard.recent_activities : [];
  const portfolio = dashboard?.portfolio_allocation || {};
  const dashboardBreakdown = Array.isArray(portfolio.breakdown) ? portfolio.breakdown : [];
  const dashboardName = dashboard?.first_name || dashboard?.investor_name || user.firstName;

  const empty = dashboardRecent.length === 0 && investments.length === 0 && metricValue(metrics.active_investments_count) === 0 && metricValue(metrics.total_invested_amount) === 0;

  const exportReport = () => downloadCsv('portfolio-summary.csv', [
    { header: 'Reference', value: (i) => i.ref },
    { header: 'Package', value: (i) => pkgById[i.packageId]?.name },
    { header: 'Status', value: (i) => i.status },
    { header: 'Intended', value: (i) => i.intended },
    { header: 'Committed', value: (i) => i.committed },
    { header: 'Confirmed received', value: (i) => i.confirmed },
    { header: 'Available for disbursement', value: (i) => i.available },
    { header: 'Disbursed', value: (i) => i.disbursed },
    { header: 'Repaid or distributed', value: (i) => i.repaid },
    { header: 'Expected settlement date (estimate)', value: (i) => i.expectedSettlementDate },
  ], investments);

  return (
    <div className="page">
      <PageHeader
        greeting
        title={<>{greeting()}, <em>{dashboardName}</em></>}
        subtitle="Here's how your investments are performing"
        actions={<Button variant="outline-green" onClick={exportReport} disabled={empty}><Printer size={18} />Export Report</Button>}
      />
      <div className="kpi-grid">
        <KpiLink icon={<Banknote size={20} />} label="Total Invested" value={formatNaira(metricValue(metrics.total_invested_amount))} to="/investor/investments" />
        <KpiLink icon={<TrendingUpIcon />} label="Expected Returns" value={formatNaira(metricValue(metrics.total_expected_returns))} to="/investor/distributions" />
        <KpiLink icon={<BarChart3Icon />} label="Active Investments" value={metricValue(metrics.active_investments_count)} to="/investor/investments?status=Active" />
        <KpiLink icon={<AlertTriangle size={20} />} label="Overdue Investments" value={metricValue(metrics.overdue_investments_count)} to="/investor/investments?status=Overdue" />
      </div>

      {empty ? (
        <Card>
          <EmptyState
            icon={<Wheat size={28} />}
            title="You have not invested yet"
            action={<div className="row-wrap" style={{ justifyContent: 'center' }}><LinkButton to="/investor/packages">Browse funding packages</LinkButton><LinkButton to="/investor/risk-disclosures" variant="outline-green"><ShieldCheck size={16} />Read the risks</LinkButton></div>}
          >
            Start by checking your verification, funding your wallet and choosing a package. Your portfolio, returns and allocation will appear here.
          </EmptyState>
        </Card>
      ) : (
        <div className="grid-main inv-grid">
          <Card>
            <CardHeader
              title="Accumulative ROI"
              subtitle="Illustrative sample, based on estimates. Not a promise of return."
              action={<InvSelect label="Period" value={win} onChange={setWin} options={ROI_WINDOWS} />}
            />
            <div className="inv-chart-wrap"><BarChart data={ROI_SERIES[win]} height={290} /></div>
            <p className="caption muted mt-2">Gold and green bars are sample monthly estimates. Your real return depends on harvest, prices and the signed agreements.</p>
          </Card>
          <Card>
            <CardHeader title="Portfolio Allocation by Crop" action={<LinkButton to="/investor/investments" variant="outline-green" size="sm">View Details</LinkButton>} />
          {dashboardBreakdown.length > 0 ? (
              <DonutChart data={dashboardBreakdown.map((part) => ({ label: firstValue(part, ['label', 'name', 'crop', 'category'], 'Other'), value: metricValue(firstValue(part, ['value', 'amount', 'total_value'], 0)) }))} total={formatNaira(metricValue(portfolio.total_portfolio_value), { compact: true })} size={210} format={(v) => formatNaira(v, { compact: true })} />
            ) : allocation.total > 0 ? (
              <DonutChart data={allocation.rows} total={formatNaira(allocation.total, { compact: true })} size={210} format={(v) => formatNaira(v, { compact: true })} />
            ) : <p className="small muted">No live commitments to show yet.</p>}
            <p className="caption muted mt-2">Based on committed amounts in pending, active and overdue investments.</p>
          </Card>
        </div>
      )}

      <div className="grid-main inv-grid">
        <Card>
          <CardHeader title="Recent Investments" action={<LinkButton to="/investor/investments" variant="outline-green" size="sm">View All Investments</LinkButton>} />
          {dashboardRecent.length === 0 && recent.length === 0 ? (
            <p className="small muted">Your investments will be listed here.</p>
          ) : (
            <div className="table-wrap">
              <table className="data-table" style={{ minWidth: 560 }}>
                <thead>
                  <tr><th>Package</th><th>Invested</th><th>Expected return (estimate)</th><th>Due date</th><th>Status</th></tr>
                </thead>
                <tbody>
                {(dashboardRecent.length ? dashboardRecent.slice(0, 5) : recent).map((i, index) => {
                    if (!i.packageId) {
                      const expectedReturn = firstValue(i, ['expected_return', 'return_amount'], null);
                      return <tr key={i.id ?? index}><td><span className="strong">{rowTitle(i)}</span><div className="cell-sub">{firstValue(i, ['cooperative_name', 'status'])}</div></td><td>{formatNaira(metricValue(firstValue(i, ['invested_amount', 'amount', 'committed_amount'], 0)))}</td><td>{expectedReturn != null ? formatNaira(metricValue(expectedReturn)) : '—'}</td><td>{formatDate(rowDate(i))}</td><td><StatusPill>{firstValue(i, ['status'], 'Recorded')}</StatusPill></td></tr>;
                    }
                    const p = pkgById[i.packageId];
                    return (
                      <tr key={i.id}>
                        <td><Link to={`/investor/investments/${i.id}`} className="strong">{p?.name}</Link><div className="cell-sub">{coopById[p?.coopId]?.name} &middot; {cropOf(p)}</div></td>
                        <td>{formatNaira(i.committed)}</td>
                        <td>{formatNaira(Math.round(i.committed * (1 + (p?.expectedRoiPct || 0) / 100)))}<div className="cell-sub inv-green">{p?.expectedRoiPct}% est. ROI</div></td>
                        <td>{formatDate(i.expectedSettlementDate)}</td>
                        <td><StatusPill>{i.status}</StatusPill></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>
        <Card>
          <CardHeader title="Recent Activity" action={<Link to="/investor/notifications" className="small strong">View all <ArrowRight size={14} style={{ verticalAlign: 'middle' }} /></Link>} />
          <div className="stack-sm">
            {dashboardActivities.length === 0 && notifications.length === 0 && <p className="small muted">You are all caught up.</p>}
            {(dashboardActivities.length ? dashboardActivities.slice(0, 4) : notifications.slice(0, 4)).map((n, index) => (
              dashboardActivities.length ? <div key={n.id ?? index} className="inv-notif"><span className="dot" style={{ background: 'var(--green-500)', marginTop: 8 }} /><span><span className="small strong" style={{ display: 'block' }}>{rowTitle(n)}</span><span className="caption muted" style={{ display: 'block' }}>{firstValue(n, ['message', 'description', 'details'])}</span><span className="caption muted">{relativeTime(rowDate(n))}</span></span></div> : (
              <Link key={n.id} to={n.link || '/investor/notifications'} className="inv-notif" onClick={() => !n.read && update('notifications', n.id, { read: true })}>
                <span className="dot" style={{ background: n.read ? 'var(--grey-400)' : 'var(--green-500)', marginTop: 8 }} />
                <span>
                  <span className={cx('small', !n.read && 'strong')} style={{ display: 'block' }}>{n.title}</span>
                  <span className="caption muted" style={{ display: 'block' }}>{n.message}</span>
                  <span className="caption muted">{relativeTime(n.createdAt)}</span>
                </span>
              </Link>
              )
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}
