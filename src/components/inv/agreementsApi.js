import { API_BASE_URL, apiErrorMessage } from '../../utils/api.js';
import { formatDate, formatDateTime, formatNaira } from '../../utils/format.js';
import { AGREEMENT_SECTIONS, RISK_ITEMS, fundingModelWording } from './invData.js';

export const AGREEMENT_DOC_VERSION = '1.0';

const CATEGORY_LABELS = {
  CROP_FARMING: 'Crop Farming',
  FISHERY: 'Fishery',
  MIXED_FARMING: 'Mixed Farming',
  LIVESTOCK: 'Livestock',
  POULTRY: 'Poultry',
  CUSTOM: 'Custom',
};

const TYPE_LABELS = {
  STARTER: 'Starter',
  GROWTH: 'Growth',
  COMMERCIAL: 'Commercial',
  CUSTOM: 'Custom',
};

function cleanEnum(value, map = {}) {
  const raw = String(value || '').trim();
  if (!raw) return '';
  const key = raw.toUpperCase().replace(/[\s-]+/g, '_');
  if (map[key]) return map[key];
  return raw
    .replace(/[_-]+/g, ' ')
    .toLowerCase()
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

const numOr = (value, fallback = 0) => (Number.isFinite(Number(value)) ? Number(value) : fallback);

export function mapAgreementRecord(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const pkg = raw.package && typeof raw.package === 'object' ? raw.package : {};
  const inv = raw.investment && typeof raw.investment === 'object' ? raw.investment : null;
  const investmentId = raw.investment_id || inv?.investment_id || inv?.id || null;
  const intendedAmount = raw.amount != null && raw.amount !== '' ? numOr(raw.amount, null) : null;
  const investmentAmount = inv?.amount != null ? numOr(inv.amount, null) : null;
  const hasFlatInvestment = Boolean(investmentId || raw.investment_reference || raw.investment_status);

  return {
    ...raw,
    id: String(raw.id || raw.agreement_id || ''),
    reference: raw.reference || String(raw.id || ''),
    investorId: raw.investor_id || '',
    investorName: raw.investor_name || '',
    investorEmail: raw.investor_email || '',
    packageId: pkg.id || raw.package_id || '',
    package: {
      id: pkg.id || raw.package_id || '',
      code: pkg.package_code || raw.package_code || '',
      title: pkg.title || raw.package_title || 'Funding package',
      category: cleanEnum(pkg.category || raw.package_category, CATEGORY_LABELS) || 'Custom',
      packageType: cleanEnum(pkg.package_type || raw.package_type, TYPE_LABELS) || '',
      cooperativeName: pkg.cooperative_name || raw.cooperative_name || '',
      fundAmount: numOr(pkg.fund_amount ?? raw.fund_amount),
      expectedRoi: numOr(pkg.expected_roi ?? raw.expected_roi),
      cooperativeShare: numOr(pkg.cooperative_share ?? raw.cooperative_share),
      investorRoiPercentage: pkg.investor_roi_percentage != null ? numOr(pkg.investor_roi_percentage) : null,
      tenureMonths: numOr(pkg.tenure_months ?? raw.tenure_months),
      startDate: pkg.start_date || '',
      endDate: pkg.end_date || '',
    },
    investmentId: investmentId ? String(investmentId) : null,
    investment: inv ? {
      id: String(inv.investment_id || inv.id || investmentId || ''),
      transactionReference: inv.transaction_reference || raw.investment_reference || '',
      amount: numOr(inv.amount, numOr(raw.amount)),
      expectedReturns: numOr(inv.expected_returns),
      roiPercentage: numOr(inv.roi_percentage),
      status: cleanEnum(inv.status || raw.investment_status) || 'Pending',
      paymentMethod: cleanEnum(inv.payment_method) || '',
      dueDate: inv.due_date || '',
      createdAt: inv.created_at || '',
    } : hasFlatInvestment ? {
      id: String(investmentId || ''),
      transactionReference: raw.investment_reference || '',
      amount: numOr(raw.amount),
      expectedReturns: 0,
      roiPercentage: 0,
      status: cleanEnum(raw.investment_status) || 'Invested',
      paymentMethod: '',
      dueDate: '',
      createdAt: '',
    } : null,
    intendedAmount,
    amount: investmentAmount ?? intendedAmount ?? 0,
    agreementVersion: raw.agreement_version || AGREEMENT_DOC_VERSION,
    acceptedTerms: Boolean(raw.accepted_terms),
    acceptedRiskDisclosure: Boolean(raw.accepted_risk_disclosure),
    acknowledgedRisks: Array.isArray(raw.acknowledged_risks) ? raw.acknowledged_risks.filter(Boolean) : [],
    agreementSummary: raw.agreement_summary || '',
    isInvested: Boolean(raw.is_invested || investmentId),
    ipAddress: raw.ip_address || '',
    userAgent: raw.user_agent || '',
    acceptedAt: raw.accepted_at || raw.created_at || '',
  };
}

export function buildPackageRisksList(pkg) {
  const extra = Array.isArray(pkg?.risks)
    ? pkg.risks
        .map((r) => (typeof r === 'string' ? r.trim() : String(r?.description || r?.title || r?.name || '').trim()))
        .filter(Boolean)
    : [];
  const platform = RISK_ITEMS.map((r) => `${r.title}: ${r.short}`);
  return [...platform, ...extra.map((r) => `Package risk: ${r}`)];
}

export function buildAgreementSummarySnapshot(pkg, coopName, amount) {
  const model = fundingModelWording(pkg?.returnStructure || '');
  const parts = [
    `Investor Funding Agreement (v${AGREEMENT_DOC_VERSION}) for "${pkg?.name || 'Funding package'}"${coopName ? ` managed by ${coopName}` : ''}.`,
    amount ? `Intended commitment: ${formatNaira(Number(amount))}.` : '',
    pkg?.tenureMonths ? `Farming cycle: ${pkg.tenureMonths} month(s).` : '',
    pkg?.expectedRoiPct != null ? `Estimated ROI: ${pkg.expectedRoiPct}% (estimate only, not guaranteed).` : '',
    pkg?.coopSharePct != null ? `Cooperative profit share: ${pkg.coopSharePct}%.` : '',
    `${model.kind}: ${model.text}`,
  ].filter(Boolean);
  return parts.join(' ').slice(0, 2000);
}

export function formatAgreementRecordText(agreement) {
  const pkg = agreement.package || {};
  const inv = agreement.investment;
  const lines = [
    `COLLABFARM INVESTOR FUNDING AGREEMENT & RISK DISCLOSURE (v${agreement.agreementVersion})`,
    `Agreement Reference: ${agreement.reference}`,
    `Accepted At: ${agreement.acceptedAt ? formatDateTime(agreement.acceptedAt) : 'Recorded'}`,
    agreement.investorName ? `Investor: ${agreement.investorName}${agreement.investorEmail ? ` (${agreement.investorEmail})` : ''}` : '',
    '',
    '--- PACKAGE SNAPSHOT ---',
    `Package: ${pkg.title}${pkg.code ? ` (${pkg.code})` : ''}`,
    pkg.cooperativeName ? `Cooperative: ${pkg.cooperativeName}` : '',
    `Category & Type: ${[pkg.category, pkg.packageType].filter(Boolean).join(' · ')}`,
    `Package Funding Target: ${formatNaira(pkg.fundAmount)}`,
    `Intended / Recorded Amount: ${agreement.amount ? formatNaira(agreement.amount) : 'Not specified'}`,
    `Estimated ROI: ${pkg.expectedRoi}% (estimate, never guaranteed)`,
    `Cooperative Share: ${pkg.cooperativeShare}%`,
    pkg.tenureMonths ? `Tenure: ${pkg.tenureMonths} months (${formatDate(pkg.startDate)} to ${formatDate(pkg.endDate)})` : '',
    '',
    '--- LINKED INVESTMENT ---',
    agreement.isInvested && inv
      ? `Status: ${inv.status} | Reference: ${inv.transactionReference || agreement.investmentId} | Amount: ${formatNaira(inv.amount)} | Due Date: ${formatDate(inv.dueDate)}`
      : (agreement.investmentId ? `Linked Investment ID: ${agreement.investmentId}` : 'Pre-accepted agreement (not yet linked to a submitted investment)'),
    '',
    '--- AGREEMENT SUMMARY ---',
    agreement.agreementSummary || 'Investor accepted all investment terms and risk disclosures prior to investment confirmation.',
    '',
    '--- AGREEMENT CLAUSES ---',
    ...AGREEMENT_SECTIONS.map(([heading, text]) => `${heading}\n  ${text}`),
    '',
    `--- ACKNOWLEDGED RISKS (${agreement.acknowledgedRisks.length}) ---`,
    ...(agreement.acknowledgedRisks.length
      ? agreement.acknowledgedRisks.map((risk, index) => `${index + 1}. ${risk}`)
      : RISK_ITEMS.map((r, index) => `${index + 1}. ${r.title}: ${r.short}`)),
  ];
  return lines.filter((line) => line !== undefined).join('\n');
}

async function agreementFetch(path, { accessToken, method = 'GET', body, signal } = {}) {
  if (!accessToken) throw new Error('Your session has expired. Sign in again to continue.');
  const response = await fetch(`${API_BASE_URL}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      Accept: 'application/json',
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    signal,
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    const err = new Error(apiErrorMessage(payload, `Agreement request failed (${response.status}).`));
    err.status = response.status;
    throw err;
  }
  return payload;
}

export async function acceptInvestmentAgreement({
  accessToken,
  packageId,
  amount,
  agreementVersion = AGREEMENT_DOC_VERSION,
  acknowledgedRisks,
  agreementSummary,
  signal,
}) {
  const numericAmount = Number(amount);
  const payload = await agreementFetch('/agreements', {
    accessToken,
    method: 'POST',
    signal,
    body: {
      package_id: packageId,
      amount: Number.isFinite(numericAmount) && numericAmount > 0 ? numericAmount : null,
      accepted_terms: true,
      accepted_risk_disclosure: true,
      agreement_version: agreementVersion,
      acknowledged_risks: Array.isArray(acknowledgedRisks) ? acknowledgedRisks : [],
      agreement_summary: agreementSummary || null,
    },
  });
  return mapAgreementRecord(payload?.data || payload);
}

export async function listInvestmentAgreements({
  accessToken,
  search = '',
  packageId = '',
  investorId = '',
  confirmedOnly = null,
  page = 1,
  pageSize = 10,
  signal,
} = {}) {
  const query = new URLSearchParams({
    page: String(page),
    page_size: String(pageSize),
  });
  if (search && search.trim()) query.set('search', search.trim());
  if (packageId) query.set('package_id', packageId);
  if (investorId) query.set('investor_id', investorId);
  if (confirmedOnly === true || confirmedOnly === false) query.set('confirmed_only', String(confirmedOnly));

  const payload = await agreementFetch(`/agreements?${query.toString()}`, { accessToken, signal });
  const items = Array.isArray(payload?.items) ? payload.items : Array.isArray(payload) ? payload : [];
  return {
    total: numOr(payload?.total, items.length),
    page: numOr(payload?.page, page) || 1,
    pageSize: numOr(payload?.page_size, pageSize) || pageSize,
    items: items.map(mapAgreementRecord).filter(Boolean),
  };
}

export async function getPackageAgreementStatus({ accessToken, packageId, signal }) {
  const payload = await agreementFetch(`/agreements/status/${encodeURIComponent(packageId)}`, { accessToken, signal });
  return {
    packageId: payload?.package_id || packageId,
    hasActiveAgreement: Boolean(payload?.has_active_agreement),
    agreementId: payload?.agreement_id ? String(payload.agreement_id) : null,
    reference: payload?.reference || '',
    agreementVersion: payload?.agreement_version || AGREEMENT_DOC_VERSION,
    acceptedAt: payload?.accepted_at || '',
  };
}

export async function getAgreementByInvestment({ accessToken, investmentId, signal }) {
  const payload = await agreementFetch(`/agreements/by-investment/${encodeURIComponent(investmentId)}`, { accessToken, signal });
  return mapAgreementRecord(payload?.data || payload);
}

export async function getInvestmentAgreementDetail({ accessToken, agreementId, signal }) {
  const payload = await agreementFetch(`/agreements/${encodeURIComponent(agreementId)}`, { accessToken, signal });
  return mapAgreementRecord(payload?.data || payload);
}
