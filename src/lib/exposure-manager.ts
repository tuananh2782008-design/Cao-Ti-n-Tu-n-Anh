import type { DiscoveryMode } from './fair-discovery';

/* ============================================================================
 * GÓC ĂN NGON — Phase 3B Exposure Management & Idempotent Event Store (V3.4)
 *
 * Aligns with V3.0 D05, D06, D11 & Phase 3 Sections 10, 15, 22, 23:
 * - Strictly separates 6 distinct lifecycle events:
 *   1. eligible_opportunity  (increments N once per session+mode+vendor)
 *   2. selected              (records algorithm choice + lastGeneratedAt; does NOT increment I)
 *   3. presented             (UI rendered card into DOM; does NOT increment I)
 *   4. impression            (actual viewport view >= 50% visible for >= 1000ms -> increments I)
 *   5. profile_view          (user opened vendor profile; analytics handoff only)
 *   6. direction_click       (user clicked map/location action; analytics handoff only)
 * - Idempotency key prevents double counting on re-render, double click, refresh, or retry.
 * - Sanitizes corrupt/negative/impossible history (I > N) without crashing or leaking manipulation.
 * - Demo browser adapter stores locally in localStorage (single browser only, no fingerprinting,
 *   no login required, explicit reset supported, never claims global/production exposure tracking).
 * ============================================================================ */

export type ExposureEventType =
  | 'eligible_opportunity'
  | 'selected'
  | 'presented'
  | 'impression'
  | 'profile_view'
  | 'direction_click';

export interface ExposureEvent {
  eventId: string;
  idempotencyKey: string;
  sessionId: string;
  mode: DiscoveryMode;
  vendorId: string;
  type: ExposureEventType;
  timestamp: string;
  /** Required for 'impression' events per D11: >= 0.5 visible ratio & >= 1000ms dwell */
  visibilityRatio?: number;
  dwellMs?: number;
  /** Optional metadata for Phase 6 Analytics handoff */
  rank?: number;
  relevanceScore?: number;
}

export interface VendorExposureState {
  vendorId: string;
  mode: DiscoveryMode;
  eligibleSessions: number; // N
  displayedSessions: number; // I (actual qualified impressions)
  selectedCount: number;
  presentedCount: number;
  profileViewCount: number;
  directionClickCount: number;
  lastGeneratedAt: string | null;
  lastImpressionAt: string | null;
  isColdStart: boolean;
}

export interface ExposureRecordResult {
  accepted: boolean;
  deduplicated: boolean;
  rejectedReason?:
    | 'INVALID_EVENT_FIELDS'
    | 'IMPRESSION_THRESHOLD_NOT_MET'
    | 'DUPLICATE_IDEMPOTENCY_KEY';
  event?: ExposureEvent;
}

export interface ExposureStorageCapabilities {
  adapterId: string;
  storageScope: 'in_memory_test' | 'local_browser_only';
  persistsAcrossReload: boolean;
  sharedAcrossBrowserSessions: boolean;
  sharedAcrossDevices: boolean;
  requiresLogin: boolean;
  usesDeviceFingerprinting: boolean;
  limitationsNote: string;
}

export interface ExposureDataProvider {
  readonly capabilities: ExposureStorageCapabilities;
  getExposure(vendorId: string, mode: DiscoveryMode): VendorExposureState;
  getAllExposureStates(mode?: DiscoveryMode): VendorExposureState[];
  recordEvent(input: {
    sessionId: string;
    mode: DiscoveryMode;
    vendorId: string;
    type: ExposureEventType;
    timestamp?: string;
    visibilityRatio?: number;
    dwellMs?: number;
    rank?: number;
    relevanceScore?: number;
  }): ExposureRecordResult;
  getEventLog(): readonly ExposureEvent[];
  getAnomalyLog(): readonly string[];
  reset(): void;
}

export const IMPRESSION_MIN_VISIBILITY_RATIO = 0.5;
export const IMPRESSION_MIN_DWELL_MS = 1000;
export const DEMO_EXPOSURE_STORAGE_KEY = 'goc_an_ngon_phase3_exposure_demo_v1';
export const INTERNAL_PREVIEW_EXPOSURE_STORAGE_KEY =
  'goc_an_ngon_phase5_exposure_internal_preview_memory_only';

export function buildExposureIdempotencyKey(
  sessionId: string,
  mode: DiscoveryMode,
  type: ExposureEventType,
  vendorId: string
): string {
  return `${sessionId}::${mode}::${type}::${vendorId}`;
}

export function buildExposureStorageKey(vendorId: string, mode: DiscoveryMode): string {
  return `${mode}::${vendorId}`;
}

/**
 * Sanitizes potentially missing or corrupt historical exposure counts safely (Section 15 / 17H).
 * Guarantees integer N >= 0, integer I >= 0, and I <= N so E = (I+2)/(N+4) stays in (0, 1).
 */
export function sanitizeExposureCounts(
  rawN: unknown,
  rawI: unknown,
  vendorId = '(unknown)'
): { eligibleSessions: number; displayedSessions: number; anomaly: string | null } {
  const numN = typeof rawN === 'number' && Number.isFinite(rawN) ? Math.floor(rawN) : NaN;
  const numI = typeof rawI === 'number' && Number.isFinite(rawI) ? Math.floor(rawI) : NaN;

  if (Number.isNaN(numN) || Number.isNaN(numI)) {
    return {
      eligibleSessions: 0,
      displayedSessions: 0,
      anomaly: `Missing or non-numeric exposure history for ${vendorId}; defaulted to cold-start prior (N=0, I=0).`,
    };
  }

  if (numN < 0 || numI < 0) {
    return {
      eligibleSessions: Math.max(0, numN),
      displayedSessions: Math.min(Math.max(0, numN), Math.max(0, numI)),
      anomaly: `Negative exposure history (N=${numN}, I=${numI}) clamped for ${vendorId}.`,
    };
  }

  if (numI > numN) {
    return {
      eligibleSessions: numN,
      displayedSessions: numN,
      anomaly: `Inconsistent exposure history (I=${numI} > N=${numN}) clamped to I=N for ${vendorId}.`,
    };
  }

  return { eligibleSessions: numN, displayedSessions: numI, anomaly: null };
}

/**
 * Approved V3.0 Smoothed Exposure Rate (D05):
 * E = (I + 2) / (N + 4)
 * Cold-start vendor (N=0, I=0) gets neutral prior E = 2/4 = 0.500.
 */
export function computeSmoothedExposureRate(
  eligibleSessions: number,
  displayedSessions: number
): number {
  const safe = sanitizeExposureCounts(eligibleSessions, displayedSessions);
  return (safe.displayedSessions + 2) / (safe.eligibleSessions + 4);
}

/**
 * Approved V3.0 Surprise Me Weight (D05):
 * Weight = 0.2 + 0.8 * (1 - E)
 */
export function computeSurpriseFairnessWeight(exposureRate: number): number {
  const clampedE = Math.min(1, Math.max(0, exposureRate));
  return 0.2 + 0.8 * (1 - clampedE);
}

interface PersistedExposurePayload {
  version: 1;
  states: Record<string, VendorExposureState>;
  dedupeKeys: string[];
  events: ExposureEvent[];
}

function createDefaultState(vendorId: string, mode: DiscoveryMode): VendorExposureState {
  return {
    vendorId,
    mode,
    eligibleSessions: 0,
    displayedSessions: 0,
    selectedCount: 0,
    presentedCount: 0,
    profileViewCount: 0,
    directionClickCount: 0,
    lastGeneratedAt: null,
    lastImpressionAt: null,
    isColdStart: true,
  };
}

export interface InitialExposureSeed {
  vendorId: string;
  mode: DiscoveryMode;
  eligibleSessions: number;
  displayedSessions: number;
  lastGeneratedAt?: string | null;
}

export function createMemoryExposureProvider(
  initialSeeds: readonly InitialExposureSeed[] = [],
  options?: {
    adapterId?: string;
    storageScope?: 'in_memory_test' | 'local_browser_only';
    onPersist?: (payload: PersistedExposurePayload) => void;
    initialPayload?: PersistedExposurePayload | null;
  }
): ExposureDataProvider {
  const states = new Map<string, VendorExposureState>();
  const dedupeKeys = new Set<string>();
  const events: ExposureEvent[] = [];
  const anomalies: string[] = [];

  const hydrateFromSeeds = () => {
    for (const seed of initialSeeds) {
      const safe = sanitizeExposureCounts(
        seed.eligibleSessions,
        seed.displayedSessions,
        seed.vendorId
      );
      if (safe.anomaly) anomalies.push(safe.anomaly);
      const key = buildExposureStorageKey(seed.vendorId, seed.mode);
      states.set(key, {
        vendorId: seed.vendorId,
        mode: seed.mode,
        eligibleSessions: safe.eligibleSessions,
        displayedSessions: safe.displayedSessions,
        selectedCount: safe.displayedSessions,
        presentedCount: safe.displayedSessions,
        profileViewCount: 0,
        directionClickCount: 0,
        lastGeneratedAt: seed.lastGeneratedAt ?? null,
        lastImpressionAt: null,
        isColdStart: safe.eligibleSessions === 0 && safe.displayedSessions === 0,
      });
    }
  };

  hydrateFromSeeds();

  if (options?.initialPayload && options.initialPayload.version === 1) {
    for (const [key, rawState] of Object.entries(options.initialPayload.states)) {
      const safe = sanitizeExposureCounts(
        rawState.eligibleSessions,
        rawState.displayedSessions,
        rawState.vendorId
      );
      if (safe.anomaly) anomalies.push(safe.anomaly);
      states.set(key, {
        ...createDefaultState(rawState.vendorId, rawState.mode),
        ...rawState,
        eligibleSessions: safe.eligibleSessions,
        displayedSessions: safe.displayedSessions,
        isColdStart: safe.eligibleSessions === 0 && safe.displayedSessions === 0,
      });
    }
    for (const k of options.initialPayload.dedupeKeys) {
      dedupeKeys.add(k);
    }
    for (const ev of options.initialPayload.events.slice(-400)) {
      events.push(ev);
    }
  }

  const persistIfConfigured = () => {
    if (!options?.onPersist) return;
    const statesObj: Record<string, VendorExposureState> = {};
    for (const [k, v] of states.entries()) {
      statesObj[k] = v;
    }
    options.onPersist({
      version: 1,
      states: statesObj,
      dedupeKeys: Array.from(dedupeKeys).slice(-1000),
      events: events.slice(-400),
    });
  };

  const capabilities: ExposureStorageCapabilities =
    options?.storageScope === 'local_browser_only'
      ? {
          adapterId: options.adapterId ?? 'demo-browser-local-storage',
          storageScope: 'local_browser_only',
          persistsAcrossReload: true,
          sharedAcrossBrowserSessions: true,
          sharedAcrossDevices: false,
          requiresLogin: false,
          usesDeviceFingerprinting: false,
          limitationsNote:
            'Chế độ demo lưu lịch sử Exposure cục bộ trong localStorage của trình duyệt này (không đồng bộ liên thiết bị, không phải hệ thống đo Exposure toàn hệ thống production; có thể đặt lại bất cứ lúc nào).',
        }
      : {
          adapterId: options?.adapterId ?? 'in-memory-exposure-store',
          storageScope: 'in_memory_test',
          persistsAcrossReload: false,
          sharedAcrossBrowserSessions: false,
          sharedAcrossDevices: false,
          requiresLogin: false,
          usesDeviceFingerprinting: false,
          limitationsNote:
            'Lưu trong bộ nhớ RAM phục vụ kiểm thử đơn vị và mô phỏng Fairness Simulation.',
        };

  return {
    capabilities,

    getExposure(vendorId: string, mode: DiscoveryMode): VendorExposureState {
      const key = buildExposureStorageKey(vendorId, mode);
      const existing = states.get(key);
      if (!existing) {
        return createDefaultState(vendorId, mode);
      }
      return { ...existing };
    },

    getAllExposureStates(mode?: DiscoveryMode): VendorExposureState[] {
      const all = Array.from(states.values());
      return mode ? all.filter((s) => s.mode === mode).map((s) => ({ ...s })) : all.map((s) => ({ ...s }));
    },

    recordEvent(input): ExposureRecordResult {
      const sessionId = input.sessionId?.trim();
      const vendorId = input.vendorId?.trim();
      if (!sessionId || !vendorId) {
        return {
          accepted: false,
          deduplicated: false,
          rejectedReason: 'INVALID_EVENT_FIELDS',
        };
      }

      // Enforce D11 impression qualification strictly: >= 50% visible & >= 1000ms dwell
      if (input.type === 'impression') {
        const ratio = input.visibilityRatio ?? 0;
        const dwell = input.dwellMs ?? 0;
        if (ratio < IMPRESSION_MIN_VISIBILITY_RATIO || dwell < IMPRESSION_MIN_DWELL_MS) {
          return {
            accepted: false,
            deduplicated: false,
            rejectedReason: 'IMPRESSION_THRESHOLD_NOT_MET',
          };
        }
      }

      const idempotencyKey = buildExposureIdempotencyKey(
        sessionId,
        input.mode,
        input.type,
        vendorId
      );
      if (dedupeKeys.has(idempotencyKey)) {
        return {
          accepted: false,
          deduplicated: true,
          rejectedReason: 'DUPLICATE_IDEMPOTENCY_KEY',
        };
      }

      const timestamp = input.timestamp ?? new Date().toISOString();
      const event: ExposureEvent = {
        eventId: `exp-${events.length + 1}-${idempotencyKey}`,
        idempotencyKey,
        sessionId,
        mode: input.mode,
        vendorId,
        type: input.type,
        timestamp,
        visibilityRatio: input.visibilityRatio,
        dwellMs: input.dwellMs,
        rank: input.rank,
        relevanceScore: input.relevanceScore,
      };

      dedupeKeys.add(idempotencyKey);
      events.push(event);

      const storageKey = buildExposureStorageKey(vendorId, input.mode);
      const current = states.get(storageKey) ?? createDefaultState(vendorId, input.mode);
      const next: VendorExposureState = { ...current };

      switch (input.type) {
        case 'eligible_opportunity':
          next.eligibleSessions += 1;
          next.isColdStart = false;
          break;
        case 'selected':
          next.selectedCount += 1;
          next.lastGeneratedAt = timestamp;
          break;
        case 'presented':
          next.presentedCount += 1;
          break;
        case 'impression':
          // Maintain strict invariant I <= N even if an eligible_opportunity was missed
          if (next.eligibleSessions < next.displayedSessions + 1) {
            next.eligibleSessions = next.displayedSessions + 1;
            anomalies.push(
              `Impression recorded before eligible_opportunity for ${vendorId} (${input.mode}); reconciled N=${next.eligibleSessions} to preserve I <= N.`
            );
          }
          next.displayedSessions += 1;
          next.lastImpressionAt = timestamp;
          next.isColdStart = false;
          break;
        case 'profile_view':
          next.profileViewCount += 1;
          break;
        case 'direction_click':
          next.directionClickCount += 1;
          break;
      }

      states.set(storageKey, next);
      persistIfConfigured();

      return {
        accepted: true,
        deduplicated: false,
        event,
      };
    },

    getEventLog(): readonly ExposureEvent[] {
      return events;
    },

    getAnomalyLog(): readonly string[] {
      return anomalies;
    },

    reset(): void {
      states.clear();
      dedupeKeys.clear();
      events.length = 0;
      anomalies.length = 0;
      hydrateFromSeeds();
      persistIfConfigured();
    },
  };
}

let cachedBrowserProvider: ExposureDataProvider | null = null;

/**
 * Returns a singleton browser localStorage-backed demo ExposureDataProvider.
 * Falls back gracefully to an in-memory provider in SSR / Node test environments.
 */
export function getDemoBrowserExposureProvider(): ExposureDataProvider {
  if (cachedBrowserProvider) return cachedBrowserProvider;

  let initialPayload: PersistedExposurePayload | null = null;
  if (typeof window !== 'undefined') {
    try {
      const raw = window.localStorage.getItem(DEMO_EXPOSURE_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as PersistedExposurePayload;
        if (parsed && parsed.version === 1 && parsed.states) {
          initialPayload = parsed;
        }
      }
    } catch {
      initialPayload = null;
    }
  }

  cachedBrowserProvider = createMemoryExposureProvider([], {
    adapterId: 'demo-browser-local-storage',
    storageScope: typeof window !== 'undefined' ? 'local_browser_only' : 'in_memory_test',
    initialPayload,
    onPersist: (payload) => {
      if (typeof window === 'undefined') return;
      try {
        window.localStorage.setItem(DEMO_EXPOSURE_STORAGE_KEY, JSON.stringify(payload));
      } catch {
        // Ignore storage quota / private-browsing errors
      }
    },
  });

  return cachedBrowserProvider;
}

let cachedInternalPreviewProvider: ExposureDataProvider | null = null;

/**
 * Strictly isolated in-memory ExposureDataProvider for Internal Preview Mode (127 Candidate DB).
 * - Never reads or writes DEMO_EXPOSURE_STORAGE_KEY.
 * - Never writes Candidate DB vendor IDs to localStorage/sessionStorage.
 * - Never touches Real Pilot / Production exposure data.
 */
export function getInternalPreviewExposureProvider(): ExposureDataProvider {
  if (cachedInternalPreviewProvider) return cachedInternalPreviewProvider;

  cachedInternalPreviewProvider = createMemoryExposureProvider([], {
    adapterId: 'internal-preview-isolated-memory',
    storageScope: 'in_memory_test',
  });

  return cachedInternalPreviewProvider;
}

export function resetInternalPreviewExposureProvider(): void {
  if (cachedInternalPreviewProvider) {
    cachedInternalPreviewProvider.reset();
  }
  cachedInternalPreviewProvider = null;
}
