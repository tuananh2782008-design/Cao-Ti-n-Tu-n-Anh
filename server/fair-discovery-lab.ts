import crypto from 'node:crypto';
import type { LocalPhase5Database } from './db-store';
import {
  createMemoryExposureProvider,
  IMPRESSION_MIN_DWELL_MS,
  IMPRESSION_MIN_VISIBILITY_RATIO,
} from '../src/lib/exposure-manager';
import {
  buildFairCandidatePool,
  DEFAULT_FAIR_DISCOVERY_POLICY,
  partitionRelevanceBands,
  runFairFoodSession,
  runSurpriseMeReveal,
  selectBaselineRelevanceRecommendations,
} from '../src/lib/fair-discovery-engine';
import {
  createBinhThanhCandidateProvider,
  runFoodSessionEngine,
  type FoodSessionRawInput,
  type VendorDataProvider,
} from '../src/lib/food-session-engine';
import { SYNTHETIC_DEMO_PLACES } from '../src/lib/synthetic-demo-catalog';
import {
  computeIQR,
  computeJainsFairnessIndex,
  computeMean,
  computeSafeGini,
  computeSafeTopKShare,
  computeStdDev,
  safePercent,
} from '../src/lib/analytics-metrics';
import type { BinhThanhPlace } from '../src/lib/binh-thanh-catalog';

/**
 * GÓC ĂN NGON — Phase 6C Reproducible Offline Fair Discovery Evaluation Lab
 *
 * Hard invariants:
 * - Strictly isolated: runs ONLY on ephemeral in-memory ExposureDataProvider.
 *   NEVER writes a single row into `exposure_events` or `analytics_events`!
 * - Preserves the exact locked V3.0 Fair Discovery formula (E=(I+2)/(N+4), F=1-E, w=0.2+0.8*F,
 *   10-pt Relevance Bands, Food Session cap 5, Surprise Me 1+2 rerolls no repeats).
 * - Fair Baseline (Algorithm A — Relevance-only Baseline): identical Hard Constraints,
 *   identical Eligible Pool, identical matched item, relevance-first + fixed deterministic tie-breaking,
 *   PLUS an explicit Sensitivity Baseline (seeded random tie-breaking within tied relevance)
 *   so conclusions never depend on a contrived weak baseline.
 * - Never labels Algorithm A as Google Maps, GrabFood, or ShopeeFood.
 */

export type ExperimentDatasetId = 'internal_preview_127' | 'public_demo_18';
export type ExperimentMode = 'food_session' | 'surprise_me';

export interface DiverseScenarioProfile {
  id: string;
  label: string;
  scenarioClass:
    | 'common_large_pool'
    | 'medium_pool'
    | 'rare_small_pool'
    | 'equal_relevance_no_soft'
    | 'multi_band_soft_prefs'
    | 'zero_result_stress'
    | 'category_shift';
  weight: number;
  input: Omit<FoodSessionRawInput, 'sessionSeed'>;
}

/**
 * Multi-scenario demand mix explicitly covering every requirement in Section 38:
 * common demand, rare demand, pool < 5, pool > 5, zero-result, equal relevance,
 * multi-band preferences, and category shifts.
 */
export const PHASE6_DIVERSE_SCENARIO_MIX: readonly DiverseScenarioProfile[] = [
  {
    id: 'sc_com_d5_common',
    label: 'Cơm sinh viên <= 50k quanh D5/D2 (phổ biến, pool > 5)',
    scenarioClass: 'common_large_pool',
    weight: 0.18,
    input: { category: 'com', maxPriceVnd: 50000, zoneId: 'ftu_d5_d2', taste: 'Thiên mặn' },
  },
  {
    id: 'sc_bun_pho_equal_rel',
    label: 'Bún/Phở <= 55k toàn Bình Thạnh (không soft prefs -> equal relevance)',
    scenarioClass: 'equal_relevance_no_soft',
    weight: 0.16,
    input: { category: 'bun_pho', maxPriceVnd: 55000, zoneId: 'all' },
  },
  {
    id: 'sc_an_vat_multiband',
    label: 'Ăn vặt <= 40k có ưu tiên khẩu vị + chỗ gửi xe (nhiều relevance bands)',
    scenarioClass: 'multi_band_soft_prefs',
    weight: 0.14,
    input: { category: 'an_vat', maxPriceVnd: 40000, zoneId: 'all', taste: 'Hài hòa', wideParkingOnly: true },
  },
  {
    id: 'sc_nuoc_uong_common',
    label: 'Nước uống học bài <= 45k toàn khu vực (pool > 5)',
    scenarioClass: 'common_large_pool',
    weight: 0.14,
    input: { category: 'nuoc_uong', maxPriceVnd: 45000, zoneId: 'all' },
  },
  {
    id: 'sc_chay_rare',
    label: 'Quán chay <= 45k (nhu cầu hiếm, pool <= 5)',
    scenarioClass: 'rare_small_pool',
    weight: 0.1,
    input: { category: 'chay', vegetarianOnly: true, maxPriceVnd: 45000, zoneId: 'all' },
  },
  {
    id: 'sc_lau_nuong_shift',
    label: 'Lẩu & Nướng đi nhóm (dịch chuyển danh mục)',
    scenarioClass: 'category_shift',
    weight: 0.1,
    input: { category: 'lau_nuong', maxPriceVnd: 150000, zoneId: 'all' },
  },
  {
    id: 'sc_an_vat_budget',
    label: 'Ăn vặt <= 35k quanh XVNT/Ung Văn Khiêm',
    scenarioClass: 'medium_pool',
    weight: 0.1,
    input: { category: 'an_vat', maxPriceVnd: 35000, zoneId: 'xvnt_uvk' },
  },
  {
    id: 'sc_com_budget_strict',
    label: 'Cơm <= 35k quanh D5/D2 (ngân sách sinh viên tiết kiệm)',
    scenarioClass: 'medium_pool',
    weight: 0.05,
    input: { category: 'com', maxPriceVnd: 35000, zoneId: 'ftu_d5_d2' },
  },
  {
    id: 'sc_zero_result_stress',
    label: 'Lẩu & Nướng chay <= 15k (kiểm chứng zero-result & không nới Hard Constraints)',
    scenarioClass: 'zero_result_stress',
    weight: 0.03,
    input: { category: 'lau_nuong', vegetarianOnly: true, maxPriceVnd: 15000, zoneId: 'ftu_d5_d2' },
  },
];

function createMulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface PolicyEvaluationMetrics {
  policyId:
    | 'algorithm_a_relevance_fixed'
    | 'algorithm_a_sensitivity_random_tiebreak'
    | 'algorithm_b_fair_discovery_v3'
    | 'surprise_baseline_uniform_top_band'
    | 'surprise_fair_weighted_v3';
  policyLabel: string;
  sessionsSimulated: number;
  nonEmptySessions: number;
  zeroResultSessions: number;
  hardConstraintViolations: number;
  repeatVendorViolations: number;
  totalRecommendationsGenerated: number;
  totalSimulatedImpressions: number;
  meanRelevanceScore: number | null;
  uniqueEligibleVendors: number;
  uniqueGeneratedVendors: number;
  uniqueSimulatedImpressedVendors: number;
  neverExposedEligibleCount: number;
  generatedCoveragePct: number | null;
  simulatedImpressionCoveragePct: number | null;
  neverExposedEligiblePct: number | null;
  exposureRateStdDev: number | null;
  exposureRateIqr: number | null;
  impressionGini: number | null;
  jainsFairnessIndex: number | null;
  top20PercentSharePct: number | null;
  coldStartEligibleCount: number;
  coldStartDiscoveredCount: number;
  coldStartCoveragePct: number | null;
  positionExposure: Array<{ position: number; generated: number; simulatedImpressions: number }>;
  exposureRateHistogram: Array<{ bucket: string; count: number }>;
}

export interface FairDiscoveryExperimentReport {
  experimentId: string;
  datasetId: ExperimentDatasetId;
  datasetHash: string;
  catalogCount: number;
  algorithmVersion: string;
  businessRuleVersion: string;
  randomSeed: number;
  mode: ExperimentMode;
  sessionCount: number;
  runtimeMs: number;
  environment: string;
  parameters: {
    relevanceBandWidth: number;
    maxFoodSessionResults: number;
    maxSurpriseReveals: number;
    visibilityModel: 'full_card_visibility' | 'position_decay_model';
    coldStartInjectedVendors: number;
    highHistoryPreSeededVendors: number;
  };
  assumptions: string[];
  algorithmA: PolicyEvaluationMetrics;
  sensitivityBaseline?: PolicyEvaluationMetrics;
  algorithmB: PolicyEvaluationMetrics;
  deltas: {
    relevanceDelta: number | null;
    coverageDeltaPct: number | null;
    neverExposedDeltaCount: number;
    giniDelta: number | null;
    jainDelta: number | null;
    top20ShareDeltaPct: number | null;
    stdDevDelta: number | null;
    coldStartDeltaPct: number | null;
  };
  honestConclusion: string;
}

function buildScenarioSequence(sessions: number, seed: number): FoodSessionRawInput[] {
  const rng = createMulberry32(seed);
  const totalWeight = PHASE6_DIVERSE_SCENARIO_MIX.reduce((acc, s) => acc + s.weight, 0);
  const seq: FoodSessionRawInput[] = [];
  for (let i = 0; i < sessions; i += 1) {
    let ptr = rng() * totalWeight;
    let picked = PHASE6_DIVERSE_SCENARIO_MIX[PHASE6_DIVERSE_SCENARIO_MIX.length - 1];
    for (const sc of PHASE6_DIVERSE_SCENARIO_MIX) {
      if (ptr < sc.weight) {
        picked = sc;
        break;
      }
      ptr -= sc.weight;
    }
    seq.push({
      ...picked.input,
      sessionSeed: `exp-${seed}-s${String(i + 1).padStart(4, '0')}`,
    });
  }
  return seq;
}

function summarizePolicyMetrics(params: {
  policyId: PolicyEvaluationMetrics['policyId'];
  policyLabel: string;
  sessionsSimulated: number;
  nonEmptySessions: number;
  zeroResultSessions: number;
  hardConstraintViolations: number;
  repeatVendorViolations: number;
  totalRelevanceSum: number;
  totalGenerated: number;
  totalSimulatedImpressions: number;
  eligibleCounts: Map<string, number>;
  generatedCounts: Map<string, number>;
  impressionCounts: Map<string, number>;
  coldStartVendorIds: Set<string>;
  positionGen: Map<number, number>;
  positionImp: Map<number, number>;
}): PolicyEvaluationMetrics {
  const eligibleIds = Array.from(params.eligibleCounts.keys());
  const uniqueEligible = eligibleIds.length;
  const uniqueGenerated = eligibleIds.filter((id) => (params.generatedCounts.get(id) ?? 0) > 0).length;
  const uniqueImpressed = eligibleIds.filter((id) => (params.impressionCounts.get(id) ?? 0) > 0).length;
  const neverExposed = uniqueEligible - uniqueImpressed;

  const impressionValues = eligibleIds.map((id) => params.impressionCounts.get(id) ?? 0);
  const rawRates = eligibleIds.map((id) => {
    const n = params.eligibleCounts.get(id) ?? 0;
    const imp = params.impressionCounts.get(id) ?? 0;
    return n > 0 ? imp / n : 0;
  });

  const coldStartEligible = eligibleIds.filter((id) => params.coldStartVendorIds.has(id));
  const coldStartDiscovered = coldStartEligible.filter(
    (id) => (params.impressionCounts.get(id) ?? 0) > 0
  );

  // Build 5-bucket histogram of raw exposure rate [0], (0-25%], (25-50%], (50-75%], (75-100%]
  const buckets = [
    { bucket: '0% (Chưa hiển thị)', count: 0 },
    { bucket: '1–25%', count: 0 },
    { bucket: '26–50%', count: 0 },
    { bucket: '51–75%', count: 0 },
    { bucket: '76–100%', count: 0 },
  ];
  for (const r of rawRates) {
    if (r <= 0) buckets[0].count += 1;
    else if (r <= 0.25) buckets[1].count += 1;
    else if (r <= 0.5) buckets[2].count += 1;
    else if (r <= 0.75) buckets[3].count += 1;
    else buckets[4].count += 1;
  }

  const top20 = computeSafeTopKShare(impressionValues, 0.2);

  return {
    policyId: params.policyId,
    policyLabel: params.policyLabel,
    sessionsSimulated: params.sessionsSimulated,
    nonEmptySessions: params.nonEmptySessions,
    zeroResultSessions: params.zeroResultSessions,
    hardConstraintViolations: params.hardConstraintViolations,
    repeatVendorViolations: params.repeatVendorViolations,
    totalRecommendationsGenerated: params.totalGenerated,
    totalSimulatedImpressions: params.totalSimulatedImpressions,
    meanRelevanceScore:
      params.totalGenerated > 0
        ? Math.round((params.totalRelevanceSum / params.totalGenerated) * 100) / 100
        : null,
    uniqueEligibleVendors: uniqueEligible,
    uniqueGeneratedVendors: uniqueGenerated,
    uniqueSimulatedImpressedVendors: uniqueImpressed,
    neverExposedEligibleCount: neverExposed,
    generatedCoveragePct: safePercent(uniqueGenerated, uniqueEligible),
    simulatedImpressionCoveragePct: safePercent(uniqueImpressed, uniqueEligible),
    neverExposedEligiblePct: safePercent(neverExposed, uniqueEligible),
    exposureRateStdDev: computeStdDev(rawRates),
    exposureRateIqr: computeIQR(rawRates),
    impressionGini: computeSafeGini(impressionValues),
    jainsFairnessIndex: computeJainsFairnessIndex(rawRates),
    top20PercentSharePct: top20 !== null ? Math.round(top20 * 10000) / 100 : null,
    coldStartEligibleCount: coldStartEligible.length,
    coldStartDiscoveredCount: coldStartDiscovered.length,
    coldStartCoveragePct: safePercent(coldStartDiscovered.length, coldStartEligible.length),
    positionExposure: [1, 2, 3, 4, 5].map((pos) => ({
      position: pos,
      generated: params.positionGen.get(pos) ?? 0,
      simulatedImpressions: params.positionImp.get(pos) ?? 0,
    })),
    exposureRateHistogram: buckets,
  };
}

/**
 * Resolves the exact vendor catalog (Public Demo 18 or Internal Preview 127 from SQLite)
 * and computes a deterministic SHA-256 dataset hash for reproducibility.
 */
export function resolveExperimentCatalog(
  store: LocalPhase5Database,
  datasetId: ExperimentDatasetId
): { places: BinhThanhPlace[]; datasetHash: string; vendorProvider: VendorDataProvider } {
  const places: BinhThanhPlace[] =
    datasetId === 'public_demo_18'
      ? [...SYNTHETIC_DEMO_PLACES]
      : store.listCandidateVendorsAsPreviewPlaces();

  const hashPayload = places
    .map((p) => `${p.id}|${p.name}|${p.categories.join(',')}|${p.minPriceVnd}|${p.address}`)
    .sort()
    .join('\n');
  const datasetHash = crypto.createHash('sha256').update(hashPayload).digest('hex').slice(0, 16);
  const vendorProvider = createBinhThanhCandidateProvider(places);

  return { places, datasetHash, vendorProvider };
}

/**
 * Runs a complete, deterministic, strictly isolated Counterfactual Evaluation Experiment
 * for either Food Session (Algorithm A Fixed + Sensitivity Random Tie-Break vs Algorithm B Fair V3.0)
 * or Surprise Me (Uniform-in-top-band Baseline vs Fair Weighted W=0.2+0.8*F with 1+2 reroll cap).
 */
export function runCounterfactualExperiment(
  store: LocalPhase5Database,
  options: {
    datasetId: ExperimentDatasetId;
    mode: ExperimentMode;
    sessionCount: number;
    seed?: number;
    visibilityModel?: 'full_card_visibility' | 'position_decay_model';
    environment?: string;
  }
): FairDiscoveryExperimentReport {
  const startPerf = performance.now();
  const sessionCount = Math.max(10, Math.min(2000, Math.round(options.sessionCount)));
  const seed = options.seed ?? 20261201;
  const visibilityModel = options.visibilityModel ?? 'full_card_visibility';
  const { places, datasetHash, vendorProvider } = resolveExperimentCatalog(store, options.datasetId);

  // Split catalog deterministically: 25% pre-seeded with historical exposure (N=16, I=12),
  // 25% explicitly marked as cold-start new vendors (N=0, I=0), 50% neutral (N=0, I=0).
  const sortedIds = places.map((p) => p.id).sort();
  const highHistoryIds = new Set(sortedIds.filter((_, idx) => idx % 4 === 0));
  const coldStartIds = new Set(sortedIds.filter((_, idx) => idx % 4 === 1));

  const buildPreSeededExposureStore = (expMode: 'food' | 'surprise') => {
    const expStore = createMemoryExposureProvider();
    const seedTs = '2026-11-20T10:00:00.000Z';
    for (const vid of highHistoryIds) {
      for (let s = 1; s <= 16; s += 1) {
        const sid = `prehist-${s}`;
        expStore.recordEvent({
          sessionId: sid,
          mode: expMode,
          vendorId: vid,
          type: 'eligible_opportunity',
          timestamp: seedTs,
        });
        if (s <= 12) {
          expStore.recordEvent({
            sessionId: sid,
            mode: expMode,
            vendorId: vid,
            type: 'selected',
            timestamp: seedTs,
          });
          expStore.recordEvent({
            sessionId: sid,
            mode: expMode,
            vendorId: vid,
            type: 'impression',
            timestamp: seedTs,
            visibilityRatio: IMPRESSION_MIN_VISIBILITY_RATIO,
            dwellMs: IMPRESSION_MIN_DWELL_MS,
          });
        }
      }
    }
    return expStore;
  };

  // Position visibility probabilities applied identically to both algorithms when position_decay_model is selected
  const POSITION_VIS_PROB: Record<number, number> = { 1: 1.0, 2: 0.96, 3: 0.9, 4: 0.82, 5: 0.72 };
  const isCardVisibleInSimulation = (pos: number, rng: () => number) =>
    visibilityModel === 'full_card_visibility' ? true : rng() < (POSITION_VIS_PROB[pos] ?? 0.7);

  const sequence = buildScenarioSequence(sessionCount, seed);
  const baseEpochMs = Date.parse('2026-12-01T08:00:00+07:00');

  let algorithmA: PolicyEvaluationMetrics;
  let sensitivityBaseline: PolicyEvaluationMetrics | undefined;
  let algorithmB: PolicyEvaluationMetrics;

  if (options.mode === 'food_session') {
    // --- 1. Algorithm A — Relevance-only Baseline (Fixed deterministic tie-breaking) ---
    const runBaselineFood = (randomTieBreak: boolean): PolicyEvaluationMetrics => {
      const elig = new Map<string, number>();
      const gen = new Map<string, number>();
      const imp = new Map<string, number>();
      const posGen = new Map<number, number>();
      const posImp = new Map<number, number>();
      const expStore = buildPreSeededExposureStore('food');
      const tieRng = createMulberry32(seed + 7919);
      const visRng = createMulberry32(seed + 31337);

      let nonEmpty = 0;
      let zero = 0;
      let relSum = 0;
      let totalGen = 0;
      let totalImp = 0;
      let hcViolations = 0;

      for (const req of sequence) {
        const phase2 = runFoodSessionEngine(
          req,
          vendorProvider,
          DEFAULT_FAIR_DISCOVERY_POLICY.maxFoodSessionResults
        );
        const fairPool = buildFairCandidatePool(phase2.eligiblePool, expStore, 'food');
        let recs;
        if (!randomTieBreak) {
          recs = selectBaselineRelevanceRecommendations(
            fairPool,
            phase2.validation.normalized,
            DEFAULT_FAIR_DISCOVERY_POLICY.maxFoodSessionResults
          );
        } else {
          // Sensitivity Baseline: exact same Relevance DESC, seeded random tie-break for tied Relevance
          const withTie = fairPool.map((c) => ({ entry: c, tie: tieRng() }));
          withTie.sort(
            (a, b) => b.entry.relevance.totalScore - a.entry.relevance.totalScore || a.tie - b.tie
          );
          recs = withTie.slice(0, DEFAULT_FAIR_DISCOVERY_POLICY.maxFoodSessionResults).map((x, idx) => ({
            ...x.entry,
            rank: idx + 1,
            relevanceBandIndex: 0,
            explanation: '',
          }));
        }

        if (recs.length === 0) {
          zero += 1;
          continue;
        }
        nonEmpty += 1;
        const eligibleSet = new Set(fairPool.map((c) => c.record.vendorId));
        for (const c of fairPool) {
          elig.set(c.record.vendorId, (elig.get(c.record.vendorId) ?? 0) + 1);
        }
        for (const rec of recs) {
          if (!eligibleSet.has(rec.record.vendorId)) hcViolations += 1;
          relSum += rec.relevance.totalScore;
          totalGen += 1;
          gen.set(rec.record.vendorId, (gen.get(rec.record.vendorId) ?? 0) + 1);
          posGen.set(rec.rank, (posGen.get(rec.rank) ?? 0) + 1);

          if (isCardVisibleInSimulation(rec.rank, visRng)) {
            totalImp += 1;
            imp.set(rec.record.vendorId, (imp.get(rec.record.vendorId) ?? 0) + 1);
            posImp.set(rec.rank, (posImp.get(rec.rank) ?? 0) + 1);
          }
        }
      }

      return summarizePolicyMetrics({
        policyId: randomTieBreak
          ? 'algorithm_a_sensitivity_random_tiebreak'
          : 'algorithm_a_relevance_fixed',
        policyLabel: randomTieBreak
          ? 'Sensitivity Baseline — Relevance-only + Seeded Random Tie-Break'
          : 'Algorithm A — Relevance-only Baseline (Fixed Tie-Break)',
        sessionsSimulated: sessionCount,
        nonEmptySessions: nonEmpty,
        zeroResultSessions: zero,
        hardConstraintViolations: hcViolations,
        repeatVendorViolations: 0,
        totalRelevanceSum: relSum,
        totalGenerated: totalGen,
        totalSimulatedImpressions: totalImp,
        eligibleCounts: elig,
        generatedCounts: gen,
        impressionCounts: imp,
        coldStartVendorIds: coldStartIds,
        positionGen: posGen,
        positionImp: posImp,
      });
    };

    algorithmA = runBaselineFood(false);
    sensitivityBaseline = runBaselineFood(true);

    // --- 2. Algorithm B — Locked GÓC ĂN NGON Fair Discovery V3.0 ---
    const fairElig = new Map<string, number>();
    const fairGen = new Map<string, number>();
    const fairImp = new Map<string, number>();
    const fairPosGen = new Map<number, number>();
    const fairPosImp = new Map<number, number>();
    const fairExpStore = buildPreSeededExposureStore('food');
    const fairVisRng = createMulberry32(seed + 31337); // Identical visibility draw stream!

    let fairNonEmpty = 0;
    let fairZero = 0;
    let fairRelSum = 0;
    let fairTotalGen = 0;
    let fairTotalImp = 0;
    let fairHcViolations = 0;

    for (let i = 0; i < sequence.length; i += 1) {
      const req = sequence[i];
      const ts = new Date(baseEpochMs + i * 60_000).toISOString();
      const res = runFairFoodSession(req, {
        vendorProvider,
        exposureProvider: fairExpStore,
        timestamp: ts,
      });

      if (res.recommendations.length === 0) {
        fairZero += 1;
        continue;
      }
      fairNonEmpty += 1;
      const eligibleSet = new Set(res.eligiblePool.map((c) => c.record.vendorId));
      for (const c of res.eligiblePool) {
        fairElig.set(c.record.vendorId, (fairElig.get(c.record.vendorId) ?? 0) + 1);
      }
      for (const rec of res.recommendations) {
        if (!eligibleSet.has(rec.record.vendorId)) fairHcViolations += 1;
        fairRelSum += rec.relevance.totalScore;
        fairTotalGen += 1;
        fairGen.set(rec.record.vendorId, (fairGen.get(rec.record.vendorId) ?? 0) + 1);
        fairPosGen.set(rec.rank, (fairPosGen.get(rec.rank) ?? 0) + 1);

        if (isCardVisibleInSimulation(rec.rank, fairVisRng)) {
          fairTotalImp += 1;
          fairImp.set(rec.record.vendorId, (fairImp.get(rec.record.vendorId) ?? 0) + 1);
          fairPosImp.set(rec.rank, (fairPosImp.get(rec.rank) ?? 0) + 1);
          fairExpStore.recordEvent({
            sessionId: res.sessionId,
            mode: 'food',
            vendorId: rec.record.vendorId,
            type: 'impression',
            timestamp: ts,
            visibilityRatio: IMPRESSION_MIN_VISIBILITY_RATIO,
            dwellMs: IMPRESSION_MIN_DWELL_MS,
            rank: rec.rank,
            relevanceScore: rec.relevance.totalScore,
          });
        }
      }
    }

    algorithmB = summarizePolicyMetrics({
      policyId: 'algorithm_b_fair_discovery_v3',
      policyLabel: 'Algorithm B — GÓC ĂN NGON Fair Discovery V3.0 (D05/D07)',
      sessionsSimulated: sessionCount,
      nonEmptySessions: fairNonEmpty,
      zeroResultSessions: fairZero,
      hardConstraintViolations: fairHcViolations,
      repeatVendorViolations: 0,
      totalRelevanceSum: fairRelSum,
      totalGenerated: fairTotalGen,
      totalSimulatedImpressions: fairTotalImp,
      eligibleCounts: fairElig,
      generatedCounts: fairGen,
      impressionCounts: fairImp,
      coldStartVendorIds: coldStartIds,
      positionGen: fairPosGen,
      positionImp: fairPosImp,
    });
  } else {
    // --- SURPRISE ME COUNTERFACTUAL EVALUATION (Section 40) ---
    // Simulates realistic 1..3 reveals per session (55% stop at 1, 30% do 1 reroll, 15% do 2 rerolls)
    const rerollPlanRng = createMulberry32(seed + 4242);
    const desiredRevealsPerSession = sequence.map(() => {
      const p = rerollPlanRng();
      if (p < 0.55) return 1;
      if (p < 0.85) return 2;
      return 3;
    });

    // Baseline Surprise Me: Uniform draw strictly inside Top 10-pt Relevance Band (ignores Exposure F)
    const runSurpriseBaseline = (): PolicyEvaluationMetrics => {
      const elig = new Map<string, number>();
      const gen = new Map<string, number>();
      const imp = new Map<string, number>();
      const posGen = new Map<number, number>();
      const posImp = new Map<number, number>();
      const expStore = buildPreSeededExposureStore('surprise');
      const drawRng = createMulberry32(seed + 9001);

      let nonEmpty = 0;
      let zero = 0;
      let relSum = 0;
      let totalGen = 0;
      let totalImp = 0;
      let hcViolations = 0;
      let repeatViolations = 0;

      for (let i = 0; i < sequence.length; i += 1) {
        const req = sequence[i];
        const turns = desiredRevealsPerSession[i];
        const phase2 = runFoodSessionEngine(req, vendorProvider, 5);
        const fullPool = buildFairCandidatePool(phase2.eligiblePool, expStore, 'surprise');
        if (fullPool.length === 0) {
          zero += 1;
          continue;
        }
        nonEmpty += 1;
        const eligibleSet = new Set(fullPool.map((c) => c.record.vendorId));
        for (const c of fullPool) {
          elig.set(c.record.vendorId, (elig.get(c.record.vendorId) ?? 0) + 1);
        }

        const seen = new Set<string>();
        for (let t = 1; t <= turns; t += 1) {
          const unseen = fullPool.filter((c) => !seen.has(c.record.vendorId));
          if (unseen.length === 0) break;
          const topBand = partitionRelevanceBands(unseen, DEFAULT_FAIR_DISCOVERY_POLICY.relevanceBandWidth)[0];
          const sortedBand = [...topBand].sort((a, b) =>
            a.record.vendorId.localeCompare(b.record.vendorId)
          );
          const idx = Math.floor(drawRng() * sortedBand.length);
          const picked = sortedBand[Math.min(idx, sortedBand.length - 1)];
          if (seen.has(picked.record.vendorId)) repeatViolations += 1;
          if (!eligibleSet.has(picked.record.vendorId)) hcViolations += 1;
          seen.add(picked.record.vendorId);

          relSum += picked.relevance.totalScore;
          totalGen += 1;
          totalImp += 1;
          gen.set(picked.record.vendorId, (gen.get(picked.record.vendorId) ?? 0) + 1);
          imp.set(picked.record.vendorId, (imp.get(picked.record.vendorId) ?? 0) + 1);
          posGen.set(t, (posGen.get(t) ?? 0) + 1);
          posImp.set(t, (posImp.get(t) ?? 0) + 1);
        }
      }

      return summarizePolicyMetrics({
        policyId: 'surprise_baseline_uniform_top_band',
        policyLabel: 'Surprise Baseline — Chọn đều (Uniform) trong Top 10-pt Relevance Band',
        sessionsSimulated: sessionCount,
        nonEmptySessions: nonEmpty,
        zeroResultSessions: zero,
        hardConstraintViolations: hcViolations,
        repeatVendorViolations: repeatViolations,
        totalRelevanceSum: relSum,
        totalGenerated: totalGen,
        totalSimulatedImpressions: totalImp,
        eligibleCounts: elig,
        generatedCounts: gen,
        impressionCounts: imp,
        coldStartVendorIds: coldStartIds,
        positionGen: posGen,
        positionImp: posImp,
      });
    };

    // Algorithm B Surprise Me: Exact locked runSurpriseMeReveal (W = 0.2 + 0.8 * F, max 3 reveals, 0 repeats)
    const runSurpriseFair = (): PolicyEvaluationMetrics => {
      const elig = new Map<string, number>();
      const gen = new Map<string, number>();
      const imp = new Map<string, number>();
      const posGen = new Map<number, number>();
      const posImp = new Map<number, number>();
      const expStore = buildPreSeededExposureStore('surprise');
      const drawRng = createMulberry32(seed + 9001);

      let nonEmpty = 0;
      let zero = 0;
      let relSum = 0;
      let totalGen = 0;
      let totalImp = 0;
      let hcViolations = 0;
      let repeatViolations = 0;

      for (let i = 0; i < sequence.length; i += 1) {
        const req = sequence[i];
        const turns = desiredRevealsPerSession[i];
        const ts = new Date(baseEpochMs + i * 60_000).toISOString();
        let seenIds: string[] = [];
        let countedSessionElig = false;
        const eligibleSet = new Set<string>();

        for (let t = 1; t <= turns; t += 1) {
          const res = runSurpriseMeReveal(req, seenIds, {
            vendorProvider,
            exposureProvider: expStore,
            draw: drawRng(),
            timestamp: ts,
          });
          if (res.status === 'zero_results') {
            if (!countedSessionElig) zero += 1;
            break;
          }
          if (!countedSessionElig) {
            countedSessionElig = true;
            nonEmpty += 1;
            for (const c of res.phase2.eligiblePool) {
              eligibleSet.add(c.record.vendorId);
              elig.set(c.record.vendorId, (elig.get(c.record.vendorId) ?? 0) + 1);
            }
          }
          if (res.status !== 'revealed' || !res.picked) break;

          const vid = res.picked.record.vendorId;
          if (seenIds.includes(vid)) repeatViolations += 1;
          if (!eligibleSet.has(vid)) hcViolations += 1;
          seenIds = res.seenVendorIds;

          relSum += res.picked.relevance.totalScore;
          totalGen += 1;
          totalImp += 1;
          gen.set(vid, (gen.get(vid) ?? 0) + 1);
          imp.set(vid, (imp.get(vid) ?? 0) + 1);
          posGen.set(t, (posGen.get(t) ?? 0) + 1);
          posImp.set(t, (posImp.get(t) ?? 0) + 1);

          expStore.recordEvent({
            sessionId: res.sessionId,
            mode: 'surprise',
            vendorId: vid,
            type: 'impression',
            timestamp: ts,
            visibilityRatio: IMPRESSION_MIN_VISIBILITY_RATIO,
            dwellMs: IMPRESSION_MIN_DWELL_MS,
            rank: t,
            relevanceScore: res.picked.relevance.totalScore,
          });
        }
      }

      return summarizePolicyMetrics({
        policyId: 'surprise_fair_weighted_v3',
        policyLabel: 'Algorithm B — Surprise Me Fair Weighted V3.0 (W = 0.2 + 0.8F)',
        sessionsSimulated: sessionCount,
        nonEmptySessions: nonEmpty,
        zeroResultSessions: zero,
        hardConstraintViolations: hcViolations,
        repeatVendorViolations: repeatViolations,
        totalRelevanceSum: relSum,
        totalGenerated: totalGen,
        totalSimulatedImpressions: totalImp,
        eligibleCounts: elig,
        generatedCounts: gen,
        impressionCounts: imp,
        coldStartVendorIds: coldStartIds,
        positionGen: posGen,
        positionImp: posImp,
      });
    };

    algorithmA = runSurpriseBaseline();
    algorithmB = runSurpriseFair();
  }

  const diffNullable = (b: number | null, a: number | null, decimals = 4) => {
    if (b === null || a === null) return null;
    const factor = 10 ** decimals;
    return Math.round((b - a) * factor) / factor;
  };

  const deltas = {
    relevanceDelta: diffNullable(algorithmB.meanRelevanceScore, algorithmA.meanRelevanceScore, 2),
    coverageDeltaPct: diffNullable(
      algorithmB.simulatedImpressionCoveragePct,
      algorithmA.simulatedImpressionCoveragePct,
      2
    ),
    neverExposedDeltaCount:
      algorithmB.neverExposedEligibleCount - algorithmA.neverExposedEligibleCount,
    giniDelta: diffNullable(algorithmB.impressionGini, algorithmA.impressionGini, 4),
    jainDelta: diffNullable(algorithmB.jainsFairnessIndex, algorithmA.jainsFairnessIndex, 4),
    top20ShareDeltaPct: diffNullable(algorithmB.top20PercentSharePct, algorithmA.top20PercentSharePct, 2),
    stdDevDelta: diffNullable(algorithmB.exposureRateStdDev, algorithmA.exposureRateStdDev, 4),
    coldStartDeltaPct: diffNullable(algorithmB.coldStartCoveragePct, algorithmA.coldStartCoveragePct, 2),
  };

  const runtimeMs = Math.round((performance.now() - startPerf) * 100) / 100;
  const experimentId = `exp-${options.mode}-${options.datasetId}-${sessionCount}-s${seed}`;

  const honestConclusion =
    deltas.coverageDeltaPct !== null && deltas.coverageDeltaPct > 0
      ? `Trong kịch bản mô phỏng ${sessionCount} phiên (${options.datasetId}, seed=${seed}), Fair Discovery phân bổ hiển thị mô phỏng đến ${algorithmB.uniqueSimulatedImpressedVendors}/${algorithmB.uniqueEligibleVendors} quán đủ điều kiện (${algorithmB.simulatedImpressionCoveragePct}%), tăng +${deltas.coverageDeltaPct} điểm % so với baseline (${algorithmA.simulatedImpressionCoveragePct}%), với chênh lệch điểm phù hợp trung bình ${deltas.relevanceDelta ?? 0} điểm và ${algorithmB.hardConstraintViolations} vi phạm Hard Constraints. Đây là kết quả mô phỏng phản thực (E1), không đại diện cho doanh thu thực tế.`
      : `Trong kịch bản mô phỏng ${sessionCount} phiên (${options.datasetId}, seed=${seed}), Fair Discovery đạt độ phủ ${algorithmB.simulatedImpressionCoveragePct ?? 'N/A'}% so với baseline ${algorithmA.simulatedImpressionCoveragePct ?? 'N/A'}% (chênh lệch ${deltas.coverageDeltaPct ?? 0} điểm %), Jain Index ${algorithmB.jainsFairnessIndex ?? 'N/A'} so với ${algorithmA.jainsFairnessIndex ?? 'N/A'}, và ${algorithmB.hardConstraintViolations} vi phạm Hard Constraints. Đây là kết quả mô phỏng phản thực (E1).`;

  return {
    experimentId,
    datasetId: options.datasetId,
    datasetHash,
    catalogCount: places.length,
    algorithmVersion: 'v3.0_fair_discovery_d05_d07',
    businessRuleVersion: 'v3.0_br07_br24_d05_d11',
    randomSeed: seed,
    mode: options.mode,
    sessionCount,
    runtimeMs,
    environment: options.environment ?? 'demo_local',
    parameters: {
      relevanceBandWidth: DEFAULT_FAIR_DISCOVERY_POLICY.relevanceBandWidth,
      maxFoodSessionResults: DEFAULT_FAIR_DISCOVERY_POLICY.maxFoodSessionResults,
      maxSurpriseReveals: DEFAULT_FAIR_DISCOVERY_POLICY.maxSurpriseReveals,
      visibilityModel,
      coldStartInjectedVendors: coldStartIds.size,
      highHistoryPreSeededVendors: highHistoryIds.size,
    },
    assumptions: [
      visibilityModel === 'full_card_visibility'
        ? 'Giả định mô phỏng: mọi thẻ được đề xuất đều đạt ngưỡng nhìn thấy (Simulated Impression = Simulated Generation), áp dụng đồng nhất cho cả Algorithm A và Algorithm B.'
        : 'Giả định mô phỏng: xác suất nhìn thấy giảm dần theo vị trí thẻ (1.0 / 0.96 / 0.90 / 0.82 / 0.72), áp dụng đồng nhất cùng chuỗi ngẫu nhiên cho cả hai thuật toán.',
      '25% quán được khởi tạo lịch sử hiển thị cao (N=16, I=12) và 25% quán mới cold-start (N=0, I=0) để kiểm thử hiệu ứng ưu tiên công bằng.',
      'Chạy hoàn toàn trên bộ nhớ cô lập (in-memory ExposureDataProvider) — không ghi vào exposure ledger sản phẩm.',
      'Algorithm A là baseline nghiên cứu nội bộ (Relevance-only), không đại diện cho thuật toán của bên thứ ba.',
    ],
    algorithmA,
    sensitivityBaseline,
    algorithmB,
    deltas,
    honestConclusion,
  };
}
