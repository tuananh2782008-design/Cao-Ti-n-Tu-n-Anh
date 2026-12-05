import {
  getBinhThanhPlaces,
  type BinhThanhPlace,
  type CandidateDatabaseAccessOptions,
  type Level1CategoryId,
  type Level2SubcategoryId,
  type LocationTypeFilter,
  type TasteFilter,
} from './binh-thanh-catalog';

export type BinhThanhZoneId =
  | 'ftu_d5_d2'
  | 'xvnt_uvk'
  | 'dbp_nhc'
  | 'bdl_nx_bdt'
  | 'pvt_pvd'
  | 'lqd_hht'
  | 'vk_bd_bc'
  | 'bq_td';

export interface BinhThanhMapZone {
  id: BinhThanhZoneId;
  shortLabel: string;
  label: string;
  streetsHint: string;
  /** Approximate walking/ride proximity band relative to FTU Cơ sở II (15 Đường D5) */
  distanceBand: string;
  /** Center position inside the 640x440 Bình Thạnh schematic SVG canvas */
  cx: number;
  cy: number;
  rx: number;
  ry: number;
}

/**
 * 8 real geographical corridors in Quận Bình Thạnh centered around FTU Cơ sở II (15 Đường D5).
 * Coordinates lie on a 640x440 schematic SVG canvas (D14: no commercial map key / no live GPS).
 */
export const BINH_THANH_MAP_ZONES: readonly BinhThanhMapZone[] = [
  {
    id: 'ftu_d5_d2',
    shortLabel: 'D5 · D2 (Sát FTU II)',
    label: 'Quanh FTU II · Đường D5 & Nguyễn Gia Trí (D2)',
    streetsHint: 'Đường D5, Nguyễn Gia Trí (D2), Võ Oanh (D3), Nguyễn Văn Thương (D1)',
    distanceBand: '50m – 450m quanh FTU II',
    cx: 350,
    cy: 222,
    rx: 56,
    ry: 38,
  },
  {
    id: 'xvnt_uvk',
    shortLabel: 'XVNT · Ung Văn Khiêm',
    label: 'Xô Viết Nghệ Tĩnh & Ung Văn Khiêm',
    streetsHint: 'Xô Viết Nghệ Tĩnh, Ung Văn Khiêm, Quốc lộ 13',
    distanceBand: '300m – 950m từ FTU II',
    cx: 425,
    cy: 266,
    rx: 58,
    ry: 36,
  },
  {
    id: 'dbp_nhc',
    shortLabel: 'Điện Biên Phủ · Ngô Tất Tố',
    label: 'Điện Biên Phủ & Ngô Tất Tố',
    streetsHint: 'Điện Biên Phủ, Ngô Tất Tố, Nguyễn Hữu Cảnh',
    distanceBand: '650m – 1,5km về hướng Nam',
    cx: 372,
    cy: 348,
    rx: 66,
    ry: 30,
  },
  {
    id: 'bdl_nx_bdt',
    shortLabel: 'Đinh Bộ Lĩnh · Nguyễn Xí',
    label: 'Đinh Bộ Lĩnh · Nguyễn Xí · Bùi Đình Túy',
    streetsHint: 'Đinh Bộ Lĩnh, Nguyễn Xí, Bùi Đình Túy, Chu Văn An, Phan Chu Trinh',
    distanceBand: '600m – 1,8km hướng Tây Bắc',
    cx: 282,
    cy: 152,
    rx: 66,
    ry: 38,
  },
  {
    id: 'pvt_pvd',
    shortLabel: 'Phan Văn Trị · Phạm Văn Đồng',
    label: 'Phan Văn Trị · Phạm Văn Đồng · Bình Lợi',
    streetsHint: 'Phan Văn Trị, Phạm Văn Đồng, Bình Lợi, Đặng Thùy Trâm',
    distanceBand: '1,8km – 3,2km hướng Bắc',
    cx: 224,
    cy: 76,
    rx: 78,
    ry: 30,
  },
  {
    id: 'lqd_hht',
    shortLabel: 'Lê Quang Định · Nơ Trang Long',
    label: 'Lê Quang Định · Hoàng Hoa Thám · Nơ Trang Long',
    streetsHint: 'Lê Quang Định, Hoàng Hoa Thám, Nơ Trang Long, Nguyễn Văn Đậu, Trần Văn Kỷ',
    distanceBand: '1,4km – 2,6km hướng Tây',
    cx: 136,
    cy: 184,
    rx: 66,
    ry: 42,
  },
  {
    id: 'vk_bd_bc',
    shortLabel: 'Vạn Kiếp · Bạch Đằng · Bà Chiểu',
    label: 'Vạn Kiếp · Bạch Đằng · Khu Bà Chiểu',
    streetsHint: 'Vạn Kiếp, Bạch Đằng, Phan Đăng Lưu, Vũ Huy Tấn, Trường Sa, Đinh Tiên Hoàng',
    distanceBand: '1,2km – 2,5km hướng Tây Nam',
    cx: 174,
    cy: 318,
    rx: 76,
    ry: 38,
  },
  {
    id: 'bq_td',
    shortLabel: 'Bình Quới · Thanh Đa',
    label: 'Bán đảo Bình Quới & Thanh Đa',
    streetsHint: 'Bình Quới, Cư xá Thanh Đa',
    distanceBand: '1,5km – 3,5km hướng Đông',
    cx: 544,
    cy: 162,
    rx: 56,
    ry: 50,
  },
] as const;

const ZONE_MAP = new Map<BinhThanhZoneId, BinhThanhMapZone>(
  BINH_THANH_MAP_ZONES.map((z) => [z.id, z])
);

function normalizeForMatch(input: string): string {
  return input
    .toLowerCase()
    .replace(/đ/g, 'd')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

/** Deterministic string hash for stable pin placement and Fair Discovery rotation */
export function deterministicHash(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/** Maps any Bình Thạnh eatery address into one of the 8 real Bình Thạnh street corridors. */
export function getBinhThanhZoneId(place: Pick<BinhThanhPlace, 'address'>): BinhThanhZoneId {
  const addr = normalizeForMatch(place.address);

  // 1. Quanh FTU II: Đường D5, Nguyễn Gia Trí (D2), Võ Oanh (D3), Nguyễn Văn Thương (D1), Điện Biên Phủ gần Hàng Xanh
  if (
    /\bd5\b/.test(addr) ||
    addr.includes('duong d5') ||
    addr.includes('nguyen gia tri') ||
    /\bd2\b/.test(addr) ||
    addr.includes('vo oanh') ||
    /\bd3\b/.test(addr) ||
    addr.includes('nguyen van thuong') ||
    /\bd1\b/.test(addr) ||
    addr.includes('dinh tien hoang') === false && addr.includes('hang xanh')
  ) {
    return 'ftu_d5_d2';
  }

  // 2. Bán đảo Bình Quới & Thanh Đa
  if (addr.includes('binh quoi') || addr.includes('thanh da')) {
    return 'bq_td';
  }

  // 3. Xô Viết Nghệ Tĩnh & Ung Văn Khiêm & Quốc lộ 13
  if (
    addr.includes('xo viet nghe tinh') ||
    addr.includes('xvnt') ||
    addr.includes('ung van khiem') ||
    addr.includes('quoc lo 13') ||
    addr.includes('ql13') ||
    addr.includes('tam vu')
  ) {
    return 'xvnt_uvk';
  }

  // 4. Điện Biên Phủ & Ngô Tất Tố & Nguyễn Hữu Cảnh & Phạm Viết Chánh
  if (
    addr.includes('dien bien phu') ||
    addr.includes('ngo tat to') ||
    addr.includes('nguyen huu canh') ||
    addr.includes('pham viet chanh') ||
    addr.includes('nguyen van lac') ||
    addr.includes('vo duy ninh')
  ) {
    return 'dbp_nhc';
  }

  // 5. Phan Văn Trị, Phạm Văn Đồng, Bình Lợi, Đặng Thùy Trâm, Lê Lợi
  if (
    addr.includes('phan van tri') ||
    addr.includes('pham van dong') ||
    addr.includes('binh loi') ||
    addr.includes('dang thuy tram') ||
    addr.includes('nguyen xi') === false && addr.includes('nguyen thuong hien')
  ) {
    return 'pvt_pvd';
  }

  // 6. Đinh Bộ Lĩnh, Nguyễn Xí, Bùi Đình Túy, Chu Văn An, Phan Chu Trinh, Nơ Trang Long đông
  if (
    addr.includes('dinh bo linh') ||
    addr.includes('nguyen xi') ||
    addr.includes('bui dinh tuy') ||
    addr.includes('chu van an') ||
    addr.includes('phan chu trinh') ||
    addr.includes('nguyen thien thuat') ||
    addr.includes('nguyen van lac')
  ) {
    return 'bdl_nx_bdt';
  }

  // 7. Lê Quang Định, Hoàng Hoa Thám, Nơ Trang Long, Nguyễn Văn Đậu, Trần Văn Kỷ, Nguyễn Huy Lượng
  if (
    addr.includes('le quang dinh') ||
    addr.includes('hoang hoa tham') ||
    addr.includes('no trang long') ||
    addr.includes('nguyen van dau') ||
    addr.includes('tran van ky') ||
    addr.includes('nguyen huy luong') ||
    addr.includes('tran binh trong') ||
    addr.includes('le loi')
  ) {
    return 'lqd_hht';
  }

  // 8. Vạn Kiếp, Bạch Đằng, Phan Đăng Lưu, Vũ Huy Tấn, Trường Sa, Hoàng Sa, Đinh Tiên Hoàng, Bùi Hữu Nghĩa, Miếu Nổi
  if (
    addr.includes('van kiep') ||
    addr.includes('phan xich long') ||
    addr.includes('bach dang') ||
    addr.includes('phan dang luu') ||
    addr.includes('vu huy tan') ||
    addr.includes('truong sa') ||
    addr.includes('hoang sa') ||
    addr.includes('dinh tien hoang') ||
    addr.includes('bui huu nghia') ||
    addr.includes('mieu noi') ||
    addr.includes('ba chieu') ||
    addr.includes('le van duyet') ||
    addr.includes('vu tung') ||
    addr.includes('nguyen cong tru') ||
    addr.includes('di hong') ||
    addr.includes('huynh man dat')
  ) {
    return 'vk_bd_bc';
  }

  // Fallback for any other Bình Thạnh alley/street near central area
  return 'bdl_nx_bdt';
}

export function getBinhThanhZone(place: Pick<BinhThanhPlace, 'address'>): BinhThanhMapZone {
  const zoneId = getBinhThanhZoneId(place);
  return ZONE_MAP.get(zoneId) ?? BINH_THANH_MAP_ZONES[0];
}

export function getBinhThanhZoneById(zoneId: BinhThanhZoneId): BinhThanhMapZone {
  return ZONE_MAP.get(zoneId) ?? BINH_THANH_MAP_ZONES[0];
}

export interface BinhThanhMapPoint {
  place: BinhThanhPlace;
  zone: BinhThanhMapZone;
  x: number;
  y: number;
}

/**
 * Computes a deterministic, non-colliding schematic coordinate inside the eatery's real Bình Thạnh zone.
 * Uses a golden-angle spiral distribution within each zone ellipse so pins spread cleanly without clumping.
 */
export function buildBinhThanhMapPoints(places: readonly BinhThanhPlace[]): BinhThanhMapPoint[] {
  const grouped = new Map<BinhThanhZoneId, BinhThanhPlace[]>();
  for (const place of places) {
    const zId = getBinhThanhZoneId(place);
    const list = grouped.get(zId);
    if (list) {
      list.push(place);
    } else {
      grouped.set(zId, [place]);
    }
  }

  const points: BinhThanhMapPoint[] = [];
  const goldenAngle = 2.399963229728653;

  for (const [zoneId, zonePlaces] of grouped.entries()) {
    const zone = getBinhThanhZoneById(zoneId);
    // Stable sort inside zone by deterministic hash so coordinates remain steady across filter toggles
    const sorted = [...zonePlaces].sort(
      (a, b) => deterministicHash(a.id) - deterministicHash(b.id)
    );
    const count = sorted.length;

    sorted.forEach((place, idx) => {
      const h = deterministicHash(`${place.id}:${place.slug}`);
      const angleOffset = (h % 360) * (Math.PI / 180) * 0.15;
      const radiusRatio =
        count <= 1 ? 0.18 : 0.22 + 0.72 * Math.sqrt((idx + 0.5) / count);
      const angle = idx * goldenAngle + angleOffset;

      const rawX = zone.cx + Math.cos(angle) * zone.rx * radiusRatio;
      const rawY = zone.cy + Math.sin(angle) * zone.ry * radiusRatio;

      const x = Math.round(Math.min(614, Math.max(26, rawX)) * 10) / 10;
      const y = Math.round(Math.min(414, Math.max(26, rawY)) * 10) / 10;

      points.push({ place, zone, x, y });
    });
  }

  return points;
}

export function getBinhThanhPlaceBySlug(
  slug: string,
  options?: CandidateDatabaseAccessOptions
): BinhThanhPlace | null {
  const places = getBinhThanhPlaces(options);
  return places.find((p) => p.slug === slug) ?? null;
}

/* ============================================================================
 * Bình Thạnh 127-Place Food Session & Surprise Me Pure Engines
 * Enforces V3.0 invariants:
 * - Zero silent constraint relaxation (strict filtering)
 * - Max 5 unique eateries per Food Session with Fair Discovery rotation
 * - Max 3 unique non-repeating reveals (2 rerolls) per Surprise Me session
 * ============================================================================ */

export interface BinhThanhSessionCriteria {
  category: Level1CategoryId;
  subcategory?: Level2SubcategoryId;
  maxPriceVnd: number | null;
  zoneId: BinhThanhZoneId | 'all';
  locationType: LocationTypeFilter;
  wideParkingOnly: boolean;
  taste: TasteFilter;
  mustTryOnly: boolean;
  vegetarianOnly: boolean;
}

export const INITIAL_BT_SESSION_CRITERIA: BinhThanhSessionCriteria = {
  category: 'all',
  subcategory: 'all',
  maxPriceVnd: null,
  zoneId: 'all',
  locationType: 'all',
  wideParkingOnly: false,
  taste: 'all',
  mustTryOnly: false,
  vegetarianOnly: false,
};

export interface BinhThanhFairEntry {
  place: BinhThanhPlace;
  zone: BinhThanhMapZone;
  exposureRate: number;
  historyN: number;
  historyI: number;
  fairnessScore: number;
}

/** Deterministic simulated baseline exposure (I, N) for Fair Discovery transparency */
export function getSimulatedPlaceExposure(place: BinhThanhPlace): {
  historyN: number;
  historyI: number;
  exposureRate: number;
} {
  const h = deterministicHash(`exposure:${place.id}`);
  const historyN = 12 + (h % 28); // 12..39 past eligible sessions
  // Give hidden alley eateries & eateries without big mainstream presence slightly lower baseline exposure
  const alleyBoost = place.locationType === 'trong_hem' ? 0.65 : 1;
  const rawI = Math.floor(((h >>> 8) % (historyN + 1)) * alleyBoost);
  const historyI = Math.min(historyN, rawI);
  const exposureRate = (historyI + 2) / (historyN + 4);
  return { historyN, historyI, exposureRate };
}

/**
 * Strictly filters Bình Thạnh eateries without ever silently relaxing any constraint.
 */
export function filterBinhThanhSessionCandidates(
  places: readonly BinhThanhPlace[],
  criteria: BinhThanhSessionCriteria
): BinhThanhPlace[] {
  return places.filter((place) => {
    if (criteria.category !== 'all' && !place.categories.includes(criteria.category)) {
      return false;
    }
    if (
      criteria.subcategory &&
      criteria.subcategory !== 'all' &&
      !place.subcategories.includes(criteria.subcategory)
    ) {
      return false;
    }
    if (criteria.vegetarianOnly && !place.categories.includes('chay')) {
      return false;
    }
    if (criteria.maxPriceVnd !== null && place.minPriceVnd > criteria.maxPriceVnd) {
      return false;
    }
    if (criteria.zoneId !== 'all' && getBinhThanhZoneId(place) !== criteria.zoneId) {
      return false;
    }
    if (criteria.locationType !== 'all' && place.locationType !== criteria.locationType) {
      return false;
    }
    if (criteria.wideParkingOnly && place.parking !== 'Rộng') {
      return false;
    }
    if (criteria.taste !== 'all' && place.taste !== criteria.taste) {
      return false;
    }
    if (criteria.mustTryOnly && !place.mustTry) {
      return false;
    }
    return true;
  });
}

/**
 * Fair Discovery selector over the 127-place Bình Thạnh database:
 * - Strictly caps results at maxResults (default 5 unique eateries)
 * - Balances lower exposure rate E = (I+2)/(N+4) with deterministic per-session rotation
 */
export function selectFairBinhThanhResults(
  places: readonly BinhThanhPlace[],
  criteria: BinhThanhSessionCriteria,
  sessionSeed: string,
  maxResults = 5
): { eligibleCount: number; results: BinhThanhFairEntry[] } {
  const candidates = filterBinhThanhSessionCandidates(places, criteria);
  if (candidates.length === 0) {
    return { eligibleCount: 0, results: [] };
  }

  const scored: BinhThanhFairEntry[] = candidates.map((place) => {
    const { historyN, historyI, exposureRate } = getSimulatedPlaceExposure(place);
    const zone = getBinhThanhZone(place);
    const tieHash = (deterministicHash(`${sessionSeed}:${place.id}`) % 1000) / 1000;
    // Lower exposureRate -> higher fairness priority; session tie-breaker rotates fairly across sessions
    const mustTryBonus = place.mustTry ? 0.04 : 0;
    const campusBonus = place.isNearCampusCenter ? 0.03 : 0;
    const fairnessScore = (1 - exposureRate) * 0.65 + tieHash * 0.35 + mustTryBonus + campusBonus;
    return {
      place,
      zone,
      exposureRate,
      historyN,
      historyI,
      fairnessScore,
    };
  });

  scored.sort((a, b) => b.fairnessScore - a.fairnessScore);

  const unique: BinhThanhFairEntry[] = [];
  const seenIds = new Set<string>();
  for (const entry of scored) {
    if (seenIds.has(entry.place.id)) continue;
    seenIds.add(entry.place.id);
    unique.push(entry);
    if (unique.length >= maxResults) break;
  }

  return { eligibleCount: candidates.length, results: unique };
}

/**
 * Fair weighted Surprise Me picker over the 127-place Bình Thạnh database:
 * - Enforces max 3 unique reveals per session
 * - Never repeats any eatery ID in seenIds
 * - Weight = 0.2 + 0.8 * (1 - E) favoring under-exposed eateries
 */
export function pickBinhThanhSurprise(
  places: readonly BinhThanhPlace[],
  criteria: BinhThanhSessionCriteria,
  seenIds: readonly string[],
  randomValue = Math.random()
): BinhThanhFairEntry | null {
  if (seenIds.length >= 3) return null;

  const seenSet = new Set(seenIds);
  const pool = filterBinhThanhSessionCandidates(places, criteria).filter(
    (p) => !seenSet.has(p.id)
  );
  if (pool.length === 0) return null;

  const weighted = pool.map((place) => {
    const { historyN, historyI, exposureRate } = getSimulatedPlaceExposure(place);
    const weight = 0.2 + 0.8 * (1 - exposureRate);
    return {
      place,
      zone: getBinhThanhZone(place),
      exposureRate,
      historyN,
      historyI,
      fairnessScore: weight,
      weight,
    };
  });

  const totalWeight = weighted.reduce((sum, item) => sum + item.weight, 0);
  const clamped = Math.min(0.999999, Math.max(0, randomValue));
  let threshold = clamped * totalWeight;

  for (const item of weighted) {
    threshold -= item.weight;
    if (threshold <= 0) {
      return {
        place: item.place,
        zone: item.zone,
        exposureRate: item.exposureRate,
        historyN: item.historyN,
        historyI: item.historyI,
        fairnessScore: item.fairnessScore,
      };
    }
  }

  const last = weighted[weighted.length - 1];
  return {
    place: last.place,
    zone: last.zone,
    exposureRate: last.exposureRate,
    historyN: last.historyN,
    historyI: last.historyI,
    fairnessScore: last.fairnessScore,
  };
}

/* ============================================================================
 * Browser Session Persistence (sessionStorage) for Bình Thạnh Sessions
 * ============================================================================ */

const BT_FOOD_SESSION_KEY = 'goc_an_ngon_bt_food_session_v1';
const BT_SURPRISE_SESSION_KEY = 'goc_an_ngon_bt_surprise_session_v1';

export interface PersistedBtFoodSession {
  sessionId: string;
  criteria: BinhThanhSessionCriteria;
  createdAt: string;
}

export interface PersistedBtSurpriseSession {
  sessionId: string;
  criteria: BinhThanhSessionCriteria;
  revealIds: string[];
  createdAt: string;
}

export function createSessionSeed(prefix: string): string {
  const rand = Math.floor(Math.random() * 1_000_000)
    .toString(36)
    .padStart(4, '0');
  return `${prefix}-${Date.now().toString(36)}-${rand}`;
}

export function loadBtFoodSession(): PersistedBtFoodSession | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(BT_FOOD_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PersistedBtFoodSession>;
    if (!parsed || !parsed.criteria || !parsed.sessionId) return null;
    return {
      sessionId: parsed.sessionId,
      criteria: { ...INITIAL_BT_SESSION_CRITERIA, ...parsed.criteria },
      createdAt: parsed.createdAt ?? new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export function saveBtFoodSession(state: PersistedBtFoodSession): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(BT_FOOD_SESSION_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors in private browsing
  }
}

export function clearBtFoodSession(): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.removeItem(BT_FOOD_SESSION_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function loadBtSurpriseSession(): PersistedBtSurpriseSession | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(BT_SURPRISE_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PersistedBtSurpriseSession>;
    if (!parsed || !parsed.criteria || !Array.isArray(parsed.revealIds)) return null;
    return {
      sessionId: parsed.sessionId ?? createSessionSeed('bt-surp'),
      criteria: { ...INITIAL_BT_SESSION_CRITERIA, ...parsed.criteria },
      revealIds: parsed.revealIds.slice(0, 3),
      createdAt: parsed.createdAt ?? new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export function saveBtSurpriseSession(state: PersistedBtSurpriseSession | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (!state) {
      window.sessionStorage.removeItem(BT_SURPRISE_SESSION_KEY);
    } else {
      window.sessionStorage.setItem(BT_SURPRISE_SESSION_KEY, JSON.stringify(state));
    }
  } catch {
    // Ignore storage quota errors
  }
}
