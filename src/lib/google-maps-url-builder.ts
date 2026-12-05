import {
  evaluateExternalNavigationPolicy,
  isValidRealGeoCoordinate,
  type ExternalNavigationDecision,
  type GeoPoint,
  type MapPrecisionCategory,
} from './map-data-policy';
import {
  getLocationMatchLevelMeta,
  validateEnrichedCoordinate,
  type LocationEnrichmentPublicView,
  type LocationMatchLevel,
  type LocationNavigationTargetType,
} from './location-enrichment-types';

/**
 * Centralized Google Maps URL Builder & Split Navigation Policy (V4.0 — Decision D38)
 *
 * Official Google Maps URLs standard (no API key, no billing, no scraping):
 *   https://developers.google.com/maps/documentation/urls/get-started
 *
 * Security & Privacy invariants:
 * - Strictly outputs HTTPS URLs on `https://www.google.com/maps/(search|dir)/`.
 * - Encodes every parameter with `URLSearchParams` (safe for Vietnamese diacritics & symbols).
 * - NEVER appends user's personal GPS coordinates in `origin`.
 * - Enforces `travelmode` allowlist (`driving` | `walking` | `bicycling` | `transit`).
 * - Enforces URL length limit (< 2048 chars) and zero open redirect.
 * - Preserves original D14 strictly for Real Pilot & Public Demo synthetic fixtures.
 */

export type GoogleMapsTravelMode = 'driving' | 'walking' | 'bicycling' | 'transit';

const VALID_TRAVEL_MODES: ReadonlySet<GoogleMapsTravelMode> = new Set([
  'driving',
  'walking',
  'bicycling',
  'transit',
]);

const MAX_GOOGLE_MAPS_URL_LENGTH = 2048;
const GOOGLE_MAPS_SEARCH_BASE = 'https://www.google.com/maps/search/';
const GOOGLE_MAPS_DIR_BASE = 'https://www.google.com/maps/dir/';

function sanitizeTravelMode(mode?: string | null): GoogleMapsTravelMode | null {
  if (!mode) return null;
  const norm = mode.trim().toLowerCase() as GoogleMapsTravelMode;
  return VALID_TRAVEL_MODES.has(norm) ? norm : null;
}

function cleanQueryText(raw: string | null | undefined, maxLen = 220): string {
  if (!raw) return '';
  return raw
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

/**
 * Strict URL allowlist guard preventing open redirects, javascript:/data: schemes,
 * oversized URLs, or accidental user GPS leakage in `origin`.
 */
export function isSafeGoogleMapsUrl(rawUrl: string | null | undefined): rawUrl is string {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  if (rawUrl.length > MAX_GOOGLE_MAPS_URL_LENGTH) return false;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    if (parsed.hostname !== 'www.google.com') return false;
    if (parsed.pathname !== '/maps/search/' && parsed.pathname !== '/maps/dir/') return false;
    if (parsed.searchParams.get('api') !== '1') return false;
    // Privacy rule: never pass user GPS or any origin parameter
    if (parsed.searchParams.has('origin') || parsed.searchParams.has('origin_place_id')) {
      return false;
    }
    const tm = parsed.searchParams.get('travelmode');
    if (tm && !VALID_TRAVEL_MODES.has(tm as GoogleMapsTravelMode)) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * 1. Search URL:
 * https://www.google.com/maps/search/?api=1&query=<ENCODED_QUERY>
 * Optional legitimate `query_place_id` (only when genuinely sourced, never fabricated).
 */
export function buildGoogleMapsSearchUrl(
  rawQuery: string,
  options?: { placeId?: string | null }
): string | null {
  const query = cleanQueryText(rawQuery);
  if (!query) return null;

  const params = new URLSearchParams();
  params.set('api', '1');
  params.set('query', query);

  const placeId = options?.placeId?.trim();
  if (placeId && /^[A-Za-z0-9_-]{10,160}$/.test(placeId)) {
    params.set('query_place_id', placeId);
  }

  const url = `${GOOGLE_MAPS_SEARCH_BASE}?${params.toString()}`;
  return isSafeGoogleMapsUrl(url) ? url : null;
}

/**
 * 2. Address Directions URL:
 * https://www.google.com/maps/dir/?api=1&destination=<ENCODED_ADDRESS>
 */
export function buildGoogleMapsAddressDirectionsUrl(
  rawAddress: string,
  options?: { travelMode?: GoogleMapsTravelMode }
): string | null {
  const destination = cleanQueryText(rawAddress);
  if (!destination) return null;

  const params = new URLSearchParams();
  params.set('api', '1');
  params.set('destination', destination);

  const mode = sanitizeTravelMode(options?.travelMode);
  if (mode) params.set('travelmode', mode);

  const url = `${GOOGLE_MAPS_DIR_BASE}?${params.toString()}`;
  return isSafeGoogleMapsUrl(url) ? url : null;
}

/**
 * 3. Coordinate Directions URL:
 * https://www.google.com/maps/dir/?api=1&destination=<LAT>,<LNG>
 * Rejects null, NaN, out-of-range, and (0,0)/placeholder coordinates.
 */
export function buildGoogleMapsCoordinateDirectionsUrl(
  coord: GeoPoint | null | undefined,
  options?: { travelMode?: GoogleMapsTravelMode; requireBinhThanhBounds?: boolean }
): string | null {
  if (!isValidRealGeoCoordinate(coord)) return null;
  if (options?.requireBinhThanhBounds) {
    const check = validateEnrichedCoordinate({
      latitude: coord.lat,
      longitude: coord.lng,
    });
    if (!check.valid) return null;
  }

  const params = new URLSearchParams();
  params.set('api', '1');
  params.set('destination', `${coord.lat.toFixed(6)},${coord.lng.toFixed(6)}`);

  const mode = sanitizeTravelMode(options?.travelMode);
  if (mode) params.set('travelmode', mode);

  const url = `${GOOGLE_MAPS_DIR_BASE}?${params.toString()}`;
  return isSafeGoogleMapsUrl(url) ? url : null;
}

/**
 * 4. Place ID Directions URL (ONLY when a legitimate Google Place ID is stored):
 * https://www.google.com/maps/dir/?api=1&destination=<ENCODED_NAME>&destination_place_id=<PLACE_ID>
 */
export function buildGoogleMapsPlaceIdDirectionsUrl(
  rawDestination: string,
  placeId: string | null | undefined,
  options?: { travelMode?: GoogleMapsTravelMode }
): string | null {
  const destination = cleanQueryText(rawDestination);
  const cleanPlaceId = placeId?.trim() ?? '';
  if (!destination || !/^[A-Za-z0-9_-]{10,160}$/.test(cleanPlaceId)) {
    return null;
  }

  const params = new URLSearchParams();
  params.set('api', '1');
  params.set('destination', destination);
  params.set('destination_place_id', cleanPlaceId);

  const mode = sanitizeTravelMode(options?.travelMode);
  if (mode) params.set('travelmode', mode);

  const url = `${GOOGLE_MAPS_DIR_BASE}?${params.toString()}`;
  return isSafeGoogleMapsUrl(url) ? url : null;
}

/**
 * 5. Landmark Directions URL (Level C street vendors / mobile carts / corridors):
 * Targets ONLY the public reference landmark — never claims to be the exact stall.
 */
export function buildGoogleMapsLandmarkDirectionsUrl(
  landmarkTarget: string | GeoPoint | null | undefined,
  options?: { travelMode?: GoogleMapsTravelMode; requireBinhThanhBounds?: boolean }
): string | null {
  if (!landmarkTarget) return null;
  if (typeof landmarkTarget === 'string') {
    return buildGoogleMapsAddressDirectionsUrl(landmarkTarget, {
      travelMode: options?.travelMode,
    });
  }
  return buildGoogleMapsCoordinateDirectionsUrl(landmarkTarget, {
    travelMode: options?.travelMode,
    requireBinhThanhBounds: options?.requireBinhThanhBounds,
  });
}

// ============================================================================
// Split Navigation Policy (Section 15 — D14 preserved for Real Pilot, D38 for Internal Demo)
// ============================================================================

export type NavigationPolicyScope = 'public_demo' | 'internal_preview' | 'real_pilot';

export interface ExternalMapSearchPolicyResult {
  allowed: boolean;
  url: string | null;
  buttonLabel: string;
  helperNote: string;
}

/**
 * 1. `canSearchExternalMap`:
 * Allows opening Google Maps Search (`api=1&query=...`) for:
 * - Level D unresolved/needs-review candidate records in Internal Preview Mode
 * - Zero-result local search queries (user's own text, never importing external results)
 * Never leaks user GPS and never enables fake directions for synthetic demo fixtures.
 */
export function canSearchExternalMap(params: {
  query: string;
  isSimulatedDemo?: boolean;
  allowZeroResultFallback?: boolean;
  placeId?: string | null;
}): ExternalMapSearchPolicyResult {
  const clean = cleanQueryText(params.query);
  if (!clean) {
    return {
      allowed: false,
      url: null,
      buttonLabel: 'Chưa đủ thông tin địa điểm',
      helperNote: 'Chưa có từ khóa hoặc địa chỉ để tìm trên Google Maps.',
    };
  }
  if (params.isSimulatedDemo && !params.allowZeroResultFallback) {
    return {
      allowed: false,
      url: null,
      buttonLabel: 'Địa điểm mô phỏng (chỉ xem trong demo)',
      helperNote:
        'Hồ sơ mô phỏng không phải địa điểm thật ngoài đời nên không mở tìm kiếm/chỉ đường Google Maps.',
    };
  }
  const url = buildGoogleMapsSearchUrl(clean, { placeId: params.placeId });
  if (!url) {
    return {
      allowed: false,
      url: null,
      buttonLabel: 'Không tạo được liên kết Google Maps',
      helperNote: 'Truy vấn không vượt qua kiểm tra an toàn URL.',
    };
  }
  return {
    allowed: true,
    url,
    buttonLabel: params.allowZeroResultFallback
      ? 'Tìm địa điểm này trên Google Maps'
      : 'Tìm quán trên Google Maps',
    helperNote: 'Mở tìm kiếm tham khảo trên Google Maps trong tab mới (không gửi GPS người dùng).',
  };
}

export interface VendorNavigationResolution {
  scope: NavigationPolicyScope;
  allowed: boolean;
  actionKind: 'directions' | 'search' | 'disabled';
  url: string | null;
  buttonLabel: string;
  secondarySearchUrl: string | null;
  secondarySearchLabel: string | null;
  level: LocationMatchLevel | null;
  levelBadgeLabel: string;
  targetType: LocationNavigationTargetType;
  helperNote: string;
  disclosureText: string;
}

/**
 * 2. `canNavigateInInternalDemo` (Decision D38):
 * Strict policy for Internal Preview Mode on the 127 Bình Thạnh Candidate DB.
 * - Requires authenticated Internal Preview active (`isInternalPreviewActive === true`).
 * - Rejects synthetic demo places.
 * - Differentiates Level A / Level B / Level C / Level D honestly.
 */
export function canNavigateInInternalDemo(params: {
  isInternalPreviewActive: boolean;
  isSimulatedDemo: boolean;
  vendorName: string;
  rawAddress: string;
  enrichment?: LocationEnrichmentPublicView | null;
  travelMode?: GoogleMapsTravelMode;
}): VendorNavigationResolution {
  if (params.isSimulatedDemo) {
    return {
      scope: 'public_demo',
      allowed: false,
      actionKind: 'disabled',
      url: null,
      buttonLabel: 'Chỉ đường không mở cho quán mô phỏng',
      secondarySearchUrl: null,
      secondarySearchLabel: null,
      level: null,
      levelBadgeLabel: 'Dữ liệu mô phỏng (Demo)',
      targetType: 'unavailable',
      helperNote: 'Hồ sơ mô phỏng không có vị trí thực tế ngoài đời.',
      disclosureText: 'Chế độ Demo công khai · 18 địa điểm mô phỏng.',
    };
  }

  if (!params.isInternalPreviewActive) {
    return {
      scope: 'public_demo',
      allowed: false,
      actionKind: 'disabled',
      url: null,
      buttonLabel: 'Chỉ đường cần Chế độ xem nội bộ',
      secondarySearchUrl: null,
      secondarySearchLabel: null,
      level: null,
      levelBadgeLabel: 'Chưa kích hoạt xem nội bộ',
      targetType: 'unavailable',
      helperNote: 'Chỉ đường tham khảo trên bộ 127 hồ sơ chỉ mở khi đã bật Chế độ xem nội bộ có phân quyền.',
      disclosureText: 'Bảo toàn chính sách công khai — không mở chỉ đường từ dữ liệu chưa công bố.',
    };
  }

  const enr = params.enrichment;
  const fallbackQuery = cleanQueryText(
    enr?.externalSearchQuery || `${params.vendorName} ${params.rawAddress} Bình Thạnh TP.HCM`
  );
  const searchUrl = buildGoogleMapsSearchUrl(fallbackQuery, { placeId: enr?.googlePlaceId });

  if (!enr || enr.reviewStatus === 'revoked') {
    return {
      scope: 'internal_preview',
      allowed: Boolean(searchUrl),
      actionKind: searchUrl ? 'search' : 'disabled',
      url: searchUrl,
      buttonLabel: searchUrl ? 'Tìm quán trên Google Maps' : 'Chưa đủ thông tin chỉ đường',
      secondarySearchUrl: null,
      secondarySearchLabel: null,
      level: 'level_d_unresolved_or_review_required',
      levelBadgeLabel: 'Chưa xác định vị trí chính xác',
      targetType: searchUrl ? 'search_only' : 'unavailable',
      helperNote:
        enr?.reviewStatus === 'revoked'
          ? 'Tọa độ trước đó đã bị thu hồi để rà soát lại. Chỉ mở tìm kiếm tham khảo.'
          : 'Hồ sơ chưa có dữ liệu đối chiếu vị trí nên chỉ mở tìm kiếm tham khảo trên Google Maps.',
      disclosureText: 'Vị trí tham khảo từ nguồn trực tuyến · Chưa khảo sát thực địa.',
    };
  }

  const meta = getLocationMatchLevelMeta(enr.locationMatchLevel);
  const hasValidCoord =
    enr.latitude !== null &&
    enr.longitude !== null &&
    validateEnrichedCoordinate({
      latitude: enr.latitude,
      longitude: enr.longitude,
      sourceLicense: enr.sourceLicense,
      geocodingProvider: enr.geocodingProvider,
    }).valid;

  // Level A: Online Matched Venue -> Directions to venue (place_id > coordinate > normalized address)
  if (enr.locationMatchLevel === 'level_a_online_matched_venue') {
    let dirUrl: string | null = null;
    let targetType: LocationNavigationTargetType = 'unavailable';

    if (enr.googlePlaceId) {
      dirUrl = buildGoogleMapsPlaceIdDirectionsUrl(
        `${params.vendorName}, ${enr.normalizedAddress}`,
        enr.googlePlaceId,
        { travelMode: params.travelMode }
      );
      if (dirUrl) targetType = 'place_id_dir';
    }
    if (!dirUrl && hasValidCoord) {
      dirUrl = buildGoogleMapsCoordinateDirectionsUrl(
        { lat: enr.latitude!, lng: enr.longitude! },
        { travelMode: params.travelMode, requireBinhThanhBounds: true }
      );
      if (dirUrl) targetType = 'coordinate_dir';
    }
    if (!dirUrl && enr.normalizedAddress) {
      dirUrl = buildGoogleMapsAddressDirectionsUrl(enr.normalizedAddress, {
        travelMode: params.travelMode,
      });
      if (dirUrl) targetType = 'address_dir';
    }

    if (dirUrl) {
      return {
        scope: 'internal_preview',
        allowed: true,
        actionKind: 'directions',
        url: dirUrl,
        buttonLabel: 'Chỉ đường Google Maps',
        secondarySearchUrl: searchUrl,
        secondarySearchLabel: 'Tìm quán trên Google Maps',
        level: enr.locationMatchLevel,
        levelBadgeLabel: meta.badgeLabel,
        targetType,
        helperNote:
          'Mở Google Maps đến vị trí quán đã đối chiếu trên OpenStreetMap (ODbL 1.0). Không phải khảo sát thực địa.',
        disclosureText: 'Vị trí đối chiếu trực tuyến · Chưa khảo sát thực địa.',
      };
    }
  }

  // Level B: Address Matched -> Directions to normalized address (or exact OSM address coord)
  if (enr.locationMatchLevel === 'level_b_address_matched') {
    let dirUrl: string | null = null;
    let targetType: LocationNavigationTargetType = 'unavailable';

    if (hasValidCoord && enr.mapDisplayAllowed) {
      dirUrl = buildGoogleMapsCoordinateDirectionsUrl(
        { lat: enr.latitude!, lng: enr.longitude! },
        { travelMode: params.travelMode, requireBinhThanhBounds: true }
      );
      if (dirUrl) targetType = 'coordinate_dir';
    }
    if (!dirUrl && enr.normalizedAddress) {
      dirUrl = buildGoogleMapsAddressDirectionsUrl(enr.normalizedAddress, {
        travelMode: params.travelMode,
      });
      if (dirUrl) targetType = 'address_dir';
    }

    if (dirUrl) {
      const isOsmPin = targetType === 'coordinate_dir';
      return {
        scope: 'internal_preview',
        allowed: true,
        actionKind: 'directions',
        url: dirUrl,
        buttonLabel: 'Chỉ đường đến địa chỉ',
        secondarySearchUrl: searchUrl,
        secondarySearchLabel: 'Tìm quán trên Google Maps',
        level: enr.locationMatchLevel,
        levelBadgeLabel: isOsmPin
          ? 'Địa chỉ khớp OSM (tham khảo)'
          : 'Địa chỉ chuẩn hóa (chưa có tọa độ OSM)',
        targetType,
        helperNote: isOsmPin
          ? 'Chỉ đường đến tọa độ địa chỉ khớp trên OpenStreetMap (ODbL 1.0); nên đối chiếu biển hiệu khi tới nơi.'
          : 'Chỉ đường theo địa chỉ chuẩn hóa từ dữ liệu nguồn tại Bình Thạnh (chưa có pin OSM riêng — nên đối chiếu số nhà/hẻm khi tới nơi).',
        disclosureText: isOsmPin
          ? 'Địa chỉ khớp OpenStreetMap · Chưa khảo sát thực địa.'
          : 'Địa chỉ nguồn đã chuẩn hóa (chưa xác minh tọa độ bên ngoài) · Chưa khảo sát thực địa.',
      };
    }
  }

  // Level C: Landmark / Area Matched -> Directions ONLY to reference landmark (explicitly not exact stall!)
  if (enr.locationMatchLevel === 'level_c_landmark_or_area_matched') {
    let dirUrl: string | null = null;
    if (hasValidCoord && enr.mapDisplayAllowed) {
      dirUrl = buildGoogleMapsLandmarkDirectionsUrl(
        { lat: enr.latitude!, lng: enr.longitude! },
        { travelMode: params.travelMode, requireBinhThanhBounds: true }
      );
    }
    if (!dirUrl && enr.landmarkLabel) {
      dirUrl = buildGoogleMapsLandmarkDirectionsUrl(
        `${enr.landmarkLabel}, Bình Thạnh, TP. Hồ Chí Minh`,
        { travelMode: params.travelMode }
      );
    }

    if (dirUrl) {
      const lmName = enr.landmarkLabel || 'mốc nhận diện gần khu vực bán';
      return {
        scope: 'internal_preview',
        allowed: true,
        actionKind: 'directions',
        url: dirUrl,
        buttonLabel: 'Chỉ đường đến mốc nhận diện',
        secondarySearchUrl: searchUrl,
        secondarySearchLabel: 'Tìm quán trên Google Maps',
        level: enr.locationMatchLevel,
        levelBadgeLabel: meta.badgeLabel,
        targetType: 'landmark_dir',
        helperNote: `Chỉ đường đến mốc tham khảo "${lmName}" — không phải vị trí xe đẩy/gian hàng chính xác.`,
        disclosureText: 'Khu vực bán tham khảo · Vị trí thực tế có thể thay đổi theo khung giờ.',
      };
    }
  }

  // Level D: Unresolved / Review Required / Duplicate Review -> Search ONLY (never fabricate directions)
  return {
    scope: 'internal_preview',
    allowed: Boolean(searchUrl),
    actionKind: searchUrl ? 'search' : 'disabled',
    url: searchUrl,
    buttonLabel: searchUrl ? 'Tìm quán trên Google Maps' : 'Chưa xác định vị trí chính xác',
    secondarySearchUrl: null,
    secondarySearchLabel: null,
    level: 'level_d_unresolved_or_review_required',
    levelBadgeLabel: meta.badgeLabel,
    targetType: searchUrl ? 'search_only' : 'unavailable',
    helperNote:
      enr.reviewNotes ||
      'Địa chỉ chưa đủ rõ hoặc cần rà soát trùng lặp; mở tìm kiếm trên Google Maps để đối chiếu thủ công.',
    disclosureText: 'Chưa xác định vị trí chính xác · Không gắn pin suy đoán trên bản đồ.',
  };
}

/**
 * 3. `canNavigateInRealPilot` (Original D14 — strictly preserved untouched):
 * Delegates directly to `evaluateExternalNavigationPolicy` requiring
 * production + enableRealPilot + !pilotKillSwitch + published + verified_point + valid coords.
 */
export function canNavigateInRealPilot(params: {
  precisionLevel: MapPrecisionCategory;
  coords: GeoPoint | null | undefined;
  isSimulatedDemo: boolean;
  publishedEligible: boolean;
  appDataMode?: 'demo' | 'production';
  enableRealPilot?: boolean;
  pilotKillSwitch?: boolean;
  verificationEvidenceValid?: boolean;
  isSuspendedOrExpired?: boolean;
  scheduleActiveForLocation?: boolean;
}): ExternalNavigationDecision {
  return evaluateExternalNavigationPolicy(params);
}

/**
 * Unified resolver used across Explore Map, Quick Preview, Vendor Profile,
 * Food Session Results, Surprise Me, and BinhThanhPlaceDialog.
 * Guarantees 100% consistent labels, policy checks, and URL construction site-wide.
 */
export function resolveVendorNavigationAction(params: {
  isInternalPreviewActive: boolean;
  isSimulatedDemo: boolean;
  vendorName: string;
  rawAddress: string;
  enrichment?: LocationEnrichmentPublicView | null;
  appDataMode?: 'demo' | 'production';
  enableRealPilot?: boolean;
  pilotKillSwitch?: boolean;
  publishedEligible?: boolean;
  precisionLevel?: MapPrecisionCategory;
  verifiedCoords?: GeoPoint | null;
  travelMode?: GoogleMapsTravelMode;
}): VendorNavigationResolution {
  // Real Pilot path (when production + real pilot active, strictly enforces D14)
  if (params.appDataMode === 'production' && params.enableRealPilot && !params.isInternalPreviewActive) {
    const d14 = canNavigateInRealPilot({
      precisionLevel: params.precisionLevel ?? 'missing_coordinates',
      coords: params.verifiedCoords ?? null,
      isSimulatedDemo: params.isSimulatedDemo,
      publishedEligible: Boolean(params.publishedEligible),
      appDataMode: params.appDataMode,
      enableRealPilot: params.enableRealPilot,
      pilotKillSwitch: params.pilotKillSwitch,
    });
    return {
      scope: 'real_pilot',
      allowed: d14.allowed,
      actionKind: d14.allowed ? 'directions' : 'disabled',
      url: d14.liveUrl,
      buttonLabel: d14.buttonLabel,
      secondarySearchUrl: null,
      secondarySearchLabel: null,
      level: null,
      levelBadgeLabel: d14.allowed ? 'Tọa độ xác minh thực địa' : 'Chưa mở chỉ đường Pilot',
      targetType: d14.allowed ? 'coordinate_dir' : 'unavailable',
      helperNote: d14.reason,
      disclosureText: d14.reason,
    };
  }

  // Internal Preview Mode (127 Candidate DB — Decision D38)
  if (params.isInternalPreviewActive && !params.isSimulatedDemo) {
    return canNavigateInInternalDemo({
      isInternalPreviewActive: true,
      isSimulatedDemo: false,
      vendorName: params.vendorName,
      rawAddress: params.rawAddress,
      enrichment: params.enrichment,
      travelMode: params.travelMode,
    });
  }

  // Public Demo Mode (18 synthetic places / 16 synthetic map fixtures)
  return {
    scope: 'public_demo',
    allowed: false,
    actionKind: 'disabled',
    url: null,
    buttonLabel: 'Chỉ đường chưa mở trong bản Demo',
    secondarySearchUrl: null,
    secondarySearchLabel: null,
    level: null,
    levelBadgeLabel: 'Dữ liệu mô phỏng (Demo)',
    targetType: 'unavailable',
    helperNote:
      'Chế độ Demo công khai dùng 18 địa điểm mô phỏng nên chưa mở chỉ đường Google Maps. Kích hoạt Chế độ xem nội bộ để trải nghiệm bản đồ thực tế trên 127 hồ sơ.',
    disclosureText: 'Dữ liệu mô phỏng — không phải quán ăn thật ngoài đời.',
  };
}
