import { API_BASE_URL, apiErrorMessage, authenticatedApiRequest } from '../../utils/api.js';

export const AUDIT_CATEGORIES = [
  'User',
  'Farmer',
  'Package',
  'Agreement',
  'Investment',
  'Wallet',
  'Milestone',
  'Disbursement',
  'Settlement',
  'Complaint',
];

export const CATEGORY_TONE = {
  user: 'purple',
  farmer: 'green',
  package: 'green',
  agreement: 'blue',
  investment: 'blue',
  wallet: 'amber',
  milestone: 'amber',
  disbursement: 'amber',
  settlement: 'green',
  complaint: 'red',
};

export function categoryTone(category) {
  const key = String(category || '').trim().toLowerCase();
  return CATEGORY_TONE[key] || 'gray';
}

export function formatAuditLabel(value, fallback = '-') {
  if (value == null || value === '') return fallback;
  return String(value)
    .replace(/[_-]+/g, ' ')
    .trim()
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

export function toIsoStartOfDay(dateStr) {
  if (!dateStr) return null;
  return `${dateStr}T00:00:00Z`;
}

export function toIsoEndOfDay(dateStr) {
  if (!dateStr) return null;
  return `${dateStr}T23:59:59Z`;
}

export function buildAuditQuery(params = {}) {
  const qs = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value === undefined || value === null) return;
    const trimmed = typeof value === 'string' ? value.trim() : value;
    if (trimmed === '') return;
    qs.set(key, String(trimmed));
  });
  return qs.toString();
}

export function normaliseAuditItem(item = {}, index = 0) {
  const actorEmail = item.actor_email || item.email || '';
  const actorName = item.actor_name || item.actor || (actorEmail ? actorEmail.split('@')[0] : '') || 'System';
  const rawRole = String(item.actor_role || item.role || '').trim().toLowerCase();
  const normalizedRole = ['admin', 'administrator', 'superuser'].includes(rawRole)
    ? 'admin'
    : ['cooperative', 'coop', 'cooperative_admin'].includes(rawRole)
      ? 'cooperative'
      : ['investor', 'farmer', 'system'].includes(rawRole)
        ? rawRole
        : rawRole || '';

  return {
    id: item.id || `audit-${index}`,
    actorId: item.actor_id || '',
    actorEmail,
    actorName,
    actorInitial: item.actor_initial || (actorName ? actorName.slice(0, 2).toUpperCase() : 'SY'),
    actorRole: normalizedRole,
    rawActorRole: item.actor_role || item.role || '',
    action: item.action || 'Activity recorded',
    description: item.description || item.summary || '',
    category: item.category || 'General',
    entityType: item.entity_type || item.category || '',
    entityId: item.entity_id || '',
    createdAt: item.created_at || item.timestamp || '',
    metadataJson: item.metadata_json && typeof item.metadata_json === 'object' ? item.metadata_json : null,
    relatedEntity: item.related_entity && typeof item.related_entity === 'object' ? item.related_entity : null,
  };
}

export function normaliseAuditSummary(payload = {}) {
  const totalLogs = Number(payload?.total_logs ?? payload?.total ?? 0) || 0;
  const latestLogAt = payload?.latest_log_at || null;
  const rawCategories = payload?.categories;
  const map = new Map();

  if (Array.isArray(rawCategories)) {
    rawCategories.forEach((entry) => {
      if (!entry || typeof entry !== 'object') return;
      const name = entry.category || entry.name || entry.label || entry.key;
      if (name) {
        const count = Number(entry.count ?? entry.total ?? entry.logs_count ?? entry.value ?? 0) || 0;
        map.set(String(name), (map.get(String(name)) || 0) + count);
        return;
      }
      Object.entries(entry).forEach(([k, v]) => {
        if (typeof v === 'number') map.set(k, (map.get(k) || 0) + v);
      });
    });
  } else if (rawCategories && typeof rawCategories === 'object') {
    Object.entries(rawCategories).forEach(([k, v]) => {
      map.set(k, Number(v) || 0);
    });
  }

  const categories = [...map.entries()]
    .map(([category, count]) => ({ category, count }))
    .sort((a, b) => b.count - a.count || a.category.localeCompare(b.category));

  return { totalLogs, latestLogAt, categories };
}

export async function fetchAdminAuditSummary(accessToken, { signal } = {}) {
  const payload = await authenticatedApiRequest('/admin/audit-logs/summary', { accessToken, signal });
  return normaliseAuditSummary(payload);
}

export async function fetchAdminAuditLogs(accessToken, filters = {}, { signal } = {}) {
  const query = buildAuditQuery({
    search: filters.search,
    category: filters.category,
    action: filters.action,
    actor_email: filters.actorEmail,
    actor_id: filters.actorId,
    entity_type: filters.entityType,
    entity_id: filters.entityId,
    start_date: toIsoStartOfDay(filters.startDate),
    end_date: toIsoEndOfDay(filters.endDate),
    format: 'json',
    page: filters.page || 1,
    page_size: filters.pageSize || 20,
  });
  const payload = await authenticatedApiRequest(`/admin/audit-logs${query ? `?${query}` : ''}`, { accessToken, signal });
  const rawItems = Array.isArray(payload?.items) ? payload.items : Array.isArray(payload) ? payload : [];
  const total = Number(payload?.total ?? rawItems.length) || 0;
  const page = Number(payload?.page ?? filters.page ?? 1) || 1;
  const pageSize = Number(payload?.page_size ?? filters.pageSize ?? 20) || 20;
  const totalPages = Number(payload?.total_pages) || Math.max(1, Math.ceil(total / pageSize));
  return {
    items: rawItems.map(normaliseAuditItem),
    total,
    page,
    pageSize,
    totalPages,
  };
}

export async function fetchAdminAuditLogDetail(accessToken, logId, { signal } = {}) {
  const payload = await authenticatedApiRequest(`/admin/audit-logs/${encodeURIComponent(logId)}`, { accessToken, signal });
  return normaliseAuditItem(payload);
}

export async function generateAdminAuditLogs(accessToken, { startDate, endDate, categories } = {}) {
  const body = {
    start_date: toIsoStartOfDay(startDate),
    end_date: toIsoEndOfDay(endDate),
    categories: Array.isArray(categories) && categories.length > 0 ? categories : null,
  };
  return authenticatedApiRequest('/admin/audit-logs/generate', {
    accessToken,
    method: 'POST',
    body,
  });
}

export async function downloadAdminAuditLogsCsv(accessToken, filters = {}) {
  if (!accessToken) throw new Error('Your session has expired. Sign in again to continue.');
  const query = buildAuditQuery({
    search: filters.search,
    category: filters.category,
    action: filters.action,
    actor_email: filters.actorEmail,
    actor_id: filters.actorId,
    entity_type: filters.entityType,
    entity_id: filters.entityId,
    start_date: toIsoStartOfDay(filters.startDate),
    end_date: toIsoEndOfDay(filters.endDate),
    format: 'csv',
  });
  const response = await fetch(`${API_BASE_URL}/admin/audit-logs?${query}`, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      Accept: 'text/csv, application/json;q=0.9, */*;q=0.8',
    },
  });
  if (!response.ok) {
    const errPayload = await response.json().catch(() => null);
    throw new Error(apiErrorMessage(errPayload, `CSV export failed (${response.status}).`));
  }
  const contentDisposition = response.headers.get('content-disposition') || '';
  const match = contentDisposition.match(/filename="?([^";]+)"?/i);
  const filename = match?.[1] || `audit-logs-${new Date().toISOString().slice(0, 10)}.csv`;
  const text = await response.text();
  const blob = new Blob([text], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
  return filename;
}

export async function fetchCooperativeAuditLogs(accessToken, filters = {}, { signal } = {}) {
  const query = buildAuditQuery({
    search: filters.search,
    category: filters.category,
    start_date: filters.startDate || null,
    end_date: filters.endDate || null,
    page: filters.page || 1,
    page_size: filters.pageSize || 20,
  });
  const payload = await authenticatedApiRequest(`/dashboard/audit-logs${query ? `?${query}` : ''}`, { accessToken, signal });
  const rawItems = Array.isArray(payload?.items) ? payload.items : Array.isArray(payload) ? payload : [];
  const total = Number(payload?.total ?? rawItems.length) || 0;
  const page = Number(payload?.page ?? filters.page ?? 1) || 1;
  const pageSize = Number(payload?.page_size ?? filters.pageSize ?? 20) || 20;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  return {
    items: rawItems.map(normaliseAuditItem),
    total,
    page,
    pageSize,
    totalPages,
  };
}
