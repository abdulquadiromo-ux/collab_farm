import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Building2, Clock, MailQuestion, BadgeCheck, ArrowRight, Check, X, Eye, ChevronLeft, ChevronRight } from 'lucide-react';
import { useApp, useSimulatedLoad } from '../../context/AppContext.jsx';
import { PageHeader, PageSkeleton, DataTable, StatusPill, Banner, KpiStrip, LinkButton, Button, Modal } from '../../components/ui/index.js';
import { formatDate } from '../../utils/format.js';
import { COOP_STATUSES } from '../../components/adma/helpers.js';
import { API_BASE_URL, apiErrorMessage } from '../../utils/api.js';
import { ReasonDialog } from '../../components/adma/Dialogs.jsx';
import SubmissionDetails from '../../components/adma/SubmissionDetails.jsx';
import '../../styles/pages/adma.css';

export default function CooperativeVerification() {
  const { data, accessToken, toast } = useApp();
  const navigate = useNavigate();
  const loading = useSimulatedLoad(350);
  const [allCooperatives, setAllCooperatives] = useState([]);
  const [directoryLoading, setDirectoryLoading] = useState(false);
  const [directoryError, setDirectoryError] = useState('');
  const [directoryReload, setDirectoryReload] = useState(0);
  const [pending, setPending] = useState([]);
  const [pendingMeta, setPendingMeta] = useState({ page: 1, page_size: 12, total: 0, total_pages: 0 });
  const [pendingLoading, setPendingLoading] = useState(false);
  const [pendingError, setPendingError] = useState('');
  const [reviewing, setReviewing] = useState(null);
  const [viewing, setViewing] = useState(null);
  const [reviewBusy, setReviewBusy] = useState(false);

  const loadPending = async (page = pendingMeta.page) => {
    if (!accessToken) { setPendingError('Sign in with an admin account to load pending cooperative reviews.'); return; }
    setPendingLoading(true); setPendingError('');
    try {
      const response = await fetch(`${API_BASE_URL}/admin/cooperatives/pending?page=${page}&page_size=12`, {
        headers: { Authorization: `Bearer ${accessToken}`, Accept: 'application/json' },
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(apiErrorMessage(payload, 'Could not load pending cooperative reviews.'));
      setPending(Array.isArray(payload.items) ? payload.items : []);
      setPendingMeta({ page: payload.page || page, page_size: payload.page_size || 12, total: payload.total || 0, total_pages: payload.total_pages || 0 });
    } catch (error) { setPendingError(error.message || 'Could not load pending cooperative reviews.'); }
    finally { setPendingLoading(false); }
  };

  useEffect(() => { loadPending(1); }, [accessToken]);

  useEffect(() => {
    if (!accessToken) return undefined;
    const controller = new AbortController();
    const loadAll = async () => {
      setDirectoryLoading(true);
      setDirectoryError('');
      try {
        const headers = { Authorization: `Bearer ${accessToken}`, Accept: 'application/json' };
        const records = [];
        let totalPages = 1;
        for (let page = 1; page <= totalPages; page += 1) {
          const response = await fetch(`${API_BASE_URL}/admin/cooperatives?page=${page}&page_size=100`, { headers, signal: controller.signal });
          const payload = await response.json().catch(() => ({}));
          if (!response.ok) throw new Error(apiErrorMessage(payload, 'Could not load the cooperative list.'));
          const body = payload.data || payload;
          const items = Array.isArray(body) ? body : Array.isArray(body.items) ? body.items : Array.isArray(body.cooperatives) ? body.cooperatives : [];
          records.push(...items);
          totalPages = Number(body.total_pages || body.pages || payload.total_pages || 1) || 1;
        }
        setAllCooperatives(records);
      } catch (error) {
        if (!controller.signal.aborted) {
          setAllCooperatives([]);
          setDirectoryError(error.message || 'Could not load the cooperative directory.');
        }
      } finally {
        if (!controller.signal.aborted) setDirectoryLoading(false);
      }
    };
    loadAll();
    return () => controller.abort();
  }, [accessToken, directoryReload]);

  const submitReview = async (note) => {
    if (!reviewing || !accessToken) return;
    setReviewBusy(true);
    try {
      const response = await fetch(`${API_BASE_URL}/admin/cooperatives/${encodeURIComponent(reviewing.id)}/verification`, {
        method: 'PATCH', headers: { Authorization: `Bearer ${accessToken}`, Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify({ approved: reviewing.approved, note: note.trim() || null }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(apiErrorMessage(payload, 'Could not submit the cooperative review.'));
      toast(`Cooperative ${reviewing.approved ? 'approved' : 'rejected'} successfully.`);
      const reviewed = payload.data || payload;
      setAllCooperatives((current) => current.map((coop) => {
        const coopId = coop.id || coop.cooperative_id || coop.cooperative?.id || coop.profile?.id;
        const matchesId = String(coopId || '') === String(reviewing.id) || String(coopId || '') === String(reviewed.id || '') || String(coopId || '') === String(reviewed.profile?.id || '');
        const reviewEmail = String(reviewing.email || '').trim().toLowerCase();
        const matchesEmail = Boolean(reviewEmail && String(coop.email || '').trim().toLowerCase() === reviewEmail);
        return matchesId || matchesEmail
          ? { ...coop, ...reviewed, id: coop.id || coopId, profile: { ...(coop.profile || {}), ...(reviewed.profile || {}) } }
          : coop;
      }));
      setReviewing(null);
      await loadPending(pendingMeta.page);
    } catch (error) { toast(error.message || 'Could not submit the cooperative review.', 'error'); }
    finally { setReviewBusy(false); }
  };

  const rows = useMemo(() => {
    const records = new Map(data.cooperatives.map((coop) => [String(coop.id), coop]));
    allCooperatives.forEach((coop) => {
      const id = coop.id || coop.cooperative_id || coop.cooperative?.id;
      if (id != null) records.set(String(id), { ...records.get(String(id)), ...coop, id: String(id) });
    });
    return [...records.values()].map((c) => {
    const rawStatus = String(c.verification_status || c.cooperative_verification_status || c.profile?.verification_status || c.status || '').toLowerCase().replace(/[\s-]+/g, '_');
    const isVerified = ['verified', 'approved', 'approved_admin', 'approved_by_admin', 'open_for_funding', 'active'].includes(rawStatus)
      || rawStatus.startsWith('approved_') || rawStatus.endsWith('_verified');
    const status = isVerified
      ? 'Verified'
      : rawStatus.includes('reject') ? 'Rejected'
        : rawStatus.includes('suspend') ? 'Suspended'
          : rawStatus.includes('review') ? 'Under Review'
            : rawStatus.includes('submit') ? 'Submitted' : 'Not verified';
    return {
      ...c,
      name: c.cooperative_name || c.name || c.profile?.cooperative_name || 'Unnamed cooperative',
      state: c.state || c.profile?.state || '',
      created: c.created_at || c.createdAt || c.registered_at || c.registeredAt || null,
      status,
      text: `${c.cooperative_name || c.name || c.profile?.cooperative_name || ''} ${c.regNumber || c.registration_number || c.profile?.registration_number || ''} ${c.state || c.profile?.state || ''}`,
    };
    });
  }, [data.cooperatives, allCooperatives]);

  if (loading) return <PageSkeleton />;

  const count = (st) => rows.filter((r) => r.status === st).length;
  const states = [...new Set(rows.map((r) => r.state))].sort();

  const columns = [
    {
      key: 'name', header: 'Cooperative', sortable: true,
      render: (r) => <div className="strong">{r.name}</div>,
    },
    { key: 'state', header: 'State', sortable: true },
    { key: 'created', header: 'Date created', sortable: true, sortValue: (r) => r.created || '', render: (r) => (r.created ? formatDate(r.created) : <span className="muted">—</span>) },
    { key: 'status', header: 'Status', sortable: true, render: (r) => <StatusPill>{r.status}</StatusPill> },
    { key: 'last', header: 'Last activity', sortable: true, sortValue: (r) => r.last || '', render: (r) => (r.last ? formatDate(r.last) : <span className="muted">None yet</span>) },
    { key: 'go', header: '', align: 'right', render: (r) => <LinkButton to={`/admin/verification/cooperatives/${r.id}`} variant="outline" size="sm" onClick={(e) => e.stopPropagation()}>Review <ArrowRight size={14} /></LinkButton> },
  ];

  return (
    <div className="page adma-page">
      <PageHeader
        title="Cooperative verification"
        subtitle="Review the cooperative’s submitted onboarding details and files before deciding on verification."
      />

      <KpiStrip
        cells={[
          { icon: <Building2 size={18} />, label: 'Submitted', value: count('Submitted'), sub: 'Not yet opened' },
          { icon: <Clock size={18} />, label: 'Under review', value: count('Under Review'), sub: 'Awaiting a decision' },
          { icon: <MailQuestion size={18} />, label: 'More information needed', value: count('Additional Information Required'), sub: 'Waiting for the cooperative' },
          { icon: <BadgeCheck size={18} />, label: 'Verified', value: `${count('Verified')} of ${rows.length}`, sub: 'Can submit funding requests' },
        ]}
      />

      {directoryError && <Banner tone="danger" title="Cooperative directory unavailable">{directoryError}<Button size="sm" variant="outline" onClick={() => setDirectoryReload((key) => key + 1)}>Try again</Button></Banner>}

      <section className="stack" aria-labelledby="pending-cooperative-reviews-title" style={{ marginBottom: 24 }}>
        <div className="row-wrap" style={{ justifyContent: 'space-between' }}>
          <div><h2 id="pending-cooperative-reviews-title" style={{ margin: 0 }}>Pending cooperative reviews</h2><p className="small muted">Live submissions awaiting a verification decision.</p></div>
          <span className="small muted">{pendingMeta.total} pending</span>
        </div>
        {pendingError && <Banner tone="danger" title="Cooperative reviews unavailable">{pendingError}<Button size="sm" variant="outline" onClick={() => loadPending(pendingMeta.page)}>Try again</Button></Banner>}
        <div className="table-card"><div className="table-wrap"><table className="data-table">
          <thead><tr><th>Cooperative</th><th>Location</th><th>Contact</th><th>Submitted</th><th>Status</th><th style={{ textAlign: 'right' }}>Decision</th></tr></thead>
          <tbody>{pendingLoading ? <tr><td colSpan="6">Loading pending cooperative reviews…</td></tr> : pending.map((item) => {
            const profile = item.profile || {};
            const coopName = profile.cooperative_name || `${item.first_name || ''} ${item.last_name || ''}`.trim() || item.email;
            return <tr key={item.id}>
              <td><div className="strong">{coopName}</div><div className="cell-sub">{profile.registration_number || 'Registration number not provided'}</div></td>
              <td>{[profile.lga, profile.state].filter(Boolean).join(', ') || '—'}</td>
              <td><div>{item.email || '—'}</div><div className="cell-sub">{item.phone_number || profile.phone_number || ''}</div></td>
              <td>{item.created_at ? formatDate(item.created_at) : '—'}</td><td><StatusPill>{item.verification_status || profile.verification_status || 'Pending'}</StatusPill></td>
              <td style={{ textAlign: 'right' }}><div className="row-wrap" style={{ justifyContent: 'flex-end', gap: 8 }}><Button size="sm" variant="outline" onClick={() => setViewing(item)}><Eye size={14} />Details</Button><Button size="sm" onClick={() => setReviewing({ ...item, approved: true })}><Check size={14} />Approve</Button><Button size="sm" variant="danger-outline" onClick={() => setReviewing({ ...item, approved: false })}><X size={14} />Reject</Button></div></td>
            </tr>;
          })}{!pendingLoading && !pendingError && pending.length === 0 && <tr><td colSpan="6" className="muted">No pending cooperative reviews.</td></tr>}</tbody>
        </table></div>{pendingMeta.total_pages > 1 && <div className="pagination-bar"><span className="muted">Page {pendingMeta.page} of {pendingMeta.total_pages}</span><div className="row-wrap"><Button size="sm" variant="outline" disabled={pendingLoading || pendingMeta.page <= 1} onClick={() => loadPending(pendingMeta.page - 1)}><ChevronLeft size={14} />Previous</Button><Button size="sm" variant="outline" disabled={pendingLoading || pendingMeta.page >= pendingMeta.total_pages} onClick={() => loadPending(pendingMeta.page + 1)}>Next<ChevronRight size={14} /></Button></div></div>}</div>
      </section>

      <ReasonDialog
        open={!!reviewing} onClose={() => !reviewBusy && setReviewing(null)} onConfirm={submitReview}
        title={`${reviewing?.approved ? 'Approve' : 'Reject'} ${reviewing?.profile?.cooperative_name || reviewing?.first_name || 'cooperative'}?`}
        message="This decision will update the cooperative’s verification status."
        label="Note" placeholder="Add an optional note for this decision." required={false} minLength={0}
        confirmLabel={reviewing?.approved ? 'Approve cooperative' : 'Reject cooperative'} tone={reviewing?.approved ? 'green' : 'danger'}
      />

      <Modal open={!!viewing} onClose={() => setViewing(null)} title={viewing ? `${viewing.profile?.cooperative_name || viewing.email || 'Cooperative'} · onboarding details` : ''} wide footer={<Button variant="outline" onClick={() => setViewing(null)}>Close</Button>}>
        {viewing && <SubmissionDetails record={viewing} title="Cooperative onboarding details and submitted documents" />}
      </Modal>

      <DataTable
        rows={rows}
        loading={directoryLoading}
        columns={columns}
        rowKey="id"
        pageSize={10}
        searchKeys={['text']}
        searchPlaceholder="Search by name, registration number or state"
        totalLabel="cooperatives"
        onRowClick={(r) => navigate(`/admin/verification/cooperatives/${r.id}`)}
        defaultSort={{ key: 'created', dir: 'desc' }}
        emptyTitle="No cooperatives registered yet"
        emptyText="Cooperatives appear here when they register."
        filters={[
          { key: 'status', allLabel: 'All statuses', options: COOP_STATUSES },
          { key: 'state', allLabel: 'All states', options: states },
        ]}
      />
    </div>
  );
}
