import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Banknote, Check, FileText, X } from 'lucide-react';
import { useApp } from '../../context/AppContext.jsx';
import { Banner, Breadcrumb, Button, Card, CardHeader, InfoList, Modal, PageHeader, PageSkeleton, StatusPill, TextAreaField, TextField } from '../../components/ui/index.js';
import { API_BASE_URL, apiErrorMessage } from '../../utils/api.js';
import { formatNaira, formatDateTime } from '../../utils/format.js';

const statusLabel = (value) => String(value || 'PENDING').replaceAll('_', ' ').toLowerCase().replace(/\b\w/g, (char) => char.toUpperCase());

export default function MilestoneReviewApi() {
  const { id } = useParams();
  const { accessToken, toast } = useApp();
  const [milestone, setMilestone] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [payOnApproval, setPayOnApproval] = useState(false);
  const [preview, setPreview] = useState(null);
  const [payoutOpen, setPayoutOpen] = useState(false);
  const [payoutNotes, setPayoutNotes] = useState('');
  const [bankCode, setBankCode] = useState('');

  const loadMilestone = async () => {
    setLoading(true); setError('');
    try {
      const response = await fetch(`${API_BASE_URL}/admin/milestones/${encodeURIComponent(id)}`, { headers: { Authorization: `Bearer ${accessToken}`, Accept: 'application/json' } });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(apiErrorMessage(payload, 'Could not load milestone details.'));
      setMilestone(payload.data || payload);
    } catch (loadError) { setError(loadError.message || 'Could not load milestone details.'); }
    finally { setLoading(false); }
  };
  useEffect(() => { loadMilestone(); }, [id, accessToken]);

  const review = async (approved) => {
    if (!approved && note.trim().length < 3) { setError('Add a note explaining why the milestone is rejected.'); return; }
    setBusy(true); setError('');
    try {
      const response = await fetch(`${API_BASE_URL}/admin/milestones/${encodeURIComponent(id)}/review`, {
        method: 'PATCH', headers: { Authorization: `Bearer ${accessToken}`, Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify({ approved, note: note.trim() || null, disburse_now: approved && payOnApproval }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(apiErrorMessage(payload, 'Could not submit the milestone decision.'));
      setMilestone(payload.data || payload); setPreview(null); setNote(''); setPayOnApproval(false);
      toast(approved ? (payOnApproval ? 'Milestone approved and payout requested.' : 'Milestone approved.') : 'Milestone rejected.');
    } catch (reviewError) { setError(reviewError.message || 'Could not submit the milestone decision.'); }
    finally { setBusy(false); }
  };

  const loadPayoutPreview = async () => {
    setBusy(true); setError('');
    try {
      const response = await fetch(`${API_BASE_URL}/admin/disbursements/wallet/payout-preview/${encodeURIComponent(id)}`, { headers: { Authorization: `Bearer ${accessToken}`, Accept: 'application/json' } });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(apiErrorMessage(payload, 'Could not load payout preview.'));
      setPreview(payload.data || payload); setPayoutOpen(true);
    } catch (previewError) { setError(previewError.message || 'Could not load payout preview.'); }
    finally { setBusy(false); }
  };

  const disburse = async () => {
    if (!preview?.can_disburse) return;
    setBusy(true); setError('');
    try {
      const response = await fetch(`${API_BASE_URL}/admin/disbursements/wallet/disburse/${encodeURIComponent(id)}`, {
        method: 'POST', headers: { Authorization: `Bearer ${accessToken}`, Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify({ notes: payoutNotes.trim() || null, bank_code: bankCode.trim() || preview.bank_code || null }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(apiErrorMessage(payload, 'Could not disburse this milestone tranche.'));
      setMilestone(payload.milestone || milestone); setPayoutOpen(false); setPreview(null);
      toast(`Payout sent${payload.paystack_reference ? ` (${payload.paystack_reference})` : ''}.`);
    } catch (payoutError) { setError(payoutError.message || 'Could not disburse this milestone tranche.'); }
    finally { setBusy(false); }
  };

  if (loading) return <PageSkeleton />;
  if (!milestone) return <div className="page"><Banner tone="danger" title="Milestone unavailable">{error || 'This milestone could not be loaded.'}<Button size="sm" variant="outline" onClick={loadMilestone}>Try again</Button></Banner></div>;
  const status = String(milestone.status || '').toUpperCase();
  const canReview = ['PENDING', 'UNDER_REVIEW'].includes(status) && !milestone.is_approved;
  const payout = milestone.payout_details || {};
  const evidence = milestone.evidence || [];

  return <div className="page">
    <Breadcrumb items={[{ label: 'Milestone approval', to: '/admin/milestones' }, { label: milestone.title || 'Milestone' }]} />
    <PageHeader title={milestone.title || 'Milestone review'} subtitle={`${milestone.package_title || 'Package'} · ${milestone.cooperative_name || 'Cooperative'}`} actions={<StatusPill>{statusLabel(milestone.status)}</StatusPill>} />
    {error && <Banner tone="danger" title="Action unavailable">{error}</Banner>}
    <div className="grid-main">
      <div className="stack">
        <Card><CardHeader title="Milestone submission" subtitle={milestone.tranche_name || `Tranche ${milestone.tranche_number || '—'}`} />
          <InfoList compact items={[
            ['Description', milestone.description || '—'], ['Cooperative', milestone.cooperative_name || '—'], ['Submitted by', milestone.submitted_by_name || '—'],
            ['Submitted', milestone.created_at ? formatDateTime(milestone.created_at) : '—'], ['Tranche amount', formatNaira(milestone.tranche_amount)],
            ...(payout.account_name || payout.bank_name || payout.account_number ? [['Payout account', [payout.account_name, payout.bank_name, payout.account_number].filter(Boolean).join(' · ')]] : []),
          ]} />
        </Card>
        <Card><CardHeader title={`Required conditions (${milestone.required_conditions?.length || 0})`} />
          {milestone.required_conditions?.length ? <ul className="stack-sm">{milestone.required_conditions.map((condition, index) => <li key={index}>{condition}</li>)}</ul> : <p className="small muted">No additional conditions listed.</p>}
        </Card>
        <Card><CardHeader title={`Evidence (${evidence.length})`} />
          {evidence.length ? <ul className="stack-sm">{evidence.map((item, index) => { const url = typeof item === 'string' ? item : item.url || item.file_url || item.download_url; const name = typeof item === 'string' ? item.split('/').pop() : item.file_name || item.filename || item.name || `Evidence ${index + 1}`; return <li className="row-wrap" key={item.id || index}><FileText size={16} />{url ? <a href={url} target="_blank" rel="noreferrer">{name}</a> : <span>{name}</span>}</li>; })}</ul> : <p className="small muted">No evidence was attached.</p>}
        </Card>
        {milestone.review_note && <Banner tone="info" title="Previous review note">{milestone.review_note}</Banner>}
      </div>
      <Card><CardHeader title="Admin decision" subtitle="The cooperative will see the decision and note." />
        {canReview ? <div className="stack">
          <TextAreaField label="Review note" value={note} onChange={(event) => setNote(event.target.value)} placeholder="Add a note for the cooperative" hint="Required when rejecting; optional when approving." />
          <label className="row-wrap small"><input type="checkbox" checked={payOnApproval} onChange={(event) => setPayOnApproval(event.target.checked)} />Approve and pay this tranche now</label>
          {payOnApproval && <Banner tone="warn">This also starts a Paystack payout immediately after approval. Leave unchecked to use the separate wallet payout step.</Banner>}
          <div className="row-wrap"><Button variant="danger-outline" loading={busy} onClick={() => review(false)}><X size={16} />Reject</Button><Button loading={busy} onClick={() => review(true)}><Check size={16} />Approve milestone</Button></div>
        </div> : <div className="stack">
          <Banner tone={milestone.is_approved || status === 'APPROVED' ? 'green' : 'info'} title={statusLabel(milestone.status)}>{milestone.review_note || 'There is no new review note.'}{milestone.reviewed_by_name ? ` — ${milestone.reviewed_by_name}` : ''}</Banner>
          {(milestone.is_approved || status === 'APPROVED') && <Button variant="outline-green" loading={busy} onClick={loadPayoutPreview}><Banknote size={16} />Preview payout</Button>}
          <Link to="/admin/milestones" className="small">Back to milestone queue</Link>
        </div>}
      </Card>
    </div>
    <Modal open={payoutOpen} onClose={() => !busy && setPayoutOpen(false)} title="Payout preview" footer={<><Button variant="outline" disabled={busy} onClick={() => setPayoutOpen(false)}>Cancel</Button><Button loading={busy} disabled={!preview?.can_disburse} onClick={disburse}><Banknote size={16} />Send payout</Button></>}>
      {preview && <div className="stack">
        <InfoList compact items={[
          ['Cooperative', preview.cooperative_name || milestone.cooperative_name || '—'], ['Tranche', preview.tranche_name || milestone.tranche_name || '—'],
          ['Amount', formatNaira(preview.tranche_amount)], ['Account name', preview.account_name || '—'], ['Bank', preview.bank_name || '—'],
          ['Account number', preview.account_number || '—'], ['Wallet balance', formatNaira(preview.wallet_balance ?? preview.available_balance)], ['Can disburse', preview.can_disburse ? 'Yes' : 'No'],
        ]} />
        {preview.blocking_reason && <Banner tone="warn" title="Payout blocked">{preview.blocking_reason}</Banner>}
        <TextField label="Bank code override" optional value={bankCode} onChange={(event) => setBankCode(event.target.value)} placeholder={preview.bank_code || 'Optional'} />
        <TextAreaField label="Payout note" optional value={payoutNotes} onChange={(event) => setPayoutNotes(event.target.value)} />
      </div>}
    </Modal>
  </div>;
}
