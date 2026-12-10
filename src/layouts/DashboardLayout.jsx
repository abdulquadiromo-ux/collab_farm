import { Suspense, useEffect, useState } from 'react';
import { NavLink, Outlet, Link, useLocation, useNavigate, Navigate } from 'react-router-dom';
import { Bell, ChevronDown, UserCircle, Menu, LogOut, Settings as SettingsIcon, Search } from 'lucide-react';
import { useApp } from '../context/AppContext.jsx';
import { NAV } from './navConfig.jsx';
import { ROLE_META } from '../data/people.js';
import { Logo } from '../components/common/Brand.jsx';
import { ChatWidget } from '../components/common/ChatWidget.jsx';
import { Dropdown } from '../components/ui/Dropdown.jsx';
import { PageSkeleton } from '../components/ui/Card.jsx';
import { relativeTime, cx } from '../utils/format.js';
import { API_BASE_URL, apiErrorMessage } from '../utils/api.js';
import { resolveNotificationTarget } from '../components/shr/notificationRouting.js';
import { useOnboardingSubmissionStatus } from '../components/auth/useOnboardingSubmissionStatus.js';

// Shown on every page of the cooperative and investor portals until onboarding details are submitted.
function OnboardingReminder({ role }) {
  const { accessToken, data, user } = useApp();
  const collection = role === 'cooperative' ? 'cooperatives' : 'investors';
  const org = data[collection]?.find((o) => o.id === user?.orgId);
  const notSubmitted = useOnboardingSubmissionStatus({ accessToken, role, statuses: [org?.status] });
  if (!notSubmitted) return null;
  return (
    <div className="onboard-reminder" role="alert">
      <div className="onboard-reminder__text">
        <strong>You have not yet submitted your details</strong>
        <span>Submit your {role === 'cooperative' ? 'cooperative' : 'investor'} onboarding details so your account can be verified. Some features stay locked until verification is complete.</span>
      </div>
      <Link className="btn btn--primary btn--sm" to={`/onboarding/${role}`}>Submit onboarding details</Link>
    </div>
  );
}

function Sidebar({ role, open, onClose, unreadCount = 0 }) {
  const nav = NAV[role];
  const location = useLocation();
  const link = (n, nested = false) => (
    <NavLink key={n.to} to={n.to} end={n.end} onClick={onClose} className={({ isActive }) => {
      const exactQueryMatch = n.to.includes('?')
        ? location.pathname + location.search === n.to
        : isActive;
      return cx('nav-item', nested && 'nav-item--nested', exactQueryMatch && 'nav-item--active');
    }}>
      {n.icon}<span>{n.label}</span>
      {n.label === 'Notifications' && unreadCount > 0 && <span className="nav-item__badge">{unreadCount > 99 ? '99+' : unreadCount}</span>}
    </NavLink>
  );
  return (
    <>
      {open && <div className="sidebar-scrim" onClick={onClose} aria-hidden="true" />}
      <aside className={cx('app-sidebar', open && 'app-sidebar--open')} aria-label="Main navigation">
        <nav className="app-sidebar__nav stack" style={{ gap: 18 }}>
          <div className="nav-group">{nav.main.map((item) => item.children ? (
            <section className="nav-section" key={item.label} aria-label={item.label}>
              <div className="dropdown__label" style={{ padding: '0 14px 4px' }}>{item.label}</div>
              <div className="nav-group">{item.children.map((child) => link(child, true))}</div>
            </section>
          ) : link(item))}</div>
          {nav.more?.length > 0 && (
            <div className="nav-group">
              <div className="dropdown__label" style={{ paddingLeft: 16 }}>More</div>
              {nav.more.map(link)}
            </div>
          )}
        </nav>
        <div className="nav-group nav-group--bottom">{nav.bottom.map(link)}</div>
      </aside>
    </>
  );
}

function NotificationBell({ role, base, onUnreadChange }) {
  const { accessToken } = useApp();
  const location = useLocation();
  const navigate = useNavigate();
  const [items, setItems] = useState([]);
  const [unread, setUnread] = useState(0);
  useEffect(() => {
    if (!accessToken) { setItems([]); setUnread(0); onUnreadChange(0); return undefined; }
    const controller = new AbortController();
    const load = async () => {
      const headers = { Authorization: `Bearer ${accessToken}`, Accept: 'application/json' };
      try {
        const [listResponse, countResponse] = await Promise.all([
          fetch(`${API_BASE_URL}/notifications?page=1&page_size=5`, { headers, signal: controller.signal }),
          fetch(`${API_BASE_URL}/notifications/unread-count`, { headers, signal: controller.signal }),
        ]);
        const [list, count] = await Promise.all([listResponse.json().catch(() => null), countResponse.json().catch(() => null)]);
        if (!listResponse.ok) throw new Error(apiErrorMessage(list, 'Could not load notifications.'));
        setItems((Array.isArray(list?.items) ? list.items : []).map((item) => ({ ...item, read: Boolean(item.is_read ?? item.read), type: String(item.notification_type || item.type || 'general').toLowerCase().replaceAll('_', '-'), createdAt: item.created_at || item.createdAt || '', link: item.link || '' })));
        const countValue = Number(count?.unread_count ?? count?.count ?? count?.total_unread ?? Object.values(count || {}).find((value) => Number.isFinite(Number(value))));
        const nextUnread = Number.isFinite(countValue) ? countValue : Number(list?.unread_count) || 0;
        setUnread(nextUnread);
        onUnreadChange(nextUnread);
      } catch { if (!controller.signal.aborted) { setItems([]); setUnread(0); onUnreadChange(0); } }
    };
    const refresh = () => load();
    window.addEventListener('notifications:changed', refresh);
    load(); return () => { controller.abort(); window.removeEventListener('notifications:changed', refresh); };
  }, [accessToken, location.pathname, onUnreadChange]);

  const handleSelect = (n, close) => {
    const target = resolveNotificationTarget(n, role);
    close();
    if (!n.read && n.id && accessToken) {
      setItems((current) => current.map((entry) => (entry.id === n.id ? { ...entry, read: true } : entry)));
      setUnread((current) => {
        const next = Math.max(0, current - 1);
        onUnreadChange(next);
        return next;
      });
      fetch(`${API_BASE_URL}/notifications/${encodeURIComponent(n.id)}/read`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${accessToken}`, Accept: 'application/json' },
      })
        .then(() => window.dispatchEvent(new Event('notifications:changed')))
        .catch(() => {});
    }
    if (target) navigate(target);
  };

  return (
    <Dropdown
      trigger={({ toggle }) => (
        <button type="button" className="icon-btn" onClick={toggle} aria-label={`Notifications${unread ? `, ${unread} unread` : ''}`} aria-haspopup="menu">
          <Bell size={22} />
          {unread > 0 && <span className="icon-btn__dot" />}
        </button>
      )}
      panelClassName="notif-panel"
    >
      {({ close }) => (
        <div style={{ width: 340, maxWidth: '86vw' }}>
          <div className="row between" style={{ padding: '6px 12px' }}>
            <strong>Notifications</strong>
            <Link to={`${base}/notifications`} onClick={close} className="small">View all</Link>
          </div>
          {items.slice(0, 5).map((n) => (
            <button
              key={n.id}
              type="button"
              className={cx('notif-item', !n.read && 'notif-item--unread')}
              onClick={() => handleSelect(n, close)}
            >
              <span className="dot" style={{ background: n.read ? 'var(--grey-400)' : 'var(--green-500)', marginTop: 8 }} />
              <span style={{ minWidth: 0, flex: 1 }}>
                <span className="notif-item__title small" style={{ display: 'block' }}>{n.title}</span>
                <span className="caption muted" style={{ display: 'block' }}>{n.message}</span>
                <span className="caption muted">{relativeTime(n.createdAt)}</span>
              </span>
            </button>
          ))}
          {items.length === 0 && <p className="small muted" style={{ padding: 12 }}>You are all caught up.</p>}
        </div>
      )}
    </Dropdown>
  );
}

function AccountMenu({ base }) {
  const { user, signOut } = useApp();
  const navigate = useNavigate();
  return (
    <Dropdown
      trigger={({ toggle }) => (
        <button type="button" className="account-btn" onClick={toggle} aria-haspopup="menu">
          <span className="account-btn__avatar"><UserCircle size={26} strokeWidth={1.5} /></span>
          <span>Account</span>
          <ChevronDown size={18} color="var(--grey-700)" />
        </button>
      )}
    >
      {({ close }) => (
        <>
          <div style={{ padding: '8px 12px' }}>
            <div className="strong small">{user.name}</div>
            <div className="caption muted">{user.title}</div>
          </div>
          <Link className="dropdown__item" to={`${base}/profile`} onClick={close}><UserCircle size={16} />Profile</Link>
          <Link className="dropdown__item" to={`${base}/settings`} onClick={close}><SettingsIcon size={16} />Settings</Link>
          <button className="dropdown__item dropdown__item--danger" onClick={() => { signOut(); close(); navigate('/login'); }}><LogOut size={16} />Sign out</button>
        </>
      )}
    </Dropdown>
  );
}

// Shown if a signed in user opens another role's area. Real enforcement would live on the server (PRD 6.1).
function Forbidden({ userRole }) {
  const base = ROLE_META[userRole].base;
  return (
    <div className="page" style={{ alignItems: 'center', paddingTop: 80 }}>
      <h1>You do not have access to this area</h1>
      <p className="muted">Your account is signed in as {ROLE_META[userRole].label}. This section belongs to another role.</p>
      <Link className="btn btn--primary" to={base}>Go to my dashboard</Link>
    </div>
  );
}

// Shown if an administrator suspends the account that is currently signed in.
function SuspendedNotice({ user }) {
  const { signOut } = useApp();
  const navigate = useNavigate();
  return (
    <div className="page" style={{ alignItems: 'center', paddingTop: 80 }}>
      <h1>This account is suspended</h1>
      <p className="muted">{user.suspendedReason ? `Reason recorded: ${user.suspendedReason}. ` : ''}An administrator can reactivate it under User Management.</p>
      <button className="btn btn--primary" onClick={() => { signOut(); navigate('/login'); }}>Sign out</button>
    </div>
  );
}

export default function DashboardLayout({ role }) {
  const { user, data } = useApp();
  const location = useLocation();
  const navigate = useNavigate();
  const [menu, setMenu] = useState(false);
  const [q, setQ] = useState('');
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const base = ROLE_META[role].base;
  useEffect(() => { setMenu(false); window.scrollTo?.(0, 0); }, [location.pathname]);

  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  if (user.status === 'Suspended') return <SuspendedNotice user={user} />;
  if (user.role !== role) return <Forbidden userRole={user.role} />;

  const coop = role === 'cooperative' ? data.cooperatives.find((c) => c.id === user.orgId) : null;
  const title = coop ? coop.name : ROLE_META[role].title;
  const showSearch = role === 'cooperative' && location.pathname === base;

  return (
    <div className={cx('app-shell', role === 'investor' && 'app-shell--investor')}>
      <div className="app-logo-cell"><Logo to={base} /></div>
      <header className="app-topbar">
        <button type="button" className="icon-btn menu-toggle" onClick={() => setMenu(true)} aria-label="Open menu"><Menu size={22} /></button>
        <div className="app-topbar__title">{title}</div>
        {showSearch && (
          <form className="app-topbar__search" onSubmit={(e) => { e.preventDefault(); navigate(`${base}/farmers?q=${encodeURIComponent(q)}`); }} role="search">
            <div className="search" style={{ maxWidth: 'none' }}>
              <input className="input" style={{ borderRadius: 12, height: 52 }} placeholder="Search Farmers" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search farmers" />
              <Search size={20} />
            </div>
          </form>
        )}
        <div className="app-topbar__right">
          <NotificationBell role={role} base={base} onUnreadChange={setUnreadNotifications} />
          <AccountMenu base={base} />
        </div>
      </header>
      <Sidebar role={role} open={menu} onClose={() => setMenu(false)} unreadCount={unreadNotifications} />
      <main className="app-main" id="main">
        {(role === 'cooperative' || role === 'investor') && <OnboardingReminder role={role} />}
        <Suspense fallback={<PageSkeleton />}>
          <Outlet />
        </Suspense>
      </main>
      <ChatWidget />
    </div>
  );
}
