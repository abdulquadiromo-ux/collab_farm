import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Boxes,
  Calendar,
  CheckCircle2,
  Clock3,
  CreditCard,
  FileSpreadsheet,
  FileText,
  RefreshCw,
  ShoppingBag,
  Sprout,
  Tag,
  TrendingUp,
  Users,
} from 'lucide-react';
import '../../styles/pages/shr.css';
import { useApp } from '../../context/AppContext.jsx';
import { Banner, PageSkeleton } from '../../components/ui/index.js';
import { formatDateShort, formatNaira } from '../../utils/format.js';
import { useRoleReportsData } from '../../components/shr/useRoleReportsData.js';

const PRESETS = [
  { id: '7d', label: '7 days', days: 6 },
  { id: '30d', label: '30 days', days: 29 },
  { id: '90d', label: '90 days', days: 89 },
  { id: 'all', label: 'All time', days: null },
];

function computePresetRange(presetId) {
  const preset = PRESETS.find((p) => p.id === presetId);
  if (!preset || preset.days == null) return { from: '', to: '' };
  const end = new Date();
  const start = new Date(end);
  start.setDate(end.getDate() - preset.days);
  const fmt = (d) => {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  };
  return { from: fmt(start), to: fmt(end) };
}

function KpiIcon({ iconKey }) {
  switch (iconKey) {
    case 'trending': return <TrendingUp size={18} />;
    case 'card': return <CreditCard size={18} />;
    case 'bag': return <ShoppingBag size={18} />;
    case 'tag': return <Tag size={18} />;
    case 'users': return <Users size={18} />;
    case 'box': return <Boxes size={18} />;
    default: return <TrendingUp size={18} />;
  }
}

function RowSoftIcon({ iconKey }) {
  switch (iconKey) {
    case 'check': return <CheckCircle2 size={17} />;
    case 'clock': return <Clock3 size={17} />;
    case 'sprout': return <Sprout size={17} />;
    default: return <Sprout size={17} />;
  }
}

function AnalyticsAreaChart({ points = [], primaryLabel, secondaryLabel }) {
  const [hoverIdx, setHoverIdx] = useState(null);
  const safePoints = points.length >= 2
    ? points
    : [
        { key: 'p0', label: points[0]?.label || 'Start', primary: 0, secondary: 0 },
        { key: 'p1', label: points[0]?.label || 'Today', primary: points[0]?.primary || 0, secondary: points[0]?.secondary || 0 },
      ];

  const W = 720;
  const H = 225;
  const padL = 14;
  const padR = 14;
  const padT = 18;
  const padB = 32;
  const innerW = W - padL - padR;
  const innerH = H - padT - padB;

  const maxVal = Math.max(
    1,
    ...safePoints.map((p) => Math.max(Number(p.primary) || 0, Number(p.secondary) || 0)),
  ) * 1.12;

  const xAt = (idx) => padL + (idx / Math.max(1, safePoints.length - 1)) * innerW;
  const yAt = (val) => padT + innerH - ((Number(val) || 0) / maxVal) * innerH;

  const primaryCoords = safePoints.map((p, i) => `${xAt(i).toFixed(1)},${yAt(p.primary).toFixed(1)}`).join(' ');
  const secondaryCoords = safePoints.map((p, i) => `${xAt(i).toFixed(1)},${yAt(p.secondary).toFixed(1)}`).join(' ');
  const areaCoords = `${xAt(0).toFixed(1)},${(padT + innerH).toFixed(1)} ${primaryCoords} ${xAt(safePoints.length - 1).toFixed(1)},${(padT + innerH).toFixed(1)}`;

  const midIdx = Math.floor((safePoints.length - 1) / 2);
  const tickIndices = safePoints.length <= 3
    ? safePoints.map((_, i) => i)
    : [0, midIdx, safePoints.length - 1];

  const activePoint = hoverIdx != null ? safePoints[hoverIdx] : null;

  return (
    <div className="stack-sm">
      <div className="shr-rpt-chartmeta">
        <div className="shr-rpt-series-legend">
          <span className="shr-rpt-series-item">
            <span className="shr-rpt-series-line" style={{ background: '#1e6b47' }} />
            {primaryLabel}
            {activePoint && <strong>({formatNaira(activePoint.primary)})</strong>}
          </span>
          <span className="shr-rpt-series-item">
            <span className="shr-rpt-series-line" style={{ background: '#e07c10' }} />
            {secondaryLabel}
            {activePoint && <strong>({formatNaira(activePoint.secondary)})</strong>}
          </span>
        </div>
        <span>{activePoint ? activePoint.label : 'Amounts in NGN'}</span>
      </div>

      <svg
        viewBox={`0 0 ${W} ${H}`}
        width="100%"
        role="img"
        aria-label={`${primaryLabel} and ${secondaryLabel} chart`}
        style={{ display: 'block' }}
      >
        <defs>
          <linearGradient id="shrRptPrimaryFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#1e6b47" stopOpacity="0.14" />
            <stop offset="100%" stopColor="#1e6b47" stopOpacity="0.02" />
          </linearGradient>
        </defs>

        {[0, 0.33, 0.66, 1].map((g) => {
          const y = padT + innerH * (1 - g);
          return (
            <line
              key={g}
              x1={padL}
              x2={W - padR}
              y1={y}
              y2={y}
              stroke="#eef2f0"
              strokeDasharray={g === 0 ? undefined : '3 3'}
            />
          );
        })}

        <polygon points={areaCoords} fill="url(#shrRptPrimaryFill)" />
        <polyline
          points={primaryCoords}
          fill="none"
          stroke="#1e6b47"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <polyline
          points={secondaryCoords}
          fill="none"
          stroke="#e07c10"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {hoverIdx != null && safePoints[hoverIdx] && (
          <g>
            <line
              x1={xAt(hoverIdx)}
              x2={xAt(hoverIdx)}
              y1={padT}
              y2={padT + innerH}
              stroke="#cbd5d0"
              strokeDasharray="3 3"
            />
            <circle cx={xAt(hoverIdx)} cy={yAt(safePoints[hoverIdx].primary)} r="4.5" fill="#fff" stroke="#1e6b47" strokeWidth="2.2" />
            <circle cx={xAt(hoverIdx)} cy={yAt(safePoints[hoverIdx].secondary)} r="4" fill="#fff" stroke="#e07c10" strokeWidth="2" />
          </g>
        )}

        {tickIndices.map((idx, pos) => (
          <text
            key={`tick-${idx}-${pos}`}
            x={xAt(idx)}
            y={H - 8}
            textAnchor={pos === 0 ? 'start' : pos === tickIndices.length - 1 ? 'end' : 'middle'}
            fontSize="11.5"
            fill="#6b7280"
          >
            {safePoints[idx]?.label || ''}
          </text>
        ))}

        {safePoints.map((pt, idx) => {
          const sliceW = innerW / Math.max(1, safePoints.length);
          const left = Math.max(padL, xAt(idx) - sliceW / 2);
          return (
            <rect
              key={pt.key || idx}
              x={left}
              y={padT}
              width={sliceW}
              height={innerH}
              fill="transparent"
              onMouseEnter={() => setHoverIdx(idx)}
              onMouseLeave={() => setHoverIdx(null)}
            />
          );
        })}
      </svg>
    </div>
  );
}

function downloadExcelCsv(filename, viewModel, rangeText) {
  const esc = (val) => {
    let s = val == null ? '' : String(val);
    if (/^[=+\-@]/.test(s)) s = `'${s}`;
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };

  const lines = [
    ['CollabFarm Analytics Report', viewModel.eyebrow, rangeText].map(esc).join(','),
    '',
    ['SUMMARY METRICS', 'VALUE', 'DETAILS'].map(esc).join(','),
    ...viewModel.kpis.map((k) => [k.label, k.value, k.sub].map(esc).join(',')),
    '',
    viewModel.channelsTable.headers.map(esc).join(','),
    ...viewModel.channelsTable.rows.map((r) => [r.method, r.status, r.count, r.rawAmount ?? r.amountDisplay].map(esc).join(',')),
  ];

  if (viewModel.exportRows?.length) {
    const keys = Object.keys(viewModel.exportRows[0]);
    lines.push('');
    lines.push(keys.map(esc).join(','));
    viewModel.exportRows.forEach((row) => {
      lines.push(keys.map((k) => esc(row[k])).join(','));
    });
  }

  const blob = new Blob([`\uFEFF${lines.join('\r\n')}`], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function Reports() {
  const { user, role, accessToken, toast } = useApp();
  const [sp, setSp] = useSearchParams();
  const [reloadKey, setReloadKey] = useState(0);

  const default30 = useMemo(() => computePresetRange('30d'), []);
  const hasExplicitRange = sp.has('preset') || sp.has('from') || sp.has('to');
  const activePreset = hasExplicitRange ? (sp.get('preset') || 'custom') : '30d';
  const from = hasExplicitRange ? (sp.get('from') || '') : default30.from;
  const to = hasExplicitRange ? (sp.get('to') || '') : default30.to;
  const statusFilter = sp.get('status') || '';

  const applyPreset = (presetId) => {
    const range = computePresetRange(presetId);
    const next = new URLSearchParams(sp);
    next.set('preset', presetId);
    if (range.from) next.set('from', range.from); else next.delete('from');
    if (range.to) next.set('to', range.to); else next.delete('to');
    setSp(next, { replace: true });
  };

  const updateDate = (field, value) => {
    const next = new URLSearchParams(sp);
    next.set('preset', 'custom');
    const currFrom = field === 'from' ? value : from;
    const currTo = field === 'to' ? value : to;
    if (currFrom) next.set('from', currFrom); else next.delete('from');
    if (currTo) next.set('to', currTo); else next.delete('to');
    setSp(next, { replace: true });
  };

  const updateStatus = (value) => {
    const next = new URLSearchParams(sp);
    if (!hasExplicitRange) {
      next.set('preset', '30d');
      next.set('from', default30.from);
      next.set('to', default30.to);
    }
    if (value) next.set('status', value); else next.delete('status');
    setSp(next, { replace: true });
  };

  const dateInvalid = Boolean(from && to && from > to);
  const { viewModel, loading, refreshing, error } = useRoleReportsData({
    role,
    accessToken,
    from: dateInvalid ? '' : from,
    to: dateInvalid ? '' : to,
    statusFilter,
    reloadKey,
  });

  if (loading && !viewModel) return <PageSkeleton />;

  const rangeCaption = from && to
    ? `Showing ${formatDateShort(from)} to ${formatDateShort(to)}`
    : from
      ? `Showing from ${formatDateShort(from)} onwards`
      : to
        ? `Showing up to ${formatDateShort(to)}`
        : 'Showing all recorded activity';

  const handleExportPdf = () => {
    const cls = 'shr-print-mode';
    const cleanup = () => {
      document.body.classList.remove(cls);
      window.removeEventListener('afterprint', cleanup);
    };
    document.body.classList.add(cls);
    window.addEventListener('afterprint', cleanup);
    setTimeout(cleanup, 15000);
    try {
      window.print();
    } catch {
      cleanup();
    }
  };

  const handleExportExcel = () => {
    if (!viewModel) return;
    const stamp = new Date().toISOString().slice(0, 10);
    downloadExcelCsv(`collabfarm-${role || 'platform'}-report-${stamp}.csv`, viewModel, rangeCaption);
    toast('Excel report downloaded to your device.', 'success');
  };

  if (!viewModel) {
    return (
      <div className="page shr-page">
        <Banner tone="danger" title="Reports unavailable">
          {error || 'Could not load report analytics right now.'}
        </Banner>
      </div>
    );
  }

  return (
    <div className="page shr-page shr-report">
      <div className="shr-rpt">
        {/* Top Header */}
        <header className="shr-rpt-head">
          <div>
            <div className="shr-rpt-eyebrow">{viewModel.eyebrow}</div>
            <h1 className="shr-rpt-title">Reports</h1>
            <p className="shr-rpt-sub">{viewModel.subtitle}</p>
          </div>
          <div className="shr-rpt-actions shr-noprint">
            <button type="button" className="shr-rpt-btn shr-rpt-btn--pdf" onClick={handleExportPdf}>
              <FileText size={16} />Export PDF
            </button>
            <button type="button" className="shr-rpt-btn shr-rpt-btn--excel" onClick={handleExportExcel}>
              <FileSpreadsheet size={16} />Export Excel
            </button>
          </div>
        </header>

        <p className="shr-print-only small">
          Prepared for {user?.name || 'CollabFarm account'} on {formatDateShort(new Date())}. {rangeCaption}.
        </p>

        {error && (
          <Banner tone="danger" title="Some report figures could not be refreshed">
            {error}
          </Banner>
        )}

        {/* Filter Bar */}
        <div className="shr-rpt-filterbar shr-noprint">
          <div className="shr-rpt-filterbar__left">
            <div className="shr-rpt-presets" role="group" aria-label="Date range presets">
              <span className="shr-rpt-presets__cal" aria-hidden="true"><Calendar size={15} /></span>
              {PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  className={`shr-rpt-preset${activePreset === p.id ? ' shr-rpt-preset--active' : ''}`}
                  aria-pressed={activePreset === p.id}
                  onClick={() => applyPreset(p.id)}
                >
                  {p.label}
                </button>
              ))}
            </div>

            <label className="shr-rpt-datefield">
              <span>From</span>
              <input
                type="date"
                value={from}
                max={to || undefined}
                onChange={(e) => updateDate('from', e.target.value)}
              />
            </label>
            <label className="shr-rpt-datefield">
              <span>To</span>
              <input
                type="date"
                value={to}
                min={from || undefined}
                onChange={(e) => updateDate('to', e.target.value)}
              />
            </label>
          </div>

          <div className="shr-rpt-filterbar__right">
            <label className="shr-rpt-datefield">
              <span>{viewModel.statusLabel}</span>
              <select
                className="shr-rpt-select"
                value={statusFilter}
                onChange={(e) => updateStatus(e.target.value)}
                aria-label={viewModel.statusLabel}
              >
                <option value="">All statuses</option>
                {viewModel.statusOptions.map((opt) => (
                  <option key={opt} value={opt}>{opt}</option>
                ))}
              </select>
            </label>
            <button
              type="button"
              className="shr-rpt-refresh"
              onClick={() => setReloadKey((k) => k + 1)}
              aria-label="Refresh report data"
              title="Refresh report data"
            >
              <RefreshCw size={15} className={refreshing ? 'shr-rpt-spin' : undefined} />
            </button>
          </div>
        </div>

        {dateInvalid ? (
          <p className="field__error" role="alert" style={{ margin: 0 }}>
            Start date cannot be after end date. Showing unfiltered dates until adjusted.
          </p>
        ) : (
          <div className="shr-rpt-range-caption">{rangeCaption}</div>
        )}

        {/* 6 KPI Cards */}
        <section className="shr-rpt-kpis" aria-label="Summary metrics">
          {viewModel.kpis.map((kpi) => (
            <article
              key={kpi.id}
              className={`shr-rpt-kpi shr-rpt-kpi--accent-${kpi.accent || 'green'}`}
            >
              <span className={`shr-rpt-kpi__ico shr-rpt-kpi__ico--${kpi.tone || 'green'}`} aria-hidden="true">
                <KpiIcon iconKey={kpi.iconKey} />
              </span>
              <div className="shr-rpt-kpi__body">
                <div className="shr-rpt-kpi__label">{kpi.label}</div>
                <div className="shr-rpt-kpi__val">{kpi.value}</div>
                <div className="shr-rpt-kpi__sub">{kpi.sub}</div>
              </div>
            </article>
          ))}
        </section>

        {/* Main Chart + Status Breakdown */}
        <section className="shr-rpt-main">
          <div className="shr-rpt-card">
            <div className="shr-rpt-card__head">
              <div>
                <h2 className="shr-rpt-card__title">{viewModel.chart.title}</h2>
                <p className="shr-rpt-card__sub">{viewModel.chart.subtitle}</p>
              </div>
              <span className="shr-rpt-viewpill">{viewModel.chart.viewBadge}</span>
            </div>
            <AnalyticsAreaChart
              points={viewModel.chart.points}
              primaryLabel={viewModel.chart.primaryLabel}
              secondaryLabel={viewModel.chart.secondaryLabel}
            />
          </div>

          <div className="shr-rpt-card">
            <div className="shr-rpt-card__head">
              <div>
                <h2 className="shr-rpt-card__title">{viewModel.statusBreakdown.title}</h2>
                <p className="shr-rpt-card__sub">{viewModel.statusBreakdown.subtitle}</p>
              </div>
            </div>
            {viewModel.statusBreakdown.rows.length === 0 ? (
              <div className="shr-rpt-empty">No records in the selected range.</div>
            ) : (
              <div className="shr-rpt-status-list">
                {viewModel.statusBreakdown.rows.map((row) => (
                  <div key={row.label} className="shr-rpt-status-row">
                    <div className="shr-rpt-status-top">
                      <span className="strong">{row.label}</span>
                      <span className="strong">
                        {row.count}{row.amount > 0 ? ` · ${formatNaira(row.amount)}` : ''}
                      </span>
                    </div>
                    <div className="shr-rpt-status-track">
                      <div
                        className={`shr-rpt-status-fill${row.tone && row.tone !== 'green' ? ` shr-rpt-status-fill--${row.tone}` : ''}`}
                        style={{ width: `${row.pct}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* 2x2 Ranked Insights Grid */}
        <section className="shr-rpt-grid2">
          {/* Top-Left: Ranked #1 #2 #3 */}
          <div className="shr-rpt-card">
            <div className="shr-rpt-card__head">
              <div>
                <h2 className="shr-rpt-card__title">{viewModel.topLeft.title}</h2>
                <p className="shr-rpt-card__sub">{viewModel.topLeft.subtitle}</p>
              </div>
              {viewModel.topLeft.actionTo && (
                <Link to={viewModel.topLeft.actionTo} className="shr-rpt-card__link shr-noprint">
                  {viewModel.topLeft.actionLabel}
                </Link>
              )}
            </div>
            {viewModel.topLeft.rows.length === 0 ? (
              <div className="shr-rpt-empty">{viewModel.topLeft.emptyText}</div>
            ) : (
              <ul className="shr-rpt-list">
                {viewModel.topLeft.rows.map((row) => (
                  <li key={row.id} className="shr-rpt-list__item">
                    <span className="shr-rpt-rank">{row.rank}</span>
                    <div className="shr-rpt-list__main">
                      <div className="shr-rpt-list__title">{row.title}</div>
                      <div className="shr-rpt-list__sub">{row.sub}</div>
                    </div>
                    <div className="shr-rpt-list__amt">{row.amountDisplay}</div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Top-Right: Ranked Entities with Avatars */}
          <div className="shr-rpt-card">
            <div className="shr-rpt-card__head">
              <div>
                <h2 className="shr-rpt-card__title">{viewModel.topRight.title}</h2>
                <p className="shr-rpt-card__sub">{viewModel.topRight.subtitle}</p>
              </div>
              {viewModel.topRight.actionTo && (
                <Link to={viewModel.topRight.actionTo} className="shr-rpt-card__link shr-noprint">
                  {viewModel.topRight.actionLabel}
                </Link>
              )}
            </div>
            {viewModel.topRight.rows.length === 0 ? (
              <div className="shr-rpt-empty">{viewModel.topRight.emptyText}</div>
            ) : (
              <ul className="shr-rpt-list">
                {viewModel.topRight.rows.map((row) => (
                  <li key={row.id} className="shr-rpt-list__item">
                    <span className={`shr-rpt-avatar shr-rpt-avatar--${row.avatarTone || 'blue'}`}>
                      {row.initials}
                    </span>
                    <div className="shr-rpt-list__main">
                      <div className="shr-rpt-list__title">{row.title}</div>
                      <div className="shr-rpt-list__sub">{row.sub}</div>
                    </div>
                    <div className="shr-rpt-list__amt">{row.amountDisplay}</div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Bottom-Left: Milestones / Agreements */}
          <div className="shr-rpt-card">
            <div className="shr-rpt-card__head">
              <div>
                <h2 className="shr-rpt-card__title">{viewModel.bottomLeft.title}</h2>
                <p className="shr-rpt-card__sub">{viewModel.bottomLeft.subtitle}</p>
              </div>
              {viewModel.bottomLeft.actionTo && (
                <Link to={viewModel.bottomLeft.actionTo} className="shr-rpt-card__link shr-noprint">
                  {viewModel.bottomLeft.actionLabel}
                </Link>
              )}
            </div>
            {viewModel.bottomLeft.rows.length === 0 ? (
              <div className="shr-rpt-empty">{viewModel.bottomLeft.emptyText}</div>
            ) : (
              <ul className="shr-rpt-list">
                {viewModel.bottomLeft.rows.map((row) => (
                  <li key={row.id} className="shr-rpt-list__item">
                    <span className="shr-rpt-softico" aria-hidden="true">
                      <RowSoftIcon iconKey={row.iconKey} />
                    </span>
                    <div className="shr-rpt-list__main">
                      <div className="shr-rpt-list__title">{row.title}</div>
                      <div className="shr-rpt-list__sub">{row.sub}</div>
                    </div>
                    <div className="shr-rpt-list__amt">{row.rightDisplay}</div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Bottom-Right: Category Breakdown */}
          <div className="shr-rpt-card">
            <div className="shr-rpt-card__head">
              <div>
                <h2 className="shr-rpt-card__title">{viewModel.bottomRight.title}</h2>
                <p className="shr-rpt-card__sub">{viewModel.bottomRight.subtitle}</p>
              </div>
              {viewModel.bottomRight.actionTo && (
                <Link to={viewModel.bottomRight.actionTo} className="shr-rpt-card__link shr-noprint">
                  {viewModel.bottomRight.actionLabel}
                </Link>
              )}
            </div>
            {viewModel.bottomRight.rows.length === 0 ? (
              <div className="shr-rpt-empty">{viewModel.bottomRight.emptyText}</div>
            ) : (
              <ul className="shr-rpt-list">
                {viewModel.bottomRight.rows.map((row) => (
                  <li key={row.id} className="shr-rpt-list__item">
                    <span className="shr-rpt-softico" aria-hidden="true">
                      <RowSoftIcon iconKey={row.iconKey} />
                    </span>
                    <div className="shr-rpt-list__main">
                      <div className="shr-rpt-list__title">{row.title}</div>
                      <div className="shr-rpt-list__sub">{row.sub}</div>
                    </div>
                    <div className="shr-rpt-list__amt">{row.amountDisplay}</div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>

        {/* Full-Width Financial Flows / Channels & Status Table */}
        <section className="shr-rpt-card shr-rpt-card--table">
          <div className="shr-rpt-card__head">
            <div>
              <h2 className="shr-rpt-card__title">{viewModel.channelsTable.title}</h2>
              <p className="shr-rpt-card__sub">{viewModel.channelsTable.subtitle}</p>
            </div>
          </div>
          {viewModel.channelsTable.rows.length === 0 ? (
            <div className="shr-rpt-empty">{viewModel.channelsTable.emptyText}</div>
          ) : (
            <div className="shr-rpt-tablewrap">
              <table className="shr-rpt-table">
                <thead>
                  <tr>
                    {viewModel.channelsTable.headers.map((h) => (
                      <th key={h}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {viewModel.channelsTable.rows.map((row) => (
                    <tr key={row.id}>
                      <td className="strong">{row.method}</td>
                      <td>
                        <span className={`shr-rpt-pill shr-rpt-pill--${row.statusTone || 'green'}`}>
                          {row.status}
                        </span>
                      </td>
                      <td>{row.count}</td>
                      <td className="strong">{row.amountDisplay}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Full-Width Health & Alerts Footer Card */}
        <section className="shr-rpt-card">
          <div className="shr-rpt-card__head">
            <div>
              <h2 className="shr-rpt-card__title">{viewModel.alertsCard.title}</h2>
              <p className="shr-rpt-card__sub">{viewModel.alertsCard.subtitle}</p>
            </div>
            {viewModel.alertsCard.actionTo && (
              <Link to={viewModel.alertsCard.actionTo} className="shr-rpt-card__link shr-noprint">
                {viewModel.alertsCard.actionLabel}
              </Link>
            )}
          </div>
          {viewModel.alertsCard.items.length === 0 ? (
            <div className="shr-rpt-empty">{viewModel.alertsCard.healthyText}</div>
          ) : (
            <ul className="shr-rpt-alerts">
              {viewModel.alertsCard.items.map((item) => (
                <li key={item.id} className="shr-rpt-alert">
                  <div className="stack-sm" style={{ gap: 2 }}>
                    <div className="row" style={{ gap: 8 }}>
                      <span className={`shr-rpt-pill shr-rpt-pill--${item.tone || 'amber'}`}>
                        {item.tone === 'red' ? 'Action needed' : 'Pending'}
                      </span>
                      <span className="strong small">{item.title}</span>
                    </div>
                    <div className="caption muted">{item.detail}</div>
                  </div>
                  {item.to && (
                    <Link to={item.to} className="shr-rpt-card__link shr-noprint">
                      {item.toLabel || 'Open'}
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
