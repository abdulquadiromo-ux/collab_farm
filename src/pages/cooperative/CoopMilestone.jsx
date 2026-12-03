import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, FileText, Upload } from 'lucide-react';
import { useApp } from '../../context/AppContext.jsx';
import {
  Banner,
  Breadcrumb,
  Button,
  Card,
  CardHeader,
  EmptyState,
  FileDrop,
  InfoList,
  LinkButton,
  PageHeader,
  PageSkeleton,
  StatusPill,
  TextAreaField,
  TextField,
} from '../../components/ui/index.js';
import { API_BASE_URL, apiErrorMessage, normaliseVerificationStatus } from '../../utils/api.js';
import { formatDateTime, formatNaira } from '../../utils/format.js';
import { useCoop } from '../../components/coopc/helpers.js';
import { useVerified as useLocalVerified } from '../../components/coopc/Gate.jsx';
import { useMyProfile } from '../../components/coopb/hooks.js';
import '../../styles/pages/coopc.css';

const labelStatus = (value) => ({
  PENDING: 'Under Review',
  UNDER_REVIEW: 'Under Review',
  APPROVED: 'Approved',
  REJECTED: 'Changes Requested',
}[String(value || '').toUpperCase()] || value || 'Pending');

export default function CoopMilestone() {
  const { id } = useParams();
  // `/coop/milestones/new` is a static route in manifest.js, so `id` is undefined there.
  const isNew = !id || id === 'new';
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { accessToken, user, toast } = useApp();
  const { packages: localPackages } = useCoop();
  const localVerified = useLocalVerified();
  const { profile, loading: profileLoading, error: profileError } = useMyProfile();

  const [apiPackages, setApiPackages] = useState([]);
  const [packagesLoading, setPackagesLoading] = useState(isNew);
  const [packagesError, setPackagesError] = useState('');
  const [packagesReload, setPackagesReload] = useState(0);

  const [milestone, setMilestone] = useState(null);
  const [loading, setLoading] = useState(!isNew);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const [packageId, setPackageId] = useState(params.get('package') || '');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [trancheNumber, setTrancheNumber] = useState('');
  const [files, setFiles] = useState([]);

  const apiVerified = normaliseVerificationStatus(profile?.verification_status) === 'Verified';
  const verified = accessToken
    ? (apiVerified || (!profile && (localVerified || user?.status === 'Verified')))
    : (localVerified || user?.status === 'Verified');

  // Load live cooperative packages when submitting a new milestone
  useEffect(() => {
    if (!isNew) {
      setPackagesLoading(false);
      return undefined;
    }
    if (!accessToken) {
      setPackagesLoading(false);
      return undefined;
    }
    const controller = new AbortController();
    const loadPackages = async () => {
      setPackagesLoading(true);
      setPackagesError('');
      try {
        const response = await fetch(`${API_BASE_URL}/packages/`, {
          headers: { Authorization: `Bearer ${accessToken}`, Accept: 'application/json' },
          signal: controller.signal,
        });
        const payload = await response.json().catch(() => null);
        if (!response.ok) throw new Error(apiErrorMessage(payload, 'Could not load your cooperative packages.'));
        const list = Array.isArray(payload) ? payload : Array.isArray(payload?.items) ? payload.items : [];
        const mapped = list
          .filter((item) => item?.id)
          .map((item) => ({
            id: String(item.id),
            name: item.title || item.name || 'Untitled package',
            status: item.current_status || item.review_status || item.status || '',
          }));
        if (!controller.signal.aborted) setApiPackages(mapped);
      } catch (loadError) {
        if (loadError.name !== 'AbortError') {
          setPackagesError(loadError.message || 'Could not load your cooperative packages.');
        }
      } finally {
        if (!controller.signal.aborted) setPackagesLoading(false);
      }
    };
    loadPackages();
    return () => controller.abort();
  }, [accessToken, isNew, packagesReload]);

  // Load an existing milestone when viewing/resubmitting by ID
  useEffect(() => {
    if (isNew) {
      setLoading(false);
      setMilestone(null);
      setError('');
      return undefined;
    }
    const controller = new AbortController();
    const load = async () => {
      setLoading(true);
      setError('');
      try {
        if (!accessToken) throw new Error('Your session expired. Sign in again to view milestone details.');
        const response = await fetch(`${API_BASE_URL}/disbursements/milestones/${encodeURIComponent(id)}`, {
          headers: { Authorization: `Bearer ${accessToken}`, Accept: 'application/json' },
          signal: controller.signal,
        });
        const payload = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(apiErrorMessage(payload, 'Could not load milestone details.'));
        setMilestone(payload);
        setPackageId(payload.package_id || '');
        setTitle(payload.title || '');
        setDescription(payload.description || '');
        setTrancheNumber(payload.tranche_number != null ? String(payload.tranche_number) : '');
      } catch (loadError) {
        if (loadError.name !== 'AbortError') setError(loadError.message || 'Could not load milestone details.');
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    };
    load();
    return () => controller.abort();
  }, [accessToken, id, isNew]);

  const packages = apiPackages.length ? apiPackages : localPackages;
  const status = String(milestone?.status || '').toUpperCase();
  const locked = !isNew && ['UNDER_REVIEW', 'APPROVED'].includes(status);
  const canSubmit = isNew || ['PENDING', 'REJECTED'].includes(status);

  const save = async (event) => {
    event.preventDefault();
    setError('');
    if (!accessToken) { setError('Your session expired. Sign in again to continue.'); return; }
    if (!verified) { setError('Your cooperative must be verified before submitting milestone evidence.'); return; }
    if (isNew && !packageId) { setError('Choose a package.'); return; }
    if (title.trim().length < 3) { setError('Milestone title must be at least 3 characters.'); return; }
    if (description.trim().length < 10) { setError('Milestone description must be at least 10 characters.'); return; }
    if (files.some((file) => file.size > 5 * 1024 * 1024)) { setError('Each evidence file must be 5 MB or smaller.'); return; }

    setBusy(true);
    try {
      const body = new FormData();
      if (isNew) {
        body.append('package_id', packageId);
        if (trancheNumber) body.append('tranche_number', trancheNumber);
      }
      body.append('title', title.trim());
      body.append('description', description.trim());
      files.forEach((item) => { if (item.file) body.append('evidence', item.file); });

      const path = isNew ? '/disbursements/milestones' : `/disbursements/milestones/${encodeURIComponent(id)}`;
      const response = await fetch(`${API_BASE_URL}${path}`, {
        method: isNew ? 'POST' : 'PATCH',
        headers: { Authorization: `Bearer ${accessToken}`, Accept: 'application/json' },
        body,
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(apiErrorMessage(payload, 'Could not submit milestone.'));
      toast(isNew ? 'Milestone submitted. The next tranche has been requested for admin review.' : 'Milestone updated and sent to admin review.');
      navigate('/coop/milestones');
    } catch (saveError) {
      setError(saveError.message || 'Could not submit milestone.');
    } finally {
      setBusy(false);
    }
  };

  if (loading || (isNew && profileLoading && packagesLoading)) return <PageSkeleton />;
  if (!isNew && !milestone && !error) {
    return (
      <div className="page coopc-page">
        <EmptyState title="Milestone not found" action={<LinkButton to="/coop/milestones">Back to milestones</LinkButton>} />
      </div>
    );
  }

  const evidence = milestone?.evidence || [];

  return (
    <div className="page coopc-page">
      <Breadcrumb items={[{ label: 'Milestones', to: '/coop/milestones' }, { label: isNew ? 'Submit milestone' : title || 'Milestone details' }]} />
      <PageHeader
        title={isNew ? 'Submit milestone' : title || 'Milestone details'}
        subtitle={isNew ? 'Submitting evidence automatically requests the next tranche from admins.' : milestone?.description}
        actions={<LinkButton to="/coop/milestones" variant="outline"><ArrowLeft size={16} />All milestones</LinkButton>}
      />

      {error && <Banner tone="danger" title="Milestone request failed">{error}</Banner>}
      {isNew && packagesError && (
        <Banner tone="warn" title="Could not load packages">
          {packagesError}{' '}
          <Button size="sm" variant="outline" onClick={() => setPackagesReload((n) => n + 1)}>Try again</Button>
        </Banner>
      )}
      {isNew && profileError && (
        <Banner tone="warn" title="Verification status unavailable">{profileError}</Banner>
      )}

      {!isNew && milestone && (
        <div className="stack">
          <Card>
            <CardHeader
              title="Milestone status"
              subtitle={`${milestone.package_title || 'Package'} · ${milestone.tranche_name || `Tranche ${milestone.tranche_number || ''}`}`}
            />
            <div className="row-wrap" style={{ gap: 8, marginBottom: 12 }}>
              <StatusPill>{labelStatus(milestone.status)}</StatusPill>
              {milestone.created_at && <span className="small muted">Submitted {formatDateTime(milestone.created_at)}</span>}
              {milestone.disbursement_requested && <StatusPill tone="green">Disbursement requested</StatusPill>}
            </div>

            {milestone.review_note && (
              <Banner tone={status === 'REJECTED' ? 'danger' : 'green'} title="Admin review note">
                {milestone.review_note}
                {milestone.reviewed_by_name ? ` (Reviewed by ${milestone.reviewed_by_name})` : ''}
              </Banner>
            )}

            {Array.isArray(milestone.required_conditions) && milestone.required_conditions.length > 0 && (
              <div className="stack-sm" style={{ marginTop: 12 }}>
                <h3 className="adma-minor">Required conditions</h3>
                <ul className="stack-sm" style={{ margin: 0, paddingLeft: 20 }}>
                  {milestone.required_conditions.map((condition, index) => <li key={index}>{condition}</li>)}
                </ul>
              </div>
            )}

            {milestone.payout_details && (
              <div className="stack-sm" style={{ marginTop: 12 }}>
                <h3 className="adma-minor">Next tranche</h3>
                <InfoList
                  compact
                  items={[
                    ['Tranche', milestone.payout_details.tranche_name || `Tranche ${milestone.payout_details.tranche_number || ''}`],
                    ['Amount', formatNaira(milestone.payout_details.tranche_amount)],
                    ['Payout account', [milestone.payout_details.account_name, milestone.payout_details.bank_name, milestone.payout_details.account_number].filter(Boolean).join(' · ') || 'Not provided'],
                    ['Ready for payout', milestone.payout_details.ready_for_payout ? 'Ready' : 'Awaiting approval'],
                  ]}
                />
              </div>
            )}

            <div className="stack-sm" style={{ marginTop: 12 }}>
              <h3 className="adma-minor">Submitted evidence</h3>
              {evidence.length ? (
                <ul className="stack-sm" style={{ listStyle: 'none', margin: 0, padding: 0 }}>
                  {evidence.map((item, index) => {
                    const url = typeof item === 'string' ? item : item.url || item.file_url || item.download_url;
                    const name = typeof item === 'string' ? item.split('/').pop() : item.file_name || item.filename || item.name || `Evidence ${index + 1}`;
                    return (
                      <li key={item.public_id || item.id || index} className="row-wrap" style={{ gap: 8 }}>
                        <FileText size={16} />
                        {url ? <a href={url} target="_blank" rel="noreferrer">{name}</a> : <span>{name}</span>}
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="small muted">No evidence files were attached.</p>
              )}
            </div>
          </Card>
        </div>
      )}

      {canSubmit && (
        <Card>
          <CardHeader
            title={status === 'REJECTED' ? 'Update and resubmit' : !isNew ? 'Update milestone' : 'Milestone details'}
            subtitle="PDF, JPG, PNG or WEBP files up to 5 MB each."
          />
          <form className="stack" onSubmit={save}>
            {isNew && (
              <div className="form-grid">
                <label className="field">
                  <span className="field__label">Package <span className="req" aria-hidden="true">*</span></span>
                  <select
                    className="select"
                    value={packageId}
                    onChange={(event) => setPackageId(event.target.value)}
                    disabled={packagesLoading}
                    required
                  >
                    <option value="">
                      {packagesLoading ? 'Loading packages...' : packages.length ? 'Choose a package' : 'No packages available'}
                    </option>
                    {packages.map((pkg) => (
                      <option value={pkg.id} key={pkg.id}>{pkg.name}</option>
                    ))}
                  </select>
                </label>

                <label className="field">
                  <span className="field__label">Tranche (optional)</span>
                  <select
                    className="select"
                    value={trancheNumber}
                    onChange={(event) => setTrancheNumber(event.target.value)}
                  >
                    <option value="">Auto-detect next tranche</option>
                    <option value="1">Tranche 1</option>
                    <option value="2">Tranche 2</option>
                    <option value="3">Tranche 3</option>
                    <option value="4">Tranche 4</option>
                  </select>
                </label>
              </div>
            )}

            <TextField
              label="Milestone title"
              required
              minLength={3}
              maxLength={200}
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="For example: Land preparation and input delivery completed"
            />
            <TextAreaField
              label="Description"
              required
              minLength={10}
              maxLength={10000}
              rows={4}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="Describe the work completed, quantities delivered, or farm progress achieved."
            />
            <FileDrop
              label="Evidence"
              accept="PDF, JPG, PNG or WEBP (Max 5MB each)"
              files={files}
              onFiles={setFiles}
              includeFile
              multiple
            />

            {!profileLoading && !verified && (
              <Banner tone="warn">Your cooperative must be verified to submit milestone evidence.</Banner>
            )}

            <div className="row-wrap" style={{ justifyContent: 'flex-end' }}>
              <Button type="submit" loading={busy} disabled={busy || profileLoading || !verified}>
                <Upload size={16} />{status === 'REJECTED' ? 'Resubmit milestone' : !isNew ? 'Update milestone' : 'Submit milestone'}
              </Button>
            </div>
          </form>
        </Card>
      )}

      {locked && (
        <Banner tone="warn" title="Submission locked">
          This milestone is currently {labelStatus(milestone?.status).toLowerCase()} and cannot be edited. Any admin updates will appear above.
        </Banner>
      )}

      {!isNew && <Link to="/coop/disbursements" className="small">View disbursements</Link>}
    </div>
  );
}
