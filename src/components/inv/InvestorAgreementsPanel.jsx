import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { CheckCircle2, Clock3, Eye, FileCheck2, FileSignature, HandCoins, ShieldCheck } from 'lucide-react';
import { Banner, Button, Card, EmptyState, KpiStrip, Pagination, SearchInput, StatusPill } from '../ui/index.js';
import { LinkButton } from '../ui/Button.jsx';
import { useApp } from '../../context/AppContext.jsx';
import { formatDateTime, formatNaira } from '../../utils/format.js';
import { InvSelect } from './InvSelect.jsx';
import { RISK_ITEMS } from './invData.js';
import { listInvestmentAgreements } from './agreementsApi.js';

const PAGE_SIZE = 10;

const FILTER_OPTIONS = [
  { value: 'confirmed', label: 'Linked to investments' },
  { value: 'pending', label: 'Pre-accepted only' },
];

export default function InvestorAgreementsPanel() {
  const { accessToken } = useApp();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();

  const q = params.get('q') || '';
  const filter = params.get('filter') || '';
  const page = Math.max(1, Number(params.get('page')) || 1);

  const [result, setResult] = useState({ total: 0, page: 1, pageSize: PAGE_SIZE, items: [] });
  const [counts, setCounts] = useState({ total: 0, confirmed: 0, pending: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  const updateParam = (patch) => {
    const next = new URLSearchParams(params);
    Object.entries(patch).forEach(([k, v]) => {
      if (!v || (k === 'page' && Number(v) <= 1)) next.delete(k);
      else next.set(k, String(v));
    });
    setParams(next, { replace: true });
  };

  useEffect(() => {
    if (!accessToken) {
      setError('Sign in with your investor account to view your agreements history.');
      setLoading(false);
      return undefined;
    }
    const controller = new AbortController();
    setLoading(true);
    setError('');

    const confirmedOnly = filter === 'confirmed' ? true : filter === 'pending' ? false : null;

    Promise.all([
      listInvestmentAgreements({
        accessToken,
        search: q,
        confirmedOnly,
        page,
        pageSize: PAGE_SIZE,
        signal: controller.signal,
      }),
      listInvestmentAgreements({ accessToken, confirmedOnly: true, page: 1, pageSize: 1, signal: controller.signal }).catch(() => null),
      listInvestmentAgreements({ accessToken, confirmedOnly: false, page: 1, pageSize: 1, signal: controller.signal }).catch(() => null),
    ])
      .then(([main, confirmedRes, pendingRes]) => {
        if (controller.signal.aborted) return;
        setResult(main);
        const confirmedTotal = confirmedRes ? confirmedRes.total : main.items.filter((i) => i.isInvested).length;
        const pendingTotal = pendingRes ? pendingRes.total : main.items.filter((i) => !i.isInvested).length;
        const overallTotal = confirmedRes && pendingRes ? confirmedTotal + pendingTotal : main.total;
        setCounts({ total: overallTotal, confirmed: confirmedTotal, pending: pendingTotal });
      })
      .catch((err) => {
        if (err.name !== 'AbortError') {
          setError(err.message || 'Could not load your investment agreements.');
          setResult({ total: 0, page: 1, pageSize: PAGE_SIZE, items: [] });
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [accessToken, q, filter, page, reloadKey]);

  const totalPages = Math.max(1, Math.ceil((result.total || 0) / PAGE_SIZE));
  const hasFilters = Boolean(q || filter);

  return (
    <div className="stack-lg">
      <Banner tone="info" title="Every investment has a recorded agreement and risk disclosure">
        Each time you accept an investment agreement and acknowledge the risk disclosures before investing in a package, a permanent record is saved below. Open any record to view the accepted terms, acknowledged risks, or the linked individual investment.
      </Banner>

      {error && (
        <Banner tone="danger" title="Agreements unavailable">
          {error}{' '}
          <Button size="sm" variant="outline" onClick={() => setReloadKey((k) => k + 1)}>
            Try again
          </Button>
        </Banner>
      )}

      <KpiStrip
        columns={4}
        cells={[
          { icon: <FileSignature size={18} />, label: 'Total accepted', value: counts.total, sub: 'Agreements & risk disclosures signed' },
          { icon: <CheckCircle2 size={18} />, label: 'Linked investments', value: counts.confirmed, sub: 'Confirmed package investments' },
          { icon: <Clock3 size={18} />, label: 'Pre-accepted', value: counts.pending, sub: 'Accepted prior to investment submission' },
          { icon: <ShieldCheck size={18} />, label: 'Risks covered', value: `${RISK_ITEMS.length}+`, sub: 'Acknowledged on every agreement' },
        ]}
      />

      <div className="inv-toolbar">
        <SearchInput
          value={q}
          onChange={(val) => updateParam({ q: val, page: 1 })}
          placeholder="Search package title, code, or agreement reference"
        />
        <div className="inv-toolbar__right">
          <InvSelect
            label="Agreement status"
            value={filter}
            onChange={(val) => updateParam({ filter: val, page: 1 })}
            allLabel="All agreements"
            options={FILTER_OPTIONS}
          />
          {hasFilters && (
            <Button variant="outline" size="sm" onClick={() => updateParam({ q: '', filter: '', page: 1 })}>
              Clear
            </Button>
          )}
        </div>
      </div>

      {loading ? (
        <Card><p className="muted">Loading your agreements history…</p></Card>
      ) : result.items.length === 0 ? (
        <Card>
          <EmptyState
            icon={<FileCheck2 size={28} />}
            title={hasFilters ? 'No agreements match your filters' : 'No accepted agreements yet'}
            action={hasFilters ? (
              <Button variant="outline-green" onClick={() => updateParam({ q: '', filter: '', page: 1 })}>
                Clear filters
              </Button>
            ) : (
              <LinkButton to="/investor/packages">Browse funding packages</LinkButton>
            )}
          >
            {hasFilters
              ? 'Try clearing your search term or status filter.'
              : 'When you accept the investment terms and risk disclosures for a funding package, each signed record will appear here.'}
          </EmptyState>
        </Card>
      ) : (
        <div className="table-card">
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Agreement</th>
                  <th>Package</th>
                  <th>Amount</th>
                  <th>Terms & Risks</th>
                  <th>Investment</th>
                  <th>Accepted On</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {result.items.map((item) => {
                  const riskCount = item.acknowledgedRisks.length || RISK_ITEMS.length;
                  return (
                    <tr
                      key={item.id}
                      style={{ cursor: 'pointer' }}
                      onClick={() => navigate(`/investor/contracts/${item.id}`)}
                    >
                      <td>
                        <Link
                          to={`/investor/contracts/${item.id}`}
                          className="strong"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {item.reference}
                        </Link>
                        <div className="cell-sub">Version v{item.agreementVersion}</div>
                      </td>
                      <td>
                        <div className="strong">{item.package.title}</div>
                        <div className="cell-sub">
                          {[item.package.code, item.package.cooperativeName || item.package.category].filter(Boolean).join(' · ')}
                        </div>
                      </td>
                      <td className="nowrap">
                        {item.amount > 0 ? <strong>{formatNaira(item.amount)}</strong> : <span className="muted">Not set</span>}
                      </td>
                      <td>
                        <StatusPill tone="green">Accepted</StatusPill>
                        <div className="cell-sub">{riskCount} risk{riskCount === 1 ? '' : 's'} acknowledged</div>
                      </td>
                      <td>
                        {item.isInvested ? (
                          <div>
                            <StatusPill tone="green">{item.investment?.status || 'Invested'}</StatusPill>
                            {item.investment?.transactionReference && (
                              <div className="cell-sub">{item.investment.transactionReference}</div>
                            )}
                          </div>
                        ) : (
                          <div>
                            <StatusPill tone="amber">Pre-accepted</StatusPill>
                            <div className="cell-sub">Awaiting submission</div>
                          </div>
                        )}
                      </td>
                      <td className="nowrap">
                        {item.acceptedAt ? formatDateTime(item.acceptedAt) : 'Recorded'}
                      </td>
                      <td style={{ textAlign: 'right' }} onClick={(e) => e.stopPropagation()}>
                        <div className="row" style={{ justifyContent: 'flex-end', gap: 8, flexWrap: 'wrap' }}>
                          <LinkButton to={`/investor/contracts/${item.id}`} variant="outline" size="sm">
                            <Eye size={14} />Agreement
                          </LinkButton>
                          {item.investmentId ? (
                            <LinkButton to={`/investor/investments/${item.investmentId}`} variant="outline-green" size="sm">
                              <HandCoins size={14} />Investment
                            </LinkButton>
                          ) : item.package.id ? (
                            <LinkButton to={`/investor/packages/${item.package.id}/invest`} size="sm">
                              Finish investing
                            </LinkButton>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {totalPages > 1 && (
            <div className="pagination-bar">
              <span className="muted">
                Page {result.page} of {totalPages} ({result.total} agreements)
              </span>
              <Pagination page={result.page} pages={totalPages} onPage={(n) => updateParam({ page: n })} />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
