import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Building2 } from 'lucide-react';
import { Button, Card, EmptyState, PageHeader, PageSkeleton, StatusPill } from '../../components/ui/index.js';
import { useInvestor } from '../../components/inv/useInvestor.js';
import { authenticatedApiRequest } from '../../utils/api.js';
import '../../styles/pages/inv.css';

const PAGE_SIZE = 12;
const nameOf = (item) => item.name || item.cooperative_name || item.company_name || item.organization_name || item.title || 'Cooperative';
const entriesOf = (item) => Object.entries(item || {}).filter(([key, value]) => value != null && value !== '' && !['id', 'name', 'cooperative_name', 'company_name', 'organization_name', 'title'].includes(key) && typeof value !== 'object');
const labelOf = (key) => key.replace(/_/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());

export default function Cooperatives() {
  const { accessToken } = useInvestor();
  const [page, setPage] = useState(1);
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [assessments, setAssessments] = useState({});

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError('');
    authenticatedApiRequest(`/investor/cooperatives?page=${page}&page_size=${PAGE_SIZE}`, { accessToken, signal: controller.signal })
      .then((payload) => {
        if (!payload || !Array.isArray(payload.items)) throw new Error('The cooperative service returned data in an unexpected format.');
        setResult(payload);
      })
      .catch((requestError) => {
        if (requestError.name !== 'AbortError') {
          setResult(null);
          setError(requestError.message || 'Could not load cooperatives.');
        }
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    authenticatedApiRequest('/credit-assessments', { accessToken, signal: controller.signal })
      .then((payload) => { const items = Array.isArray(payload?.items) ? payload.items : Array.isArray(payload?.data?.items) ? payload.data.items : []; setAssessments(Object.fromEntries(items.map((item) => [item.cooperative_id, item]))); })
      .catch(() => {});
    return () => controller.abort();
  }, [accessToken, page]);

  const pages = Math.max(1, Number(result?.total_pages) || 1);
  if (loading && !result) return <PageSkeleton />;

  return (
    <div className="page">
      <PageHeader title="Cooperatives" subtitle="Explore cooperatives participating in CollabFarm." />

      {loading && <p className="small muted" role="status">Updating cooperatives…</p>}
      {!error && result?.items.length === 0 ? (
        <Card><EmptyState icon={<Building2 size={28} />} title="No cooperatives to show yet">Cooperatives will appear here when they are available to investors.</EmptyState></Card>
      ) : (
        <div className="grid-2">
          {(result?.items || []).map((item, index) => {
            const fields = entriesOf(item);
            const status = item.status || item.verification_status;
            return (
              <Card key={item.id ?? `${nameOf(item)}-${index}`}>
                <div className="row" style={{ justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
                  <div className="row" style={{ alignItems: 'flex-start', gap: 12 }}>
                    <span className="inv-head-card__icon"><Building2 size={22} /></span>
                    <div><h2 className="card__title">{nameOf(item)}</h2>{item.location && <p className="small muted">{item.location}</p>}</div>
                  </div>
                  {status && <StatusPill>{status}</StatusPill>}
                </div>
                {fields.length > 0 ? (
                  <dl className="info-list info-list--compact" style={{ marginTop: 16 }}>
                    {fields.slice(0, 6).map(([key, value]) => <div className="info-row" key={key}><dt>{labelOf(key)}</dt><dd>{String(value)}</dd></div>)}
                  </dl>
                ) : <p className="small muted" style={{ marginTop: 16 }}>Cooperative details are not available.</p>}
                <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center', gap: 12, marginTop: 16 }}>
                  <span className="small muted">{assessments[item.id] ? `Credit rating: ${assessments[item.id].rating || 'Assessment available'} · Score ${assessments[item.id].score ?? '—'}/${assessments[item.id].maximum_score ?? 100}` : 'View advisory credit assessment'}</span>
                  <Link className="btn btn--outline-green btn--sm" to={`/investor/cooperatives/${item.id}/credit-assessment`}>Credit assessment <ArrowRight size={16} /></Link>
                </div>
              </Card>
            );
          })}
        </div>
      )}
      {result && Number(result.total_pages) > 1 && (
        <div className="pagination-bar">
          <span className="small muted">Page {Number(result.page) || page} of {pages} · {Number(result.total) || 0} cooperatives</span>
          <div className="row-wrap">
            <Button variant="outline-green" disabled={page <= 1 || loading} onClick={() => setPage((current) => Math.max(1, current - 1))}>Previous</Button>
            <Button variant="outline-green" disabled={page >= pages || loading} onClick={() => setPage((current) => Math.min(pages, current + 1))}>Next</Button>
          </div>
        </div>
      )}
    </div>
  );
}
