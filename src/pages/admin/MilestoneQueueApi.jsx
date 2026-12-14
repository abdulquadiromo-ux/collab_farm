import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CircleCheck, CircleX, ClipboardCheck, Clock3, Eye, FileText } from 'lucide-react';
import { useApp } from '../../context/AppContext.jsx';
import { Banner, Button, DataTable, FilterSelect, KpiStrip, PageHeader, PageSkeleton, SearchInput, StatusPill } from '../../components/ui/index.js';
import { API_BASE_URL, apiErrorMessage } from '../../utils/api.js';
import { formatDate, formatNaira } from '../../utils/format.js';
import { cleanBackendText, formatPackageStatus } from '../../components/adma/PackageDetails.jsx';
import '../../styles/pages/adma.css';

const statusBucket = (row) => {
  const status = String(row?.status || '').trim().toUpperCase();
  if (status === 'APPROVED' || row?.is_approved) return 'APPROVED';
  if (status === 'REJECTED') return 'REJECTED';
  return 'PENDING';
};

const statusDisplay = (row) => {
  const bucket = statusBucket(row);
  if (bucket === 'PENDING') return 'Pending';
  if (bucket === 'APPROVED') return 'Approved';
  if (bucket === 'REJECTED') return 'Rejected';
  return formatPackageStatus(row?.status || 'Pending');
};

const BUCKET_ORDER = { PENDING: 0, REJECTED: 1, APPROVED: 2 };

export default function MilestoneQueueApi() {
  const { accessToken } = useApp();
  const navigate = useNavigate();
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [reload, setReload] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const load = async () => {
      if (!accessToken) {
        setRows([]);
        setError('Sign in with an admin account to load milestone reviews.');
        setLoading(false);
        return;
      }
      setLoading(true);
      setError('');
      try {
        const headers = { Authorization: `Bearer ${accessToken}`, Accept: 'application/json' };
        const fetchAllPages = async (basePath) => {
          const collected = [];
          let page = 1;
          let totalPages = 1;
          while (page <= totalPages) {
            const response = await fetch(`${API_BASE_URL}${basePath}?page=${page}&page_size=100`, {
              headers,
              signal: controller.signal,
            });
            const payload = await response.json().catch(() => ({}));
            if (!response.ok) {
              const err = new Error(apiErrorMessage(payload, 'Could not load milestone reviews.'));
              err.status = response.status;
              throw err;
            }
            const body = payload.data || payload;
            const items = Array.isArray(body) ? body : Array.isArray(body.items) ? body.items : [];
            collected.push(...items);
            const reportedPages = Number(body.total_pages || body.pages || payload.total_pages || 0);
            const total = Number(body.total || payload.total || 0);
            totalPages = Math.max(page, reportedPages || Math.ceil(total / 100) || 1);
            page += 1;
          }
          return collected;
        };

        let items;
        try {
          items = await fetchAllPages('/admin/milestones');
        } catch (primaryError) {
          if (primaryError.name === 'AbortError') throw primaryError;
          if ([404, 405].includes(primaryError.status)) {
            items = await fetchAllPages('/admin/milestones/pending');
          } else {
            throw primaryError;
          }
        }

        const deduped = [];
        const seen = new Set();
        items.forEach((item) => {
          if (item?.id && !seen.has(String(item.id))) {
            seen.add(String(item.id));
            deduped.push(item);
          }
        });
        if (!controller.signal.aborted) setRows(deduped);
      } catch (loadError) {
        if (loadError.name !== 'AbortError') {
          setRows([]);
          setError(loadError.message || 'Could not load milestone reviews.');
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    };
    load();
    return () => controller.abort();
  }, [accessToken, reload]);

  const counts = useMemo(() => {
    let awaiting = 0;
    let approved = 0;
    let rejected = 0;
    rows.forEach((row) => {
      const bucket = statusBucket(row);
      if (bucket === 'APPROVED') approved += 1;
      else if (bucket === 'REJECTED') rejected += 1;
      else awaiting += 1;
    });
    return { awaiting, approved, rejected, total: rows.length };
  }, [rows]);

  const visible = useMemo(() => {
    const term = query.trim().toLowerCase();
    return rows
      .filter((row) => {
        if (statusFilter && statusBucket(row) !== statusFilter) return false;
        if (!term) return true;
        return [
          row.title,
          row.description,
          row.package_title,
          row.package_code,
          row.cooperative_name,
          row.tranche_name,
          row.submitted_by_name,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase()
          .includes(term);
      })
      .sort((a, b) => {
        const orderDiff = (BUCKET_ORDER[statusBucket(a)] ?? 9) - (BUCKET_ORDER[statusBucket(b)] ?? 9);
        if (orderDiff !== 0) return orderDiff;
        return String(b.created_at || '').localeCompare(String(a.created_at || ''));
      });
  }, [rows, query, statusFilter]);

  const openMilestone = (row) => {
    navigate(`/admin/milestones/${row.id}`, { state: { milestone: row } });
  };

  if (loading) return <PageSkeleton />;

  return (
    <div className="page adma-page">
      <PageHeader
        title="Milestone approval"
        subtitle="Review cooperative milestone submissions and record an approval or rejection decision."
      />

      {error && (
        <Banner tone="danger" title="Milestone queue unavailable">
          {error}{' '}
          <Button size="sm" variant="outline" onClick={() => setReload((value) => value + 1)}>
            Try again
          </Button>
        </Banner>
      )}

      <KpiStrip
        cells={[
          { icon: <Clock3 size={18} />, label: 'Awaiting review', value: counts.awaiting, sub: 'Pending admin decision' },
          { icon: <CircleCheck size={18} />, label: 'Approved reviews', value: counts.approved, sub: 'Evidence accepted' },
          { icon: <CircleX size={18} />, label: 'Rejected reviews', value: counts.rejected, sub: 'Returned to cooperative' },
          { icon: <ClipboardCheck size={18} />, label: 'Total reviews', value: counts.total, sub: 'All milestone submissions' },
        ]}
      />

      <DataTable
        rows={visible}
        loading={loading}
        pageSize={10}
        rowKey="id"
        totalLabel="milestones"
        emptyTitle={statusFilter || query ? 'No matching milestones' : 'No milestones submitted yet'}
        emptyText={statusFilter || query ? 'Try clearing your search or status filter.' : 'Milestone submissions from cooperatives will appear here.'}
        toolbarLeft={<SearchInput value={query} onChange={setQuery} placeholder="Search milestone, package or cooperative" />}
        toolbarExtra={(
          <FilterSelect
            label="Filter by status"
            value={statusFilter}
            onChange={setStatusFilter}
            allLabel="All statuses"
            options={[
              { value: 'PENDING', label: 'Awaiting review' },
              { value: 'APPROVED', label: 'Approved' },
              { value: 'REJECTED', label: 'Rejected' },
            ]}
          />
        )}
        onRowClick={openMilestone}
        columns={[
          {
            key: 'title',
            header: 'Milestone',
            sortable: true,
            render: (row) => (
              <div>
                <div className="strong">{cleanBackendText(row.title) || 'Untitled milestone'}</div>
                {row.description && <div className="cell-sub">{cleanBackendText(row.description).slice(0, 90)}{cleanBackendText(row.description).length > 90 ? '...' : ''}</div>}
              </div>
            ),
          },
          {
            key: 'package_title',
            header: 'Package',
            sortable: true,
            render: (row) => (
              <div>
                <div>{cleanBackendText(row.package_title) || '—'}</div>
                <div className="cell-sub">{cleanBackendText(row.cooperative_name) || 'Cooperative'}</div>
              </div>
            ),
          },
          {
            key: 'tranche_name',
            header: 'Installment',
            render: (row) => (
              <div>
                <div>{row.tranche_number ? `Installment ${row.tranche_number}` : 'Installment'}{row.tranche_name ? ` · ${cleanBackendText(row.tranche_name)}` : ''}</div>
                <div className="cell-sub">{row.tranche_amount != null ? formatNaira(row.tranche_amount) : ''}</div>
              </div>
            ),
          },
          {
            key: 'evidence',
            header: 'Evidence',
            render: (row) => {
              const count = Array.isArray(row.evidence) ? row.evidence.length : 0;
              return (
                <span className="adma-nowrap">
                  <FileText size={14} style={{ verticalAlign: '-2px' }} aria-hidden="true" /> {count} {count === 1 ? 'file' : 'files'}
                </span>
              );
            },
          },
          {
            key: 'created_at',
            header: 'Submitted',
            sortable: true,
            render: (row) => (row.created_at ? formatDate(row.created_at) : '—'),
          },
          {
            key: 'status',
            header: 'Status',
            sortable: true,
            sortValue: (row) => BUCKET_ORDER[statusBucket(row)] ?? 9,
            render: (row) => <StatusPill>{statusDisplay(row)}</StatusPill>,
          },
          {
            key: 'action',
            header: '',
            align: 'right',
            render: (row) => {
              const pending = statusBucket(row) === 'PENDING';
              return (
                <Button
                  size="sm"
                  variant={pending ? 'primary' : 'outline'}
                  onClick={(event) => { event.stopPropagation(); openMilestone(row); }}
                >
                  <Eye size={14} />{pending ? 'Review' : 'View'}
                </Button>
              );
            },
          },
        ]}
      />
    </div>
  );
}
