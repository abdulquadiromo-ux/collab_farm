import { useEffect, useMemo, useState } from 'react';
import { Download, FileCheck2, ShieldAlert } from 'lucide-react';
import { Banner, Button, Checkbox, InfoList, Modal } from '../ui/index.js';
import { formatDate, formatNaira } from '../../utils/format.js';
import { useApp } from '../../context/AppContext.jsx';
import { AGREEMENT_SECTIONS, RISK_ITEMS, downloadText, fundingModelWording } from './invData.js';
import {
  AGREEMENT_DOC_VERSION,
  acceptInvestmentAgreement,
  buildAgreementSummarySnapshot,
  buildPackageRisksList,
} from './agreementsApi.js';

export default function InvestmentAgreementModal({
  open,
  onClose,
  pkg,
  coopName = '',
  amount,
  onAccepted,
}) {
  const { accessToken, toast } = useApp();
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [acceptedRisks, setAcceptedRisks] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [apiError, setApiError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      setAcceptedTerms(false);
      setAcceptedRisks(false);
      setFieldErrors({});
      setApiError('');
      setSubmitting(false);
    }
  }, [open, pkg?.id]);

  const packageExtraRisks = useMemo(() => (
    Array.isArray(pkg?.risks)
      ? pkg.risks
          .map((r) => (typeof r === 'string' ? r.trim() : String(r?.description || r?.title || r?.name || '').trim()))
          .filter(Boolean)
      : []
  ), [pkg?.risks]);

  if (!pkg) return null;

  const model = fundingModelWording(pkg.returnStructure || '');
  const numericAmount = Number(amount);
  const hasAmount = Number.isFinite(numericAmount) && numericAmount > 0;

  const downloadPreview = () => {
    const lines = [
      `COLLABFARM INVESTOR FUNDING AGREEMENT & RISK DISCLOSURE (v${AGREEMENT_DOC_VERSION}) - PREVIEW`,
      `Package: ${pkg.name}${coopName ? ` (${coopName})` : ''}`,
      hasAmount ? `Intended commitment: ${formatNaira(numericAmount)}` : '',
      `Funding structure: ${model.kind}. ${model.text}`,
      '',
      '--- INVESTMENT AGREEMENT TERMS ---',
      ...AGREEMENT_SECTIONS.map(([heading, text]) => `${heading}\n  ${text}`),
      '',
      '--- RISK DISCLOSURES ---',
      ...RISK_ITEMS.map((r, i) => `${i + 1}. ${r.title}: ${r.detail} (You confirm: ${r.short})`),
      ...packageExtraRisks.map((r, i) => `${RISK_ITEMS.length + i + 1}. Package risk: ${r}`),
    ].filter((line) => line !== '');
    downloadText(`agreement-${pkg.id}-v${AGREEMENT_DOC_VERSION}-preview.txt`, lines.join('\n'));
  };

  const handleAccept = async () => {
    const nextErrors = {};
    if (!acceptedTerms) {
      nextErrors.terms = 'Tick this box to confirm you agree to the investment terms.';
    }
    if (!acceptedRisks) {
      nextErrors.risks = 'Tick this box to confirm you have read and acknowledged all risk disclosures.';
    }
    setFieldErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setSubmitting(true);
    setApiError('');
    try {
      const acknowledgedRisks = buildPackageRisksList(pkg);
      const agreementSummary = buildAgreementSummarySnapshot(pkg, coopName, hasAmount ? numericAmount : null);
      const record = await acceptInvestmentAgreement({
        accessToken,
        packageId: pkg.id,
        amount: hasAmount ? numericAmount : null,
        agreementVersion: AGREEMENT_DOC_VERSION,
        acknowledgedRisks,
        agreementSummary,
      });
      toast(`Agreement ${record.reference || ''} accepted and recorded.`.trim(), 'success');
      onAccepted?.(record);
      onClose?.();
    } catch (err) {
      setApiError(err.message || 'We could not record your agreement acceptance. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={() => !submitting && onClose?.()}
      title="Investment Agreement & Risk Disclosure"
      wide
      white
      footer={(
        <>
          <Button variant="outline" onClick={onClose} disabled={submitting}>Cancel</Button>
          <Button onClick={handleAccept} loading={submitting}>
            <FileCheck2 size={16} />Accept agreement and risks
          </Button>
        </>
      )}
    >
      <div className="stack">
        {apiError && (
          <Banner tone="danger" title="Could not record agreement">
            {apiError}
          </Banner>
        )}

        <Banner tone="info" title="Mandatory before confirming your investment">
          Read the investment terms and all risk disclosures below. Your acceptance is saved to your Agreements history with a timestamp and reference before your investment can be confirmed.
        </Banner>

        <InfoList
          compact
          items={[
            ['Package', `${pkg.name}${coopName ? ` · ${coopName}` : ''}`],
            ['Category and tier', [pkg.category, pkg.tier].filter(Boolean).join(' · ') || 'Funding package'],
            ['Intended investment', hasAmount ? <strong key="amt">{formatNaira(numericAmount)}</strong> : 'To be confirmed'],
            ['Estimated return', `About ${pkg.expectedRoiPct}% over ${pkg.tenureMonths || 0} month${pkg.tenureMonths === 1 ? '' : 's'} (estimate, never guaranteed)`],
            ['Cooperative profit share', `${pkg.coopSharePct ?? 0}%`],
            ...(pkg.closingDate ? [['Funding closes', formatDate(pkg.closingDate)]] : []),
            ['Document version', `v${AGREEMENT_DOC_VERSION}`],
          ]}
        />

        <section className="stack-sm" style={{ border: '1px solid var(--grey-200)', borderRadius: 12, padding: 16, background: 'var(--grey-100)' }}>
          <div className="row-wrap" style={{ justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
            <div>
              <h3 className="strong" style={{ margin: 0, fontSize: 15 }}>1. Investment Agreement Terms (v{AGREEMENT_DOC_VERSION})</h3>
              <p className="caption muted" style={{ margin: 0 }}>{model.kind}: {model.text}</p>
            </div>
            <Button size="sm" variant="outline-green" onClick={downloadPreview}>
              <Download size={14} />Download copy
            </Button>
          </div>
          <div style={{ maxHeight: 210, overflowY: 'auto', paddingRight: 6, background: 'var(--white)', border: '1px solid var(--grey-200)', borderRadius: 8, padding: 12 }}>
            <dl className="stack-sm" style={{ margin: 0 }}>
              {AGREEMENT_SECTIONS.map(([heading, text]) => (
                <div key={heading}>
                  <dt className="strong small">{heading}</dt>
                  <dd className="small muted" style={{ margin: '2px 0 0' }}>{text}</dd>
                </div>
              ))}
            </dl>
          </div>
          <Checkbox
            checked={acceptedTerms}
            onChange={(val) => {
              setAcceptedTerms(val);
              setFieldErrors((curr) => ({ ...curr, terms: undefined }));
            }}
            error={fieldErrors.terms}
          >
            I have read and accept the Investment Agreement (v{AGREEMENT_DOC_VERSION}) terms for <strong>{pkg.name}</strong>, including the installment release conditions and funding structure.
          </Checkbox>
        </section>

        <section className="stack-sm" style={{ border: '1px solid var(--grey-200)', borderRadius: 12, padding: 16, background: '#fffdf7' }}>
          <div className="row" style={{ gap: 8, alignItems: 'center' }}>
            <ShieldAlert size={18} color="var(--yellow-600)" aria-hidden="true" />
            <div>
              <h3 className="strong" style={{ margin: 0, fontSize: 15 }}>2. Risk Disclosures ({RISK_ITEMS.length + packageExtraRisks.length} items)</h3>
              <p className="caption muted" style={{ margin: 0 }}>Agricultural investments carry real risk. Review every item below before proceeding.</p>
            </div>
          </div>
          <div style={{ maxHeight: 220, overflowY: 'auto', background: 'var(--white)', border: '1px solid var(--grey-200)', borderRadius: 8, padding: 12 }}>
            <ul className="stack-sm" style={{ margin: 0, paddingLeft: 18 }}>
              {RISK_ITEMS.map((risk) => (
                <li key={risk.id} className="small">
                  <strong>{risk.title}:</strong> {risk.detail}{' '}
                  <span className="muted">({risk.short})</span>
                </li>
              ))}
              {packageExtraRisks.map((risk, index) => (
                <li key={`pkg-risk-${index}`} className="small">
                  <strong>Package-specific risk:</strong> {risk}
                </li>
              ))}
            </ul>
          </div>
          <Checkbox
            checked={acceptedRisks}
            onChange={(val) => {
              setAcceptedRisks(val);
              setFieldErrors((curr) => ({ ...curr, risks: undefined }));
            }}
            error={fieldErrors.risks}
          >
            I have read and acknowledge all {RISK_ITEMS.length + packageExtraRisks.length} risk disclosures above. I understand that returns are estimates, my capital is at risk of partial or total loss, committed funds cannot be withdrawn early, and CollabFarm does not hold investor money.
          </Checkbox>
        </section>
      </div>
    </Modal>
  );
}
