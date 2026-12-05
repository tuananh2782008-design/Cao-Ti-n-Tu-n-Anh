import type {
  BinhThanhFilterState,
  BinhThanhPlace,
  Level1CategoryId,
  LocationTypeFilter,
  ParkingFilter,
  PriceSegmentId,
  TasteFilter,
} from './binh-thanh-catalog';
import type { BinhThanhZoneId } from './binh-thanh-map';
import { getClientRuntimeConfig } from './env-config';

/**
 * Phase 4C–4D — Strict Location Data Policy, Street Vendor Mapping Model,
 * Synthetic Demo Map Fixtures, Time-Based Discovery & Smart Local Search.
 *
 * Enforces Gate 4.1 Decisions (D25–D28) and D14:
 * - Never fabricates real coordinates for the 127 Candidate DB records.
 * - Rejects null, NaN, out-of-range, and placeholder (0,0) / near-(0,0) coordinates.
 * - Clearly isolates 5 data layers:
 *   1. basemap_real_geo (OpenFreeMap vector geography)
 *   2. demo_simulation_fixture (labeled synthetic test points around Bình Thạnh)
 *   3. candidate_unverified (127 Binh Thanh Candidate DB records — coords: null)
 *   4. verified_field_data (0 in Demo Mode)
 *   5. published_production (blocked while APP_DATA_MODE=demo & ENABLE_REAL_PILOT=false)
 * - Disables live external Google/Apple Maps turn-by-turn navigation in Demo Mode (D14).
 * - Never logs map marker views/clicks into Phase 3 Fair Discovery Impression tracking.
 */

export type MapDataLayerKind =
  | 'basemap_real_geo'
  | 'demo_simulation_fixture'
  | 'candidate_unverified'
  | 'verified_field_data'
  | 'published_production';

export type TimeDiscoverySlot = 'all' | 'morning' | 'lunch' | 'afternoon' | 'evening';

export type MapPrecisionCategory =
  | 'verified_point'
  | 'demo_simulated_point'
  | 'demo_expected_area'
  | 'estimated_address'
  | 'alley_address'
  | 'expected_area_text_only'
  | 'missing_coordinates'
  | 'placeholder_rejected';

export type StreetVendorLocationType =
  | 'fixed_address'
  | 'scheduled_mobile_cart'
  | 'multi_location_vendor'
  | 'expected_area_demo';

export interface GeoPoint {
  lat: number;
  lng: number;
}

export interface GeoBounds {
  north: number;
  south: number;
  east: number;
  west: number;
}

export interface ReferenceLandmark {
  id: string;
  name: string;
  shortLabel: string;
  address: string;
  coords: GeoPoint;
  layer: 'basemap_real_geo';
}

/**
 * Public campus landmark for Đại học Ngoại thương Cơ sở II (15 Đường D5, Bình Thạnh).
 * Explicitly a public geographic reference point — NOT a vendor.
 */
export const FTU_CSII_LANDMARK: ReferenceLandmark = {
  id: 'landmark-ftu-cs2',
  name: 'ĐH Ngoại thương Cơ sở II (Mốc tham chiếu)',
  shortLabel: 'FTU CSII · 15 D5',
  address: '15 Đường D5, Phường 25, Quận Bình Thạnh, TP.HCM',
  coords: { lat: 10.80586, lng: 106.71265 },
  layer: 'basemap_real_geo',
};

export const BINH_THANH_DEFAULT_VIEW = {
  center: { lat: 10.80586, lng: 106.71265 } as GeoPoint,
  zoom: 14.3,
  minZoom: 12.2,
  maxZoom: 18.2,
} as const;

export const TIME_DISCOVERY_SLOTS: ReadonlyArray<{
  id: TimeDiscoverySlot;
  label: string;
  windowLabel: string;
  startMinute: number;
  endMinute: number;
}> = [
  { id: 'all', label: 'Tất cả khung giờ', windowLabel: 'Mọi khung giờ dự kiến', startMinute: 0, endMinute: 1440 },
  { id: 'morning', label: 'Buổi sáng', windowLabel: '06:00 – 10:30', startMinute: 360, endMinute: 630 },
  { id: 'lunch', label: 'Buổi trưa', windowLabel: '10:30 – 14:00', startMinute: 630, endMinute: 840 },
  { id: 'afternoon', label: 'Buổi chiều', windowLabel: '14:00 – 17:30', startMinute: 840, endMinute: 1050 },
  { id: 'evening', label: 'Buổi tối', windowLabel: '17:30 – 22:30', startMinute: 1050, endMinute: 1350 },
];

export interface DemoSellingPointSchedule {
  pointId: string;
  label: string;
  addressLabel: string;
  landmarkHint: string;
  coords: GeoPoint | null;
  /** Optional closed ring [[lng, lat], ...] ONLY when geographic zone data exists for a demo expected area */
  areaPolygonRing?: ReadonlyArray<readonly [number, number]>;
  slots: readonly Exclude<TimeDiscoverySlot, 'all'>[];
  expectedHoursLabel: string;
  zoneId: BinhThanhZoneId;
}

export interface DemoMapVendorFixture {
  id: string;
  slug: string;
  name: string;
  /** Strictly synthetic fixture — never a real vendor identity or published record */
  isSimulatedDemo: true;
  dataLayer: 'demo_simulation_fixture';
  publishedEligible: false;
  primaryCategory: Exclude<Level1CategoryId, 'all'>;
  categoryLabel: string;
  dishes: string;
  mustTry: string | null;
  priceText: string;
  priceUnitLabel: string;
  minPriceVnd: number;
  maxPriceVnd: number;
  taste: Exclude<TasteFilter, 'all'>;
  parking: Exclude<ParkingFilter, 'all'>;
  locationType: Exclude<LocationTypeFilter, 'all'>;
  streetVendorType: StreetVendorLocationType;
  precisionLevel: MapPrecisionCategory;
  precisionLabel: string;
  streetName: string;
  oldStreetAliases: readonly string[];
  photoKey: BinhThanhPlace['photoKey'];
  /** Multi-location support: 1 or more scheduled selling points for the same vendor */
  sellingPoints: readonly DemoSellingPointSchedule[];
  /** Explicit activity & freshness disclosures (never claims live open status) */
  activityStatusLabel: string;
  freshnessLabel: string;
}

/**
 * Checks whether coordinates are placeholder values at or near (0, 0),
 * e.g. legacy demo fixtures placed at (0.001, 0.001) to prevent real navigation.
 */
export function isPlaceholderCoordinate(coord: GeoPoint | null | undefined): boolean {
  if (!coord) return false;
  if (!Number.isFinite(coord.lat) || !Number.isFinite(coord.lng)) return false;
  return Math.abs(coord.lat) < 0.05 && Math.abs(coord.lng) < 0.05;
}

/**
 * Validates that a coordinate is a real geographic coordinate (finite, in-range, and NOT placeholder near 0,0).
 */
export function isValidRealGeoCoordinate(coord: GeoPoint | null | undefined): coord is GeoPoint {
  if (!coord) return false;
  if (!Number.isFinite(coord.lat) || !Number.isFinite(coord.lng)) return false;
  if (coord.lat < -90 || coord.lat > 90 || coord.lng < -180 || coord.lng > 180) return false;
  if (isPlaceholderCoordinate(coord)) return false;
  return true;
}

/**
 * Straight-line Haversine distance in meters.
 * Fails closed (returns null) if either point is missing or placeholder near (0,0).
 */
export function computeStraightLineDistanceMeters(
  from: GeoPoint | null | undefined,
  to: GeoPoint | null | undefined
): number | null {
  if (!isValidRealGeoCoordinate(from) || !isValidRealGeoCoordinate(to)) {
    return null;
  }

  const R = 6_371_000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(to.lat - from.lat);
  const dLng = toRad(to.lng - from.lng);
  const lat1 = toRad(from.lat);
  const lat2 = toRad(to.lat);

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c);
}

export function formatHonestDistanceLabel(
  meters: number | null,
  referenceLabel = 'FTU CSII'
): string {
  if (meters === null) {
    return 'Chưa có tọa độ hợp lệ để ước tính khoảng cách';
  }
  const distStr = meters >= 1000 ? `${(meters / 1000).toFixed(1)} km` : `${meters} m`;
  return `~${distStr} đường thẳng từ ${referenceLabel} (không phải lộ trình di chuyển)`;
}

export interface ExternalNavigationDecision {
  allowed: boolean;
  reason: string;
  /** User-facing friendly CTA label (avoids exposing internal rule codes like "D14" to students). */
  buttonLabel: string;
  /** Live URL is ONLY populated when allowed === true (production + verified_point + published). */
  liveUrl: string | null;
}

/**
 * Pure helper to format an external maps deep link (Google Maps / Apple Maps)
 * ONLY for verified coordinates. Never includes user's personal GPS coordinates.
 */
export function buildVerifiedExternalMapsUrlForTest(
  coord: GeoPoint,
  provider: 'google' | 'apple' = 'google'
): string | null {
  if (!isValidRealGeoCoordinate(coord)) return null;
  const latStr = encodeURIComponent(coord.lat.toFixed(6));
  const lngStr = encodeURIComponent(coord.lng.toFixed(6));
  if (provider === 'apple') {
    return `https://maps.apple.com/?daddr=${latStr},${lngStr}&dirflg=w`;
  }
  return `https://www.google.com/maps/dir/?api=1&destination=${latStr},${lngStr}`;
}

/**
 * Enforces D14 & Phase 5F Section 44–45 Navigation Policy (7 mandatory conditions).
 * In Demo Mode (or for any simulated, unverified, expired, suspended, missing, or placeholder point),
 * ALWAYS returns allowed=false with clear student-friendly copy.
 */
export function evaluateExternalNavigationPolicy(params: {
  precisionLevel: MapPrecisionCategory;
  coords: GeoPoint | null | undefined;
  isSimulatedDemo: boolean;
  publishedEligible: boolean;
  appDataMode?: 'demo' | 'production';
  enableRealPilot?: boolean;
  pilotKillSwitch?: boolean;
  /** Defaults to true when not supplied by legacy callers; Phase 5F backend checks explicitly. */
  verificationEvidenceValid?: boolean;
  isSuspendedOrExpired?: boolean;
  /** For multi-location street vendors: ensures navigation targets an active selling point schedule */
  scheduleActiveForLocation?: boolean;
}): ExternalNavigationDecision {
  const env = getClientRuntimeConfig();
  const mode = params.appDataMode ?? env.dataMode;
  const realPilot = params.enableRealPilot ?? env.enableRealPilot;

  if (params.pilotKillSwitch) {
    return {
      allowed: false,
      buttonLabel: 'Chỉ đường tạm dừng (Kill Switch)',
      reason: 'Chế độ Pilot đang tạm dừng khẩn cấp (PILOT_KILL_SWITCH=true); chỉ đường ngoài tạm khóa.',
      liveUrl: null,
    };
  }

  if (mode !== 'production' || !realPilot) {
    return {
      allowed: false,
      buttonLabel: 'Chỉ đường chưa mở (Demo)',
      reason: 'Chức năng chỉ đường Google Maps chưa khả dụng trong bản demo.',
      liveUrl: null,
    };
  }

  if (params.isSuspendedOrExpired) {
    return {
      allowed: false,
      buttonLabel: 'Điểm bán cần cập nhật',
      reason: 'Điểm bán đang tạm ngừng hoặc cần cập nhật thông tin xác minh mới.',
      liveUrl: null,
    };
  }

  if (params.isSimulatedDemo || !params.publishedEligible) {
    return {
      allowed: false,
      buttonLabel: 'Vị trí đang được xác minh',
      reason: 'Hồ sơ mô phỏng hoặc chưa hoàn tất quy trình công bố nên chưa mở chỉ đường.',
      liveUrl: null,
    };
  }

  if (params.verificationEvidenceValid === false) {
    return {
      allowed: false,
      buttonLabel: 'Vị trí đang được xác minh',
      reason: 'Bằng chứng xác minh thực địa của điểm bán chưa đầy đủ hoặc đã hết hạn.',
      liveUrl: null,
    };
  }

  if (params.scheduleActiveForLocation === false) {
    return {
      allowed: false,
      buttonLabel: 'Điểm bán chưa mở trong khung giờ này',
      reason: 'Điểm bán thuộc khung giờ khác — hãy chọn đúng điểm bán đang hoạt động trước khi chỉ đường.',
      liveUrl: null,
    };
  }

  if (params.precisionLevel !== 'verified_point') {
    return {
      allowed: false,
      buttonLabel: 'Chưa có tọa độ chính xác',
      reason: 'Chưa có tọa độ chính xác để chỉ đường (điểm bán dạng khu vực hoặc đang ước lượng).',
      liveUrl: null,
    };
  }

  if (!isValidRealGeoCoordinate(params.coords)) {
    return {
      allowed: false,
      buttonLabel: 'Chưa có tọa độ chính xác',
      reason: 'Chưa có tọa độ hợp lệ để mở chỉ đường Google Maps.',
      liveUrl: null,
    };
  }

  return {
    allowed: true,
    buttonLabel: 'Chỉ đường Google Maps',
    reason: 'Điểm bán đã xác minh tọa độ thực địa và đủ điều kiện công bố.',
    liveUrl: buildVerifiedExternalMapsUrlForTest(params.coords, 'google'),
  };
}

/**
 * Vietnamese diacritic-folding + bidirectional Bình Thạnh old/new street alias expansion.
 * Strictly local — zero calls to public Nominatim or external geocoders.
 */
export function normalizeVietnameseSearchText(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9\s/]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * 1. Strictly renamed old ↔ new Bình Thạnh streets (official street renamings ONLY).
 * Note: Đường D5 was NOT renamed (only D1, D2, D3 in Khu dân cư Văn Thánh Bắc were renamed).
 */
export const BINH_THANH_OLD_NEW_STREET_ALIASES: ReadonlyArray<{
  oldName: string;
  newName: string;
  tokens: readonly string[];
}> = [
  { oldName: 'Đường D1', newName: 'Nguyễn Văn Thương', tokens: ['d1', 'duong d1', 'nguyen van thuong'] },
  { oldName: 'Đường D2', newName: 'Nguyễn Gia Trí', tokens: ['d2', 'duong d2', 'nguyen gia tri'] },
  { oldName: 'Đường D3', newName: 'Võ Oanh', tokens: ['d3', 'duong d3', 'vo oanh'] },
];

/**
 * 2. Common Bình Thạnh street abbreviations (NOT renamed streets).
 */
export const BINH_THANH_STREET_ABBREVIATIONS: ReadonlyArray<{
  abbr: string;
  fullName: string;
  tokens: readonly string[];
}> = [
  { abbr: 'XVNT', fullName: 'Xô Viết Nghệ Tĩnh', tokens: ['xvnt', 'xo viet nghe tinh'] },
  { abbr: 'UVK', fullName: 'Ung Văn Khiêm', tokens: ['uvk', 'ung van khiem'] },
  { abbr: 'ĐBP', fullName: 'Điện Biên Phủ', tokens: ['dbp', 'dien bien phu'] },
  { abbr: 'BĐT', fullName: 'Bùi Đình Túy', tokens: ['bdt', 'bui dinh tuy'] },
  { abbr: 'NTL', fullName: 'Nơ Trang Long', tokens: ['ntl', 'no trang long'] },
  { abbr: 'LQĐ', fullName: 'Lê Quang Định', tokens: ['lqd', 'le quang dinh'] },
  { abbr: 'PVT', fullName: 'Phan Văn Trị', tokens: ['pvt', 'phan van tri'] },
  { abbr: 'PVĐ', fullName: 'Phạm Văn Đồng', tokens: ['pvd', 'pham van dong'] },
  { abbr: 'ĐBL', fullName: 'Đinh Bộ Lĩnh', tokens: ['dbl', 'dinh bo linh'] },
  { abbr: 'QL13', fullName: 'Quốc lộ 13', tokens: ['ql13', 'quoc lo 13'] },
];

/**
 * 3. Public geographic reference landmarks (NOT renamed streets and NOT vendor records).
 * Maps student landmark queries to nearby street/corridor tokens for Smart Local Search.
 */
export const BINH_THANH_REFERENCE_LANDMARKS: ReadonlyArray<{
  landmark: string;
  referenceStreet: string;
  queryTriggers: readonly string[];
  expansionTokens: readonly string[];
}> = [
  {
    landmark: 'ĐH Ngoại thương Cơ sở II (FTU CSII)',
    referenceStreet: '15 Đường D5',
    queryTriggers: ['ftu', 'ftu ii', 'ftu cs2', 'ftu csii', 'ngoai thuong', 'dai hoc ngoai thuong'],
    expansionTokens: ['d5', 'duong d5', 'ftu', 'ngoai thuong'],
  },
  {
    landmark: 'Ngã tư Hàng Xanh',
    referenceStreet: 'Giao lộ Xô Viết Nghệ Tĩnh – Điện Biên Phủ',
    queryTriggers: ['hang xanh', 'nga tu hang xanh'],
    expansionTokens: ['hang xanh', 'xo viet nghe tinh', 'dien bien phu'],
  },
  {
    landmark: 'Chợ Bà Chiểu',
    referenceStreet: 'Khu vực Bạch Đằng – Lê Quang Định – Phan Đăng Lưu',
    queryTriggers: ['ba chieu', 'cho ba chieu'],
    expansionTokens: ['ba chieu', 'bach dang', 'le quang dinh', 'phan dang luu'],
  },
  {
    landmark: 'ĐH Hutech (Cơ sở Điện Biên Phủ)',
    referenceStreet: 'Điện Biên Phủ',
    queryTriggers: ['hutech', 'dh hutech'],
    expansionTokens: ['hutech', 'dien bien phu'],
  },
  {
    landmark: 'ĐH Giao thông Vận tải TP.HCM',
    referenceStreet: 'Đường Võ Oanh (D3 cũ)',
    queryTriggers: ['gtvt', 'dh gtvt', 'giao thong van tai'],
    expansionTokens: ['gtvt', 'vo oanh', 'd3', 'duong d3'],
  },
];

function tokenMatchesQuery(normalizedQuery: string, token: string): boolean {
  return (
    normalizedQuery === token ||
    normalizedQuery.includes(` ${token} `) ||
    normalizedQuery.startsWith(`${token} `) ||
    normalizedQuery.endsWith(` ${token}`) ||
    (token.length >= 4 && normalizedQuery.includes(token))
  );
}

export function expandSmartLocalQueryTerms(rawQuery: string): string[] {
  const normalized = normalizeVietnameseSearchText(rawQuery);
  if (!normalized) return [];

  const expanded = new Set<string>([normalized]);

  // 1. Bidirectional expansion for genuinely renamed old/new streets (D1, D2, D3)
  for (const entry of BINH_THANH_OLD_NEW_STREET_ALIASES) {
    if (entry.tokens.some((token) => tokenMatchesQuery(normalized, token))) {
      for (const token of entry.tokens) {
        expanded.add(token);
      }
    }
  }

  // 2. Bidirectional expansion for street abbreviations (XVNT, UVK, ĐBP, ...)
  for (const entry of BINH_THANH_STREET_ABBREVIATIONS) {
    if (entry.tokens.some((token) => tokenMatchesQuery(normalized, token))) {
      for (const token of entry.tokens) {
        expanded.add(token);
      }
    }
  }

  // 3. One-way expansion from public reference landmarks to associated corridors
  // (searching "FTU" expands to D5; searching "D5" does NOT falsely claim D5 was renamed)
  for (const entry of BINH_THANH_REFERENCE_LANDMARKS) {
    if (entry.queryTriggers.some((trigger) => tokenMatchesQuery(normalized, trigger))) {
      for (const token of entry.expansionTokens) {
        expanded.add(token);
      }
    }
  }

  return Array.from(expanded);
}

export function matchesSmartLocalSearch(
  rawQuery: string,
  searchableFields: readonly (string | null | undefined)[]
): boolean {
  const normalizedQuery = normalizeVietnameseSearchText(rawQuery);
  if (!normalizedQuery) return true;

  const haystack = normalizeVietnameseSearchText(
    searchableFields.filter((f): f is string => Boolean(f)).join(' ')
  );
  if (!haystack) return false;

  // Direct phrase match
  if (haystack.includes(normalizedQuery)) return true;

  // Alias group expansion (e.g. searching "D2" matches "Nguyễn Gia Trí" and vice versa)
  const expandedTerms = expandSmartLocalQueryTerms(normalizedQuery);
  for (const term of expandedTerms) {
    if (term.length >= 2 && haystack.includes(term)) {
      return true;
    }
  }

  // Token-level match (all tokens present)
  const tokens = normalizedQuery.split(' ').filter((t) => t.length >= 2);
  if (tokens.length > 1) {
    return tokens.every((tok) => {
      const tokExpanded = expandSmartLocalQueryTerms(tok);
      return tokExpanded.some((alias) => haystack.includes(alias));
    });
  }

  return false;
}

/**
 * Selects the best active selling point of a (potentially multi-location) street vendor
 * for the requested time discovery slot.
 */
export function getActiveSellingPointForSlot(
  vendor: DemoMapVendorFixture,
  slot: TimeDiscoverySlot
): DemoSellingPointSchedule | null {
  if (vendor.sellingPoints.length === 0) return null;
  if (slot === 'all') return vendor.sellingPoints[0];
  return vendor.sellingPoints.find((pt) => pt.slots.includes(slot)) ?? null;
}

export function matchesDemoFixtureTimeSlot(
  vendor: DemoMapVendorFixture,
  slot: TimeDiscoverySlot
): boolean {
  if (slot === 'all') return true;
  return vendor.sellingPoints.some((pt) => pt.slots.includes(slot));
}

/**
 * 16 Synthetic Bình Thạnh Demo Map Fixtures (strictly labeled simulated; zero real vendor identities).
 * Specifically constructed to exercise EVERY Gate 4.1 test requirement:
 * - Fixed points across Bình Thạnh streets (D5, D2/Nguyễn Gia Trí, D3/Võ Oanh, XVNT, Ung Văn Khiêm, Điện Biên Phủ, Phan Văn Trị)
 * - Scheduled mobile carts (morning / afternoon / evening)
 * - Multi-location street vendors (2 different selling points depending on time slot!)
 * - Expected-area geometric corridor polygons (never solid fixed pins!)
 * - Missing coordinates fixture (coords: null)
 * - Placeholder near-(0,0) fixture (rejected from map/distance/fit-bounds!)
 */
export const DEMO_MAP_FIXTURES: readonly DemoMapVendorFixture[] = [
  {
    id: 'sim-bt-01',
    slug: 'demo-v01',
    name: 'Quán Cơm Sinh Viên D5 (Mô phỏng)',
    isSimulatedDemo: true,
    dataLayer: 'demo_simulation_fixture',
    publishedEligible: false,
    primaryCategory: 'com',
    categoryLabel: 'Cơm',
    dishes: 'Cơm sườn nướng, cơm gà xé, canh chua cá hú',
    mustTry: 'Cơm sườn bì chả',
    priceText: '28.000 – 45.000đ',
    priceUnitLabel: '/ phần',
    minPriceVnd: 28_000,
    maxPriceVnd: 45_000,
    taste: 'Hài hòa',
    parking: 'Rộng',
    locationType: 'mat_tien',
    streetVendorType: 'fixed_address',
    precisionLevel: 'demo_simulated_point',
    precisionLabel: 'Điểm mô phỏng kiểm thử (không phải địa chỉ thật)',
    streetName: 'Đường D5',
    oldStreetAliases: ['D5', 'FTU II'],
    photoKey: 'com',
    sellingPoints: [
      {
        pointId: 'sim-pt-01a',
        label: 'Điểm cố định mô phỏng · Trục Đường D5',
        addressLabel: 'Khu vực mô phỏng trên Đường D5 (cách cổng FTU CSII ~180m)',
        landmarkHint: 'Gần cổng chính ĐH Ngoại thương CSII',
        coords: { lat: 10.80655, lng: 106.71385 },
        slots: ['morning', 'lunch', 'evening'],
        expectedHoursLabel: '07:00 – 14:00 & 17:00 – 21:00 (lịch dự kiến mẫu)',
        zoneId: 'ftu_d5_d2',
      },
    ],
    activityStatusLabel: 'Chưa xác nhận tình trạng mở bán hôm nay (Demo)',
    freshnessLabel: 'Dữ liệu mô phỏng kiểm thử bản đồ Phase 4C',
  },
  {
    id: 'sim-bt-02',
    slug: 'demo-v02',
    name: 'Xe Xôi & Bánh Mì 2 Điểm (Mô phỏng)',
    isSimulatedDemo: true,
    dataLayer: 'demo_simulation_fixture',
    publishedEligible: false,
    primaryCategory: 'an_vat',
    categoryLabel: 'Ăn vặt',
    dishes: 'Xôi mặn lá chuối, bánh mì ốp la, sữa đậu nành',
    mustTry: 'Xôi mặn chà bông pate',
    priceText: '15.000 – 25.000đ',
    priceUnitLabel: '/ phần',
    minPriceVnd: 15_000,
    maxPriceVnd: 25_000,
    taste: 'Thiên mặn',
    parking: 'Không có',
    locationType: 'mat_tien',
    streetVendorType: 'multi_location_vendor',
    precisionLevel: 'demo_simulated_point',
    precisionLabel: 'Hàng rong nhiều điểm bán theo khung giờ (Mô phỏng)',
    streetName: 'Đường D5 & Nguyễn Gia Trí',
    oldStreetAliases: ['D5', 'D2', 'Nguyễn Gia Trí'],
    photoKey: 'an_vat',
    sellingPoints: [
      {
        pointId: 'sim-pt-02-morning',
        label: 'Điểm buổi sáng · Đầu hẻm Đường D5',
        addressLabel: 'Điểm bán sáng mô phỏng · Gần ngã ba D5 – Đường D2 cũ',
        landmarkHint: 'Đầu hẻm cạnh tiệm photocopy Đường D5 (chỉ bán sáng)',
        coords: { lat: 10.80525, lng: 106.71455 },
        slots: ['morning'],
        expectedHoursLabel: '06:00 – 10:00 · Điểm buổi sáng (lịch dự kiến mẫu)',
        zoneId: 'ftu_d5_d2',
      },
      {
        pointId: 'sim-pt-02-evening',
        label: 'Điểm buổi tối · Ngã tư Nguyễn Gia Trí – Ung Văn Khiêm',
        addressLabel: 'Điểm bán tối mô phỏng · Góc Nguyễn Gia Trí (D2 cũ) giao Ung Văn Khiêm',
        landmarkHint: 'Góc ngã tư Nguyễn Gia Trí (D2 cũ) – Ung Văn Khiêm',
        coords: { lat: 10.80375, lng: 106.71695 },
        slots: ['evening'],
        expectedHoursLabel: '17:30 – 21:30 · Điểm buổi tối (lịch dự kiến mẫu)',
        zoneId: 'xvnt_uvk',
      },
    ],
    activityStatusLabel: 'Lịch mẫu 2 điểm bán — không phải định vị GPS trực tiếp',
    freshnessLabel: 'Dữ liệu mô phỏng kiểm thử đa địa điểm (Phase 4D)',
  },
  {
    id: 'sim-bt-03',
    slug: 'demo-v03',
    name: 'Bếp Chay Thanh Đạm Nguyễn Gia Trí (Mô phỏng)',
    isSimulatedDemo: true,
    dataLayer: 'demo_simulation_fixture',
    publishedEligible: false,
    primaryCategory: 'chay',
    categoryLabel: 'Chay',
    dishes: 'Cơm chay tự chọn, bún Huế chay, hủ tiếu nấm',
    mustTry: 'Bún Huế chay nấm rơm',
    priceText: '25.000 – 40.000đ',
    priceUnitLabel: '/ phần',
    minPriceVnd: 25_000,
    maxPriceVnd: 40_000,
    taste: 'Hài hòa',
    parking: 'Hẹp',
    locationType: 'trong_hem',
    streetVendorType: 'fixed_address',
    precisionLevel: 'demo_simulated_point',
    precisionLabel: 'Điểm trong hẻm mô phỏng (kèm mốc đầu hẻm)',
    streetName: 'Nguyễn Gia Trí',
    oldStreetAliases: ['D2', 'Đường D2'],
    photoKey: 'chay',
    sellingPoints: [
      {
        pointId: 'sim-pt-03a',
        label: 'Hẻm mô phỏng Nguyễn Gia Trí (D2 cũ)',
        addressLabel: 'Hẻm mô phỏng đường Nguyễn Gia Trí (tên cũ: Đường D2)',
        landmarkHint: 'Rẽ vào hẻm đối diện trạm xe buýt Nguyễn Gia Trí (D2 cũ)',
        coords: { lat: 10.80395, lng: 106.71535 },
        slots: ['morning', 'lunch', 'evening'],
        expectedHoursLabel: '07:30 – 20:30 (lịch dự kiến mẫu)',
        zoneId: 'ftu_d5_d2',
      },
    ],
    activityStatusLabel: 'Chưa xác nhận tình trạng mở bán hôm nay (Demo)',
    freshnessLabel: 'Dữ liệu mô phỏng kiểm thử bản đồ Phase 4C',
  },
  {
    id: 'sim-bt-04',
    slug: 'demo-v04',
    name: 'Phở & Bún Bò Hẻm Võ Oanh (Mô phỏng)',
    isSimulatedDemo: true,
    dataLayer: 'demo_simulation_fixture',
    publishedEligible: false,
    primaryCategory: 'bun_pho',
    categoryLabel: 'Bún / Phở / Mì',
    dishes: 'Bún bò tái nạm, phở bò viên, mì quảng gà',
    mustTry: 'Bún bò giò nạm nước trong',
    priceText: '35.000 – 55.000đ',
    priceUnitLabel: '/ tô',
    minPriceVnd: 35_000,
    maxPriceVnd: 55_000,
    taste: 'Thiên mặn',
    parking: 'Rộng',
    locationType: 'mat_tien',
    streetVendorType: 'fixed_address',
    precisionLevel: 'demo_simulated_point',
    precisionLabel: 'Điểm mô phỏng kiểm thử (không phải địa chỉ thật)',
    streetName: 'Võ Oanh',
    oldStreetAliases: ['D3', 'Đường D3'],
    photoKey: 'bun_pho',
    sellingPoints: [
      {
        pointId: 'sim-pt-04a',
        label: 'Trục đường Võ Oanh (D3 cũ)',
        addressLabel: 'Điểm mô phỏng trên đường Võ Oanh (tên cũ: Đường D3)',
        landmarkHint: 'Gần cổng ĐH Giao thông Vận tải TP.HCM đường Võ Oanh',
        coords: { lat: 10.80495, lng: 106.71665 },
        slots: ['morning', 'lunch'],
        expectedHoursLabel: '06:30 – 13:30 (lịch dự kiến mẫu)',
        zoneId: 'ftu_d5_d2',
      },
    ],
    activityStatusLabel: 'Chưa xác nhận tình trạng mở bán hôm nay (Demo)',
    freshnessLabel: 'Dữ liệu mô phỏng kiểm thử bản đồ Phase 4C',
  },
  {
    id: 'sim-bt-05',
    slug: 'demo-v05',
    name: 'Xe Trà Tắc & Bánh Tráng Trộn (Mô phỏng)',
    isSimulatedDemo: true,
    dataLayer: 'demo_simulation_fixture',
    publishedEligible: false,
    primaryCategory: 'nuoc_uong',
    categoryLabel: 'Nước uống',
    dishes: 'Trà tắc mật ong, trà đào cam sả, bánh tráng bơ',
    mustTry: 'Trà tắc xí muội ly lớn',
    priceText: '12.000 – 25.000đ',
    priceUnitLabel: '/ ly',
    minPriceVnd: 12_000,
    maxPriceVnd: 25_000,
    taste: 'Thiên ngọt',
    parking: 'Hẹp',
    locationType: 'mat_tien',
    streetVendorType: 'scheduled_mobile_cart',
    precisionLevel: 'demo_simulated_point',
    precisionLabel: 'Xe đẩy theo khung giờ (Mô phỏng)',
    streetName: 'Đường D5',
    oldStreetAliases: ['D5', 'FTU'],
    photoKey: 'nuoc_uong',
    sellingPoints: [
      {
        pointId: 'sim-pt-05a',
        label: 'Xe đẩy chiều · Góc công viên mini D5',
        addressLabel: 'Vỉa hè mô phỏng cuối Đường D5 gần ngã ba Ung Văn Khiêm',
        landmarkHint: 'Gần ghế đá góc giao Đường D5 – Ung Văn Khiêm',
        coords: { lat: 10.80715, lng: 106.71545 },
        slots: ['afternoon', 'evening'],
        expectedHoursLabel: '14:30 – 21:30 (lịch dự kiến mẫu)',
        zoneId: 'ftu_d5_d2',
      },
    ],
    activityStatusLabel: 'Lịch bán dự kiến chiều tối (chưa xác nhận hôm nay)',
    freshnessLabel: 'Dữ liệu mô phỏng kiểm thử xe đẩy theo lịch (Phase 4D)',
  },
  {
    id: 'sim-bt-06',
    slug: 'demo-v06',
    name: 'Cụm Xe Đẩy Ăn Vặt Tuyến D5 – Ung Văn Khiêm (Vùng dự kiến mô phỏng)',
    isSimulatedDemo: true,
    dataLayer: 'demo_simulation_fixture',
    publishedEligible: false,
    primaryCategory: 'an_vat',
    categoryLabel: 'Ăn vặt',
    dishes: 'Bánh tráng nướng, cá viên chiên, bắp xào bơ',
    mustTry: 'Bánh tráng nướng trứng cút',
    priceText: '15.000 – 35.000đ',
    priceUnitLabel: '/ phần',
    minPriceVnd: 15_000,
    maxPriceVnd: 35_000,
    taste: 'Thiên mặn',
    parking: 'Không có',
    locationType: 'mat_tien',
    streetVendorType: 'expected_area_demo',
    precisionLevel: 'demo_expected_area',
    precisionLabel: 'Khu vực bán dự kiến mô phỏng (vẽ vùng — không ghim pin cố định)',
    streetName: 'Đường D5 – Ung Văn Khiêm',
    oldStreetAliases: ['D5', 'UVK', 'Ung Văn Khiêm'],
    photoKey: 'an_vat',
    sellingPoints: [
      {
        pointId: 'sim-pt-06-area',
        label: 'Vùng dự kiến dọc đoạn D5 giao Ung Văn Khiêm',
        addressLabel: 'Phạm vi mô phỏng dọc đoạn Đường D5 – Ung Văn Khiêm (không có số nhà cố định)',
        landmarkHint: 'Đoạn vỉa hè giữa giao lộ D5 và ngã tư Ung Văn Khiêm – Nguyễn Gia Trí',
        coords: { lat: 10.8069, lng: 106.7166 },
        areaPolygonRing: [
          [106.7152, 10.8078],
          [106.7181, 10.8075],
          [106.7180, 10.8058],
          [106.7151, 10.8061],
          [106.7152, 10.8078],
        ],
        slots: ['afternoon', 'evening'],
        expectedHoursLabel: '15:30 – 22:00 · Khu vực bán dự kiến (lịch mẫu)',
        zoneId: 'xvnt_uvk',
      },
    ],
    activityStatusLabel: 'Khu vực bán dự kiến — vị trí xe có thể dịch chuyển nhẹ theo ngày',
    freshnessLabel: 'Dữ liệu vùng địa lý mô phỏng kiểm thử Phase 4D',
  },
  {
    id: 'sim-bt-07',
    slug: 'demo-v07',
    name: 'Lẩu Gà Lá É Nhóm Sinh Viên XVNT (Mô phỏng)',
    isSimulatedDemo: true,
    dataLayer: 'demo_simulation_fixture',
    publishedEligible: false,
    primaryCategory: 'lau_nuong',
    categoryLabel: 'Lẩu & Nướng',
    dishes: 'Lẩu gà lá é nồi nhỏ, gà nướng muối ớt, bún tươi',
    mustTry: 'Lẩu gà lá é nồi 2–3 người',
    priceText: '130.000 – 220.000đ',
    priceUnitLabel: '/ nồi · nhóm',
    minPriceVnd: 130_000,
    maxPriceVnd: 220_000,
    taste: 'Hài hòa',
    parking: 'Rộng',
    locationType: 'mat_tien',
    streetVendorType: 'fixed_address',
    precisionLevel: 'demo_simulated_point',
    precisionLabel: 'Điểm mô phỏng kiểm thử (không phải địa chỉ thật)',
    streetName: 'Xô Viết Nghệ Tĩnh',
    oldStreetAliases: ['XVNT', 'Hàng Xanh'],
    photoKey: 'lau_nuong',
    sellingPoints: [
      {
        pointId: 'sim-pt-07a',
        label: 'Trục Xô Viết Nghệ Tĩnh gần Ngã tư Hàng Xanh',
        addressLabel: 'Điểm mô phỏng trên tuyến Xô Viết Nghệ Tĩnh đoạn gần Ngã tư Hàng Xanh',
        landmarkHint: 'Cách vòng xoay Hàng Xanh ~300m hướng cầu Thị Nghè',
        coords: { lat: 10.8012, lng: 106.7114 },
        slots: ['lunch', 'evening'],
        expectedHoursLabel: '11:00 – 22:00 (lịch dự kiến mẫu)',
        zoneId: 'xvnt_uvk',
      },
    ],
    activityStatusLabel: 'Chưa xác nhận tình trạng mở bán hôm nay (Demo)',
    freshnessLabel: 'Dữ liệu mô phỏng kiểm thử bản đồ Phase 4C',
  },
  {
    id: 'sim-bt-08',
    slug: 'demo-v08',
    name: 'Xe Đậu Hũ Nóng & Chè 2 Điểm (Mô phỏng)',
    isSimulatedDemo: true,
    dataLayer: 'demo_simulation_fixture',
    publishedEligible: false,
    primaryCategory: 'nuoc_uong',
    categoryLabel: 'Nước uống',
    dishes: 'Đậu hũ nóng nước gừng, chè đậu xanh đánh, sâm bổ lượng',
    mustTry: 'Đậu hũ nóng cốt dừa gừng',
    priceText: '15.000 – 28.000đ',
    priceUnitLabel: '/ chén',
    minPriceVnd: 15_000,
    maxPriceVnd: 28_000,
    taste: 'Thiên ngọt',
    parking: 'Không có',
    locationType: 'trong_hem',
    streetVendorType: 'multi_location_vendor',
    precisionLevel: 'demo_simulated_point',
    precisionLabel: 'Hàng rong nhiều điểm bán theo khung giờ (Mô phỏng)',
    streetName: 'Điện Biên Phủ & Nguyễn Văn Thương',
    oldStreetAliases: ['ĐBP', 'D1', 'Nguyễn Văn Thương'],
    photoKey: 'nuoc_uong',
    sellingPoints: [
      {
        pointId: 'sim-pt-08-lunch',
        label: 'Điểm trưa–chiều · Đường Nguyễn Văn Thương (D1 cũ)',
        addressLabel: 'Đầu hẻm mô phỏng Nguyễn Văn Thương (tên cũ: Đường D1)',
        landmarkHint: 'Gần cụm quán cà phê đường Nguyễn Văn Thương (D1 cũ)',
        coords: { lat: 10.8022, lng: 106.7176 },
        slots: ['lunch', 'afternoon'],
        expectedHoursLabel: '11:30 – 16:30 · Điểm trưa chiều (lịch dự kiến mẫu)',
        zoneId: 'dbp_nhc',
      },
      {
        pointId: 'sim-pt-08-evening',
        label: 'Điểm buổi tối · Gần cầu vượt Hàng Xanh Điện Biên Phủ',
        addressLabel: 'Đầu hẻm mô phỏng Điện Biên Phủ gần Hàng Xanh',
        landmarkHint: 'Gần chân cầu vượt Hàng Xanh hướng về Văn Thánh',
        coords: { lat: 10.8005, lng: 106.7145 },
        slots: ['evening'],
        expectedHoursLabel: '18:00 – 22:00 · Điểm buổi tối (lịch dự kiến mẫu)',
        zoneId: 'dbp_nhc',
      },
    ],
    activityStatusLabel: 'Lịch mẫu 2 điểm bán — không phải định vị GPS trực tiếp',
    freshnessLabel: 'Dữ liệu mô phỏng kiểm thử đa địa điểm (Phase 4D)',
  },
  {
    id: 'sim-bt-09',
    slug: 'demo-v01',
    name: 'Hủ Tiếu Gõ Hẻm Bùi Đình Túy (Mô phỏng)',
    isSimulatedDemo: true,
    dataLayer: 'demo_simulation_fixture',
    publishedEligible: false,
    primaryCategory: 'bun_pho',
    categoryLabel: 'Bún / Phở / Mì',
    dishes: 'Hủ tiếu xương, mì khô xá xíu, hoành thánh lá',
    mustTry: 'Hủ tiếu khô sốt tương tỏi',
    priceText: '25.000 – 38.000đ',
    priceUnitLabel: '/ tô',
    minPriceVnd: 25_000,
    maxPriceVnd: 38_000,
    taste: 'Thiên ngọt',
    parking: 'Hẹp',
    locationType: 'trong_hem',
    streetVendorType: 'scheduled_mobile_cart',
    precisionLevel: 'demo_simulated_point',
    precisionLabel: 'Xe đẩy bán tối trong hẻm (Mô phỏng)',
    streetName: 'Bùi Đình Túy',
    oldStreetAliases: ['BĐT', 'Đinh Bộ Lĩnh'],
    photoKey: 'bun_pho',
    sellingPoints: [
      {
        pointId: 'sim-pt-09a',
        label: 'Hẻm mô phỏng Bùi Đình Túy',
        addressLabel: 'Hẻm mô phỏng đường Bùi Đình Túy gần cầu Bùi Đình Túy',
        landmarkHint: 'Đầu hẻm cách cầu Bùi Đình Túy ~120m',
        coords: { lat: 10.8086, lng: 106.7069 },
        slots: ['evening'],
        expectedHoursLabel: '17:30 – 22:30 (lịch dự kiến mẫu)',
        zoneId: 'bdl_nx_bdt',
      },
    ],
    activityStatusLabel: 'Chưa xác nhận tình trạng mở bán hôm nay (Demo)',
    freshnessLabel: 'Dữ liệu mô phỏng kiểm thử bản đồ Phase 4C',
  },
  {
    id: 'sim-bt-10',
    slug: 'demo-v02',
    name: 'Cơm Tấm Sáng Nguyễn Xí (Mô phỏng)',
    isSimulatedDemo: true,
    dataLayer: 'demo_simulation_fixture',
    publishedEligible: false,
    primaryCategory: 'com',
    categoryLabel: 'Cơm',
    dishes: 'Cơm tấm sườn nướng than, ốp la, bì chả',
    mustTry: 'Cơm sườn non nướng mật ong',
    priceText: '32.000 – 50.000đ',
    priceUnitLabel: '/ đĩa',
    minPriceVnd: 32_000,
    maxPriceVnd: 50_000,
    taste: 'Thiên ngọt',
    parking: 'Rộng',
    locationType: 'mat_tien',
    streetVendorType: 'fixed_address',
    precisionLevel: 'demo_simulated_point',
    precisionLabel: 'Điểm mô phỏng kiểm thử (không phải địa chỉ thật)',
    streetName: 'Nguyễn Xí',
    oldStreetAliases: ['Đinh Bộ Lĩnh', 'Bến xe Miền Đông cũ'],
    photoKey: 'com',
    sellingPoints: [
      {
        pointId: 'sim-pt-10a',
        label: 'Mặt tiền mô phỏng Nguyễn Xí',
        addressLabel: 'Điểm mô phỏng trên đường Nguyễn Xí gần rạp chiếu phim',
        landmarkHint: 'Gần giao lộ Nguyễn Xí – Đinh Bộ Lĩnh',
        coords: { lat: 10.8141, lng: 106.7082 },
        slots: ['morning', 'lunch'],
        expectedHoursLabel: '06:30 – 13:30 (lịch dự kiến mẫu)',
        zoneId: 'bdl_nx_bdt',
      },
    ],
    activityStatusLabel: 'Chưa xác nhận tình trạng mở bán hôm nay (Demo)',
    freshnessLabel: 'Dữ liệu mô phỏng kiểm thử bản đồ Phase 4C',
  },
  {
    id: 'sim-bt-11',
    slug: 'demo-v03',
    name: 'Bánh Cuốn Nóng Phan Văn Trị (Mô phỏng)',
    isSimulatedDemo: true,
    dataLayer: 'demo_simulation_fixture',
    publishedEligible: false,
    primaryCategory: 'bun_pho',
    categoryLabel: 'Bún / Phở / Mì',
    dishes: 'Bánh cuốn trứng, bánh ướt chả lụa, nem chua',
    mustTry: 'Bánh cuốn trứng nóng hành phi',
    priceText: '25.000 – 40.000đ',
    priceUnitLabel: '/ đĩa',
    minPriceVnd: 25_000,
    maxPriceVnd: 40_000,
    taste: 'Hài hòa',
    parking: 'Hẹp',
    locationType: 'mat_tien',
    streetVendorType: 'fixed_address',
    precisionLevel: 'demo_simulated_point',
    precisionLabel: 'Điểm mô phỏng kiểm thử (không phải địa chỉ thật)',
    streetName: 'Phan Văn Trị',
    oldStreetAliases: ['PVT', 'Phạm Văn Đồng'],
    photoKey: 'bun_pho',
    sellingPoints: [
      {
        pointId: 'sim-pt-11a',
        label: 'Điểm mô phỏng Phan Văn Trị',
        addressLabel: 'Điểm mô phỏng đường Phan Văn Trị gần giao lộ Phạm Văn Đồng',
        landmarkHint: 'Cách giao lộ Phan Văn Trị – Phạm Văn Đồng ~200m',
        coords: { lat: 10.8172, lng: 106.6974 },
        slots: ['morning', 'afternoon'],
        expectedHoursLabel: '06:30 – 10:30 & 15:00 – 19:00 (lịch dự kiến mẫu)',
        zoneId: 'pvt_pvd',
      },
    ],
    activityStatusLabel: 'Chưa xác nhận tình trạng mở bán hôm nay (Demo)',
    freshnessLabel: 'Dữ liệu mô phỏng kiểm thử bản đồ Phase 4C',
  },
  {
    id: 'sim-bt-12',
    slug: 'demo-v04',
    name: 'Quán Chay Bình Dân Lê Quang Định (Mô phỏng)',
    isSimulatedDemo: true,
    dataLayer: 'demo_simulation_fixture',
    publishedEligible: false,
    primaryCategory: 'chay',
    categoryLabel: 'Chay',
    dishes: 'Cơm chay phần, bánh mì bì chay, gỏi cuốn chay',
    mustTry: 'Gỏi cuốn chay tương đậu phộng',
    priceText: '20.000 – 35.000đ',
    priceUnitLabel: '/ phần',
    minPriceVnd: 20_000,
    maxPriceVnd: 35_000,
    taste: 'Hài hòa',
    parking: 'Hẹp',
    locationType: 'trong_hem',
    streetVendorType: 'fixed_address',
    precisionLevel: 'demo_simulated_point',
    precisionLabel: 'Điểm trong hẻm mô phỏng (kèm mốc đầu hẻm)',
    streetName: 'Lê Quang Định',
    oldStreetAliases: ['LQĐ', 'Nơ Trang Long'],
    photoKey: 'chay',
    sellingPoints: [
      {
        pointId: 'sim-pt-12a',
        label: 'Hẻm mô phỏng Lê Quang Định',
        addressLabel: 'Hẻm mô phỏng đường Lê Quang Định gần ngã tư Nơ Trang Long',
        landmarkHint: 'Gần chợ Bà Chiểu – trục Lê Quang Định',
        coords: { lat: 10.8082, lng: 106.6951 },
        slots: ['morning', 'lunch', 'afternoon'],
        expectedHoursLabel: '07:00 – 17:00 (lịch dự kiến mẫu)',
        zoneId: 'lqd_hht',
      },
    ],
    activityStatusLabel: 'Chưa xác nhận tình trạng mở bán hôm nay (Demo)',
    freshnessLabel: 'Dữ liệu mô phỏng kiểm thử bản đồ Phase 4C',
  },
  {
    id: 'sim-bt-13',
    slug: 'demo-v05',
    name: 'Khu Ăn Đêm Dọc Tuyến Hàng Xanh – Hutech (Vùng dự kiến mô phỏng)',
    isSimulatedDemo: true,
    dataLayer: 'demo_simulation_fixture',
    publishedEligible: false,
    primaryCategory: 'com',
    categoryLabel: 'Cơm',
    dishes: 'Cơm tấm đêm, cháo trắng hột vịt muối, bánh mì chảo',
    mustTry: 'Cháo trắng lá dứa cá kho tiêu',
    priceText: '25.000 – 55.000đ',
    priceUnitLabel: '/ phần',
    minPriceVnd: 25_000,
    maxPriceVnd: 55_000,
    taste: 'Thiên mặn',
    parking: 'Hẹp',
    locationType: 'mat_tien',
    streetVendorType: 'expected_area_demo',
    precisionLevel: 'demo_expected_area',
    precisionLabel: 'Khu vực bán dự kiến mô phỏng (vẽ vùng — không ghim pin cố định)',
    streetName: 'Xô Viết Nghệ Tĩnh – Điện Biên Phủ',
    oldStreetAliases: ['XVNT', 'Hàng Xanh', 'ĐBP', 'Hutech'],
    photoKey: 'com',
    sellingPoints: [
      {
        pointId: 'sim-pt-13-area',
        label: 'Vùng dự kiến quanh ĐH Hutech – Hàng Xanh',
        addressLabel: 'Phạm vi mô phỏng dọc Điện Biên Phủ – Xô Viết Nghệ Tĩnh gần ĐH Hutech',
        landmarkHint: 'Gần cổng ĐH Hutech và Ngã tư Hàng Xanh',
        coords: { lat: 10.8017, lng: 106.7142 },
        areaPolygonRing: [
          [106.7124, 10.8027],
          [106.7156, 10.8024],
          [106.7153, 10.8007],
          [106.7122, 10.8010],
          [106.7124, 10.8027],
        ],
        slots: ['evening'],
        expectedHoursLabel: '18:00 – 22:30 · Khu vực bán dự kiến (lịch mẫu)',
        zoneId: 'dbp_nhc',
      },
    ],
    activityStatusLabel: 'Khu vực bán dự kiến — nhiều xe bán rải rác theo tối',
    freshnessLabel: 'Dữ liệu vùng địa lý mô phỏng kiểm thử Phase 4D',
  },
  {
    id: 'sim-bt-14',
    slug: 'demo-v06',
    name: 'Nướng Ngói & Lẩu Bò Thanh Đa (Mô phỏng)',
    isSimulatedDemo: true,
    dataLayer: 'demo_simulation_fixture',
    publishedEligible: false,
    primaryCategory: 'lau_nuong',
    categoryLabel: 'Lẩu & Nướng',
    dishes: 'Lẩu bò nhúng giấm, bò nướng ngói, rau sống',
    mustTry: 'Lẩu bò thập cẩm nồi vừa',
    priceText: '110.000 – 190.000đ',
    priceUnitLabel: '/ nồi · nhóm',
    minPriceVnd: 110_000,
    maxPriceVnd: 190_000,
    taste: 'Hài hòa',
    parking: 'Rộng',
    locationType: 'mat_tien',
    streetVendorType: 'fixed_address',
    precisionLevel: 'demo_simulated_point',
    precisionLabel: 'Điểm mô phỏng kiểm thử (không phải địa chỉ thật)',
    streetName: 'Bình Quới',
    oldStreetAliases: ['Thanh Đa', 'Bình Quới'],
    photoKey: 'lau_nuong',
    sellingPoints: [
      {
        pointId: 'sim-pt-14a',
        label: 'Trục đường Bình Quới – Thanh Đa',
        addressLabel: 'Điểm mô phỏng trên đường Bình Quới qua cầu Kinh Thanh Đa',
        landmarkHint: 'Qua cầu Kinh Thanh Đa ~450m phía bên phải',
        coords: { lat: 10.8135, lng: 106.7224 },
        slots: ['afternoon', 'evening'],
        expectedHoursLabel: '15:30 – 22:00 (lịch dự kiến mẫu)',
        zoneId: 'bq_td',
      },
    ],
    activityStatusLabel: 'Chưa xác nhận tình trạng mở bán hôm nay (Demo)',
    freshnessLabel: 'Dữ liệu mô phỏng kiểm thử bản đồ Phase 4C',
  },
  {
    id: 'sim-bt-15-missing',
    slug: 'demo-v07',
    name: 'Gánh Chè Trôi Nước (Thiếu tọa độ — Kiểm thử)',
    isSimulatedDemo: true,
    dataLayer: 'demo_simulation_fixture',
    publishedEligible: false,
    primaryCategory: 'an_vat',
    categoryLabel: 'Ăn vặt',
    dishes: 'Chè trôi nước, chè bà ba, bánh flan caramel',
    mustTry: 'Chè trôi nước gừng nóng',
    priceText: '15.000 – 22.000đ',
    priceUnitLabel: '/ chén',
    minPriceVnd: 15_000,
    maxPriceVnd: 22_000,
    taste: 'Thiên ngọt',
    parking: 'Không có',
    locationType: 'trong_hem',
    streetVendorType: 'scheduled_mobile_cart',
    precisionLevel: 'missing_coordinates',
    precisionLabel: 'Thiếu tọa độ (coords = null) — chỉ hiển thị trong danh sách',
    streetName: 'Khu vực chợ Bà Chiểu',
    oldStreetAliases: ['Bà Chiểu', 'Bạch Đằng'],
    photoKey: 'an_vat',
    sellingPoints: [
      {
        pointId: 'sim-pt-15-missing',
        label: 'Chưa có tọa độ GPS',
        addressLabel: 'Gần khu vực chợ Bà Chiểu (chưa ghi nhận tọa độ thực địa)',
        landmarkHint: 'Cổng chợ Bà Chiểu hướng Bạch Đằng',
        coords: null,
        slots: ['afternoon', 'evening'],
        expectedHoursLabel: '15:00 – 20:30 (lịch dự kiến mẫu)',
        zoneId: 'vk_bd_bc',
      },
    ],
    activityStatusLabel: 'Hồ sơ kiểm thử thiếu tọa độ — không được ghim pin giả',
    freshnessLabel: 'Test case Gate 4.1: coords = null',
  },
  {
    id: 'sim-bt-16-placeholder',
    slug: 'demo-v08',
    name: 'Xe Bánh Bèo (Tọa độ placeholder 0,0 — Đã chặn)',
    isSimulatedDemo: true,
    dataLayer: 'demo_simulation_fixture',
    publishedEligible: false,
    primaryCategory: 'an_vat',
    categoryLabel: 'Ăn vặt',
    dishes: 'Bánh bèo chén, bánh bột lọc, nước mắm ngọt',
    mustTry: 'Bánh bèo chén tôm cháy',
    priceText: '20.000 – 30.000đ',
    priceUnitLabel: '/ phần',
    minPriceVnd: 20_000,
    maxPriceVnd: 30_000,
    taste: 'Hài hòa',
    parking: 'Không có',
    locationType: 'trong_hem',
    streetVendorType: 'scheduled_mobile_cart',
    precisionLevel: 'placeholder_rejected',
    precisionLabel: 'Tọa độ placeholder gần (0,0) — đã tự động loại khỏi bản đồ & khoảng cách',
    streetName: 'Đường Vạn Kiếp',
    oldStreetAliases: ['Vạn Kiếp', 'Phan Xích Long'],
    photoKey: 'an_vat',
    sellingPoints: [
      {
        pointId: 'sim-pt-16-placeholder',
        label: 'Tọa độ giả lập gần (0,0) bị chặn',
        addressLabel: 'Hồ sơ kiểm thử tọa độ placeholder (0.0012, 0.0008)',
        landmarkHint: 'Đầu hẻm Vạn Kiếp (chưa có tọa độ hợp lệ)',
        coords: { lat: 0.0012, lng: 0.0008 },
        slots: ['afternoon'],
        expectedHoursLabel: '14:00 – 17:30 (lịch dự kiến mẫu)',
        zoneId: 'vk_bd_bc',
      },
    ],
    activityStatusLabel: 'Tọa độ placeholder bị bộ kiểm tra an toàn chặn tự động',
    freshnessLabel: 'Test case Gate 4.1: placeholder (0,0) guard',
  },
];

export function getDemoMapFixtures(): readonly DemoMapVendorFixture[] {
  return DEMO_MAP_FIXTURES;
}

/**
 * Deterministic generator for client-side MapLibre performance benchmarking
 * with 30, 100, 300, or 1,000 synthetic points around Bình Thạnh.
 * Strictly labeled benchmark-only and never mixed into Candidate or Published DB.
 */
export function generateSyntheticBenchmarkPoints(count: 30 | 100 | 300 | 1000): Array<{
  id: string;
  name: string;
  category: Exclude<Level1CategoryId, 'all'>;
  coords: GeoPoint;
  minPriceVnd: number;
  isBenchmarkOnly: true;
}> {
  const categories: Exclude<Level1CategoryId, 'all'>[] = [
    'com',
    'bun_pho',
    'chay',
    'an_vat',
    'nuoc_uong',
    'lau_nuong',
  ];
  const results = [];
  // Deterministic LCG PRNG so benchmark results are reproducible
  let seed = 42026 + count * 17;
  const nextRand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  for (let i = 0; i < count; i += 1) {
    // Spread across Bình Thạnh bounding box (~10.795..10.822, ~106.692..106.726)
    const lat = 10.796 + nextRand() * 0.025;
    const lng = 106.693 + nextRand() * 0.032;
    const cat = categories[i % categories.length];
    results.push({
      id: `bench-${count}-${i + 1}`,
      name: `Điểm kiểm thử hiệu năng #${i + 1} (Mô phỏng)`,
      category: cat,
      coords: { lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)) },
      minPriceVnd: 15_000 + (i % 8) * 10_000,
      isBenchmarkOnly: true as const,
    });
  }
  return results;
}

/**
 * Converts deterministic synthetic benchmark points (30 / 100 / 300 / 1,000) into DemoMapVendorFixture[]
 * strictly for Demo-mode browser rendering & clustering benchmarks (?benchPoints=N).
 */
export function buildSyntheticBenchmarkDemoFixtures(
  count: 30 | 100 | 300 | 1000
): DemoMapVendorFixture[] {
  const categoryLabels: Record<Exclude<Level1CategoryId, 'all'>, string> = {
    com: 'Cơm',
    bun_pho: 'Bún / Phở / Mì',
    chay: 'Chay',
    lau_nuong: 'Lẩu & Nướng',
    an_vat: 'Ăn vặt',
    nuoc_uong: 'Nước uống',
  };
  const points = generateSyntheticBenchmarkPoints(count);
  return points.map((pt, idx) => ({
    id: pt.id,
    slug: `demo-v0${(idx % 8) + 1}`,
    name: pt.name,
    isSimulatedDemo: true,
    dataLayer: 'demo_simulation_fixture',
    publishedEligible: false,
    primaryCategory: pt.category,
    categoryLabel: categoryLabels[pt.category],
    dishes: 'Dữ liệu giả lập kiểm thử hiệu năng render bản đồ',
    mustTry: null,
    priceText: `${(pt.minPriceVnd / 1000).toFixed(0)}.000 – ${((pt.minPriceVnd + 15_000) / 1000).toFixed(0)}.000đ`,
    priceUnitLabel: '/ phần',
    minPriceVnd: pt.minPriceVnd,
    maxPriceVnd: pt.minPriceVnd + 15_000,
    taste: 'Hài hòa',
    parking: 'Hẹp',
    locationType: idx % 2 === 0 ? 'mat_tien' : 'trong_hem',
    streetVendorType: 'fixed_address',
    precisionLevel: 'demo_simulated_point',
    precisionLabel: 'Điểm giả lập kiểm thử hiệu năng (Demo Benchmark)',
    streetName: 'Quận Bình Thạnh (Benchmark)',
    oldStreetAliases: [],
    photoKey: pt.category,
    sellingPoints: [
      {
        pointId: `${pt.id}-pt`,
        label: 'Điểm giả lập kiểm thử hiệu năng',
        addressLabel: 'Điểm giả lập phân bố trong khung địa lý Bình Thạnh',
        landmarkHint: 'Khu vực Bình Thạnh (chỉ dùng đo hiệu năng render)',
        coords: pt.coords,
        slots: ['morning', 'lunch', 'afternoon', 'evening'],
        expectedHoursLabel: 'Lịch mẫu kiểm thử hiệu năng',
        zoneId: 'ftu_d5_d2',
      },
    ],
    activityStatusLabel: 'Dữ liệu giả lập kiểm thử hiệu năng bản đồ',
    freshnessLabel: `Synthetic Benchmark N=${count}`,
  }));
}

// --- Map State Preservation (Section 05.B) & Location Privacy Sanitization ---

export type MobileSheetSnap = 'peek' | 'half' | 'full';
export type MapDatasetLens = 'demo_geo_map' | 'candidate_127_schematic' | 'internal_127_real_map';

export interface PersistedMapSessionState {
  center: GeoPoint;
  zoom: number;
  filter: BinhThanhFilterState;
  zoneId: BinhThanhZoneId | 'all';
  timeSlot: TimeDiscoverySlot;
  maxDistanceMeters: number | null;
  selectedFixtureId: string | null;
  activeLens: MapDatasetLens;
  mobileSheetSnap: MobileSheetSnap;
  searchAreaBounds: GeoBounds | null;
  savedAt: string;
}

export const MAP_STATE_STORAGE_KEY = 'goc_an_ngon_explore_map_state_v4';

function isPointInsideBounds(pt: GeoPoint, bounds: GeoBounds): boolean {
  return (
    pt.lat <= bounds.north &&
    pt.lat >= bounds.south &&
    pt.lng <= bounds.east &&
    pt.lng >= bounds.west
  );
}

/**
 * Privacy Guard (Gate 4.2):
 * Guarantees exact personal user GPS NEVER leaks into sessionStorage via `center` or `searchAreaBounds`.
 * Whenever `activeUserLocation` is active (or viewport center is within 500m of user GPS, or bounds enclose user GPS),
 * `center` is sanitized back to the public FTU CSII default center and `searchAreaBounds` is cleared.
 */
export function sanitizePersistedMapSessionState(
  state: Omit<PersistedMapSessionState, 'savedAt'>,
  activeUserLocation?: GeoPoint | null
): Omit<PersistedMapSessionState, 'savedAt'> {
  const hasActiveUserGps = isValidRealGeoCoordinate(activeUserLocation);

  let safeCenter: GeoPoint = isValidRealGeoCoordinate(state.center)
    ? {
        lat: Number(state.center.lat.toFixed(4)),
        lng: Number(state.center.lng.toFixed(4)),
      }
    : BINH_THANH_DEFAULT_VIEW.center;

  let safeBounds: GeoBounds | null = state.searchAreaBounds
    ? {
        north: Number(state.searchAreaBounds.north.toFixed(4)),
        south: Number(state.searchAreaBounds.south.toFixed(4)),
        east: Number(state.searchAreaBounds.east.toFixed(4)),
        west: Number(state.searchAreaBounds.west.toFixed(4)),
      }
    : null;

  if (hasActiveUserGps && activeUserLocation) {
    // Never persist a center or viewport bounds derived while personal GPS is active
    const distToUser = computeStraightLineDistanceMeters(state.center, activeUserLocation);
    if (distToUser === null || distToUser <= 500) {
      safeCenter = BINH_THANH_DEFAULT_VIEW.center;
    } else {
      // Even if panned away while GPS mode is active, fall back to neutral district default
      safeCenter = BINH_THANH_DEFAULT_VIEW.center;
    }

    if (safeBounds && isPointInsideBounds(activeUserLocation, safeBounds)) {
      safeBounds = null;
    } else {
      safeBounds = null;
    }
  }

  return {
    ...state,
    center: safeCenter,
    zoom: Number.isFinite(state.zoom)
      ? Number(state.zoom.toFixed(2))
      : BINH_THANH_DEFAULT_VIEW.zoom,
    searchAreaBounds: safeBounds,
  };
}

export function saveMapSessionState(
  state: Omit<PersistedMapSessionState, 'savedAt'>,
  activeUserLocation?: GeoPoint | null
): void {
  if (typeof window === 'undefined') return;
  try {
    const sanitized = sanitizePersistedMapSessionState(state, activeUserLocation);
    const payload: PersistedMapSessionState = {
      ...sanitized,
      savedAt: new Date().toISOString(),
    };
    window.sessionStorage.setItem(MAP_STATE_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage errors in restricted frames
  }
}

export function loadMapSessionState(): PersistedMapSessionState | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(MAP_STATE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PersistedMapSessionState;
    if (!parsed || !isValidRealGeoCoordinate(parsed.center) || !Number.isFinite(parsed.zoom)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function clearMapSessionState(): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.removeItem(MAP_STATE_STORAGE_KEY);
  } catch {
    // Ignore
  }
}
