import { useMemo } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { Activity, Banknote, Check, ChevronRight, RefreshCw, ShieldCheck, Sprout, UserRound, Users } from 'lucide-react';
import { Breadcrumb, Button, Card, CardHeader, InfoList, PageSkeleton, StatusPill, Tabs, Timeline, KpiStrip } from '../../components/ui/index.js';
import { LinkButton } from '../../components/ui/Button.jsx';
import { Photo } from '../../components/common/Photo.jsx';
import { formatNaira, formatDate } from '../../utils/format.js';
import { useInvestor } from '../../components/inv/useInvestor.js';
import { isInvestorPackageVisible, useInvestorPackagesApi } from '../../components/inv/useInvestorPackagesApi.js';
import { CategoryChip, MissingRecord } from '../../components/inv/Common.jsx';
import { PHOTO_THEME, RISK_ITEMS, investGate, isClosed } from '../../components/inv/invData.js';
import '../../styles/pages/inv.css';

const TABS = [
  { id: 'overview', label: 'Overview' },
  { id: 'cooperative', label: 'Cooperative' },
  { id: 'tranches', label: 'Installments and timeline' },
  { id: 'risks', label: 'Risks' },
];

const CheckRow = ({ children, right }) => (
  <li>
    <Check size={20} strokeWidth={3} style={{ background: 'var(--green-500)', color: '#fff', borderRadius: '50%', padding: 3, width: 22, height: 22 }} />
    <span className="inv-incl" style={{ flex: 1 }}><span>{children}</span>{right && <span className="inv-incl__amt">{right}</span>}</span>
  </li>
);

export default function PackageDetail() {
  const { id } = useParams();
  const { investor } = useInvestor();
  const { pkg: apiPackage, loading: packageLoading, error: packageError } = useInvestorPackagesApi({ packageId: id });
  const [params, setParams] = useSearchParams();
  const pkg = apiPackage;
  const tab = TABS.some((t) => t.id === params.get('tab')) ? params.get('tab') : 'overview';
  const coop = pkg?.cooperative || null;
  const gate = useMemo(() => (pkg ? investGate(investor, pkg) : []), [investor, pkg]);

  const tranches = pkg?.fundingPlan || [];

  if (packageLoading && !pkg) return <PageSkeleton />;
  if (!pkg || !isInvestorPackageVisible(apiPackage)) {
    return <div className="page"><MissingRecord title="Package not available" text={packageError || 'This package does not exist, or it has not been approved for investors yet.'} to="/investor/packages" label="Back to Funding Packages" /></div>;
  }

  const canInvest = gate.length === 0;
  const setTab = (t) => { const next = new URLSearchParams(params); if (t === 'overview') next.delete('tab'); else next.set('tab', t); setParams(next, { replace: true }); };

  return (
    <div className="page">
      <Breadcrumb items={[{ label: 'Funding Packages', to: '/investor/packages' }, { label: pkg.name }]} />
      <div className="inv-detail-top">
        <div>
          <div className="row-wrap" style={{ gap: 10 }}>
            <h1>{pkg.name}</h1>
            <CategoryChip category={pkg.category} />
          </div>
          <p className="muted small">{coop ? `By ${coop.name}` : `${pkg.tier} package`}</p>
        </div>
        {canInvest ? (
          <LinkButton to={`/investor/packages/${pkg.id}/invest`} size="lg">Invest <ChevronRight size={18} /></LinkButton>
        ) : (
          <Button size="lg" disabled aria-disabled="true" aria-describedby="investment-eligibility-reasons" title={gate.map((reason) => reason.text).join(' ')}>Invest <ChevronRight size={18} /></Button>
        )}
      </div>

      {!canInvest && (
        <Card id="investment-eligibility-reasons" tone="tint" className="mt-4">
          <CardHeader title="Why you can’t invest yet" subtitle="Resolve the following items to make an investment in this package." />
          <ul className="stack-sm" style={{ margin: 0, paddingLeft: 20 }}>
            {gate.map((reason) => (
              <li key={reason.id}>
                <span>{reason.text}</span>
                {reason.to && <span> <Link to={reason.to} className="strong">{reason.toLabel || 'Resolve this issue'}</Link></span>}
              </li>
            ))}
          </ul>
        </Card>
      )}



      <Photo name="package-crop.jpg" theme={PHOTO_THEME[pkg.category] || 'field'} alt={`${pkg.name} banner`} className="inv-photo" />
      <div className="stack-sm">
        <div className="inv-price">{formatNaira(pkg.amount)}</div>
        <p className="muted">{pkg.description}</p>
      </div>

      <div className="inv-stat-strip">
        <KpiStrip
          columns={6}
          cells={[
            { icon: <Banknote size={18} />, label: 'Funding Amount', value: formatNaira(pkg.amount) },
            { icon: <Sprout size={18} />, label: 'Farming Type', value: pkg.category },
            { icon: <RefreshCw size={18} />, label: 'Farming Cycle', value: `${pkg.tenureMonths} Months` },
            { icon: <Activity size={18} />, label: 'Package Status', value: pkg.status },
            { icon: <Users size={18} />, label: 'Farmers', value: pkg.farmersCount },
            { icon: <UserRound size={18} />, label: 'Investors', value: pkg.investorsCount },
          ]}
        />
      </div>

      <Tabs items={TABS} value={tab} onChange={setTab} auto label="Package sections" />

      {tab === 'overview' && (
        <div className="grid-main inv-grid">
          <Card>
            <CardHeader title="What's Included" subtitle="What the funding in this package pays for, as set in the approved budget." />
            <ul className="checklist">
              {pkg.inclusions.map((i) => <CheckRow key={i.item} right={formatNaira(i.amount)}>{i.item}</CheckRow>)}
            </ul>
          </Card>
          <Card>
            <CardHeader title="Terms at a glance" />
            <InfoList compact items={[
              ['Smallest commitment', formatNaira(pkg.minInvestment)],
              ['Largest commitment', formatNaira(pkg.maxInvestment)],
              ['Minimum funding target', formatNaira(pkg.minimumFundingTarget)],
              ['Still to be committed', formatNaira(Math.max(0, pkg.amount - pkg.committed))],
              ['Expected return estimate', pkg.expectedReturnMin || pkg.expectedReturnMax ? `${formatNaira(pkg.expectedReturnMin)} – ${formatNaira(pkg.expectedReturnMax)}` : `${pkg.expectedRoiPct}% estimated ROI`],
              ['Expected output', pkg.expectedOutput || 'Not stated'],
              ['Expected payback date', formatDate(pkg.expectedPaybackDate)],
              ['Funding closes', formatDate(pkg.closingDate)],
              ['Farming starts', formatDate(pkg.startDate)],
              ['Farming ends', formatDate(pkg.endDate)],
              ['Cooperative share', `${pkg.coopSharePct}% (illustrative)`],
              ['Regions', pkg.regions],
            ]} />
          </Card>
        </div>
      )}

      {tab === 'cooperative' && (
        <div className="grid-main inv-grid">
          <Card>
            <CardHeader title={coop?.name || 'Cooperative'} action={coop && <StatusPill>{coop.status}</StatusPill>} />
            {coop ? (
              <>
                <InfoList compact items={[
                  ['Verification', <span key="v" className="row-wrap" style={{ gap: 8 }}><ShieldCheck size={16} color="var(--green-600)" />{coop.status === 'Verified' ? `Verified on ${formatDate(coop.verifiedAt)}` : coop.status}</span>],
                  ['Established', coop.yearEstablished],
                  ['Verified farmers', `${pkg.farmersCount} (names and contact details are not shown to investors)`],
                ]} />
              </>
            ) : <p className="muted">Cooperative details are not available.</p>}
          </Card>
          <Card>
            <CardHeader title="Documents checked" subtitle="Uploaded means the cooperative sent it. Verified means a CollabFarm reviewer checked it." />
            {coop?.note ? <p className="small">{coop.note}</p> : coop?.documents?.length ? (
              <ul className="stack-sm" style={{ listStyle: 'none', margin: 0, padding: 0 }}>
                {coop.documents.map((d) => (
                  <li key={d.id} className="row between small"><span>{d.type}</span><StatusPill>{d.status}</StatusPill></li>
                ))}
              </ul>
            ) : <p className="small muted">No cooperative notes or document status were provided with this package.</p>}
          </Card>
        </div>
      )}

      {tab === 'tranches' && (
        <div className="stack-lg">
          <Card>
            <CardHeader title="Installments" subtitle="An installment is one stage of the money (40% / 35% / 25%). Installment 1 releases on request after funding closes, and Installments 2 and 3 require approved milestone evidence." />
            <ol className="inv-track">
              {tranches.length === 0 && <li className="caption muted">No funding plan steps were provided for this package.</li>}
            {tranches.map((t, index) => (
                <li key={t.id} className={`inv-track__node inv-track__node--${t.status === 'Released' ? 'released' : t.status === 'Under Review' || t.status === 'Pending Evidence' ? 'review' : 'locked'}`}>
                  <div className="inv-track__head"><span className="inv-track__num">T{t.number || index + 1}</span><StatusPill>{t.status}</StatusPill></div>
                  <strong>{t.name}</strong>
                  <span className="strong">{formatNaira(t.amount)}{t.sharePercentage > 0 ? ` (${t.sharePercentage}%)` : ''}</span>
                  <span className="caption muted">{t.purpose}</span>
                  <ul className="caption muted" style={{ margin: '4px 0 0', paddingLeft: 16 }}>{t.conditions.map((c) => <li key={c}>{c}</li>)}</ul>
                </li>
              ))}
            </ol>
          </Card>
          <Card>
            <CardHeader title="Package timeline" />
            <Timeline items={[
              { title: 'Funding closes', meta: formatDate(apiPackage.funding_closes_on || apiPackage.end_date), state: isClosed(pkg) ? 'done' : 'active' },
              { title: 'Package start', meta: formatDate(apiPackage.start_date) },
              { title: 'Package end', meta: formatDate(apiPackage.end_date) },
            ]} />
          </Card>
        </div>
      )}

      {tab === 'risks' && (
        <div className="grid-main inv-grid">
          <Card>
            <CardHeader title="Risks for this package" subtitle={pkg.risks.length ? 'Package risks supplied by the cooperative.' : 'No package-specific risks were provided with this package.'} />
            <ul className="stack-sm" style={{ margin: 0, paddingLeft: 20 }}>
              {pkg.risks.map((r, index) => <li key={typeof r === 'string' ? r : r.id || index}>{typeof r === 'string' ? r : r.description || r.name || r.title}</li>)}
            </ul>
          </Card>
          <Card tone="tint">
            <CardHeader title="Three things to remember" />
            <ul className="stack-sm" style={{ margin: 0, paddingLeft: 20 }}>
              <li>A commitment is not received money.</li>
              <li>Approval is not a guarantee of success.</li>
              <li>Crop failure is not fraud.</li>
            </ul>
          </Card>
          <Card className="grid-span">
            <CardHeader title="Risks that apply to every package" action={<Link to="/investor/risk-disclosures" className="small strong">Read the full risk disclosure</Link>} />
            <div className="stack-sm">
              {RISK_ITEMS.map((r) => (
                <div key={r.id}><strong className="small">{r.title}</strong><p className="small muted">{r.detail}</p></div>
              ))}
            </div>
          </Card>
        </div>
      )}

    </div>
  );
}
