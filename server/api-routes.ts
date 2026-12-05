import crypto from 'node:crypto';
import path from 'node:path';
import express, { type Router } from 'express';
import {
  extractBearerToken,
  getInternalPreviewSession,
  isInternalPreviewActiveForToken,
  requireAdminAuth,
  requirePermission,
  revokeAdminToken,
  roleHasPermission,
  setInternalPreviewSession,
  signAdminToken,
  verifyEnvBootstrapPasscode,
  type AdminRole,
  type AuthenticatedRequest,
} from './auth-rbac';
import type {
  LocationMatchLevel,
  LocationNavigationTargetType,
  LocationReviewStatus,
} from '../src/lib/location-enrichment-types';
import { cleanCandidateRecords, loadRawBinhThanhSourceFromDisk } from './data-import-pipeline';
import type { LocalPhase5Database } from './db-store';
import {
  checkDatabaseHealth,
  getSupabaseConnectionStatus,
  resolveRuntimeDataBackend,
  verifySupabaseConnectivity,
} from './supabase-adapter';
import {
  SupabasePhase5DataProvider,
  SupabaseUnavailableError,
} from './supabase-data-provider';
import {
  isValidRealGeoCoordinate,
  normalizeVietnameseSearchText,
} from '../src/lib/map-data-policy';
import { SYNTHETIC_DEMO_PLACES } from '../src/lib/synthetic-demo-catalog';
import { createAnalyticsRouter } from './analytics-routes';

const VALID_ROLES = new Set<AdminRole>([
  'owner',
  'admin',
  'editor',
  'verifier',
  'moderator',
  'viewer',
]);

const VALID_REPORT_CATEGORIES = new Set([
  'wrong_info',
  'closed_today',
  'relocated',
  'not_found',
  'hygiene',
  'suspected_illness',
]);

const VALID_REPORT_STATUSES = new Set([
  'submitted',
  'pending_review',
  'under_review',
  'verified',
  'rejected',
  'resolved',
]);

const VALID_PRECISIONS = new Set([
  'verified_point',
  'estimated_address',
  'alley_address',
  'verified_area',
  'expected_area',
  'unverified_missing',
  'synthetic_demo',
]);

const VALID_EXPOSURE_TYPES = new Set([
  'eligible_opportunity',
  'selected',
  'presented',
  'impression',
  'profile_view',
  'direction_click',
]);

function getRuntimeFlags() {
  const dataMode: 'demo' | 'production' =
    process.env.APP_DATA_MODE === 'production' ? 'production' : 'demo';
  const pilotKillSwitch = process.env.PILOT_KILL_SWITCH === 'true';
  const enableRealPilot =
    !pilotKillSwitch && process.env.ENABLE_REAL_PILOT === 'true';
  return { dataMode, enableRealPilot, pilotKillSwitch };
}

export function createApiRouter(
  store: LocalPhase5Database,
  options?: { supabaseProvider?: SupabasePhase5DataProvider | null }
): Router {
  const router = express.Router();
  router.use(express.json({ limit: '512kb' }));

  // Per-server in-memory sliding-window rate limiter for auth & public write endpoints
  const reportRateWindow = new Map<string, number[]>();
  function isRateLimited(key: string, maxRequests = 12, windowMs = 60_000): boolean {
    const now = Date.now();
    const timestamps = (reportRateWindow.get(key) ?? []).filter((t) => now - t < windowMs);
    if (timestamps.length >= maxRequests) {
      reportRateWindow.set(key, timestamps);
      return true;
    }
    timestamps.push(now);
    reportRateWindow.set(key, timestamps);
    return false;
  }

  let cachedEnvProvider: SupabasePhase5DataProvider | null = null;
  let cachedEnvSignature = '';

  const getActiveSupabaseProvider = (): SupabasePhase5DataProvider | null => {
    if (options && 'supabaseProvider' in options) {
      return options.supabaseProvider ?? null;
    }
    if (resolveRuntimeDataBackend(process.env) !== 'supabase_postgres') {
      return null;
    }
    const sig = `${process.env.SUPABASE_URL ?? ''}|${Boolean(process.env.SUPABASE_PUBLISHABLE_KEY)}|${Boolean(process.env.SUPABASE_SECRET_KEY)}`;
    if (!cachedEnvProvider || cachedEnvSignature !== sig) {
      cachedEnvProvider = SupabasePhase5DataProvider.fromEnv(process.env);
      cachedEnvSignature = sig;
    }
    return cachedEnvProvider;
  };

  const handleSupabaseFailure = (res: express.Response, err: unknown): boolean => {
    if (err instanceof SupabaseUnavailableError) {
      res.status(503).json({
        error: 'DATABASE_UNAVAILABLE',
        retryable: true,
        backendDriver: 'supabase_postgres',
        message:
          'Cơ sở dữ liệu Supabase không phản hồi — hệ thống từ chối ghi âm thầm sang SQLite cục bộ.',
      });
      return true;
    }
    return false;
  };

  // Never allow browser/proxy caching of protected admin or internal-preview payloads
  router.use(['/admin', '/internal-preview'], (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.setHeader('Pragma', 'no-cache');
    next();
  });

  // =========================================================================
  // 1. PUBLIC HEALTH & SAFE RUNTIME METADATA (Zero secrets, Zero Candidate DB)
  // =========================================================================
  router.get('/health', async (_req, res) => {
    const flags = getRuntimeFlags();
    const sqliteOk = store.checkIntegrity();
    const health = await checkDatabaseHealth(process.env, sqliteOk);
    const activeSupa = getActiveSupabaseProvider();
    res.status(health.appStatus === 'healthy' ? 200 : 503).json({
      ok: health.appStatus === 'healthy',
      appStatus: health.appStatus,
      healthState: health.healthState,
      databaseConnected: health.databaseConnected,
      supabaseConfigured: health.status.configured,
      supabaseConnected: health.supabaseConnected,
      backendDriver: health.backendDriver,
      runtimeDataProviderActive: activeSupa ? 'supabase_postgres' : 'local_sqlite_staging',
      schemaVersion: health.schemaVersion,
      migrationStatus: health.migrationStatus,
      remoteConnectionReadiness: health.remoteConnectionReadiness,
      appDataMode: flags.dataMode,
      dataMode: flags.dataMode,
      enableRealPilot: flags.enableRealPilot,
      pilotKillSwitch: flags.pilotKillSwitch,
      timestamp: health.checkedAt,
    });
  });

  router.get('/public/runtime', async (_req, res) => {
    const flags = getRuntimeFlags();
    const supa = getSupabaseConnectionStatus();
    const activeSupa = getActiveSupabaseProvider();
    const nowIso = new Date().toISOString();

    if (activeSupa) {
      try {
        const counts = await activeSupa.getPublicRuntimeCounts(nowIso);
        res.json({
          dataMode: flags.dataMode,
          enableRealPilot: flags.enableRealPilot,
          pilotKillSwitch: flags.pilotKillSwitch,
          backendDriver: 'supabase_postgres',
          supabaseConfigured: true,
          publishedVendorCount: counts.publishedVendorCount,
          verifiedPointCount: counts.verifiedPointCount,
        });
        return;
      } catch (err) {
        if (handleSupabaseFailure(res, err)) return;
        throw err;
      }
    }

    const publishedIds = (
      store.db
        .prepare(`SELECT id FROM vendors WHERE status = 'published' AND is_demo = 0`)
        .all() as Array<{ id: string }>
    )
      .map((r) => r.id)
      .filter((id) => store.isVendorCurrentlyPubliclyEligible(id, nowIso).eligible);

    let verifiedPointCount = 0;
    for (const id of publishedIds) {
      const row = store.db
        .prepare(
          `SELECT COUNT(*) AS cnt FROM vendor_locations
           WHERE vendor_id = ? AND is_active = 1 AND is_public_approved = 1
             AND precision_level = 'verified_point' AND lat IS NOT NULL AND lng IS NOT NULL`
        )
        .get(id) as { cnt: number };
      verifiedPointCount += Number(row.cnt ?? 0);
    }

    res.json({
      dataMode: flags.dataMode,
      enableRealPilot: flags.enableRealPilot,
      pilotKillSwitch: flags.pilotKillSwitch,
      backendDriver: supa.driver,
      supabaseConfigured: supa.configured,
      publishedVendorCount: publishedIds.length,
      verifiedPointCount,
    });
  });

  // =========================================================================
  // 2. PUBLIC VENDOR PROJECTION (STRICTLY NO CANDIDATE DB LEAKAGE)
  // =========================================================================
  router.get('/public/vendors', async (_req, res) => {
    const flags = getRuntimeFlags();
    const nowIso = new Date().toISOString();

    // Pilot Kill Switch: NEVER silently substitute synthetic demo vendors when production pilot is paused
    if (flags.dataMode === 'production' && flags.pilotKillSwitch) {
      res.status(503).json({
        error: 'PILOT_KILL_SWITCH_ACTIVE',
        pilotPaused: true,
        source: 'pilot_paused',
        dataMode: 'production',
        enableRealPilot: false,
        pilotKillSwitch: true,
        vendors: [],
        message:
          'Chế độ Pilot thực tế đang tạm dừng khẩn cấp (PILOT_KILL_SWITCH=true). Hệ thống không thay thế bằng dữ liệu mô phỏng.',
      });
      return;
    }

    if (flags.dataMode === 'production' && !flags.enableRealPilot) {
      res.status(503).json({
        error: 'REAL_PILOT_LOCKED',
        pilotPaused: true,
        source: 'pilot_locked',
        dataMode: 'production',
        enableRealPilot: false,
        pilotKillSwitch: flags.pilotKillSwitch,
        vendors: [],
        message:
          'Chế độ Pilot thực tế chưa được kích hoạt (ENABLE_REAL_PILOT=false). Hệ thống không tự trộn dữ liệu mô phỏng vào production.',
      });
      return;
    }

    if (flags.dataMode === 'demo' && !flags.enableRealPilot) {
      res.json({
        source: 'synthetic_demo',
        dataMode: 'demo',
        enableRealPilot: false,
        pilotKillSwitch: flags.pilotKillSwitch,
        vendors: SYNTHETIC_DEMO_PLACES,
      });
      return;
    }

    // If Supabase runtime data provider is active, read strictly from Supabase PostgreSQL (zero SQLite fallback)
    const activeSupa = getActiveSupabaseProvider();
    const supaStatus = getSupabaseConnectionStatus();
    if (activeSupa) {
      if (flags.dataMode === 'production' && supaStatus.configured && !(options && 'supabaseProvider' in options)) {
        const health = await checkDatabaseHealth(process.env, true);
        if (health.healthState !== 'state_d_supabase_ready') {
          res.status(503).json({
            error: 'DATABASE_UNAVAILABLE',
            retryable: true,
            healthState: health.healthState,
            source: 'supabase_unavailable',
            dataMode: 'production',
            enableRealPilot: flags.enableRealPilot,
            vendors: [],
            message:
              'Cơ sở dữ liệu sản phẩm hiện chưa sẵn sàng. Vui lòng thử lại sau — hệ thống không thay thế bằng dữ liệu mô phỏng.',
          });
          return;
        }
      }
      try {
        const vendors = await activeSupa.listPublicPublishedVendors(nowIso);
        res.json({
          source: 'published_production',
          backendDriver: 'supabase_postgres',
          dataMode: flags.dataMode,
          enableRealPilot: flags.enableRealPilot,
          pilotKillSwitch: flags.pilotKillSwitch,
          vendors,
        });
        return;
      } catch (err) {
        if (handleSupabaseFailure(res, err)) return;
        throw err;
      }
    }

    // Production / Real Pilot mode (local SQLite staging): continuous 6-point post-publication validation on EVERY read
    const rows = store.db
      .prepare(
        `SELECT v.id, v.slug, v.name, v.vendor_type, v.primary_category_id, v.description,
                v.must_try_dish, v.taste_profile, v.parking_label, v.takeaway, v.dine_in,
                v.service_minutes, v.verified_at, v.expires_at, v.published_at
         FROM vendors v
         WHERE v.status = 'published'
           AND v.is_demo = 0
         ORDER BY v.name ASC`
      )
      .all() as Record<string, unknown>[];

    const enriched = rows
      .filter((v) => store.isVendorCurrentlyPubliclyEligible(String(v.id), nowIso).eligible)
      .map((v) => {
        const locations = store.db
          .prepare(
            `SELECT id, location_label, address_text, location_type, landmark_hint, zone_code,
                    precision_level, lat, lng, verified_at
             FROM vendor_locations
             WHERE vendor_id = ? AND is_active = 1 AND is_public_approved = 1`
          )
          .all(String(v.id));

        const menuItems = store.db
          .prepare(
            `SELECT id, name, category_id, price_min_vnd, price_max_vnd, price_unit_label,
                    is_must_try, vegetarian, ingredients_complete, cross_contact_known
             FROM menu_items
             WHERE vendor_id = ? AND is_available = 1`
          )
          .all(String(v.id));

        return { ...v, locations, menuItems };
      });

    res.json({
      source: 'published_production',
      backendDriver: 'local_sqlite_staging',
      dataMode: flags.dataMode,
      enableRealPilot: flags.enableRealPilot,
      pilotKillSwitch: flags.pilotKillSwitch,
      vendors: enriched,
    });
  });

  router.get('/public/vendors/:slug', async (req, res) => {
    const slug = String(req.params.slug ?? '').trim();
    if (!slug || slug.length > 140) {
      res.status(400).json({ error: 'INVALID_SLUG' });
      return;
    }

    const flags = getRuntimeFlags();
    if (flags.dataMode === 'production' && flags.pilotKillSwitch) {
      res.status(503).json({
        error: 'PILOT_KILL_SWITCH_ACTIVE',
        pilotPaused: true,
        message: 'Chế độ Pilot thực tế đang tạm dừng khẩn cấp (PILOT_KILL_SWITCH=true).',
      });
      return;
    }

    if (flags.dataMode === 'production' && !flags.enableRealPilot) {
      res.status(503).json({
        error: 'REAL_PILOT_LOCKED',
        pilotPaused: true,
        message: 'Chế độ Pilot thực tế chưa được kích hoạt (ENABLE_REAL_PILOT=false).',
      });
      return;
    }

    if (flags.dataMode === 'demo' && !flags.enableRealPilot) {
      const sim = SYNTHETIC_DEMO_PLACES.find((p) => p.slug === slug);
      if (!sim) {
        res.status(404).json({ error: 'NOT_FOUND', message: 'Hồ sơ không hiển thị công khai.' });
        return;
      }
      res.json({ source: 'synthetic_demo', vendor: sim });
      return;
    }

    const nowIso = new Date().toISOString();
    const activeSupa = getActiveSupabaseProvider();
    const supaStatus = getSupabaseConnectionStatus();

    if (activeSupa) {
      if (flags.dataMode === 'production' && supaStatus.configured && !(options && 'supabaseProvider' in options)) {
        const health = await checkDatabaseHealth(process.env, true);
        if (health.healthState !== 'state_d_supabase_ready') {
          res.status(503).json({
            error: 'DATABASE_UNAVAILABLE',
            retryable: true,
            message: 'Cơ sở dữ liệu hiện chưa sẵn sàng. Vui lòng thử lại sau.',
          });
          return;
        }
      }
      try {
        const vendor = await activeSupa.getPublicPublishedVendorBySlug(slug, nowIso);
        if (!vendor) {
          res.status(404).json({ error: 'NOT_FOUND', message: 'Hồ sơ không hiển thị công khai.' });
          return;
        }
        res.json({ source: 'published_production', backendDriver: 'supabase_postgres', vendor });
        return;
      } catch (err) {
        if (handleSupabaseFailure(res, err)) return;
        throw err;
      }
    }

    const vendor = store.db
      .prepare(
        `SELECT v.id, v.slug, v.name, v.vendor_type, v.primary_category_id, v.description,
                v.must_try_dish, v.taste_profile, v.parking_label, v.verified_at, v.expires_at
         FROM vendors v
         WHERE v.slug = ? AND v.status = 'published' AND v.is_demo = 0`
      )
      .get(slug) as Record<string, unknown> | undefined;

    if (!vendor) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Hồ sơ không hiển thị công khai.' });
      return;
    }

    const eligibility = store.isVendorCurrentlyPubliclyEligible(String(vendor.id), nowIso);
    if (!eligibility.eligible) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Hồ sơ không hiển thị công khai.' });
      return;
    }

    res.json({ source: 'published_production', backendDriver: 'local_sqlite_staging', vendor });
  });

  // =========================================================================
  // 3. PUBLIC FAIR DISCOVERY EXPOSURE EVENTS (Idempotent & Validated)
  // =========================================================================
  router.post('/public/exposure', async (req, res) => {
    const { sessionId, mode, eventType, vendorId } = req.body ?? {};
    if (
      typeof sessionId !== 'string' ||
      sessionId.trim().length < 4 ||
      sessionId.length > 128 ||
      (mode !== 'food' && mode !== 'surprise') ||
      typeof eventType !== 'string' ||
      !VALID_EXPOSURE_TYPES.has(eventType) ||
      typeof vendorId !== 'string' ||
      vendorId.trim().length < 2 ||
      vendorId.length > 128
    ) {
      res.status(400).json({
        error: 'INVALID_EXPOSURE_PAYLOAD',
        message: 'Dữ liệu sự kiện Fair Discovery không hợp lệ.',
      });
      return;
    }

    const flags = getRuntimeFlags();
    const activeSupa = getActiveSupabaseProvider();
    if (activeSupa) {
      try {
        const result = await activeSupa.recordExposureEventIdempotent({
          sessionId,
          mode,
          eventType: eventType as Parameters<typeof store.recordExposureEventIdempotent>[0]['eventType'],
          vendorId,
          dataMode: flags.dataMode,
        });
        res.status(result.inserted ? 201 : 200).json(result);
        return;
      } catch (err) {
        if (handleSupabaseFailure(res, err)) return;
        throw err;
      }
    }

    const result = store.recordExposureEventIdempotent({
      sessionId,
      mode,
      eventType: eventType as Parameters<typeof store.recordExposureEventIdempotent>[0]['eventType'],
      vendorId,
      dataMode: flags.dataMode,
    });

    res.status(result.inserted ? 201 : 200).json(result);
  });

  router.get('/public/exposure/summary', async (req, res) => {
    const mode = req.query.mode === 'surprise' ? 'surprise' : 'food';
    const flags = getRuntimeFlags();
    const activeSupa = getActiveSupabaseProvider();

    if (activeSupa) {
      try {
        const stats = await activeSupa.getExposureSummary({ mode, dataMode: flags.dataMode, windowDays: 28 });
        res.json({ mode, dataMode: flags.dataMode, windowDays: 28, stats });
        return;
      } catch (err) {
        if (handleSupabaseFailure(res, err)) return;
        throw err;
      }
    }

    const cutoffIso = new Date(Date.now() - 28 * 24 * 60 * 60 * 1000).toISOString();

    const rows = store.db
      .prepare(
        `SELECT vendor_id,
                SUM(CASE WHEN event_type = 'eligible_opportunity' THEN 1 ELSE 0 END) AS eligible_n,
                SUM(CASE WHEN event_type = 'impression' THEN 1 ELSE 0 END) AS impression_i
         FROM exposure_events
         WHERE mode = ? AND data_mode = ? AND occurred_at >= ?
         GROUP BY vendor_id`
      )
      .all(mode, flags.dataMode, cutoffIso) as Array<{
      vendor_id: string;
      eligible_n: number;
      impression_i: number;
    }>;

    res.json({
      mode,
      dataMode: flags.dataMode,
      windowDays: 28,
      stats: rows.map((r) => ({
        vendorId: r.vendor_id,
        eligibleSessions: Number(r.eligible_n ?? 0),
        displayedSessions: Math.min(Number(r.impression_i ?? 0), Number(r.eligible_n ?? 0)),
      })),
    });
  });

  // =========================================================================
  // 4. PUBLIC COMMUNITY REPORT SUBMISSION (Moderated Queue — Never Auto-Mutates)
  // =========================================================================
  router.post('/public/reports', async (req, res) => {
    const ipKey = String(req.ip || 'local');
    if (isRateLimited(`report:${ipKey}`, 15, 60_000)) {
      res.status(429).json({
        error: 'RATE_LIMITED',
        message: 'Bạn vừa gửi quá nhiều báo cáo liên tiếp. Vui lòng thử lại sau ít phút.',
      });
      return;
    }

    const { vendorSlug, vendorName, category, summary, suggestedLocationNote } = req.body ?? {};
    if (
      typeof vendorSlug !== 'string' ||
      vendorSlug.trim().length < 2 ||
      typeof vendorName !== 'string' ||
      vendorName.trim().length < 2 ||
      typeof category !== 'string' ||
      !VALID_REPORT_CATEGORIES.has(category) ||
      typeof summary !== 'string' ||
      summary.trim().length < 5 ||
      summary.length > 1000
    ) {
      res.status(400).json({
        error: 'INVALID_REPORT_INPUT',
        message: 'Vui lòng chọn loại báo cáo hợp lệ và mô tả tối thiểu 5 ký tự.',
      });
      return;
    }

    const severity: 'normal' | 'high' | 'critical_p0' =
      category === 'suspected_illness'
        ? 'critical_p0'
        : category === 'hygiene'
        ? 'high'
        : 'normal';

    const cleanSuggestedNote =
      typeof suggestedLocationNote === 'string' && suggestedLocationNote.trim()
        ? suggestedLocationNote.trim().slice(0, 300)
        : null;

    const activeSupa = getActiveSupabaseProvider();
    if (activeSupa) {
      try {
        const created = await activeSupa.submitCommunityReport({
          vendorSlug: vendorSlug.trim(),
          vendorName: vendorName.trim().slice(0, 180),
          category,
          severity,
          summary: summary.trim(),
          suggestedLocationNote: cleanSuggestedNote,
        });
        res.status(201).json({
          id: created.id,
          status: 'pending_review',
          severity,
          message:
            'Báo cáo đã được đưa vào hàng đợi kiểm duyệt nội bộ và chưa tự động sửa dữ liệu chính thức.',
          createdAt: created.createdAt,
        });
        return;
      } catch (err) {
        if (handleSupabaseFailure(res, err)) return;
        throw err;
      }
    }

    const vendorRow = store.db
      .prepare('SELECT id FROM vendors WHERE slug = ?')
      .get(vendorSlug.trim()) as { id: string } | undefined;

    const reportId = crypto.randomUUID();
    const now = new Date().toISOString();

    store.db
      .prepare(
        `INSERT INTO community_reports (
          id, vendor_id, vendor_slug_snapshot, vendor_name_snapshot,
          category, severity, summary, suggested_location_note, status, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending_review', ?)`
      )
      .run(
        reportId,
        vendorRow?.id ?? null,
        vendorSlug.trim(),
        vendorName.trim().slice(0, 180),
        category,
        severity,
        summary.trim(),
        cleanSuggestedNote,
        now
      );

    res.status(201).json({
      id: reportId,
      status: 'pending_review',
      severity,
      message:
        'Báo cáo đã được đưa vào hàng đợi kiểm duyệt nội bộ và chưa tự động sửa dữ liệu chính thức.',
      createdAt: now,
    });
  });

  // =========================================================================
  // 5. ADMIN AUTHENTICATION (First-Run Bootstrap / Env Passcode / Login / Logout)
  // =========================================================================
  function isBootstrapDisabledByEnv(): boolean {
    return process.env.ADMIN_BOOTSTRAP_DISABLED === 'true';
  }

  function verifyBootstrapSetupCode(input: unknown): boolean {
    const expected = process.env.ADMIN_BOOTSTRAP_SETUP_CODE?.trim();
    if (!expected) return true;
    if (typeof input !== 'string' || !input.trim()) return false;
    const a = Buffer.from(input.trim(), 'utf8');
    const b = Buffer.from(expected, 'utf8');
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  }

  router.get('/admin/auth/status', (_req, res) => {
    const adminCount = store.getAdminCount();
    const hasEnvBootstrap = Boolean(process.env.ADMIN_BOOTSTRAP_PASSCODE?.trim());
    const bootstrapDisabled = isBootstrapDisabledByEnv();
    const requiresSetupCode = Boolean(process.env.ADMIN_BOOTSTRAP_SETUP_CODE?.trim());
    res.json({
      needsBootstrap: adminCount === 0 && !hasEnvBootstrap && !bootstrapDisabled,
      hasEnvBootstrap,
      bootstrapDisabled,
      requiresSetupCode,
      adminCount,
    });
  });

  router.post('/admin/auth/bootstrap', (req, res) => {
    const rateKey = `admin-bootstrap:${req.ip || 'unknown'}`;
    if (isRateLimited(rateKey, 10, 10 * 60_000)) {
      res.status(429).json({
        error: 'RATE_LIMITED',
        message: 'Quá nhiều yêu cầu khởi tạo quản trị. Vui lòng thử lại sau ít phút.',
      });
      return;
    }

    if (isBootstrapDisabledByEnv()) {
      res.status(403).json({
        error: 'BOOTSTRAP_DISABLED',
        message: 'Cổng khởi tạo tài khoản Owner qua web đang bị khóa (ADMIN_BOOTSTRAP_DISABLED=true).',
      });
      return;
    }

    const hasEnvBootstrap = Boolean(process.env.ADMIN_BOOTSTRAP_PASSCODE?.trim());
    if (hasEnvBootstrap) {
      res.status(409).json({
        error: 'ENV_PASSCODE_ACTIVE',
        message: 'Hệ thống đang cấu hình ADMIN_BOOTSTRAP_PASSCODE trên máy chủ; hãy đăng nhập trực tiếp.',
      });
      return;
    }

    if (store.getAdminCount() > 0) {
      res.status(409).json({
        error: 'ALREADY_BOOTSTRAPPED',
        message: 'Tài khoản quản trị khởi tạo đã được thiết lập trước đó.',
      });
      return;
    }

    const { email, displayName, password, setupCode, role } = req.body ?? {};
    if (role !== undefined && role !== 'owner') {
      res.status(400).json({
        error: 'ROLE_OVERRIDE_FORBIDDEN',
        message: 'Không cho phép tự chỉ định trường vai trò khác khi khởi tạo Product Owner.',
      });
      return;
    }

    if (!verifyBootstrapSetupCode(setupCode)) {
      store.appendAuditLog({
        actorId: null,
        actorEmail: typeof email === 'string' ? email.trim().toLowerCase() : 'anonymous',
        actorRole: 'anonymous',
        action: 'ADMIN_FIRST_RUN_BOOTSTRAP',
        targetType: 'admin_profile',
        targetId: 'bootstrap',
        outcome: 'denied',
        reason: 'Sai hoặc thiếu ADMIN_BOOTSTRAP_SETUP_CODE',
      });
      res.status(403).json({
        error: 'INVALID_SETUP_CODE',
        message: 'Mã xác thực khởi tạo (ADMIN_BOOTSTRAP_SETUP_CODE) không chính xác.',
      });
      return;
    }

    if (
      typeof email !== 'string' ||
      !email.includes('@') ||
      typeof displayName !== 'string' ||
      displayName.trim().length < 2 ||
      typeof password !== 'string' ||
      password.length < 8
    ) {
      res.status(400).json({
        error: 'INVALID_BOOTSTRAP_INPUT',
        message: 'Cần email hợp lệ, tên hiển thị (>= 2 ký tự) và mật khẩu tối thiểu 8 ký tự.',
      });
      return;
    }

    const atomicResult = store.bootstrapFirstOwnerAtomically({
      email,
      displayName,
      password,
    });
    if (!atomicResult.created) {
      res.status(409).json({
        error: 'ALREADY_BOOTSTRAPPED',
        message: 'Tài khoản quản trị khởi tạo đã được thiết lập trước đó.',
      });
      return;
    }
    const owner = atomicResult.user;

    const signed = signAdminToken({
      id: owner.id,
      email: owner.email,
      displayName: owner.display_name,
      role: owner.role,
    });

    res.status(201).json({
      token: signed.token,
      expiresAt: signed.expiresAt,
      user: {
        id: owner.id,
        email: owner.email,
        displayName: owner.display_name,
        role: owner.role,
      },
    });
  });

  router.post('/admin/auth/login', (req, res) => {
    const loginRateKey = `admin-login:${req.ip || 'unknown'}`;
    if (isRateLimited(loginRateKey, 20, 5 * 60_000)) {
      res.status(429).json({
        error: 'RATE_LIMITED',
        message: 'Quá nhiều lần thử đăng nhập. Vui lòng chờ 5 phút rồi thử lại.',
      });
      return;
    }

    const { email, password } = req.body ?? {};
    if (typeof email !== 'string' || typeof password !== 'string' || !email.trim() || !password) {
      res.status(400).json({
        error: 'INVALID_CREDENTIALS',
        message: 'Vui lòng nhập đầy đủ email và mật khẩu.',
      });
      return;
    }

    // Optional server-side ADMIN_BOOTSTRAP_PASSCODE override
    if (verifyEnvBootstrapPasscode(password)) {
      const emailNorm = email.trim().toLowerCase();
      let existing = store.db
        .prepare('SELECT id, email, display_name, role, is_active FROM admin_profiles WHERE email = ?')
        .get(emailNorm) as { id: string; email: string; display_name: string; role: AdminRole; is_active: number } | undefined;

      if (!existing) {
        const created = store.createAdminUser({
          email: emailNorm,
          displayName: 'Product Owner (Env)',
          password,
          role: 'owner',
        });
        existing = {
          id: created.id,
          email: created.email,
          display_name: created.display_name,
          role: created.role,
          is_active: 1,
        };
      }

      const signed = signAdminToken({
        id: existing.id,
        email: existing.email,
        displayName: existing.display_name,
        role: existing.role,
      });

      store.appendAuditLog({
        actorId: existing.id,
        actorEmail: existing.email,
        actorRole: existing.role,
        action: 'ADMIN_LOGIN',
        targetType: 'session',
        targetId: existing.id,
        outcome: 'success',
      });

      res.json({
        token: signed.token,
        expiresAt: signed.expiresAt,
        user: {
          id: existing.id,
          email: existing.email,
          displayName: existing.display_name,
          role: existing.role,
        },
      });
      return;
    }

    const admin = store.authenticateAdmin(email, password);
    if (!admin) {
      store.appendAuditLog({
        actorId: null,
        actorEmail: email.trim().toLowerCase(),
        actorRole: 'anonymous',
        action: 'ADMIN_LOGIN',
        targetType: 'session',
        targetId: 'login',
        outcome: 'denied',
        reason: 'Sai email hoặc mật khẩu',
      });
      res.status(401).json({
        error: 'INVALID_CREDENTIALS',
        message: 'Email hoặc mật khẩu không chính xác.',
      });
      return;
    }

    const signed = signAdminToken({
      id: admin.id,
      email: admin.email,
      displayName: admin.display_name,
      role: admin.role,
    });

    store.appendAuditLog({
      actorId: admin.id,
      actorEmail: admin.email,
      actorRole: admin.role,
      action: 'ADMIN_LOGIN',
      targetType: 'session',
      targetId: admin.id,
      outcome: 'success',
    });

    res.json({
      token: signed.token,
      expiresAt: signed.expiresAt,
      user: {
        id: admin.id,
        email: admin.email,
        displayName: admin.display_name,
        role: admin.role,
      },
    });
  });

  router.post('/admin/auth/logout', requireAdminAuth, (req: AuthenticatedRequest, res) => {
    const admin = req.adminUser!;
    revokeAdminToken(admin.jti);
    store.appendAuditLog({
      actorId: admin.id,
      actorEmail: admin.email,
      actorRole: admin.role,
      action: 'ADMIN_LOGOUT',
      targetType: 'session',
      targetId: admin.jti,
      outcome: 'success',
    });
    res.json({ ok: true });
  });

  router.get('/admin/auth/me', requireAdminAuth, (req: AuthenticatedRequest, res) => {
    const admin = req.adminUser!;
    res.json({
      user: {
        id: admin.id,
        email: admin.email,
        displayName: admin.displayName,
        role: admin.role,
      },
      tokenActive: Boolean(extractBearerToken(req)),
      internalPreviewActive: isInternalPreviewActiveForToken(admin.jti),
    });
  });

  // =========================================================================
  // 5B. INTERNAL PREVIEW MODE (Server-Enforced RBAC — 127 Candidate DB)
  // =========================================================================
  const INTERNAL_PREVIEW_BANNER_TEXT =
    'Chế độ xem nội bộ — Thông tin hàng quán đang được xác minh.';

  router.get(
    '/admin/internal-preview/mode',
    requireAdminAuth,
    requirePermission('use_internal_preview'),
    async (req: AuthenticatedRequest, res) => {
      const admin = req.adminUser!;
      const flags = getRuntimeFlags();
      const sessionState = getInternalPreviewSession(admin.jti);
      const enabled = Boolean(sessionState?.enabled);
      const activeSupa = getActiveSupabaseProvider();

      let candidateCount = 0;
      if (activeSupa) {
        try {
          candidateCount = await activeSupa.countActiveCandidates();
        } catch (err) {
          if (handleSupabaseFailure(res, err)) return;
          throw err;
        }
      } else {
        const candidateCountRow = store.db
          .prepare(
            `SELECT COUNT(*) AS cnt FROM candidate_vendors WHERE candidate_status NOT IN ('rejected', 'archived')`
          )
          .get() as { cnt: number };
        candidateCount = Number(candidateCountRow.cnt ?? 0);
      }

      res.json({
        activeMode: enabled ? 'internal_preview' : 'public_demo',
        enabled,
        bannerText: INTERNAL_PREVIEW_BANNER_TEXT,
        candidateCount,
        publicDemoCount: SYNTHETIC_DEMO_PLACES.length,
        realPilotEnabled: flags.enableRealPilot,
        appDataMode: flags.dataMode,
        pilotKillSwitch: flags.pilotKillSwitch,
        session: sessionState,
      });
    }
  );

  router.post(
    '/admin/internal-preview/mode',
    requireAdminAuth,
    requirePermission('use_internal_preview'),
    async (req: AuthenticatedRequest, res) => {
      const admin = req.adminUser!;
      const { enabled } = req.body ?? {};
      if (typeof enabled !== 'boolean') {
        res.status(400).json({
          error: 'INVALID_PREVIEW_MODE_INPUT',
          message: 'Tham số enabled phải là kiểu boolean (true/false).',
        });
        return;
      }

      const flags = getRuntimeFlags();
      const nowIso = new Date().toISOString();
      const activeSupa = getActiveSupabaseProvider();

      if (enabled) {
        setInternalPreviewSession(admin.jti, {
          enabled: true,
          enabledAt: nowIso,
          actorId: admin.id,
          actorEmail: admin.email,
          actorRole: admin.role,
        });
      } else {
        setInternalPreviewSession(admin.jti, null);
      }

      let candidateCount = 0;
      if (activeSupa) {
        try {
          await activeSupa.appendAuditLog({
            actorId: null,
            actorEmail: admin.email,
            actorRole: admin.role,
            action: enabled ? 'INTERNAL_PREVIEW_ENABLED' : 'INTERNAL_PREVIEW_DISABLED',
            targetType: 'preview_mode',
            targetId: admin.jti,
            outcome: 'success',
            reason: enabled
              ? 'Kích hoạt Chế độ xem nội bộ trên Candidate Database (không mở Real Pilot)'
              : 'Chuyển về Public Demo Mode (18 địa điểm mô phỏng)',
            changesSummary: {
              activeMode: enabled ? 'internal_preview' : 'public_demo',
              enableRealPilot: flags.enableRealPilot,
              appDataMode: flags.dataMode,
            },
          });
          candidateCount = await activeSupa.countActiveCandidates();
        } catch (err) {
          if (handleSupabaseFailure(res, err)) return;
          throw err;
        }
      } else {
        store.appendAuditLog({
          actorId: admin.id,
          actorEmail: admin.email,
          actorRole: admin.role,
          action: enabled ? 'INTERNAL_PREVIEW_ENABLED' : 'INTERNAL_PREVIEW_DISABLED',
          targetType: 'preview_mode',
          targetId: admin.jti,
          outcome: 'success',
          reason: enabled
            ? 'Kích hoạt Chế độ xem nội bộ trên Candidate Database (không mở Real Pilot)'
            : 'Chuyển về Public Demo Mode (18 địa điểm mô phỏng)',
          changesSummary: {
            activeMode: enabled ? 'internal_preview' : 'public_demo',
            enableRealPilot: flags.enableRealPilot,
            appDataMode: flags.dataMode,
          },
        });
        const candidateCountRow = store.db
          .prepare(
            `SELECT COUNT(*) AS cnt FROM candidate_vendors WHERE candidate_status NOT IN ('rejected', 'archived')`
          )
          .get() as { cnt: number };
        candidateCount = Number(candidateCountRow.cnt ?? 0);
      }

      res.json({
        activeMode: enabled ? 'internal_preview' : 'public_demo',
        enabled,
        bannerText: INTERNAL_PREVIEW_BANNER_TEXT,
        candidateCount,
        publicDemoCount: SYNTHETIC_DEMO_PLACES.length,
        realPilotEnabled: flags.enableRealPilot,
        appDataMode: flags.dataMode,
        pilotKillSwitch: flags.pilotKillSwitch,
        session: getInternalPreviewSession(admin.jti),
      });
    }
  );

  router.get(
    '/internal-preview/vendors',
    requireAdminAuth,
    requirePermission('use_internal_preview'),
    async (req: AuthenticatedRequest, res) => {
      const admin = req.adminUser!;
      if (!isInternalPreviewActiveForToken(admin.jti)) {
        res.status(403).json({
          error: 'INTERNAL_PREVIEW_NOT_ACTIVE',
          message:
            'Phiên hiện tại chưa kích hoạt Chế độ xem nội bộ. Hãy bật chế độ này từ Cổng quản trị (/admin).',
        });
        return;
      }

      const activeSupa = getActiveSupabaseProvider();
      let vendors;
      if (activeSupa) {
        try {
          vendors = await activeSupa.listCandidateVendorsAsPreviewPlaces();
        } catch (err) {
          if (handleSupabaseFailure(res, err)) return;
          throw err;
        }
      } else {
        vendors = store.listCandidateVendorsAsPreviewPlaces();
      }

      res.setHeader('Cache-Control', 'no-store');
      res.json({
        source: 'internal_preview_candidate_db',
        backendDriver: activeSupa ? 'supabase_postgres' : 'local_sqlite_staging',
        activeMode: 'internal_preview',
        bannerText: INTERNAL_PREVIEW_BANNER_TEXT,
        verified: false,
        published: false,
        verifiedGpsCount: 0,
        locationCoverageSummary: activeSupa ? undefined : store.getLocationCoverageSummary(),
        total: vendors.length,
        vendors,
      });
    }
  );

  router.get(
    '/internal-preview/vendors/:slug',
    requireAdminAuth,
    requirePermission('use_internal_preview'),
    async (req: AuthenticatedRequest, res) => {
      const admin = req.adminUser!;
      if (!isInternalPreviewActiveForToken(admin.jti)) {
        res.status(403).json({
          error: 'INTERNAL_PREVIEW_NOT_ACTIVE',
          message:
            'Phiên hiện tại chưa kích hoạt Chế độ xem nội bộ. Hãy bật chế độ này từ Cổng quản trị (/admin).',
        });
        return;
      }

      const slug = String(req.params.slug ?? '').trim();
      if (!slug || slug.length > 140) {
        res.status(400).json({ error: 'INVALID_SLUG' });
        return;
      }

      const activeSupa = getActiveSupabaseProvider();
      let vendor;
      if (activeSupa) {
        try {
          vendor = await activeSupa.getCandidateVendorAsPreviewPlaceBySlug(slug);
        } catch (err) {
          if (handleSupabaseFailure(res, err)) return;
          throw err;
        }
      } else {
        vendor = store.getCandidateVendorAsPreviewPlaceBySlug(slug);
      }

      if (!vendor) {
        res.status(404).json({
          error: 'NOT_FOUND',
          message: 'Không tìm thấy hồ sơ ứng viên trong Chế độ xem nội bộ.',
        });
        return;
      }

      res.setHeader('Cache-Control', 'no-store');
      res.json({
        source: 'internal_preview_candidate_db',
        backendDriver: activeSupa ? 'supabase_postgres' : 'local_sqlite_staging',
        activeMode: 'internal_preview',
        bannerText: INTERNAL_PREVIEW_BANNER_TEXT,
        verified: false,
        published: false,
        vendor,
      });
    }
  );

  router.post(
    '/internal-preview/exposure',
    requireAdminAuth,
    requirePermission('use_internal_preview'),
    async (req: AuthenticatedRequest, res) => {
      const admin = req.adminUser!;
      if (!isInternalPreviewActiveForToken(admin.jti)) {
        res.status(403).json({
          error: 'INTERNAL_PREVIEW_NOT_ACTIVE',
          message: 'Chế độ xem nội bộ chưa được kích hoạt.',
        });
        return;
      }

      const { sessionId, mode, eventType, vendorId } = req.body ?? {};
      if (
        typeof sessionId !== 'string' ||
        sessionId.trim().length < 4 ||
        sessionId.length > 128 ||
        (mode !== 'food' && mode !== 'surprise') ||
        typeof eventType !== 'string' ||
        !VALID_EXPOSURE_TYPES.has(eventType) ||
        typeof vendorId !== 'string' ||
        vendorId.trim().length < 2 ||
        vendorId.length > 128
      ) {
        res.status(400).json({
          error: 'INVALID_EXPOSURE_PAYLOAD',
          message: 'Dữ liệu sự kiện Fair Discovery nội bộ không hợp lệ.',
        });
        return;
      }

      const activeSupa = getActiveSupabaseProvider();
      if (activeSupa) {
        try {
          const result = await activeSupa.recordExposureEventIdempotent({
            sessionId,
            mode,
            eventType: eventType as Parameters<typeof store.recordExposureEventIdempotent>[0]['eventType'],
            vendorId,
            dataMode: 'internal_preview',
          });
          res.status(result.inserted ? 201 : 200).json({
            ...result,
            dataMode: 'internal_preview',
          });
          return;
        } catch (err) {
          if (handleSupabaseFailure(res, err)) return;
          throw err;
        }
      }

      const result = store.recordExposureEventIdempotent({
        sessionId,
        mode,
        eventType: eventType as Parameters<typeof store.recordExposureEventIdempotent>[0]['eventType'],
        vendorId,
        dataMode: 'internal_preview',
      });

      res.status(result.inserted ? 201 : 200).json({
        ...result,
        dataMode: 'internal_preview',
      });
    }
  );

  router.get(
    '/internal-preview/exposure/summary',
    requireAdminAuth,
    requirePermission('use_internal_preview'),
    async (req: AuthenticatedRequest, res) => {
      const admin = req.adminUser!;
      if (!isInternalPreviewActiveForToken(admin.jti)) {
        res.status(403).json({
          error: 'INTERNAL_PREVIEW_NOT_ACTIVE',
          message: 'Chế độ xem nội bộ chưa được kích hoạt.',
        });
        return;
      }

      const mode = req.query.mode === 'surprise' ? 'surprise' : 'food';
      const activeSupa = getActiveSupabaseProvider();
      if (activeSupa) {
        try {
          const stats = await activeSupa.getExposureSummary({
            mode,
            dataMode: 'internal_preview',
            windowDays: 28,
          });
          res.json({ mode, dataMode: 'internal_preview', windowDays: 28, stats });
          return;
        } catch (err) {
          if (handleSupabaseFailure(res, err)) return;
          throw err;
        }
      }

      const cutoffIso = new Date(Date.now() - 28 * 24 * 60 * 60 * 1000).toISOString();

      const rows = store.db
        .prepare(
          `SELECT vendor_id,
                  SUM(CASE WHEN event_type = 'eligible_opportunity' THEN 1 ELSE 0 END) AS eligible_n,
                  SUM(CASE WHEN event_type = 'impression' THEN 1 ELSE 0 END) AS impression_i
           FROM exposure_events
           WHERE mode = ? AND data_mode = 'internal_preview' AND occurred_at >= ?
           GROUP BY vendor_id`
        )
        .all(mode, cutoffIso) as Array<{
        vendor_id: string;
        eligible_n: number;
        impression_i: number;
      }>;

      res.json({
        mode,
        dataMode: 'internal_preview',
        windowDays: 28,
        stats: rows.map((r) => ({
          vendorId: r.vendor_id,
          eligibleSessions: Number(r.eligible_n ?? 0),
          displayedSessions: Math.min(Number(r.impression_i ?? 0), Number(r.eligible_n ?? 0)),
        })),
      });
    }
  );

  // =========================================================================
  // 6. PROTECTED ADMIN OVERVIEW & PILOT READINESS
  // =========================================================================
  router.get('/admin/overview', requireAdminAuth, async (_req, res) => {
    const flags = getRuntimeFlags();
    const supaCheck = await verifySupabaseConnectivity();
    const activeSupa = getActiveSupabaseProvider();

    let counts: Record<string, number>;
    if (activeSupa) {
      try {
        counts = await activeSupa.getOverviewCounts();
      } catch (err) {
        if (handleSupabaseFailure(res, err)) return;
        throw err;
      }
    } else {
      const count = (sql: string) =>
        Number((store.db.prepare(sql).get() as { cnt: number }).cnt ?? 0);

      counts = {
        candidatesTotal: count('SELECT COUNT(*) AS cnt FROM candidate_vendors'),
        candidatesDuplicateReview: count(
          "SELECT COUNT(*) AS cnt FROM candidate_vendors WHERE candidate_status = 'duplicate_review'"
        ),
        candidatesSurveyQueued: count(
          "SELECT COUNT(*) AS cnt FROM candidate_vendors WHERE candidate_status = 'survey_queued'"
        ),
        vendorsTotal: count('SELECT COUNT(*) AS cnt FROM vendors'),
        vendorsVerified: count("SELECT COUNT(*) AS cnt FROM vendors WHERE status = 'verified'"),
        vendorsPublished: count("SELECT COUNT(*) AS cnt FROM vendors WHERE status = 'published'"),
        verifiedLocations: count(
          "SELECT COUNT(*) AS cnt FROM vendor_locations WHERE precision_level = 'verified_point' AND is_active = 1 AND is_public_approved = 1"
        ),
        pendingReports: count(
          "SELECT COUNT(*) AS cnt FROM community_reports WHERE status IN ('submitted','pending_review','under_review')"
        ),
        criticalReports: count(
          "SELECT COUNT(*) AS cnt FROM community_reports WHERE severity = 'critical_p0' AND status <> 'resolved'"
        ),
        activeConsents: count(
          'SELECT COUNT(*) AS cnt FROM vendor_consents WHERE revoked_at IS NULL'
        ),
        auditLogsTotal: count('SELECT COUNT(*) AS cnt FROM audit_logs'),
        importBatchesTotal: count('SELECT COUNT(*) AS cnt FROM data_import_batches'),
        exposureEventsTotal: count('SELECT COUNT(*) AS cnt FROM exposure_events'),
      };
    }

    const publishedCount = counts.vendorsPublished ?? 0;
    const verifiedPointsCount = counts.verifiedLocations ?? 0;

    res.json({
      runtime: {
        ...flags,
        backendDriver: activeSupa ? 'supabase_postgres' : supaCheck.status.driver,
        supabaseConfigured: supaCheck.status.configured,
        supabaseConnected: supaCheck.connected,
        supabaseDetail: supaCheck.detail,
        missingSupabaseVars: supaCheck.status.missingVars,
        healthState: supaCheck.health.healthState,
        migrationStatus: supaCheck.health.migrationStatus,
        remoteConnectionReadiness: supaCheck.health.remoteConnectionReadiness,
        schemaVersion: supaCheck.health.schemaVersion,
      },
      counts,
      pilotReadiness: {
        status:
          supaCheck.connected && publishedCount >= 10 && verifiedPointsCount >= 1 && !flags.pilotKillSwitch
            ? 'ELIGIBLE_FOR_PO_PILOT_REVIEW'
            : 'PILOT_BLOCKED',
        blockers: [
          ...(!supaCheck.connected ? ['Chưa kết nối Supabase PostgreSQL thật (thiếu cấu hình dự án).'] : []),
          ...(publishedCount === 0 ? ['Chưa có hồ sơ người bán thật được khảo sát & công bố (0 Published DB).'] : []),
          ...(verifiedPointsCount === 0 ? ['Chưa có tọa độ GPS xác minh thực địa (0 verified_point).'] : []),
          ...(!flags.enableRealPilot ? ['ENABLE_REAL_PILOT=false (đang khóa chờ phê duyệt Gate 5.1 & PILOT_GATE).'] : []),
        ],
      },
      phase6AnalyticsStatus:
        'Các KPI phân tích hành vi nâng cao thuộc Phase 6 — hiện chưa có dữ liệu người dùng Pilot thật.',
    });
  });

  // =========================================================================
  // 7. PROTECTED CANDIDATE DATABASE & IDEMPOTENT IMPORT PIPELINE
  // =========================================================================
  router.get(
    '/admin/candidates',
    requireAdminAuth,
    requirePermission('view_candidates'),
    async (req, res) => {
      const qRaw = String(req.query.q ?? '').trim();
      const qNorm = normalizeVietnameseSearchText(qRaw);
      const category = String(req.query.category ?? 'all').trim();
      const zone = String(req.query.zone ?? 'all').trim();
      const status = String(req.query.status ?? 'all').trim();
      const page = Math.max(1, Number(req.query.page ?? 1) || 1);
      const limit = Math.min(200, Math.max(1, Number(req.query.limit ?? 50) || 50));

      const activeSupa = getActiveSupabaseProvider();
      if (activeSupa) {
        try {
          const result = await activeSupa.listCandidates({
            qRaw,
            category,
            zone,
            status,
            page,
            limit,
          });
          res.json(result);
          return;
        } catch (err) {
          if (handleSupabaseFailure(res, err)) return;
          throw err;
        }
      }

      const conditions: string[] = [];
      const params: (string | number)[] = [];

      if (category !== 'all') {
        conditions.push('primary_category_id = ?');
        params.push(category);
      }
      if (zone !== 'all') {
        conditions.push('zone_code = ?');
        params.push(zone);
      }
      if (status !== 'all') {
        conditions.push('candidate_status = ?');
        params.push(status);
      }

      const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
      const allMatchingRows = store.db
        .prepare(
          `SELECT * FROM candidate_vendors ${whereSql} ORDER BY source_external_id ASC`
        )
        .all(...params) as Record<string, unknown>[];

      const filteredRows = qNorm
        ? allMatchingRows.filter((r) => {
            const haystack = normalizeVietnameseSearchText(
              [
                r.source_external_id,
                r.normalized_name,
                r.raw_address,
                r.main_dishes,
                r.must_try_dish,
                r.renamed_street_aliases_json,
                r.street_abbreviations_json,
                r.landmark_references_json,
              ]
                .filter(Boolean)
                .join(' ')
            );
            return haystack.includes(qNorm);
          })
        : allMatchingRows;

      const total = filteredRows.length;
      const offset = (page - 1) * limit;
      const rows = filteredRows.slice(offset, offset + limit);

      res.json({
        total,
        page,
        limit,
        items: rows.map((r) => ({
          id: r.id,
          sourceExternalId: r.source_external_id,
          normalizedName: r.normalized_name,
          normalizedSlug: r.normalized_slug,
          primaryCategoryId: r.primary_category_id,
          subcategoryIds: JSON.parse(String(r.subcategory_ids_json || '[]')),
          mustTryDish: r.must_try_dish,
          mainDishes: r.main_dishes,
          rawPriceText: r.raw_price_text,
          minPriceVnd: r.min_price_vnd,
          maxPriceVnd: r.max_price_vnd,
          priceUnitLabel: r.price_unit_label,
          rawAddress: r.raw_address,
          locationType: r.location_type,
          renamedStreetAliases: JSON.parse(String(r.renamed_street_aliases_json || '[]')),
          streetAbbreviations: JSON.parse(String(r.street_abbreviations_json || '[]')),
          landmarkReferences: JSON.parse(String(r.landmark_references_json || '[]')),
          parkingLabel: r.parking_label,
          tasteLabel: r.taste_label,
          zoneCode: r.zone_code,
          missingFields: JSON.parse(String(r.missing_fields_json || '[]')),
          possibleDuplicateOf: r.possible_duplicate_of,
          candidateStatus: r.candidate_status,
          promotedVendorId: r.promoted_vendor_id,
          internalNotes: r.internal_notes,
          rawPayload: JSON.parse(String(r.raw_payload_json || '{}')),
          updatedAt: r.updated_at,
        })),
      });
    }
  );

  router.patch(
    '/admin/candidates/:id',
    requireAdminAuth,
    requirePermission('edit_candidates'),
    async (req: AuthenticatedRequest, res) => {
      const id = String(req.params.id ?? '').trim();
      const admin = req.adminUser!;
      const activeSupa = getActiveSupabaseProvider();

      if (activeSupa) {
        try {
          const result = await activeSupa.updateCandidate(id, req.body ?? {});
          if (result.status === 'not_found') {
            res.status(404).json({ error: 'CANDIDATE_NOT_FOUND' });
            return;
          }
          if (result.status === 'invalid_price_range') {
            res
              .status(400)
              .json({ error: 'INVALID_PRICE_RANGE', message: 'Giá tối đa phải >= giá tối thiểu.' });
            return;
          }
          await activeSupa.appendAuditLog({
            actorId: null,
            actorEmail: admin.email,
            actorRole: admin.role,
            action: 'CANDIDATE_UPDATED',
            targetType: 'candidate_vendor',
            targetId: id,
            outcome: 'success',
            changesSummary: {
              nextName: result.nextName,
              nextStatus: result.nextStatus,
              nextMin: result.nextMin,
              nextMax: result.nextMax,
            },
          });
          res.json({ ok: true, id, candidateStatus: result.nextStatus, updatedAt: result.updatedAt });
          return;
        } catch (err) {
          if (handleSupabaseFailure(res, err)) return;
          throw err;
        }
      }

      const existing = store.db
        .prepare('SELECT * FROM candidate_vendors WHERE id = ?')
        .get(id) as Record<string, unknown> | undefined;
      if (!existing) {
        res.status(404).json({ error: 'CANDIDATE_NOT_FOUND' });
        return;
      }

      const {
        normalizedName,
        rawAddress,
        minPriceVnd,
        maxPriceVnd,
        candidateStatus,
        internalNotes,
      } = req.body ?? {};

      const allowedStatuses = new Set([
        'candidate',
        'survey_queued',
        'in_verification',
        'duplicate_review',
        'rejected',
        'archived',
      ]);

      const nextName =
        typeof normalizedName === 'string' && normalizedName.trim().length >= 2
          ? normalizedName.trim()
          : String(existing.normalized_name);
      const nextAddress =
        typeof rawAddress === 'string' ? rawAddress.trim() : String(existing.raw_address);
      const nextMin =
        typeof minPriceVnd === 'number' && minPriceVnd >= 0
          ? Math.round(minPriceVnd)
          : (existing.min_price_vnd as number | null);
      const nextMax =
        typeof maxPriceVnd === 'number' && maxPriceVnd >= 0
          ? Math.round(maxPriceVnd)
          : (existing.max_price_vnd as number | null);

      if (nextMin !== null && nextMax !== null && nextMax < nextMin) {
        res.status(400).json({ error: 'INVALID_PRICE_RANGE', message: 'Giá tối đa phải >= giá tối thiểu.' });
        return;
      }

      const nextStatus =
        typeof candidateStatus === 'string' && allowedStatuses.has(candidateStatus)
          ? candidateStatus
          : String(existing.candidate_status);
      const nextNotes =
        typeof internalNotes === 'string' ? internalNotes.slice(0, 1000) : String(existing.internal_notes ?? '');

      const now = new Date().toISOString();
      store.db
        .prepare(
          `UPDATE candidate_vendors
           SET normalized_name = ?, raw_address = ?, min_price_vnd = ?, max_price_vnd = ?,
               candidate_status = ?, internal_notes = ?, updated_at = ?
           WHERE id = ?`
        )
        .run(nextName, nextAddress, nextMin, nextMax, nextStatus, nextNotes, now, id);

      store.appendAuditLog({
        actorId: admin.id,
        actorEmail: admin.email,
        actorRole: admin.role,
        action: 'CANDIDATE_UPDATED',
        targetType: 'candidate_vendor',
        targetId: id,
        outcome: 'success',
        changesSummary: { nextName, nextStatus, nextMin, nextMax },
      });

      res.json({ ok: true, id, candidateStatus: nextStatus, updatedAt: now });
    }
  );

  router.post(
    '/admin/candidates/:id/promote',
    requireAdminAuth,
    requirePermission('edit_candidates'),
    async (req: AuthenticatedRequest, res) => {
      const id = String(req.params.id ?? '').trim();
      const admin = req.adminUser!;
      const activeSupa = getActiveSupabaseProvider();

      if (activeSupa) {
        try {
          const result = await activeSupa.promoteCandidateToVendor(id);
          if (result.status === 'not_found') {
            res.status(404).json({ error: 'CANDIDATE_NOT_FOUND' });
            return;
          }
          if (result.status === 'already_promoted') {
            res.status(409).json({
              error: 'ALREADY_PROMOTED',
              vendorId: result.vendorId,
              message: 'Ứng viên này đã được chuyển sang quy trình xác minh trước đó.',
            });
            return;
          }
          await activeSupa.appendAuditLog({
            actorId: null,
            actorEmail: admin.email,
            actorRole: admin.role,
            action: 'CANDIDATE_PROMOTED_TO_VERIFICATION',
            targetType: 'vendor',
            targetId: result.vendorId,
            outcome: 'success',
            changesSummary: { candidateId: id, initialStatus: 'pending_verification' },
          });
          res.status(201).json({
            vendorId: result.vendorId,
            locationId: result.locationId,
            status: 'pending_verification',
            message: 'Đã chuyển ứng viên sang quy trình xác minh (chưa xác minh, chưa công bố).',
          });
          return;
        } catch (err) {
          if (handleSupabaseFailure(res, err)) return;
          throw err;
        }
      }

      const candidate = store.db
        .prepare('SELECT * FROM candidate_vendors WHERE id = ?')
        .get(id) as Record<string, unknown> | undefined;

      if (!candidate) {
        res.status(404).json({ error: 'CANDIDATE_NOT_FOUND' });
        return;
      }
      if (candidate.promoted_vendor_id) {
        res.status(409).json({
          error: 'ALREADY_PROMOTED',
          vendorId: candidate.promoted_vendor_id,
          message: 'Ứng viên này đã được chuyển sang quy trình xác minh trước đó.',
        });
        return;
      }

      const vendorId = crypto.randomUUID();
      const locationId = crypto.randomUUID();
      const menuId = crypto.randomUUID();
      const now = new Date().toISOString();

      store.db.exec('BEGIN IMMEDIATE');
      try {
        store.db
          .prepare(
            `INSERT INTO vendors (
              id, candidate_vendor_id, slug, name, vendor_type, primary_category_id,
              description, must_try_dish, taste_profile, parking_label,
              status, screening_status, blocking_flag, is_demo, created_at, updated_at
            ) VALUES (?, ?, ?, ?, 'fixed_stall', ?, ?, ?, ?, ?, 'pending_verification', 'pending', 0, 0, ?, ?)`
          )
          .run(
            vendorId,
            id,
            String(candidate.normalized_slug),
            String(candidate.normalized_name),
            String(candidate.primary_category_id),
            String(candidate.main_dishes || ''),
            candidate.must_try_dish ? String(candidate.must_try_dish) : null,
            String(candidate.taste_label || 'Hài hòa'),
            String(candidate.parking_label || 'Không rõ'),
            now,
            now
          );

        store.db
          .prepare(
            `INSERT INTO vendor_locations (
              id, vendor_id, location_label, address_text, location_type, landmark_hint,
              zone_code, precision_level, lat, lng, is_public_approved, is_active, created_at, updated_at
            ) VALUES (?, ?, 'Điểm bán chính (chờ khảo sát)', ?, ?, '', ?, 'unverified_missing', NULL, NULL, 0, 1, ?, ?)`
          )
          .run(
            locationId,
            vendorId,
            String(candidate.raw_address || 'Chưa cập nhật'),
            String(candidate.location_type || 'mat_tien'),
            String(candidate.zone_code || 'other_binh_thanh'),
            now,
            now
          );

        const minPrice = Number(candidate.min_price_vnd ?? 0);
        const maxPrice = Math.max(minPrice, Number(candidate.max_price_vnd ?? minPrice));
        store.db
          .prepare(
            `INSERT INTO menu_items (
              id, vendor_id, name, category_id, price_min_vnd, price_max_vnd,
              price_unit_label, is_must_try, is_available, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`
          )
          .run(
            menuId,
            vendorId,
            String(candidate.must_try_dish || candidate.main_dishes || candidate.normalized_name).slice(0, 120),
            String(candidate.primary_category_id),
            minPrice,
            maxPrice,
            String(candidate.price_unit_label || 'phần'),
            candidate.must_try_dish ? 1 : 0,
            now
          );

        store.db
          .prepare(
            `UPDATE candidate_vendors
             SET candidate_status = 'promoted', promoted_vendor_id = ?, updated_at = ?
             WHERE id = ?`
          )
          .run(vendorId, now, id);

        store.appendAuditLog({
          actorId: admin.id,
          actorEmail: admin.email,
          actorRole: admin.role,
          action: 'CANDIDATE_PROMOTED_TO_VERIFICATION',
          targetType: 'vendor',
          targetId: vendorId,
          outcome: 'success',
          changesSummary: { candidateId: id, initialStatus: 'pending_verification' },
        });

        store.db.exec('COMMIT');
      } catch (err) {
        store.db.exec('ROLLBACK');
        throw err;
      }

      res.status(201).json({
        vendorId,
        locationId,
        status: 'pending_verification',
        message: 'Đã chuyển ứng viên sang quy trình xác minh (chưa xác minh, chưa công bố).',
      });
    }
  );

  router.post(
    '/admin/import/:mode',
    requireAdminAuth,
    requirePermission('run_import'),
    async (req: AuthenticatedRequest, res) => {
      const dryRun = req.params.mode === 'dry-run';
      if (!dryRun && req.params.mode !== 'execute') {
        res.status(400).json({ error: 'INVALID_IMPORT_MODE' });
        return;
      }
      const admin = req.adminUser!;
      const raw = loadRawBinhThanhSourceFromDisk(process.cwd());
      const cleaned = cleanCandidateRecords(raw, 'data/demo/binh_thanh_places.json');
      const activeSupa = getActiveSupabaseProvider();

      if (activeSupa) {
        try {
          const result = await activeSupa.executeCandidateImport(cleaned, {
            dryRun,
            actorId: admin.id,
            actorEmail: admin.email,
            actorRole: admin.role,
          });
          res.json(result);
          return;
        } catch (err) {
          if (handleSupabaseFailure(res, err)) return;
          throw err;
        }
      }

      const result = store.executeCandidateImport(cleaned, {
        dryRun,
        actorId: admin.id,
        actorEmail: admin.email,
        actorRole: admin.role,
      });

      res.json(result);
    }
  );

  router.get(
    '/admin/import-batches',
    requireAdminAuth,
    requirePermission('view_candidates'),
    async (_req, res) => {
      const activeSupa = getActiveSupabaseProvider();
      if (activeSupa) {
        try {
          const batches = await activeSupa.listImportBatches();
          res.json({ items: batches });
          return;
        } catch (err) {
          if (handleSupabaseFailure(res, err)) return;
          throw err;
        }
      }
      const batches = store.db
        .prepare('SELECT * FROM data_import_batches ORDER BY created_at DESC LIMIT 20')
        .all();
      res.json({ items: batches });
    }
  );

  // =========================================================================
  // 8. PROTECTED VENDORS, LOCATIONS, VERIFICATION & BACKEND PUBLICATION GATE
  // =========================================================================
  router.get(
    '/admin/vendors',
    requireAdminAuth,
    requirePermission('view_vendors'),
    async (_req, res) => {
      const activeSupa = getActiveSupabaseProvider();
      if (activeSupa) {
        try {
          const items = await activeSupa.listAdminVendors();
          res.json({ items });
          return;
        } catch (err) {
          if (handleSupabaseFailure(res, err)) return;
          throw err;
        }
      }

      const rows = store.db
        .prepare('SELECT * FROM vendors ORDER BY updated_at DESC')
        .all() as Record<string, unknown>[];

      const items = rows.map((v) => {
        const id = String(v.id);
        const locations = store.db
          .prepare('SELECT * FROM vendor_locations WHERE vendor_id = ? ORDER BY created_at ASC')
          .all(id);
        const menus = store.db
          .prepare('SELECT * FROM menu_items WHERE vendor_id = ? ORDER BY created_at ASC')
          .all(id);
        const consents = store.db
          .prepare('SELECT * FROM vendor_consents WHERE vendor_id = ? ORDER BY created_at DESC')
          .all(id);
        const verifications = store.db
          .prepare('SELECT * FROM verification_records WHERE vendor_id = ? ORDER BY verified_at DESC')
          .all(id);
        const schedules = store.db
          .prepare(
            `SELECT vs.* FROM vendor_schedules vs
             JOIN vendor_locations vl ON vl.id = vs.location_id
             WHERE vl.vendor_id = ?
             ORDER BY vs.weekday_iso ASC, vs.start_local ASC`
          )
          .all(id);
        const media = store.db
          .prepare('SELECT * FROM vendor_media WHERE vendor_id = ? ORDER BY created_at DESC')
          .all(id);
        const gate = store.evaluateVendorPublicationGate(id);

        return {
          ...v,
          locations,
          menus,
          consents,
          verifications,
          schedules,
          media,
          publicationGate: gate,
        };
      });

      res.json({ items });
    }
  );

  router.post(
    '/admin/vendors/:id/locations',
    requireAdminAuth,
    requirePermission('manage_locations'),
    async (req: AuthenticatedRequest, res) => {
      const vendorId = String(req.params.id ?? '').trim();
      const {
        locationLabel,
        addressText,
        locationType,
        landmarkHint,
        zoneCode,
        precisionLevel,
        lat,
        lng,
        verificationSource,
        isPublicApproved,
      } = req.body ?? {};

      if (
        typeof locationLabel !== 'string' ||
        !locationLabel.trim() ||
        typeof addressText !== 'string' ||
        !addressText.trim()
      ) {
        res.status(400).json({ error: 'INVALID_LOCATION_INPUT', message: 'Thiếu nhãn điểm bán hoặc địa chỉ.' });
        return;
      }

      const precision =
        typeof precisionLevel === 'string' && VALID_PRECISIONS.has(precisionLevel)
          ? precisionLevel
          : 'unverified_missing';

      const parsedLat = lat === null || lat === undefined || lat === '' ? null : Number(lat);
      const parsedLng = lng === null || lng === undefined || lng === '' ? null : Number(lng);

      if ((parsedLat === null) !== (parsedLng === null)) {
        res
          .status(400)
          .json({ error: 'INCOMPLETE_COORDS', message: 'Phải nhập đủ cả vĩ độ và kinh độ hoặc để trống cả hai.' });
        return;
      }

      if (parsedLat !== null && parsedLng !== null) {
        if (!isValidRealGeoCoordinate({ lat: parsedLat, lng: parsedLng })) {
          res.status(400).json({
            error: 'INVALID_OR_PLACEHOLDER_COORDS',
            message: 'Tọa độ nằm ngoài phạm vi WGS84 hoặc là tọa độ placeholder gần (0,0) — bị từ chối.',
          });
          return;
        }
      }

      if (
        precision === 'verified_point' &&
        (parsedLat === null ||
          parsedLng === null ||
          typeof verificationSource !== 'string' ||
          verificationSource.trim().length < 5)
      ) {
        res.status(400).json({
          error: 'VERIFIED_POINT_REQUIRES_FIELD_EVIDENCE',
          message: 'Không thể gắn verified_point nếu thiếu tọa độ khảo sát hợp lệ và nguồn bằng chứng thực địa (>= 5 ký tự).',
        });
        return;
      }

      const admin = req.adminUser!;
      const activeSupa = getActiveSupabaseProvider();
      if (activeSupa) {
        try {
          const result = await activeSupa.createVendorLocation({
            vendorId,
            locationLabel: locationLabel.trim(),
            addressText: addressText.trim(),
            locationType: locationType === 'trong_hem' ? 'trong_hem' : 'mat_tien',
            landmarkHint: typeof landmarkHint === 'string' ? landmarkHint.trim() : '',
            zoneCode: typeof zoneCode === 'string' && zoneCode.trim() ? zoneCode.trim() : 'ftu_d5',
            precisionLevel: precision,
            lat: parsedLat,
            lng: parsedLng,
            isPublicApproved: Boolean(isPublicApproved),
            verificationSource:
              precision === 'verified_point' ? String(verificationSource).trim() : null,
          });
          if (result.status === 'vendor_not_found') {
            res.status(404).json({ error: 'VENDOR_NOT_FOUND' });
            return;
          }
          await activeSupa.appendAuditLog({
            actorId: null,
            actorEmail: admin.email,
            actorRole: admin.role,
            action: 'VENDOR_LOCATION_CREATED',
            targetType: 'vendor_location',
            targetId: result.id,
            outcome: 'success',
            changesSummary: { vendorId, precision, hasCoords: parsedLat !== null },
          });
          res.status(201).json({ id: result.id, vendorId, precisionLevel: precision });
          return;
        } catch (err) {
          if (handleSupabaseFailure(res, err)) return;
          throw err;
        }
      }

      const vendor = store.db.prepare('SELECT id FROM vendors WHERE id = ?').get(vendorId);
      if (!vendor) {
        res.status(404).json({ error: 'VENDOR_NOT_FOUND' });
        return;
      }

      const now = new Date().toISOString();
      const id = crypto.randomUUID();

      store.db
        .prepare(
          `INSERT INTO vendor_locations (
            id, vendor_id, location_label, address_text, location_type, landmark_hint,
            zone_code, precision_level, lat, lng, is_public_approved, is_active,
            verification_source, verified_by, verified_at, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?)`
        )
        .run(
          id,
          vendorId,
          locationLabel.trim(),
          addressText.trim(),
          locationType === 'trong_hem' ? 'trong_hem' : 'mat_tien',
          typeof landmarkHint === 'string' ? landmarkHint.trim() : '',
          typeof zoneCode === 'string' && zoneCode.trim() ? zoneCode.trim() : 'ftu_d5',
          precision,
          parsedLat,
          parsedLng,
          isPublicApproved ? 1 : 0,
          precision === 'verified_point' ? String(verificationSource).trim() : null,
          precision === 'verified_point' ? admin.id : null,
          precision === 'verified_point' ? now : null,
          now,
          now
        );

      store.appendAuditLog({
        actorId: admin.id,
        actorEmail: admin.email,
        actorRole: admin.role,
        action: 'VENDOR_LOCATION_CREATED',
        targetType: 'vendor_location',
        targetId: id,
        outcome: 'success',
        changesSummary: { vendorId, precision, hasCoords: parsedLat !== null },
      });

      res.status(201).json({ id, vendorId, precisionLevel: precision });
    }
  );

  // Post-Publication Location Activation / Deactivation (immediately updates public visibility)
  router.patch(
    '/admin/vendors/:id/locations/:locationId',
    requireAdminAuth,
    requirePermission('manage_locations'),
    async (req: AuthenticatedRequest, res) => {
      const vendorId = String(req.params.id ?? '').trim();
      const locationId = String(req.params.locationId ?? '').trim();
      const { isActive, isPublicApproved, reason } = req.body ?? {};

      if (typeof isActive !== 'boolean' && typeof isPublicApproved !== 'boolean') {
        res.status(400).json({
          error: 'INVALID_LOCATION_UPDATE',
          message: 'Cần cung cấp ít nhất một trường boolean: isActive hoặc isPublicApproved.',
        });
        return;
      }

      const admin = req.adminUser!;
      const activeSupa = getActiveSupabaseProvider();

      if (activeSupa) {
        try {
          const result = await activeSupa.setVendorLocationActive(vendorId, locationId, {
            isActive: typeof isActive === 'boolean' ? isActive : undefined,
            isPublicApproved: typeof isPublicApproved === 'boolean' ? isPublicApproved : undefined,
          });
          if (!result.found) {
            res.status(404).json({ error: 'LOCATION_NOT_FOUND' });
            return;
          }
          await activeSupa.appendAuditLog({
            actorId: null,
            actorEmail: admin.email,
            actorRole: admin.role,
            action: 'VENDOR_LOCATION_STATUS_UPDATED',
            targetType: 'vendor_location',
            targetId: locationId,
            outcome: 'success',
            reason: typeof reason === 'string' ? reason.trim() : null,
            changesSummary: {
              vendorId,
              isActive: result.isActive,
              isPublicApproved: result.isPublicApproved,
            },
          });
          res.json({ ok: true, id: locationId, vendorId, ...result });
          return;
        } catch (err) {
          if (handleSupabaseFailure(res, err)) return;
          throw err;
        }
      }

      const result = store.setVendorLocationActive(vendorId, locationId, {
        isActive: typeof isActive === 'boolean' ? isActive : undefined,
        isPublicApproved: typeof isPublicApproved === 'boolean' ? isPublicApproved : undefined,
      });
      if (!result.found) {
        res.status(404).json({ error: 'LOCATION_NOT_FOUND' });
        return;
      }

      store.appendAuditLog({
        actorId: admin.id,
        actorEmail: admin.email,
        actorRole: admin.role,
        action: 'VENDOR_LOCATION_STATUS_UPDATED',
        targetType: 'vendor_location',
        targetId: locationId,
        outcome: 'success',
        reason: typeof reason === 'string' ? reason.trim() : null,
        changesSummary: {
          vendorId,
          isActive: result.isActive,
          isPublicApproved: result.isPublicApproved,
        },
      });

      res.json({ ok: true, id: locationId, vendorId, ...result });
    }
  );

  // Field Verification Workspace — Menu Items (actual surveyed price & unit)
  router.post(
    '/admin/vendors/:id/menu-items',
    requireAdminAuth,
    async (req: AuthenticatedRequest, res) => {
      const admin = req.adminUser!;
      if (!['owner', 'admin', 'editor', 'verifier'].includes(admin.role)) {
        res.status(403).json({
          error: 'FORBIDDEN_ROLE',
          message: `Vai trò '${admin.role}' không có quyền cập nhật thực đơn khảo sát.`,
        });
        return;
      }

      const vendorId = String(req.params.id ?? '').trim();
      const { name, priceMinVnd, priceMaxVnd, priceUnitLabel, isMustTry, categoryId } =
        req.body ?? {};
      const minVnd = Number(priceMinVnd);
      const maxVnd = Number(priceMaxVnd ?? priceMinVnd);
      if (
        typeof name !== 'string' ||
        name.trim().length < 2 ||
        !Number.isFinite(minVnd) ||
        minVnd < 0 ||
        !Number.isFinite(maxVnd) ||
        maxVnd < minVnd
      ) {
        res.status(400).json({
          error: 'INVALID_MENU_INPUT',
          message: 'Tên món (>= 2 ký tự) và khoảng giá hợp lệ (max >= min >= 0) là bắt buộc.',
        });
        return;
      }

      const unit =
        typeof priceUnitLabel === 'string' && priceUnitLabel.trim()
          ? priceUnitLabel.trim().slice(0, 40)
          : 'phần';

      const activeSupa = getActiveSupabaseProvider();
      if (activeSupa) {
        try {
          const result = await activeSupa.createMenuItem({
            vendorId,
            name: name.trim().slice(0, 120),
            categoryId:
              typeof categoryId === 'string' && categoryId.trim() ? categoryId.trim() : 'com',
            priceMinVnd: Math.round(minVnd),
            priceMaxVnd: Math.round(maxVnd),
            priceUnitLabel: unit,
            isMustTry: Boolean(isMustTry),
          });
          if (result.status === 'vendor_not_found') {
            res.status(404).json({ error: 'VENDOR_NOT_FOUND' });
            return;
          }
          await activeSupa.appendAuditLog({
            actorId: null,
            actorEmail: admin.email,
            actorRole: admin.role,
            action: 'VENDOR_MENU_ITEM_ADDED',
            targetType: 'menu_item',
            targetId: result.id,
            outcome: 'success',
            changesSummary: {
              vendorId,
              name: name.trim(),
              minVnd: Math.round(minVnd),
              maxVnd: Math.round(maxVnd),
              unit,
            },
          });
          res.status(201).json({
            id: result.id,
            vendorId,
            name: name.trim(),
            priceMinVnd: Math.round(minVnd),
            priceMaxVnd: Math.round(maxVnd),
            priceUnitLabel: unit,
          });
          return;
        } catch (err) {
          if (handleSupabaseFailure(res, err)) return;
          throw err;
        }
      }

      const vendor = store.db
        .prepare('SELECT id, primary_category_id FROM vendors WHERE id = ?')
        .get(vendorId) as { id: string; primary_category_id: string } | undefined;
      if (!vendor) {
        res.status(404).json({ error: 'VENDOR_NOT_FOUND' });
        return;
      }

      const id = crypto.randomUUID();
      const now = new Date().toISOString();

      store.db
        .prepare(
          `INSERT INTO menu_items (
            id, vendor_id, name, category_id, price_min_vnd, price_max_vnd,
            price_unit_label, is_must_try, is_available, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`
        )
        .run(
          id,
          vendorId,
          name.trim().slice(0, 120),
          typeof categoryId === 'string' && categoryId.trim()
            ? categoryId.trim()
            : vendor.primary_category_id,
          Math.round(minVnd),
          Math.round(maxVnd),
          unit,
          isMustTry ? 1 : 0,
          now
        );

      store.appendAuditLog({
        actorId: admin.id,
        actorEmail: admin.email,
        actorRole: admin.role,
        action: 'VENDOR_MENU_ITEM_ADDED',
        targetType: 'menu_item',
        targetId: id,
        outcome: 'success',
        changesSummary: {
          vendorId,
          name: name.trim(),
          minVnd: Math.round(minVnd),
          maxVnd: Math.round(maxVnd),
          unit,
        },
      });

      res.status(201).json({
        id,
        vendorId,
        name: name.trim(),
        priceMinVnd: Math.round(minVnd),
        priceMaxVnd: Math.round(maxVnd),
        priceUnitLabel: unit,
      });
    }
  );

  // Field Verification Workspace — Operating Schedules bound to a Vendor Location
  router.post(
    '/admin/vendors/:id/schedules',
    requireAdminAuth,
    async (req: AuthenticatedRequest, res) => {
      const admin = req.adminUser!;
      if (!['owner', 'admin', 'editor', 'verifier'].includes(admin.role)) {
        res.status(403).json({
          error: 'FORBIDDEN_ROLE',
          message: `Vai trò '${admin.role}' không có quyền cập nhật lịch bán.`,
        });
        return;
      }

      const vendorId = String(req.params.id ?? '').trim();
      const { locationId, weekdayIso, startLocal, endLocal, slotLabel } = req.body ?? {};
      const day = Number(weekdayIso);
      const validSlot = ['all', 'morning', 'lunch', 'afternoon', 'evening'].includes(String(slotLabel))
        ? String(slotLabel)
        : 'all';
      const timePattern = /^([01]\d|2[0-3]):[0-5]\d$/;
      if (
        !Number.isInteger(day) ||
        day < 1 ||
        day > 7 ||
        typeof startLocal !== 'string' ||
        typeof endLocal !== 'string' ||
        !timePattern.test(startLocal.trim()) ||
        !timePattern.test(endLocal.trim()) ||
        startLocal.trim() === endLocal.trim()
      ) {
        res.status(400).json({
          error: 'INVALID_SCHEDULE_INPUT',
          message: 'Cần thứ (1–7) và giờ mở/đóng định dạng HH:MM (giờ bắt đầu khác giờ kết thúc).',
        });
        return;
      }

      const activeSupa = getActiveSupabaseProvider();
      if (activeSupa) {
        try {
          const result = await activeSupa.createVendorSchedule({
            vendorId,
            locationId: String(locationId ?? '').trim(),
            weekdayIso: day,
            startLocal: startLocal.trim(),
            endLocal: endLocal.trim(),
            slotLabel: validSlot,
          });
          if (result.status === 'location_not_found') {
            res.status(404).json({ error: 'LOCATION_NOT_FOUND', message: 'Không tìm thấy điểm bán thuộc quán này.' });
            return;
          }
          await activeSupa.appendAuditLog({
            actorId: null,
            actorEmail: admin.email,
            actorRole: admin.role,
            action: 'VENDOR_SCHEDULE_ADDED',
            targetType: 'vendor_schedule',
            targetId: result.id,
            outcome: 'success',
            changesSummary: {
              vendorId,
              locationId: String(locationId ?? '').trim(),
              weekdayIso: day,
              startLocal,
              endLocal,
              slotLabel: validSlot,
            },
          });
          res.status(201).json({
            id: result.id,
            locationId: String(locationId ?? '').trim(),
            weekdayIso: day,
            startLocal: startLocal.trim(),
            endLocal: endLocal.trim(),
            slotLabel: validSlot,
          });
          return;
        } catch (err) {
          if (handleSupabaseFailure(res, err)) return;
          throw err;
        }
      }

      const loc = store.db
        .prepare('SELECT id FROM vendor_locations WHERE id = ? AND vendor_id = ?')
        .get(String(locationId ?? '').trim(), vendorId) as { id: string } | undefined;
      if (!loc) {
        res.status(404).json({ error: 'LOCATION_NOT_FOUND', message: 'Không tìm thấy điểm bán thuộc quán này.' });
        return;
      }

      const id = crypto.randomUUID();
      const now = new Date().toISOString();
      store.db
        .prepare(
          `INSERT INTO vendor_schedules (
            id, location_id, weekday_iso, start_local, end_local, slot_label, is_active, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, 1, ?)`
        )
        .run(id, loc.id, day, startLocal.trim(), endLocal.trim(), validSlot, now);

      store.appendAuditLog({
        actorId: admin.id,
        actorEmail: admin.email,
        actorRole: admin.role,
        action: 'VENDOR_SCHEDULE_ADDED',
        targetType: 'vendor_schedule',
        targetId: id,
        outcome: 'success',
        changesSummary: { vendorId, locationId: loc.id, weekdayIso: day, startLocal, endLocal, slotLabel: validSlot },
      });

      res.status(201).json({
        id,
        locationId: loc.id,
        weekdayIso: day,
        startLocal: startLocal.trim(),
        endLocal: endLocal.trim(),
        slotLabel: validSlot,
      });
    }
  );

  // Field Verification Workspace — Survey Photo / Evidence Media Metadata
  router.post(
    '/admin/vendors/:id/media',
    requireAdminAuth,
    async (req: AuthenticatedRequest, res) => {
      const admin = req.adminUser!;
      if (!['owner', 'admin', 'editor', 'verifier'].includes(admin.role)) {
        res.status(403).json({
          error: 'FORBIDDEN_ROLE',
          message: `Vai trò '${admin.role}' không có quyền ghi nhận ảnh khảo sát / chứng cứ.`,
        });
        return;
      }

      const vendorId = String(req.params.id ?? '').trim();
      const { visibility, storagePath, mimeType, fileSizeBytes, rightsSource, rightsVerified } =
        req.body ?? {};
      const validVis = new Set([
        'public_approved',
        'internal_survey',
        'verification_evidence',
        'consent_document',
        'demo_placeholder',
      ]);
      const validMimes = new Set(['image/jpeg', 'image/png', 'image/webp', 'application/pdf']);
      const sizeNum = Number(fileSizeBytes ?? 0);

      if (
        typeof visibility !== 'string' ||
        !validVis.has(visibility) ||
        typeof storagePath !== 'string' ||
        storagePath.trim().length < 5 ||
        typeof mimeType !== 'string' ||
        !validMimes.has(mimeType) ||
        !Number.isFinite(sizeNum) ||
        sizeNum <= 0 ||
        sizeNum > 10_485_760 ||
        typeof rightsSource !== 'string' ||
        rightsSource.trim().length < 4
      ) {
        res.status(400).json({
          error: 'INVALID_MEDIA_INPUT',
          message: 'Thiếu đường dẫn lưu trữ, MIME hợp lệ (jpg/png/webp/pdf), dung lượng <= 10MB hoặc nguồn bản quyền.',
        });
        return;
      }

      const activeSupa = getActiveSupabaseProvider();
      if (activeSupa) {
        try {
          const result = await activeSupa.recordVendorMedia({
            vendorId,
            visibility,
            storagePath: storagePath.trim(),
            mimeType,
            fileSizeBytes: Math.round(sizeNum),
            rightsVerified: Boolean(rightsVerified),
            rightsSource: rightsSource.trim(),
          });
          if (result.status === 'vendor_not_found') {
            res.status(404).json({ error: 'VENDOR_NOT_FOUND' });
            return;
          }
          if (result.status === 'path_exists') {
            res.status(409).json({
              error: 'MEDIA_PATH_EXISTS',
              message: 'Đường dẫn tệp media này đã tồn tại.',
            });
            return;
          }
          await activeSupa.appendAuditLog({
            actorId: null,
            actorEmail: admin.email,
            actorRole: admin.role,
            action: 'VENDOR_MEDIA_RECORDED',
            targetType: 'vendor_media',
            targetId: result.id,
            outcome: 'success',
            changesSummary: { vendorId, visibility, mimeType, rightsVerified: Boolean(rightsVerified) },
          });
          res.status(201).json({
            id: result.id,
            vendorId,
            visibility,
            rightsVerified: Boolean(rightsVerified),
          });
          return;
        } catch (err) {
          if (handleSupabaseFailure(res, err)) return;
          throw err;
        }
      }

      const vendor = store.db.prepare('SELECT id FROM vendors WHERE id = ?').get(vendorId);
      if (!vendor) {
        res.status(404).json({ error: 'VENDOR_NOT_FOUND' });
        return;
      }

      const id = crypto.randomUUID();
      const now = new Date().toISOString();
      try {
        store.db
          .prepare(
            `INSERT INTO vendor_media (
              id, vendor_id, visibility, storage_path, mime_type, file_size_bytes,
              rights_verified, rights_source, revoked_at, uploaded_by, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?)`
          )
          .run(
            id,
            vendorId,
            visibility,
            storagePath.trim(),
            mimeType,
            Math.round(sizeNum),
            rightsVerified ? 1 : 0,
            rightsSource.trim(),
            admin.id,
            now
          );
      } catch {
        res.status(409).json({
          error: 'MEDIA_PATH_EXISTS',
          message: 'Đường dẫn tệp media này đã tồn tại.',
        });
        return;
      }

      store.appendAuditLog({
        actorId: admin.id,
        actorEmail: admin.email,
        actorRole: admin.role,
        action: 'VENDOR_MEDIA_RECORDED',
        targetType: 'vendor_media',
        targetId: id,
        outcome: 'success',
        changesSummary: { vendorId, visibility, mimeType, rightsVerified: Boolean(rightsVerified) },
      });

      res.status(201).json({ id, vendorId, visibility, rightsVerified: Boolean(rightsVerified) });
    }
  );

  // Post-Publication Public Media Revocation (immediately hides vendor if public media rights are revoked)
  router.patch(
    '/admin/vendors/:id/media/:mediaId/revoke',
    requireAdminAuth,
    async (req: AuthenticatedRequest, res) => {
      const admin = req.adminUser!;
      if (!['owner', 'admin', 'editor', 'verifier'].includes(admin.role)) {
        res.status(403).json({
          error: 'FORBIDDEN_ROLE',
          message: `Vai trò '${admin.role}' không có quyền thu hồi quyền ảnh.`,
        });
        return;
      }

      const vendorId = String(req.params.id ?? '').trim();
      const mediaId = String(req.params.mediaId ?? '').trim();
      const reason =
        typeof req.body?.reason === 'string' && req.body.reason.trim()
          ? req.body.reason.trim()
          : 'Thu hồi quyền sử dụng ảnh công khai';

      const activeSupa = getActiveSupabaseProvider();
      if (activeSupa) {
        try {
          const result = await activeSupa.revokeVendorMedia(vendorId, mediaId);
          if (!result.found) {
            res.status(404).json({ error: 'MEDIA_NOT_FOUND' });
            return;
          }
          await activeSupa.appendAuditLog({
            actorId: null,
            actorEmail: admin.email,
            actorRole: admin.role,
            action: 'VENDOR_MEDIA_REVOKED',
            targetType: 'vendor_media',
            targetId: mediaId,
            outcome: 'success',
            reason,
            changesSummary: { vendorId, revokedAt: result.revokedAt },
          });
          res.json({ ok: true, id: mediaId, vendorId, revokedAt: result.revokedAt });
          return;
        } catch (err) {
          if (handleSupabaseFailure(res, err)) return;
          throw err;
        }
      }

      const result = store.revokeVendorMedia(vendorId, mediaId);
      if (!result.found) {
        res.status(404).json({ error: 'MEDIA_NOT_FOUND' });
        return;
      }

      store.appendAuditLog({
        actorId: admin.id,
        actorEmail: admin.email,
        actorRole: admin.role,
        action: 'VENDOR_MEDIA_REVOKED',
        targetType: 'vendor_media',
        targetId: mediaId,
        outcome: 'success',
        reason,
        changesSummary: { vendorId, revokedAt: result.revokedAt },
      });

      res.json({ ok: true, id: mediaId, vendorId, revokedAt: result.revokedAt });
    }
  );

  router.post(
    '/admin/vendors/:id/consents',
    requireAdminAuth,
    requirePermission('manage_consents'),
    async (req: AuthenticatedRequest, res) => {
      const vendorId = String(req.params.id ?? '').trim();
      const { scopeProfile, scopeLocation, scopeMedia, scopeStory, evidenceRef, validDays } =
        req.body ?? {};
      if (typeof evidenceRef !== 'string' || evidenceRef.trim().length < 4) {
        res.status(400).json({
          error: 'CONSENT_EVIDENCE_REQUIRED',
          message: 'Cần mã tham chiếu tài liệu đồng thuận hợp lệ (>= 4 ký tự).',
        });
        return;
      }

      const days = Math.min(365, Math.max(7, Number(validDays ?? 90) || 90));
      const admin = req.adminUser!;
      const activeSupa = getActiveSupabaseProvider();

      if (activeSupa) {
        try {
          const result = await activeSupa.recordVendorConsent({
            vendorId,
            scopeProfile: Boolean(scopeProfile),
            scopeLocation: Boolean(scopeLocation),
            scopeMedia: Boolean(scopeMedia),
            scopeStory: Boolean(scopeStory),
            evidenceRef: evidenceRef.trim(),
            validDays: days,
            recordedByAdminId: null,
          });
          if (result.status === 'vendor_not_found') {
            res.status(404).json({ error: 'VENDOR_NOT_FOUND' });
            return;
          }
          await activeSupa.appendAuditLog({
            actorId: null,
            actorEmail: admin.email,
            actorRole: admin.role,
            action: 'VENDOR_CONSENT_RECORDED',
            targetType: 'vendor_consent',
            targetId: result.id,
            outcome: 'success',
            changesSummary: {
              vendorId,
              scopeProfile: Boolean(scopeProfile),
              scopeLocation: Boolean(scopeLocation),
            },
          });
          res.status(201).json({ id: result.id, vendorId, expiresAt: result.expiresAt });
          return;
        } catch (err) {
          if (handleSupabaseFailure(res, err)) return;
          throw err;
        }
      }

      const vendor = store.db.prepare('SELECT id FROM vendors WHERE id = ?').get(vendorId);
      if (!vendor) {
        res.status(404).json({ error: 'VENDOR_NOT_FOUND' });
        return;
      }

      const now = new Date();
      const expiresAt = new Date(now.getTime() + days * 24 * 60 * 60 * 1000).toISOString();
      const id = crypto.randomUUID();

      store.db
        .prepare(
          `INSERT INTO vendor_consents (
            id, vendor_id, scope_profile, scope_location, scope_media, scope_story,
            granted_at, expires_at, revoked_at, evidence_ref, recorded_by, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?)`
        )
        .run(
          id,
          vendorId,
          scopeProfile ? 1 : 0,
          scopeLocation ? 1 : 0,
          scopeMedia ? 1 : 0,
          scopeStory ? 1 : 0,
          now.toISOString(),
          expiresAt,
          evidenceRef.trim(),
          admin.id,
          now.toISOString()
        );

      store.appendAuditLog({
        actorId: admin.id,
        actorEmail: admin.email,
        actorRole: admin.role,
        action: 'VENDOR_CONSENT_RECORDED',
        targetType: 'vendor_consent',
        targetId: id,
        outcome: 'success',
        changesSummary: { vendorId, scopeProfile: Boolean(scopeProfile), scopeLocation: Boolean(scopeLocation) },
      });

      res.status(201).json({ id, vendorId, expiresAt });
    }
  );

  // Post-Publication Consent Revocation (immediately hides vendor from Public API)
  router.patch(
    '/admin/vendors/:id/consents/:consentId/revoke',
    requireAdminAuth,
    requirePermission('manage_consents'),
    async (req: AuthenticatedRequest, res) => {
      const vendorId = String(req.params.id ?? '').trim();
      const consentId = String(req.params.consentId ?? '').trim();
      const reason =
        typeof req.body?.reason === 'string' && req.body.reason.trim()
          ? req.body.reason.trim()
          : 'Người bán rút lại đồng thuận công bố';
      const admin = req.adminUser!;
      const activeSupa = getActiveSupabaseProvider();

      if (activeSupa) {
        try {
          const result = await activeSupa.revokeVendorConsent(vendorId, consentId);
          if (!result.found) {
            res.status(404).json({ error: 'CONSENT_NOT_FOUND' });
            return;
          }
          await activeSupa.appendAuditLog({
            actorId: null,
            actorEmail: admin.email,
            actorRole: admin.role,
            action: 'VENDOR_CONSENT_REVOKED',
            targetType: 'vendor_consent',
            targetId: consentId,
            outcome: 'success',
            reason,
            changesSummary: { vendorId, revokedAt: result.revokedAt },
          });
          res.json({ ok: true, id: consentId, vendorId, revokedAt: result.revokedAt });
          return;
        } catch (err) {
          if (handleSupabaseFailure(res, err)) return;
          throw err;
        }
      }

      const result = store.revokeVendorConsent(vendorId, consentId);
      if (!result.found) {
        res.status(404).json({ error: 'CONSENT_NOT_FOUND' });
        return;
      }

      store.appendAuditLog({
        actorId: admin.id,
        actorEmail: admin.email,
        actorRole: admin.role,
        action: 'VENDOR_CONSENT_REVOKED',
        targetType: 'vendor_consent',
        targetId: consentId,
        outcome: 'success',
        reason,
        changesSummary: { vendorId, revokedAt: result.revokedAt },
      });

      res.json({ ok: true, id: consentId, vendorId, revokedAt: result.revokedAt });
    }
  );

  router.post(
    '/admin/vendors/:id/verify',
    requireAdminAuth,
    requirePermission('verify_vendors'),
    async (req: AuthenticatedRequest, res) => {
      const vendorId = String(req.params.id ?? '').trim();
      const { verificationSource, evidenceNote, outcome, screeningStatus, notes, freshnessDays } =
        req.body ?? {};
      if (typeof verificationSource !== 'string' || verificationSource.trim().length < 5) {
        res.status(400).json({
          error: 'VERIFICATION_SOURCE_REQUIRED',
          message: 'Cần ghi rõ nguồn xác minh thực địa (>= 5 ký tự).',
        });
        return;
      }

      const validOutcome: 'verified' | 'needs_update' | 'rejected' =
        outcome === 'verified' || outcome === 'needs_update' || outcome === 'rejected'
          ? outcome
          : 'verified';
      const nextScreening: 'pending' | 'clear' | 'flagged' | 'failed' =
        screeningStatus === 'clear' || screeningStatus === 'flagged' || screeningStatus === 'failed'
          ? screeningStatus
          : validOutcome === 'verified'
          ? 'clear'
          : 'pending';

      const days = Math.min(30, Math.max(1, Number(freshnessDays ?? 7) || 7));
      const admin = req.adminUser!;
      const activeSupa = getActiveSupabaseProvider();

      if (activeSupa) {
        try {
          const result = await activeSupa.recordVerification({
            vendorId,
            verifierAdminId: null,
            verificationSource: verificationSource.trim(),
            evidenceNote: typeof evidenceNote === 'string' ? evidenceNote.trim() : '',
            outcome: validOutcome,
            screeningStatus: nextScreening,
            notes: typeof notes === 'string' ? notes.trim() : '',
            freshnessDays: days,
          });
          if (result.status === 'vendor_not_found') {
            res.status(404).json({ error: 'VENDOR_NOT_FOUND' });
            return;
          }
          await activeSupa.appendAuditLog({
            actorId: null,
            actorEmail: admin.email,
            actorRole: admin.role,
            action: 'VENDOR_VERIFIED',
            targetType: 'vendor',
            targetId: vendorId,
            outcome: 'success',
            changesSummary: {
              verificationId: result.verificationId,
              outcome: validOutcome,
              nextScreening,
              nextReviewDueAt: result.expiresAt,
            },
          });
          res.status(201).json({
            verificationId: result.verificationId,
            vendorId,
            outcome: validOutcome,
            expiresAt: result.expiresAt,
            publicationGate: result.publicationGate,
          });
          return;
        } catch (err) {
          if (handleSupabaseFailure(res, err)) return;
          throw err;
        }
      }

      const vendor = store.db.prepare('SELECT id FROM vendors WHERE id = ?').get(vendorId);
      if (!vendor) {
        res.status(404).json({ error: 'VENDOR_NOT_FOUND' });
        return;
      }

      const now = new Date();
      const nextReviewDueAt = new Date(now.getTime() + days * 24 * 60 * 60 * 1000).toISOString();
      const verId = crypto.randomUUID();

      store.db.exec('BEGIN IMMEDIATE');
      try {
        store.db
          .prepare(
            `INSERT INTO verification_records (
              id, vendor_id, verifier_id, verification_source, evidence_note,
              verified_at, next_review_due_at, outcome, notes, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          )
          .run(
            verId,
            vendorId,
            admin.id,
            verificationSource.trim(),
            typeof evidenceNote === 'string' ? evidenceNote.trim() : '',
            now.toISOString(),
            nextReviewDueAt,
            validOutcome,
            typeof notes === 'string' ? notes.trim() : '',
            now.toISOString()
          );

        store.db
          .prepare(
            `UPDATE vendors
             SET status = ?, screening_status = ?, verified_at = ?, expires_at = ?, updated_at = ?
             WHERE id = ?`
          )
          .run(
            validOutcome === 'verified' ? 'verified' : validOutcome,
            nextScreening,
            validOutcome === 'verified' ? now.toISOString() : null,
            validOutcome === 'verified' ? nextReviewDueAt : null,
            now.toISOString(),
            vendorId
          );

        store.appendAuditLog({
          actorId: admin.id,
          actorEmail: admin.email,
          actorRole: admin.role,
          action: 'VENDOR_VERIFIED',
          targetType: 'vendor',
          targetId: vendorId,
          outcome: 'success',
          changesSummary: { verificationId: verId, outcome: validOutcome, nextScreening, nextReviewDueAt },
        });
        store.db.exec('COMMIT');
      } catch (err) {
        store.db.exec('ROLLBACK');
        throw err;
      }

      const gate = store.evaluateVendorPublicationGate(vendorId);
      res.status(201).json({
        verificationId: verId,
        vendorId,
        outcome: validOutcome,
        expiresAt: nextReviewDueAt,
        publicationGate: gate,
      });
    }
  );

  router.post(
    '/admin/vendors/:id/publish',
    requireAdminAuth,
    requirePermission('publish_vendors'),
    async (req: AuthenticatedRequest, res) => {
      const vendorId = String(req.params.id ?? '').trim();
      const admin = req.adminUser!;
      const activeSupa = getActiveSupabaseProvider();

      if (activeSupa) {
        try {
          const result = await activeSupa.publishVendor(vendorId);
          if (result.status === 'gate_failed') {
            await activeSupa.appendAuditLog({
              actorId: null,
              actorEmail: admin.email,
              actorRole: admin.role,
              action: 'VENDOR_PUBLISH_BLOCKED',
              targetType: 'vendor',
              targetId: vendorId,
              outcome: 'denied',
              reason: result.gate.failedChecks.join(', '),
            });
            res.status(422).json({
              error: 'PUBLICATION_GATE_FAILED',
              message: 'Hồ sơ chưa đáp ứng đủ điều kiện Publication Gate tại backend.',
              failedChecks: result.gate.failedChecks,
              details: result.gate.details,
            });
            return;
          }
          await activeSupa.appendAuditLog({
            actorId: null,
            actorEmail: admin.email,
            actorRole: admin.role,
            action: 'VENDOR_PUBLISHED',
            targetType: 'vendor',
            targetId: vendorId,
            outcome: 'success',
          });
          res.json({ ok: true, vendorId, status: 'published', publishedAt: result.publishedAt });
          return;
        } catch (err) {
          if (handleSupabaseFailure(res, err)) return;
          throw err;
        }
      }

      const gate = store.evaluateVendorPublicationGate(vendorId);

      if (!gate.eligible) {
        store.appendAuditLog({
          actorId: admin.id,
          actorEmail: admin.email,
          actorRole: admin.role,
          action: 'VENDOR_PUBLISH_BLOCKED',
          targetType: 'vendor',
          targetId: vendorId,
          outcome: 'denied',
          reason: gate.failedChecks.join(', '),
        });
        res.status(422).json({
          error: 'PUBLICATION_GATE_FAILED',
          message: 'Hồ sơ chưa đáp ứng đủ điều kiện Publication Gate tại backend.',
          failedChecks: gate.failedChecks,
          details: gate.details,
        });
        return;
      }

      const now = new Date().toISOString();
      store.db
        .prepare(
          `UPDATE vendors SET status = 'published', published_at = ?, published_by = ?, updated_at = ? WHERE id = ?`
        )
        .run(now, admin.id, now, vendorId);

      store.appendAuditLog({
        actorId: admin.id,
        actorEmail: admin.email,
        actorRole: admin.role,
        action: 'VENDOR_PUBLISHED',
        targetType: 'vendor',
        targetId: vendorId,
        outcome: 'success',
      });

      res.json({ ok: true, vendorId, status: 'published', publishedAt: now });
    }
  );

  router.post(
    '/admin/vendors/:id/unpublish',
    requireAdminAuth,
    requirePermission('unpublish_vendors'),
    async (req: AuthenticatedRequest, res) => {
      const vendorId = String(req.params.id ?? '').trim();
      const reason =
        typeof req.body?.reason === 'string' && req.body.reason.trim()
          ? req.body.reason.trim()
          : 'Gỡ công bố bởi quản trị viên';
      const now = new Date().toISOString();
      const admin = req.adminUser!;
      const activeSupa = getActiveSupabaseProvider();

      if (activeSupa) {
        try {
          const result = await activeSupa.unpublishVendor(vendorId);
          if (result.status === 'vendor_not_found') {
            res.status(404).json({ error: 'VENDOR_NOT_FOUND' });
            return;
          }
          await activeSupa.appendAuditLog({
            actorId: null,
            actorEmail: admin.email,
            actorRole: admin.role,
            action: 'VENDOR_UNPUBLISHED',
            targetType: 'vendor',
            targetId: vendorId,
            outcome: 'success',
            reason,
          });
          res.json({ ok: true, vendorId, status: 'suspended', reason });
          return;
        } catch (err) {
          if (handleSupabaseFailure(res, err)) return;
          throw err;
        }
      }

      const existing = store.db.prepare('SELECT id FROM vendors WHERE id = ?').get(vendorId);
      if (!existing) {
        res.status(404).json({ error: 'VENDOR_NOT_FOUND' });
        return;
      }

      store.db
        .prepare(`UPDATE vendors SET status = 'suspended', updated_at = ? WHERE id = ?`)
        .run(now, vendorId);

      store.appendAuditLog({
        actorId: admin.id,
        actorEmail: admin.email,
        actorRole: admin.role,
        action: 'VENDOR_UNPUBLISHED',
        targetType: 'vendor',
        targetId: vendorId,
        outcome: 'success',
        reason,
      });

      res.json({ ok: true, vendorId, status: 'suspended', reason });
    }
  );

  // =========================================================================
  // 9. PROTECTED COMMUNITY REPORT MODERATION QUEUE
  // =========================================================================
  router.get(
    '/admin/reports',
    requireAdminAuth,
    requirePermission('moderate_reports'),
    async (_req, res) => {
      const activeSupa = getActiveSupabaseProvider();
      if (activeSupa) {
        try {
          const items = await activeSupa.listCommunityReports();
          res.json({ items });
          return;
        } catch (err) {
          if (handleSupabaseFailure(res, err)) return;
          throw err;
        }
      }
      const items = store.db
        .prepare('SELECT * FROM community_reports ORDER BY created_at DESC LIMIT 200')
        .all();
      res.json({ items });
    }
  );

  router.patch(
    '/admin/reports/:id/moderate',
    requireAdminAuth,
    requirePermission('moderate_reports'),
    async (req: AuthenticatedRequest, res) => {
      const id = String(req.params.id ?? '').trim();
      const { status, moderationReason } = req.body ?? {};
      if (typeof status !== 'string' || !VALID_REPORT_STATUSES.has(status)) {
        res.status(400).json({ error: 'INVALID_REPORT_STATUS' });
        return;
      }
      if (typeof moderationReason !== 'string' || moderationReason.trim().length < 4) {
        res.status(400).json({
          error: 'MODERATION_REASON_REQUIRED',
          message: 'Cần ghi nhận lý do xử lý tối thiểu 4 ký tự.',
        });
        return;
      }

      const admin = req.adminUser!;
      const activeSupa = getActiveSupabaseProvider();
      if (activeSupa) {
        try {
          const result = await activeSupa.moderateCommunityReport({
            id,
            status,
            moderationReason: moderationReason.trim(),
          });
          if (result.status === 'not_found') {
            res.status(404).json({ error: 'REPORT_NOT_FOUND' });
            return;
          }
          await activeSupa.appendAuditLog({
            actorId: null,
            actorEmail: admin.email,
            actorRole: admin.role,
            action: 'REPORT_MODERATED',
            targetType: 'community_report',
            targetId: id,
            outcome: 'success',
            reason: moderationReason.trim(),
            changesSummary: { fromStatus: result.fromStatus, toStatus: status },
          });
          res.json({ ok: true, id, status, moderatedAt: result.moderatedAt });
          return;
        } catch (err) {
          if (handleSupabaseFailure(res, err)) return;
          throw err;
        }
      }

      const existing = store.db
        .prepare('SELECT id, vendor_id, status FROM community_reports WHERE id = ?')
        .get(id) as { id: string; vendor_id: string | null; status: string } | undefined;
      if (!existing) {
        res.status(404).json({ error: 'REPORT_NOT_FOUND' });
        return;
      }

      const now = new Date().toISOString();
      store.db
        .prepare(
          `UPDATE community_reports
           SET status = ?, moderator_id = ?, moderation_reason = ?, moderated_at = ?
           WHERE id = ?`
        )
        .run(status, admin.id, moderationReason.trim(), now, id);

      store.appendAuditLog({
        actorId: admin.id,
        actorEmail: admin.email,
        actorRole: admin.role,
        action: 'REPORT_MODERATED',
        targetType: 'community_report',
        targetId: id,
        outcome: 'success',
        reason: moderationReason.trim(),
        changesSummary: { fromStatus: existing.status, toStatus: status },
      });

      res.json({ ok: true, id, status, moderatedAt: now });
    }
  );

  // =========================================================================
  // 10. PROTECTED AUDIT LOGS, USER/ROLE MANAGEMENT & BACKUP EXPORT
  // =========================================================================
  router.get(
    '/admin/audit-logs',
    requireAdminAuth,
    requirePermission('view_audit_logs'),
    async (_req, res) => {
      const activeSupa = getActiveSupabaseProvider();
      if (activeSupa) {
        try {
          const items = await activeSupa.listAuditLogs();
          res.json({ items });
          return;
        } catch (err) {
          if (handleSupabaseFailure(res, err)) return;
          throw err;
        }
      }
      const items = store.db
        .prepare('SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 200')
        .all();
      res.json({ items });
    }
  );

  router.get(
    '/admin/users',
    requireAdminAuth,
    requirePermission('manage_roles'),
    (_req, res) => {
      const items = store.db
        .prepare(
          'SELECT id, email, display_name, role, is_active, created_at FROM admin_profiles ORDER BY created_at ASC'
        )
        .all();
      res.json({ items });
    }
  );

  router.post(
    '/admin/users',
    requireAdminAuth,
    requirePermission('manage_roles'),
    (req: AuthenticatedRequest, res) => {
      const { email, displayName, password, role } = req.body ?? {};
      if (
        typeof email !== 'string' ||
        !email.includes('@') ||
        typeof displayName !== 'string' ||
        displayName.trim().length < 2 ||
        typeof password !== 'string' ||
        password.length < 8 ||
        typeof role !== 'string' ||
        !VALID_ROLES.has(role as AdminRole)
      ) {
        res.status(400).json({
          error: 'INVALID_USER_INPUT',
          message: 'Email, tên hiển thị, vai trò hợp lệ và mật khẩu >= 8 ký tự là bắt buộc.',
        });
        return;
      }

      const admin = req.adminUser!;
      // DEF-G5D-05: Only an existing Owner may create another Owner account
      if (role === 'owner' && admin.role !== 'owner') {
        store.appendAuditLog({
          actorId: admin.id,
          actorEmail: admin.email,
          actorRole: admin.role,
          action: 'ADMIN_USER_CREATED',
          targetType: 'admin_profile',
          targetId: 'denied_owner_creation',
          outcome: 'denied',
          reason: 'Non-owner attempted to create an owner account',
          changesSummary: { email, attemptedRole: role },
        });
        res.status(403).json({
          error: 'OWNER_ROLE_PROTECTED',
          message: 'Chỉ tài khoản Product Owner mới có quyền tạo thêm tài khoản Owner.',
        });
        return;
      }

      try {
        const created = store.createAdminUser({
          email,
          displayName,
          password,
          role: role as AdminRole,
        });
        store.appendAuditLog({
          actorId: admin.id,
          actorEmail: admin.email,
          actorRole: admin.role,
          action: 'ADMIN_USER_CREATED',
          targetType: 'admin_profile',
          targetId: created.id,
          outcome: 'success',
          changesSummary: { email: created.email, role: created.role },
        });
        res.status(201).json({ user: created });
      } catch {
        res.status(409).json({ error: 'EMAIL_EXISTS', message: 'Email quản trị này đã tồn tại.' });
      }
    }
  );

  router.patch(
    '/admin/users/:id/role',
    requireAdminAuth,
    requirePermission('manage_roles'),
    (req: AuthenticatedRequest, res) => {
      const targetId = String(req.params.id ?? '').trim();
      const admin = req.adminUser!;
      if (targetId === admin.id) {
        res.status(403).json({
          error: 'SELF_ROLE_CHANGE_FORBIDDEN',
          message: 'Không được tự thay đổi vai trò của chính mình.',
        });
        return;
      }

      const { role } = req.body ?? {};
      if (typeof role !== 'string' || !VALID_ROLES.has(role as AdminRole)) {
        res.status(400).json({ error: 'INVALID_ROLE' });
        return;
      }

      const existing = store.db
        .prepare('SELECT id, email, role FROM admin_profiles WHERE id = ?')
        .get(targetId) as { id: string; email: string; role: string } | undefined;
      if (!existing) {
        res.status(404).json({ error: 'USER_NOT_FOUND' });
        return;
      }

      // DEF-G5D-05: Only an Owner may promote someone to Owner or modify an existing Owner
      if (admin.role !== 'owner' && (role === 'owner' || existing.role === 'owner')) {
        store.appendAuditLog({
          actorId: admin.id,
          actorEmail: admin.email,
          actorRole: admin.role,
          action: 'ADMIN_ROLE_UPDATED',
          targetType: 'admin_profile',
          targetId,
          outcome: 'denied',
          reason: 'Non-owner attempted to escalate or alter an Owner role',
          changesSummary: { email: existing.email, fromRole: existing.role, toRole: role },
        });
        res.status(403).json({
          error: 'OWNER_ROLE_PROTECTED',
          message: 'Chỉ tài khoản Product Owner mới được cấp hoặc thay đổi vai trò Owner.',
        });
        return;
      }

      store.db
        .prepare('UPDATE admin_profiles SET role = ?, updated_at = ? WHERE id = ?')
        .run(role, new Date().toISOString(), targetId);

      store.appendAuditLog({
        actorId: admin.id,
        actorEmail: admin.email,
        actorRole: admin.role,
        action: 'ADMIN_ROLE_UPDATED',
        targetType: 'admin_profile',
        targetId,
        outcome: 'success',
        changesSummary: { email: existing.email, fromRole: existing.role, toRole: role },
      });

      res.json({ ok: true, id: targetId, role });
    }
  );

  router.get(
    '/admin/backup/export',
    requireAdminAuth,
    requirePermission('manage_roles'),
    async (req: AuthenticatedRequest, res) => {
      const admin = req.adminUser!;
      const activeSupa = getActiveSupabaseProvider();
      if (activeSupa) {
        try {
          const snapshot = await activeSupa.exportSanitizedBackupSnapshot();
          await activeSupa.appendAuditLog({
            actorId: null,
            actorEmail: admin.email,
            actorRole: admin.role,
            action: 'BACKUP_SNAPSHOT_EXPORTED',
            targetType: 'database',
            targetId: 'supabase_postgres',
            outcome: 'success',
          });
          res.json(snapshot);
          return;
        } catch (err) {
          if (handleSupabaseFailure(res, err)) return;
          throw err;
        }
      }

      const snapshot = store.exportSanitizedBackupSnapshot();
      store.appendAuditLog({
        actorId: admin.id,
        actorEmail: admin.email,
        actorRole: admin.role,
        action: 'BACKUP_SNAPSHOT_EXPORTED',
        targetType: 'database',
        targetId: 'local_sqlite_staging',
        outcome: 'success',
      });
      res.json(snapshot);
    }
  );

  router.post(
    '/admin/backup/snapshot',
    requireAdminAuth,
    requirePermission('manage_roles'),
    (req: AuthenticatedRequest, res) => {
      const admin = req.adminUser!;
      if (store.dbPath === ':memory:') {
        res.status(400).json({
          error: 'IN_MEMORY_DB_NO_FILE_SNAPSHOT',
          message: 'Cơ sở dữ liệu in-memory chỉ hỗ trợ xuất JSON backup.',
        });
        return;
      }
      const backupDir = path.resolve(path.dirname(store.dbPath), 'backups');
      const stamp = new Date().toISOString().replace(/[:.]/g, '-');
      const result = store.createConsistentBackup(backupDir, `goc_an_ngon_snapshot_${stamp}.sqlite`);
      store.appendAuditLog({
        actorId: admin.id,
        actorEmail: admin.email,
        actorRole: admin.role,
        action: 'SQLITE_CONSISTENT_BACKUP_CREATED',
        targetType: 'database',
        targetId: path.basename(result.backupPath),
        outcome: 'success',
        changesSummary: {
          sizeBytes: result.sizeBytes,
          integrityOk: result.integrityOk,
          candidateCount: result.candidateCount,
          sha256Prefix: result.sha256.slice(0, 16),
        },
      });
      res.status(201).json({
        ok: true,
        fileName: path.basename(result.backupPath),
        sizeBytes: result.sizeBytes,
        sha256Prefix: result.sha256.slice(0, 16),
        integrityOk: result.integrityOk,
        candidateCount: result.candidateCount,
        vendorCount: result.vendorCount,
        auditLogCount: result.auditLogCount,
        createdAt: result.createdAt,
      });
    }
  );

  // =========================================================================
  // 12. ADMIN LOCATION ENRICHMENT WORKSPACE (V4.0 / Decision D38)
  // =========================================================================
  const VALID_LOCATION_LEVELS = new Set<LocationMatchLevel>([
    'level_a_online_matched_venue',
    'level_b_address_matched',
    'level_c_landmark_or_area_matched',
    'level_d_unresolved_or_review_required',
  ]);
  const VALID_REVIEW_STATUSES = new Set<LocationReviewStatus>([
    'auto_matched',
    'confirmed',
    'needs_review',
    'revoked',
    'unresolved',
  ]);
  const VALID_NAV_TARGET_TYPES = new Set<LocationNavigationTargetType>([
    'coordinate_dir',
    'address_dir',
    'landmark_dir',
    'place_id_dir',
    'search_only',
    'unavailable',
  ]);

  router.get(
    '/admin/location-enrichments',
    requireAdminAuth,
    requirePermission('view_candidates'),
    (req, res) => {
      const level = typeof req.query.level === 'string' ? req.query.level : 'all';
      const reviewStatus =
        typeof req.query.reviewStatus === 'string' ? req.query.reviewStatus : 'all';
      const q = typeof req.query.q === 'string' ? req.query.q : '';
      const hasCoordsRaw = typeof req.query.hasCoords === 'string' ? req.query.hasCoords : 'all';
      const hasCoords: 'all' | 'yes' | 'no' =
        hasCoordsRaw === 'yes' || hasCoordsRaw === 'no' ? hasCoordsRaw : 'all';
      const duplicateOnly = req.query.duplicateOnly === 'true';

      const result = store.listAdminLocationEnrichments({
        level,
        reviewStatus,
        q,
        hasCoords,
        duplicateOnly,
      });

      res.json({
        total: result.items.length,
        summary: result.summary,
        items: result.items,
      });
    }
  );

  router.patch(
    '/admin/location-enrichments/:vendorId',
    requireAdminAuth,
    (req: AuthenticatedRequest, res) => {
      const admin = req.adminUser!;
      if (
        !roleHasPermission(admin.role, 'edit_candidates') &&
        !roleHasPermission(admin.role, 'manage_locations')
      ) {
        store.appendAuditLog({
          actorId: admin.id,
          actorEmail: admin.email,
          actorRole: admin.role,
          action: 'LOCATION_ENRICHMENT_UPDATED',
          targetType: 'candidate_location_enrichment',
          targetId: String(req.params.vendorId ?? ''),
          outcome: 'denied',
          reason: `Vai trò "${admin.role}" không được phép chỉnh sửa vị trí tham khảo.`,
        });
        res.status(403).json({
          error: 'FORBIDDEN',
          message: `Vai trò "${admin.role}" không có quyền chỉnh sửa đối chiếu vị trí.`,
        });
        return;
      }

      const vendorId = String(req.params.vendorId ?? '').trim();
      if (!vendorId || vendorId.length > 64) {
        res.status(400).json({ error: 'INVALID_VENDOR_ID' });
        return;
      }

      const body = (req.body ?? {}) as Record<string, unknown>;

      // Hard invariant: online enrichment workspace can NEVER assert field verification or verified_point
      if (body.fieldVerified === true || body.precisionLevel === 'verified_point') {
        res.status(400).json({
          error: 'FIELD_VERIFICATION_SEPARATION_VIOLATION',
          message:
            'Không được đánh dấu xác minh thực địa (field_verified / verified_point) từ công cụ đối chiếu trực tuyến.',
        });
        return;
      }

      if (
        body.locationMatchLevel !== undefined &&
        (typeof body.locationMatchLevel !== 'string' ||
          !VALID_LOCATION_LEVELS.has(body.locationMatchLevel as LocationMatchLevel))
      ) {
        res.status(400).json({
          error: 'INVALID_LOCATION_MATCH_LEVEL',
          message: 'Mức độ tin cậy vị trí (Level A–D) không hợp lệ.',
        });
        return;
      }

      if (
        body.reviewStatus !== undefined &&
        (typeof body.reviewStatus !== 'string' ||
          !VALID_REVIEW_STATUSES.has(body.reviewStatus as LocationReviewStatus))
      ) {
        res.status(400).json({
          error: 'INVALID_REVIEW_STATUS',
          message: 'Trạng thái rà soát vị trí không hợp lệ.',
        });
        return;
      }

      if (
        body.navigationTargetType !== undefined &&
        (typeof body.navigationTargetType !== 'string' ||
          !VALID_NAV_TARGET_TYPES.has(body.navigationTargetType as LocationNavigationTargetType))
      ) {
        res.status(400).json({
          error: 'INVALID_NAVIGATION_TARGET_TYPE',
          message: 'Loại đích chỉ đường không hợp lệ.',
        });
        return;
      }

      const latParsed =
        body.latitude === undefined
          ? undefined
          : body.latitude === null || body.latitude === ''
          ? null
          : Number(body.latitude);
      const lngParsed =
        body.longitude === undefined
          ? undefined
          : body.longitude === null || body.longitude === ''
          ? null
          : Number(body.longitude);

      const updated = store.updateLocationEnrichment(
        vendorId,
        {
          normalizedAddress:
            typeof body.normalizedAddress === 'string' ? body.normalizedAddress : undefined,
          latitude: latParsed,
          longitude: lngParsed,
          locationMatchLevel: body.locationMatchLevel as LocationMatchLevel | undefined,
          reviewStatus: body.reviewStatus as LocationReviewStatus | undefined,
          reviewNotes: typeof body.reviewNotes === 'string' ? body.reviewNotes : undefined,
          landmarkLabel:
            body.landmarkLabel === null
              ? null
              : typeof body.landmarkLabel === 'string'
              ? body.landmarkLabel
              : undefined,
          locationSourceUrl:
            body.locationSourceUrl === null
              ? null
              : typeof body.locationSourceUrl === 'string'
              ? body.locationSourceUrl
              : undefined,
          sourceLicense: typeof body.sourceLicense === 'string' ? body.sourceLicense : undefined,
          revokeCoordinates: body.revokeCoordinates === true,
          navigationTargetType: body.navigationTargetType as
            | LocationNavigationTargetType
            | undefined,
          navigationTarget:
            body.navigationTarget === null
              ? null
              : typeof body.navigationTarget === 'string'
              ? body.navigationTarget
              : undefined,
        },
        { id: admin.id, email: admin.email, role: admin.role }
      );

      if (!updated.ok) {
        res.status(updated.status).json({ error: updated.error, message: updated.message });
        return;
      }

      res.json({
        ok: true,
        item: updated.item,
        summary: store.getLocationCoverageSummary(),
      });
    }
  );

  router.post(
    '/admin/location-enrichments/run',
    requireAdminAuth,
    requirePermission('run_import'),
    (req: AuthenticatedRequest, res) => {
      const admin = req.adminUser!;
      const body = (req.body ?? {}) as Record<string, unknown>;
      const dryRun = body.dryRun === true;
      const preserveManualEdits = body.preserveManualEdits !== false;

      const batch = store.runLocationEnrichmentBatch({
        rootDir: process.cwd(),
        dryRun,
        preserveManualEdits,
        actorId: admin.id,
        actorEmail: admin.email,
        actorRole: admin.role,
      });

      res.json({ ok: true, ...batch });
    }
  );

  // Phase 6 — Product Analytics, Fair Discovery Lab, UX Research & Safe CSV Export
  router.use(createAnalyticsRouter(store));

  return router;
}
