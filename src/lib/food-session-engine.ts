import type { DataMode, DemoScheduleRecord } from '../types/domain';
import {
  CATEGORY_TREE,
  getBinhThanhPlaces,
  getCategoryLabelById,
  getLocationTypeLabel,
  matchesPriceSegment,
  type BinhThanhPlace,
  type Level1CategoryId,
  type Level2SubcategoryId,
  type LocationTypeFilter,
  type PriceSegmentId,
  type TasteFilter,
} from './binh-thanh-catalog';
import {
  BINH_THANH_MAP_ZONES,
  deterministicHash,
  getBinhThanhZone,
  getBinhThanhZoneById,
  getBinhThanhZoneId,
  getSimulatedPlaceExposure,
  type BinhThanhMapZone,
  type BinhThanhSessionCriteria,
  type BinhThanhZoneId,
} from './binh-thanh-map';
import { formatVnd, isScheduleOpenAt } from './eligibility';
import { inferPriceUnit, type PriceUnitInfo } from './share-deeplink';

/* ============================================================================
 * GÓC ĂN NGON — Phase 2 Food Session Engine (V3.4)
 *
 * Modular 10-Stage Pipeline (UI-decoupled, Phase-3 Fair Discovery ready):
 *  1. Input Schema (FoodSessionRawInput)
 *  2. Input Validation (validateAndNormalizeFoodSessionInput)
 *  3. Preference Normalization (Hard Constraints vs Soft Preferences)
 *  4. Vendor Data Provider (VendorDataProvider interface — swappable in Phase 3+)
 *  5. Eligibility Engine (evaluateEligibility — ID, validity, dedup, data-mode)
 *  6. Hard Constraint Engine (applyHardConstraints — zero silent relaxation)
 *  7. Relevance Engine (scoreCandidatesRelevance — explainable baseline 0..100)
 *  8. Phase 3 Candidate Pool (full eligible scored pool, NOT pre-capped at 5)
 *  9. Recommendation Selector (max 5 unique vendors, relevance-banded rotation)
 * 10. Explanation & Zero-Result Adjustment Engines (data-grounded, honest)
 * ============================================================================ */

export const FOOD_SESSION_MAX_RESULTS = 5;
export const FOOD_SESSION_MIN_BUDGET_VND = 5_000;
export const FOOD_SESSION_MAX_BUDGET_VND = 500_000;
export const RELEVANCE_BAND_WIDTH = 10;

export type DatasetLayer = 'candidate_bt' | 'demo_published' | 'production_pilot';

export type ScheduleVerificationStatus =
  | 'verified_scheduled'
  | 'unverified_missing'
  | 'temporarily_paused';

export type PriceBudgetCertainty =
  | 'no_budget_cap'
  | 'full_range_within_budget'
  | 'partial_range_within_budget'
  | 'group_unit_price_within_budget';

export interface EngineVendorRecord {
  vendorId: string;
  slug: string;
  name: string;
  datasetLayer: DatasetLayer;
  status: 'active' | 'paused' | 'revoked' | 'draft';
  blockingFlag?: boolean;
  place: BinhThanhPlace;
  zone: BinhThanhMapZone;
  priceUnit: PriceUnitInfo;
  scheduleStatus: ScheduleVerificationStatus;
  schedules?: DemoScheduleRecord[];
  hasUnverifiedUserReport?: boolean;
}

export interface VendorDataProvider {
  readonly providerId: string;
  readonly datasetLayer: DatasetLayer;
  readonly dataMode: DataMode;
  getVendors(): readonly EngineVendorRecord[];
}

export interface FoodSessionRawInput extends Partial<BinhThanhSessionCriteria> {
  priceSegment?: PriceSegmentId;
  intendedAt?: string | null;
  requireVerifiedSchedule?: boolean;
  sessionSeed?: string;
}

export interface HardConstraintsSpec {
  category: Level1CategoryId;
  subcategory: Level2SubcategoryId;
  vegetarianOnly: boolean;
  maxPriceVnd: number | null;
  priceSegment: PriceSegmentId;
  zoneId: BinhThanhZoneId | 'all';
  locationType: LocationTypeFilter;
  wideParkingOnly: boolean;
  mustTryOnly: boolean;
  intendedAt: string | null;
  requireVerifiedSchedule: boolean;
}

export interface SoftPreferencesSpec {
  taste: TasteFilter;
  preferNearCampus: boolean;
}

export interface NormalizedFoodSessionInput {
  hard: HardConstraintsSpec;
  soft: SoftPreferencesSpec;
  sessionSeed: string;
  warnings: string[];
}

export interface InputValidationIssue {
  field: string;
  code:
    | 'INVALID_BUDGET_RANGE'
    | 'INVALID_BUDGET_TYPE'
    | 'UNKNOWN_CATEGORY'
    | 'UNKNOWN_SUBCATEGORY'
    | 'UNKNOWN_ZONE'
    | 'CONTRADICTORY_DIET_CATEGORY'
    | 'INVALID_SCHEDULE_TIMESTAMP';
  message: string;
}

export interface InputValidationResult {
  valid: boolean;
  issues: InputValidationIssue[];
  normalized: NormalizedFoodSessionInput;
}

export type EligibilityExclusionReason =
  | 'MISSING_VENDOR_ID'
  | 'DUPLICATE_VENDOR_ID'
  | 'MISSING_REQUIRED_FIELDS'
  | 'INVALID_PRICE_RANGE'
  | 'NON_ACTIVE_STATUS'
  | 'BLOCKING_FLAG_SET'
  | 'DATA_MODE_MISMATCH';

export interface ExcludedVendorTrace {
  vendorId: string;
  reasons: EligibilityExclusionReason[];
}

export interface EligibilityAuditResult {
  eligible: EngineVendorRecord[];
  excluded: ExcludedVendorTrace[];
  missingDataSummary: {
    missingScheduleCount: number;
    unverifiedReportCount: number;
  };
}

export type HardConstraintFailureCode =
  | 'EXCLUDED_CATEGORY'
  | 'EXCLUDED_SUBCATEGORY'
  | 'EXCLUDED_VEGETARIAN'
  | 'EXCLUDED_MAX_BUDGET'
  | 'EXCLUDED_PRICE_SEGMENT'
  | 'EXCLUDED_ZONE'
  | 'EXCLUDED_LOCATION_TYPE'
  | 'EXCLUDED_WIDE_PARKING'
  | 'EXCLUDED_MUST_TRY'
  | 'EXCLUDED_SCHEDULE_CLOSED'
  | 'EXCLUDED_SCHEDULE_UNVERIFIED';

export interface HardConstraintRejection {
  vendorId: string;
  failedRules: HardConstraintFailureCode[];
}

export interface HardConstraintAuditResult {
  passed: EngineVendorRecord[];
  rejected: HardConstraintRejection[];
}

/**
 * Explainable Phase 2 Baseline Relevance Breakdown (0..100).
 * Explicitly flagged as provisional baseline pending Product Owner confirmation.
 * Contains ZERO popularity, review-count, or pay-to-rank weights.
 */
export interface RelevanceBreakdown {
  scoringModel: 'phase2_explainable_baseline_pending_po_lock';
  totalScore: number; // 0..100
  categoryFit: number; // 0..20
  budgetFit: number; // 0..25
  proximityFit: number; // 0..20
  tasteFit: number; // 0..25 (Soft Preference)
  convenienceFit: number; // 0..10
  priceCertainty: PriceBudgetCertainty;
  tasteMatched: boolean;
}

export interface ScoredCandidate {
  record: EngineVendorRecord;
  relevance: RelevanceBreakdown;
  exposureRate: number;
  historyN: number;
  historyI: number;
}

export interface RecommendationExplanation {
  reasons: string[];
  priceCertaintyNote: string;
  scheduleTransparencyNote: string;
}

export interface FoodSessionRecommendation extends ScoredCandidate {
  rank: number;
  relevanceBandIndex: number;
  explanation: RecommendationExplanation;
}

export interface ZeroResultSuggestion {
  id: string;
  actionLabel: string;
  rationale: string;
  projectedMatchCount: number;
  patch: Partial<BinhThanhSessionCriteria>;
}

export interface FoodSessionEngineResult {
  status: 'ok' | 'zero_results' | 'validation_error';
  datasetLayer: DatasetLayer;
  dataMode: DataMode;
  validation: InputValidationResult;
  eligibilityAudit: EligibilityAuditResult;
  hardConstraintAudit: HardConstraintAuditResult;
  /** FULL scored eligible pool passed forward for Phase 3 Fair Discovery (NOT pre-capped at 5) */
  eligiblePool: ScoredCandidate[];
  /** Publicly displayed recommendations capped at max 5 unique vendors */
  recommendations: FoodSessionRecommendation[];
  zeroResultSuggestions: ZeroResultSuggestion[];
  meta: {
    totalProviderRecords: number;
    eligibleAfterGate: number;
    eligibleAfterHardConstraints: number;
    returnedCount: number;
    maxResultsCap: number;
    engineDurationMs: number;
    sessionSeed: string;
  };
}

const VALID_CATEGORIES = new Set<Level1CategoryId>([
  'all',
  ...CATEGORY_TREE.map((c) => c.id),
]);

const SUBCATEGORY_TO_PARENT = new Map<
  Exclude<Level2SubcategoryId, 'all'>,
  Exclude<Level1CategoryId, 'all'>
>();
for (const cat of CATEGORY_TREE) {
  for (const sub of cat.subcategories) {
    SUBCATEGORY_TO_PARENT.set(sub.id, cat.id);
  }
}

const VALID_ZONES = new Set<BinhThanhZoneId | 'all'>([
  'all',
  ...BINH_THANH_MAP_ZONES.map((z) => z.id),
]);

const VALID_PRICE_SEGMENTS = new Set<PriceSegmentId>([
  'all',
  'under_30k',
  '30k_50k',
  '50k_100k',
  'over_100k',
]);

const VALID_LOCATIONS = new Set<LocationTypeFilter>(['all', 'mat_tien', 'trong_hem']);
const VALID_TASTES = new Set<TasteFilter>(['all', 'Hài hòa', 'Thiên ngọt', 'Thiên mặn']);

/* ============================================================================
 * Stage 2 & 3: Input Validation & Preference Normalization
 * ============================================================================ */

export function validateAndNormalizeFoodSessionInput(
  raw: FoodSessionRawInput
): InputValidationResult {
  const issues: InputValidationIssue[] = [];
  const warnings: string[] = [];

  // Category validation
  let category: Level1CategoryId = 'all';
  if (raw.category !== undefined) {
    if (VALID_CATEGORIES.has(raw.category)) {
      category = raw.category;
    } else {
      issues.push({
        field: 'category',
        code: 'UNKNOWN_CATEGORY',
        message: `Nhóm món "${String(raw.category)}" không tồn tại trong hệ thống phân loại.`,
      });
    }
  }

  // Subcategory validation
  let subcategory: Level2SubcategoryId = 'all';
  if (raw.subcategory !== undefined && raw.subcategory !== 'all') {
    const parent = SUBCATEGORY_TO_PARENT.get(raw.subcategory);
    if (!parent) {
      issues.push({
        field: 'subcategory',
        code: 'UNKNOWN_SUBCATEGORY',
        message: `Nhóm món phụ "${String(raw.subcategory)}" không thuộc danh mục đã chuẩn hóa.`,
      });
    } else {
      subcategory = raw.subcategory;
      if (category === 'all') {
        category = parent;
      } else if (category !== parent) {
        warnings.push(
          `Nhóm phụ "${raw.subcategory}" thuộc nhóm chính "${getCategoryLabelById(parent)}" khác với nhóm đang chọn.`
        );
      }
    }
  }

  // Budget validation (5.000đ - 500.000đ or null)
  let maxPriceVnd: number | null = null;
  if (raw.maxPriceVnd !== undefined && raw.maxPriceVnd !== null) {
    if (typeof raw.maxPriceVnd !== 'number' || !Number.isFinite(raw.maxPriceVnd)) {
      issues.push({
        field: 'maxPriceVnd',
        code: 'INVALID_BUDGET_TYPE',
        message: 'Ngân sách tối đa phải là số nguyên hợp lệ (VNĐ).',
      });
    } else if (
      raw.maxPriceVnd < FOOD_SESSION_MIN_BUDGET_VND ||
      raw.maxPriceVnd > FOOD_SESSION_MAX_BUDGET_VND
    ) {
      issues.push({
        field: 'maxPriceVnd',
        code: 'INVALID_BUDGET_RANGE',
        message: `Ngân sách hợp lệ nằm trong khoảng ${formatVnd(FOOD_SESSION_MIN_BUDGET_VND)} – ${formatVnd(FOOD_SESSION_MAX_BUDGET_VND)}.`,
      });
    } else {
      maxPriceVnd = Math.round(raw.maxPriceVnd);
    }
  }

  const priceSegment: PriceSegmentId =
    raw.priceSegment && VALID_PRICE_SEGMENTS.has(raw.priceSegment)
      ? raw.priceSegment
      : 'all';

  // Zone validation
  let zoneId: BinhThanhZoneId | 'all' = 'all';
  if (raw.zoneId !== undefined) {
    if (VALID_ZONES.has(raw.zoneId)) {
      zoneId = raw.zoneId;
    } else {
      issues.push({
        field: 'zoneId',
        code: 'UNKNOWN_ZONE',
        message: `Khu vực "${String(raw.zoneId)}" không nằm trong 8 cụm tuyến đường Bình Thạnh.`,
      });
    }
  }

  const locationType: LocationTypeFilter =
    raw.locationType && VALID_LOCATIONS.has(raw.locationType) ? raw.locationType : 'all';

  const taste: TasteFilter =
    raw.taste && VALID_TASTES.has(raw.taste) ? raw.taste : 'all';

  const vegetarianOnly = Boolean(raw.vegetarianOnly);
  const wideParkingOnly = Boolean(raw.wideParkingOnly);
  const mustTryOnly = Boolean(raw.mustTryOnly);

  // Detect contradictory dietary & category selection honestly without overriding user diet
  if (
    vegetarianOnly &&
    category !== 'all' &&
    category !== 'chay' &&
    category !== 'nuoc_uong'
  ) {
    warnings.push(
      'Bạn đang bật "Chỉ quán chay" kết hợp với một nhóm món không thuộc danh mục Chay; hệ thống sẽ chỉ giữ quán có gắn thẻ Chay.'
    );
  }

  // Schedule timestamp validation
  let intendedAt: string | null = null;
  if (raw.intendedAt) {
    const parsedMs = Date.parse(raw.intendedAt);
    if (Number.isNaN(parsedMs)) {
      issues.push({
        field: 'intendedAt',
        code: 'INVALID_SCHEDULE_TIMESTAMP',
        message: 'Thời điểm dự kiến không đúng định dạng thời gian ISO.',
      });
    } else {
      intendedAt = raw.intendedAt;
    }
  }

  const normalized: NormalizedFoodSessionInput = {
    hard: {
      category,
      subcategory,
      vegetarianOnly,
      maxPriceVnd,
      priceSegment,
      zoneId,
      locationType,
      wideParkingOnly,
      mustTryOnly,
      intendedAt,
      requireVerifiedSchedule: Boolean(raw.requireVerifiedSchedule),
    },
    soft: {
      taste,
      preferNearCampus: zoneId === 'all' || zoneId === 'ftu_d5_d2',
    },
    sessionSeed: raw.sessionSeed?.trim() || 'bt-default-seed',
    warnings,
  };

  return {
    valid: issues.length === 0,
    issues,
    normalized,
  };
}

/* ============================================================================
 * Stage 4: Vendor Data Provider (Decoupled for Phase 3 / Supabase Swap)
 * ============================================================================ */

export function createBinhThanhCandidateProvider(
  places: readonly BinhThanhPlace[] = getBinhThanhPlaces()
): VendorDataProvider {
  const records: EngineVendorRecord[] = places.map((place) => ({
    vendorId: place.id,
    slug: place.slug,
    name: place.name,
    datasetLayer: 'candidate_bt',
    status: 'active',
    blockingFlag: false,
    place,
    zone: getBinhThanhZone(place),
    priceUnit: inferPriceUnit(place),
    // Honest: 127 Bình Thạnh candidate DB entries do NOT have field-verified opening hours
    scheduleStatus: 'unverified_missing',
  }));

  return {
    providerId: 'binh-thanh-candidate-127',
    datasetLayer: 'candidate_bt',
    dataMode: 'demo',
    getVendors: () => records,
  };
}

/* ============================================================================
 * Stage 5: Eligibility Engine
 * ============================================================================ */

export function evaluateEligibility(
  records: readonly EngineVendorRecord[],
  dataMode: DataMode
): EligibilityAuditResult {
  const eligible: EngineVendorRecord[] = [];
  const excluded: ExcludedVendorTrace[] = [];
  const seenVendorIds = new Set<string>();
  let missingScheduleCount = 0;
  let unverifiedReportCount = 0;

  for (const record of records) {
    const reasons: EligibilityExclusionReason[] = [];

    if (!record.vendorId || record.vendorId.trim().length === 0) {
      reasons.push('MISSING_VENDOR_ID');
    } else if (seenVendorIds.has(record.vendorId)) {
      reasons.push('DUPLICATE_VENDOR_ID');
    }

    if (
      !record.name?.trim() ||
      !record.slug?.trim() ||
      !record.place.address?.trim() ||
      record.place.categories.length === 0
    ) {
      reasons.push('MISSING_REQUIRED_FIELDS');
    }

    if (
      !Number.isFinite(record.place.minPriceVnd) ||
      !Number.isFinite(record.place.maxPriceVnd) ||
      record.place.minPriceVnd <= 0 ||
      record.place.maxPriceVnd < record.place.minPriceVnd
    ) {
      reasons.push('INVALID_PRICE_RANGE');
    }

    if (record.status !== 'active') {
      reasons.push('NON_ACTIVE_STATUS');
    }

    if (record.blockingFlag) {
      reasons.push('BLOCKING_FLAG_SET');
    }

    // Production mode MUST never leak demo or unverified candidate records (BR15 / P2-20)
    if (dataMode === 'production' && record.datasetLayer !== 'production_pilot') {
      reasons.push('DATA_MODE_MISMATCH');
    }

    if (reasons.length > 0) {
      excluded.push({ vendorId: record.vendorId || '(empty)', reasons });
      continue;
    }

    seenVendorIds.add(record.vendorId);
    if (record.scheduleStatus === 'unverified_missing') {
      missingScheduleCount += 1;
    }
    if (record.hasUnverifiedUserReport) {
      unverifiedReportCount += 1;
    }
    eligible.push(record);
  }

  return {
    eligible,
    excluded,
    missingDataSummary: {
      missingScheduleCount,
      unverifiedReportCount,
    },
  };
}

/* ============================================================================
 * Stage 6: Schedule Compatibility & Hard Constraint Engine (Zero Silent Relaxation)
 * ============================================================================ */

export function evaluateScheduleCompatibility(
  record: EngineVendorRecord,
  intendedAt: string | null,
  requireVerifiedSchedule: boolean
): 'open' | 'closed' | 'unverified_missing' {
  if (record.scheduleStatus === 'temporarily_paused') {
    return 'closed';
  }
  if (!intendedAt) {
    return record.scheduleStatus === 'verified_scheduled' ? 'open' : 'unverified_missing';
  }
  if (
    record.scheduleStatus === 'verified_scheduled' &&
    record.schedules &&
    record.schedules.length > 0
  ) {
    const isOpen = record.schedules.some((sched) => isScheduleOpenAt(sched, intendedAt));
    return isOpen ? 'open' : 'closed';
  }
  // Conservative policy: never claim an unverified vendor is open for a requested timeslot
  return requireVerifiedSchedule ? 'unverified_missing' : 'unverified_missing';
}

export function applyHardConstraints(
  eligibleRecords: readonly EngineVendorRecord[],
  hard: HardConstraintsSpec
): HardConstraintAuditResult {
  const passed: EngineVendorRecord[] = [];
  const rejected: HardConstraintRejection[] = [];

  for (const record of eligibleRecords) {
    const { place } = record;
    const failedRules: HardConstraintFailureCode[] = [];

    if (hard.category !== 'all' && !place.categories.includes(hard.category)) {
      failedRules.push('EXCLUDED_CATEGORY');
    }

    if (hard.subcategory !== 'all' && !place.subcategories.includes(hard.subcategory)) {
      failedRules.push('EXCLUDED_SUBCATEGORY');
    }

    if (hard.vegetarianOnly && !place.categories.includes('chay')) {
      failedRules.push('EXCLUDED_VEGETARIAN');
    }

    if (hard.maxPriceVnd !== null && place.minPriceVnd > hard.maxPriceVnd) {
      failedRules.push('EXCLUDED_MAX_BUDGET');
    }

    if (hard.priceSegment !== 'all' && !matchesPriceSegment(place, hard.priceSegment)) {
      failedRules.push('EXCLUDED_PRICE_SEGMENT');
    }

    if (hard.zoneId !== 'all' && getBinhThanhZoneId(place) !== hard.zoneId) {
      failedRules.push('EXCLUDED_ZONE');
    }

    if (hard.locationType !== 'all' && place.locationType !== hard.locationType) {
      failedRules.push('EXCLUDED_LOCATION_TYPE');
    }

    if (hard.wideParkingOnly && place.parking !== 'Rộng') {
      failedRules.push('EXCLUDED_WIDE_PARKING');
    }

    if (hard.mustTryOnly && !place.mustTry) {
      failedRules.push('EXCLUDED_MUST_TRY');
    }

    if (hard.intendedAt || hard.requireVerifiedSchedule) {
      const schedStatus = evaluateScheduleCompatibility(
        record,
        hard.intendedAt,
        hard.requireVerifiedSchedule
      );
      if (schedStatus === 'closed') {
        failedRules.push('EXCLUDED_SCHEDULE_CLOSED');
      } else if (schedStatus === 'unverified_missing' && hard.requireVerifiedSchedule) {
        failedRules.push('EXCLUDED_SCHEDULE_UNVERIFIED');
      }
    }

    if (failedRules.length > 0) {
      rejected.push({ vendorId: record.vendorId, failedRules });
    } else {
      passed.push(record);
    }
  }

  return { passed, rejected };
}

/* ============================================================================
 * Stage 7: Explainable Relevance Engine (Phase 2 Baseline — Pending PO Lock)
 * - Soft Preferences (taste, proximity, convenience, price-range certainty)
 * - ZERO popularity, review-count, or paid promotion weight
 * - Deterministic for identical inputs
 * ============================================================================ */

const ZONE_PROXIMITY_SCORE: Record<BinhThanhZoneId, number> = {
  ftu_d5_d2: 20, // 50m - 450m around FTU CSII
  xvnt_uvk: 16, // 300m - 950m
  dbp_nhc: 13, // 650m - 1.5km
  bdl_nx_bdt: 13, // 600m - 1.8km
  vk_bd_bc: 10, // 1.2km - 2.5km
  lqd_hht: 10, // 1.4km - 2.6km
  pvt_pvd: 8, // 1.8km - 3.2km
  bq_td: 8, // 1.5km - 3.5km
};

export function scoreCandidateRelevance(
  record: EngineVendorRecord,
  normalized: NormalizedFoodSessionInput
): RelevanceBreakdown {
  const { place, zone, priceUnit } = record;
  const { hard, soft } = normalized;

  // 1. Category / Dish Specificity Fit (0..20)
  let categoryFit = 14;
  if (hard.subcategory !== 'all' && place.subcategories.includes(hard.subcategory)) {
    categoryFit = 20;
  } else if (hard.category !== 'all' && place.categories.includes(hard.category)) {
    categoryFit = place.mustTry ? 19 : 17;
  } else if (place.mustTry) {
    categoryFit = 16;
  }

  // 2. Budget & Price-Unit Certainty Fit (0..25)
  let budgetFit = 18;
  let priceCertainty: PriceBudgetCertainty = 'no_budget_cap';
  if (hard.maxPriceVnd !== null) {
    if (priceUnit.isGroupUnit) {
      priceCertainty = 'group_unit_price_within_budget';
      budgetFit = place.maxPriceVnd <= hard.maxPriceVnd ? 22 : 16;
    } else if (place.maxPriceVnd <= hard.maxPriceVnd) {
      priceCertainty = 'full_range_within_budget';
      budgetFit = 25;
    } else {
      priceCertainty = 'partial_range_within_budget';
      budgetFit = 19;
    }
  } else if (!priceUnit.isGroupUnit && place.minPriceVnd < 35000) {
    budgetFit = 21;
  }

  // 3. Proximity Fit relative to FTU CSII reference anchor (0..20)
  let proximityFit = ZONE_PROXIMITY_SCORE[zone.id] ?? 10;
  if (hard.zoneId !== 'all' && zone.id === hard.zoneId) {
    proximityFit = 20; // Explicitly requested corridor gets full corridor fit
  }

  // 4. Soft Preference: Taste Fit (0..25) — prioritizes match without hard-eliminating
  let tasteFit = 18;
  let tasteMatched = false;
  if (soft.taste !== 'all') {
    if (place.taste === soft.taste) {
      tasteFit = 25;
      tasteMatched = true;
    } else if (place.taste === 'Hài hòa') {
      tasteFit = 12;
    } else {
      tasteFit = 4;
    }
  } else {
    tasteMatched = true;
  }

  // 5. Convenience Fit: frontage + parking availability (0..10)
  let convenienceFit = 4;
  if (place.locationType === 'mat_tien') convenienceFit += 3;
  if (place.parking === 'Rộng') convenienceFit += 3;
  else if (place.parking === 'Hẹp') convenienceFit += 1;

  const totalScore = Math.min(
    100,
    Math.max(0, categoryFit + budgetFit + proximityFit + tasteFit + convenienceFit)
  );

  return {
    scoringModel: 'phase2_explainable_baseline_pending_po_lock',
    totalScore,
    categoryFit,
    budgetFit,
    proximityFit,
    tasteFit,
    convenienceFit,
    priceCertainty,
    tasteMatched,
  };
}

export function scoreCandidatesRelevance(
  records: readonly EngineVendorRecord[],
  normalized: NormalizedFoodSessionInput
): ScoredCandidate[] {
  const scored: ScoredCandidate[] = records.map((record) => {
    const relevance = scoreCandidateRelevance(record, normalized);
    const { historyN, historyI, exposureRate } = getSimulatedPlaceExposure(record.place);
    return {
      record,
      relevance,
      exposureRate,
      historyN,
      historyI,
    };
  });

  // Deterministic ordering by Relevance DESC -> lowest starting price -> stable vendorId
  scored.sort(
    (a, b) =>
      b.relevance.totalScore - a.relevance.totalScore ||
      a.record.place.minPriceVnd - b.record.place.minPriceVnd ||
      a.record.vendorId.localeCompare(b.record.vendorId)
  );

  return scored;
}

/* ============================================================================
 * Stage 9 & 10: Banded Selector (Max 5 Unique) & Honest Explanation Generator
 * ============================================================================ */

export function generateRecommendationExplanation(
  candidate: ScoredCandidate,
  normalized: NormalizedFoodSessionInput
): RecommendationExplanation {
  const { record, relevance } = candidate;
  const { place, zone, priceUnit } = record;
  const { hard, soft } = normalized;
  const reasons: string[] = [];

  if (hard.subcategory !== 'all') {
    const subLabel =
      CATEGORY_TREE.flatMap((c) => c.subcategories).find((s) => s.id === hard.subcategory)
        ?.label ?? hard.subcategory;
    reasons.push(`Khớp nhóm món phụ ${subLabel}`);
  } else if (hard.category !== 'all') {
    reasons.push(`Thuộc nhóm món ${getCategoryLabelById(hard.category)}`);
  } else {
    reasons.push(
      `Nhóm món ${place.categories.map((c) => getCategoryLabelById(c)).join(' · ')}`
    );
  }

  if (hard.vegetarianOnly) {
    reasons.push('Có món chay theo dữ liệu hiện có');
  }

  if (hard.maxPriceVnd !== null) {
    if (relevance.priceCertainty === 'full_range_within_budget') {
      reasons.push(
        `Toàn bộ khoảng giá (${place.priceText} / ${priceUnit.shortUnit}) nằm trong ngân sách ≤ ${formatVnd(hard.maxPriceVnd)}`
      );
    } else if (relevance.priceCertainty === 'group_unit_price_within_budget') {
      reasons.push(
        `Giá tham khảo theo ${priceUnit.shortUnit} (${place.priceText}) khởi điểm trong mức ${formatVnd(hard.maxPriceVnd)}`
      );
    } else {
      reasons.push(
        `Giá khởi điểm từ ${formatVnd(place.minPriceVnd)} / ${priceUnit.shortUnit} phù hợp ngân sách ≤ ${formatVnd(hard.maxPriceVnd)} (một số món cao hơn tới ${formatVnd(place.maxPriceVnd)})`
      );
    }
  } else if (place.minPriceVnd < 35000 && !priceUnit.isGroupUnit) {
    reasons.push(`Mức giá bình dân sinh viên (${place.priceText} / ${priceUnit.shortUnit})`);
  }

  if (hard.zoneId !== 'all') {
    reasons.push(`Nằm trong khu vực bạn chọn: ${zone.shortLabel}`);
  } else {
    reasons.push(`Thuộc cụm ${zone.shortLabel} (${zone.distanceBand})`);
  }

  if (soft.taste !== 'all') {
    if (relevance.tasteMatched) {
      reasons.push(`Khớp khẩu vị ưu tiên: ${place.taste}`);
    } else {
      reasons.push(`Khẩu vị ghi nhận: ${place.taste} (khác nhẹ ưu tiên ${soft.taste}, vẫn giữ vì đạt đủ điều kiện cứng)`);
    }
  }

  if (hard.wideParkingOnly) {
    reasons.push('Có chỗ đỗ xe rộng');
  }

  if (place.mustTry) {
    reasons.push(`Ghi nhận món đặc trưng: ${place.mustTry}`);
  }

  const priceCertaintyNote =
    relevance.priceCertainty === 'partial_range_within_budget'
      ? `Khoảng giá tổng quát (${place.priceText} / ${priceUnit.shortUnit}) có món khởi điểm trong ngân sách; nên hỏi giá món cụ thể khi gọi.`
      : relevance.priceCertainty === 'group_unit_price_within_budget'
      ? `Giá tính theo ${priceUnit.shortUnit} (${place.priceText}), không tự quy đổi sang suất cá nhân.`
      : `${priceUnit.label} (${place.priceText} / ${priceUnit.shortUnit}).`;

  const scheduleTransparencyNote =
    record.scheduleStatus === 'verified_scheduled'
      ? 'Hiển thị theo lịch bán dự kiến gần nhất — không khẳng định trạng thái mở cửa theo thời gian thực.'
      : 'Lịch bán thực địa chưa được xác minh trong tập Candidate Bình Thạnh — vui lòng kiểm tra trước khi di chuyển.';

  return {
    reasons: reasons.slice(0, 5),
    priceCertaintyNote,
    scheduleTransparencyNote,
  };
}

/**
 * Selects up to maxResults (default 5) unique vendors using 10-point Relevance Bands
 * with Fair Discovery exposure priority inside equivalent relevance bands (preserving V3.0).
 */
export function selectFoodSessionRecommendations(
  eligiblePool: readonly ScoredCandidate[],
  normalized: NormalizedFoodSessionInput,
  maxResults = FOOD_SESSION_MAX_RESULTS
): FoodSessionRecommendation[] {
  if (eligiblePool.length === 0 || maxResults <= 0) return [];

  let remaining = [...eligiblePool];
  const bands: ScoredCandidate[][] = [];

  while (remaining.length > 0) {
    const best = Math.max(...remaining.map((c) => c.relevance.totalScore));
    const group = remaining.filter((c) => c.relevance.totalScore >= best - RELEVANCE_BAND_WIDTH);
    const groupIds = new Set(group.map((c) => c.record.vendorId));
    bands.push(group);
    remaining = remaining.filter((c) => !groupIds.has(c.record.vendorId));
  }

  const selected: FoodSessionRecommendation[] = [];
  const seenVendorIds = new Set<string>();

  for (let bandIndex = 0; bandIndex < bands.length; bandIndex += 1) {
    const group = [...bands[bandIndex]];

    // Inside equivalent relevance band (<= 10 pts), favor lower exposure rate E + deterministic session tie-breaker
    group.sort((a, b) => {
      const scoreA =
        (1 - a.exposureRate) * 0.65 +
        ((deterministicHash(`${normalized.sessionSeed}:${a.record.vendorId}`) % 1000) / 1000) *
          0.35;
      const scoreB =
        (1 - b.exposureRate) * 0.65 +
        ((deterministicHash(`${normalized.sessionSeed}:${b.record.vendorId}`) % 1000) / 1000) *
          0.35;
      return scoreB - scoreA || a.record.vendorId.localeCompare(b.record.vendorId);
    });

    for (const candidate of group) {
      if (seenVendorIds.has(candidate.record.vendorId)) continue;
      seenVendorIds.add(candidate.record.vendorId);
      selected.push({
        ...candidate,
        rank: selected.length + 1,
        relevanceBandIndex: bandIndex,
        explanation: generateRecommendationExplanation(candidate, normalized),
      });
      if (selected.length >= maxResults) break;
    }

    if (selected.length >= maxResults) break;
  }

  return selected;
}

/* ============================================================================
 * Zero-Result Adjustment Analyzer (Section 21)
 * - NEVER auto-relaxes constraints
 * - NEVER suggests dropping vegetarianOnly / dietary restrictions
 * ============================================================================ */

export function computeZeroResultSuggestions(
  eligibleRecords: readonly EngineVendorRecord[],
  hard: HardConstraintsSpec
): ZeroResultSuggestion[] {
  const suggestions: ZeroResultSuggestion[] = [];

  const testPatch = (patch: Partial<HardConstraintsSpec>): number => {
    const nextHard: HardConstraintsSpec = { ...hard, ...patch };
    return applyHardConstraints(eligibleRecords, nextHard).passed.length;
  };

  if (hard.zoneId !== 'all') {
    const count = testPatch({ zoneId: 'all' });
    if (count > 0) {
      suggestions.push({
        id: 'relax-zone',
        actionLabel: `Mở rộng ra toàn khu vực Bình Thạnh (${count} quán)`,
        rationale: `Khu vực ${getBinhThanhZoneById(hard.zoneId).shortLabel} hiện chưa có quán khớp đủ mọi tiêu chí.`,
        projectedMatchCount: count,
        patch: { zoneId: 'all' },
      });
    }
  }

  if (hard.maxPriceVnd !== null && hard.maxPriceVnd < FOOD_SESSION_MAX_BUDGET_VND) {
    const bumped = Math.min(FOOD_SESSION_MAX_BUDGET_VND, hard.maxPriceVnd + 15_000);
    const count = testPatch({ maxPriceVnd: bumped });
    if (count > 0) {
      suggestions.push({
        id: 'bump-budget',
        actionLabel: `Nâng ngân sách lên ≤ ${formatVnd(bumped)} (${count} quán)`,
        rationale: `Mức ngân sách ≤ ${formatVnd(hard.maxPriceVnd)} hơi sát với các món trong nhóm bạn chọn.`,
        projectedMatchCount: count,
        patch: { maxPriceVnd: bumped },
      });
    } else {
      const unlimitedCount = testPatch({ maxPriceVnd: null });
      if (unlimitedCount > 0) {
        suggestions.push({
          id: 'clear-budget',
          actionLabel: `Bỏ giới hạn ngân sách (${unlimitedCount} quán)`,
          rationale: 'Xem toàn bộ mức giá hiện có của nhóm món này để cân nhắc.',
          projectedMatchCount: unlimitedCount,
          patch: { maxPriceVnd: null },
        });
      }
    }
  }

  if (hard.subcategory !== 'all') {
    const count = testPatch({ subcategory: 'all' });
    if (count > 0) {
      suggestions.push({
        id: 'relax-subcategory',
        actionLabel: `Mở rộng toàn nhóm ${hard.category !== 'all' ? getCategoryLabelById(hard.category) : 'món ăn'} (${count} quán)`,
        rationale: 'Nới từ nhóm món phụ sang toàn bộ nhóm món chính tương ứng.',
        projectedMatchCount: count,
        patch: { subcategory: 'all' },
      });
    }
  }

  if (hard.wideParkingOnly) {
    const count = testPatch({ wideParkingOnly: false });
    if (count > 0) {
      suggestions.push({
        id: 'relax-parking',
        actionLabel: `Chấp nhận cả quán đỗ xe hẹp (${count} quán)`,
        rationale: 'Nhiều quán nhỏ địa phương có chỗ gửi xe gọn hơn nhưng vẫn đúng món & giá.',
        projectedMatchCount: count,
        patch: { wideParkingOnly: false },
      });
    }
  }

  if (hard.locationType !== 'all') {
    const count = testPatch({ locationType: 'all' });
    if (count > 0) {
      suggestions.push({
        id: 'relax-location-type',
        actionLabel: `Xem cả mặt tiền lẫn trong hẻm (${count} quán)`,
        rationale: `Đang giới hạn chỉ "${getLocationTypeLabel(hard.locationType)}".`,
        projectedMatchCount: count,
        patch: { locationType: 'all' },
      });
    }
  }

  if (hard.mustTryOnly) {
    const count = testPatch({ mustTryOnly: false });
    if (count > 0) {
      suggestions.push({
        id: 'relax-must-try',
        actionLabel: `Hiển thị cả quán chưa gắn nhãn Must-try (${count} quán)`,
        rationale: 'Một số quán bình dân chưa có ghi chú Must-try trong danh bạ ứng viên.',
        projectedMatchCount: count,
        patch: { mustTryOnly: false },
      });
    }
  }

  // Note: vegetarianOnly is NEVER offered as a relaxation suggestion (Section 21 safety rule)
  return suggestions.slice(0, 4);
}

/* ============================================================================
 * Public Entry Point: runFoodSessionEngine
 * ============================================================================ */

export function runFoodSessionEngine(
  rawInput: FoodSessionRawInput,
  provider: VendorDataProvider = createBinhThanhCandidateProvider(),
  maxResults = FOOD_SESSION_MAX_RESULTS
): FoodSessionEngineResult {
  const startTime =
    typeof performance !== 'undefined' && typeof performance.now === 'function'
      ? performance.now()
      : Date.now();

  const validation = validateAndNormalizeFoodSessionInput(rawInput);
  const allRecords = provider.getVendors();
  const eligibilityAudit = evaluateEligibility(allRecords, provider.dataMode);

  if (!validation.valid) {
    const elapsed =
      (typeof performance !== 'undefined' && typeof performance.now === 'function'
        ? performance.now()
        : Date.now()) - startTime;
    return {
      status: 'validation_error',
      datasetLayer: provider.datasetLayer,
      dataMode: provider.dataMode,
      validation,
      eligibilityAudit,
      hardConstraintAudit: { passed: [], rejected: [] },
      eligiblePool: [],
      recommendations: [],
      zeroResultSuggestions: [],
      meta: {
        totalProviderRecords: allRecords.length,
        eligibleAfterGate: eligibilityAudit.eligible.length,
        eligibleAfterHardConstraints: 0,
        returnedCount: 0,
        maxResultsCap: maxResults,
        engineDurationMs: Math.round(elapsed * 100) / 100,
        sessionSeed: validation.normalized.sessionSeed,
      },
    };
  }

  const hardConstraintAudit = applyHardConstraints(
    eligibilityAudit.eligible,
    validation.normalized.hard
  );

  // Full eligible scored pool — preserved WITHOUT truncation for Phase 3 Fair Discovery!
  const eligiblePool = scoreCandidatesRelevance(
    hardConstraintAudit.passed,
    validation.normalized
  );

  const recommendations = selectFoodSessionRecommendations(
    eligiblePool,
    validation.normalized,
    maxResults
  );

  const zeroResultSuggestions =
    eligiblePool.length === 0
      ? computeZeroResultSuggestions(eligibilityAudit.eligible, validation.normalized.hard)
      : [];

  const elapsed =
    (typeof performance !== 'undefined' && typeof performance.now === 'function'
      ? performance.now()
      : Date.now()) - startTime;

  return {
    status: recommendations.length > 0 ? 'ok' : 'zero_results',
    datasetLayer: provider.datasetLayer,
    dataMode: provider.dataMode,
    validation,
    eligibilityAudit,
    hardConstraintAudit,
    eligiblePool,
    recommendations,
    zeroResultSuggestions,
    meta: {
      totalProviderRecords: allRecords.length,
      eligibleAfterGate: eligibilityAudit.eligible.length,
      eligibleAfterHardConstraints: eligiblePool.length,
      returnedCount: recommendations.length,
      maxResultsCap: maxResults,
      engineDurationMs: Math.round(elapsed * 100) / 100,
      sessionSeed: validation.normalized.sessionSeed,
    },
  };
}
