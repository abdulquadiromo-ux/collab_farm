import { Card, CardHeader, StatusPill } from '../ui/index.js';

const label = (value) => String(value || '').replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
const human = (value) => value == null || value === '' ? 'Not provided' : typeof value === 'object' ? '' : String(value);
const ComponentCard = ({ name, value }) => {
  const data = value && typeof value === 'object' ? value : { explanation: value };
  const points = Number(data.points ?? data.score);
  const maximum = Number(data.maximum ?? data.maximum_score ?? data.max_points);
  const hasProgress = Number.isFinite(points) && Number.isFinite(maximum) && maximum > 0;
  const progress = hasProgress ? Math.max(0, Math.min(100, points / maximum * 100)) : 0;
  const status = data.status || (hasProgress ? `${Math.round(progress)}%` : 'Details');
  const explanation = data.explanation || data.note || data.description;
  return <div className="ca-component">
    <div className="ca-component__head"><strong>{label(data.label || name)}</strong><span className={`ca-badge ${String(status).toLowerCase() === 'assessed' ? 'ca-badge--good' : ''}`}>{label(status)}</span></div>
    {hasProgress && <><div className="ca-component__numbers"><span>Points</span><strong>{points} <span>/ {maximum}</span></strong></div><div className="ca-component__meter" role="progressbar" aria-label={`${label(data.label || name)} score`} aria-valuenow={points} aria-valuemin={0} aria-valuemax={maximum}><span style={{ width: `${progress}%` }} /></div></>}
    {explanation && <p>{human(explanation)}</p>}
    {!hasProgress && !explanation && <p>{Object.entries(data).filter(([key]) => !['label', 'status'].includes(key)).map(([key, item]) => `${label(key)}: ${human(item)}`).filter((item) => !item.endsWith(': ')).join(' · ') || 'No additional details provided.'}</p>}
  </div>;
};
const CheckCard = ({ item, index }) => {
  const passed = item?.passed ?? item?.complete ?? item?.is_complete;
  const title = item?.label || item?.name || item?.key || item?.check || `Check ${index + 1}`;
  const detail = item?.detail || item?.message || item?.description;
  return <li className="ca-check">
    <div className="ca-component__head"><strong>{label(title)}</strong><span className={`ca-badge ${passed === true ? 'ca-badge--good' : passed === false ? 'ca-badge--warn' : ''}`}>{passed === true ? 'Complete' : passed === false ? 'Missing' : label(item?.status || 'Reviewed')}</span></div>
    {detail && <p>{human(detail)}</p>}
  </li>;
};

export function CreditAssessmentView({ assessment }) {
  const score = Number(assessment?.score) || 0;
  const maximum = Number(assessment?.maximum_score) || 100;
  const percent = Math.max(0, Math.min(100, maximum ? score / maximum * 100 : 0));
  const components = assessment?.components && typeof assessment.components === 'object' ? Object.entries(assessment.components) : [];
  const checks = Array.isArray(assessment?.completeness_checks) ? assessment.completeness_checks : [];
  return <div className="ca-stack">
    <div className="ca-summary">
      <div><span className="ca-eyebrow">Advisory credit score</span><div className="ca-score">{score}<span> / {maximum}</span></div><div className="ca-meter"><span style={{ width: `${percent}%` }} /></div><p className="small muted">A decision support indicator based on available cooperative and package information.</p></div>
      <div className="ca-summary__meta"><div><span>Rating</span><strong>{assessment?.rating || 'Pending'}</strong></div><div><span>Assessment status</span><StatusPill>{label(assessment?.assessment_status || 'Not available')}</StatusPill></div></div>
    </div>
    <div className="ca-kpis"><Card><span className="ca-eyebrow">Package</span><strong>{assessment?.package_title || 'No package specified'}</strong><span className="small muted">{assessment?.package_code || 'Package code unavailable'}</span></Card><Card><span className="ca-eyebrow">Completeness checks</span><strong>{checks.length}</strong><span className="small muted">Items included in this assessment</span></Card><Card><span className="ca-eyebrow">Assessment rating</span><strong>{assessment?.rating || 'Pending'}</strong><span className="small muted">Advisory only</span></Card></div>
    <Card><CardHeader title="Assessment components" subtitle="See the information contributing to this advisory score." />{components.length ? <div className="ca-components">{components.map(([key, value]) => <ComponentCard key={key} name={key} value={value} />)}</div> : <p className="small muted">Component details are not available yet.</p>}</Card>
    <Card><CardHeader title="Completeness" subtitle="Information checks returned by the assessment service." />{checks.length ? <ul className="ca-checks">{checks.map((item, index) => <CheckCard key={item?.id || item?.key || index} item={item} index={index} />)}</ul> : <p className="small muted">No completeness checks were returned.</p>}</Card>
    {assessment?.decision_note && <Card tone="tint"><CardHeader title="Decision note" /><p className="small">{assessment.decision_note}</p></Card>}
    {assessment?.harvest_coverage_note && <p className="ca-note">{assessment.harvest_coverage_note}</p>}
    <p className="ca-disclaimer">This is an advisory assessment. It is not a lending decision or a guarantee of investment performance.</p>
  </div>;
}

export function AssessmentError({ message }) { return <Card tone="tint"><strong>Assessment unavailable</strong><p className="small">{message}</p></Card>; }
