import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';
import { ROLE_META } from '../data/people.js';
import { API_BASE_URL, authenticatedApiRequest, formatUserError, verificationStatusFrom } from '../utils/api.js';

/**
 * Client-side application store. FRONTEND ONLY.
 *
 * Empty client state while API integrations are being connected.
 */

const AppContext = createContext(null);
const STORAGE_KEY = 'collabfarm-app-state-v2';
const SESSION_KEY = 'collabfarm-app-session-v2';
const TOKEN_KEY = 'collabfarm-access-token';
const REFRESH_TOKEN_KEY = 'collabfarm-refresh-token';

function tokenExpiresAt(token) {
  try {
    const encoded = token.split('.')[1]?.replace(/-/g, '+').replace(/_/g, '/');
    if (!encoded) return null;
    const claims = JSON.parse(atob(encoded));
    return Number.isFinite(Number(claims.exp)) ? Number(claims.exp) * 1000 : null;
  } catch { return null; }
}

function tokensFromResponse(payload) {
  const candidates = [payload, payload?.data, payload?.tokens, payload?.data?.tokens, payload?.data?.data];
  const accessToken = candidates.map((item) => item?.access_token || item?.accessToken || item?.token).find(Boolean);
  const refreshToken = candidates.map((item) => item?.refresh_token || item?.refreshToken).find(Boolean);
  return { accessToken, refreshToken };
}

const emptyData = () => ({
  users: [], cooperatives: [], investors: [], farmers: [], farms: [], suppliers: [], packages: [],
  tranches: [], investments: [], transactions: [], wallets: {}, disbursements: [], milestones: [],
  inputRecords: [], expenses: [], harvests: [], sales: [], distributions: [], obligations: [],
  contracts: [], complaints: [], notifications: [], audit: [], reconciliation: [], riskCases: [],
  applications: [], userVerification: [], platformSettings: {}, userSettings: {},
});

function safeGet(key) {
  try { return JSON.parse(window.localStorage.getItem(key)); } catch { return null; }
}
function safeSet(key, value) {
  try { window.localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage unavailable, keep working in memory */ }
}
function safeRemove(key) {
  try { window.localStorage.removeItem(key); } catch { /* ignore */ }
}

let counter = 1000;
export const newId = (prefix) => `${prefix}-${(counter += 1).toString(36)}${Math.random().toString(36).slice(2, 5)}`;
const NOW = () => new Date().toISOString();

export function AppProvider({ children }) {
  // Drop the previous prototype's fabricated records and demo session on upgrade.
  useEffect(() => { safeRemove('collabfarm-demo-state-v1'); safeRemove('collabfarm-demo-session-v1'); }, []);
  const [data, setData] = useState(() => {
    const saved = safeGet(STORAGE_KEY);
    const fixtureId = (id) => /^(?:u-(?:coop|inv|admin\d*|farmer)|coop-\d+|inv-\d+|pkg-\d+|dis-\d+|f-\d{3}|farm-\d+|sup-\d+|inv-r\d+|tx-\d+|ms-\d+|in-\d+|ex-\d+|hv-\d+|sl-\d+|ds-\d+|ob-\d+|ag-[abc]-\d+|app-\d+|au-\d+|cmp-\d+|n-\d+|rc-\d+|rk-\d+|uv-\d+)$/i.test(String(id || ''));
    const persistedCollections = ['users', 'cooperatives', 'investors', 'farmers', 'farms', 'suppliers', 'packages', 'tranches', 'investments', 'transactions', 'disbursements', 'milestones', 'inputRecords', 'expenses', 'harvests', 'sales', 'distributions', 'obligations', 'contracts', 'complaints', 'notifications', 'audit', 'reconciliation', 'riskCases', 'applications', 'userVerification'];
    const containsFixtures = saved && persistedCollections.some((key) =>
      Array.isArray(saved[key]) && saved[key].some((record) => fixtureId(record?.id)),
    );
    if (containsFixtures) {
      safeRemove(STORAGE_KEY);
      return emptyData();
    }
    return saved && saved.packages ? { ...emptyData(), ...saved } : emptyData();
  });
  const [sessionUserId, setSessionUserId] = useState(() => safeGet(SESSION_KEY));
  const [accessToken, setAccessToken] = useState(() => { try { return window.localStorage.getItem(TOKEN_KEY); } catch { return null; } });
  const [refreshToken, setRefreshToken] = useState(() => { try { return window.localStorage.getItem(REFRESH_TOKEN_KEY); } catch { return null; } });
  const [pendingRegistration, setPendingRegistration] = useState(null);
  const [toasts, setToasts] = useState([]);
  const dataRef = useRef(data);
  dataRef.current = data;

  useEffect(() => { safeSet(STORAGE_KEY, data); }, [data]);
  useEffect(() => { if (sessionUserId) safeSet(SESSION_KEY, sessionUserId); else safeRemove(SESSION_KEY); }, [sessionUserId]);
  useEffect(() => { try { if (accessToken) window.localStorage.setItem(TOKEN_KEY, accessToken); else window.localStorage.removeItem(TOKEN_KEY); } catch { /* storage unavailable */ } }, [accessToken]);
  useEffect(() => { try { if (refreshToken) window.localStorage.setItem(REFRESH_TOKEN_KEY, refreshToken); else window.localStorage.removeItem(REFRESH_TOKEN_KEY); } catch { /* storage unavailable */ } }, [refreshToken]);

  const user = useMemo(() => data.users.find((u) => u.id === sessionUserId) || null, [data.users, sessionUserId]);

  // The profile endpoint is the source of truth for cooperative and investor verification.
  // Keep the local organisation and user records in sync so onboarding wizards and feature gates match the server.
  useEffect(() => {
    if (!accessToken || !['cooperative', 'investor'].includes(user?.role) || !user.orgId) return undefined;
    const controller = new AbortController();
    authenticatedApiRequest('/onboard/profile/me', { accessToken, signal: controller.signal })
      .then((payload) => {
        const root = payload?.data?.user || payload?.data || payload?.user || payload?.account || payload || {};
        const nestedProfile = root?.profile && typeof root.profile === 'object' ? root.profile : null;
        const hasProfile = Boolean(
          nestedProfile && (nestedProfile.id || nestedProfile.cooperative_name || nestedProfile.id_number || nestedProfile.company_name),
        );
        let status = verificationStatusFrom(root, nestedProfile, payload);
        if (!status && hasProfile) status = 'Submitted';
        if (status === 'Draft' && hasProfile) status = 'Submitted';
        if (!status) return;
        const verifiedAt = root.verified_at || root.approved_at || nestedProfile?.verified_at || null;
        const collection = user.role === 'cooperative' ? 'cooperatives' : 'investors';
        const orgName = nestedProfile?.cooperative_name || nestedProfile?.company_name || '';
        setData((current) => {
          const exists = current[collection].some((item) => item.id === user.orgId);
          const nextOrgs = exists
            ? current[collection].map((org) => (org.id === user.orgId
              ? {
                ...org,
                status,
                ...(orgName ? { name: orgName } : {}),
                ...(verifiedAt ? { verifiedAt } : {}),
              }
              : org))
            : [
              user.role === 'cooperative'
                ? { id: user.orgId, name: orgName, regNumber: nestedProfile?.registration_number || '', yearEstablished: nestedProfile?.year_established || null, email: user.email || '', phone: user.phone || '', address: nestedProfile?.address || '', state: nestedProfile?.state || '', lga: nestedProfile?.lga || '', status, verifiedAt, documents: [], bank: { name: nestedProfile?.bank_name || '', accountName: nestedProfile?.account_name || '', last4: '' }, onboarding: { step: 0 }, statusHistory: [] }
                : { id: user.orgId, name: orgName || user.name || '', email: user.email || '', phone: user.phone || '', status, verifiedAt, onboarding: { step: 0 }, statusHistory: [] },
              ...current[collection],
            ];
          return {
            ...current,
            [collection]: nextOrgs,
            users: current.users.map((account) => (account.id === user.id ? { ...account, status } : account)),
          };
        });
      })
      .catch((error) => { if (error.name !== 'AbortError') { /* Retain the current local profile if sync is unavailable. */ } });
    return () => controller.abort();
  }, [accessToken, user?.id, user?.orgId, user?.role]);

  const refreshSession = useCallback(async () => {
    if (!refreshToken) return false;
    try {
      const response = await fetch(`${API_BASE_URL}/auth/refresh`, {
        method: 'POST',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify({ refresh_token: refreshToken }),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok) return false;
      const tokens = tokensFromResponse(payload);
      if (!tokens.accessToken) return null;
      setAccessToken(tokens.accessToken);
      setRefreshToken(tokens.refreshToken || refreshToken);
      return true;
    } catch { return false; }
  }, [refreshToken]);

  // Refresh ahead of access-token expiry for every authenticated role.
  useEffect(() => {
    if (!accessToken || !refreshToken) return undefined;
    const expiresAt = tokenExpiresAt(accessToken);
    if (!expiresAt) return undefined;
    let timer;
    let cancelled = false;
    const attemptRefresh = async () => {
      const refreshed = await refreshSession();
      if (cancelled || refreshed === true) return;
      const remaining = expiresAt - Date.now();
      if (refreshed === null) {
        timer = setTimeout(() => {
          if (cancelled) return;
          setSessionUserId(null);
          setAccessToken(null);
          setRefreshToken(null);
        }, Math.max(0, remaining));
        return;
      }
      if (remaining > 0) {
        timer = setTimeout(attemptRefresh, Math.min(15_000, remaining));
      } else {
        setSessionUserId(null);
        setAccessToken(null);
        setRefreshToken(null);
      }
    };
    timer = setTimeout(attemptRefresh, Math.max(1000, expiresAt - Date.now() - 60_000));
    return () => { cancelled = true; clearTimeout(timer); };
  }, [accessToken, refreshToken, refreshSession]);

  // ----- toasts -----
  const toast = useCallback((message, tone = 'success') => {
    const id = newId('t');
    const cleanMessage = tone === 'error'
      ? formatUserError(message, 'Something went wrong. Please try again.')
      : String(message || '').trim();
    if (!cleanMessage) return;
    setToasts((t) => [...t, { id, message: cleanMessage, tone }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4500);
  }, []);
  const dismissToast = useCallback((id) => setToasts((t) => t.filter((x) => x.id !== id)), []);

  // ----- generic collection helpers (every material change can write an audit entry) -----
  const audit = useCallback((entry) => {
    setData((d) => ({
      ...d,
      audit: [{ id: newId('au'), at: NOW(), actor: user?.name || 'System', role: user?.role || 'system', ref: `REQ-${Math.floor(90000 + Math.random() * 9999)}`, ...entry }, ...d.audit],
    }));
  }, [user]);

  const add = useCallback((collection, item, auditEntry) => {
    const record = { id: item.id || newId(collection.slice(0, 3)), ...item };
    setData((d) => ({
      ...d,
      [collection]: [record, ...d[collection]],
      audit: auditEntry ? [{ id: newId('au'), at: NOW(), actor: user?.name || 'System', role: user?.role || 'system', ref: `REQ-${Math.floor(90000 + Math.random() * 9999)}`, entityId: record.id, ...auditEntry }, ...d.audit] : d.audit,
    }));
    return record;
  }, [user]);

  const update = useCallback((collection, id, patch, auditEntry) => {
    setData((d) => ({
      ...d,
      [collection]: d[collection].map((r) => (r.id === id ? { ...r, ...(typeof patch === 'function' ? patch(r) : patch) } : r)),
      audit: auditEntry ? [{ id: newId('au'), at: NOW(), actor: user?.name || 'System', role: user?.role || 'system', ref: `REQ-${Math.floor(90000 + Math.random() * 9999)}`, entityId: id, ...auditEntry }, ...d.audit] : d.audit,
    }));
  }, [user]);

  // Deleting financial records is not allowed (PRD 7.7, 13.20). Only soft removal through status changes.
  const notify = useCallback((role, title, message, link = '', type = 'info') => {
    setData((d) => ({ ...d, notifications: [{ id: newId('n'), role, type, title, message, link, createdAt: NOW(), read: false }, ...d.notifications] }));
  }, []);

  const patchData = useCallback((patch) => setData((d) => ({ ...d, ...(typeof patch === 'function' ? patch(d) : patch) })), []);

  // ----- session (simulated, client side only) -----
  // Returns false (and explains why) when the account is suspended, so every entry point is covered.
  const signIn = useCallback((userId) => {
    const target = dataRef.current.users.find((u) => u.id === userId);
    if (target && target.status === 'Suspended') {
      toast(`${target.name}'s account is suspended and cannot sign in. An administrator can reactivate it under User Management.`, 'error');
      return false;
    }
    setSessionUserId(userId);
    return true;
  }, [toast]);
  const signOut = useCallback(() => {
    const token = accessToken;
    if (token) {
      fetch(`${API_BASE_URL}/auth/logout`, { method: 'POST', headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' } }).catch(() => {});
    }
    setSessionUserId(null);
    setAccessToken(null);
    setRefreshToken(null);
  }, [accessToken]);
  const beginRegistration = useCallback((registration) => setPendingRegistration(registration), []);
  const clearPendingRegistration = useCallback(() => setPendingRegistration(null), []);
  const authenticate = useCallback((account, token, refresh = null) => {
    const hasOrg = account.role === 'cooperative' || account.role === 'investor';
    const collection = account.role === 'cooperative' ? 'cooperatives' : 'investors';
    const orgId = hasOrg ? (account.orgId || `${account.role === 'cooperative' ? 'coop' : 'inv'}-${account.id}`) : account.orgId;
    const authenticatedAccount = { ...account, orgId };
    setData((d) => {
      const next = { ...d, users: [authenticatedAccount, ...d.users.filter((u) => u.id !== account.id)] };
      if (!hasOrg) return next;
      const existing = d[collection].find((org) => org.id === orgId);
      if (existing) {
        return {
          ...next,
          [collection]: d[collection].map((org) => org.id === orgId
            ? { ...org, ...(account.status ? { status: account.status } : {}), ...(account.verifiedAt ? { verifiedAt: account.verifiedAt } : {}) }
            : org),
        };
      }
      const org = account.role === 'cooperative'
        ? { id: orgId, name: '', regNumber: '', yearEstablished: null, email: account.email || '', phone: account.phone || '', address: '', state: '', lga: '', status: account.status || 'Draft', verifiedAt: account.verifiedAt || null, documents: [], bank: { name: '', accountName: '', last4: '' }, onboarding: { step: 0 }, statusHistory: [] }
        : { id: orgId, name: account.name || '', email: account.email || '', phone: account.phone || '', status: account.status || 'Draft', verifiedAt: account.verifiedAt || null, onboarding: { step: 0 }, statusHistory: [] };
      return { ...next, [collection]: [org, ...d[collection]] };
    });
    setAccessToken(token);
    setRefreshToken(refresh);
    setSessionUserId(account.id);
  }, []);
  const value = useMemo(() => ({
    data, user, role: user?.role || null, roleMeta: user ? ROLE_META[user.role] : null,
    accessToken, refreshToken, refreshSession, pendingRegistration, beginRegistration, clearPendingRegistration,
    toast, toasts, dismissToast, add, update, audit, notify, patchData, signIn, signOut, authenticate,
  }), [data, user, accessToken, refreshToken, refreshSession, pendingRegistration, beginRegistration, clearPendingRegistration, toast, toasts, dismissToast, add, update, audit, notify, patchData, signIn, signOut, authenticate]);

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside <AppProvider>');
  return ctx;
}

const TOAST_ICONS = { success: CheckCircle2, error: AlertCircle, info: Info };
export function ToastHost() {
  const { toasts, dismissToast } = useApp();
  return (
    <div className="toasts" aria-live="polite" aria-atomic="false">
      {toasts.map((t) => {
        const Icon = TOAST_ICONS[t.tone] || Info;
        return (
          <div key={t.id} className={`toast toast--${t.tone}`} role="status">
            <Icon size={18} style={{ flex: 'none', marginTop: 2 }} />
            <span>{t.message}</span>
            <button className="toast__close" onClick={() => dismissToast(t.id)} aria-label="Dismiss"><X size={16} /></button>
          </div>
        );
      })}
    </div>
  );
}

// Simulated network latency so loading skeletons can be demonstrated. Resolves locally, no request is made.
export function useSimulatedLoad(ms = 500) {
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    const t = setTimeout(() => setLoading(false), ms);
    return () => clearTimeout(t);
  }, [ms]);
  return loading;
}

// Simulated async action (for example "send to the payment partner"). Never leaves the browser.
export function simulate(ms = 700) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
