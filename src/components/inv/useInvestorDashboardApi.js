import { useEffect, useState } from 'react';
import { useInvestor } from './useInvestor.js';
import { authenticatedApiRequest } from '../../utils/api.js';

export function useInvestorDashboardApi() {
  const { accessToken } = useInvestor();
  const [dashboard, setDashboard] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError('');
    authenticatedApiRequest('/investor/dashboard', { accessToken, signal: controller.signal })
      .then((result) => {
        if (!result || typeof result !== 'object' || !result.metrics || typeof result.metrics !== 'object') {
          throw new Error('The investor dashboard service returned data in an unexpected format.');
        }
        setDashboard(result);
      })
      .catch((requestError) => {
        if (requestError.name !== 'AbortError') {
          setDashboard(null);
          setError(requestError.message || 'Could not load your investor dashboard.');
        }
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [accessToken]);

  return { dashboard, loading, error };
}
