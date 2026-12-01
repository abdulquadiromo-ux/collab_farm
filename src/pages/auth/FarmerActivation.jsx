import { Link } from 'react-router-dom';
import { Banner, Button } from '../../components/ui/index.js';
import AuthHeading from '../../components/auth/AuthHeading.jsx';

export default function FarmerActivation() {
  return (
    <div className="auth-pane">
      <AuthHeading title="Activate your account" subtitle="Farmer account activation will be available when cooperative invitations are connected." />
      <Banner tone="info">No invite codes are currently available. Ask your cooperative to contact the platform administrator for help.</Banner>
      <div className="row-wrap center" style={{ marginTop: 20 }}>
        <Link to="/login"><Button variant="outline-green">Go to sign in</Button></Link>
      </div>
    </div>
  );
}
