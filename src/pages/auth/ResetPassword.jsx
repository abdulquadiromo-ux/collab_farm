import { useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CheckCircle2 } from 'lucide-react';
import { Banner, Button, LinkButton, PasswordField, TextField } from '../../components/ui/index.js';
import AuthHeading from '../../components/auth/AuthHeading.jsx';
import { PasswordRules, PasswordStrength } from '../../components/auth/PasswordHelp.jsx';
import { focusFirstInvalid, passwordChecks } from '../../components/auth/authUtils.js';
import { API_BASE_URL, apiErrorMessage } from '../../utils/api.js';
import '../../styles/pages/auth.css';

export default function ResetPassword() {
  const [params] = useSearchParams();
  const urlToken = params.get('token') || '';
  const formRef = useRef(null);
  const [form, setForm] = useState({ token: urlToken, password: '', confirm: '' });
  const [showTokenField, setShowTokenField] = useState(!urlToken);
  const [errors, setErrors] = useState({});
  const [requestError, setRequestError] = useState('');
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);

  const set = (name, value) => {
    setForm((f) => ({ ...f, [name]: value }));
    setErrors((e) => (e[name] ? { ...e, [name]: undefined } : e));
    setRequestError('');
  };

  const onSubmit = async (ev) => {
    ev.preventDefault();
    const e = {};
    if (!form.token.trim()) {
      e.token = 'Enter the reset token sent to your email.';
      setShowTokenField(true);
    }
    const missing = passwordChecks(form.password).filter((c) => c.required && !c.ok);
    if (!form.password) e.password = 'Choose a new password.';
    else if (missing.length) e.password = `Your new password still needs: ${missing.map((m) => m.label.toLowerCase()).join(', ')}.`;
    if (!form.confirm) e.confirm = 'Type the new password again.';
    else if (form.confirm !== form.password) e.confirm = 'The two passwords do not match. Type the same password in both boxes.';
    setErrors(e);
    setRequestError('');
    if (Object.keys(e).length) { focusFirstInvalid(formRef.current); return; }

    setLoading(true);
    try {
      const response = await fetch(`${API_BASE_URL}/auth/reset-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          token: form.token.trim(),
          new_password: form.password,
          confirm_password: form.confirm,
        }),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok) {
        setShowTokenField(true);
        setRequestError(apiErrorMessage(payload, `Password reset failed (${response.status}). The reset token may be invalid or expired.`));
        return;
      }
      setDone(true);
    } catch {
      setRequestError('Could not connect to the password reset service. Check your connection and try again.');
    } finally {
      setLoading(false);
    }
  };

  if (done) {
    return (
      <div className="auth-pane">
        <div className="auth-success" role="status">
          <span className="auth-success__icon"><CheckCircle2 size={34} /></span>
          <AuthHeading title="Password updated" subtitle="Your new password has been saved. You can now sign in to your account." />
        </div>
        <LinkButton to="/login" size="lg" block>Go to sign in</LinkButton>
      </div>
    );
  }

  return (
    <div className="auth-pane">
      <AuthHeading title="Reset Your Password" subtitle="Enter your reset token and choose a strong new password to secure your account." />
      <form className="auth-form" onSubmit={onSubmit} noValidate ref={formRef} aria-label="Reset password">
        {requestError && (
          <Banner tone="danger" title="Unable to reset password">
            {requestError}{' '}
            <Link to="/forgot-password" className="strong">Request a new reset token</Link>.
          </Banner>
        )}
        {showTokenField && (
          <TextField
            label="Reset Token" required name="token" autoComplete="one-time-code" placeholder="Paste the reset token from your email"
            value={form.token} error={errors.token} onChange={(e) => set('token', e.target.value)}
          />
        )}
        <div className="stack-sm">
          <PasswordField label="New Password" required name="password" autoComplete="new-password" placeholder="Create a new password" value={form.password} error={errors.password} onChange={(e) => set('password', e.target.value)} />
          <PasswordStrength value={form.password} />
          <PasswordRules value={form.password} />
        </div>
        <PasswordField label="Confirm Password" required name="confirm" autoComplete="new-password" placeholder="Type the new password again" value={form.confirm} error={errors.confirm} onChange={(e) => set('confirm', e.target.value)} />
        <Button type="submit" size="lg" block loading={loading}>{loading ? 'Updating password' : 'Update Password'}</Button>
      </form>
      <p className="center small">Need a fresh link? <Link to="/forgot-password" className="strong">Request reset instructions</Link></p>
      <p className="center small"><Link to="/login">Back to sign in</Link></p>
    </div>
  );
}
