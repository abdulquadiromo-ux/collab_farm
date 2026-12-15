import { useEffect, useMemo, useState } from 'react';
import { API_BASE_URL, apiErrorMessage } from '../../utils/api.js';
import { formatDateShort, formatNaira, formatNumber } from '../../utils/format.js';

const num = (v, fallback = 0) => (Number.isFinite(Number(v)) ? Number(v) : fallback);

const CATEGORY_LABELS = {
  CROP_FARMING: 'Crop Farming',
  FISHERY: 'Fishery',
  MIXED_FARMING: 'Mixed Farming',
  LIVESTOCK: 'Livestock',
  POULTRY: 'Poultry',
  CUSTOM: 'Custom',
};

function cleanStatus(raw = '') {
  const s = String(raw || '').trim();
  if (!s) return 'Pending';
  return s
    .replace(/[_-]+/g, ' ')
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function cleanCategory(raw = '') {
  const key = String(raw || '').trim().toUpperCase().replace(/[\s-]+/g, '_');
  return CATEGORY_LABELS[key] || cleanStatus(raw || 'Custom');
}

function initialsOf(name = '') {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return 'CF';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function isoDatePart(value) {
  if (!value) return '';
  const str = String(value).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(str)) return str.slice(0, 10);
  const d = new Date(str);
  if (Number.isNaN(d.getTime())) return '';
  return d.toISOString().slice(0, 10);
}

function inDateWindow(value, from, to) {
  const day = isoDatePart(value);
  if (!day) return true;
  if (from && day < from) return false;
  if (to && day > to) return false;
  return true;
}

function listFrom(payload, extraKey) {
  if (!payload) return [];
  const body = payload.data || payload;
  if (Array.isArray(body)) return body;
  if (extraKey && Array.isArray(body[extraKey])) return body[extraKey];
  if (Array.isArray(body.items)) return body.items;
  return [];
}

async function safeJsonFetch(path, accessToken, signal) {
  const res = await fetch(`${API_BASE_URL}${path}`, {
    headers: { Authorization: `Bearer ${accessToken}`, Accept: 'application/json' },
    signal,
  });
  const payload = await res.json().catch(() => null);
  if (!res.ok) {
    const err = new Error(apiErrorMessage(payload, `Request failed (${res.status})`));
    err.status = res.status;
    throw err;
  }
  return payload;
}

function buildTimeSeries(primaryEvents, secondaryEvents, from, to) {
  const todayStr = new Date().toISOString().slice(0, 10);
  const endStr = to || todayStr;
  let startStr = from;

  if (!startStr) {
    const allDates = [...primaryEvents, ...secondaryEvents]
      .map((e) => isoDatePart(e.date))
      .filter(Boolean)
      .sort();
    if (allDates.length) {
      startStr = allDates[0];
    } else {
      const d = new Date(`${endStr}T00:00:00`);
      d.setDate(d.getDate() - 29);
      startStr = d.toISOString().slice(0, 10);
    }
  }

  const startDate = new Date(`${startStr}T00:00:00`);
  const endDate = new Date(`${endStr}T00:00:00`);
  const diffDays = Math.max(1, Math.round((endDate - startDate) / 86400000));
  const useMonthly = diffDays > 95;

  const bucketKey = (dayStr) => (useMonthly ? dayStr.slice(0, 7) : dayStr);
  const bucketLabel = (key) => {
    if (useMonthly) {
      const [y, m] = key.split('-');
      const d = new Date(Number(y), Number(m) - 1, 1);
      return d.toLocaleDateString('en-GB', { month: 'short', year: 'numeric' });
    }
    return formatDateShort(key);
  };

  const buckets = new Map();
  if (useMonthly) {
    const cursor = new Date(startDate.getFullYear(), startDate.getMonth(), 1);
    const limit = new Date(endDate.getFullYear(), endDate.getMonth(), 1);
    while (cursor <= limit && buckets.size < 24) {
      const key = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, '0')}`;
      buckets.set(key, { key, label: bucketLabel(key), primary: 0, secondary: 0 });
      cursor.setMonth(cursor.getMonth() + 1);
    }
  } else {
    const step = diffDays > 45 ? Math.ceil(diffDays / 15) : 1;
    const cursor = new Date(startDate);
    while (cursor <= endDate && buckets.size < 46) {
      const key = cursor.toISOString().slice(0, 10);
      buckets.set(key, { key, label: bucketLabel(key), primary: 0, secondary: 0 });
      cursor.setDate(cursor.getDate() + step);
    }
    const endKey = endDate.toISOString().slice(0, 10);
    if (!buckets.has(endKey)) {
      buckets.set(endKey, { key: endKey, label: bucketLabel(endKey), primary: 0, secondary: 0 });
    }
  }

  const sortedKeys = [...buckets.keys()].sort();
  const findNearestBucket = (dayStr) => {
    const direct = bucketKey(dayStr);
    if (buckets.has(direct)) return buckets.get(direct);
    let chosen = sortedKeys[0];
    for (const k of sortedKeys) {
      if (k <= direct) chosen = k;
    }
    return buckets.get(chosen);
  };

  primaryEvents.forEach((ev) => {
    const day = isoDatePart(ev.date);
    if (!day || !inDateWindow(day, startStr, endStr)) return;
    const b = findNearestBucket(day);
    if (b) b.primary += num(ev.amount);
  });

  secondaryEvents.forEach((ev) => {
    const day = isoDatePart(ev.date);
    if (!day || !inDateWindow(day, startStr, endStr)) return;
    const b = findNearestBucket(day);
    if (b) b.secondary += num(ev.amount);
  });

  const points = sortedKeys.map((k) => buckets.get(k));
  if (points.length === 1) {
    return [
      { key: `${points[0].key}-start`, label: points[0].label, primary: 0, secondary: 0 },
      points[0],
    ];
  }
  return points;
}

function statusToneOf(status = '') {
  const s = String(status || '').toLowerCase();
  if (/(approved|verified|paid|completed|repaid|disbursed|active|open|confirmed|success)/.test(s)) return 'green';
  if (/(rejected|failed|overdue|declined|cancelled)/.test(s)) return 'red';
  if (/(pending|review|awaiting|submitted|changes)/.test(s)) return 'amber';
  return 'gray';
}

export function useRoleReportsData({ role, accessToken, from, to, statusFilter, reloadKey }) {
  const [rawBundle, setRawBundle] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!accessToken) {
      setError('Your session has expired. Sign in again to load reports.');
      setLoading(false);
      setRefreshing(false);
      return undefined;
    }

    const controller = new AbortController();
    const signal = controller.signal;
    if (rawBundle) setRefreshing(true);
    else setLoading(true);
    setError('');

    const dateQuery = new URLSearchParams();
    if (from) dateQuery.set('start_date', from);
    if (to) dateQuery.set('end_date', to);
    const dq = dateQuery.toString() ? `?${dateQuery.toString()}` : '';

    const load = async () => {
      try {
        if (role === 'admin') {
          const [report, overview, packages, walletOverview, walletTx, disbursements, coops, settlements, milestones] = await Promise.all([
            safeJsonFetch(`/admin/reports${dq}`, accessToken, signal).catch(() => null),
            safeJsonFetch('/admin/dashboard/overview', accessToken, signal).catch(() => null),
            safeJsonFetch('/packages/', accessToken, signal).catch(() => []),
            safeJsonFetch('/admin/disbursements/wallet/overview', accessToken, signal).catch(() => null),
            safeJsonFetch('/admin/disbursements/wallet/transactions?page=1&page_size=100', accessToken, signal).catch(() => null),
            safeJsonFetch('/disbursements?page=1&page_size=100', accessToken, signal).catch(() => null),
            safeJsonFetch('/admin/cooperatives?page=1&page_size=100', accessToken, signal).catch(() => null),
            safeJsonFetch('/settlements?page=1&page_size=100', accessToken, signal).catch(() => null),
            safeJsonFetch('/admin/milestones?page=1&page_size=100', accessToken, signal).catch(() => null),
          ]);
          if (!signal.aborted) {
            setRawBundle({ role, report, overview, packages, walletOverview, walletTx, disbursements, coops, settlements, milestones });
          }
        } else if (role === 'cooperative') {
          const [report, packages, investments, disbursements, disbMetrics, milestones, farmers, settlements] = await Promise.all([
            safeJsonFetch(`/dashboard/reports${dq}`, accessToken, signal).catch(() => null),
            safeJsonFetch('/packages/', accessToken, signal).catch(() => []),
            safeJsonFetch('/cooperative/investments?page=1&size=100', accessToken, signal).catch(() => null),
            safeJsonFetch('/disbursements?page=1&page_size=100', accessToken, signal).catch(() => null),
            safeJsonFetch('/disbursements/metrics', accessToken, signal).catch(() => null),
            safeJsonFetch('/disbursements/milestones?page=1&page_size=100', accessToken, signal).catch(() => null),
            safeJsonFetch('/farmers/directory?page=1&page_size=100', accessToken, signal).catch(() => null),
            safeJsonFetch('/settlements?page=1&page_size=100', accessToken, signal).catch(() => null),
          ]);
          if (!signal.aborted) {
            setRawBundle({ role, report, packages, investments, disbursements, disbMetrics, milestones, farmers, settlements });
          }
        } else {
          const [report, investments, walletOverview, walletTx, agreements, packages] = await Promise.all([
            safeJsonFetch(`/investor/reports${dq}`, accessToken, signal).catch(() => null),
            safeJsonFetch('/investments', accessToken, signal).catch(() => null),
            safeJsonFetch('/wallet/overview', accessToken, signal).catch(() => null),
            safeJsonFetch('/wallet/transactions?limit=100&offset=0', accessToken, signal).catch(() => []),
            safeJsonFetch('/agreements?page=1&page_size=100', accessToken, signal).catch(() => null),
            safeJsonFetch('/packages/', accessToken, signal).catch(() => []),
          ]);
          if (!signal.aborted) {
            setRawBundle({ role: 'investor', report, investments, walletOverview, walletTx, agreements, packages });
          }
        }
      } catch (err) {
        if (err.name !== 'AbortError') {
          setError(err.message || 'Could not load report data.');
        }
      } finally {
        if (!signal.aborted) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    };

    load();
    return () => controller.abort();
  }, [role, accessToken, from, to, reloadKey]);

  const viewModel = useMemo(() => {
    if (!rawBundle) return null;

    if (rawBundle.role === 'admin') {
      return buildAdminViewModel(rawBundle, { from, to, statusFilter });
    }
    if (rawBundle.role === 'cooperative') {
      return buildCooperativeViewModel(rawBundle, { from, to, statusFilter });
    }
    return buildInvestorViewModel(rawBundle, { from, to, statusFilter });
  }, [rawBundle, from, to, statusFilter]);

  return { viewModel, loading, refreshing, error };
}

/* ==========================================================================
   1. ADMIN ANALYTICS VIEW MODEL
   ========================================================================== */
function buildAdminViewModel(bundle, { from, to, statusFilter }) {
  const overview = bundle.overview || {};
  const wallet = bundle.walletOverview?.data || bundle.walletOverview || {};
  const fp = overview.funding_pipeline || {};
  const metrics = overview.metrics || {};
  const wq = overview.work_queue || {};

  const allPackages = listFrom(bundle.packages);
  const allDisbursements = listFrom(bundle.disbursements);
  const allWalletTx = listFrom(bundle.walletTx);
  const allCoops = listFrom(bundle.coops, 'cooperatives');
  const allSettlements = listFrom(bundle.settlements);
  const allMilestones = listFrom(bundle.milestones);

  const pkgStatusOf = (p) => {
    const rev = String(p.review_status || '').toUpperCase();
    const cur = String(p.current_status || p.status || '').toUpperCase();
    if (rev === 'PENDING_COOPERATIVE') return 'Changes Requested';
    if (rev === 'REJECTED' || cur === 'REJECTED') return 'Rejected';
    if (['PENDING_ADMIN', 'UNDER_REVIEW'].includes(rev) || cur === 'UNDER_REVIEW') return 'Under Review';
    if (cur === 'COMPLETED') return 'Completed';
    if (['ONGOING', 'ACTIVE'].includes(cur)) return 'Active';
    if (['APPROVED', 'OPEN', 'OPEN_FOR_FUNDING'].includes(cur) || rev === 'APPROVED') return 'Approved';
    return cleanStatus(cur || rev || 'Pending');
  };

  const statusOptions = ['Approved', 'Active', 'Under Review', 'Changes Requested', 'Completed', 'Rejected'];

  const filteredPackages = allPackages.filter((p) => {
    if (!inDateWindow(p.created_at, from, to)) return false;
    if (statusFilter && pkgStatusOf(p) !== statusFilter) return false;
    return true;
  });

  const filteredDisbursements = allDisbursements.filter((d) => inDateWindow(d.disbursed_at || d.created_at || d.requested_at, from, to));
  const filteredSettlements = allSettlements.filter((s) => inDateWindow(s.paid_at || s.updated_at || s.created_at, from, to));
  const filteredWalletTx = allWalletTx.filter((tx) => inDateWindow(tx.created_at || tx.timestamp || tx.date, from, to));

  const pkgInvestedSum = filteredPackages.reduce((acc, p) => acc + num(p.financial_summary?.total_money_invested), 0);
  const totalInvested = (from || to || statusFilter)
    ? (pkgInvestedSum || num(wallet.total_funded) || num(fp.invested_amount))
    : (num(wallet.total_funded) || num(fp.invested_amount) || pkgInvestedSum);

  const disbursedPaidRows = filteredDisbursements.filter((d) => ['DISBURSED', 'COMPLETED', 'PAID'].includes(String(d.status || '').toUpperCase()));
  const disbursedPendingRows = filteredDisbursements.filter((d) => !['DISBURSED', 'COMPLETED', 'PAID', 'REJECTED', 'FAILED'].includes(String(d.status || '').toUpperCase()));
  const totalDisbursed = (from || to)
    ? (disbursedPaidRows.reduce((s, d) => s + num(d.amount), 0) || num(wallet.total_disbursed))
    : (num(wallet.total_disbursed) || num(fp.disbursed_amount) || disbursedPaidRows.reduce((s, d) => s + num(d.amount), 0));
  const pendingDisbAmount = num(wallet.pending_disbursements) || disbursedPendingRows.reduce((s, d) => s + num(d.amount), 0);

  const settlementsReceived = num(wallet.total_settlements_received) || num(fp.reconciled_amount) || filteredSettlements.reduce((s, r) => s + num(r.amount_paid ?? r.expected_settlement_amount ?? r.amount), 0);
  const paidToInvestors = num(wallet.total_paid_to_investors) || num(fp.paid_to_investors_amount);

  const totalCatalogValue = filteredPackages.reduce((s, p) => s + num(p.fund_amount), 0);
  const approvedPkgCount = filteredPackages.filter((p) => ['Approved', 'Active', 'Completed'].includes(pkgStatusOf(p))).length;
  const avgPkgAmount = filteredPackages.length ? Math.round(totalCatalogValue / filteredPackages.length) : 0;

  const verifiedCoops = num(metrics.verified_cooperatives, allCoops.filter((c) => /verified|approved/i.test(String(c.verification_status || c.status || ''))).length);
  const verifiedInvestors = num(metrics.verified_investors);
  const verifiedFarmers = num(metrics.verified_farmers);
  const totalVerifiedStakeholders = verifiedCoops + verifiedInvestors + verifiedFarmers || num(metrics.registered_users);

  // Chart events: inflows vs disbursements
  const inflowEvents = filteredWalletTx.length
    ? filteredWalletTx
        .filter((tx) => /credit|inflow|fund|investment|deposit/i.test(String(tx.tx_type || tx.transaction_type || tx.type || tx.direction || 'credit')))
        .map((tx) => ({ date: tx.created_at || tx.date, amount: num(tx.amount) }))
    : filteredPackages.map((p) => ({ date: p.created_at, amount: num(p.financial_summary?.total_money_invested || p.fund_amount) }));

  const outflowEvents = filteredDisbursements.map((d) => ({
    date: d.disbursed_at || d.updated_at || d.created_at,
    amount: num(d.amount),
  }));

  const points = buildTimeSeries(inflowEvents, outflowEvents, from, to);

  // Status breakdown
  const statusMap = new Map();
  filteredPackages.forEach((p) => {
    const st = pkgStatusOf(p);
    const prev = statusMap.get(st) || { label: st, count: 0, amount: 0 };
    prev.count += 1;
    prev.amount += num(p.fund_amount);
    statusMap.set(st, prev);
  });
  const totalStatusCount = Math.max(1, filteredPackages.length);
  const statusRows = [...statusMap.values()]
    .sort((a, b) => b.amount - a.amount || b.count - a.count)
    .map((r) => ({
      ...r,
      pct: Math.min(100, Math.max(6, Math.round((r.count / totalStatusCount) * 100))),
      tone: statusToneOf(r.label),
    }));

  // Top packages
  const topPackages = [...filteredPackages]
    .sort((a, b) => num(b.financial_summary?.total_money_invested || b.fund_amount) - num(a.financial_summary?.total_money_invested || a.fund_amount))
    .slice(0, 5)
    .map((p, idx) => {
      const raised = num(p.financial_summary?.total_money_invested);
      const target = num(p.fund_amount);
      return {
        id: p.id || `pkg-${idx}`,
        rank: idx + 1,
        title: p.title || 'Funding package',
        sub: `${p.cooperative_name || cleanCategory(p.category)} · ${num(p.investors_count)} investor${num(p.investors_count) === 1 ? '' : 's'}`,
        amountDisplay: formatNaira(raised > 0 ? raised : target),
      };
    });

  // Top cooperatives ranked by package value
  const coopTotals = new Map();
  filteredPackages.forEach((p) => {
    const key = p.cooperative_id || p.cooperative_name || 'coop';
    const name = p.cooperative_name || 'Cooperative';
    const curr = coopTotals.get(key) || { id: key, name, pkgCount: 0, farmers: 0, amount: 0 };
    curr.pkgCount += 1;
    curr.farmers += num(p.farmers_count);
    curr.amount += num(p.financial_summary?.total_money_invested || p.fund_amount);
    coopTotals.set(key, curr);
  });
  const topCoops = [...coopTotals.values()]
    .sort((a, b) => b.amount - a.amount)
    .slice(0, 5)
    .map((c, idx) => ({
      id: String(c.id || idx),
      initials: initialsOf(c.name),
      avatarTone: idx % 2 === 0 ? 'blue' : 'green',
      title: c.name,
      sub: `${c.pkgCount} package${c.pkgCount === 1 ? '' : 's'} · ${c.farmers} farmer${c.farmers === 1 ? '' : 's'}`,
      amountDisplay: formatNaira(c.amount),
    }));

  // Milestones summary (bottomLeft)
  const approvedMs = allMilestones.filter((m) => String(m.status || '').toUpperCase() === 'APPROVED' || m.is_approved);
  const pendingMs = allMilestones.filter((m) => ['PENDING', 'UNDER_REVIEW'].includes(String(m.status || 'PENDING').toUpperCase()) && !m.is_approved);
  const disbursedMs = allMilestones.filter((m) => m.is_disbursed);
  const milestoneRows = allMilestones.length ? [
    {
      id: 'ms-approved',
      iconKey: 'check',
      title: 'Approved milestones',
      sub: `${disbursedMs.length} disbursed · ${Math.max(0, approvedMs.length - disbursedMs.length)} ready for payout`,
      rightDisplay: `${approvedMs.length} approved`,
    },
    {
      id: 'ms-pending',
      iconKey: 'clock',
      title: 'Awaiting admin review',
      sub: 'Submitted evidence queued for verification',
      rightDisplay: `${pendingMs.length} pending`,
    },
  ] : [];

  // Category breakdown (bottomRight)
  const catMap = new Map();
  filteredPackages.forEach((p) => {
    const cat = cleanCategory(p.category);
    const curr = catMap.get(cat) || { cat, count: 0, farmers: 0, amount: 0 };
    curr.count += 1;
    curr.farmers += num(p.farmers_count);
    curr.amount += num(p.fund_amount);
    catMap.set(cat, curr);
  });
  const categoryRows = [...catMap.values()]
    .sort((a, b) => b.amount - a.amount)
    .map((c) => ({
      id: c.cat,
      iconKey: 'sprout',
      title: c.cat,
      sub: `${c.count} package${c.count === 1 ? '' : 's'} · ${c.farmers} farmer${c.farmers === 1 ? '' : 's'}`,
      amountDisplay: formatNaira(c.amount),
    }));

  // Channels & Financial Flows table
  const channelsRows = [
    {
      id: 'ch-inflows',
      method: 'Investor Package Funding (Paystack / Wallet)',
      status: totalInvested > 0 ? 'Confirmed' : 'No inflows',
      statusTone: totalInvested > 0 ? 'green' : 'gray',
      count: filteredPackages.reduce((s, p) => s + num(p.investors_count), 0) || filteredPackages.length,
      amountDisplay: formatNaira(totalInvested),
      rawAmount: totalInvested,
    },
    {
      id: 'ch-disbursed',
      method: 'Cooperative Installment Disbursements',
      status: disbursedPaidRows.length > 0 || totalDisbursed > 0 ? 'Disbursed' : 'Idle',
      statusTone: disbursedPaidRows.length > 0 || totalDisbursed > 0 ? 'green' : 'gray',
      count: disbursedPaidRows.length || num(wallet.approved_milestones_ready_count),
      amountDisplay: formatNaira(totalDisbursed),
      rawAmount: totalDisbursed,
    },
    ...(pendingDisbAmount > 0 || disbursedPendingRows.length > 0 ? [{
      id: 'ch-disb-pending',
      method: 'Pending Installment Requests',
      status: 'Pending',
      statusTone: 'amber',
      count: disbursedPendingRows.length || num(wallet.pending_milestones_count) || 1,
      amountDisplay: formatNaira(pendingDisbAmount),
      rawAmount: pendingDisbAmount,
    }] : []),
    {
      id: 'ch-settlements',
      method: 'Cooperative Settlement Receipts',
      status: settlementsReceived > 0 ? 'Verified' : 'Awaiting cycle end',
      statusTone: settlementsReceived > 0 ? 'green' : 'gray',
      count: filteredSettlements.length,
      amountDisplay: formatNaira(settlementsReceived),
      rawAmount: settlementsReceived,
    },
    {
      id: 'ch-payouts',
      method: 'Investor Settlement Payouts',
      status: paidToInvestors > 0 ? 'Paid' : 'Scheduled',
      statusTone: paidToInvestors > 0 ? 'green' : 'gray',
      count: filteredSettlements.filter((s) => /paid|settled|completed/i.test(String(s.status || ''))).length,
      amountDisplay: formatNaira(paidToInvestors),
      rawAmount: paidToInvestors,
    },
  ];

  // Alerts
  const alertItems = [];
  const pendingUsers = num(wq.users_awaiting_verification);
  const pendingCoops = num(wq.cooperatives_awaiting_review);
  const pendingApps = num(wq.applications_to_review);
  const pendingMilestones = num(wq.milestones_awaiting_approval, pendingMs.length);
  const openComplaints = num(wq.open_complaints);

  if (pendingApps > 0) alertItems.push({ id: 'al-apps', title: `${pendingApps} package application${pendingApps === 1 ? '' : 's'} awaiting review`, detail: 'Cooperatives are waiting for approval or proposed edits.', tone: 'amber', to: '/admin/applications', toLabel: 'Review packages' });
  if (pendingMilestones > 0) alertItems.push({ id: 'al-ms', title: `${pendingMilestones} milestone submission${pendingMilestones === 1 ? '' : 's'} awaiting approval`, detail: 'Verify submitted evidence before installment payouts.', tone: 'amber', to: '/admin/milestones', toLabel: 'Open milestones' });
  if (pendingCoops + pendingUsers > 0) alertItems.push({ id: 'al-kyc', title: `${pendingCoops + pendingUsers} account verification${pendingCoops + pendingUsers === 1 ? '' : 's'} pending`, detail: `${pendingCoops} cooperative(s) and ${pendingUsers} user/farmer profile(s) waiting for KYC review.`, tone: 'amber', to: '/admin/verification/cooperatives', toLabel: 'Verify accounts' });
  if (openComplaints > 0) alertItems.push({ id: 'al-cmp', title: `${openComplaints} open complaint${openComplaints === 1 ? '' : 's'}`, detail: 'Triage or respond to unresolved stakeholder issues.', tone: 'red', to: '/admin/complaints', toLabel: 'Open complaints' });

  const exportRows = [
    ...filteredPackages.map((p) => ({
      Section: 'Funding Package',
      Reference: p.package_code || p.id,
      Name: p.title || 'Package',
      Counterparty: p.cooperative_name || 'Cooperative',
      Category: cleanCategory(p.category),
      Status: pkgStatusOf(p),
      Amount_NGN: num(p.fund_amount),
      Invested_NGN: num(p.financial_summary?.total_money_invested),
      Date: isoDatePart(p.created_at),
    })),
    ...filteredDisbursements.map((d) => ({
      Section: 'Disbursement',
      Reference: d.reference || d.id,
      Name: d.tranche_name || d.package_title || 'Installment payout',
      Counterparty: d.cooperative_name || '',
      Category: 'Installment Release',
      Status: cleanStatus(d.status),
      Amount_NGN: num(d.amount),
      Invested_NGN: '',
      Date: isoDatePart(d.disbursed_at || d.created_at),
    })),
  ];

  return {
    eyebrow: 'PLATFORM ANALYTICS',
    subtitle: 'Track platform investments, installment disbursements, settlements, top packages, and cooperative activity.',
    statusLabel: 'Package status',
    statusOptions,
    csvEndpointPath: '/admin/reports',
    kpis: [
      {
        id: 'kpi-invested',
        iconKey: 'trending',
        tone: 'green',
        accent: 'green',
        label: 'Total invested',
        value: formatNaira(totalInvested),
        sub: `${formatNumber(filteredPackages.length)} package${filteredPackages.length === 1 ? '' : 's'} in view`,
      },
      {
        id: 'kpi-disbursed',
        iconKey: 'card',
        tone: 'green',
        accent: 'green',
        label: 'Disbursed to projects',
        value: formatNaira(totalDisbursed),
        sub: `${disbursedPaidRows.length} paid · ${formatNaira(pendingDisbAmount)} pending`,
      },
      {
        id: 'kpi-packages',
        iconKey: 'bag',
        tone: 'blue',
        accent: 'blue',
        label: 'Total packages',
        value: formatNumber(filteredPackages.length),
        sub: `${approvedPkgCount} approved · Avg ${formatNaira(avgPkgAmount)}`,
      },
      {
        id: 'kpi-settlements',
        iconKey: 'tag',
        tone: 'amber',
        accent: 'amber',
        label: 'Settlements received',
        value: formatNaira(settlementsReceived),
        sub: `${formatNaira(paidToInvestors)} paid out to investors`,
      },
      {
        id: 'kpi-stakeholders',
        iconKey: 'users',
        tone: 'green',
        accent: 'green',
        label: 'Verified stakeholders',
        value: formatNumber(totalVerifiedStakeholders),
        sub: `${verifiedCoops} co-ops · ${verifiedInvestors} investors · ${verifiedFarmers} farmers`,
      },
      {
        id: 'kpi-catalog',
        iconKey: 'box',
        tone: 'green',
        accent: 'forest',
        label: 'Package target value',
        value: formatNaira(totalCatalogValue),
        sub: `Wallet available: ${formatNaira(num(wallet.available_balance))}`,
      },
    ],
    chart: {
      title: 'Investments & disbursements',
      subtitle: 'Track investor funding inflows and project installment payouts over time',
      primaryLabel: 'Funding inflows',
      secondaryLabel: 'Disbursements paid',
      viewBadge: points.length > 14 ? 'Period View' : 'Day View',
      points,
    },
    statusBreakdown: {
      title: 'Packages by status',
      subtitle: `${filteredPackages.length} total package${filteredPackages.length === 1 ? '' : 's'} in selected range`,
      rows: statusRows,
    },
    topLeft: {
      title: 'Top funding packages',
      subtitle: 'Ranked by capital raised and funding target',
      actionLabel: 'Manage packages',
      actionTo: '/admin/applications',
      emptyText: 'No funding packages recorded in this period.',
      rows: topPackages,
    },
    topRight: {
      title: 'Top cooperatives',
      subtitle: 'Ranked by package funding volume in this period',
      actionLabel: 'View directory',
      actionTo: '/admin/verification/cooperatives',
      emptyText: 'No cooperative package activity in this period.',
      rows: topCoops,
    },
    bottomLeft: {
      title: 'Milestones & installment reviews',
      subtitle: 'Evidence verification and payout readiness',
      actionLabel: 'View milestones',
      actionTo: '/admin/milestones',
      emptyText: 'No milestone submissions recorded in this period.',
      rows: milestoneRows,
    },
    bottomRight: {
      title: 'Funding by farming category',
      subtitle: `Total package capacity: ${formatNaira(totalCatalogValue)}`,
      actionLabel: 'Settlements',
      actionTo: '/admin/distributions',
      emptyText: 'No farming categories recorded yet.',
      rows: categoryRows,
    },
    channelsTable: {
      title: 'Financial flows & status',
      subtitle: 'Breakdown across Investor Funding, Installment Disbursements, Cooperative Settlements, and Payouts',
      headers: ['FLOW / CHANNEL', 'STATUS', 'RECORDS', 'AMOUNT'],
      emptyText: 'No financial transactions recorded in this period.',
      rows: channelsRows,
    },
    alertsCard: {
      title: 'Platform queues & compliance alerts',
      subtitle: `${approvedPkgCount} approved packages · ${pendingApps + pendingMilestones} pending reviews · ${openComplaints} open complaints`,
      actionLabel: 'Platform overview',
      actionTo: '/admin',
      healthyText: 'Platform queues are healthy. No pending review items need urgent attention.',
      items: alertItems,
    },
    exportRows,
  };
}

/* ==========================================================================
   2. COOPERATIVE ANALYTICS VIEW MODEL
   ========================================================================== */
function buildCooperativeViewModel(bundle, { from, to, statusFilter }) {
  const rep = bundle.report || {};
  const disbMetrics = bundle.disbMetrics || {};
  const allPackages = listFrom(bundle.packages);
  const allInvestments = listFrom(bundle.investments);
  const allDisbursements = listFrom(bundle.disbursements);
  const allMilestones = listFrom(bundle.milestones);
  const allFarmers = listFrom(bundle.farmers);
  const allSettlements = listFrom(bundle.settlements);

  const invStatusOf = (inv) => cleanStatus(inv.status || 'Active');
  const statusOptions = ['Active', 'Pending', 'Repaid', 'Overdue'];

  const filteredPackages = allPackages.filter((p) => inDateWindow(p.created_at, from, to));
  const filteredInvestments = allInvestments.filter((inv) => {
    if (!inDateWindow(inv.date_invested || inv.created_at, from, to)) return false;
    if (statusFilter && invStatusOf(inv).toLowerCase() !== statusFilter.toLowerCase()) return false;
    return true;
  });
  const filteredDisbursements = allDisbursements.filter((d) => inDateWindow(d.disbursed_at || d.created_at, from, to));
  const filteredSettlements = allSettlements.filter((s) => inDateWindow(s.updated_at || s.created_at, from, to));

  const invSum = filteredInvestments.reduce((s, inv) => s + num(inv.amount_invested ?? inv.amount), 0);
  const totalFunding = statusFilter ? invSum : (num(rep.total_funding) || invSum);
  const totalInvCount = statusFilter ? filteredInvestments.length : (num(rep.total_investments) || filteredInvestments.length);

  const paidDisb = filteredDisbursements.filter((d) => ['DISBURSED', 'COMPLETED', 'PAID'].includes(String(d.status || '').toUpperCase()));
  const pendingDisb = filteredDisbursements.filter((d) => !['DISBURSED', 'COMPLETED', 'PAID', 'REJECTED'].includes(String(d.status || '').toUpperCase()));
  const disbursedTotal = num(disbMetrics.total_disbursed) || paidDisb.reduce((s, d) => s + num(d.amount), 0);
  const pendingDisbTotal = num(disbMetrics.pending_amount) || pendingDisb.reduce((s, d) => s + num(d.amount), 0);

  const settledAmount = num(rep.total_settled_amount) || filteredSettlements.reduce((s, r) => s + num(r.amount_paid ?? r.settled_amount), 0);
  const totalFarmers = num(rep.total_farmers, allFarmers.length);
  const verifiedFarmers = num(rep.verified_farmers, allFarmers.filter((f) => /verified|approved/i.test(String(f.verification_status || f.status || ''))).length);

  const packageTargetValue = filteredPackages.reduce((s, p) => s + num(p.fund_amount), 0);
  const approvedPkgs = filteredPackages.filter((p) => /approved|open|ongoing|active|completed/i.test(String(p.current_status || p.review_status || ''))).length;
  const changesReqPkgs = allPackages.filter((p) => String(p.review_status || p.current_status || '').toUpperCase() === 'PENDING_COOPERATIVE');
  const avgInvestment = totalInvCount > 0 ? Math.round(totalFunding / totalInvCount) : 0;

  // Time series: Funding commitments vs Tranche disbursements
  const fundingEvents = filteredInvestments.length
    ? filteredInvestments.map((inv) => ({ date: inv.date_invested || inv.created_at, amount: num(inv.amount_invested ?? inv.amount) }))
    : filteredPackages.map((p) => ({ date: p.created_at, amount: num(p.financial_summary?.total_money_invested) }));
  const disbEvents = filteredDisbursements.map((d) => ({ date: d.disbursed_at || d.created_at, amount: num(d.amount) }));
  const points = buildTimeSeries(fundingEvents, disbEvents, from, to);

  // Status breakdown (Investments by status)
  const rawBuckets = filteredInvestments.length
    ? ['Active', 'Pending', 'Repaid', 'Overdue'].map((label) => {
        const matching = filteredInvestments.filter((i) => invStatusOf(i).toLowerCase() === label.toLowerCase());
        return { label, count: matching.length, amount: matching.reduce((s, i) => s + num(i.amount_invested ?? i.amount), 0) };
      }).filter((b) => b.count > 0)
    : [
        { label: 'Active', count: num(rep.active_investments), amount: 0 },
        { label: 'Pending', count: num(rep.pending_investments), amount: 0 },
        { label: 'Repaid', count: num(rep.repaid_investments), amount: 0 },
        { label: 'Overdue', count: num(rep.overdue_investments), amount: 0 },
      ].filter((b) => b.count > 0);

  const statusTotal = Math.max(1, rawBuckets.reduce((s, b) => s + b.count, 0));
  const statusRows = rawBuckets.map((b) => ({
    ...b,
    pct: Math.min(100, Math.max(6, Math.round((b.count / statusTotal) * 100))),
    tone: statusToneOf(b.label),
  }));

  // Top packages
  const invByPkg = new Map();
  filteredInvestments.forEach((inv) => {
    const key = inv.package_id || inv.package_title;
    if (!key) return;
    const prev = invByPkg.get(key) || { count: 0, amount: 0 };
    prev.count += 1;
    prev.amount += num(inv.amount_invested ?? inv.amount);
    invByPkg.set(key, prev);
  });

  const topPackages = [...filteredPackages]
    .map((p) => {
      const stats = invByPkg.get(p.id) || invByPkg.get(p.title) || { count: num(p.investors_count), amount: num(p.financial_summary?.total_money_invested) };
      return {
        id: p.id,
        title: p.title || 'Funding package',
        sub: `${cleanCategory(p.category)} · ${stats.count} investor${stats.count === 1 ? '' : 's'}`,
        raised: stats.amount > 0 ? stats.amount : num(p.fund_amount),
      };
    })
    .sort((a, b) => b.raised - a.raised)
    .slice(0, 5)
    .map((p, idx) => ({
      id: p.id || `cpkg-${idx}`,
      rank: idx + 1,
      title: p.title,
      sub: p.sub,
      amountDisplay: formatNaira(p.raised),
    }));

  // Top farmers
  const topFarmers = [...allFarmers]
    .slice(0, 5)
    .map((f, idx) => {
      const name = f.full_name || [f.first_name, f.last_name].filter(Boolean).join(' ') || f.name || 'Farmer';
      const farmCount = Array.isArray(f.farms) ? f.farms.length : num(f.farm_count);
      return {
        id: f.id || `farmer-${idx}`,
        initials: initialsOf(name),
        avatarTone: idx % 2 === 0 ? 'blue' : 'green',
        title: name,
        sub: `${cleanCategory(f.farming_category || f.crop_type)} · ${farmCount} farm${farmCount === 1 ? '' : 's'}`,
        amountDisplay: cleanStatus(f.verification_status || f.status || 'Registered'),
      };
    });

  // Milestones & tranche summary
  const approvedMs = allMilestones.filter((m) => String(m.status || '').toUpperCase() === 'APPROVED' || m.is_approved);
  const pendingMs = allMilestones.filter((m) => ['PENDING', 'UNDER_REVIEW'].includes(String(m.status || '').toUpperCase()));
  const rejectedMs = allMilestones.filter((m) => String(m.status || '').toUpperCase() === 'REJECTED');
  const milestoneRows = allMilestones.length ? [
    {
      id: 'cms-app',
      iconKey: 'check',
      title: 'Approved milestone submissions',
      sub: 'Verified by administrators for installment release',
      rightDisplay: `${approvedMs.length} approved`,
    },
    {
      id: 'cms-pend',
      iconKey: 'clock',
      title: 'Pending or returned milestones',
      sub: `${pendingMs.length} under review · ${rejectedMs.length} needing update`,
      rightDisplay: `${pendingMs.length + rejectedMs.length} open`,
    },
  ] : [];

  // Packages by farming category
  const catMap = new Map();
  filteredPackages.forEach((p) => {
    const cat = cleanCategory(p.category);
    const prev = catMap.get(cat) || { cat, count: 0, farmers: 0, amount: 0 };
    prev.count += 1;
    prev.farmers += num(p.farmers_count);
    prev.amount += num(p.fund_amount);
    catMap.set(cat, prev);
  });
  const categoryRows = [...catMap.values()]
    .sort((a, b) => b.amount - a.amount)
    .map((c) => ({
      id: c.cat,
      iconKey: 'sprout',
      title: c.cat,
      sub: `${c.count} package${c.count === 1 ? '' : 's'} · ${c.farmers} farmer${c.farmers === 1 ? '' : 's'}`,
      amountDisplay: formatNaira(c.amount),
    }));

  // Channels table
  const channelsRows = [
    {
      id: 'coop-inv',
      method: 'Investor Package Commitments',
      status: totalInvCount > 0 ? 'Confirmed' : 'No commitments',
      statusTone: totalInvCount > 0 ? 'green' : 'gray',
      count: totalInvCount,
      amountDisplay: formatNaira(totalFunding),
      rawAmount: totalFunding,
    },
    {
      id: 'coop-disb',
      method: 'Released Installment Disbursements',
      status: paidDisb.length > 0 || disbursedTotal > 0 ? 'Disbursed' : 'Awaiting release',
      statusTone: paidDisb.length > 0 || disbursedTotal > 0 ? 'green' : 'gray',
      count: paidDisb.length,
      amountDisplay: formatNaira(disbursedTotal),
      rawAmount: disbursedTotal,
    },
    ...(pendingDisb.length > 0 || pendingDisbTotal > 0 ? [{
      id: 'coop-disb-pend',
      method: 'Pending Installment Requests',
      status: 'Pending',
      statusTone: 'amber',
      count: pendingDisb.length || 1,
      amountDisplay: formatNaira(pendingDisbTotal),
      rawAmount: pendingDisbTotal,
    }] : []),
    {
      id: 'coop-settle',
      method: 'Cooperative Settlement Repayments',
      status: settledAmount > 0 ? 'Paid' : 'Not due',
      statusTone: settledAmount > 0 ? 'green' : 'gray',
      count: num(rep.total_settlements, filteredSettlements.length),
      amountDisplay: formatNaira(settledAmount),
      rawAmount: settledAmount,
    },
  ];

  // Alerts
  const alertItems = [];
  if (changesReqPkgs.length > 0) {
    alertItems.push({
      id: 'cal-offer',
      title: `${changesReqPkgs.length} package${changesReqPkgs.length === 1 ? ' has' : 's have'} an admin offer awaiting your review`,
      detail: 'Accept or decline the proposed package edits to continue approval.',
      tone: 'amber',
      to: '/coop/funding',
      toLabel: 'Review offer',
    });
  }
  if (rejectedMs.length > 0) {
    alertItems.push({
      id: 'cal-ms',
      title: `${rejectedMs.length} milestone submission${rejectedMs.length === 1 ? '' : 's'} returned for update`,
      detail: 'Upload updated supporting evidence so installment disbursement can proceed.',
      tone: 'red',
      to: '/coop/milestones',
      toLabel: 'Update milestone',
    });
  }
  if (num(rep.overdue_investments) > 0) {
    alertItems.push({
      id: 'cal-ovd',
      title: `${num(rep.overdue_investments)} investment settlement${num(rep.overdue_investments) === 1 ? '' : 's'} overdue`,
      detail: 'Review settlement obligations on your Settlements page.',
      tone: 'red',
      to: '/coop/settlements',
      toLabel: 'Open settlements',
    });
  }

  const exportRows = [
    ...filteredPackages.map((p) => ({
      Section: 'Cooperative Package',
      Reference: p.package_code || p.id,
      Name: p.title || 'Package',
      Counterparty: `${num(p.farmers_count)} farmers`,
      Category: cleanCategory(p.category),
      Status: cleanStatus(p.review_status || p.current_status || p.status),
      Amount_NGN: num(p.fund_amount),
      Invested_NGN: num(p.financial_summary?.total_money_invested),
      Date: isoDatePart(p.created_at),
    })),
    ...filteredInvestments.map((inv) => ({
      Section: 'Investor Commitment',
      Reference: inv.transaction_reference || inv.id,
      Name: inv.package_title || 'Package',
      Counterparty: inv.investor_name || 'Investor',
      Category: cleanCategory(inv.package_category),
      Status: invStatusOf(inv),
      Amount_NGN: num(inv.amount_invested ?? inv.amount),
      Invested_NGN: num(inv.amount_invested ?? inv.amount),
      Date: isoDatePart(inv.date_invested || inv.created_at),
    })),
  ];

  return {
    eyebrow: 'COOPERATIVE ANALYTICS',
    subtitle: 'Track package funding raised, installment disbursements, farmer directory growth, milestones, and settlements.',
    statusLabel: 'Investment status',
    statusOptions,
    csvEndpointPath: '/dashboard/reports',
    kpis: [
      {
        id: 'ckpi-funding',
        iconKey: 'trending',
        tone: 'green',
        accent: 'green',
        label: 'Funding raised',
        value: formatNaira(totalFunding),
        sub: `${formatNumber(totalInvCount)} investor commitment${totalInvCount === 1 ? '' : 's'}`,
      },
      {
        id: 'ckpi-disb',
        iconKey: 'card',
        tone: 'green',
        accent: 'green',
        label: 'Installments received',
        value: formatNaira(disbursedTotal),
        sub: `${paidDisb.length} released · ${formatNaira(pendingDisbTotal)} pending`,
      },
      {
        id: 'ckpi-investments',
        iconKey: 'bag',
        tone: 'blue',
        accent: 'blue',
        label: 'Total investments',
        value: formatNumber(totalInvCount),
        sub: `Avg commitment ${formatNaira(avgInvestment)}`,
      },
      {
        id: 'ckpi-settled',
        iconKey: 'tag',
        tone: 'amber',
        accent: 'amber',
        label: 'Settled returns',
        value: formatNaira(settledAmount),
        sub: `${num(rep.total_settlements, filteredSettlements.length)} settlement record(s)`,
      },
      {
        id: 'ckpi-farmers',
        iconKey: 'users',
        tone: 'green',
        accent: 'green',
        label: 'Registered farmers',
        value: formatNumber(totalFarmers),
        sub: `${verifiedFarmers} verified · ${Math.max(0, totalFarmers - verifiedFarmers)} pending`,
      },
      {
        id: 'ckpi-catalog',
        iconKey: 'box',
        tone: 'green',
        accent: 'forest',
        label: 'Package target value',
        value: formatNaira(packageTargetValue),
        sub: `${filteredPackages.length} created · ${approvedPkgs} approved`,
      },
    ],
    chart: {
      title: 'Funding raised & installment disbursements',
      subtitle: 'Track investor commitments and released project installments over time',
      primaryLabel: 'Funding raised',
      secondaryLabel: 'Installments disbursed',
      viewBadge: points.length > 14 ? 'Period View' : 'Day View',
      points,
    },
    statusBreakdown: {
      title: 'Investments by status',
      subtitle: `${totalInvCount} total investment${totalInvCount === 1 ? '' : 's'} in selected range`,
      rows: statusRows,
    },
    topLeft: {
      title: 'Top funding packages',
      subtitle: 'Ranked by investor capital raised',
      actionLabel: 'Manage funding',
      actionTo: '/coop/funding',
      emptyText: 'No packages created in this period.',
      rows: topPackages,
    },
    topRight: {
      title: 'Cooperative farmers',
      subtitle: 'Directory members and verification standing',
      actionLabel: 'View directory',
      actionTo: '/coop/farmers',
      emptyText: 'No farmers added to your directory yet.',
      rows: topFarmers,
    },
    bottomLeft: {
      title: 'Milestones & installment progress',
      subtitle: 'Submitted evidence and review outcomes',
      actionLabel: 'View milestones',
      actionTo: '/coop/milestones',
      emptyText: 'No milestone submissions recorded yet.',
      rows: milestoneRows,
    },
    bottomRight: {
      title: 'Packages by farming category',
      subtitle: `Total package capacity: ${formatNaira(packageTargetValue)}`,
      actionLabel: 'Create package',
      actionTo: '/coop/funding/new',
      emptyText: 'No farming package categories yet.',
      rows: categoryRows,
    },
    channelsTable: {
      title: 'Funding & disbursement breakdown',
      subtitle: 'Summary across Investor Commitments, Installment Releases, and Settlement Repayments',
      headers: ['FLOW / STAGE', 'STATUS', 'RECORDS', 'AMOUNT'],
      emptyText: 'No funding or disbursement activity recorded in this period.',
      rows: channelsRows,
    },
    alertsCard: {
      title: 'Packages & operational alerts',
      subtitle: `${allPackages.length} packages · ${changesReqPkgs.length} awaiting offer response · ${rejectedMs.length} returned milestones`,
      actionLabel: 'Manage packages',
      actionTo: '/coop/funding',
      healthyText: 'Cooperative packages and milestones are healthy. No urgent items need attention.',
      items: alertItems,
    },
    exportRows,
  };
}

/* ==========================================================================
   3. INVESTOR ANALYTICS VIEW MODEL
   ========================================================================== */
function buildInvestorViewModel(bundle, { from, to, statusFilter }) {
  const rep = bundle.report || {};
  const wallet = bundle.walletOverview || {};
  const invPayload = bundle.investments || {};
  const allInvestments = Array.isArray(invPayload.investments) ? invPayload.investments : listFrom(invPayload);
  const allWalletTx = listFrom(bundle.walletTx);
  const agreementsList = listFrom(bundle.agreements);
  const allPackages = listFrom(bundle.packages);
  const pkgMap = new Map(allPackages.filter((p) => p?.id).map((p) => [String(p.id), p]));

  const invStatusOf = (inv) => cleanStatus(inv.status || 'Active');
  const statusOptions = ['Active', 'Pending', 'Repaid', 'Overdue'];

  const filteredInvestments = allInvestments.filter((inv) => {
    if (!inDateWindow(inv.date_invested || inv.created_at || inv.invested_at, from, to)) return false;
    if (statusFilter && invStatusOf(inv).toLowerCase() !== statusFilter.toLowerCase()) return false;
    return true;
  });

  const filteredTx = allWalletTx.filter((tx) => inDateWindow(tx.created_at || tx.date || tx.timestamp, from, to));
  const filteredAgreements = agreementsList.filter((ag) => inDateWindow(ag.accepted_at || ag.created_at, from, to));

  const calcInvTotal = filteredInvestments.reduce((s, i) => s + num(i.amount_invested ?? i.amount ?? i.committed), 0);
  const totalInvested = statusFilter ? calcInvTotal : (num(rep.total_invested_amount) || calcInvTotal);
  const totalInvCount = statusFilter ? filteredInvestments.length : (num(rep.total_investments) || filteredInvestments.length);

  const repaidAmount = num(rep.repaid_amount) || filteredInvestments
    .filter((i) => /repaid|settled|completed/i.test(String(i.status || '')))
    .reduce((s, i) => s + num(i.expected_returns ?? i.amount), 0);
  const pendingAmount = num(rep.pending_amount) + num(rep.active_amount);
  const expectedReturns = filteredInvestments.reduce((s, i) => s + num(i.expected_returns ?? i.expected_settlement_amount), 0);
  const avgTicket = totalInvCount > 0 ? Math.round(totalInvested / totalInvCount) : 0;

  const uniquePkgIds = new Set(filteredInvestments.map((i) => i.package_id).filter(Boolean));
  const uniqueCoops = new Set(
    filteredInvestments
      .map((i) => i.cooperative_name || pkgMap.get(String(i.package_id))?.cooperative_name)
      .filter(Boolean),
  );

  // Time series: Investments committed vs Wallet funding / returns
  const investEvents = filteredInvestments.map((i) => ({
    date: i.date_invested || i.created_at || i.invested_at,
    amount: num(i.amount_invested ?? i.amount),
  }));
  const returnOrCreditEvents = filteredTx
    .filter((tx) => /payout|settlement|return|fund|deposit|credit/i.test(String(tx.transaction_type || tx.type || '')))
    .map((tx) => ({ date: tx.created_at || tx.date, amount: Math.abs(num(tx.amount)) }));
  const points = buildTimeSeries(investEvents, returnOrCreditEvents, from, to);

  // Status breakdown
  const rawBuckets = filteredInvestments.length && statusFilter
    ? [{ label: statusFilter, count: filteredInvestments.length, amount: calcInvTotal }]
    : [
        { label: 'Active', count: num(rep.active_investments, filteredInvestments.filter((i) => invStatusOf(i) === 'Active').length), amount: num(rep.active_amount) },
        { label: 'Pending', count: num(rep.pending_investments, filteredInvestments.filter((i) => invStatusOf(i) === 'Pending').length), amount: num(rep.pending_amount) },
        { label: 'Repaid', count: num(rep.repaid_investments, filteredInvestments.filter((i) => invStatusOf(i) === 'Repaid').length), amount: num(rep.repaid_amount) },
        { label: 'Overdue', count: num(rep.overdue_investments, filteredInvestments.filter((i) => invStatusOf(i) === 'Overdue').length), amount: num(rep.overdue_amount) },
      ].filter((b) => b.count > 0);

  const statusTotal = Math.max(1, rawBuckets.reduce((s, b) => s + b.count, 0));
  const statusRows = rawBuckets.map((b) => ({
    ...b,
    pct: Math.min(100, Math.max(6, Math.round((b.count / statusTotal) * 100))),
    tone: statusToneOf(b.label),
  }));

  // Top packages invested in
  const pkgHoldings = new Map();
  filteredInvestments.forEach((inv) => {
    const key = inv.package_id || inv.package_title || inv.id;
    const title = inv.package_title || pkgMap.get(String(inv.package_id))?.title || 'Funding package';
    const curr = pkgHoldings.get(key) || { id: key, title, count: 0, amount: 0, cat: cleanCategory(inv.farming_category || inv.category) };
    curr.count += 1;
    curr.amount += num(inv.amount_invested ?? inv.amount);
    pkgHoldings.set(key, curr);
  });
  const topPackages = [...pkgHoldings.values()]
    .sort((a, b) => b.amount - a.amount)
    .slice(0, 5)
    .map((p, idx) => ({
      id: String(p.id || idx),
      rank: idx + 1,
      title: p.title,
      sub: `${p.cat} · ${p.count} commitment${p.count === 1 ? '' : 's'}`,
      amountDisplay: formatNaira(p.amount),
    }));

  // Top cooperatives backed
  const coopHoldings = new Map();
  filteredInvestments.forEach((inv) => {
    const pkg = pkgMap.get(String(inv.package_id));
    const name = inv.cooperative_name || pkg?.cooperative_name || 'Verified Cooperative';
    const curr = coopHoldings.get(name) || { name, count: 0, amount: 0 };
    curr.count += 1;
    curr.amount += num(inv.amount_invested ?? inv.amount);
    coopHoldings.set(name, curr);
  });
  const topCoops = [...coopHoldings.values()]
    .sort((a, b) => b.amount - a.amount)
    .slice(0, 5)
    .map((c, idx) => ({
      id: c.name,
      initials: initialsOf(c.name),
      avatarTone: idx % 2 === 0 ? 'blue' : 'green',
      title: c.name,
      sub: `${c.count} investment${c.count === 1 ? '' : 's'} in period`,
      amountDisplay: formatNaira(c.amount),
    }));

  // Agreements & Risk Disclosures card (bottomLeft)
  const confirmedAgs = filteredAgreements.filter((a) => a.is_invested || a.investment_id);
  const preAcceptedAgs = filteredAgreements.filter((a) => !a.is_invested && !a.investment_id);
  const agreementRows = filteredAgreements.length ? [
    {
      id: 'ag-confirmed',
      iconKey: 'check',
      title: 'Confirmed investment agreements',
      sub: 'Terms and risk disclosures linked to live holdings',
      rightDisplay: `${confirmedAgs.length} signed`,
    },
    ...(preAcceptedAgs.length > 0 ? [{
      id: 'ag-pre',
      iconKey: 'clock',
      title: 'Pre-accepted agreements',
      sub: 'Accepted prior to final investment confirmation',
      rightDisplay: `${preAcceptedAgs.length} pending`,
    }] : []),
  ] : [];

  // Allocation by farming category (bottomRight)
  const catMap = new Map();
  filteredInvestments.forEach((inv) => {
    const pkg = pkgMap.get(String(inv.package_id));
    const cat = cleanCategory(inv.farming_category || inv.category || pkg?.category);
    const curr = catMap.get(cat) || { cat, count: 0, amount: 0 };
    curr.count += 1;
    curr.amount += num(inv.amount_invested ?? inv.amount);
    catMap.set(cat, curr);
  });
  const categoryRows = [...catMap.values()]
    .sort((a, b) => b.amount - a.amount)
    .map((c) => ({
      id: c.cat,
      iconKey: 'sprout',
      title: c.cat,
      sub: `${c.count} investment${c.count === 1 ? '' : 's'}`,
      amountDisplay: formatNaira(c.amount),
    }));

  // Wallet & Payment Channels table
  const txGroups = new Map();
  filteredTx.forEach((tx) => {
    const rawType = cleanStatus(tx.transaction_type || tx.type || 'Wallet Transaction');
    const st = cleanStatus(tx.status || 'Completed');
    const key = `${rawType}__${st}`;
    const curr = txGroups.get(key) || {
      id: key,
      method: rawType,
      status: st,
      statusTone: statusToneOf(st),
      count: 0,
      rawAmount: 0,
    };
    curr.count += 1;
    curr.rawAmount += Math.abs(num(tx.amount));
    txGroups.set(key, curr);
  });

  const channelsRows = txGroups.size > 0
    ? [...txGroups.values()]
        .sort((a, b) => b.rawAmount - a.rawAmount)
        .map((r) => ({ ...r, amountDisplay: formatNaira(r.rawAmount) }))
    : filteredInvestments.length > 0
      ? [{
          id: 'inv-wallet-channel',
          method: 'Wallet Investment Commitments',
          status: 'Confirmed',
          statusTone: 'green',
          count: filteredInvestments.length,
          amountDisplay: formatNaira(totalInvested),
          rawAmount: totalInvested,
        }]
      : [];

  // Alerts
  const alertItems = [];
  const overdueCount = num(rep.overdue_investments);
  if (overdueCount > 0) {
    alertItems.push({
      id: 'ial-overdue',
      title: `${overdueCount} overdue investment${overdueCount === 1 ? '' : 's'} (${formatNaira(num(rep.overdue_amount))})`,
      detail: 'Check settlement timelines or raise a concern from the investment page.',
      tone: 'red',
      to: '/investor/investments?status=Overdue',
      toLabel: 'View overdue',
    });
  }
  if (preAcceptedAgs.length > 0) {
    alertItems.push({
      id: 'ial-preag',
      title: `${preAcceptedAgs.length} pre-accepted agreement${preAcceptedAgs.length === 1 ? '' : 's'} awaiting investment submission`,
      detail: 'You accepted the agreement terms and can complete your package investment anytime.',
      tone: 'amber',
      to: '/investor/contracts?filter=pending',
      toLabel: 'Open agreements',
    });
  }

  const exportRows = [
    ...filteredInvestments.map((inv) => ({
      Section: 'Investment Holding',
      Reference: inv.transaction_reference || inv.investment_id_code || inv.id,
      Name: inv.package_title || 'Funding package',
      Counterparty: inv.cooperative_name || '',
      Category: cleanCategory(inv.farming_category || inv.category),
      Status: invStatusOf(inv),
      Amount_NGN: num(inv.amount_invested ?? inv.amount),
      Expected_Return_NGN: num(inv.expected_returns),
      Date: isoDatePart(inv.date_invested || inv.created_at),
    })),
    ...filteredTx.map((tx) => ({
      Section: 'Wallet Transaction',
      Reference: tx.reference || tx.id,
      Name: cleanStatus(tx.transaction_type || tx.type || 'Transaction'),
      Counterparty: cleanCategory(tx.payment_method || 'Wallet'),
      Category: 'Wallet',
      Status: cleanStatus(tx.status || 'Completed'),
      Amount_NGN: num(tx.amount),
      Expected_Return_NGN: '',
      Date: isoDatePart(tx.created_at || tx.date),
    })),
  ];

  const availBal = num(wallet.available_balance);
  const lockedBal = num(wallet.locked_funds);
  const distBal = num(wallet.actively_distributed);

  return {
    eyebrow: 'PORTFOLIO ANALYTICS',
    subtitle: 'Track capital invested, expected returns, wallet flows, top packages, cooperatives, and signed agreements.',
    statusLabel: 'Investment status',
    statusOptions,
    csvEndpointPath: '/investor/reports',
    kpis: [
      {
        id: 'ikpi-invested',
        iconKey: 'trending',
        tone: 'green',
        accent: 'green',
        label: 'Capital invested',
        value: formatNaira(totalInvested),
        sub: `${formatNumber(totalInvCount)} commitment${totalInvCount === 1 ? '' : 's'} in range`,
      },
      {
        id: 'ikpi-repaid',
        iconKey: 'card',
        tone: 'green',
        accent: 'green',
        label: 'Repaid & settled',
        value: formatNaira(repaidAmount),
        sub: `${num(rep.repaid_investments)} settled · ${formatNaira(pendingAmount)} active`,
      },
      {
        id: 'ikpi-active',
        iconKey: 'bag',
        tone: 'blue',
        accent: 'blue',
        label: 'Total investments',
        value: formatNumber(totalInvCount),
        sub: `${num(rep.active_investments)} active · Avg ${formatNaira(avgTicket)}`,
      },
      {
        id: 'ikpi-expected',
        iconKey: 'tag',
        tone: 'amber',
        accent: 'amber',
        label: 'Expected returns (est.)',
        value: formatNaira(expectedReturns),
        sub: 'Estimates only, never guaranteed',
      },
      {
        id: 'ikpi-coops',
        iconKey: 'users',
        tone: 'green',
        accent: 'green',
        label: 'Packages & cooperatives',
        value: formatNumber(uniquePkgIds.size || totalInvCount),
        sub: `${uniqueCoops.size} cooperative${uniqueCoops.size === 1 ? '' : 's'} · ${filteredAgreements.length} agreements`,
      },
      {
        id: 'ikpi-wallet',
        iconKey: 'box',
        tone: 'green',
        accent: 'forest',
        label: 'Wallet balance',
        value: formatNaira(availBal),
        sub: `${formatNaira(lockedBal)} locked · ${formatNaira(distBal)} distributed`,
      },
    ],
    chart: {
      title: 'Investments & wallet inflows',
      subtitle: 'Track package commitments and wallet funding or payouts over time',
      primaryLabel: 'Capital invested',
      secondaryLabel: 'Wallet inflows & payouts',
      viewBadge: points.length > 14 ? 'Period View' : 'Day View',
      points,
    },
    statusBreakdown: {
      title: 'Investments by status',
      subtitle: `${totalInvCount} total investment${totalInvCount === 1 ? '' : 's'} in selected range`,
      rows: statusRows,
    },
    topLeft: {
      title: 'Top package holdings',
      subtitle: 'Ranked by your committed capital',
      actionLabel: 'Browse packages',
      actionTo: '/investor/packages',
      emptyText: 'No package investments recorded in this period.',
      rows: topPackages,
    },
    topRight: {
      title: 'Top cooperatives backed',
      subtitle: 'Ranked by invested amount in this period',
      actionLabel: 'View cooperatives',
      actionTo: '/investor/cooperatives',
      emptyText: 'No cooperatives backed in this period.',
      rows: topCoops,
    },
    bottomLeft: {
      title: 'Agreements & risk disclosures',
      subtitle: 'Signed investment terms and risk acknowledgements',
      actionLabel: 'View agreements',
      actionTo: '/investor/contracts',
      emptyText: 'No agreements accepted in this period.',
      rows: agreementRows,
    },
    bottomRight: {
      title: 'Allocation by farming category',
      subtitle: `Invested across ${categoryRows.length} farming sector${categoryRows.length === 1 ? '' : 's'}`,
      actionLabel: 'My investments',
      actionTo: '/investor/investments',
      emptyText: 'No category allocation recorded yet.',
      rows: categoryRows,
    },
    channelsTable: {
      title: 'Wallet & transaction channels',
      subtitle: 'Breakdown across Wallet Funding, Package Investments, Settlements, and Withdrawals',
      headers: ['TRANSACTION TYPE', 'STATUS', 'RECORDS', 'AMOUNT'],
      emptyText: 'No wallet or investment transactions recorded in this period.',
      rows: channelsRows,
    },
    alertsCard: {
      title: 'Portfolio health & alerts',
      subtitle: `${totalInvCount} investments · ${overdueCount} overdue · ${preAcceptedAgs.length} pre-accepted agreements`,
      actionLabel: 'My investments',
      actionTo: '/investor/investments',
      healthyText: 'Your portfolio is healthy. No overdue investments or pending actions need attention.',
      items: alertItems,
    },
    exportRows,
  };
}
