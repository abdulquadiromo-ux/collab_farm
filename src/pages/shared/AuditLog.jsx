import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Clock, Database, Download, Eye, Layers, RefreshCw, RotateCcw,
  ScrollText, SearchX, SlidersHorizontal, Sparkles, CheckCircle2,
} from 'lucide-react';
import '../../styles/pages/shr.css';
import { useApp } from '../../context/AppContext.jsx';
import {
  Avatar, Banner, Button, EmptyState, FilterSelect, InfoList,
  KpiCard, Modal, PageHeader, Pagination, SearchInput, Skeleton, StatusPill,
} from '../../components/ui/index.js';
import { RolePill } from '../../components/shr/ShrBits.jsx';
import { downloadFile, isoNow, toCsv, whenLabel } from '../../components/shr/shrUtils.js';
import {
  AUDIT_CATEGORIES,
  categoryTone,
  downloadAdminAuditLogsCsv,
  fetchAdminAuditLogDetail,
  fetchAdminAuditLogs,
  fetchAdminAuditSummary,
  fetchCooperativeAuditLogs,
  formatAuditLabel,
  generateAdminAuditLogs,
} from '../../components/shr/auditLogsApi.js';
import { cx, formatDateShort, formatNumber, formatTime, relativeTime } from '../../utils/format.js';

const COOP_CSV_COLUMNS = [
  { header: 'Timestamp', value: (r) => r.createdAt },
  { header: 'Actor', value: (r) => r.actorName },
  { header: 'Actor email', value: (r) => r.actorEmail },
  { header: 'Category', value: (r) => r.category },
  { header: 'Action', value: (r) => r.action },
  { header: 'Description', value: (r) => r.description },
  { header: 'Entity type', value: (r) => r.entityType },
  { header: 'Entity id', value: (r) => r.entityId },
];

function shortUuid(value) {
  if (!value) return '-';
  const str = String(value);
  return str.length > 16 ? `${str.slice(0, 8)}...${str.slice(-4)}` : str;
}

function hasObjectKeys(obj) {
  return Boolean(obj && typeof obj === 'object' && !Array.isArray(obj) && Object.keys(obj).length > 0);
}

function formatSnapshotValue(val) {
  if (val === null || val === undefined || val === '') return '-';
  if (typeof val === 'boolean') return val ? 'Yes' : 'No';
  if (typeof val === 'number') return Number.isInteger(val) ? formatNumber(val) : String(val);
  if (Array.isArray(val)) {
    if (val.length === 0) return 'None';
    if (val.every((v) => typeof v !== 'object' || v === null)) return val.join(', ');
    return JSON.stringify(val, null, 2);
  }
  if (typeof val === 'object') return JSON.stringify(val, null, 2);
  return String(val);
}

function ObjectSnapshotSection({ title, subtitle, data }) {
  const [showRaw, setShowRaw] = useState(false);
  if (!hasObjectKeys(data)) return null;
  const entries = Object.entries(data);

  return (
    <div className="shr-audit-snap">
      <div className="shr-audit-snap__head">
        <div>
          <h3 className="shr-audit-snap__title">{title}</h3>
          {subtitle && <p className="caption muted">{subtitle}</p>}
        </div>
        <button type="button" className="link-btn caption" onClick={() => setShowRaw((v) => !v)}>
          {showRaw ? 'Structured view' : 'Raw JSON'}
        </button>
      </div>
      {showRaw ? (
        <pre className="shr-audit-json">{JSON.stringify(data, null, 2)}</pre>
      ) : (
        <dl className="shr-audit-kv">
          {entries.map(([key, val]) => {
            const isBlock = typeof val === 'object' && val !== null && !(Array.isArray(val) && val.every((v) => typeof v !== 'object'));
            return (
              <div key={key} className={cx('shr-audit-kv__row', isBlock && 'shr-audit-kv__row--block')}>
                <dt>{formatAuditLabel(key)}</dt>
                <dd>{isBlock ? <pre className="shr-audit-json shr-audit-json--inline">{formatSnapshotValue(val)}</pre> : formatSnapshotValue(val)}</dd>
              </div>
            );
          })}
        </dl>
      )}
    </div>
  );
}

export default function AuditLog() {
  const { accessToken, role, toast } = useApp();
  const isAdmin = role === 'admin';
  const title = isAdmin ? 'Audit Logs' : 'Audit History';

  // Filter inputs
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [category, setCategory] = useState('');
  const [action, setAction] = useState('');
  const [debouncedAction, setDebouncedAction] = useState('');
  const [actorEmail, setActorEmail] = useState('');
  const [debouncedActorEmail, setDebouncedActorEmail] = useState('');
  const [actorId, setActorId] = useState('');
  const [debouncedActorId, setDebouncedActorId] = useState('');
  const [entityType, setEntityType] = useState('');
  const [debouncedEntityType, setDebouncedEntityType] = useState('');
  const [entityId, setEntityId] = useState('');
  const [debouncedEntityId, setDebouncedEntityId] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [showMoreFilters, setShowMoreFilters] = useState(false);

  // Pagination & reload state
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [reloadTick, setReloadTick] = useState(0);

  // List & summary payloads
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [summary, setSummary] = useState(null);
  const [summaryLoading, setSummaryLoading] = useState(isAdmin);

  // CSV export state
  const [exporting, setExporting] = useState(false);

  // Detail modal state
  const [selectedRow, setSelectedRow] = useState(null);
  const [detailData, setDetailData] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState('');

  // Generate / backfill modal state (Admin)
  const [generateOpen, setGenerateOpen] = useState(false);
  const [genStartDate, setGenStartDate] = useState('');
  const [genEndDate, setGenEndDate] = useState('');
  const [genCategories, setGenCategories] = useState([]);
  const [generating, setGenerating] = useState(false);
  const [genError, setGenError] = useState('');
  const [genResult, setGenResult] = useState(null);

  // Debounce text inputs so typing is smooth and resets to page 1
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search);
      setDebouncedAction(action);
      setDebouncedActorEmail(actorEmail);
      setDebouncedActorId(actorId);
      setDebouncedEntityType(entityType);
      setDebouncedEntityId(entityId);
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [search, action, actorEmail, actorId, entityType, entityId]);

  const dateBad = Boolean(startDate && endDate && startDate > endDate);

  const activeFilters = useMemo(() => ({
    search: debouncedSearch,
    category,
    action: debouncedAction,
    actorEmail: debouncedActorEmail,
    actorId: debouncedActorId,
    entityType: debouncedEntityType,
    entityId: debouncedEntityId,
    startDate: dateBad ? '' : startDate,
    endDate: dateBad ? '' : endDate,
    page,
    pageSize,
  }), [
    debouncedSearch, category, debouncedAction, debouncedActorEmail,
    debouncedActorId, debouncedEntityType, debouncedEntityId,
    startDate, endDate, dateBad, page, pageSize,
  ]);

  // Load summary (Admin only)
  useEffect(() => {
    if (!isAdmin || !accessToken) {
      setSummaryLoading(false);
      return undefined;
    }
    const controller = new AbortController();
    setSummaryLoading(true);
    fetchAdminAuditSummary(accessToken, { signal: controller.signal })
      .then((res) => setSummary(res))
      .catch(() => { /* Summary is supplemental; list handles main error banner */ })
      .finally(() => { if (!controller.signal.aborted) setSummaryLoading(false); });
    return () => controller.abort();
  }, [isAdmin, accessToken, reloadTick]);

  // Load paginated audit logs
  useEffect(() => {
    if (!accessToken) {
      setError('Your session has expired. Sign in again to load audit logs.');
      setLoading(false);
      return undefined;
    }
    const controller = new AbortController();
    setLoading(true);
    setError('');

    const loader = isAdmin
      ? fetchAdminAuditLogs(accessToken, activeFilters, { signal: controller.signal })
      : fetchCooperativeAuditLogs(accessToken, activeFilters, { signal: controller.signal });

    loader
      .then((res) => {
        setItems(res.items);
        setTotal(res.total);
        setTotalPages(res.totalPages);
      })
      .catch((err) => {
        if (err.name !== 'AbortError') {
          setError(err.message || 'Could not load audit logs.');
          setItems([]);
          setTotal(0);
          setTotalPages(1);
        }
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });

    return () => controller.abort();
  }, [isAdmin, accessToken, activeFilters, reloadTick]);

  // Load hydrated audit log detail when modal opens on Admin
  useEffect(() => {
    if (!selectedRow) {
      setDetailData(null);
      setDetailError('');
      setDetailLoading(false);
      return undefined;
    }
    setDetailData(selectedRow);
    if (!isAdmin || !accessToken || !selectedRow.id) return undefined;

    const controller = new AbortController();
    setDetailLoading(true);
    setDetailError('');
    fetchAdminAuditLogDetail(accessToken, selectedRow.id, { signal: controller.signal })
      .then((hydrated) => setDetailData(hydrated))
      .catch((err) => {
        if (err.name !== 'AbortError') {
          setDetailError(err.message || 'Could not load additional audit entry metadata.');
        }
      })
      .finally(() => { if (!controller.signal.aborted) setDetailLoading(false); });

    return () => controller.abort();
  }, [selectedRow, isAdmin, accessToken]);

  const categoryCounts = useMemo(() => {
    const map = new Map();
    (summary?.categories || []).forEach((item) => {
      map.set(item.category.toLowerCase(), item);
    });
    return map;
  }, [summary]);

  const categoryOptions = useMemo(() => {
    const names = new Map();
    AUDIT_CATEGORIES.forEach((c) => names.set(c.toLowerCase(), c));
    (summary?.categories || []).forEach((c) => {
      if (!names.has(c.category.toLowerCase())) names.set(c.category.toLowerCase(), c.category);
    });
    return [...names.values()];
  }, [summary]);

  const activeCategoryCount = useMemo(
    () => (summary?.categories || []).filter((c) => c.count > 0).length,
    [summary],
  );

  const hasExtraFilter = Boolean(action || actorEmail || actorId || entityType || entityId);
  const hasFilter = Boolean(search || category || startDate || endDate || hasExtraFilter);

  const resetFilters = () => {
    setSearch('');
    setDebouncedSearch('');
    setCategory('');
    setAction('');
    setDebouncedAction('');
    setActorEmail('');
    setDebouncedActorEmail('');
    setActorId('');
    setDebouncedActorId('');
    setEntityType('');
    setDebouncedEntityType('');
    setEntityId('');
    setDebouncedEntityId('');
    setStartDate('');
    setEndDate('');
    setPage(1);
  };

  const handleExportCsv = async () => {
    if (isAdmin) {
      setExporting(true);
      try {
        await downloadAdminAuditLogsCsv(accessToken, activeFilters);
        toast('Audit logs exported as CSV.', 'success');
      } catch (err) {
        toast(err.message || 'Could not export audit logs CSV.', 'error');
      } finally {
        setExporting(false);
      }
      return;
    }
    const csv = toCsv(COOP_CSV_COLUMNS, items);
    const ok = downloadFile(`audit-history-${isoNow().slice(0, 10)}.csv`, csv, 'text/csv;charset=utf-8');
    if (ok) toast('Audit history exported as CSV.', 'success');
  };

  const openGenerateModal = useCallback(() => {
    setGenError('');
    setGenResult(null);
    setGenerateOpen(true);
  }, []);

  const toggleGenCategory = (cat) => {
    setGenCategories((prev) => (prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat]));
  };

  const handleGenerateLogs = async (ev) => {
    ev.preventDefault();
    if (genStartDate && genEndDate && genStartDate > genEndDate) {
      setGenError('Start date must be on or before end date.');
      return;
    }
    setGenerating(true);
    setGenError('');
    try {
      const res = await generateAdminAuditLogs(accessToken, {
        startDate: genStartDate,
        endDate: genEndDate,
        categories: genCategories,
      });
      setGenResult(res || {});
      const created = Number(res?.generated_count ?? 0);
      toast(res?.message || `Audit log scan complete. ${formatNumber(created)} new entries generated.`, 'success');
      setPage(1);
      setReloadTick((n) => n + 1);
    } catch (err) {
      setGenError(err.message || 'Could not generate audit logs.');
    } finally {
      setGenerating(false);
    }
  };

  const fromIndex = total > 0 ? (page - 1) * pageSize + 1 : 0;
  const toIndex = Math.min(page * pageSize, total);
  const shownDetail = detailData || selectedRow;

  return (
    <div className="page shr-page">
      <PageHeader
        title={title}
        subtitle={
          isAdmin
            ? 'An append-only record of material actions across users, farmers, packages, agreements, investments, wallets, milestones, disbursements, settlements and complaints.'
            : 'Every material change to your cooperative, packages, farmers, farms and settlements, with the actor and timestamp.'
        }
        actions={(
          <div className="row-wrap">
            <Button
              variant="outline"
              onClick={() => setReloadTick((n) => n + 1)}
              disabled={loading}
              aria-label="Refresh audit logs"
            >
              <RefreshCw size={16} className={loading ? 'shr-rpt-spin' : undefined} />Refresh
            </Button>
            <Button
              variant="outline"
              onClick={handleExportCsv}
              loading={exporting}
              disabled={loading || (!isAdmin && items.length === 0)}
            >
              <Download size={16} />Export CSV
            </Button>
            {isAdmin && (
              <Button variant="primary" onClick={openGenerateModal}>
                <Sparkles size={16} />Generate Logs
              </Button>
            )}
          </div>
        )}
      />

      <Banner tone="green" title="Entries cannot be edited or deleted">
        Each audit entry is recorded once and preserved permanently. Log generation is strictly idempotent and never duplicates existing records.
      </Banner>

      {isAdmin && (
        <div className="grid-3">
          <KpiCard
            icon={<ScrollText size={18} />}
            label="Total Audit Logs"
            value={summaryLoading && !summary ? '...' : formatNumber(summary?.totalLogs ?? total)}
          >
            <div className="cell-sub">Append-only platform records</div>
          </KpiCard>
          <KpiCard
            icon={<Layers size={18} />}
            label="Active Categories"
            value={summaryLoading && !summary ? '...' : `${formatNumber(activeCategoryCount)} / ${AUDIT_CATEGORIES.length}`}
          >
            <div className="cell-sub">Categories with recorded activity</div>
          </KpiCard>
          <KpiCard
            icon={<Clock size={18} />}
            label="Latest Recorded Entry"
            value={summary?.latestLogAt ? relativeTime(summary.latestLogAt) : (items[0]?.createdAt ? relativeTime(items[0].createdAt) : 'None yet')}
          >
            <div className="cell-sub">
              {summary?.latestLogAt
                ? `${formatDateShort(summary.latestLogAt)} at ${formatTime(summary.latestLogAt)}`
                : 'Generate or trigger activity to populate'}
            </div>
          </KpiCard>
        </div>
      )}

      {isAdmin && (
        <div className="shr-chips" role="group" aria-label="Filter by audit category">
          <button
            type="button"
            className="shr-chip"
            aria-pressed={category === ''}
            onClick={() => { setCategory(''); setPage(1); }}
          >
            All
            {summary && <span className="shr-chip__count">{formatNumber(summary.totalLogs)}</span>}
          </button>
          {categoryOptions.map((cat) => {
            const meta = categoryCounts.get(cat.toLowerCase());
            const isSelected = category.toLowerCase() === cat.toLowerCase();
            return (
              <button
                key={cat}
                type="button"
                className="shr-chip"
                aria-pressed={isSelected}
                onClick={() => { setCategory(isSelected ? '' : cat); setPage(1); }}
              >
                {formatAuditLabel(cat)}
                {meta != null && <span className="shr-chip__count">{formatNumber(meta.count)}</span>}
              </button>
            );
          })}
        </div>
      )}

      <div className="card card--pad shr-auditbar">
        <div className="shr-auditbar__row">
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder="Search action, description, actor or reference..."
          />
          <FilterSelect
            value={category}
            onChange={(val) => { setCategory(val); setPage(1); }}
            allLabel="All categories"
            options={categoryOptions.map((c) => ({ value: c, label: formatAuditLabel(c) }))}
            label="Category"
          />
          <label className="shr-date">
            <span className="small strong">From</span>
            <input
              type="date"
              className="input"
              value={startDate}
              max={endDate || undefined}
              onChange={(e) => { setStartDate(e.target.value); setPage(1); }}
            />
          </label>
          <label className="shr-date">
            <span className="small strong">To</span>
            <input
              type="date"
              className="input"
              value={endDate}
              min={startDate || undefined}
              onChange={(e) => { setEndDate(e.target.value); setPage(1); }}
            />
          </label>
        </div>

        {isAdmin && (showMoreFilters || hasExtraFilter) && (
          <div className="shr-auditbar__extra">
            <label className="shr-audit-input">
              <span className="caption strong">Action</span>
              <input
                type="text"
                className="input"
                placeholder="e.g. Verification approved"
                value={action}
                onChange={(e) => setAction(e.target.value)}
              />
            </label>
            <label className="shr-audit-input">
              <span className="caption strong">Actor email</span>
              <input
                type="text"
                className="input"
                placeholder="e.g. admin@collabfarm.com"
                value={actorEmail}
                onChange={(e) => setActorEmail(e.target.value)}
              />
            </label>
            <label className="shr-audit-input">
              <span className="caption strong">Entity type</span>
              <input
                type="text"
                className="input"
                placeholder="e.g. package, farmer"
                value={entityType}
                onChange={(e) => setEntityType(e.target.value)}
              />
            </label>
            <label className="shr-audit-input">
              <span className="caption strong">Entity ID</span>
              <input
                type="text"
                className="input"
                placeholder="UUID"
                value={entityId}
                onChange={(e) => setEntityId(e.target.value)}
              />
            </label>
            <label className="shr-audit-input">
              <span className="caption strong">Actor ID</span>
              <input
                type="text"
                className="input"
                placeholder="UUID"
                value={actorId}
                onChange={(e) => setActorId(e.target.value)}
              />
            </label>
          </div>
        )}

        <div className="shr-auditbar__foot">
          <div className="row-wrap">
            {isAdmin && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setShowMoreFilters((v) => !v)}
              >
                <SlidersHorizontal size={14} />
                {showMoreFilters || hasExtraFilter ? 'Hide advanced filters' : 'Advanced filters'}
              </Button>
            )}
            {hasFilter && (
              <Button variant="ghost" size="sm" onClick={resetFilters}>
                <RotateCcw size={14} />Clear filters
              </Button>
            )}
          </div>
          <div className="row-wrap">
            <span className="small muted">
              {total > 0
                ? `Showing ${formatNumber(fromIndex)} - ${formatNumber(toIndex)} of ${formatNumber(total)} entries`
                : '0 entries'}
            </span>
            <select
              className="select select--filter"
              aria-label="Entries per page"
              value={pageSize}
              onChange={(e) => { setPageSize(Number(e.target.value)); setPage(1); }}
            >
              <option value={20}>20 / page</option>
              <option value={50}>50 / page</option>
              <option value={100}>100 / page</option>
            </select>
          </div>
        </div>

        {dateBad && (
          <p className="field__error" role="alert">
            The start date is after the end date. Choose a start date on or before the end date.
          </p>
        )}
      </div>

      {error && (
        <Banner tone="warn" title="Unable to load audit logs">
          <div className="row-wrap between">
            <span>{error}</span>
            <Button size="sm" variant="outline" onClick={() => setReloadTick((n) => n + 1)}>
              <RefreshCw size={14} />Try again
            </Button>
          </div>
        </Banner>
      )}

      <div className="table-card">
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>When</th>
                <th>Actor</th>
                <th>Category</th>
                <th>Action</th>
                <th>Description</th>
                <th>Entity</th>
                <th style={{ textAlign: 'right' }} />
              </tr>
            </thead>
            <tbody>
              {loading
                ? Array.from({ length: 6 }).map((_, i) => (
                  <tr key={i}>
                    {Array.from({ length: 7 }).map((__, colIdx) => (
                      <td key={colIdx}><Skeleton h={18} /></td>
                    ))}
                  </tr>
                ))
                : items.map((row) => (
                  <tr key={row.id} className="clickable" onClick={() => setSelectedRow(row)}>
                    <td className="nowrap">
                      <div>{row.createdAt ? formatDateShort(row.createdAt) : '-'}</div>
                      <div className="cell-sub">{row.createdAt ? formatTime(row.createdAt) : ''}</div>
                    </td>
                    <td>
                      <div className="row" style={{ gap: 10 }}>
                        <Avatar name={row.actorName} size="sm" />
                        <div style={{ minWidth: 0 }}>
                          <div className="strong truncate" style={{ maxWidth: 190 }}>{row.actorName}</div>
                          <div className="cell-sub truncate" style={{ maxWidth: 190 }}>{row.actorEmail || '-'}</div>
                        </div>
                      </div>
                    </td>
                    <td className="nowrap">
                      <StatusPill tone={categoryTone(row.category)}>{formatAuditLabel(row.category)}</StatusPill>
                    </td>
                    <td>
                      <span className="strong">{row.action}</span>
                    </td>
                    <td>
                      <span className="shr-audit-desc" title={row.description}>{row.description || '-'}</span>
                    </td>
                    <td className="nowrap">
                      <div>{formatAuditLabel(row.entityType, '-')}</div>
                      {row.entityId && <div className="cell-sub shr-mono" title={row.entityId}>{shortUuid(row.entityId)}</div>}
                    </td>
                    <td style={{ textAlign: 'right' }} className="nowrap">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={(e) => { e.stopPropagation(); setSelectedRow(row); }}
                        aria-label={`View details for ${row.action}`}
                      >
                        <Eye size={14} />Details
                      </Button>
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>

          {!loading && items.length === 0 && (
            <EmptyState
              icon={hasFilter ? <SearchX size={28} /> : <Database size={28} />}
              title={hasFilter ? 'No audit logs match your filters' : 'No audit entries recorded yet'}
              action={
                hasFilter ? (
                  <Button variant="outline" onClick={resetFilters}><RotateCcw size={15} />Clear filters</Button>
                ) : isAdmin ? (
                  <Button variant="primary" onClick={openGenerateModal}><Sparkles size={15} />Generate Platform Audit Logs</Button>
                ) : null
              }
            >
              {hasFilter
                ? 'Try broadening your search terms, date range or selected category.'
                : isAdmin
                  ? 'Generate and backfill audit entries from existing platform activity across users, packages, agreements, wallets, milestones and settlements.'
                  : 'Material activity on your cooperative account will appear here automatically.'}
            </EmptyState>
          )}
        </div>
      </div>

      {!loading && total > 0 && (
        <div className="pagination-bar">
          <span className="muted">
            Showing {formatNumber(fromIndex)} - {formatNumber(toIndex)} of {formatNumber(total)} entries (Page {formatNumber(page)} of {formatNumber(totalPages)})
          </span>
          <Pagination page={page} pages={totalPages} onPage={setPage} />
        </div>
      )}

      {/* ---------------- Audit Log Detail Modal ---------------- */}
      <Modal
        open={Boolean(selectedRow)}
        onClose={() => setSelectedRow(null)}
        title="Audit Log Detail"
        wide
        white
        footer={<Button variant="outline" onClick={() => setSelectedRow(null)}>Close</Button>}
      >
        {shownDetail && (
          <div className="stack">
            <div className="shr-audit-detail-top">
              <div className="row-wrap" style={{ gap: 8 }}>
                <StatusPill tone={categoryTone(shownDetail.category)}>{formatAuditLabel(shownDetail.category)}</StatusPill>
                {shownDetail.actorRole && <RolePill role={shownDetail.actorRole} />}
                {detailLoading && <span className="caption muted">Loading full snapshot...</span>}
              </div>
              <h3 className="shr-audit-detail-action">{shownDetail.action}</h3>
              {shownDetail.description && <p className="small muted">{shownDetail.description}</p>}
            </div>

            {detailError && <Banner tone="warn">{detailError}</Banner>}

            <InfoList
              compact
              items={[
                ['Timestamp', shownDetail.createdAt ? `${whenLabel(shownDetail.createdAt)} (${relativeTime(shownDetail.createdAt)})` : '-'],
                ['Log ID', <span key="id" className="shr-mono">{shownDetail.id || '-'}</span>],
                ['Actor name', shownDetail.actorName || '-'],
                ['Actor email', shownDetail.actorEmail || '-'],
                ...(shownDetail.rawActorRole ? [['Actor role', formatAuditLabel(shownDetail.rawActorRole)]] : []),
                ...(shownDetail.actorId ? [['Actor ID', <span key="aid" className="shr-mono">{shownDetail.actorId}</span>]] : []),
                ['Category', formatAuditLabel(shownDetail.category)],
                ['Entity type', formatAuditLabel(shownDetail.entityType)],
                ['Entity ID', <span key="eid" className="shr-mono">{shownDetail.entityId || '-'}</span>],
              ]}
            />

            <ObjectSnapshotSection
              title="Related Entity Snapshot"
              subtitle="Hydrated state of the linked platform record."
              data={shownDetail.relatedEntity}
            />

            <ObjectSnapshotSection
              title="Event Metadata"
              subtitle="Structured context captured with this audit event."
              data={shownDetail.metadataJson}
            />

            <Banner tone="info">
              This audit entry is read-only. It cannot be modified or deleted, and sensitive credentials are never stored in audit metadata.
            </Banner>
          </div>
        )}
      </Modal>

      {/* ---------------- Generate / Backfill Audit Logs Modal (Admin) ---------------- */}
      {isAdmin && (
        <Modal
          open={generateOpen}
          onClose={() => !generating && setGenerateOpen(false)}
          title="Generate & Backfill Audit Logs"
          wide
          white
        >
          <form className="stack" onSubmit={handleGenerateLogs}>
            <p className="small muted">
              Scan platform activity across Users, Farmers, Packages, Agreements, Investments, Wallet Transactions, Milestones, Disbursements, Settlements and Complaints. Existing entries are skipped automatically so duplicates are never created.
            </p>

            {genError && <Banner tone="danger" title="Generation failed">{genError}</Banner>}

            {genResult && (
              <div className="shr-audit-genresult">
                <div className="row" style={{ gap: 8 }}>
                  <CheckCircle2 size={18} color="var(--green-600)" />
                  <strong>{genResult.message || 'Audit log generation completed'}</strong>
                </div>
                <div className="shr-audit-genstats">
                  <div>
                    <span className="caption muted">Generated</span>
                    <strong>{formatNumber(genResult.generated_count ?? 0)}</strong>
                  </div>
                  <div>
                    <span className="caption muted">Skipped existing</span>
                    <strong>{formatNumber(genResult.skipped_existing_count ?? 0)}</strong>
                  </div>
                  <div>
                    <span className="caption muted">Total audit logs</span>
                    <strong>{formatNumber(genResult.total_audit_logs ?? 0)}</strong>
                  </div>
                </div>
                {hasObjectKeys(genResult.breakdown_by_category) && (
                  <div className="shr-chips">
                    {Object.entries(genResult.breakdown_by_category).map(([cat, count]) => (
                      <span key={cat} className="shr-audit-catpill">
                        {formatAuditLabel(cat)}: <strong>{formatNumber(count)}</strong>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="grid-2">
              <label className="field">
                <span className="field__label">Start date <span className="opt">(optional)</span></span>
                <input
                  type="date"
                  className="input"
                  value={genStartDate}
                  max={genEndDate || undefined}
                  onChange={(e) => setGenStartDate(e.target.value)}
                  disabled={generating}
                />
                <span className="field__hint">Leave blank to scan from the beginning.</span>
              </label>
              <label className="field">
                <span className="field__label">End date <span className="opt">(optional)</span></span>
                <input
                  type="date"
                  className="input"
                  value={genEndDate}
                  min={genStartDate || undefined}
                  onChange={(e) => setGenEndDate(e.target.value)}
                  disabled={generating}
                />
                <span className="field__hint">Leave blank to scan up to now.</span>
              </label>
            </div>

            <div className="field">
              <div className="row between">
                <span className="field__label">
                  Categories to scan <span className="opt">({genCategories.length === 0 ? 'All 10 categories' : `${genCategories.length} selected`})</span>
                </span>
                {genCategories.length > 0 && (
                  <button
                    type="button"
                    className="link-btn caption"
                    onClick={() => setGenCategories([])}
                    disabled={generating}
                  >
                    Scan all categories
                  </button>
                )}
              </div>
              <div className="shr-chips" role="group" aria-label="Categories to backfill">
                {AUDIT_CATEGORIES.map((cat) => {
                  const active = genCategories.includes(cat);
                  return (
                    <button
                      key={cat}
                      type="button"
                      className="shr-chip"
                      aria-pressed={active}
                      onClick={() => toggleGenCategory(cat)}
                      disabled={generating}
                    >
                      {cat}
                    </button>
                  );
                })}
              </div>
              <span className="field__hint">Leave unselected to scan all 10 platform categories at once.</span>
            </div>

            <div className="modal__foot">
              <Button type="button" variant="outline" onClick={() => setGenerateOpen(false)} disabled={generating}>
                {genResult ? 'Done' : 'Cancel'}
              </Button>
              <Button type="submit" variant="primary" loading={generating}>
                <Sparkles size={16} />{generating ? 'Generating logs...' : 'Generate Audit Logs'}
              </Button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
