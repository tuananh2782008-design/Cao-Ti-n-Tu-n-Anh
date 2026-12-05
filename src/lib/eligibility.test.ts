import test from 'node:test';
import assert from 'node:assert/strict';
import {
  estimateTotalMinutes,
  filterPublicVendorsForPreview,
  haversineDistanceMeters,
  isScheduleOpenAt,
  isVendorPubliclyEligible,
} from './eligibility';
import {
  getDemoContext,
  getDemoFixtureCounts,
  getPublicDemoVendorBySlug,
  getPublicDemoVendors,
} from './demo-repository';
import type { DemoConsentRecord, DemoScheduleRecord, DemoSellingPointRecord, DemoVendorRecord } from '../types/domain';

test('public demo repository excludes paused/blocked (v09) and revoked-consent (v10) vendors', () => {
  const eligible = getPublicDemoVendors();
  const ids = eligible.map((v) => v.id);

  assert.equal(ids.length, 8);
  assert.ok(!ids.includes('v09'), 'paused/blocked vendor v09 must never be exposed');
  assert.ok(!ids.includes('v10'), 'consent-revoked vendor v10 must never be exposed');
  assert.equal(getPublicDemoVendorBySlug('demo-v09'), null);
  assert.equal(getPublicDemoVendorBySlug('demo-v10'), null);
  assert.notEqual(getPublicDemoVendorBySlug('demo-v01'), null);

  const counts = getDemoFixtureCounts();
  assert.equal(counts.totalFixtures, 10);
  assert.equal(counts.eligiblePublicCount, 8);
  assert.equal(counts.excludedCount, 2);
});

test('production data mode never leaks synthetic demo vendors (BR15)', () => {
  const productionVendors = getPublicDemoVendors({ dataMode: 'production' });
  assert.deepEqual(productionVendors, []);
});

test('visibility gate excludes vendor at exact expiry boundary (D04)', () => {
  const ctx = getDemoContext();
  const vendor: DemoVendorRecord = {
    id: 'v-exp',
    slug: 'exp',
    name: 'Test',
    vendor_type: 'street_cart',
    description: 'desc',
    story: null,
    story_approved: false,
    status: 'published',
    is_demo: true,
    screening_status: 'clear',
    blocking_flag: false,
    verified_at: '2026-11-18T12:00:00+07:00',
    expires_at: ctx.now, // exact boundary
    service_minutes: 5,
    takeaway: true,
    dine_in: false,
    approved_photo_keys: ['/images/demo/v01.svg'],
  };
  const consent: DemoConsentRecord = {
    id: 'c-exp',
    vendor_id: 'v-exp',
    scope: { profile: true, point: true, photos: true, story: false },
    granted_at: '2026-11-18T10:00:00+07:00',
    expires_at: null,
    revoked_at: null,
    is_demo: true,
  };
  const point: DemoSellingPointRecord = {
    id: 'p-exp',
    vendor_id: 'v-exp',
    label: 'Point',
    lat: 0,
    lng: 0.001,
    is_public_approved: true,
    location_reviewed: true,
    is_demo: true,
  };

  assert.equal(isVendorPubliclyEligible(vendor, consent, point, ctx.now, 'demo'), false);
});

test('schedule evaluation supports Asia/Ho_Chi_Minh half-open intervals and overnight spans (BR10)', () => {
  const overnight: DemoScheduleRecord = {
    id: 'ov-1',
    point_id: 'p01',
    weekday_iso: 3, // Wednesday
    start_local: '22:00',
    end_local: '02:00',
    active: true,
    confirmed_at: null,
    confirmed_until: null,
    override_status: null,
  };

  assert.equal(isScheduleOpenAt(overnight, '2026-11-25T22:00:00+07:00'), true);
  assert.equal(isScheduleOpenAt(overnight, '2026-11-26T01:59:00+07:00'), true);
  assert.equal(isScheduleOpenAt(overnight, '2026-11-26T02:00:00+07:00'), false);
  assert.equal(isScheduleOpenAt(overnight, '2026-11-26T22:00:00+07:00'), false);
});

test('Haversine distance and travel time heuristic match D08 contract', () => {
  const dist = haversineDistanceMeters({ lat: 0, lng: 0 }, { lat: 0, lng: 0.0017986432125582247 });
  assert.ok(Math.abs(dist - 200) < 0.5, `expected ~200m, got ${dist}`);
  assert.equal(estimateTotalMinutes(200, 5), 9); // ceil(200 * 1.3 / 75) = 4, 4 + 5 = 9
  assert.equal(estimateTotalMinutes(200, null), null);
});

test('landing quick preview filter filters strictly without silent relaxation', () => {
  const all = getPublicDemoVendors();

  const snacks = filterPublicVendorsForPreview(all, {
    category: 'snack',
    maxPriceVnd: null,
    serviceMode: 'any',
  });
  assert.deepEqual(
    snacks.map((v) => v.id),
    ['v07']
  );

  const cheap = filterPublicVendorsForPreview(all, {
    category: 'all',
    maxPriceVnd: 18000,
    serviceMode: 'any',
  });
  assert.deepEqual(
    cheap.map((v) => v.id),
    ['v01', 'v07']
  );

  const empty = filterPublicVendorsForPreview(all, {
    category: 'full_meal',
    maxPriceVnd: 10000,
    serviceMode: 'any',
  });
  assert.deepEqual(empty, []);
});
