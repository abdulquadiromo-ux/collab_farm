import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, CalendarDays, MapPin, MessageSquareWarning, Sprout, TrendingUp, Users } from 'lucide-react';
import { Breadcrumb, Card, CardHeader, InfoList, PageHeader, PageSkeleton, Progress, StatusPill } from '../../components/ui/index.js';
import { LinkButton } from '../../components/ui/Button.jsx';
import { formatDate, formatNaira } from '../../utils/format.js';
import { useInvestorInvestmentsApi } from '../../components/inv/useInvestorInvestmentsApi.js';
import '../../styles/pages/inv.css';

const number = (value) => Number.isFinite(Number(value)) ? Number(value) : 0;
const locationsOf = (locations) => Array.isArray(locations) ? locations.map((location) => typeof location === 'string' ? location : location?.name || location?.location || location?.state).filter(Boolean) : [];

export default function InvestmentDetail() {
  const { id } = useParams();
  const { detail, progressError, loading, error } = useInvestorInvestmentsApi({ investmentId: id });
  if (loading) return <PageSkeleton />;
  if (error || !detail) {
    return <div className="page"><LinkButton to="/investor/investments" variant="outline-green"><ArrowLeft size={16} />Back to investments</LinkButton></div>;
  }

  const investment = detail.investment_details || {};
  const progress = detail.investment_progress || {};
  const packageProgress = detail.package_progress || {};
  const settlement = detail.settlement_info || {};
  const invested = number(investment.amount_invested ?? progress.amount_invested);
  const expectedSettlement = number(settlement.expected_settlement_amount ?? progress.expected_settlement_amount);
  const expectedProfit = number(progress.expected_profit) || Math.max(0, expectedSettlement - invested);
  const status = investment.status || progress.status || detail.status || 'Pending';
  const packageId = detail.package_id || progress.package_id;
  const packageTitle = detail.package_title || progress.package_title || 'Funding package';
  const locations = locationsOf(packageProgress.farm_locations);
  const concernTo = `/investor/complaints/new?packageId=${encodeURIComponent(packageId || '')}`;

  return (
    <div className="page">
      <Breadcrumb items={[{ label: 'Investments', to: '/investor/investments' }, { label: packageTitle }]} />

      <div className="inv-head-card">
        <div className="inv-head-card__id">
          <span className="inv-head-card__icon"><Sprout size={26} /></span>
          <div style={{ minWidth: 0 }}>
            <div className="row-wrap" style={{ gap: 10 }}><h1>{packageTitle}</h1><StatusPill>{status}</StatusPill></div>
            <div className="muted small">{investment.investment_id_code || detail.package_code || detail.investment_id || id} · {detail.category || 'Investment'}</div>
          </div>
        </div>
        <div className="row-wrap">
          {packageId && <LinkButton to={`/investor/packages/${packageId}`} variant="outline">View Package</LinkButton>}
          <LinkButton to={concernTo} variant="outline-green"><MessageSquareWarning size={16} />Raise a concern</LinkButton>
        </div>
      </div>

      <div className="grid-2" style={{ alignItems: 'start' }}>
        <Card>
          <CardHeader title="Your Investment" subtitle="Investment and transaction details from your account." />
          <div className="inv-amount-hero">
            <span className="inv-amount-hero__icon"><Sprout size={22} /></span>
            <div><div className="caption muted">Amount Invested</div><div className="inv-amount-hero__value">{formatNaira(invested)}</div></div>
          </div>
          <InfoList compact items={[
            ['Investment ID', investment.investment_id_code || detail.investment_id || id],
            ['Date Invested', formatDate(investment.date_invested || detail.invested_date_str)],
            ['Transaction Reference', investment.transaction_reference || 'Not provided'],
            ['Investment Status', <StatusPill key="status">{status}</StatusPill>],
            ['Current Stage', detail.current_stage || progress.status || 'Not stated'],
          ]} />
        </Card>
        <Card>
          <CardHeader title="Investment Progress" subtitle="Progress and payout values are estimates supplied by the investment service." action={<strong>{number(progress.progress_percentage)}%</strong>} />
          <Progress value={number(progress.progress_percentage)} label="Investment progress" />
          <InfoList compact items={[
            ['Expected settlement date', formatDate(settlement.expected_settlement_date || progress.expected_settlement_date)],
            ['Expected settlement amount', formatNaira(expectedSettlement)],
            ['Expected profit', formatNaira(expectedProfit)],
            ['Expected payout to date', formatNaira(progress.expected_payout_to_date)],
            ['Expected profit to date', formatNaira(progress.expected_profit_to_date)],
            ['Days elapsed', number(progress.elapsed_days)],
            ['Days remaining', number(progress.remaining_days)],
          ]} />
          <p className="caption muted mt-2">Expected amounts and dates are estimates, not guaranteed returns.</p>
        </Card>
      </div>

      <Card>
        <CardHeader title="Package Progress" subtitle="Funding progress and broad farm coverage for the package." action={<strong>{number(packageProgress.progress_percentage)}%</strong>} />
        <Progress value={number(packageProgress.progress_percentage)} label="Package funding progress" />
        <div className="inv-tiles mt-4">
          <div className="inv-tile"><span className="inv-tile__icon"><TrendingUp size={18} /></span><div><div className="inv-tile__value">{formatNaira(packageProgress.amount_raised)}</div><div className="caption muted">Amount Raised</div></div></div>
          <div className="inv-tile"><span className="inv-tile__icon"><Users size={18} /></span><div><div className="inv-tile__value">{number(packageProgress.farmers_supported)}</div><div className="caption muted">Farmers Supported</div></div></div>
          <div className="inv-tile"><span className="inv-tile__icon"><MapPin size={18} /></span><div><div className="inv-tile__value">{number(packageProgress.locations_count)}</div><div className="caption muted">Locations</div></div></div>
        </div>
        {packageProgress.target_amount != null && <p className="caption muted mt-2">Target amount: {formatNaira(packageProgress.target_amount)} · Farm size: {number(packageProgress.total_farm_size_ha)} ha</p>}
        {locations.length > 0 && <div className="row-wrap mt-2" aria-label="Farm locations">{locations.map((location) => <span key={location} className="chip">{location}</span>)}</div>}
      </Card>

      <Card tone="tint">
        <div className="row between" style={{ flexWrap: 'wrap' }}>
          <div><strong>Settlement information</strong><p className="small muted">Expected settlement: {formatDate(settlement.expected_settlement_date || progress.expected_settlement_date)} · {formatNaira(expectedSettlement)}. These figures are estimates.</p></div>
          <CalendarDays size={22} aria-hidden="true" />
        </div>
      </Card>
      <Link to="/investor/investments" className="small strong">← Back to investments</Link>
    </div>
  );
}
