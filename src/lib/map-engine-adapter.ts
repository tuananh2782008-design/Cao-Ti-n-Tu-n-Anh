import {
  getCategoryLabelById,
  matchesPriceSegment,
  type BinhThanhFilterState,
  type BinhThanhPlace,
  type Level1CategoryId,
} from './binh-thanh-catalog';
import { getBinhThanhZoneId, type BinhThanhZoneId } from './binh-thanh-map';
import {
  getLocationMatchLevelMeta,
  validateEnrichedCoordinate,
  type LocationEnrichmentPublicView,
} from './location-enrichment-types';
import {
  FTU_CSII_LANDMARK,
  computeStraightLineDistanceMeters,
  generateSyntheticBenchmarkPoints,
  getActiveSellingPointForSlot,
  isValidRealGeoCoordinate,
  matchesDemoFixtureTimeSlot,
  matchesSmartLocalSearch,
  type DemoMapVendorFixture,
  type DemoSellingPointSchedule,
  type GeoBounds,
  type GeoPoint,
  type TimeDiscoverySlot,
} from './map-data-policy';
import { inferPriceUnit } from './share-deeplink';

/**
 * Phase 4C & V4.0 (D38) — MapEngineAdapter & Contemporary Saigon Vector Style Config for MapLibre GL JS + OpenFreeMap.
 *
 * Isolates tile provider & rendering engine behind a clean adapter interface so switching
 * from OpenFreeMap to self-hosted Protomaps .pmtiles requires changing only the adapter config.
 */

export type MapEngineStatus =
  | 'initializing'
  | 'ready'
  | 'webgl_unavailable'
  | 'offline_or_tile_error';

export interface MapEngineAdapterMetadata {
  providerId: 'maplibre_openfreemap';
  library: 'MapLibre GL JS (BSD-3-Clause)';
  basemapSource: 'OpenFreeMap Vector Tiles (no SLA, no API key)';
  attributionText: 'OpenFreeMap © OpenMapTiles · Data © OpenStreetMap contributors';
  styleSourceUrl: string;
}

export const MAP_ENGINE_ADAPTER_META: MapEngineAdapterMetadata = {
  providerId: 'maplibre_openfreemap',
  library: 'MapLibre GL JS (BSD-3-Clause)',
  basemapSource: 'OpenFreeMap Vector Tiles (no SLA, no API key)',
  attributionText: 'OpenFreeMap © OpenMapTiles · Data © OpenStreetMap contributors',
  styleSourceUrl: 'https://tiles.openfreemap.org/styles/positron',
};

export interface MapFilterCriteria {
  filter: BinhThanhFilterState;
  zoneId: BinhThanhZoneId | 'all';
  timeSlot: TimeDiscoverySlot;
  maxDistanceMeters: number | null;
  referenceOrigin: GeoPoint;
  searchAreaBounds: GeoBounds | null;
}

export interface EvaluatedMapFixture {
  fixture: DemoMapVendorFixture;
  activePoint: DemoSellingPointSchedule | null;
  distanceMeters: number | null;
  hasValidMapCoordinates: boolean;
  isExpectedAreaPolygon: boolean;
  excludedFromMapReason: string | null;
  /** Present ONLY when rendering the Internal Preview 127 real-world reference layer (D38) */
  candidatePlace?: BinhThanhPlace;
  enrichment?: LocationEnrichmentPublicView;
  matchLevelCode?: 'A' | 'B' | 'C' | 'D';
}

export interface MapBenchmarkResult {
  pointCount: 30 | 100 | 300 | 1000;
  geoJsonBuildMs: number;
  boundsFilterMs: number;
  distanceSortMs: number;
  totalPipelineMs: number;
  pointsInsideDefaultView: number;
}

export function isPointInsideBounds(
  coord: GeoPoint | null | undefined,
  bounds: GeoBounds | null | undefined
): boolean {
  if (!isValidRealGeoCoordinate(coord) || !bounds) return false;
  return (
    coord.lat <= bounds.north &&
    coord.lat >= bounds.south &&
    coord.lng <= bounds.east &&
    coord.lng >= bounds.west
  );
}

/**
 * Computes a clean geographic bounding box around valid non-placeholder coordinates
 * (optionally including FTU CSII landmark when only 1 point is present).
 * Returns null if zero valid coordinates exist.
 */
export function computeSmartFitBounds(
  coordsList: readonly (GeoPoint | null | undefined)[],
  includeLandmarkIfSingle = true
): GeoBounds | null {
  const valid = coordsList.filter((c): c is GeoPoint => isValidRealGeoCoordinate(c));
  if (valid.length === 0) return null;

  const target =
    valid.length === 1 && includeLandmarkIfSingle
      ? [...valid, FTU_CSII_LANDMARK.coords]
      : valid;

  let north = -90;
  let south = 90;
  let east = -180;
  let west = 180;

  for (const pt of target) {
    if (pt.lat > north) north = pt.lat;
    if (pt.lat < south) south = pt.lat;
    if (pt.lng > east) east = pt.lng;
    if (pt.lng < west) west = pt.lng;
  }

  // Ensure non-zero pad for very tight clusters
  const latPad = Math.max(0.0018, (north - south) * 0.14);
  const lngPad = Math.max(0.0022, (east - west) * 0.14);

  return {
    north: north + latPad,
    south: south - latPad,
    east: east + lngPad,
    west: west - lngPad,
  };
}

/**
 * Applies Phase 2 shared Filter Taxonomy + Time-based Discovery + Distance + Search This Area
 * to the synthetic Demo Map Fixtures WITHOUT applying Food Session's 5-vendor cap
 * and WITHOUT recording any Fair Discovery impression events (D28).
 */
export function evaluateDemoMapFixtures(
  fixtures: readonly DemoMapVendorFixture[],
  criteria: MapFilterCriteria
): EvaluatedMapFixture[] {
  const { filter, zoneId, timeSlot, maxDistanceMeters, referenceOrigin, searchAreaBounds } = criteria;
  const output: EvaluatedMapFixture[] = [];

  for (const fixture of fixtures) {
    // 1. Category (reuses Phase 2 Level 1 taxonomy)
    if (filter.category !== 'all' && fixture.primaryCategory !== filter.category) {
      continue;
    }

    // 2. Quick filters & budget (reuses Phase 2 taxonomy)
    if (filter.mustTryOnly && !fixture.mustTry) continue;
    if (filter.easyAccessOnly && fixture.locationType !== 'mat_tien') continue;
    if (filter.wideParkingOnly && fixture.parking !== 'Rộng') continue;
    if (filter.ultraBudgetOnly && fixture.minPriceVnd >= 35_000) continue;

    if (!matchesPriceSegment(fixture, filter.priceSegment)) {
      continue;
    }

    if (filter.locationType !== 'all' && fixture.locationType !== filter.locationType) continue;
    if (filter.parking !== 'all' && fixture.parking !== filter.parking) continue;
    if (filter.taste !== 'all' && fixture.taste !== filter.taste) continue;

    // 3. Time-based Food Discovery (Section 05.D)
    if (!matchesDemoFixtureTimeSlot(fixture, timeSlot)) continue;

    const activePoint = getActiveSellingPointForSlot(fixture, timeSlot);
    if (!activePoint) continue;

    // 4. Zone filter
    if (zoneId !== 'all') {
      const matchesZone =
        timeSlot === 'all'
          ? fixture.sellingPoints.some((pt) => pt.zoneId === zoneId)
          : activePoint.zoneId === zoneId;
      if (!matchesZone) continue;
    }

    // 5. Smart Local Search (name, dishes, street, old/new aliases, landmarks)
    if (filter.searchQuery.trim().length > 0) {
      const matched = matchesSmartLocalSearch(filter.searchQuery, [
        fixture.name,
        fixture.dishes,
        fixture.mustTry,
        fixture.streetName,
        ...fixture.oldStreetAliases,
        ...fixture.sellingPoints.map((pt) => `${pt.addressLabel} ${pt.landmarkHint}`),
      ]);
      if (!matched) continue;
    }

    // 6. Strict coordinate safety: reject null and placeholder (0,0) from map geometry & distance
    const validCoords = isValidRealGeoCoordinate(activePoint.coords);
    const distanceMeters = validCoords
      ? computeStraightLineDistanceMeters(referenceOrigin, activePoint.coords)
      : null;

    // 7. Grounded distance filter (only excludes valid points beyond radius; missing/placeholder points cannot match a finite radius)
    if (maxDistanceMeters !== null) {
      if (distanceMeters === null || distanceMeters > maxDistanceMeters) {
        continue;
      }
    }

    // 8. Search This Area viewport filter
    if (searchAreaBounds !== null) {
      if (!validCoords || !isPointInsideBounds(activePoint.coords, searchAreaBounds)) {
        continue;
      }
    }

    let excludedFromMapReason: string | null = null;
    if (fixture.precisionLevel === 'missing_coordinates') {
      excludedFromMapReason = 'Thiếu tọa độ (coords = null) — chỉ hiển thị trong danh sách.';
    } else if (fixture.precisionLevel === 'placeholder_rejected' || !validCoords) {
      excludedFromMapReason =
        'Tọa độ placeholder gần (0,0) bị hệ thống chặn khỏi bản đồ và phép tính khoảng cách.';
    }

    output.push({
      fixture,
      activePoint,
      distanceMeters,
      hasValidMapCoordinates: validCoords,
      isExpectedAreaPolygon:
        fixture.precisionLevel === 'demo_expected_area' &&
        Array.isArray(activePoint.areaPolygonRing) &&
        activePoint.areaPolygonRing.length >= 4,
      excludedFromMapReason,
    });
  }

  // Deterministic sort honoring Phase 2 SortOptionId ('default' | 'price_asc' | 'location_priority')
  if (filter.sortBy === 'price_asc') {
    output.sort(
      (a, b) =>
        a.fixture.minPriceVnd - b.fixture.minPriceVnd ||
        a.fixture.maxPriceVnd - b.fixture.maxPriceVnd
    );
  } else if (filter.sortBy === 'location_priority') {
    output.sort((a, b) => {
      const scoreA =
        (a.activePoint?.zoneId === 'ftu_d5_d2' ? 2 : 0) +
        (a.fixture.locationType === 'mat_tien' ? 1 : 0);
      const scoreB =
        (b.activePoint?.zoneId === 'ftu_d5_d2' ? 2 : 0) +
        (b.fixture.locationType === 'mat_tien' ? 1 : 0);
      if (scoreB !== scoreA) return scoreB - scoreA;
      return (a.distanceMeters ?? Infinity) - (b.distanceMeters ?? Infinity);
    });
  } else {
    // Default: nearest grounded straight-line distance first, unmapped items at bottom
    output.sort((a, b) => {
      if (a.distanceMeters === null && b.distanceMeters === null) return 0;
      if (a.distanceMeters === null) return 1;
      if (b.distanceMeters === null) return -1;
      return a.distanceMeters - b.distanceMeters;
    });
  }

  return output;
}

/**
 * V4.0 (Decision D38): Evaluates the 127 Bình Thạnh Candidate DB records for the
 * Real-World Explore Map Reference Layer inside Internal Preview Mode.
 *
 * Hard invariants:
 * - Only plots pins for records with `mapDisplayAllowed === true` and valid ODbL/licensed coords.
 * - NEVER fabricates coordinates or falls back to FTU CSII / district centroid.
 * - Keeps Level B address-only and Level D records cleanly in the synchronized list.
 * - Never applies Food Session's 5-vendor cap and never writes Fair Discovery impressions.
 */
export function evaluateInternalCandidateMapItems(
  places: readonly BinhThanhPlace[],
  criteria: MapFilterCriteria
): EvaluatedMapFixture[] {
  const { filter, zoneId, maxDistanceMeters, referenceOrigin, searchAreaBounds } = criteria;
  const output: EvaluatedMapFixture[] = [];

  for (const place of places) {
    // 1. Phase 2 Level 1 + Level 2 Category filters
    if (filter.category !== 'all' && !place.categories.includes(filter.category)) {
      continue;
    }
    if (filter.subcategory !== 'all' && !place.subcategories.includes(filter.subcategory)) {
      continue;
    }

    // 2. Quick filters & budget
    if (filter.mustTryOnly && !place.mustTry) continue;
    if (filter.easyAccessOnly && place.locationType !== 'mat_tien') continue;
    if (filter.wideParkingOnly && place.parking !== 'Rộng') continue;
    if (filter.ultraBudgetOnly && place.minPriceVnd >= 35_000) continue;

    if (!matchesPriceSegment(place, filter.priceSegment)) continue;

    if (filter.locationType !== 'all' && place.locationType !== filter.locationType) continue;
    if (filter.parking !== 'all' && place.parking !== filter.parking) continue;
    if (filter.taste !== 'all' && place.taste !== filter.taste) continue;

    // 3. Zone filter (8 Bình Thạnh street corridors)
    const placeZoneId = getBinhThanhZoneId(place);
    if (zoneId !== 'all' && placeZoneId !== zoneId) {
      continue;
    }

    const enr = place.locationEnrichment;

    // 4. Smart Local Search (name, dishes, raw + normalized address, landmark, old/new aliases)
    if (filter.searchQuery.trim().length > 0) {
      const matched = matchesSmartLocalSearch(filter.searchQuery, [
        place.name,
        place.mainDishes,
        place.mustTry,
        place.address,
        enr?.normalizedAddress,
        enr?.landmarkLabel,
        place.rawCategory,
      ]);
      if (!matched) continue;
    }

    // 5. Strict coordinate validation from legal OSM ODbL enrichment ONLY
    const hasApprovedPin = Boolean(
      enr &&
        enr.mapDisplayAllowed &&
        enr.reviewStatus !== 'revoked' &&
        enr.latitude !== null &&
        enr.longitude !== null &&
        validateEnrichedCoordinate({
          latitude: enr.latitude,
          longitude: enr.longitude,
          sourceLicense: enr.sourceLicense,
          geocodingProvider: enr.geocodingProvider,
        }).valid
    );

    const coords: GeoPoint | null =
      hasApprovedPin && enr?.latitude !== null && enr?.longitude !== null
        ? { lat: enr!.latitude!, lng: enr!.longitude! }
        : null;

    const distanceMeters = coords
      ? computeStraightLineDistanceMeters(referenceOrigin, coords)
      : null;

    // 6. Grounded distance filter
    if (maxDistanceMeters !== null) {
      if (distanceMeters === null || distanceMeters > maxDistanceMeters) {
        continue;
      }
    }

    // 7. Search This Area viewport filter
    if (searchAreaBounds !== null) {
      if (!coords || !isPointInsideBounds(coords, searchAreaBounds)) {
        continue;
      }
    }

    const level = enr?.locationMatchLevel ?? 'level_d_unresolved_or_review_required';
    const levelMeta = getLocationMatchLevelMeta(level);
    const unit = inferPriceUnit(place);

    let excludedFromMapReason: string | null = null;
    if (!hasApprovedPin) {
      if (level === 'level_b_address_matched') {
        excludedFromMapReason =
          'Địa chỉ chuẩn hóa chưa có điểm tọa độ OSM riêng — không gắn pin giả; dùng nút "Chỉ đường đến địa chỉ" trên Google Maps.';
      } else if (enr?.isDuplicateReview) {
        excludedFromMapReason =
          'Hồ sơ đang chờ rà soát trùng lặp (duplicate_review) — không gắn pin suy đoán; dùng "Tìm quán trên Google Maps".';
      } else {
        excludedFromMapReason =
          'Chưa xác định vị trí chính xác — không gắn pin suy đoán trên bản đồ; dùng "Tìm quán trên Google Maps".';
      }
    }

    const syntheticAdapterFixture: DemoMapVendorFixture = {
      id: place.id,
      slug: place.slug,
      name: place.name,
      isSimulatedDemo: true, // Unused when `candidatePlace` is present; retained only for structural compatibility
      dataLayer: 'demo_simulation_fixture',
      publishedEligible: false,
      primaryCategory: place.categories[0] ?? 'com',
      categoryLabel: place.categories.map((c) => getCategoryLabelById(c)).join(' · '),
      dishes: place.mainDishes,
      mustTry: place.mustTry,
      priceText: place.priceText,
      priceUnitLabel: `/ ${unit.shortUnit}`,
      minPriceVnd: place.minPriceVnd,
      maxPriceVnd: place.maxPriceVnd,
      taste: place.taste,
      parking: place.parking,
      locationType: place.locationType,
      streetVendorType:
        level === 'level_c_landmark_or_area_matched' ? 'scheduled_mobile_cart' : 'fixed_address',
      precisionLevel:
        level === 'level_c_landmark_or_area_matched'
          ? 'expected_area_text_only'
          : level === 'level_b_address_matched'
          ? 'estimated_address'
          : level === 'level_a_online_matched_venue'
          ? 'estimated_address'
          : 'missing_coordinates',
      precisionLabel: `${levelMeta.shortLabel} · Chưa khảo sát thực địa`,
      streetName: enr?.normalizedAddress ?? place.address,
      oldStreetAliases: [],
      photoKey: place.photoKey,
      sellingPoints: [
        {
          pointId: `${place.id}-ref`,
          label: levelMeta.badgeLabel,
          addressLabel: enr?.normalizedAddress ?? place.address,
          landmarkHint: enr?.landmarkLabel
            ? `${enr.landmarkLabel} (mốc tham khảo OSM)`
            : place.address,
          coords,
          slots: ['morning', 'lunch', 'afternoon', 'evening'],
          expectedHoursLabel: 'Chưa xác minh khung giờ bán thực địa (Hồ sơ ứng viên nội bộ)',
          zoneId: placeZoneId,
        },
      ],
      activityStatusLabel: 'Vị trí tham khảo từ nguồn trực tuyến · Chưa khảo sát thực địa',
      freshnessLabel: enr
        ? `Đối chiếu nguồn ${enr.sourceLicense} · ${enr.reviewStatus}`
        : 'Chưa đối chiếu vị trí',
    };

    output.push({
      fixture: syntheticAdapterFixture,
      activePoint: syntheticAdapterFixture.sellingPoints[0],
      distanceMeters,
      hasValidMapCoordinates: hasApprovedPin,
      isExpectedAreaPolygon: false,
      excludedFromMapReason,
      candidatePlace: place,
      enrichment: enr,
      matchLevelCode: levelMeta.shortCode,
    });
  }

  // Deterministic sort honoring Phase 2 SortOptionId
  if (filter.sortBy === 'price_asc') {
    output.sort(
      (a, b) =>
        a.fixture.minPriceVnd - b.fixture.minPriceVnd ||
        a.fixture.maxPriceVnd - b.fixture.maxPriceVnd
    );
  } else if (filter.sortBy === 'location_priority') {
    output.sort((a, b) => {
      const scoreA =
        (a.activePoint?.zoneId === 'ftu_d5_d2' ? 2 : 0) +
        (a.fixture.locationType === 'mat_tien' ? 1 : 0);
      const scoreB =
        (b.activePoint?.zoneId === 'ftu_d5_d2' ? 2 : 0) +
        (b.fixture.locationType === 'mat_tien' ? 1 : 0);
      if (scoreB !== scoreA) return scoreB - scoreA;
      return (a.distanceMeters ?? Infinity) - (b.distanceMeters ?? Infinity);
    });
  } else {
    // Default: Level A -> Level B w/ pin -> Level C -> Level B address-only -> Level D, then nearest straight-line
    const rankOf = (entry: EvaluatedMapFixture): number => {
      if (entry.matchLevelCode === 'A' && entry.hasValidMapCoordinates) return 0;
      if (entry.matchLevelCode === 'B' && entry.hasValidMapCoordinates) return 1;
      if (entry.matchLevelCode === 'C' && entry.hasValidMapCoordinates) return 2;
      if (entry.matchLevelCode === 'B') return 3;
      return 4;
    };
    output.sort((a, b) => {
      const rDiff = rankOf(a) - rankOf(b);
      if (rDiff !== 0) return rDiff;
      if (a.distanceMeters !== null && b.distanceMeters !== null) {
        return a.distanceMeters - b.distanceMeters;
      }
      return a.fixture.id.localeCompare(b.fixture.id);
    });
  }

  return output;
}

/**
 * Category visual encoding — combines distinct short glyph + color + marker shape
 * so users NEVER rely solely on color to distinguish food groups or vendor types (Section 05.C).
 */
export const CATEGORY_MARKER_META: Record<
  Exclude<Level1CategoryId, 'all'>,
  { shortCode: string; label: string; fill: string; textColor: string }
> = {
  com: { shortCode: 'C', label: 'Cơm', fill: '#D89C42', textColor: '#0D0B09' },
  bun_pho: { shortCode: 'B', label: 'Bún/Phở', fill: '#C8663E', textColor: '#FFF8EE' },
  chay: { shortCode: 'Ch', label: 'Chay', fill: '#2F855A', textColor: '#FFF8EE' },
  an_vat: { shortCode: 'V', label: 'Ăn vặt', fill: '#B53434', textColor: '#FFF8EE' },
  nuoc_uong: { shortCode: 'N', label: 'Nước', fill: '#2B7A8B', textColor: '#FFF8EE' },
  lau_nuong: { shortCode: 'L', label: 'Lẩu/Nướng', fill: '#9B4D2B', textColor: '#FFF8EE' },
};

const ENRICHED_LEVEL_MARKER_STYLE: Record<
  'A' | 'B' | 'C',
  { shortCode: string; fill: string; textColor: string; isLandmarkRef: boolean }
> = {
  A: { shortCode: 'A·Q', fill: '#2F855A', textColor: '#FFF8EE', isLandmarkRef: false },
  B: { shortCode: 'B·OSM', fill: '#D89C42', textColor: '#0D0B09', isLandmarkRef: false },
  C: { shortCode: 'C·Mốc', fill: '#C8663E', textColor: '#FFF8EE', isLandmarkRef: true },
};

/**
 * Returns all evaluated map entries sharing the exact same valid OSM/demo coordinate
 * (within 1e-6 degrees ~ 0.1m) as `target`. Enables selecting co-located vendors
 * at shared public landmarks WITHOUT fabricating fake offset GPS coordinates (DEF-G5D-03).
 */
export function getCoLocatedEntries(
  evaluated: readonly EvaluatedMapFixture[],
  target: EvaluatedMapFixture | null | undefined
): EvaluatedMapFixture[] {
  if (!target || !target.hasValidMapCoordinates || !target.activePoint?.coords) return [];
  const targetKey = `${target.activePoint.coords.lat.toFixed(6)},${target.activePoint.coords.lng.toFixed(6)}`;
  return evaluated.filter((entry) => {
    if (!entry.hasValidMapCoordinates || !entry.activePoint?.coords) return false;
    const key = `${entry.activePoint.coords.lat.toFixed(6)},${entry.activePoint.coords.lng.toFixed(6)}`;
    return key === targetKey;
  });
}

/**
 * Builds GeoJSON FeatureCollection for MapLibre GL JS point & cluster layers.
 * Strictly excludes missing, placeholder (0,0), Level D, and Level B address-only records from fixed pin layer.
 */
export function buildMapPointsGeoJson(
  evaluated: readonly EvaluatedMapFixture[],
  selectedFixtureId: string | null
) {
  // Pre-count vendors sharing the exact same real coordinate (e.g. shared public landmarks)
  const coordCountMap = new Map<string, number>();
  for (const entry of evaluated) {
    if (!entry.hasValidMapCoordinates || !entry.activePoint?.coords) continue;
    const key = `${entry.activePoint.coords.lat.toFixed(6)},${entry.activePoint.coords.lng.toFixed(6)}`;
    coordCountMap.set(key, (coordCountMap.get(key) ?? 0) + 1);
  }

  const features = [];
  for (const entry of evaluated) {
    if (!entry.hasValidMapCoordinates || !entry.activePoint?.coords) continue;
    const coordKey = `${entry.activePoint.coords.lat.toFixed(6)},${entry.activePoint.coords.lng.toFixed(6)}`;
    const coLocatedCount = coordCountMap.get(coordKey) ?? 1;

    // Real-world Internal Preview 127 layer uses distinct Level A/B/C badges & colors (non-color-only)
    if (entry.enrichment && entry.matchLevelCode && entry.matchLevelCode !== 'D') {
      const style = ENRICHED_LEVEL_MARKER_STYLE[entry.matchLevelCode];
      const displayCode =
        coLocatedCount > 1 ? `Mốc·${coLocatedCount}` : style.shortCode;
      features.push({
        type: 'Feature' as const,
        id: entry.fixture.id,
        geometry: {
          type: 'Point' as const,
          coordinates: [entry.activePoint.coords.lng, entry.activePoint.coords.lat],
        },
        properties: {
          fixtureId: entry.fixture.id,
          name: entry.fixture.name,
          shortCode: displayCode,
          coLocatedCount,
          category: entry.fixture.primaryCategory,
          fillColor: style.fill,
          textColor: style.textColor,
          vendorKind: entry.enrichment.locationMatchLevel,
          isAreaCenter: false,
          isMobileOrMulti: style.isLandmarkRef || coLocatedCount > 1,
          isSelected: entry.fixture.id === selectedFixtureId,
          priceShort: `${Math.round(entry.fixture.minPriceVnd / 1000)}k`,
        },
      });
      continue;
    }

    // Synthetic Demo Map Fixtures (Public Demo Mode)
    const isAreaCenter = entry.isExpectedAreaPolygon;
    const catMeta = CATEGORY_MARKER_META[entry.fixture.primaryCategory];
    const isMobileOrMulti =
      entry.fixture.streetVendorType === 'scheduled_mobile_cart' ||
      entry.fixture.streetVendorType === 'multi_location_vendor';

    features.push({
      type: 'Feature' as const,
      id: entry.fixture.id,
      geometry: {
        type: 'Point' as const,
        coordinates: [entry.activePoint.coords.lng, entry.activePoint.coords.lat],
      },
      properties: {
        fixtureId: entry.fixture.id,
        name: entry.fixture.name,
        shortCode: isAreaCenter ? 'VÙNG' : isMobileOrMulti ? 'XE' : catMeta.shortCode,
        category: entry.fixture.primaryCategory,
        fillColor: catMeta.fill,
        textColor: catMeta.textColor,
        vendorKind: entry.fixture.streetVendorType,
        isAreaCenter,
        isMobileOrMulti,
        isSelected: entry.fixture.id === selectedFixtureId,
        priceShort: `${Math.round(entry.fixture.minPriceVnd / 1000)}k`,
      },
    });
  }

  return {
    type: 'FeatureCollection' as const,
    features,
  };
}

/**
 * Builds GeoJSON FeatureCollection for geographic Expected Area polygons (e.g. street-vendor corridors).
 * ONLY renders polygons when explicit geometric ring data exists — never invents polygons from text.
 */
export function buildExpectedAreasGeoJson(
  evaluated: readonly EvaluatedMapFixture[],
  selectedFixtureId: string | null
) {
  const features = [];
  for (const entry of evaluated) {
    if (!entry.isExpectedAreaPolygon || !entry.activePoint?.areaPolygonRing) continue;
    features.push({
      type: 'Feature' as const,
      id: `${entry.fixture.id}-area`,
      geometry: {
        type: 'Polygon' as const,
        coordinates: [entry.activePoint.areaPolygonRing.map((pair) => [pair[0], pair[1]])],
      },
      properties: {
        fixtureId: entry.fixture.id,
        name: entry.fixture.name,
        label: entry.activePoint.label,
        isSelected: entry.fixture.id === selectedFixtureId,
      },
    });
  }

  return {
    type: 'FeatureCollection' as const,
    features,
  };
}

/**
 * Transforms an OpenFreeMap Positron style JSON into GÓC ĂN NGON's bespoke
 * Contemporary Saigon Dark Editorial vector palette while preserving
 * high street-label readability and mandatory OpenFreeMap/OSM attribution.
 */
export function applyContemporarySaigonMapTheme<T extends Record<string, unknown>>(
  rawStyle: T
): T {
  const cloned = JSON.parse(JSON.stringify(rawStyle)) as Record<string, unknown>;
  const layers = Array.isArray(cloned.layers)
    ? (cloned.layers as Array<Record<string, unknown>>)
    : [];

  for (const layer of layers) {
    const id = String(layer.id ?? '').toLowerCase();
    const type = String(layer.type ?? '').toLowerCase();
    const paint = (layer.paint ?? {}) as Record<string, unknown>;

    if (type === 'background') {
      paint['background-color'] = '#13100D';
    } else if (type === 'fill') {
      if (id.includes('water')) {
        paint['fill-color'] = '#11222A';
      } else if (id.includes('park') || id.includes('green') || id.includes('wood') || id.includes('grass')) {
        paint['fill-color'] = '#16251D';
      } else if (id.includes('building')) {
        paint['fill-color'] = '#1E1914';
        paint['fill-outline-color'] = '#2C251E';
      } else if (id.includes('landuse') || id.includes('landcover') || id.includes('residential')) {
        paint['fill-color'] = '#171310';
      }
    } else if (type === 'line') {
      if (id.includes('waterway')) {
        paint['line-color'] = '#17303B';
      } else if (id.includes('motorway') || id.includes('trunk')) {
        paint['line-color'] = '#7C5A2B';
      } else if (id.includes('primary') || id.includes('secondary')) {
        paint['line-color'] = '#4E3E2A';
      } else if (id.includes('road') || id.includes('street') || id.includes('highway') || id.includes('path')) {
        if (id.includes('casing')) {
          paint['line-color'] = '#0D0B09';
        } else {
          paint['line-color'] = '#2E261E';
        }
      } else if (id.includes('boundary')) {
        paint['line-color'] = '#4A3F32';
      }
    } else if (type === 'symbol') {
      // Prioritize razor-sharp Vietnamese street and neighborhood readability
      if (id.includes('water')) {
        paint['text-color'] = '#7FA8B8';
        paint['text-halo-color'] = '#0D181E';
        paint['text-halo-width'] = 1.4;
      } else if (id.includes('place') || id.includes('city') || id.includes('town') || id.includes('suburb') || id.includes('neighbourhood')) {
        paint['text-color'] = '#E8C689';
        paint['text-halo-color'] = '#0D0B09';
        paint['text-halo-width'] = 1.8;
      } else {
        paint['text-color'] = '#EFE5D6';
        paint['text-halo-color'] = '#0D0B09';
        paint['text-halo-width'] = 1.6;
      }
    }

    layer.paint = paint;
  }

  return cloned as T;
}

/**
 * Detects browser WebGL availability safely (supports ?forceNoWebgl=1 for deterministic QA testing).
 */
export function detectWebGLSupport(searchString = ''): boolean {
  if (searchString.includes('forceNoWebgl=1')) {
    return false;
  }
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return false;
  }
  try {
    const canvas = document.createElement('canvas');
    const gl =
      canvas.getContext('webgl2') ||
      canvas.getContext('webgl') ||
      canvas.getContext('experimental-webgl');
    return Boolean(gl);
  } catch {
    return false;
  }
}

/**
 * Pure performance benchmark for 30 / 100 / 300 / 1,000 synthetic points (Section 11).
 * Measures GeoJSON generation, viewport spatial filtering, and Haversine sorting overhead.
 */
export function runClientSpatialBenchmark(count: 30 | 100 | 300 | 1000): MapBenchmarkResult {
  const points = generateSyntheticBenchmarkPoints(count);
  const defaultBounds: GeoBounds = {
    north: 10.818,
    south: 10.796,
    east: 106.725,
    west: 106.698,
  };

  const t0 = performance.now();
  const geoJsonFeatures = points.map((pt) => ({
    type: 'Feature' as const,
    geometry: { type: 'Point' as const, coordinates: [pt.coords.lng, pt.coords.lat] },
    properties: { id: pt.id, category: pt.category, price: pt.minPriceVnd },
  }));
  const t1 = performance.now();

  const inside = points.filter((pt) => isPointInsideBounds(pt.coords, defaultBounds));
  const t2 = performance.now();

  const sorted = inside
    .map((pt) => ({
      id: pt.id,
      dist: computeStraightLineDistanceMeters(FTU_CSII_LANDMARK.coords, pt.coords) ?? Infinity,
    }))
    .sort((a, b) => a.dist - b.dist);
  const t3 = performance.now();

  // Touch outputs so JS engine never dead-code eliminates
  const pointsInsideDefaultView = geoJsonFeatures.length > 0 ? sorted.length : 0;

  return {
    pointCount: count,
    geoJsonBuildMs: Number((t1 - t0).toFixed(3)),
    boundsFilterMs: Number((t2 - t1).toFixed(3)),
    distanceSortMs: Number((t3 - t2).toFixed(3)),
    totalPipelineMs: Number((t3 - t0).toFixed(3)),
    pointsInsideDefaultView,
  };
}
