import type { DataMode } from '../types/domain';

declare const __APP_DATA_MODE__: string | undefined;
declare const __ENABLE_REAL_PILOT__: boolean | undefined;

export interface RuntimeEnvInput {
  APP_DATA_MODE?: string;
  ENABLE_REAL_PILOT?: string;
  NEXT_PUBLIC_SUPABASE_URL?: string;
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?: string;
  SUPABASE_SECRET_KEY?: string;
}

export interface RuntimeConfig {
  dataMode: DataMode;
  enableRealPilot: boolean;
  requiresSupabase: boolean;
  hasPersistentDatabase: boolean;
  nonPersistentFeatures: string[];
}

export const NON_PERSISTENT_PROTOTYPE_FEATURES: string[] = [
  'Thống kê toàn cục Fair Discovery (N / I trong 28 ngày) — đang dùng bộ lịch sử mẫu cố định trong data/demo/exposure_history.json, không ghi vào CSDL dùng chung.',
  'Ghi nhận lượt hiển thị thẻ (Impressions), mở hồ sơ và nhấp chỉ đường — chỉ lưu tạm trong phiên trình duyệt hiện tại để kiểm thử UI.',
  'Biểu mẫu Phản hồi người dùng (Feedback) và Báo cáo vấn đề (Reports) — hiển thị biên nhận kiểm thử cục bộ, chưa lưu vào hàng đợi kiểm duyệt máy chủ.',
  'Khu vực Quản trị (/admin): đăng nhập phân quyền, duyệt hồ sơ/đồng thuận, nhật ký kiểm toán (audit_log) và xuất CSV — chỉ kích hoạt khi kết nối database thật ở chế độ production/dev DB.',
];

/**
 * Validates environment configuration.
 * - In `demo` mode with `ENABLE_REAL_PILOT=false`, Supabase keys are NOT required.
 * - In `production` mode or when `ENABLE_REAL_PILOT=true`, fails closed unless
 *   real Supabase credentials are supplied. Never synthesizes fake keys or bypasses security.
 */
export function resolveRuntimeConfig(env: RuntimeEnvInput): RuntimeConfig {
  const rawMode = (env.APP_DATA_MODE ?? 'demo').trim().toLowerCase();
  if (rawMode !== 'demo' && rawMode !== 'production') {
    throw new Error(`Invalid APP_DATA_MODE "${rawMode}". Expected "demo" or "production".`);
  }

  const enableRealPilot = (env.ENABLE_REAL_PILOT ?? 'false').trim().toLowerCase() === 'true';
  const requiresSupabase = rawMode === 'production' || enableRealPilot;

  if (requiresSupabase) {
    const missing: string[] = [];
    if (!env.NEXT_PUBLIC_SUPABASE_URL?.trim()) missing.push('NEXT_PUBLIC_SUPABASE_URL');
    if (!env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim()) {
      missing.push('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY');
    }
    if (!env.SUPABASE_SECRET_KEY?.trim()) missing.push('SUPABASE_SECRET_KEY');

    if (missing.length > 0) {
      throw new Error(
        `Database configuration required for APP_DATA_MODE=${rawMode} / ENABLE_REAL_PILOT=${enableRealPilot}. Missing: ${missing.join(', ')}`
      );
    }
  }

  return {
    dataMode: rawMode,
    enableRealPilot,
    requiresSupabase,
    hasPersistentDatabase: requiresSupabase,
    nonPersistentFeatures: requiresSupabase ? [] : NON_PERSISTENT_PROTOTYPE_FEATURES,
  };
}

export function getClientRuntimeConfig(): RuntimeConfig {
  const modeFromBuild = typeof __APP_DATA_MODE__ !== 'undefined' ? __APP_DATA_MODE__ : 'demo';
  const pilotFromBuild =
    typeof __ENABLE_REAL_PILOT__ !== 'undefined' ? String(__ENABLE_REAL_PILOT__) : 'false';

  if (modeFromBuild === 'demo' && pilotFromBuild !== 'true') {
    return resolveRuntimeConfig({
      APP_DATA_MODE: 'demo',
      ENABLE_REAL_PILOT: 'false',
    });
  }

  // Client bundle never has SUPABASE_SECRET_KEY; real DB operations require server-side runtime
  return {
    dataMode: 'production',
    enableRealPilot: pilotFromBuild === 'true',
    requiresSupabase: true,
    hasPersistentDatabase: false,
    nonPersistentFeatures: NON_PERSISTENT_PROTOTYPE_FEATURES,
  };
}
