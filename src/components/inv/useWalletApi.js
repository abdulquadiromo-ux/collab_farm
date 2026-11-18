import { useCallback, useEffect, useMemo, useState } from 'react';
import { useInvestor } from './useInvestor.js';
import { authenticatedApiRequest } from '../../utils/api.js';

function mapTransaction(transaction) {
  if (!transaction || transaction.id == null || transaction.reference == null || !Number.isFinite(Number(transaction.amount))) {
    throw new Error('The wallet service returned a transaction in an unexpected format.');
  }
  const status = transaction.status === 'Completed' || transaction.status === 'Success'
    ? 'Confirmed'
    : transaction.status;
  const type = transaction.type === 'Investment' ? 'Commitment'
    : transaction.type === 'Return' ? 'Distribution'
      : transaction.type;
  return {
    id: transaction.id,
    ref: transaction.reference,
    type,
    amount: Number(transaction.amount),
    status,
    date: transaction.created_at,
    note: transaction.description || '',
    packageId: null,
  };
}

export function useWalletApi() {
  const { accessToken } = useInvestor();
  const [overview, setOverview] = useState(null);
  const [transactions, setTransactions] = useState([]);
  const [transactionsLoaded, setTransactionsLoaded] = useState(false);
  const [overviewLoading, setOverviewLoading] = useState(true);
  const [transactionsLoading, setTransactionsLoading] = useState(true);
  const [overviewError, setOverviewError] = useState('');
  const [transactionsError, setTransactionsError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const loadOverview = async () => {
      setOverviewLoading(true);
      setOverviewError('');
      try {
        const result = await authenticatedApiRequest('/wallet/overview', { accessToken, signal: controller.signal });
        if (!result || !Number.isFinite(Number(result.available_balance))
          || !Number.isFinite(Number(result.locked_funds))
          || !Number.isFinite(Number(result.actively_distributed))) {
          throw new Error('The wallet service returned an overview in an unexpected format.');
        }
        setOverview({
          available: Number(result.available_balance),
          locked: Number(result.locked_funds),
          activelyDistributed: Number(result.actively_distributed),
        });
      } catch (error) {
        if (error.name !== 'AbortError') {
          setOverview(null);
          setOverviewError(error.message || 'Could not load your wallet balance.');
        }
      } finally {
        if (!controller.signal.aborted) setOverviewLoading(false);
      }
    };
    const loadTransactions = async () => {
      setTransactionsLoading(true);
      setTransactionsError('');
      try {
        const result = await authenticatedApiRequest('/wallet/transactions?limit=100&offset=0', { accessToken, signal: controller.signal });
        if (!Array.isArray(result)) throw new Error('The wallet service returned transactions in an unexpected format.');
        setTransactions(result.map(mapTransaction).sort((a, b) => String(b.date).localeCompare(String(a.date))));
        setTransactionsLoaded(true);
      } catch (error) {
        if (error.name !== 'AbortError') {
          setTransactions([]);
          setTransactionsError(error.message || 'Could not load your wallet transactions.');
          setTransactionsLoaded(true);
        }
      } finally {
        if (!controller.signal.aborted) setTransactionsLoading(false);
      }
    };

    loadOverview();
    loadTransactions();
    return () => controller.abort();
  }, [accessToken, reloadKey]);

  const refreshWalletData = useCallback(() => setReloadKey((key) => key + 1), []);
  const wallet = useMemo(() => ({
    available: overview?.available ?? null,
    locked: overview?.locked ?? null,
    pendingConfirmation: transactionsLoading || transactionsError
      ? null
      : transactions
        .filter((transaction) => transaction.type === 'Deposit' && ['Initiated', 'Pending', 'Active'].includes(transaction.status))
        .reduce((total, transaction) => total + transaction.amount, 0),
    activelyDistributed: overview?.activelyDistributed ?? null,
  }), [overview, transactions, transactionsLoading, transactionsError]);

  return {
    overview,
    transactions,
    transactionsLoaded,
    wallet,
    overviewLoading,
    transactionsLoading,
    overviewError,
    transactionsError,
    refreshWalletData,
  };
}
