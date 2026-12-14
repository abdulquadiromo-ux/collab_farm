import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { CheckCircle2, Download, HandCoins, Info, Package, ShieldCheck } from 'lucide-react';
import '../../styles/pages/shr.css';
import { useApp, simulate } from '../../context/AppContext.jsx';
import { Banner, Breadcrumb, Button, Card, CardHeader, InfoList, LinkButton, PageHeader, PageSkeleton, StatusPill } from '../../components/ui/index.js';
import { NoAccess, NotFoundRecord } from '../../components/shr/ShrBits.jsx';
import { AdminPanel, AgreementSections, PendingAmendmentBanner, SigningPanel, VersionTable } from '../../components/shr/ContractPanels.jsx';
import { agreementText, buildAgreement } from '../../components/shr/agreementText.js';
import { CONTRACT_TYPES, baseFor, byId, canSeeContract, downloadFile, isoNow, mustSign, whenLabel } from '../../components/shr/shrUtils.js';
import { formatDate, formatDateShort, formatDateTime, formatNaira } from '../../utils/format.js';
import { AGREEMENT_SECTIONS, RISK_ITEMS, downloadText } from '../../components/inv/invData.js';
import { formatAgreementRecordText, getInvestmentAgreementDetail } from '../../components/inv/agreementsApi.js';

const bump = (v) => {
  const m = /^v(\d+)\.(\d+)$/.exec(v || '');
  return m ? `v${m[1]}.${Number(m[2]) + 1}` : `${v || 'v1.0'}-a`;
};
const today = () => isoNow().slice(0, 10);

export default function ContractDetail() {
  const { id } = useParams();
  const { data, user, role, accessToken } = useApp();
  const base = baseFor(role);
  const listPath = `${base}/contracts`;
  const listLabel = role === 'investor' ? 'Agreements' : role === 'admin' ? 'Contract Status' : 'Contracts';
  const localContract = byId(data.contracts, id);
  const shouldFetchApi = !localContract && (role === 'investor' || role === 'admin');

  const [apiAgreement, setApiAgreement] = useState(null);
  const [loading, setLoading] = useState(shouldFetchApi);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (!shouldFetchApi) {
      setLoading(false);
      return undefined;
    }
    if (!accessToken) {
      setError('Your session has expired. Sign in again to view this agreement.');
      setLoading(false);
      return undefined;
    }
    const controller = new AbortController();
    setLoading(true);
    setError('');
    getInvestmentAgreementDetail({ accessToken, agreementId: id, signal: controller.signal })
      .then((record) => {
        if (!controller.signal.aborted) setApiAgreement(record);
      })
      .catch((err) => {
        if (err.name !== 'AbortError') {
          setApiAgreement(null);
          setError(err.message || 'We could not load this agreement.');
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [shouldFetchApi, accessToken, id, reloadKey]);

  if (localContract) {
    if (!canSeeContract(data, user, localContract)) {
      return <NoAccess title="You do not have access to this agreement" backTo={listPath} backLabel={`Back to ${listLabel}`}>Agreements are visible only to the parties who sign them and CollabFarm administrators.</NoAccess>;
    }
    return <ContractView c={localContract} base={base} listPath={listPath} listLabel={listLabel} />;
  }

  if (loading) return <PageSkeleton />;

  if (apiAgreement) {
    return <ApiAgreementDetailView agreement={apiAgreement} role={role} listPath={listPath} listLabel={listLabel} />;
  }

  return (
    <NotFoundRecord
      title="We could not find that agreement"
      backTo={listPath}
      backLabel={`Back to ${listLabel}`}
    >
      {error ? (
        <span>
          {error}{' '}
          {shouldFetchApi && (
            <Button size="sm" variant="outline" onClick={() => setReloadKey((k) => k + 1)}>
              Try again
            </Button>
          )}
        </span>
      ) : 'The link may be out of date, or this agreement does not belong to your account.'}
    </NotFoundRecord>
  );
}

function ApiAgreementDetailView({ agreement, role, listPath, listLabel }) {
  const pkg = agreement.package || {};
  const inv = agreement.investment;
  const risks = agreement.acknowledgedRisks.length
    ? agreement.acknowledgedRisks
    : RISK_ITEMS.map((r) => `${r.title}: ${r.short}`);

  const downloadCopy = () => {
    downloadText(
      `agreement-${agreement.reference || agreement.id}-v${agreement.agreementVersion}.txt`,
      formatAgreementRecordText(agreement),
    );
  };

  return (
    <div className="page shr-page">
      <Breadcrumb items={[{ label: listLabel, to: listPath }, { label: agreement.reference || 'Agreement' }]} />
      <PageHeader
        title={`${pkg.title || 'Investment Agreement'}`}
        subtitle={`Agreement ${agreement.reference} · Version v${agreement.agreementVersion}${pkg.cooperativeName ? ` · ${pkg.cooperativeName}` : ''}`}
        actions={(
          <>
            <StatusPill tone={agreement.isInvested ? 'green' : 'amber'}>
              {agreement.isInvested ? 'Linked to Investment' : 'Pre-accepted'}
            </StatusPill>
            <Button variant="outline" onClick={downloadCopy}>
              <Download size={16} />Download copy
            </Button>
            {role === 'investor' && agreement.investmentId && (
              <LinkButton to={`/investor/investments/${agreement.investmentId}`}>
                <HandCoins size={16} />View investment
              </LinkButton>
            )}
            {role === 'investor' && !agreement.investmentId && pkg.id && (
              <LinkButton to={`/investor/packages/${pkg.id}/invest`}>
                Continue to invest
              </LinkButton>
            )}
          </>
        )}
      />

      <Banner tone="success" title="Accepted investment agreement and risk disclosure">
        Accepted on {agreement.acceptedAt ? formatDateTime(agreement.acceptedAt) : 'record'}. Both the investment agreement terms and all agricultural risk disclosures were confirmed before investment submission.
      </Banner>

      <div className="grid-main">
        <div className="stack-lg">
          <Card tone="tint">
            <CardHeader title="Recorded agreement summary" subtitle="Snapshot saved at the moment of acceptance." />
            <p className="small" style={{ margin: 0, whiteSpace: 'pre-wrap' }}>
              {agreement.agreementSummary || `Investor accepted Investment Agreement v${agreement.agreementVersion} and all risk disclosures for ${pkg.title || 'this funding package'}.`}
            </p>
            <p className="caption muted mt-4">
              <Info size={13} style={{ verticalAlign: '-2px' }} /> Returns are estimates and are never guaranteed. Committed funds cannot be withdrawn early.
            </p>
          </Card>

          <Card>
            <CardHeader
              title={`Acknowledged risk disclosures (${risks.length})`}
              subtitle="Specific risks confirmed by the investor on this agreement."
              action={<StatusPill tone="green"><ShieldCheck size={14} />Acknowledged</StatusPill>}
            />
            <ul className="stack-sm" style={{ listStyle: 'none', margin: 0, padding: 0 }}>
              {risks.map((risk, index) => (
                <li
                  key={`${index}-${risk}`}
                  className="row"
                  style={{
                    gap: 10,
                    alignItems: 'flex-start',
                    padding: '10px 12px',
                    border: '1px solid var(--grey-200)',
                    borderRadius: 8,
                    background: 'var(--white)',
                  }}
                >
                  <CheckCircle2 size={17} color="var(--green-600)" style={{ flex: 'none', marginTop: 2 }} aria-hidden="true" />
                  <span className="small">{risk}</span>
                </li>
              ))}
            </ul>
          </Card>

          <Card>
            <CardHeader title={`Investment Agreement clauses (v${agreement.agreementVersion})`} subtitle="Standard terms governing package participation, installment releases, and settlement." />
            <dl className="stack-sm" style={{ margin: 0 }}>
              {AGREEMENT_SECTIONS.map(([heading, text]) => (
                <div key={heading} style={{ paddingBottom: 10, borderBottom: '1px solid var(--grey-200)' }}>
                  <dt className="strong small">{heading}</dt>
                  <dd className="small muted" style={{ margin: '4px 0 0' }}>{text}</dd>
                </div>
              ))}
            </dl>
          </Card>
        </div>

        <div className="stack-lg">
          <Card>
            <CardHeader title="Acceptance & audit record" />
            <InfoList
              compact
              items={[
                ['Agreement reference', <strong key="ref">{agreement.reference}</strong>],
                ['Agreement version', `v${agreement.agreementVersion}`],
                ['Accepted at', agreement.acceptedAt ? formatDateTime(agreement.acceptedAt) : 'Recorded'],
                ...(agreement.investorName ? [['Investor', agreement.investorName]] : []),
                ...(agreement.investorEmail ? [['Email', agreement.investorEmail]] : []),
                ['Terms accepted', agreement.acceptedTerms ? 'Yes' : 'No'],
                ['Risk disclosure accepted', agreement.acceptedRiskDisclosure ? 'Yes' : 'No'],
                ['Recorded amount', agreement.amount > 0 ? formatNaira(agreement.amount) : 'Not specified'],
                ...(agreement.ipAddress ? [['IP address', agreement.ipAddress]] : []),
              ]}
            />
          </Card>

          <Card>
            <CardHeader
              title="Linked investment"
              subtitle={agreement.isInvested ? 'Individual investment created under this agreement.' : 'No confirmed investment has been linked to this pre-accepted agreement yet.'}
            />
            {agreement.isInvested ? (
              <div className="stack">
                <InfoList
                  compact
                  items={[
                    ['Investment status', <StatusPill key="ist">{inv?.status || 'Invested'}</StatusPill>],
                    ...(inv?.transactionReference ? [['Transaction reference', inv.transactionReference]] : []),
                    ...(agreement.investmentId ? [['Investment ID', agreement.investmentId]] : []),
                    ['Amount invested', formatNaira(inv?.amount || agreement.amount)],
                    ...(inv?.expectedReturns ? [['Expected returns (estimate)', formatNaira(inv.expectedReturns)]] : []),
                    ...(inv?.roiPercentage ? [['ROI estimate', `${inv.roiPercentage}%`]] : []),
                    ...(inv?.paymentMethod ? [['Payment method', inv.paymentMethod]] : []),
                    ...(inv?.dueDate ? [['Expected settlement date', formatDate(inv.dueDate)]] : []),
                    ...(inv?.createdAt ? [['Invested on', formatDateTime(inv.createdAt)]] : []),
                  ]}
                />
                {role === 'investor' && agreement.investmentId && (
                  <LinkButton to={`/investor/investments/${agreement.investmentId}`} variant="outline-green" block>
                    <HandCoins size={16} />Open individual investment
                  </LinkButton>
                )}
              </div>
            ) : (
              <div className="stack-sm">
                <p className="small muted" style={{ margin: 0 }}>
                  You accepted the agreement and risk disclosures, and can now complete your investment in this package.
                </p>
                {role === 'investor' && pkg.id && (
                  <LinkButton to={`/investor/packages/${pkg.id}/invest`} block>
                    Complete investment
                  </LinkButton>
                )}
              </div>
            )}
          </Card>

          <Card>
            <CardHeader title="Package snapshot" subtitle="Package terms recorded with this agreement." />
            <div className="stack">
              <InfoList
                compact
                items={[
                  ['Package', pkg.title],
                  ...(pkg.code ? [['Package code', pkg.code]] : []),
                  ...(pkg.cooperativeName ? [['Cooperative', pkg.cooperativeName]] : []),
                  ['Category', [pkg.category, pkg.packageType].filter(Boolean).join(' · ')],
                  ['Package fund amount', formatNaira(pkg.fundAmount)],
                  ['Expected ROI', `${pkg.expectedRoi}%`],
                  ['Cooperative share', `${pkg.cooperativeShare}%`],
                  ...(pkg.investorRoiPercentage != null ? [['Investor ROI share', `${pkg.investorRoiPercentage}%`]] : []),
                  ...(pkg.tenureMonths ? [['Tenure', `${pkg.tenureMonths} month${pkg.tenureMonths === 1 ? '' : 's'}`]] : []),
                  ...(pkg.startDate ? [['Start date', formatDate(pkg.startDate)]] : []),
                  ...(pkg.endDate ? [['End date', formatDate(pkg.endDate)]] : []),
                ]}
              />
              {role === 'investor' && pkg.id && (
                <LinkButton to={`/investor/packages/${pkg.id}`} variant="outline" block>
                  <Package size={16} />View funding package
                </LinkButton>
              )}
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}

function ContractView({ c, base, listPath, listLabel }) {
  const { data, user, role, update, notify, toast } = useApp();
  const isAdmin = role === 'admin';
  const pkg = byId(data.packages, c.packageId);
  const coop = pkg ? byId(data.cooperatives, pkg.coopId) : null;
  const typeInfo = CONTRACT_TYPES[c.type];
  const built = useMemo(() => buildAgreement(c, data), [c, data]);
  const signerHere = mustSign(user, c);
  const canSign = signerHere && c.status === 'Awaiting Signature';
  const canAccept = signerHere && c.status === 'Signed' && !!c.pendingAmendment;
  const partyLink = { A: '/investor/contracts', B: '/coop/contracts', C: '/farmer/agreement' }[c.type];
  const adminLink = `/admin/contracts/${c.id}`;

  const signatoryLabel = () => {
    if (c.type === 'B') {
      const rep = coop?.representatives?.find((r) => r.name === user.name);
      return rep ? `${user.name}, ${rep.role}` : `${user.name}, authorised representative`;
    }
    return `${user.name} (identity verified, typed name and consent recorded)`;
  };

  const sign = async () => {
    await simulate(800);
    const now = isoNow();
    update('contracts', c.id, (r) => ({
      status: 'Signed', signedAt: now, signatory: signatoryLabel(), signedVersion: r.version, signedBy: user.id,
      signatures: [...(r.signatures || []), { version: r.version, at: now, by: signatoryLabel() }],
      history: [...(r.history || []), { version: r.version, date: today(), change: `Signed by ${user.name} (typed name and consent)` }],
    }), { action: 'Signed agreement', entityType: 'Contract', reason: `Agreement ${c.type} ${c.version} accepted by typed name and consent`, summary: `Status Awaiting Signature to Signed, version ${c.version}` });
    if (c.type === 'A') notify('cooperative', 'Investor signed Agreement A', `${c.partyName} signed the Investor Funding Agreement for ${pkg?.name || 'a package'} (${c.version}).`, '/coop/contracts', 'contract');
    notify('admin', `${typeInfo.label} signed`, `${user.name} signed ${c.title} for ${pkg?.name || c.packageId} (${c.version}).`, adminLink, 'contract');
    toast(`${typeInfo.label} signed. Version ${c.version} was recorded with the time.`);
  };

  const accept = async () => {
    const am = c.pendingAmendment;
    await simulate(800);
    const now = isoNow();
    update('contracts', c.id, (r) => ({
      version: am.version, status: 'Signed', signedAt: now, signatory: signatoryLabel(), signedBy: user.id, pendingAmendment: null,
      signatures: [...(r.signatures || (r.signedAt ? [{ version: r.version, at: r.signedAt, by: r.signatory }] : [])), { version: am.version, at: now, by: signatoryLabel() }],
      history: (r.history || []).map((h) => (h.version === am.version && h.status === 'Awaiting acceptance' ? { ...h, status: 'Accepted', acceptedBy: user.name, acceptedAt: now } : h)),
    }), { action: 'Accepted agreement amendment', entityType: 'Contract', reason: am.change, summary: `Version ${c.version} to ${am.version}. Earlier version kept in history.` });
    notify('admin', `${typeInfo.label} amendment accepted`, `${user.name} accepted ${am.version} of ${c.title}.`, adminLink, 'contract');
    toast(`Amendment ${am.version} accepted. The earlier version is kept in the history.`);
  };

  const addNote = async (text) => {
    await simulate(250);
    const now = isoNow();
    update('contracts', c.id, (r) => ({ adminNotes: [...(r.adminNotes || []), { at: now, by: user.name, text }] }), { action: 'Added admin note on agreement', entityType: 'Contract', reason: 'Internal note', summary: `Note added to ${c.id}` });
    toast('Note saved');
  };

  const remind = async () => {
    await simulate(300);
    const msg = `Please sign ${c.title} for ${pkg?.name || 'your package'} (${c.version}). Funding steps stay blocked until it is signed.`;
    notify(c.type === 'A' ? 'investor' : c.type === 'B' ? 'cooperative' : 'farmer', 'Contract signing required', c.type === 'C' ? `${c.partyName}: ${msg}` : msg, partyLink, 'contract');
    if (c.type === 'C') notify('cooperative', 'Farmer agreement still unsigned', `${c.partyName} has not signed ${c.title}.`, '/coop/contracts', 'contract');
    update('contracts', c.id, { lastReminderAt: isoNow() }, { action: 'Sent signing reminder', entityType: 'Contract', reason: 'Agreement awaiting signature', summary: `Reminder sent for ${c.version}` });
    toast('Signing reminder sent');
  };

  const nextVersion = bump(c.version);
  const amend = async (change) => {
    await simulate(300);
    const now = isoNow();
    update('contracts', c.id, (r) => ({
      pendingAmendment: { version: nextVersion, change, proposedBy: user.name, proposedAt: now },
      history: [...(r.history || []), { version: nextVersion, date: today(), change, status: 'Awaiting acceptance' }],
    }), { action: 'Proposed agreement amendment', entityType: 'Contract', reason: change, summary: `New version ${nextVersion} proposed. Version ${c.version} kept.` });
    notify(c.type === 'A' ? 'investor' : c.type === 'B' ? 'cooperative' : 'farmer', 'Agreement amendment to accept', `${c.title} has a proposed new version (${nextVersion}). Read it and accept it, or contact support.`, partyLink, 'contract');
    toast(`Version ${nextVersion} proposed. The party must accept it.`);
  };

  const download = () => {
    const ok = downloadFile(`${c.id}-${c.version}.txt`, agreementText(c, data, built));
    toast(ok ? 'A text copy was generated on your device' : 'Could not create the file in this browser', ok ? 'success' : 'error');
  };

  const signSummary = [
    ['Agreement', `${typeInfo.label}, ${typeInfo.long}`], ['Package', pkg?.name || c.packageId], ['Version', (canAccept ? c.pendingAmendment?.version : c.version) || '-'],
    ['Signing as', user.name], ...(c.fundingModel ? [['Funding model', c.fundingModel]] : []), ['Return', 'Not guaranteed'],
  ];

  const facts = [
    ['Agreement', `${typeInfo.label}, ${typeInfo.long}`],
    ['Package', pkg ? (isAdmin ? <Link to={`/admin/monitoring/${pkg.id}`}>{pkg.name}</Link> : pkg.name) : c.packageId],
    ['Party', `${c.partyName} (${c.partyType})`],
    ...(coop ? [['Cooperative', coop.name]] : []),
    ['Version', c.version],
    ...(c.type === 'A' ? [['Funding model', c.fundingModel || 'Not set']] : []),
    ['Signed', c.signedAt ? whenLabel(c.signedAt) : 'Not signed yet'],
    ['Signatory', c.signatory || '-'],
  ];

  return (
    <div className="page shr-page">
      <Breadcrumb items={[{ label: listLabel, to: listPath }, { label: c.id }]} />
      <PageHeader
        title={c.title}
        subtitle={`${typeInfo.label} · ${c.version} · ${pkg?.name || c.packageId}`}
        actions={(<><StatusPill>{c.status}</StatusPill><Button variant="outline" onClick={download}><Download size={18} />Download text copy</Button></>)}
      />

      {c.status === 'Expired' && (
        <Banner tone="danger" title="This agreement has expired">
          It is no longer valid for funding steps. {isAdmin ? 'Ask the party to sign a new version.' : 'A new version must be offered and signed before this party can take part again.'}
        </Banner>
      )}
      {c.status === 'Awaiting Signature' && (
        <Banner tone="warn" title="Incomplete: not signed yet">
          {canSign ? 'This agreement is waiting for your signature. Funding steps for this package are blocked until it is signed.' : `Waiting for ${c.partyName} to sign. Funding steps that depend on this agreement stay blocked until then.${c.lastReminderAt ? ` A reminder was sent on ${formatDateShort(c.lastReminderAt)}.` : ''}`}
        </Banner>
      )}
      {c.pendingAmendment && <PendingAmendmentBanner amendment={c.pendingAmendment} canAccept={canAccept} />}

      <div className="grid-main">
        <div className="stack-lg">
          <Card tone="tint">
            <CardHeader title="In plain language" subtitle="Read this first. The full agreement follows below." />
            <ul className="shr-plain">
              {built.plain.map((p, i) => <li key={i}>{p}</li>)}
            </ul>
            <p className="caption muted mt-4"><Info size={13} style={{ verticalAlign: '-2px' }} /> Returns are estimates and are never guaranteed. A commitment is not received money. Approval is not a guarantee of success.</p>
          </Card>

          <Card>
            <CardHeader title="Full agreement" subtitle="Open any section to read the sample wording. Each section starts with a plain language line." />
            <AgreementSections sections={built.sections} />
          </Card>

          <Card>
            <CardHeader title="Version history" subtitle="Versions are never overwritten. A change creates a new version that must be accepted." />
            <VersionTable contract={c} />
          </Card>
        </div>

        <div className="stack-lg">
          <Card>
            <CardHeader title="Agreement details" />
            <InfoList compact items={facts} />
          </Card>

          {canSign && <SigningPanel mode="sign" signerName={user.name} contract={c} versionLabel={c.version} summary={signSummary} onConfirm={sign} />}
          {canAccept && <SigningPanel mode="accept" signerName={user.name} contract={c} versionLabel={c.pendingAmendment.version} summary={signSummary} onConfirm={accept} />}
          {!signerHere && !isAdmin && c.status === 'Awaiting Signature' && (
            <Banner tone="info" title="Only the named party can sign">{c.type === 'C' ? 'The farmer signs this agreement from their own account. The cooperative cannot sign on their behalf.' : 'This agreement is signed by the named party.'}</Banner>
          )}
          {signerHere && c.status === 'Signed' && !c.pendingAmendment && (
            <Banner tone="success" title="You have signed this version">Signed {whenLabel(c.signedAt)}. You can download a text copy at any time.</Banner>
          )}

          {isAdmin && <AdminPanel contract={c} onNote={addNote} onRemind={remind} onAmend={amend} nextVersion={nextVersion} />}
        </div>
      </div>
    </div>
  );
}
