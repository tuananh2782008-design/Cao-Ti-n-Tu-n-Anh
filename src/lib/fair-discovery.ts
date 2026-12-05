import type {
  DemoConsentRecord,
  DemoContext,
  DemoMenuItemRecord,
  DemoScheduleRecord,
  DemoSellingPointRecord,
  DemoVendorRecord,
  MealCategory,
  ServiceMode,
} from '../types/domain';
import {
  estimateTotalMinutes,
  haversineDistanceMeters,
  isScheduleOpenAt,
  isVendorPubliclyEligible,
} from './eligibility';

export type FoodSessionCategory = 'any' | MealCategory;
export type DiscoveryMode = 'food' | 'surprise';

export interface FoodSessionFilters {
  category: FoodSessionCategory;
  maxPriceVnd: number | null;
  maxDistanceM: number | null;
  maxMinutes: number | null;
  landmarkId: string;
  intendedAt: string;
  serviceMode: ServiceMode;
  tastePreferences: string[];
  excludedIngredients: string[];
  allergyRelated: boolean;
  vegetarianRequired: boolean;
}

export interface ExposureHistoryRecord {
  vendor_id: string;
  mode: DiscoveryMode;
  eligible_sessions: number;
  displayed_sessions: number;
  is_demo: boolean;
}

export interface DiscoveryDataset {
  vendors: DemoVendorRecord[];
  menu_items: DemoMenuItemRecord[];
  selling_points: DemoSellingPointRecord[];
  schedules: DemoScheduleRecord[];
  vendor_consents: DemoConsentRecord[];
  context: DemoContext;
}

export interface DiscoveryCandidate {
  vendorId: string;
  itemId: string;
  pointId: string;
  priceVnd: number;
  distanceMeters: number;
  estimatedMinutes: number | null;
  relevance: number;
  matchedTasteTags: string[];
}

export interface ExposureTuple {
  eligibleSessions: number;
  displayedSessions: number;
}

export type ExposureHistoryMap = Record<string, ExposureTuple>;

export interface RecommendedVendorEntry extends DiscoveryCandidate {
  exposureRate: number;
  fairnessPriority: number;
  historyN: number;
  historyI: number;
  relevanceBandIndex: number;
}

const MAX_FOOD_SESSION_RESULTS = 5;
const MAX_SURPRISE_REVEALS = 3;
const RELEVANCE_BAND_WIDTH = 10;

// Pure synchronous SHA-256 (UTF-8) matching Python hashlib.sha256 for deterministic tie-breaking
const SHA256_K = [
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
];

export function sha256Hex(message: string): string {
  const bytes = new TextEncoder().encode(message);
  const bitLen = bytes.length * 8;
  const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(bytes);
  padded[bytes.length] = 0x80;

  const view = new DataView(padded.buffer);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);

  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;

  const w = new Uint32Array(64);
  const rotr = (n: number, x: number) => (x >>> n) | (x << (32 - n));

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i++) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(7, w[i - 15]) ^ rotr(18, w[i - 15]) ^ (w[i - 15] >>> 3);
      const s1 = rotr(17, w[i - 2]) ^ rotr(19, w[i - 2]) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }

    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;
    let f = h5;
    let g = h6;
    let h = h7;

    for (let i = 0; i < 64; i++) {
      const S1 = rotr(6, e) ^ rotr(11, e) ^ rotr(25, e);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + SHA256_K[i] + w[i]) >>> 0;
      const S0 = rotr(2, a) ^ rotr(13, a) ^ rotr(22, a);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
    h5 = (h5 + f) >>> 0;
    h6 = (h6 + g) >>> 0;
    h7 = (h7 + h) >>> 0;
  }

  return [h0, h1, h2, h3, h4, h5, h6, h7]
    .map((x) => x.toString(16).padStart(8, '0'))
    .join('');
}

export function hashSessionVendor(sessionId: string, vendorId: string): string {
  return sha256Hex(`${sessionId}|${vendorId}`);
}

/**
 * Smoothed ExposureRate = (displayedSessions + 2) / (eligibleSessions + 4).
 * Rejects corrupt inputs (negative or displayed > eligible) per BR19.
 */
export function calculateExposureRate(eligibleSessions: number, displayedSessions: number): number {
  if (
    !Number.isInteger(eligibleSessions) ||
    !Number.isInteger(displayedSessions) ||
    displayedSessions < 0 ||
    eligibleSessions < 0 ||
    displayedSessions > eligibleSessions
  ) {
    throw new Error('invalid history');
  }
  return (displayedSessions + 2) / (eligibleSessions + 4);
}

export function calculateFairnessPriority(
  eligibleSessions: number,
  displayedSessions: number
): number {
  return 1 - calculateExposureRate(eligibleSessions, displayedSessions);
}

export function calculateSurpriseWeight(
  eligibleSessions: number,
  displayedSessions: number
): number {
  return 0.2 + 0.8 * calculateFairnessPriority(eligibleSessions, displayedSessions);
}

export function validateFilterCaps(filters: FoodSessionFilters): void {
  const caps: Array<keyof Pick<FoodSessionFilters, 'maxPriceVnd' | 'maxDistanceM' | 'maxMinutes'>> =
    ['maxPriceVnd', 'maxDistanceM', 'maxMinutes'];
  for (const cap of caps) {
    const val = filters[cap];
    if (val !== null && (!Number.isInteger(val) || val <= 0)) {
      throw new Error(`invalid cap: ${cap}`);
    }
  }
}

export function filterDiscoveryCandidates(
  filters: FoodSessionFilters,
  dataset: DiscoveryDataset
): DiscoveryCandidate[] {
  validateFilterCaps(filters);

  const nowIso = dataset.context.now;
  const dataMode = dataset.context.data_mode;
  const origin = dataset.context.landmarks.find((l) => l.id === filters.landmarkId);
  if (!origin) {
    throw new Error(`unknown landmark: ${filters.landmarkId}`);
  }

  const excludedSet = new Set(filters.excludedIngredients);
  const tastePrefSet = new Set(filters.tastePreferences);
  const results: DiscoveryCandidate[] = [];

  for (const vendor of dataset.vendors) {
    const consent = dataset.vendor_consents.find((c) => c.vendor_id === vendor.id);
    if (filters.serviceMode === 'takeaway' && !vendor.takeaway) continue;
    if (filters.serviceMode === 'dine_in' && !vendor.dine_in) continue;

    const vendorCandidates: DiscoveryCandidate[] = [];

    for (const point of dataset.selling_points) {
      if (point.vendor_id !== vendor.id) continue;
      if (!isVendorPubliclyEligible(vendor, consent, point, nowIso, dataMode)) continue;

      const isOpenAtIntended = dataset.schedules.some(
        (s) => s.point_id === point.id && isScheduleOpenAt(s, filters.intendedAt)
      );
      if (!isOpenAtIntended) continue;

      const distanceMeters = haversineDistanceMeters(origin, point);
      const estimatedMinutes = estimateTotalMinutes(distanceMeters, vendor.service_minutes);

      if (filters.maxDistanceM !== null && distanceMeters > filters.maxDistanceM + 1e-8) {
        continue;
      }
      if (
        filters.maxMinutes !== null &&
        (estimatedMinutes === null || estimatedMinutes > filters.maxMinutes)
      ) {
        continue;
      }

      for (const item of dataset.menu_items) {
        if (item.vendor_id !== vendor.id || !item.available) continue;
        if (filters.maxPriceVnd !== null && item.price_vnd > filters.maxPriceVnd) continue;
        if (filters.category !== 'any' && item.category !== filters.category) continue;
        if (filters.vegetarianRequired && item.vegetarian !== true) continue;

        if (excludedSet.size > 0) {
          if (!item.ingredients_complete) continue;
          if (item.ingredients.some((ing) => excludedSet.has(ing))) continue;

          if (filters.allergyRelated) {
            if (!item.cross_contact_known) continue;
            if (item.cross_contact_ingredients.some((ing) => excludedSet.has(ing))) continue;
          }
        }

        const matchedTasteTags = item.taste_tags.filter((tag) => tastePrefSet.has(tag));
        const relevance =
          tastePrefSet.size > 0 ? (100 * matchedTasteTags.length) / tastePrefSet.size : 100;

        vendorCandidates.push({
          vendorId: vendor.id,
          itemId: item.id,
          pointId: point.id,
          priceVnd: item.price_vnd,
          distanceMeters,
          estimatedMinutes,
          relevance,
          matchedTasteTags,
        });
      }
    }

    if (vendorCandidates.length > 0) {
      // BR18: Best item per vendor: highest relevance, lowest price, stable itemId, shortest distance, stable pointId
      vendorCandidates.sort((a, b) => {
        if (b.relevance !== a.relevance) return b.relevance - a.relevance;
        if (a.priceVnd !== b.priceVnd) return a.priceVnd - b.priceVnd;
        if (a.itemId !== b.itemId) return a.itemId.localeCompare(b.itemId);
        if (a.distanceMeters !== b.distanceMeters) return a.distanceMeters - b.distanceMeters;
        return a.pointId.localeCompare(b.pointId);
      });
      results.push(vendorCandidates[0]);
    }
  }

  return results;
}

export function buildRelevanceBands(
  candidates: DiscoveryCandidate[],
  bandWidth = RELEVANCE_BAND_WIDTH
): DiscoveryCandidate[][] {
  let remaining = [...candidates];
  const bands: DiscoveryCandidate[][] = [];

  while (remaining.length > 0) {
    const best = Math.max(...remaining.map((c) => c.relevance));
    const group = remaining.filter((c) => c.relevance >= best - bandWidth);
    const groupVendorIds = new Set(group.map((c) => c.vendorId));
    bands.push(group);
    remaining = remaining.filter((c) => !groupVendorIds.has(c.vendorId));
  }

  return bands;
}

export function recommendFoodSession(
  candidates: DiscoveryCandidate[],
  history: ExposureHistoryMap,
  sessionId: string,
  lastGenerated: Record<string, string> = {}
): RecommendedVendorEntry[] {
  const out: RecommendedVendorEntry[] = [];
  const bands = buildRelevanceBands(candidates);

  for (let bandIndex = 0; bandIndex < bands.length; bandIndex++) {
    const group = bands[bandIndex];
    const ordered = [...group].sort((a, b) => {
      const hA = history[a.vendorId] ?? { eligibleSessions: 0, displayedSessions: 0 };
      const hB = history[b.vendorId] ?? { eligibleSessions: 0, displayedSessions: 0 };
      const expA = calculateExposureRate(hA.eligibleSessions, hA.displayedSessions);
      const expB = calculateExposureRate(hB.eligibleSessions, hB.displayedSessions);
      if (expA !== expB) return expA - expB;

      const genA = lastGenerated[a.vendorId] ?? '0000';
      const genB = lastGenerated[b.vendorId] ?? '0000';
      if (genA !== genB) return genA.localeCompare(genB);

      return hashSessionVendor(sessionId, a.vendorId).localeCompare(
        hashSessionVendor(sessionId, b.vendorId)
      );
    });

    const chosen = ordered.slice(0, MAX_FOOD_SESSION_RESULTS - out.length);
    // Rotate positions deterministically within band by session hash (D07)
    chosen.sort((a, b) =>
      hashSessionVendor(sessionId, a.vendorId).localeCompare(
        hashSessionVendor(sessionId, b.vendorId)
      )
    );

    for (const entry of chosen) {
      const h = history[entry.vendorId] ?? { eligibleSessions: 0, displayedSessions: 0 };
      const exp = calculateExposureRate(h.eligibleSessions, h.displayedSessions);
      out.push({
        ...entry,
        exposureRate: exp,
        fairnessPriority: 1 - exp,
        historyN: h.eligibleSessions,
        historyI: h.displayedSessions,
        relevanceBandIndex: bandIndex,
      });
    }

    if (out.length >= MAX_FOOD_SESSION_RESULTS) break;
  }

  return out;
}

export function revealSurpriseVendor(
  candidates: DiscoveryCandidate[],
  history: ExposureHistoryMap,
  seenVendorIds: string[],
  draw: number
): RecommendedVendorEntry | null {
  if (!(draw >= 0 && draw < 1)) {
    throw new Error('draw outside [0, 1)');
  }
  if (seenVendorIds.length >= MAX_SURPRISE_REVEALS) {
    return null;
  }

  const seenSet = new Set(seenVendorIds);
  const remaining = candidates.filter((c) => !seenSet.has(c.vendorId));
  if (remaining.length === 0) return null;

  const firstBand = buildRelevanceBands(remaining)[0];
  const sortedGroup = [...firstBand].sort((a, b) => a.vendorId.localeCompare(b.vendorId));

  const weights = sortedGroup.map((candidate) => {
    const h = history[candidate.vendorId] ?? { eligibleSessions: 0, displayedSessions: 0 };
    return calculateSurpriseWeight(h.eligibleSessions, h.displayedSessions);
  });

  const totalWeight = weights.reduce((acc, w) => acc + w, 0);
  let pointer = draw * totalWeight;
  let picked = sortedGroup[sortedGroup.length - 1];

  for (let i = 0; i < sortedGroup.length; i++) {
    if (pointer < weights[i]) {
      picked = sortedGroup[i];
      break;
    }
    pointer -= weights[i];
  }

  const h = history[picked.vendorId] ?? { eligibleSessions: 0, displayedSessions: 0 };
  const exp = calculateExposureRate(h.eligibleSessions, h.displayedSessions);
  return {
    ...picked,
    exposureRate: exp,
    fairnessPriority: 1 - exp,
    historyN: h.eligibleSessions,
    historyI: h.displayedSessions,
    relevanceBandIndex: 0,
  };
}
