import { Card, CardHeader, StatusPill } from '../ui/index.js';

const label = (value) => String(value || '').replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
const human = (value) => value == null || value === '' ? 'Not provided' : typeof value === 'object' ? JSON.stringify(value) : String(value);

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
    <Card><CardHeader title="Assessment components" subtitle="See the information contributing to this advisory score." />{components.length ? <div className="ca-components">{components.map(([key, value]) => <div className="ca-component" key={key}><strong>{label(key)}</strong><span>{typeof value === 'object' && value ? Object.entries(value).map(([k, v]) => `${label(k)}: ${human(v)}`).join(' · ') : human(value)}</span></div>)}</div> : <p className="small muted">Component details are not available yet.</p>}</Card>
    <Card><CardHeader title="Completeness" subtitle="Information checks returned by the assessment service." />{checks.length ? <ul className="ca-checks">{checks.map((item, index) => <li key={item.id || index}><strong>{label(item.name || item.key || item.check || `Check ${index + 1}`)}</strong><span>{human(item.detail || item.message || item.status || item.result || item)}</span></li>)}</ul> : <p className="small muted">No completeness checks were returned.</p>}</Card>
    {assessment?.decision_note && <Card tone="tint"><CardHeader title="Decision note" /><p className="small">{assessment.decision_note}</p></Card>}
    {assessment?.harvest_coverage_note && <p className="ca-note">{assessment.harvest_coverage_note}</p>}
    <p className="ca-disclaimer">This is an advisory assessment. It is not a lending decision or a guarantee of investment performance.</p>
  </div>;
}

export function AssessmentError({ message }) { return <Card tone="tint"><strong>Assessment unavailable</strong><p className="small">{message}</p></Card>; }
