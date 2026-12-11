import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, ArrowRight, Banknote, BarChart3 as BarChart3Icon, Printer, ShieldCheck, TrendingUp as TrendingUpIcon, Wheat } from 'lucide-react';
import { Banner, Button, Card, CardHeader, EmptyState, PageHeader, PageSkeleton, StatusPill } from '../../components/ui/index.js';
import { LinkButton } from '../../components/ui/Button.jsx';
import { DonutChart } from '../../components/charts/Charts.jsx';
import { formatNaira, formatDate, relativeTime, cx } from '../../utils/format.js';
import { useInvestor } from '../../components/inv/useInvestor.js';
import { useInvestorDashboardApi } from '../../components/inv/useInvestorDashboardApi.js';
import { KpiLink } from '../../components/inv/Common.jsx';
import { appNow, cropOf, downloadCsv } from '../../components/inv/invData.js';
import { resolveNotificationTarget } from '../../components/shr/notificationRouting.js';
import '../../styles/pages/inv.css';

function greeting() {
  const h = appNow().getHours();
  return h < 12 ? 'Good Morning' : h < 17 ? 'Good Afternoon' : 'Good Evening';
}

const firstValue = (item, keys, fallback = '') => keys.map((key) => item?.[key]).find((value) => value != null && value !== '') ?? fallback;
const metricValue = (value) => Number.isFinite(Number(value)) ? Number(value) : 0;
const formatLabel = (value, fallback = '') => {
  if (!value) return fallback;
  return String(value)
    .replace(/[_-]+/g, ' ')
    .trim()
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
};
const rowTitle = (item) => firstValue(item, ['name', 'package_name', 'investment_name', 'title', 'activity', 'description', 'type'], 'Investment');
const rowDate = (item) => firstValue(item, ['timestamp', 'date', 'created_at', 'investment_date', 'due_date', 'updated_at']);

export default function Dashboard() {
  const { dashboard, loading: dashboardLoading } = useInvestorDashboardApi();
  const { accessToken, data, user, investments, pkgById, coopById, update } = useInvestor();

  const notifications = useMemo(() => data.notifications.filter((n) => n.role === 'investor').sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt))), [data.notifications]);

  const recent = useMemo(() => [...investments].sort((a, b) => String(b.dateInvested).localeCompare(String(a.dateInvested))).slice(0, 5), [investments]);

  if (dashboardLoading) return <PageSkeleton />;

  const metrics = dashboard?.metrics || {};
  const dashboardRecent = Array.isArray(dashboard?.recent_investments) ? dashboard.recent_investments : [];
  const dashboardActivities = Array.isArray(dashboard?.recent_activities) ? dashboard.recent_activities : [];
  const rawPortfolio = dashboard?.portfolio_allocation;
  const dashboardBreakdown = Array.isArray(rawPortfolio)
    ? rawPortfolio
    : Array.isArray(rawPortfolio?.breakdown)
      ? rawPortfolio.breakdown
      : Array.isArray(rawPortfolio?.items)
        ? rawPortfolio.items
        : Array.isArray(rawPortfolio?.allocations)
          ? rawPortfolio.allocations
          : [];
  const declaredPortfolioTotal = metricValue(rawPortfolio?.total_portfolio_value);
  const breakdownSum = dashboardBreakdown.reduce(
    (s, part) => s + metricValue(firstValue(part, ['amount', 'value', 'total_value', 'invested_amount', 'amount_invested'], 0)),
    0,
  );
  const portfolioTotal = declaredPortfolioTotal || breakdownSum;
  const dashboardChartRows = dashboardBreakdown
    .map((part) => {
      const rawAmount = firstValue(part, ['amount', 'value', 'total_value', 'invested_amount', 'amount_invested'], null);
      const rawPct = firstValue(part, ['percentage', 'percent', 'share'], null);
      const value = rawAmount != null && metricValue(rawAmount) > 0
        ? metricValue(rawAmount)
        : (rawPct != null && metricValue(rawPct) > 0
          ? (portfolioTotal > 0 ? (metricValue(rawPct) / 100) * portfolioTotal : metricValue(rawPct))
          : 0);
      const pctNum = rawPct != null && Number.isFinite(Number(rawPct))
        ? Number(rawPct)
        : (portfolioTotal > 0 ? (value / portfolioTotal) * 100 : 0);
      const pctLabel = Number.isInteger(Math.round(pctNum * 10) / 10)
        ? Math.round(pctNum)
        : Number(pctNum.toFixed(1));
      return {
        label: formatLabel(firstValue(part, ['farming_category', 'crop', 'category', 'label', 'name'], 'Other'), 'Other'),
        value,
        display: `${formatNaira(value, { compact: true })} (${pctLabel}%)`,
      };
    })
    .filter((row) => row.value > 0);
  const chartTotalValue = dashboardChartRows.length > 0
    ? (portfolioTotal || dashboardChartRows.reduce((s, r) => s + r.value, 0))
    : 0;
  const dashboardName = dashboard?.first_name || dashboard?.investor_name || user.firstName;

  const empty = dashboardRecent.length === 0 && investments.length === 0 && metricValue(metrics.active_investments_count) === 0 && metricValue(metrics.total_invested_amount) === 0;

  const exportReport = () => {
    if (dashboardRecent.length > 0) {
      downloadCsv('portfolio-summary.csv', [
        { header: 'Package', value: (i) => rowTitle(i) },
        { header: 'Cooperative', value: (i) => firstValue(i, ['cooperative_name'], '') },
        { header: 'Category', value: (i) => formatLabel(firstValue(i, ['farming_category', 'category'], '')) },
        { header: 'Status', value: (i) => formatLabel(firstValue(i, ['status'], '')) },
        { header: 'Invested (NGN)', value: (i) => metricValue(firstValue(i, ['amount_invested', 'invested_amount', 'amount', 'committed_amount'], 0)) },
        { header: 'Expected Returns (NGN)', value: (i) => metricValue(firstValue(i, ['expected_returns', 'expected_return', 'return_amount'], 0)) },
        { header: 'ROI (%)', value: (i) => firstValue(i, ['roi_percentage', 'expected_roi_pct'], '') },
        { header: 'Due Date', value: (i) => firstValue(i, ['due_date', 'expected_settlement_date', 'date'], '') },
      ], dashboardRecent);
      return;
    }
    downloadCsv('portfolio-summary.csv', [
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
  };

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

      <div className="grid-main">
        <Card className="inv-dash-chart-card">
          <CardHeader title="Portfolio Allocation by Crop" action={<LinkButton to="/investor/investments" variant="outline-green" size="sm">View Details</LinkButton>} />
          <div className="inv-dash-chart-body">
            <DonutChart
              data={dashboardChartRows}
              total={formatNaira(chartTotalValue, { compact: true })}
              size={210}
              format={(v) => formatNaira(v, { compact: true })}
              emptyLabel="No active crop allocation"
              emptyValue={`${formatNaira(0)} (0%)`}
            />
          </div>
          <p className="caption muted mt-2">Based on active portfolio allocation by farming category.</p>
        </Card>

        <Card>
          <CardHeader title="Recent Activity" action={<Link to="/investor/notifications" className="small strong">View all <ArrowRight size={14} style={{ verticalAlign: 'middle' }} /></Link>} />
          <div className="stack-sm">
            {dashboardActivities.length === 0 && notifications.length === 0 && <p className="small muted">You are all caught up.</p>}
            {(dashboardActivities.length ? dashboardActivities.slice(0, 4) : notifications.slice(0, 4)).map((n, index) => (
              dashboardActivities.length ? (
                <Link
                  key={n.id ?? index}
                  to={resolveNotificationTarget({
                    ...n,
                    title: rowTitle(n),
                    message: firstValue(n, ['message', 'description', 'details']),
                    notification_type: n.activity_type || n.notification_type || n.type,
                  }, 'investor')}
                  className="inv-notif"
                >
                  <span className="dot" style={{ background: 'var(--green-500)', marginTop: 8 }} />
                  <span>
                    <span className="small strong" style={{ display: 'block' }}>{rowTitle(n)}</span>
                    <span className="caption muted" style={{ display: 'block' }}>{firstValue(n, ['message', 'description', 'details'])}</span>
                    {rowDate(n) && <span className="caption muted">{relativeTime(rowDate(n))}</span>}
                  </span>
                </Link>
              ) : (
                <Link key={n.id} to={resolveNotificationTarget(n, 'investor')} className="inv-notif" onClick={() => !n.read && update('notifications', n.id, { read: true })}>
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

      <Card>
        <CardHeader title="Recent Investments" action={<LinkButton to="/investor/investments" variant="outline-green" size="sm">View All Investments</LinkButton>} />
        {dashboardRecent.length === 0 && recent.length === 0 ? (
          <EmptyState
            icon={<Wheat size={28} />}
            title="You have not invested yet"
            action={<div className="row-wrap" style={{ justifyContent: 'center' }}><LinkButton to="/investor/packages">Browse funding packages</LinkButton><LinkButton to="/investor/contracts" variant="outline-green"><ShieldCheck size={16} />Agreements &amp; risks</LinkButton></div>}
          >
            Start by checking your verification, funding your wallet and choosing a package. Your investments and returns will appear here.
          </EmptyState>
        ) : (
          <div className="table-wrap">
            <table className="data-table" style={{ minWidth: 640 }}>
              <thead>
                <tr><th>Package</th><th>Invested</th><th>Expected return (estimate)</th><th>Due date</th><th>Status</th></tr>
              </thead>
              <tbody>
                {(dashboardRecent.length ? dashboardRecent.slice(0, 5) : recent).map((i, index) => {
                  if (!i.packageId) {
                    const investedAmount = metricValue(firstValue(i, ['amount_invested', 'invested_amount', 'amount', 'committed_amount'], 0));
                    const expectedReturn = firstValue(i, ['expected_returns', 'expected_return', 'return_amount'], null);
                    const roiPct = firstValue(i, ['roi_percentage', 'expected_roi_pct'], null);
                    const categoryLabel = formatLabel(firstValue(i, ['farming_category', 'category'], ''));
                    const coopLabel = firstValue(i, ['cooperative_name'], '');
                    const subText = [coopLabel, categoryLabel].filter(Boolean).join(' · ');
                    const statusLabel = formatLabel(firstValue(i, ['status'], 'Recorded'), 'Recorded');
                    return (
                      <tr key={i.id ?? index}>
                        <td>
                          {i.id ? <Link to={`/investor/investments/${i.id}`} className="strong">{rowTitle(i)}</Link> : <span className="strong">{rowTitle(i)}</span>}
                          {subText && <div className="cell-sub">{subText}</div>}
                        </td>
                        <td>{formatNaira(investedAmount)}</td>
                        <td>
                          {expectedReturn != null ? formatNaira(metricValue(expectedReturn)) : '-'}
                          {roiPct != null && Number(roiPct) > 0 && <div className="cell-sub inv-green">{Number(roiPct)}% est. ROI</div>}
                        </td>
                        <td>{formatDate(firstValue(i, ['due_date', 'expected_settlement_date', 'date']))}</td>
                        <td><StatusPill>{statusLabel}</StatusPill></td>
                      </tr>
                    );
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
    </div>
  );
}
