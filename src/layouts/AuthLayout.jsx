import { Suspense } from 'react';
import { Outlet, Link, useLocation } from 'react-router-dom';
import { Logo } from '../components/common/Brand.jsx';
import { PhotoFill } from '../components/common/Photo.jsx';
import { PageSkeleton } from '../components/ui/Card.jsx';

const SIGNUP_PREFIXES = ['/register', '/verify-otp', '/farmer-activation'];

const AUTH_MEDIA = {
  signin: {
    name: 'auth-signin.jpg',
    position: '56% center',
    caption: 'Sign in to track verified cooperatives, farmer directories, Paystack wallet transactions, pre-investment agreements, milestone installments and live analytics.',
    creditHref: 'https://commons.wikimedia.org/wiki/File:Farmer_in_their_farm.jpg',
    creditLabel: 'Photo: Fulani215 / Wikimedia Commons (CC BY-SA 4.0)',
  },
  signup: {
    name: 'auth-signup.jpg',
    position: 'center 32%',
    caption: 'Join verified cooperatives and individual or group investors building transparent, milestone-gated agricultural funding across every farming cycle.',
    creditHref: 'https://commons.wikimedia.org/wiki/File:A_farmer_in_his_farm.jpg',
    creditLabel: 'Photo: Gwanki / Wikimedia Commons (CC0)',
  },
};

// Split layout from the Figma authentication frames: rounded image panel on the left, form on the right.
export default function AuthLayout() {
  const { pathname } = useLocation();
  const isSignUpFlow = SIGNUP_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
  const media = isSignUpFlow ? AUTH_MEDIA.signup : AUTH_MEDIA.signin;

  return (
    <div className="auth">
      <aside className="auth__panel" aria-label="CollabFarm">
        <PhotoFill key={media.name} name={media.name} theme="farmers" position={media.position} loading="eager" />
        <p style={{ fontSize: 18, lineHeight: 1.5, maxWidth: 700 }}>
          {media.caption}
        </p>
        <a
          className="auth__photo-credit"
          href={media.creditHref}
          target="_blank"
          rel="noreferrer"
        >
          {media.creditLabel}
        </a>
        <div className="auth__logo-bar"><Logo to="/" /></div>
      </aside>
      <main className="auth__form" id="main">
        <Suspense fallback={<PageSkeleton />}><Outlet /></Suspense>
        <p className="caption muted center"><Link to="/">Back to the public site</Link></p>
      </main>
    </div>
  );
}
