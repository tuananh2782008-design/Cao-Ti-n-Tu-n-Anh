import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildGoogleMapsAddressDirectionsUrl,
  buildGoogleMapsCoordinateDirectionsUrl,
  buildGoogleMapsLandmarkDirectionsUrl,
  buildGoogleMapsPlaceIdDirectionsUrl,
  buildGoogleMapsSearchUrl,
  canNavigateInInternalDemo,
  canNavigateInRealPilot,
  canSearchExternalMap,
  isSafeGoogleMapsUrl,
  resolveVendorNavigationAction,
} from './google-maps-url-builder';
import {
  BINH_THANH_BBOX,
  getLocationMatchLevelMeta,
  validateEnrichedCoordinate,
  type LocationEnrichmentPublicView,
} from './location-enrichment-types';
import {
  buildMapPointsGeoJson,
  evaluateInternalCandidateMapItems,
  getCoLocatedEntries,
} from './map-engine-adapter';
import { INITIAL_BINH_THANH_FILTER, type BinhThanhPlace } from './binh-thanh-catalog';
import { FTU_CSII_LANDMARK } from './map-data-policy';

function makeBaseEnrichment(
  overrides: Partial<LocationEnrichmentPublicView> = {}
): LocationEnrichmentPublicView {
  return {
    vendorId: 'bt-033',
    originalAddress: '118 Phan Văn Trị',
    normalizedAddress: '118 Phan Văn Trị, Quận Bình Thạnh, TP. Hồ Chí Minh',
    latitude: 10.811541,
    longitude: 106.696202,
    locationMatchLevel: 'level_a_online_matched_venue',
    geocodingProvider: 'osm_overpass_odbl',
    locationSourceType: 'osm_way_poi',
    locationSourceUrl: 'https://www.openstreetmap.org/way/1466439116',
    sourceLicense: 'ODbL-1.0',
    matchedAt: '2026-11-30T00:00:00.000Z',
    lastCheckedAt: '2026-11-30T00:00:00.000Z',
    reviewStatus: 'auto_matched',
    reviewNotes: 'Khớp POI thực tế trên OpenStreetMap.',
    fieldVerified: false,
    mapDisplayAllowed: true,
    navigationTargetType: 'coordinate_dir',
    navigationTarget: '10.811541,106.696202',
    landmarkLabel: null,
    googlePlaceId: null,
    externalSearchQuery: 'Bún Bò Huế Kim Hương 118 Phan Văn Trị Bình Thạnh TP.HCM',
    coordinateRejectedReason: null,
    ...overrides,
  };
}

test('Google Maps URL Builders: official api=1 format, Vietnamese diacritics, special symbols & zero origin GPS leak', () => {
  // 1. Search URL
  const searchUrl = buildGoogleMapsSearchUrl(
    'Bánh Tráng Trộn & Trà Sữa – Hẻm 168/19 Nguyễn Gia Trí (D2), Bình Thạnh'
  );
  assert.ok(searchUrl);
  assert.ok(isSafeGoogleMapsUrl(searchUrl));
  const parsedSearch = new URL(searchUrl);
  assert.equal(parsedSearch.origin, 'https://www.google.com');
  assert.equal(parsedSearch.pathname, '/maps/search/');
  assert.equal(parsedSearch.searchParams.get('api'), '1');
  assert.equal(
    parsedSearch.searchParams.get('query'),
    'Bánh Tráng Trộn & Trà Sữa – Hẻm 168/19 Nguyễn Gia Trí (D2), Bình Thạnh'
  );
  assert.equal(parsedSearch.searchParams.has('origin'), false);

  // Search URL with legitimate placeId
  const searchWithPlace = buildGoogleMapsSearchUrl('Bún Bò Huế Kim Hương', {
    placeId: 'ChIJN1t_tDeuEmsRUsoyG83frY4',
  });
  assert.ok(searchWithPlace);
  assert.equal(
    new URL(searchWithPlace).searchParams.get('query_place_id'),
    'ChIJN1t_tDeuEmsRUsoyG83frY4'
  );

  // 2. Address Directions URL
  const addrUrl = buildGoogleMapsAddressDirectionsUrl(
    '118 Phan Văn Trị, Quận Bình Thạnh, TP. Hồ Chí Minh',
    { travelMode: 'walking' }
  );
  assert.ok(addrUrl);
  assert.ok(isSafeGoogleMapsUrl(addrUrl));
  const parsedAddr = new URL(addrUrl);
  assert.equal(parsedAddr.pathname, '/maps/dir/');
  assert.equal(parsedAddr.searchParams.get('api'), '1');
  assert.equal(
    parsedAddr.searchParams.get('destination'),
    '118 Phan Văn Trị, Quận Bình Thạnh, TP. Hồ Chí Minh'
  );
  assert.equal(parsedAddr.searchParams.get('travelmode'), 'walking');
  assert.equal(parsedAddr.searchParams.has('origin'), false);

  // 3. Coordinate Directions URL
  const coordUrl = buildGoogleMapsCoordinateDirectionsUrl(
    { lat: 10.811541, lng: 106.696202 },
    { travelMode: 'driving', requireBinhThanhBounds: true }
  );
  assert.ok(coordUrl);
  assert.equal(
    new URL(coordUrl).searchParams.get('destination'),
    '10.811541,106.696202'
  );
  // Rejects (0,0) and out-of-Bình-Thạnh coordinates
  assert.equal(buildGoogleMapsCoordinateDirectionsUrl({ lat: 0, lng: 0 }), null);
  assert.equal(
    buildGoogleMapsCoordinateDirectionsUrl(
      { lat: 21.0285, lng: 105.8542 },
      { requireBinhThanhBounds: true }
    ),
    null
  );

  // 4. Place ID Directions URL
  const placeDirUrl = buildGoogleMapsPlaceIdDirectionsUrl(
    'Bún Bò Huế Kim Hương, 118 Phan Văn Trị',
    'ChIJN1t_tDeuEmsRUsoyG83frY4',
    { travelMode: 'bicycling' }
  );
  assert.ok(placeDirUrl);
  assert.equal(
    new URL(placeDirUrl).searchParams.get('destination_place_id'),
    'ChIJN1t_tDeuEmsRUsoyG83frY4'
  );
  assert.equal(buildGoogleMapsPlaceIdDirectionsUrl('Quán X', 'bad'), null);

  // 5. Landmark Directions URL (both string and coordinate forms)
  const lmCoordUrl = buildGoogleMapsLandmarkDirectionsUrl(
    { lat: 10.80614, lng: 106.71306 },
    { requireBinhThanhBounds: true }
  );
  assert.ok(lmCoordUrl);
  assert.ok(isSafeGoogleMapsUrl(lmCoordUrl));

  const lmTextUrl = buildGoogleMapsLandmarkDirectionsUrl(
    'Đầu Hẻm 168 Nguyễn Gia Trí, Bình Thạnh, TP. Hồ Chí Minh'
  );
  assert.ok(lmTextUrl);
  assert.ok(isSafeGoogleMapsUrl(lmTextUrl));
});

test('Google Maps URL Security Guard (isSafeGoogleMapsUrl): blocks open redirects, javascript/http, invalid travelmode, >2048 chars & origin GPS', () => {
  assert.equal(isSafeGoogleMapsUrl('javascript:alert(1)'), false);
  assert.equal(isSafeGoogleMapsUrl('data:text/html,<script>alert(1)</script>'), false);
  assert.equal(
    isSafeGoogleMapsUrl('http://www.google.com/maps/search/?api=1&query=abc'),
    false
  );
  assert.equal(
    isSafeGoogleMapsUrl('https://evil.example.com/maps/search/?api=1&query=abc'),
    false
  );
  assert.equal(
    isSafeGoogleMapsUrl('https://www.google.com/url?q=https://evil.com'),
    false
  );
  assert.equal(
    isSafeGoogleMapsUrl(
      'https://www.google.com/maps/dir/?api=1&origin=10.80,106.71&destination=10.81,106.70'
    ),
    false
  );
  assert.equal(
    isSafeGoogleMapsUrl(
      'https://www.google.com/maps/dir/?api=1&destination=abc&travelmode=helicopter'
    ),
    false
  );
  assert.equal(
    isSafeGoogleMapsUrl(
      `https://www.google.com/maps/search/?api=1&query=${'a'.repeat(2100)}`
    ),
    false
  );
  assert.equal(
    isSafeGoogleMapsUrl('https://www.google.com/maps/search/?query=missing_api_param'),
    false
  );
});

test('Split Navigation Policy (D38 + D14): Public Demo blocked cleanly, Internal Preview Levels A/B/C/D distinct, Real Pilot D14 preserved', () => {
  // 1. Public Demo Mode -> blocked, clean copy, NEVER mentions "Tắt theo D14"
  const pubDemo = resolveVendorNavigationAction({
    isInternalPreviewActive: false,
    isSimulatedDemo: true,
    vendorName: 'Cơm Tấm Mô Phỏng',
    rawAddress: 'Đường D5 (mô phỏng)',
  });
  assert.equal(pubDemo.scope, 'public_demo');
  assert.equal(pubDemo.allowed, false);
  assert.equal(pubDemo.url, null);
  assert.equal(pubDemo.buttonLabel.includes('D14'), false);

  // 2. Unauthorized Internal Preview candidate -> blocked
  const unauthCandidate = canNavigateInInternalDemo({
    isInternalPreviewActive: false,
    isSimulatedDemo: false,
    vendorName: 'Bún Bò Huế Kim Hương',
    rawAddress: '118 Phan Văn Trị',
    enrichment: makeBaseEnrichment(),
  });
  assert.equal(unauthCandidate.allowed, false);
  assert.equal(unauthCandidate.url, null);

  // 3. Authorized Internal Preview — Level A (Matched Venue)
  const levelA = resolveVendorNavigationAction({
    isInternalPreviewActive: true,
    isSimulatedDemo: false,
    vendorName: 'Bún Bò Huế Kim Hương',
    rawAddress: '118 Phan Văn Trị',
    enrichment: makeBaseEnrichment(),
  });
  assert.equal(levelA.scope, 'internal_preview');
  assert.equal(levelA.allowed, true);
  assert.equal(levelA.actionKind, 'directions');
  assert.equal(levelA.buttonLabel, 'Chỉ đường Google Maps');
  assert.equal(levelA.targetType, 'coordinate_dir');
  assert.ok(levelA.url && isSafeGoogleMapsUrl(levelA.url));
  assert.ok(levelA.secondarySearchUrl && isSafeGoogleMapsUrl(levelA.secondarySearchUrl));

  // 4. Authorized Internal Preview — Level B (Address-only without OSM pin)
  const levelBAddr = resolveVendorNavigationAction({
    isInternalPreviewActive: true,
    isSimulatedDemo: false,
    vendorName: 'Cơm Chay Diệu Hương',
    rawAddress: '149 Đường D5',
    enrichment: makeBaseEnrichment({
      vendorId: 'bt-001',
      locationMatchLevel: 'level_b_address_matched',
      latitude: null,
      longitude: null,
      mapDisplayAllowed: false,
      navigationTargetType: 'address_dir',
      normalizedAddress: '149 Đường D5, Quận Bình Thạnh, TP. Hồ Chí Minh',
      sourceLicense: 'none',
    }),
  });
  assert.equal(levelBAddr.allowed, true);
  assert.equal(levelBAddr.actionKind, 'directions');
  assert.equal(levelBAddr.buttonLabel, 'Chỉ đường đến địa chỉ');
  assert.equal(levelBAddr.targetType, 'address_dir');
  assert.ok(levelBAddr.url && new URL(levelBAddr.url).searchParams.get('destination')?.includes('149'));

  // 5. Authorized Internal Preview — Level C (Landmark / Street Vendor)
  const levelC = resolveVendorNavigationAction({
    isInternalPreviewActive: true,
    isSimulatedDemo: false,
    vendorName: 'Bánh tráng trộn cô Năm',
    rawAddress: 'Cổng trường Ngoại thương CS2',
    enrichment: makeBaseEnrichment({
      vendorId: 'bt-078',
      locationMatchLevel: 'level_c_landmark_or_area_matched',
      latitude: 10.80614,
      longitude: 106.71306,
      mapDisplayAllowed: true,
      navigationTargetType: 'landmark_dir',
      landmarkLabel: 'Trường Đại học Ngoại thương Cơ sở II (Cổng D5)',
    }),
  });
  assert.equal(levelC.allowed, true);
  assert.equal(levelC.actionKind, 'directions');
  assert.equal(levelC.buttonLabel, 'Chỉ đường đến mốc nhận diện');
  assert.equal(levelC.targetType, 'landmark_dir');
  assert.match(levelC.helperNote, /không phải vị trí xe đẩy/i);

  // 6. Authorized Internal Preview — Level D (Duplicate review / Unresolved -> Search ONLY)
  const levelD = resolveVendorNavigationAction({
    isInternalPreviewActive: true,
    isSimulatedDemo: false,
    vendorName: 'Bún Bò Huế Kim Hương',
    rawAddress: '82 Hoàng Hoa Thám',
    enrichment: makeBaseEnrichment({
      vendorId: 'bt-035',
      locationMatchLevel: 'level_d_unresolved_or_review_required',
      latitude: null,
      longitude: null,
      mapDisplayAllowed: false,
      navigationTargetType: 'search_only',
      reviewStatus: 'needs_review',
      isDuplicateReview: true,
    }),
  });
  assert.equal(levelD.allowed, true);
  assert.equal(levelD.actionKind, 'search');
  assert.equal(levelD.buttonLabel, 'Tìm quán trên Google Maps');
  assert.equal(levelD.targetType, 'search_only');
  assert.ok(levelD.url && new URL(levelD.url).pathname === '/maps/search/');

  // 7. Zero-result local search fallback
  const zeroSearch = canSearchExternalMap({
    query: 'Bánh canh cua hẻm D2 Bình Thạnh',
    isSimulatedDemo: false,
    allowZeroResultFallback: true,
  });
  assert.equal(zeroSearch.allowed, true);
  assert.equal(zeroSearch.buttonLabel, 'Tìm địa điểm này trên Google Maps');
  assert.ok(zeroSearch.url && isSafeGoogleMapsUrl(zeroSearch.url));

  // Synthetic demo search without zero-result fallback is blocked
  const blockedDemoSearch = canSearchExternalMap({
    query: 'Quán mô phỏng',
    isSimulatedDemo: true,
    allowZeroResultFallback: false,
  });
  assert.equal(blockedDemoSearch.allowed, false);

  // 8. Real Pilot D14 preserved untouched (blocks unverified / kill-switch, allows only verified_point in live pilot)
  const pilotBlocked = canNavigateInRealPilot({
    precisionLevel: 'estimated_address',
    coords: { lat: 10.80612, lng: 106.71305 },
    isSimulatedDemo: false,
    publishedEligible: true,
    appDataMode: 'production',
    enableRealPilot: true,
    pilotKillSwitch: false,
  });
  assert.equal(pilotBlocked.allowed, false);

  const pilotAllowed = canNavigateInRealPilot({
    precisionLevel: 'verified_point',
    coords: { lat: 10.80612, lng: 106.71305 },
    isSimulatedDemo: false,
    publishedEligible: true,
    appDataMode: 'production',
    enableRealPilot: true,
    pilotKillSwitch: false,
    verificationEvidenceValid: true,
    isSuspendedOrExpired: false,
  });
  assert.equal(pilotAllowed.allowed, true);
  assert.ok(pilotAllowed.liveUrl && isSafeGoogleMapsUrl(pilotAllowed.liveUrl));
});

test('Coordinate Validation Guard (validateEnrichedCoordinate): rejects null, NaN, (0,0), swapped, out-of-Bình-Thạnh & forbidden providers/licenses', () => {
  assert.equal(validateEnrichedCoordinate({ latitude: null, longitude: null }).valid, false);
  assert.equal(validateEnrichedCoordinate({ latitude: Number.NaN, longitude: 106.71 }).valid, false);
  assert.equal(validateEnrichedCoordinate({ latitude: 0, longitude: 0 }).reason, 'PLACEHOLDER_ZERO_COORDINATE');
  assert.equal(validateEnrichedCoordinate({ latitude: 0.01, longitude: -0.01 }).reason, 'PLACEHOLDER_ZERO_COORDINATE');
  assert.equal(
    validateEnrichedCoordinate({ latitude: 106.71, longitude: 10.80 }).reason,
    'OUT_OF_WGS84_BOUNDS_OR_SWAPPED'
  );
  assert.equal(
    validateEnrichedCoordinate({ latitude: 10.77, longitude: 106.70 }).reason,
    'OUTSIDE_BINH_THANH_BOUNDS'
  );
  assert.equal(
    validateEnrichedCoordinate({
      latitude: (BINH_THANH_BBOX.minLat + BINH_THANH_BBOX.maxLat) / 2,
      longitude: (BINH_THANH_BBOX.minLng + BINH_THANH_BBOX.maxLng) / 2,
      geocodingProvider: 'google_geocoding',
      sourceLicense: 'ODbL-1.0',
    }).reason,
    'FORBIDDEN_PROVIDER_FOR_MAPLIBRE'
  );
  assert.equal(
    validateEnrichedCoordinate({
      latitude: 10.80614,
      longitude: 106.71306,
      geocodingProvider: 'osm_overpass_odbl',
      sourceLicense: 'proprietary_scraped',
    }).reason,
    'UNLICENSED_OR_FORBIDDEN_DISPLAY_SOURCE'
  );
  assert.equal(
    validateEnrichedCoordinate({
      latitude: 10.811541,
      longitude: 106.696202,
      geocodingProvider: 'osm_overpass_odbl',
      sourceLicense: 'ODbL-1.0',
    }).valid,
    true
  );
});

test('Map Engine Adapter (evaluateInternalCandidateMapItems & buildMapPointsGeoJson): plots only legal A/B-pin/C markers, zero fabricated or Level D pins', () => {
  const samplePlaces: BinhThanhPlace[] = [
    {
      id: 'bt-033',
      slug: 'bun-bo-hue-kim-huong',
      name: 'Bún Bò Huế Kim Hương',
      rawCategory: 'Bún/Phở',
      categories: ['bun_pho'],
      subcategories: ['bun'],
      mainDishes: 'Bún bò Huế',
      mustTry: 'Bún bò đặc biệt',
      priceText: '40k - 55k',
      minPriceVnd: 40000,
      maxPriceVnd: 55000,
      address: '118 Phan Văn Trị',
      locationType: 'mat_tien',
      parking: 'Rộng',
      taste: 'Hài hòa',
      photoKey: 'bun_pho',
      isNearCampusCenter: false,
      locationEnrichment: makeBaseEnrichment(),
    },
    {
      id: 'bt-001',
      slug: 'com-chay-dieu-huong',
      name: 'Cơm Chay Diệu Hương',
      rawCategory: 'Chay',
      categories: ['chay', 'com'],
      subcategories: ['com_chay'],
      mainDishes: 'Cơm chay',
      mustTry: 'Cơm chay thập cẩm',
      priceText: '25k - 35k',
      minPriceVnd: 25000,
      maxPriceVnd: 35000,
      address: '149 Đường D5',
      locationType: 'mat_tien',
      parking: 'Hẹp',
      taste: 'Hài hòa',
      photoKey: 'chay',
      isNearCampusCenter: true,
      locationEnrichment: makeBaseEnrichment({
        vendorId: 'bt-001',
        locationMatchLevel: 'level_b_address_matched',
        latitude: null,
        longitude: null,
        mapDisplayAllowed: false,
        navigationTargetType: 'address_dir',
        sourceLicense: 'none',
      }),
    },
    {
      id: 'bt-078',
      slug: 'banh-trang-tron-co-nam',
      name: 'Bánh tráng trộn cô Năm',
      rawCategory: 'Ăn vặt',
      categories: ['an_vat'],
      subcategories: ['an_vat_khac'],
      mainDishes: 'Bánh tráng trộn',
      mustTry: 'Bánh tráng bò khô',
      priceText: '20k - 25k',
      minPriceVnd: 20000,
      maxPriceVnd: 25000,
      address: 'Cổng trường Ngoại thương CS2',
      locationType: 'mat_tien',
      parking: 'Không có',
      taste: 'Thiên mặn',
      photoKey: 'an_vat',
      isNearCampusCenter: true,
      locationEnrichment: makeBaseEnrichment({
        vendorId: 'bt-078',
        locationMatchLevel: 'level_c_landmark_or_area_matched',
        latitude: 10.80614,
        longitude: 106.71306,
        mapDisplayAllowed: true,
        navigationTargetType: 'landmark_dir',
        landmarkLabel: 'Cổng FTU CSII',
      }),
    },
    {
      id: 'bt-035',
      slug: 'bun-bo-hue-kim-huong-2',
      name: 'Bún Bò Huế Kim Hương',
      rawCategory: 'Bún/Phở',
      categories: ['bun_pho'],
      subcategories: ['bun'],
      mainDishes: 'Bún bò Huế',
      mustTry: 'Bún bò tái nạm',
      priceText: '40k - 55k',
      minPriceVnd: 40000,
      maxPriceVnd: 55000,
      address: '82 Hoàng Hoa Thám',
      locationType: 'mat_tien',
      parking: 'Hẹp',
      taste: 'Hài hòa',
      photoKey: 'bun_pho',
      isNearCampusCenter: false,
      locationEnrichment: makeBaseEnrichment({
        vendorId: 'bt-035',
        locationMatchLevel: 'level_d_unresolved_or_review_required',
        latitude: null,
        longitude: null,
        mapDisplayAllowed: false,
        navigationTargetType: 'search_only',
        reviewStatus: 'needs_review',
        isDuplicateReview: true,
        sourceLicense: 'none',
      }),
    },
  ];

  const evaluated = evaluateInternalCandidateMapItems(samplePlaces, {
    filter: INITIAL_BINH_THANH_FILTER,
    zoneId: 'all',
    timeSlot: 'all',
    maxDistanceMeters: null,
    referenceOrigin: FTU_CSII_LANDMARK.coords,
    searchAreaBounds: null,
  });

  // All 4 remain visible in synchronized list (zero drops!)
  assert.equal(evaluated.length, 4);

  const byId = Object.fromEntries(evaluated.map((e) => [e.fixture.id, e]));
  assert.equal(byId['bt-033'].hasValidMapCoordinates, true);
  assert.equal(byId['bt-033'].matchLevelCode, 'A');
  assert.equal(byId['bt-078'].hasValidMapCoordinates, true);
  assert.equal(byId['bt-078'].matchLevelCode, 'C');
  // Address-only Level B and Level D MUST NOT get fake pins
  assert.equal(byId['bt-001'].hasValidMapCoordinates, false);
  assert.equal(byId['bt-035'].hasValidMapCoordinates, false);

  const geoJson = buildMapPointsGeoJson(evaluated, 'bt-033');
  assert.equal(geoJson.features.length, 2);
  const codes = geoJson.features.map((f) => f.properties.shortCode).sort();
  assert.deepEqual(codes, [
    getLocationMatchLevelMeta('level_a_online_matched_venue').pinBadge,
    getLocationMatchLevelMeta('level_c_landmark_or_area_matched').pinBadge,
  ]);
  // Confirm Level D is completely absent from GeoJSON pins
  assert.equal(
    geoJson.features.some((f) => f.properties.fixtureId === 'bt-035'),
    false
  );
});

test('G5D DEF-G5D-03 & DEF-G5D-04: Shared Landmark coLocatedCount (zero fake offset GPS) & Level B1 vs B2 distinction', () => {
  const sharedPlaces: BinhThanhPlace[] = [
    {
      id: 'bt-081',
      slug: 'com-ga-thanh-da',
      name: 'Cơm Gà Thanh Đa',
      rawCategory: 'Cơm',
      categories: ['com'],
      subcategories: ['com_ga'],
      mainDishes: 'Cơm gà',
      mustTry: 'Cơm gà xối mỡ',
      priceText: '30k - 40k',
      minPriceVnd: 30000,
      maxPriceVnd: 40000,
      address: 'Quanh chợ Thanh Đa',
      locationType: 'mat_tien',
      parking: 'Hẹp',
      taste: 'Hài hòa',
      photoKey: 'com',
      isNearCampusCenter: false,
      locationEnrichment: makeBaseEnrichment({
        vendorId: 'bt-081',
        locationMatchLevel: 'level_c_landmark_or_area_matched',
        latitude: 10.816717,
        longitude: 106.719778,
        mapDisplayAllowed: true,
        navigationTargetType: 'landmark_dir',
        landmarkLabel: 'Chợ Thanh Đa – Cư xá Thanh Đa',
      }),
    },
    {
      id: 'bt-086',
      slug: 'com-phan-thanh-da',
      name: 'Cơm Phần Thanh Đa',
      rawCategory: 'Cơm',
      categories: ['com'],
      subcategories: ['com_phan'],
      mainDishes: 'Cơm phần',
      mustTry: null,
      priceText: '25k - 35k',
      minPriceVnd: 25000,
      maxPriceVnd: 35000,
      address: 'Gần chợ Thanh Đa',
      locationType: 'trong_hem',
      parking: 'Không có',
      taste: 'Hài hòa',
      photoKey: 'com',
      isNearCampusCenter: false,
      locationEnrichment: makeBaseEnrichment({
        vendorId: 'bt-086',
        locationMatchLevel: 'level_c_landmark_or_area_matched',
        latitude: 10.816717,
        longitude: 106.719778,
        mapDisplayAllowed: true,
        navigationTargetType: 'landmark_dir',
        landmarkLabel: 'Chợ Thanh Đa – Cư xá Thanh Đa',
      }),
    },
  ];

  const evaluated = evaluateInternalCandidateMapItems(sharedPlaces, {
    filter: INITIAL_BINH_THANH_FILTER,
    zoneId: 'all',
    timeSlot: 'all',
    maxDistanceMeters: null,
    referenceOrigin: FTU_CSII_LANDMARK.coords,
    searchAreaBounds: null,
  });

  const coLocated = getCoLocatedEntries(evaluated, evaluated[0]);
  assert.equal(coLocated.length, 2);

  const geo = buildMapPointsGeoJson(evaluated, 'bt-081');
  assert.equal(geo.features.length, 2);
  // Zero fake offset GPS: both keep exact identical OSM coordinates
  assert.deepEqual(geo.features[0].geometry.coordinates, geo.features[1].geometry.coordinates);
  assert.equal(geo.features[0].properties.coLocatedCount, 2);
  assert.equal(geo.features[0].properties.shortCode, 'Mốc·2');

  // Level B1 (OSM pin) vs Level B2 (normalized source address only)
  const b1 = resolveVendorNavigationAction({
    isInternalPreviewActive: true,
    isSimulatedDemo: false,
    vendorName: 'Bếp Chay & Cafe NHÀ MẤY DÌ',
    rawAddress: '80 Xô Viết Nghệ Tĩnh',
    enrichment: makeBaseEnrichment({
      vendorId: 'bt-008',
      locationMatchLevel: 'level_b_address_matched',
      latitude: 10.795509,
      longitude: 106.710097,
      mapDisplayAllowed: true,
      navigationTargetType: 'coordinate_dir',
      sourceLicense: 'ODbL-1.0',
    }),
  });
  const b2 = resolveVendorNavigationAction({
    isInternalPreviewActive: true,
    isSimulatedDemo: false,
    vendorName: 'Quán Hải Sản Hùng',
    rawAddress: '17 Đ. Phan Văn Trị, Bình Thạnh',
    enrichment: makeBaseEnrichment({
      vendorId: 'bt-061',
      locationMatchLevel: 'level_b_address_matched',
      latitude: null,
      longitude: null,
      mapDisplayAllowed: false,
      navigationTargetType: 'address_dir',
      normalizedAddress: '17 Đường Phan Văn Trị, Quận Bình Thạnh, TP. Hồ Chí Minh',
      sourceLicense: 'none',
    }),
  });
  assert.equal(b1.targetType, 'coordinate_dir');
  assert.match(b1.levelBadgeLabel, /khớp OSM/i);
  assert.equal(b2.targetType, 'address_dir');
  assert.match(b2.levelBadgeLabel, /chưa có tọa độ OSM/i);
  assert.notEqual(b1.levelBadgeLabel, b2.levelBadgeLabel);
});

