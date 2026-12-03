import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Banknote, Check, Eye, X } from 'lucide-react';
import { useApp } from '../../context/AppContext.jsx';
import {
  Banner,
  Button,
  Card,
  CardHeader,
  DataTable,
  FilterSelect,
  InfoList,
  Modal,
  PageHeader,
  SearchInput,
  StatusPill,
  TextAreaField,
  TextField,
} from '../../components/ui/index.js';
import { API_BASE_URL, apiErrorMessage } from '../../utils/api.js';
import { formatDate, formatDateTime, formatNaira } from '../../utils/format.js';
import { ReasonDialog } from '../../components/adma/Dialogs.jsx';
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
import AdminDisbursementWallet from './AdminDisbursementWallet.jsx';
import '../../styles/pages/adma.css';

const PAGE_SIZE = 10;
const STATUS_OPTIONS = [
  { value: 'PENDING', label: 'Pending' },
  { value: 'REVIEWING', label: 'Under Review' },
  { value: 'DISBURSED', label: 'Disbursed' },
  { value: 'COMPLETED', label: 'Completed' },
  { value: 'REJECTED', label: 'Rejected' },
  { value: 'FAILED', label: 'Failed' },
];
const PACKAGE_TYPE_OPTIONS = [
  { value: 'CROP_FARMING', label: 'Crop Farming' },
  { value: 'FISHERY', label: 'Fishery' },
  { value: 'MIXED_FARMING', label: 'Mixed Farming' },
  { value: 'LIVESTOCK', label: 'Livestock' },
  { value: 'POULTRY', label: 'Poultry' },
  { value: 'CUSTOM', label: 'Custom' },
];

const isApprovableStatus = (status = '') => ['PENDING', 'REVIEWING'].includes(String(status || '').trim().toUpperCase());
const isPaidStatus = (status = '') => ['DISBURSED', 'COMPLETED'].includes(String(status || '').trim().toUpperCase());

function parseTrancheNumber(rawNumber, rawName, ref = '') {
  return parseTrancheNum(rawNumber, rawName, ref);
}

function milestonePriority(milestone) {
  const status = String(milestone?.status || '').trim().toUpperCase();
  if ((milestone?.is_approved || status === 'APPROVED') && !milestone?.is_disbursed) return 4;
  if (milestone?.is_approved || status === 'APPROVED') return 3;
  if (['PENDING', 'UNDER_REVIEW'].includes(status)) return 2;
  if (status === 'REJECTED') return 1;
  return 0;
}

function isMilestoneApproved(milestone) {
  if (!milestone) return false;
  const status = String(milestone.status || '').trim().toUpperCase();
  return Boolean(milestone.is_approved || status === 'APPROVED');
}

function mapDisbursement(item = {}) {
  const farmer = item.farmer || {};
  const pkg = item.package || {};
  const rawTrancheName = item.tranche_name || pkg.current_tranche || '';
  const refValue = item.transaction_reference || item.reference || '—';
  const trancheNum = parseTrancheNumber(item.tranche_number ?? pkg.tranche_number, rawTrancheName, refValue);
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
    trancheNumber: trancheNum,
    trancheName: cleanBackendText(rawTrancheName),
    milestoneId: item.milestone_id ? String(item.milestone_id) : '',
    amount: Number(item.amount) || 0,
    date: item.disbursement_date || item.date || item.created_at || '',
    ref: refValue,
    status: String(item.status || 'PENDING').trim().toUpperCase(),
    recordedBy: cleanBackendText(item.recorded_by_name || ''),
    notes: cleanBackendText(item.notes || ''),
  };
}

export default function Disbursements() {
  const { accessToken, toast } = useApp();

  const [rawItems, setRawItems] = useState([]);
  const [packageDetails, setPackageDetails] = useState({});
  const [milestones, setMilestones] = useState([]);
  const [search, setSearch] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [packageType, setPackageType] = useState('');
  const [listLoading, setListLoading] = useState(true);
  const [milestonesLoading, setMilestonesLoading] = useState(true);
  const [listError, setListError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  const [busyKey, setBusyKey] = useState('');
  const [actionError, setActionError] = useState('');
  const [actionBlockedMilestone, setActionBlockedMilestone] = useState(null);
  const [selectedPkgKey, setSelectedPkgKey] = useState(null);
  const [rejecting, setRejecting] = useState(null);

  // Approved milestones awaiting wallet payout
  const [payoutMilestone, setPayoutMilestone] = useState(null);
  const [payoutPreview, setPayoutPreview] = useState(null);
  const [payoutBusy, setPayoutBusy] = useState(false);
  const [payoutError, setPayoutError] = useState('');
  const [payoutNotes, setPayoutNotes] = useState('');
  const [bankCode, setBankCode] = useState('');

  useEffect(() => {
    const timer = setTimeout(() => {
      setSearchQuery(search.trim());
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    const controller = new AbortController();
    const loadDisbursements = async () => {
      setListLoading(true);
      setListError('');
      if (!accessToken) {
        setRawItems([]);
        setListError('Sign in with an admin account to view and approve disbursements.');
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
          if (statusFilter) query.set('status', statusFilter);
          if (packageType) query.set('package_type', packageType);
          const response = await fetch(`${API_BASE_URL}/disbursements?${query}`, {
            headers,
            cache: 'no-store',
            signal: controller.signal,
          });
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
    loadDisbursements();
    return () => controller.abort();
  }, [accessToken, searchQuery, statusFilter, packageType, reloadKey]);

  useEffect(() => {
    const controller = new AbortController();
    const loadMilestones = async () => {
      if (!accessToken) {
        setMilestones([]);
        setMilestonesLoading(false);
        return;
      }
      setMilestonesLoading(true);
      try {
        const headers = { Authorization: `Bearer ${accessToken}`, Accept: 'application/json' };
        const fetchAll = async (basePath) => {
          const collected = [];
          let page = 1;
          let totalPages = 1;
          while (page <= totalPages) {
            const response = await fetch(`${API_BASE_URL}${basePath}?page=${page}&page_size=100`, {
              headers,
              cache: 'no-store',
              signal: controller.signal,
            });
            const payload = await response.json().catch(() => ({}));
            if (!response.ok) {
              const err = new Error(apiErrorMessage(payload, 'Could not load milestones.'));
              err.status = response.status;
              throw err;
            }
            const body = payload.data || payload;
            const list = Array.isArray(body) ? body : Array.isArray(body.items) ? body.items : [];
            collected.push(...list);
            const reportedPages = Number(body.total_pages || body.pages || payload.total_pages || 0);
            const total = Number(body.total || payload.total || 0);
            totalPages = Math.max(page, reportedPages || Math.ceil(total / 100) || 1);
            page += 1;
          }
          return collected;
        };

        let all = [];
        try {
          all = await fetchAll('/admin/milestones');
        } catch (primaryError) {
          if (primaryError.name === 'AbortError') throw primaryError;
          if ([404, 405].includes(primaryError.status)) {
            all = await fetchAll('/admin/milestones/pending');
          } else {
            throw primaryError;
          }
        }
        if (!controller.signal.aborted) setMilestones(all);
      } catch (error) {
        if (error.name !== 'AbortError') setMilestones([]);
      } finally {
        if (!controller.signal.aborted) setMilestonesLoading(false);
      }
    };
    loadMilestones();
    return () => controller.abort();
  }, [accessToken, reloadKey]);

  const { milestoneById, milestoneByPkgTranche, readyMilestones } = useMemo(() => {
    const byId = new Map();
    const byPkgTranche = new Map();
    const ready = [];
    milestones.forEach((m) => {
      if (!m?.id) return;
      byId.set(String(m.id), m);
      const pkgKeys = [m.package_id, m.package_code].map((v) => String(v || '').trim()).filter(Boolean);
      const trancheNum = parseTrancheNumber(m.tranche_number, m.tranche_name);
      if (pkgKeys.length && trancheNum != null) {
        pkgKeys.forEach((pkgKey) => {
          const key = `${pkgKey}:${trancheNum}`;
          const existing = byPkgTranche.get(key);
          if (
            !existing
            || milestonePriority(m) > milestonePriority(existing)
            || (milestonePriority(m) === milestonePriority(existing) && String(m.created_at || '') > String(existing.created_at || ''))
          ) {
            byPkgTranche.set(key, m);
          }
        });
      }
      if (isMilestoneApproved(m) && !m.is_disbursed) {
        ready.push(m);
      }
    });
    return { milestoneById: byId, milestoneByPkgTranche: byPkgTranche, readyMilestones: ready };
  }, [milestones]);

  // Filter out next-tranche (> 1) disbursements whose milestone has not yet been submitted,
  // then group by package so the main table shows ONE total disbursement row per package.
  const packageGroups = useMemo(() => {
    const groups = new Map();

    rawItems.forEach((row) => {
      const needsMilestone = row.trancheNumber != null && row.trancheNumber > 1;
      const linkedMilestone = (row.milestoneId && milestoneById.get(row.milestoneId))
        || (row.packageId && row.trancheNumber != null ? milestoneByPkgTranche.get(`${row.packageId}:${row.trancheNumber}`) : null)
        || null;
      if (needsMilestone && !isPaidStatus(row.status) && !linkedMilestone) {
        return;
      }

      const milestoneApproved = !needsMilestone || isMilestoneApproved(linkedMilestone);
      const milestoneStatus = linkedMilestone ? String(linkedMilestone.status || 'PENDING').trim().toUpperCase() : '';
      const enriched = {
        ...row,
        needsMilestone,
        linkedMilestone,
        milestoneApproved,
        milestoneStatus,
        canApprove: isApprovableStatus(row.status) && milestoneApproved,
      };

      const pkgKey = row.packageId || row.pkgName || row.id;
      if (!groups.has(pkgKey)) {
        groups.set(pkgKey, {
          key: pkgKey,
          packageId: row.packageId,
          pkgName: row.pkgName,
          pkgCategory: row.pkgCategory,
          totalAmount: 0,
          disbursedAmount: 0,
          pendingAmount: 0,
          latestDate: row.date,
          farmerIds: new Set(),
          tranches: new Set(),
          transactions: [],
        });
      }
      const g = groups.get(pkgKey);
      g.totalAmount += enriched.amount;
      if (isPaidStatus(enriched.status)) g.disbursedAmount += enriched.amount;
      if (isApprovableStatus(enriched.status)) g.pendingAmount += enriched.amount;
      if (enriched.date && (!g.latestDate || enriched.date > g.latestDate)) g.latestDate = enriched.date;
      g.farmerIds.add(enriched.farmerId || enriched.recipientName);
      if (enriched.trancheNumber != null) g.tranches.add(enriched.trancheNumber);
      g.transactions.push(enriched);
    });

    return [...groups.values()].map((g) => {
      const pkgDetail = g.packageId ? packageDetails[g.packageId] || null : null;
      const pkgTranches = Array.isArray(g.transactions[0]?.pkg?.tranches) ? g.transactions[0].pkg.tranches : [];
      const sortedTransactions = [...g.transactions]
        .map((tx) => ({
          ...tx,
          exactTrancheLabel: formatExactTranche(tx.trancheNumber, tx.trancheName, pkgDetail, pkgTranches),
        }))
        .sort(
          (a, b) => (a.trancheNumber || 99) - (b.trancheNumber || 99) || String(b.date || '').localeCompare(String(a.date || '')),
        );

      const approvableRows = sortedTransactions.filter((t) => isApprovableStatus(t.status));
      const readyToApproveRows = approvableRows.filter((t) => t.canApprove);
      const blockedMilestoneRow = approvableRows.find((t) => !t.milestoneApproved && t.linkedMilestone);
      const allPaid = sortedTransactions.length > 0 && sortedTransactions.every((t) => isPaidStatus(t.status));
      const allRejected = sortedTransactions.length > 0 && sortedTransactions.every((t) => t.status === 'REJECTED');
      const status = allPaid
        ? 'DISBURSED'
        : allRejected
          ? 'REJECTED'
          : readyToApproveRows.length > 0
            ? 'PENDING'
            : approvableRows.length > 0
              ? 'REVIEWING'
              : g.disbursedAmount > 0
                ? 'DISBURSED'
                : sortedTransactions[0]?.status || 'PENDING';

      const trancheSummary = summarizeGroupTranches(sortedTransactions, pkgDetail, pkgTranches);
      const farmers = buildFarmersBreakdown({
        pkgDetail,
        transactions: sortedTransactions,
        totalAmount: g.totalAmount,
        getFarmerId: (tx) => tx.farmerId,
        getFarmerName: (tx) => tx.recipientName,
        getFarmerCode: (tx) => tx.farmerCode,
        getTxAmount: (tx) => tx.amount,
      });

      const displayTransactions = expandDisbursementRowsByFarmers(sortedTransactions, pkgDetail, pkgTranches);
      const exactPendingAmount = approvableRows.reduce(
        (sum, tx) => sum + resolveTrancheAmount(tx, pkgDetail, pkgTranches),
        0,
      );
      const exactReadyAmount = readyToApproveRows.reduce(
        (sum, tx) => sum + resolveTrancheAmount(tx, pkgDetail, pkgTranches),
        0,
      );
      const exactDisbursedAmount = displayTransactions
        .filter((tx) => isPaidStatus(tx.status))
        .reduce((sum, tx) => sum + (Number(tx.amount) || 0), 0);
      const exactTotalAmount = displayTransactions.reduce((sum, tx) => sum + (Number(tx.amount) || 0), 0) || g.totalAmount;

      return {
        ...g,
        pkgDetail,
        farmers,
        farmersCount: farmers.length || g.farmerIds.size,
        tranchesCount: trancheSummary.items.length || g.tranches.size,
        tranchePrimaryLabel: trancheSummary.primaryLabel,
        trancheSummaryText: trancheSummary.summaryText,
        trancheLabels: trancheSummary.labels,
        totalAmount: exactTotalAmount,
        disbursedAmount: exactDisbursedAmount || g.disbursedAmount,
        pendingAmount: exactPendingAmount,
        readyAmount: exactReadyAmount,
        approvableRows,
        readyToApproveRows,
        blockedMilestoneRow,
        status,
        transactions: sortedTransactions,
        displayTransactions,
      };
    });
  }, [rawItems, milestoneById, milestoneByPkgTranche, packageDetails]);

  const selectedGroup = useMemo(
    () => packageGroups.find((g) => g.key === selectedPkgKey) || null,
    [packageGroups, selectedPkgKey],
  );

  const updateDisbursementsStatus = async (rows, nextStatus, notes = null) => {
    const targets = rows.filter((r) => r?.id);
    if (!targets.length || !accessToken || busyKey) return;
    setActionError('');
    setActionBlockedMilestone(null);
    if (nextStatus === 'DISBURSED' && targets.some((r) => !r.milestoneApproved)) {
      const msg = 'Review and approve the linked milestone before approving this disbursement.';
      setActionError(msg);
      toast(msg, 'error');
      return;
    }
    setBusyKey(`${nextStatus}:${targets[0].id}`);
    try {
      const authHeaders = {
        Authorization: `Bearer ${accessToken}`,
        Accept: 'application/json',
        'Content-Type': 'application/json',
      };
      const handledDisbursementIds = new Set();
      let lastPaystackRef = '';

      if (nextStatus === 'DISBURSED') {
        const milestoneGroups = new Map();
        targets.forEach((row) => {
          const milestone = row.linkedMilestone || null;
          const milestoneId = String(milestone?.id || row.milestoneId || '').trim();
          if (milestoneId) {
            if (!milestoneGroups.has(milestoneId)) {
              milestoneGroups.set(milestoneId, { milestoneId, milestone, rows: [] });
            }
            milestoneGroups.get(milestoneId).rows.push(row);
          }
        });

        for (const { milestoneId, milestone, rows: groupRows } of milestoneGroups.values()) {
          let defaultBankCode = null;
          let previewData = null;
          let alreadyDisbursed = false;
          try {
            const previewRes = await fetch(`${API_BASE_URL}/admin/disbursements/wallet/payout-preview/${encodeURIComponent(milestoneId)}`, {
              headers: { Authorization: `Bearer ${accessToken}`, Accept: 'application/json' },
              cache: 'no-store',
            });
            const previewPayload = await previewRes.json().catch(() => ({}));
            if (previewRes.ok) {
              previewData = previewPayload.data || previewPayload;
              defaultBankCode = previewData?.payout_details?.bank_code || previewData?.bank_code || null;
              if (previewData?.is_disbursed === true) {
                alreadyDisbursed = true;
              } else if (previewData && previewData.can_disburse === false) {
                const milestoneObj = milestone || {
                  id: milestoneId,
                  title: groupRows[0]?.exactTrancheLabel || groupRows[0]?.trancheName || 'Milestone',
                  package_title: groupRows[0]?.pkgName || 'Package',
                  tranche_name: groupRows[0]?.trancheName || '',
                  tranche_amount: groupRows.reduce((s, r) => s + r.amount, 0),
                };
                const blockMsg = cleanBackendText(previewData.blocking_reason)
                  || 'This milestone payout is blocked. Review the wallet balance and cooperative bank details below.';
                setSelectedPkgKey(null);
                setPayoutMilestone(milestoneObj);
                setPayoutPreview(previewData);
                setPayoutError('');
                setPayoutNotes('');
                setBankCode('');
                setActionBlockedMilestone(milestoneObj);
                setActionError(blockMsg);
                toast(blockMsg, 'error');
                return;
              }
            }
          } catch {
            // If payout-preview is unavailable, proceed to the disburse endpoint directly.
          }

          if (alreadyDisbursed) {
            // Milestone is already marked disbursed on the backend; try syncing any leftover disbursement status below.
            continue;
          }

          const body = JSON.stringify({
            notes: notes?.trim() || null,
            bank_code: defaultBankCode,
          });
          let disburseRes = await fetch(`${API_BASE_URL}/admin/disbursements/wallet/disburse/${encodeURIComponent(milestoneId)}`, {
            method: 'POST',
            headers: authHeaders,
            body,
          });
          if ([404, 405].includes(disburseRes.status)) {
            disburseRes = await fetch(`${API_BASE_URL}/admin/milestones/${encodeURIComponent(milestoneId)}/disburse`, {
              method: 'POST',
              headers: authHeaders,
              body,
            });
          }
          const disbursePayload = await disburseRes.json().catch(() => ({}));
          const payloadStatus = String(disbursePayload?.status || '').trim().toLowerCase();
          const transferStatus = String(disbursePayload?.transfer_status || '').trim().toLowerCase();
          if (!disburseRes.ok || ['failed', 'error', 'rejected'].includes(payloadStatus) || transferStatus === 'failed') {
            const milestoneObj = milestone || {
              id: milestoneId,
              title: groupRows[0]?.exactTrancheLabel || groupRows[0]?.trancheName || 'Milestone',
              package_title: groupRows[0]?.pkgName || 'Package',
              tranche_name: groupRows[0]?.trancheName || '',
              tranche_amount: groupRows.reduce((s, r) => s + r.amount, 0),
            };
            const errMsg = apiErrorMessage(disbursePayload, `Could not disburse this milestone tranche (${disburseRes.status}).`);
            setActionBlockedMilestone(milestoneObj);
            if (previewData) {
              setSelectedPkgKey(null);
              setPayoutMilestone(milestoneObj);
              setPayoutPreview(previewData);
              setPayoutError(errMsg);
              setPayoutNotes('');
              setBankCode('');
            }
            throw new Error(errMsg);
          }
          if (disbursePayload?.paystack_reference) lastPaystackRef = disbursePayload.paystack_reference;
          if (Array.isArray(disbursePayload?.disbursement_ids) && disbursePayload.disbursement_ids.length > 0) {
            disbursePayload.disbursement_ids.forEach((id) => handledDisbursementIds.add(String(id)));
          } else if (disbursePayload?.milestone?.is_disbursed) {
            groupRows.forEach((r) => handledDisbursementIds.add(String(r.id)));
          }
        }
      }

      for (const row of targets) {
        if (handledDisbursementIds.has(String(row.id))) continue;
        const response = await fetch(`${API_BASE_URL}/disbursements/${encodeURIComponent(row.id)}/status`, {
          method: 'PATCH',
          headers: authHeaders,
          body: JSON.stringify({ status: nextStatus, notes: notes?.trim() || null }),
        });
        const payload = await response.json().catch(() => null);
        if (!response.ok) throw new Error(apiErrorMessage(payload, `Could not update disbursement (${response.status}).`));
        let effectiveStatus = String(payload?.status || payload?.data?.status || '').trim().toUpperCase();
        if (['FAILED', 'ERROR'].includes(effectiveStatus)) {
          throw new Error(apiErrorMessage(payload, 'The server rejected this disbursement update.'));
        }
        if (nextStatus === 'DISBURSED' && !['DISBURSED', 'COMPLETED'].includes(effectiveStatus)) {
          try {
            const verifyRes = await fetch(`${API_BASE_URL}/disbursements/${encodeURIComponent(row.id)}`, {
              headers: { Authorization: `Bearer ${accessToken}`, Accept: 'application/json' },
              cache: 'no-store',
            });
            const verifyPayload = await verifyRes.json().catch(() => null);
            if (verifyRes.ok && verifyPayload) {
              effectiveStatus = String(verifyPayload?.status || verifyPayload?.data?.status || effectiveStatus).trim().toUpperCase();
            }
          } catch {
            // ignore verification fetch error
          }
        }
        if (nextStatus === 'DISBURSED' && ['PENDING', 'REVIEWING'].includes(effectiveStatus)) {
          const reason = payload?.message || payload?.detail;
          throw new Error(
            reason
              ? `${cleanBackendText(reason)} (disbursement status remained ${formatPackageStatus(effectiveStatus)}).`
              : `The server returned 200 OK for PATCH /disbursements/${row.id}/status, but the disbursement stayed ${formatPackageStatus(effectiveStatus)} and funds were not disbursed. Check the backend disbursement/milestone payout state.`,
          );
        }
      }

      setRejecting(null);
      setSelectedPkgKey(null);
      setReloadKey((key) => key + 1);
      toast(
        nextStatus === 'DISBURSED'
          ? `Approved and disbursed ${targets.length} ${targets.length === 1 ? 'disbursement' : 'disbursements'}${lastPaystackRef ? ` (${lastPaystackRef})` : ''}.`
          : `Rejected ${targets.length} ${targets.length === 1 ? 'disbursement' : 'disbursements'}.`,
      );
    } catch (error) {
      const msg = error.message || 'Could not update disbursement status.';
      setActionError(msg);
      toast(msg, 'error');
    } finally {
      setBusyKey('');
    }
  };

  const openMilestonePayout = async (milestone) => {
    setPayoutMilestone(milestone);
    setPayoutPreview(null);
    setPayoutError('');
    setPayoutNotes('');
    setBankCode('');
    setPayoutBusy(true);
    try {
      const response = await fetch(`${API_BASE_URL}/admin/disbursements/wallet/payout-preview/${encodeURIComponent(milestone.id)}`, {
        headers: { Authorization: `Bearer ${accessToken}`, Accept: 'application/json' },
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(apiErrorMessage(payload, 'Could not load payout preview.'));
      setPayoutPreview(payload.data || payload);
    } catch (error) {
      setPayoutError(error.message || 'Could not load payout preview.');
    } finally {
      setPayoutBusy(false);
    }
  };

  const canSendPayout = Boolean(
    payoutPreview?.can_disburse
    || (bankCode.trim() && payoutPreview?.has_sufficient_balance !== false && !payoutPreview?.is_disbursed),
  );

  const sendMilestonePayout = async () => {
    if (!payoutMilestone || !canSendPayout) return;
    setPayoutBusy(true);
    setPayoutError('');
    try {
      const defaultBankCode = payoutPreview.payout_details?.bank_code || payoutPreview.bank_code || null;
      const response = await fetch(`${API_BASE_URL}/admin/disbursements/wallet/disburse/${encodeURIComponent(payoutMilestone.id)}`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          Accept: 'application/json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          notes: payoutNotes.trim() || null,
          bank_code: bankCode.trim() || defaultBankCode,
        }),
      });
      const payload = await response.json().catch(() => ({}));
      const payloadStatus = String(payload?.status || '').trim().toLowerCase();
      const transferStatus = String(payload?.transfer_status || '').trim().toLowerCase();
      if (!response.ok || ['failed', 'error', 'rejected'].includes(payloadStatus) || transferStatus === 'failed') {
        throw new Error(apiErrorMessage(payload, 'Could not disburse this tranche.'));
      }
      setPayoutMilestone(null);
      setPayoutPreview(null);
      setActionError('');
      setActionBlockedMilestone(null);
      setReloadKey((key) => key + 1);
      toast(`Disbursement sent${payload.paystack_reference ? ` (${payload.paystack_reference})` : ''}.`);
    } catch (error) {
      setPayoutError(error.message || 'Could not disburse this tranche.');
    } finally {
      setPayoutBusy(false);
    }
  };

  const resetFilters = () => {
    setSearch('');
    setSearchQuery('');
    setStatusFilter('');
    setPackageType('');
  };

  const columns = [
    {
      key: 'pkgName',
      header: 'Package',
      sortable: true,
      render: (group) => (
        <div>
          <div className="strong">{group.pkgName}</div>
          <div className="cell-sub">{group.pkgCategory ? formatCategory(group.pkgCategory) : '—'}</div>
          {group.blockedMilestoneRow?.linkedMilestone && (
            <div className="cell-sub" style={{ marginTop: 4 }}>
              Milestone awaiting approval ·{' '}
              <Link to={`/admin/milestones/${group.blockedMilestoneRow.linkedMilestone.id}`} onClick={(event) => event.stopPropagation()}>
                Review milestone
              </Link>
            </div>
          )}
        </div>
      ),
    },
    {
      key: 'tranchePrimaryLabel',
      header: 'Tranche',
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
      key: 'farmersCount',
      header: 'Farmers',
      render: (group) => (
        <div>
          <div className="strong">{group.farmersCount} {group.farmersCount === 1 ? 'farmer' : 'farmers'}</div>
          <div className="cell-sub">
            {group.transactions.length} {group.transactions.length === 1 ? 'transaction' : 'transactions'}
          </div>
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
          <strong className="adma-nowrap">{formatNaira(group.totalAmount)}</strong>
          {group.pendingAmount > 0 && (
            <div className="cell-sub">{formatNaira(group.pendingAmount)} pending</div>
          )}
        </div>
      ),
    },
    {
      key: 'latestDate',
      header: 'Latest date',
      sortable: true,
      render: (group) => (group.latestDate ? formatDate(group.latestDate) : '—'),
    },
    {
      key: 'status',
      header: 'Status',
      render: (group) => <StatusPill>{formatPackageStatus(group.status)}</StatusPill>,
    },
    {
      key: 'actions',
      header: 'Action',
      align: 'right',
      render: (group) => {
        const hasApprovable = group.approvableRows.length > 0;
        const canApproveNow = group.readyToApproveRows.length > 0;
        return (
          <div className="row-wrap" style={{ justifyContent: 'flex-end', gap: 6 }}>
            {hasApprovable && (
              <>
                <Button
                  size="sm"
                  loading={Boolean(busyKey && group.readyToApproveRows[0] && busyKey === `DISBURSED:${group.readyToApproveRows[0].id}`)}
                  disabled={Boolean(busyKey) || !canApproveNow}
                  title={!canApproveNow ? 'Approve the submitted milestone first before approving this disbursement.' : undefined}
                  onClick={(event) => {
                    event.stopPropagation();
                    updateDisbursementsStatus(group.readyToApproveRows, 'DISBURSED');
                  }}
                >
                  <Check size={14} />Approve
                </Button>
                <Button
                  size="sm"
                  variant="danger-outline"
                  disabled={Boolean(busyKey)}
                  onClick={(event) => {
                    event.stopPropagation();
                    setRejecting({
                      rows: group.approvableRows,
                      title: group.pkgName,
                      amount: group.pendingAmount,
                    });
                  }}
                >
                  <X size={14} />Reject
                </Button>
              </>
            )}
            <Button
              size="sm"
              variant="outline"
              onClick={(event) => {
                event.stopPropagation();
                setActionError('');
                setActionBlockedMilestone(null);
                setSelectedPkgKey(group.key);
              }}
            >
              <Eye size={14} />View
            </Button>
          </div>
        );
      },
    },
  ];

  const previewPayout = payoutPreview?.payout_details || {};
  const tableLoading = listLoading || milestonesLoading;

  return (
    <div className="page adma-page">
      <PageHeader
        title="Disbursements"
        subtitle="Track the disbursement wallet and approve total package disbursements. Open any package to view individual tranche and farmer transactions."
      />

      <AdminDisbursementWallet refreshKey={reloadKey}>
        {readyMilestones.length > 0 && (
        <Card>
          <CardHeader
            title={`Approved milestones ready for payout (${readyMilestones.length})`}
            subtitle="Approve and send tranche payouts directly from the disbursement wallet."
          />
          <DataTable
            rows={readyMilestones}
            rowKey="id"
            bare
            hideFooter
            pageSize={10}
            columns={[
              {
                key: 'title',
                header: 'Milestone',
                render: (item) => (
                  <div>
                    <div className="strong">{cleanBackendText(item.title) || 'Milestone'}</div>
                    <div className="cell-sub">{cleanBackendText(item.package_title) || 'Package'}</div>
                  </div>
                ),
              },
              {
                key: 'cooperative_name',
                header: 'Cooperative',
                render: (item) => cleanBackendText(item.cooperative_name) || '—',
              },
              {
                key: 'tranche',
                header: 'Tranche',
                render: (item) => [item.tranche_number != null ? `Tranche ${item.tranche_number}` : '', cleanBackendText(item.tranche_name)].filter(Boolean).join(' · ') || '—',
              },
              {
                key: 'tranche_amount',
                header: 'Amount',
                align: 'right',
                render: (item) => <strong>{formatNaira(item.tranche_amount)}</strong>,
              },
              {
                key: 'action',
                header: '',
                align: 'right',
                render: (item) => (
                  <Button size="sm" onClick={() => openMilestonePayout(item)}>
                    <Banknote size={14} />Approve &amp; disburse
                  </Button>
                ),
              },
            ]}
          />
        </Card>
      )}

      <Card>
        <CardHeader
          title="Disbursement approvals"
          subtitle="Total disbursement per package. Click View to inspect individual tranche and farmer transactions. Next tranches appear once their milestone is submitted and can only be approved after milestone approval."
        />
        {listError && (
          <Banner tone="danger" title="Disbursements unavailable">
            {listError}{' '}
            <Button size="sm" variant="outline" onClick={() => setReloadKey((key) => key + 1)}>Try again</Button>
          </Banner>
        )}
        {actionError && !selectedGroup && (
          <Banner tone="danger" title="Disbursement action failed">
            {actionError}
            {actionBlockedMilestone && (
              <>
                {' '}
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => openMilestonePayout(actionBlockedMilestone)}
                >
                  Open payout details
                </Button>
              </>
            )}
          </Banner>
        )}
        <div className="table-toolbar">
          <div className="row-wrap grow">
            <SearchInput
              value={search}
              onChange={setSearch}
              placeholder="Search package, farmer or reference"
            />
          </div>
          <div className="table-toolbar__filters">
            <FilterSelect
              label="Filter by status"
              value={statusFilter}
              onChange={setStatusFilter}
              allLabel="All statuses"
              options={STATUS_OPTIONS}
            />
            <FilterSelect
              label="Filter by package category"
              value={packageType}
              onChange={setPackageType}
              allLabel="All categories"
              options={PACKAGE_TYPE_OPTIONS}
            />
            {(search || statusFilter || packageType) && (
              <Button variant="outline" size="sm" onClick={resetFilters}>Clear</Button>
            )}
          </div>
        </div>
        <DataTable
          columns={columns}
          rows={packageGroups}
          loading={tableLoading}
          bare
          rowKey="key"
          pageSize={PAGE_SIZE}
          totalLabel="packages"
          emptyTitle="No disbursements ready to show"
          emptyText={search || statusFilter || packageType ? 'Try clearing your search or filters.' : 'Disbursements will appear here once tranches are requested or milestones are submitted.'}
          onRowClick={(group) => {
            setActionError('');
            setActionBlockedMilestone(null);
            setSelectedPkgKey(group.key);
          }}
        />
      </Card>
      </AdminDisbursementWallet>

      <Modal
        open={Boolean(selectedGroup)}
        wide
        onClose={() => !busyKey && setSelectedPkgKey(null)}
        title={selectedGroup ? `${selectedGroup.pkgName} · disbursement details` : 'Disbursement details'}
        footer={selectedGroup && selectedGroup.approvableRows.length > 0 ? (
          <>
            <Button variant="outline" disabled={Boolean(busyKey)} onClick={() => setSelectedPkgKey(null)}>Close</Button>
            <Button
              variant="danger-outline"
              disabled={Boolean(busyKey)}
              onClick={() => setRejecting({ rows: selectedGroup.approvableRows, title: selectedGroup.pkgName, amount: selectedGroup.pendingAmount })}
            >
              <X size={14} />Reject pending
            </Button>
            <Button
              loading={Boolean(busyKey)}
              disabled={Boolean(busyKey) || selectedGroup.readyToApproveRows.length === 0}
              onClick={() => updateDisbursementsStatus(selectedGroup.readyToApproveRows, 'DISBURSED')}
            >
              <Check size={14} />Approve ready ({formatNaira(selectedGroup.readyAmount)})
            </Button>
          </>
        ) : (
          <Button variant="outline" onClick={() => setSelectedPkgKey(null)}>Close</Button>
        )}
      >
        {selectedGroup && (
          <div className="stack">
            {actionError && (
              <Banner tone="danger" title="Could not approve disbursement">
                {actionError}
                {actionBlockedMilestone && (
                  <>
                    {' '}
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setSelectedPkgKey(null);
                        openMilestonePayout(actionBlockedMilestone);
                      }}
                    >
                      Open payout details
                    </Button>
                  </>
                )}
              </Banner>
            )}
            {selectedGroup.blockedMilestoneRow?.linkedMilestone && (
              <Banner tone="warn" title="Milestone approval required for pending tranche">
                One or more next-tranche disbursements cannot be approved until the submitted milestone is reviewed and approved.{' '}
                <Link to={`/admin/milestones/${selectedGroup.blockedMilestoneRow.linkedMilestone.id}`} className="strong">
                  Review milestone
                </Link>
              </Banner>
            )}
            <section className="stack-sm">
              <h3 className="adma-minor">Package disbursement summary</h3>
              <InfoList
                compact
                items={[
                  ['Package', selectedGroup.pkgName],
                  ...(selectedGroup.pkgCategory ? [['Category', formatCategory(selectedGroup.pkgCategory)]] : []),
                  ['Tranche', <strong key="tr">{selectedGroup.trancheSummaryText}</strong>],
                  ['Status', <StatusPill key="st">{formatPackageStatus(selectedGroup.status)}</StatusPill>],
                  ['Total disbursement amount', <strong key="tot">{formatNaira(selectedGroup.totalAmount)}</strong>],
                  ['Amount disbursed', formatNaira(selectedGroup.disbursedAmount)],
                  ...(selectedGroup.pendingAmount > 0 ? [['Amount pending approval', formatNaira(selectedGroup.pendingAmount)]] : []),
                  ['Farmers under package', `${selectedGroup.farmersCount} ${selectedGroup.farmersCount === 1 ? 'farmer' : 'farmers'}`],
                  ['Individual transactions', `${selectedGroup.displayTransactions.length} ${selectedGroup.displayTransactions.length === 1 ? 'entry' : 'entries'}`],
                ]}
              />
            </section>

            <section className="stack-sm">
              <h3 className="adma-minor">Per-farmer tranche payouts ({selectedGroup.displayTransactions.length})</h3>
              <div className="table-wrap" style={{ border: '1px solid var(--grey-200)', borderRadius: 10, background: 'var(--white)' }}>
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Farmer</th>
                      <th>Tranche</th>
                      <th>Reference &amp; date</th>
                      <th style={{ textAlign: 'right' }}>Tranche amount</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {selectedGroup.displayTransactions.map((tx) => (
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
          </div>
        )}
      </Modal>

      <ReasonDialog
        open={Boolean(rejecting)}
        onClose={() => !busyKey && setRejecting(null)}
        onConfirm={(note) => updateDisbursementsStatus(rejecting.rows, 'REJECTED', note)}
        title={rejecting ? `Reject pending disbursements for ${rejecting.title}?` : 'Reject disbursements?'}
        message="This marks the pending disbursement transactions as rejected."
        summary={rejecting ? [
          ['Package', rejecting.title],
          ['Transactions', String(rejecting.rows.length)],
          ['Amount', formatNaira(rejecting.amount)],
        ] : null}
        label="Reason for rejection"
        placeholder="Explain why these disbursements are rejected (optional)."
        required={false}
        minLength={0}
        confirmLabel="Reject disbursements"
      />

      <Modal
        open={Boolean(payoutMilestone)}
        wide
        onClose={() => !payoutBusy && setPayoutMilestone(null)}
        title="Approve &amp; disburse tranche payout"
        footer={(
          <>
            <Button variant="outline" disabled={payoutBusy} onClick={() => setPayoutMilestone(null)}>Cancel</Button>
            <Button loading={payoutBusy} disabled={!canSendPayout} onClick={sendMilestonePayout}>
              <Banknote size={16} />Send payout
            </Button>
          </>
        )}
      >
        <div className="stack">
          {payoutError && <Banner tone="danger" title="Payout unavailable">{payoutError}</Banner>}
          {payoutBusy && !payoutPreview && <p className="small muted">Loading payout preview...</p>}
          {payoutPreview && (
            <>
              <InfoList
                compact
                items={[
                  ['Cooperative', cleanBackendText(previewPayout.cooperative_name || payoutMilestone?.cooperative_name) || 'Not provided'],
                  ['Package', cleanBackendText(payoutPreview.package_title || payoutMilestone?.package_title) || 'Not provided'],
                  ['Tranche', cleanBackendText(previewPayout.tranche_name || payoutMilestone?.tranche_name) || 'Not provided'],
                  ['Amount', formatNaira(previewPayout.tranche_amount ?? payoutMilestone?.tranche_amount)],
                  ['Account name', cleanBackendText(previewPayout.account_name) || 'Not provided'],
                  ['Bank', cleanBackendText(previewPayout.bank_name) || 'Not provided'],
                  ['Account number', previewPayout.account_number || 'Not provided'],
                  ['Wallet available balance', formatNaira(payoutPreview.wallet_available_balance)],
                  ...(payoutPreview.package_funded_balance != null ? [['Package funded balance', formatNaira(payoutPreview.package_funded_balance)]] : []),
                  ['Can disburse', payoutPreview.can_disburse ? 'Yes' : 'No'],
                ]}
              />
              {payoutPreview.blocking_reason && (
                <Banner tone="warn" title="Payout blocked">{cleanBackendText(payoutPreview.blocking_reason)}</Banner>
              )}
              <TextField
                label="Bank code override"
                optional
                value={bankCode}
                onChange={(event) => setBankCode(event.target.value)}
                placeholder={previewPayout.bank_code || 'Optional'}
              />
              <TextAreaField
                label="Payout note"
                optional
                value={payoutNotes}
                onChange={(event) => setPayoutNotes(event.target.value)}
                placeholder="Optional note for this disbursement"
              />
            </>
          )}
        </div>
      </Modal>
    </div>
  );
}
