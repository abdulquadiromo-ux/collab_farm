import { useEffect, useState } from 'react';
import { useInvestor } from './useInvestor.js';
import { authenticatedApiRequest } from '../../utils/api.js';
import { formatEnum } from '../../utils/format.js';

export function mapInvestorInvestment(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const id = raw.id || raw.investment_id;
  if (!id) return null;
  const packageId = raw.package_id || raw.packageId || '';
  const amount = Number(raw.amount ?? raw.amount_invested ?? raw.investment_details?.amount_invested) || 0;
  const dateInvested = raw.created_at || raw.invested_date || raw.date_invested || raw.investment_details?.date_invested || '';
  const expectedSettlementDate = raw.due_date || raw.expected_settlement_date || raw.settlement_info?.expected_settlement_date || raw.investment_progress?.expected_settlement_date || '';
  const status = raw.status || raw.investment_details?.status || raw.investment_progress?.status || 'Pending';
  return {
    ...raw,
    id: String(id),
    packageId: String(packageId),
    committed: amount,
    confirmed: Number(raw.confirmed_amount) || 0,
    available: Number(raw.available_amount) || 0,
    disbursed: Number(raw.disbursed_amount) || 0,
    repaid: Number(raw.repaid_amount) || 0,
    status,
    ref: raw.investment_id_code || raw.package_code || raw.transaction_reference || String(id),
    dateInvested,
    expectedSettlementDate,
    roiPercentage: Number(raw.roi_percentage ?? raw.investment_progress?.expected_profit) || 0,
    expectedReturns: Number(raw.expected_returns ?? raw.investment_progress?.expected_settlement_amount) || 0,
    package: {
      id: String(packageId),
      name: raw.package_title || raw.investment_progress?.package_title || 'Funding package',
      category: formatEnum(raw.farming_category || raw.category || raw.investment_progress?.category, 'Not stated'),
      tier: formatEnum(raw.package_type, ''),
      amount: Number(raw.package_target ?? raw.package_progress?.target_amount) || 0,
      raised: Number(raw.package_progress?.amount_raised) || 0,
      farmersCount: Number(raw.package_progress?.farmers_supported) || 0,
      regions: (raw.package_progress?.farm_locations || []).map((location) => location.location || location.name || location).join(', '),
      tenureMonths: Number(raw.tenure_months) || 0,
      expectedRoiPct: Number(raw.roi_percentage) || 0,
      status: 'Active',
      returnStructure: 'Funding participation',
    },
  };
}

export function useInvestorInvestmentsApi({ status = '', search = '', investmentId } = {}) {
  const { accessToken } = useInvestor();
  const [investments, setInvestments] = useState([]);
  const [summary, setSummary] = useState(null);
  const [totalCount, setTotalCount] = useState(0);
  const [detail, setDetail] = useState(null);
  const [progressError, setProgressError] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError('');
    setProgressError('');
    const load = async () => {
      try {
        if (investmentId) {
          const [record, progressResult] = await Promise.all([
            authenticatedApiRequest(`/investments/${encodeURIComponent(investmentId)}`, { accessToken, signal: controller.signal }),
            authenticatedApiRequest(`/investments/${encodeURIComponent(investmentId)}/progress`, { accessToken, signal: controller.signal })
              .then((value) => ({ value }))
              .catch((cause) => ({ error: cause })),
          ]);
          if (!record || typeof record !== 'object') throw new Error('The investment service returned data in an unexpected format.');
          setDetail({ ...record, investment_progress: progressResult.value || record.investment_progress || null });
          if (progressResult.error && progressResult.error.name !== 'AbortError') setProgressError(progressResult.error.message || 'Investment progress is temporarily unavailable.');
          return;
        }

        const query = new URLSearchParams();
        if (status) query.set('status', status);
        if (search.trim()) query.set('search', search.trim());
        const encodedQuery = query.toString();
        const suffix = encodedQuery ? `?${encodedQuery}` : '';
        const result = await authenticatedApiRequest(`/investments${suffix}`, { accessToken, signal: controller.signal });
        if (!result || !Array.isArray(result.investments)) throw new Error('The investment service returned data in an unexpected format.');
        setInvestments(result.investments.map(mapInvestorInvestment).filter(Boolean));
        setSummary(result.summary || null);
        setTotalCount(Number(result.total_count) || 0);
      } catch (cause) {
        if (cause.name !== 'AbortError') {
          setError(cause.message || 'Could not load investments.');
          if (investmentId) setDetail(null);
          else { setInvestments([]); setSummary(null); setTotalCount(0); }
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    };
    load();
    return () => controller.abort();
  }, [accessToken, status, search, investmentId, reloadKey]);

  return {
    investments, summary, totalCount, detail, progressError, loading, error,
    refresh: () => setReloadKey((key) => key + 1),
  };
}
