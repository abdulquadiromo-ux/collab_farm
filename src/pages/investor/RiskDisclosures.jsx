import { useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { AlertOctagon, CloudRain, Clock, Download, FileSignature, Landmark, LineChart, Lock, Package, ShieldAlert, ShieldOff, TrendingDown } from 'lucide-react';
import { Button, Card, CardHeader, InfoList, StatusPill } from '../../components/ui/index.js';
import { LinkButton } from '../../components/ui/Button.jsx';
import { useApp } from '../../context/AppContext.jsx';
import { formatDateTime } from '../../utils/format.js';
import { RISK_ITEMS, RISK_VERSION, downloadText } from '../../components/inv/invData.js';
import { listInvestmentAgreements } from '../../components/inv/agreementsApi.js';
import '../../styles/pages/inv.css';

const ICONS = { loss: TrendingDown, crop: CloudRain, price: LineChart, delay: Clock, default: AlertOctagon, guarantee: ShieldOff, liquidity: Lock, custody: Landmark };

export default function RiskDisclosures() {
  return <Navigate to="/investor/contracts?section=risks" replace />;
}

export function RiskDisclosuresPanel({ onShowHistory }) {
  const { accessToken, user, data } = useApp();
  const [summary, setSummary] = useState({ total: 0, latest: null, loading: Boolean(accessToken) });
  const pending = data.platformSettings?.pendingDecisions || [];

  useEffect(() => {
    if (!accessToken) {
      setSummary({ total: 0, latest: null, loading: false });
      return undefined;
    }
    const controller = new AbortController();
    listInvestmentAgreements({ accessToken, page: 1, pageSize: 1, signal: controller.signal })
      .then((res) => {
        if (!controller.signal.aborted) {
          setSummary({ total: res.total, latest: res.items[0] || null, loading: false });
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setSummary({ total: 0, latest: null, loading: false });
      });
    return () => controller.abort();
  }, [accessToken]);

  const download = () => downloadText('collabfarm-risk-disclosure.txt', [
    `CollabFarm Finance. Investor risk disclosure ${RISK_VERSION}`,
    'Plain-language reference of agricultural investment risks.',
    '',
    ...RISK_ITEMS.flatMap((r, i) => [`${i + 1}. ${r.title}`, r.detail, `You confirm: ${r.short}`, '']),
  ].join('\n'));

  return (
    <div className="stack-lg">
      <div className="row" style={{ justifyContent: 'flex-end' }}>
        <Button variant="outline-green" onClick={download}><Download size={16} />Download as text</Button>
      </div>

      <div className="grid-main inv-grid">
        <Card>
          <CardHeader title="The risks, one by one" subtitle={`Version ${RISK_VERSION}. You review and confirm each of these in the agreement modal before every investment.`} />
          <div>
            {RISK_ITEMS.map((r) => {
              const Icon = ICONS[r.id] || ShieldAlert;
              return (
                <section key={r.id} className="inv-risk-card" aria-labelledby={`risk-${r.id}`}>
                  <span className="inv-risk-card__icon"><Icon size={20} aria-hidden="true" /></span>
                  <div>
                    <h3 id={`risk-${r.id}`} className="strong" style={{ margin: 0 }}>{r.title}</h3>
                    <p className="small" style={{ margin: '4px 0 6px' }}>{r.detail}</p>
                    <p className="caption muted" style={{ margin: 0 }}>You confirm: {r.short}</p>
                  </div>
                </section>
              );
            })}
          </div>
        </Card>

        <div className="stack">
          <Card>
            <CardHeader title="Per-investment acknowledgement" subtitle="Accepted in a modal before each commitment is confirmed." />
            <InfoList compact items={[
              ['Agreements signed', summary.loading ? 'Loading…' : <strong key="cnt">{summary.total}</strong>],
              ['Latest acceptance', summary.latest?.acceptedAt ? formatDateTime(summary.latest.acceptedAt) : 'None yet'],
              ...(summary.latest?.reference ? [['Latest reference', summary.latest.reference]] : []),
              ['Status', <StatusPill key="st" tone={summary.total > 0 ? 'green' : 'gray'}>{summary.total > 0 ? 'Recorded per package' : 'Accepted when investing'}</StatusPill>],
              ...(user?.name ? [['Account', user.name]] : []),
            ]} />
            <div className="stack-sm" style={{ marginTop: 'var(--s-4)' }}>
              {onShowHistory ? (
                <Button variant="outline-green" block onClick={onShowHistory}>
                  <FileSignature size={16} />View agreement & risk history
                </Button>
              ) : (
                <LinkButton to="/investor/contracts" variant="outline-green" block>
                  <FileSignature size={16} />View agreement & risk history
                </LinkButton>
              )}
              <LinkButton to="/investor/packages" block>
                <Package size={16} />Browse funding packages
              </LinkButton>
            </div>
            <p className="caption muted" style={{ margin: 'var(--s-3) 0 0' }}>
              You do not need to come to this page before investing. A confirmation modal presents both the agreement terms and all risk disclosures right before you submit an investment.
            </p>
          </Card>

          {pending.length > 0 && (
            <Card>
              <CardHeader title="Decisions still to be confirmed" subtitle="Wording can change after these are settled." />
              <ul className="stack-sm small" style={{ margin: 0, paddingLeft: 20 }}>
                {pending.map((p) => <li key={p}>{p}</li>)}
              </ul>
            </Card>
          )}
        </div>
      </div>

      <div className="inv-rules">
        <div className="inv-rule"><strong>Missed payments are reviewed</strong>A late or missed payment is looked at under your agreement. It is not treated as fraud on its own.</div>
        <div className="inv-rule"><strong>Crop failure is assessed on evidence</strong>A genuine crop failure is judged on the evidence and the signed agreement. It is not fraud.</div>
        <div className="inv-rule"><strong>Money is confirmed by the partner</strong>Funds count as received only when the regulated financial partner confirms them.</div>
      </div>
    </div>
  );
}
