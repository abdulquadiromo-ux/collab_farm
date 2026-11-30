import { InfoList } from '../ui/index.js';

const labelOf = (value) => String(value)
  .replaceAll('_', ' ')
  .replaceAll('-', ' ')
  .replace(/\b\w/g, (letter) => letter.toUpperCase());

function flatten(value, path = [], rows = []) {
  if (value == null || value === '') return rows;
  if (Array.isArray(value)) {
    if (!value.length) return rows;
    if (value.every((item) => item == null || ['string', 'number', 'boolean'].includes(typeof item))) {
      rows.push([path.map(labelOf).join(' · ') || 'Details', value.filter((item) => item != null).join(', ')]);
      return rows;
    }
    value.forEach((item, index) => flatten(item, [...path, `Item ${index + 1}`], rows));
    return rows;
  }
  if (typeof value === 'object') {
    Object.entries(value).forEach(([key, child]) => {
      if (/password|secret|token/i.test(key)) return;
      flatten(child, [...path, labelOf(key)], rows);
    });
    return rows;
  }
  const displayPath = path.map(labelOf).join(' · ') || 'Details';
  rows.push([displayPath, value]);
  return rows;
}

function displayValue(value, label) {
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  const text = String(value);
  if (/(file|document|photo|proof|certificate|upload)/i.test(label) && /^https?:\/\//i.test(text)) {
    return <a href={text} target="_blank" rel="noreferrer">Open submitted file</a>;
  }
  return text;
}

export default function SubmissionDetails({ record, title = 'Submitted onboarding details' }) {
  const rows = flatten(record).map(([label, value]) => [label, displayValue(value, label)]);
  return (
    <section className="stack-sm">
      <h3 className="adma-minor">{title}</h3>
      {rows.length ? <InfoList compact items={rows} /> : <p className="small muted">No submitted details were included in this record.</p>}
    </section>
  );
}
