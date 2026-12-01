import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { Users, Building2, PackageCheck, BadgeCheck, Banknote, Scale, ClipboardList, UserCog, TrendingUp, AlertTriangle, MessageSquareWarning, ArrowRight, Landmark, FileBarChart, ScrollText, Info } from 'lucide-react';
import { useApp, useSimulatedLoad } from '../../context/AppContext.jsx';
import { Card, CardHeader, KpiCard, PageHeader, PageSkeleton, Banner, Avatar, LinkButton, EmptyState } from '../../components/ui/index.js';
import { DonutChart, BarChart } from '../../components/charts/Charts.jsx';
import { formatNaira, formatNumber, percent, relativeTime } from '../../utils/format.js';
import { platformStats, packageStatusGroups, adminFunctionOf } from '../../components/adma/helpers.js';
import '../../styles/pages/adma.css';

function QueueCard({ icon, label, count, hint, to }) {
  return (
    <Link to={to} className={`adma-queue${count > 0 ? ' adma-queue--active' : ''}`} aria-label={`${label}: ${count}. Open queue`}>
      <span className="adma-queue__top">
        <span className="adma-queue__icon">{icon}</span>
        <span className="adma-queue__count">{formatNumber(count)}</span>
      </span>
      <span className="adma-queue__label">{label}</span>
      <span className="adma-queue__hint">{count === 0 ? 'Nothing waiting' : hint}</span>
      <span className="adma-queue__go">Open queue <ArrowRight size={14} /></span>
    </Link>
  );
}

export default function Overview() {
  const { data, user } = useApp();
  const loading = useSimulatedLoad(350);
  const s = useMemo(() => platformStats(data), [data]);
  const groups = useMemo(() => packageStatusGroups(data), [data]);

  if (loading) return <PageSkeleton />;

  const myFn = adminFunctionOf(user);

  const disbursedPct = percent(s.disbursed, s.confirmed);
  const reconciledPct = percent(s.reconciled, s.confirmed);
  const bars = [
    { label: 'Invested', value: s.confirmed > 0 ? 100 : 0, tone: 'gold' },
    { label: 'Disbursed', value: disbursedPct, tone: 'green' },
    { label: 'Reconciled', value: reconciledPct, tone: 'green' },
  ];

  const q = s.queues;
  const queues = [
    { icon: <UserCog size={20} />, label: 'Users awaiting verification', count: q.users, hint: 'Registrations to check', to: '/admin/verification/users' },
    { icon: <Building2 size={20} />, label: 'Cooperatives awaiting review', count: q.coops, hint: 'Documents to verify', to: '/admin/verification/cooperatives' },
    { icon: <ClipboardList size={20} />, label: 'Applications to review', count: q.applications, hint: 'Funding requests and budget changes', to: '/admin/applications' },
    { icon: <TrendingUp size={20} />, label: 'Milestones awaiting approval', count: q.milestones, hint: 'Evidence to check', to: '/admin/milestones' },
    { icon: <Banknote size={20} />, label: 'Disbursements awaiting approval', count: q.disbursements, hint: q.needSecond ? `${q.needSecond} need a second approver` : 'Payments to authorise', to: '/admin/disbursements' },
    { icon: <Scale size={20} />, label: 'Reconciliations', count: q.reconciliation, hint: 'Records to match against the partner', to: '/admin/reconciliation' },
    { icon: <AlertTriangle size={20} />, label: 'Open risk cases', count: q.risk, hint: q.riskEscalated ? `${q.riskEscalated} escalated` : 'Cases being reviewed', to: '/admin/risk-alerts' },
    { icon: <MessageSquareWarning size={20} />, label: 'Open complaints', count: q.complaints, hint: 'Waiting for triage or a reply', to: '/admin/complaints' },
  ];

  const activity = data.audit.slice(0, 6);

  return (
    <div className="page adma-page">
      <PageHeader
        title="Platform overview"
        subtitle={`Signed in as ${user.name}, ${myFn.toLowerCase()}. Figures are based on the records available to your account.`}
        actions={(
          <>
            <LinkButton to="/admin/reports" variant="outline"><FileBarChart size={16} />Reports</LinkButton>
            <LinkButton to="/admin/audit-logs" variant="outline-green"><ScrollText size={16} />Audit logs</LinkButton>
          </>
        )}
      />

      <Banner tone="green" title="Three rules to keep in mind on every screen">
        A commitment is a promise to invest, not money received. Approving a project is not a guarantee that it will succeed or pay a return. A failed harvest is not fraud.
      </Banner>

      <div className="kpi-grid">
        <KpiCard icon={<Users size={18} />} label="Registered users" value={formatNumber(s.totalUsers)}>
          <div className="cell-sub">Across all user roles</div>
        </KpiCard>
        <KpiCard icon={<Building2 size={18} />} label="Verified cooperatives" value={formatNumber(s.verifiedCoops)}>
          <div className="cell-sub">Of {formatNumber(s.totalCoops)} registered</div>
        </KpiCard>
        <KpiCard icon={<BadgeCheck size={18} />} label="Verified investors" value={formatNumber(s.verifiedInvestors)}>
          <div className="cell-sub">Of {formatNumber(s.totalInvestors)} registered</div>
        </KpiCard>
        <KpiCard icon={<PackageCheck size={18} />} label="Verified packages" value={formatNumber(s.verifiedPackages)}>
          <div className="cell-sub">Approved and available projects</div>
        </KpiCard>
      </div>

      <section aria-labelledby="queue-title" className="stack">
        <div>
          <h2 id="queue-title">Work queue</h2>
          <p className="small muted">Items that need an administrator. Each card opens the queue.</p>
        </div>
        <div className="adma-queues">
          {queues.map((qc) => <QueueCard key={qc.label} {...qc} />)}
        </div>
      </section>

      <div className="grid-main">
        <Card>
          <CardHeader title="Funding pipeline" subtitle="Packages by stage, and how much of the committed money has moved on." />
          <div className="adma-pipeline">
            <div>
              <h3 className="adma-minor">Packages by status</h3>
              {groups.length ? <DonutChart data={groups.map((g) => ({ ...g, display: String(g.value) }))} total={String(data.packages.length)} size={200} /> : <EmptyState title="No packages yet" />}
            </div>
            <div>
              <h3 className="adma-minor">Invested, disbursed, reconciled</h3>
              <BarChart data={bars} height={240} unit="%" />
              <p className="caption muted">Invested {formatNaira(s.confirmed)}; disbursed {formatNaira(s.disbursed)}; reconciled {formatNaira(s.reconciled)}. Bars show each amount as a share of confirmed investment.</p>
            </div>
          </div>
          <div className="adma-glossary">
            <Info size={16} />
            <span><strong>In plain words:</strong> committed is what investors promised. Confirmed is what the regulated financial partner says it received. Disbursed is what has been paid out. Reconciled means the partner&apos;s report matches ours line by line.</span>
          </div>
        </Card>

        <Card>
          <CardHeader title="Recent activity" subtitle="Latest entries from the audit log." action={<Link className="small" to="/admin/audit-logs">View all</Link>} />
          {activity.length === 0 ? (
            <EmptyState title="No activity yet">Material actions appear here with who did them and when.</EmptyState>
          ) : (
            <ul className="adma-activity">
              {activity.map((a) => (
                <li key={a.id}>
                  <Avatar name={a.actor} size="sm" />
                  <div className="grow">
                    <div className="small"><strong>{a.actor}</strong> {a.action}</div>
                    {a.summary && <div className="caption muted">{a.summary}</div>}
                    <div className="caption muted">{relativeTime(a.at)}{a.entityType ? ` · ${a.entityType}` : ''}</div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

    </div>
  );
}
