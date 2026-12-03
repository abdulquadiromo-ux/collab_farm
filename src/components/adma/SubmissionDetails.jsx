import FilePreview from './FilePreview.jsx';

const labelOf = (value) => String(value)
  .replaceAll('_', ' ')
  .replaceAll('-', ' ')
  .replace(/\b\w/g, (letter) => letter.toUpperCase());

function flatten(value, path = [], rows = []) {
  if (value == null || value === '') return rows;
  if (Array.isArray(value)) {
    if (!value.length) return rows;
    if (value.every((item) => item == null || ['string', 'number', 'boolean'].includes(typeof item))) {
      rows.push([path.join(' / ') || 'Details', value.filter((item) => item != null).join(', ')]);
      return rows;
    }
    value.forEach((item, index) => flatten(item, [...path, `Item ${index + 1}`], rows));
    return rows;
  }
  if (typeof value === 'object') {
    const hasFullName = Boolean(value.full_name || value.fullName);
    Object.entries(value).forEach(([key, child]) => {
      if (/password|secret|token|^(id|.*_id|created_at|updated_at|createdAt|updatedAt)$/i.test(key)) return;
      if (hasFullName && /^(first_name|last_name|firstName|lastName)$/i.test(key)) return;
      flatten(child, [...path, labelOf(key)], rows);
    });
    return rows;
  }
  rows.push([path.join(' / ') || 'Details', value]);
  return rows;
}

function sectionFor(label) {
  if (/(file|document|photo|proof|certificate|upload|image|attachment)/i.test(label)) return 'Documents';
  if (/(company|organisation|organization|investor type|registration|established|business)/i.test(label)) return 'Organisation';
  if (/(farm|crop|farming|experience|hectare|land|consent|terms accepted)/i.test(label)) return 'Farming and consent';
  if (/(bank|account number|account name)/i.test(label)) return 'Payment details';
  if (/(name|email|phone|address|location|city|country|nationality|gender|birth|nin|identity)/i.test(label)) return 'Personal details';
  return 'Other information';
}

function displayValue(value, label) {
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  const text = String(value);
  if (/(file|document|photo|proof|certificate|upload|image|attachment)/i.test(label) && /^(https?:\/\/|\/|blob:|data:)/i.test(text)) {
    const labelName = label.split(' / ').pop().replace(/\b(file|url|link|document)\b/ig, '').trim();
    const readableName = labelName || 'Submitted document';
    return <div className="row-wrap" style={{ gap: 8 }}>
      <FilePreview url={text} name={readableName} label={labelName || 'submitted document'} />
      <a href={text} target="_blank" rel="noreferrer" aria-label={`Open ${readableName} in a new tab`}>Open in new tab</a>
    </div>;
  }
  return text;
}

function ProfileSection({ title, rows }) {
  if (!rows.length) return null;
  return (
    <section className="adma-review-profile__section">
      <h4>{title}</h4>
      <dl className="adma-review-profile__grid">
        {rows.map(([label, value]) => (
          <div className="adma-review-profile__item" key={label}>
            <dt>{label.split(' / ').pop().replace(/\b(file|url|link)\b/ig, '').trim() || 'Submitted document'}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

export default function SubmissionDetails({ record, title = 'Submitted onboarding details', hiddenSections = [] }) {
  const rows = flatten(record).map(([label, value]) => [label, displayValue(value, label)]);
  const sections = ['Personal details', 'Organisation', 'Farming and consent', 'Payment details', 'Documents', 'Other information'];
  return (
    <section className="stack-sm">
      <h3 className="adma-minor">{title}</h3>
      {rows.length ? (
        <div className="adma-review-profile">
          {sections.filter((section) => !hiddenSections.includes(section)).map((section) => <ProfileSection key={section} title={section} rows={rows.filter(([label]) => sectionFor(label) === section)} />)}
        </div>
      ) : <p className="small muted">No submitted details were included in this record.</p>}
    </section>
  );
}
