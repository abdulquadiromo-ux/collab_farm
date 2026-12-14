import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, X } from 'lucide-react';
import { Modal, Button, MoneyField, TextAreaField, Banner, InfoList, StatusPill } from '../ui/index.js';
import { simulate, useApp } from '../../context/AppContext.jsx';
import { API_BASE_URL, apiErrorMessage } from '../../utils/api.js';
import { formatNaira, formatDate } from '../../utils/format.js';
import { useCoop } from './hooks.js';
import { apiPackageToModel, proposedChangesDiff } from './logic.js';

/* Request a budget change on an approved package. Creates an application of type "Budget change". */
export function BudgetChangeModal({ open, onClose, pkg, onSubmit }) {
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (open) { setAmount(pkg.amount); setReason(''); setErrors({}); } }, [open, pkg.amount]);

  const submit = async () => {
    const e = {};
    const n = Number(amount);
    if (!n || n <= 0) e.amount = 'Enter the new package amount.';
    else if (n === pkg.amount) e.amount = 'The new amount is the same as the current amount. Enter a different amount.';
    else if (n < (pkg.raised || 0)) e.amount = `The new amount cannot be lower than the money already confirmed (${formatNaira(pkg.raised)}).`;
    if (reason.trim().length < 15) e.reason = 'Explain the change in at least 15 characters so reviewers can decide.';
    setErrors(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    await simulate(600);
    onSubmit(n, reason.trim());
    setBusy(false);
    onClose();
  };

  const diff = (Number(amount) || 0) - pkg.amount;
  return (
    <Modal
      open={open}
      onClose={() => !busy && onClose()}
      title="Request budget change"
      white
      footer={(
        <>
          <Button variant="outline" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button onClick={submit} loading={busy}>Send request</Button>
        </>
      )}
    >
      <div className="stack">
        <Banner tone="info" title="How this works">
          The approved budget does not change until two different CollabFarm reviewers approve your request. Until then, nothing in the package is altered.
        </Banner>
        <InfoList compact items={[['Package', pkg.name], ['Current approved amount', formatNaira(pkg.amount)], ['Confirmed received so far', formatNaira(pkg.raised)]]} />
        <MoneyField label="New package amount" required value={amount} onChange={(v) => { setAmount(v); setErrors((x) => ({ ...x, amount: undefined })); }} error={errors.amount}
          hint={diff ? `${diff > 0 ? 'Increase' : 'Decrease'} of ${formatNaira(Math.abs(diff))}` : undefined} />
        <TextAreaField label="Reason for the change" required value={reason} placeholder="For example, the supplier price for fertiliser went up and the quotation is attached."
          onChange={(e) => { setReason(e.target.value); setErrors((x) => ({ ...x, reason: undefined })); }} error={errors.reason} />
      </div>
    </Modal>
  );
}

/* Withdraw a submitted request before review starts. The package returns to Draft. */
export function WithdrawModal({ open, onClose, pkg, onConfirm }) {
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (open) { setReason(''); setError(''); } }, [open]);
  const submit = async () => {
    if (reason.trim().length < 10) { setError('Tell us why you are withdrawing in at least 10 characters.'); return; }
    setBusy(true);
    await simulate(500);
    onConfirm(reason.trim());
    setBusy(false);
    onClose();
  };
  return (
    <Modal
      open={open}
      onClose={() => !busy && onClose()}
      title="Withdraw funding request"
      white
      footer={(
        <>
          <Button variant="outline" onClick={onClose} disabled={busy}>Keep submitted</Button>
          <Button variant="danger" onClick={submit} loading={busy}>Withdraw request</Button>
        </>
      )}
    >
      <div className="stack">
        <p className="small">"{pkg.name}" will go back to Draft. You can edit it and submit it again later. Your reason is recorded in the audit history.</p>
        <TextAreaField label="Reason for withdrawing" required value={reason} onChange={(e) => { setReason(e.target.value); setError(''); }} error={error} placeholder="For example, we need to replace a supplier quotation." />
      </div>
    </Modal>
  );
}

/* Investment detail: package tranches with the next unreleased tranche highlighted. */
export function InvestmentModal({ open, onClose, row, loading = false, error = '' }) {
  if (!row) return null;
  const tranches = Array.isArray(row.tranches) ? row.tranches : [];
  return (
    <Modal open={open} onClose={onClose} title="Investment details" wide white footer={(
      <>
        <Button variant="outline" onClick={onClose}>Close</Button>
        {row.packageId && <Link className="btn btn--primary" to={`/coop/funding/${row.packageId}`} onClick={onClose}>View package</Link>}
      </>
    )}>
      <div className="stack">
        {loading && <div className="muted">Loading investment details…</div>}
        {error && <Banner tone="danger" title="Investment details unavailable">{error}</Banner>}
        {!loading && !error && <>
          <InfoList compact items={[
            ['Reference', row.transaction_reference || row.reference || '—'],
            ['Investor', row.investor_name || row.investorName || 'Investor'],
            ['Investor ID', row.investor_id_code || row.investorIdCode || '—'],
            ['Package', row.package_title || row.packageName || 'Package'],
            ['Category', row.package_category || row.packageCategory || '—'],
            ['Amount invested', formatNaira(row.amount_invested ?? row.amount)],
            ['Payment method', row.payment_method || '—'],
            ['Date invested', row.date_invested || row.dateInvested ? formatDate(row.date_invested || row.dateInvested) : '—'],
            ['Investment status', <StatusPill key="status">{row.status || '—'}</StatusPill>],
            ['Settlement status', row.settlement_status || '—'],
            ['Expected settlement date', row.expected_settlement_date || row.expectedSettlementDate ? formatDate(row.expected_settlement_date || row.expectedSettlementDate) : '—'],
            ['Expected settlement amount', formatNaira(row.expected_settlement_amount ?? row.expectedSettlementAmount)],
            ['Farming cycle', row.farming_cycle || '—'],
            ['Farmers supported', row.farmers_supported ?? '—'],
            ['Farming progress', row.farming_progress != null ? `${row.farming_progress}%` : '—'],
            ['Package total amount', formatNaira(row.package_total_amount)],
            ['Total released', formatNaira(row.total_released)],
            ['Release progress', row.release_percentage != null ? `${row.release_percentage}%` : '—'],
            ['Current stage', row.current_stage || '—'],
          ]} />
          {tranches.length > 0 && <section className="stack-sm"><h3 className="strong">Installments</h3><div className="coopb-six" aria-label="Investment installments">
            {tranches.map((tranche, index) => <div key={tranche.id || tranche.number || index} className="coopb-six__row">
              <span className="coopb-six__no">{tranche.number ?? index + 1}</span>
              <div><div className="strong small">{tranche.name || tranche.title || `Installment ${index + 1}`}</div><div className="caption muted">{tranche.purpose || tranche.description || ''}</div><div className="caption muted">{tranche.status || '—'}</div></div>
              <div className="coopb-six__val">{formatNaira(tranche.amount)}</div>
            </div>)}
          </div></section>}
          <p className="caption muted">Investor contact details are not shown to the cooperative.</p>
        </>}
      </div>
    </Modal>
  );
}

/* Review and accept or reject proposed package edits from an administrator. */
export function PackageOfferReviewModal({ open, onClose, pkg, onResponded }) {
  const { accessToken, patchData, toast } = useApp();
  const { orgId } = useCoop();
  const [detailPkg, setDetailPkg] = useState(pkg || null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [note, setNote] = useState('');
  const [busyAction, setBusyAction] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open || !pkg?.id) return undefined;
    setDetailPkg(pkg);
    setNote('');
    setError('');
    setBusyAction('');
    if (!accessToken) return undefined;

    const controller = new AbortController();
    setLoadingDetail(true);
    fetch(`${API_BASE_URL}/packages/${encodeURIComponent(pkg.id)}`, {
      headers: { Authorization: `Bearer ${accessToken}`, Accept: 'application/json' },
      signal: controller.signal,
    })
      .then(async (res) => {
        const payload = await res.json().catch(() => null);
        if (!res.ok || !payload) return;
        const fresh = { ...apiPackageToModel(payload), coopId: pkg.coopId || orgId || payload.cooperative_id };
        setDetailPkg(fresh);
      })
      .catch(() => {})
      .finally(() => { if (!controller.signal.aborted) setLoadingDetail(false); });
    return () => controller.abort();
  }, [open, pkg?.id, accessToken, orgId]);

  const activePkg = detailPkg?.id === pkg?.id ? detailPkg : pkg;
  if (!activePkg) return null;

  const raw = activePkg.apiPayload || activePkg;
  const reviewNote = activePkg.reviewNote || raw?.review_note || '';
  const previousCoopNote = activePkg.cooperativeNote || raw?.cooperative_note || '';
  const diffs = proposedChangesDiff(activePkg);

  const respond = async (acceptEdits) => {
    if (!accessToken) {
      setError('Your session has expired. Sign in again to submit your response.');
      return;
    }
    setBusyAction(acceptEdits ? 'accept' : 'reject');
    setError('');
    try {
      const response = await fetch(`${API_BASE_URL}/packages/${encodeURIComponent(activePkg.id)}/review-response`, {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          Accept: 'application/json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          accept_edits: acceptEdits,
          note: note.trim() || null,
        }),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(apiErrorMessage(payload, `Could not submit your response (${response.status}).`));
      }
      const updatedRaw = payload?.data || payload;
      const updatedModel = {
        ...apiPackageToModel(updatedRaw),
        coopId: activePkg.coopId || orgId || updatedRaw?.cooperative_id,
      };
      patchData((current) => ({
        packages: [...current.packages.filter((item) => String(item.id) !== String(updatedModel.id)), updatedModel],
      }));
      const toastMsg = acceptEdits
        ? (['Approved', 'Open for Funding'].includes(updatedModel.status)
          ? 'Offer accepted. Your package has been approved with the updated terms.'
          : 'Offer accepted. Package terms updated.')
        : (updatedModel.status === 'Under Review'
          ? 'Offer declined. Your response was sent back to the administrator for review.'
          : 'Offer declined. Your response has been recorded.');
      toast(toastMsg);
      onResponded?.(updatedModel);
      onClose();
    } catch (submitErr) {
      setError(submitErr.message || 'Could not submit your response.');
    } finally {
      setBusyAction('');
    }
  };

  return (
    <Modal
      open={open}
      onClose={() => !busyAction && onClose()}
      title={`Review admin offer: ${activePkg.name}`}
      wide
      white
      footer={(
        <>
          <Button variant="outline" onClick={onClose} disabled={Boolean(busyAction)}>Cancel</Button>
          <Button
            variant="danger-outline"
            onClick={() => respond(false)}
            loading={busyAction === 'reject'}
            disabled={Boolean(busyAction)}
          >
            <X size={16} />Reject offer
          </Button>
          <Button
            onClick={() => respond(true)}
            loading={busyAction === 'accept'}
            disabled={Boolean(busyAction)}
          >
            <Check size={16} />Accept offer
          </Button>
        </>
      )}
    >
      <div className="stack">
        {error && <Banner tone="danger" title="Could not submit response">{error}</Banner>}

        <Banner tone="warn" title="Administrator review note">
          <span style={{ whiteSpace: 'pre-wrap' }}>
            {reviewNote || 'The administrator proposed updated terms for this package. Review the offer below and choose whether to accept or reject it.'}
          </span>
        </Banner>

        <InfoList
          compact
          items={[
            ['Package', activePkg.name],
            ['Category and type', `${activePkg.category} · ${activePkg.tier}`],
            ['Review status', <StatusPill key="status">{activePkg.status}</StatusPill>],
            ...(previousCoopNote ? [['Previous cooperative note', previousCoopNote]] : []),
          ]}
        />

        {loadingDetail && diffs.length === 0 ? (
          <p className="small muted">Checking proposed changes…</p>
        ) : diffs.length > 0 ? (
          <section className="stack-sm">
            <div>
              <h3 className="strong" style={{ fontSize: 15, margin: 0 }}>Proposed changes ({diffs.length})</h3>
              <p className="caption muted">Accepting this offer updates your package to the administrator values shown on the right.</p>
            </div>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Term</th>
                    <th>Your submission</th>
                    <th>Admin offer</th>
                  </tr>
                </thead>
                <tbody>
                  {diffs.map((row) => (
                    <tr key={row.key}>
                      <td className="strong">{row.label}</td>
                      <td className="muted">{row.currentDisplay}</td>
                      <td><strong style={{ color: 'var(--primary-700)' }}>{row.proposedDisplay}</strong></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        ) : (
          <section className="stack-sm">
            <h3 className="strong" style={{ fontSize: 15, margin: 0 }}>Package terms under review</h3>
            <InfoList
              compact
              items={[
                ['Funding amount', formatNaira(activePkg.amount)],
                ['Expected return on investment', `${activePkg.expectedRoiPct}%`],
                ['Expected return range', `${activePkg.returnLow}% to ${activePkg.returnHigh}%`],
                ['Cooperative share', `${activePkg.coopSharePct}%`],
                ['Duration', `${activePkg.tenureMonths || 0} month${activePkg.tenureMonths === 1 ? '' : 's'}`],
              ]}
            />
          </section>
        )}

        <TextAreaField
          label="Note to administrator"
          optional
          rows={3}
          value={note}
          onChange={(e) => { setNote(e.target.value); if (error) setError(''); }}
          placeholder="Add an optional note with your decision (for example, why you are declining the offer)"
          hint="Accepting applies the proposed changes. Rejecting declines the offer."
        />
      </div>
    </Modal>
  );
}
