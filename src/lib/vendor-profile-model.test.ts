import test from 'node:test';
import assert from 'node:assert/strict';
import { getBinhThanhPlaces } from './binh-thanh-catalog';
import { getPublicDemoVendorBySlug } from './demo-repository';
import {
  auditBinhThanhAddressQuality,
  buildBinhThanhVendorProfileModel,
  buildLegacyDemoVendorProfileModel,
  classifyBinhThanhLocationPrecision,
  detectStreetAliases,
  extractGroundedLandmarks,
} from './vendor-profile-model';

test('Phase 4A Location Precision distinguishes fixed frontages, slash alleys, and corridor-only descriptions without fabricating coordinates', () => {
  const places = getBinhThanhPlaces();
  const byId = new Map(places.map((p) => [p.id, p]));

  // Exact street number frontage (40 D5) -> estimated_address (still NOT verified_point!)
  const fixedFrontage = byId.get('bt-001');
  assert.ok(fixedFrontage);
  const fixedClass = classifyBinhThanhLocationPrecision(fixedFrontage);
  assert.equal(fixedClass.precisionLevel, 'estimated_address');
  assert.equal(fixedClass.locationKind, 'fixed_address');

  // Slash alley (Hẻm 168 Nguyễn Gia Trí) -> alley_address + D2/Nguyễn Gia Trí alias detected
  const alleyPlace = byId.get('bt-005');
  assert.ok(alleyPlace);
  const alleyClass = classifyBinhThanhLocationPrecision(alleyPlace);
  assert.equal(alleyClass.precisionLevel, 'alley_address');
  assert.ok(
    detectStreetAliases(alleyPlace.address).some((a) => a.includes('Nguyễn Gia Trí')),
    'Should recognize Nguyễn Gia Trí / D2 street alias'
  );

  // Corridor-only description (Phạm vi dọc tuyến Xô Viết Nghệ Tĩnh...) -> expected_area
  const corridorPlace = byId.get('bt-072');
  assert.ok(corridorPlace);
  const corridorClass = classifyBinhThanhLocationPrecision(corridorPlace);
  assert.equal(corridorClass.precisionLevel, 'expected_area');
  assert.equal(corridorClass.locationKind, 'expected_corridor_area');

  // Grounded landmark extraction only uses text actually present in address
  const landmarks = extractGroundedLandmarks(corridorPlace.address);
  assert.ok(landmarks.length > 0);
  for (const hint of landmarks) {
    assert.ok(corridorPlace.address.toLowerCase().includes(hint.toLowerCase()));
  }
});

test('Phase 4A Multi-Dimension Vendor Status separates schedule, activity, reports, and never mutates official fields or claims live open status', () => {
  const places = getBinhThanhPlaces();
  const sample = places[0];

  const modelWithPendingReport = buildBinhThanhVendorProfileModel(sample, [
    {
      id: 'rep-test-1',
      vendorId: sample.id,
      vendorName: sample.name,
      category: 'relocated',
      summary: 'Người dùng báo đã chuyển sang đầu hẻm',
      submittedAt: '2026-11-27T10:00:00+07:00',
      precautionarySuppressDemo: false,
    },
  ]);

  // 1. Official address MUST remain untouched by unverified community report (Section 29/30)
  assert.equal(modelWithPendingReport.location.rawAddress, sample.address);
  assert.equal(modelWithPendingReport.status.communityReportCount, 1);
  assert.equal(modelWithPendingReport.status.latestUnverifiedReportCategory, 'relocated');
  assert.match(modelWithPendingReport.status.communityReportLabel, /chưa kiểm duyệt/i);

  // 2. Never guarantees real-time open status (Section 9)
  assert.equal(modelWithPendingReport.status.isRealTimeActivityGuaranteed, false);
  assert.equal(modelWithPendingReport.status.verifiedActivityStatus, 'unconfirmed_today');
  assert.equal(modelWithPendingReport.status.scheduleStatus, 'unverified_no_schedule_data');

  // 3. Direct turn-by-turn navigation fails closed in demo mode (D14)
  assert.equal(modelWithPendingReport.location.hasVerifiedCoordinates, false);
  assert.equal(modelWithPendingReport.location.canOpenDirectTurnByTurn, false);

  // 4. Structured menu items inherit consistent unit and zero fabricated individual prices
  assert.ok(modelWithPendingReport.menuItems.length >= 1);
  for (const item of modelWithPendingReport.menuItems) {
    assert.equal(item.priceText, sample.priceText);
    assert.equal(item.unitLabel, modelWithPendingReport.priceUnit.shortUnit);
  }
});

test('Phase 4A Legacy V3.0 Demo Vendor Profile preserves schedule disclaimer, menu allergens, and D14 safety', () => {
  const demoVendor = getPublicDemoVendorBySlug('demo-v01');
  assert.ok(demoVendor, 'Expected legacy demo vendor demo-v01');

  const model = buildLegacyDemoVendorProfileModel(demoVendor, []);
  assert.equal(model.sourceKind, 'legacy_demo_fixture');
  assert.equal(model.status.isRealTimeActivityGuaranteed, false);
  assert.equal(model.location.canOpenDirectTurnByTurn, false);
  assert.equal(model.location.hasVerifiedCoordinates, false);
  assert.equal(model.menuItems.length, demoVendor.menuItems.length);
  // Schedule label must NEVER present demo schedule as verified real-time open
  assert.doesNotMatch(model.status.scheduleLabel, /^Đang bán$/);
});

test('Phase 4B Local Data Quality Audit accounts for all 127 Bình Thạnh eateries with 0 fabricated verified coordinates and exact 19 renamed old/new street records', () => {
  const audit = auditBinhThanhAddressQuality();
  assert.equal(audit.total, 127);
  assert.equal(audit.verifiedPointCount, 0, 'Unverified candidate DB must report 0 verified GPS points');
  assert.equal(
    audit.estimatedAddressCount + audit.alleyAddressCount + audit.expectedAreaCount,
    127
  );
  assert.equal(audit.estimatedAddressCount, 62);
  assert.equal(audit.alleyAddressCount, 30);
  assert.equal(audit.expectedAreaCount, 35);
  // Strictly genuinely renamed streets ONLY: D1↔Nguyễn Văn Thương, D2↔Nguyễn Gia Trí, D3↔Võ Oanh (exact = 19)
  assert.equal(
    audit.hasOldNewStreetAliasCount,
    19,
    'Only D1/D2/D3 renamed streets should count toward hasOldNewStreetAliasCount'
  );
  assert.ok(
    audit.hasKeyCorridorReferenceCount >= 30,
    'Major corridor references (D5, XVNT, UVK, ĐBP) are tracked separately from renamed streets'
  );
  // Đường D5 was NOT renamed — must never appear in renamed old/new street aliases
  assert.equal(detectStreetAliases('40 Đường D5, Phường 25, Bình Thạnh').length, 0);
});
