import type { BinhThanhPlace } from './binh-thanh-catalog';
import { getClientRuntimeConfig } from './env-config';
import {
  SYNTHETIC_DEMO_PLACES,
  getSyntheticDemoPlaceBySlug,
} from './synthetic-demo-catalog';

/**
 * Phase 5C — Public Vendor Data Provider & Backend Sync Client
 *
 * Guarantees strict Candidate Database isolation:
 * - In Demo Mode (APP_DATA_MODE=demo, ENABLE_REAL_PILOT=false): serves strictly
 *   SYNTHETIC_DEMO_PLACES (clearly labeled simulated fixtures, 0 real Candidate DB records).
 * - In Production / Real Pilot Mode: fetches strictly from /api/public/vendors
 *   (Publication-Gate-eligible verified vendors only; NEVER falls back silently to demo data).
 */

export interface PublicCatalogFetchResult {
  source: 'synthetic_demo' | 'published_production';
  places: readonly BinhThanhPlace[];
  error: string | null;
}

export function getPublicCatalogPlacesSync(): readonly BinhThanhPlace[] {
  const runtime = getClientRuntimeConfig();
  if (runtime.dataMode === 'demo' && !runtime.enableRealPilot) {
    return SYNTHETIC_DEMO_PLACES;
  }
  return [];
}

export function getPublicCatalogPlaceBySlugSync(slug: string): BinhThanhPlace | null {
  const runtime = getClientRuntimeConfig();
  if (runtime.dataMode === 'demo' && !runtime.enableRealPilot) {
    return getSyntheticDemoPlaceBySlug(slug);
  }
  return null;
}

export async function fetchPublicCatalogFromBackend(): Promise<PublicCatalogFetchResult> {
  const runtime = getClientRuntimeConfig();
  try {
    const res = await fetch('/api/public/vendors', {
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const data = (await res.json()) as {
      source: 'synthetic_demo' | 'published_production';
      vendors: BinhThanhPlace[];
    };
    return {
      source: data.source,
      places: Array.isArray(data.vendors) ? data.vendors : [],
      error: null,
    };
  } catch (err) {
    if (runtime.dataMode === 'demo' && !runtime.enableRealPilot) {
      return {
        source: 'synthetic_demo',
        places: SYNTHETIC_DEMO_PLACES,
        error: null,
      };
    }
    // Production / Real Pilot MUST NOT silently fall back to demo data
    return {
      source: 'published_production',
      places: [],
      error: `Không thể kết nối máy chủ dữ liệu quán ăn (${err instanceof Error ? err.message : 'lỗi mạng'}). Vui lòng thử lại.`,
    };
  }
}

export async function submitCommunityReportToBackend(payload: {
  vendorSlug: string;
  vendorName: string;
  category: string;
  summary: string;
  suggestedLocationNote?: string;
}): Promise<{ ok: boolean; id?: string; message?: string }> {
  try {
    const res = await fetch('/api/public/reports', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = (await res.json().catch(() => ({}))) as {
      id?: string;
      message?: string;
    };
    if (!res.ok) {
      return { ok: false, message: data.message ?? 'Không gửi được báo cáo tới hàng đợi máy chủ.' };
    }
    return { ok: true, id: data.id, message: data.message };
  } catch {
    return { ok: false, message: 'Máy chủ báo cáo tạm thời không phản hồi.' };
  }
}

export async function recordExposureEventToBackend(payload: {
  sessionId: string;
  mode: 'food' | 'surprise';
  eventType:
    | 'eligible_opportunity'
    | 'selected'
    | 'presented'
    | 'impression'
    | 'profile_view'
    | 'direction_click';
  vendorId: string;
}): Promise<void> {
  try {
    await fetch('/api/public/exposure', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  } catch {
    // Non-blocking telemetry sync in Demo Mode
  }
}
