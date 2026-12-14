import { useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { Banknote, Check, ExternalLink, FileText, Image as ImageIcon, X } from 'lucide-react';
import { useApp } from '../../context/AppContext.jsx';
import {
  Banner,
  Breadcrumb,
  Button,
  Card,
  CardHeader,
  InfoList,
  Modal,
  PageHeader,
  PageSkeleton,
  StatusPill,
  TextAreaField,
  TextField,
} from '../../components/ui/index.js';
import { API_BASE_URL, apiErrorMessage } from '../../utils/api.js';
import { formatDateTime, formatNaira } from '../../utils/format.js';
import {
  cleanBackendText,
  formatPackageLabel,
  formatPackageStatus,
  formatPackageValue,
} from '../../components/adma/PackageDetails.jsx';
import '../../styles/pages/adma.css';

const KNOWN_MILESTONE_KEYS = new Set([
  'id',
  'package_id',
  'package_code',
  'package_title',
  'cooperative_id',
  'cooperative_name',
  'tranche_number',
  'tranche_name',
  'tranche_amount',
  'required_conditions',
  'title',
  'description',
  'evidence',
  'status',
  'is_approved',
  'is_disbursed',
  'disbursement_requested',
  'submitted_by_name',
  'review_note',
  'reviewed_by_name',
  'reviewed_at',
  'disbursed_at',
  'disbursement_ids',
  'payout_details',
  'created_at',
  'updated_at',
]);

function formatContentType(contentType = '', filename = '', url = '') {
  const ct = String(contentType || '').toLowerCase();
  if (ct.includes('pdf') || /\.pdf(\?|$)/i.test(filename || url)) return 'PDF document';
  if (ct.includes('png') || /\.png(\?|$)/i.test(filename || url)) return 'PNG image';
  if (ct.includes('jpeg') || ct.includes('jpg') || /\.jpe?g(\?|$)/i.test(filename || url)) return 'JPEG image';
  if (ct.includes('webp') || /\.webp(\?|$)/i.test(filename || url)) return 'WEBP image';
  if (ct.startsWith('image/')) return 'Image file';
  if (ct.includes('word') || /\.docx?(\?|$)/i.test(filename || url)) return 'Word document';
  if (ct.includes('sheet') || ct.includes('excel') || /\.xlsx?(\?|$)/i.test(filename || url)) return 'Spreadsheet';
  return ct ? cleanBackendText(ct.split('/').pop()) : 'Submitted file';
}

function isImageEvidence(contentType = '', filename = '', url = '') {
  const ct = String(contentType || '').toLowerCase();
  return ct.startsWith('image/') || /\.(png|jpe?g|webp|gif)(\?|$)/i.test(filename || url);
}

export default function MilestoneReviewApi() {
  const { id } = useParams();
  const location = useLocation();
  const initialMilestone = location.state?.milestone && String(location.state.milestone.id) === String(id)
    ? location.state.milestone
    : null;

  const { accessToken, toast } = useApp();
  const [milestone, setMilestone] = useState(initialMilestone);
  const [loading, setLoading] = useState(!initialMilestone);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [payOnApproval, setPayOnApproval] = useState(false);
  const [preview, setPreview] = useState(null);
  const [payoutOpen, setPayoutOpen] = useState(false);
  const [payoutNotes, setPayoutNotes] = useState('');
  const [bankCode, setBankCode] = useState('');

  const loadMilestone = async () => {
    if (!accessToken) {
      setError('Sign in with an admin account to view milestone details.');
      setLoading(false);
      return;
    }
    setLoading((current) => (!milestone ? true : current));
    setError('');
    try {
      const response = await fetch(`${API_BASE_URL}/admin/milestones/${encodeURIComponent(id)}`, {
        headers: { Authorization: `Bearer ${accessToken}`, Accept: 'application/json' },
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(apiErrorMessage(payload, 'Could not load milestone details.'));
      setMilestone(payload.data || payload);
    } catch (loadError) {
      setError(loadError.message || 'Could not load milestone details.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadMilestone();
  }, [id, accessToken]);

  const review = async (approved) => {
    if (!approved && note.trim().length < 3) {
      setError('Add a note of at least 3 characters explaining why the milestone is rejected.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const response = await fetch(`${API_BASE_URL}/admin/milestones/${encodeURIComponent(id)}/review`, {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          Accept: 'application/json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          approved,
          note: note.trim() || null,
          disburse_now: approved && payOnApproval,
        }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(apiErrorMessage(payload, 'Could not submit the milestone decision.'));
      setMilestone(payload.data || payload);
      setPreview(null);
      setNote('');
      setPayOnApproval(false);
      toast(
        approved
          ? (payOnApproval ? 'Milestone approved and payout requested.' : 'Milestone approved.')
          : 'Milestone rejected.',
      );
    } catch (reviewError) {
      setError(reviewError.message || 'Could not submit the milestone decision.');
    } finally {
      setBusy(false);
    }
  };

  const loadPayoutPreview = async () => {
    setBusy(true);
    setError('');
    try {
      const response = await fetch(`${API_BASE_URL}/admin/disbursements/wallet/payout-preview/${encodeURIComponent(id)}`, {
        headers: { Authorization: `Bearer ${accessToken}`, Accept: 'application/json' },
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(apiErrorMessage(payload, 'Could not load payout preview.'));
      setPreview(payload.data || payload);
      setPayoutOpen(true);
    } catch (previewError) {
      setError(previewError.message || 'Could not load payout preview.');
    } finally {
      setBusy(false);
    }
  };

  const disburse = async () => {
    if (!preview?.can_disburse) return;
    setBusy(true);
    setError('');
    try {
      const defaultBankCode = preview.payout_details?.bank_code || preview.bank_code || null;
      const response = await fetch(`${API_BASE_URL}/admin/disbursements/wallet/disburse/${encodeURIComponent(id)}`, {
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
      if (!response.ok) throw new Error(apiErrorMessage(payload, 'Could not disburse this milestone installment.'));
      setMilestone(payload.milestone || milestone);
      setPayoutOpen(false);
      setPreview(null);
      setPayoutNotes('');
      setBankCode('');
      toast(`Payout sent${payload.paystack_reference ? ` (${payload.paystack_reference})` : ''}.`);
    } catch (payoutError) {
      setError(payoutError.message || 'Could not disburse this milestone installment.');
    } finally {
      setBusy(false);
    }
  };

  if (loading && !milestone) return <PageSkeleton />;
  if (!milestone) {
    return (
      <div className="page adma-page">
        <Breadcrumb items={[{ label: 'Milestone approval', to: '/admin/milestones' }, { label: 'Unavailable' }]} />
        <Banner tone="danger" title="Milestone unavailable">
          {error || 'This milestone could not be loaded.'}{' '}
          <Button size="sm" variant="outline" onClick={loadMilestone}>Try again</Button>
        </Banner>
      </div>
    );
  }

  const statusKey = String(milestone.status || 'PENDING').trim().toUpperCase();
  const isApproved = Boolean(milestone.is_approved || statusKey === 'APPROVED');
  const isRejected = statusKey === 'REJECTED';
  const canReview = ['PENDING', 'UNDER_REVIEW'].includes(statusKey) && !isApproved;
  const formattedStatus = formatPackageStatus(milestone.status || 'Pending');

  const payout = milestone.payout_details || null;
  const conditions = Array.isArray(milestone.required_conditions) ? milestone.required_conditions : [];
  const evidence = Array.isArray(milestone.evidence) ? milestone.evidence : [];
  const disbursementIds = Array.isArray(milestone.disbursement_ids) ? milestone.disbursement_ids : [];

  const trancheLabel = [
    milestone.tranche_number != null ? `Installment ${milestone.tranche_number}` : '',
    milestone.tranche_name ? cleanBackendText(milestone.tranche_name) : '',
  ].filter(Boolean).join(' · ');

  const submissionRows = [
    ['Status', <StatusPill key="status">{formattedStatus}</StatusPill>],
    ['Milestone title', cleanBackendText(milestone.title) || 'Untitled milestone'],
    ['Description', milestone.description ? <span key="desc" style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{cleanBackendText(milestone.description)}</span> : <span className="muted">Not provided</span>],
    ['Package', cleanBackendText(milestone.package_title) || 'Not provided'],
    ...(milestone.package_code ? [['Package code', milestone.package_code]] : []),
    ['Cooperative', cleanBackendText(milestone.cooperative_name || payout?.cooperative_name) || 'Not provided'],
    ['Installment', trancheLabel || 'Not provided'],
    ['Installment amount', milestone.tranche_amount != null ? formatNaira(milestone.tranche_amount) : <span className="muted">Not provided</span>],
    ['Submitted by', cleanBackendText(milestone.submitted_by_name) || <span className="muted">Not recorded</span>],
    ['Submitted on', milestone.created_at ? formatDateTime(milestone.created_at) : <span className="muted">Not recorded</span>],
    ...(milestone.updated_at && milestone.updated_at !== milestone.created_at ? [['Last updated', formatDateTime(milestone.updated_at)]] : []),
    ['Disbursement requested', milestone.disbursement_requested ? 'Yes' : 'No'],
    ['Disbursement status', milestone.is_disbursed ? (milestone.disbursed_at ? `Disbursed on ${formatDateTime(milestone.disbursed_at)}` : 'Disbursed') : 'Not disbursed yet'],
    ...(disbursementIds.length > 0 ? [['Disbursement references', disbursementIds.join(', ')]] : []),
    ...(milestone.reviewed_by_name ? [['Reviewed by', cleanBackendText(milestone.reviewed_by_name)]] : []),
    ...(milestone.reviewed_at ? [['Reviewed on', formatDateTime(milestone.reviewed_at)]] : []),
    ...(milestone.review_note ? [['Review note', <span key="note" style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{cleanBackendText(milestone.review_note)}</span>]] : []),
  ];

  // Include any additional unexpected backend fields so nothing submitted is ever hidden
  const seenLabels = new Set(submissionRows.map(([label]) => label));
  Object.entries(milestone).forEach(([key, value]) => {
    if (KNOWN_MILESTONE_KEYS.has(key) || key.startsWith('__') || /password|secret|token/i.test(key)) return;
    if (value == null || value === '') return;
    if (Array.isArray(value) && value.length === 0) return;
    const label = formatPackageLabel(key);
    if (seenLabels.has(label)) return;
    seenLabels.add(label);
    submissionRows.push([label, formatPackageValue(value, key)]);
  });

  const payoutRows = payout ? [
    ...(payout.cooperative_name ? [['Cooperative', cleanBackendText(payout.cooperative_name)]] : []),
    ['Installment', [payout.tranche_number != null ? `Installment ${payout.tranche_number}` : '', payout.tranche_name ? cleanBackendText(payout.tranche_name) : ''].filter(Boolean).join(' · ') || trancheLabel || 'Not provided'],
    ['Installment amount', payout.tranche_amount != null ? formatNaira(payout.tranche_amount) : formatNaira(milestone.tranche_amount)],
    ['Account name', cleanBackendText(payout.account_name) || <span className="muted">Not provided</span>],
    ['Bank name', cleanBackendText(payout.bank_name) || <span className="muted">Not provided</span>],
    ['Account number', payout.account_number || <span className="muted">Not provided</span>],
    ...(payout.bank_code ? [['Bank code', payout.bank_code]] : []),
    ['Payout readiness', <StatusPill key="ready" tone={payout.ready_for_payout ? 'green' : 'amber'}>{payout.ready_for_payout ? 'Ready for payout' : 'Awaiting approval'}</StatusPill>],
  ] : [];

  const previewPayout = preview?.payout_details || {};

  return (
    <div className="page adma-page">
      <Breadcrumb items={[{ label: 'Milestone approval', to: '/admin/milestones' }, { label: cleanBackendText(milestone.title) || 'Milestone' }]} />
      <PageHeader
        title={cleanBackendText(milestone.title) || 'Milestone review'}
        subtitle={`${cleanBackendText(milestone.package_title) || 'Package'} · ${cleanBackendText(milestone.cooperative_name || payout?.cooperative_name) || 'Cooperative'}`}
        actions={<StatusPill>{formattedStatus}</StatusPill>}
      />

      {error && <Banner tone="danger" title="Action unavailable">{error}</Banner>}

      <div className="grid-main">
        <div className="stack">
          <Card>
            <CardHeader
              title="Milestone submission details"
              subtitle={trancheLabel || 'Submitted milestone details from the cooperative.'}
            />
            <InfoList compact items={submissionRows} />
          </Card>

          {payoutRows.length > 0 && (
            <Card>
              <CardHeader
                title="Payout account details"
                subtitle="Cooperative bank details associated with this installment."
              />
              <InfoList compact items={payoutRows} />
            </Card>
          )}

          <Card>
            <CardHeader
              title={`Required conditions (${conditions.length})`}
              subtitle="Conditions associated with releasing this installment."
            />
            {conditions.length ? (
              <InfoList
                compact
                items={conditions.map((condition, index) => [
                  `Condition ${index + 1}`,
                  typeof condition === 'string'
                    ? cleanBackendText(condition)
                    : cleanBackendText(condition?.description || condition?.name || condition?.title || ''),
                ])}
              />
            ) : (
              <p className="small muted">No additional conditions were listed for this milestone.</p>
            )}
          </Card>

          <Card>
            <CardHeader
              title={`Submitted evidence (${evidence.length})`}
              subtitle="Files and supporting documents uploaded by the cooperative."
            />
            {evidence.length ? (
              <div className="stack-sm">
                {evidence.map((item, index) => {
                  const url = typeof item === 'string' ? item : item.url || item.file_url || item.download_url;
                  const rawName = typeof item === 'string'
                    ? decodeURIComponent(item.split('/').pop() || `Evidence ${index + 1}`)
                    : item.filename || item.file_name || item.name || `Evidence ${index + 1}`;
                  const contentType = typeof item === 'object' && item ? item.content_type || item.type : '';
                  const typeLabel = formatContentType(contentType, rawName, url);
                  const showThumb = Boolean(url && isImageEvidence(contentType, rawName, url));

                  return (
                    <div
                      key={item?.public_id || item?.id || index}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 12,
                        flexWrap: 'wrap',
                        padding: 12,
                        border: '1px solid var(--grey-200)',
                        borderRadius: 10,
                        background: 'var(--white)',
                      }}
                    >
                      <div className="row-wrap" style={{ gap: 12, alignItems: 'center', minWidth: 0, flex: 1 }}>
                        {showThumb ? (
                          <a href={url} target="_blank" rel="noreferrer" style={{ flex: 'none' }}>
                            <img
                              src={url}
                              alt={rawName}
                              style={{ width: 52, height: 52, objectFit: 'cover', borderRadius: 8, border: '1px solid var(--grey-200)', display: 'block' }}
                            />
                          </a>
                        ) : (
                          <span
                            aria-hidden="true"
                            style={{
                              width: 40,
                              height: 40,
                              borderRadius: 8,
                              background: 'var(--primary-50)',
                              color: 'var(--primary-600)',
                              display: 'grid',
                              placeItems: 'center',
                              flex: 'none',
                            }}
                          >
                            {isImageEvidence(contentType, rawName, url) ? <ImageIcon size={18} /> : <FileText size={18} />}
                          </span>
                        )}
                        <div style={{ minWidth: 0 }}>
                          <div className="strong small" style={{ overflowWrap: 'anywhere' }}>{rawName}</div>
                          <div className="cell-sub">{typeLabel}</div>
                        </div>
                      </div>
                      {url && (
                        <a
                          href={url}
                          target="_blank"
                          rel="noreferrer"
                          className="btn btn--outline btn--sm"
                          style={{ textDecoration: 'none' }}
                        >
                          Open file <ExternalLink size={14} />
                        </a>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="small muted">No evidence files were attached to this submission.</p>
            )}
          </Card>
        </div>

        <div className="stack">
          <Card className="adma-decision">
            <CardHeader
              title="Admin decision"
              subtitle="Approve or reject this milestone submission. The cooperative will see your decision and note."
            />
            <div className="row-wrap" style={{ gap: 8 }}>
              <span className="small muted">Current status</span>
              <StatusPill>{formattedStatus}</StatusPill>
            </div>

            {canReview ? (
              <div className="stack">
                <TextAreaField
                  label="Review note"
                  value={note}
                  onChange={(event) => { setNote(event.target.value); if (error) setError(''); }}
                  placeholder="Add your review note or reason for rejection"
                  hint="Required when rejecting; optional when approving."
                  rows={4}
                />
                <label className="row-wrap small" style={{ gap: 8, cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={payOnApproval}
                    onChange={(event) => setPayOnApproval(event.target.checked)}
                  />
                  Approve and pay this installment now
                </label>
                {payOnApproval && (
                  <Banner tone="warn">
                    This starts a Paystack payout immediately after approval. Leave unchecked to use the separate wallet payout step.
                  </Banner>
                )}
                <div className="stack-sm">
                  <Button block loading={busy} onClick={() => review(true)}>
                    <Check size={16} />Approve milestone
                  </Button>
                  <Button block variant="danger-outline" loading={busy} onClick={() => review(false)}>
                    <X size={16} />Reject milestone
                  </Button>
                </div>
              </div>
            ) : (
              <div className="stack">
                <Banner
                  tone={isApproved ? 'green' : isRejected ? 'danger' : 'warn'}
                  title={isApproved ? 'Milestone approved' : isRejected ? 'Milestone rejected' : formattedStatus}
                >
                  {milestone.review_note ? cleanBackendText(milestone.review_note) : (isApproved ? 'This milestone submission has been approved.' : 'This milestone submission was rejected.')}
                  {milestone.reviewed_by_name && (
                    <div className="caption" style={{ marginTop: 4 }}>
                      Reviewed by {cleanBackendText(milestone.reviewed_by_name)}
                      {milestone.reviewed_at ? ` on ${formatDateTime(milestone.reviewed_at)}` : ''}
                    </div>
                  )}
                </Banner>
                {isApproved && !milestone.is_disbursed && (
                  <Button block variant="outline-green" loading={busy} onClick={loadPayoutPreview}>
                    <Banknote size={16} />Preview payout
                  </Button>
                )}
                <Link to="/admin/milestones" className="small">Back to milestone approval</Link>
              </div>
            )}
          </Card>
        </div>
      </div>

      <Modal
        open={payoutOpen}
        wide
        onClose={() => !busy && setPayoutOpen(false)}
        title="Payout preview"
        footer={(
          <>
            <Button variant="outline" disabled={busy} onClick={() => setPayoutOpen(false)}>Cancel</Button>
            <Button loading={busy} disabled={!preview?.can_disburse} onClick={disburse}>
              <Banknote size={16} />Send payout
            </Button>
          </>
        )}
      >
        {preview && (
          <div className="stack">
            <InfoList
              compact
              items={[
                ['Cooperative', cleanBackendText(previewPayout.cooperative_name || preview.cooperative_name || milestone.cooperative_name) || 'Not provided'],
                ['Installment', cleanBackendText(previewPayout.tranche_name || preview.tranche_name || milestone.tranche_name) || trancheLabel || 'Not provided'],
                ['Amount', formatNaira(previewPayout.tranche_amount ?? preview.tranche_amount ?? milestone.tranche_amount)],
                ['Account name', cleanBackendText(previewPayout.account_name || preview.account_name) || 'Not provided'],
                ['Bank', cleanBackendText(previewPayout.bank_name || preview.bank_name) || 'Not provided'],
                ['Account number', previewPayout.account_number || preview.account_number || 'Not provided'],
                ['Wallet available balance', formatNaira(preview.wallet_available_balance ?? preview.wallet_balance ?? preview.available_balance)],
                ...(preview.package_funded_balance != null ? [['Package funded balance', formatNaira(preview.package_funded_balance)]] : []),
                ['Can disburse', preview.can_disburse ? 'Yes' : 'No'],
              ]}
            />
            {preview.blocking_reason && (
              <Banner tone="warn" title="Payout blocked">
                {cleanBackendText(preview.blocking_reason)}
              </Banner>
            )}
            <TextField
              label="Bank code override"
              optional
              value={bankCode}
              onChange={(event) => setBankCode(event.target.value)}
              placeholder={previewPayout.bank_code || preview.bank_code || 'Optional'}
            />
            <TextAreaField
              label="Payout note"
              optional
              value={payoutNotes}
              onChange={(event) => setPayoutNotes(event.target.value)}
              placeholder="Optional note for this disbursement"
            />
          </div>
        )}
      </Modal>
    </div>
  );
}
