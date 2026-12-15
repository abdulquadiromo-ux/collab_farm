export const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || 'https://test-collab-farm.onrender.com').replace(/\/$/, '');

const FIELD_LABELS = {
  email: 'Email address',
  username: 'Email address',
  password: 'Password',
  new_password: 'New password',
  current_password: 'Current password',
  confirm_password: 'Confirm password',
  full_name: 'Full name',
  first_name: 'First name',
  last_name: 'Last name',
  phone_number: 'Phone number',
  phone: 'Phone number',
  otp: 'Verification code',
  code: 'Verification code',
  amount: 'Amount',
  fund_amount: 'Package amount',
  minimum_funding_target: 'Minimum funding target',
  minimum_investment: 'Minimum investment',
  maximum_investment: 'Maximum investment',
  expected_roi: 'Expected ROI',
  expected_return_min: 'Minimum expected return',
  expected_return_max: 'Maximum expected return',
  cooperative_share: 'Cooperative share',
  tenure_months: 'Duration',
  start_date: 'Start date',
  end_date: 'End date',
  funding_closes_on: 'Funding close date',
  short_description: 'Description',
  title: 'Title',
  category: 'Category',
  package_type: 'Package type',
  package_id: 'Package',
  farmer_id: 'Farmer',
  tranche_number: 'Installment',
  account_number: 'Account number',
  account_name: 'Account name',
  bank_code: 'Bank',
  bank_name: 'Bank',
  nin: 'NIN',
  bvn: 'BVN',
  id_number: 'ID number',
  accepted_terms: 'Investment terms',
  accepted_risk_disclosure: 'Risk disclosure',
  agreement_id: 'Investment agreement',
};

function humanizeField(rawField = '') {
  const cleaned = String(rawField || '')
    .split('.')
    .filter((part) => part && part !== 'body' && part !== 'query' && part !== 'path' && !/^\d+$/.test(part))
    .pop() || '';
  if (!cleaned) return '';
  const key = cleaned.toLowerCase();
  if (FIELD_LABELS[key]) return FIELD_LABELS[key];
  const spaced = cleaned.replace(/_/g, ' ').trim();
  return spaced ? spaced.charAt(0).toUpperCase() + spaced.slice(1) : '';
}

function humanizeValidationReason(msg = '') {
  let text = String(msg || '').trim();
  text = text.replace(/^value error,\s*/i, '');
  if (/^field required$/i.test(text)) return 'is required';
  if (/valid email|@-sign/i.test(text)) return 'must be a valid email address';
  if (/valid uuid/i.test(text)) return 'is not valid';
  if (/valid date/i.test(text)) return 'must be a valid date';
  if (/valid (integer|number|float)/i.test(text)) return 'must be a valid number';
  if (/valid string/i.test(text)) return 'must be valid text';
  const gte = text.match(/greater than or equal to\s+([^\s.]+)/i);
  if (gte) return `must be at least ${gte[1]}`;
  const lte = text.match(/less than or equal to\s+([^\s.]+)/i);
  if (lte) return `must be ${lte[1]} or less`;
  const gt = text.match(/greater than\s+([^\s.]+)/i);
  if (gt) return `must be more than ${gt[1]}`;
  const lt = text.match(/less than\s+([^\s.]+)/i);
  if (lt) return `must be less than ${lt[1]}`;
  const minLen = text.match(/at least\s+(\d+)\s+character/i);
  if (minLen) return `must be at least ${minLen[1]} characters`;
  const maxLen = text.match(/at most\s+(\d+)\s+character/i);
  if (maxLen) return `must be ${maxLen[1]} characters or fewer`;
  return text.charAt(0).toLowerCase() + text.slice(1);
}

function replaceTrancheTerms(text = '') {
  return String(text || '')
    .replace(/\bTranches\b/g, 'Installments')
    .replace(/\btranches\b/g, 'installments')
    .replace(/\bTranche\b/g, 'Installment')
    .replace(/\btranche\b/g, 'installment');
}

function polishSentence(text = '') {
  let cleaned = replaceTrancheTerms(String(text || '').replace(/\s+/g, ' ').trim());
  cleaned = cleaned.replace(/^(?:error|http\s*\d+|status\s*\d+|valueerror|typeerror)\s*[:\-–—]\s*/i, '').trim();
  cleaned = cleaned.replace(/\s*\(\d{3}\)\.?\s*$/g, '').trim();
  if (!cleaned) return '';
  cleaned = cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
  if (!/[.!?]$/.test(cleaned)) cleaned += '.';
  return cleaned;
}

function statusFallbackMessage(status, fallback) {
  const cleanFallback = fallback ? polishSentence(fallback) : '';
  if (status === 401) return 'Your session has ended. Please sign in again.';
  if (status === 403) return 'You do not have permission to do this.';
  if (status === 404) return cleanFallback || 'We could not find what you were looking for.';
  if (status === 408 || status === 504) return 'That took too long. Please try again.';
  if (status === 409) return cleanFallback || 'This record already exists or has already been updated. Please refresh and try again.';
  if (status === 413) return 'That file is too large. Please choose a smaller file.';
  if (status === 422) return cleanFallback || 'Please check the details you entered and try again.';
  if (status === 429) return 'Too many tries right now. Please wait a moment and try again.';
  if (status >= 500) return 'Something went wrong on our end. Please try again in a moment.';
  return cleanFallback || 'Something went wrong. Please try again.';
}

export function formatUserError(rawMessage, fallback = 'Something went wrong. Please try again.', status = null) {
  const raw = typeof rawMessage === 'string'
    ? rawMessage.trim()
    : (rawMessage instanceof Error ? String(rawMessage.message || '').trim() : '');

  if (!raw) return statusFallbackMessage(status, fallback);

  const lower = raw.toLowerCase();

  // Network / browser fetch errors
  if (/failed to fetch|networkerror|network request failed|load failed|err_network|econnrefused|aborted|unexpected token|unexpected end of json/i.test(lower)) {
    return 'Cannot connect right now. Please check your internet and try again.';
  }

  // Raw server / database / Python stack trace errors
  if (/traceback|sqlalchemy|psycopg|integrityerror|operationalerror|keyerror|attributeerror|internal server error|bad gateway|service unavailable|gateway timeout|syntax error|null value in column|server error/i.test(lower)) {
    return 'Something went wrong on our end. Please try again in a moment.';
  }

  // Login & password errors (catch "Bad Credentials", "Invalid Credentials", "Authentication failed", etc.)
  if (/bad credential|invalid credential|wrong credential|incorrect credential|authentication failed|auth failed|incorrect email|invalid email or password|incorrect username|wrong password|invalid password|invalid login|login failed/i.test(lower)) {
    return 'Wrong email address or password. Please check your details and try again.';
  }
  if (/passwords?\s*(do not|don't|doesn't)\s*match|password mismatch/i.test(lower)) {
    return 'Your passwords do not match. Please re-enter them.';
  }
  if (/could not validate credentials|not authenticated|token expired|invalid token|expired token|signature has expired|missing authorization|missing token|session expired|jwt|unauthorized$/i.test(lower)) {
    return 'Your session has ended. Please sign in again.';
  }
  if (/not authorized|unauthori[sz]ed|permission denied|insufficient permissions|forbidden|access denied|not allowed|admin access required|only admins/i.test(lower)) {
    return 'You do not have permission to do this.';
  }
  if (/account.*suspended|user.*suspended|account.*disabled|account.*inactive|user.*inactive|account.*locked/i.test(lower)) {
    return 'Your account is currently inactive. Please contact support for help.';
  }
  if (/verify your email|email.*not verified|account.*not verified|unverified email/i.test(lower)) {
    return 'Please verify your email address first before signing in.';
  }
  if (/already verified/i.test(lower)) {
    return 'This account is already verified. You can sign in now.';
  }
  if (/invalid otp|expired otp|otp.*expired|otp.*invalid|invalid verification code|code.*expired|wrong code|invalid code/i.test(lower)) {
    return 'That code is wrong or has expired. Please request a new code.';
  }

  // Account & record lookup errors
  if (/email.*already.*(exist|registered|in use|taken)|user.*already.*exist/i.test(lower)) {
    return 'An account with this email address already exists. Try signing in instead.';
  }
  if (/phone.*already.*(exist|registered|in use|taken)/i.test(lower)) {
    return 'This phone number is already linked to another account.';
  }
  if (/already exists|duplicate/i.test(lower)) {
    return 'This record already exists. Please check your details and try again.';
  }
  if (/^(user|account|email)\s+not\s+found\.?$/i.test(lower)) {
    return 'We could not find an account with those details.';
  }
  if (/^(not found|item not found|record not found|resource not found|object not found)\.?$/i.test(lower)) {
    return statusFallbackMessage(404, fallback);
  }

  // Money, wallet, bank, investment & installment errors
  if (/insufficient.*(balance|funds|wallet)/i.test(lower)) {
    return 'You do not have enough money in your wallet for this. Please add funds and try again.';
  }
  if (/agreement.*required|must accept.*agreement|risk disclosure.*required|accept.*terms/i.test(lower)) {
    return 'Please accept the investment agreement and risk disclosure before continuing.';
  }
  if (/could not resolve account|invalid account number|bank account.*invalid|paystack.*resolve|account resolution/i.test(lower)) {
    return 'We could not verify those bank details. Please check your bank name and 10-digit account number.';
  }
  if (/must be verified|not verified|verification required/i.test(lower) && /cooperative|investor|farmer|profile|kyc/i.test(lower)) {
    return 'Your account must be verified before you can do this.';
  }
  if (/already (submitted|approved|disbursed|paid|settled|completed|closed)/i.test(lower)) {
    const match = lower.match(/already (submitted|approved|disbursed|paid|settled|completed|closed)/i);
    return `This has already been ${match[1]}. Please refresh the page to see the latest update.`;
  }
  if (/file.*too large|exceeds.*size|max.*size|payload too large/i.test(lower)) {
    return 'That file is too large. Please upload a smaller file.';
  }
  if (/unsupported file|invalid file type|file format/i.test(lower)) {
    return 'That file type is not supported. Please upload a PDF, JPG, or PNG file.';
  }
  if (/too many requests|rate limit/i.test(lower)) {
    return 'Too many tries right now. Please wait a moment and try again.';
  }

  // Generic terse backend jargon ("Bad Request", "Invalid payload", "Unprocessable Entity", "Conflict", etc.)
  if (/^(bad request|invalid request|invalid input|invalid data|invalid payload|invalid parameter|validation error|unprocessable entity|conflict|method not allowed|request failed\s*\(\d+\)|http\s*\d+)\.?$/i.test(lower)) {
    return statusFallbackMessage(status, fallback);
  }

  // Avoid showing overly long, JSON-like, or code-like backend dumps
  if (raw.length > 220 || (raw.includes('{') && raw.includes('}')) || raw.includes('PATCH /') || raw.includes('POST /') || raw.includes('GET /')) {
    return statusFallbackMessage(status, fallback);
  }

  return polishSentence(raw);
}

export function apiErrorMessage(payload, fallback = 'Something went wrong. Please try again.', status = null) {
  if (typeof payload?.detail === 'string' && payload.detail.trim()) {
    return formatUserError(payload.detail, fallback, status);
  }
  if (Array.isArray(payload?.detail) && payload.detail.length) {
    const formatted = payload.detail.map((item) => {
      const field = Array.isArray(item?.loc) ? humanizeField(item.loc.join('.')) : '';
      const reason = humanizeValidationReason(item?.msg || '');
      if (!reason) return '';
      return field ? `${field} ${reason}` : reason;
    }).filter(Boolean);
    if (formatted.length === 1) {
      return polishSentence(formatted[0]);
    }
    if (formatted.length > 1) {
      const shown = formatted.slice(0, 3).join('; ');
      const extra = formatted.length > 3 ? ` (and ${formatted.length - 3} more)` : '';
      return polishSentence(`Please check the following: ${shown}${extra}`);
    }
  }
  if (typeof payload?.message === 'string' && payload.message.trim()) {
    return formatUserError(payload.message, fallback, status);
  }
  return statusFallbackMessage(status, fallback);
}

export async function authenticatedApiRequest(path, { accessToken, method = 'GET', body, signal } = {}) {
  if (!accessToken) throw new Error('Your session has expired. Please sign in again.');
  let response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Accept: 'application/json',
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      signal,
    });
  } catch (networkError) {
    if (networkError?.name === 'AbortError') throw networkError;
    throw new Error('Unable to connect to the server. Please check your internet connection and try again.');
  }
  const payload = await response.json().catch(() => null);
  if (!response.ok) throw new Error(apiErrorMessage(payload, 'Could not complete your request. Please try again.', response.status));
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
