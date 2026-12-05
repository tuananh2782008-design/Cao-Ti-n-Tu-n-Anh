import crypto from 'node:crypto';
import type { LocalPhase5Database } from './db-store';
import {
  ANALYTICS_EVENT_REGISTRY,
  ANALYTICS_SCHEMA_VERSION,
  HUMAN_VALID_ORIGINS,
  VALID_ANALYTICS_EVENT_TYPES,
  VALID_CATALOG_MODES,
  VALID_EVENT_ORIGINS,
  isOperationalEvent,
  sanitizeEventMetadata,
  type AnalyticsCatalogMode,
  type AnalyticsDiscoveryMethod,
  type AnalyticsEnvironment,
  type AnalyticsEventOrigin,
  type AnalyticsEventType,
} from '../src/lib/analytics-registry';
import {
  LOW_SAMPLE_WARNING_THRESHOLD,
  METRIC_DICTIONARY,
  METRIC_DICTIONARY_VERSION,
  SOCIAL_IMPACT_EVIDENCE_LADDER,
  computeIQR,
  computeJainsFairnessIndex,
  computeMean,
  computeMedian,
  computeSafeGini,
  computeSafeTopKShare,
  computeStdDev,
  evaluateVendorExposureIntegrity,
  safePercent,
  safeRate,
  type ProductKpiReconciliationRow,
  type VendorExposureEvaluation,
} from '../src/lib/analytics-metrics';
import {
  IMPRESSION_MIN_DWELL_MS,
  IMPRESSION_MIN_VISIBILITY_RATIO,
} from '../src/lib/exposure-manager';
import { SYNTHETIC_DEMO_PLACES } from '../src/lib/synthetic-demo-catalog';

export interface AnalyticsQueryFilters {
  from?: string;
  to?: string;
  catalogMode: 'public_demo' | 'internal_preview' | 'all';
  originScope: 'human_valid' | 'staff_test' | 'automated_test' | 'synthetic_simulation' | 'all_non_sim';
  discoveryMethod?: AnalyticsDiscoveryMethod | 'all';
  categoryId?: string;
  zoneCode?: string;
  researchCohort?: string;
}

export interface CreateAnalyticsSessionInput {
  sessionId?: string;
  journeyId: string;
  catalogMode: AnalyticsCatalogMode;
  eventOrigin: AnalyticsEventOrigin;
  discoveryMethod: 'food_session' | 'surprise_me' | 'explore_map' | 'direct';
  environment?: AnalyticsEnvironment;
  status?: 'active' | 'ok' | 'empty' | 'failed';
  eligibleVendorIds: string[];
  generatedVendorIds: string[];
  filters?: Record<string, unknown>;
  processingMs?: number | null;
  searchToResultMs?: number | null;
  researchCohort?: string | null;
  ttlSeconds?: number;
  nowIso?: string;
}

export interface RecordAnalyticsEventInput {
  eventId?: string;
  eventType: AnalyticsEventType;
  occurredAt?: string;
  journeyId?: string | null;
  sessionId?: string | null;
  recommendationId?: string | null;
  catalogMode: AnalyticsCatalogMode;
  eventOrigin: AnalyticsEventOrigin;
  discoveryMethod: AnalyticsDiscoveryMethod;
  environment?: AnalyticsEnvironment;
  vendorId?: string | null;
  candidateVendorId?: string | null;
  locationId?: string | null;
  idempotencyKey?: string | null;
  metadata?: Record<string, unknown>;
  nowIso?: string;
}

export interface RecordAnalyticsEventResult {
  accepted: boolean;
  duplicate: boolean;
  eventId: string | null;
  idempotencyKey: string;
  reason?: string;
  httpStatus: number;
}

export interface VoluntaryFeedbackInput {
  sessionId?: string | null;
  catalogMode: AnalyticsCatalogMode;
  eventOrigin: AnalyticsEventOrigin;
  vendorId?: string | null;
  candidateVendorId?: string | null;
  foundSuitable?: 'yes' | 'no' | 'skip' | null;
  decisionSeconds?: number | null;
  firstDiscovery: 'yes' | 'no' | 'unknown' | 'skip';
  infoHelpful: 'accurate' | 'minor_diff' | 'inaccurate' | 'skip';
  openedMaps?: 'yes' | 'no' | 'skip' | null;
  selfReportedVisit: 'yes' | 'no' | 'skip';
  selfReportedPurchase: 'yes' | 'no' | 'skip';
  satisfactionScore?: number | null;
  comment?: string;
}

export interface UxResearchRecordInput {
  participantCode: string;
  cohort?: string;
  taskId: string;
  method: 'current_behavior' | 'goc_an_ngon';
  taskOrder: 'AB' | 'BA';
  durationSeconds?: number | null;
  completionStatus: 'completed' | 'failed' | 'timeout';
  constraintSatisfied: boolean;
  easeOfUse?: number | null;
  confidenceScore?: number | null;
  satisfactionScore?: number | null;
  firstDiscovery?: 'yes' | 'no' | 'unknown';
  notes?: string;
}

const DEMO_VENDOR_ID_SET = new Set(SYNTHETIC_DEMO_PLACES.map((p) => p.id));
const DEMO_VENDOR_NAME_MAP = new Map(SYNTHETIC_DEMO_PLACES.map((p) => [p.id, p.name]));

const MAX_DATE_RANGE_DAYS = 366;
const DEFAULT_SESSION_TTL_SECONDS = 4 * 60 * 60; // 4 hours

function parseSafeJson<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function resolveOriginList(scope: AnalyticsQueryFilters['originScope']): AnalyticsEventOrigin[] {
  switch (scope) {
    case 'human_valid':
      return [...HUMAN_VALID_ORIGINS];
    case 'staff_test':
      return ['staff_test'];
    case 'automated_test':
      return ['automated_test'];
    case 'synthetic_simulation':
      return ['synthetic_simulation'];
    case 'all_non_sim':
      return ['human_demo_test', 'human_usage', 'staff_test'];
  }
}

export class AnalyticsRepository {
  private readonly store: LocalPhase5Database;

  constructor(store: LocalPhase5Database) {
    this.store = store;
  }

  private getValidCandidateIdSet(): Set<string> {
    const rows = this.store.db
      .prepare(`SELECT id, normalized_slug, source_external_id FROM candidate_vendors`)
      .all() as Array<{ id: string; normalized_slug: string; source_external_id: string }>;
    const set = new Set<string>();
    for (const r of rows) {
      set.add(r.id);
      set.add(r.normalized_slug);
      set.add(r.source_external_id);
    }
    return set;
  }

  private getCandidateNameMap(): Map<string, string> {
    const rows = this.store.db
      .prepare(`SELECT id, normalized_slug, source_external_id, normalized_name FROM candidate_vendors`)
      .all() as Array<{
      id: string;
      normalized_slug: string;
      source_external_id: string;
      normalized_name: string;
    }>;
    const map = new Map<string, string>();
    for (const r of rows) {
      map.set(r.id, r.normalized_name);
      map.set(r.normalized_slug, r.normalized_name);
      map.set(r.source_external_id, r.normalized_name);
    }
    return map;
  }

  private isVendorValidForCatalogMode(
    catalogMode: AnalyticsCatalogMode,
    vendorId: string | null,
    candidateVendorId: string | null
  ): { ok: boolean; reason?: string } {
    if (vendorId && candidateVendorId) {
      return { ok: false, reason: 'Không được đồng thời truyền cả vendor_id và candidate_vendor_id (XOR violation).' };
    }
    if (catalogMode === 'public_demo') {
      if (candidateVendorId) {
        return { ok: false, reason: 'Public Demo không được ghi nhận candidate_vendor_id nội bộ.' };
      }
      if (!vendorId) return { ok: true };
      if (DEMO_VENDOR_ID_SET.has(vendorId)) return { ok: true };
      // Also allow synthetic fixture IDs in automated_test/demo only if prefixed with demo-
      if (vendorId.startsWith('demo-')) return { ok: true };
      return { ok: false, reason: `Vendor "${vendorId}" không thuộc danh mục Public Demo.` };
    }
    if (catalogMode === 'internal_preview') {
      if (vendorId) {
        return {
          ok: false,
          reason: 'Internal Preview phải sử dụng candidate_vendor_id riêng biệt, không dùng vendor_id công khai.',
        };
      }
      if (!candidateVendorId) return { ok: true };
      const validSet = this.getValidCandidateIdSet();
      if (!validSet.has(candidateVendorId)) {
        return { ok: false, reason: `Candidate "${candidateVendorId}" không tồn tại trong Candidate Database.` };
      }
      return { ok: true };
    }
    // real_pilot is locked
    return { ok: false, reason: 'Chế độ real_pilot chưa được kích hoạt trong phạm vi Functional MVP Demo.' };
  }

  /**
   * Registers or updates a discovery session (Food Session / Surprise Me) on server
   * with authoritative eligible pool and generated vendor list inside a SQLite transaction.
   */
  public registerSession(input: CreateAnalyticsSessionInput): {
    ok: boolean;
    sessionId: string;
    expiresAt: string;
    reason?: string;
    httpStatus: number;
  } {
    if (!VALID_CATALOG_MODES.includes(input.catalogMode)) {
      return { ok: false, sessionId: '', expiresAt: '', reason: 'Invalid catalog_mode.', httpStatus: 400 };
    }
    if (input.catalogMode === 'real_pilot') {
      return { ok: false, sessionId: '', expiresAt: '', reason: 'real_pilot chưa kích hoạt.', httpStatus: 403 };
    }
    if (!VALID_EVENT_ORIGINS.includes(input.eventOrigin)) {
      return { ok: false, sessionId: '', expiresAt: '', reason: 'Invalid event_origin.', httpStatus: 400 };
    }

    const nowIso = input.nowIso ?? new Date().toISOString();
    const nowMs = Date.parse(nowIso);
    const ttlSec = Math.max(1, Math.min(86400, input.ttlSeconds ?? DEFAULT_SESSION_TTL_SECONDS));
    const expiresAt = new Date(nowMs + ttlSec * 1000).toISOString();
    const sessionId =
      input.sessionId?.trim().slice(0, 100) ||
      `sess-${input.discoveryMethod}-${crypto.randomUUID().slice(0, 12)}`;
    const journeyId =
      input.journeyId?.trim().slice(0, 100) || `jrny-${crypto.randomUUID().slice(0, 12)}`;

    const uniqueEligible = Array.from(new Set(input.eligibleVendorIds.filter(Boolean)));
    const uniqueGenerated = Array.from(new Set(input.generatedVendorIds.filter(Boolean)));

    // Validate generated subset of eligible
    const eligibleSet = new Set(uniqueEligible);
    for (const genId of uniqueGenerated) {
      if (!eligibleSet.has(genId)) {
        return {
          ok: false,
          sessionId,
          expiresAt,
          reason: `Generated vendor "${genId}" không nằm trong Eligible Pool.`,
          httpStatus: 400,
        };
      }
    }

    // Validate vendor identities belong to the declared catalogMode
    for (const id of uniqueEligible) {
      const check =
        input.catalogMode === 'internal_preview'
          ? this.isVendorValidForCatalogMode(input.catalogMode, null, id)
          : this.isVendorValidForCatalogMode(input.catalogMode, id, null);
      if (!check.ok) {
        return { ok: false, sessionId, expiresAt, reason: check.reason, httpStatus: 400 };
      }
    }

    const status =
      input.status ?? (uniqueEligible.length === 0 ? 'empty' : uniqueGenerated.length > 0 ? 'ok' : 'active');
    const safeFilters = this.sanitizeSessionFilters(input.filters);

    this.store.db.exec('BEGIN IMMEDIATE');
    try {
      const existing = this.store.db
        .prepare(`SELECT session_id, catalog_mode, event_origin, eligible_vendor_ids_json, generated_vendor_ids_json, expires_at FROM analytics_sessions WHERE session_id = ?`)
        .get(sessionId) as
        | {
            session_id: string;
            catalog_mode: string;
            event_origin: string;
            eligible_vendor_ids_json: string;
            generated_vendor_ids_json: string;
            expires_at: string;
          }
        | undefined;

      if (existing) {
        if (existing.catalog_mode !== input.catalogMode) {
          this.store.db.exec('ROLLBACK');
          return {
            ok: false,
            sessionId,
            expiresAt: existing.expires_at,
            reason: 'Cross-mode session tampering rejected.',
            httpStatus: 403,
          };
        }
        // Merge newly revealed vendors for Surprise Me rerolls without overwriting eligible pool
        const prevGenerated = parseSafeJson<string[]>(existing.generated_vendor_ids_json, []);
        const mergedGenerated = Array.from(new Set([...prevGenerated, ...uniqueGenerated]));
        this.store.db
          .prepare(
            `UPDATE analytics_sessions
             SET generated_vendor_ids_json = ?, generated_count = ?, status = ?
             WHERE session_id = ?`
          )
          .run(JSON.stringify(mergedGenerated), mergedGenerated.length, status, sessionId);
      } else {
        this.store.db
          .prepare(
            `INSERT INTO analytics_sessions (
              session_id, journey_id, catalog_mode, event_origin, discovery_method,
              environment, status, eligible_vendor_ids_json, generated_vendor_ids_json,
              eligible_count, generated_count, filters_json, processing_ms, search_to_result_ms,
              research_cohort, started_at, expires_at, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          )
          .run(
            sessionId,
            journeyId,
            input.catalogMode,
            input.eventOrigin,
            input.discoveryMethod,
            input.environment ?? 'demo_local',
            status,
            JSON.stringify(uniqueEligible),
            JSON.stringify(uniqueGenerated),
            uniqueEligible.length,
            uniqueGenerated.length,
            JSON.stringify(safeFilters),
            input.processingMs ?? null,
            input.searchToResultMs ?? null,
            input.researchCohort?.trim().slice(0, 64) || null,
            nowIso,
            expiresAt,
            nowIso
          );
      }

      // Record canonical eligibility_calculated & recommendation_generated/surprise_revealed idempotently
      const env = input.environment ?? 'demo_local';
      const categoryId = typeof safeFilters.category === 'string' ? safeFilters.category : 'all';
      const zoneCode = typeof safeFilters.zoneId === 'string' ? safeFilters.zoneId : 'all';

      for (const vid of uniqueEligible) {
        const vendorCol = input.catalogMode === 'internal_preview' ? null : vid;
        const candCol = input.catalogMode === 'internal_preview' ? vid : null;
        const idemKey = `${input.catalogMode}:${sessionId}:eligibility_calculated:${vid}`;
        this.store.db
          .prepare(
            `INSERT OR IGNORE INTO analytics_events (
              event_id, schema_version, event_type, occurred_at, received_at,
              journey_id, session_id, recommendation_id, catalog_mode, event_origin,
              discovery_method, environment, vendor_id, candidate_vendor_id, location_id,
              idempotency_key, metadata_json
            ) VALUES (?, ?, 'eligibility_calculated', ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, NULL, ?, ?)`
          )
          .run(
            crypto.randomUUID(),
            ANALYTICS_SCHEMA_VERSION,
            nowIso,
            nowIso,
            journeyId,
            sessionId,
            input.catalogMode,
            input.eventOrigin,
            input.discoveryMethod,
            env,
            vendorCol,
            candCol,
            idemKey,
            JSON.stringify({ category_id: categoryId, zone_code: zoneCode })
          );
      }

      const genEventType: AnalyticsEventType =
        input.discoveryMethod === 'surprise_me' ? 'surprise_revealed' : 'recommendation_generated';

      uniqueGenerated.forEach((vid, idx) => {
        const vendorCol = input.catalogMode === 'internal_preview' ? null : vid;
        const candCol = input.catalogMode === 'internal_preview' ? vid : null;
        const idemKey = `${input.catalogMode}:${sessionId}:${genEventType}:${vid}`;
        const recId = `${sessionId}:rec:${vid}`;
        const meta =
          input.discoveryMethod === 'surprise_me'
            ? { reveal_number: idx + 1, category_id: categoryId, zone_code: zoneCode }
            : { rank: idx + 1, category_id: categoryId, zone_code: zoneCode };
        this.store.db
          .prepare(
            `INSERT OR IGNORE INTO analytics_events (
              event_id, schema_version, event_type, occurred_at, received_at,
              journey_id, session_id, recommendation_id, catalog_mode, event_origin,
              discovery_method, environment, vendor_id, candidate_vendor_id, location_id,
              idempotency_key, metadata_json
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?)`
          )
          .run(
            crypto.randomUUID(),
            ANALYTICS_SCHEMA_VERSION,
            genEventType,
            nowIso,
            nowIso,
            journeyId,
            sessionId,
            recId,
            input.catalogMode,
            input.eventOrigin,
            input.discoveryMethod,
            env,
            vendorCol,
            candCol,
            idemKey,
            JSON.stringify(meta)
          );
      });

      this.store.db.exec('COMMIT');
      return { ok: true, sessionId, expiresAt: existing?.expires_at ?? expiresAt, httpStatus: 201 };
    } catch (err) {
      this.store.db.exec('ROLLBACK');
      return {
        ok: false,
        sessionId,
        expiresAt,
        reason: err instanceof Error ? err.message : 'Transaction failed.',
        httpStatus: 500,
      };
    }
  }

  private sanitizeSessionFilters(raw: Record<string, unknown> | undefined): Record<string, unknown> {
    if (!raw || typeof raw !== 'object') return {};
    const out: Record<string, unknown> = {};
    const allowedKeys = [
      'category',
      'zoneId',
      'maxPriceVnd',
      'taste',
      'vegetarianOnly',
      'wideParkingOnly',
    ];
    for (const k of allowedKeys) {
      if (k in raw) {
        const val = raw[k];
        if (
          val === null ||
          typeof val === 'string' ||
          typeof val === 'number' ||
          typeof val === 'boolean'
        ) {
          out[k] = typeof val === 'string' ? val.slice(0, 64) : val;
        }
      }
    }
    return out;
  }

  /**
   * Authoritatively validates and records a single canonical analytics event inside SQLite.
   * Enforces:
   * - Allowlisted event_type & metadata (zero PII/secrets/GPS)
   * - Server-authoritative received_at
   * - Session existence, expiry, catalog_mode match, eligible/generated membership
   * - D11 Actual Impression thresholds (visibilityRatio >= 0.5 && dwellMs >= 1000)
   * - Strict idempotency_key uniqueness (safe on reload, retry, StrictMode, concurrent requests)
   */
  public recordEvent(input: RecordAnalyticsEventInput): RecordAnalyticsEventResult {
    if (!VALID_ANALYTICS_EVENT_TYPES.has(input.eventType)) {
      return {
        accepted: false,
        duplicate: false,
        eventId: null,
        idempotencyKey: '',
        reason: `Sự kiện "${String(input.eventType)}" không nằm trong Event Registry.`,
        httpStatus: 400,
      };
    }

    if (!VALID_CATALOG_MODES.includes(input.catalogMode) || input.catalogMode === 'real_pilot') {
      return {
        accepted: false,
        duplicate: false,
        eventId: null,
        idempotencyKey: '',
        reason: 'Catalog mode không hợp lệ hoặc chưa được kích hoạt.',
        httpStatus: 403,
      };
    }

    if (!VALID_EVENT_ORIGINS.includes(input.eventOrigin)) {
      return {
        accepted: false,
        duplicate: false,
        eventId: null,
        idempotencyKey: '',
        reason: 'Event origin không hợp lệ.',
        httpStatus: 400,
      };
    }

    const spec = ANALYTICS_EVENT_REGISTRY[input.eventType];
    const vendorId = input.vendorId?.trim() || null;
    const candidateVendorId = input.candidateVendorId?.trim() || null;
    const identity = vendorId ?? candidateVendorId;

    if (spec.requiresVendorIdentity && !identity) {
      return {
        accepted: false,
        duplicate: false,
        eventId: null,
        idempotencyKey: '',
        reason: `Sự kiện "${input.eventType}" yêu cầu định danh quán (vendor_id hoặc candidate_vendor_id).`,
        httpStatus: 400,
      };
    }

    const modeIdentityCheck = this.isVendorValidForCatalogMode(
      input.catalogMode,
      vendorId,
      candidateVendorId
    );
    if (!modeIdentityCheck.ok) {
      return {
        accepted: false,
        duplicate: false,
        eventId: null,
        idempotencyKey: '',
        reason: modeIdentityCheck.reason,
        httpStatus: 400,
      };
    }

    const metaCheck = sanitizeEventMetadata(input.eventType, input.metadata);
    if (!metaCheck.ok) {
      return {
        accepted: false,
        duplicate: false,
        eventId: null,
        idempotencyKey: '',
        reason: `Metadata chứa trường không được allowlist hoặc có dữ liệu nhạy cảm: ${metaCheck.rejectedKeys.join(', ')}`,
        httpStatus: 400,
      };
    }

    const receivedAt = input.nowIso ?? new Date().toISOString();
    const receivedMs = Date.parse(receivedAt);
    const occurredAt =
      input.occurredAt && !Number.isNaN(Date.parse(input.occurredAt))
        ? input.occurredAt
        : receivedAt;

    const sessionId = input.sessionId?.trim() || null;
    if (spec.requiresSession && !sessionId) {
      return {
        accepted: false,
        duplicate: false,
        eventId: null,
        idempotencyKey: '',
        reason: `Sự kiện "${input.eventType}" bắt buộc phải gắn với một session_id hợp lệ.`,
        httpStatus: 400,
      };
    }

    if (sessionId) {
      const session = this.store.db
        .prepare(
          `SELECT session_id, catalog_mode, event_origin, discovery_method, status,
                  eligible_vendor_ids_json, generated_vendor_ids_json, expires_at
           FROM analytics_sessions WHERE session_id = ?`
        )
        .get(sessionId) as
        | {
            session_id: string;
            catalog_mode: string;
            event_origin: string;
            discovery_method: string;
            status: string;
            eligible_vendor_ids_json: string;
            generated_vendor_ids_json: string;
            expires_at: string;
          }
        | undefined;

      if (!session) {
        return {
          accepted: false,
          duplicate: false,
          eventId: null,
          idempotencyKey: '',
          reason: `Session "${sessionId}" không tồn tại.`,
          httpStatus: 404,
        };
      }

      if (session.catalog_mode !== input.catalogMode) {
        return {
          accepted: false,
          duplicate: false,
          eventId: null,
          idempotencyKey: '',
          reason: `Cross-mode tampering bị từ chối (session thuộc "${session.catalog_mode}", event khai báo "${input.catalogMode}").`,
          httpStatus: 403,
        };
      }

      if (Date.parse(session.expires_at) < receivedMs) {
        return {
          accepted: false,
          duplicate: false,
          eventId: null,
          idempotencyKey: '',
          reason: `Session "${sessionId}" đã hết hạn vào ${session.expires_at}.`,
          httpStatus: 410,
        };
      }

      const eligibleIds = new Set(parseSafeJson<string[]>(session.eligible_vendor_ids_json, []));
      const generatedIds = new Set(parseSafeJson<string[]>(session.generated_vendor_ids_json, []));

      if (
        (input.eventType === 'recommendation_impression' ||
          input.eventType === 'surprise_impression') &&
        identity
      ) {
        if (!eligibleIds.has(identity)) {
          return {
            accepted: false,
            duplicate: false,
            eventId: null,
            idempotencyKey: '',
            reason: `Vendor "${identity}" không thuộc Eligible Pool của phiên "${sessionId}".`,
            httpStatus: 400,
          };
        }
        if (!generatedIds.has(identity)) {
          return {
            accepted: false,
            duplicate: false,
            eventId: null,
            idempotencyKey: '',
            reason: `Vendor "${identity}" không nằm trong tập Recommendation đã được tạo của phiên "${sessionId}".`,
            httpStatus: 400,
          };
        }

        // Enforce D11 Actual Impression Thresholds on server
        const visRatio = Number(metaCheck.sanitized.visibility_ratio ?? 0);
        const dwellMs = Number(metaCheck.sanitized.dwell_ms ?? 0);
        if (metaCheck.sanitized.tab_active === false) {
          return {
            accepted: false,
            duplicate: false,
            eventId: null,
            idempotencyKey: '',
            reason: 'Không đạt điều kiện D11: tab đang ẩn (tab_active = false).',
            httpStatus: 400,
          };
        }
        if (visRatio < IMPRESSION_MIN_VISIBILITY_RATIO) {
          return {
            accepted: false,
            duplicate: false,
            eventId: null,
            idempotencyKey: '',
            reason: `Không đạt ngưỡng hiển thị D11: visibility_ratio (${visRatio}) < ${IMPRESSION_MIN_VISIBILITY_RATIO}.`,
            httpStatus: 400,
          };
        }
        if (dwellMs < IMPRESSION_MIN_DWELL_MS) {
          return {
            accepted: false,
            duplicate: false,
            eventId: null,
            idempotencyKey: '',
            reason: `Không đạt ngưỡng thời gian liên tục D11: dwell_ms (${dwellMs}) < ${IMPRESSION_MIN_DWELL_MS}ms.`,
            httpStatus: 400,
          };
        }
      }

      if (
        (input.eventType === 'recommendation_generated' || input.eventType === 'surprise_revealed') &&
        identity &&
        !eligibleIds.has(identity)
      ) {
        return {
          accepted: false,
          duplicate: false,
          eventId: null,
          idempotencyKey: '',
          reason: `Vendor "${identity}" không thuộc Eligible Pool của phiên.`,
          httpStatus: 400,
        };
      }
    }

    // Build deterministic idempotency key according to EventRegistrySpec dedupScope
    const idempotencyKey = this.buildIdempotencyKey(input, spec.dedupScope, identity, metaCheck.sanitized);
    const eventId = input.eventId?.trim().slice(0, 80) || crypto.randomUUID();

    this.store.db.exec('BEGIN IMMEDIATE');
    try {
      const existing = this.store.db
        .prepare(`SELECT event_id FROM analytics_events WHERE idempotency_key = ? OR event_id = ?`)
        .get(idempotencyKey, eventId) as { event_id: string } | undefined;

      if (existing) {
        this.store.db.exec('COMMIT');
        return {
          accepted: false,
          duplicate: true,
          eventId: existing.event_id,
          idempotencyKey,
          reason: 'Sự kiện trùng lặp đã được khử trùng (idempotent).',
          httpStatus: 200,
        };
      }

      this.store.db
        .prepare(
          `INSERT INTO analytics_events (
            event_id, schema_version, event_type, occurred_at, received_at,
            journey_id, session_id, recommendation_id, catalog_mode, event_origin,
            discovery_method, environment, vendor_id, candidate_vendor_id, location_id,
            idempotency_key, metadata_json
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          eventId,
          ANALYTICS_SCHEMA_VERSION,
          input.eventType,
          occurredAt,
          receivedAt,
          input.journeyId?.trim().slice(0, 100) || null,
          sessionId,
          input.recommendationId?.trim().slice(0, 120) || null,
          input.catalogMode,
          input.eventOrigin,
          input.discoveryMethod,
          input.environment ?? 'demo_local',
          vendorId,
          candidateVendorId,
          input.locationId?.trim().slice(0, 80) || null,
          idempotencyKey,
          JSON.stringify(metaCheck.sanitized)
        );

      // Sync qualified impressions into legacy exposure_events for non-simulation product traffic
      if (
        (input.eventType === 'recommendation_impression' ||
          input.eventType === 'surprise_impression') &&
        sessionId &&
        identity &&
        input.eventOrigin !== 'synthetic_simulation'
      ) {
        const legacyDataMode = input.catalogMode === 'internal_preview' ? 'internal_preview' : 'demo';
        const legacyMode = input.eventType === 'surprise_impression' ? 'surprise' : 'food';
        const legacyKey = `${legacyDataMode}:${sessionId}:${legacyMode}:impression:${identity}`;
        this.store.db
          .prepare(
            `INSERT OR IGNORE INTO exposure_events (
              id, session_id, mode, event_type, vendor_id, data_mode, idempotency_key, occurred_at
            ) VALUES (?, ?, ?, 'impression', ?, ?, ?, ?)`
          )
          .run(crypto.randomUUID(), sessionId, legacyMode, identity, legacyDataMode, legacyKey, receivedAt);
      }

      this.store.db.exec('COMMIT');
      return {
        accepted: true,
        duplicate: false,
        eventId,
        idempotencyKey,
        httpStatus: 201,
      };
    } catch (err) {
      this.store.db.exec('ROLLBACK');
      return {
        accepted: false,
        duplicate: false,
        eventId: null,
        idempotencyKey,
        reason: err instanceof Error ? err.message : 'Ghi sự kiện thất bại.',
        httpStatus: 500,
      };
    }
  }

  private buildIdempotencyKey(
    input: RecordAnalyticsEventInput,
    scope: 'session_vendor' | 'session_once' | 'session_step' | 'idempotency_key',
    identity: string | null,
    sanitizedMeta: Record<string, string | number | boolean | null>
  ): string {
    if (scope === 'session_vendor' && input.sessionId && identity) {
      return `${input.catalogMode}:${input.sessionId}:${input.eventType}:${identity}`;
    }
    if (scope === 'session_once' && input.sessionId) {
      return `${input.catalogMode}:${input.sessionId}:${input.eventType}`;
    }
    if (scope === 'session_step' && input.sessionId) {
      const step = sanitizedMeta.reroll_number ?? sanitizedMeta.reveal_number ?? '1';
      return `${input.catalogMode}:${input.sessionId}:${input.eventType}:${step}`;
    }
    if (input.idempotencyKey?.trim()) {
      return input.idempotencyKey.trim().slice(0, 160);
    }
    return `${input.catalogMode}:${input.eventType}:${crypto.randomUUID()}`;
  }

  /**
   * Stores private voluntary feedback (D18) and emits corresponding self-reported E3 events
   * ONLY when the user explicitly opts in ('yes'). Never auto-records from clicks!
   */
  public recordVoluntaryFeedback(input: VoluntaryFeedbackInput): {
    ok: boolean;
    feedbackId: string | null;
    reason?: string;
    httpStatus: number;
  } {
    if (!VALID_CATALOG_MODES.includes(input.catalogMode) || input.catalogMode === 'real_pilot') {
      return { ok: false, feedbackId: null, reason: 'Catalog mode không hợp lệ.', httpStatus: 403 };
    }
    const check = this.isVendorValidForCatalogMode(
      input.catalogMode,
      input.vendorId ?? null,
      input.candidateVendorId ?? null
    );
    if (!check.ok) {
      return { ok: false, feedbackId: null, reason: check.reason, httpStatus: 400 };
    }

    const feedbackId = `fb-${crypto.randomUUID().slice(0, 12)}`;
    const nowIso = new Date().toISOString();
    const safeComment = (input.comment ?? '')
      .replace(/(Bearer\s+[A-Za-z0-9._-]+|[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}|\b0\d{9,10}\b)/gi, '[redacted]')
      .trim()
      .slice(0, 500);

    const decisionSec =
      typeof input.decisionSeconds === 'number' &&
      Number.isFinite(input.decisionSeconds) &&
      input.decisionSeconds >= 0 &&
      input.decisionSeconds <= 7200
        ? Math.round(input.decisionSeconds)
        : null;

    const satisfaction =
      typeof input.satisfactionScore === 'number' &&
      Number.isInteger(input.satisfactionScore) &&
      input.satisfactionScore >= 1 &&
      input.satisfactionScore <= 5
        ? input.satisfactionScore
        : null;

    let validSessionId: string | null = null;
    if (input.sessionId) {
      const s = this.store.db
        .prepare(`SELECT session_id FROM analytics_sessions WHERE session_id = ?`)
        .get(input.sessionId) as { session_id: string } | undefined;
      if (s) validSessionId = s.session_id;
    }

    this.store.db.exec('BEGIN IMMEDIATE');
    try {
      this.store.db
        .prepare(
          `INSERT INTO analytics_voluntary_feedback (
            feedback_id, session_id, catalog_mode, event_origin, vendor_id, candidate_vendor_id,
            found_suitable, decision_seconds, first_discovery, info_helpful, opened_maps,
            self_reported_visit, self_reported_purchase, satisfaction_score, comment_sanitized, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          feedbackId,
          validSessionId,
          input.catalogMode,
          input.eventOrigin,
          input.vendorId ?? null,
          input.candidateVendorId ?? null,
          input.foundSuitable ?? 'skip',
          decisionSec,
          input.firstDiscovery,
          input.infoHelpful,
          input.openedMaps ?? 'skip',
          input.selfReportedVisit,
          input.selfReportedPurchase,
          satisfaction,
          safeComment,
          nowIso
        );

      // Emit semantic analytics_events inside the same transaction
      const insertFeedbackEvent = (eventType: AnalyticsEventType, meta: Record<string, unknown>) => {
        this.store.db
          .prepare(
            `INSERT INTO analytics_events (
              event_id, schema_version, event_type, occurred_at, received_at,
              journey_id, session_id, recommendation_id, catalog_mode, event_origin,
              discovery_method, environment, vendor_id, candidate_vendor_id, location_id,
              idempotency_key, metadata_json
            ) VALUES (?, ?, ?, ?, ?, NULL, ?, NULL, ?, ?, 'direct', 'demo_local', ?, ?, NULL, ?, ?)`
          )
          .run(
            crypto.randomUUID(),
            ANALYTICS_SCHEMA_VERSION,
            eventType,
            nowIso,
            nowIso,
            validSessionId,
            input.catalogMode,
            input.eventOrigin,
            input.vendorId ?? null,
            input.candidateVendorId ?? null,
            `fb:${feedbackId}:${eventType}`,
            JSON.stringify(meta)
          );
      };

      insertFeedbackEvent('feedback_submitted', {
        info_accuracy: input.infoHelpful,
        first_discovery: input.firstDiscovery,
        has_satisfaction_score: satisfaction !== null,
      });

      if (input.selfReportedVisit === 'yes') {
        insertFeedbackEvent('visit_self_reported', { evidence_level: 'E3' });
      }
      if (input.selfReportedPurchase === 'yes') {
        insertFeedbackEvent('purchase_self_reported', { evidence_level: 'E3' });
      }

      this.store.db.exec('COMMIT');
      return { ok: true, feedbackId, httpStatus: 201 };
    } catch (err) {
      this.store.db.exec('ROLLBACK');
      return {
        ok: false,
        feedbackId: null,
        reason: err instanceof Error ? err.message : 'Lưu phản hồi thất bại.',
        httpStatus: 500,
      };
    }
  }

  /**
   * Inserts or updates a controlled anonymous UX research record (Section 47/48).
   */
  public upsertUxResearchRecord(
    input: UxResearchRecordInput,
    actorId: string | null
  ): { ok: boolean; recordId: string; reason?: string; httpStatus: number } {
    const code = input.participantCode.trim().toUpperCase().slice(0, 32);
    if (!/^[A-Z0-9_-]{3,32}$/.test(code)) {
      return {
        ok: false,
        recordId: '',
        reason: 'Mã người tham gia ẩn danh phải dài 3-32 ký tự (chỉ chữ, số, _, -; không dùng tên thật/email/MSSV).',
        httpStatus: 400,
      };
    }
    const taskId = input.taskId.trim().slice(0, 48);
    if (!taskId) {
      return { ok: false, recordId: '', reason: 'Thiếu mã nhiệm vụ (task_id).', httpStatus: 400 };
    }
    if (input.method !== 'current_behavior' && input.method !== 'goc_an_ngon') {
      return { ok: false, recordId: '', reason: 'Method phải là current_behavior hoặc goc_an_ngon.', httpStatus: 400 };
    }
    if (input.taskOrder !== 'AB' && input.taskOrder !== 'BA') {
      return { ok: false, recordId: '', reason: 'Task order phải là AB hoặc BA.', httpStatus: 400 };
    }
    if (!['completed', 'failed', 'timeout'].includes(input.completionStatus)) {
      return { ok: false, recordId: '', reason: 'Completion status không hợp lệ.', httpStatus: 400 };
    }

    const recordId = `uxr-${crypto.randomUUID().slice(0, 12)}`;
    const nowIso = new Date().toISOString();
    const cohort = (input.cohort?.trim() || 'demo_ux_cohort_1').slice(0, 64);
    const notes = (input.notes ?? '').trim().slice(0, 300);

    const clampLikert = (v: number | null | undefined) =>
      typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= 5 ? v : null;

    const duration =
      typeof input.durationSeconds === 'number' && Number.isFinite(input.durationSeconds) && input.durationSeconds >= 0
        ? Math.round(input.durationSeconds * 100) / 100
        : null;

    this.store.db
      .prepare(
        `INSERT INTO ux_research_records (
          record_id, participant_code, cohort, task_id, method, task_order,
          duration_seconds, completion_status, constraint_satisfied,
          ease_of_use, confidence_score, satisfaction_score, first_discovery,
          notes, actor_id, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(participant_code, task_id, method) DO UPDATE SET
          cohort = excluded.cohort,
          task_order = excluded.task_order,
          duration_seconds = excluded.duration_seconds,
          completion_status = excluded.completion_status,
          constraint_satisfied = excluded.constraint_satisfied,
          ease_of_use = excluded.ease_of_use,
          confidence_score = excluded.confidence_score,
          satisfaction_score = excluded.satisfaction_score,
          first_discovery = excluded.first_discovery,
          notes = excluded.notes`
      )
      .run(
        recordId,
        code,
        cohort,
        taskId,
        input.method,
        input.taskOrder,
        duration,
        input.completionStatus,
        input.constraintSatisfied ? 1 : 0,
        clampLikert(input.easeOfUse),
        clampLikert(input.confidenceScore),
        clampLikert(input.satisfactionScore),
        input.firstDiscovery ?? 'unknown',
        notes,
        actorId,
        nowIso
      );

    return { ok: true, recordId, httpStatus: 201 };
  }

  /**
   * Handles participant withdrawal request by anonymous participant_code (Section 59).
   */
  public deleteResearchParticipant(participantCode: string): number {
    const code = participantCode.trim().toUpperCase();
    const res = this.store.db
      .prepare(`DELETE FROM ux_research_records WHERE participant_code = ?`)
      .run(code);
    return Number(res.changes ?? 0);
  }

  /**
   * Validates and normalizes date range query parameters (max 366 days).
   */
  public normalizeDateWindow(from?: string, to?: string): { fromIso: string; toIso: string } {
    const now = new Date();
    const toDate = to && !Number.isNaN(Date.parse(to)) ? new Date(to) : now;
    const defaultFrom = new Date(toDate.getTime() - 28 * 24 * 60 * 60 * 1000);
    let fromDate = from && !Number.isNaN(Date.parse(from)) ? new Date(from) : defaultFrom;
    if (fromDate.getTime() > toDate.getTime()) {
      fromDate = new Date(toDate.getTime() - 28 * 24 * 60 * 60 * 1000);
    }
    const maxSpanMs = MAX_DATE_RANGE_DAYS * 24 * 60 * 60 * 1000;
    if (toDate.getTime() - fromDate.getTime() > maxSpanMs) {
      fromDate = new Date(toDate.getTime() - maxSpanMs);
    }
    return { fromIso: fromDate.toISOString(), toIso: toDate.toISOString() };
  }

  /**
   * Single Canonical Analytics Dashboard Computation Engine.
   * Powers ALL 9 IA sections + CSV Exports so KPI cards, charts, tables, and CSV match 100%.
   */
  public getDashboardSnapshot(filters: AnalyticsQueryFilters) {
    const startedPerf = performance.now();
    const { fromIso, toIso } = this.normalizeDateWindow(filters.from, filters.to);
    const origins = resolveOriginList(filters.originScope);
    const modes: AnalyticsCatalogMode[] =
      filters.catalogMode === 'all' ? ['public_demo', 'internal_preview'] : [filters.catalogMode];

    const modePlaceholders = modes.map(() => '?').join(',');
    const originPlaceholders = origins.map(() => '?').join(',');

    // 1. Fetch filtered sessions
    const sessionsParams: unknown[] = [...modes, ...origins, fromIso, toIso];
    let sessionWhere = `catalog_mode IN (${modePlaceholders}) AND event_origin IN (${originPlaceholders}) AND created_at >= ? AND created_at <= ?`;
    if (filters.discoveryMethod && filters.discoveryMethod !== 'all') {
      sessionWhere += ` AND discovery_method = ?`;
      sessionsParams.push(filters.discoveryMethod);
    }
    if (filters.researchCohort && filters.researchCohort !== 'all') {
      sessionWhere += ` AND research_cohort = ?`;
      sessionsParams.push(filters.researchCohort);
    }

    const rawSessions = this.store.db
      .prepare(`SELECT * FROM analytics_sessions WHERE ${sessionWhere} ORDER BY created_at DESC`)
      .all(...(sessionsParams as string[])) as Array<{
      session_id: string;
      journey_id: string;
      catalog_mode: AnalyticsCatalogMode;
      event_origin: AnalyticsEventOrigin;
      discovery_method: 'food_session' | 'surprise_me' | 'explore_map' | 'direct';
      status: string;
      eligible_vendor_ids_json: string;
      generated_vendor_ids_json: string;
      eligible_count: number;
      generated_count: number;
      filters_json: string;
      processing_ms: number | null;
      search_to_result_ms: number | null;
      research_cohort: string | null;
      created_at: string;
    }>;

    // Filter sessions by optional categoryId / zoneCode
    const sessions = rawSessions.filter((s) => {
      const f = parseSafeJson<Record<string, unknown>>(s.filters_json, {});
      if (filters.categoryId && filters.categoryId !== 'all' && f.category !== filters.categoryId) {
        return false;
      }
      if (filters.zoneCode && filters.zoneCode !== 'all' && f.zoneId !== filters.zoneCode) {
        return false;
      }
      return true;
    });
    const allowedSessionIds = new Set(sessions.map((s) => s.session_id));

    // 2. Fetch filtered events
    const eventParams: unknown[] = [...modes, ...origins, fromIso, toIso];
    let eventWhere = `catalog_mode IN (${modePlaceholders}) AND event_origin IN (${originPlaceholders}) AND received_at >= ? AND received_at <= ?`;
    if (filters.discoveryMethod && filters.discoveryMethod !== 'all') {
      eventWhere += ` AND discovery_method = ?`;
      eventParams.push(filters.discoveryMethod);
    }

    const rawEvents = this.store.db
      .prepare(`SELECT * FROM analytics_events WHERE ${eventWhere} ORDER BY received_at ASC`)
      .all(...(eventParams as string[])) as Array<{
      event_id: string;
      event_type: AnalyticsEventType;
      occurred_at: string;
      received_at: string;
      journey_id: string | null;
      session_id: string | null;
      catalog_mode: AnalyticsCatalogMode;
      event_origin: AnalyticsEventOrigin;
      discovery_method: AnalyticsDiscoveryMethod;
      vendor_id: string | null;
      candidate_vendor_id: string | null;
      metadata_json: string;
    }>;

    const events = rawEvents.filter((ev) => {
      const meta = parseSafeJson<Record<string, unknown>>(ev.metadata_json, {});
      if (filters.categoryId && filters.categoryId !== 'all') {
        if (ev.session_id && !allowedSessionIds.has(ev.session_id)) return false;
        if (!ev.session_id && meta.category_id && meta.category_id !== filters.categoryId) return false;
      }
      if (filters.zoneCode && filters.zoneCode !== 'all') {
        if (ev.session_id && !allowedSessionIds.has(ev.session_id)) return false;
        if (!ev.session_id && meta.zone_code && meta.zone_code !== filters.zoneCode) return false;
      }
      return true;
    });

    const userEvents = events.filter((e) => !isOperationalEvent(e.event_type));
    const operationalEvents = events.filter((e) => isOperationalEvent(e.event_type));

    // 3. Voluntary Feedback
    const feedbacks = this.store.db
      .prepare(
        `SELECT * FROM analytics_voluntary_feedback
         WHERE catalog_mode IN (${modePlaceholders})
           AND event_origin IN (${originPlaceholders})
           AND created_at >= ? AND created_at <= ?
         ORDER BY created_at DESC`
      )
      .all(...(modes as string[]), ...(origins as string[]), fromIso, toIso) as Array<{
      feedback_id: string;
      catalog_mode: string;
      vendor_id: string | null;
      candidate_vendor_id: string | null;
      found_suitable: string | null;
      decision_seconds: number | null;
      first_discovery: string;
      info_helpful: string;
      opened_maps: string | null;
      self_reported_visit: string;
      self_reported_purchase: string;
      satisfaction_score: number | null;
      created_at: string;
    }>;

    // 4. Live Catalog Size & Location Coverage from SQLite (ZERO hard-coded 127/55/122!)
    const rawLocationCoverage = this.store.getLocationCoverageSummary();
    const liveLocationCoverage = {
      ...rawLocationCoverage,
      withCoordinates: rawLocationCoverage.mapReferenceMarkerCount,
      uniqueCoordinatesCount: rawLocationCoverage.uniqueMapCoordCount,
      uniqueCoordinateCount: rawLocationCoverage.uniqueMapCoordCount,
      sharedLandmarkGroupsCount: rawLocationCoverage.sharedLandmarkCoordCount,
      directionsEligible:
        rawLocationCoverage.directAddressOrCoordDirectionCount +
        rawLocationCoverage.landmarkDirectionCount,
      byLevel: {
        level_a_poi_matched: rawLocationCoverage.levelACount,
        level_b_address_matched: rawLocationCoverage.levelBCount,
        level_c_landmark_reference: rawLocationCoverage.levelCCount,
        level_d_unresolved_or_review_required: rawLocationCoverage.levelDCount,
      },
    };
    const candidateCountRow = this.store.db
      .prepare(`SELECT COUNT(*) AS cnt FROM candidate_vendors`)
      .get() as { cnt: number };
    const liveCandidateCount = Number(candidateCountRow.cnt ?? 0);
    const liveDemoCount = SYNTHETIC_DEMO_PLACES.length;
    const activeCatalogSize =
      filters.catalogMode === 'public_demo'
        ? liveDemoCount
        : filters.catalogMode === 'internal_preview'
        ? liveCandidateCount
        : liveDemoCount + liveCandidateCount;

    const candidateNames = this.getCandidateNameMap();
    const resolveVendorName = (id: string) =>
      DEMO_VENDOR_NAME_MAP.get(id) ?? candidateNames.get(id) ?? id;

    // 5. Event counts map
    const countByType = new Map<AnalyticsEventType, number>();
    for (const ev of events) {
      countByType.set(ev.event_type, (countByType.get(ev.event_type) ?? 0) + 1);
    }

    // 6. Food Session Performance (Section 24)
    const foodSessions = sessions.filter((s) => s.discovery_method === 'food_session');
    const foodOk = foodSessions.filter((s) => s.status === 'ok' && s.generated_count > 0);
    const foodEmpty = foodSessions.filter((s) => s.status === 'empty' || (s.status === 'ok' && s.generated_count === 0));
    const foodFailed = foodSessions.filter((s) => s.status === 'failed').length + (countByType.get('food_session_failed') ?? 0);
    const foodValidSubmitted = foodOk.length + foodEmpty.length;

    const resultCountDist = [0, 1, 2, 3, 4, 5].map((n) => ({
      count: n,
      sessions: foodSessions.filter((s) => s.generated_count === n).length,
    }));

    const filterCategoryCounts = new Map<string, number>();
    const filterZoneCounts = new Map<string, number>();
    const filterComboCounts = new Map<string, number>();
    const emptyReasons = new Map<string, number>();

    for (const s of foodSessions) {
      const f = parseSafeJson<Record<string, unknown>>(s.filters_json, {});
      const cat = String(f.category ?? 'all');
      const zone = String(f.zoneId ?? 'all');
      const price = f.maxPriceVnd ? `<=${Number(f.maxPriceVnd) / 1000}k` : 'Mọi giá';
      filterCategoryCounts.set(cat, (filterCategoryCounts.get(cat) ?? 0) + 1);
      filterZoneCounts.set(zone, (filterZoneCounts.get(zone) ?? 0) + 1);
      const combo = `${cat} · ${zone} · ${price}`;
      filterComboCounts.set(combo, (filterComboCounts.get(combo) ?? 0) + 1);
      if (s.generated_count === 0) {
        const reasonKey = `${cat} / ${zone} / ${price}`;
        emptyReasons.set(reasonKey, (emptyReasons.get(reasonKey) ?? 0) + 1);
      }
    }

    const processingDurations = foodSessions
      .map((s) => s.processing_ms)
      .filter((v): v is number => typeof v === 'number' && v >= 0);
    const searchToResultDurations = foodSessions
      .map((s) => s.search_to_result_ms)
      .filter((v): v is number => typeof v === 'number' && v >= 0);

    // 7. Surprise Me Performance (Section 25)
    const surpriseSessions = sessions.filter((s) => s.discovery_method === 'surprise_me');
    const surpriseRevealEvents = userEvents.filter((e) => e.event_type === 'surprise_revealed');
    const surpriseRerollEvents = userEvents.filter((e) => e.event_type === 'surprise_rerolled');
    const surpriseSessionsWithInitialReveal = new Set(
      surpriseRevealEvents.map((e) => e.session_id).filter(Boolean)
    );
    const surpriseSessionsWithReroll1 = new Set(
      surpriseRerollEvents
        .filter((e) => Number(parseSafeJson<Record<string, unknown>>(e.metadata_json, {}).reroll_number ?? 1) === 1)
        .map((e) => e.session_id)
        .filter(Boolean)
    );
    const surpriseSessionsWithReroll2 = new Set(
      surpriseRerollEvents
        .filter((e) => Number(parseSafeJson<Record<string, unknown>>(e.metadata_json, {}).reroll_number ?? 0) === 2)
        .map((e) => e.session_id)
        .filter(Boolean)
    );
    const surpriseExhaustedSessions = new Set(
      userEvents
        .filter((e) => e.event_type === 'surprise_exhausted')
        .map((e) => e.session_id)
        .filter(Boolean)
    );
    const surpriseLimitSessions = new Set(
      userEvents
        .filter((e) => e.event_type === 'surprise_limit_reached')
        .map((e) => e.session_id)
        .filter(Boolean)
    );

    // 8. Explore Map & Navigation (Section 26 — strictly separate Search vs Coordinate/Address/Landmark Directions)
    const directionsEvents = userEvents.filter((e) => e.event_type === 'directions_clicked');
    const externalSearchEvents = userEvents.filter((e) => e.event_type === 'external_map_search_clicked');
    let coordinateDirClicks = 0;
    let addressDirClicks = 0;
    let landmarkDirClicks = 0;
    let otherDirClicks = 0;
    for (const ev of directionsEvents) {
      const m = parseSafeJson<Record<string, unknown>>(ev.metadata_json, {});
      const t = String(m.navigation_target_type ?? '');
      if (t === 'coordinate_dir') coordinateDirClicks += 1;
      else if (t === 'address_dir') addressDirClicks += 1;
      else if (t === 'landmark_dir') landmarkDirClicks += 1;
      else otherDirClicks += 1;
    }
    const mapOpenedCount = countByType.get('map_opened') ?? 0;
    const mapReadyCount = countByType.get('map_ready') ?? 0;
    const mapSearchSubmittedCount = countByType.get('map_search_submitted') ?? 0;
    const mapSearchEmptyCount = countByType.get('map_search_empty') ?? 0;

    // 9. Eligibility / Generation / Actual Impression Reconciliation (Section 13 & 33 & 35)
    // Strictly separates Food Session vs Surprise Me exposure and detects I > N without clamping!
    const computeExposureByMethod = (methodFilter: 'food_session' | 'surprise_me' | 'all_fair') => {
      const eligMap = new Map<string, Set<string>>();
      const genMap = new Map<string, Set<string>>();
      const impMap = new Map<string, Set<string>>();
      const profileMap = new Map<string, number>();
      const dirMap = new Map<string, number>();
      const extSearchMap = new Map<string, number>();
      const positionImpressions = new Map<number, number>();
      const positionGenerated = new Map<number, number>();

      for (const ev of userEvents) {
        const vid = ev.vendor_id ?? ev.candidate_vendor_id;
        if (!vid) continue;
        const matchFairMethod =
          methodFilter === 'all_fair'
            ? ev.discovery_method === 'food_session' || ev.discovery_method === 'surprise_me'
            : ev.discovery_method === methodFilter;

        if (matchFairMethod && ev.session_id) {
          if (ev.event_type === 'eligibility_calculated') {
            if (!eligMap.has(vid)) eligMap.set(vid, new Set());
            eligMap.get(vid)!.add(ev.session_id);
          } else if (
            ev.event_type === 'recommendation_generated' ||
            ev.event_type === 'surprise_revealed'
          ) {
            if (!genMap.has(vid)) genMap.set(vid, new Set());
            genMap.get(vid)!.add(ev.session_id);
            const meta = parseSafeJson<Record<string, unknown>>(ev.metadata_json, {});
            const pos = Number(meta.rank ?? meta.reveal_number ?? 0);
            if (pos >= 1 && pos <= 5) {
              positionGenerated.set(pos, (positionGenerated.get(pos) ?? 0) + 1);
            }
          } else if (
            ev.event_type === 'recommendation_impression' ||
            ev.event_type === 'surprise_impression'
          ) {
            if (!impMap.has(vid)) impMap.set(vid, new Set());
            impMap.get(vid)!.add(ev.session_id);
            const meta = parseSafeJson<Record<string, unknown>>(ev.metadata_json, {});
            const pos = Number(meta.rank ?? meta.reveal_number ?? 0);
            if (pos >= 1 && pos <= 5) {
              positionImpressions.set(pos, (positionImpressions.get(pos) ?? 0) + 1);
            }
          }
        }

        // Engagement counts strictly separated by discovery method
        const matchEngagementMethod =
          methodFilter === 'all_fair' ? true : ev.discovery_method === methodFilter;
        if (matchEngagementMethod) {
          if (ev.event_type === 'vendor_profile_opened') {
            profileMap.set(vid, (profileMap.get(vid) ?? 0) + 1);
          } else if (ev.event_type === 'directions_clicked') {
            dirMap.set(vid, (dirMap.get(vid) ?? 0) + 1);
          } else if (ev.event_type === 'external_map_search_clicked') {
            extSearchMap.set(vid, (extSearchMap.get(vid) ?? 0) + 1);
          }
        }
      }

      const allVendors = new Set<string>([
        ...eligMap.keys(),
        ...genMap.keys(),
        ...impMap.keys(),
        ...profileMap.keys(),
        ...dirMap.keys(),
        ...extSearchMap.keys(),
      ]);

      const evaluations: Array<
        VendorExposureEvaluation & {
          vendorName: string;
          profileOpens: number;
          directionsClicks: number;
          externalSearchClicks: number;
          voluntaryFeedbackCount: number;
          firstDiscoveryCount: number;
        }
      > = [];

      const integrityErrors: Array<{
        vendorId: string;
        N: number;
        G: number;
        I: number;
        reason: string;
      }> = [];

      for (const vid of allVendors) {
        const N = eligMap.get(vid)?.size ?? 0;
        const G = genMap.get(vid)?.size ?? 0;
        const I = impMap.get(vid)?.size ?? 0;
        const evalRow = evaluateVendorExposureIntegrity(vid, N, G, I);
        if (evalRow.integrityStatus === 'DATA_INTEGRITY_ERROR') {
          integrityErrors.push({
            vendorId: vid,
            N,
            G,
            I,
            reason: evalRow.integrityReason ?? 'DATA_INTEGRITY_ERROR',
          });
        }
        const vendorFeedbacks = feedbacks.filter(
          (f) => (f.vendor_id ?? f.candidate_vendor_id) === vid
        );
        evaluations.push({
          ...evalRow,
          vendorName: resolveVendorName(vid),
          profileOpens: profileMap.get(vid) ?? 0,
          directionsClicks: dirMap.get(vid) ?? 0,
          externalSearchClicks: extSearchMap.get(vid) ?? 0,
          voluntaryFeedbackCount: vendorFeedbacks.length,
          firstDiscoveryCount: vendorFeedbacks.filter((f) => f.first_discovery === 'yes').length,
        });
      }

      const validEligibleRows = evaluations.filter(
        (e) => e.integrityStatus === 'valid' && e.eligibleSessionsN > 0
      );
      const uniqueEligibleCount = validEligibleRows.length;
      const uniqueGeneratedCount = validEligibleRows.filter((e) => e.generatedSessionsG > 0).length;
      const uniqueImpressedCount = validEligibleRows.filter((e) => e.actualImpressionsI > 0).length;
      const neverExposedCount = validEligibleRows.filter((e) => e.actualImpressionsI === 0).length;
      const rawRates = validEligibleRows
        .map((e) => e.rawExposureRate)
        .filter((v): v is number => v !== null);
      const impressionCounts = validEligibleRows.map((e) => e.actualImpressionsI);

      return {
        uniqueEligibleCount,
        uniqueGeneratedCount,
        uniqueImpressedCount,
        neverExposedCount,
        eligibleCoveragePct: safePercent(uniqueEligibleCount, activeCatalogSize),
        generatedCoveragePct: safePercent(uniqueGeneratedCount, uniqueEligibleCount),
        actualImpressionCoveragePct: safePercent(uniqueImpressedCount, uniqueEligibleCount),
        neverExposedPct: safePercent(neverExposedCount, uniqueEligibleCount),
        exposureRateStdDev: computeStdDev(rawRates),
        exposureRateIqr: computeIQR(rawRates),
        impressionGini: computeSafeGini(impressionCounts),
        jainsFairnessIndex: computeJainsFairnessIndex(rawRates),
        top20Concentration: computeSafeTopKShare(impressionCounts, 0.2),
        positionExposure: [1, 2, 3, 4, 5].map((pos) => ({
          position: pos,
          generated: positionGenerated.get(pos) ?? 0,
          impressions: positionImpressions.get(pos) ?? 0,
          impressionRatePct: safePercent(
            positionImpressions.get(pos) ?? 0,
            positionGenerated.get(pos) ?? 0
          ),
        })),
        integrityErrorCount: integrityErrors.length,
        integrityErrors,
        vendors: evaluations.sort(
          (a, b) =>
            b.eligibleSessionsN - a.eligibleSessionsN ||
            b.actualImpressionsI - a.actualImpressionsI ||
            a.vendorName.localeCompare(b.vendorName, 'vi')
        ),
      };
    };

    const fairExposureAll = computeExposureByMethod('all_fair');
    const fairExposureFood = computeExposureByMethod('food_session');
    const fairExposureSurprise = computeExposureByMethod('surprise_me');

    // Separate Explore Map engagement per vendor (never mixed into Fair Discovery N/I!)
    const exploreVendorEngagement = new Map<
      string,
      { markerSelects: number; listSelects: number; quickPreviews: number; profileOpens: number; directions: number; searches: number }
    >();
    for (const ev of userEvents) {
      if (ev.discovery_method !== 'explore_map') continue;
      const vid = ev.vendor_id ?? ev.candidate_vendor_id;
      if (!vid) continue;
      const cur = exploreVendorEngagement.get(vid) ?? {
        markerSelects: 0,
        listSelects: 0,
        quickPreviews: 0,
        profileOpens: 0,
        directions: 0,
        searches: 0,
      };
      if (ev.event_type === 'map_marker_selected') cur.markerSelects += 1;
      else if (ev.event_type === 'map_list_selected') cur.listSelects += 1;
      else if (ev.event_type === 'map_quick_preview_opened') cur.quickPreviews += 1;
      else if (ev.event_type === 'vendor_profile_opened') cur.profileOpens += 1;
      else if (ev.event_type === 'directions_clicked') cur.directions += 1;
      else if (ev.event_type === 'external_map_search_clicked') cur.searches += 1;
      exploreVendorEngagement.set(vid, cur);
    }

    // 10. User Journey Funnels (Section 23 — same cohort, ordered steps, optional direct-nav branch)
    const buildFoodJourneyFunnel = () => {
      const cohortSessions = foodSessions.map((s) => s.session_id);
      const cohortSet = new Set(cohortSessions);
      const presentedSessions = new Set(
        userEvents
          .filter((e) => e.session_id && cohortSet.has(e.session_id) && e.event_type === 'results_presented')
          .map((e) => e.session_id!)
      );
      const impressedSessions = new Set(
        userEvents
          .filter((e) => e.session_id && cohortSet.has(e.session_id) && e.event_type === 'recommendation_impression')
          .map((e) => e.session_id!)
      );
      const profileSessions = new Set(
        userEvents
          .filter((e) => e.session_id && cohortSet.has(e.session_id) && e.event_type === 'vendor_profile_opened')
          .map((e) => e.session_id!)
      );
      const navSessions = new Set(
        userEvents
          .filter(
            (e) =>
              e.session_id &&
              cohortSet.has(e.session_id) &&
              (e.event_type === 'directions_clicked' || e.event_type === 'external_map_search_clicked')
          )
          .map((e) => e.session_id!)
      );
      const engagedSessions = new Set([...profileSessions, ...navSessions]);
      const directNavWithoutProfile = new Set(
        [...navSessions].filter((sid) => !profileSessions.has(sid))
      );

      const denom = cohortSessions.length;
      return {
        cohortUnit: 'discovery_session',
        cohortSize: denom,
        directNavWithoutProfileCount: directNavWithoutProfile.size,
        steps: [
          { id: 'submitted', label: 'Xác nhận bộ lọc (Submit)', count: denom, rateFromStartPct: safePercent(denom, denom) },
          { id: 'with_results', label: 'Có kết quả đề xuất (>=1 quán)', count: foodOk.length, rateFromStartPct: safePercent(foodOk.length, denom) },
          { id: 'presented', label: 'Hiển thị trang kết quả', count: presentedSessions.size, rateFromStartPct: safePercent(presentedSessions.size, denom) },
          { id: 'impression', label: 'Đạt Actual Impression (D11)', count: impressedSessions.size, rateFromStartPct: safePercent(impressedSessions.size, denom) },
          { id: 'engaged', label: 'Mở Hồ sơ quán hoặc Điều hướng', count: engagedSessions.size, rateFromStartPct: safePercent(engagedSessions.size, denom) },
        ],
      };
    };

    const buildSurpriseJourneyFunnel = () => {
      const cohortSessions = surpriseSessions.map((s) => s.session_id);
      const cohortSet = new Set(cohortSessions);
      const impressed = new Set(
        userEvents
          .filter((e) => e.session_id && cohortSet.has(e.session_id) && e.event_type === 'surprise_impression')
          .map((e) => e.session_id!)
      );
      const engaged = new Set(
        userEvents
          .filter(
            (e) =>
              e.session_id &&
              cohortSet.has(e.session_id) &&
              (e.event_type === 'vendor_profile_opened' ||
                e.event_type === 'directions_clicked' ||
                e.event_type === 'external_map_search_clicked')
          )
          .map((e) => e.session_id!)
      );
      const denom = cohortSessions.length;
      return {
        cohortUnit: 'discovery_session',
        cohortSize: denom,
        rerollBranchCount: surpriseSessionsWithReroll1.size,
        steps: [
          { id: 'started', label: 'Bắt đầu Surprise Me', count: denom, rateFromStartPct: safePercent(denom, denom) },
          { id: 'revealed', label: 'Mở quán hợp lệ (Reveal)', count: surpriseSessionsWithInitialReveal.size, rateFromStartPct: safePercent(surpriseSessionsWithInitialReveal.size, denom) },
          { id: 'impression', label: 'Đạt Actual Impression (D11)', count: impressed.size, rateFromStartPct: safePercent(impressed.size, denom) },
          { id: 'engaged', label: 'Mở Hồ sơ hoặc Điều hướng', count: engaged.size, rateFromStartPct: safePercent(engaged.size, denom) },
        ],
      };
    };

    const buildExploreJourneyFunnel = () => {
      const mapJourneys = new Set(
        userEvents
          .filter((e) => e.event_type === 'map_opened' && e.journey_id)
          .map((e) => e.journey_id!)
      );
      const filterOrSearch = new Set(
        userEvents
          .filter(
            (e) =>
              e.journey_id &&
              mapJourneys.has(e.journey_id) &&
              (e.event_type === 'map_filter_applied' || e.event_type === 'map_search_submitted')
          )
          .map((e) => e.journey_id!)
      );
      const selected = new Set(
        userEvents
          .filter(
            (e) =>
              e.journey_id &&
              mapJourneys.has(e.journey_id) &&
              (e.event_type === 'map_marker_selected' ||
                e.event_type === 'map_list_selected' ||
                e.event_type === 'map_landmark_selected')
          )
          .map((e) => e.journey_id!)
      );
      const quickPreview = new Set(
        userEvents
          .filter(
            (e) =>
              e.journey_id &&
              mapJourneys.has(e.journey_id) &&
              e.event_type === 'map_quick_preview_opened'
          )
          .map((e) => e.journey_id!)
      );
      const engaged = new Set(
        userEvents
          .filter(
            (e) =>
              e.journey_id &&
              mapJourneys.has(e.journey_id) &&
              (e.event_type === 'vendor_profile_opened' ||
                e.event_type === 'directions_clicked' ||
                e.event_type === 'external_map_search_clicked')
          )
          .map((e) => e.journey_id!)
      );
      const denom = mapJourneys.size;
      return {
        cohortUnit: 'anonymous_journey',
        cohortSize: denom,
        steps: [
          { id: 'open', label: 'Mở Explore Map', count: denom, rateFromStartPct: safePercent(denom, denom) },
          { id: 'filter_search', label: 'Lọc hoặc Tìm kiếm', count: filterOrSearch.size, rateFromStartPct: safePercent(filterOrSearch.size, denom) },
          { id: 'select', label: 'Chọn Marker / Mốc / Danh sách', count: selected.size, rateFromStartPct: safePercent(selected.size, denom) },
          { id: 'preview', label: 'Mở Quick Preview', count: quickPreview.size, rateFromStartPct: safePercent(quickPreview.size, denom) },
          { id: 'engaged', label: 'Mở Hồ sơ hoặc Điều hướng', count: engaged.size, rateFromStartPct: safePercent(engaged.size, denom) },
        ],
      };
    };

    // 11. Time-series by UTC+7 calendar day
    const dailyMap = new Map<string, { date: string; sessions: number; impressions: number; directions: number; searches: number }>();
    for (const s of sessions) {
      const day = s.created_at.slice(0, 10);
      const entry = dailyMap.get(day) ?? { date: day, sessions: 0, impressions: 0, directions: 0, searches: 0 };
      entry.sessions += 1;
      dailyMap.set(day, entry);
    }
    for (const e of userEvents) {
      const day = e.received_at.slice(0, 10);
      const entry = dailyMap.get(day) ?? { date: day, sessions: 0, impressions: 0, directions: 0, searches: 0 };
      if (e.event_type === 'recommendation_impression' || e.event_type === 'surprise_impression') {
        entry.impressions += 1;
      } else if (e.event_type === 'directions_clicked') {
        entry.directions += 1;
      } else if (e.event_type === 'external_map_search_clicked') {
        entry.searches += 1;
      }
      dailyMap.set(day, entry);
    }
    const dailySeries = Array.from(dailyMap.values()).sort((a, b) => a.date.localeCompare(b.date));

    // 12. Community Reports Analytics (Section 61 — live from community_reports)
    const reportAnalytics = this.getReportAnalytics(fromIso, toIso);

    // 13. UX Research Comparative AB/BA Analytics (Section 47-50)
    const researchAnalytics = this.getUxResearchAnalytics(
      filters.researchCohort && filters.researchCohort !== 'all' ? filters.researchCohort : undefined
    );

    // 14. Saved Fair Discovery Counterfactual Experiments
    const experiments = this.listExperiments(20);

    // 15. Voluntary Feedback Aggregates (D18 private)
    const fbFirstKnown = feedbacks.filter(
      (f) => f.first_discovery === 'yes' || f.first_discovery === 'no'
    );
    const fbFirstYes = fbFirstKnown.filter((f) => f.first_discovery === 'yes').length;
    const fbAccuracyAnswered = feedbacks.filter((f) => f.info_helpful !== 'skip');
    const fbAccurateCount = fbAccuracyAnswered.filter((f) => f.info_helpful === 'accurate').length;
    const fbScores = feedbacks
      .map((f) => f.satisfaction_score)
      .filter((v): v is number => typeof v === 'number');
    const fbVisitsYes = feedbacks.filter((f) => f.self_reported_visit === 'yes').length;
    const fbPurchasesYes = feedbacks.filter((f) => f.self_reported_purchase === 'yes').length;

    // 16. Published & Consented Vendor Live Counts (for honest Social Impact & KPI reconciliation)
    const publishedVendorsRow = this.store.db
      .prepare(`SELECT COUNT(*) AS cnt FROM vendors WHERE status = 'published' AND is_demo = 0`)
      .get() as { cnt: number };
    const consentedVendorsRow = this.store.db
      .prepare(`SELECT COUNT(DISTINCT vendor_id) AS cnt FROM vendor_consents WHERE revoked_at IS NULL`)
      .get() as { cnt: number };
    const publishedCount = Number(publishedVendorsRow.cnt ?? 0);
    const consentedCount = Number(consentedVendorsRow.cnt ?? 0);

    // 17. Product KPI Source Reconciliation Table (Section 46 & 54)
    const kpiReconciliation: ProductKpiReconciliationRow[] = [
      {
        kpiId: 'KPI-01',
        group: 'Smart Choice',
        source: 'Kế hoạch V2.1 / PRODUCT_KPI',
        metricName: 'Số người tham gia kiểm thử UX thật (Cohort)',
        originalTarget: '40–60 sinh viên sử dụng thật',
        latestApprovedScopeTarget: 'Thu thập ở Phase 7 UX Testing (Demo có kiểm soát)',
        applicableScope: 'Controlled UX Testing (Phase 7)',
        actualValueDisplay:
          researchAnalytics.uniqueParticipants > 0
            ? `${researchAnalytics.uniqueParticipants} người tham gia ẩn danh`
            : 'NOT MEASURED (0 người tham gia)',
        gapDisplay:
          researchAnalytics.uniqueParticipants >= 40
            ? 'Đạt ngưỡng tối thiểu 40'
            : `Cần thêm ${40 - researchAnalytics.uniqueParticipants} người tham gia`,
        sampleSize: researchAnalytics.uniqueParticipants,
        evidenceLevel: researchAnalytics.uniqueParticipants > 0 ? 'E2' : 'E0',
        measurementStatus: researchAnalytics.uniqueParticipants > 0 ? 'PARTIAL_DEMO' : 'NOT_MEASURED',
        limitation: 'Không tự tạo bản khảo sát giả; không đồng nhất lượt tải trang với số sinh viên.',
      },
      {
        kpiId: 'KPI-02',
        group: 'Smart Choice',
        source: 'Kế hoạch V2.1 / PRODUCT_KPI',
        metricName: 'Giảm thời gian tìm món trung vị (so với cách thông thường)',
        originalTarget: '>= 30% giảm thời gian trung vị',
        latestApprovedScopeTarget: '>= 30% trong thí nghiệm AB/BA (Phase 7)',
        applicableScope: 'Controlled UX Testing (Phase 7)',
        actualValueDisplay:
          researchAnalytics.comparison.timeReductionPct !== null
            ? `${researchAnalytics.comparison.timeReductionPct}%`
            : 'N/A (Chưa đủ dữ liệu đối chứng AB/BA)',
        gapDisplay:
          researchAnalytics.comparison.timeReductionPct !== null
            ? `${Math.round((researchAnalytics.comparison.timeReductionPct - 30) * 100) / 100}% so với mục tiêu 30%`
            : 'Chưa đo lường',
        sampleSize: researchAnalytics.totalRecords,
        evidenceLevel: researchAnalytics.comparison.timeReductionPct !== null ? 'E2' : 'E0',
        measurementStatus: researchAnalytics.comparison.timeReductionPct !== null ? 'PARTIAL_DEMO' : 'NOT_MEASURED',
        limitation: 'Không dùng tốc độ xử lý API (ms) thay thế thời gian con người ra quyết định.',
      },
      {
        kpiId: 'KPI-03',
        group: 'Smart Choice',
        source: 'Kế hoạch V2.1 / PRODUCT_KPI',
        metricName: 'Tỷ lệ hoàn thành tác vụ tìm món (UX Task Completion)',
        originalTarget: '>= 80%',
        latestApprovedScopeTarget: '>= 80% trong thí nghiệm UX Demo',
        applicableScope: 'Controlled UX Testing (Phase 7)',
        actualValueDisplay:
          researchAnalytics.gocAnNgon.completionRatePct !== null
            ? `${researchAnalytics.gocAnNgon.completionRatePct}%`
            : 'N/A (Chưa đo lường)',
        gapDisplay:
          researchAnalytics.gocAnNgon.completionRatePct !== null
            ? `${Math.round((researchAnalytics.gocAnNgon.completionRatePct - 80) * 100) / 100}%`
            : 'Chưa đo lường',
        sampleSize: researchAnalytics.gocAnNgon.totalTasks,
        evidenceLevel: researchAnalytics.gocAnNgon.totalTasks > 0 ? 'E2' : 'E0',
        measurementStatus: researchAnalytics.gocAnNgon.totalTasks > 0 ? 'PARTIAL_DEMO' : 'NOT_MEASURED',
        limitation: 'Luôn báo cáo tách biệt số tác vụ timeout và failed.',
      },
      {
        kpiId: 'KPI-04',
        group: 'Smart Choice',
        source: 'Kế hoạch V2.1 / PRODUCT_KPI',
        metricName: 'Mức độ hài lòng trung bình (thang 1–5)',
        originalTarget: '>= 4.0 / 5.0',
        latestApprovedScopeTarget: '>= 4.0 / 5.0 từ khảo sát UX / phản hồi tự nguyện',
        applicableScope: 'Controlled UX Testing (Phase 7)',
        actualValueDisplay:
          researchAnalytics.gocAnNgon.meanSatisfaction !== null
            ? `${researchAnalytics.gocAnNgon.meanSatisfaction} / 5`
            : fbScores.length > 0
            ? `${computeMean(fbScores)} / 5 (phản hồi tự nguyện)`
            : 'N/A (Chưa đo lường)',
        gapDisplay:
          researchAnalytics.gocAnNgon.meanSatisfaction !== null
            ? `${Math.round((researchAnalytics.gocAnNgon.meanSatisfaction - 4) * 100) / 100}`
            : 'Chưa đo lường',
        sampleSize: researchAnalytics.gocAnNgon.totalTasks + fbScores.length,
        evidenceLevel: researchAnalytics.gocAnNgon.totalTasks > 0 || fbScores.length > 0 ? 'E3' : 'E0',
        measurementStatus:
          researchAnalytics.gocAnNgon.totalTasks > 0 || fbScores.length > 0 ? 'PARTIAL_DEMO' : 'NOT_MEASURED',
        limitation: 'Phản hồi giữ riêng tư theo D18, không tạo bảng xếp hạng sao công khai.',
      },
      (() => {
        const flagshipExp =
          experiments.find(
            (e) =>
              e.datasetId === 'internal_preview_127' &&
              e.mode === 'food_session' &&
              e.sessionCount === 500 &&
              e.parameters?.visibilityModel === 'full_card_visibility'
          ) ?? experiments[0];
        const totalViolations = experiments.reduce((acc, e) => {
          const summary = e.resultSummary as {
            algorithmB?: { hardConstraintViolations?: number };
          };
          return acc + (summary?.algorithmB?.hardConstraintViolations ?? 0);
        }, 0);
        const covDelta = (
          flagshipExp?.resultSummary as { deltas?: { coverageDeltaPct?: number | null } } | undefined
        )?.deltas?.coverageDeltaPct;
        return {
          kpiId: 'KPI-05',
          group: 'Fair Discovery',
          source: 'Source Pack V3.0 D05/D07/D11',
          metricName: 'Kiểm chứng phân bổ cơ hội Fair Discovery vs Relevance-only Baseline',
          originalTarget: '0 Hard Constraint Violations & tăng độ phủ trong nhóm tương đương',
          latestApprovedScopeTarget: 'Counterfactual 100/500/1000 phiên có thể tái lập + 0 vi phạm',
          applicableScope: 'Functional MVP Demo',
          actualValueDisplay:
            experiments.length > 0
              ? `${experiments.length} thí nghiệm đã chạy (${totalViolations} vi phạm HC${
                  typeof covDelta === 'number'
                    ? ` · Độ phủ ${covDelta >= 0 ? '+' : ''}${covDelta} pp`
                    : ''
                })`
              : 'Chưa chạy thí nghiệm',
          gapDisplay: experiments.length > 0 ? 'Đạt chuẩn E1 Simulation Evidence' : 'Cần chạy Lab',
          sampleSize: flagshipExp?.sessionCount ?? 0,
          evidenceLevel: experiments.length > 0 ? 'E1' : 'E0',
          measurementStatus: experiments.length > 0 ? 'MEASURED' : 'NOT_MEASURED',
          limitation: 'Là bằng chứng mô phỏng kiểm soát (E1), không phải kết quả thực địa.',
        };
      })(),
      {
        kpiId: 'KPI-06',
        group: 'Local Discovery',
        source: 'D38 Demo Map Activation / Phase 6',
        metricName: 'Độ phủ hồ sơ có phương án tra cứu & chỉ đường Google Maps',
        originalTarget: 'Bản đồ hoạt động trên dữ liệu thật có minh bạch nguồn',
        latestApprovedScopeTarget: '100% Candidate DB có phương án điều hướng hoặc tìm kiếm minh bạch (0 GPS giả)',
        applicableScope: 'Functional MVP Demo',
        actualValueDisplay: `${liveLocationCoverage.directionsEligible}/${liveLocationCoverage.totalCandidates} chỉ đường · ${liveLocationCoverage.searchOnlyCount} tìm kiếm · ${liveLocationCoverage.withCoordinates} pin OSM`,
        gapDisplay: '0 GPS giả · 0 field_verified (đúng phạm vi Demo)',
        sampleSize: liveLocationCoverage.totalCandidates,
        evidenceLevel: 'E0',
        measurementStatus: 'MEASURED',
        limitation: 'Dữ liệu địa điểm mang nhãn tham khảo ODbL/địa chỉ chuẩn hóa, chưa khảo sát thực địa.',
      },
      {
        kpiId: 'KPI-07',
        group: 'Social Outcomes',
        source: 'Kế hoạch V2.1 (Trước điều chỉnh Demo)',
        metricName: 'Số hồ sơ người bán đồng thuận & vượt sàng lọc công bố Real Pilot',
        originalTarget: '10 hồ sơ người bán đồng thuận',
        latestApprovedScopeTarget: 'DEFERRED — Không công bố 127 Candidate Records trong phạm vi Demo',
        applicableScope: 'Real Pilot (Deferred)',
        actualValueDisplay: `${consentedCount} đồng thuận · ${publishedCount} công bố (Real Pilot đang khóa)`,
        gapDisplay: 'DEFERRED theo quyết định điều chỉnh phạm vi Demo',
        sampleSize: publishedCount,
        evidenceLevel: 'E0',
        measurementStatus: 'DEFERRED_REAL_PILOT',
        limitation: 'Không được dùng 127 Candidate Records để thay thế 10 hồ sơ có đồng thuận người bán.',
      },
      {
        kpiId: 'KPI-08',
        group: 'Social Outcomes',
        source: 'Kế hoạch V2.1 (Trước điều chỉnh Demo)',
        metricName: 'Số lượt ghé / mua được ghi nhận (Self-reported E3 vs Vendor-confirmed E4)',
        originalTarget: 'Hướng đến 20 lượt mua được ghi nhận',
        latestApprovedScopeTarget: 'DEFERRED (E4 Vendor-confirmed); hỗ trợ tự nguyện E3 trên Demo',
        applicableScope: 'Real Pilot (Deferred)',
        actualValueDisplay: `E3 tự báo cáo: ${fbVisitsYes} ghé · ${fbPurchasesYes} mua | E4 đối chiếu quán: 0 (DEFERRED)`,
        gapDisplay: 'Chưa đo lường E4 do chưa mở Real Pilot',
        sampleSize: feedbacks.length,
        evidenceLevel: fbPurchasesYes > 0 || fbVisitsYes > 0 ? 'E3' : 'E0',
        measurementStatus: 'DEFERRED_REAL_PILOT',
        limitation: 'Tuyệt đối không suy luận lượt mua hay doanh thu từ lượt bấm Google Maps Directions.',
      },
      {
        kpiId: 'KPI-09',
        group: 'Local Discovery',
        source: 'Phase 6 Section 12 / D12',
        metricName: 'Tỷ lệ người dùng quay lại (Returning User Rate)',
        originalTarget: 'Không yêu cầu tài khoản công khai (D12)',
        latestApprovedScopeTarget: 'NOT MEASURABLE theo chính sách ẩn danh không fingerprint',
        applicableScope: 'Functional MVP Demo',
        actualValueDisplay: 'NOT MEASURABLE',
        gapDisplay: 'Bảo vệ quyền riêng tư theo D12',
        sampleSize: null,
        evidenceLevel: 'E0',
        measurementStatus: 'NOT_MEASURABLE_PRIVACY',
        limitation: 'Website không thu thập tài khoản công khai, không đặt cookie theo dõi xuyên site hay browser fingerprint.',
      },
    ];

    const uniqueJourneys = new Set(userEvents.map((e) => e.journey_id).filter(Boolean)).size;
    const totalErrorEvents =
      (countByType.get('food_session_failed') ?? 0) + (countByType.get('system_error') ?? 0);
    const totalErrorDenom = foodSessions.length + surpriseSessions.length + totalErrorEvents;

    const queryLatencyMs = Math.round((performance.now() - startedPerf) * 100) / 100;

    return {
      meta: {
        metricDictionaryVersion: METRIC_DICTIONARY_VERSION,
        schemaVersion: ANALYTICS_SCHEMA_VERSION,
        generatedAt: new Date().toISOString(),
        queryLatencyMs,
        dateWindow: { from: fromIso, to: toIso },
        filters,
        includedOrigins: origins,
        excludedOrigins: VALID_EVENT_ORIGINS.filter((o) => !origins.includes(o)),
        activeCatalogSize,
        liveDemoCount,
        liveCandidateCount,
        sampleSizeSessions: sessions.length,
        sampleSizeEvents: userEvents.length,
        isEmpty: userEvents.length === 0 && sessions.length === 0,
        lowSampleWarning:
          sessions.length > 0 && sessions.length < LOW_SAMPLE_WARNING_THRESHOLD,
        lowSampleThreshold: LOW_SAMPLE_WARNING_THRESHOLD,
        emptyStateMessage: 'Chưa có dữ liệu sử dụng thực tế trong khoảng thời gian này.',
        dataSourceLabel:
          filters.originScope === 'synthetic_simulation'
            ? 'SQLite Local Backend · Dữ liệu mô phỏng (synthetic_simulation)'
            : filters.originScope === 'human_valid'
            ? 'SQLite Local Backend · Dữ liệu người dùng thật trên bản Demo (human_demo_test / human_usage)'
            : `SQLite Local Backend · Phân đoạn ${filters.originScope}`,
      },
      executiveOverview: {
        trafficAndParticipation: {
          landingViews: countByType.get('landing_view') ?? 0,
          anonymousJourneys: uniqueJourneys,
          discoverySessions: sessions.length,
          researchParticipants: researchAnalytics.uniqueParticipants,
          returningUserRate: 'NOT MEASURABLE' as const,
        },
        productUsage: {
          foodSessionSubmissions: foodValidSubmitted,
          foodSessionsWithResults: foodOk.length,
          surpriseSessions: surpriseSessions.length,
          exploreMapOpens: mapOpenedCount,
          vendorProfileOpens: countByType.get('vendor_profile_opened') ?? 0,
          googleMapsSearchClicks: externalSearchEvents.length,
          directionsClicks: directionsEvents.length,
        },
        productQuality: {
          resultSuccessRatePct: safePercent(foodOk.length, foodValidSubmitted),
          emptyResultRatePct: safePercent(foodEmpty.length, foodValidSubmitted),
          systemErrorRatePct: safePercent(totalErrorEvents, totalErrorDenom),
          medianServerProcessingMs: computeMedian(processingDurations),
          medianSearchToResultMs: computeMedian(searchToResultDurations),
          medianHumanTaskCompletionSeconds: researchAnalytics.gocAnNgon.medianDurationSeconds,
          infoAccuracyRatePct: safePercent(fbAccurateCount, fbAccuracyAnswered.length),
          meanSatisfactionScore: computeMean(fbScores),
        },
        fairDiscovery: {
          eligibleVendorCoveragePct: fairExposureAll.eligibleCoveragePct,
          generatedRecommendationCoveragePct: fairExposureAll.generatedCoveragePct,
          actualImpressionCoveragePct: fairExposureAll.actualImpressionCoveragePct,
          neverExposedEligibleCount: fairExposureAll.neverExposedCount,
          exposureRateStdDev: fairExposureAll.exposureRateStdDev,
          jainsFairnessIndex: fairExposureAll.jainsFairnessIndex,
          integrityErrorCount: fairExposureAll.integrityErrorCount,
        },
        socialImpactSignals: {
          firstDiscoverySelfReports: fbFirstYes,
          firstDiscoveryRatePct: safePercent(fbFirstYes, fbFirstKnown.length),
          selfReportedVisits: fbVisitsYes,
          selfReportedPurchases: fbPurchasesYes,
          vendorConfirmedOutcomes: 0,
          vendorConfirmedStatus: 'DEFERRED_REAL_PILOT' as const,
        },
        dailySeries,
      },
      userJourneys: {
        foodSession: buildFoodJourneyFunnel(),
        surpriseMe: buildSurpriseJourneyFunnel(),
        exploreMap: buildExploreJourneyFunnel(),
      },
      foodSessionPerformance: {
        validSubmitted: foodValidSubmitted,
        withResults: foodOk.length,
        emptyResults: foodEmpty.length,
        systemFailed: foodFailed,
        resultSuccessRatePct: safePercent(foodOk.length, foodValidSubmitted),
        emptyResultRatePct: safePercent(foodEmpty.length, foodValidSubmitted),
        meanEligiblePoolSize: computeMean(foodSessions.map((s) => s.eligible_count)),
        meanGeneratedCount: computeMean(foodOk.map((s) => s.generated_count)),
        medianServerProcessingMs: computeMedian(processingDurations),
        medianSearchToResultMs: computeMedian(searchToResultDurations),
        humanDecisionTimeNote:
          'Thời gian xử lý hệ thống (ms) được tách riêng khỏi Human Decision Time (giây) trong nghiên cứu UX.',
        resultCountDistribution: resultCountDist,
        topCategories: Array.from(filterCategoryCounts.entries())
          .map(([label, count]) => ({ label, count }))
          .sort((a, b) => b.count - a.count)
          .slice(0, 8),
        topZones: Array.from(filterZoneCounts.entries())
          .map(([label, count]) => ({ label, count }))
          .sort((a, b) => b.count - a.count)
          .slice(0, 8),
        topFilterCombinations: Array.from(filterComboCounts.entries())
          .map(([combo, count]) => ({ combo, count }))
          .sort((a, b) => b.count - a.count)
          .slice(0, 8),
        emptyResultReasons: Array.from(emptyReasons.entries())
          .map(([reason, count]) => ({ reason, count }))
          .sort((a, b) => b.count - a.count)
          .slice(0, 6),
        profileOpens: userEvents.filter(
          (e) => e.discovery_method === 'food_session' && e.event_type === 'vendor_profile_opened'
        ).length,
        directionsClicks: userEvents.filter(
          (e) => e.discovery_method === 'food_session' && e.event_type === 'directions_clicked'
        ).length,
        externalSearchClicks: userEvents.filter(
          (e) => e.discovery_method === 'food_session' && e.event_type === 'external_map_search_clicked'
        ).length,
      },
      surpriseMePerformance: {
        totalSessions: surpriseSessions.length,
        initialRevealSessions: surpriseSessionsWithInitialReveal.size,
        initialRevealSuccessRatePct: safePercent(
          surpriseSessionsWithInitialReveal.size,
          surpriseSessions.length
        ),
        firstRerollSessions: surpriseSessionsWithReroll1.size,
        secondRerollSessions: surpriseSessionsWithReroll2.size,
        rerollAdoptionRatePct: safePercent(
          surpriseSessionsWithReroll1.size,
          surpriseSessionsWithInitialReveal.size
        ),
        secondRerollRatePct: safePercent(
          surpriseSessionsWithReroll2.size,
          surpriseSessionsWithReroll1.size
        ),
        secondRerollDenominatorNote: 'Mẫu số = số phiên đã thực hiện reroll lần 1 hợp lệ.',
        exhaustedSessions: surpriseExhaustedSessions.size,
        exhaustedRatePct: safePercent(surpriseExhaustedSessions.size, surpriseSessions.length),
        limitReachedSessions: surpriseLimitSessions.size,
        limitReachedRatePct: safePercent(surpriseLimitSessions.size, surpriseSessions.length),
        profileOpens: userEvents.filter(
          (e) => e.discovery_method === 'surprise_me' && e.event_type === 'vendor_profile_opened'
        ).length,
        directionsClicks: userEvents.filter(
          (e) => e.discovery_method === 'surprise_me' && e.event_type === 'directions_clicked'
        ).length,
        externalSearchClicks: userEvents.filter(
          (e) => e.discovery_method === 'surprise_me' && e.event_type === 'external_map_search_clicked'
        ).length,
      },
      exploreMapAndNavigation: {
        mapOpens: mapOpenedCount,
        mapReady: mapReadyCount,
        mapReadyRatePct: safePercent(mapReadyCount, mapOpenedCount),
        mapSearchSubmitted: mapSearchSubmittedCount,
        mapSearchEmpty: mapSearchEmptyCount,
        mapSearchResultRatePct: safePercent(
          Math.max(0, mapSearchSubmittedCount - mapSearchEmptyCount),
          mapSearchSubmittedCount
        ),
        smartFilterApplied: countByType.get('map_filter_applied') ?? 0,
        markerSelected: countByType.get('map_marker_selected') ?? 0,
        sharedLandmarkSelected: countByType.get('map_landmark_selected') ?? 0,
        listSelected: countByType.get('map_list_selected') ?? 0,
        quickPreviewOpened: countByType.get('map_quick_preview_opened') ?? 0,
        searchThisArea: countByType.get('map_search_this_area') ?? 0,
        fallbackUsed: countByType.get('map_fallback_used') ?? 0,
        navigationBreakdown: {
          externalMapsSearchClicks: externalSearchEvents.length,
          totalDirectionsClicks: directionsEvents.length,
          coordinateDirectionsClicks: coordinateDirClicks,
          addressDirectionsClicks: addressDirClicks,
          landmarkDirectionsClicks: landmarkDirClicks,
          otherDirectionsClicks: otherDirClicks,
        },
        liveDataCoverage: liveLocationCoverage,
      },
      fairDiscovery: {
        lockedFormula: {
          smoothedExposure: 'E = (I + 2) / (N + 4)',
          fairnessPriority: 'F = 1 - E',
          surpriseWeight: 'w = 0.2 + 0.8 * F',
          relevanceBandWidth: 10,
          foodSessionCap: 5,
          surpriseMaxReveals: 3,
          impressionThreshold: '>= 50% visible for >= 1000ms continuous (tab active)',
          rollingWindowDays: 28,
        },
        observedAllFair: fairExposureAll,
        observedFoodSession: fairExposureFood,
        observedSurpriseMe: fairExposureSurprise,
        experiments,
      },
      vendorExposure: {
        byFoodSession: fairExposureFood.vendors,
        bySurpriseMe: fairExposureSurprise.vendors,
        byExploreMap: Array.from(exploreVendorEngagement.entries())
          .map(([vendorId, stats]) => ({
            vendorId,
            vendorName: resolveVendorName(vendorId),
            ...stats,
          }))
          .sort((a, b) => b.directions + b.profileOpens - (a.directions + a.profileOpens)),
      },
      socialImpactAndResearch: {
        evidenceLadder: SOCIAL_IMPACT_EVIDENCE_LADDER,
        kpiReconciliation,
        voluntaryFeedbackSummary: {
          totalResponses: feedbacks.length,
          firstDiscoveryYes: fbFirstYes,
          firstDiscoveryKnownDenominator: fbFirstKnown.length,
          firstDiscoveryRatePct: safePercent(fbFirstYes, fbFirstKnown.length),
          infoAccurateCount: fbAccurateCount,
          infoAccuracyDenominator: fbAccuracyAnswered.length,
          infoAccuracyRatePct: safePercent(fbAccurateCount, fbAccuracyAnswered.length),
          selfReportedVisits: fbVisitsYes,
          selfReportedPurchases: fbPurchasesYes,
          meanSatisfactionScore: computeMean(fbScores),
          privacyNotice: 'Phản hồi lưu riêng tư theo D18, không công khai điểm sao hay nhận xét tiêu cực.',
        },
        uxResearch: researchAnalytics,
        vendorDigitalPresence: {
          candidateRecordsTotal: liveCandidateCount,
          candidateWithOsmCoordinates: liveLocationCoverage.withCoordinates,
          candidateWithDirections: liveLocationCoverage.directionsEligible,
          consentedVendorsRealPilot: consentedCount,
          publishedVendorsRealPilot: publishedCount,
          realPilotStatus: 'LOCKED_DEMO_SCOPE' as const,
        },
      },
      dataQualityAndReports: {
        reportAnalytics,
        operationalEventsCount: operationalEvents.length,
        integrityChecks: {
          exposureViolationsIN: fairExposureAll.integrityErrorCount,
          exposureViolationsDetail: fairExposureAll.integrityErrors,
          sqliteIntegrityOk: this.store.checkIntegrity(),
          realPilotLocked: process.env.ENABLE_REAL_PILOT !== 'true',
          candidateDbIsolated: publishedCount === 0,
        },
        metricDictionary: Object.values(METRIC_DICTIONARY),
      },
    };
  }

  public getReportAnalytics(fromIso: string, toIso: string) {
    const reports = this.store.db
      .prepare(
        `SELECT id, category, severity, status, created_at, moderated_at
         FROM community_reports
         WHERE created_at >= ? AND created_at <= ?
         ORDER BY created_at DESC`
      )
      .all(fromIso, toIso) as Array<{
      id: string;
      category: string;
      severity: string;
      status: string;
      created_at: string;
      moderated_at: string | null;
    }>;

    const byCategory = new Map<string, number>();
    const byStatus = new Map<string, number>();
    const reviewHours: number[] = [];
    const resolutionHours: number[] = [];

    for (const r of reports) {
      byCategory.set(r.category, (byCategory.get(r.category) ?? 0) + 1);
      byStatus.set(r.status, (byStatus.get(r.status) ?? 0) + 1);
      if (r.moderated_at) {
        const diffHrs = (Date.parse(r.moderated_at) - Date.parse(r.created_at)) / (1000 * 60 * 60);
        if (Number.isFinite(diffHrs) && diffHrs >= 0) {
          reviewHours.push(diffHrs);
          if (r.status === 'resolved' || r.status === 'verified') {
            resolutionHours.push(diffHrs);
          }
        }
      }
    }

    const locationCorrections = this.store.db
      .prepare(
        `SELECT COUNT(*) AS cnt FROM audit_logs
         WHERE action LIKE '%location%' AND created_at >= ? AND created_at <= ?`
      )
      .get(fromIso, toIso) as { cnt: number };

    const missingDataCandidates = this.store.db
      .prepare(
        `SELECT COUNT(*) AS cnt FROM candidate_location_enrichments
         WHERE location_match_level = 'level_d_unresolved_or_review_required'
            OR review_status IN ('needs_review', 'unresolved')`
      )
      .get() as { cnt: number };

    return {
      totalSubmitted: reports.length,
      verifiedCount: byStatus.get('verified') ?? 0,
      inProgressCount:
        (byStatus.get('submitted') ?? 0) +
        (byStatus.get('pending_review') ?? 0) +
        (byStatus.get('under_review') ?? 0),
      resolvedCount: byStatus.get('resolved') ?? 0,
      rejectedCount: byStatus.get('rejected') ?? 0,
      criticalCount: reports.filter((r) => r.severity === 'critical_p0').length,
      byCategory: Array.from(byCategory.entries()).map(([category, count]) => ({ category, count })),
      byStatus: Array.from(byStatus.entries()).map(([status, count]) => ({ status, count })),
      medianTimeToFirstReviewHours: computeMedian(reviewHours),
      medianTimeToResolutionHours: computeMedian(resolutionHours),
      locationCorrectionsCount: Number(locationCorrections.cnt ?? 0),
      recordsNeedingDataCount: Number(missingDataCandidates.cnt ?? 0),
      disclaimer:
        'Phản ánh chưa xác minh không được xem là vi phạm đã kết luận; hệ thống không tạo Food Safety Score.',
    };
  }

  public getUxResearchAnalytics(cohort?: string) {
    const rows = (
      cohort
        ? this.store.db
            .prepare(`SELECT * FROM ux_research_records WHERE cohort = ? ORDER BY created_at DESC`)
            .all(cohort)
        : this.store.db
            .prepare(`SELECT * FROM ux_research_records ORDER BY created_at DESC`)
            .all()
    ) as Array<{
      record_id: string;
      participant_code: string;
      cohort: string;
      task_id: string;
      method: 'current_behavior' | 'goc_an_ngon';
      task_order: 'AB' | 'BA';
      duration_seconds: number | null;
      completion_status: 'completed' | 'failed' | 'timeout';
      constraint_satisfied: number;
      ease_of_use: number | null;
      confidence_score: number | null;
      satisfaction_score: number | null;
      first_discovery: 'yes' | 'no' | 'unknown';
      notes: string;
      created_at: string;
    }>;

    const summarizeMethod = (method: 'current_behavior' | 'goc_an_ngon') => {
      const mRows = rows.filter((r) => r.method === method);
      const completed = mRows.filter((r) => r.completion_status === 'completed');
      const satisfied = mRows.filter((r) => r.constraint_satisfied === 1);
      const completedAndSatisfied = mRows.filter(
        (r) => r.completion_status === 'completed' && r.constraint_satisfied === 1
      );
      const failed = mRows.filter((r) => r.completion_status === 'failed').length;
      const timeout = mRows.filter((r) => r.completion_status === 'timeout').length;
      const completedDurations = completed
        .map((r) => r.duration_seconds)
        .filter((v): v is number => typeof v === 'number' && v >= 0);

      const firstDiscKnown = mRows.filter(
        (r) => r.first_discovery === 'yes' || r.first_discovery === 'no'
      );
      const firstDiscYes = firstDiscKnown.filter((r) => r.first_discovery === 'yes').length;

      return {
        method,
        totalTasks: mRows.length,
        completedTasks: completed.length,
        completedAndSatisfiedTasks: completedAndSatisfied.length,
        failedTasks: failed,
        timeoutTasks: timeout,
        completionRatePct: safePercent(completedAndSatisfied.length, mRows.length),
        constraintSatisfactionRatePct: safePercent(satisfied.length, mRows.length),
        medianDurationSeconds: computeMedian(completedDurations),
        meanEaseOfUse: computeMean(
          mRows.map((r) => r.ease_of_use).filter((v): v is number => v !== null)
        ),
        meanConfidence: computeMean(
          mRows.map((r) => r.confidence_score).filter((v): v is number => v !== null)
        ),
        meanSatisfaction: computeMean(
          mRows.map((r) => r.satisfaction_score).filter((v): v is number => v !== null)
        ),
        firstDiscoveryRatePct: safePercent(firstDiscYes, firstDiscKnown.length),
      };
    };

    const baseline = summarizeMethod('current_behavior');
    const gocAnNgon = summarizeMethod('goc_an_ngon');

    const timeReductionPct =
      baseline.medianDurationSeconds !== null &&
      baseline.medianDurationSeconds > 0 &&
      gocAnNgon.medianDurationSeconds !== null
        ? Math.round(
            ((baseline.medianDurationSeconds - gocAnNgon.medianDurationSeconds) /
              baseline.medianDurationSeconds) *
              10000
          ) / 100
        : null;

    // Paired within-participant time delta when same participant completed both methods
    const byParticipant = new Map<string, { base?: number; gan?: number }>();
    for (const r of rows) {
      if (r.completion_status !== 'completed' || r.duration_seconds === null) continue;
      const cur = byParticipant.get(r.participant_code) ?? {};
      if (r.method === 'current_behavior') cur.base = r.duration_seconds;
      else cur.gan = r.duration_seconds;
      byParticipant.set(r.participant_code, cur);
    }
    const pairedDeltas = Array.from(byParticipant.values())
      .filter((p) => p.base !== undefined && p.gan !== undefined)
      .map((p) => p.base! - p.gan!);

    const cohorts = Array.from(new Set(rows.map((r) => r.cohort)));
    const uniqueParticipants = new Set(rows.map((r) => r.participant_code)).size;

    return {
      uniqueParticipants,
      totalRecords: rows.length,
      cohorts,
      orderSplit: {
        AB: new Set(rows.filter((r) => r.task_order === 'AB').map((r) => r.participant_code)).size,
        BA: new Set(rows.filter((r) => r.task_order === 'BA').map((r) => r.participant_code)).size,
      },
      currentBehavior: baseline,
      gocAnNgon,
      comparison: {
        timeReductionPct,
        pairedParticipantCount: pairedDeltas.length,
        medianWithinParticipantSecondsSaved: computeMedian(pairedDeltas),
      },
      records: rows.slice(0, 100),
    };
  }

  public saveExperiment(record: {
    experimentId: string;
    datasetId: string;
    datasetHash: string;
    algorithmVersion: string;
    businessRuleVersion: string;
    randomSeed: number;
    mode: 'food_session' | 'surprise_me';
    sessionCount: number;
    parameters: Record<string, unknown>;
    assumptions: string[];
    resultSummary: Record<string, unknown>;
    runtimeMs: number;
    environment: string;
    actorId: string | null;
  }): void {
    this.store.db
      .prepare(
        `INSERT OR REPLACE INTO fair_discovery_experiments (
          experiment_id, dataset_id, dataset_hash, algorithm_version, business_rule_version,
          random_seed, mode, session_count, parameters_json, assumptions_json,
          result_summary_json, runtime_ms, environment, actor_id, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        record.experimentId,
        record.datasetId,
        record.datasetHash,
        record.algorithmVersion,
        record.businessRuleVersion,
        record.randomSeed,
        record.mode,
        record.sessionCount,
        JSON.stringify(record.parameters),
        JSON.stringify(record.assumptions),
        JSON.stringify(record.resultSummary),
        record.runtimeMs,
        record.environment,
        record.actorId,
        new Date().toISOString()
      );
  }

  public listExperiments(limit = 20) {
    const rows = this.store.db
      .prepare(
        `SELECT * FROM fair_discovery_experiments ORDER BY created_at DESC LIMIT ?`
      )
      .all(Math.max(1, Math.min(100, limit))) as Array<{
      experiment_id: string;
      dataset_id: string;
      dataset_hash: string;
      algorithm_version: string;
      business_rule_version: string;
      random_seed: number;
      mode: 'food_session' | 'surprise_me';
      session_count: number;
      parameters_json: string;
      assumptions_json: string;
      result_summary_json: string;
      runtime_ms: number;
      environment: string;
      created_at: string;
    }>;

    return rows.map((r) => ({
      experimentId: r.experiment_id,
      datasetId: r.dataset_id,
      datasetHash: r.dataset_hash,
      algorithmVersion: r.algorithm_version,
      businessRuleVersion: r.business_rule_version,
      randomSeed: r.random_seed,
      mode: r.mode,
      sessionCount: r.session_count,
      parameters: parseSafeJson<Record<string, unknown>>(r.parameters_json, {}),
      assumptions: parseSafeJson<string[]>(r.assumptions_json, []),
      resultSummary: parseSafeJson<Record<string, unknown>>(r.result_summary_json, {}),
      runtimeMs: r.runtime_ms,
      environment: r.environment,
      createdAt: r.created_at,
    }));
  }

  public listRawEvents(filters: AnalyticsQueryFilters, limit = 100) {
    const { fromIso, toIso } = this.normalizeDateWindow(filters.from, filters.to);
    const origins = resolveOriginList(filters.originScope);
    const modes: AnalyticsCatalogMode[] =
      filters.catalogMode === 'all' ? ['public_demo', 'internal_preview'] : [filters.catalogMode];
    const modePlaceholders = modes.map(() => '?').join(',');
    const originPlaceholders = origins.map(() => '?').join(',');

    return this.store.db
      .prepare(
        `SELECT event_id, schema_version, event_type, occurred_at, received_at, journey_id,
                session_id, catalog_mode, event_origin, discovery_method, vendor_id,
                candidate_vendor_id, idempotency_key, metadata_json
         FROM analytics_events
         WHERE catalog_mode IN (${modePlaceholders})
           AND event_origin IN (${originPlaceholders})
           AND received_at >= ? AND received_at <= ?
         ORDER BY received_at DESC
         LIMIT ?`
      )
      .all(...modes, ...origins, fromIso, toIso, Math.max(1, Math.min(500, limit)));
  }

  public listPrivateFeedback(filters: AnalyticsQueryFilters, limit = 100) {
    const { fromIso, toIso } = this.normalizeDateWindow(filters.from, filters.to);
    const origins = resolveOriginList(filters.originScope);
    const modes: AnalyticsCatalogMode[] =
      filters.catalogMode === 'all' ? ['public_demo', 'internal_preview'] : [filters.catalogMode];
    const modePlaceholders = modes.map(() => '?').join(',');
    const originPlaceholders = origins.map(() => '?').join(',');

    return this.store.db
      .prepare(
        `SELECT feedback_id, session_id, catalog_mode, event_origin, vendor_id, candidate_vendor_id,
                found_suitable, decision_seconds, first_discovery, info_helpful, opened_maps,
                self_reported_visit, self_reported_purchase, satisfaction_score, comment_sanitized, created_at
         FROM analytics_voluntary_feedback
         WHERE catalog_mode IN (${modePlaceholders})
           AND event_origin IN (${originPlaceholders})
           AND created_at >= ? AND created_at <= ?
         ORDER BY created_at DESC
         LIMIT ?`
      )
      .all(...modes, ...origins, fromIso, toIso, Math.max(1, Math.min(500, limit)));
  }
}
