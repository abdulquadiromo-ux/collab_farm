import { API_BASE_URL } from './api.js';
import { cleanBackendText } from '../components/adma/PackageDetails.jsx';

const toNum = (value) => {
  const n = Number(String(value ?? 0).replace(/[^\d.-]/g, ''));
  return Number.isFinite(n) ? n : 0;
};

const normName = (value = '') => String(value || '').trim().toLowerCase().replace(/\s+/g, ' ');

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isUuid(value = '') {
  return UUID_RE.test(String(value || '').trim());
}

function packageCodePrefix(uuid = '') {
  const clean = String(uuid || '').replace(/-/g, '').toUpperCase();
  return clean ? `PKG-${clean.slice(0, 5)}` : '';
}

/**
 * Fetch GET /packages/{uuid} in parallel for a list of package references.
 * Accepts either string IDs or `{ id, title }` objects.
 * Automatically resolves non-UUID package codes (e.g. "PKG-EA793") or titles via GET /packages/.
 * Returns a plain object keyed by BOTH the original ref ID (e.g. "PKG-EA793") and the real UUID.
 */
export async function fetchPackageDetailsMap(packageRefs = [], accessToken, signal) {
  if (!accessToken || !Array.isArray(packageRefs) || !packageRefs.length) return {};
  const headers = { Authorization: `Bearer ${accessToken}`, Accept: 'application/json' };

  const refs = [];
  const seenKeys = new Set();
  packageRefs.forEach((item) => {
    const id = String(typeof item === 'string' ? item : (item?.id || '')).trim();
    const title = typeof item === 'string' ? '' : cleanBackendText(item?.title || '');
    const key = id || normName(title);
    if (!key || seenKeys.has(key)) return;
    seenKeys.add(key);
    refs.push({ id, title });
  });
  if (!refs.length) return {};

  const needsLookup = refs.some((r) => !isUuid(r.id));
  let allPackages = [];
  if (needsLookup) {
    try {
      const listRes = await fetch(`${API_BASE_URL}/packages/`, { headers, signal });
      if (listRes.ok) {
        const payload = await listRes.json().catch(() => []);
        allPackages = Array.isArray(payload) ? payload : Array.isArray(payload?.items) ? payload.items : [];
      }
    } catch {
      allPackages = [];
    }
  }

  const resolvedMap = new Map(); // realUuid -> Set<aliasKey>
  refs.forEach(({ id, title }) => {
    let realUuid = isUuid(id) ? id : '';
    if (!realUuid && allPackages.length) {
      const upperId = id.toUpperCase();
      const normTitle = normName(title);
      const match = allPackages.find((p) => {
        if (!p?.id) return false;
        const pid = String(p.id);
        if (pid === id) return true;
        const pCode = String(p.package_code || p.code || '').trim().toUpperCase();
        if (upperId && pCode && pCode === upperId) return true;
        if (upperId && packageCodePrefix(pid) === upperId) return true;
        if (upperId && upperId.startsWith('PKG-') && pid.replace(/-/g, '').toUpperCase().startsWith(upperId.slice(4))) return true;
        if (normTitle && normName(p.title || p.name) === normTitle) return true;
        return false;
      });
      if (match?.id) realUuid = String(match.id);
    }
    if (!realUuid) return;
    if (!resolvedMap.has(realUuid)) resolvedMap.set(realUuid, new Set([realUuid]));
    if (id) resolvedMap.get(realUuid).add(id);
  });

  const detailEntries = await Promise.all(
    [...resolvedMap.entries()].map(async ([uuid, aliases]) => {
      try {
        const res = await fetch(`${API_BASE_URL}/packages/${encodeURIComponent(uuid)}`, { headers, signal });
        if (!res.ok) return [];
        const payload = await res.json().catch(() => null);
        const detail = payload?.data || payload;
        if (!detail) return [];
        return [...aliases].map((alias) => [alias, detail]);
      } catch {
        return [];
      }
    }),
  );

  return Object.fromEntries(detailEntries.flat());
}

function getPlanTranches(pkgDetail = null, fallbackTranches = []) {
  const detailPlan = Array.isArray(pkgDetail?.funding_plan) ? pkgDetail.funding_plan : [];
  const runtimeTranches = Array.isArray(fallbackTranches) ? fallbackTranches : [];
  const base = runtimeTranches.length ? runtimeTranches : detailPlan;
  if (!base.length) return [];

  const pkgFundAmount = toNum(pkgDetail?.fund_amount);
  return base.map((item, idx) => {
    const rawName = cleanBackendText(item?.tranche || item?.name || item?.title || '');
    const num = parseTrancheNum(item?.tranche_number ?? item?.number, rawName) ?? (idx + 1);
    const matchingDetail = detailPlan.find((d, dIdx) => {
      const dName = cleanBackendText(d?.tranche || d?.name || d?.title || '');
      const dNum = parseTrancheNum(d?.tranche_number ?? d?.number, dName) ?? (dIdx + 1);
      return dNum === num;
    }) || null;

    const sharePercentage = toNum(
      item?.share_percentage ?? item?.percentage ?? matchingDetail?.share_percentage ?? matchingDetail?.percentage,
    );
    const rawAmount = toNum(
      item?.amount ?? item?.amount_to_release ?? item?.release_amount ?? matchingDetail?.amount,
    );
    const amount = rawAmount > 0
      ? rawAmount
      : (sharePercentage > 0 && pkgFundAmount > 0 ? Math.round((pkgFundAmount * sharePercentage) / 100) : 0);
    const releasedAmount = toNum(item?.released_amount);
    const statusStr = String(item?.status || '').trim().toUpperCase();
    const passed = Boolean(
      item?.passed
      || ['DISBURSED', 'COMPLETED', 'RELEASED'].includes(statusStr)
      || (amount > 0 && releasedAmount >= amount),
    );
    const isCurrent = Boolean(
      item?.is_current
      || item?.current
      || ['CURRENT', 'IN_PROGRESS', 'ACTIVE'].includes(statusStr),
    );

    return {
      num,
      rawName: rawName || cleanBackendText(matchingDetail?.tranche || matchingDetail?.name || matchingDetail?.title || ''),
      sharePercentage,
      amount,
      releasedAmount,
      passed,
      isCurrent,
      passedAt: item?.passed_at || '',
      status: statusStr,
      raw: item,
    };
  }).sort((a, b) => a.num - b.num);
}

/**
 * Resolve the exact payout amount for a single disbursement transaction's tranche
 * (preventing backend package-total amounts from masquerading as a single tranche's payout).
 */
export function resolveTrancheAmount(tx, pkgDetail = null, fallbackTranches = []) {
  const txAmt = toNum(tx?.amount);
  const plan = getPlanTranches(pkgDetail, fallbackTranches);
  const num = parseTrancheNum(tx?.trancheNumber, tx?.trancheName, tx?.ref);
  const planItem = num != null ? plan.find((p) => p.num === num) : null;
  const milestoneAmt = toNum(tx?.linkedMilestone?.tranche_amount);
  const pkgFundAmount = toNum(pkgDetail?.fund_amount);

  if (plan.length > 1 && pkgFundAmount > 0 && txAmt >= pkgFundAmount) {
    if (milestoneAmt > 0 && milestoneAmt < pkgFundAmount) return milestoneAmt;
    if (planItem?.amount > 0 && planItem.amount < pkgFundAmount) return planItem.amount;
  }
  if (txAmt > 0) return txAmt;
  if (milestoneAmt > 0) return milestoneAmt;
  return planItem?.amount || 0;
}

/**
 * Build per-farmer rows for EACH tranche of a package so Disbursements shows the exact
 * amount given to each farmer for each individual tranche (never the total package amount).
 */
export function expandDisbursementRowsByFarmers(transactions = [], pkgDetail = null, fallbackTranches = []) {
  const pkgFarmers = extractPackageFarmers(pkgDetail);
  const plan = getPlanTranches(pkgDetail, fallbackTranches);
  const pkgFundAmount = toNum(pkgDetail?.fund_amount);

  const txByTranche = new Map();
  transactions.forEach((tx, idx) => {
    const num = parseTrancheNum(tx.trancheNumber, tx.trancheName, tx.ref);
    const tKey = num != null ? `num:${num}` : `lbl:${tx.exactTrancheLabel || idx}`;
    if (!txByTranche.has(tKey)) txByTranche.set(tKey, []);
    txByTranche.get(tKey).push({ ...tx, _trancheNum: num });
  });

  // Collect ordered tranches: union of funding plan tranches and any transaction tranches
  const trancheEntries = [];
  const seenKeys = new Set();

  plan.forEach((p) => {
    const tKey = `num:${p.num}`;
    seenKeys.add(tKey);
    trancheEntries.push({
      tKey,
      num: p.num,
      planItem: p,
      txs: txByTranche.get(tKey) || [],
    });
  });

  txByTranche.forEach((txs, tKey) => {
    if (seenKeys.has(tKey)) return;
    seenKeys.add(tKey);
    trancheEntries.push({
      tKey,
      num: txs[0]?._trancheNum ?? null,
      planItem: null,
      txs,
    });
  });

  trancheEntries.sort((a, b) => (a.num ?? 99) - (b.num ?? 99));

  const expanded = [];
  const allocSum = pkgFarmers.reduce((s, f) => s + f.allocatedAmount, 0);

  trancheEntries.forEach(({ tKey, num, planItem, txs }) => {
    const template = txs[0] || null;
    const exactLabel = template?.exactTrancheLabel && template.exactTrancheLabel !== '—'
      ? template.exactTrancheLabel
      : formatExactTranche(num, planItem?.rawName || template?.trancheName || '', pkgDetail, fallbackTranches);

    // Determine exact total amount for THIS single tranche
    const txSum = txs.reduce((s, t) => s + toNum(t.amount), 0);
    const milestoneAmt = toNum(txs.find((t) => t.linkedMilestone?.tranche_amount)?.linkedMilestone?.tranche_amount);
    let trancheTotal = 0;
    if (plan.length > 1 && pkgFundAmount > 0 && txSum >= pkgFundAmount) {
      if (milestoneAmt > 0 && milestoneAmt < pkgFundAmount) trancheTotal = milestoneAmt;
      else if (planItem?.amount > 0 && planItem.amount < pkgFundAmount) trancheTotal = planItem.amount;
      else trancheTotal = txSum;
    } else if (txSum > 0) {
      trancheTotal = txSum;
    } else if (milestoneAmt > 0) {
      trancheTotal = milestoneAmt;
    } else if (planItem?.amount > 0) {
      trancheTotal = planItem.amount;
    }

    const trancheStatus = template?.status
      || (planItem?.passed ? 'DISBURSED' : planItem?.isCurrent ? 'PENDING' : 'SCHEDULED');
    const trancheRef = template?.ref || '—';
    const trancheDate = template?.date || planItem?.passedAt || '';

    // If no package farmer list is available, emit the raw transaction rows with exact tranche amounts
    if (!pkgFarmers.length) {
      txs.forEach((tx) => {
        const rowAmt = txs.length === 1 ? trancheTotal : toNum(tx.amount);
        expanded.push({
          ...tx,
          displayKey: String(tx.id),
          exactTrancheLabel: exactLabel,
          amount: rowAmt,
          farmerLocation: '',
        });
      });
      return;
    }

    // If the backend already returned one row per farmer for this tranche AND their sum matches trancheTotal
    const distinctTxFarmers = new Set(txs.map((tx) => tx.farmerId || normName(tx.recipientName)));
    if (txs.length >= pkgFarmers.length && distinctTxFarmers.size >= pkgFarmers.length && Math.abs(txSum - trancheTotal) < 1) {
      txs.forEach((tx) => {
        const matched = pkgFarmers.find((f) => f.id === tx.farmerId || normName(f.name) === normName(tx.recipientName));
        expanded.push({
          ...tx,
          displayKey: String(tx.id),
          exactTrancheLabel: exactLabel,
          farmerLocation: matched?.location || '',
        });
      });
      return;
    }

    // Otherwise distribute THIS tranche's exact amount across ALL assigned farmers under the package
    let distributed = 0;
    pkgFarmers.forEach((farmer, idx) => {
      const isLast = idx === pkgFarmers.length - 1;
      let share = 0;
      if (trancheTotal > 0) {
        if (isLast) {
          share = Math.max(0, Math.round(trancheTotal - distributed));
        } else {
          const weight = allocSum > 0 ? (farmer.allocatedAmount / allocSum) : (1 / pkgFarmers.length);
          share = Math.round(trancheTotal * weight);
          distributed += share;
        }
      }
      expanded.push({
        ...(template || {}),
        id: template?.id || `${tKey}::${farmer.id}`,
        displayKey: `${template?.id || tKey}::${farmer.id}`,
        recipientName: farmer.name,
        farmerCode: farmer.code || '',
        farmerLocation: farmer.location || '',
        trancheNumber: num,
        exactTrancheLabel: exactLabel,
        amount: share,
        ref: trancheRef,
        date: trancheDate,
        status: trancheStatus,
      });
    });
  });

  return expanded;
}

/**
 * Extract all farmers assigned to a package from GET /packages/{id}.
 */
export function extractPackageFarmers(pkgDetail) {
  if (!pkgDetail || typeof pkgDetail !== 'object') return [];
  const raw = Array.isArray(pkgDetail.assigned_farmers) && pkgDetail.assigned_farmers.length
    ? pkgDetail.assigned_farmers
    : Array.isArray(pkgDetail.farmers)
      ? pkgDetail.farmers
      : [];
  const seen = new Set();
  const list = [];
  raw.forEach((f, idx) => {
    if (!f) return;
    const id = String(f.farmer_id || f.id || `pkg-farmer-${idx}`);
    const name = cleanBackendText(f.name || f.full_name || `${f.first_name || ''} ${f.last_name || ''}`.trim()) || 'Farmer';
    const dedupeKey = id || normName(name);
    if (seen.has(dedupeKey)) return;
    seen.add(dedupeKey);
    list.push({
      id,
      name,
      code: f.farmer_code || f.code || '',
      location: cleanBackendText(f.location || ''),
      allocatedAmount: toNum(f.allocated_amount),
      expectedRoi: toNum(f.expected_roi ?? pkgDetail.expected_roi),
      paybackDate: f.payback_date || pkgDetail.expected_payback_date || '',
      status: f.status || '',
    });
  });
  return list;
}

/**
 * Combine all farmers assigned to a package with farmers found in disbursement/settlement
 * transactions, and compute the exact amount meant for each farmer.
 */
export function buildFarmersBreakdown({
  pkgDetail = null,
  transactions = [],
  totalAmount = 0,
  getFarmerId = (tx) => tx.farmerId,
  getFarmerName = (tx) => tx.farmerName,
  getFarmerCode = (tx) => tx.farmerCode,
  getTxAmount = (tx) => tx.amount,
}) {
  const pkgFarmers = extractPackageFarmers(pkgDetail);
  const byKey = new Map();
  const keyByName = new Map();

  pkgFarmers.forEach((f) => {
    byKey.set(f.id, {
      id: f.id,
      name: f.name,
      code: f.code,
      location: f.location,
      allocatedAmount: f.allocatedAmount,
      txAmount: 0,
      txCount: 0,
      fromPackage: true,
    });
    if (f.name) keyByName.set(normName(f.name), f.id);
  });

  transactions.forEach((tx, idx) => {
    const rawId = String(getFarmerId(tx) || '').trim();
    const name = cleanBackendText(getFarmerName(tx)) || 'Farmer';
    const code = getFarmerCode(tx) || '';
    const amt = toNum(getTxAmount(tx));

    let matchKey = (rawId && byKey.has(rawId)) ? rawId : keyByName.get(normName(name));
    if (!matchKey) {
      matchKey = rawId || normName(name) || `tx-farmer-${idx}`;
      byKey.set(matchKey, {
        id: matchKey,
        name,
        code,
        location: '',
        allocatedAmount: 0,
        txAmount: 0,
        txCount: 0,
        fromPackage: false,
      });
      if (name) keyByName.set(normName(name), matchKey);
    }
    const entry = byKey.get(matchKey);
    if (!entry.code && code) entry.code = code;
    entry.txAmount += amt;
    entry.txCount += 1;
  });

  const rows = [...byKey.values()];
  if (!rows.length) return [];

  const pkgFundAmount = toNum(pkgDetail?.fund_amount);
  const sumAllocated = rows.reduce((s, r) => s + r.allocatedAmount, 0);
  const txTotal = rows.reduce((s, r) => s + r.txAmount, 0);
  const targetTotal = toNum(totalAmount) || txTotal;
  const allFarmersHaveTx = rows.every((r) => r.txCount > 0) && Math.abs(txTotal - targetTotal) < 1;

  // Fill in package allocation when backend did not specify per-farmer allocated_amount
  const withAlloc = rows.map((r) => ({
    ...r,
    allocatedAmount: r.allocatedAmount > 0
      ? r.allocatedAmount
      : (pkgFundAmount > 0 && sumAllocated === 0 ? Math.round(pkgFundAmount / rows.length) : r.allocatedAmount),
  }));

  if (allFarmersHaveTx) {
    return withAlloc.map((r) => ({
      ...r,
      amountMeant: r.txAmount,
    }));
  }

  // Distribute targetTotal proportionally across all farmers under the package
  const allocWeightSum = withAlloc.reduce((s, r) => s + r.allocatedAmount, 0);
  let distributed = 0;
  return withAlloc.map((r, idx) => {
    const isLast = idx === withAlloc.length - 1;
    let share = 0;
    if (targetTotal > 0) {
      if (isLast) {
        share = Math.max(0, Math.round(targetTotal - distributed));
      } else {
        const weight = allocWeightSum > 0 ? (r.allocatedAmount / allocWeightSum) : (1 / withAlloc.length);
        share = Math.round(targetTotal * weight);
        distributed += share;
      }
    }
    return {
      ...r,
      amountMeant: share,
    };
  });
}

/**
 * Parse a 1-based tranche number from numeric field, tranche name, or reference (e.g. DSB-T3-...).
 */
export function parseTrancheNum(rawNumber, rawName = '', ref = '') {
  if (rawNumber != null && rawNumber !== '' && Number.isFinite(Number(rawNumber)) && Number(rawNumber) > 0) {
    return Number(rawNumber);
  }
  const nameMatch = String(rawName || '').match(/(?:tranche|\bt)\s*[-_#:]?\s*(\d+)/i);
  if (nameMatch) return Number(nameMatch[1]);
  const refMatch = String(ref || '').match(/(?:^|[-_])T(\d+)(?:[-_]|$)/i);
  if (refMatch) return Number(refMatch[1]);
  return null;
}

function findPlanTranche(trancheNumber, pkgDetail, fallbackTranches = []) {
  if (trancheNumber == null) return null;
  const plan = getPlanTranches(pkgDetail, fallbackTranches);
  return plan.find((item) => item.num === Number(trancheNumber)) || null;
}

/**
 * Format an exact, clean tranche label such as "Tranche 3 · Harvest (25%)" or "Tranche 1 · Project preparation & planting (40%)".
 */
export function formatExactTranche(trancheNumber, rawName = '', pkgDetail = null, fallbackTranches = []) {
  const num = parseTrancheNum(trancheNumber, rawName);
  const planItem = findPlanTranche(num, pkgDetail, fallbackTranches);
  const candidateName = cleanBackendText(rawName || planItem?.rawName || '');
  // Strip redundant leading "Tranche 3", "T3", "T3 -", "Tranche 3:" prefix
  const stripped = candidateName
    .replace(/^(?:tranche\s*\d+|t\s*\d+)\s*[-:·•]?\s*/i, '')
    .trim();
  const pct = planItem?.sharePercentage > 0 ? `${planItem.sharePercentage}%` : '';

  if (num != null) {
    const base = stripped ? `Installment ${num} · ${stripped}` : `Installment ${num}`;
    return pct ? `${base} (${pct})` : base;
  }
  return candidateName || '—';
}

/**
 * Summarize the exact tranches represented by a package's disbursement transactions.
 */
export function summarizeGroupTranches(transactions = [], pkgDetail = null, fallbackTranches = []) {
  const seen = new Map();
  transactions.forEach((tx) => {
    const num = parseTrancheNum(tx.trancheNumber, tx.trancheName, tx.ref);
    const label = formatExactTranche(num, tx.trancheName, pkgDetail, fallbackTranches);
    if (!label || label === '—') return;
    const key = num != null ? `num:${num}` : `lbl:${label.toLowerCase()}`;
    if (!seen.has(key)) {
      seen.set(key, {
        num: num ?? 99,
        label,
        isPending: ['PENDING', 'REVIEWING'].includes(String(tx.status || '').toUpperCase()),
      });
    } else if (['PENDING', 'REVIEWING'].includes(String(tx.status || '').toUpperCase())) {
      seen.get(key).isPending = true;
    }
  });

  const sorted = [...seen.values()].sort((a, b) => a.num - b.num);
  const pending = sorted.filter((t) => t.isPending);
  const primary = pending[0] || sorted[sorted.length - 1] || null;
  const labels = sorted.map((t) => t.label);
  return {
    items: sorted,
    labels,
    primaryLabel: primary?.label || '—',
    summaryText: labels.length ? labels.join(', ') : '—',
  };
}
