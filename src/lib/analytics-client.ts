import type {
  AnalyticsCatalogMode,
  AnalyticsDiscoveryMethod,
  AnalyticsEventType,
} from './analytics-registry';

/**
 * GÓC ĂN NGON — Phase 6A Non-Blocking Browser Analytics Client
 *
 * Privacy & Resilience invariants:
 * - Zero cookies, zero browser fingerprinting, zero cross-site tracking.
 * - Ephemeral anonymous `journeyId` lives in memory/sessionStorage per tab only.
 * - Never blocks food discovery UX if backend is offline or slow.
 * - Passes optional admin Bearer token ONLY from React memory when Internal Preview is active
 *   so server can validate catalogMode === 'internal_preview' authoritatively.
 */

const JOURNEY_KEY = 'goc_an_ngon_anonymous_journey_v6';
let memoryJourneyId: string | null = null;
const sentIdempotencyKeys = new Set<string>();

export function getOrCreateAnonymousJourneyId(): string {
  if (memoryJourneyId) return memoryJourneyId;
  try {
    const existing = window.sessionStorage.getItem(JOURNEY_KEY);
    if (existing && existing.startsWith('jrny-')) {
      memoryJourneyId = existing;
      return existing;
    }
  } catch {
    // Ignore storage errors in sandboxed iframes
  }
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().slice(0, 12)
      : Math.random().toString(36).slice(2, 14);
  const created = `jrny-${Date.now().toString(36)}-${rand}`;
  memoryJourneyId = created;
  try {
    window.sessionStorage.setItem(JOURNEY_KEY, created);
  } catch {
    // Ignore storage errors
  }
  return created;
}

export function getViewportBucket(): 'mobile_sm' | 'mobile' | 'tablet' | 'desktop' {
  if (typeof window === 'undefined') return 'desktop';
  const w = window.innerWidth;
  if (w < 400) return 'mobile_sm';
  if (w < 768) return 'mobile';
  if (w < 1100) return 'tablet';
  return 'desktop';
}

function buildAuthHeaders(adminToken?: string | null): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  };
  if (adminToken) {
    headers.Authorization = `Bearer ${adminToken}`;
  }
  return headers;
}

export async function registerAnalyticsSession(params: {
  sessionId: string;
  catalogMode: AnalyticsCatalogMode;
  discoveryMethod: 'food_session' | 'surprise_me' | 'explore_map' | 'direct';
  status: 'active' | 'ok' | 'empty' | 'failed';
  eligibleVendorIds: string[];
  generatedVendorIds: string[];
  filters?: Record<string, unknown>;
  processingMs?: number | null;
  searchToResultMs?: number | null;
  adminToken?: string | null;
}): Promise<boolean> {
  if (typeof fetch === 'undefined') return false;
  try {
    const res = await fetch('/api/analytics/sessions', {
      method: 'POST',
      headers: buildAuthHeaders(params.adminToken),
      body: JSON.stringify({
        sessionId: params.sessionId,
        journeyId: getOrCreateAnonymousJourneyId(),
        catalogMode: params.catalogMode,
        discoveryMethod: params.discoveryMethod,
        status: params.status,
        eligibleVendorIds: params.eligibleVendorIds,
        generatedVendorIds: params.generatedVendorIds,
        filters: params.filters ?? {},
        processingMs: params.processingMs ?? null,
        searchToResultMs: params.searchToResultMs ?? null,
      }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function trackAnalyticsEvent(params: {
  eventType: AnalyticsEventType;
  catalogMode: AnalyticsCatalogMode;
  discoveryMethod: AnalyticsDiscoveryMethod;
  sessionId?: string | null;
  recommendationId?: string | null;
  vendorId?: string | null;
  candidateVendorId?: string | null;
  locationId?: string | null;
  idempotencyKey?: string;
  metadata?: Record<string, string | number | boolean | null>;
  adminToken?: string | null;
}): Promise<boolean> {
  if (typeof fetch === 'undefined') return false;
  if (params.idempotencyKey) {
    if (sentIdempotencyKeys.has(params.idempotencyKey)) {
      return false;
    }
    sentIdempotencyKeys.add(params.idempotencyKey);
  }

  try {
    const res = await fetch('/api/analytics/events', {
      method: 'POST',
      headers: buildAuthHeaders(params.adminToken),
      body: JSON.stringify({
        eventType: params.eventType,
        occurredAt: new Date().toISOString(),
        journeyId: getOrCreateAnonymousJourneyId(),
        sessionId: params.sessionId ?? null,
        recommendationId: params.recommendationId ?? null,
        catalogMode: params.catalogMode,
        discoveryMethod: params.discoveryMethod,
        vendorId: params.catalogMode === 'internal_preview' ? null : params.vendorId ?? null,
        candidateVendorId:
          params.catalogMode === 'internal_preview'
            ? params.candidateVendorId ?? params.vendorId ?? null
            : null,
        locationId: params.locationId ?? null,
        idempotencyKey: params.idempotencyKey,
        metadata: params.metadata ?? {},
      }),
    });
    if (!res.ok && params.idempotencyKey) {
      // Allow retry if server rejected transiently (e.g., race before session registration finished)
      if (res.status === 404 || res.status >= 500) {
        sentIdempotencyKeys.delete(params.idempotencyKey);
      }
    }
    return res.ok;
  } catch {
    if (params.idempotencyKey) {
      sentIdempotencyKeys.delete(params.idempotencyKey);
    }
    return false;
  }
}

export async function submitVoluntaryFeedback(params: {
  catalogMode: AnalyticsCatalogMode;
  vendorId: string;
  sessionId?: string | null;
  foundSuitable: 'yes' | 'no' | 'skip';
  decisionSeconds: number | null;
  firstDiscovery: 'yes' | 'no' | 'unknown' | 'skip';
  infoHelpful: 'accurate' | 'minor_diff' | 'inaccurate' | 'skip';
  openedMaps: 'yes' | 'no' | 'skip';
  selfReportedVisit: 'yes' | 'no' | 'skip';
  selfReportedPurchase: 'yes' | 'no' | 'skip';
  satisfactionScore: number | null;
  comment: string;
  adminToken?: string | null;
}): Promise<{ ok: boolean; feedbackId?: string }> {
  if (typeof fetch === 'undefined') return { ok: false };
  try {
    const res = await fetch('/api/analytics/feedback', {
      method: 'POST',
      headers: buildAuthHeaders(params.adminToken),
      body: JSON.stringify({
        sessionId: params.sessionId ?? null,
        catalogMode: params.catalogMode,
        vendorId: params.catalogMode === 'internal_preview' ? null : params.vendorId,
        candidateVendorId: params.catalogMode === 'internal_preview' ? params.vendorId : null,
        foundSuitable: params.foundSuitable,
        decisionSeconds: params.decisionSeconds,
        firstDiscovery: params.firstDiscovery,
        infoHelpful: params.infoHelpful,
        openedMaps: params.openedMaps,
        selfReportedVisit: params.selfReportedVisit,
        selfReportedPurchase: params.selfReportedPurchase,
        satisfactionScore: params.satisfactionScore,
        comment: params.comment,
      }),
    });
    if (!res.ok) return { ok: false };
    const data = (await res.json().catch(() => ({}))) as { feedbackId?: string };
    return { ok: true, feedbackId: data.feedbackId };
  } catch {
    return { ok: false };
  }
}
