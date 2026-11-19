import { useState } from 'react';
import { CheckCircle2, Landmark } from 'lucide-react';
import { Modal, ConfirmDialog, Button, MoneyField, TextField, SelectField } from '../ui/index.js';
import { formatNaira } from '../../utils/format.js';
import { BANKS } from './invData.js';
import { useInvestor } from './useInvestor.js';
import { authenticatedApiRequest } from '../../utils/api.js';

const MIN_FUND = 10000;
const MAX_FUND = 500000000;
const bankByCode = Object.fromEntries(BANKS.map((bank) => [bank.code, bank]));

function getFundingDetails(payload) {
  const result = payload?.data || payload?.result || payload || {};
  const reference = result.reference || result.payment_reference || payload?.reference || '';
  const checkoutUrl = result.authorization_url || result.authorizationUrl || result.checkout_url || result.url
    || payload?.authorization_url || payload?.checkout_url || '';
  return { reference, checkoutUrl };
}

function FundForm({ onClose, refreshWalletData }) {
  const { accessToken } = useInvestor();
  const [amount, setAmount] = useState('');
  const [errors, setErrors] = useState({});
  const [requestError, setRequestError] = useState('');
  const [payment, setPayment] = useState(null);
  const [loading, setLoading] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [verificationMessage, setVerificationMessage] = useState('');

  const submit = async (event) => {
    event.preventDefault();
    const next = {};
    if (!amount) next.amount = 'Enter the amount you want to add.';
    else if (amount < MIN_FUND) next.amount = `The minimum amount is ${formatNaira(MIN_FUND)}.`;
    else if (amount > MAX_FUND) next.amount = `The maximum amount is ${formatNaira(MAX_FUND)}.`;
    setErrors(next);
    setRequestError('');
    if (Object.keys(next).length) return;

    setLoading(true);
    try {
      const response = await authenticatedApiRequest('/wallet/fund/initialize', {
        accessToken,
        method: 'POST',
        body: { amount: Number(amount) },
      });
      const details = getFundingDetails(response);
      let checkoutUrl = '';
      if (details.checkoutUrl) {
        const parsed = new URL(details.checkoutUrl, window.location.origin);
        if (parsed.protocol !== 'https:') throw new Error('The payment service returned an invalid checkout link.');
        checkoutUrl = parsed.href;
      }
      setPayment({ ...details, checkoutUrl, missingDetails: !details.reference && !checkoutUrl });
      setVerificationMessage('');
      refreshWalletData();
    } catch (error) {
      setRequestError(error.message || 'Could not initialize wallet funding. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const verify = async () => {
    if (!payment?.reference) return;
    setVerifying(true);
    setRequestError('');
    setVerificationMessage('');
    try {
      const result = await authenticatedApiRequest(`/wallet/verify/${encodeURIComponent(payment.reference)}`, { accessToken });
      refreshWalletData();
      const status = String(result?.status || result?.data?.status || '').toLowerCase();
      setVerificationMessage(['success', 'completed', 'confirmed'].includes(status)
        ? 'The payment provider confirmed your funding. Your wallet has been refreshed.'
        : 'Verification completed. Your balance and transactions have been refreshed; funds appear when the provider confirms receipt.');
    } catch (error) {
      setRequestError(error.message || 'Could not verify this wallet payment. Please try again.');
    } finally {
      setVerifying(false);
    }
  };

  return (
    <form onSubmit={submit} className="stack" noValidate>
      <p className="small muted">
        Payments are processed by the payment partner. Only funds confirmed by the financial partner appear in your available balance.
      </p>


      {!payment ? (
        <>
          <MoneyField
            label="Amount" required value={amount}
            onChange={(value) => { setAmount(value); setErrors((state) => ({ ...state, amount: undefined })); }}
            error={errors.amount}
            hint={`Between ${formatNaira(MIN_FUND)} and ${formatNaira(MAX_FUND)}.`}
          />
          <div className="modal__foot">
            <Button variant="outline" onClick={onClose} disabled={loading}>Cancel</Button>
            <Button type="submit" loading={loading}>Continue to payment</Button>
          </div>
        </>
      ) : (
        <>

          {payment.checkoutUrl && (
            <a className="btn btn--primary" href={payment.checkoutUrl} target="_blank" rel="noreferrer">
              Open secure payment page
            </a>
          )}
          {payment.reference && (
            <Button onClick={verify} loading={verifying}>Verify payment</Button>
          )}
          <div className="modal__foot">
            <Button variant="outline" onClick={onClose}>Close</Button>
          </div>
        </>
      )}
    </form>
  );
}

export function FundWalletModal({ open, onClose, refreshWalletData }) {
  return (
    <Modal open={open} onClose={onClose} title="Fund wallet">
      {open && <FundForm onClose={onClose} refreshWalletData={refreshWalletData} />}
    </Modal>
  );
}

function WithdrawFlow({ onClose, refreshWalletData, availableBalance }) {
  const { investor, accessToken, toast } = useInvestor();
  const existingBank = BANKS.find((bank) => bank.value === investor?.payout?.bank);
  const [form, setForm] = useState({
    accountNumber: '',
    bankCode: existingBank?.code || '',
    amount: '',
  });
  const [errors, setErrors] = useState({});
  const [requestError, setRequestError] = useState('');
  const [resolvedAccount, setResolvedAccount] = useState(null);
  const [stage, setStage] = useState('form');
  const [resolving, setResolving] = useState(false);
  const [loading, setLoading] = useState(false);
  const set = (key, value) => {
    setForm((state) => ({ ...state, [key]: value }));
    setErrors((state) => ({ ...state, [key]: undefined }));
    setResolvedAccount(null);
    setRequestError('');
  };
  const numberValid = /^\d{10}$/.test(form.accountNumber);
  const selectedBank = bankByCode[form.bankCode];

  const resolveAccount = async () => {
    const next = {};
    if (!numberValid) next.accountNumber = 'Enter the 10 digit account number.';
    if (!form.bankCode) next.bankCode = 'Choose the bank.';
    setErrors(next);
    setRequestError('');
    if (Object.keys(next).length) return;

    setResolving(true);
    try {
      const result = await authenticatedApiRequest('/wallet/resolve-account', {
        accessToken,
        method: 'POST',
        body: { account_number: form.accountNumber, bank_code: form.bankCode },
      });
      if (result?.account_number !== form.accountNumber || result?.bank_code !== form.bankCode || !result?.account_name) {
        throw new Error('The bank returned account details that did not match your selection. Check the details and try again.');
      }
      setResolvedAccount(result);
    } catch (error) {
      setResolvedAccount(null);
      setRequestError(error.message || 'Could not verify this bank account.');
    } finally {
      setResolving(false);
    }
  };

  const review = (event) => {
    event.preventDefault();
    const next = {};
    if (!numberValid) next.accountNumber = 'Enter the 10 digit account number.';
    if (!form.bankCode) next.bankCode = 'Choose the bank.';
    if (!resolvedAccount || resolvedAccount.account_number !== form.accountNumber || resolvedAccount.bank_code !== form.bankCode) {
      next.accountNumber = 'Verify this account before continuing.';
    }
    if (!form.amount) next.amount = 'Enter the amount to withdraw.';
    else if (form.amount > availableBalance) next.amount = `You can withdraw up to ${formatNaira(availableBalance)} of available funds.`;
    setErrors(next);
    setRequestError('');
    if (Object.keys(next).length === 0) setStage('confirm');
  };

  const confirm = async () => {
    setLoading(true);
    setRequestError('');
    try {
      const result = await authenticatedApiRequest('/wallet/withdraw', {
        accessToken,
        method: 'POST',
        body: {
          amount: Number(form.amount),
          bank_code: form.bankCode,
          account_number: form.accountNumber,
        },
      });
      refreshWalletData();
      toast(result?.message || `Withdrawal request submitted${result?.reference ? ` (${result.reference})` : ''}.`, 'success');
      onClose();
    } catch (error) {
      setStage('form');
      setRequestError(error.message || 'Could not submit the withdrawal request. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <Modal open={stage === 'form'} onClose={onClose} title="How much would you like to withdraw?">
        <form onSubmit={review} className="stack" noValidate>
          <p className="small muted">Enter your bank account details and the amount in Naira. Only available funds can be withdrawn.</p>

          <div className="form-grid">
            <TextField
              label="Account number" required value={form.accountNumber} inputMode="numeric" maxLength={10}
              onChange={(event) => set('accountNumber', event.target.value.replace(/\D/g, '').slice(0, 10))}
              error={errors.accountNumber} autoComplete="off"
            />
            <SelectField
              label="Bank" required placeholder="Choose bank" options={BANKS.map(({ code, label }) => ({ value: code, label }))}
              value={form.bankCode} onChange={(event) => set('bankCode', event.target.value)} error={errors.bankCode}
            />
          </div>
          <Button type="button" variant="outline" onClick={resolveAccount} loading={resolving} disabled={!numberValid || !form.bankCode}>
            Verify bank account
          </Button>

          <MoneyField
            label="Amount" required value={form.amount}
            onChange={(value) => set('amount', value)} error={errors.amount}
            hint={`Available: ${formatNaira(availableBalance)}`} className="full"
          />
          <div className="modal__foot">
            <Button variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={!resolvedAccount}>Review withdrawal</Button>
          </div>
        </form>
      </Modal>
      <ConfirmDialog
        open={stage === 'confirm'}
        onClose={() => setStage('form')}
        onConfirm={confirm}
        loading={loading}
        tone="green"
        icon={Landmark}
        title="Confirm this withdrawal request"
        message="Check the verified bank account and amount. The payment partner will process the request."
        summary={[
          ['Recipient', `${resolvedAccount?.account_name || ''}, ${selectedBank?.label || ''}, account ending ${form.accountNumber.slice(-4)}`],
          ['Amount', formatNaira(form.amount)],
          ['Available balance', formatNaira(availableBalance)],
        ]}
        confirmLabel="Request withdrawal"
        cancelLabel="Back"
      />
    </>
  );
}

export function WithdrawModal({ open, onClose, refreshWalletData, availableBalance }) {
  return open ? <WithdrawFlow onClose={onClose} refreshWalletData={refreshWalletData} availableBalance={availableBalance} /> : null;
}
