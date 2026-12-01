import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ClipboardCheck, FileText } from 'lucide-react';
import { useApp } from '../../context/AppContext.jsx';
import { Banner, Button, DataTable, KpiStrip, PageHeader, PageSkeleton, SearchInput, StatusPill } from '../../components/ui/index.js';
import { API_BASE_URL, apiErrorMessage } from '../../utils/api.js';
import { formatDate, formatNaira } from '../../utils/format.js';

export default function MilestoneQueueApi() {
  const { accessToken } = useApp();
  const navigate = useNavigate();
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [reload, setReload] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    const load = async () => {
      setLoading(true); setError('');
      try {
        const response = await fetch(`${API_BASE_URL}/admin/milestones/pending?page=1&page_size=100`, { headers: { Authorization: `Bearer ${accessToken}`, Accept: 'application/json' }, signal: controller.signal });
        const payload = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(apiErrorMessage(payload, 'Could not load milestones awaiting review.'));
        setRows(Array.isArray(payload.items) ? payload.items : []);
      } catch (loadError) { if (loadError.name !== 'AbortError') { setRows([]); setError(loadError.message || 'Could not load milestone reviews.'); } }
      finally { if (!controller.signal.aborted) setLoading(false); }
    };
    load();
    return () => controller.abort();
  }, [accessToken, reload]);
  const visible = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return rows;
    return rows.filter((row) => [row.title, row.description, row.package_title, row.cooperative_name, row.tranche_name].join(' ').toLowerCase().includes(term));
  }, [rows, query]);
  if (loading) return <PageSkeleton />;
  return <div className="page">
    <PageHeader title="Milestone approval" subtitle="Review cooperative evidence and record an admin decision." />
    {error && <Banner tone="danger" title="Milestone queue unavailable">{error}<Button size="sm" variant="outline" onClick={() => setReload((value) => value + 1)}>Try again</Button></Banner>}
    <KpiStrip cells={[{ icon: <ClipboardCheck size={18} />, label: 'Awaiting review', value: rows.length, sub: 'Submitted milestone evidence' }]} />
    <DataTable
      rows={visible}
      loading={loading}
      pageSize={10}
      rowKey="id"
      totalLabel="milestones"
      emptyTitle="No milestones awaiting review"
      emptyText="Milestone submissions from cooperatives will appear here."
      toolbarLeft={<SearchInput value={query} onChange={setQuery} placeholder="Search milestone or cooperative" />}
      onRowClick={(row) => navigate(`/admin/milestones/${row.id}`)}
      columns={[
        { key: 'title', header: 'Milestone', sortable: true, render: (row) => <div><strong>{row.title || 'Milestone'}</strong><div className="cell-sub">{row.description}</div></div> },
        { key: 'package_title', header: 'Package', sortable: true, render: (row) => <div>{row.package_title || '—'}<div className="cell-sub">{row.cooperative_name || 'Cooperative'}</div></div> },
        { key: 'tranche_name', header: 'Tranche', render: (row) => <div>{row.tranche_name || `Tranche ${row.tranche_number || '—'}`}<div className="cell-sub">{row.tranche_amount != null ? formatNaira(row.tranche_amount) : ''}</div></div> },
        { key: 'evidence', header: 'Evidence', render: (row) => <span><FileText size={14} /> {row.evidence?.length || 0} files</span> },
        { key: 'created_at', header: 'Submitted', sortable: true, render: (row) => row.created_at ? formatDate(row.created_at) : '—' },
        { key: 'status', header: 'Status', render: (row) => <StatusPill>{String(row.status || 'PENDING').replaceAll('_', ' ')}</StatusPill> },
        { key: 'action', header: '', align: 'right', render: (row) => <Button size="sm" onClick={(event) => { event.stopPropagation(); navigate(`/admin/milestones/${row.id}`); }}>Review</Button> },
      ]}
    />
  </div>;
}
