import {
  createMemoryExposureProvider,
  IMPRESSION_MIN_DWELL_MS,
  IMPRESSION_MIN_VISIBILITY_RATIO,
} from './exposure-manager';
import {
  buildFairCandidatePool,
  DEFAULT_FAIR_DISCOVERY_POLICY,
  runFairFoodSession,
  selectBaselineRelevanceRecommendations,
} from './fair-discovery-engine';
import {
  createBinhThanhCandidateProvider,
  runFoodSessionEngine,
  type FoodSessionRawInput,
  type VendorDataProvider,
} from './food-session-engine';

/* ============================================================================
 * GÓC ĂN NGON — Phase 3E Reproducible Fairness Simulation & Quantitative Audit
 *
 * Compares Baseline (Relevance-Only) vs Fair Discovery (V3.0 D05/D07) on the
 * exact same vendor pool and deterministic demand sequence (seeded LCG PRNG).
 * Computes honest, well-defined quality + discovery-opportunity metrics with
 * zero-denominator guards and explicit interpretation boundaries (Section 18/19).
 * ============================================================================ */

export interface SimulationDemandProfile {
  label: string;
  weight: number;
  input: Omit<FoodSessionRawInput, 'sessionSeed'>;
}

export interface SimulationRunMetrics {
  policyName: 'baseline_relevance_only' | 'fair_discovery_v3';
  sessionsSimulated: number;
  nonEmptySessions: number;
  zeroResultSessions: number;
  hardConstraintViolations: number;
  totalRecommendationsReturned: number;
  meanRelevanceScore: number;
  uniqueEligibleVendors: number;
  uniqueRecommendedVendors: number;
  /** Vendor Coverage = uniqueRecommendedVendors / uniqueEligibleVendors (0 if denom=0) */
  vendorCoverageRate: number;
  /** Never-Shown Rate among eligible vendors = (uniqueEligible - uniqueRecommended) / uniqueEligible */
  neverShownEligibleRate: number;
  /** Gini coefficient of impression counts across eligible vendors (0=equal, 1=concentrated) */
  impressionGini: number;
  /** Share of total impressions captured by the top 20% most-shown eligible vendors */
  top20PercentImpressionShare: number;
  /** Mean exposure-per-opportunity ratio (I / N) across vendors with N > 0 */
  meanOpportunityConversionRate: number;
  /** Standard deviation of (I / N) across vendors with N > 0 (lower = fairer opportunity balance) */
  opportunityRateStdDev: number;
  /** Cold-start vendors (initially N=0, I=0) that received >= 1 impression */
  coldStartVendorsDiscovered: number;
}

export interface FairnessSimulationComparison {
  seed: number;
  sessionsSimulated: number;
  baseline: SimulationRunMetrics;
  fairDiscovery: SimulationRunMetrics;
  deltas: {
    relevanceDelta: number; // fair - baseline (negative means relevance drop)
    coverageDelta: number; // fair - baseline (positive means more vendors discovered)
    giniDelta: number; // fair - baseline (negative means less concentration)
    top20ShareDelta: number; // fair - baseline (negative means less dominance)
    opportunityStdDevDelta: number; // fair - baseline (negative means fairer per-opportunity balance)
    neverShownDelta: number; // fair - baseline (negative means fewer invisible eligible vendors)
  };
}

/** Simple deterministic Mulberry32 PRNG for reproducible simulation runs */
function createSeededRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function computeGiniCoefficient(values: readonly number[]): number {
  const n = values.length;
  if (n === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const sum = sorted.reduce((acc, v) => acc + v, 0);
  if (sum <= 0) return 0;
  let weightedSum = 0;
  for (let i = 0; i < n; i += 1) {
    weightedSum += (2 * (i + 1) - n - 1) * sorted[i];
  }
  return weightedSum / (n * sum);
}

export function computeTopShare(values: readonly number[], topFraction = 0.2): number {
  const n = values.length;
  if (n === 0) return 0;
  const total = values.reduce((acc, v) => acc + v, 0);
  if (total <= 0) return 0;
  const sortedDesc = [...values].sort((a, b) => b - a);
  const topCount = Math.max(1, Math.ceil(n * topFraction));
  const topSum = sortedDesc.slice(0, topCount).reduce((acc, v) => acc + v, 0);
  return topSum / total;
}

export const DEFAULT_BINH_THANH_DEMAND_MIX: readonly SimulationDemandProfile[] = [
  {
    label: 'Cơm sinh viên ≤ 50k quanh D5/D2',
    weight: 0.24,
    input: { category: 'com', maxPriceVnd: 50000, zoneId: 'ftu_d5_d2', taste: 'Thiên mặn' },
  },
  {
    label: 'Bún/Phở ≤ 55k toàn Bình Thạnh',
    weight: 0.2,
    input: { category: 'bun_pho', maxPriceVnd: 55000, zoneId: 'all', taste: 'Hài hòa' },
  },
  {
    label: 'Quán chay bình dân ≤ 45k',
    weight: 0.14,
    input: { category: 'chay', vegetarianOnly: true, maxPriceVnd: 45000, zoneId: 'all' },
  },
  {
    label: 'Ăn vặt ≤ 35k quanh XVNT/Ung Văn Khiêm',
    weight: 0.16,
    input: { category: 'an_vat', maxPriceVnd: 35000, zoneId: 'xvnt_uvk' },
  },
  {
    label: 'Nước uống học bài ≤ 45k',
    weight: 0.14,
    input: { category: 'nuoc_uong', maxPriceVnd: 45000, zoneId: 'all' },
  },
  {
    label: 'Đi nhóm Lẩu & Nướng (không giới hạn giá)',
    weight: 0.12,
    input: { category: 'lau_nuong', maxPriceVnd: null, zoneId: 'all', wideParkingOnly: false },
  },
];

function buildDemandSequence(
  profiles: readonly SimulationDemandProfile[],
  sessions: number,
  seed: number
): FoodSessionRawInput[] {
  const rng = createSeededRng(seed);
  const totalWeight = profiles.reduce((acc, p) => acc + p.weight, 0);
  const seq: FoodSessionRawInput[] = [];

  for (let i = 0; i < sessions; i += 1) {
    let pointer = rng() * totalWeight;
    let picked = profiles[profiles.length - 1];
    for (const profile of profiles) {
      if (pointer < profile.weight) {
        picked = profile;
        break;
      }
      pointer -= profile.weight;
    }
    seq.push({
      ...picked.input,
      sessionSeed: `sim-${seed}-s${String(i + 1).padStart(4, '0')}`,
    });
  }
  return seq;
}

function summarizeRun(
  policyName: 'baseline_relevance_only' | 'fair_discovery_v3',
  sessionsSimulated: number,
  nonEmptySessions: number,
  zeroResultSessions: number,
  hardConstraintViolations: number,
  totalRelevanceSum: number,
  totalRecommendationsReturned: number,
  eligibleCounts: Map<string, number>,
  impressionCounts: Map<string, number>
): SimulationRunMetrics {
  const eligibleVendorIds = Array.from(eligibleCounts.keys());
  const uniqueEligibleVendors = eligibleVendorIds.length;
  const impressionsPerEligible = eligibleVendorIds.map((id) => impressionCounts.get(id) ?? 0);
  const uniqueRecommendedVendors = impressionsPerEligible.filter((c) => c > 0).length;

  const vendorCoverageRate =
    uniqueEligibleVendors > 0 ? uniqueRecommendedVendors / uniqueEligibleVendors : 0;
  const neverShownEligibleRate =
    uniqueEligibleVendors > 0
      ? (uniqueEligibleVendors - uniqueRecommendedVendors) / uniqueEligibleVendors
      : 0;

  const opportunityRates: number[] = [];
  for (const id of eligibleVendorIds) {
    const n = eligibleCounts.get(id) ?? 0;
    const imp = impressionCounts.get(id) ?? 0;
    if (n > 0) {
      opportunityRates.push(imp / n);
    }
  }
  const meanOpportunityConversionRate =
    opportunityRates.length > 0
      ? opportunityRates.reduce((a, b) => a + b, 0) / opportunityRates.length
      : 0;
  const variance =
    opportunityRates.length > 0
      ? opportunityRates.reduce(
          (acc, r) => acc + (r - meanOpportunityConversionRate) ** 2,
          0
        ) / opportunityRates.length
      : 0;

  return {
    policyName,
    sessionsSimulated,
    nonEmptySessions,
    zeroResultSessions,
    hardConstraintViolations,
    totalRecommendationsReturned,
    meanRelevanceScore:
      totalRecommendationsReturned > 0
        ? Math.round((totalRelevanceSum / totalRecommendationsReturned) * 100) / 100
        : 0,
    uniqueEligibleVendors,
    uniqueRecommendedVendors,
    vendorCoverageRate: Math.round(vendorCoverageRate * 10000) / 10000,
    neverShownEligibleRate: Math.round(neverShownEligibleRate * 10000) / 10000,
    impressionGini: Math.round(computeGiniCoefficient(impressionsPerEligible) * 10000) / 10000,
    top20PercentImpressionShare:
      Math.round(computeTopShare(impressionsPerEligible, 0.2) * 10000) / 10000,
    meanOpportunityConversionRate: Math.round(meanOpportunityConversionRate * 10000) / 10000,
    opportunityRateStdDev: Math.round(Math.sqrt(variance) * 10000) / 10000,
    coldStartVendorsDiscovered: uniqueRecommendedVendors,
  };
}

/**
 * Runs a side-by-side deterministic simulation comparing Baseline (Relevance-Only)
 * vs Fair Discovery V3.0 over the same vendor provider and demand sequence.
 */
export function runFairnessComparisonSimulation(options?: {
  vendorProvider?: VendorDataProvider;
  demandProfiles?: readonly SimulationDemandProfile[];
  sessions?: number;
  seed?: number;
}): FairnessSimulationComparison {
  const vendorProvider = options?.vendorProvider ?? createBinhThanhCandidateProvider();
  const demandProfiles = options?.demandProfiles ?? DEFAULT_BINH_THANH_DEMAND_MIX;
  const sessions = options?.sessions ?? 200;
  const seed = options?.seed ?? 20261127;

  const sequence = buildDemandSequence(demandProfiles, sessions, seed);

  // 1. Baseline Relevance-Only run
  const baseEligible = new Map<string, number>();
  const baseImpressions = new Map<string, number>();
  const baseExposureStore = createMemoryExposureProvider();
  let baseNonEmpty = 0;
  let baseZero = 0;
  let baseRelSum = 0;
  let baseTotalRec = 0;
  let baseViolations = 0;

  for (let i = 0; i < sequence.length; i += 1) {
    const req = sequence[i];
    const phase2 = runFoodSessionEngine(req, vendorProvider, DEFAULT_FAIR_DISCOVERY_POLICY.maxFoodSessionResults);
    const fairPool = buildFairCandidatePool(phase2.eligiblePool, baseExposureStore, 'food');
    const recs = selectBaselineRelevanceRecommendations(
      fairPool,
      phase2.validation.normalized,
      DEFAULT_FAIR_DISCOVERY_POLICY.maxFoodSessionResults
    );

    if (recs.length === 0) {
      baseZero += 1;
      continue;
    }
    baseNonEmpty += 1;
    const eligibleSet = new Set(fairPool.map((c) => c.record.vendorId));
    for (const c of fairPool) {
      baseEligible.set(c.record.vendorId, (baseEligible.get(c.record.vendorId) ?? 0) + 1);
    }
    for (const rec of recs) {
      if (!eligibleSet.has(rec.record.vendorId)) baseViolations += 1;
      baseRelSum += rec.relevance.totalScore;
      baseTotalRec += 1;
      baseImpressions.set(rec.record.vendorId, (baseImpressions.get(rec.record.vendorId) ?? 0) + 1);
    }
  }

  // 2. Fair Discovery V3.0 run (with live feedback loop: each displayed card records a qualified impression)
  const fairEligible = new Map<string, number>();
  const fairImpressions = new Map<string, number>();
  const fairExposureStore = createMemoryExposureProvider();
  let fairNonEmpty = 0;
  let fairZero = 0;
  let fairRelSum = 0;
  let fairTotalRec = 0;
  let fairViolations = 0;

  const baseEpochMs = Date.parse('2026-11-27T08:00:00+07:00');

  for (let i = 0; i < sequence.length; i += 1) {
    const req = sequence[i];
    const ts = new Date(baseEpochMs + i * 60_000).toISOString();
    const res = runFairFoodSession(req, {
      vendorProvider,
      exposureProvider: fairExposureStore,
      timestamp: ts,
    });

    if (res.recommendations.length === 0) {
      fairZero += 1;
      continue;
    }
    fairNonEmpty += 1;
    const eligibleSet = new Set(res.eligiblePool.map((c) => c.record.vendorId));
    for (const c of res.eligiblePool) {
      fairEligible.set(c.record.vendorId, (fairEligible.get(c.record.vendorId) ?? 0) + 1);
    }
    for (const rec of res.recommendations) {
      if (!eligibleSet.has(rec.record.vendorId)) fairViolations += 1;
      fairRelSum += rec.relevance.totalScore;
      fairTotalRec += 1;
      fairImpressions.set(rec.record.vendorId, (fairImpressions.get(rec.record.vendorId) ?? 0) + 1);

      // Simulate user actually viewing the returned card (>= 50% visible, >= 1000ms)
      fairExposureStore.recordEvent({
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

  const baseline = summarizeRun(
    'baseline_relevance_only',
    sessions,
    baseNonEmpty,
    baseZero,
    baseViolations,
    baseRelSum,
    baseTotalRec,
    baseEligible,
    baseImpressions
  );
  const fairDiscovery = summarizeRun(
    'fair_discovery_v3',
    sessions,
    fairNonEmpty,
    fairZero,
    fairViolations,
    fairRelSum,
    fairTotalRec,
    fairEligible,
    fairImpressions
  );

  return {
    seed,
    sessionsSimulated: sessions,
    baseline,
    fairDiscovery,
    deltas: {
      relevanceDelta:
        Math.round((fairDiscovery.meanRelevanceScore - baseline.meanRelevanceScore) * 100) / 100,
      coverageDelta:
        Math.round((fairDiscovery.vendorCoverageRate - baseline.vendorCoverageRate) * 10000) /
        10000,
      giniDelta:
        Math.round((fairDiscovery.impressionGini - baseline.impressionGini) * 10000) / 10000,
      top20ShareDelta:
        Math.round(
          (fairDiscovery.top20PercentImpressionShare - baseline.top20PercentImpressionShare) *
            10000
        ) / 10000,
      opportunityStdDevDelta:
        Math.round(
          (fairDiscovery.opportunityRateStdDev - baseline.opportunityRateStdDev) * 10000
        ) / 10000,
      neverShownDelta:
        Math.round(
          (fairDiscovery.neverShownEligibleRate - baseline.neverShownEligibleRate) * 10000
        ) / 10000,
    },
  };
}
