import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Users, Building2, PackageCheck, BadgeCheck, Banknote, Scale, ClipboardList,
  UserCog, TrendingUp, AlertTriangle, MessageSquareWarning, ArrowRight,
  FileBarChart, ScrollText, Info, RefreshCw,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.jsx';
import { Card, CardHeader, KpiCard, PageHeader, PageSkeleton, Avatar, LinkButton, EmptyState } from '../../components/ui/index.js';
import { DonutChart, BarChart } from '../../components/charts/Charts.jsx';
import { formatNaira, formatNumber, relativeTime } from '../../utils/format.js';
import { API_BASE_URL, apiErrorMessage } from '../../utils/api.js';
import '../../styles/pages/adma.css';

const QUEUES = [
  { key: 'users_awaiting_verification', icon: UserCog, label: 'Users awaiting verification', hint: 'Registrations to check', to: '/admin/verification/users' },
  { key: 'pending_investors', icon: Users, label: 'Pending investors', hint: 'Investor registrations to review', to: '/admin/verification/users' },
  { key: 'pending_farmers', icon: Users, label: 'Pending farmers', hint: 'Farmer registrations to review', to: '/admin/verification/users' },
  { key: 'cooperatives_awaiting_review', icon: Building2, label: 'Cooperatives awaiting review', hint: 'Documents to verify', to: '/admin/verification/cooperatives' },
  { key: 'applications_to_review', icon: ClipboardList, label: 'Applications to review', hint: 'Funding requests and budget changes', to: '/admin/applications' },
  { key: 'milestones_awaiting_approval', icon: TrendingUp, label: 'Milestones awaiting approval', hint: 'Evidence to check', to: '/admin/milestones' },
  { key: 'disbursements_awaiting_approval', icon: Banknote, label: 'Disbursements awaiting approval', hint: 'Payments to authorise', to: '/admin/disbursements' },
  { key: 'reconciliations', icon: Scale, label: 'Reconciliations', hint: 'Records to match against the partner', to: '/admin/reconciliation' },
];

function QueueCard({ icon: Icon, label, count = 0, hint, to }) {
  return (
    <Link to={to} className={`adma-queue${count > 0 ? ' adma-queue--active' : ''}`} aria-label={`${label}: ${count}. Open queue`}>
      <span className="adma-queue__top"><span className="adma-queue__icon"><Icon size={20} /></span><span className="adma-queue__count">{formatNumber(count)}</span></span>
      <span className="adma-queue__label">{label}</span>
      <span className="adma-queue__hint">{count === 0 ? 'Nothing waiting' : hint}</span>
      <span className="adma-queue__go">Open queue <ArrowRight size={14} /></span>
    </Link>
  );
}

function activityFields(item = {}, index) {
  return {
    id: item.id || item.activity_id || `activity-${index}`,
    actor: item.actor_name || item.actor || item.admin_name || item.user_name || item.full_name || 'Administrator',
    action: item.action || item.title || item.event || item.activity || 'Updated a platform record',
    summary: item.summary || item.description || item.details || item.message || '',
    at: item.created_at || item.timestamp || item.occurred_at || item.at || item.date || null,
    entityType: item.entity_type || item.entity || item.record_type || '',
  };
}

export default function Overview() {
  const { accessToken, user, signOut } = useApp();
  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);

  const loadOverview = useCallback(async (signal) => {
    if (!accessToken) {
      setError('Your session has expired. Sign in again to load the admin dashboard.');
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const response = await fetch(`${API_BASE_URL}/admin/dashboard/overview`, {
        method: 'GET',
        headers: { Authorization: `Bearer ${accessToken}`, Accept: 'application/json' },
        signal,
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok) throw new Error(apiErrorMessage(payload, `Dashboard request failed (${response.status}).`));
      setOverview(payload || {});
    } catch (requestError) {
      if (requestError.name !== 'AbortError') setError(requestError.message || 'Could not load the admin dashboard.');
    } finally {
      if (!signal.aborted) setLoading(false);
    }
  }, [accessToken]);

  useEffect(() => {
    const controller = new AbortController();
    loadOverview(controller.signal);
    return () => controller.abort();
  }, [loadOverview, reload]);

  if (loading) return <PageSkeleton />;
  if (error) {
    const expired = error.toLowerCase().includes('session has expired');
    return (
      <div className="page adma-page">
        <PageHeader title="Platform overview" subtitle="Administrator dashboard" />
        <div className="banner banner--warn" role="alert">
          <AlertTriangle size={18} /><div><strong>Dashboard unavailable</strong><p>{error}</p>
            <button className="btn btn--outline" onClick={() => expired ? (signOut(), window.location.assign('/login')) : setReload((value) => value + 1)}>
              {expired ? 'Sign in again' : <><RefreshCw size={15} /> Try again</>}
            </button>
          </div>
        </div>
      </div>
    );
  }

  const admin = overview?.admin || {};
  const metrics = overview?.metrics || {};
  const workQueue = overview?.work_queue || {};
  const pipeline = overview?.funding_pipeline || {};
  const activities = Array.isArray(overview?.recent_activity) ? overview.recent_activity.map(activityFields).slice(0, 3) : [];
  const adminName = admin.full_name || user?.name || 'Administrator';
  const metricCards = [
    { icon: Users, label: 'Registered users', value: metrics.registered_users, sub: 'Across all user roles' },
    { icon: Building2, label: 'Verified cooperatives', value: metrics.verified_cooperatives, sub: `Of ${formatNumber(metrics.total_cooperatives)} registered` },
    { icon: BadgeCheck, label: 'Verified investors', value: metrics.verified_investors, sub: `Of ${formatNumber(metrics.total_investors)} registered` },
    { icon: PackageCheck, label: 'Verified packages', value: metrics.verified_packages, sub: `Of ${formatNumber(metrics.total_packages)} total packages` },
  ];
  const queues = QUEUES.map((queue) => ({ ...queue, count: Number(workQueue[queue.key]) || 0 }));
  const statusGroups = (Array.isArray(pipeline.packages_by_status) ? pipeline.packages_by_status : []).map((item) => ({
    label: item.status || item.label || item.name || 'Other',
    value: Number(item.count ?? item.total ?? item.value) || 0,
  })).filter((item) => item.value > 0);
  const bars = (Array.isArray(pipeline.bars) ? pipeline.bars : [
    { label: 'Invested', value: pipeline.invested_percentage, tone: 'gold' },
    { label: 'Disbursed', value: pipeline.disbursed_percentage, tone: 'green' },
    { label: 'Reconciled', value: pipeline.reconciled_percentage, tone: 'green' },
  ]).map((bar) => ({ label: bar.label || bar.name || 'Stage', value: Number(bar.percentage ?? bar.value) || 0, tone: bar.tone === 'gold' ? 'gold' : 'green' }));

  return (
    <div className="page adma-page">
      <PageHeader
        title="Platform overview"
        subtitle={`Signed in as ${adminName}${admin.role ? `, ${admin.role.toLowerCase()}` : ''}. Live figures from the platform.`}
        actions={<><LinkButton to="/admin/reports" variant="outline"><FileBarChart size={16} />Reports</LinkButton><LinkButton to="/admin/audit-logs" variant="outline-green"><ScrollText size={16} />Audit logs</LinkButton></>}
      />

      <div className="kpi-grid">
        {metricCards.map(({ icon: Icon, label, value, sub }) => (
          <KpiCard key={label} icon={<Icon size={18} />} label={label} value={value == null ? '—' : formatNumber(value)}><div className="cell-sub">{sub}</div></KpiCard>
        ))}
      </div>

      <section aria-labelledby="queue-title" className="stack">
        <div><h2 id="queue-title">Work queue</h2><p className="small muted">Items that need an administrator. Each card opens its queue.</p></div>
        <div className="adma-queues">{queues.map((queue) => <QueueCard key={queue.key} {...queue} />)}</div>
        <p className="caption muted">{formatNumber(workQueue.total_pending_items)} total pending items</p>
      </section>

      <div className="grid-main">
        <Card>
          <CardHeader title="Funding pipeline" subtitle="Packages by stage and the progress of invested funds." />
          <div className="adma-pipeline">
            <div><h3 className="adma-minor">Packages by status</h3>{statusGroups.length ? <DonutChart data={statusGroups.map((group) => ({ ...group, display: String(group.value) }))} total={formatNumber(pipeline.total_packages ?? statusGroups.reduce((sum, group) => sum + group.value, 0))} size={200} /> : <EmptyState title="No package data yet" />}</div>
            <div><h3 className="adma-minor">Invested, disbursed, reconciled</h3><BarChart data={bars} height={240} unit="%" /><p className="caption muted">Invested {formatNaira(pipeline.invested_amount)}; disbursed {formatNaira(pipeline.disbursed_amount)}; reconciled {formatNaira(pipeline.reconciled_amount)}; paid to investors {formatNaira(pipeline.paid_to_investors_amount)}.</p></div>
          </div>
          <div className="adma-glossary"><Info size={16} /><span><strong>Package stages:</strong> {formatNumber(pipeline.in_review)} in review, {formatNumber(pipeline.approved_or_open)} approved or open, {formatNumber(pipeline.ongoing)} ongoing, {formatNumber(pipeline.completed)} completed, {formatNumber(pipeline.closed)} closed, and {formatNumber(pipeline.rejected)} rejected.</span></div>
        </Card>

        <Card>
          <CardHeader title="Recent activity" subtitle="Latest platform activity." action={<Link className="small" to="/admin/audit-logs">View all</Link>} />
          {activities.length === 0 ? <EmptyState title="No activity yet">Recent administrator activity will appear here.</EmptyState> : (
            <ul className="adma-activity">{activities.map((activity) => <li key={activity.id}>
              <Avatar name={activity.actor} size="sm" /><div className="grow"><div className="small"><strong>{activity.actor}</strong> {activity.action}</div>
                {activity.summary && <div className="caption muted">{activity.summary}</div>}
                {(activity.at || activity.entityType) && <div className="caption muted">{activity.at ? relativeTime(activity.at) : ''}{activity.at && activity.entityType ? ' · ' : ''}{activity.entityType}</div>}
              </div>
            </li>)}</ul>
          )}
        </Card>
      </div>
    </div>
  );
}
