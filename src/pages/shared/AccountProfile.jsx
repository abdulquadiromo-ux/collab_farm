import '../../styles/pages/shr.css';
import { useApp, useSimulatedLoad } from '../../context/AppContext.jsx';
import { PageHeader, PageSkeleton } from '../../components/ui/index.js';
import { ContactDetails, ProfileCard, SecurityTips, SessionsCard } from '../../components/shr/AccountPanels.jsx';

export default function AccountProfile() {
  const { role } = useApp();
  const loading = useSimulatedLoad(350);
  if (loading) return <PageSkeleton />;
  return (
    <div className="page shr-page shr-account">
      <PageHeader title="Account Profile" subtitle={role === 'admin' ? 'Your account details.' : 'Your details, your administrator function and where you are signed in.'} />
      <div className={`shr-account__grid${role === 'admin' ? ' shr-account__grid--single' : ''}`}>
        <div className="stack-lg">
          <ProfileCard />
          {role !== 'admin' && <ContactDetails />}
        </div>
        {role !== 'admin' && <div className="stack-lg"><SessionsCard /><SecurityTips /></div>}
      </div>
    </div>
  );
}
