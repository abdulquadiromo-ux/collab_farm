import { useEffect, useState } from 'react';
import { useInvestor } from './useInvestor.js';
import { authenticatedApiRequest } from '../../utils/api.js';

const CATEGORY_LABELS = {
  CROP_FARMING: 'Crop Farming',
  FISHERY: 'Fishery',
  MIXED_FARMING: 'Mixed Farming',
  LIVESTOCK: 'Livestock',
  POULTRY: 'Poultry',
  CUSTOM: 'Custom',
};
const STATUS_LABELS = {
  OPEN: 'Open for Funding',
  OPEN_FOR_FUNDING: 'Open for Funding',
  APPROVED: 'Open for Funding',
  APPROVED_ADMIN: 'Open for Funding',
  APPROVED_BY_ADMIN: 'Open for Funding',
  FUNDING_TARGET_REACHED: 'Funding Target Reached',
  READY_FOR_DISBURSEMENT: 'Ready for Disbursement',
  ACTIVE: 'Active',
  COMPLETED: 'Completed',
};
const numberOr = (value, fallback = 0) => Number.isFinite(Number(value)) ? Number(value) : fallback;
const list = (value) => Array.isArray(value) ? value : [];

export function mapInvestorPackage(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const amount = numberOr(raw.fund_amount);
  const statusKey = String(raw.current_status || raw.status || '').trim().toUpperCase().replace(/[\s-]+/g, '_');
  const status = STATUS_LABELS[statusKey] || raw.current_status || raw.status || 'Pending';
  const fundingPlan = list(raw.funding_plan).map((line, index) => ({
    id: line.id ?? `${raw.id}-budget-${index}`,
    category: line.category || line.title || 'Funding plan',
    description: line.description || line.purpose || line.item || '',
    amount: numberOr(line.amount ?? line.cost),
    responsible: line.responsible || '',
    docs: line.document || line.supporting_document || '',
    approval: line.approval || line.status || 'Planned',
  }));
  const tranches = list(raw.funding_plan).map((line, index) => ({
    id: line.id ?? `${raw.id}-funding-step-${index}`,
    number: numberOr(line.tranche_number ?? line.number ?? line.sequence, index + 1),
    name: line.tranche || line.name || line.title || line.category || `Installment ${index + 1}`,
    sharePercentage: numberOr(line.share_percentage ?? line.percentage, 0),
    amount: numberOr(line.amount ?? line.amount_to_release ?? line.cost),
    purpose: line.purpose || line.description || line.item || '',
    status: line.status || (line.passed ? 'Released' : (line.approval || 'Planned')),
    conditions: list(line.released_after || line.conditions || line.requirements).map((condition) => typeof condition === 'string' ? condition : condition?.description || condition?.name).filter(Boolean),
  }));
  const inclusions = list(raw.whats_included).map((item, index) => typeof item === 'string'
    ? { item, amount: 0 }
    : { item: item.name || item.title || item.description || item.item || `Included item ${index + 1}`, amount: numberOr(item.amount) });
  const investors = list(raw.investors);
  const raised = numberOr(raw.financial_summary?.total_money_invested);
  const committed = Math.max(raised, investors.reduce((total, investor) => total + numberOr(investor.committed_amount ?? investor.amount ?? investor.invested_amount), 0));
  const categoryKey = String(raw.category || '').toUpperCase().replace(/[\s-]+/g, '_');

  return {
    ...raw,
    id: String(raw.id),
    coopId: raw.cooperative_id,
    cooperative: {
      id: raw.cooperative_id,
      name: raw.cooperative_name || 'Cooperative',
      status: raw.cooperative_status || 'Not stated',
      regNumber: raw.cooperative_registration_number || raw.registration_number || '',
      yearEstablished: raw.cooperative_year_established || raw.year_established || '',
      representatives: list(raw.cooperative_representatives || raw.representatives),
      documents: list(raw.cooperative_documents || raw.documents),
      lga: raw.cooperative_lga || raw.lga || '',
      state: raw.cooperative_state || raw.state || raw.region || '',
      note: raw.cooperative_note || '',
    },
    name: raw.title || 'Funding package',
    tier: String(raw.package_type || '').toLowerCase().replace(/\b\w/g, (letter) => letter.toUpperCase()),
    category: CATEGORY_LABELS[categoryKey] || raw.category || 'Custom',
    amount,
    committed,
    raised,
    minInvestment: numberOr(raw.minimum_investment),
    maxInvestment: numberOr(raw.maximum_investment, amount) || amount,
    minimumFundingTarget: numberOr(raw.minimum_funding_target),
    description: raw.short_description || '',
    startDate: raw.start_date || '',
    endDate: raw.end_date || '',
    closingDate: raw.funding_closes_on || raw.end_date || '',
    expectedPaybackDate: raw.expected_payback_date || '',
    expectedOutput: raw.expected_output || '',
    tenureMonths: numberOr(raw.tenure_months),
    expectedRoiPct: numberOr(raw.expected_roi),
    expectedReturnMin: numberOr(raw.expected_return_min),
    expectedReturnMax: numberOr(raw.expected_return_max),
    expectedSettlementAmount: numberOr(raw.expected_settlement_amount),
    coopSharePct: numberOr(raw.cooperative_share),
    farmersCount: numberOr(raw.farmers_count),
    investorsCount: numberOr(raw.investors_count),
    returnStructure: raw.return_structure || 'Funding participation',
    budget: fundingPlan,
    fundingPlan: tranches,
    inclusions,
    risks: list(raw.risks),
    regions: raw.region || raw.state || 'Not stated',
    status,
    createdAt: raw.created_at || '',
    financialSummary: raw.financial_summary || {},
    farmers: list(raw.farmers),
    assignedFarmers: list(raw.assigned_farmers),
    milestones: list(raw.milestones).map((milestone, index) => ({
      id: milestone.id ?? `${raw.id}-milestone-${index}`,
      title: milestone.title || milestone.name || 'Milestone',
      dueDate: milestone.due_date || milestone.dueDate || milestone.date || '',
      status: milestone.status || 'Planned',
      description: milestone.description || milestone.note || '',
    })),
    investorRecords: investors,
  };
}

export function isInvestorPackageVisible(pkg) {
  if (!pkg) return false;
  const review = String(pkg.review_status || '').toUpperCase();
  if (review && !review.includes('APPROVED')) return false;
  return ['Open for Funding', 'Funding Target Reached', 'Active', 'Completed', 'Ready for Disbursement'].includes(pkg.status);
}

export function useInvestorPackagesApi({ packageId } = {}) {
  const { accessToken } = useInvestor();
  const [packages, setPackages] = useState([]);
  const [pkg, setPkg] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError('');
    const path = packageId ? `/packages/${encodeURIComponent(packageId)}` : '/packages/';
    authenticatedApiRequest(path, { accessToken, signal: controller.signal })
      .then((payload) => {
        if (packageId) {
          const mapped = mapInvestorPackage(payload);
          if (!mapped?.id) throw new Error('The package service returned data in an unexpected format.');
          setPkg(mapped);
        } else {
          if (!Array.isArray(payload)) throw new Error('The package service returned data in an unexpected format.');
          setPackages(payload.map(mapInvestorPackage).filter(Boolean));
        }
      })
      .catch((requestError) => {
        if (requestError.name !== 'AbortError') {
          if (packageId) setPkg(null);
          else setPackages([]);
          setError(requestError.message || 'Could not load funding packages.');
        }
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [accessToken, packageId]);

  return { packages, pkg, loading, error };
}
