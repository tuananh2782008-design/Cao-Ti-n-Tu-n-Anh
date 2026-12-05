import { hashSessionVendor } from './fair-discovery';
import {
  computeSmoothedExposureRate,
  computeSurpriseFairnessWeight,
  getDemoBrowserExposureProvider,
  type ExposureDataProvider,
  type VendorExposureState,
} from './exposure-manager';
import {
  FOOD_SESSION_MAX_RESULTS,
  RELEVANCE_BAND_WIDTH,
  createBinhThanhCandidateProvider,
  generateRecommendationExplanation,
  runFoodSessionEngine,
  type FoodSessionEngineResult,
  type FoodSessionRawInput,
  type FoodSessionRecommendation,
  type NormalizedFoodSessionInput,
  type ScoredCandidate,
  type VendorDataProvider,
  type ZeroResultSuggestion,
} from './food-session-engine';

/* ============================================================================
 * GÓC ĂN NGON — Phase 3C & 3D Fair Discovery & Surprise Me Engine (V3.4)
 *
 * Strictly preserves the mandatory pipeline:
 *   Eligibility -> Hard Constraints -> Relevance -> Relevance Protection (10-pt band)
 *   -> Fair Exposure Policy (V3.0 D05/D07) -> Final Recommendation -> Honest Explanation
 *   -> Idempotent Exposure Lifecycle Hooks
 *
 * Key invariants:
 * - Consumes FULL eligiblePool from Phase 2 runFoodSessionEngine (NEVER pre-capped at 5).
 * - Food Session: max 5 unique vendors; never relaxes Hard Constraints; never fills to 5.
 * - Relevance Protection: candidates > 10 points below current band leader CANNOT leapfrog
 *   via low exposure.
 * - Cold Start: new vendor (N=0, I=0) receives neutral prior E = (0+2)/(0+4) = 0.500.
 * - Surprise Me: 1 initial reveal + max 2 rerolls (3 unique vendors max), strictly inside
 *   the top 10-point Relevance Band of unseen eligible vendors, weighted by
 *   W = 0.2 + 0.8 * (1 - E), injectable draw in [0, 1) for deterministic tests.
 * ============================================================================ */

export const SURPRISE_MAX_REVEALS = 3; // 1 initial reveal + max 2 rerolls (D03)
export const SURPRISE_MAX_REROLLS = 2;

export interface FairDiscoveryPolicyConfig {
  /** Relevance band width in points (V3.0 D05 default = 10) */
  relevanceBandWidth: number;
  /** Optional minimum relevance score threshold (0..100); default 0 = all hard-constraint passers */
  minRelevanceThreshold: number;
  /** Maximum distinct vendors in Food Session output (V3.0 D01 approved = 5) */
  maxFoodSessionResults: number;
  /** Maximum unique reveals in a Surprise Me session (V3.0 D03 default = 3) */
  maxSurpriseReveals: number;
  /** Whether to record eligible_opportunity & selected events automatically on run */
  recordSelectionEvents: boolean;
}

export const DEFAULT_FAIR_DISCOVERY_POLICY: FairDiscoveryPolicyConfig = {
  relevanceBandWidth: RELEVANCE_BAND_WIDTH, // 10 points (D05)
  minRelevanceThreshold: 0,
  maxFoodSessionResults: FOOD_SESSION_MAX_RESULTS, // 5 (D01)
  maxSurpriseReveals: SURPRISE_MAX_REVEALS, // 3 (D03)
  recordSelectionEvents: true,
};

export interface FairCandidateEntry extends ScoredCandidate {
  exposureState: VendorExposureState;
  fairnessPriority: number; // 1 - E
  surpriseWeight: number; // 0.2 + 0.8 * (1 - E)
  isColdStart: boolean;
}

export interface FairFoodSessionRecommendation extends FoodSessionRecommendation {
  exposureState: VendorExposureState;
  fairnessPriority: number;
  isColdStart: boolean;
}

export interface FairFoodSessionResult {
  status: 'ok' | 'zero_results' | 'validation_error';
  policyVersion: 'v3.0_fair_discovery_d05_d07';
  relevanceModelStatus: 'phase2_explainable_baseline_pending_po_lock';
  sessionId: string;
  phase2: FoodSessionEngineResult;
  /** Full eligible candidate pool enriched with Exposure state (NOT pre-capped at 5) */
  eligiblePool: FairCandidateEntry[];
  /** Relevance-protected bands before exposure selection */
  relevanceBands: FairCandidateEntry[][];
  /** Final Food Session recommendations capped at max 5 distinct vendors */
  recommendations: FairFoodSessionRecommendation[];
  zeroResultSuggestions: ZeroResultSuggestion[];
  exposureEventsRecorded: {
    eligibleOpportunityCount: number;
    selectedCount: number;
  };
  meta: {
    totalProviderRecords: number;
    eligibleAfterHardConstraints: number;
    eligibleAfterMinRelevance: number;
    returnedCount: number;
    maxResultsCap: number;
    bandWidth: number;
    engineDurationMs: number;
  };
}

/**
 * Enriches the full Phase 2 eligiblePool with live/demo Exposure state from ExposureDataProvider.
 * Applies optional minRelevanceThreshold while preserving full candidate pool (never truncating to 5).
 */
export function buildFairCandidatePool(
  phase2Pool: readonly ScoredCandidate[],
  exposureProvider: ExposureDataProvider,
  mode: 'food' | 'surprise',
  minRelevanceThreshold = 0
): FairCandidateEntry[] {
  const enriched: FairCandidateEntry[] = [];

  for (const candidate of phase2Pool) {
    if (candidate.relevance.totalScore < minRelevanceThreshold) continue;
    const exposureState = exposureProvider.getExposure(candidate.record.vendorId, mode);
    const exposureRate = computeSmoothedExposureRate(
      exposureState.eligibleSessions,
      exposureState.displayedSessions
    );
    const fairnessPriority = 1 - exposureRate;
    const surpriseWeight = computeSurpriseFairnessWeight(exposureRate);

    enriched.push({
      ...candidate,
      exposureRate,
      historyN: exposureState.eligibleSessions,
      historyI: exposureState.displayedSessions,
      exposureState,
      fairnessPriority,
      surpriseWeight,
      isColdStart: exposureState.isColdStart,
    });
  }

  return enriched;
}

/**
 * Relevance Protection (V3.0 D05 / Phase 3 Section 09):
 * Partitions candidates into descending equivalence bands where every candidate inside
 * a band is within `bandWidth` (default 10) points of that band's highest Relevance Score.
 */
export function partitionRelevanceBands(
  pool: readonly FairCandidateEntry[],
  bandWidth = RELEVANCE_BAND_WIDTH
): FairCandidateEntry[][] {
  let remaining = [...pool];
  const bands: FairCandidateEntry[][] = [];

  while (remaining.length > 0) {
    const best = Math.max(...remaining.map((c) => c.relevance.totalScore));
    const group = remaining.filter((c) => c.relevance.totalScore >= best - bandWidth);
    const groupIds = new Set(group.map((c) => c.record.vendorId));
    bands.push(group);
    remaining = remaining.filter((c) => !groupIds.has(c.record.vendorId));
  }

  return bands;
}

/**
 * Selects up to `maxResults` (5) distinct vendors using V3.0 Fair Discovery (D05 + D07):
 * 1. Iterate bands from highest relevance band downward (Relevance Protection).
 * 2. Inside each band, rank candidates for selection by:
 *    - Lowest smoothed exposure rate E = (I+2)/(N+4) ASC
 *    - Least-recently-generated timestamp ASC ('0000' if never generated)
 *    - Deterministic SHA-256(sessionId | vendorId) ASC
 * 3. Rotate final presentation order inside each chosen band deterministically via SHA-256(sessionId | vendorId)
 *    so top-slot position bias is distributed fairly across sessions.
 */
export function selectFairFoodRecommendations(
  bands: readonly FairCandidateEntry[][],
  normalized: NormalizedFoodSessionInput,
  sessionId: string,
  maxResults = FOOD_SESSION_MAX_RESULTS
): FairFoodSessionRecommendation[] {
  if (bands.length === 0 || maxResults <= 0) return [];

  const out: FairFoodSessionRecommendation[] = [];
  const seenIds = new Set<string>();

  for (let bandIndex = 0; bandIndex < bands.length; bandIndex += 1) {
    const group = [...bands[bandIndex]];

    // Step 1: Fair selection priority within equivalent relevance band
    group.sort((a, b) => {
      if (a.exposureRate !== b.exposureRate) return a.exposureRate - b.exposureRate;
      const genA = a.exposureState.lastGeneratedAt ?? '0000';
      const genB = b.exposureState.lastGeneratedAt ?? '0000';
      if (genA !== genB) return genA.localeCompare(genB);
      return hashSessionVendor(sessionId, a.record.vendorId).localeCompare(
        hashSessionVendor(sessionId, b.record.vendorId)
      );
    });

    const slotsLeft = maxResults - out.length;
    const chosen: FairCandidateEntry[] = [];
    for (const candidate of group) {
      if (seenIds.has(candidate.record.vendorId)) continue;
      seenIds.add(candidate.record.vendorId);
      chosen.push(candidate);
      if (chosen.length >= slotsLeft) break;
    }

    // Step 2: Deterministic within-band position rotation (D07)
    chosen.sort((a, b) =>
      hashSessionVendor(sessionId, a.record.vendorId).localeCompare(
        hashSessionVendor(sessionId, b.record.vendorId)
      )
    );

    for (const entry of chosen) {
      out.push({
        ...entry,
        rank: out.length + 1,
        relevanceBandIndex: bandIndex,
        explanation: generateRecommendationExplanation(entry, normalized),
      });
    }

    if (out.length >= maxResults) break;
  }

  return out;
}

/**
 * Baseline Relevance-Only Selector (used ONLY for Fairness Simulation comparison in Section 18).
 * Ignores Exposure completely and picks top-N strictly by Relevance Score DESC -> minPrice ASC -> vendorId ASC.
 */
export function selectBaselineRelevanceRecommendations(
  pool: readonly FairCandidateEntry[],
  normalized: NormalizedFoodSessionInput,
  maxResults = FOOD_SESSION_MAX_RESULTS
): FairFoodSessionRecommendation[] {
  const sorted = [...pool].sort(
    (a, b) =>
      b.relevance.totalScore - a.relevance.totalScore ||
      a.record.place.minPriceVnd - b.record.place.minPriceVnd ||
      a.record.vendorId.localeCompare(b.record.vendorId)
  );

  const out: FairFoodSessionRecommendation[] = [];
  const seen = new Set<string>();
  for (const entry of sorted) {
    if (seen.has(entry.record.vendorId)) continue;
    seen.add(entry.record.vendorId);
    out.push({
      ...entry,
      rank: out.length + 1,
      relevanceBandIndex: 0,
      explanation: generateRecommendationExplanation(entry, normalized),
    });
    if (out.length >= maxResults) break;
  }
  return out;
}

/**
 * Public Entry Point — Phase 3 Fair Discovery Food Session Engine.
 */
export function runFairFoodSession(
  rawInput: FoodSessionRawInput,
  options?: {
    vendorProvider?: VendorDataProvider;
    exposureProvider?: ExposureDataProvider;
    policy?: Partial<FairDiscoveryPolicyConfig>;
    timestamp?: string;
  }
): FairFoodSessionResult {
  const startTime =
    typeof performance !== 'undefined' && typeof performance.now === 'function'
      ? performance.now()
      : Date.now();

  const vendorProvider = options?.vendorProvider ?? createBinhThanhCandidateProvider();
  const exposureProvider = options?.exposureProvider ?? getDemoBrowserExposureProvider();
  const policy: FairDiscoveryPolicyConfig = {
    ...DEFAULT_FAIR_DISCOVERY_POLICY,
    ...options?.policy,
  };

  // Run Phase 2 Engine first to obtain validated inputs + FULL eligiblePool (not capped at 5)
  const phase2 = runFoodSessionEngine(rawInput, vendorProvider, policy.maxFoodSessionResults);
  const sessionId = phase2.validation.normalized.sessionSeed;

  if (phase2.status === 'validation_error') {
    const elapsed =
      (typeof performance !== 'undefined' && typeof performance.now === 'function'
        ? performance.now()
        : Date.now()) - startTime;
    return {
      status: 'validation_error',
      policyVersion: 'v3.0_fair_discovery_d05_d07',
      relevanceModelStatus: 'phase2_explainable_baseline_pending_po_lock',
      sessionId,
      phase2,
      eligiblePool: [],
      relevanceBands: [],
      recommendations: [],
      zeroResultSuggestions: [],
      exposureEventsRecorded: { eligibleOpportunityCount: 0, selectedCount: 0 },
      meta: {
        totalProviderRecords: phase2.meta.totalProviderRecords,
        eligibleAfterHardConstraints: 0,
        eligibleAfterMinRelevance: 0,
        returnedCount: 0,
        maxResultsCap: policy.maxFoodSessionResults,
        bandWidth: policy.relevanceBandWidth,
        engineDurationMs: Math.round(elapsed * 100) / 100,
      },
    };
  }

  const eligiblePool = buildFairCandidatePool(
    phase2.eligiblePool,
    exposureProvider,
    'food',
    policy.minRelevanceThreshold
  );

  const relevanceBands = partitionRelevanceBands(eligiblePool, policy.relevanceBandWidth);

  // Idempotency guard across page refresh, Back navigation, and React StrictMode re-renders:
  // If this exact sessionId already locked its 'selected' vendors in exposureProvider,
  // replay that exact ordered selection (filtered against current eligiblePool so paused/ineligible vendors never resurface).
  const priorSelectedEvents = exposureProvider
    .getEventLog()
    .filter((e) => e.sessionId === sessionId && e.mode === 'food' && e.type === 'selected')
    .sort((a, b) => (a.rank ?? 999) - (b.rank ?? 999));

  let recommendations: FairFoodSessionRecommendation[];
  if (priorSelectedEvents.length > 0) {
    const bandIndexByVendor = new Map<string, number>();
    relevanceBands.forEach((band, bIdx) => {
      band.forEach((entry) => bandIndexByVendor.set(entry.record.vendorId, bIdx));
    });
    const entryByVendor = new Map(eligiblePool.map((e) => [e.record.vendorId, e]));
    const replayed: FairFoodSessionRecommendation[] = [];
    const seen = new Set<string>();
    for (const ev of priorSelectedEvents) {
      if (seen.has(ev.vendorId)) continue;
      const entry = entryByVendor.get(ev.vendorId);
      if (!entry) continue; // vendor no longer eligible -> excluded strictly
      seen.add(ev.vendorId);
      replayed.push({
        ...entry,
        rank: replayed.length + 1,
        relevanceBandIndex: bandIndexByVendor.get(ev.vendorId) ?? 0,
        explanation: generateRecommendationExplanation(entry, phase2.validation.normalized),
      });
      if (replayed.length >= policy.maxFoodSessionResults) break;
    }
    recommendations =
      replayed.length > 0
        ? replayed
        : selectFairFoodRecommendations(
            relevanceBands,
            phase2.validation.normalized,
            sessionId,
            policy.maxFoodSessionResults
          );
  } else {
    recommendations = selectFairFoodRecommendations(
      relevanceBands,
      phase2.validation.normalized,
      sessionId,
      policy.maxFoodSessionResults
    );
  }

  // Record idempotent eligible_opportunity (for FULL pool) and selected (for chosen <= 5).
  // Actual 'impression' (I) is NEVER recorded here; it is recorded only when UI observes >=50% for >=1s!
  let eligibleOpportunityCount = 0;
  let selectedCount = 0;
  if (policy.recordSelectionEvents && eligiblePool.length > 0) {
    const ts = options?.timestamp ?? new Date().toISOString();
    for (const candidate of eligiblePool) {
      const res = exposureProvider.recordEvent({
        sessionId,
        mode: 'food',
        vendorId: candidate.record.vendorId,
        type: 'eligible_opportunity',
        timestamp: ts,
        relevanceScore: candidate.relevance.totalScore,
      });
      if (res.accepted) eligibleOpportunityCount += 1;
    }
    for (const rec of recommendations) {
      const res = exposureProvider.recordEvent({
        sessionId,
        mode: 'food',
        vendorId: rec.record.vendorId,
        type: 'selected',
        timestamp: ts,
        rank: rec.rank,
        relevanceScore: rec.relevance.totalScore,
      });
      if (res.accepted) selectedCount += 1;
    }
  }

  const elapsed =
    (typeof performance !== 'undefined' && typeof performance.now === 'function'
      ? performance.now()
      : Date.now()) - startTime;

  return {
    status: recommendations.length > 0 ? 'ok' : 'zero_results',
    policyVersion: 'v3.0_fair_discovery_d05_d07',
    relevanceModelStatus: 'phase2_explainable_baseline_pending_po_lock',
    sessionId,
    phase2,
    eligiblePool,
    relevanceBands,
    recommendations,
    zeroResultSuggestions: phase2.zeroResultSuggestions,
    exposureEventsRecorded: { eligibleOpportunityCount, selectedCount },
    meta: {
      totalProviderRecords: phase2.meta.totalProviderRecords,
      eligibleAfterHardConstraints: phase2.eligiblePool.length,
      eligibleAfterMinRelevance: eligiblePool.length,
      returnedCount: recommendations.length,
      maxResultsCap: policy.maxFoodSessionResults,
      bandWidth: policy.relevanceBandWidth,
      engineDurationMs: Math.round(elapsed * 100) / 100,
    },
  };
}

/* ============================================================================
 * Phase 3D — Surprise Me Engine (Controlled Fair Weighted Discovery + Reroll)
 * ============================================================================ */

export type SurpriseRevealStatus =
  | 'revealed'
  | 'limit_reached'
  | 'exhausted'
  | 'zero_results'
  | 'validation_error';

export interface SurpriseRevealResult {
  status: SurpriseRevealStatus;
  sessionId: string;
  revealNumber: number; // 1..3 when revealed, else current seen count
  maxReveals: number;
  remainingRerolls: number;
  totalEligibleCount: number;
  unseenRemainingCount: number;
  picked: (FairFoodSessionRecommendation & { surpriseWeight: number }) | null;
  seenVendorIds: string[];
  zeroResultSuggestions: ZeroResultSuggestion[];
  phase2: FoodSessionEngineResult;
}

/**
 * Executes a single controlled Surprise Me reveal or reroll:
 * 1. Runs Phase 2 Engine (Eligibility -> Hard Constraints -> Relevance).
 * 2. Enforces strict reroll cap (max 3 unique reveals = 1 initial + 2 rerolls).
 * 3. Excludes all `seenVendorIds` in this session (zero repeats).
 * 4. Applies Relevance Protection: picks strictly from the TOP 10-point Relevance Band
 *    of remaining unseen eligible candidates.
 * 5. Weights candidates by approved V3.0 formula W = 0.2 + 0.8 * (1 - E) using injectable `draw in [0, 1)`.
 * 6. Records idempotent eligible_opportunity + selected events (leaving 'impression' to UI visibility).
 */
export function runSurpriseMeReveal(
  rawInput: FoodSessionRawInput,
  seenVendorIds: readonly string[],
  options?: {
    vendorProvider?: VendorDataProvider;
    exposureProvider?: ExposureDataProvider;
    policy?: Partial<FairDiscoveryPolicyConfig>;
    /** Injectable deterministic uniform draw in [0, 1) for reproducible unit tests & simulations */
    draw?: number;
    timestamp?: string;
  }
): SurpriseRevealResult {
  const vendorProvider = options?.vendorProvider ?? createBinhThanhCandidateProvider();
  const exposureProvider = options?.exposureProvider ?? getDemoBrowserExposureProvider();
  const policy: FairDiscoveryPolicyConfig = {
    ...DEFAULT_FAIR_DISCOVERY_POLICY,
    ...options?.policy,
  };

  const draw = options?.draw ?? Math.random();
  if (!(draw >= 0 && draw < 1)) {
    throw new Error('Surprise Me draw must be within [0, 1).');
  }

  const uniqueSeen: string[] = [];
  const seenSet = new Set<string>();
  for (const id of seenVendorIds) {
    if (!seenSet.has(id)) {
      seenSet.add(id);
      uniqueSeen.push(id);
    }
  }

  const phase2 = runFoodSessionEngine(rawInput, vendorProvider, policy.maxFoodSessionResults);
  const sessionId = phase2.validation.normalized.sessionSeed;

  if (phase2.status === 'validation_error') {
    return {
      status: 'validation_error',
      sessionId,
      revealNumber: uniqueSeen.length,
      maxReveals: policy.maxSurpriseReveals,
      remainingRerolls: Math.max(0, policy.maxSurpriseReveals - uniqueSeen.length),
      totalEligibleCount: 0,
      unseenRemainingCount: 0,
      picked: null,
      seenVendorIds: uniqueSeen,
      zeroResultSuggestions: [],
      phase2,
    };
  }

  const fullFairPool = buildFairCandidatePool(
    phase2.eligiblePool,
    exposureProvider,
    'surprise',
    policy.minRelevanceThreshold
  );

  if (fullFairPool.length === 0) {
    return {
      status: 'zero_results',
      sessionId,
      revealNumber: uniqueSeen.length,
      maxReveals: policy.maxSurpriseReveals,
      remainingRerolls: Math.max(0, policy.maxSurpriseReveals - uniqueSeen.length),
      totalEligibleCount: 0,
      unseenRemainingCount: 0,
      picked: null,
      seenVendorIds: uniqueSeen,
      zeroResultSuggestions: phase2.zeroResultSuggestions,
      phase2,
    };
  }

  if (uniqueSeen.length >= policy.maxSurpriseReveals) {
    const unseenLeft = fullFairPool.filter((c) => !seenSet.has(c.record.vendorId)).length;
    return {
      status: 'limit_reached',
      sessionId,
      revealNumber: uniqueSeen.length,
      maxReveals: policy.maxSurpriseReveals,
      remainingRerolls: 0,
      totalEligibleCount: fullFairPool.length,
      unseenRemainingCount: unseenLeft,
      picked: null,
      seenVendorIds: uniqueSeen,
      zeroResultSuggestions: [],
      phase2,
    };
  }

  const unseenPool = fullFairPool.filter((c) => !seenSet.has(c.record.vendorId));
  if (unseenPool.length === 0) {
    return {
      status: 'exhausted',
      sessionId,
      revealNumber: uniqueSeen.length,
      maxReveals: policy.maxSurpriseReveals,
      remainingRerolls: Math.max(0, policy.maxSurpriseReveals - uniqueSeen.length),
      totalEligibleCount: fullFairPool.length,
      unseenRemainingCount: 0,
      picked: null,
      seenVendorIds: uniqueSeen,
      zeroResultSuggestions: [],
      phase2,
    };
  }

  // Relevance Protection: restrict weighted draw strictly to top 10-point Relevance Band of unseen pool
  const topBand = partitionRelevanceBands(unseenPool, policy.relevanceBandWidth)[0];
  const sortedBand = [...topBand].sort((a, b) =>
    a.record.vendorId.localeCompare(b.record.vendorId)
  );

  const totalWeight = sortedBand.reduce((acc, c) => acc + c.surpriseWeight, 0);
  let pointer = draw * totalWeight;
  let chosen = sortedBand[sortedBand.length - 1];
  for (const candidate of sortedBand) {
    if (pointer < candidate.surpriseWeight) {
      chosen = candidate;
      break;
    }
    pointer -= candidate.surpriseWeight;
  }

  const nextSeen = [...uniqueSeen, chosen.record.vendorId];
  const revealNumber = nextSeen.length;

  if (policy.recordSelectionEvents) {
    const ts = options?.timestamp ?? new Date().toISOString();
    // Record eligible_opportunity once per (sessionId, 'surprise', vendorId) across full eligible pool
    for (const c of fullFairPool) {
      exposureProvider.recordEvent({
        sessionId,
        mode: 'surprise',
        vendorId: c.record.vendorId,
        type: 'eligible_opportunity',
        timestamp: ts,
        relevanceScore: c.relevance.totalScore,
      });
    }
    exposureProvider.recordEvent({
      sessionId,
      mode: 'surprise',
      vendorId: chosen.record.vendorId,
      type: 'selected',
      timestamp: ts,
      rank: revealNumber,
      relevanceScore: chosen.relevance.totalScore,
    });
  }

  const picked: FairFoodSessionRecommendation & { surpriseWeight: number } = {
    ...chosen,
    rank: revealNumber,
    relevanceBandIndex: 0,
    explanation: generateRecommendationExplanation(chosen, phase2.validation.normalized),
    surpriseWeight: chosen.surpriseWeight,
  };

  return {
    status: 'revealed',
    sessionId,
    revealNumber,
    maxReveals: policy.maxSurpriseReveals,
    remainingRerolls: Math.max(0, policy.maxSurpriseReveals - revealNumber),
    totalEligibleCount: fullFairPool.length,
    unseenRemainingCount: Math.max(0, unseenPool.length - 1),
    picked,
    seenVendorIds: nextSeen,
    zeroResultSuggestions: [],
    phase2,
  };
}
