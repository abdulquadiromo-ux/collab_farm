import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { UserCog, Clock, MailQuestion, BadgeCheck, ArrowRight, Check, X, Eye, ChevronLeft, ChevronRight } from 'lucide-react';
import { useApp, useSimulatedLoad } from '../../context/AppContext.jsx';
import { PageHeader, PageSkeleton, DataTable, StatusPill, Avatar, Banner, KpiStrip, LinkButton, Button, Modal } from '../../components/ui/index.js';
import { formatDate, formatEnum } from '../../utils/format.js';
import { verificationSubjects, VERIFICATION_STATUSES, ROLE_LABEL } from '../../components/adma/helpers.js';
import { API_BASE_URL, apiErrorMessage, normaliseVerificationStatus } from '../../utils/api.js';
import { ReasonDialog } from '../../components/adma/Dialogs.jsx';
import SubmissionDetails from '../../components/adma/SubmissionDetails.jsx';
import '../../styles/pages/adma.css';

export default function UserVerification() {
  const { data, accessToken, toast } = useApp();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const roleFilter = searchParams.get('role');
  const loading = useSimulatedLoad(350);
  const [pending, setPending] = useState([]);
  const [pendingMeta, setPendingMeta] = useState({ page: 1, page_size: 12, total: 0, total_pages: 0 });
  const [pendingLoading, setPendingLoading] = useState(false);
  const [pendingError, setPendingError] = useState('');
  const [allInvestors, setAllInvestors] = useState([]);
  const [investorDirectoryLoading, setInvestorDirectoryLoading] = useState(false);
  const [investorDirectoryError, setInvestorDirectoryError] = useState('');
  const [reviewing, setReviewing] = useState(null);
  const [viewing, setViewing] = useState(null);
  const [reviewBusy, setReviewBusy] = useState(false);
  const [reviewedInvestors, setReviewedInvestors] = useState({});

  const loadPending = async (page = pendingMeta.page) => {
    if (!accessToken) { setPendingError('Sign in with an admin account to load pending investor reviews.'); return; }
    setPendingLoading(true); setPendingError('');
    try {
      const response = await fetch(`${API_BASE_URL}/admin/investors/pending?page=${page}&page_size=12`, {
        headers: { Authorization: `Bearer ${accessToken}`, Accept: 'application/json' },
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(apiErrorMessage(payload, 'Could not load pending investor reviews.'));
      setPending(Array.isArray(payload.items) ? payload.items : []);
      setPendingMeta({ page: payload.page || page, page_size: payload.page_size || 12, total: payload.total || 0, total_pages: payload.total_pages || 0 });
    } catch (error) { setPendingError(error.message || 'Could not load pending investor reviews.'); }
    finally { setPendingLoading(false); }
  };

  useEffect(() => { loadPending(1); }, [accessToken]);

  useEffect(() => {
    if (!accessToken || roleFilter !== 'investor') return undefined;
    const controller = new AbortController();
    const loadInvestors = async () => {
      setInvestorDirectoryLoading(true);
      setInvestorDirectoryError('');
      try {
        const headers = { Authorization: `Bearer ${accessToken}`, Accept: 'application/json' };
        const records = [];
        let page = 1;
        let totalPages = 1;
        while (page <= totalPages) {
          const response = await fetch(`${API_BASE_URL}/admin/investors?page=${page}&page_size=100`, { headers, signal: controller.signal });
          const payload = await response.json().catch(() => ({}));
          if (!response.ok) throw new Error(apiErrorMessage(payload, 'Could not load all investors.'));
          const body = payload.data || payload;
          const items = Array.isArray(body) ? body : Array.isArray(body.items) ? body.items : Array.isArray(body.investors) ? body.investors : [];
          records.push(...items);
          const reportedPages = Number(body.total_pages || body.pages || payload.total_pages || 0);
          const total = Number(body.total || payload.total || 0);
          totalPages = Math.max(page, reportedPages || Math.ceil(total / 100) || 1);
          page += 1;
        }
        if (!controller.signal.aborted) setAllInvestors(records);
      } catch (error) {
        if (!controller.signal.aborted) {
          setAllInvestors([]);
          setInvestorDirectoryError(error.message || 'Could not load all investors.');
        }
      } finally {
        if (!controller.signal.aborted) setInvestorDirectoryLoading(false);
      }
    };
    loadInvestors();
    return () => controller.abort();
  }, [accessToken, roleFilter]);

  const submitReview = async (note) => {
    if (!reviewing || !accessToken) return;
    setReviewBusy(true);
    try {
      const response = await fetch(`${API_BASE_URL}/admin/investors/${encodeURIComponent(reviewing.id)}/verification`, {
        method: 'PATCH', headers: { Authorization: `Bearer ${accessToken}`, Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify({ approved: reviewing.approved, note: note.trim() || null }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(apiErrorMessage(payload, 'Could not submit the investor review.'));
      toast(`Investor ${reviewing.approved ? 'approved' : 'rejected'} successfully.`);
      const reviewed = payload.data || payload;
      setReviewedInvestors((current) => ({ ...current, [String(reviewed.email || reviewing.email || '').toLowerCase()]: reviewed }));
      setReviewing(null);
      await loadPending(pendingMeta.page);
    } catch (error) { toast(error.message || 'Could not submit the investor review.', 'error'); }
    finally { setReviewBusy(false); }
  };

  const rows = useMemo(() => {
    if (roleFilter === 'investor') return allInvestors.map((investor) => {
      const email = investor.email || investor.profile?.email || '';
      const reviewed = reviewedInvestors[String(email).toLowerCase()];
      const status = normaliseVerificationStatus(reviewed?.verification_status || investor.verification_status || investor.status) || reviewed?.verification_status || investor.verification_status || investor.status || 'Unknown';
      const name = [investor.first_name || investor.profile?.first_name, investor.last_name || investor.profile?.last_name].filter(Boolean).join(' ')
        || investor.full_name || investor.name || email || 'Unnamed investor';
      return {
        id: investor.id || investor.investor_id || investor.profile?.id,
        name, email, role: 'investor', submittedAt: investor.created_at || investor.registered_at || investor.createdAt || null,
        status, text: `${name} ${email} Investor`,
      };
    });
    return verificationSubjects(data).map((s) => {
    const reviewed = s.role === 'investor' ? reviewedInvestors[String(s.email || '').toLowerCase()] : null;
    const status = reviewed ? (normaliseVerificationStatus(reviewed.verification_status) || reviewed.verification_status || s.status) : s.status;
    return { ...s, status, text: `${s.name} ${s.email} ${ROLE_LABEL[s.role] || s.role}` };
    }).filter((r) => !['investor', 'farmer'].includes(roleFilter) || r.role === roleFilter);
  }, [allInvestors, data, roleFilter, reviewedInvestors]);

  if (loading) return <PageSkeleton />;

  const count = (st) => rows.filter((r) => r.status === st).length;
  const open = (r) => navigate(`/admin/verification/users/${r.id}`);

  const columns = [
    {
      key: 'name', header: 'Person', sortable: true,
      render: (r) => (
        <div className="cell-person">
          <Avatar name={r.name} />
          <div><div>{r.name}</div><div className="cell-sub" style={{ fontWeight: 400 }}>{r.email}</div></div>
        </div>
      ),
    },
    { key: 'role', header: 'Role', sortable: true, render: (r) => <span className="adma-role">{ROLE_LABEL[r.role] || r.role}</span> },
    { key: 'submittedAt', header: 'Submitted', sortable: true, sortValue: (r) => r.submittedAt || '', render: (r) => (r.submittedAt ? formatDate(r.submittedAt) : <span className="muted">Not recorded</span>) },
    { key: 'status', header: 'Status', sortable: true, render: (r) => <StatusPill>{r.status}</StatusPill> },
    { key: 'go', header: '', align: 'right', render: (r) => roleFilter === 'investor'
      ? <Button variant="outline" size="sm" onClick={(e) => { e.stopPropagation(); const investor = allInvestors.find((item) => String(item.id || item.investor_id || item.profile?.id) === String(r.id)); if (investor) setViewing(investor); }}>Details</Button>
      : <LinkButton to={`/admin/verification/users/${r.id}`} variant="outline" size="sm" onClick={(e) => e.stopPropagation()}>Review <ArrowRight size={14} /></LinkButton> },
  ];

  return (
    <div className="page adma-page">
      <PageHeader
        title="User verification"
        subtitle="Review investor and farmer onboarding details and submitted files before deciding on verification. This does not approve funding."
      />

      <KpiStrip
        cells={[
          { icon: <UserCog size={18} />, label: 'Submitted', value: count('Submitted'), sub: 'Not yet opened' },
          { icon: <Clock size={18} />, label: 'Under review', value: count('Under Review'), sub: 'A reviewer is checking' },
          { icon: <MailQuestion size={18} />, label: 'More information needed', value: count('Additional Information Required'), sub: 'Waiting for the person' },
          { icon: <BadgeCheck size={18} />, label: 'Verified', value: count('Verified'), sub: 'Approved in this list' },
        ]}
      />

      {roleFilter !== 'farmer' && <section className="stack" aria-labelledby="pending-investor-reviews-title" style={{ marginBottom: 24 }}>
        <div className="row-wrap" style={{ justifyContent: 'space-between' }}>
          <div><h2 id="pending-investor-reviews-title" style={{ margin: 0 }}>Pending investor reviews</h2><p className="small muted">Live submissions awaiting a verification decision.</p></div>
          <span className="small muted">{pendingMeta.total} pending</span>
        </div>
        {pendingError && <Banner tone="danger" title="Investor reviews unavailable">{pendingError}<Button size="sm" variant="outline" onClick={() => loadPending(pendingMeta.page)}>Try again</Button></Banner>}
        <div className="table-card"><div className="table-wrap"><table className="data-table">
          <thead><tr><th>Investor</th><th>Type</th><th>Submitted</th><th>Status</th><th style={{ textAlign: 'right' }}>Decision</th></tr></thead>
          <tbody>{pendingLoading ? <tr><td colSpan="5">Loading pending investor reviews…</td></tr> : pending.map((investor) => <tr key={investor.id}>
            <td><div className="cell-person"><Avatar name={`${investor.first_name || ''} ${investor.last_name || ''}`} /><div><div>{`${investor.first_name || ''} ${investor.last_name || ''}`.trim() || investor.email}</div><div className="cell-sub">{investor.email}{investor.phone_number ? ` · ${investor.phone_number}` : ''}</div></div></div></td>
            <td>{formatEnum(investor.investor_type, '—')}</td><td>{investor.created_at ? formatDate(investor.created_at) : '—'}</td><td><StatusPill>{investor.verification_status || 'Pending'}</StatusPill></td>
            <td style={{ textAlign: 'right' }}><div className="row-wrap" style={{ justifyContent: 'flex-end', gap: 8 }}><Button size="sm" variant="outline" onClick={() => setViewing(investor)}><Eye size={14} />Details</Button><Button size="sm" onClick={() => setReviewing({ ...investor, approved: true })}><Check size={14} />Approve</Button><Button size="sm" variant="danger-outline" onClick={() => setReviewing({ ...investor, approved: false })}><X size={14} />Reject</Button></div></td>
          </tr>)}{!pendingLoading && !pendingError && pending.length === 0 && <tr><td colSpan="5" className="muted">No pending investor reviews.</td></tr>}</tbody>
        </table></div>{pendingMeta.total_pages > 1 && <div className="pagination-bar"><span className="muted">Page {pendingMeta.page} of {pendingMeta.total_pages}</span><div className="row-wrap"><Button size="sm" variant="outline" disabled={pendingLoading || pendingMeta.page <= 1} onClick={() => loadPending(pendingMeta.page - 1)}><ChevronLeft size={14} />Previous</Button><Button size="sm" variant="outline" disabled={pendingLoading || pendingMeta.page >= pendingMeta.total_pages} onClick={() => loadPending(pendingMeta.page + 1)}>Next<ChevronRight size={14} /></Button></div></div>}</div>
      </section>}

      {roleFilter === 'investor' && investorDirectoryError && <Banner tone="danger" title="Investor directory unavailable">{investorDirectoryError}</Banner>}

      <ReasonDialog
        open={!!reviewing} onClose={() => !reviewBusy && setReviewing(null)} onConfirm={submitReview}
        title={`${reviewing?.approved ? 'Approve' : 'Reject'} ${reviewing?.first_name || 'investor'} ${reviewing?.last_name || ''}?`}
        message="This decision will update the investor’s verification status."
        label="Note" placeholder="Add an optional note for this decision." required={false} minLength={0}
        confirmLabel={reviewing?.approved ? 'Approve investor' : 'Reject investor'} tone={reviewing?.approved ? 'green' : 'danger'}
      />

      <Modal open={!!viewing} onClose={() => setViewing(null)} title={viewing ? `${[viewing.first_name, viewing.last_name].filter(Boolean).join(' ') || viewing.email || 'Investor'} · onboarding details` : ''} wide footer={<Button variant="outline" onClick={() => setViewing(null)}>Close</Button>}>
        {viewing && <SubmissionDetails record={viewing} title="Investor onboarding details and submitted documents" />}
      </Modal>

      <DataTable
        key={roleFilter || 'all'}
        rows={rows}
        loading={roleFilter === 'investor' && investorDirectoryLoading}
        columns={columns}
        rowKey="id"
        pageSize={10}
        searchKeys={["text"]}
        searchPlaceholder="Search by name or email"
        totalLabel={roleFilter === 'investor' ? 'investors' : 'people'}
        onRowClick={roleFilter === 'investor'
          ? (row) => { const investor = allInvestors.find((item) => String(item.id || item.investor_id || item.profile?.id) === String(row.id)); if (investor) setViewing(investor); }
          : open}
        defaultSort={{ key: 'submittedAt', dir: 'desc' }}
        emptyTitle={roleFilter === 'investor' ? 'No investors found' : 'No registrations to verify'}
        emptyText={roleFilter === 'investor' ? 'All platform investors will appear here.' : 'New investor and farmer registrations will appear here.'}
        filters={roleFilter === 'investor'
          ? [{ key: 'status', allLabel: 'All statuses', options: [...VERIFICATION_STATUSES, 'Draft'] }]
          : [
            { key: 'role', allLabel: 'All roles', options: [{ value: 'investor', label: 'Investor' }, { value: 'farmer', label: 'Farmer' }, { value: 'cooperative', label: 'Cooperative' }] },
            { key: 'status', allLabel: 'All statuses', options: VERIFICATION_STATUSES },
          ]}
      />
    </div>
  );
}
