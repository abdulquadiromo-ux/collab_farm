import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Banknote, Clock3, CalendarDays, Files, Eye, Send } from 'lucide-react';
import { useApp } from '../../context/AppContext.jsx';
import {
  PageHeader,
  KpiStrip,
  DataTable,
  Button,
  EmptyState,
  Modal,
  InfoList,
  StatusPill,
  Banner,
  SearchInput,
  FilterSelect,
  SelectField,
  TextAreaField,
} from '../../components/ui/index.js';
import { useCoop } from '../../components/coopc/helpers.js';
import { formatNaira, formatDate, formatDateTime } from '../../utils/format.js';
import { API_BASE_URL, apiErrorMessage, authenticatedApiRequest } from '../../utils/api.js';
import { cleanBackendText, formatCategory, formatPackageStatus } from '../../components/adma/PackageDetails.jsx';
import {
  buildFarmersBreakdown,
  expandDisbursementRowsByFarmers,
  fetchPackageDetailsMap,
  formatExactTranche,
  parseTrancheNum,
  resolveTrancheAmount,
  summarizeGroupTranches,
} from '../../utils/packageBreakdown.js';
import banks from '../../../banks.json';
import '../../styles/pages/coopc.css';
import '../../styles/pages/coopb.css';

const PAGE_SIZE = 10;
const STATUSES = ['PENDING', 'REVIEWING', 'DISBURSED', 'REJECTED', 'COMPLETED', 'FAILED'];
const PACKAGE_TYPES = ['CROP_FARMING', 'FISHERY', 'MIXED_FARMING', 'LIVESTOCK', 'POULTRY', 'CUSTOM'];
const normaliseBankName = (value) => String(value || '').trim().toLowerCase().replace(/[^a-z0-9]/g, '');
const bankCodeByName = new Map(banks.map(({ name, code }) => [normaliseBankName(name), code]));
const amount = (value) => Number(value) || 0;

function cooperativeProfileFrom(response) {
  return response?.data?.cooperative || response?.data?.profile || response?.data?.user
    || response?.cooperative || response?.profile || response?.user || response?.data || response || {};
}

function mapDisbursement(item = {}) {
  const farmer = item.farmer || {};
  const pkg = item.package || {};
  const rawTrancheName = item.tranche_name || pkg.current_tranche || '';
  const refValue = item.transaction_reference || item.reference || '—';
  const trancheNumber = parseTrancheNum(item.tranche_number ?? pkg.tranche_number, rawTrancheName, refValue);
  return {
    ...item,
    id: item.id,
    farmer,
    pkg,
    recipientName: cleanBackendText(farmer.full_name || item.farmer_name || item.recipient_name) || 'Farmer',
    farmerCode: farmer.farmer_code || item.farmer_code || '',
    farmerId: String(farmer.id || item.farmer_id || ''),
    packageId: String(pkg.id || item.package_id || ''),
    pkgName: cleanBackendText(pkg.title || item.package_title) || 'Package',
    pkgCategory: pkg.category || item.package_category || item.package_type || '',
    trancheNumber,
    trancheName: cleanBackendText(rawTrancheName),
    amount: amount(item.amount),
    date: item.disbursement_date || item.date || item.created_at || '',
    ref: refValue,
    status: String(item.status || 'PENDING').toUpperCase(),
    recordedBy: cleanBackendText(item.recorded_by_name || ''),
  };
}

export default function Disbursements() {
  const { accessToken, toast } = useApp();
  const { coop, packages: localPackages } = useCoop();
  const navigate = useNavigate();

  const [metrics, setMetrics] = useState(null);
  const [metricsError, setMetricsError] = useState('');
  const [rawItems, setRawItems] = useState([]);
  const [packageDetails, setPackageDetails] = useState({});
  const [apiPackages, setApiPackages] = useState([]);
  const [search, setSearch] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [packageType, setPackageType] = useState('');
  const [status, setStatus] = useState('');
  const [listLoading, setListLoading] = useState(true);
  const [listError, setListError] = useState('');
  const [selectedKey, setSelectedKey] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);

  const [requestOpen, setRequestOpen] = useState(false);
  const [requestPackage, setRequestPackage] = useState('');
  const [requestNotes, setRequestNotes] = useState('');
  const [requestBusy, setRequestBusy] = useState(false);
  const [requestError, setRequestError] = useState('');

  useEffect(() => {
    const timer = setTimeout(() => { setSearchQuery(search.trim()); }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    if (!accessToken) return undefined;
    const controller = new AbortController();
    fetch(`${API_BASE_URL}/packages/`, { headers: { Authorization: `Bearer ${accessToken}`, Accept: 'application/json' }, signal: controller.signal })
      .then(async (res) => {
        if (!res.ok) return;
        const payload = await res.json().catch(() => []);
        const list = Array.isArray(payload) ? payload : Array.isArray(payload?.items) ? payload.items : [];
        if (!controller.signal.aborted) {
          setApiPackages(list.filter((p) => p?.id).map((p) => ({ id: String(p.id), name: cleanBackendText(p.title || p.name) || 'Package' })));
        }
      })
      .catch(() => {});
    return () => controller.abort();
  }, [accessToken]);

  useEffect(() => {
    const controller = new AbortController();
    const load = async () => {
      setMetricsError('');
      if (!accessToken) { setMetricsError('Your session has expired. Sign in again to view disbursements.'); return; }
      try {
        const response = await fetch(`${API_BASE_URL}/disbursements/metrics`, { headers: { Authorization: `Bearer ${accessToken}`, Accept: 'application/json' }, signal: controller.signal });
        const payload = await response.json().catch(() => null);
        if (!response.ok) throw new Error(apiErrorMessage(payload, `Could not load disbursement metrics (${response.status}).`));
        setMetrics(payload || {});
      } catch (error) { if (error.name !== 'AbortError') setMetricsError(error.message || 'Could not load disbursement metrics.'); }
    };
    load();
    return () => controller.abort();
  }, [accessToken, reloadKey]);

  useEffect(() => {
    const controller = new AbortController();
    const load = async () => {
      setListLoading(true);
      setListError('');
      if (!accessToken) {
        setListError('Your session has expired. Sign in again to view disbursements.');
        setListLoading(false);
        return;
      }
      try {
        const headers = { Authorization: `Bearer ${accessToken}`, Accept: 'application/json' };
        const collected = [];
        let page = 1;
        let totalPages = 1;
        while (page <= totalPages) {
          const query = new URLSearchParams({ page: String(page), page_size: '100' });
          if (searchQuery) query.set('search', searchQuery);
          if (packageType) query.set('package_type', packageType);
          if (status) query.set('status', status);
          const response = await fetch(`${API_BASE_URL}/disbursements?${query}`, { headers, signal: controller.signal });
          const payload = await response.json().catch(() => null);
          if (!response.ok) throw new Error(apiErrorMessage(payload, `Could not load disbursements (${response.status}).`));
          const list = Array.isArray(payload?.items) ? payload.items : Array.isArray(payload) ? payload : [];
          collected.push(...list);
          const total = Number(payload?.total ?? list.length) || 0;
          totalPages = Math.max(page, Math.ceil(total / 100) || 1);
          if (list.length < 100) break;
          page += 1;
        }
        if (!controller.signal.aborted) {
          const mapped = collected.map(mapDisbursement);
          setRawItems(mapped);
          const pkgRefs = mapped.map((row) => ({ id: row.packageId, title: row.pkgName })).filter((r) => r.id || r.title);
          fetchPackageDetailsMap(pkgRefs, accessToken, controller.signal).then((details) => {
            if (!controller.signal.aborted) setPackageDetails(details);
          });
        }
      } catch (error) {
        if (error.name !== 'AbortError') {
          setRawItems([]);
          setListError(error.message || 'Could not load disbursements.');
        }
      } finally {
        if (!controller.signal.aborted) setListLoading(false);
      }
    };
    load();
    return () => controller.abort();
  }, [accessToken, searchQuery, packageType, status, reloadKey]);

  // Group disbursements by package so the main table shows total disbursement per package.
  const packageGroups = useMemo(() => {
    const map = new Map();
    rawItems.forEach((row) => {
      const key = row.packageId || row.pkgName || row.id;
      if (!map.has(key)) {
        map.set(key, {
          key,
          packageId: row.packageId,
          pkgName: row.pkgName,
          pkgCategory: row.pkgCategory,
          pkg: row.pkg,
          totalAmount: 0,
          disbursedAmount: 0,
          pendingAmount: 0,
          latestDate: row.date,
          currentTranche: row.trancheName || (row.trancheNumber != null ? `Installment ${row.trancheNumber}` : ''),
          farmerIds: new Set(),
          tranches: Array.isArray(row.pkg?.tranches) ? row.pkg.tranches : [],
          transactions: [],
        });
      }
      const g = map.get(key);
      g.totalAmount += row.amount;
      if (['DISBURSED', 'COMPLETED'].includes(row.status)) g.disbursedAmount += row.amount;
      if (['PENDING', 'REVIEWING'].includes(row.status)) g.pendingAmount += row.amount;
      if (row.date && (!g.latestDate || row.date > g.latestDate)) g.latestDate = row.date;
      if (!g.tranches.length && Array.isArray(row.pkg?.tranches) && row.pkg.tranches.length) {
        g.tranches = row.pkg.tranches;
      }
      g.farmerIds.add(row.farmerId || row.recipientName);
      g.transactions.push(row);
    });

    return [...map.values()].map((g) => {
      const pkgDetail = g.packageId ? packageDetails[g.packageId] || null : null;
      const sortedTransactions = [...g.transactions]
        .map((tx) => ({
          ...tx,
          exactTrancheLabel: formatExactTranche(tx.trancheNumber, tx.trancheName, pkgDetail, g.tranches),
        }))
        .sort(
          (a, b) => (a.trancheNumber || 99) - (b.trancheNumber || 99) || String(b.date || '').localeCompare(String(a.date || '')),
        );
      const allPaid = sortedTransactions.every((t) => ['DISBURSED', 'COMPLETED'].includes(t.status));
      const anyPending = sortedTransactions.some((t) => ['PENDING', 'REVIEWING'].includes(t.status));
      const allRejected = sortedTransactions.every((t) => t.status === 'REJECTED');
      const aggStatus = allPaid ? 'DISBURSED' : allRejected ? 'REJECTED' : anyPending ? 'PENDING' : sortedTransactions[0]?.status || 'PENDING';
      const trancheSummary = summarizeGroupTranches(sortedTransactions, pkgDetail, g.tranches);
      const farmers = buildFarmersBreakdown({
        pkgDetail,
        transactions: sortedTransactions,
        totalAmount: g.totalAmount,
        getFarmerId: (tx) => tx.farmerId,
        getFarmerName: (tx) => tx.recipientName,
        getFarmerCode: (tx) => tx.farmerCode,
        getTxAmount: (tx) => tx.amount,
      });

      const displayTransactions = expandDisbursementRowsByFarmers(sortedTransactions, pkgDetail, g.tranches);
      const effectiveTranches = g.tranches.length ? g.tranches : (Array.isArray(pkgDetail?.funding_plan) ? pkgDetail.funding_plan : []);
      const exactPendingAmount = sortedTransactions
        .filter((t) => ['PENDING', 'REVIEWING'].includes(t.status))
        .reduce((sum, tx) => sum + resolveTrancheAmount(tx, pkgDetail, g.tranches), 0);
      const exactDisbursedAmount = displayTransactions
        .filter((t) => ['DISBURSED', 'COMPLETED'].includes(t.status))
        .reduce((sum, tx) => sum + (Number(tx.amount) || 0), 0);
      const exactTotalAmount = displayTransactions.reduce((sum, tx) => sum + (Number(tx.amount) || 0), 0) || g.totalAmount;

      return {
        ...g,
        pkgDetail,
        tranches: effectiveTranches,
        farmers,
        farmersCount: farmers.length || g.farmerIds.size,
        tranchePrimaryLabel: trancheSummary.primaryLabel,
        trancheSummaryText: trancheSummary.summaryText,
        trancheLabels: trancheSummary.labels,
        totalAmount: exactTotalAmount,
        disbursedAmount: exactDisbursedAmount || g.disbursedAmount,
        pendingAmount: exactPendingAmount,
        status: aggStatus,
        transactions: sortedTransactions,
        displayTransactions,
      };
    });
  }, [rawItems, packageDetails]);

  const selected = useMemo(
    () => packageGroups.find((g) => g.key === selectedKey) || null,
    [packageGroups, selectedKey],
  );

  const resetFilters = () => {
    setSearch('');
    setSearchQuery('');
    setPackageType('');
    setStatus('');
  };

  const requestTrancheOne = async () => {
    if (!requestPackage || requestBusy) { if (!requestPackage) setRequestError('Choose a package first.'); return; }
    if (!accessToken) { setRequestError('Your session expired. Sign in again to request an installment.'); return; }
    setRequestBusy(true);
    setRequestError('');
    try {
      const profileResponse = await authenticatedApiRequest('/onboard/profile/me', { accessToken });
      const profile = cooperativeProfileFrom(profileResponse);
      const bank = profile.bank || profile.payout_account || profile.payout || {};
      const accountNumber = String(profile.account_number || profile.accountNumber || bank.account_number || bank.accountNumber || '').trim();
      const bankName = String(profile.bank_name || profile.bankName || bank.name || coop?.bank?.name || '').trim();
      if (!/^\d{10}$/.test(accountNumber)) {
        throw new Error('Your 10-digit cooperative account number is unavailable. Update your payout details before requesting an installment.');
      }
      const bankCode = bankCodeByName.get(normaliseBankName(bankName));
      if (!bankCode) {
        throw new Error(`The onboarding bank "${bankName || 'unknown'}" does not have a supported bank code.`);
      }
      const resolvedAccount = await authenticatedApiRequest('/wallet/resolve-account', {
        accessToken,
        method: 'POST',
        body: { account_number: accountNumber, bank_code: bankCode },
      });
      if (resolvedAccount?.account_number !== accountNumber || resolvedAccount?.bank_code !== bankCode || !resolvedAccount?.account_name) {
        throw new Error('The bank returned account details that did not match your onboarding details. Check your payout details and try again.');
      }
      const response = await fetch(`${API_BASE_URL}/disbursements/request`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${accessToken}`, Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify({ package_id: requestPackage, notes: requestNotes.trim() || null }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(apiErrorMessage(payload, 'Could not request the first installment.'));
      setRequestOpen(false);
      setRequestNotes('');
      setRequestPackage('');
      setReloadKey((key) => key + 1);
      toast(payload.auto_disbursed
        ? `Installment 1 has been sent to your cooperative bank account${payload.paystack_reference ? ` (Ref: ${payload.paystack_reference})` : ''}.`
        : 'Installment 1 request submitted.');
    } catch (error) {
      setRequestError(error.message || 'Could not request the first installment.');
    } finally {
      setRequestBusy(false);
    }
  };

  const columns = useMemo(() => [
    {
      key: 'pkgName',
      header: 'Package',
      sortable: true,
      render: (group) => (
        <div>
          <div className="strong">{group.pkgName}</div>
          <div className="cell-sub">{group.pkgCategory ? formatCategory(group.pkgCategory) : '—'}</div>
        </div>
      ),
    },
    {
      key: 'farmersCount',
      header: 'Farmers',
      render: (group) => (
        <div>
          <div className="strong">{group.farmersCount} {group.farmersCount === 1 ? 'farmer' : 'farmers'}</div>
          <div className="cell-sub">{group.transactions.length} {group.transactions.length === 1 ? 'transaction' : 'transactions'}</div>
        </div>
      ),
    },
    {
      key: 'totalAmount',
      header: 'Total disbursement',
      sortable: true,
      align: 'right',
      render: (group) => (
        <div>
          <strong>{formatNaira(group.totalAmount)}</strong>
          {group.pendingAmount > 0 && <div className="cell-sub">{formatNaira(group.pendingAmount)} pending</div>}
        </div>
      ),
    },
    {
      key: 'tranchePrimaryLabel',
      header: 'Installment',
      render: (group) => (
        <div>
          <div className="strong">{group.tranchePrimaryLabel}</div>
          {group.trancheLabels.length > 1 && (
            <div className="cell-sub">{group.trancheLabels.join(', ')}</div>
          )}
        </div>
      ),
    },
    {
      key: 'latestDate',
      header: 'Latest date',
      className: 'nowrap',
      render: (group) => (group.latestDate ? formatDate(group.latestDate) : '—'),
    },
    {
      key: 'status',
      header: 'Status',
      render: (group) => <StatusPill>{formatPackageStatus(group.status)}</StatusPill>,
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (group) => (
        <Button
          variant="outline"
          size="sm"
          onClick={(event) => { event.stopPropagation(); setSelectedKey(group.key); }}
        >
          <Eye size={14} />View
        </Button>
      ),
    },
  ], []);

  const packagesForRequest = apiPackages.length ? apiPackages : localPackages;

  const isCurrentTranche = (tranche, index) => {
    if (tranche?.is_current === true || tranche?.current === true) return true;
    const statusValue = String(tranche?.status || '').toUpperCase();
    if (['CURRENT', 'IN_PROGRESS', 'ACTIVE'].includes(statusValue)) return true;
    const currentTranche = selected?.pkg?.current_tranche;
    if (currentTranche == null || currentTranche === '') return false;
    const token = typeof currentTranche === 'object'
      ? currentTranche.id ?? currentTranche.name ?? currentTranche.number ?? currentTranche.tranche_number
      : currentTranche;
    return [tranche?.id, tranche?.name, tranche?.number, tranche?.tranche_number, index + 1]
      .some((value) => value != null && String(value).toLowerCase() === String(token).toLowerCase());
  };

  return (
    <div className="page coopc-page">
      <PageHeader
        title="Disbursements"
        subtitle="Track total package disbursements. Open any package to view individual installment and farmer transactions."
        actions={<Button onClick={() => { setRequestError(''); setRequestOpen(true); }}><Send size={16} />Request Installment 1</Button>}
      />

      {metricsError && <Banner tone="warn" title="Disbursement metrics unavailable">{metricsError}</Banner>}

      <KpiStrip
        cells={[
          { icon: <Banknote size={18} />, label: 'Total Disbursed', value: metrics ? formatNaira(amount(metrics.total_disbursed)) : '—', sub: `${Number(metrics?.total_disbursed_growth_pct) || 0}% growth` },
          { icon: <Clock3 size={18} />, label: 'Pending Disbursement', value: metrics ? formatNaira(amount(metrics.pending_disbursement_amount)) : '—', sub: `${Number(metrics?.pending_disbursement_count) || 0} awaiting processing` },
          { icon: <CalendarDays size={18} />, label: 'This Month Disbursement', value: metrics ? formatNaira(amount(metrics.this_month_amount)) : '—', sub: `${Number(metrics?.this_month_growth_pct) || 0}% growth this month` },
          { icon: <Files size={18} />, label: 'Total Number of Disbursements', value: metrics ? amount(metrics.total_disbursements_count) : '—', sub: 'All recorded disbursements' },
        ]}
      />

      {listError ? (
        <EmptyState title="Disbursements unavailable" action={<Button onClick={() => setReloadKey((key) => key + 1)}>Try again</Button>}>
          {listError}
        </EmptyState>
      ) : (
        <div className="coopb-inv-table">
          <div className="table-toolbar">
            <div className="row-wrap grow">
              <SearchInput value={search} onChange={setSearch} placeholder="Search package, farmer or transaction reference" />
            </div>
            <div className="table-toolbar__filters">
              <FilterSelect
                value={packageType}
                onChange={setPackageType}
                allLabel="All Package Types"
                options={PACKAGE_TYPES.map((value) => ({ value, label: formatCategory(value) }))}
              />
              <FilterSelect
                value={status}
                onChange={setStatus}
                allLabel="All Status"
                options={STATUSES.map((value) => ({ value, label: formatPackageStatus(value) }))}
              />
              {(search || packageType || status) && (
                <Button variant="outline" size="sm" onClick={resetFilters}>Clear</Button>
              )}
            </div>
          </div>
          <DataTable
            columns={columns}
            rows={packageGroups}
            rowKey="key"
            loading={listLoading}
            bare
            pageSize={PAGE_SIZE}
            totalLabel="packages"
            emptyTitle="No disbursements yet"
            emptyText="Recorded package disbursements will appear here."
            onRowClick={(group) => setSelectedKey(group.key)}
          />
        </div>
      )}

      <Modal
        open={Boolean(selected)}
        onClose={() => setSelectedKey(null)}
        title={selected ? `${selected.pkgName} · disbursement details` : 'Disbursement details'}
        wide
        white
        footer={<Button variant="outline" onClick={() => setSelectedKey(null)}>Close</Button>}
      >
        {selected && (
          <div className="stack">
            <section className="stack-sm">
              <h3 className="adma-minor">Package disbursement summary</h3>
              <InfoList
                compact
                items={[
                  ['Package', selected.pkgName],
                  ...(selected.pkgCategory ? [['Category', formatCategory(selected.pkgCategory)]] : []),
                  ['Installment', <strong key="tr">{selected.trancheSummaryText}</strong>],
                  ['Status', <StatusPill key="status">{formatPackageStatus(selected.status)}</StatusPill>],
                  ['Total disbursement amount', <strong key="amt">{formatNaira(selected.totalAmount)}</strong>],
                  ['Disbursed', formatNaira(selected.disbursedAmount)],
                  ...(selected.pendingAmount > 0 ? [['Pending', formatNaira(selected.pendingAmount)]] : []),
                  ['Farmers under package', `${selected.farmersCount} ${selected.farmersCount === 1 ? 'farmer' : 'farmers'}`],
                  ['Individual transactions', `${selected.displayTransactions.length} ${selected.displayTransactions.length === 1 ? 'entry' : 'entries'}`],
                ]}
              />
            </section>

            {selected.tranches.length > 0 && (
              <section className="stack-sm" aria-label="Package installments">
                <h3 className="adma-minor">Package installments</h3>
                <div className="coopb-six">
                  {selected.tranches.map((tranche, index) => {
                    const current = isCurrentTranche(tranche, index);
                    const rawName = cleanBackendText(tranche.tranche || tranche.name || tranche.title || '');
                    const trancheNumber = parseTrancheNum(tranche.number ?? tranche.tranche_number, rawName) ?? (index + 1);
                    const trancheLabel = formatExactTranche(trancheNumber, rawName, selected.pkgDetail, selected.tranches);
                    const trancheAmount = amount(tranche.amount ?? tranche.amount_to_release ?? tranche.release_amount);
                    return (
                      <div key={tranche.id || trancheNumber} className={`coopb-six__row${current ? ' coopb-six__row--key' : ''}`}>
                        <span className="coopb-six__no">{trancheNumber}</span>
                        <div>
                          <div className="strong small">{trancheLabel}</div>
                          <div className="caption muted">{current ? 'Current installment' : formatPackageStatus(tranche.status || (tranche.passed ? 'DISBURSED' : 'Pending'))}</div>
                        </div>
                        <div className="coopb-six__val">{formatNaira(trancheAmount)}</div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            <section className="stack-sm">
              <h3 className="adma-minor">Per-farmer installment payouts ({selected.displayTransactions.length})</h3>
              <div className="table-wrap" style={{ border: '1px solid var(--grey-200)', borderRadius: 10, background: 'var(--white)' }}>
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Farmer</th>
                      <th>Installment</th>
                      <th>Reference &amp; date</th>
                      <th style={{ textAlign: 'right' }}>Installment amount</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {selected.displayTransactions.map((tx) => (
                      <tr key={tx.displayKey || tx.id}>
                        <td>
                          <div className="strong">{tx.recipientName}</div>
                          {(tx.farmerCode || tx.farmerLocation) && (
                            <div className="cell-sub">{[tx.farmerCode, tx.farmerLocation].filter(Boolean).join(' · ')}</div>
                          )}
                        </td>
                        <td>
                          {tx.exactTrancheLabel}
                        </td>
                        <td>
                          <div>{tx.ref}</div>
                          <div className="cell-sub">{tx.date ? formatDateTime(tx.date) : '—'}</div>
                        </td>
                        <td style={{ textAlign: 'right' }}><strong>{formatNaira(tx.amount)}</strong></td>
                        <td><StatusPill>{formatPackageStatus(tx.status)}</StatusPill></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            {selected.packageId && (
              <div className="row">
                <Button variant="outline" onClick={() => navigate(`/coop/funding/${selected.packageId}`)}>View package</Button>
              </div>
            )}
          </div>
        )}
      </Modal>

      <Modal
        open={requestOpen}
        onClose={() => !requestBusy && setRequestOpen(false)}
        title="Request Installment 1"
        footer={(
          <>
            <Button variant="outline" disabled={requestBusy} onClick={() => setRequestOpen(false)}>Cancel</Button>
            <Button loading={requestBusy} onClick={requestTrancheOne}>Request payout</Button>
          </>
        )}
      >
        <div className="stack">
          {requestError && <Banner tone="danger" title="Request failed">{requestError}</Banner>}
          <SelectField
            label="Funding package"
            required
            placeholder="Choose an approved package"
            value={requestPackage}
            onChange={(event) => { setRequestPackage(event.target.value); setRequestError(''); }}
            options={packagesForRequest.map((pkg) => ({ value: pkg.id, label: pkg.name }))}
          />
          <TextAreaField
            label="Note"
            hint="Optional"
            value={requestNotes}
            onChange={(event) => setRequestNotes(event.target.value)}
            placeholder="Add a note for the admin record"
          />
        </div>
      </Modal>
    </div>
  );
}
