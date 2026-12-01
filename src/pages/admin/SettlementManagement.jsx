import { useCallback, useEffect, useState } from 'react';
import { Check, CircleDollarSign, RotateCcw } from 'lucide-react';
import { useApp } from '../../context/AppContext.jsx';
import { Banner, Button, EmptyState, PageHeader, StatusPill, TextAreaField } from '../../components/ui/index.js';
import { API_BASE_URL, apiErrorMessage } from '../../utils/api.js';
import { formatNaira, formatDate } from '../../utils/format.js';

const label = (value) => String(value || '—').replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
const listOf = (payload) => {
  const body = payload?.data || payload;
  return Array.isArray(body) ? body : Array.isArray(body?.items) ? body.items : Array.isArray(body?.settlements) ? body.settlements : [];
};
const pkgId = (row) => row.package_id || row.package?.id;
const pkgName = (row) => row.package_title || row.package?.title || row.package_name || 'Package';
const amount = (row) => Number(row.total_amount ?? row.amount ?? row.amount_settled ?? row.settlement_amount ?? row.total_credited ?? row.amount_due ?? 0);

export default function SettlementManagement() {
  const { accessToken, toast } = useApp();
  const [queue, setQueue] = useState('receipt');
  const [pending, setPending] = useState([]);
  const [ready, setReady] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [noteById, setNoteById] = useState({});
  const [payOnReceipt, setPayOnReceipt] = useState({});
  const [busy, setBusy] = useState('');
  const [payoutResult, setPayoutResult] = useState(null);
  const [reload, setReload] = useState(0);

  const load = useCallback(async (signal) => {
    if (!accessToken) throw new Error('Your session has expired. Sign in again to review settlements.');
    const headers = { Authorization: `Bearer ${accessToken}`, Accept: 'application/json' };
    const [receiptResponse, payoutResponse] = await Promise.all([
      fetch(`${API_BASE_URL}/settlements/pending-verification`, { headers, signal }),
      fetch(`${API_BASE_URL}/settlements/ready-for-investor-payout`, { headers, signal }),
    ]);
    const [receiptBody, payoutBody] = await Promise.all([receiptResponse.json().catch(() => ({})), payoutResponse.json().catch(() => ({}))]);
    if (!receiptResponse.ok) throw new Error(apiErrorMessage(receiptBody, 'Could not load settlements awaiting receipt review.'));
    if (!payoutResponse.ok) throw new Error(apiErrorMessage(payoutBody, 'Could not load settlements ready for investor payout.'));
    setPending(listOf(receiptBody)); setReady(listOf(payoutBody));
  }, [accessToken]);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true); setError('');
    load(controller.signal).catch((cause) => { if (cause.name !== 'AbortError') setError(cause.message || 'Could not load settlements.'); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [load, reload]);

  const verifyReceipt = async (row, received) => {
    const id = row.id || row.settlement_id;
    const note = (noteById[id] || '').trim();
    if (!received && note.length < 3) { setError('Add a short reason before rejecting a settlement receipt.'); return; }
    setBusy(id); setError('');
    try {
      const response = await fetch(`${API_BASE_URL}/settlements/${encodeURIComponent(id)}/confirm-receipt`, {
        method: 'PATCH', headers: { Authorization: `Bearer ${accessToken}`, Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify({ received, note: note || null, ...(received && payOnReceipt[id] ? { pay_investors_now: true } : {}) }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(apiErrorMessage(body, `Could not ${received ? 'confirm' : 'reject'} the settlement receipt.`));
      toast(received ? 'Receipt confirmed' : 'Receipt rejected', 'success'); setReload((value) => value + 1);
    } catch (cause) { setError(cause.message || 'Could not review the settlement receipt.'); }
    finally { setBusy(''); }
  };

  const paySettlement = async (row) => {
    const id = row.id || row.settlement_id;
    setBusy(id); setError('');
    try {
      const response = await fetch(`${API_BASE_URL}/settlements/${encodeURIComponent(id)}/pay-investors`, {
        method: 'POST', headers: { Authorization: `Bearer ${accessToken}`, Accept: 'application/json' },
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(apiErrorMessage(body, 'Could not pay investors for this settlement.'));
      setPayoutResult(body.data || body);
      toast('Investor wallets updated', 'success'); setReload((value) => value + 1);
    } catch (cause) { setError(cause.message || 'Could not pay investors.'); }
    finally { setBusy(''); }
  };

  const payPackage = async (packageId) => {
    if (!packageId) { setError('This settlement does not include a package ID.'); return; }
    const key = `package:${packageId}`; setBusy(key); setError('');
    try {
      const response = await fetch(`${API_BASE_URL}/settlements/packages/${encodeURIComponent(packageId)}/pay-investors`, {
        method: 'POST', headers: { Authorization: `Bearer ${accessToken}`, Accept: 'application/json' },
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(apiErrorMessage(body, 'Could not pay verified settlements for this package.'));
      setPayoutResult(body.data || body);
      toast('Verified package settlements paid to investor wallets', 'success'); setReload((value) => value + 1);
    } catch (cause) { setError(cause.message || 'Could not pay package settlements.'); }
    finally { setBusy(''); }
  };

  const shown = queue === 'receipt' ? pending : ready;
  const packages = [...new Map(ready.map((row) => [pkgId(row), row]).filter(([id]) => id)).values()];
  const payoutRows = payoutResult && (payoutResult.investors || payoutResult.payouts || payoutResult.results || payoutResult.items || payoutResult.data || []);
  const payoutInvestors = Array.isArray(payoutRows) ? payoutRows : [];
  return <div className="page">
    <PageHeader title="Settlement" subtitle="Verify cooperative repayments, then credit verified settlement amounts to investor wallets." />
    {error && <Banner tone="warn" title="Settlement action needs attention">{error}</Banner>}
    {payoutResult && <section className="card stack-sm"><div className="row-wrap" style={{ justifyContent: 'space-between' }}><h2 className="card__title">Investor payout completed</h2><Button size="sm" variant="outline" onClick={() => setPayoutResult(null)}>Dismiss</Button></div><p className="muted">The amounts below came from the settlement payout response.</p>{payoutInvestors.length ? payoutInvestors.map((investor, index) => <div className="row-wrap" key={investor.investor_id || investor.id || index}><strong>{investor.investor_name || investor.name || investor.email || 'Investor'}</strong><span>Principal {formatNaira(investor.principal_amount)}</span><span>Interest {formatNaira(investor.interest_amount)}</span><span>Credited {formatNaira(investor.total_credited ?? investor.amount)}</span><span>New balance {formatNaira(investor.new_available_balance ?? investor.available_balance)}</span></div>) : <p className="muted">{payoutResult.message || 'Payout processed successfully.'}</p>}</section>}
    <div className="row-wrap" role="tablist" aria-label="Settlement queues">
      <Button variant={queue === 'receipt' ? 'primary' : 'outline'} onClick={() => setQueue('receipt')}><RotateCcw size={16} /> Receipt review ({pending.length})</Button>
      <Button variant={queue === 'payout' ? 'primary' : 'outline'} onClick={() => setQueue('payout')}><CircleDollarSign size={16} /> Investor payouts ({ready.length})</Button>
    </div>
    {queue === 'payout' && packages.length > 0 && <section className="card stack-sm"><h2 className="card__title">Pay verified settlements by package</h2><p className="muted">This credits all verified settlements for that package using the server’s per-investor amounts.</p><div className="row-wrap">{packages.map((row) => <Button key={pkgId(row)} variant="outline" disabled={Boolean(busy)} loading={busy === `package:${pkgId(row)}`} onClick={() => payPackage(pkgId(row))}>Pay {pkgName(row)}</Button>)}</div></section>}
    <section className="card stack">
      <h2 className="card__title">{queue === 'receipt' ? 'Receipts awaiting verification' : 'Verified settlements ready for investor payout'}</h2>
      {loading ? <p className="muted">Loading settlements…</p> : shown.length === 0 ? <EmptyState title={queue === 'receipt' ? 'No receipts to review' : 'No investor payouts ready'}>{queue === 'receipt' ? 'Returned settlements will appear here for admin review.' : 'Verified settlements appear here when ready to credit investor wallets.'}</EmptyState> : shown.map((row) => {
        const id = row.id || row.settlement_id;
        const investors = row.investors || row.investor_payouts || [];
        return <article className="card stack-sm" key={id}>
          <div className="row-wrap" style={{ justifyContent: 'space-between' }}><div><h3 className="card__title">{pkgName(row)}</h3><p className="muted">{row.cooperative_name || row.cooperative?.cooperative_name || 'Cooperative'} · {row.reference || row.transaction_reference || id}</p></div><StatusPill>{label(row.status || (queue === 'payout' ? 'READY_FOR_PAYOUT' : 'REVIEWING'))}</StatusPill></div>
          <div className="row-wrap"><span><strong>Amount:</strong> {formatNaira(amount(row))}</span>{row.returned_at && <span><strong>Returned:</strong> {formatDate(row.returned_at)}</span>}{row.note && <span><strong>Note:</strong> {row.note}</span>}</div>
          {investors.length > 0 && <div className="stack-sm"><strong>Investor allocation</strong>{investors.map((investor, index) => <div className="row-wrap" key={investor.investor_id || investor.id || index}><span>{investor.investor_name || investor.name || investor.email || 'Investor'}</span><span>Principal {formatNaira(investor.principal_amount)}</span><span>Interest {formatNaira(investor.interest_amount)}</span><strong>{formatNaira(investor.total_credited ?? investor.amount)}</strong></div>)}</div>}
          {queue === 'receipt' ? <><TextAreaField label="Review note" value={noteById[id] || ''} onChange={(event) => setNoteById((current) => ({ ...current, [id]: event.target.value }))} rows={2} placeholder="Add a reason if rejecting, or an optional confirmation note" /><label className="row-wrap"><input type="checkbox" checked={Boolean(payOnReceipt[id])} onChange={(event) => setPayOnReceipt((current) => ({ ...current, [id]: event.target.checked }))} /> Credit investors immediately after confirming receipt</label><div className="row-wrap"><Button variant="outline" disabled={Boolean(busy)} loading={busy === id} onClick={() => verifyReceipt(row, false)}>Reject receipt</Button><Button disabled={Boolean(busy)} loading={busy === id} onClick={() => verifyReceipt(row, true)}><Check size={16} /> Confirm receipt</Button></div></> : <Button disabled={Boolean(busy)} loading={busy === id} onClick={() => paySettlement(row)}><CircleDollarSign size={16} /> Pay investors</Button>}
        </article>;
      })}
    </section>
  </div>;
}
