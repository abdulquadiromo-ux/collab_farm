import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, FileText, Send, Upload } from 'lucide-react';
import { useApp } from '../../context/AppContext.jsx';
import { Banner, Breadcrumb, Button, Card, CardHeader, EmptyState, FileDrop, LinkButton, PageHeader, PageSkeleton, StatusPill, TextAreaField, TextField } from '../../components/ui/index.js';
import { API_BASE_URL, apiErrorMessage } from '../../utils/api.js';
import { formatDateTime, formatNaira } from '../../utils/format.js';
import { useCoop } from '../../components/coopc/helpers.js';
import { useVerified } from '../../components/coopc/Gate.jsx';

const labelStatus = (value) => ({ PENDING: 'Under review', UNDER_REVIEW: 'Under review', APPROVED: 'Approved', REJECTED: 'Changes requested' }[String(value || '').toUpperCase()] || value || 'Unknown');

export default function CoopMilestone() {
  const { id } = useParams();
  const isNew = id === 'new';
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { accessToken, toast } = useApp();
  const { packages } = useCoop();
  const verified = useVerified();
  const [milestone, setMilestone] = useState(null);
  const [loading, setLoading] = useState(!isNew);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [packageId, setPackageId] = useState(params.get('package') || '');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [files, setFiles] = useState([]);

  useEffect(() => {
    if (isNew) return undefined;
    const controller = new AbortController();
    const load = async () => {
      setLoading(true); setError('');
      try {
        if (!accessToken) throw new Error('Your session expired. Sign in again to view milestone details.');
        const response = await fetch(`${API_BASE_URL}/disbursements/milestones/${encodeURIComponent(id)}`, { headers: { Authorization: `Bearer ${accessToken}`, Accept: 'application/json' }, signal: controller.signal });
        const payload = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(apiErrorMessage(payload, 'Could not load milestone details.'));
        setMilestone(payload);
        setPackageId(payload.package_id || ''); setTitle(payload.title || ''); setDescription(payload.description || '');
      } catch (loadError) { if (loadError.name !== 'AbortError') setError(loadError.message || 'Could not load milestone details.'); }
      finally { if (!controller.signal.aborted) setLoading(false); }
    };
    load();
    return () => controller.abort();
  }, [accessToken, id, isNew]);

  const status = String(milestone?.status || '').toUpperCase();
  const locked = ['UNDER_REVIEW', 'APPROVED'].includes(status);
  const canSubmit = isNew || ['PENDING', 'REJECTED'].includes(status);
  const save = async (event) => {
    event.preventDefault();
    setError('');
    if (!accessToken) { setError('Your session expired. Sign in again to continue.'); return; }
    if (!verified) { setError('Your cooperative must be verified before submitting milestone evidence.'); return; }
    if (title.trim().length < 3) { setError('Milestone title must be at least 3 characters.'); return; }
    if (description.trim().length < 10) { setError('Milestone description must be at least 10 characters.'); return; }
    if (isNew && !packageId) { setError('Choose a package.'); return; }
    if (files.some((file) => file.size > 5 * 1024 * 1024)) { setError('Each evidence file must be 5 MB or smaller.'); return; }

    setBusy(true);
    try {
      const body = new FormData();
      if (isNew) body.append('package_id', packageId);
      body.append('title', title.trim());
      body.append('description', description.trim());
      files.forEach((item) => { if (item.file) body.append('evidence', item.file); });
      const path = isNew ? '/disbursements/milestones' : `/disbursements/milestones/${encodeURIComponent(id)}`;
      const response = await fetch(`${API_BASE_URL}${path}`, { method: isNew ? 'POST' : 'PATCH', headers: { Authorization: `Bearer ${accessToken}`, Accept: 'application/json' }, body });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(apiErrorMessage(payload, 'Could not submit milestone.'));
      toast(isNew ? 'Milestone submitted. The next tranche has been requested for admin review.' : 'Milestone updated and sent to admin review.');
      navigate('/coop/milestones');
    } catch (saveError) { setError(saveError.message || 'Could not submit milestone.'); }
    finally { setBusy(false); }
  };

  if (loading) return <PageSkeleton />;
  if (!isNew && !milestone && !error) return <EmptyState title="Milestone not found" action={<LinkButton to="/coop/milestones">Back to milestones</LinkButton>} />;
  const evidence = milestone?.evidence || [];

  return (
    <div className="page coopc-page">
      <Breadcrumb items={[{ label: 'Milestones', to: '/coop/milestones' }, { label: isNew ? 'Submit milestone' : title || 'Milestone details' }]} />
      <PageHeader title={isNew ? 'Submit milestone' : title || 'Milestone details'} subtitle={isNew ? 'Submitting evidence automatically requests the next tranche from admins.' : milestone?.description} actions={<LinkButton to="/coop/milestones" variant="outline"><ArrowLeft size={16} />All milestones</LinkButton>} />
      {error && <Banner tone="danger" title="Milestone request failed">{error}</Banner>}
      {!isNew && milestone && <div className="stack">
        <Card>
          <CardHeader title="Milestone status" subtitle={`${milestone.package_title || 'Package'} · ${milestone.tranche_name || `Tranche ${milestone.tranche_number || ''}`}`} />
          <div className="row-wrap"><StatusPill>{labelStatus(milestone.status)}</StatusPill>{milestone.created_at && <span className="small muted">Submitted {formatDateTime(milestone.created_at)}</span>}{milestone.disbursement_requested && <StatusPill tone="green">Disbursement requested</StatusPill>}</div>
          {milestone.review_note && <Banner tone={status === 'REJECTED' ? 'warn' : 'info'} title="Admin review note">{milestone.review_note}{milestone.reviewed_by_name ? ` — ${milestone.reviewed_by_name}` : ''}</Banner>}
          {Array.isArray(milestone.required_conditions) && milestone.required_conditions.length > 0 && <div><h3>Required conditions</h3><ul>{milestone.required_conditions.map((condition, index) => <li key={index}>{condition}</li>)}</ul></div>}
          {milestone.payout_details && <div><h3>Next tranche</h3><dl className="info-list info-list--compact">{[['Tranche', milestone.payout_details.tranche_name], ['Amount', formatNaira(milestone.payout_details.tranche_amount)], ['Payout account', [milestone.payout_details.account_name, milestone.payout_details.bank_name, milestone.payout_details.account_number].filter(Boolean).join(' · ')], ['Ready for payout', milestone.payout_details.ready_for_payout ? 'Ready' : 'Awaiting approval']].map(([term, value]) => <div className="info-row" key={term}><dt>{term}</dt><dd>{value || '—'}</dd></div>)}</dl></div>}
          <div><h3>Submitted evidence</h3>{evidence.length ? <ul className="stack-sm">{evidence.map((item, index) => { const url = typeof item === 'string' ? item : item.url || item.file_url || item.download_url; const name = typeof item === 'string' ? item.split('/').pop() : item.file_name || item.filename || item.name || `Evidence ${index + 1}`; return <li key={item.id || index} className="row-wrap"><FileText size={16} />{url ? <a href={url} target="_blank" rel="noreferrer">{name}</a> : <span>{name}</span>}</li>; })}</ul> : <p className="small muted">No evidence files were attached.</p>}</div>
        </Card>
      </div>}
      {canSubmit && <Card>
        <CardHeader title={status === 'REJECTED' ? 'Update and resubmit' : 'Milestone details'} subtitle="PDF, JPG, PNG or WEBP files up to 5 MB each." />
        <form className="stack" onSubmit={save}>
          {isNew && <label className="field"><span className="field__label">Package</span><select className="select" value={packageId} onChange={(event) => setPackageId(event.target.value)} required><option value="">Choose a package</option>{packages.map((pkg) => <option value={pkg.id} key={pkg.id}>{pkg.name}</option>)}</select></label>}
          <TextField label="Milestone title" required minLength={3} maxLength={200} value={title} onChange={(event) => setTitle(event.target.value)} />
          <TextAreaField label="Description" required minLength={10} maxLength={10000} rows={4} value={description} onChange={(event) => setDescription(event.target.value)} />
          <FileDrop label="Evidence" accept="PDF, JPG, PNG or WEBP (Max 5MB each)" files={files} onFiles={setFiles} includeFile multiple />
          {!verified && <Banner tone="warn">Your cooperative must be verified to submit milestone evidence.</Banner>}
          <div className="row-wrap" style={{ justifyContent: 'flex-end' }}><Button type="submit" loading={busy} disabled={!verified}><Upload size={16} />{status === 'REJECTED' ? 'Resubmit milestone' : 'Submit milestone'}</Button></div>
        </form>
      </Card>}
      {locked && <Banner tone="info">This milestone is locked while admins review it. Their decision and notes will appear here.</Banner>}
      {!isNew && <Link to="/coop/disbursements" className="small">View disbursements</Link>}
    </div>
  );
}
