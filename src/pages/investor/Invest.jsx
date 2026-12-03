import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { CheckCircle2, Download, HandCoins, ShieldAlert } from 'lucide-react';
import { Banner, Breadcrumb, Button, Card, CardHeader, Checkbox, ConfirmDialog, InfoList, MoneyField, PageHeader, PageSkeleton, Progress, Stepper, StatusPill, Timeline } from '../../components/ui/index.js';
import { LinkButton } from '../../components/ui/Button.jsx';
import { formatNaira, formatDate, formatDateTime } from '../../utils/format.js';
import { packageFunding } from '../../utils/rules.js';
import { useInvestor } from '../../components/inv/useInvestor.js';
import { useInvestorPackagesApi } from '../../components/inv/useInvestorPackagesApi.js';
import { authenticatedApiRequest } from '../../utils/api.js';
import { CategoryChip, MissingRecord, PkgStatusChip } from '../../components/inv/Common.jsx';
import { AGREEMENT_SECTIONS, agreementAVersion, downloadText, fundingModelWording, investGate } from '../../components/inv/invData.js';
import '../../styles/pages/inv.css';

const STEPS = ['Amount', 'Risks and agreement', 'Review', 'Confirmation'];

export default function Invest() {
  const { id } = useParams();
  const { data, investor, investments, coopById, toast, accessToken } = useInvestor();
  const { pkg: apiPackage, loading: packageLoading, error: packageError } = useInvestorPackagesApi({ packageId: id });
  // Investments are persisted through the live API. Do not fall back to the
  // locally seeded package fixtures here: their IDs may not exist on the API.
  const pkg = apiPackage;
  const coop = pkg ? (coopById[pkg.coopId] || pkg.cooperative) : null;

  const [step, setStep] = useState(0);
  const [amount, setAmount] = useState('');
  const [riskAccepted, setRiskAccepted] = useState(false);
  const [consent, setConsent] = useState(false);
  const [errors, setErrors] = useState({});
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [result, setResult] = useState(null);
  const [requestError, setRequestError] = useState('');

  useEffect(() => { window.scrollTo?.(0, 0); }, [step]);

  const version = useMemo(() => agreementAVersion(data.contracts), [data.contracts]);
  const gate = useMemo(() => (pkg ? investGate(investor, pkg) : []), [investor, pkg]);

  if (packageLoading && !pkg) return <PageSkeleton />;
  if (!pkg) {
    return <div className="page"><MissingRecord title="Package not available" text={packageError || 'We could not confirm this funding package with the investment service. Please return to the package list and try again.'} to="/investor/packages" label="Back to Funding Packages" /></div>;
  }

  const remaining = Math.max(0, pkg.amount - pkg.committed);
  const maxAllowed = Math.min(pkg.maxInvestment, remaining);
  const funding = packageFunding(pkg);
  const model = fundingModelWording(pkg.returnStructure);
  const held = investments.filter((i) => i.packageId === pkg.id);
  const chips = [...new Set([pkg.minInvestment, maxAllowed])].filter((v) => v > 0 && v >= pkg.minInvestment && v <= maxAllowed).sort((a, b) => a - b);

  // Only block before the API creates the investment.
  if (!result && gate.length > 0) {
    return (
      <div className="page">
        <Breadcrumb items={[{ label: 'Funding Packages', to: '/investor/packages' }, { label: pkg.name, to: `/investor/packages/${pkg.id}` }, { label: 'Invest' }]} />
        <PageHeader title={`Invest in ${pkg.name}`} subtitle="This commitment cannot be made right now." />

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

  const nextFromAmount = () => {
    const err = amountError();
    setErrors(err ? { amount: err } : {});
    if (!err) setStep(1);
  };

  const nextFromRisks = () => {
    const next = {};
    if (!riskAccepted) next.risks = 'Tick the box to confirm you have read and understood the risks.';
    if (!consent) next.consent = 'Tick the box to agree to the agreement.';
    setErrors(next);
    if (Object.keys(next).length === 0) setStep(2);
  };

  const downloadPreview = () => downloadText(
    `agreement-a-${pkg.id}-${version}-preview.txt`,
    [`INVESTOR FUNDING AGREEMENT (Agreement A) ${version}, PREVIEW`, `Package: ${pkg.name}`, `Funding model: ${pkg.returnStructure}. ${model.text}`, 'Terms are configurable and set in the signed agreement. Illustrative only.', '', ...AGREEMENT_SECTIONS.map(([h, t]) => `${h}\n  ${t}`)].join('\n'),
  );

  const confirm = async () => {
    setSaving(true);
    setRequestError('');
    try {
      const response = await authenticatedApiRequest(`/investments/${encodeURIComponent(pkg.id)}`, {
        accessToken,
        method: 'POST',
        body: { amount: Number(amount) },
      });
      const record = response?.investment || response?.data || response;
      const investmentId = record?.id || record?.investment_id;
      if (!investmentId) throw new Error('The investment service did not return an investment ID.');
      setResult({
        id: String(investmentId),
        amount: Number(record.amount) || Number(amount),
        status: record.status || 'Pending',
        expectedReturns: Number(record.expected_returns) || 0,
        dueDate: record.due_date || '',
        at: record.created_at || new Date().toISOString(),
      });
      setConfirmOpen(false);
      setStep(3);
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
    ['Purpose', 'Farming inputs and costs in the approved budget, released in tranches'],
    ['Approval status', `Package ${pkg.status}. Approved by CollabFarm review. Approval is not a guarantee of success or returns.`],
  ];

  return (
    <div className="page">
      <Breadcrumb items={[{ label: 'Funding Packages', to: '/investor/packages' }, { label: pkg.name, to: `/investor/packages/${pkg.id}` }, { label: 'Invest' }]} />
      <PageHeader title={`Invest in ${pkg.name}`} subtitle="Four short steps to submit your investment." />
      {requestError && <Banner tone="danger" title="Investment request failed">{requestError}</Banner>}

      <Card><Stepper steps={STEPS} current={step} /></Card>

      {step < 3 && (
        <div className="inv-invest">
          <div className="stack">
            {step === 0 && (
              <>
                <Card>
                  <CardHeader title="How much would you like to invest?" subtitle="Enter the amount in Naira. It must meet the package minimum and stay within the package limits." />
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
                <Card>
                  <CardHeader title="Investment processing" subtitle="Your investment request will be processed by CollabFarm. Its status will be shown after the service accepts it." />
                  <p className="small muted">You can review the investment status, progress and expected settlement from your Investments page after submission.</p>
                </Card>
                <div className="inv-step-actions">
                  <LinkButton to={`/investor/packages/${pkg.id}`} variant="outline">Back to package</LinkButton>
                  <Button onClick={nextFromAmount}>Continue</Button>
                </div>
              </>
            )}

            {step === 1 && (
              <>
                <Card>
                  <CardHeader title="Understand the risks" subtitle="Read the risk summary below and confirm you understand it before continuing. Investing can lead to loss." action={<Link to="/investor/risk-disclosures" className="small strong">Full risk disclosure</Link>} />
                  <div className="inv-risk-list">
                    <p className="inv-risk-prose">
                      Investing in agriculture carries real risk, and you can lose some or all of the money you put in. Crops can fail through drought, flooding, pests, or disease, and a genuine crop failure is not fraud. Market prices can fall before harvest and reduce what is available to share, while planting, harvest, sales, and payments can be delayed because all dates are estimates. There is also a risk of default or non-payment if the cooperative or farmers cannot repay in full or on time. Returns shown are estimates only, and approval of a package is not a guarantee of success or profit. Your money is tied up until the agreed settlement date and cannot be withdrawn early. Finally, CollabFarm does not hold or pool your money, and initiating a payment is not proof of receipt until confirmed by the regulated financial partner.
                    </p>
                    <div className="inv-risk-item">
                      <Checkbox
                        checked={riskAccepted}
                        onChange={(v) => { setRiskAccepted(v); setErrors((s) => ({ ...s, risks: undefined })); }}
                        error={errors.risks}
                      >
                        I have read and understood all the risks above, including the possibility of losing some or all of the money I put in.
                      </Checkbox>
                    </div>
                  </div>
                </Card>
                <Card>
                  <CardHeader title={`Agreement A summary (${version})`} subtitle="Review these terms and confirm your understanding before submitting." action={<Button size="sm" variant="outline-green" onClick={downloadPreview}><Download size={16} />Preview</Button>} />
                  <div className="inv-agreement mt-4">
                    <dl>
                      {AGREEMENT_SECTIONS.map(([h, t]) => (<div key={h}><dt>{h}</dt><dd>{t}</dd></div>))}
                    </dl>
                  </div>
                </Card>
                <Card>
                  <CardHeader title="Acknowledge the agreement" subtitle="Confirm that you accept the terms." />
                  <div className="stack">
                    <Checkbox checked={consent} onChange={(v) => { setConsent(v); setErrors((s) => ({ ...s, consent: undefined })); }} error={errors.consent}>
                      I have read the Agreement A summary ({version}), I understand the funding model above, and I agree to be bound by the signed agreement.
                    </Checkbox>
                  </div>
                </Card>
                <div className="inv-step-actions">
                  <Button variant="outline" onClick={() => setStep(0)}>Back</Button>
                  <Button onClick={nextFromRisks}>Continue to review</Button>
                </div>
              </>
            )}

            {step === 2 && (
              <>
                <Card>
                  <CardHeader title="Review your investment" subtitle="Check the details before submitting your investment request." />
                  <InfoList items={[
                    ...summaryRows,
                    ['Agreement acknowledgment', `Agreement A ${version}, accepted`],
                    ['Risks acknowledged', 'Confirmed'],
                  ]} />

                </Card>
                <div className="inv-step-actions">
                  <Button variant="outline" onClick={() => setStep(1)}>Back</Button>
                  <Button onClick={() => setConfirmOpen(true)}>Submit investment</Button>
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

      {step === 3 && result && (
        <>
          <Card>
            <div className="inv-success">
              <span className="inv-success__icon"><CheckCircle2 size={36} /></span>
              <h2>Your investment was created</h2>
              <p className="muted" style={{ maxWidth: 520 }}>
                The investment service accepted your request. Check its status, progress and settlement details from your Investments page.
              </p>
              <StatusPill>{result.status}</StatusPill>
            </div>
            <InfoList compact items={[
              ['Investment reference', <strong key="r">{result.id}</strong>],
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
              { title: 'Investment created', meta: formatDateTime(result.at), body: 'The investment service returned this record.', state: 'done' },
              { title: 'Investment status', meta: result.status, state: 'active' },
              { title: 'Expected settlement', meta: result.dueDate ? formatDate(result.dueDate) : 'Not supplied' },
              { title: 'Updates and returns', meta: `You will see progress, disbursements and any distribution on your investment page. The estimated return of about ${pkg.expectedRoiPct}% is not guaranteed.` },
            ]} />
          </Card>
          <div className="inv-step-actions">
            <LinkButton to="/investor/packages" variant="outline">Back to packages</LinkButton>
            <div className="row-wrap">
              <LinkButton to={`/investor/investments/${result.id}`}><HandCoins size={16} />View investment</LinkButton>
            </div>
          </div>
        </>
      )}

      <ConfirmDialog
        open={confirmOpen}
        onClose={() => !saving && setConfirmOpen(false)}
        onConfirm={confirm}
        loading={saving}
        tone="green"
        icon={ShieldAlert}
        title="Submit your investment"
        message="Check the amount and package before submitting."
        summary={summaryRows}
        confirmLabel="Submit investment"
        cancelLabel="Go back"
      />
    </div>
  );
}
