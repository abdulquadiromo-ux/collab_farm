import { useEffect, useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, Wallet } from 'lucide-react';
import { useApp } from '../../context/AppContext.jsx';
import { Banner, Button, Card, CardHeader, DataTable, FilterSelect, KpiStrip, StatusPill } from '../../components/ui/index.js';
import { API_BASE_URL, apiErrorMessage } from '../../utils/api.js';
import { formatDateTime, formatNaira } from '../../utils/format.js';

const amount = (value) => Number(value) || 0;
const amountOf = (row) => amount(row.amount ?? row.transaction_amount ?? row.total_amount);
const typeOf = (row) => String(row.tx_type || row.transaction_type || row.type || '').toUpperCase();
const label = (value) => String(value || '—').replaceAll('_', ' ').replace(/\b\w/g, (char) => char.toUpperCase());

export default function AdminDisbursementWallet() {
  const { accessToken } = useApp();
  const [overview, setOverview] = useState(null);
  const [transactions, setTransactions] = useState([]);
  const [txType, setTxType] = useState('');
  const [offset, setOffset] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const load = async () => {
      setLoading(true); setError('');
      try {
        const headers = { Authorization: `Bearer ${accessToken}`, Accept: 'application/json' };
        const query = new URLSearchParams({ limit: '20', offset: String(offset) });
        if (txType) query.set('tx_type', txType);
        const [overviewResponse, transactionsResponse] = await Promise.all([
          fetch(`${API_BASE_URL}/admin/disbursements/wallet/overview`, { headers, signal: controller.signal }),
          fetch(`${API_BASE_URL}/admin/disbursements/wallet/transactions?${query}`, { headers, signal: controller.signal }),
        ]);
        const [overviewPayload, transactionsPayload] = await Promise.all([overviewResponse.json().catch(() => ({})), transactionsResponse.json().catch(() => ({}))]);
        if (!overviewResponse.ok) throw new Error(apiErrorMessage(overviewPayload, 'Could not load the disbursement wallet overview.'));
        if (!transactionsResponse.ok) throw new Error(apiErrorMessage(transactionsPayload, 'Could not load wallet transactions.'));
        setOverview(overviewPayload.data || overviewPayload);
        const body = transactionsPayload.data || transactionsPayload;
        setTransactions(Array.isArray(body) ? body : Array.isArray(body.items) ? body.items : Array.isArray(body.transactions) ? body.transactions : []);
      } catch (loadError) { if (loadError.name !== 'AbortError') setError(loadError.message || 'Could not load the disbursement wallet.'); }
      finally { if (!controller.signal.aborted) setLoading(false); }
    };
    if (accessToken) load(); else { setError('Sign in with an admin account to view the disbursement wallet.'); setLoading(false); }
    return () => controller.abort();
  }, [accessToken, offset, txType, reload]);

  const columns = [
    { key: 'created_at', header: 'Date', sortable: true, render: (row) => row.created_at || row.transaction_date ? formatDateTime(row.created_at || row.transaction_date) : '—' },
    { key: 'tx_type', header: 'Transaction', render: (row) => <div>{label(typeOf(row))}<div className="cell-sub">{row.description || row.reference || row.transaction_reference || '—'}</div></div> },
    { key: 'direction', header: 'Direction', render: (row) => { const credit = String(row.direction || '').toLowerCase() === 'credit' || typeOf(row) === 'INVESTMENT'; return <StatusPill tone={credit ? 'green' : 'amber'}>{credit ? <ArrowDownLeft size={14} /> : <ArrowUpRight size={14} />}{credit ? 'Credit' : 'Debit'}</StatusPill>; } },
    { key: 'amount', header: 'Amount', align: 'right', render: (row) => <strong>{formatNaira(amountOf(row))}</strong> },
    { key: 'reference', header: 'Reference', render: (row) => row.reference || row.transaction_reference || row.paystack_reference || '—' },
  ];

  return <Card>
    <CardHeader title="Disbursement wallet" subtitle="Investor-funded balance and its credit/debit ledger. The wallet cannot be manually funded." action={<span className="row-wrap"><Wallet size={18} />{overview ? formatNaira(overview.available_balance) : '—'} available</span>} />
    {error && <Banner tone="danger" title="Wallet data unavailable">{error}<Button size="sm" variant="outline" onClick={() => setReload((value) => value + 1)}>Try again</Button></Banner>}
    <KpiStrip cells={[
      { label: 'Available balance', value: loading ? '—' : formatNaira(overview?.available_balance), sub: 'Available for approved milestone payouts' },
      { label: 'Total funded', value: loading ? '—' : formatNaira(overview?.total_funded), sub: 'Investor credits' },
      { label: 'Total disbursed', value: loading ? '—' : formatNaira(overview?.total_disbursed), sub: 'Wallet debits to cooperatives' },
      { label: 'Pending disbursements', value: loading ? '—' : amount(overview?.pending_disbursements), sub: 'Awaiting processing' },
      { label: 'Approved milestones ready', value: loading ? '—' : `${amount(overview?.approved_milestones_ready_count)} · ${formatNaira(overview?.approved_milestones_ready_amount)}`, sub: 'Ready for payout' },
      { label: 'Pending milestones', value: loading ? '—' : amount(overview?.pending_milestones_count), sub: 'Awaiting admin review' },
    ]} />
    <div className="table-toolbar"><span className="strong">Wallet transactions</span><FilterSelect label="Transaction type" value={txType} allLabel="All transactions" onChange={(value) => { setTxType(value); setOffset(0); }} options={[{ value: 'INVESTMENT', label: 'Investments' }, { value: 'DISBURSEMENT', label: 'Disbursements' }]} /></div>
    <DataTable columns={columns} rows={transactions} loading={loading} hideFooter bare pageSize={20} totalLabel="transactions" emptyTitle="No wallet transactions" emptyText="Investor deposits and approved tranche payouts will appear here." />
    <div className="pagination-bar"><span className="small muted">Showing {transactions.length ? offset + 1 : 0}–{offset + transactions.length} transactions</span><div className="row-wrap"><Button size="sm" variant="outline" disabled={loading || offset === 0} onClick={() => setOffset((value) => Math.max(0, value - 20))}>Previous</Button><Button size="sm" variant="outline" disabled={loading || transactions.length < 20} onClick={() => setOffset((value) => value + 20)}>Next</Button></div></div>
  </Card>;
}
