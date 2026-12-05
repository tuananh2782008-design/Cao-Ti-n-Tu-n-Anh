import test from 'node:test';
import assert from 'node:assert/strict';
import type { BinhThanhPlace } from './binh-thanh-catalog';
import { getBinhThanhZone } from './binh-thanh-map';
import {
  createMemoryExposureProvider,
  IMPRESSION_MIN_DWELL_MS,
  IMPRESSION_MIN_VISIBILITY_RATIO,
} from './exposure-manager';
import {
  runFairFoodSession,
  runSurpriseMeReveal,
} from './fair-discovery-engine';
import { runFairnessComparisonSimulation } from './fairness-simulation';
import {
  createBinhThanhCandidateProvider,
  type EngineVendorRecord,
  type VendorDataProvider,
} from './food-session-engine';
import { inferPriceUnit } from './share-deeplink';

function makeSyntheticVendor(
  id: string,
  overrides: Partial<BinhThanhPlace> = {},
  recordOverrides: Partial<EngineVendorRecord> = {}
): EngineVendorRecord {
  const place: BinhThanhPlace = {
    id,
    slug: id,
    name: `Quán Test ${id}`,
    rawCategory: 'Cơm phần',
    categories: ['com'],
    subcategories: ['com_phan'],
    mainDishes: 'Cơm phần sinh viên',
    mustTry: 'Cơm sườn',
    priceText: '30.000 – 40.000đ',
    minPriceVnd: 30000,
    maxPriceVnd: 40000,
    address: '15 Đường D5, Phường 25, Bình Thạnh',
    locationType: 'mat_tien',
    parking: 'Rộng',
    taste: 'Thiên mặn',
    photoKey: 'com',
    isNearCampusCenter: true,
    ...overrides,
  };
  return {
    vendorId: id,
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

function makeProvider(records: EngineVendorRecord[]): VendorDataProvider {
  return {
    providerId: 'synthetic-phase3-test-provider',
    datasetLayer: 'candidate_bt',
    dataMode: 'demo',
    getVendors: () => records,
  };
}

test('Scenario A & F: Equal-relevance band favors lower-exposure vendors and preserves full eligiblePool (>5) while capping display at 5', () => {
  // 8 identical-relevance vendors: v1..v3 heavily over-exposed (E=0.80), v4..v8 under-exposed (E=0.14)
  const vendors = Array.from({ length: 8 }, (_, idx) => makeSyntheticVendor(`v${idx + 1}`));
  const provider = makeProvider(vendors);
  const exposure = createMemoryExposureProvider([
    { vendorId: 'v1', mode: 'food', eligibleSessions: 20, displayedSessions: 17 }, // E = 19/24 = 0.792
    { vendorId: 'v2', mode: 'food', eligibleSessions: 20, displayedSessions: 17 },
    { vendorId: 'v3', mode: 'food', eligibleSessions: 20, displayedSessions: 17 },
    { vendorId: 'v4', mode: 'food', eligibleSessions: 20, displayedSessions: 1 }, // E = 3/24 = 0.125
    { vendorId: 'v5', mode: 'food', eligibleSessions: 20, displayedSessions: 1 },
    { vendorId: 'v6', mode: 'food', eligibleSessions: 20, displayedSessions: 1 },
    { vendorId: 'v7', mode: 'food', eligibleSessions: 20, displayedSessions: 1 },
    { vendorId: 'v8', mode: 'food', eligibleSessions: 20, displayedSessions: 1 },
  ]);

  const result = runFairFoodSession(
    { category: 'com', maxPriceVnd: 50000, zoneId: 'ftu_d5_d2', sessionSeed: 'scen-a-01' },
    { vendorProvider: provider, exposureProvider: exposure }
  );

  // P3-02: full eligiblePool preserved (8), display capped at 5 distinct vendors
  assert.equal(result.eligiblePool.length, 8);
  assert.equal(result.recommendations.length, 5);
  const pickedIds = new Set(result.recommendations.map((r) => r.record.vendorId));
  assert.equal(pickedIds.size, 5);

  // All 5 chosen MUST be the 5 under-exposed vendors v4..v8 (NOT heavily exposed v1..v3)
  for (const id of ['v4', 'v5', 'v6', 'v7', 'v8']) {
    assert.ok(pickedIds.has(id), `Expected under-exposed vendor ${id} to be selected`);
  }
  assert.equal(pickedIds.has('v1'), false);

  // Exposure lifecycle: eligible_opportunity recorded for all 8; selected recorded for 5; impression = 0 until UI views!
  assert.equal(result.exposureEventsRecorded.eligibleOpportunityCount, 8);
  assert.equal(result.exposureEventsRecorded.selectedCount, 5);
  assert.equal(exposure.getExposure('v4', 'food').displayedSessions, 1); // unchanged until UI impression
  assert.equal(exposure.getExposure('v4', 'food').eligibleSessions, 21); // incremented by 1
});

test('Scenario B: Relevance Protection prevents low-relevance low-exposure vendor from leapfrogging high-relevance vendors (>10 pt gap)', () => {
  // 5 high-relevance vendors (exact taste Thiên mặn, full budget match, D5/D2, mặt tiền, rộng -> score ~99)
  // 1 low-relevance vendor (mismatch taste Thiên ngọt, partial budget, alley, hẹp -> score drops >25 pts) with 0 impressions!
  const highVendors = Array.from({ length: 5 }, (_, i) =>
    makeSyntheticVendor(`high-${i + 1}`, {
      taste: 'Thiên mặn',
      locationType: 'mat_tien',
      parking: 'Rộng',
      minPriceVnd: 30000,
      maxPriceVnd: 40000,
    })
  );
  const lowVendor = makeSyntheticVendor('low-underexposed', {
    taste: 'Thiên ngọt',
    locationType: 'trong_hem',
    parking: 'Không có',
    minPriceVnd: 45000,
    maxPriceVnd: 85000,
    mustTry: null,
  });

  const exposure = createMemoryExposureProvider([
    ...highVendors.map((v) => ({
      vendorId: v.vendorId,
      mode: 'food' as const,
      eligibleSessions: 30,
      displayedSessions: 29, // very high exposure E = 31/34 = 0.912
    })),
    {
      vendorId: 'low-underexposed',
      mode: 'food',
      eligibleSessions: 30,
      displayedSessions: 0, // very low exposure E = 2/34 = 0.059
    },
  ]);

  const result = runFairFoodSession(
    {
      category: 'com',
      maxPriceVnd: 50000,
      zoneId: 'ftu_d5_d2',
      taste: 'Thiên mặn',
      sessionSeed: 'scen-b-01',
    },
    { vendorProvider: makeProvider([...highVendors, lowVendor]), exposureProvider: exposure }
  );

  // Verify Relevance gap > 10 points separates them into distinct bands
  assert.ok(result.relevanceBands.length >= 2);
  const pickedIds = result.recommendations.map((r) => r.record.vendorId);
  assert.equal(pickedIds.length, 5);
  assert.equal(
    pickedIds.includes('low-underexposed'),
    false,
    'Relevance Protection MUST block >10-pt lower-relevance vendor from leapfrogging via low exposure'
  );
});

test('Scenario C & J: Cold Start vendor receives neutral E=0.5 prior and ineligible/paused vendor NEVER reappears regardless of exposure history', () => {
  const coldVendor = makeSyntheticVendor('v-cold');
  const overExposed = makeSyntheticVendor('v-over');
  const underExposed = makeSyntheticVendor('v-under');
  const pausedVendor = makeSyntheticVendor('v-paused', {}, { status: 'paused' });

  const exposure = createMemoryExposureProvider([
    { vendorId: 'v-over', mode: 'food', eligibleSessions: 20, displayedSessions: 18 }, // E = 20/24 = 0.833
    { vendorId: 'v-under', mode: 'food', eligibleSessions: 20, displayedSessions: 0 }, // E = 2/24 = 0.083
    { vendorId: 'v-paused', mode: 'food', eligibleSessions: 50, displayedSessions: 0 }, // E = 0.037 but PAUSED!
  ]);

  const result = runFairFoodSession(
    { category: 'com', maxPriceVnd: 50000, sessionSeed: 'scen-cj-01' },
    {
      vendorProvider: makeProvider([coldVendor, overExposed, underExposed, pausedVendor]),
      exposureProvider: exposure,
      policy: { maxFoodSessionResults: 2 },
    }
  );

  // Paused vendor MUST be excluded by Eligibility Gate (Scenario J)
  assert.equal(
    result.eligiblePool.some((c) => c.record.vendorId === 'v-paused'),
    false
  );
  // Cold start gets neutral E = 0.5: beats overExposed (0.833), trails underExposed (0.083)
  const coldEntry = result.eligiblePool.find((c) => c.record.vendorId === 'v-cold');
  assert.equal(coldEntry?.exposureRate, 0.5);
  assert.equal(coldEntry?.isColdStart, true);

  const pickedIds = new Set(result.recommendations.map((r) => r.record.vendorId));
  assert.ok(pickedIds.has('v-under'));
  assert.ok(pickedIds.has('v-cold'));
  assert.equal(pickedIds.has('v-over'), false);
});

test('Scenario E & G: Small candidate pool (0..4) never pads to 5, and live Exposure updates dynamically rotate results across consecutive sessions', () => {
  // Small pool of 3 vendors -> returns exactly 3 (never pads to 5)
  const threeVendors = [
    makeSyntheticVendor('s1'),
    makeSyntheticVendor('s2'),
    makeSyntheticVendor('s3'),
  ];
  const smallRes = runFairFoodSession(
    { category: 'com', sessionSeed: 'scen-e-3' },
    { vendorProvider: makeProvider(threeVendors), exposureProvider: createMemoryExposureProvider() }
  );
  assert.equal(smallRes.recommendations.length, 3);

  // Dynamic feedback loop (Scenario G): 6 equal vendors, cap 2 per session -> after 3 sessions with impressions, all 6 discovered
  const sixVendors = Array.from({ length: 6 }, (_, i) => makeSyntheticVendor(`g${i + 1}`));
  const dynExposure = createMemoryExposureProvider();
  const discovered = new Set<string>();

  for (let s = 1; s <= 3; s += 1) {
    const ts = `2026-11-27T11:0${s}:00+07:00`;
    const res = runFairFoodSession(
      { category: 'com', sessionSeed: `scen-g-${s}` },
      {
        vendorProvider: makeProvider(sixVendors),
        exposureProvider: dynExposure,
        policy: { maxFoodSessionResults: 2 },
        timestamp: ts,
      }
    );
    for (const rec of res.recommendations) {
      discovered.add(rec.record.vendorId);
      dynExposure.recordEvent({
        sessionId: res.sessionId,
        mode: 'food',
        vendorId: rec.record.vendorId,
        type: 'impression',
        timestamp: ts,
        visibilityRatio: IMPRESSION_MIN_VISIBILITY_RATIO,
        dwellMs: IMPRESSION_MIN_DWELL_MS,
      });
    }
  }
  assert.equal(discovered.size, 6, 'Fair Discovery feedback loop should cover all 6 equal vendors in 3 sessions of 2');
});

test('Scenario I: Surprise Me enforces 1 initial + 2 rerolls max, zero repeats, Relevance Protection, exhausted pool handling, and banned-claim safety', () => {
  const realProvider = createBinhThanhCandidateProvider();
  const exposure = createMemoryExposureProvider();
  const seen: string[] = [];

  // 3 reveals on real Bình Thạnh DB with hard constraint category=com, maxPriceVnd=50000
  for (let turn = 1; turn <= 3; turn += 1) {
    const res = runSurpriseMeReveal(
      { category: 'com', maxPriceVnd: 50000, sessionSeed: 'surp-sess-1' },
      seen,
      { vendorProvider: realProvider, exposureProvider: exposure, draw: (turn - 1) * 0.3 }
    );
    assert.equal(res.status, 'revealed');
    assert.ok(res.picked !== null);
    assert.equal(res.revealNumber, turn);
    assert.equal(res.remainingRerolls, 3 - turn);
    // Hard constraints preserved
    assert.ok(res.picked.record.place.categories.includes('com'));
    assert.ok(res.picked.record.place.minPriceVnd <= 50000);
    // Zero repeats
    assert.equal(seen.includes(res.picked.record.vendorId), false);
    // Zero banned explanation claims (Section 20)
    const explanationText = [
      ...res.picked.explanation.reasons,
      res.picked.explanation.priceCertaintyNote,
      res.picked.explanation.scheduleTransparencyNote,
    ].join(' ');
    assert.equal(
      /ngon nhất|tốt nhất|an toàn tuyệt đối|chắc chắn đang bán|ít khách nên được ưu tiên|khó khăn về tài chính/i.test(
        explanationText
      ),
      false
    );
    seen.push(res.picked.record.vendorId);
  }

  // 4th attempt MUST hit limit_reached and return null
  const fourth = runSurpriseMeReveal(
    { category: 'com', maxPriceVnd: 50000, sessionSeed: 'surp-sess-1' },
    seen,
    { vendorProvider: realProvider, exposureProvider: exposure, draw: 0.5 }
  );
  assert.equal(fourth.status, 'limit_reached');
  assert.equal(fourth.picked, null);
  assert.equal(fourth.remainingRerolls, 0);

  // Pool with only 2 eligible vendors -> 3rd attempt MUST return 'exhausted' (never repeats!)
  const tinyProvider = makeProvider([makeSyntheticVendor('tiny-1'), makeSyntheticVendor('tiny-2')]);
  const r1 = runSurpriseMeReveal({ category: 'com', sessionSeed: 'tiny-s' }, [], {
    vendorProvider: tinyProvider,
    exposureProvider: createMemoryExposureProvider(),
    draw: 0.1,
  });
  assert.equal(r1.status, 'revealed');
  const r2 = runSurpriseMeReveal({ category: 'com', sessionSeed: 'tiny-s' }, r1.seenVendorIds, {
    vendorProvider: tinyProvider,
    exposureProvider: createMemoryExposureProvider(),
    draw: 0.1,
  });
  assert.equal(r2.status, 'revealed');
  const r3 = runSurpriseMeReveal({ category: 'com', sessionSeed: 'tiny-s' }, r2.seenVendorIds, {
    vendorProvider: tinyProvider,
    exposureProvider: createMemoryExposureProvider(),
    draw: 0.1,
  });
  assert.equal(r3.status, 'exhausted');
  assert.equal(r3.picked, null);
  assert.equal(r3.unseenRemainingCount, 0);
});

test('Scenario D & Section 18/19: 200-session Fairness Simulation proves higher coverage & lower concentration than Baseline with zero hard-constraint violations', () => {
  const comparison = runFairnessComparisonSimulation({ sessions: 200, seed: 20261127 });

  assert.equal(comparison.baseline.hardConstraintViolations, 0);
  assert.equal(comparison.fairDiscovery.hardConstraintViolations, 0);

  // Fair Discovery must discover strictly more unique eligible vendors than static Relevance-only baseline
  assert.ok(
    comparison.fairDiscovery.vendorCoverageRate > comparison.baseline.vendorCoverageRate,
    `Expected Fair Discovery coverage (${comparison.fairDiscovery.vendorCoverageRate}) > baseline (${comparison.baseline.vendorCoverageRate})`
  );
  // Fair Discovery must reduce Gini concentration and Top-20% dominance
  assert.ok(
    comparison.fairDiscovery.impressionGini < comparison.baseline.impressionGini,
    `Expected Fair Discovery Gini (${comparison.fairDiscovery.impressionGini}) < baseline (${comparison.baseline.impressionGini})`
  );
  assert.ok(
    comparison.fairDiscovery.top20PercentImpressionShare <
      comparison.baseline.top20PercentImpressionShare,
    `Expected Fair Discovery Top-20% share (${comparison.fairDiscovery.top20PercentImpressionShare}) < baseline (${comparison.baseline.top20PercentImpressionShare})`
  );
  // Relevance Protection keeps mean relevance drop strictly within the 10-point equivalence band
  assert.ok(
    Math.abs(comparison.deltas.relevanceDelta) <= 10,
    `Expected mean relevance delta (${comparison.deltas.relevanceDelta}) within 10-pt Relevance Protection band`
  );
});

test('Same-session refresh idempotency: re-running runFairFoodSession with an existing sessionId returns identical vendors and records zero extra events', () => {
  const realProvider = createBinhThanhCandidateProvider();
  const exposure = createMemoryExposureProvider();

  const first = runFairFoodSession(
    { category: 'com', maxPriceVnd: 50000, zoneId: 'ftu_d5_d2', sessionSeed: 'reload-idem-01' },
    { vendorProvider: realProvider, exposureProvider: exposure }
  );
  const eventsAfterFirst = exposure.getEventLog().length;

  const second = runFairFoodSession(
    { category: 'com', maxPriceVnd: 50000, zoneId: 'ftu_d5_d2', sessionSeed: 'reload-idem-01' },
    { vendorProvider: realProvider, exposureProvider: exposure }
  );
  const eventsAfterSecond = exposure.getEventLog().length;

  assert.deepEqual(
    second.recommendations.map((r) => r.record.vendorId),
    first.recommendations.map((r) => r.record.vendorId),
    'Refreshing the same sessionId must preserve the exact locked recommendations'
  );
  assert.equal(eventsAfterSecond, eventsAfterFirst, 'Zero duplicate events may be recorded on same-session reload');
  assert.equal(second.exposureEventsRecorded.eligibleOpportunityCount, 0);
  assert.equal(second.exposureEventsRecorded.selectedCount, 0);
});

