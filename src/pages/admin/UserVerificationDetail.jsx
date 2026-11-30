import { useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { BadgeCheck, XCircle } from 'lucide-react';
import { useApp, useSimulatedLoad, simulate, newId } from '../../context/AppContext.jsx';
import { Card, CardHeader, PageHeader, PageSkeleton, Breadcrumb, Banner, Button, InfoList, StatusPill, Timeline } from '../../components/ui/index.js';
import { formatDate, formatDateTime } from '../../utils/format.js';
import {
  findVerificationSubject, verificationDocs, adminFunctionOf, todayIso, nowIso,
  PARTY_ROLE, ROLE_HOME, ROLE_LABEL,
} from '../../components/adma/helpers.js';
import { MissingRecord, NotesThread } from '../../components/adma/Parts.jsx';
import { ReasonDialog } from '../../components/adma/Dialogs.jsx';
import DocumentsTable from '../../components/adma/DocumentsTable.jsx';
import '../../styles/pages/adma.css';

const OUTCOME = {
  approve: { status: 'Verified', action: 'Verification approved', kind: 'decision' },
  reject: { status: 'Rejected', action: 'Verification rejected', kind: 'decision' },
};

export default function UserVerificationDetail() {
  const { id } = useParams();
  const { data, user, update, add, notify, toast } = useApp();
  const loading = useSimulatedLoad(350);
  const [dialog, setDialog] = useState(null);
  const subject = useMemo(() => findVerificationSubject(data, id), [data, id]);

  if (loading) return <PageSkeleton />;
  if (!subject) return <MissingRecord to="/admin/verification/users" backLabel="Back to user verification" title="Registration not found" />;

  const { rec, entity: ent, linkedUser, persisted, role, name, status } = subject;
  const entity = ent?.record || null;
  const kind = ent?.kind || null;
  const fn = adminFunctionOf(user);
  const docs = verificationDocs(subject);
  const editable = ['Submitted', 'Under Review', 'Additional Information Required'].includes(status);
  const coop = kind === 'farmer' ? data.cooperatives.find((c) => c.id === entity.coopId) : null;

  const history = data.audit
    .filter((a) => a.entityId === rec.id || (entity && a.entityId === entity.id))
    .slice(0, 8)
    .map((a) => ({ title: a.action, meta: `${a.actor} · ${formatDateTime(a.at)}`, body: a.summary, state: 'done' }));
  if (rec.submittedAt) history.push({ title: 'Registration submitted', meta: formatDate(rec.submittedAt), state: 'done' });

  // Saves the verification record. A person who registered without a record gets one on the first action.
  const saveRec = (patch, auditEntry) => {
    if (persisted) update('userVerification', rec.id, patch, auditEntry);
    else add('userVerification', { ...rec, ...patch, entityId: entity?.id || rec.entityId || null }, auditEntry);
  };
  const mkNote = (kindOfNote, text) => ({ id: newId('nt'), at: nowIso(), by: user.name, fn, kind: kindOfNote, text });

  const run = async (action, text) => {
    const o = OUTCOME[action];
    await simulate(500);
    const today = todayIso();
    const noteText = text || (action === 'approve' ? 'Approved.' : 'Rejected.');
    const notes = noteText ? [...(rec.notes || []), mkNote(o.kind, noteText)] : (rec.notes || []);
    const patch = { status: o.status, reviewer: user.name, reviewedAt: today, notes };
    saveRec(patch, {
      action: o.action, entityType: 'User verification', entityId: rec.id,
      summary: `${name} (${ROLE_LABEL[role] || role}): ${status} to ${o.status}`, reason: text || (action === 'approve' ? 'Approved by reviewer' : 'Reviewer decision'),
    });

    // Keep the related record in step
    if (kind === 'investor') {
      const ip = { status: o.status };
      if (action === 'approve') { ip.verifiedAt = today; ip.eligibility = 'Eligible'; }
      update('investors', entity.id, ip);
    } else if (kind === 'farmer') {
      const fp = {};
      if (action === 'approve') { fp.status = 'Verified'; fp.identityStatus = 'Verified'; }
      if (action === 'reject') { fp.status = 'Rejected'; fp.identityStatus = 'Rejected'; }
      if (Object.keys(fp).length) update('farmers', entity.id, fp);
    }
    if (linkedUser && action === 'approve') update('users', linkedUser.id, { status: 'Active' });

    const msg = {
      approve: `Verification result for ${name}: approved. ${role === 'investor' ? 'You can now review packages. To commit funds you must also sign the funding agreement.' : role === 'farmer' ? 'Your cooperative can now include you in projects.' : 'Your account is verified.'}`,
      reject: `Verification result for ${name}: not approved. Reason: ${text}`,
    }[action];
    const title = { approve: 'Verification approved', reject: 'Verification not approved' }[action];
    const profilePath = role === 'cooperative' ? '/onboarding/cooperative' : role === 'investor' ? '/onboarding/investor' : ROLE_HOME[role] || '/';
    notify(PARTY_ROLE[role] || 'investor', title, msg, action === 'approve' ? (ROLE_HOME[role] || '/') : profilePath, 'verification');
    toast(`${o.action}. ${name} has been notified.`);
    setDialog(null);
  };

  const addNote = async (text) => {
    await simulate(250);
    saveRec({ notes: [...(rec.notes || []), mkNote('note', text)] }, { action: 'Reviewer note added', entityType: 'User verification', entityId: rec.id, summary: `Note added on ${name}`, reason: 'Internal note' });
    toast('Note added.');
  };

  const approveSummary = [
    ['Person', name], ['Role', ROLE_LABEL[role] || role],
    ['Result', role === 'investor' ? 'Account becomes Verified. The investor can browse packages and commit once Agreement A is signed.' : 'Account becomes Verified.'],
  ];

  return (
    <div className="page adma-page">
      <Breadcrumb items={[{ label: 'User verification', to: '/admin/verification/users' }, { label: name }]} />
      <PageHeader
        title={name}
        subtitle={`${ROLE_LABEL[role] || role} registration${rec.submittedAt ? `, submitted ${formatDate(rec.submittedAt)}` : ''}`}
        actions={<StatusPill>{status}</StatusPill>}
      />

      <div className="grid-main">
        <div className="stack">
          <Card>
            <CardHeader title="Submitted onboarding details" subtitle="Details entered for this registration." />
            <InfoList compact items={[
              ['Name', name],
              ['Role', ROLE_LABEL[role] || role],
              ['Email', subject.email],
              ['Phone', entity?.phone || linkedUser?.phone || '-'],
              ...(kind === 'investor' ? [
                ['Investor type', entity.type], ['Organisation', entity.org || entity.companyName || 'Individual'],
                ['Country', entity.country || entity.nationality], ['City / location', entity.location || entity.city],
                ['Registered address', entity.companyAddress || entity.address], ['Company email', entity.companyEmail],
                ['Company phone', entity.companyPhone], ['Year established', entity.yearEstablished],
                ['Registration number', entity.companyRegistrationNumber || entity.regNumber],
                ['ID type', entity.idType], ['ID number', entity.idNumber],
                ['ID document', entity.idDocument?.file], ['Registration document', entity.registrationDocument?.file],
                ['Proof of address', entity.proofOfAddress?.file], ['Profile description', entity.bio],
              ].filter(([, value]) => value != null && value !== '') : []),
              ...(kind === 'farmer' ? [
                ['Cooperative', coop?.name || entity.coopId], ['Date of birth', entity.dob], ['Gender', entity.gender],
                ['National ID number', entity.nin], ['ID document', entity.idFile],
                ['Bank name', entity.bankName], ['Account number', entity.accountNumber],
                ['Farming category', entity.farmingCategory || entity.cropType], ['Years of experience', entity.experienceYears],
                ['Main crop', entity.cropType], ['Farm size', entity.farmSize != null ? `${entity.farmSize} ${entity.farmSizeUnit || ''}`.trim() : '-'],
                ['Consent recorded', entity.consent ? 'Yes' : 'No'], ['Additional information', entity.notes],
              ].filter(([, value]) => value != null && value !== '') : []),
              ['Assigned reviewer', rec.reviewer || 'Not assigned yet'],
              ['Linked record', entity ? `${entity.id}${linkedUser ? ` · sign-in account ${linkedUser.id}` : ''}` : 'None yet'],
            ]} />
          </Card>

          <Card>
            <CardHeader title="Submitted documents" subtitle="Files supplied with this registration." />
            <DocumentsTable docs={docs} canAct={false} />
          </Card>

          <Card>
            <CardHeader title="Reviewer notes" subtitle="A running thread for reviewers. Messages sent to the person are marked." />
            <NotesThread notes={rec.notes || []} onAdd={addNote} />
          </Card>
        </div>

        <div className="stack">
          <Card className="adma-decision">
            <CardHeader title="Decision" subtitle="Every decision is confirmed, recorded in the audit log and sent to the person." />
            <div className="row-wrap" style={{ gap: 8 }}>
              <span className="small muted">Current status</span><StatusPill>{status}</StatusPill>
            </div>

            {editable && <div className="stack-sm">
              <Button block onClick={() => setDialog('approve')}><BadgeCheck size={16} />Approve</Button>
              <Button block variant="danger-outline" onClick={() => setDialog('reject')}><XCircle size={16} />Reject</Button>
            </div>}
            {!editable && <Banner tone={status === 'Verified' ? 'green' : status === 'Rejected' ? 'danger' : 'info'}>This registration is {status.toLowerCase()}.</Banner>}
            {rec.reviewer && <p className="caption muted">Last action by {rec.reviewer}{rec.reviewedAt ? ` on ${formatDate(rec.reviewedAt)}` : ''}. You are signed in as {user.name} ({fn.toLowerCase()}).</p>}
          </Card>

          <Card>
            <CardHeader title="History" />
            <Timeline items={history.length ? history : [{ title: 'No activity recorded yet', state: undefined }]} />
          </Card>
        </div>
      </div>

      <ReasonDialog
        open={dialog === 'approve'}
        onClose={() => setDialog(null)}
        onConfirm={(t) => run('approve', t)}
        tone="green"
        title={`Approve ${name}?`}
        message="Approval changes this registration status to Verified."
        summary={approveSummary}
        label="Review note"
        placeholder="Add a short note for the review record (optional)."
        required={false}
        confirmLabel="Approve"
      />
      <ReasonDialog
        open={dialog === 'reject'}
        onClose={() => setDialog(null)}
        onConfirm={(t) => run('reject', t)}
        title={`Reject ${name}?`}
        message="The person is told the reason and can register again. Rejection is recorded in the audit log."
        label="Reason for rejection"
        placeholder="Explain in plain words why the registration cannot be approved."
        confirmLabel="Reject registration"
      />
    </div>
  );
}
