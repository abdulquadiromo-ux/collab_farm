import { useCallback, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Banknote, Hourglass, Lock, Plus, Wallet as WalletIcon } from 'lucide-react';
import { Button, Card, CardHeader, DataTable, PageHeader, PageSkeleton, StatusPill } from '../../components/ui/index.js';
import { LinkButton } from '../../components/ui/Button.jsx';
import { formatNaira, formatDateShort, formatTime } from '../../utils/format.js';
import { useInvestor } from '../../components/inv/useInvestor.js';
import { useWalletApi } from '../../components/inv/useWalletApi.js';
import { FundWalletModal, WithdrawModal } from '../../components/inv/WalletModals.jsx';
import { InvSelect } from '../../components/inv/InvSelect.jsx';
import { InvDatePicker } from '../../components/inv/InvDatePicker.jsx';
import { KpiLink } from '../../components/inv/Common.jsx';
import { isoDay, txSign } from '../../components/inv/invData.js';
import '../../styles/pages/inv.css';

const OPEN = ['Initiated', 'Pending', 'Active'];

export default function Wallet() {
  const { investor, investments, pkgById } = useInvestor();
  const {
    transactions: ledger, transactionsLoaded, overview, wallet, overviewLoading, transactionsLoading,
    overviewError, transactionsError, refreshWalletData,
  } = useWalletApi();
  const [fundOpen, setFundOpen] = useState(false);
  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const [range, setRange] = useState({ from: '', to: '' });
  const [type, setType] = useState('');
  const closeFund = useCallback(() => setFundOpen(false), []);
  const closeWithdraw = useCallback(() => setWithdrawOpen(false), []);

  const marks = useMemo(() => {
    const m = {};
    ledger.forEach((t) => { const k = isoDay(t.date); m[k] = OPEN.includes(t.status) ? 'pending' : m[k] === 'pending' ? 'pending' : 'ok'; });
    return m;
  }, [ledger]);
  const types = useMemo(() => [...new Set(ledger.map((t) => t.type))].sort().map((v) => ({ value: v, label: v })), [ledger]);
  const rows = useMemo(() => ledger.filter((t) => (!type || t.type === type) && (!range.from || isoDay(t.date) >= range.from) && (!range.to || isoDay(t.date) <= range.to)), [ledger, type, range]);

  const byPackage = useMemo(() => {
    const map = new Map();
    investments.forEach((i) => {
      const cur = map.get(i.packageId) || { id: i.packageId, committed: 0, confirmed: 0, disbursed: 0 };
      cur.committed += i.committed; cur.confirmed += i.confirmed; cur.disbursed += i.disbursed;
      map.set(i.packageId, cur);
    });
    return [...map.values()].filter((r) => r.confirmed > 0 || r.committed > 0).sort((a, b) => b.confirmed - a.confirmed).slice(0, 5);
  }, [investments]);

  if ((overviewLoading && !overview) || (transactionsLoading && !transactionsLoaded)) return <PageSkeleton />;
  if (overviewError) {
    return (
      <div className="page">
        <PageHeader title="Wallet" subtitle="Manage your funds through the financial partner." />

        <div className="mt-4 row">
          <Button variant="outline-green" onClick={refreshWalletData}>Try again</Button>
          <LinkButton to="/login" variant="outline">Sign in again</LinkButton>
        </div>
      </div>
    );
  }

  const columns = [
    { key: 'date', header: 'Date', render: (t) => (<><div className="strong nowrap">{formatDateShort(t.date)}</div><div className="cell-sub">{formatTime(t.date)}</div></>) },
    { key: 'desc', header: 'Description', render: (t) => (<><div className="strong">{t.type}{t.packageId && pkgById[t.packageId] ? `: ${pkgById[t.packageId].name}` : ''}</div><div className="cell-sub">{t.ref}</div></>) },
    { key: 'amount', header: 'Amount', render: (t) => <span className={txSign(t) > 0 ? 'inv-amt-in' : 'inv-amt-out'}>{txSign(t) > 0 ? '+' : '-'}{formatNaira(t.amount)}</span> },
    { key: 'status', header: 'Status', render: (t) => <StatusPill>{t.status}</StatusPill> },
    { key: 'note', header: 'Details', render: (t) => <span className="small muted">{t.note || '-'}</span> },
  ];

  return (
    <div className="page">
      <PageHeader
        title="Wallet"
        subtitle="Manage your funds. This is your funding account at the financial partner, not a CollabFarm wallet."
        actions={(
          <>
            <Button onClick={() => setFundOpen(true)} disabled={investor?.status !== 'Verified'} title={investor?.status !== 'Verified' ? 'Verification is required before you can fund the wallet' : undefined}><Plus size={18} />Fund wallet</Button>
            <Button variant="outline" onClick={() => setWithdrawOpen(true)} disabled={wallet.available <= 0}>Request withdrawal</Button>
          </>
        )}
      />

      <div className="kpi-grid">
        <KpiLink icon={<WalletIcon size={20} />} tone="dark" label="Available Balance" value={formatNaira(wallet.available)} to="/investor/transactions" linkLabel="View Details">
          <span className="inv-kpi-sub">Confirmed by the partner and free to commit</span>
        </KpiLink>
        <KpiLink icon={<Lock size={20} />} label="Locked Funds" value={formatNaira(wallet.locked)} to="/investor/investments?status=Active">
          <span className="inv-kpi-sub">Committed to packages and released in installments</span>
        </KpiLink>
        <KpiLink icon={<Banknote size={20} />} label="Actively Distributed" value={formatNaira(wallet.activelyDistributed)} to="/investor/investments">
          <span className="inv-kpi-sub">Currently distributed from the wallet</span>
        </KpiLink>
        <KpiLink icon={<Hourglass size={20} />} tone="gold" label="Pending Confirmation" value={wallet.pendingConfirmation == null ? 'Unavailable' : formatNaira(wallet.pendingConfirmation)} to="/investor/transactions?status=Pending">
          <span className="inv-kpi-sub">Reported by you. Not received money yet</span>
        </KpiLink>
      </div>

      <div className="grid-main inv-grid">
        <Card>
          <CardHeader title="Wallet Activity" subtitle="Export and download your investment data on the Transactions page." action={<LinkButton to="/investor/transactions" variant="outline-green" size="sm">View All</LinkButton>} />
          <p className="caption muted" style={{ marginBottom: 12 }}>
            Wallet activity and balances are loaded from the financial partner. Pending items are not available to invest until confirmed.
          </p>

          <DataTable
            bare
            pageSize={6}
            rows={rows}
            totalLabel="transactions"
            emptyTitle={transactionsError ? 'Wallet activity unavailable' : 'No transactions yet'}
            emptyText={transactionsError ? 'Try loading wallet activity again.' : 'Fund your wallet to see activity here.'}
            emptyAction={transactionsError
              ? <Button variant="outline-green" onClick={refreshWalletData}>Try again</Button>
              : <Button onClick={() => setFundOpen(true)}>Fund wallet</Button>}
            toolbarLeft={<InvDatePicker value={range} onChange={setRange} marks={marks} alignLeft label="Date range" />}
            toolbarExtra={<InvSelect label="Type" value={type} onChange={setType} allLabel="All types" options={types} />}
            columns={columns}
          />
        </Card>
        <Card>
          <CardHeader title="Funds by Packages" subtitle="From your investment records." />
          <div className="stack-sm">
            {byPackage.length === 0 && <p className="small muted">You have no funds in packages yet.</p>}
            {byPackage.map((r) => (
              <div key={r.id} className="inv-funds-item">
                <div className="inv-funds-item__row"><span>{pkgById[r.id]?.name || r.id}</span><span>{formatNaira(r.committed)}</span></div>
                <div className="inv-funds-item__row"><span>Confirmed received</span><span>{formatNaira(r.confirmed)}</span></div>
                <div className="inv-funds-item__row"><span>Disbursed</span><span>{formatNaira(r.disbursed)}</span></div>
              </div>
            ))}
          </div>
          <div className="mt-4"><LinkButton to="/investor/investments" variant="outline-green" block>View all Packages</LinkButton></div>
        </Card>
      </div>



      <FundWalletModal open={fundOpen} onClose={closeFund} refreshWalletData={refreshWalletData} />
      <WithdrawModal open={withdrawOpen} onClose={closeWithdraw} refreshWalletData={refreshWalletData} availableBalance={wallet.available} />
    </div>
  );
}
