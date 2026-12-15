import { Link } from 'react-router-dom';
import { Building2, ShieldCheck, Sprout } from 'lucide-react';
import { Banner, LinkButton } from '../../components/ui/index.js';
import AuthHeading from '../../components/auth/AuthHeading.jsx';
import '../../styles/pages/auth.css';

const STEPS = [
  {
    icon: Building2,
    title: '1. Cooperative registration and KYC',
    body: 'Your agricultural cooperative creates a CollabFarm account, verifies its email, and submits its registration certificate, proof of address and payout bank account.',
  },
  {
    icon: Sprout,
    title: '2. Farmer profile and farm registration',
    body: 'Once verified, your cooperative adds your farmer profile (full name, phone number, NIN and ID document) alongside your farm location and size in hectares.',
  },
  {
    icon: ShieldCheck,
    title: '3. Administrator verification and package allocation',
    body: 'A platform administrator verifies your identity record so your cooperative can allocate you to approved funding packages and milestone installment disbursements.',
  },
];

export default function FarmerActivation() {
  return (
    <div className="auth-pane">
      <AuthHeading
        title="How Farmer Onboarding Works"
        subtitle="On CollabFarm, member farmers and their farms are registered and managed directly by their verified cooperative."
      />

      <Banner tone="green" title="No separate farmer password needed">
        Speak with your cooperative leadership to have your NIN, ID photo and farm details added to their Farmer Directory. Investors only ever see a privacy-safe summary of verified farmers.
      </Banner>

      <div className="stack-sm" role="list" aria-label="Farmer onboarding steps">
        {STEPS.map((step) => {
          const Icon = step.icon;
          return (
            <div key={step.title} role="listitem" className="card card--pad" style={{ display: 'flex', gap: 14, alignItems: 'flex-start' }}>
              <span className="auth-choice__icon" aria-hidden="true" style={{ flex: 'none' }}><Icon size={18} /></span>
              <div className="stack-xs">
                <strong style={{ fontSize: 15 }}>{step.title}</strong>
                <p className="small muted" style={{ margin: 0 }}>{step.body}</p>
              </div>
            </div>
          );
        })}
      </div>

      <div className="auth-form">
        <LinkButton to="/register/cooperative" size="lg" block>Register a Cooperative</LinkButton>
        <LinkButton to="/how-it-works?role=farmer" variant="outline" size="lg" block>View Farmer Lifecycle Guide</LinkButton>
      </div>

      <p className="center small">Already manage a cooperative or investor account? <Link to="/login" className="strong">Sign in</Link></p>
    </div>
  );
}
