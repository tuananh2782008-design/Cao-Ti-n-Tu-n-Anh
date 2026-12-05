import test from 'node:test';
import assert from 'node:assert/strict';
import testCasesRaw from '../../tests/fixtures/test_cases.json';
import { resolveRuntimeConfig } from './env-config';
import {
  calculateExposureRate,
  calculateSurpriseWeight,
  filterDiscoveryCandidates,
  recommendFoodSession,
  revealSurpriseVendor,
  type FoodSessionFilters,
} from './fair-discovery';
import {
  getDefaultDemoFilters,
  getDemoDataset,
  getDemoExposureHistory,
} from './demo-session-store';

interface FixtureCase {
  id: string;
  description: string;
  filter_overrides: Partial<FoodSessionFilters>;
  expected_eligible_ids: string[];
  expected_selected_ids: string[];
}

const cases = testCasesRaw as FixtureCase[];

test('env-config: demo mode with ENABLE_REAL_PILOT=false does not require Supabase keys', () => {
  const cfg = resolveRuntimeConfig({
    APP_DATA_MODE: 'demo',
    ENABLE_REAL_PILOT: 'false',
  });
  assert.equal(cfg.dataMode, 'demo');
  assert.equal(cfg.enableRealPilot, false);
  assert.equal(cfg.requiresSupabase, false);
  assert.equal(cfg.hasPersistentDatabase, false);
  assert.ok(cfg.nonPersistentFeatures.length > 0);
});

test('env-config: production mode or ENABLE_REAL_PILOT=true fails closed without Supabase credentials', () => {
  assert.throws(
    () =>
      resolveRuntimeConfig({
        APP_DATA_MODE: 'production',
        ENABLE_REAL_PILOT: 'false',
      }),
    /Missing: NEXT_PUBLIC_SUPABASE_URL/
  );

  assert.throws(
    () =>
      resolveRuntimeConfig({
        APP_DATA_MODE: 'demo',
        ENABLE_REAL_PILOT: 'true',
      }),
    /Missing: NEXT_PUBLIC_SUPABASE_URL/
  );

  const prodValid = resolveRuntimeConfig({
    APP_DATA_MODE: 'production',
    ENABLE_REAL_PILOT: 'true',
    NEXT_PUBLIC_SUPABASE_URL: 'https://example.supabase.co',
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test',
    SUPABASE_SECRET_KEY: 'sb_secret_test',
  });
  assert.equal(prodValid.dataMode, 'production');
  assert.equal(prodValid.requiresSupabase, true);
  assert.equal(prodValid.hasPersistentDatabase, true);
});

test('Fair Discovery matches all 12 V3.0 reference fixture cases (TC01-TC12)', () => {
  const baseFilters = getDefaultDemoFilters();
  const dataset = getDemoDataset();
  const foodHistory = getDemoExposureHistory('food');

  for (const tc of cases) {
    const filters: FoodSessionFilters = { ...baseFilters, ...tc.filter_overrides };
    const candidates = filterDiscoveryCandidates(filters, dataset);
    const eligibleIds = candidates.map((c) => c.vendorId).sort();
    assert.deepEqual(
      eligibleIds,
      [...tc.expected_eligible_ids].sort(),
      `${tc.id} (${tc.description}) eligible mismatch`
    );

    const recommended = recommendFoodSession(candidates, foodHistory, 'test');
    const selectedIds = recommended.map((r) => r.vendorId).sort();
    assert.deepEqual(
      selectedIds,
      [...tc.expected_selected_ids].sort(),
      `${tc.id} (${tc.description}) selected mismatch`
    );
    assert.ok(recommended.length <= 5, `${tc.id} must never exceed 5 results`);
  }
});

test('Exposure prior, invalid history rejection, and Surprise Me weights match reference oracle', () => {
  assert.equal(calculateExposureRate(0, 0), 0.5);
  assert.ok(Math.abs(calculateSurpriseWeight(0, 0) - 0.6) < 1e-9);
  assert.ok(calculateSurpriseWeight(100, 10) > calculateSurpriseWeight(100, 80));

  for (const [n, i] of [
    [1, 2],
    [-1, 0],
    [2, -1],
  ]) {
    assert.throws(() => calculateExposureRate(n, i), /invalid history/);
  }
});

test('Surprise Me enforces max 3 unique reveals and never repeats vendors', () => {
  const dataset = getDemoDataset();
  const candidates = filterDiscoveryCandidates(getDefaultDemoFilters(), dataset);
  const surpriseHistory = getDemoExposureHistory('surprise');
  const seen: string[] = [];

  for (const draw of [0, 0.5, 0.999]) {
    const picked = revealSurpriseVendor(candidates, surpriseHistory, seen, draw);
    assert.ok(picked !== null);
    seen.push(picked.vendorId);
  }

  assert.equal(new Set(seen).size, 3);
  assert.equal(revealSurpriseVendor(candidates, surpriseHistory, seen, 0), null);
});

test('Item price matching (BR04/BR18) and strict allergy exclusion fail-closed (BR13)', () => {
  const dataset = getDemoDataset();
  const base = getDefaultDemoFilters();

  const crispyAt30k = filterDiscoveryCandidates(
    { ...base, tastePreferences: ['crispy'], maxPriceVnd: 30000 },
    dataset
  ).find((c) => c.vendorId === 'v01');
  assert.equal(crispyAt30k?.itemId, 'm01');

  const crispyAt45k = filterDiscoveryCandidates(
    { ...base, tastePreferences: ['crispy'], maxPriceVnd: 45000 },
    dataset
  ).find((c) => c.vendorId === 'v01');
  assert.equal(crispyAt45k?.itemId, 'm01b');

  // v04 has cross_contact_known=false, so allergy-related egg exclusion must exclude v04 too
  const allergySafe = filterDiscoveryCandidates(
    { ...base, excludedIngredients: ['egg'], allergyRelated: true },
    dataset
  );
  assert.ok(!allergySafe.some((c) => c.vendorId === 'v04'));
});
