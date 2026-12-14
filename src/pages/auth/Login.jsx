import { useRef, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useApp } from '../../context/AppContext.jsx';
import { Banner, Button, PasswordField, TextField } from '../../components/ui/index.js';
import AuthHeading from '../../components/auth/AuthHeading.jsx';
import { focusFirstInvalid } from '../../components/auth/authUtils.js';
import { API_BASE_URL, accountFromAuthResponse, apiErrorMessage } from '../../utils/api.js';
import '../../styles/pages/auth.css';

export default function Login() {
  const { data, user, authenticate, toast } = useApp();
  const navigate = useNavigate();
  const formRef = useRef(null);
  const [form, setForm] = useState({ username: '', password: '' });
  const [errors, setErrors] = useState({});
  const [requestError, setRequestError] = useState('');
  const [loading, setLoading] = useState(false);

  if (user) return <Navigate to={ROLE_DASHBOARD[user.role] || '/'} replace />;

  const set = (name, value) => {
    setForm((f) => ({ ...f, [name]: value }));
    setErrors((e) => (e[name] ? { ...e, [name]: undefined } : e));
    setRequestError('');
  };

  const validate = () => {
    const e = {};
    if (!form.username.trim()) e.username = 'Enter your email address.';
    if (!form.password) e.password = 'Enter your password.';
    return e;
  };

  const onSubmit = async (ev) => {
    ev.preventDefault();
    const validationErrors = validate();
    setErrors(validationErrors);
    setRequestError('');
    if (Object.keys(validationErrors).length) { focusFirstInvalid(formRef.current); return; }

    setLoading(true);
    try {
      const body = new URLSearchParams({
        grant_type: 'password',
        username: form.username.trim(),
        password: form.password,
        scope: '',
      });
      const response = await fetch(`${API_BASE_URL}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
        body,
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok) {
        const detail = typeof payload?.detail === 'string'
          ? payload.detail
          : Array.isArray(payload?.detail) ? payload.detail.map((item) => item.msg).join(' ') : '';
        const credentialsRejected = [400, 401, 403].includes(response.status);
        setRequestError(detail || (credentialsRejected ? 'Incorrect email or password. Check your details and try again.' : `Login failed (${response.status}). Please try again.`));
        return;
      }

      const token = payload?.access_token || payload?.data?.access_token || payload?.tokens?.access_token || payload?.data?.tokens?.access_token;
      if (!token) { setRequestError('The login response did not include an access token.'); return; }
      const refreshToken = payload?.refresh_token || payload?.data?.refresh_token || payload?.tokens?.refresh_token || payload?.data?.tokens?.refresh_token || null;
      const cachedAccount = data.users.find((item) => item.email?.trim().toLowerCase() === form.username.trim().toLowerCase());
      let account = accountFromAuthResponse(payload, token, form.username.trim(), cachedAccount || {});
      try {
        const profileResponse = await fetch(`${API_BASE_URL}/onboard/profile/me`, {
          headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
        });
        const profilePayload = await profileResponse.json().catch(() => null);
        if (profileResponse.ok && profilePayload) {
          const hydrated = accountFromAuthResponse(profilePayload, token, form.username.trim(), account || cachedAccount || {});
          if (hydrated) account = hydrated;
        } else if (!account) {
          throw new Error(apiErrorMessage(profilePayload, `Login succeeded, but your account profile could not be loaded (${profileResponse.status}).`));
        }
      } catch (profileErr) {
        if (!account) throw profileErr;
      }
      if (!account) {
        setRequestError('Login succeeded, but your profile did not include an account role. Please contact support.');
        return;
      }
      authenticate(account, token, refreshToken);
      toast(`Signed in as ${account.name}`, 'success');
      navigate(ROLE_DASHBOARD[account.role] || '/', { replace: true });
    } catch (error) {
      setRequestError(error.message || 'Could not connect to the login service. Check your connection and try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-pane">
      <AuthHeading title="Welcome Back" subtitle="Sign in to manage funding packages, wallet transactions, agreements, milestone approvals and analytics reports." />

      <form className="auth-form" onSubmit={onSubmit} noValidate ref={formRef} aria-label="Sign in">
        {requestError && <Banner tone="danger" title="Unable to sign in">{requestError}</Banner>}
        <TextField
          label="Email address" required type="text" inputMode="email" name="username" autoComplete="username" placeholder="youremail@email.com"
          value={form.username} error={errors.username} onChange={(e) => set('username', e.target.value)}
        />
        <PasswordField
          label="Password" required name="password" autoComplete="current-password" placeholder="Enter your password"
          value={form.password} error={errors.password} onChange={(e) => set('password', e.target.value)}
        />
        <div className="auth-form__aside"><Link to="/forgot-password">Forgot Password?</Link></div>
        <Button type="submit" size="lg" block loading={loading}>{loading ? 'Signing in' : 'Sign in'}</Button>
      </form>

      <p className="center small">Don&apos;t have an account? <Link to="/register" className="strong">Create Account</Link></p>
      <p className="center small muted">Are you a farmer? <Link to="/farmer-activation">See how cooperatives onboard farmers</Link></p>
    </div>
  );
}

const ROLE_DASHBOARD = { cooperative: '/coop', investor: '/investor', admin: '/admin', farmer: '/farmer' };
