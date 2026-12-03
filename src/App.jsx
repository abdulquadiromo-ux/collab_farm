import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { ToastHost, useApp } from './context/AppContext.jsx';
import PublicLayout from './layouts/PublicLayout.jsx';
import AuthLayout from './layouts/AuthLayout.jsx';
import OnboardingLayout from './layouts/OnboardingLayout.jsx';
import DashboardLayout from './layouts/DashboardLayout.jsx';
import { page, RouteBoundary } from './routes/lazyPage.jsx';
import { publicRoutes, authRoutes, onboardingRoutes, coopRoutes, investorRoutes, adminRoutes, farmerRoutes } from './routes/manifest.js';

function Element({ file }) {
  const C = page(file);
  const { pathname } = useLocation();
  return <RouteBoundary key={pathname}><C /></RouteBoundary>;
}

const build = (list) => list.map((r) => {
  const routeProps = r.index ? { index: true } : { path: r.path };

  return (
    <Route
      key={`${r.index ? 'index' : r.path || 'route'}:${r.file}`}
      {...routeProps}
      element={<Element file={r.file} />}
    />
  );
});

function OnboardingGate({ children }) {
  const { user, data } = useApp();
  const { pathname } = useLocation();
  if (!user || !['cooperative', 'investor'].includes(user.role)) return children;

  const collection = user.role === 'cooperative' ? 'cooperatives' : 'investors';
  const org = data[collection].find((item) => item.id === user.orgId);
  const status = String(org?.status || user.status || 'Draft').trim().toLowerCase();
  const needsOnboarding = !org || ['draft', 'not submitted', 'not_submitted', 'additional information required', 'additional_information_required'].includes(status);
  const onboardingPath = `/onboarding/${user.role}`;
  const ownDashboardPath = user.role === 'cooperative' ? '/coop' : '/investor';
  const protectedPaths = ['/coop', '/investor', '/admin', '/farmer'];
  const isOtherProtectedPath = protectedPaths.some((path) =>
    (pathname === path || pathname.startsWith(`${path}/`))
      && pathname !== ownDashboardPath && !pathname.startsWith(`${ownDashboardPath}/`),
  );
  const isOtherOnboardingPath = pathname.startsWith('/onboarding/') && pathname !== onboardingPath;
  if (needsOnboarding && (isOtherProtectedPath || isOtherOnboardingPath)) return <Navigate to={onboardingPath} replace />;
  return children;
}

export default function App() {
  return (
    <>
      <a href="#main" className="skip-link">Skip to content</a>
      <OnboardingGate>
        <Routes>
          <Route element={<PublicLayout />}>{build(publicRoutes)}</Route>
          <Route element={<AuthLayout />}>{build(authRoutes)}</Route>
          <Route element={<OnboardingLayout />}>{build(onboardingRoutes)}</Route>
          <Route path="/coop" element={<DashboardLayout role="cooperative" />}>{build(coopRoutes)}</Route>
          <Route path="/investor" element={<DashboardLayout role="investor" />}>{build(investorRoutes)}</Route>
          <Route path="/admin" element={<DashboardLayout role="admin" />}>{build(adminRoutes)}</Route>
          <Route path="/farmer" element={<DashboardLayout role="farmer" />}>{build(farmerRoutes)}</Route>
          <Route path="/onboarding/status" element={<Navigate to="/login" replace />} />
          <Route element={<PublicLayout />}>
            <Route path="*" element={<Element file="shared/NotFound" />} />
          </Route>
        </Routes>
      </OnboardingGate>
      <ToastHost />
    </>
  );
}
