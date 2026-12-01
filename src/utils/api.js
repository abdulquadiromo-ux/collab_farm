export const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || 'https://test-collab-farm.onrender.com').replace(/\/$/, '');

export function apiErrorMessage(payload, fallback) {
  if (typeof payload?.detail === 'string') return payload.detail;
  if (Array.isArray(payload?.detail)) {
    const errors = payload.detail.map((item) => {
      const field = Array.isArray(item.loc) ? item.loc.filter((part) => part !== 'body').join('.') : '';
      return [field, item.msg].filter(Boolean).join(': ');
    }).filter(Boolean);
    if (errors.length) return `${errors.slice(0, 4).join('; ')}${errors.length > 4 ? `; and ${errors.length - 4} more issue${errors.length - 4 === 1 ? '' : 's'}` : ''}`;
  }
  if (typeof payload?.message === 'string') return payload.message;
  return fallback;
}

export async function authenticatedApiRequest(path, { accessToken, method = 'GET', body, signal } = {}) {
  if (!accessToken) throw new Error('Your session has expired. Sign in again to continue.');
  const response = await fetch(`${API_BASE_URL}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      Accept: 'application/json',
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    signal,
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok) throw new Error(apiErrorMessage(payload, `Request failed (${response.status}).`));
  return payload;
}

export function accountFromAuthResponse(response, token, username, fallback = {}) {
  const claims = decodeJwt(token) || {};
  const profile = response?.user || response?.account || response?.data?.user || response?.data ||
    (response?.role || response?.user_role || response?.account_type ? response : response?.profile) || response || {};
  const role = normaliseRole(profile.role || profile.user_role || profile.account_type || response?.role || response?.user_role || response?.account_type || claims.role || claims.user_role || claims.account_type || fallback.role);
  if (!role) return null;
  const id = String(profile.id || profile.user_id || claims.user_id || claims.sub || fallback.id || username);
  const name = profile.name || profile.full_name || [profile.first_name, profile.last_name].filter(Boolean).join(' ') || response?.name || claims.name || claims.full_name || fallback.name || username;
  const status = verificationStatusFrom(profile, response, claims, fallback);
  return {
    id,
    role,
    name,
    firstName: profile.first_name || claims.first_name || fallback.firstName || String(name).split(' ')[0],
    email: profile.email || response?.email || claims.email || username,
    phone: profile.phone_number || response?.phone_number || claims.phone_number || fallback.phone || '',
    orgId: profile.org_id || profile.organization_id || profile.cooperative_id || response?.org_id || claims.org_id || claims.organization_id || claims.cooperative_id || fallback.orgId || null,
    ...(status ? { status } : {}),
    verifiedAt: profile.verified_at || profile.approved_at || fallback.verifiedAt || null,
    title: profile.title || role,
  };
}

export function normaliseVerificationStatus(value) {
  const status = String(value || '').trim().toLowerCase().replace(/[\s-]+/g, '_');
  if (['approved', 'verified', 'approved_admin', 'approved_by_admin'].includes(status)) return 'Verified';
  if (['under_review', 'in_review', 'reviewing'].includes(status)) return 'Under Review';
  if (['additional_information_required', 'changes_requested', 'more_information_required'].includes(status)) return 'Additional Information Required';
  if (['rejected', 'declined'].includes(status)) return 'Rejected';
  if (['suspended', 'disabled'].includes(status)) return 'Suspended';
  if (['submitted', 'pending', 'pending_admin', 'pending_review'].includes(status)) return 'Submitted';
  if (['draft', 'not_submitted', 'unsubmitted'].includes(status)) return 'Draft';
  return '';
}

export function verificationStatusFrom(...sources) {
  const preferredKeys = ['verification_status', 'investor_verification_status', 'approval_status', 'verification'];
  const queue = sources.map((item) => ({ item, depth: 0 }));
  const seen = new Set();
  let fallbackStatus = '';
  while (queue.length) {
    const { item, depth } = queue.shift();
    if (!item || typeof item !== 'object' || seen.has(item)) continue;
    seen.add(item);
    for (const key of preferredKeys) {
      const normalized = normaliseVerificationStatus(item[key]);
      if (normalized) return normalized;
    }
    if (depth === 0) {
      const generic = normaliseVerificationStatus(item.status);
      if (generic && !fallbackStatus) fallbackStatus = generic;
    }
    Object.values(item).forEach((value) => { if (value && typeof value === 'object') queue.push({ item: value, depth: depth + 1 }); });
  }
  return fallbackStatus;
}

function normaliseRole(value) {
  const role = String(value || '').toLowerCase().replace(/[\s-]+/g, '_');
  if (['cooperative', 'co_op', 'coop', 'cooperative_admin'].includes(role)) return 'cooperative';
  if (['investor', 'admin', 'farmer'].includes(role)) return role;
  return null;
}

function decodeJwt(token) {
  try {
    const part = token.split('.')[1];
    if (!part) return null;
    const binary = atob(part.replace(/-/g, '+').replace(/_/g, '/'));
    const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch { return null; }
}
