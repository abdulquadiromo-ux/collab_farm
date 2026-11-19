import { useMemo } from 'react';
import { useApp } from '../../context/AppContext.jsx';
import { getWallet } from './invData.js';
import { verificationStatusFrom } from '../../utils/api.js';

// Everything an investor page needs, scoped to the signed in investor (user.orgId).
export function useInvestor() {
  const app = useApp();
  const { data, user } = app;
  const investor = useMemo(() => {
    const record = data.investors.find((item) => item.id === user?.orgId) || null;
    if (!record) return null;
    const status = verificationStatusFrom(record);
    return status ? { ...record, status } : record;
  }, [data.investors, user?.orgId]);
  const wallet = useMemo(() => getWallet(data, investor?.id), [data.wallets, investor]); // eslint-disable-line react-hooks/exhaustive-deps
  const investments = useMemo(() => data.investments.filter((i) => i.investorId === investor?.id), [data.investments, investor]);
  const pkgById = useMemo(() => Object.fromEntries(data.packages.map((p) => [p.id, p])), [data.packages]);
  const coopById = useMemo(() => Object.fromEntries(data.cooperatives.map((c) => [c.id, c])), [data.cooperatives]);
  return { ...app, investor, wallet, investments, pkgById, coopById };
}
