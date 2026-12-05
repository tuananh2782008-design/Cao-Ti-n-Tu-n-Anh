import test from 'node:test';
import assert from 'node:assert/strict';
import {
  INITIAL_BINH_THANH_FILTER,
  filterAndSortBinhThanhPlaces,
  getBinhThanhPlaces,
  isCandidateDatabaseAllowedInPublicUI,
} from './binh-thanh-catalog';
import { getBinhThanhPlaceBySlug } from './binh-thanh-map';
import { createMemoryExposureProvider } from './exposure-manager';
import {
  BINH_THANH_DEFAULT_VIEW,
  BINH_THANH_OLD_NEW_STREET_ALIASES,
  BINH_THANH_REFERENCE_LANDMARKS,
  BINH_THANH_STREET_ABBREVIATIONS,
  DEMO_MAP_FIXTURES,
  FTU_CSII_LANDMARK,
  buildSyntheticBenchmarkDemoFixtures,
  buildVerifiedExternalMapsUrlForTest,
  computeStraightLineDistanceMeters,
  evaluateExternalNavigationPolicy,
  formatHonestDistanceLabel,
  getActiveSellingPointForSlot,
  isPlaceholderCoordinate,
  isValidRealGeoCoordinate,
  matchesSmartLocalSearch,
  sanitizePersistedMapSessionState,
} from './map-data-policy';
import {
  applyContemporarySaigonMapTheme,
  buildExpectedAreasGeoJson,
  buildMapPointsGeoJson,
  computeSmartFitBounds,
  evaluateDemoMapFixtures,
  runClientSpatialBenchmark,
} from './map-engine-adapter';
import { serializeExploreDeepLink } from './share-deeplink';
import { buildBinhThanhVendorProfileModel } from './vendor-profile-model';

test('Gate 4.1 Coordinate Policy: rejects null, NaN, out-of-range, and placeholder (0,0) coordinates everywhere', () => {
  assert.equal(isPlaceholderCoordinate({ lat: 0, lng: 0 }), true);
  assert.equal(isPlaceholderCoordinate({ lat: 0.0012, lng: 0.0008 }), true);
  assert.equal(isPlaceholderCoordinate(FTU_CSII_LANDMARK.coords), false);

  assert.equal(isValidRealGeoCoordinate(null), false);
  assert.equal(isValidRealGeoCoordinate(undefined), false);
  assert.equal(isValidRealGeoCoordinate({ lat: Number.NaN, lng: 106.71 }), false);
  assert.equal(isValidRealGeoCoordinate({ lat: 95, lng: 106.71 }), false);
  assert.equal(isValidRealGeoCoordinate({ lat: 0.0012, lng: 0.0008 }), false);
  assert.equal(isValidRealGeoCoordinate(FTU_CSII_LANDMARK.coords), true);

  // Distance calculation MUST fail closed (null) for placeholder or missing coordinates
  assert.equal(
    computeStraightLineDistanceMeters(FTU_CSII_LANDMARK.coords, { lat: 0.0012, lng: 0.0008 }),
    null
  );
  assert.equal(computeStraightLineDistanceMeters(FTU_CSII_LANDMARK.coords, null), null);
  assert.match(formatHonestDistanceLabel(null), /chưa có tọa độ hợp lệ/i);

  const dist = computeStraightLineDistanceMeters(FTU_CSII_LANDMARK.coords, {
    lat: 10.80655,
    lng: 106.71385,
  });
  assert.ok(dist !== null && dist > 100 && dist < 300);
  assert.match(formatHonestDistanceLabel(dist), /đường thẳng.*không phải lộ trình/i);

  // Fit bounds MUST ignore missing & placeholder coordinates
  const bounds = computeSmartFitBounds([
    null,
    { lat: 0.0012, lng: 0.0008 },
    { lat: 10.80655, lng: 106.71385 },
  ]);
  assert.ok(bounds !== null);
  assert.ok(bounds.south > 10.7, 'Fit bounds must never stretch down to (0,0)');
  assert.ok(bounds.west > 106.6, 'Fit bounds must never stretch west to (0,0)');
});

test('Gate 4.1 Navigation Policy (D14): blocks Demo/Simulated/Unverified and allows verified_point only in production pilot', () => {
  // Blocked in Demo Mode even if verified_point is passed
  const demoBlocked = evaluateExternalNavigationPolicy({
    precisionLevel: 'verified_point',
    coords: FTU_CSII_LANDMARK.coords,
    isSimulatedDemo: false,
    publishedEligible: true,
    appDataMode: 'demo',
    enableRealPilot: false,
  });
  assert.equal(demoBlocked.allowed, false);
  assert.equal(demoBlocked.liveUrl, null);

  // Blocked in Production if simulated fixture
  const simBlocked = evaluateExternalNavigationPolicy({
    precisionLevel: 'verified_point',
    coords: FTU_CSII_LANDMARK.coords,
    isSimulatedDemo: true,
    publishedEligible: true,
    appDataMode: 'production',
    enableRealPilot: true,
  });
  assert.equal(simBlocked.allowed, false);

  // Blocked in Production if unverified or alley address
  const unverifiedBlocked = evaluateExternalNavigationPolicy({
    precisionLevel: 'alley_address',
    coords: FTU_CSII_LANDMARK.coords,
    isSimulatedDemo: false,
    publishedEligible: true,
    appDataMode: 'production',
    enableRealPilot: true,
  });
  assert.equal(unverifiedBlocked.allowed, false);

  // Allowed ONLY in Production Pilot + Published + Verified Point + Valid Coords
  const verifiedAllowed = evaluateExternalNavigationPolicy({
    precisionLevel: 'verified_point',
    coords: { lat: 10.80655, lng: 106.71385 },
    isSimulatedDemo: false,
    publishedEligible: true,
    appDataMode: 'production',
    enableRealPilot: true,
  });
  assert.equal(verifiedAllowed.allowed, true);
  assert.equal(
    verifiedAllowed.liveUrl,
    'https://www.google.com/maps/dir/?api=1&destination=10.806550,106.713850'
  );
  assert.equal(
    buildVerifiedExternalMapsUrlForTest({ lat: 10.80655, lng: 106.71385 }, 'apple'),
    'https://maps.apple.com/?daddr=10.806550,106.713850&dirflg=w'
  );
  assert.equal(buildVerifiedExternalMapsUrlForTest({ lat: 0.001, lng: 0.001 }, 'google'), null);
});

test('Phase 4D Street Vendor Mapping: multi-location time switching, expected area polygons, and missing/placeholder exclusion from GeoJSON', () => {
  const multiVendor = DEMO_MAP_FIXTURES.find((f) => f.id === 'sim-bt-02');
  assert.ok(multiVendor);
  assert.equal(multiVendor.sellingPoints.length, 2);

  const morningPt = getActiveSellingPointForSlot(multiVendor, 'morning');
  const eveningPt = getActiveSellingPointForSlot(multiVendor, 'evening');
  assert.ok(morningPt && eveningPt);
  assert.notEqual(morningPt.pointId, eveningPt.pointId);
  assert.match(morningPt.label, /buổi sáng/i);
  assert.match(eveningPt.label, /buổi tối/i);
  assert.equal(getActiveSellingPointForSlot(multiVendor, 'lunch'), null);

  const evaluatedAll = evaluateDemoMapFixtures(DEMO_MAP_FIXTURES, {
    filter: INITIAL_BINH_THANH_FILTER,
    zoneId: 'all',
    timeSlot: 'all',
    maxDistanceMeters: null,
    referenceOrigin: FTU_CSII_LANDMARK.coords,
    searchAreaBounds: null,
  });

  // Explore Map does NOT apply Food Session's 5-vendor cap (D28)
  assert.equal(evaluatedAll.length, DEMO_MAP_FIXTURES.length);
  assert.ok(evaluatedAll.length > 5);

  const missingEntry = evaluatedAll.find((e) => e.fixture.id === 'sim-bt-15-missing');
  const placeholderEntry = evaluatedAll.find((e) => e.fixture.id === 'sim-bt-16-placeholder');
  assert.ok(missingEntry && placeholderEntry);
  assert.equal(missingEntry.hasValidMapCoordinates, false);
  assert.equal(missingEntry.distanceMeters, null);
  assert.equal(placeholderEntry.hasValidMapCoordinates, false);
  assert.equal(placeholderEntry.distanceMeters, null);

  const pointsGeo = buildMapPointsGeoJson(evaluatedAll, null);
  const pointIds = pointsGeo.features.map((f) => f.properties.fixtureId);
  assert.ok(!pointIds.includes('sim-bt-15-missing'));
  assert.ok(!pointIds.includes('sim-bt-16-placeholder'));

  const areasGeo = buildExpectedAreasGeoJson(evaluatedAll, 'sim-bt-06');
  assert.equal(areasGeo.features.length, 2);
  assert.equal(
    areasGeo.features.find((f) => f.properties.fixtureId === 'sim-bt-06')?.properties.isSelected,
    true
  );
});

test('Section 05.E Smart Local Search: bidirectional old/new Bình Thạnh street aliases work on both Map Fixtures and 127 Candidate DB', () => {
  assert.equal(matchesSmartLocalSearch('D2', ['Hẻm 168 Nguyễn Gia Trí, Bình Thạnh']), true);
  assert.equal(matchesSmartLocalSearch('Nguyễn Gia Trí', ['Khu vực Đường D2 cũ']), true);
  assert.equal(matchesSmartLocalSearch('D3', ['Gần cổng ĐH GTVT đường Võ Oanh']), true);
  assert.equal(matchesSmartLocalSearch('XVNT', ['Xô Viết Nghệ Tĩnh gần Hàng Xanh']), true);

  // Verify on 127 Candidate DB via Phase 2 filterAndSortBinhThanhPlaces
  const candidateD2 = filterAndSortBinhThanhPlaces(getBinhThanhPlaces(), {
    ...INITIAL_BINH_THANH_FILTER,
    searchQuery: 'D2',
  });
  assert.ok(
    candidateD2.some((p) => p.address.toLowerCase().includes('nguyễn gia trí')),
    'Searching old street name D2 must surface Nguyễn Gia Trí places in 127 Candidate DB'
  );

  // Verify on Demo Map Fixtures
  const fixtureD3 = evaluateDemoMapFixtures(DEMO_MAP_FIXTURES, {
    filter: { ...INITIAL_BINH_THANH_FILTER, searchQuery: 'D3' },
    zoneId: 'all',
    timeSlot: 'all',
    maxDistanceMeters: null,
    referenceOrigin: FTU_CSII_LANDMARK.coords,
    searchAreaBounds: null,
  });
  assert.ok(fixtureD3.some((e) => e.fixture.streetName === 'Võ Oanh'));
});

test('Section 04 & 11: Search This Area viewport filter, Contemporary Saigon style transform, and zero Fair Discovery impression side-effects', () => {
  const exposureProvider = createMemoryExposureProvider([]);
  const eventsBefore = exposureProvider.getEventLog().length;

  // Tight bounds strictly around D5/FTU campus only
  const d5TightBounds = {
    north: 10.8075,
    south: 10.8045,
    east: 106.716,
    west: 106.712,
  };
  const insideD5 = evaluateDemoMapFixtures(DEMO_MAP_FIXTURES, {
    filter: INITIAL_BINH_THANH_FILTER,
    zoneId: 'all',
    timeSlot: 'all',
    maxDistanceMeters: null,
    referenceOrigin: FTU_CSII_LANDMARK.coords,
    searchAreaBounds: d5TightBounds,
  });

  assert.ok(insideD5.length >= 2 && insideD5.length < DEMO_MAP_FIXTURES.length);
  assert.ok(insideD5.every((e) => e.hasValidMapCoordinates));
  assert.ok(!insideD5.some((e) => e.fixture.id === 'sim-bt-14'), 'Thanh Đa must be excluded by D5 bounds');

  // Verify Fair Discovery exposure store is completely untouched by Explore Map evaluation
  assert.equal(exposureProvider.getEventLog().length, eventsBefore);

  // Verify style transformer preserves vector layers & applies dark editorial palette
  const styled = applyContemporarySaigonMapTheme({
    version: 8,
    layers: [
      { id: 'background', type: 'background', paint: {} },
      { id: 'water', type: 'fill', paint: {} },
      { id: 'road_primary', type: 'line', paint: {} },
      { id: 'road_label', type: 'symbol', paint: {} },
    ],
  });
  const layers = styled.layers as Array<{ id: string; paint: Record<string, unknown> }>;
  assert.equal(layers[0].paint['background-color'], '#13100D');
  assert.equal(layers[3].paint['text-color'], '#EFE5D6');
});

test('Phase 4E Community Reporting: not_found report carries unverified status and never mutates official address', () => {
  const sample = getBinhThanhPlaces()[0];
  const model = buildBinhThanhVendorProfileModel(sample, [
    {
      id: 'rp-not-found-1',
      vendorId: sample.id,
      vendorName: sample.name,
      category: 'not_found',
      summary: 'Không tìm thấy biển hiệu quán ở đúng số nhà 40 D5 lúc 12h trưa',
      suggestedLocationNote: 'Có thể đã dời sâu vào hẻm cạnh đó',
      moderationStatus: 'pending_review',
      submittedAt: '2026-11-27T12:00:00+07:00',
      precautionarySuppressDemo: false,
    },
  ]);

  assert.equal(model.location.rawAddress, sample.address);
  assert.equal(model.status.latestUnverifiedReportCategory, 'not_found');
  assert.match(model.status.communityReportLabel, /không tìm thấy quán.*chưa kiểm duyệt/i);
});

test('Section 11 Performance Benchmark: client spatial pipeline handles 30, 100, 300, and 1,000 points cleanly', () => {
  const counts: Array<30 | 100 | 300 | 1000> = [30, 100, 300, 1000];
  for (const c of counts) {
    const res = runClientSpatialBenchmark(c);
    assert.equal(res.pointCount, c);
    assert.ok(res.pointsInsideDefaultView > 0);
    assert.ok(
      res.totalPipelineMs < 100,
      `Expected <100ms spatial pipeline for ${c} points, got ${res.totalPipelineMs}ms`
    );
  }
});

test('Gate 4.2 Candidate DB Isolation: fails closed (0 records, 404 slugs) in production or real pilot mode', () => {
  // Demo mode (default) allows Candidate DB for demo evaluation
  assert.equal(isCandidateDatabaseAllowedInPublicUI({ dataMode: 'demo', enableRealPilot: false }), true);
  assert.equal(getBinhThanhPlaces({ dataMode: 'demo', enableRealPilot: false }).length, 127);

  // Production mode MUST fail closed -> 0 records & direct URL slug returns null (404)
  assert.equal(isCandidateDatabaseAllowedInPublicUI({ dataMode: 'production', enableRealPilot: false }), false);
  assert.equal(getBinhThanhPlaces({ dataMode: 'production', enableRealPilot: false }).length, 0);
  assert.equal(
    getBinhThanhPlaceBySlug('com-chay-dieu-huong', { dataMode: 'production', enableRealPilot: false }),
    null
  );

  // Real Pilot enabled MUST fail closed even if dataMode were misconfigured
  assert.equal(isCandidateDatabaseAllowedInPublicUI({ dataMode: 'demo', enableRealPilot: true }), false);
  assert.equal(getBinhThanhPlaces({ dataMode: 'demo', enableRealPilot: true }).length, 0);
  assert.equal(
    getBinhThanhPlaceBySlug('com-chay-dieu-huong', { dataMode: 'demo', enableRealPilot: true }),
    null
  );
});

test('Gate 4.2 Privacy Audit: personal user GPS never leaks into persisted sessionStorage center, searchAreaBounds, or shared URLs', () => {
  const personalUserGps = { lat: 10.812345, lng: 106.709876 };
  const sanitized = sanitizePersistedMapSessionState(
    {
      center: personalUserGps,
      zoom: 15.4,
      filter: INITIAL_BINH_THANH_FILTER,
      zoneId: 'all',
      timeSlot: 'all',
      maxDistanceMeters: 800,
      selectedFixtureId: null,
      activeLens: 'demo_geo_map',
      mobileSheetSnap: 'half',
      searchAreaBounds: {
        north: 10.815,
        south: 10.809,
        east: 106.713,
        west: 106.706,
      },
    },
    personalUserGps
  );

  // Exact personal GPS must be stripped back to neutral FTU CSII default center & null bounds
  assert.deepEqual(sanitized.center, BINH_THANH_DEFAULT_VIEW.center);
  assert.equal(sanitized.searchAreaBounds, null);
  assert.notEqual(sanitized.center.lat, personalUserGps.lat);
  assert.notEqual(sanitized.center.lng, personalUserGps.lng);

  // Shared Explore URLs must NEVER include user coordinates
  const shareUrl = serializeExploreDeepLink(
    { ...INITIAL_BINH_THANH_FILTER, searchQuery: 'D2', category: 'com' },
    'ftu_d5_d2'
  );
  assert.doesNotMatch(shareUrl, /lat=|lng=|center=|gps=|user/i);
});

test('Gate 4.2 Street Taxonomy Accuracy: strictly separates renamed streets (D1/D2/D3), street abbreviations, and public landmarks', () => {
  // 1. Renamed old/new streets: ONLY D1, D2, D3 (Đường D5 was NOT renamed!)
  const renamedOldNames = BINH_THANH_OLD_NEW_STREET_ALIASES.map((e) => e.oldName);
  assert.deepEqual(renamedOldNames, ['Đường D1', 'Đường D2', 'Đường D3']);
  assert.ok(!BINH_THANH_OLD_NEW_STREET_ALIASES.some((e) => e.tokens.includes('d5')));

  // 2. Street abbreviations kept separate
  assert.ok(BINH_THANH_STREET_ABBREVIATIONS.some((e) => e.abbr === 'XVNT'));
  assert.ok(BINH_THANH_STREET_ABBREVIATIONS.some((e) => e.abbr === 'UVK'));

  // 3. Public landmarks kept separate
  assert.ok(BINH_THANH_REFERENCE_LANDMARKS.some((e) => e.referenceStreet === '15 Đường D5'));
  assert.ok(BINH_THANH_REFERENCE_LANDMARKS.some((e) => e.landmark === 'Ngã tư Hàng Xanh'));

  // 4. Smart Local Search still works cleanly across all 3 categories
  assert.equal(matchesSmartLocalSearch('D1', ['120 Nguyễn Văn Thương, Bình Thạnh']), true);
  assert.equal(matchesSmartLocalSearch('D2', ['Hẻm 168 Nguyễn Gia Trí, Bình Thạnh']), true);
  assert.equal(matchesSmartLocalSearch('D3', ['Đường Võ Oanh, Bình Thạnh']), true);
  assert.equal(matchesSmartLocalSearch('XVNT', ['Xô Viết Nghệ Tĩnh, Bình Thạnh']), true);
  assert.equal(matchesSmartLocalSearch('FTU', ['40 Đường D5, Phường 25, Bình Thạnh']), true);
});

test('Gate 4.2 Synthetic Benchmark Fixtures: generates strictly labeled non-published points for 30, 100, 300, and 1,000 counts', () => {
  for (const count of [30, 100, 300, 1000] as const) {
    const fixtures = buildSyntheticBenchmarkDemoFixtures(count);
    assert.equal(fixtures.length, count);
    assert.ok(fixtures.every((f) => f.isSimulatedDemo === true && f.publishedEligible === false));
    assert.ok(fixtures.every((f) => isValidRealGeoCoordinate(f.sellingPoints[0]?.coords)));
  }
});
