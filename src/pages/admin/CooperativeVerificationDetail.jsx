import { useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { BadgeCheck, XCircle } from 'lucide-react';
import { useApp, useSimulatedLoad, simulate, newId } from '../../context/AppContext.jsx';
import { Card, CardHeader, PageHeader, PageSkeleton, Breadcrumb, Banner, Button, InfoList, StatusPill, Timeline } from '../../components/ui/index.js';
import { formatDate, formatDateTime } from '../../utils/format.js';
import { adminFunctionOf, todayIso, nowIso } from '../../components/adma/helpers.js';
import { MissingRecord, NotesThread } from '../../components/adma/Parts.jsx';
import { ReasonDialog } from '../../components/adma/Dialogs.jsx';
import DocumentsTable from '../../components/adma/DocumentsTable.jsx';
import '../../styles/pages/adma.css';

const OUTCOME = {
  approve: { status: 'Verified', action: 'Cooperative verified', kind: 'decision' },
  reject: { status: 'Rejected', action: 'Cooperative verification rejected', kind: 'decision' },
};

export default function CooperativeVerificationDetail() {
  const { id } = useParams();
  const { data, user, update, notify, toast } = useApp();
  const loading = useSimulatedLoad(350);
  const [dialog, setDialog] = useState(null);
  const coop = useMemo(() => data.cooperatives.find((c) => c.id === id) || null, [data.cooperatives, id]);

  if (loading) return <PageSkeleton />;
  if (!coop) return <MissingRecord to="/admin/verification/cooperatives" backLabel="Back to cooperatives" title="Cooperative not found" />;

  const fn = adminFunctionOf(user);
  const status = coop.status;
  const reviewable = ['Submitted', 'Under Review', 'Additional Information Required'].includes(status);
  const notes = coop.reviewNotes || [];

  const history = data.audit.filter((a) => a.entityId === coop.id).slice(0, 8)
    .map((a) => ({ title: a.action, meta: `${a.actor} · ${formatDateTime(a.at)}`, body: a.summary, state: 'done' }));
  if (coop.verifiedAt && !history.some((h) => /verified/i.test(h.title))) history.push({ title: 'Verified', meta: formatDate(coop.verifiedAt), state: 'done' });

  const mkNote = (kind, text) => ({ id: newId('nt'), at: nowIso(), by: user.name, fn, kind, text });

  const run = async (action, text) => {
    const o = OUTCOME[action];
    await simulate(500);
    const today = todayIso();
    const noteText = text || (action === 'approve' ? 'Cooperative verified.' : 'Cooperative verification rejected.');
    const patch = { status: o.status, reviewer: user.name, reviewedAt: today, reviewNotes: noteText ? [...notes, mkNote(o.kind, noteText)] : notes };
    if (action === 'approve') patch.verifiedAt = today;
    update('cooperatives', coop.id, patch, {
      action: o.action, entityType: 'Cooperative', entityId: coop.id, summary: `${coop.name}: ${status} to ${o.status}`,
      reason: text || (action === 'approve' ? 'Approved by reviewer' : 'Reviewer decision'),
    });
    // Sign-in accounts belonging to the cooperative follow its status
    data.users.filter((u) => u.role === 'cooperative' && u.orgId === coop.id).forEach((u) => {
      update('users', u.id, { status: action === 'approve' ? 'Active' : 'Rejected' });
    });
    const msg = {
      approve: `${coop.name} is now verified. You can create funding requests, add farmers and request disbursements once your agreements are signed.`,
      reject: `${coop.name}: your verification was not approved. Reason: ${text}`,
    }[action];
    const title = action === 'approve' ? 'Cooperative verified' : 'Verification not approved';
    notify('cooperative', title, msg, action === 'approve' ? '/coop' : '/coop/profile', 'verification');
    toast(`${o.action}. The cooperative has been notified.`);
    setDialog(null);
  };
  const addNote = async (text) => {
    await simulate(250);
    update('cooperatives', coop.id, { reviewNotes: [...notes, mkNote('note', text)] }, { action: 'Reviewer note added', entityType: 'Cooperative', entityId: coop.id, summary: `Note added on ${coop.name}`, reason: 'Internal note' });
    toast('Note added.');
  };

  return (
    <div className="page adma-page">
      <Breadcrumb items={[{ label: 'Cooperative verification', to: '/admin/verification/cooperatives' }, { label: coop.name }]} />
      <PageHeader title={coop.name} subtitle={`${coop.regNumber} · ${coop.state}`} actions={<StatusPill>{status}</StatusPill>} />

      <div className="grid-main">
        <div className="stack">
          <Card>
            <CardHeader title="Organisation" />
            <InfoList compact items={[
              ['Cooperative name', coop.name],
              ['Registration number', coop.regNumber],
              ['Year established', coop.yearEstablished],
              ['Official email', coop.email],
              ['Phone', coop.phone],
              ['Address', coop.address],
              ['State and LGA', `${coop.state}, ${coop.lga}`],
              ['Bank', coop.bank?.name],
              ['Account name', coop.bank?.accountName],
              ['Account number', coop.bank?.last4 ? `Ending ${coop.bank.last4}` : 'Not available in this record'],
              ['Representatives', (coop.representatives || []).map((p) => `${p.name} (${p.role})`).join(', ') || 'None listed'],
              ['Submitted', coop.submittedAt ? formatDate(coop.submittedAt) : 'Not recorded'],
              ['Verified on', coop.verifiedAt ? formatDate(coop.verifiedAt) : 'Not verified yet'],
              ['Assigned reviewer', coop.reviewer || 'Not assigned yet'],
            ]} />
          </Card>

          <Card>
            <CardHeader title="Authorised representatives" subtitle="People allowed to sign and act for the cooperative." />
            <ul className="adma-people">
              {(coop.representatives || []).map((p) => (
                <li key={p.name}><span className="strong">{p.name}</span><span className="muted small">{p.role}</span></li>
              ))}
              {!(coop.representatives || []).length && <li className="muted small">No representatives listed.</li>}
            </ul>
          </Card>

          <Card>
            <CardHeader title="Submitted documents" subtitle="Files supplied with the cooperative onboarding form." />
            <DocumentsTable docs={coop.documents || []} canAct={false} />
          </Card>

          <Card>
            <CardHeader title="Reviewer notes" subtitle="A running thread for reviewers. Messages sent to the cooperative are marked." />
            <NotesThread notes={notes} onAdd={addNote} />
          </Card>
        </div>

        <div className="stack">
          <Card className="adma-decision">
            <CardHeader title="Decision" subtitle="Every decision is confirmed, recorded in the audit log and sent to the cooperative." />
            <div className="row-wrap" style={{ gap: 8 }}><span className="small muted">Current status</span><StatusPill>{status}</StatusPill></div>

            {reviewable && <div className="stack-sm">
              <Button block onClick={() => setDialog('approve')}><BadgeCheck size={16} />Approve cooperative</Button>
              <Button block variant="danger-outline" onClick={() => setDialog('reject')}><XCircle size={16} />Reject</Button>
            </div>}
            {!reviewable && <Banner tone={status === 'Verified' ? 'green' : status === 'Rejected' ? 'danger' : 'info'}>This cooperative is {status.toLowerCase()}.</Banner>}
            {coop.reviewer && <p className="caption muted">Last action by {coop.reviewer}{coop.reviewedAt ? ` on ${formatDate(coop.reviewedAt)}` : ''}. You are signed in as {user.name} ({fn.toLowerCase()}).</p>}
          </Card>

          <Card>
            <CardHeader title="History" />
            <Timeline items={history.length ? history : [{ title: 'No activity recorded yet' }]} />
          </Card>
        </div>
      </div>

      <ReasonDialog
        open={dialog === 'approve'}
        onClose={() => setDialog(null)}
        onConfirm={(t) => run('approve', t)}
        tone="green"
        title={`Approve ${coop.name}?`}
        message="Approval changes the cooperative status to Verified."
        summary={[["Cooperative", coop.name], ["Registration number", coop.regNumber], ["Submitted documents", String((coop.documents || []).length)], ["Result", "Cooperative account becomes verified"]]}
        label="Review note"
        placeholder="Add a short note for the review record (optional)."
        required={false}
        confirmLabel="Approve cooperative"
      />
      <ReasonDialog
        open={dialog === 'reject'}
        onClose={() => setDialog(null)}
        onConfirm={(t) => run('reject', t)}
        title={`Reject ${coop.name}?`}
        message="The cooperative is told the reason and can correct its details and submit again."
        label="Reason for rejection"
        placeholder="Explain in plain words why the registration cannot be verified."
        confirmLabel="Reject cooperative"
      />
    </div>
  );
}
