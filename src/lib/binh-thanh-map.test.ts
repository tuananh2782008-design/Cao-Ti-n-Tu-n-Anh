import test from 'node:test';
import assert from 'node:assert/strict';
import { getBinhThanhPlaces } from './binh-thanh-catalog';
import {
  BINH_THANH_MAP_ZONES,
  INITIAL_BT_SESSION_CRITERIA,
  buildBinhThanhMapPoints,
  filterBinhThanhSessionCandidates,
  getBinhThanhPlaceBySlug,
  getBinhThanhZoneId,
  pickBinhThanhSurprise,
  selectFairBinhThanhResults,
} from './binh-thanh-map';

test('all 127 Bình Thạnh eateries map cleanly to valid zones and in-bounds SVG coordinates', () => {
  const places = getBinhThanhPlaces();
  assert.equal(places.length, 127);

  const validZoneIds = new Set(BINH_THANH_MAP_ZONES.map((z) => z.id));
  const points = buildBinhThanhMapPoints(places);
  assert.equal(points.length, 127);

  const zoneCounts = new Map<string, number>();
  for (const pt of points) {
    assert.ok(validZoneIds.has(pt.zone.id), `Zone ${pt.zone.id} should be valid`);
    assert.ok(pt.x >= 20 && pt.x <= 620, `x=${pt.x} out of bounds for ${pt.place.name}`);
    assert.ok(pt.y >= 20 && pt.y <= 420, `y=${pt.y} out of bounds for ${pt.place.name}`);
    zoneCounts.set(pt.zone.id, (zoneCounts.get(pt.zone.id) ?? 0) + 1);
  }

  // Every single one of the 8 Bình Thạnh corridors should be populated by real eateries
  for (const zone of BINH_THANH_MAP_ZONES) {
    assert.ok(
      (zoneCounts.get(zone.id) ?? 0) > 0,
      `Expected zone ${zone.id} to have at least 1 eatery`
    );
  }

  // Known landmark check: 40 D5 belongs to Quanh FTU II (ftu_d5_d2)
  const dieuHuong = getBinhThanhPlaceBySlug('com-chay-dieu-huong');
  assert.ok(dieuHuong, 'Expected Cơm chay Diệu Hương to exist by slug');
  assert.equal(getBinhThanhZoneId(dieuHuong), 'ftu_d5_d2');
});

test('getBinhThanhPlaceBySlug resolves every place and returns null for unknown slugs', () => {
  const places = getBinhThanhPlaces();
  for (const place of places) {
    const resolved = getBinhThanhPlaceBySlug(place.slug);
    assert.ok(resolved);
    assert.equal(resolved.id, place.id);
  }
  assert.equal(getBinhThanhPlaceBySlug('demo-v09'), null);
  assert.equal(getBinhThanhPlaceBySlug('non-existent-slug'), null);
});

test('Food Session strictly caps at 5 unique results and never silently relaxes impossible constraints', () => {
  const places = getBinhThanhPlaces();

  const defaultRun = selectFairBinhThanhResults(
    places,
    INITIAL_BT_SESSION_CRITERIA,
    'test-seed-1',
    5
  );
  assert.equal(defaultRun.eligibleCount, 127);
  assert.equal(defaultRun.results.length, 5);
  assert.equal(new Set(defaultRun.results.map((r) => r.place.id)).size, 5);

  // Strict impossible constraint: max price 1,000đ -> 0 results, no silent fallback
  const impossible = selectFairBinhThanhResults(
    places,
    { ...INITIAL_BT_SESSION_CRITERIA, maxPriceVnd: 1000 },
    'test-seed-2',
    5
  );
  assert.equal(impossible.eligibleCount, 0);
  assert.equal(impossible.results.length, 0);

  // Vegetarian filter returns only vegetarian places
  const vegCandidates = filterBinhThanhSessionCandidates(places, {
    ...INITIAL_BT_SESSION_CRITERIA,
    vegetarianOnly: true,
  });
  assert.equal(vegCandidates.length, 15);
  assert.ok(vegCandidates.every((p) => p.categories.includes('chay')));
});

test('Surprise Me enforces max 3 unique reveals and never repeats seen IDs', () => {
  const places = getBinhThanhPlaces();
  const seenIds: string[] = [];

  for (let i = 0; i < 3; i += 1) {
    const picked = pickBinhThanhSurprise(
      places,
      { ...INITIAL_BT_SESSION_CRITERIA, zoneId: 'ftu_d5_d2' },
      seenIds,
      0.35 + i * 0.2
    );
    assert.ok(picked, `Expected reveal #${i + 1} to succeed`);
    assert.ok(!seenIds.includes(picked.place.id), 'Surprise reveal must not repeat seen IDs');
    assert.equal(picked.zone.id, 'ftu_d5_d2');
    seenIds.push(picked.place.id);
  }

  assert.equal(seenIds.length, 3);
  const fourth = pickBinhThanhSurprise(
    places,
    { ...INITIAL_BT_SESSION_CRITERIA, zoneId: 'ftu_d5_d2' },
    seenIds,
    0.5
  );
  assert.equal(fourth, null, '4th reveal must be blocked by max-3-reveals invariant');
});
