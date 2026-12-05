import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeSmoothedExposureRate,
  computeSurpriseFairnessWeight,
  createMemoryExposureProvider,
  IMPRESSION_MIN_DWELL_MS,
  IMPRESSION_MIN_VISIBILITY_RATIO,
  sanitizeExposureCounts,
} from './exposure-manager';

test('Exposure Manager: separates 6 event types and enforces D11 impression qualification (>=50%, >=1000ms)', () => {
  const store = createMemoryExposureProvider();

  // 1. eligible_opportunity increments N only
  const r1 = store.recordEvent({
    sessionId: 'sess-1',
    mode: 'food',
    vendorId: 'bt-001',
    type: 'eligible_opportunity',
    timestamp: '2026-11-27T10:00:00+07:00',
  });
  assert.equal(r1.accepted, true);
  let st = store.getExposure('bt-001', 'food');
  assert.equal(st.eligibleSessions, 1);
  assert.equal(st.displayedSessions, 0);

  // 2. selected and presented MUST NOT increment impression I
  store.recordEvent({
    sessionId: 'sess-1',
    mode: 'food',
    vendorId: 'bt-001',
    type: 'selected',
    timestamp: '2026-11-27T10:00:01+07:00',
  });
  store.recordEvent({
    sessionId: 'sess-1',
    mode: 'food',
    vendorId: 'bt-001',
    type: 'presented',
    timestamp: '2026-11-27T10:00:02+07:00',
  });
  st = store.getExposure('bt-001', 'food');
  assert.equal(st.displayedSessions, 0);
  assert.equal(st.selectedCount, 1);
  assert.equal(st.presentedCount, 1);
  assert.equal(st.lastGeneratedAt, '2026-11-27T10:00:01+07:00');

  // 3. impression below D11 thresholds (< 0.5 visible or < 1000ms dwell) MUST be rejected
  const rejectedRatio = store.recordEvent({
    sessionId: 'sess-1',
    mode: 'food',
    vendorId: 'bt-001',
    type: 'impression',
    visibilityRatio: 0.49,
    dwellMs: 1200,
  });
  assert.equal(rejectedRatio.accepted, false);
  assert.equal(rejectedRatio.rejectedReason, 'IMPRESSION_THRESHOLD_NOT_MET');

  const rejectedDwell = store.recordEvent({
    sessionId: 'sess-1',
    mode: 'food',
    vendorId: 'bt-001',
    type: 'impression',
    visibilityRatio: 0.8,
    dwellMs: 999,
  });
  assert.equal(rejectedDwell.accepted, false);
  assert.equal(rejectedDwell.rejectedReason, 'IMPRESSION_THRESHOLD_NOT_MET');

  // 4. Qualified impression (>= 0.5 visible & >= 1000ms) accepted once
  const qualified = store.recordEvent({
    sessionId: 'sess-1',
    mode: 'food',
    vendorId: 'bt-001',
    type: 'impression',
    visibilityRatio: IMPRESSION_MIN_VISIBILITY_RATIO,
    dwellMs: IMPRESSION_MIN_DWELL_MS,
  });
  assert.equal(qualified.accepted, true);
  assert.equal(store.getExposure('bt-001', 'food').displayedSessions, 1);

  // 5. Duplicate impression in same session (re-render / Back / reload) MUST be deduplicated
  const dup = store.recordEvent({
    sessionId: 'sess-1',
    mode: 'food',
    vendorId: 'bt-001',
    type: 'impression',
    visibilityRatio: 1.0,
    dwellMs: 5000,
  });
  assert.equal(dup.accepted, false);
  assert.equal(dup.deduplicated, true);
  assert.equal(dup.rejectedReason, 'DUPLICATE_IDEMPOTENCY_KEY');
  assert.equal(store.getExposure('bt-001', 'food').displayedSessions, 1);

  // 6. profile_view and direction_click are tracked separately without changing N or I
  store.recordEvent({
    sessionId: 'sess-1',
    mode: 'food',
    vendorId: 'bt-001',
    type: 'profile_view',
  });
  store.recordEvent({
    sessionId: 'sess-1',
    mode: 'food',
    vendorId: 'bt-001',
    type: 'direction_click',
  });
  st = store.getExposure('bt-001', 'food');
  assert.equal(st.eligibleSessions, 1);
  assert.equal(st.displayedSessions, 1);
  assert.equal(st.profileViewCount, 1);
  assert.equal(st.directionClickCount, 1);
});

test('Exposure Manager: handles Cold Start prior E=0.5 and sanitizes corrupt/negative/impossible history', () => {
  // Cold start (N=0, I=0) -> E = (0+2)/(0+4) = 0.5, Surprise Weight = 0.2 + 0.8*(1-0.5) = 0.6
  assert.equal(computeSmoothedExposureRate(0, 0), 0.5);
  assert.equal(Math.round(computeSurpriseFairnessWeight(0.5) * 1000) / 1000, 0.6);

  // Negative values clamped cleanly
  const neg = sanitizeExposureCounts(-5, -2, 'v-neg');
  assert.equal(neg.eligibleSessions, 0);
  assert.equal(neg.displayedSessions, 0);
  assert.ok(neg.anomaly !== null);

  // Impossible I > N clamped to I = N
  const over = sanitizeExposureCounts(4, 10, 'v-over');
  assert.equal(over.eligibleSessions, 4);
  assert.equal(over.displayedSessions, 4);
  assert.ok(over.anomaly !== null);

  // Missing/NaN defaulted safely to cold-start prior
  const missing = sanitizeExposureCounts(undefined, NaN, 'v-missing');
  assert.equal(missing.eligibleSessions, 0);
  assert.equal(missing.displayedSessions, 0);
  assert.ok(missing.anomaly !== null);

  // Provider reconciles out-of-order impression to keep I <= N invariant
  const store = createMemoryExposureProvider();
  store.recordEvent({
    sessionId: 'sess-edge',
    mode: 'surprise',
    vendorId: 'bt-009',
    type: 'impression',
    visibilityRatio: 1,
    dwellMs: 1500,
  });
  const st = store.getExposure('bt-009', 'surprise');
  assert.equal(st.displayedSessions, 1);
  assert.ok(st.eligibleSessions >= st.displayedSessions);
  assert.ok(store.getAnomalyLog().length >= 1);
});
