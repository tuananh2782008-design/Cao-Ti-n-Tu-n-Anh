/**
 * Demo Real-World Map Activation V4.0 (Decision D38)
 *
 * Shared types and strict validation rules for the 4-level Real-World Location
 * Confidence Model used strictly inside Internal Preview Mode (127 Candidate DB).
 *
 * Hard invariants:
 * - Online enrichment NEVER sets `field_verified = true` or `verified_point`.
 * - Online enrichment NEVER bypasses the 10-point Publication Gate or Real Pilot locks.
 * - Coordinates outside Bình Thạnh bounds, near (0,0), swapped, or from unlicensed
 *   sources are strictly rejected from MapLibre rendering (`mapDisplayAllowed = false`).
 */

export type LocationMatchLevel =
  | 'level_a_online_matched_venue'
  | 'level_b_address_matched'
  | 'level_c_landmark_or_area_matched'
  | 'level_d_unresolved_or_review_required';

export type LocationReviewStatus =
  | 'auto_matched'
  | 'confirmed'
  | 'needs_review'
  | 'revoked'
  | 'unresolved';

export type LocationNavigationTargetType =
  | 'coordinate_dir'
  | 'address_dir'
  | 'landmark_dir'
  | 'place_id_dir'
  | 'search_only'
  | 'unavailable';

export type LocationSourceLicense =
  | 'ODbL-1.0'
  | 'internal_owner_verified_reference'
  | 'none';

export interface LocationEnrichmentPublicView {
  vendorId: string;
  originalAddress: string;
  normalizedAddress: string;
  latitude: number | null;
  longitude: number | null;
  locationMatchLevel: LocationMatchLevel;
  geocodingProvider: string;
  locationSourceType: string;
  locationSourceUrl: string | null;
  sourceLicense: string;
  matchedAt: string;
  lastCheckedAt: string;
  reviewStatus: LocationReviewStatus;
  reviewNotes: string;
  /** Always false for online enrichment (strict separation from field verification). */
  fieldVerified: false;
  mapDisplayAllowed: boolean;
  navigationTargetType: LocationNavigationTargetType;
  navigationTarget: string | null;
  landmarkLabel: string | null;
  googlePlaceId: string | null;
  externalSearchQuery: string;
  coordinateRejectedReason: string | null;
  /** True when the candidate was flagged in candidate_vendors as duplicate_review. */
  isDuplicateReview?: boolean;
}

export interface AdminLocationEnrichmentRow extends LocationEnrichmentPublicView {
  candidateId: string;
  slug: string;
  vendorName: string;
  primaryCategoryId: string;
  locationType: 'mat_tien' | 'trong_hem';
  candidateStatus: string;
  possibleDuplicateOf: string | null;
  zoneCode: string;
}

export interface LocationCoverageSummary {
  totalCandidates: number;
  lookedUpCount: number;
  notLookedUpCount: number;
  levelACount: number;
  levelBCount: number;
  levelBWithPinCount: number;
  levelBAddressOnlyCount: number;
  levelCCount: number;
  levelDCount: number;
  mapReferenceMarkerCount: number;
  uniqueMapCoordCount?: number;
  sharedLandmarkCoordCount?: number;
  directAddressOrCoordDirectionCount: number;
  landmarkDirectionCount: number;
  searchOnlyCount: number;
  unavailableCount: number;
  duplicateReviewCount: number;
  needsReviewCount: number;
  confirmedCount: number;
  revokedCount: number;
  rejectedCoordinateCount: number;
  fieldVerifiedCount: 0;
  publishedVendorCount: number;
}

/**
 * Geographic bounding box of Quận Bình Thạnh, TP.HCM (with tiny border margin
 * for streets on the district boundary like Phan Văn Trị / Lê Văn Duyệt / Cầu Thị Nghè).
 */
export const BINH_THANH_BBOX = {
  minLat: 10.785,
  maxLat: 10.836,
  minLng: 106.680,
  maxLng: 106.736,
} as const;

export const ALLOWED_MAP_DISPLAY_LICENSES: ReadonlySet<string> = new Set([
  'ODbL-1.0',
  'internal_owner_verified_reference',
]);

export const FORBIDDEN_DISPLAY_PROVIDERS: ReadonlySet<string> = new Set([
  'google_maps_scrape',
  'google_geocoding',
  'google_places',
  'scraped',
  'fabricated',
  'district_centroid',
  'ftu_default_fallback',
]);

export interface CoordinateValidationResult {
  valid: boolean;
  reason: string | null;
}

export function validateEnrichedCoordinate(input: {
  latitude: number | null | undefined;
  longitude: number | null | undefined;
  sourceLicense?: string | null;
  geocodingProvider?: string | null;
}): CoordinateValidationResult {
  const { latitude, longitude, sourceLicense, geocodingProvider } = input;

  if (latitude === null || latitude === undefined || longitude === null || longitude === undefined) {
    return { valid: false, reason: 'MISSING_COORDINATES' };
  }
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
    return { valid: false, reason: 'NON_FINITE_COORDINATES' };
  }
  if (Math.abs(latitude) < 0.05 && Math.abs(longitude) < 0.05) {
    return { valid: false, reason: 'PLACEHOLDER_ZERO_COORDINATE' };
  }
  // Detect swapped lat/lng (e.g. lat ~106.7, lng ~10.8)
  if (latitude > 90 || latitude < -90 || longitude > 180 || longitude < -180) {
    return { valid: false, reason: 'OUT_OF_WGS84_BOUNDS_OR_SWAPPED' };
  }
  if (latitude > 80 && longitude >= 8 && longitude <= 24) {
    return { valid: false, reason: 'SWAPPED_LAT_LNG' };
  }
  if (
    latitude < BINH_THANH_BBOX.minLat ||
    latitude > BINH_THANH_BBOX.maxLat ||
    longitude < BINH_THANH_BBOX.minLng ||
    longitude > BINH_THANH_BBOX.maxLng
  ) {
    return { valid: false, reason: 'OUTSIDE_BINH_THANH_BOUNDS' };
  }

  const providerNorm = (geocodingProvider ?? '').trim().toLowerCase();
  if (providerNorm && FORBIDDEN_DISPLAY_PROVIDERS.has(providerNorm)) {
    return { valid: false, reason: 'FORBIDDEN_PROVIDER_FOR_MAPLIBRE' };
  }

  if (sourceLicense !== undefined && sourceLicense !== null) {
    if (!ALLOWED_MAP_DISPLAY_LICENSES.has(sourceLicense.trim())) {
      return { valid: false, reason: 'UNLICENSED_OR_FORBIDDEN_DISPLAY_SOURCE' };
    }
  }

  return { valid: true, reason: null };
}

export function getLocationMatchLevelMeta(level: LocationMatchLevel): {
  shortCode: 'A' | 'B' | 'C' | 'D';
  badgeLabel: string;
  shortLabel: string;
  description: string;
  pinBadge: string;
} {
  switch (level) {
    case 'level_a_online_matched_venue':
      return {
        shortCode: 'A',
        badgeLabel: 'Vị trí đối chiếu trực tuyến',
        shortLabel: 'Mức A · Khớp quán (OSM)',
        description:
          'Tên quán và tuyến đường khớp với đối tượng thực tế trên OpenStreetMap (ODbL 1.0). Chưa khảo sát thực địa.',
        pinBadge: 'A·Q',
      };
    case 'level_b_address_matched':
      return {
        shortCode: 'B',
        badgeLabel: 'Vị trí địa chỉ tham khảo',
        shortLabel: 'Mức B · Khớp địa chỉ',
        description:
          'Địa chỉ số nhà và tuyến đường tại Bình Thạnh đã được chuẩn hóa. Không thay thế khảo sát thực địa.',
        pinBadge: 'B·ĐC',
      };
    case 'level_c_landmark_or_area_matched':
      return {
        shortCode: 'C',
        badgeLabel: 'Khu vực bán tham khảo',
        shortLabel: 'Mức C · Mốc / Khu vực',
        description:
          'Điểm ghim biểu thị mốc công cộng / đầu hẻm / khu vực bán tham khảo trên OSM — không phải vị trí xe/quán chính xác.',
        pinBadge: 'C·Mốc',
      };
    case 'level_d_unresolved_or_review_required':
      return {
        shortCode: 'D',
        badgeLabel: 'Chưa xác định vị trí chính xác',
        shortLabel: 'Mức D · Cần rà soát / Tìm kiếm',
        description:
          'Địa chỉ chưa đủ rõ, đa nghĩa hoặc đang chờ kiểm tra trùng lặp nên không ghim pin suy đoán trên bản đồ.',
        pinBadge: 'D',
      };
  }
}
