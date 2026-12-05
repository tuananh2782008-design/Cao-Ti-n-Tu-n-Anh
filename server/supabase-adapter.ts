import { createClient, type SupabaseClient } from '@supabase/supabase-js';

/**
 * Phase 5 Completion V3.5 — Real Supabase Connection Adapter & 4-State Health Check (Server-Side Only).
 *
 * Security boundaries:
 * - Reads credentials strictly from process.env (never hardcoded, never logged, never returned).
 * - Distinguishes Publishable/Anon key (RLS-enforced) vs Secret/Service-Role key (server-only).
 * - Never claims Supabase is connected when credentials are missing or unverified.
 * - Explicitly distinguishes 4 honest database health states (Section 10):
 *     State A: state_a_local_sqlite_staging (Supabase unconfigured; local SQLite staging active)
 *     State B: state_b_supabase_unreachable (Supabase configured, but unreachable / auth error)
 *     State C: state_c_supabase_migrations_incomplete (Supabase connected, but required tables/seed missing)
 *     State D: state_d_supabase_ready (Supabase connected + schema & taxonomy verified + live query working)
 */

export const PHASE5_SCHEMA_VERSION = 'phase5-v3.6';

export type RuntimeDataBackend = 'supabase_postgres' | 'local_sqlite_staging';

/**
 * Resolves the active runtime data backend strictly from process.env.
 * When SUPABASE_URL + SUPABASE_PUBLISHABLE_KEY + SUPABASE_SECRET_KEY are configured,
 * 'supabase_postgres' is ALWAYS primary — zero silent writes to SQLite.
 */
export function resolveRuntimeDataBackend(
  env: Record<string, string | undefined> = process.env
): RuntimeDataBackend {
  return getSupabaseConnectionStatus(env).driver;
}

export const EXPECTED_SUPABASE_TABLES = [
  'admin_profiles',
  'role_assignments',
  'food_categories',
  'data_import_batches',
  'candidate_vendors',
  'vendors',
  'vendor_categories',
  'vendor_locations',
  'menu_items',
  'vendor_schedules',
  'verification_records',
  'vendor_consents',
  'vendor_media',
  'local_stories',
  'community_reports',
  'exposure_events',
  'audit_logs',
] as const;

export type DatabaseHealthState =
  | 'state_a_local_sqlite_staging'
  | 'state_b_supabase_unreachable'
  | 'state_c_supabase_migrations_incomplete'
  | 'state_d_supabase_ready';

export interface SupabaseConnectionStatus {
  configured: boolean;
  hasUrl: boolean;
  hasPublishableKey: boolean;
  hasSecretKey: boolean;
  hasDatabaseUrl: boolean;
  keyMode: 'publishable_and_secret' | 'publishable_only' | 'not_configured';
  driver: 'supabase_postgres' | 'local_sqlite_staging';
  missingVars: string[];
}

export interface DatabaseHealthReport {
  healthState: DatabaseHealthState;
  appStatus: 'healthy' | 'degraded';
  databaseConnected: boolean;
  supabaseConnected: boolean;
  backendDriver: 'supabase_postgres' | 'local_sqlite_staging';
  schemaVersion: string;
  migrationStatus: 'local_sqlite_active' | 'not_configured' | 'incomplete' | 'verified';
  remoteConnectionReadiness:
    | 'REMOTE_SUPABASE_NOT_CONFIGURED'
    | 'REMOTE_SUPABASE_UNREACHABLE'
    | 'REMOTE_SUPABASE_MIGRATIONS_PENDING'
    | 'REMOTE_SUPABASE_READY';
  status: SupabaseConnectionStatus;
  detail: string;
  checkedAt: string;
}

export function getSupabaseConnectionStatus(
  env: Record<string, string | undefined> = process.env
): SupabaseConnectionStatus {
  const url = (env.SUPABASE_URL ?? env.NEXT_PUBLIC_SUPABASE_URL ?? '').trim();
  const publishable = (
    env.SUPABASE_PUBLISHABLE_KEY ??
    env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
    env.SUPABASE_ANON_KEY ??
    ''
  ).trim();
  const secret = (env.SUPABASE_SECRET_KEY ?? env.SUPABASE_SERVICE_ROLE_KEY ?? '').trim();
  const databaseUrl = (env.DATABASE_URL ?? '').trim();

  const missingVars: string[] = [];
  if (!url) missingVars.push('SUPABASE_URL');
  if (!publishable) missingVars.push('SUPABASE_PUBLISHABLE_KEY');
  if (!secret) missingVars.push('SUPABASE_SECRET_KEY');

  const configured = Boolean(url && publishable && secret);
  const keyMode = configured
    ? 'publishable_and_secret'
    : url && publishable
    ? 'publishable_only'
    : 'not_configured';

  return {
    configured,
    hasUrl: Boolean(url),
    hasPublishableKey: Boolean(publishable),
    hasSecretKey: Boolean(secret),
    hasDatabaseUrl: Boolean(databaseUrl),
    keyMode,
    driver: configured ? 'supabase_postgres' : 'local_sqlite_staging',
    missingVars,
  };
}

/**
 * Creates an RLS-enforced Supabase client using the public/publishable key.
 * Safe for public read projections and controlled RPC calls.
 */
export function createPublicSupabaseClient(
  env: Record<string, string | undefined> = process.env
): SupabaseClient | null {
  const url = (env.SUPABASE_URL ?? env.NEXT_PUBLIC_SUPABASE_URL ?? '').trim();
  const publishable = (
    env.SUPABASE_PUBLISHABLE_KEY ??
    env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
    env.SUPABASE_ANON_KEY ??
    ''
  ).trim();

  if (!url || !publishable) return null;
  return createClient(url, publishable, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}

/**
 * Creates a privileged server-side Supabase client using SUPABASE_SECRET_KEY.
 * MUST ONLY be called in server-side routes after explicit RBAC checks.
 */
export function createServerAdminSupabaseClient(
  env: Record<string, string | undefined> = process.env
): SupabaseClient | null {
  const url = (env.SUPABASE_URL ?? env.NEXT_PUBLIC_SUPABASE_URL ?? '').trim();
  const secret = (env.SUPABASE_SECRET_KEY ?? env.SUPABASE_SERVICE_ROLE_KEY ?? '').trim();

  if (!url || !secret) return null;
  return createClient(url, secret, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}

function isMissingRelationError(message: string, code?: string): boolean {
  const m = message.toLowerCase();
  return (
    code === '42P01' ||
    code === 'PGRST205' ||
    m.includes('does not exist') ||
    m.includes('could not find the table') ||
    m.includes('schema cache')
  );
}

/**
 * Evaluates honest 4-state Database Health Check (Section 10).
 * Never exposes credentials, tokens, or internal admin data.
 */
export async function checkDatabaseHealth(
  env: Record<string, string | undefined> = process.env,
  localSqliteOk = true
): Promise<DatabaseHealthReport> {
  const checkedAt = new Date().toISOString();
  const status = getSupabaseConnectionStatus(env);

  // State A: Remote Supabase is not configured; local SQLite staging backend is active.
  if (!status.configured) {
    return {
      healthState: 'state_a_local_sqlite_staging',
      appStatus: localSqliteOk ? 'healthy' : 'degraded',
      databaseConnected: localSqliteOk,
      supabaseConnected: false,
      backendDriver: 'local_sqlite_staging',
      schemaVersion: PHASE5_SCHEMA_VERSION,
      migrationStatus: localSqliteOk ? 'local_sqlite_active' : 'not_configured',
      remoteConnectionReadiness: 'REMOTE_SUPABASE_NOT_CONFIGURED',
      status,
      detail: `REMOTE SUPABASE NOT CONFIGURED (${status.missingVars.join(', ')}). Đang vận hành backend cục bộ (local SQLite staging) và giữ nguyên APP_DATA_MODE=demo.`,
      checkedAt,
    };
  }

  try {
    const publicClient = createPublicSupabaseClient(env);
    const adminClient = createServerAdminSupabaseClient(env);
    if (!publicClient || !adminClient) {
      return {
        healthState: 'state_b_supabase_unreachable',
        appStatus: 'degraded',
        databaseConnected: false,
        supabaseConnected: false,
        backendDriver: 'supabase_postgres',
        schemaVersion: PHASE5_SCHEMA_VERSION,
        migrationStatus: 'not_configured',
        remoteConnectionReadiness: 'REMOTE_SUPABASE_UNREACHABLE',
        status,
        detail: 'Không khởi tạo được Supabase client từ biến môi trường đã cấu hình.',
        checkedAt,
      };
    }

    // 1. Live query check on public taxonomy table (verifies reachability + 0005 seed)
    const { data: catData, error: catError } = await publicClient
      .from('food_categories')
      .select('id')
      .limit(25);

    if (catError) {
      if (isMissingRelationError(catError.message, catError.code)) {
        return {
          healthState: 'state_c_supabase_migrations_incomplete',
          appStatus: 'degraded',
          databaseConnected: true,
          supabaseConnected: true,
          backendDriver: 'supabase_postgres',
          schemaVersion: PHASE5_SCHEMA_VERSION,
          migrationStatus: 'incomplete',
          remoteConnectionReadiness: 'REMOTE_SUPABASE_MIGRATIONS_PENDING',
          status,
          detail:
            'Đã kết nối Supabase nhưng chưa áp dụng đầy đủ migrations 0001–0005 (thiếu bảng food_categories).',
          checkedAt,
        };
      }
      return {
        healthState: 'state_b_supabase_unreachable',
        appStatus: 'degraded',
        databaseConnected: false,
        supabaseConnected: false,
        backendDriver: 'supabase_postgres',
        schemaVersion: PHASE5_SCHEMA_VERSION,
        migrationStatus: 'not_configured',
        remoteConnectionReadiness: 'REMOTE_SUPABASE_UNREACHABLE',
        status,
        detail: `Kết nối Supabase thất bại: ${catError.message}`,
        checkedAt,
      };
    }

    // 2. Verify core schema tables & taxonomy seed completeness (6 L1 + 17 L2 = 23 categories)
    const { error: candErr } = await adminClient
      .from('candidate_vendors')
      .select('id', { head: true, count: 'exact' });
    const { error: vendorErr } = await adminClient
      .from('vendors')
      .select('id', { head: true, count: 'exact' });

    if (
      candErr ||
      vendorErr ||
      !Array.isArray(catData) ||
      catData.length < 23
    ) {
      return {
        healthState: 'state_c_supabase_migrations_incomplete',
        appStatus: 'degraded',
        databaseConnected: true,
        supabaseConnected: true,
        backendDriver: 'supabase_postgres',
        schemaVersion: PHASE5_SCHEMA_VERSION,
        migrationStatus: 'incomplete',
        remoteConnectionReadiness: 'REMOTE_SUPABASE_MIGRATIONS_PENDING',
        status,
        detail:
          'Đã kết nối Supabase nhưng schema hoặc dữ liệu taxonomy 0005 (23 danh mục) chưa hoàn tất.',
        checkedAt,
      };
    }

    // State D: Supabase connected + schema & seed verified + live query OK
    return {
      healthState: 'state_d_supabase_ready',
      appStatus: 'healthy',
      databaseConnected: true,
      supabaseConnected: true,
      backendDriver: 'supabase_postgres',
      schemaVersion: PHASE5_SCHEMA_VERSION,
      migrationStatus: 'verified',
      remoteConnectionReadiness: 'REMOTE_SUPABASE_READY',
      status,
      detail: 'Đã xác minh kết nối Supabase PostgreSQL, schema core và taxonomy seed thành công.',
      checkedAt,
    };
  } catch (err) {
    return {
      healthState: 'state_b_supabase_unreachable',
      appStatus: 'degraded',
      databaseConnected: false,
      supabaseConnected: false,
      backendDriver: 'supabase_postgres',
      schemaVersion: PHASE5_SCHEMA_VERSION,
      migrationStatus: 'not_configured',
      remoteConnectionReadiness: 'REMOTE_SUPABASE_UNREACHABLE',
      status,
      detail: `Lỗi mạng khi kiểm tra Supabase: ${err instanceof Error ? err.message : 'unknown'}`,
      checkedAt,
    };
  }
}

export async function verifySupabaseConnectivity(
  env: Record<string, string | undefined> = process.env
): Promise<{
  connected: boolean;
  status: SupabaseConnectionStatus;
  detail: string;
  health: DatabaseHealthReport;
}> {
  const health = await checkDatabaseHealth(env, true);
  return {
    connected: health.healthState === 'state_d_supabase_ready',
    status: health.status,
    detail: health.detail,
    health,
  };
}
