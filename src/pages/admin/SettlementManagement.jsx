import { useEffect, useMemo, useState } from 'react';
import {
  BadgeCheck,
  Banknote,
  Check,
  CircleDollarSign,
  Clock3,
  Eye,
  Wallet,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.jsx';
import {
  Avatar,
  Banner,
  Button,
  Card,
  CardHeader,
  DataTable,
  FilterSelect,
  InfoList,
  KpiStrip,
  Modal,
  PageHeader,
  PageSkeleton,
  SearchInput,
  StatusPill,
  Tabs,
} from '../../components/ui/index.js';
import { formatDate, formatDateTime, formatNaira } from '../../utils/format.js';
import { API_BASE_URL, apiErrorMessage } from '../../utils/api.js';
import { ReasonDialog } from '../../components/adma/Dialogs.jsx';
import { cleanBackendText, formatCategory, formatPackageStatus } from '../../components/adma/PackageDetails.jsx';
import { buildFarmersBreakdown, fetchPackageDetailsMap } from '../../utils/packageBreakdown.js';
import '../../styles/pages/adma.css';

const num = (value) => {
  const parsed = Number(String(value ?? 0).replace(/[^\d.-]/g, ''));
  return Number.isFinite(parsed) ? parsed : 0;
};

function listFrom(payload) {
  const body = payload?.data || payload;
  if (Array.isArray(body)) return body;
  if (Array.isArray(body?.items)) return body.items;
  if (Array.isArray(body?.settlements)) return body.settlements;
  return [];
}

function coopReturnCode(item = {}) {
  if (item.receipt_verified) return 'VERIFIED';
  const raw = String(item.status || '').trim().toUpperCase();
  if (raw === 'REVIEWING' || item.return_reported_at) return 'REPORTED';
  if (raw === 'REJECTED') return 'REJECTED';
  if (raw === 'SETTLED' || raw === 'DISBURSED') return 'VERIFIED';
  return 'PENDING';
}

function investorPayoutCode(item = {}) {
  if (item.investors_paid) return 'PAID';
  if (item.receipt_verified) return 'READY';
  if (coopReturnCode(item) === 'REPORTED') return 'AWAITING_VERIFICATION';
  return 'AWAITING_RETURN';
}

const COOP_LABELS = {
  PENDING: 'Not Returned',
  REPORTED: 'Reported',
  VERIFIED: 'Verified',
  REJECTED: 'Rejected',
};

const PAYOUT_LABELS = {
  AWAITING_RETURN: 'Awaiting Return',
  AWAITING_VERIFICATION: 'Awaiting Verification',
  READY: 'Ready to Pay',
  PAID: 'Paid to Wallet',
};

function coopTone(code) {
  if (code === 'VERIFIED') return 'green';
  if (code === 'REPORTED') return 'amber';
  if (code === 'REJECTED') return 'red';
  return 'gray';
}

function payoutTone(code) {
  if (code === 'PAID') return 'blue';
  if (code === 'READY') return 'green';
  if (code === 'AWAITING_VERIFICATION') return 'amber';
  return 'gray';
}

function aggregateGroupStatuses(settlements = []) {
  if (!settlements.length) return { coopStatus: 'PENDING', payoutStatus: 'AWAITING_RETURN' };
  const reported = settlements.filter((s) => !s.receipt_verified && coopReturnCode(s) === 'REPORTED');
  const ready = settlements.filter((s) => s.receipt_verified && !s.investors_paid);
  const allVerified = settlements.every((s) => s.receipt_verified || s.investors_paid);
  const allPaid = settlements.every((s) => s.investors_paid);
  const anyRejected = settlements.some((s) => coopReturnCode(s) === 'REJECTED');

  const coopStatus = allVerified ? 'VERIFIED' : reported.length > 0 ? 'REPORTED' : anyRejected ? 'REJECTED' : 'PENDING';
  const payoutStatus = allPaid ? 'PAID' : ready.length > 0 ? 'READY' : reported.length > 0 ? 'AWAITING_VERIFICATION' : 'AWAITING_RETURN';
  return { coopStatus, payoutStatus };
}

function summarizeFarmers(transactions = []) {
  const map = new Map();
  transactions.forEach((tx) => {
    const key = tx.farmerId || tx.farmerName;
    if (!map.has(key)) {
      map.set(key, {
        id: key,
        name: tx.farmerName,
        code: tx.farmerCode,
        totalToSettle: 0,
        count: 0,
        allPaid: true,
      });
    }
    const f = map.get(key);
    f.totalToSettle += tx.amountToSettle;
    f.count += 1;
    if (!tx.investorsPaid && !tx.receiptVerified) f.allPaid = false;
  });
  return [...map.values()];
}

export default function SettlementManagement() {
  const { accessToken, toast } = useApp();

  const [walletOverview, setWalletOverview] = useState(null);
  const [pendingVerification, setPendingVerification] = useState([]);
  const [readyForPayout, setReadyForPayout] = useState([]);
  const [packageSettlements, setPackageSettlements] = useState([]);
  const [allSettlements, setAllSettlements] = useState([]);
  const [packageDetails, setPackageDetails] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  const [tab, setTab] = useState('investors');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [packageFilter, setPackageFilter] = useState('');
  const [selectedKeys, setSelectedKeys] = useState([]);

  const [viewingKey, setViewingKey] = useState(null);
  const [detailRecord, setDetailRecord] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState('');

  const [busyKey, setBusyKey] = useState('');
  const [rejecting, setRejecting] = useState(null);
  const [confirmPayoutRows, setConfirmPayoutRows] = useState(null);
  const [payoutResult, setPayoutResult] = useState(null);

  useEffect(() => {
    const controller = new AbortController();
    const loadAll = async () => {
      if (!accessToken) {
        setError('Sign in with an admin account to manage settlements.');
        setLoading(false);
        return;
      }
      setLoading(true);
      setError('');
      const headers = { Authorization: `Bearer ${accessToken}`, Accept: 'application/json' };
      try {
        const fetchAllPages = async (path) => {
          const collected = [];
          let page = 1;
          let totalPages = 1;
          while (page <= totalPages) {
            const response = await fetch(`${API_BASE_URL}${path}?page=${page}&page_size=100`, { headers, signal: controller.signal });
            const payload = await response.json().catch(() => ({}));
            if (!response.ok) throw new Error(apiErrorMessage(payload, `Could not load ${path} (${response.status}).`));
            const items = listFrom(payload);
            collected.push(...items);
            const total = Number(payload?.total ?? items.length) || 0;
            totalPages = Math.max(page, Math.ceil(total / 100) || 1);
            if (items.length < 100) break;
            page += 1;
          }
          return collected;
        };

        const [walletRes, pendingRes, readyRes, pkgList, stlList] = await Promise.all([
          fetch(`${API_BASE_URL}/admin/disbursements/wallet/overview`, { headers, signal: controller.signal })
            .then(async (res) => (res.ok ? (await res.json().catch(() => null)) : null))
            .catch(() => null),
          fetch(`${API_BASE_URL}/settlements/pending-verification`, { headers, signal: controller.signal })
            .then(async (res) => {
              const body = await res.json().catch(() => ({}));
              if (!res.ok) throw new Error(apiErrorMessage(body, 'Could not load settlements awaiting verification.'));
              return listFrom(body);
            }),
          fetch(`${API_BASE_URL}/settlements/ready-for-investor-payout`, { headers, signal: controller.signal })
            .then(async (res) => {
              const body = await res.json().catch(() => ({}));
              if (!res.ok) throw new Error(apiErrorMessage(body, 'Could not load settlements ready for investor payout.'));
              return listFrom(body);
            }),
          fetchAllPages('/settlements/packages').catch(() => []),
          fetchAllPages('/settlements').catch(() => []),
        ]);

        if (!controller.signal.aborted) {
          setWalletOverview(walletRes?.data || walletRes);
          setPendingVerification(pendingRes);
          setReadyForPayout(readyRes);
          setPackageSettlements(pkgList);
          setAllSettlements(stlList);
          const pkgRefs = [
            ...pkgList.map((p) => ({ id: p?.package_id, title: p?.package_name })),
            ...stlList.map((s) => ({ id: s?.package?.id || s?.package_id, title: s?.package?.title || s?.package_title || s?.package_name })),
            ...pendingRes.map((s) => ({ id: s?.package?.id || s?.package_id, title: s?.package?.title || s?.package_title || s?.package_name })),
            ...readyRes.map((s) => ({ id: s?.package?.id || s?.package_id, title: s?.package?.title || s?.package_title || s?.package_name })),
          ].filter((r) => r.id || r.title);
          fetchPackageDetailsMap(pkgRefs, accessToken, controller.signal).then((details) => {
            if (!controller.signal.aborted) setPackageDetails(details);
          });
        }
      } catch (loadError) {
        if (loadError.name !== 'AbortError') {
          setError(loadError.message || 'Could not load settlement records.');
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    };
    loadAll();
    return () => controller.abort();
  }, [accessToken, reloadKey]);

  const mergedSettlements = useMemo(() => {
    const map = new Map();
    const mergeIn = (list, extra = {}) => {
      list.forEach((item) => {
        const id = String(item?.id || item?.settlement_id || '');
        if (!id) return;
        const prev = map.get(id) || {};
        map.set(id, { ...prev, ...item, ...extra, id });
      });
    };
    mergeIn(allSettlements);
    mergeIn(pendingVerification);
    mergeIn(readyForPayout, { receipt_verified: true });
    return [...map.values()];
  }, [allSettlements, pendingVerification, readyForPayout]);

  // Group ALL individual farmer/tranche settlements by package so the main table NEVER repeats per tranche/farmer.
  const packageGroups = useMemo(() => {
    const pkgSummaryById = new Map(
      packageSettlements.filter((p) => p?.package_id).map((p) => [String(p.package_id), p]),
    );
    const groups = new Map();

    const ensureGroup = (pkgId, fallback = {}) => {
      const key = pkgId || fallback.packageTitle || fallback.id || 'unknown';
      if (!groups.has(key)) {
        const summary = pkgId ? pkgSummaryById.get(pkgId) : null;
        groups.set(key, {
          key,
          packageId: pkgId || '',
          packageTitle: cleanBackendText(summary?.package_name || fallback.packageTitle) || 'Package',
          category: summary?.package_category || fallback.category || '',
          cooperativeName: cleanBackendText(fallback.cooperativeName || '') || 'Cooperative',
          expectedReturnPct: summary?.expected_return_percentage ?? null,
          packageTotalAmount: summary?.package_total_amount ?? fallback.packageTotalAmount ?? null,
          expectedSettlementAmount: summary?.expected_settlement_amount ?? null,
          investors: Array.isArray(summary?.investors) ? summary.investors : [],
          transactions: [],
        });
      }
      const g = groups.get(key);
      if (fallback.cooperativeName && g.cooperativeName === 'Cooperative') {
        g.cooperativeName = cleanBackendText(fallback.cooperativeName);
      }
      return g;
    };

    // Seed groups from /settlements/packages first
    packageSettlements.forEach((pkg) => {
      ensureGroup(String(pkg.package_id || ''), {
        packageTitle: pkg.package_name,
        category: pkg.package_category,
        packageTotalAmount: pkg.package_total_amount,
      });
    });

    // Add every individual live settlement transaction into its package group
    mergedSettlements.forEach((stl) => {
      const pkgId = String(stl.package?.id || stl.package_id || '');
      const g = ensureGroup(pkgId, {
        id: stl.id,
        packageTitle: stl.package?.title || stl.package_title || stl.package_name,
        category: stl.category || stl.package?.category,
        cooperativeName: stl.cooperative_name || stl.cooperative?.cooperative_name,
        packageTotalAmount: stl.package?.package_total_amount,
      });
      const f = stl.farmer || {};
      g.transactions.push({
        id: stl.id,
        reference: stl.reference || stl.transaction_reference || '—',
        farmerId: String(f.id || stl.farmer_id || ''),
        farmerName: cleanBackendText(f.full_name || stl.farmer_name) || 'Farmer',
        farmerCode: f.farmer_code || stl.farmer_code || '',
        amountToSettle: num(stl.amount_to_be_settled ?? stl.total_amount ?? stl.amount ?? stl.amount_settled),
        dueDate: stl.settlement_due_date || '',
        dateSettled: stl.date_settled || '',
        status: stl.status || 'PENDING',
        coopStatus: coopReturnCode(stl),
        payoutStatus: investorPayoutCode(stl),
        receiptVerified: Boolean(stl.receipt_verified),
        investorsPaid: Boolean(stl.investors_paid),
        returnNote: cleanBackendText(stl.return_note || stl.note || ''),
        raw: stl,
      });
    });

    return [...groups.values()].map((g) => {
      const pkgDetail = g.packageId ? packageDetails[g.packageId] || null : null;
      const rawList = g.transactions.map((t) => t.raw);
      const { coopStatus, payoutStatus } = aggregateGroupStatuses(rawList);
      const totalFromTx = g.transactions.reduce((sum, tx) => sum + tx.amountToSettle, 0);
      const totalToGiveBack = totalFromTx || num(g.expectedSettlementAmount) || num(pkgDetail?.expected_settlement_amount);
      const totalInvested = g.investors.length
        ? g.investors.reduce((sum, inv) => sum + num(inv.amount_invested), 0)
        : (g.packageTotalAmount != null ? num(g.packageTotalAmount) : (pkgDetail?.fund_amount != null ? num(pkgDetail.fund_amount) : null));
      const totalInterest = g.investors.length
        ? g.investors.reduce((sum, inv) => sum + num(inv.expected_return_amount), 0)
        : (totalInvested != null && totalToGiveBack > totalInvested ? totalToGiveBack - totalInvested : null);
      const farmers = buildFarmersBreakdown({
        pkgDetail,
        transactions: g.transactions,
        totalAmount: totalToGiveBack,
        getFarmerId: (tx) => tx.farmerId,
        getFarmerName: (tx) => tx.farmerName,
        getFarmerCode: (tx) => tx.farmerCode,
        getTxAmount: (tx) => tx.amountToSettle,
      });
      const fallbackFarmers = farmers.length ? farmers : summarizeFarmers(g.transactions).map((f) => ({
        ...f,
        location: '',
        allocatedAmount: 0,
        amountMeant: f.totalToSettle,
      }));
      const dueDate = g.transactions.map((t) => t.dueDate).filter(Boolean).sort().pop() || pkgDetail?.expected_payback_date || '';
      const reportedIds = g.transactions.filter((t) => t.coopStatus === 'REPORTED').map((t) => t.id);
      const readyIds = g.transactions.filter((t) => t.payoutStatus === 'READY').map((t) => t.id);
      const primarySettlementId = reportedIds[0] || readyIds[0] || g.transactions[0]?.id || null;

      return {
        ...g,
        pkgDetail,
        cooperativeName: g.cooperativeName === 'Cooperative' && pkgDetail?.cooperative_name
          ? cleanBackendText(pkgDetail.cooperative_name)
          : g.cooperativeName,
        totalInvested,
        totalInterest,
        totalToGiveBack,
        farmers: fallbackFarmers,
        dueDate,
        coopStatus,
        payoutStatus,
        reportedIds,
        readyIds,
        primarySettlementId,
      };
    });
  }, [packageSettlements, mergedSettlements, packageDetails]);

  // Main Investor Settlements rows:
  // One row per investor per package (if /settlements/packages provides investors) OR one total row per package.
  // NEVER one row per individual tranche/farmer transaction.
  const investorRows = useMemo(() => {
    const rows = [];
    packageGroups.forEach((group) => {
      if (group.investors.length > 0) {
        group.investors.forEach((inv, idx) => {
          const principal = num(inv.amount_invested);
          const interest = num(inv.expected_return_amount);
          const totalReturn = num(inv.expected_settlement_amount) || (principal + interest);
          rows.push({
            key: `${group.key}::inv:${inv.investor_id || idx}`,
            groupKey: group.key,
            packageId: group.packageId,
            packageTitle: group.packageTitle,
            category: group.category,
            cooperativeName: group.cooperativeName,
            investorName: cleanBackendText(inv.investor_name) || 'Investor',
            investorSub: `${group.farmers.length} ${group.farmers.length === 1 ? 'farmer' : 'farmers'} · ${group.transactions.length} ${group.transactions.length === 1 ? 'transaction' : 'transactions'}`,
            principalAmount: principal,
            interestAmount: interest,
            amountToGiveBack: totalReturn,
            dueDate: group.dueDate,
            coopStatus: group.coopStatus,
            payoutStatus: group.payoutStatus,
            reportedIds: group.reportedIds,
            readyIds: group.readyIds,
            primarySettlementId: group.primarySettlementId,
            farmers: group.farmers,
            transactions: group.transactions,
            investors: group.investors,
          });
        });
      } else {
        rows.push({
          key: `pkg:${group.key}`,
          groupKey: group.key,
          packageId: group.packageId,
          packageTitle: group.packageTitle,
          category: group.category,
          cooperativeName: group.cooperativeName,
          investorName: group.packageTitle,
          investorSub: `${group.farmers.length} ${group.farmers.length === 1 ? 'farmer' : 'farmers'} · ${group.transactions.length} ${group.transactions.length === 1 ? 'transaction' : 'transactions'}`,
          principalAmount: group.totalInvested,
          interestAmount: group.totalInterest,
          amountToGiveBack: group.totalToGiveBack,
          dueDate: group.dueDate,
          coopStatus: group.coopStatus,
          payoutStatus: group.payoutStatus,
          reportedIds: group.reportedIds,
          readyIds: group.readyIds,
          primarySettlementId: group.primarySettlementId,
          farmers: group.farmers,
          transactions: group.transactions,
          investors: group.investors,
        });
      }
    });
    return rows;
  }, [packageGroups]);

  const counts = useMemo(() => {
    const reportedGroups = packageGroups.filter((g) => g.reportedIds.length > 0);
    const readyGroups = packageGroups.filter((g) => g.payoutStatus === 'READY');
    const paidGroups = packageGroups.filter((g) => g.payoutStatus === 'PAID');
    return {
      reportedCount: reportedGroups.length,
      reportedAmount: pendingVerification.reduce((sum, item) => sum + num(item.amount_to_be_settled ?? item.total_amount ?? item.amount), 0),
      readyCount: readyGroups.length,
      readyAmount: readyForPayout.reduce((sum, item) => sum + num(item.amount_to_be_settled ?? item.total_amount ?? item.amount), 0),
      paidCount: paidGroups.length,
      paidAmount: paidGroups.reduce((sum, g) => sum + g.totalToGiveBack, 0),
    };
  }, [packageGroups, pendingVerification, readyForPayout]);

  const packageOptions = useMemo(
    () => [...new Set(packageGroups.map((g) => g.packageTitle))].sort(),
    [packageGroups],
  );

  const filteredInvestors = useMemo(() => {
    const term = search.trim().toLowerCase();
    return investorRows.filter((row) => {
      if (packageFilter && row.packageTitle !== packageFilter) return false;
      if (statusFilter && row.payoutStatus !== statusFilter) return false;
      if (!term) return true;
      return [row.investorName, row.packageTitle, row.cooperativeName, row.category]
        .join(' ')
        .toLowerCase()
        .includes(term);
    });
  }, [investorRows, search, statusFilter, packageFilter]);

  const filteredCoopReturns = useMemo(() => {
    const order = { REPORTED: 0, PENDING: 1, REJECTED: 2, VERIFIED: 3 };
    const term = search.trim().toLowerCase();
    return packageGroups
      .filter((g) => {
        if (packageFilter && g.packageTitle !== packageFilter) return false;
        if (!term) return true;
        return [g.cooperativeName, g.packageTitle, g.category].join(' ').toLowerCase().includes(term);
      })
      .sort((a, b) => (order[a.coopStatus] ?? 9) - (order[b.coopStatus] ?? 9));
  }, [packageGroups, search, packageFilter]);

  const viewing = useMemo(
    () => investorRows.find((r) => r.key === viewingKey) || packageGroups.find((g) => g.key === viewingKey) || null,
    [investorRows, packageGroups, viewingKey],
  );

  const eligibleVisible = useMemo(
    () => filteredInvestors.filter((row) => row.payoutStatus === 'READY'),
    [filteredInvestors],
  );

  const selectedReadyRows = useMemo(
    () => investorRows.filter((row) => selectedKeys.includes(row.key) && row.payoutStatus === 'READY'),
    [investorRows, selectedKeys],
  );

  const allEligibleSelected = eligibleVisible.length > 0 && eligibleVisible.every((row) => selectedKeys.includes(row.key));

  const toggleRow = (key) => {
    setSelectedKeys((current) => (current.includes(key) ? current.filter((item) => item !== key) : [...current, key]));
  };

  const toggleAllEligible = () => {
    if (allEligibleSelected) {
      const visibleSet = new Set(eligibleVisible.map((row) => row.key));
      setSelectedKeys((current) => current.filter((key) => !visibleSet.has(key)));
    } else {
      setSelectedKeys([...new Set([...selectedKeys, ...eligibleVisible.map((row) => row.key)])]);
    }
  };

  const openDetail = async (row) => {
    setViewingKey(row.key);
    setDetailRecord(null);
    setDetailError('');
    if (!accessToken || !row.primarySettlementId) return;
    setDetailLoading(true);
    try {
      const response = await fetch(`${API_BASE_URL}/settlements/${encodeURIComponent(row.primarySettlementId)}`, {
        headers: { Authorization: `Bearer ${accessToken}`, Accept: 'application/json' },
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok) throw new Error(apiErrorMessage(payload, `Could not load settlement details (${response.status}).`));
      setDetailRecord(payload);
    } catch (loadError) {
      setDetailError(loadError.message || 'Could not load complete settlement details.');
    } finally {
      setDetailLoading(false);
    }
  };

  const verifyReceiptIds = async (settlementIds, received, note = '') => {
    if (!accessToken || !settlementIds.length || busyKey) return;
    setBusyKey(`verify:${settlementIds[0]}`);
    setError('');
    try {
      for (const id of settlementIds) {
        const response = await fetch(`${API_BASE_URL}/settlements/${encodeURIComponent(id)}/confirm-receipt`, {
          method: 'PATCH',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            Accept: 'application/json',
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ received, note: note.trim() || null, pay_investors_now: false }),
        });
        const body = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(apiErrorMessage(body, `Could not ${received ? 'verify' : 'reject'} settlement receipt.`));
      }
      toast(received ? 'Cooperative return verified. Admin balance updated.' : 'Cooperative return rejected.');
      setRejecting(null);
      setViewingKey(null);
      setReloadKey((k) => k + 1);
    } catch (verifyError) {
      const message = verifyError.message || 'Could not update settlement receipt status.';
      setError(message);
      toast(message, 'error');
    } finally {
      setBusyKey('');
    }
  };

  // Pays out the FULL package investment + interest in one action (not tranche-by-tranche)
  const executeInvestorPayouts = async (rowsToPay) => {
    if (!accessToken || !rowsToPay?.length || busyKey) return;
    setBusyKey('payout');
    setError('');
    try {
      const results = [];
      const paidPackages = new Set();
      const paidSettlements = new Set();

      for (const row of rowsToPay) {
        if (row.packageId && !paidPackages.has(row.packageId)) {
          paidPackages.add(row.packageId);
          const response = await fetch(`${API_BASE_URL}/settlements/packages/${encodeURIComponent(row.packageId)}/pay-investors`, {
            method: 'POST',
            headers: { Authorization: `Bearer ${accessToken}`, Accept: 'application/json' },
          });
          const body = await response.json().catch(() => ({}));
          if (!response.ok) throw new Error(apiErrorMessage(body, 'Could not pay investors for this package.'));
          results.push(body.data || body);
        } else if (!row.packageId) {
          for (const id of (row.readyIds || [])) {
            if (paidSettlements.has(id)) continue;
            paidSettlements.add(id);
            const response = await fetch(`${API_BASE_URL}/settlements/${encodeURIComponent(id)}/pay-investors`, {
              method: 'POST',
              headers: { Authorization: `Bearer ${accessToken}`, Accept: 'application/json' },
            });
            const body = await response.json().catch(() => ({}));
            if (!response.ok) throw new Error(apiErrorMessage(body, 'Could not pay investors for this settlement.'));
            results.push(body.data || body);
          }
        }
      }

      setPayoutResult(results[results.length - 1] || { message: 'Investor wallets credited successfully.' });
      setConfirmPayoutRows(null);
      setViewingKey(null);
      setSelectedKeys([]);
      setReloadKey((k) => k + 1);
      toast('Full investment and interest settled to investor wallet.');
    } catch (payoutError) {
      const message = payoutError.message || 'Could not settle funds to investor wallets.';
      setError(message);
      toast(message, 'error');
    } finally {
      setBusyKey('');
    }
  };

  const resetFilters = () => {
    setSearch('');
    setStatusFilter('');
    setPackageFilter('');
  };

  const investorColumns = [
    {
      key: 'select',
      header: (
        <input
          type="checkbox"
          aria-label="Select all ready investments"
          checked={allEligibleSelected}
          disabled={eligibleVisible.length === 0}
          onChange={toggleAllEligible}
        />
      ),
      render: (row) => (
        <input
          type="checkbox"
          aria-label={`Select ${row.investorName}`}
          checked={selectedKeys.includes(row.key)}
          disabled={row.payoutStatus !== 'READY'}
          onClick={(event) => event.stopPropagation()}
          onChange={() => toggleRow(row.key)}
        />
      ),
    },
    {
      key: 'investorName',
      header: 'Investor / Package',
      sortable: true,
      render: (row) => (
        <div className="cell-person">
          <Avatar name={row.investorName} />
          <div>
            <div className="strong">{row.investorName}</div>
            <div className="cell-sub">{row.investorSub}</div>
          </div>
        </div>
      ),
    },
    {
      key: 'packageTitle',
      header: 'Package & cooperative',
      sortable: true,
      render: (row) => (
        <div>
          <div className="strong">{row.packageTitle}</div>
          <div className="cell-sub">{row.cooperativeName}</div>
        </div>
      ),
    },
    {
      key: 'principalAmount',
      header: 'Amount invested',
      sortable: true,
      align: 'right',
      render: (row) => (row.principalAmount != null ? formatNaira(row.principalAmount) : '—'),
    },
    {
      key: 'amountToGiveBack',
      header: 'Total settlement',
      sortable: true,
      align: 'right',
      render: (row) => (
        <div>
          <strong>{formatNaira(row.amountToGiveBack)}</strong>
          {row.interestAmount != null && row.interestAmount > 0 && (
            <div className="cell-sub">+{formatNaira(row.interestAmount)} interest</div>
          )}
        </div>
      ),
    },
    {
      key: 'dueDate',
      header: 'Expected payback',
      sortable: true,
      render: (row) => (row.dueDate ? formatDate(row.dueDate) : '—'),
    },
    {
      key: 'coopStatus',
      header: 'Coop returned',
      render: (row) => <StatusPill tone={coopTone(row.coopStatus)}>{COOP_LABELS[row.coopStatus]}</StatusPill>,
    },
    {
      key: 'payoutStatus',
      header: 'Investor payout',
      render: (row) => <StatusPill tone={payoutTone(row.payoutStatus)}>{PAYOUT_LABELS[row.payoutStatus]}</StatusPill>,
    },
    {
      key: 'action',
      header: 'Action',
      align: 'right',
      render: (row) => (
        <div className="row-wrap" style={{ justifyContent: 'flex-end', gap: 6 }}>
          {row.reportedIds.length > 0 && (
            <Button
              size="sm"
              loading={busyKey === `verify:${row.reportedIds[0]}`}
              disabled={Boolean(busyKey)}
              onClick={(event) => { event.stopPropagation(); verifyReceiptIds(row.reportedIds, true); }}
            >
              <Check size={14} />Verify
            </Button>
          )}
          {row.payoutStatus === 'READY' && (
            <Button
              size="sm"
              disabled={Boolean(busyKey)}
              onClick={(event) => { event.stopPropagation(); setConfirmPayoutRows([row]); }}
            >
              <Wallet size={14} />Settle
            </Button>
          )}
          <Button
            size="sm"
            variant="outline"
            onClick={(event) => { event.stopPropagation(); openDetail(row); }}
          >
            <Eye size={14} />View
          </Button>
        </div>
      ),
    },
  ];

  const coopReturnColumns = [
    {
      key: 'packageTitle',
      header: 'Package & cooperative',
      render: (group) => (
        <div>
          <div className="strong">{group.packageTitle}</div>
          <div className="cell-sub">{group.cooperativeName}{group.category ? ` · ${formatCategory(group.category)}` : ''}</div>
        </div>
      ),
    },
    {
      key: 'farmers',
      header: 'Farmers & transactions',
      render: (group) => (
        <div>
          <div className="strong">{group.farmers.length} {group.farmers.length === 1 ? 'farmer' : 'farmers'}</div>
          <div className="cell-sub">{group.transactions.length} individual {group.transactions.length === 1 ? 'transaction' : 'transactions'}</div>
        </div>
      ),
    },
    {
      key: 'totalToGiveBack',
      header: 'Total net settlement',
      align: 'right',
      render: (group) => <strong>{formatNaira(group.totalToGiveBack)}</strong>,
    },
    {
      key: 'coopStatus',
      header: 'Receipt status',
      render: (group) => <StatusPill tone={coopTone(group.coopStatus)}>{COOP_LABELS[group.coopStatus]}</StatusPill>,
    },
    {
      key: 'payoutStatus',
      header: 'Investor payout',
      render: (group) => <StatusPill tone={payoutTone(group.payoutStatus)}>{PAYOUT_LABELS[group.payoutStatus]}</StatusPill>,
    },
    {
      key: 'action',
      header: 'Action',
      align: 'right',
      render: (group) => (
        <div className="row-wrap" style={{ justifyContent: 'flex-end', gap: 6 }}>
          {group.reportedIds.length > 0 && (
            <>
              <Button
                size="sm"
                loading={busyKey === `verify:${group.reportedIds[0]}`}
                disabled={Boolean(busyKey)}
                onClick={(event) => { event.stopPropagation(); verifyReceiptIds(group.reportedIds, true); }}
              >
                <Check size={14} />Verify return
              </Button>
              <Button
                size="sm"
                variant="danger-outline"
                disabled={Boolean(busyKey)}
                onClick={(event) => {
                  event.stopPropagation();
                  setRejecting({ ids: group.reportedIds, packageTitle: group.packageTitle, amount: group.totalToGiveBack });
                }}
              >
                <X size={14} />Reject
              </Button>
            </>
          )}
          <Button
            size="sm"
            variant="outline"
            onClick={(event) => { event.stopPropagation(); openDetail(group); }}
          >
            <Eye size={14} />View
          </Button>
        </div>
      ),
    },
  ];

  const payoutResultList = payoutResult
    && (payoutResult.investors || payoutResult.payouts || payoutResult.results || payoutResult.items || []);
  const payoutInvestors = Array.isArray(payoutResultList) ? payoutResultList : [];
  const confirmTotal = (confirmPayoutRows || []).reduce((sum, row) => sum + (row.amountToGiveBack ?? row.totalToGiveBack ?? 0), 0);

  if (loading) return <PageSkeleton />;

  return (
    <div className="page adma-page">
      <PageHeader
        title="Settlements"
        subtitle="View total package settlements, verify cooperative returns, and settle full investments with interest to investor wallets."
      />

      {error && (
        <Banner tone="danger" title="Settlement action unavailable">
          {error}{' '}
          <Button size="sm" variant="outline" onClick={() => setReloadKey((k) => k + 1)}>Try again</Button>
        </Banner>
      )}

      {payoutResult && (
        <Card>
          <CardHeader
            title="Investor wallet payout completed"
            subtitle={payoutResult.message || 'Verified settlement funds have been credited to investor wallets.'}
            action={<Button size="sm" variant="outline" onClick={() => setPayoutResult(null)}>Dismiss</Button>}
          />
          {payoutInvestors.length > 0 && (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Investor</th>
                    <th style={{ textAlign: 'right' }}>Principal</th>
                    <th style={{ textAlign: 'right' }}>Interest</th>
                    <th style={{ textAlign: 'right' }}>Credited</th>
                    <th style={{ textAlign: 'right' }}>New wallet balance</th>
                  </tr>
                </thead>
                <tbody>
                  {payoutInvestors.map((inv, index) => (
                    <tr key={inv.investor_id || inv.id || index}>
                      <td className="strong">{inv.investor_name || inv.name || inv.email || 'Investor'}</td>
                      <td style={{ textAlign: 'right' }}>{formatNaira(inv.principal_amount)}</td>
                      <td style={{ textAlign: 'right' }}>{formatNaira(inv.interest_amount)}</td>
                      <td style={{ textAlign: 'right' }}><strong>{formatNaira(inv.total_credited ?? inv.amount)}</strong></td>
                      <td style={{ textAlign: 'right' }}>{formatNaira(inv.new_available_balance ?? inv.available_balance)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      <KpiStrip
        cells={[
          { icon: <Wallet size={18} />, label: 'Admin wallet balance', value: walletOverview ? formatNaira(num(walletOverview.available_balance)) : '—', sub: 'Live disbursement wallet balance' },
          { icon: <Clock3 size={18} />, label: 'Coop returns to verify', value: counts.reportedCount, sub: `${formatNaira(counts.reportedAmount)} awaiting verification` },
          { icon: <CircleDollarSign size={18} />, label: 'Ready to pay investors', value: counts.readyCount, sub: `${formatNaira(counts.readyAmount)} verified & ready` },
          { icon: <BadgeCheck size={18} />, label: 'Paid to investor wallets', value: counts.paidCount, sub: `${formatNaira(counts.paidAmount)} settled to investors` },
        ]}
      />

      <Tabs
        value={tab}
        onChange={setTab}
        label="Settlement views"
        items={[
          { id: 'investors', label: 'Investor settlements', count: investorRows.length },
          { id: 'returns', label: 'Cooperative returns', count: counts.reportedCount },
        ]}
      />

      {tab === 'investors' && (
        <Card>
          <CardHeader
            title="Investor settlements"
            subtitle="Total settlement per investment. Select to return the full investment with interest to investor wallets, or click View to see individual farmer and tranche transactions."
            action={(
              <Button
                disabled={selectedReadyRows.length === 0 || Boolean(busyKey)}
                onClick={() => setConfirmPayoutRows(selectedReadyRows)}
              >
                <Banknote size={16} />
                Settle selected to investors{selectedReadyRows.length ? ` (${selectedReadyRows.length})` : ''}
              </Button>
            )}
          />
          <div className="table-toolbar">
            <div className="row-wrap grow">
              <SearchInput
                value={search}
                onChange={setSearch}
                placeholder="Search investor, package or cooperative"
              />
            </div>
            <div className="table-toolbar__filters">
              <FilterSelect
                label="Filter by package"
                value={packageFilter}
                onChange={setPackageFilter}
                allLabel="All packages"
                options={packageOptions}
              />
              <FilterSelect
                label="Filter by payout status"
                value={statusFilter}
                onChange={setStatusFilter}
                allLabel="All payout statuses"
                options={[
                  { value: 'READY', label: 'Ready to pay' },
                  { value: 'AWAITING_VERIFICATION', label: 'Awaiting coop verification' },
                  { value: 'AWAITING_RETURN', label: 'Awaiting coop return' },
                  { value: 'PAID', label: 'Paid to wallet' },
                ]}
              />
              {(search || statusFilter || packageFilter) && (
                <Button variant="outline" size="sm" onClick={resetFilters}>Clear</Button>
              )}
            </div>
          </div>

          <DataTable
            columns={investorColumns}
            rows={filteredInvestors}
            rowKey="key"
            bare
            pageSize={10}
            totalLabel="investments"
            emptyTitle="No settlement investments yet"
            emptyText={search || statusFilter || packageFilter ? 'Try clearing your search or filters.' : 'Funded investments eligible for settlement will appear here.'}
            onRowClick={openDetail}
          />
        </Card>
      )}

      {tab === 'returns' && (
        <Card>
          <CardHeader
            title="Cooperative returns"
            subtitle="Total returned funds per package (net of cooperative share). Click View to see individual farmer and tranche transactions."
          />
          <div className="table-toolbar">
            <div className="row-wrap grow">
              <SearchInput
                value={search}
                onChange={setSearch}
                placeholder="Search cooperative or package"
              />
            </div>
            <div className="table-toolbar__filters">
              <FilterSelect
                label="Filter by package"
                value={packageFilter}
                onChange={setPackageFilter}
                allLabel="All packages"
                options={packageOptions}
              />
              {(search || packageFilter) && (
                <Button variant="outline" size="sm" onClick={resetFilters}>Clear</Button>
              )}
            </div>
          </div>
          <DataTable
            columns={coopReturnColumns}
            rows={filteredCoopReturns}
            rowKey="key"
            bare
            pageSize={10}
            totalLabel="packages"
            emptyTitle="No cooperative returns yet"
            emptyText="Settlement returns reported by cooperatives will appear here for verification."
            onRowClick={openDetail}
          />
        </Card>
      )}

      <Modal
        open={Boolean(viewing)}
        wide
        onClose={() => !busyKey && setViewingKey(null)}
        title={viewing ? `${viewing.packageTitle} · settlement details` : 'Settlement details'}
        footer={viewing ? (
          viewing.reportedIds?.length > 0 ? (
            <>
              <Button variant="outline" disabled={Boolean(busyKey)} onClick={() => setViewingKey(null)}>Close</Button>
              <Button
                variant="danger-outline"
                disabled={Boolean(busyKey)}
                onClick={() => setRejecting({
                  ids: viewing.reportedIds,
                  packageTitle: viewing.packageTitle,
                  amount: viewing.amountToGiveBack ?? viewing.totalToGiveBack,
                })}
              >
                <X size={14} />Reject return
              </Button>
              <Button
                loading={Boolean(busyKey)}
                onClick={() => verifyReceiptIds(viewing.reportedIds, true)}
              >
                <Check size={14} />Verify cooperative return
              </Button>
            </>
          ) : viewing.payoutStatus === 'READY' ? (
            <>
              <Button variant="outline" disabled={Boolean(busyKey)} onClick={() => setViewingKey(null)}>Close</Button>
              <Button onClick={() => setConfirmPayoutRows([viewing])}>
                <Wallet size={14} />Pay out investment + interest ({formatNaira(viewing.amountToGiveBack ?? viewing.totalToGiveBack)})
              </Button>
            </>
          ) : (
            <Button variant="outline" onClick={() => setViewingKey(null)}>Close</Button>
          )
        ) : null}
      >
        {viewing && (
          <div className="stack">
            {detailError && <Banner tone="warn" title="Could not load latest details">{detailError}</Banner>}
            {detailLoading && <p className="small muted">Loading latest settlement details...</p>}

            <section className="stack-sm">
              <h3 className="adma-minor">Total settlement summary</h3>
              <InfoList
                compact
                items={[
                  ['Package', `${viewing.packageTitle}${viewing.category ? ` (${formatCategory(viewing.category)})` : ''}`],
                  ['Cooperative', viewing.cooperativeName],
                  ...(viewing.investorName && viewing.investorName !== viewing.packageTitle ? [['Investor', viewing.investorName]] : []),
                  ...((viewing.principalAmount ?? viewing.totalInvested) != null ? [['Amount invested (principal)', formatNaira(viewing.principalAmount ?? viewing.totalInvested)]] : []),
                  ...((viewing.interestAmount ?? viewing.totalInterest) != null ? [['Interest', formatNaira(viewing.interestAmount ?? viewing.totalInterest)]] : []),
                  ['Total settlement amount', <strong key="amt">{formatNaira(viewing.amountToGiveBack ?? viewing.totalToGiveBack)}</strong>],
                  ['Expected payback date', viewing.dueDate ? formatDate(viewing.dueDate) : 'Not set'],
                  ['Farmers funded', `${viewing.farmers.length} ${viewing.farmers.length === 1 ? 'farmer' : 'farmers'}`],
                  ['Individual transactions', `${viewing.transactions.length} ${viewing.transactions.length === 1 ? 'transaction' : 'transactions'}`],
                  ['Cooperative returned', <StatusPill key="coop-st" tone={coopTone(viewing.coopStatus)}>{COOP_LABELS[viewing.coopStatus]}</StatusPill>],
                  ['Investor payout', <StatusPill key="inv-st" tone={payoutTone(viewing.payoutStatus)}>{PAYOUT_LABELS[viewing.payoutStatus]}</StatusPill>],
                  ...(detailRecord?.return_note ? [['Cooperative transfer note', cleanBackendText(detailRecord.return_note)]] : []),
                  ...(detailRecord?.investors_paid_at ? [['Paid to investor wallet on', formatDateTime(detailRecord.investors_paid_at)]] : []),
                ]}
              />
            </section>

            {viewing.farmers?.length > 0 && (
              <section className="stack-sm">
                <h3 className="adma-minor">Farmers under this package ({viewing.farmers.length})</h3>
                <div className="table-wrap" style={{ border: '1px solid var(--grey-200)', borderRadius: 10, background: 'var(--white)' }}>
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Farmer</th>
                        <th style={{ textAlign: 'right' }}>Allocated</th>
                        <th style={{ textAlign: 'right' }}>Amount to settle</th>
                      </tr>
                    </thead>
                    <tbody>
                      {viewing.farmers.map((farmer) => (
                        <tr key={farmer.id}>
                          <td>
                            <div className="strong">{farmer.name}</div>
                            {(farmer.code || farmer.location) && (
                              <div className="cell-sub">{[farmer.code, farmer.location].filter(Boolean).join(' · ')}</div>
                            )}
                          </td>
                          <td style={{ textAlign: 'right' }}>{farmer.allocatedAmount > 0 ? formatNaira(farmer.allocatedAmount) : '—'}</td>
                          <td style={{ textAlign: 'right' }}><strong>{formatNaira(farmer.amountMeant ?? farmer.totalToSettle)}</strong></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )}

            {viewing.transactions?.length > 0 && (
              <section className="stack-sm">
                <h3 className="adma-minor">Individual settlement transactions ({viewing.transactions.length})</h3>
                <div className="table-wrap" style={{ border: '1px solid var(--grey-200)', borderRadius: 10, background: 'var(--white)' }}>
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Reference</th>
                        <th>Farmer</th>
                        <th>Due date</th>
                        <th style={{ textAlign: 'right' }}>Amount</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {viewing.transactions.map((tx) => (
                        <tr key={tx.id}>
                          <td>{tx.reference}</td>
                          <td>
                            <div className="strong">{tx.farmerName}</div>
                            {tx.farmerCode && <div className="cell-sub">{tx.farmerCode}</div>}
                          </td>
                          <td>{tx.dueDate ? formatDate(tx.dueDate) : '—'}</td>
                          <td style={{ textAlign: 'right' }}><strong>{formatNaira(tx.amountToSettle)}</strong></td>
                          <td><StatusPill tone={payoutTone(tx.payoutStatus)}>{PAYOUT_LABELS[tx.payoutStatus]}</StatusPill></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )}
          </div>
        )}
      </Modal>

      <Modal
        open={Boolean(confirmPayoutRows && confirmPayoutRows.length > 0)}
        wide
        onClose={() => !busyKey && setConfirmPayoutRows(null)}
        title="Confirm payout to investor wallets"
        footer={(
          <>
            <Button variant="outline" disabled={Boolean(busyKey)} onClick={() => setConfirmPayoutRows(null)}>Cancel</Button>
            <Button loading={busyKey === 'payout'} onClick={() => executeInvestorPayouts(confirmPayoutRows)}>
              <Wallet size={15} />Confirm &amp; settle ({formatNaira(confirmTotal)})
            </Button>
          </>
        )}
      >
        {confirmPayoutRows && (
          <div className="stack">
            <p className="small muted">
              Confirming settles the entire verified investment (principal plus net investor interest across all tranches) into the investor wallets in one payout.
            </p>
            <div className="table-wrap" style={{ border: '1px solid var(--grey-200)', borderRadius: 10, background: 'var(--white)' }}>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Investor / Package</th>
                    <th>Package</th>
                    <th style={{ textAlign: 'right' }}>Principal</th>
                    <th style={{ textAlign: 'right' }}>Interest</th>
                    <th style={{ textAlign: 'right' }}>Total to wallet</th>
                  </tr>
                </thead>
                <tbody>
                  {confirmPayoutRows.map((item) => (
                    <tr key={item.key}>
                      <td className="strong">{item.investorName || item.packageTitle}</td>
                      <td>{item.packageTitle}</td>
                      <td style={{ textAlign: 'right' }}>{(item.principalAmount ?? item.totalInvested) != null ? formatNaira(item.principalAmount ?? item.totalInvested) : '—'}</td>
                      <td style={{ textAlign: 'right' }}>{(item.interestAmount ?? item.totalInterest) != null ? formatNaira(item.interestAmount ?? item.totalInterest) : '—'}</td>
                      <td style={{ textAlign: 'right' }}><strong>{formatNaira(item.amountToGiveBack ?? item.totalToGiveBack)}</strong></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </Modal>

      <ReasonDialog
        open={Boolean(rejecting)}
        onClose={() => !busyKey && setRejecting(null)}
        onConfirm={(note) => verifyReceiptIds(rejecting.ids, false, note)}
        title={rejecting ? `Reject return for ${rejecting.packageTitle}?` : 'Reject return?'}
        message="The cooperative will be notified that the settlement return could not be verified."
        summary={rejecting ? [
          ['Package', rejecting.packageTitle],
          ['Transactions', String(rejecting.ids.length)],
          ['Total amount', formatNaira(rejecting.amount)],
        ] : null}
        label="Reason for rejection"
        placeholder="Explain why this return report could not be verified."
        minLength={3}
        confirmLabel="Reject return"
      />
    </div>
  );
}
