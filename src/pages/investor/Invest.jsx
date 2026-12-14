import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { CheckCircle2, FileCheck2, FileSignature, HandCoins, ShieldAlert } from 'lucide-react';
import { Banner, Breadcrumb, Button, Card, CardHeader, ConfirmDialog, InfoList, MoneyField, PageHeader, PageSkeleton, Progress, Stepper, StatusPill, Timeline } from '../../components/ui/index.js';
import { LinkButton } from '../../components/ui/Button.jsx';
import { formatNaira, formatDate, formatDateTime } from '../../utils/format.js';
import { packageFunding } from '../../utils/rules.js';
import { useInvestor } from '../../components/inv/useInvestor.js';
import { useInvestorPackagesApi } from '../../components/inv/useInvestorPackagesApi.js';
import { authenticatedApiRequest } from '../../utils/api.js';
import { CategoryChip, MissingRecord, PkgStatusChip } from '../../components/inv/Common.jsx';
import { investGate } from '../../components/inv/invData.js';
import InvestmentAgreementModal from '../../components/inv/InvestmentAgreementModal.jsx';
import {
  AGREEMENT_DOC_VERSION,
  buildAgreementSummarySnapshot,
  buildPackageRisksList,
  getPackageAgreementStatus,
} from '../../components/inv/agreementsApi.js';
import '../../styles/pages/inv.css';

const STEPS = ['Amount & Agreement', 'Review & Confirm', 'Completed'];

export default function Invest() {
  const { id } = useParams();
  const { investor, coopById, toast, accessToken } = useInvestor();
  const { pkg: apiPackage, loading: packageLoading, error: packageError } = useInvestorPackagesApi({ packageId: id });
  const pkg = apiPackage;
  const coop = pkg ? (coopById[pkg.coopId] || pkg.cooperative) : null;

  const [step, setStep] = useState(0);
  const [amount, setAmount] = useState('');
  const [errors, setErrors] = useState({});
  const [agreementModalOpen, setAgreementModalOpen] = useState(false);
  const [advanceAfterAccept, setAdvanceAfterAccept] = useState(false);
  const [activeAgreement, setActiveAgreement] = useState(null);
  const [statusLoading, setStatusLoading] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [result, setResult] = useState(null);
  const [requestError, setRequestError] = useState('');

  useEffect(() => { window.scrollTo?.(0, 0); }, [step]);

  // Check if the investor already has an unused accepted agreement for this package.
  useEffect(() => {
    if (!accessToken || !pkg?.id) return undefined;
    const controller = new AbortController();
    setStatusLoading(true);
    getPackageAgreementStatus({ accessToken, packageId: pkg.id, signal: controller.signal })
      .then((status) => {
        if (status.hasActiveAgreement && status.agreementId) {
          setActiveAgreement({
            id: status.agreementId,
            reference: status.reference || status.agreementId,
            agreementVersion: status.agreementVersion || AGREEMENT_DOC_VERSION,
            acceptedAt: status.acceptedAt || '',
          });
        } else {
          setActiveAgreement(null);
        }
      })
      .catch(() => {})
      .finally(() => { if (!controller.signal.aborted) setStatusLoading(false); });
    return () => controller.abort();
  }, [accessToken, pkg?.id]);

  const gate = useMemo(() => (pkg ? investGate(investor, pkg) : []), [investor, pkg]);

  if (packageLoading && !pkg) return <PageSkeleton />;
  if (!pkg) {
    return (
      <div className="page">
        <MissingRecord
          title="Package not available"
          text={packageError || 'We could not confirm this funding package with the investment service. Please return to the package list and try again.'}
          to="/investor/packages"
          label="Back to Funding Packages"
        />
      </div>
    );
  }

  const remaining = Math.max(0, pkg.amount - pkg.committed);
  const maxAllowed = Math.min(pkg.maxInvestment, remaining);
  const funding = packageFunding(pkg);
  const chips = [...new Set([pkg.minInvestment, maxAllowed])]
    .filter((v) => v > 0 && v >= pkg.minInvestment && v <= maxAllowed)
    .sort((a, b) => a - b);

  if (!result && gate.length > 0) {
    return (
      <div className="page">
        <Breadcrumb items={[{ label: 'Funding Packages', to: '/investor/packages' }, { label: pkg.name, to: `/investor/packages/${pkg.id}` }, { label: 'Invest' }]} />
        <PageHeader title={`Invest in ${pkg.name}`} subtitle="This commitment cannot be made right now." />
        <Card tone="tint">
          <CardHeader title="Why you cannot invest yet" subtitle="Resolve the items below to invest in this package." />
          <ul className="stack-sm" style={{ margin: 0, paddingLeft: 20 }}>
            {gate.map((reason) => (
              <li key={reason.id}>
                <span>{reason.text}</span>
                {reason.to && <span> <Link to={reason.to} className="strong">{reason.toLabel || 'Resolve'}</Link></span>}
              </li>
            ))}
          </ul>
        </Card>
        <div><LinkButton to={`/investor/packages/${pkg.id}`} variant="outline-green">Back to package</LinkButton></div>
      </div>
    );
  }

  const amountError = () => {
    if (!amount) return 'Enter the amount you want to commit.';
    if (amount < pkg.minInvestment) return `The smallest commitment is ${formatNaira(pkg.minInvestment)}.`;
    if (amount > pkg.maxInvestment) return `The largest single commitment is ${formatNaira(pkg.maxInvestment)}.`;
    if (amount > remaining) return `Only ${formatNaira(remaining)} is still open in this package. Enter that amount or less.`;
    return '';
  };

  const openAgreementModal = (shouldAdvance = false) => {
    const err = amountError();
    if (err) {
      setErrors({ amount: err });
      return;
    }
    setErrors({});
    setAdvanceAfterAccept(shouldAdvance);
    setAgreementModalOpen(true);
  };

  const continueToReview = () => {
    const err = amountError();
    if (err) {
      setErrors({ amount: err });
      return;
    }
    setErrors({});
    if (!activeAgreement) {
      setAdvanceAfterAccept(true);
      setAgreementModalOpen(true);
      return;
    }
    setStep(1);
  };

  const openConfirmSubmission = () => {
    if (!activeAgreement) {
      setAdvanceAfterAccept(false);
      setAgreementModalOpen(true);
      return;
    }
    setConfirmOpen(true);
  };

  const confirm = async () => {
    if (!activeAgreement) {
      setConfirmOpen(false);
      setAgreementModalOpen(true);
      return;
    }
    setSaving(true);
    setRequestError('');
    try {
      const numericAmount = Number(amount);
      const acknowledgedRisks = buildPackageRisksList(pkg);
      const agreementSummary = buildAgreementSummarySnapshot(pkg, coop?.name || '', numericAmount);
      const response = await authenticatedApiRequest(`/investments/${encodeURIComponent(pkg.id)}`, {
        accessToken,
        method: 'POST',
        body: {
          amount: numericAmount,
          agreement_id: activeAgreement?.id || null,
          accepted_terms: true,
          accepted_risk_disclosure: true,
          agreement_version: activeAgreement?.agreementVersion || AGREEMENT_DOC_VERSION,
          acknowledged_risks: acknowledgedRisks,
          agreement_summary: agreementSummary,
        },
      });
      const record = response?.investment || response?.data || response;
      const investmentId = record?.id || record?.investment_id;
      if (!investmentId) throw new Error('The investment service did not return an investment ID.');
      setResult({
        id: String(investmentId),
        amount: Number(record.amount) || numericAmount,
        status: record.status || 'Pending',
        expectedReturns: Number(record.expected_returns) || 0,
        dueDate: record.due_date || '',
        at: record.created_at || new Date().toISOString(),
        agreementId: record.agreement_id || activeAgreement.id,
        agreementReference: record.agreement_reference || activeAgreement.reference,
      });
      setConfirmOpen(false);
      setStep(2);
      toast('Your investment was created.', 'success');
    } catch (error) {
      setRequestError(error.message || 'We could not create your investment. Please try again.');
      setConfirmOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const summaryRows = [
    ['Recipient', `${pkg.name}, run by ${coop?.name || 'the cooperative'}`],
    ['Amount to invest', formatNaira(amount)],
    ['Purpose', 'Farming inputs and costs in the approved budget, released in installments'],
    ['Agreement & risks', activeAgreement
      ? `Accepted (${activeAgreement.reference} · v${activeAgreement.agreementVersion})`
      : 'Pending acceptance'],
    ['Approval status', `Package ${pkg.status}. Approved by CollabFarm review. Approval is not a guarantee of success or returns.`],
  ];

  return (
    <div className="page">
      <Breadcrumb items={[{ label: 'Funding Packages', to: '/investor/packages' }, { label: pkg.name, to: `/investor/packages/${pkg.id}` }, { label: 'Invest' }]} />
      <PageHeader title={`Invest in ${pkg.name}`} subtitle="Enter your amount, accept the package agreement and risk disclosures, and confirm your investment." />
      {requestError && <Banner tone="danger" title="Investment request failed">{requestError}</Banner>}

      <Card><Stepper steps={STEPS} current={step} /></Card>

      {step < 2 && (
        <div className="inv-invest">
          <div className="stack">
            {step === 0 && (
              <>
                <Card>
                  <CardHeader title="1. How much would you like to invest?" subtitle="Enter the amount in Naira. It must meet the package minimum and stay within the package limits." />
                  <div className="stack">
                    <MoneyField
                      label="Amount to commit"
                      required
                      value={amount}
                      onChange={(v) => { setAmount(v); setErrors({}); }}
                      error={errors.amount}
                      hint={`Minimum ${formatNaira(pkg.minInvestment)}. Maximum ${formatNaira(Math.min(pkg.maxInvestment, remaining))}.`}
                    />
                    <div>
                      <div className="caption muted" style={{ marginBottom: 6 }}>Quick amounts</div>
                      <div className="inv-chips" role="group" aria-label="Quick amounts">
                        {chips.map((v) => (
                          <button key={v} type="button" className="inv-chips__chip" aria-pressed={amount === v} onClick={() => { setAmount(v); setErrors({}); }}>
                            {v === maxAllowed && v !== pkg.minInvestment ? `Maximum ${formatNaira(v)}` : formatNaira(v)}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </Card>

                <Card tone={activeAgreement ? 'green' : undefined}>
                  <CardHeader
                    title="2. Investment Agreement & Risk Disclosure"
                    subtitle="You must accept the investment terms and acknowledge all risk disclosures for this package before your investment can proceed."
                    action={(
                      <StatusPill tone={activeAgreement ? 'green' : 'amber'}>
                        {statusLoading ? 'Checking…' : activeAgreement ? 'Accepted' : 'Required'}
                      </StatusPill>
                    )}
                  />
                  {activeAgreement ? (
                    <div className="stack-sm">
                      <InfoList
                        compact
                        items={[
                          ['Agreement reference', <strong key="ref">{activeAgreement.reference}</strong>],
                          ['Document version', `v${activeAgreement.agreementVersion}`],
                          ...(activeAgreement.acceptedAt ? [['Accepted on', formatDateTime(activeAgreement.acceptedAt)]] : []),
                          ['Terms & risk disclosures', 'Accepted and recorded'],
                        ]}
                      />
                      <div className="row-wrap" style={{ gap: 10 }}>
                        <Button size="sm" variant="outline-green" onClick={() => openAgreementModal(false)}>
                          <FileSignature size={15} />Review terms again
                        </Button>
                        {activeAgreement.id && (
                          <Link to={`/investor/contracts/${activeAgreement.id}`} className="small strong">
                            View in Agreements history
                          </Link>
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="stack-sm">
                      <p className="small muted" style={{ margin: 0 }}>
                        Open the agreement modal to read the funding terms and acknowledge all agricultural and liquidity risks for <strong>{pkg.name}</strong>. Without accepting the agreement, an investment cannot be confirmed.
                      </p>
                      <div>
                        <Button variant="outline-green" onClick={() => openAgreementModal(false)}>
                          <FileSignature size={16} />Review and accept agreement
                        </Button>
                      </div>
                    </div>
                  )}
                </Card>

                <div className="inv-step-actions">
                  <LinkButton to={`/investor/packages/${pkg.id}`} variant="outline">Back to package</LinkButton>
                  <Button onClick={continueToReview}>
                    {activeAgreement ? 'Continue to review' : 'Accept agreement & continue'}
                  </Button>
                </div>
              </>
            )}

            {step === 1 && (
              <>
                <Card>
                  <CardHeader title="Review your investment" subtitle="Verify your amount and recorded agreement before confirming your investment." />
                  <InfoList
                    items={[
                      ...summaryRows,
                      ...(activeAgreement?.acceptedAt ? [['Accepted timestamp', formatDateTime(activeAgreement.acceptedAt)]] : []),
                      ['Risks acknowledged', 'All package and agricultural risk disclosures accepted'],
                    ]}
                  />
                </Card>
                <div className="inv-step-actions">
                  <Button variant="outline" onClick={() => setStep(0)}>Back</Button>
                  <Button onClick={openConfirmSubmission} disabled={!activeAgreement}>
                    <FileCheck2 size={16} />Confirm investment
                  </Button>
                </div>
              </>
            )}
          </div>

          <aside className="inv-invest__side">
            <Card>
              <div className="row between"><CategoryChip category={pkg.category} /><PkgStatusChip status={pkg.status} /></div>
              <h2 style={{ marginTop: 10 }}>{pkg.name}</h2>
              <p className="caption muted">by {coop?.name}</p>
              <div className="stack-sm mt-4">
                <div className="row between small"><span>{funding.pct}% funded</span><span className="muted">{formatNaira(pkg.raised)} of {formatNaira(pkg.amount)}</span></div>
                <Progress value={funding.pct} label="Package funding progress" />
              </div>
              <InfoList compact items={[
                ['Your amount', amount ? <strong key="a">{formatNaira(amount)}</strong> : 'Not entered'],
                ['Agreement', activeAgreement ? <StatusPill key="ag" tone="green">Accepted</StatusPill> : <StatusPill key="ag" tone="amber">Required</StatusPill>],
                ['Smallest', formatNaira(pkg.minInvestment)],
                ['Largest', formatNaira(pkg.maxInvestment)],
                ['Still open', formatNaira(remaining)],
                ['Closes', formatDate(pkg.closingDate)],
                ['Estimated return', `About ${pkg.expectedRoiPct}% (estimate)`],
              ]} />
            </Card>
          </aside>
        </div>
      )}

      {step === 2 && result && (
        <>
          <Card>
            <div className="inv-success">
              <span className="inv-success__icon"><CheckCircle2 size={36} /></span>
              <h2>Your investment was created</h2>
              <p className="muted" style={{ maxWidth: 520 }}>
                The investment service accepted your request and linked your signed agreement and risk disclosure. Check your status, progress and agreement history anytime.
              </p>
              <StatusPill>{result.status}</StatusPill>
            </div>
            <InfoList compact items={[
              ['Investment reference', <strong key="r">{result.id}</strong>],
              ...(result.agreementReference ? [['Agreement reference', result.agreementReference]] : []),
              ['Package', pkg.name],
              ['Amount', formatNaira(result.amount)],
              ['Expected returns', result.expectedReturns ? formatNaira(result.expectedReturns) : 'Not supplied'],
              ['Expected settlement date', formatDate(result.dueDate)],
              ['Created', formatDateTime(result.at)],
            ]} />
          </Card>
          <Card>
            <CardHeader title="What happens next" />
            <Timeline items={[
              { title: 'Agreement and risk disclosure recorded', meta: result.agreementReference || 'Accepted', body: 'Saved permanently in your Agreements history.', state: 'done' },
              { title: 'Investment created', meta: formatDateTime(result.at), body: 'The investment service returned this record.', state: 'done' },
              { title: 'Investment status', meta: result.status, state: 'active' },
              { title: 'Expected settlement', meta: result.dueDate ? formatDate(result.dueDate) : 'Not supplied' },
              { title: 'Updates and returns', meta: `You will see progress, disbursements and any distribution on your investment page. The estimated return of about ${pkg.expectedRoiPct}% is not guaranteed.` },
            ]} />
          </Card>
          <div className="inv-step-actions">
            <LinkButton to="/investor/packages" variant="outline">Back to packages</LinkButton>
            <div className="row-wrap" style={{ gap: 10 }}>
              {result.agreementId && (
                <LinkButton to={`/investor/contracts/${result.agreementId}`} variant="outline-green">
                  <FileSignature size={16} />View agreement
                </LinkButton>
              )}
              <LinkButton to={`/investor/investments/${result.id}`}><HandCoins size={16} />View investment</LinkButton>
            </div>
          </div>
        </>
      )}

      <InvestmentAgreementModal
        open={agreementModalOpen}
        onClose={() => {
          setAgreementModalOpen(false);
          setAdvanceAfterAccept(false);
        }}
        pkg={pkg}
        coopName={coop?.name || ''}
        amount={amount}
        onAccepted={(record) => {
          setActiveAgreement({
            id: record.id,
            reference: record.reference || record.id,
            agreementVersion: record.agreementVersion || AGREEMENT_DOC_VERSION,
            acceptedAt: record.acceptedAt || new Date().toISOString(),
          });
          if (advanceAfterAccept) {
            setStep(1);
          }
          setAdvanceAfterAccept(false);
        }}
      />

      <ConfirmDialog
        open={confirmOpen}
        onClose={() => !saving && setConfirmOpen(false)}
        onConfirm={confirm}
        loading={saving}
        tone="green"
        icon={ShieldAlert}
        title="Confirm your investment"
        message="Check the amount, package, and accepted agreement before submitting."
        summary={summaryRows}
        confirmLabel="Submit investment"
        cancelLabel="Go back"
      />
    </div>
  );
}
