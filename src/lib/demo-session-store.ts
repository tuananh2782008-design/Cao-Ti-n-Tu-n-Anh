import contextRaw from '../../data/demo/context.json';
import defaultFiltersRaw from '../../data/demo/default_filters.json';
import exposureHistoryRaw from '../../data/demo/exposure_history.json';
import fieldSurveysRaw from '../../data/demo/field_surveys.json';
import menuItemsRaw from '../../data/demo/menu_items.json';
import schedulesRaw from '../../data/demo/schedules.json';
import sellingPointsRaw from '../../data/demo/selling_points.json';
import consentsRaw from '../../data/demo/vendor_consents.json';
import vendorsRaw from '../../data/demo/vendors.json';
import type {
  DemoConsentRecord,
  DemoContext,
  DemoMenuItemRecord,
  DemoScheduleRecord,
  DemoSellingPointRecord,
  DemoVendorRecord,
} from '../types/domain';
import {
  filterDiscoveryCandidates,
  recommendFoodSession,
  revealSurpriseVendor,
  type DiscoveryCandidate,
  type DiscoveryDataset,
  type DiscoveryMode,
  type ExposureHistoryMap,
  type ExposureHistoryRecord,
  type FoodSessionFilters,
  type RecommendedVendorEntry,
} from './fair-discovery';

const FOOD_SESSION_STORAGE_KEY = 'goc_an_ngon_demo_food_session_v3';
const SURPRISE_SESSION_STORAGE_KEY = 'goc_an_ngon_demo_surprise_session_v3';
const LOCAL_SUBMISSIONS_STORAGE_KEY = 'goc_an_ngon_demo_local_submissions_v3';

export interface DemoFieldSurveyRecord {
  id: string;
  vendor_id: string;
  survey_at: string;
  reviewer_id: string;
  legal_review_status: string;
  observations: Record<string, string>;
  source_by_field: Record<string, string>;
  is_demo: boolean;
}

export interface PersistedFoodSessionState {
  sessionId: string;
  filters: FoodSessionFilters;
  eligibleCount: number;
  results: RecommendedVendorEntry[];
  createdAt: string;
}

export interface PersistedSurpriseSessionState {
  sessionId: string;
  filters: FoodSessionFilters;
  eligibleCount: number;
  reveals: RecommendedVendorEntry[];
  createdAt: string;
}

export interface LocalDemoFeedbackSubmission {
  id: string;
  vendorId: string;
  vendorName: string;
  purchased: 'yes' | 'no';
  firstDiscovery: 'yes' | 'no' | 'unknown';
  infoAccuracy: 'accurate' | 'minor_diff' | 'inaccurate';
  rating: number | null;
  comment: string;
  submittedAt: string;
}

export type LocalDemoReportCategory =
  | 'wrong_info'
  | 'closed_today'
  | 'relocated'
  | 'not_found'
  | 'hygiene'
  | 'suspected_illness';

export interface LocalDemoReportSubmission {
  id: string;
  vendorId: string;
  vendorName: string;
  category: LocalDemoReportCategory;
  summary: string;
  suggestedLocationNote?: string;
  moderationStatus?: 'pending_review';
  submittedAt: string;
  precautionarySuppressDemo: boolean;
}

export type LocalDemoSubmissionEntry =
  | { kind: 'feedback'; payload: LocalDemoFeedbackSubmission }
  | { kind: 'report'; payload: LocalDemoReportSubmission };

export function getDemoDataset(): DiscoveryDataset {
  return {
    vendors: vendorsRaw as DemoVendorRecord[],
    menu_items: menuItemsRaw as DemoMenuItemRecord[],
    selling_points: sellingPointsRaw as DemoSellingPointRecord[],
    schedules: schedulesRaw as DemoScheduleRecord[],
    vendor_consents: consentsRaw as DemoConsentRecord[],
    context: contextRaw as DemoContext,
  };
}

export function getDefaultDemoFilters(): FoodSessionFilters {
  return { ...(defaultFiltersRaw as FoodSessionFilters) };
}

export function getDemoExposureHistory(mode: DiscoveryMode): ExposureHistoryMap {
  const map: ExposureHistoryMap = {};
  for (const row of exposureHistoryRaw as ExposureHistoryRecord[]) {
    if (row.mode === mode) {
      map[row.vendor_id] = {
        eligibleSessions: row.eligible_sessions,
        displayedSessions: row.displayed_sessions,
      };
    }
  }
  return map;
}

export function getPublicFieldProvenance(vendorId: string): {
  surveyAt: string;
  sourceByField: Record<string, string>;
} | null {
  const found = (fieldSurveysRaw as DemoFieldSurveyRecord[]).find(
    (item) => item.vendor_id === vendorId
  );
  if (!found) return null;
  // Explicit safe projection: excludes reviewer_id and private internal observations
  return {
    surveyAt: found.survey_at,
    sourceByField: found.source_by_field,
  };
}

function generateSessionId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10);
  return `${prefix}-${Date.now().toString(36)}-${rand}`;
}

export function runDemoFoodSession(
  filters: FoodSessionFilters,
  existingSessionId?: string
): PersistedFoodSessionState {
  const dataset = getDemoDataset();
  const history = getDemoExposureHistory('food');
  const sessionId = existingSessionId ?? generateSessionId('food-demo');
  const candidates = filterDiscoveryCandidates(filters, dataset);
  const results = recommendFoodSession(candidates, history, sessionId);

  const state: PersistedFoodSessionState = {
    sessionId,
    filters,
    eligibleCount: candidates.length,
    results,
    createdAt: new Date().toISOString(),
  };

  try {
    window.sessionStorage.setItem(FOOD_SESSION_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors in restricted frames
  }

  return state;
}

export function loadDemoFoodSession(): PersistedFoodSessionState | null {
  try {
    const raw = window.sessionStorage.getItem(FOOD_SESSION_STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as PersistedFoodSessionState;
  } catch {
    return null;
  }
}

export function saveFoodSessionDraftFilters(filters: FoodSessionFilters): void {
  try {
    const existing = loadDemoFoodSession();
    const updated: PersistedFoodSessionState = existing
      ? { ...existing, filters }
      : {
          sessionId: generateSessionId('food-draft'),
          filters,
          eligibleCount: 0,
          results: [],
          createdAt: new Date().toISOString(),
        };
    window.sessionStorage.setItem(FOOD_SESSION_STORAGE_KEY, JSON.stringify(updated));
  } catch {
    // Ignore storage errors
  }
}

export function loadDemoSurpriseSession(): PersistedSurpriseSessionState | null {
  try {
    const raw = window.sessionStorage.getItem(SURPRISE_SESSION_STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as PersistedSurpriseSessionState;
  } catch {
    return null;
  }
}

export function saveDemoSurpriseSession(state: PersistedSurpriseSessionState | null): void {
  try {
    if (!state) {
      window.sessionStorage.removeItem(SURPRISE_SESSION_STORAGE_KEY);
      return;
    }
    window.sessionStorage.setItem(SURPRISE_SESSION_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage errors
  }
}

export function startOrRerollDemoSurprise(
  filters: FoodSessionFilters,
  existing: PersistedSurpriseSessionState | null,
  draw = Math.random()
): { state: PersistedSurpriseSessionState; latestReveal: RecommendedVendorEntry | null } {
  const dataset = getDemoDataset();
  const history = getDemoExposureHistory('surprise');
  const candidates = filterDiscoveryCandidates(filters, dataset);

  const isSameSession = existing !== null;
  const sessionId = isSameSession ? existing.sessionId : generateSessionId('surprise-demo');
  const priorReveals = isSameSession ? existing.reveals : [];
  const seenVendorIds = priorReveals.map((r) => r.vendorId);

  const nextReveal = revealSurpriseVendor(candidates, history, seenVendorIds, draw);
  const reveals = nextReveal ? [...priorReveals, nextReveal] : priorReveals;

  const state: PersistedSurpriseSessionState = {
    sessionId,
    filters,
    eligibleCount: candidates.length,
    reveals,
    createdAt: isSameSession ? existing.createdAt : new Date().toISOString(),
  };

  saveDemoSurpriseSession(state);
  return { state, latestReveal: nextReveal };
}

export function getCandidateMatchDetails(candidate: DiscoveryCandidate): {
  vendor: DemoVendorRecord | undefined;
  item: DemoMenuItemRecord | undefined;
  point: DemoSellingPointRecord | undefined;
} {
  const dataset = getDemoDataset();
  return {
    vendor: dataset.vendors.find((v) => v.id === candidate.vendorId),
    item: dataset.menu_items.find((m) => m.id === candidate.itemId),
    point: dataset.selling_points.find((p) => p.id === candidate.pointId),
  };
}

export function getLocalDemoSubmissions(): LocalDemoSubmissionEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.sessionStorage.getItem(LOCAL_SUBMISSIONS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as LocalDemoSubmissionEntry[]) : [];
  } catch {
    return [];
  }
}

export function getLocalReportsForVendor(vendorId: string): LocalDemoReportSubmission[] {
  return getLocalDemoSubmissions()
    .filter(
      (entry): entry is { kind: 'report'; payload: LocalDemoReportSubmission } =>
        entry.kind === 'report' && entry.payload.vendorId === vendorId
    )
    .map((entry) => entry.payload);
}

export function recordLocalDemoSubmission(entry: LocalDemoSubmissionEntry): void {
  try {
    const list = getLocalDemoSubmissions();
    list.unshift(entry);
    window.sessionStorage.setItem(LOCAL_SUBMISSIONS_STORAGE_KEY, JSON.stringify(list.slice(0, 30)));
  } catch {
    // Ignore storage errors
  }
}
