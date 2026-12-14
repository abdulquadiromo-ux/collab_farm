import { useEffect, useMemo, useState } from 'react';
import { API_BASE_URL, verificationStatusFrom } from '../../utils/api.js';

const normaliseToken = (value) => String(value || '').trim().toLowerCase().replace(/[\s-]+/g, '_');

const UNSUBMITTED_VALUES = new Set(['draft', 'not_submitted', 'unsubmitted']);
const SUBMITTED_VALUES = new Set([
  'pending',
  'submitted',
  'pending_admin',
  'pending_review',
  'under_review',
  'in_review',
  'reviewing',
  'approved',
  'verified',
  'approved_admin',
  'approved_by_admin',
  'rejected',
  'declined',
  'suspended',
  'disabled',
  'additional_information_required',
  'changes_requested',
  'more_information_required',
]);

export function hasSubmittedProfileRecord(payload) {
  const root = payload?.data?.user || payload?.data || payload || {};
  const profile = root?.profile;
  if (!profile || typeof profile !== 'object' || Array.isArray(profile)) return false;
  return Boolean(
    profile.id
    || profile.cooperative_name
    || profile.id_number
    || profile.company_name
    || profile.registration_number
    || profile.company_registration_number,
  );
}

export function isOnboardingUnsubmittedPayload(payload) {
  if (!payload || typeof payload !== 'object') return false;

  const root = payload?.data?.user || payload?.data || payload || {};
  const rawDirect = normaliseToken(root?.verification_status ?? payload?.verification_status);
  if (rawDirect) {
    if (SUBMITTED_VALUES.has(rawDirect)) return false;
    if (UNSUBMITTED_VALUES.has(rawDirect)) return true;
  }

  const derived = normaliseToken(verificationStatusFrom(root, payload));
  if (SUBMITTED_VALUES.has(derived)) return false;
  if (UNSUBMITTED_VALUES.has(derived)) return true;

  // An explicit status from the service is authoritative. Only use profile-field
  // presence as a fallback when the service did not include a status.
  if (hasSubmittedProfileRecord(payload)) return false;

  return false;
}

/**
 * Checks `GET /onboard/profile/me` and returns `true` ONLY when the signed-in
 * investor or cooperative has genuinely not yet submitted their onboarding details.
 */
export function useOnboardingSubmissionStatus({ accessToken, role, statuses = [] }) {
  const localSubmitted = useMemo(
    () => statuses.filter(Boolean).some((s) => SUBMITTED_VALUES.has(normaliseToken(s))),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [statuses.join('|')],
  );

  const [apiUnsubmitted, setApiUnsubmitted] = useState(false);

  useEffect(() => {
    const eligibleRole = !role || role === 'cooperative' || role === 'investor';
    if (!accessToken || !eligibleRole) {
      setApiUnsubmitted(false);
      return undefined;
    }

    const controller = new AbortController();
    fetch(`${API_BASE_URL}/onboard/profile/me`, {
      headers: { Authorization: `Bearer ${accessToken}`, Accept: 'application/json' },
      signal: controller.signal,
    })
      .then(async (response) => {
        const payload = await response.json().catch(() => null);
        if (controller.signal.aborted) return;
        // The profile endpoint returns 404 when an account has not submitted onboarding details yet.
        if (response.status === 404) {
          setApiUnsubmitted(true);
          return;
        }
        if (!response.ok) return;
        setApiUnsubmitted(isOnboardingUnsubmittedPayload(payload));
      })
      .catch(() => {
        /* If offline, avoid showing false warnings to already-verified accounts. */
      });

    return () => controller.abort();
  }, [accessToken, role, localSubmitted]);

  if (localSubmitted) return false;
  return apiUnsubmitted;
}
