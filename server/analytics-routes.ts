import express, { type Router } from 'express';
import {
  extractBearerToken,
  isInternalPreviewActiveForToken,
  requireAdminAuth,
  requirePermission,
  verifyAdminToken,
  type AuthenticatedRequest,
} from './auth-rbac';
import type { LocalPhase5Database } from './db-store';
import {
  AnalyticsRepository,
  type AnalyticsQueryFilters,
  type UxResearchRecordInput,
} from './analytics-repository';
import {
  runCounterfactualExperiment,
  type ExperimentDatasetId,
  type ExperimentMode,
} from './fair-discovery-lab';
import {
  buildAnalyticsCsvExport,
  VALID_EXPORT_REPORT_TYPES,
  type AnalyticsExportReportType,
} from './analytics-csv';
import {
  VALID_ANALYTICS_EVENT_TYPES,
  type AnalyticsCatalogMode,
  type AnalyticsDiscoveryMethod,
  type AnalyticsEventOrigin,
  type AnalyticsEventType,
} from '../src/lib/analytics-registry';

/**
 * GÓC ĂN NGON — Phase 6 Analytics, Fair Discovery Lab, UX Research & Safe CSV Export API Router
 *
 * Security controls (Sections 56, 57, 62, 63):
 * - Reuses existing 6 RBAC roles (zero new 'analyst' role).
 * - Aggregated Analytics Dashboard & Experiments: requireAdminAuth + view_audit_logs (owner/admin/moderator/viewer).
 * - Raw Event Logs, Private Feedback (D18), CSV Export, Experiment Execution, Research Mutations:
 *   requireAdminAuth + manage_roles (owner/admin only; viewer receives 403).
 * - Public ingestion enforces server-authoritative received_at, session ownership, catalog mode
 *   authorization (internal_preview requires active admin preview session), rate limiting,
 *   and rejects client-supplied N/I/exposureScore/ranking.
 * - Cache-Control: no-store on all admin analytics endpoints.
 */

const FORBIDDEN_CLIENT_AGGREGATE_FIELDS = [
  'N',
  'I',
  'eligibleSessions',
  'displayedSessions',
  'exposureScore',
  'smoothedExposure',
  'ranking',
  'fairnessPriority',
];

function hasForbiddenAggregateField(body: Record<string, unknown>): string | null {
  for (const field of FORBIDDEN_CLIENT_AGGREGATE_FIELDS) {
    if (field in body) return field;
  }
  return null;
}

export function createAnalyticsRouter(store: LocalPhase5Database): Router {
  const router = express.Router();
  const repo = new AnalyticsRepository(store);

  // Dedicated sliding-window rate limiter for public analytics ingestion
  const rateBuckets = new Map<string, number[]>();
  function isAnalyticsRateLimited(key: string, maxRequests = 120, windowMs = 60_000): boolean {
    const now = Date.now();
    const list = (rateBuckets.get(key) ?? []).filter((t) => now - t < windowMs);
    if (list.length >= maxRequests) {
      rateBuckets.set(key, list);
      return true;
    }
    list.push(now);
    rateBuckets.set(key, list);
    return false;
  }

  // Enforce no-store on all admin analytics endpoints
  router.use('/admin/analytics', (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.setHeader('Pragma', 'no-cache');
    next();
  });

  /**
   * Resolves and authorizes (catalogMode, eventOrigin) strictly on the server.
   * Clients CANNOT spoof internal_preview without an active admin preview session,
   * nor spoof human_usage in Demo mode.
   */
  function resolveAuthoritativeOriginAndMode(
    req: express.Request,
    requestedMode: unknown
  ): {
    ok: boolean;
    catalogMode: AnalyticsCatalogMode;
    eventOrigin: AnalyticsEventOrigin;
    reason?: string;
    httpStatus: number;
  } {
    const rawMode = typeof requestedMode === 'string' ? requestedMode : 'public_demo';
    if (rawMode === 'real_pilot') {
      return {
        ok: false,
        catalogMode: 'real_pilot',
        eventOrigin: 'unknown',
        reason: 'Real Pilot đang khóa trong phạm vi Functional MVP Demo.',
        httpStatus: 403,
      };
    }
    if (rawMode !== 'public_demo' && rawMode !== 'internal_preview') {
      return {
        ok: false,
        catalogMode: 'public_demo',
        eventOrigin: 'unknown',
        reason: 'catalogMode không hợp lệ (chỉ chấp nhận public_demo hoặc internal_preview).',
        httpStatus: 400,
      };
    }

    const token = extractBearerToken(req);
    const admin = token ? verifyAdminToken(token) : null;

    if (rawMode === 'internal_preview') {
      if (!admin || !isInternalPreviewActiveForToken(admin.jti)) {
        return {
          ok: false,
          catalogMode: 'internal_preview',
          eventOrigin: 'unknown',
          reason: 'Yêu cầu phiên Admin đang bật Internal Preview để ghi nhận sự kiện internal_preview.',
          httpStatus: 403,
        };
      }
      const supervisedMode = req.headers['x-research-session-mode'];
      if (
        supervisedMode === 'human_demo_test' &&
        (admin.role === 'owner' || admin.role === 'admin')
      ) {
        return { ok: true, catalogMode: 'internal_preview', eventOrigin: 'human_demo_test', httpStatus: 200 };
      }
      return { ok: true, catalogMode: 'internal_preview', eventOrigin: 'staff_test', httpStatus: 200 };
    }

    // public_demo mode
    const testHeader = req.headers['x-analytics-test-origin'];
    if (testHeader === 'automated_test') {
      return { ok: true, catalogMode: 'public_demo', eventOrigin: 'automated_test', httpStatus: 200 };
    }
    if (admin) {
      return { ok: true, catalogMode: 'public_demo', eventOrigin: 'staff_test', httpStatus: 200 };
    }
    return { ok: true, catalogMode: 'public_demo', eventOrigin: 'human_demo_test', httpStatus: 200 };
  }

  function parseFiltersFromQuery(query: express.Request['query']): AnalyticsQueryFilters {
    const rawCatalog = String(query.catalogMode ?? 'all');
    const catalogMode: AnalyticsQueryFilters['catalogMode'] =
      rawCatalog === 'public_demo' || rawCatalog === 'internal_preview' ? rawCatalog : 'all';

    const rawOrigin = String(query.originScope ?? 'human_valid');
    const originScope: AnalyticsQueryFilters['originScope'] =
      rawOrigin === 'human_valid' ||
      rawOrigin === 'staff_test' ||
      rawOrigin === 'automated_test' ||
      rawOrigin === 'synthetic_simulation' ||
      rawOrigin === 'all_non_sim'
        ? rawOrigin
        : 'human_valid';

    const rawMethod = String(query.discoveryMethod ?? 'all');
    const discoveryMethod: AnalyticsQueryFilters['discoveryMethod'] =
      rawMethod === 'food_session' ||
      rawMethod === 'surprise_me' ||
      rawMethod === 'explore_map' ||
      rawMethod === 'direct' ||
      rawMethod === 'operations'
        ? rawMethod
        : 'all';

    return {
      from: typeof query.from === 'string' && query.from.trim() ? query.from.trim() : undefined,
      to: typeof query.to === 'string' && query.to.trim() ? query.to.trim() : undefined,
      catalogMode,
      originScope,
      discoveryMethod,
      categoryId:
        typeof query.categoryId === 'string' && query.categoryId.trim()
          ? query.categoryId.trim().slice(0, 48)
          : 'all',
      zoneCode:
        typeof query.zoneCode === 'string' && query.zoneCode.trim()
          ? query.zoneCode.trim().slice(0, 48)
          : 'all',
      researchCohort:
        typeof query.researchCohort === 'string' && query.researchCohort.trim()
          ? query.researchCohort.trim().slice(0, 64)
          : 'all',
    };
  }

  // =========================================================================
  // 1. PUBLIC / SESSION ANALYTICS INGESTION (Validated, Rate-Limited, Idempotent)
  // =========================================================================

  router.post('/analytics/sessions', (req, res) => {
    const rateKey = `sess:${req.ip ?? 'local'}`;
    if (isAnalyticsRateLimited(rateKey, 90, 60_000)) {
      res.status(429).json({ error: 'RATE_LIMITED', message: 'Quá nhiều yêu cầu phiên analytics.' });
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const forbiddenField = hasForbiddenAggregateField(body);
    if (forbiddenField) {
      res.status(400).json({
        error: 'FORBIDDEN_CLIENT_FIELD',
        message: `Client không được gửi trực tiếp trường "${forbiddenField}".`,
      });
      return;
    }

    const authMode = resolveAuthoritativeOriginAndMode(req, body.catalogMode);
    if (!authMode.ok) {
      res.status(authMode.httpStatus).json({ error: 'FORBIDDEN_MODE', message: authMode.reason });
      return;
    }

    const discoveryMethod = String(body.discoveryMethod ?? 'food_session');
    if (
      discoveryMethod !== 'food_session' &&
      discoveryMethod !== 'surprise_me' &&
      discoveryMethod !== 'explore_map' &&
      discoveryMethod !== 'direct'
    ) {
      res.status(400).json({ error: 'INVALID_DISCOVERY_METHOD', message: 'discoveryMethod không hợp lệ.' });
      return;
    }

    const eligibleVendorIds = Array.isArray(body.eligibleVendorIds)
      ? body.eligibleVendorIds.filter((v): v is string => typeof v === 'string').slice(0, 200)
      : [];
    const generatedVendorIds = Array.isArray(body.generatedVendorIds)
      ? body.generatedVendorIds.filter((v): v is string => typeof v === 'string').slice(0, 10)
      : [];

    const result = repo.registerSession({
      sessionId: typeof body.sessionId === 'string' ? body.sessionId : undefined,
      journeyId: typeof body.journeyId === 'string' ? body.journeyId : '',
      catalogMode: authMode.catalogMode,
      eventOrigin: authMode.eventOrigin,
      discoveryMethod,
      status:
        body.status === 'ok' || body.status === 'empty' || body.status === 'failed' || body.status === 'active'
          ? body.status
          : undefined,
      eligibleVendorIds,
      generatedVendorIds,
      filters:
        body.filters && typeof body.filters === 'object' && !Array.isArray(body.filters)
          ? (body.filters as Record<string, unknown>)
          : {},
      processingMs: typeof body.processingMs === 'number' ? body.processingMs : null,
      searchToResultMs: typeof body.searchToResultMs === 'number' ? body.searchToResultMs : null,
      researchCohort: typeof body.researchCohort === 'string' ? body.researchCohort : null,
    });

    if (!result.ok) {
      res.status(result.httpStatus).json({ error: 'SESSION_REJECTED', message: result.reason });
      return;
    }

    res.status(201).json({
      ok: true,
      sessionId: result.sessionId,
      catalogMode: authMode.catalogMode,
      eventOrigin: authMode.eventOrigin,
      expiresAt: result.expiresAt,
    });
  });

  router.post('/analytics/events', (req, res) => {
    const rateKey = `ev:${req.ip ?? 'local'}`;
    if (isAnalyticsRateLimited(rateKey, 240, 60_000)) {
      res.status(429).json({ error: 'RATE_LIMITED', message: 'Quá nhiều yêu cầu sự kiện analytics.' });
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const forbiddenField = hasForbiddenAggregateField(body);
    if (forbiddenField) {
      res.status(400).json({
        error: 'FORBIDDEN_CLIENT_FIELD',
        message: `Client không được gửi trực tiếp trường "${forbiddenField}".`,
      });
      return;
    }

    const authMode = resolveAuthoritativeOriginAndMode(req, body.catalogMode);
    if (!authMode.ok) {
      res.status(authMode.httpStatus).json({ error: 'FORBIDDEN_MODE', message: authMode.reason });
      return;
    }

    const eventType = String(body.eventType ?? '') as AnalyticsEventType;
    if (!VALID_ANALYTICS_EVENT_TYPES.has(eventType)) {
      res.status(400).json({ error: 'INVALID_EVENT_TYPE', message: 'eventType không thuộc Event Registry.' });
      return;
    }

    const rawMethod = String(body.discoveryMethod ?? 'direct') as AnalyticsDiscoveryMethod;
    const validMethods = new Set<AnalyticsDiscoveryMethod>([
      'food_session',
      'surprise_me',
      'explore_map',
      'direct',
      'operations',
    ]);
    const discoveryMethod = validMethods.has(rawMethod) ? rawMethod : 'direct';

    const result = repo.recordEvent({
      eventId: typeof body.eventId === 'string' ? body.eventId : undefined,
      eventType,
      occurredAt: typeof body.occurredAt === 'string' ? body.occurredAt : undefined,
      journeyId: typeof body.journeyId === 'string' ? body.journeyId : null,
      sessionId: typeof body.sessionId === 'string' ? body.sessionId : null,
      recommendationId: typeof body.recommendationId === 'string' ? body.recommendationId : null,
      catalogMode: authMode.catalogMode,
      eventOrigin: authMode.eventOrigin,
      discoveryMethod,
      vendorId: typeof body.vendorId === 'string' ? body.vendorId : null,
      candidateVendorId: typeof body.candidateVendorId === 'string' ? body.candidateVendorId : null,
      locationId: typeof body.locationId === 'string' ? body.locationId : null,
      idempotencyKey: typeof body.idempotencyKey === 'string' ? body.idempotencyKey : null,
      metadata:
        body.metadata && typeof body.metadata === 'object' && !Array.isArray(body.metadata)
          ? (body.metadata as Record<string, unknown>)
          : {},
    });

    if (!result.accepted && !result.duplicate) {
      res.status(result.httpStatus).json({ error: 'EVENT_REJECTED', message: result.reason });
      return;
    }

    res.status(result.httpStatus).json({
      ok: true,
      accepted: result.accepted,
      duplicate: result.duplicate,
      eventId: result.eventId,
      idempotencyKey: result.idempotencyKey,
      catalogMode: authMode.catalogMode,
      eventOrigin: authMode.eventOrigin,
    });
  });

  router.post('/analytics/feedback', (req, res) => {
    const rateKey = `fb:${req.ip ?? 'local'}`;
    if (isAnalyticsRateLimited(rateKey, 30, 60_000)) {
      res.status(429).json({ error: 'RATE_LIMITED', message: 'Quá nhiều lượt gửi phản hồi.' });
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const authMode = resolveAuthoritativeOriginAndMode(req, body.catalogMode);
    if (!authMode.ok) {
      res.status(authMode.httpStatus).json({ error: 'FORBIDDEN_MODE', message: authMode.reason });
      return;
    }

    const pickOpt = <T extends string>(val: unknown, allowed: readonly T[], fallback: T): T =>
      typeof val === 'string' && (allowed as readonly string[]).includes(val) ? (val as T) : fallback;

    const result = repo.recordVoluntaryFeedback({
      sessionId: typeof body.sessionId === 'string' ? body.sessionId : null,
      catalogMode: authMode.catalogMode,
      eventOrigin: authMode.eventOrigin,
      vendorId: typeof body.vendorId === 'string' ? body.vendorId : null,
      candidateVendorId: typeof body.candidateVendorId === 'string' ? body.candidateVendorId : null,
      foundSuitable: pickOpt(body.foundSuitable, ['yes', 'no', 'skip'] as const, 'skip'),
      decisionSeconds: typeof body.decisionSeconds === 'number' ? body.decisionSeconds : null,
      firstDiscovery: pickOpt(body.firstDiscovery, ['yes', 'no', 'unknown', 'skip'] as const, 'skip'),
      infoHelpful: pickOpt(body.infoHelpful, ['accurate', 'minor_diff', 'inaccurate', 'skip'] as const, 'skip'),
      openedMaps: pickOpt(body.openedMaps, ['yes', 'no', 'skip'] as const, 'skip'),
      selfReportedVisit: pickOpt(body.selfReportedVisit, ['yes', 'no', 'skip'] as const, 'skip'),
      selfReportedPurchase: pickOpt(body.selfReportedPurchase, ['yes', 'no', 'skip'] as const, 'skip'),
      satisfactionScore: typeof body.satisfactionScore === 'number' ? body.satisfactionScore : null,
      comment: typeof body.comment === 'string' ? body.comment : '',
    });

    if (!result.ok) {
      res.status(result.httpStatus).json({ error: 'FEEDBACK_REJECTED', message: result.reason });
      return;
    }

    res.status(201).json({
      ok: true,
      feedbackId: result.feedbackId,
      privacyPolicy: 'D18_PRIVATE_VOLUNTARY',
    });
  });

  // =========================================================================
  // 2. RBAC-PROTECTED ADMIN ANALYTICS DASHBOARD & LAB
  // =========================================================================

  // Aggregated Analytics Dashboard (owner, admin, moderator, viewer via view_audit_logs)
  router.get(
    '/admin/analytics/dashboard',
    requireAdminAuth,
    requirePermission('view_audit_logs'),
    (req: AuthenticatedRequest, res) => {
      try {
        const filters = parseFiltersFromQuery(req.query);
        const snapshot = repo.getDashboardSnapshot(filters);
        res.json(snapshot);
      } catch {
        res.status(500).json({
          error: 'ANALYTICS_QUERY_FAILED',
          message: 'Không thể tổng hợp dữ liệu Analytics tại thời điểm này.',
        });
      }
    }
  );

  // List saved Fair Discovery Experiments (owner, admin, moderator, viewer)
  router.get(
    '/admin/analytics/experiments',
    requireAdminAuth,
    requirePermission('view_audit_logs'),
    (_req, res) => {
      res.json({ items: repo.listExperiments(30) });
    }
  );

  // Run a reproducible Fair Discovery Counterfactual Experiment (owner, admin ONLY)
  router.post(
    '/admin/analytics/experiments/run',
    requireAdminAuth,
    requirePermission('manage_roles'),
    (req: AuthenticatedRequest, res) => {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const datasetId: ExperimentDatasetId =
        body.datasetId === 'public_demo_18' ? 'public_demo_18' : 'internal_preview_127';
      const mode: ExperimentMode = body.mode === 'surprise_me' ? 'surprise_me' : 'food_session';
      const sessionCountRaw = Number(body.sessionCount ?? 500);
      const sessionCount = Number.isFinite(sessionCountRaw)
        ? Math.max(20, Math.min(1000, Math.round(sessionCountRaw)))
        : 500;
      const seedRaw = Number(body.seed ?? 20261201);
      const seed = Number.isFinite(seedRaw) ? Math.abs(Math.round(seedRaw)) : 20261201;
      const visibilityModel =
        body.visibilityModel === 'position_decay_model'
          ? 'position_decay_model'
          : 'full_card_visibility';

      try {
        const report = runCounterfactualExperiment(store, {
          datasetId,
          mode,
          sessionCount,
          seed,
          visibilityModel,
          environment: 'demo_local',
        });

        repo.saveExperiment({
          experimentId: report.experimentId,
          datasetId: report.datasetId,
          datasetHash: report.datasetHash,
          algorithmVersion: report.algorithmVersion,
          businessRuleVersion: report.businessRuleVersion,
          randomSeed: report.randomSeed,
          mode: report.mode,
          sessionCount: report.sessionCount,
          parameters: report.parameters,
          assumptions: report.assumptions,
          resultSummary: {
            catalogCount: report.catalogCount,
            algorithmA: report.algorithmA,
            sensitivityBaseline: report.sensitivityBaseline,
            algorithmB: report.algorithmB,
            deltas: report.deltas,
            honestConclusion: report.honestConclusion,
          },
          runtimeMs: report.runtimeMs,
          environment: report.environment,
          actorId: req.adminUser?.id ?? null,
        });

        store.appendAuditLog({
          actorId: req.adminUser?.id ?? null,
          actorEmail: req.adminUser?.email ?? 'admin@internal',
          actorRole: req.adminUser?.role ?? 'admin',
          action: 'run_fair_discovery_experiment',
          targetType: 'fair_discovery_experiment',
          targetId: report.experimentId,
          outcome: 'success',
          changesSummary: {
            datasetId,
            mode,
            sessionCount,
            seed,
            hcViolations: report.algorithmB.hardConstraintViolations,
          },
        });

        res.status(201).json({ ok: true, report });
      } catch {
        res.status(500).json({
          error: 'EXPERIMENT_RUN_FAILED',
          message: 'Không thể chạy thí nghiệm Fair Discovery tại thời điểm này.',
        });
      }
    }
  );

  // Raw Event Logs (owner, admin ONLY — viewer blocked 403 per Section 56)
  router.get(
    '/admin/analytics/events',
    requireAdminAuth,
    requirePermission('manage_roles'),
    (req, res) => {
      const filters = parseFiltersFromQuery(req.query);
      const limit = Math.max(1, Math.min(200, Number(req.query.limit ?? 100) || 100));
      res.json({ items: repo.listRawEvents(filters, limit) });
    }
  );

  // Private Voluntary Feedback Details (owner, admin ONLY — D18 protection)
  router.get(
    '/admin/analytics/feedback',
    requireAdminAuth,
    requirePermission('manage_roles'),
    (req, res) => {
      const filters = parseFiltersFromQuery(req.query);
      const limit = Math.max(1, Math.min(200, Number(req.query.limit ?? 100) || 100));
      res.json({ items: repo.listPrivateFeedback(filters, limit) });
    }
  );

  // Safe UTF-8 Anti-CSV-Injection Export (owner, admin ONLY)
  router.get(
    '/admin/analytics/export',
    requireAdminAuth,
    requirePermission('manage_roles'),
    (req: AuthenticatedRequest, res) => {
      const reportType = String(req.query.reportType ?? 'product_kpi_summary') as AnalyticsExportReportType;
      if (!VALID_EXPORT_REPORT_TYPES.has(reportType)) {
        res.status(400).json({
          error: 'INVALID_REPORT_TYPE',
          message: `Loại báo cáo xuất "${reportType}" không hợp lệ.`,
        });
        return;
      }

      const filters = parseFiltersFromQuery(req.query);
      const exported = buildAnalyticsCsvExport(repo, reportType, filters);

      store.appendAuditLog({
        actorId: req.adminUser?.id ?? null,
        actorEmail: req.adminUser?.email ?? 'admin@internal',
        actorRole: req.adminUser?.role ?? 'admin',
        action: 'export_analytics_csv',
        targetType: 'analytics_export',
        targetId: reportType,
        outcome: 'success',
        changesSummary: {
          catalogMode: filters.catalogMode,
          originScope: filters.originScope,
          rowCount: exported.rowCount,
        },
      });

      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${exported.filename}"`);
      res.status(200).send(exported.content);
    }
  );

  // UX Research Workspace CRUD & Validated CSV Import (owner, admin ONLY)
  router.post(
    '/admin/analytics/research',
    requireAdminAuth,
    requirePermission('manage_roles'),
    (req: AuthenticatedRequest, res) => {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const input: UxResearchRecordInput = {
        participantCode: String(body.participantCode ?? ''),
        cohort: typeof body.cohort === 'string' ? body.cohort : undefined,
        taskId: String(body.taskId ?? 'T1_BUDGET_35K'),
        method: body.method === 'current_behavior' ? 'current_behavior' : 'goc_an_ngon',
        taskOrder: body.taskOrder === 'BA' ? 'BA' : 'AB',
        durationSeconds:
          body.durationSeconds !== null && body.durationSeconds !== undefined && body.durationSeconds !== ''
            ? Number(body.durationSeconds)
            : null,
        completionStatus:
          body.completionStatus === 'failed' || body.completionStatus === 'timeout'
            ? body.completionStatus
            : 'completed',
        constraintSatisfied: Boolean(body.constraintSatisfied),
        easeOfUse: body.easeOfUse ? Number(body.easeOfUse) : null,
        confidenceScore: body.confidenceScore ? Number(body.confidenceScore) : null,
        satisfactionScore: body.satisfactionScore ? Number(body.satisfactionScore) : null,
        firstDiscovery:
          body.firstDiscovery === 'yes' || body.firstDiscovery === 'no' ? body.firstDiscovery : 'unknown',
        notes: typeof body.notes === 'string' ? body.notes : '',
      };

      const saved = repo.upsertUxResearchRecord(input, req.adminUser?.id ?? null);
      if (!saved.ok) {
        res.status(saved.httpStatus).json({ error: 'RESEARCH_VALIDATION_ERROR', message: saved.reason });
        return;
      }

      store.appendAuditLog({
        actorId: req.adminUser?.id ?? null,
        actorEmail: req.adminUser?.email ?? 'admin@internal',
        actorRole: req.adminUser?.role ?? 'admin',
        action: 'record_ux_research_entry',
        targetType: 'ux_research_record',
        targetId: saved.recordId,
        outcome: 'success',
        changesSummary: {
          participantCode: input.participantCode.toUpperCase(),
          method: input.method,
          completionStatus: input.completionStatus,
        },
      });

      res.status(201).json({
        ok: true,
        recordId: saved.recordId,
        summary: repo.getUxResearchAnalytics(),
      });
    }
  );

  router.post(
    '/admin/analytics/research/import-csv',
    requireAdminAuth,
    requirePermission('manage_roles'),
    (req: AuthenticatedRequest, res) => {
      const csvText = typeof req.body?.csvText === 'string' ? req.body.csvText : '';
      if (!csvText.trim() || csvText.length > 200_000) {
        res.status(400).json({ error: 'INVALID_CSV', message: 'Nội dung CSV trống hoặc vượt giới hạn 200KB.' });
        return;
      }

      const lines = csvText
        .replace(/^\uFEFF/, '')
        .split(/\r?\n/)
        .map((l: string) => l.trim())
        .filter((l: string) => l.length > 0 && !l.startsWith('#'));

      if (lines.length < 2) {
        res.status(400).json({ error: 'INVALID_CSV', message: 'CSV cần tối thiểu 1 dòng tiêu đề và 1 dòng dữ liệu.' });
        return;
      }

      const headers = lines[0].split(',').map((h: string) => h.trim().toLowerCase());
      const col = (name: string) => headers.indexOf(name);
      const requiredCols = ['participant_code', 'task_id', 'method', 'task_order', 'completion_status'];
      const missing = requiredCols.filter((c) => col(c) === -1);
      if (missing.length > 0) {
        res.status(400).json({
          error: 'CSV_MISSING_COLUMNS',
          message: `CSV thiếu cột bắt buộc: ${missing.join(', ')}`,
        });
        return;
      }

      let imported = 0;
      const errors: Array<{ line: number; reason: string }> = [];

      for (let i = 1; i < lines.length; i += 1) {
        const parts = lines[i].split(',').map((p: string) => p.trim().replace(/^"|"$/g, ''));
        const get = (name: string) => {
          const idx = col(name);
          return idx >= 0 && idx < parts.length ? parts[idx] : '';
        };
        const rawMethod = get('method');
        if (rawMethod !== 'current_behavior' && rawMethod !== 'goc_an_ngon') {
          errors.push({ line: i + 1, reason: `method không hợp lệ: ${rawMethod}` });
          continue;
        }
        const rawOrder = get('task_order');
        if (rawOrder !== 'AB' && rawOrder !== 'BA') {
          errors.push({ line: i + 1, reason: `task_order không hợp lệ: ${rawOrder}` });
          continue;
        }
        const rawStatus = get('completion_status');
        if (!['completed', 'failed', 'timeout'].includes(rawStatus)) {
          errors.push({ line: i + 1, reason: `completion_status không hợp lệ: ${rawStatus}` });
          continue;
        }
        const rawDur = get('duration_seconds');
        const resUpsert = repo.upsertUxResearchRecord(
          {
            participantCode: get('participant_code'),
            cohort: get('cohort') || 'demo_ux_cohort_1',
            taskId: get('task_id'),
            method: rawMethod,
            taskOrder: rawOrder,
            durationSeconds: rawDur ? Number(rawDur) : null,
            completionStatus: rawStatus as 'completed' | 'failed' | 'timeout',
            constraintSatisfied: ['1', 'true', 'yes'].includes(get('constraint_satisfied').toLowerCase()),
            easeOfUse: get('ease_of_use') ? Number(get('ease_of_use')) : null,
            confidenceScore: get('confidence_score') ? Number(get('confidence_score')) : null,
            satisfactionScore: get('satisfaction_score') ? Number(get('satisfaction_score')) : null,
            firstDiscovery: (['yes', 'no', 'unknown'].includes(get('first_discovery'))
              ? get('first_discovery')
              : 'unknown') as 'yes' | 'no' | 'unknown',
            notes: get('notes'),
          },
          req.adminUser?.id ?? null
        );
        if (resUpsert.ok) imported += 1;
        else errors.push({ line: i + 1, reason: resUpsert.reason ?? 'Lỗi xác thực dòng' });
      }

      res.status(201).json({
        ok: true,
        importedCount: imported,
        errorCount: errors.length,
        errors: errors.slice(0, 20),
        summary: repo.getUxResearchAnalytics(),
      });
    }
  );

  // Participant withdrawal deletion by anonymous participant_code (Section 59)
  router.delete(
    '/admin/analytics/research/:participantCode',
    requireAdminAuth,
    requirePermission('manage_roles'),
    (req: AuthenticatedRequest, res) => {
      const code = String(req.params.participantCode ?? '').trim().toUpperCase();
      if (!code) {
        res.status(400).json({ error: 'INVALID_PARTICIPANT_CODE', message: 'Thiếu mã người tham gia.' });
        return;
      }
      const deleted = repo.deleteResearchParticipant(code);
      store.appendAuditLog({
        actorId: req.adminUser?.id ?? null,
        actorEmail: req.adminUser?.email ?? 'admin@internal',
        actorRole: req.adminUser?.role ?? 'admin',
        action: 'withdraw_ux_research_participant',
        targetType: 'ux_research_participant',
        targetId: code,
        outcome: 'success',
        changesSummary: { deletedRows: deleted },
      });
      res.json({ ok: true, participantCode: code, deletedRows: deleted });
    }
  );

  return router;
}
