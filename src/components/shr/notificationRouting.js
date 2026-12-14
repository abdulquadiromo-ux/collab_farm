import { baseFor } from './shrUtils.js';

const UUID_RE = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;

function extractUuid(value) {
  if (!value) return '';
  const match = String(value).match(UUID_RE);
  return match ? match[0] : '';
}

function cleanPath(rawLink = '') {
  if (!rawLink || typeof rawLink !== 'string') return '';
  let path = rawLink.trim();
  if (!path) return '';
  try {
    if (/^https?:\/\//i.test(path)) {
      const parsed = new URL(path);
      path = `${parsed.pathname}${parsed.search}${parsed.hash}`;
    }
  } catch {
    return '';
  }
  if (!path.startsWith('/')) path = `/${path}`;
  return path;
}

/**
 * Rewrite known backend/legacy paths to valid live React Router routes for the current role.
 */
function sanitizeDirectPath(path, role, fallbackId = '') {
  const base = baseFor(role);
  const normalized = path.replace(/^\/cooperative(\/|$)/i, '/coop$1');
  const lower = normalized.split('?')[0].split('#')[0].toLowerCase();

  // Ignore generic self-links to notifications so we can infer the actual activity page instead.
  if (lower === '/' || lower === base || lower.endsWith('/notifications')) {
    return '';
  }

  const idInLink = extractUuid(normalized) || fallbackId;

  // Map raw REST-style backend paths (without role prefix) to role-appropriate pages.
  if (/^\/packages(\/|$)/i.test(lower) || /^\/applications(\/|$)/i.test(lower)) {
    return routeForCategory('package', role, idInLink);
  }
  if (/^\/investments(\/|$)/i.test(lower)) {
    return routeForCategory('investment', role, idInLink);
  }
  if (/^\/agreements(\/|$)/i.test(lower) || /^\/contracts(\/|$)/i.test(lower)) {
    return routeForCategory('agreement', role, idInLink);
  }
  if (/^\/milestones(\/|$)/i.test(lower)) {
    return routeForCategory('milestone', role, idInLink);
  }
  if (/^\/disbursements(\/|$)/i.test(lower) || /^\/tranches(\/|$)/i.test(lower)) {
    return routeForCategory('disbursement', role, idInLink);
  }
  if (/^\/settlements(\/|$)/i.test(lower) || /^\/distributions(\/|$)/i.test(lower)) {
    return routeForCategory('settlement', role, idInLink);
  }
  if (/^\/wallet(\/|$)/i.test(lower) || /^\/transactions(\/|$)/i.test(lower)) {
    return routeForCategory('wallet', role, idInLink);
  }
  if (/^\/farmers(\/|$)/i.test(lower)) {
    return routeForCategory('farmer', role, idInLink);
  }
  if (/^\/farms(\/|$)/i.test(lower)) {
    return routeForCategory('farm', role, idInLink);
  }
  if (/^\/cooperatives(\/|$)/i.test(lower)) {
    return routeForCategory('cooperative', role, idInLink);
  }
  if (/^\/complaints(\/|$)/i.test(lower)) {
    return routeForCategory('complaint', role, idInLink);
  }

  // Rewrite role-prefixed aliases or legacy non-API detail paths to live API-backed pages.
  if (/^\/admin\/packages(\/|$)/i.test(lower)) {
    return idInLink ? `/admin/applications/${idInLink}` : '/admin/applications';
  }
  if (/^\/coop\/packages(\/|$)/i.test(lower)) {
    return idInLink ? `/coop/funding/${idInLink}` : '/coop/funding';
  }
  if (/^\/admin\/settlements(\/|$)/i.test(lower)) {
    return '/admin/distributions';
  }
  if (/^\/investor\/settlements(\/|$)/i.test(lower)) {
    return '/investor/distributions';
  }
  if (/^\/(investor|admin|coop)\/agreements(\/|$)/i.test(lower)) {
    return routeForCategory('agreement', role, idInLink);
  }
  if (/^\/admin\/disbursements\/[^/]+/i.test(lower)) {
    return '/admin/disbursements';
  }
  if (/^\/admin\/verification\/users\/[^/]+/i.test(lower) || /^\/admin\/investors(\/|$)/i.test(lower)) {
    return '/admin/verification/users';
  }
  if (/^\/admin\/cooperatives(\/|$)/i.test(lower)) {
    return idInLink ? `/admin/verification/cooperatives/${idInLink}` : '/admin/verification/cooperatives';
  }
  if (/^\/admin\/farmers(\/|$)/i.test(lower)) {
    return '/admin/farmers-farms';
  }
  if (/^\/coop\/farms\/[^/]+/i.test(lower)) {
    return '/coop/farms';
  }
  if (/^\/coop\/settlements\/distributions\/[^/]+/i.test(lower)) {
    return '/coop/settlements';
  }
  if (/^\/investor\/farmers\/[^/]+/i.test(lower)) {
    return '/investor/cooperatives';
  }

  // Ensure a role-prefixed URL matches the signed-in user's portal (except shared /onboarding).
  const rolePrefixes = ['/admin', '/coop', '/investor', '/farmer'];
  const matchedPrefix = rolePrefixes.find((p) => lower === p || lower.startsWith(`${p}/`));
  if (matchedPrefix && matchedPrefix !== base) {
    return '';
  }

  return normalized;
}

function routeForCategory(category, role, entityId = '', contextText = '') {
  const base = baseFor(role);
  const id = entityId ? encodeURIComponent(entityId) : '';
  const text = String(contextText || '').toLowerCase();

  switch (category) {
    case 'package':
      if (role === 'admin') return id ? `/admin/applications/${id}` : '/admin/applications';
      if (role === 'cooperative') return id ? `/coop/funding/${id}` : '/coop/funding';
      if (role === 'investor') return id ? `/investor/packages/${id}` : '/investor/packages';
      if (role === 'farmer') return '/farmer/allocation';
      return base;

    case 'investment':
      if (role === 'investor') return id ? `/investor/investments/${id}` : '/investor/investments';
      if (role === 'cooperative') return '/coop/investments';
      if (role === 'admin') return '/admin/applications';
      return base;

    case 'agreement':
      if (role === 'investor') return id ? `/investor/contracts/${id}` : '/investor/contracts';
      if (role === 'admin') return id ? `/admin/contracts/${id}` : '/admin/contracts';
      if (role === 'cooperative') return '/coop/contracts';
      if (role === 'farmer') return '/farmer/agreement';
      return `${base}/contracts`;

    case 'milestone':
      if (role === 'admin') return id ? `/admin/milestones/${id}` : '/admin/milestones';
      if (role === 'cooperative') return id ? `/coop/milestones/${id}` : '/coop/milestones';
      if (role === 'investor') return '/investor/investments';
      if (role === 'farmer') return '/farmer/activities';
      return base;

    case 'disbursement':
      if (role === 'admin') return '/admin/disbursements';
      if (role === 'cooperative') return '/coop/disbursements';
      if (role === 'investor') return '/investor/transactions';
      if (role === 'farmer') return '/farmer/inputs-payments';
      return base;

    case 'settlement':
      if (role === 'admin') return text.includes('reconcil') ? '/admin/reconciliation' : '/admin/distributions';
      if (role === 'cooperative') return '/coop/settlements';
      if (role === 'investor') return '/investor/distributions';
      if (role === 'farmer') return '/farmer/harvest';
      return base;

    case 'wallet':
      if (role === 'investor') return '/investor/wallet';
      if (role === 'admin') return '/admin/disbursements';
      if (role === 'cooperative') return '/coop/disbursements';
      if (role === 'farmer') return '/farmer/inputs-payments';
      return base;

    case 'farmer':
      if (role === 'cooperative') return id ? `/coop/farmers/${id}` : '/coop/farmers';
      if (role === 'admin') return '/admin/farmers-farms';
      if (role === 'investor') return '/investor/cooperatives';
      if (role === 'farmer') return '/farmer/profile';
      return base;

    case 'farm':
      if (role === 'cooperative') return '/coop/farms';
      if (role === 'admin') return '/admin/farmers-farms';
      if (role === 'investor') return '/investor/cooperatives';
      return base;

    case 'cooperative':
      if (role === 'admin') return id ? `/admin/verification/cooperatives/${id}` : '/admin/verification/cooperatives';
      if (role === 'cooperative') return '/coop/profile';
      if (role === 'investor') return '/investor/cooperatives';
      return base;

    case 'verification':
      if (role === 'admin') {
        if (text.includes('cooperative')) {
          return id ? `/admin/verification/cooperatives/${id}` : '/admin/verification/cooperatives';
        }
        if (text.includes('farmer')) return '/admin/farmers-farms';
        return '/admin/verification/users';
      }
      if (role === 'cooperative') return '/coop/profile';
      if (role === 'investor') return '/investor/profile';
      if (role === 'farmer') return '/farmer/profile';
      return `${base}/profile`;

    case 'complaint':
      if (id) return `${base}/complaints/${id}`;
      if (role === 'farmer') return '/farmer/report-issue';
      return `${base}/complaints`;

    case 'risk':
      if (role === 'admin') return '/admin/risk-alerts';
      if (role === 'investor') return '/investor/risk-disclosures';
      if (role === 'cooperative') return '/coop/complaints';
      return base;

    case 'report':
      return role === 'farmer' ? '/farmer' : `${base}/reports`;

    case 'security':
      return `${base}/settings`;

    default:
      return '';
  }
}

export function inferNotificationCategory(entityType = '', notifType = '', title = '', message = '') {
  const entity = String(entityType || '').trim().toLowerCase().replace(/[\s-]+/g, '_');
  const ntype = String(notifType || '').trim().toLowerCase().replace(/[\s-]+/g, '_');
  const text = `${title || ''} ${message || ''}`.toLowerCase();

  // 1. Exact/strong match on entity_type first (most reliable for entity_id pairing)
  if (entity) {
    if (entity.includes('complaint') || entity.includes('dispute') || entity.includes('ticket')) return 'complaint';
    if (entity.includes('agreement') || entity.includes('contract')) return 'agreement';
    if (entity.includes('milestone')) return 'milestone';
    if (entity.includes('settlement') || entity.includes('distribution') || entity.includes('reconcil') || entity.includes('harvest')) return 'settlement';
    if (entity.includes('disbursement') || entity.includes('tranche') || entity.includes('payout')) return 'disbursement';
    if (entity.includes('wallet') || entity.includes('deposit') || entity.includes('withdrawal') || entity.includes('transaction')) return 'wallet';
    if (entity.includes('investment')) return 'investment';
    if (entity.includes('package') || entity.includes('application') || entity.includes('project') || entity.includes('funding')) return 'package';
    if (entity === 'farm' || entity === 'farms') return 'farm';
    if (entity.includes('farmer')) return 'farmer';
    if (entity.includes('cooperative')) return 'cooperative';
    if (entity.includes('investor') || entity.includes('user') || entity.includes('profile') || entity.includes('kyc') || entity.includes('verification')) return 'verification';
    if (entity.includes('risk')) return 'risk';
    if (entity.includes('report')) return 'report';
  }

  // 2. Match on notification_type
  const combinedType = `${ntype} ${text}`;
  if (/complaint|dispute|issue reported/.test(combinedType)) return 'complaint';
  if (/agreement|contract|risk disclosure/.test(combinedType)) return 'agreement';
  if (/milestone|farming progress|evidence/.test(combinedType)) return 'milestone';
  if (/settlement|distribution|repayment|return received|reconcil|harvest/.test(combinedType)) return 'settlement';
  if (/disbursement|tranche|funds released/.test(combinedType)) return 'disbursement';
  if (/wallet|deposit|withdrawal|top[\s-]?up|bank account/.test(combinedType)) return 'wallet';
  if (/investment|invested|portfolio/.test(combinedType)) {
    // Distinguish cooperative/admin package funding notifications from investor investment records
    if (!entity && /\bpackage\b|\boffer\b|\bapplication\b/.test(text) && !/\byour investment\b/.test(text)) {
      return 'package';
    }
    return 'investment';
  }
  if (/package|funding|application|project|offer|proposed edit|review response/.test(combinedType)) return 'package';
  if (/\bfarm\b|\bfarms\b|hectare/.test(combinedType) && !/\bfarmer/.test(combinedType)) return 'farm';
  if (/farmer/.test(combinedType)) return 'farmer';
  if (/verif|kyc|onboard|profile|approved account|registration/.test(combinedType)) return 'verification';
  if (/cooperative/.test(combinedType)) return 'cooperative';
  if (/risk|overdue|alert/.test(combinedType)) return 'risk';
  if (/report|analytics|export/.test(combinedType)) return 'report';
  if (/password|security|login|sign[\s-]?in|otp/.test(combinedType)) return 'security';

  return '';
}

/**
 * Resolve the exact frontend destination route when a user taps a notification.
 * Always returns a valid in-app route for the signed-in role.
 */
export function resolveNotificationTarget(item = {}, role = 'investor') {
  const base = baseFor(role);
  const rawEntityId = item.entity_id || item.entityId || '';
  const entityType = item.entity_type || item.entityType || '';
  const notifType = item.notification_type || item.type || '';
  const title = item.title || '';
  const message = item.message || '';
  const contextText = `${entityType} ${notifType} ${title} ${message}`;

  // 1. Try explicit link from the notification if present and non-generic
  const direct = cleanPath(item.link);
  if (direct) {
    const sanitized = sanitizeDirectPath(direct, role, rawEntityId);
    if (sanitized) return sanitized;
  }

  // 2. Infer category from entity_type, notification_type, title, and message
  const category = inferNotificationCategory(entityType, notifType, title, message);
  if (category) {
    // Only attach entityId to detail routes when entity_type matches the target detail resource
    const entityLower = String(entityType || '').toLowerCase();
    const canUseIdForCategory = Boolean(rawEntityId) && (
      !entityLower
      || (category === 'package' && /package|application|project|funding/.test(entityLower))
      || (category === 'investment' && /investment/.test(entityLower))
      || (category === 'agreement' && /agreement|contract/.test(entityLower))
      || (category === 'milestone' && /milestone/.test(entityLower))
      || (category === 'farmer' && /farmer/.test(entityLower))
      || (category === 'cooperative' && /cooperative/.test(entityLower))
      || (category === 'verification' && /cooperative/.test(entityLower))
      || (category === 'complaint' && /complaint|dispute|ticket/.test(entityLower))
    );
    const resolved = routeForCategory(category, role, canUseIdForCategory ? rawEntityId : '', contextText);
    if (resolved) return resolved;
  }

  // 3. Fallback to the role's dashboard overview
  return base;
}
