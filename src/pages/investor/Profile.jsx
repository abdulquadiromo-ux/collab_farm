import { useEffect, useState } from 'react';
import { Avatar, Button, Card, CardHeader, EmptyState, PageHeader, PageSkeleton, StatusPill } from '../../components/ui/index.js';
import { useApp } from '../../context/AppContext.jsx';
import { API_BASE_URL, apiErrorMessage } from '../../utils/api.js';
import { formatDisplayText, formatEnum } from '../../utils/format.js';
import '../../styles/pages/inv.css';

const Row = ({ label, children }) => (
  <div className="info-row"><dt>{label}</dt><dd>{children ? formatDisplayText(children) : 'Not provided'}</dd></div>
);

export default function Profile() {
  const { accessToken } = useApp();
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const loadProfile = async () => {
      setLoading(true);
      setError('');
      if (!accessToken) {
        setError('Your session has expired. Sign in again to view your profile.');
        setLoading(false);
        return;
      }

      try {
        const response = await fetch(`${API_BASE_URL}/onboard/profile/me`, {
          headers: { Authorization: `Bearer ${accessToken}`, Accept: 'application/json' },
          signal: controller.signal,
        });
        const payload = await response.json().catch(() => null);
        if (!response.ok) throw new Error(apiErrorMessage(payload, `Could not load your profile (${response.status}).`));
        setProfile(payload?.data?.user || payload?.data || payload?.user || payload?.account || payload || null);
      } catch (cause) {
        if (cause.name !== 'AbortError') setError(cause.message || 'Could not load your profile.');
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    };

    loadProfile();
    return () => controller.abort();
  }, [accessToken, reloadKey]);

  if (loading) return <PageSkeleton />;
  if (error) return <div className="page"><EmptyState title="Profile unavailable" action={<Button onClick={() => setReloadKey((key) => key + 1)}>Try again</Button>}>{error}</EmptyState></div>;
  if (!profile) return <div className="page"><EmptyState title="Profile not found">The profile endpoint returned no account information.</EmptyState></div>;

  const identity = profile.profile || {};
  const fullName = [profile.first_name, profile.last_name].filter(Boolean).join(' ') || profile.email || 'Investor account';
  const verification = String(profile.verification_status || 'not_submitted').replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
  const approved = profile.verification_status?.toLowerCase() === 'approved';
  const isGroup = ['GROUP', 'COMPANY', 'CORPORATE'].includes(String(profile.investor_type || '').toUpperCase());

  return (
    <div className="page">
      <PageHeader title="Profile" subtitle="Your account details and verification information." />

      <Card>
        <div className="inv-profile-head">
          <div className="inv-profile-head__id">
            <Avatar name={fullName} size="lg" />
            <div style={{ minWidth: 0 }}>
              <h2 className="card__title" style={{ margin: 0 }}>{fullName}</h2>
              <div className="muted">{formatEnum(profile.investor_type, 'Investor')}</div>
            </div>
          </div>
          <StatusPill tone={approved ? 'green' : undefined}>{verification}</StatusPill>
        </div>
      </Card>

      <Card>
        <CardHeader title="Account Information" />
        <dl className="info-list">
          <Row label="First Name">{profile.first_name}</Row>
          <Row label="Last Name">{profile.last_name}</Row>
          <Row label="Email Address">{profile.email}</Row>
          <Row label="Phone Number">{profile.phone_number}</Row>
          <Row label="Investor Type">{formatEnum(profile.investor_type, 'Not provided')}</Row>
          <Row label="Role">{formatEnum(profile.role, 'Not provided')}</Row>
        </dl>
      </Card>

      <Card>
        <CardHeader title={isGroup ? 'Company Information' : 'Identity and Address'} />
        <dl className="info-list">
          {isGroup ? <>
            <Row label="Company Name">{identity.company_name || profile.company_name}</Row>
            <Row label="Company Address">{identity.company_address || identity.address || profile.company_address}</Row>
            <Row label="Company Registration Number">{identity.company_registration_number || profile.company_registration_number}</Row>
            <Row label="Year Established">{identity.year_established || profile.year_established}</Row>
            <Row label="Company Registration File">{identity.company_registration_file || profile.company_registration_file}</Row>
            <Row label="Proof of Address">{identity.proof_of_address_file || profile.proof_of_address_file}</Row>
          </> : <>
            <Row label="ID Number">{identity.id_number}</Row>
            <Row label="Nationality">{identity.nationality}</Row>
            <Row label="Address">{identity.address}</Row>
          </>}
        </dl>
      </Card>
    </div>
  );
}
