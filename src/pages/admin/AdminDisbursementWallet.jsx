import { useEffect, useMemo, useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, Banknote, Clock3, Eye, TrendingUp, Wallet } from 'lucide-react';
import { useApp } from '../../context/AppContext.jsx';
import {
  Banner,
  Button,
  Card,
  CardHeader,
  DataTable,
  FilterSelect,
  InfoList,
  KpiStrip,
  Modal,
  StatusPill,
} from '../../components/ui/index.js';
import { API_BASE_URL, apiErrorMessage } from '../../utils/api.js';
import { formatDateTime, formatNaira } from '../../utils/format.js';
import { cleanBackendText, formatEnumText } from '../../components/adma/PackageDetails.jsx';

const amount = (value) => Number(value) || 0;
const amountOf = (row) => amount(row.amount ?? row.transaction_amount ?? row.total_amount);
const typeOf = (row) => String(row.tx_type || row.transaction_type || row.type || '').toUpperCase();

function extractPackageLabel(row = {}) {
  if (row.package_title) return cleanBackendText(row.package_title);
  const desc = String(row.description || '');
  const quoted = desc.match(/from\s+['"]([^'"]+)['"]/i) || desc.match(/for\s+['"]([^'"]+)['"]/i);
  return quoted ? quoted[1].trim() : '';
}

function groupWalletTransactions(list = []) {
  const groups = new Map();
  list.forEach((row, index) => {
    const txType = typeOf(row);
    const pkgLabel = extractPackageLabel(row);
    const dateVal = row.created_at || row.transaction_date || '';
    const minuteBucket = dateVal ? String(dateVal).slice(0, 16) : '';
    const canGroup = Boolean(pkgLabel && ['INVESTOR_PAYOUT', 'SETTLEMENT_RETURN', 'DISBURSEMENT'].includes(txType));
    const groupKey = canGroup ? `${txType}::${pkgLabel.toLowerCase()}::${minuteBucket}` : `single:${row.id || row.reference || index}`;

    if (!groups.has(groupKey)) {
      groups.set(groupKey, {
        id: groupKey,
        tx_type: txType,
        direction: row.direction,
        packageLabel: pkgLabel,
        created_at: dateVal,
        description: cleanBackendText(row.description),
        reference: row.reference || row.transaction_reference || row.paystack_reference || '—',
        totalAmount: amountOf(row),
        items: [row],
      });
    } else {
      const existing = groups.get(groupKey);
      existing.totalAmount += amountOf(row);
      existing.items.push(row);
    }
  });
  return [...groups.values()];
}

export default function AdminDisbursementWallet({ refreshKey = 0, children = null }) {
  const { accessToken } = useApp();
  const [overview, setOverview] = useState(null);
  const [transactions, setTransactions] = useState([]);
  const [txType, setTxType] = useState('');
  const [offset, setOffset] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);
  const [selectedGroup, setSelectedGroup] = useState(null);

  useEffect(() => {
    const controller = new AbortController();
    const load = async () => {
      setLoading(true);
      setError('');
      try {
        const headers = { Authorization: `Bearer ${accessToken}`, Accept: 'application/json' };
        const query = new URLSearchParams({ limit: '50', offset: String(offset) });
        if (txType) query.set('tx_type', txType);
        const [overviewResponse, transactionsResponse] = await Promise.all([
          fetch(`${API_BASE_URL}/admin/disbursements/wallet/overview`, { headers, signal: controller.signal }),
          fetch(`${API_BASE_URL}/admin/disbursements/wallet/transactions?${query}`, { headers, signal: controller.signal }),
        ]);
        const [overviewPayload, transactionsPayload] = await Promise.all([
          overviewResponse.json().catch(() => ({})),
          transactionsResponse.json().catch(() => ({})),
        ]);
        if (!overviewResponse.ok) throw new Error(apiErrorMessage(overviewPayload, 'Could not load the disbursement wallet overview.'));
        if (!transactionsResponse.ok) throw new Error(apiErrorMessage(transactionsPayload, 'Could not load wallet transactions.'));
        setOverview(overviewPayload.data || overviewPayload);
        const body = transactionsPayload.data || transactionsPayload;
        setTransactions(Array.isArray(body) ? body : Array.isArray(body.items) ? body.items : Array.isArray(body.transactions) ? body.transactions : []);
      } catch (loadError) {
        if (loadError.name !== 'AbortError') setError(loadError.message || 'Could not load the disbursement wallet.');
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    };
    if (accessToken) load();
    else {
      setError('Sign in with an admin account to view the disbursement wallet.');
      setLoading(false);
    }
    return () => controller.abort();
  }, [accessToken, offset, txType, reload, refreshKey]);

  const groupedTransactions = useMemo(() => groupWalletTransactions(transactions), [transactions]);

  const columns = [
    {
      key: 'created_at',
      header: 'Date',
      sortable: true,
      render: (row) => (row.created_at ? formatDateTime(row.created_at) : '—'),
    },
    {
      key: 'tx_type',
      header: 'Transaction',
      render: (row) => (
        <div>
          <div className="strong">{formatEnumText(row.tx_type) || 'Transaction'}</div>
          <div className="cell-sub">
            {row.items.length > 1
              ? `${row.packageLabel} · ${row.items.length} individual entries combined`
              : (row.description || row.reference)}
          </div>
        </div>
      ),
    },
    {
      key: 'direction',
      header: 'Direction',
      render: (row) => {
        const credit = String(row.direction || '').toLowerCase() === 'credit' || row.tx_type === 'INVESTMENT' || row.tx_type === 'SETTLEMENT_RETURN';
        return (
          <StatusPill tone={credit ? 'green' : 'amber'}>
            {credit ? <ArrowDownLeft size={14} /> : <ArrowUpRight size={14} />}
            {credit ? 'Credit' : 'Debit'}
          </StatusPill>
        );
      },
    },
    {
      key: 'totalAmount',
      header: 'Total amount',
      align: 'right',
      render: (row) => <strong>{formatNaira(row.totalAmount)}</strong>,
    },
    {
      key: 'reference',
      header: 'Reference',
      render: (row) => (row.items.length > 1 ? `${row.items.length} entries` : row.reference),
    },
    {
      key: 'action',
      header: '',
      align: 'right',
      render: (row) => (
        <Button
          size="sm"
          variant="outline"
          onClick={(event) => { event.stopPropagation(); setSelectedGroup(row); }}
        >
          <Eye size={14} />View
        </Button>
      ),
    },
  ];

  return (
    <>
      {error && (
        <Banner tone="danger" title="Wallet data unavailable">
          {error}{' '}
          <Button size="sm" variant="outline" onClick={() => setReload((value) => value + 1)}>Try again</Button>
        </Banner>
      )}
      <KpiStrip
        cells={[
          { icon: <Wallet size={18} />, label: 'Available balance', value: loading ? '—' : formatNaira(overview?.available_balance), sub: 'Available for approved payouts' },
          { icon: <TrendingUp size={18} />, label: 'Total funded', value: loading ? '—' : formatNaira(overview?.total_funded), sub: 'Investor credits' },
          { icon: <Banknote size={18} />, label: 'Total disbursed', value: loading ? '—' : formatNaira(overview?.total_disbursed), sub: 'Wallet debits to cooperatives' },
          { icon: <Clock3 size={18} />, label: 'Pending disbursements', value: loading ? '—' : formatNaira(overview?.pending_disbursements), sub: 'Awaiting approval or payout' },
        ]}
      />

      {children}

      <Card>
        <CardHeader
          title="Wallet transactions"
          subtitle="Investor-funded balance and its credit/debit ledger. The wallet cannot be manually funded."
          action={<span className="row-wrap"><Wallet size={18} />{overview ? formatNaira(overview.available_balance) : '—'} available</span>}
        />
        <div className="table-toolbar">
          <span className="strong">Ledger entries</span>
          <FilterSelect
            label="Transaction type"
            value={txType}
            allLabel="All transactions"
            onChange={(value) => { setTxType(value); setOffset(0); }}
            options={[
              { value: 'INVESTMENT', label: 'Investments' },
              { value: 'DISBURSEMENT', label: 'Disbursements' },
            ]}
          />
        </div>
        <DataTable
          columns={columns}
          rows={groupedTransactions}
          rowKey="id"
          loading={loading}
          hideFooter
          bare
          pageSize={20}
          totalLabel="transactions"
          emptyTitle="No wallet transactions"
          emptyText="Investor deposits and approved installment payouts will appear here."
          onRowClick={setSelectedGroup}
        />
        <div className="pagination-bar">
          <span className="small muted">Showing {groupedTransactions.length} grouped {groupedTransactions.length === 1 ? 'entry' : 'entries'} ({transactions.length} ledger rows)</span>
          <div className="row-wrap">
            <Button size="sm" variant="outline" disabled={loading || offset === 0} onClick={() => setOffset((value) => Math.max(0, value - 50))}>Previous</Button>
            <Button size="sm" variant="outline" disabled={loading || transactions.length < 50} onClick={() => setOffset((value) => value + 50)}>Next</Button>
          </div>
        </div>
      </Card>

      <Modal
        open={Boolean(selectedGroup)}
        wide
        onClose={() => setSelectedGroup(null)}
        title={selectedGroup ? `${formatEnumText(selectedGroup.tx_type) || 'Transaction'} · details` : 'Transaction details'}
        footer={<Button variant="outline" onClick={() => setSelectedGroup(null)}>Close</Button>}
      >
        {selectedGroup && (
          <div className="stack">
            <section className="stack-sm">
              <h3 className="adma-minor">Summary</h3>
              <InfoList
                compact
                items={[
                  ['Transaction type', formatEnumText(selectedGroup.tx_type) || 'Transaction'],
                  ...(selectedGroup.packageLabel ? [['Package', selectedGroup.packageLabel]] : []),
                  ['Date', selectedGroup.created_at ? formatDateTime(selectedGroup.created_at) : '—'],
                  ['Total amount', <strong key="amt">{formatNaira(selectedGroup.totalAmount)}</strong>],
                  ['Individual entries', `${selectedGroup.items.length} ${selectedGroup.items.length === 1 ? 'transaction' : 'transactions'}`],
                ]}
              />
            </section>
            <section className="stack-sm">
              <h3 className="adma-minor">Individual ledger transactions ({selectedGroup.items.length})</h3>
              <div className="table-wrap" style={{ border: '1px solid var(--grey-200)', borderRadius: 10, background: 'var(--white)' }}>
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Description</th>
                      <th>Reference</th>
                      <th style={{ textAlign: 'right' }}>Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    {selectedGroup.items.map((item, idx) => (
                      <tr key={item.id || item.reference || idx}>
                        <td className="adma-nowrap">{item.created_at || item.transaction_date ? formatDateTime(item.created_at || item.transaction_date) : '—'}</td>
                        <td>{cleanBackendText(item.description) || '—'}</td>
                        <td>{item.reference || item.transaction_reference || item.paystack_reference || '—'}</td>
                        <td style={{ textAlign: 'right' }}><strong>{formatNaira(amountOf(item))}</strong></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        )}
      </Modal>
    </>
  );
}
