import { InfoList, StatusPill, TextAreaField, TextField } from '../ui/index.js';
import { formatDate, formatDateTime, formatNaira } from '../../utils/format.js';
import FilePreview from './FilePreview.jsx';

const ACRONYMS = new Set(['ROI', 'NGN', 'NIN', 'BVN', 'CAC', 'LGA', 'ID', 'KYC', 'PDF', 'USD', 'OTP', 'SMS', 'URL', 'API']);

const STATUS_LABELS = {
  PENDING: 'Pending',
  PENDING_ADMIN: 'Pending',
  PENDING_REVIEW: 'Pending',
  SUBMITTED: 'Submitted',
  UNDER_REVIEW: 'Under Review',
  IN_REVIEW: 'Under Review',
  REVIEWING: 'Under Review',
  PENDING_COOPERATIVE: 'Changes Requested',
  CHANGES_REQUESTED: 'Changes Requested',
  PROPOSE_EDITS: 'Changes Requested',
  EDITS_PROPOSED: 'Changes Requested',
  NEEDS_CHANGES: 'Changes Requested',
  ADDITIONAL_INFORMATION_REQUIRED: 'Additional Information Required',
  MORE_INFORMATION_REQUIRED: 'Additional Information Required',
  APPROVED: 'Approved',
  APPROVED_ADMIN: 'Approved',
  APPROVED_BY_ADMIN: 'Approved',
  VERIFIED: 'Verified',
  OPEN: 'Open for Funding',
  OPEN_FOR_FUNDING: 'Open for Funding',
  FUNDING_TARGET_REACHED: 'Funding Target Reached',
  READY_FOR_DISBURSEMENT: 'Ready for Disbursement',
  ACTIVE: 'Active',
  COMPLETED: 'Completed',
  REPAID: 'Repaid',
  DISTRIBUTED: 'Distributed',
  DISBURSED: 'Disbursed',
  RELEASED: 'Released',
  REJECTED: 'Rejected',
  DECLINED: 'Rejected',
  FAILED: 'Failed',
  FAILED_OR_TERMINATED: 'Failed or Terminated',
  TERMINATED: 'Failed or Terminated',
  SUSPENDED: 'Suspended',
  DRAFT: 'Draft',
  PAUSED: 'Paused',
  NOT_STARTED: 'Not Started',
  IN_PROGRESS: 'In Progress',
  SCHEDULED: 'Scheduled',
  PLANNED: 'Planned',
};

const CATEGORY_LABELS = {
  CROP_FARMING: 'Crop Farming',
  CROP: 'Crop Farming',
  FISHERY: 'Fishery',
  MIXED_FARMING: 'Mixed Farming',
  MIXED: 'Mixed Farming',
  LIVESTOCK: 'Livestock',
  POULTRY: 'Poultry',
  CUSTOM: 'Custom',
};

const PACKAGE_TYPE_LABELS = {
  STARTER: 'Starter',
  GROWTH: 'Growth',
  COMMERCIAL: 'Commercial',
  CUSTOM: 'Custom',
};

const FIELD_LABELS = {
  title: 'Package title',
  name: 'Package title',
  package_type: 'Package type',
  tier: 'Package type',
  category: 'Category',
  fund_amount: 'Funding amount',
  amount: 'Funding amount',
  minimum_funding_target: 'Minimum funding target',
  min_target: 'Minimum funding target',
  minTarget: 'Minimum funding target',
  minimum_investment: 'Minimum investment',
  min_investment: 'Minimum investment',
  minInvestment: 'Minimum investment',
  maximum_investment: 'Maximum investment',
  max_investment: 'Maximum investment',
  maxInvestment: 'Maximum investment',
  expected_roi: 'Expected return on investment',
  expected_roi_pct: 'Expected return on investment',
  expectedRoiPct: 'Expected return on investment',
  expected_return_min: 'Minimum expected return',
  expected_return_max: 'Maximum expected return',
  return_low: 'Minimum expected return',
  return_high: 'Maximum expected return',
  returnLow: 'Minimum expected return',
  returnHigh: 'Maximum expected return',
  expected_settlement_amount: 'Expected settlement amount',
  expectedSettlementAmount: 'Expected settlement amount',
  cooperative_share: 'Cooperative share',
  cooperative_share_pct: 'Cooperative share',
  cooperativeShare: 'Cooperative share',
  coopSharePct: 'Cooperative share',
  return_structure: 'Return structure',
  returnStructure: 'Return structure',
  tenure_months: 'Duration',
  tenureMonths: 'Duration',
  farming_cycle: 'Farming cycle',
  farmingCycle: 'Farming cycle',
  season: 'Farming cycle',
  current_tranche: 'Current installment',
  currentTranche: 'Current installment',
  start_date: 'Start date',
  startDate: 'Start date',
  end_date: 'End date',
  endDate: 'End date',
  funding_closes_on: 'Funding closes',
  closing_date: 'Funding closes',
  closingDate: 'Funding closes',
  expected_payback_date: 'Expected payback date',
  expectedPaybackDate: 'Expected payback date',
  expected_output: 'Expected output',
  expectedOutput: 'Expected output',
  short_description: 'Description',
  description: 'Description',
  region: 'Region',
  regions: 'Region',
  state: 'State',
  lga: 'LGA',
  review_note: 'Review note',
  cooperative_note: 'Cooperative response note',
  admin_note: 'Admin note',
  rejection_reason: 'Rejection reason',
  rejectionReason: 'Rejection reason',
  whats_included: "What's included",
  funding_plan: 'Funding plan',
  financial_summary: 'Financial summary',
  total_money_invested: 'Total invested',
  total_committed: 'Total committed',
  total_disbursed: 'Total disbursed',
  remaining_amount: 'Remaining funding',
  funding_progress: 'Funding progress',
};

const HIDDEN_KEYS = new Set([
  'id',
  'cooperative_id',
  'coopId',
  'cooperative_name',
  'coopName',
  'name',
  'title',
  'search',
  'apiPayload',
  '__apiBacked',
  '__editable',
  'review_status',
  'current_status',
  'status',
  'created_at',
  'createdAt',
  'submitted_at',
  'submittedAt',
  'updated_at',
  'updatedAt',
  'package_type',
  'tier',
  'category',
  'fund_amount',
  'amount',
  'minimum_funding_target',
  'min_target',
  'minTarget',
  'minimum_investment',
  'min_investment',
  'minInvestment',
  'maximum_investment',
  'max_investment',
  'maxInvestment',
  'expected_roi',
  'expected_roi_pct',
  'expectedRoiPct',
  'expected_return_min',
  'expected_return_max',
  'return_low',
  'return_high',
  'returnLow',
  'returnHigh',
  'expected_settlement_amount',
  'expectedSettlementAmount',
  'cooperative_share',
  'cooperative_share_pct',
  'cooperativeShare',
  'coopSharePct',
  'return_structure',
  'returnStructure',
  'tenure_months',
  'tenureMonths',
  'farming_cycle',
  'farmingCycle',
  'season',
  'current_tranche',
  'currentTranche',
  'start_date',
  'startDate',
  'end_date',
  'endDate',
  'funding_closes_on',
  'closing_date',
  'closingDate',
  'expected_payback_date',
  'expectedPaybackDate',
  'expected_output',
  'expectedOutput',
  'short_description',
  'description',
  'region',
  'regions',
  'state',
  'lga',
  'review_note',
  'cooperative_note',
  'admin_note',
  'rejection_reason',
  'rejectionReason',
  'whats_included',
  'budget',
  'funding_plan',
  'tranches',
  'financial_summary',
  'farmers',
  'assigned_farmers',
  'farmers_count',
  'farmersCount',
  'investors',
  'investors_count',
  'investorsCount',
  'milestones',
  'risks',
  'inclusions',
  'farmIds',
  'cooperative',
  'cooperative_verification_status',
  'cooperativeVerificationStatus',
  'cooperative_verified',
  'cooperativeVerified',
  'cooperative_year_established',
  'cooperativeYearEstablished',
  'verified_farmers_count',
  'verifiedFarmersCount',
]);

function PackageSection({ title, rows }) {
  if (!rows?.length) return null;
  return (
    <section className="adma-review-profile__section adma-package-section">
      <h3 className="adma-minor">{title}</h3>
      <dl className="adma-review-profile__grid">
        {rows.map(([label, value]) => (
          <div className="adma-review-profile__item" key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

export const EDITABLE_PACKAGE_FIELDS = new Set([
  'expected_roi',
  'expected_roi_pct',
  'expectedRoiPct',
  'cooperative_share',
  'cooperative_share_pct',
  'cooperativeShare',
  'coopSharePct',
]);

const ROI_KEYS = ['expected_roi', 'expected_roi_pct', 'expectedRoiPct'];
const SHARE_KEYS = ['cooperative_share', 'cooperative_share_pct', 'cooperativeShare', 'coopSharePct'];

const normaliseKey = (value = '') => String(value || '').trim().toUpperCase().replace(/[\s-]+/g, '_');

export function formatEnumText(value = '') {
  const raw = String(value ?? '').trim();
  if (!raw) return '';
  const words = raw
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ');
  return words
    .map((word) => {
      const upper = word.toUpperCase();
      if (ACRONYMS.has(upper)) return upper;
      return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
    })
    .join(' ');
}

export function formatPackageLabel(key = '') {
  if (FIELD_LABELS[key]) return FIELD_LABELS[key];
  return formatEnumText(key).replace(/^Whats Included$/i, "What's included");
}

export function formatPackageStatus(value = '') {
  const key = normaliseKey(value);
  if (!key) return 'Pending';
  return STATUS_LABELS[key] || formatEnumText(value);
}

export function formatCategory(category = '') {
  const key = normaliseKey(category);
  if (!key) return 'Not provided';
  return CATEGORY_LABELS[key] || formatEnumText(category);
}

export function formatPackageType(type = '') {
  const key = normaliseKey(type);
  if (!key) return '';
  return PACKAGE_TYPE_LABELS[key] || formatEnumText(type);
}

function toNumeric(value, field = '') {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value !== 'string') return null;
  if (/(id|code|ref|phone|account|nin|bvn|email|url|date|_at|_on)/i.test(field)) return null;
  const trimmed = value.trim();
  if (!/^-?\d+(?:\.\d+)?$/.test(trimmed)) return null;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : null;
}

function formatNumberDisplay(num) {
  return Number.isInteger(num) ? num.toLocaleString('en-NG') : Number(num.toFixed(2)).toLocaleString('en-NG');
}

function formatPercent(num) {
  return `${Number.isInteger(num) ? num : Number(num.toFixed(2))}%`;
}

function isIsoDateOnly(text) {
  return /^\d{4}-\d{2}-\d{2}$/.test(text);
}

function isIsoDateTime(text) {
  return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(text);
}

function looksLikeCodeToken(text, field = '') {
  if (!text || text.includes(' ') || text.includes('@') || /^https?:\/\//i.test(text)) return false;
  if (/(id$|code$|ref$|email|url|phone)/i.test(field)) return false;
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(text)) return false;
  if (/^[a-z]{1,6}-\d+$/i.test(text)) return false;
  if (/^[A-Z]{2,}(?:[_-][A-Z0-9]+)*$/.test(text) && !ACRONYMS.has(text)) return true;
  if (/^[a-z][a-z0-9]*(?:[_-][a-z0-9]+)+$/.test(text)) return true;
  return false;
}

export function cleanBackendText(value, field = '') {
  const text = String(value ?? '')
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  if (!text) return '';
  if (looksLikeCodeToken(text, field)) return formatEnumText(text);
  if (text.includes(',')) {
    const parts = text.split(',').map((part) => part.trim()).filter(Boolean);
    if (parts.length > 1 && parts.every((part) => looksLikeCodeToken(part, field))) {
      return parts.map(formatEnumText).join(', ');
    }
  }
  return text;
}

export function formatPackageValue(value, field = '') {
  if (value == null || value === '') return <span className="muted">Not provided</span>;
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';

  if (field === 'category') return formatCategory(value);
  if (field === 'package_type' || field === 'tier') return formatPackageType(value);
  if (/(status|approval)$/i.test(field) && typeof value === 'string') {
    return <StatusPill>{formatPackageStatus(value)}</StatusPill>;
  }

  const numeric = toNumeric(value, field);
  if (numeric !== null) {
    if (/tranche/i.test(field)) return `Installment ${numeric}`;
    if (/tenure|months/i.test(field)) return `${formatNumberDisplay(numeric)} ${numeric === 1 ? 'month' : 'months'}`;
    if (/(percent|pct|roi|share|return_min|return_max|return_low|return_high|progress|rate)/i.test(field)
      && !/(amount|date|structure|description|output)/i.test(field)) {
      return formatPercent(numeric);
    }
    if (/(amount|fund|cost|price|target|investment|budget|allocation|settlement|raised|committed|balance|disbursed|repaid|profit|revenue)/i.test(field)
      && !/(count|months|percent|pct|roi|share|rate|status|date|closes)/i.test(field)) {
      return formatNaira(numeric);
    }
    return formatNumberDisplay(numeric);
  }

  if (Array.isArray(value)) {
    if (!value.length) return <span className="muted">None provided</span>;
    if (value.every((item) => item == null || ['string', 'number', 'boolean'].includes(typeof item))) {
      return value
        .filter((item) => item != null && item !== '')
        .map((item) => cleanBackendText(item, field))
        .join(', ');
    }
    return (
      <div className="stack-sm">
        {value.map((item, index) => (
          <div key={item?.id || index} style={{ border: '1px solid var(--grey-200)', borderRadius: 8, padding: '8px 12px', background: 'var(--white)' }}>
            {item && typeof item === 'object' ? (
              <InfoList
                compact
                items={Object.entries(item)
                  .filter(([k, v]) => !/password|secret|token/i.test(k) && v != null && v !== '')
                  .map(([k, v]) => [formatPackageLabel(k), formatPackageValue(v, k)])}
              />
            ) : formatPackageValue(item, field)}
          </div>
        ))}
      </div>
    );
  }

  if (typeof value === 'object') {
    const entries = Object.entries(value)
      .filter(([k, v]) => !/password|secret|token/i.test(k) && v != null && v !== '');
    if (!entries.length) return <span className="muted">Not provided</span>;
    return <InfoList compact items={entries.map(([k, v]) => [formatPackageLabel(k), formatPackageValue(v, k)])} />;
  }

  const text = String(value).trim();
  if (/^(https?:\/\/|\/)/i.test(text) && /(document|file|url|image|proof|attachment|certificate|upload|photo)/i.test(field)) {
    const label = formatPackageLabel(field);
    return <div className="row-wrap" style={{ gap: 8 }}>
      <FilePreview url={text} name={label} label={label} />
      <a href={text} target="_blank" rel="noreferrer">Open in new tab</a>
    </div>;
  }
  if (isIsoDateOnly(text)) return formatDate(text);
  if (isIsoDateTime(text)) {
    return /T00:00:00(?:\.0+)?(?:Z|[+-]00:00)?$/i.test(text) ? formatDate(text) : formatDateTime(text);
  }
  if (/(date|_at$|_on$|closes)/i.test(field) && !Number.isNaN(Date.parse(text))) {
    return formatDate(text);
  }

  const cleaned = cleanBackendText(text, field);
  return <span style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{cleaned}</span>;
}

function firstPresent(source, keys) {
  for (const key of keys) {
    if (source[key] !== undefined && source[key] !== null && source[key] !== '') return source[key];
  }
  return null;
}

function buildOverviewRows(record) {
  const rows = [];
  const push = (label, value, field = '') => {
    if (value === undefined || value === null || value === '') return;
    rows.push([label, typeof value === 'object' && value?.$$typeof ? value : formatPackageValue(value, field)]);
  };

  const status = firstPresent(record, ['review_status', 'current_status', 'status']);
  if (status) rows.push(['Status', <StatusPill key="status">{formatPackageStatus(status)}</StatusPill>]);

  const title = firstPresent(record, ['title', 'name']);
  if (title) push('Package title', title, 'title');

  const coopName = firstPresent(record, ['cooperative_name', 'coopName']) || record.cooperative?.name;
  const coopStatus = firstPresent(record, ['cooperative_verification_status', 'cooperativeVerificationStatus']) || record.cooperative?.status;
  if (coopName) {
    rows.push([
      'Cooperative',
      coopStatus
        ? <span key="coop" className="row-wrap" style={{ gap: 8 }}><span>{cleanBackendText(coopName)}</span><StatusPill>{formatPackageStatus(coopStatus)}</StatusPill></span>
        : cleanBackendText(coopName),
    ]);
  }

  const pkgType = firstPresent(record, ['package_type', 'tier']);
  if (pkgType) push('Package type', pkgType, 'package_type');

  const category = firstPresent(record, ['category']);
  if (category) push('Category', category, 'category');

  const fundAmount = firstPresent(record, ['fund_amount', 'amount']);
  if (fundAmount != null) push('Funding amount', fundAmount, 'fund_amount');

  const minTarget = firstPresent(record, ['minimum_funding_target', 'min_target', 'minTarget']);
  if (minTarget != null) push('Minimum funding target', minTarget, 'minimum_funding_target');

  const minInv = firstPresent(record, ['minimum_investment', 'min_investment', 'minInvestment']);
  const maxInv = firstPresent(record, ['maximum_investment', 'max_investment', 'maxInvestment']);
  if (minInv != null && maxInv != null) {
    const minNum = toNumeric(minInv, 'minimum_investment');
    const maxNum = toNumeric(maxInv, 'maximum_investment');
    rows.push(['Investment range', minNum !== null && maxNum !== null ? `${formatNaira(minNum)} to ${formatNaira(maxNum)}` : `${minInv} to ${maxInv}`]);
  } else {
    if (minInv != null) push('Minimum investment', minInv, 'minimum_investment');
    if (maxInv != null) push('Maximum investment', maxInv, 'maximum_investment');
  }

  const roi = firstPresent(record, ROI_KEYS);
  if (roi != null) push('Expected return on investment', roi, 'expected_roi');

  const retMin = firstPresent(record, ['expected_return_min', 'return_low', 'returnLow']);
  const retMax = firstPresent(record, ['expected_return_max', 'return_high', 'returnHigh']);
  if (retMin != null && retMax != null) {
    const lo = toNumeric(retMin, 'expected_return_min');
    const hi = toNumeric(retMax, 'expected_return_max');
    rows.push(['Expected return range', lo !== null && hi !== null ? `${formatPercent(lo)} to ${formatPercent(hi)}` : `${retMin} to ${retMax}`]);
  } else {
    if (retMin != null) push('Minimum expected return', retMin, 'expected_return_min');
    if (retMax != null) push('Maximum expected return', retMax, 'expected_return_max');
  }

  const coopShare = firstPresent(record, SHARE_KEYS);
  if (coopShare != null) push('Cooperative share', coopShare, 'cooperative_share');

  const settlement = firstPresent(record, ['expected_settlement_amount', 'expectedSettlementAmount']);
  if (settlement != null) push('Expected settlement amount', settlement, 'expected_settlement_amount');

  const returnStructure = firstPresent(record, ['return_structure', 'returnStructure']);
  if (returnStructure) push('Return structure', returnStructure, 'return_structure');

  const tenure = firstPresent(record, ['tenure_months', 'tenureMonths']);
  if (tenure != null) push('Duration', tenure, 'tenure_months');

  const cycle = firstPresent(record, ['farming_cycle', 'farmingCycle', 'season']);
  if (cycle) push('Farming cycle', cycle, 'farming_cycle');

  const tranche = firstPresent(record, ['current_tranche', 'currentTranche']);
  if (tranche != null) push('Current installment', tranche, 'current_tranche');

  const startDate = firstPresent(record, ['start_date', 'startDate']);
  if (startDate) push('Start date', startDate, 'start_date');

  const endDate = firstPresent(record, ['end_date', 'endDate']);
  if (endDate) push('End date', endDate, 'end_date');

  const closes = firstPresent(record, ['funding_closes_on', 'closing_date', 'closingDate']);
  if (closes) push('Funding closes', closes, 'funding_closes_on');

  const payback = firstPresent(record, ['expected_payback_date', 'expectedPaybackDate']);
  if (payback) push('Expected payback date', payback, 'expected_payback_date');

  const submitted = firstPresent(record, ['created_at', 'submitted_at', 'createdAt', 'submittedAt']);
  if (submitted) push('Submitted', submitted, 'created_at');

  const location = [firstPresent(record, ['lga']), firstPresent(record, ['state']), firstPresent(record, ['region', 'regions'])]
    .filter(Boolean)
    .map((part) => cleanBackendText(part))
    .filter((part, index, list) => list.indexOf(part) === index)
    .join(', ');
  if (location) rows.push(['Location', location]);

  const farmersCount = firstPresent(record, ['farmers_count', 'farmersCount']);
  if (farmersCount != null) push('Farmers', farmersCount, 'farmers_count');

  const investorsCount = firstPresent(record, ['investors_count', 'investorsCount']);
  if (investorsCount != null) push('Investors', investorsCount, 'investors_count');

  const expectedOutput = firstPresent(record, ['expected_output', 'expectedOutput']);
  if (expectedOutput) push('Expected output', expectedOutput, 'expected_output');

  const description = firstPresent(record, ['short_description', 'description']);
  if (description) push('Description', description, 'short_description');

  const reviewNote = firstPresent(record, ['review_note', 'admin_note']);
  if (reviewNote) push('Review note', reviewNote, 'review_note');

  const cooperativeNote = firstPresent(record, ['cooperative_note', 'cooperativeNote']);
  if (cooperativeNote) push('Cooperative response note', cooperativeNote, 'cooperative_note');

  const rejectionReason = firstPresent(record, ['rejection_reason', 'rejectionReason']);
  if (rejectionReason) push('Rejection reason', rejectionReason, 'rejection_reason');

  // Include any additional unexpected backend fields so nothing is hidden
  const seenLabels = new Set(rows.map(([label]) => label));
  Object.entries(record).forEach(([key, value]) => {
    if (HIDDEN_KEYS.has(key) || key.startsWith('__') || /password|secret|token/i.test(key)) return;
    if (value == null || value === '') return;
    if (Array.isArray(value) && value.length === 0) return;
    if (typeof value === 'object' && !Array.isArray(value) && Object.keys(value).length === 0) return;
    const label = formatPackageLabel(key);
    if (seenLabels.has(label)) return;
    seenLabels.add(label);
    rows.push([label, formatPackageValue(value, key)]);
  });

  return rows;
}

function buildItemListRows(items, defaultPrefix) {
  return items.map((entry, index) => {
    if (entry == null || typeof entry !== 'object') {
      return [`${defaultPrefix} ${index + 1}`, formatPackageValue(entry)];
    }
    const label = cleanBackendText(
      entry.title || entry.name || entry.category || entry.item || entry.description || `${defaultPrefix} ${index + 1}`,
      'title',
    );
    const details = [];
    const subtitle = ['description', 'purpose', 'item']
      .map((key) => entry[key] && cleanBackendText(entry[key], key))
      .find((text) => text && text !== label);
    const amount = entry.amount ?? entry.cost;
    const conditions = Array.isArray(entry.conditions || entry.requirements)
      ? (entry.conditions || entry.requirements)
          .map((c) => (typeof c === 'string' ? cleanBackendText(c) : cleanBackendText(c?.description || c?.name || '')))
          .filter(Boolean)
      : [];
    const doc = entry.document || entry.supporting_document || entry.docs;

    if (amount != null && amount !== '') {
      details.push(<strong key="amt">{formatPackageValue(amount, 'amount')}</strong>);
    }
    if (entry.status || entry.approval) {
      details.push(<StatusPill key="st">{formatPackageStatus(entry.status || entry.approval)}</StatusPill>);
    }

    const body = (
      <div className="stack-sm" style={{ gap: 4 }}>
        {details.length > 0 && <div className="row-wrap" style={{ gap: 8 }}>{details}</div>}
        {subtitle && <div>{subtitle}</div>}
        {entry.responsible && <div className="cell-sub">Responsible: {cleanBackendText(entry.responsible)}</div>}
        {conditions.length > 0 && <div className="cell-sub">Conditions: {conditions.join(' · ')}</div>}
        {doc && <div className="small">{formatPackageValue(doc, 'document')}</div>}
        {!details.length && !subtitle && !entry.responsible && !conditions.length && !doc && <span className="muted">Included</span>}
      </div>
    );

    return [`${index + 1}. ${label}`, body];
  });
}

function buildFarmerRows(farmers) {
  return farmers.map((farmer, index) => {
    const rec = farmer && typeof farmer === 'object' ? farmer : { name: farmer };
    const name = cleanBackendText(
      rec.name || rec.full_name || rec.farmer_name || [rec.first_name, rec.last_name].filter(Boolean).join(' ') || rec.farmer_id || rec.farmerId || `Farmer ${index + 1}`,
    );
    const allocation = rec.allocated_amount ?? rec.allocatedAmount ?? rec.amount;
    const meta = [rec.phone || rec.phone_number, rec.email].filter(Boolean).join(' · ');
    const status = rec.status || rec.verification_status;
    return [
      `${index + 1}. ${name}`,
      <div key={rec.id || rec.farmer_id || index} className="row-wrap" style={{ gap: 8 }}>
        {allocation != null && allocation !== '' && <strong>{formatPackageValue(allocation, 'allocated_amount')}</strong>}
        {status && <StatusPill>{formatPackageStatus(status)}</StatusPill>}
        {meta && <span className="cell-sub">{meta}</span>}
        {allocation == null && !status && !meta && <span className="muted">Assigned</span>}
      </div>,
    ];
  });
}

function buildMilestoneRows(milestones) {
  return milestones.map((milestone, index) => {
    const rec = milestone && typeof milestone === 'object' ? milestone : { title: milestone };
    const title = cleanBackendText(rec.title || rec.name || `Milestone ${index + 1}`);
    const due = rec.due_date || rec.dueDate || rec.date;
    const desc = cleanBackendText(rec.description || rec.note || '');
    return [
      `${index + 1}. ${title}`,
      <div key={rec.id || index} className="stack-sm" style={{ gap: 4 }}>
        <div className="row-wrap" style={{ gap: 8 }}>
          {rec.status && <StatusPill>{formatPackageStatus(rec.status)}</StatusPill>}
          {due && <span className="cell-sub">Due {formatPackageValue(due, 'due_date')}</span>}
        </div>
        {desc && <div>{desc}</div>}
      </div>,
    ];
  });
}

export default function PackageDetails({
  record,
  draft,
  editable = false,
  onDraftChange,
  note = '',
  onNoteChange,
}) {
  const merged = { ...record, ...(draft || {}) };
  const overviewRows = buildOverviewRows(merged);

  const financialEntries = merged.financial_summary && typeof merged.financial_summary === 'object'
    ? Object.entries(merged.financial_summary)
        .filter(([, value]) => value != null && value !== '')
        .map(([key, value]) => [formatPackageLabel(key), formatPackageValue(value, key)])
    : [];

  const includedItems = Array.isArray(merged.whats_included) && merged.whats_included.length
    ? merged.whats_included
    : Array.isArray(merged.budget) && merged.budget.length
      ? merged.budget
      : [];

  const fundingPlanItems = Array.isArray(merged.funding_plan) && merged.funding_plan.length
    ? merged.funding_plan
    : Array.isArray(merged.tranches) && merged.tranches.length
      ? merged.tranches
      : [];

  const farmerItems = Array.isArray(merged.farmers) && merged.farmers.length
    ? merged.farmers
    : Array.isArray(merged.assigned_farmers) && merged.assigned_farmers.length
      ? merged.assigned_farmers
      : [];

  const milestoneItems = Array.isArray(merged.milestones) ? merged.milestones : [];
  const riskItems = Array.isArray(merged.risks) ? merged.risks : [];

  const roiKey = ROI_KEYS.find((key) => draft && key in draft) || 'expected_roi';
  const shareKey = SHARE_KEYS.find((key) => draft && key in draft) || 'cooperative_share';
  const roiValue = draft?.[roiKey] ?? '';
  const shareValue = draft?.[shareKey] ?? '';

  return (
    <div className="stack">
      {overviewRows.length
        ? <PackageSection title="Package information" rows={overviewRows} />
        : <p className="small muted">No package details were included in this record.</p>}

      {financialEntries.length > 0 && (
        <PackageSection title="Financial summary" rows={financialEntries} />
      )}

      {includedItems.length > 0 && (
        <PackageSection title={"What's included"} rows={buildItemListRows(includedItems, 'Item')} />
      )}

      {fundingPlanItems.length > 0 && (
        <PackageSection title="Funding plan" rows={buildItemListRows(fundingPlanItems, 'Installment')} />
      )}

      {farmerItems.length > 0 && (
        <PackageSection title={`Assigned farmers (${farmerItems.length})`} rows={buildFarmerRows(farmerItems)} />
      )}

      {milestoneItems.length > 0 && (
        <PackageSection title={`Milestones (${milestoneItems.length})`} rows={buildMilestoneRows(milestoneItems)} />
      )}

      {riskItems.length > 0 && (
        <PackageSection title="Risks" rows={riskItems.map((risk, index) => [
          `Risk ${index + 1}`,
          typeof risk === 'string'
            ? cleanBackendText(risk)
            : cleanBackendText(risk?.description || risk?.title || risk?.name || ''),
        ])} />
      )}

      {editable && (
        <section className="stack-sm" style={{ paddingTop: 12, borderTop: '1px solid var(--grey-200)' }}>
          <h3 className="adma-minor">Admin review</h3>
          <p className="small muted">
            Only expected return on investment and cooperative share can be changed. You can approve the package as submitted if no changes are needed.
          </p>
          <div className="form-grid">
            <TextField
              label="Expected return on investment (%)"
              type="number"
              min="0"
              step="0.01"
              value={roiValue}
              onChange={(e) => onDraftChange?.(roiKey, e.target.value === '' ? '' : Number(e.target.value))}
            />
            <TextField
              label="Cooperative share (%)"
              type="number"
              min="0"
              step="0.01"
              value={shareValue}
              onChange={(e) => onDraftChange?.(shareKey, e.target.value === '' ? '' : Number(e.target.value))}
            />
          </div>
          <TextAreaField
            label="Review note"
            hint="A note is required when rejecting or requesting changes. Only expected return and cooperative share can be changed."
            rows={3}
            value={note}
            onChange={(e) => onNoteChange?.(e.target.value)}
            placeholder="Add a note for the cooperative"
          />
        </section>
      )}
    </div>
  );
}
