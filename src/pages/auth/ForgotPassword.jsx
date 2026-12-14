import { useState } from 'react';
import { Link } from 'react-router-dom';
import { MailCheck } from 'lucide-react';
import { Banner, Button, LinkButton, TextField } from '../../components/ui/index.js';
import AuthHeading from '../../components/auth/AuthHeading.jsx';
import { isEmail } from '../../components/auth/authUtils.js';
import { API_BASE_URL, apiErrorMessage } from '../../utils/api.js';
import '../../styles/pages/auth.css';

export default function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [requestError, setRequestError] = useState('');
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);

  const onSubmit = async (ev) => {
    ev.preventDefault();
    const trimmed = email.trim();
    if (!trimmed) { setError('Enter the email address you registered with.'); return; }
    if (!isEmail(trimmed)) { setError('Enter a valid email address, for example name@example.com.'); return; }
    setLoading(true);
    setError('');
    setRequestError('');
    try {
      const response = await fetch(`${API_BASE_URL}/auth/forgot-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ email: trimmed }),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok) {
        setRequestError(apiErrorMessage(payload, `Could not request a password reset (${response.status}). Please try again.`));
        return;
      }
      setSent(true);
    } catch {
      setRequestError('Could not connect to the password reset service. Check your connection and try again.');
    } finally {
      setLoading(false);
    }
  };

  if (sent) {
    return (
      <div className="auth-pane">
        <div className="auth-success" role="status">
          <span className="auth-success__icon"><MailCheck size={34} /></span>
          <AuthHeading
            title="Check your email"
            subtitle={`If an account exists for ${email.trim()}, we sent password reset instructions. Follow the link in your email or enter your reset token on the next screen.`}
          />
        </div>
        <div className="auth-form">
          <LinkButton to="/reset-password" size="lg" block>Enter reset token</LinkButton>
          <Button variant="outline" size="lg" block onClick={() => { setSent(false); setRequestError(''); }}>Use a different email</Button>
        </div>
        <p className="center small"><Link to="/login">Back to sign in</Link></p>
      </div>
    );
  }

  return (
    <div className="auth-pane">
      <AuthHeading title="Forgot password?" subtitle="Enter the email address linked to your Cooperative, Investor or Admin account and we will send password reset instructions." />
      <form className="auth-form" onSubmit={onSubmit} noValidate aria-label="Request a password reset">
        {requestError && <Banner tone="danger" title="Unable to send reset request">{requestError}</Banner>}
        <TextField
          label="Email address" required type="email" name="email" autoComplete="email" placeholder="youremail@email.com"
          value={email} error={error} onChange={(e) => { setEmail(e.target.value); setError(''); setRequestError(''); }}
        />
        <Button type="submit" size="lg" block loading={loading}>{loading ? 'Sending' : 'Send reset instructions'}</Button>
      </form>
      <p className="center small">Already have a reset token? <Link to="/reset-password" className="strong">Reset password</Link></p>
      <p className="center small">Remembered it? <Link to="/login" className="strong">Back to sign in</Link></p>
    </div>
  );
}
