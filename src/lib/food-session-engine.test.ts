import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getBinhThanhPlaces,
  matchesPriceSegment,
  type BinhThanhPlace,
  type PriceSegmentId,
} from './binh-thanh-catalog';
import { getBinhThanhZone } from './binh-thanh-map';
import {
  createBinhThanhCandidateProvider,
  evaluateEligibility,
  evaluateScheduleCompatibility,
  runFoodSessionEngine,
  validateAndNormalizeFoodSessionInput,
  type EngineVendorRecord,
  type VendorDataProvider,
} from './food-session-engine';
import { inferPriceUnit } from './share-deeplink';

function makeFixturePlace(overrides: Partial<BinhThanhPlace> = {}): BinhThanhPlace {
  return {
    id: 'fx-01',
    slug: 'quan-mau-fx-01',
    name: 'Quán Mẫu FX 01',
    rawCategory: 'Cơm tấm',
    categories: ['com'],
    subcategories: ['com_tam'],
    mustTry: 'Cơm tấm sườn bì',
    mainDishes: 'Cơm tấm sườn, chả trứng',
    address: '25 Đường D5, Bình Thạnh',
    locationType: 'mat_tien',
    isNearCampusCenter: true,
    priceText: '30.000 – 45.000đ',
    minPriceVnd: 30000,
    maxPriceVnd: 45000,
    parking: 'Rộng',
    taste: 'Hài hòa',
    photoKey: 'com',
    ...overrides,
  };
}

function makeRecord(
  placeOverrides: Partial<BinhThanhPlace> = {},
  recordOverrides: Partial<EngineVendorRecord> = {}
): EngineVendorRecord {
  const place = makeFixturePlace(placeOverrides);
  return {
    vendorId: place.id,
    slug: place.slug,
    name: place.name,
    datasetLayer: 'candidate_bt',
    status: 'active',
    blockingFlag: false,
    place,
    zone: getBinhThanhZone(place),
    priceUnit: inferPriceUnit(place),
    scheduleStatus: 'unverified_missing',
    ...recordOverrides,
  };
}

function makeProvider(
  records: EngineVendorRecord[],
  dataMode: 'demo' | 'production' = 'demo',
  datasetLayer: EngineVendorRecord['datasetLayer'] = 'candidate_bt'
): VendorDataProvider {
  return {
    providerId: 'test-fixture-provider',
    datasetLayer,
    dataMode,
    getVendors: () => records,
  };
}

test('A. Input Validation rejects invalid budgets, unknown taxonomy/zones, and flags contradictions', () => {
  const negBudget = validateAndNormalizeFoodSessionInput({ maxPriceVnd: -5000 });
  assert.equal(negBudget.valid, false);
  assert.equal(negBudget.issues[0]?.code, 'INVALID_BUDGET_RANGE');

  const nanBudget = validateAndNormalizeFoodSessionInput({ maxPriceVnd: Number.NaN });
  assert.equal(nanBudget.valid, false);
  assert.equal(nanBudget.issues[0]?.code, 'INVALID_BUDGET_TYPE');

  const badTax = validateAndNormalizeFoodSessionInput({
    category: 'khong_ton_tai' as never,
    zoneId: 'quan_1' as never,
  });
  assert.equal(badTax.valid, false);
  assert.equal(badTax.issues.length, 2);

  const engineErr = runFoodSessionEngine({ maxPriceVnd: 1000 });
  assert.equal(engineErr.status, 'validation_error');
  assert.equal(engineErr.recommendations.length, 0);

  // Contradictory vegetarian + non-veg category warns without silently dropping vegetarianOnly
  const contra = validateAndNormalizeFoodSessionInput({
    category: 'lau_nuong',
    vegetarianOnly: true,
  });
  assert.equal(contra.valid, true);
  assert.equal(contra.normalized.hard.vegetarianOnly, true);
  assert.ok(contra.normalized.warnings.length > 0);
});

test('B. Hard Constraints strictly exclude non-matching vendors with zero silent relaxation', () => {
  const provider = createBinhThanhCandidateProvider(getBinhThanhPlaces());

  const res = runFoodSessionEngine(
    {
      category: 'chay',
      maxPriceVnd: 30000,
      zoneId: 'ftu_d5_d2',
      vegetarianOnly: true,
      sessionSeed: 'p2-hard-test',
    },
    provider
  );

  assert.equal(res.status, 'ok');
  assert.ok(res.eligiblePool.length > 0);
  for (const cand of res.eligiblePool) {
    assert.ok(cand.record.place.categories.includes('chay'));
    assert.ok(cand.record.place.minPriceVnd <= 30000);
    assert.equal(cand.record.zone.id, 'ftu_d5_d2');
  }
});

test('C. Soft Preferences (taste) adjust Relevance Score without hard-excluding valid eateries', () => {
  const sweetPlace = makeRecord({ id: 'v-sweet', slug: 'v-sweet', taste: 'Thiên ngọt' });
  const saltyPlace = makeRecord({ id: 'v-salty', slug: 'v-salty', taste: 'Thiên mặn' });
  const provider = makeProvider([sweetPlace, saltyPlace]);

  const res = runFoodSessionEngine(
    {
      category: 'com',
      taste: 'Thiên ngọt',
      sessionSeed: 'p2-soft-taste',
    },
    provider
  );

  // Both pass hard constraints, but sweetPlace receives higher Relevance Score
  assert.equal(res.eligiblePool.length, 2);
  assert.equal(res.eligiblePool[0].record.vendorId, 'v-sweet');
  assert.ok(
    res.eligiblePool[0].relevance.totalScore > res.eligiblePool[1].relevance.totalScore,
    'Matching soft taste preference must score higher than non-matching taste'
  );
  assert.equal(res.eligiblePool[0].relevance.tasteMatched, true);
  assert.equal(res.eligiblePool[1].relevance.tasteMatched, false);
});

test('D. Price Filtering boundary values have zero overlap and zero gaps for fixed prices', () => {
  const segments: Exclude<PriceSegmentId, 'all'>[] = [
    'under_30k',
    '30k_50k',
    '50k_100k',
    'over_100k',
  ];

  const fixedCases: Array<{ price: number; expected: Exclude<PriceSegmentId, 'all'>; under35k: boolean }> = [
    { price: 29999, expected: 'under_30k', under35k: true },
    { price: 30000, expected: '30k_50k', under35k: true },
    { price: 34999, expected: '30k_50k', under35k: true },
    { price: 35000, expected: '30k_50k', under35k: false },
    { price: 49999, expected: '30k_50k', under35k: false },
    { price: 50000, expected: '30k_50k', under35k: false },
    { price: 50001, expected: '50k_100k', under35k: false },
    { price: 100000, expected: '50k_100k', under35k: false },
    { price: 100001, expected: 'over_100k', under35k: false },
  ];

  for (const tc of fixedCases) {
    const matched = segments.filter((seg) =>
      matchesPriceSegment({ minPriceVnd: tc.price, maxPriceVnd: tc.price }, seg)
    );
    assert.deepEqual(
      matched,
      [tc.expected],
      `Fixed price ${tc.price}đ must belong to exactly [${tc.expected}], got [${matched.join(', ')}]`
    );
    assert.equal(tc.price < 35000, tc.under35k);
  }

  // Group hotpot unit transparency check (never falsely divided into single-person price)
  const hotpot = makeRecord({
    id: 'v-lau',
    slug: 'v-lau',
    rawCategory: 'Lẩu bò',
    categories: ['lau_nuong'],
    subcategories: ['lau'],
    priceText: '150.000 – 250.000đ',
    minPriceVnd: 150000,
    maxPriceVnd: 250000,
  });
  const provider = makeProvider([hotpot]);
  const res = runFoodSessionEngine({ maxPriceVnd: 200000 }, provider);
  assert.equal(res.recommendations.length, 1);
  assert.equal(res.recommendations[0].relevance.priceCertainty, 'group_unit_price_within_budget');
  assert.match(res.recommendations[0].explanation.priceCertaintyNote, /nồi \/ nhóm/i);
});

test('E & F. Eligibility Engine deduplicates Vendor IDs, rejects corrupt/paused records, and blocks candidate DB in production mode', () => {
  const good = makeRecord({ id: 'v-1', slug: 'v-1' });
  const dup = makeRecord({ id: 'v-1', slug: 'v-1-dup' });
  const paused = makeRecord({ id: 'v-paused', slug: 'v-paused' }, { status: 'paused' });
  const blocked = makeRecord({ id: 'v-blk', slug: 'v-blk' }, { blockingFlag: true });
  const badPrice = makeRecord({
    id: 'v-bad-price',
    slug: 'v-bad-price',
    minPriceVnd: 60000,
    maxPriceVnd: 30000,
  });

  const demoAudit = evaluateEligibility([good, dup, paused, blocked, badPrice], 'demo');
  assert.equal(demoAudit.eligible.length, 1);
  assert.equal(demoAudit.eligible[0].vendorId, 'v-1');
  assert.equal(demoAudit.excluded.length, 4);

  // Production mode must reject candidate_bt records completely (P2-20)
  const prodAudit = evaluateEligibility([good], 'production');
  assert.equal(prodAudit.eligible.length, 0);
  assert.deepEqual(prodAudit.excluded[0]?.reasons, ['DATA_MODE_MISMATCH']);
});

test('G. Schedule Compatibility handles Asia/Ho_Chi_Minh boundaries, overnight spans, and conservative missing-schedule policy', () => {
  const scheduled = makeRecord(
    { id: 'v-night', slug: 'v-night' },
    {
      scheduleStatus: 'verified_scheduled',
      schedules: [
        {
          id: 's1',
          point_id: 'p1',
          weekday_iso: 5, // Friday
          start_local: '22:00',
          end_local: '02:00', // Overnight into Saturday
          active: true,
          override_status: null,
          confirmed_at: '2026-11-20T09:00:00+07:00',
          confirmed_until: '2026-12-31T23:59:59+07:00',
        },
      ],
    }
  );

  // Friday 22:00 ICT -> open (exact start inclusive)
  assert.equal(
    evaluateScheduleCompatibility(scheduled, '2026-11-27T22:00:00+07:00', true),
    'open'
  );
  // Saturday 01:30 ICT -> open (overnight)
  assert.equal(
    evaluateScheduleCompatibility(scheduled, '2026-11-28T01:30:00+07:00', true),
    'open'
  );
  // Saturday 02:00 ICT -> closed (exact end exclusive)
  assert.equal(
    evaluateScheduleCompatibility(scheduled, '2026-11-28T02:00:00+07:00', true),
    'closed'
  );

  // Missing schedule record under strict schedule requirement must be excluded conservatively
  const unverified = makeRecord({ id: 'v-unv', slug: 'v-unv' }, { scheduleStatus: 'unverified_missing' });
  const res = runFoodSessionEngine(
    { intendedAt: '2026-11-27T12:00:00+07:00', requireVerifiedSchedule: true },
    makeProvider([scheduled, unverified])
  );
  assert.equal(res.eligiblePool.length, 0);
  assert.ok(
    res.hardConstraintAudit.rejected.some(
      (r) => r.vendorId === 'v-unv' && r.failedRules.includes('EXCLUDED_SCHEDULE_UNVERIFIED')
    )
  );
});

test('H, I & L. Recommendation cap (0, 1, 3, 5, >5), honest explanations, and Phase 3 full eligible pool', () => {
  const provider = createBinhThanhCandidateProvider(getBinhThanhPlaces());

  // >5 eligible candidates: eligiblePool keeps ALL 127 for Phase 3 while recommendations cap at 5 unique
  const fullRun = runFoodSessionEngine({ sessionSeed: 'p2-cap-test' }, provider);
  assert.equal(fullRun.eligiblePool.length, 127);
  assert.equal(fullRun.recommendations.length, 5);
  assert.equal(new Set(fullRun.recommendations.map((r) => r.record.vendorId)).size, 5);

  // Verify explanations contain zero forbidden claims ("ngon nhất", "tốt nhất", "an toàn tuyệt đối", "đang mở cửa")
  for (const rec of fullRun.recommendations) {
    assert.ok(rec.explanation.reasons.length >= 2);
    const combined = [
      ...rec.explanation.reasons,
      rec.explanation.priceCertaintyNote,
      rec.explanation.scheduleTransparencyNote,
    ].join(' ');
    assert.ok(!/ngon nhất|tốt nhất|an toàn tuyệt đối|chắc chắn đang mở/i.test(combined));
  }

  // Exact 1 and 3 candidate counts: never pads to 5
  const oneProvider = makeProvider([makeRecord({ id: 'only-1', slug: 'only-1' })]);
  assert.equal(runFoodSessionEngine({}, oneProvider).recommendations.length, 1);

  const threeProvider = makeProvider([
    makeRecord({ id: 't-1', slug: 't-1' }),
    makeRecord({ id: 't-2', slug: 't-2' }),
    makeRecord({ id: 't-3', slug: 't-3' }),
  ]);
  assert.equal(runFoodSessionEngine({}, threeProvider).recommendations.length, 3);
});

test('J & M. Zero-Result Experience offers safe consented suggestions and NEVER suggests dropping vegetarianOnly', () => {
  const provider = createBinhThanhCandidateProvider(getBinhThanhPlaces());

  // Impossible combo: Vegetarian + Bánh mì chay + Bình Quới Thanh Đa + max 10.000đ
  const zeroRes = runFoodSessionEngine(
    {
      category: 'chay',
      subcategory: 'banh_mi_chay',
      vegetarianOnly: true,
      zoneId: 'bq_td',
      maxPriceVnd: 10000,
    },
    provider
  );

  assert.equal(zeroRes.status, 'zero_results');
  assert.equal(zeroRes.recommendations.length, 0);
  assert.equal(zeroRes.eligiblePool.length, 0);

  // Suggestions must NEVER propose removing vegetarianOnly
  for (const sug of zeroRes.zeroResultSuggestions) {
    assert.equal('vegetarianOnly' in sug.patch, false);
    assert.ok(sug.projectedMatchCount > 0);
  }

  // Verify engine latency on 127 places is fast (< 50ms in Node)
  assert.ok(
    zeroRes.meta.engineDurationMs < 50,
    `Expected fast engine execution (<50ms), got ${zeroRes.meta.engineDurationMs}ms`
  );
});
