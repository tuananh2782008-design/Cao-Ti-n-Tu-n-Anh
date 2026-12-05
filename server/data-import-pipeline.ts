import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { BinhThanhPlace } from '../src/lib/binh-thanh-catalog';
import { getBinhThanhZoneId } from '../src/lib/binh-thanh-map';
import {
  BINH_THANH_OLD_NEW_STREET_ALIASES,
  BINH_THANH_REFERENCE_LANDMARKS,
  BINH_THANH_STREET_ABBREVIATIONS,
  normalizeVietnameseSearchText,
} from '../src/lib/map-data-policy';
import { inferPriceUnit } from '../src/lib/share-deeplink';

/**
 * Phase 5B — Data Cleaning & Idempotent Candidate Import Pipeline
 *
 * Pipeline:
 * Raw Data (data/demo/binh_thanh_places.json — NEVER modified or deleted)
 *   → Validation
 *   → Normalization (strict separation: renamed streets D1/D2/D3 vs abbreviations vs landmarks)
 *   → Duplicate Candidate Detection (flags potential duplicates; NEVER auto-merges branches)
 *   → Idempotent Candidate DB Import (status: 'candidate', 0 auto-verified, 0 auto-published)
 */

export interface CleanedCandidateRecord {
  sourceExternalId: string;
  sourceHash: string;
  rawPayload: Record<string, unknown>;
  normalizedName: string;
  normalizedSlug: string;
  primaryCategoryId: string;
  subcategoryIds: string[];
  mustTryDish: string | null;
  mainDishes: string;
  rawPriceText: string;
  minPriceVnd: number | null;
  maxPriceVnd: number | null;
  priceUnitLabel: string;
  rawAddress: string;
  locationType: 'mat_tien' | 'trong_hem';
  renamedStreetAliases: string[];
  streetAbbreviations: string[];
  landmarkReferences: string[];
  parkingLabel: string;
  tasteLabel: string;
  zoneCode: string;
  missingFields: string[];
  possibleDuplicateOfExternalId: string | null;
  needsReview: boolean;
}

export interface ImportRowIssue {
  rowIndex: number;
  externalId: string;
  severity: 'error' | 'warning';
  code: string;
  message: string;
}

export interface DataCleaningBatchResult {
  batchCode: string;
  sourceName: string;
  sourceChecksum: string;
  totalSourceRows: number;
  validCount: number;
  needsReviewCount: number;
  duplicateFlaggedCount: number;
  rejectedCount: number;
  records: CleanedCandidateRecord[];
  issues: ImportRowIssue[];
}

const VALID_L1 = new Set(['com', 'bun_pho', 'chay', 'lau_nuong', 'an_vat', 'nuoc_uong']);

function matchesStreetToken(normalizedAddress: string, rawToken: string): boolean {
  const token = normalizeVietnameseSearchText(rawToken);
  if (!token) return false;
  if (token.length <= 3) {
    // Short codes like d1, d2, d3, xvnt must match as standalone tokens (not house suffixes like 12/d1 or 51d2)
    const escaped = token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`(?:^|\\s)${escaped}(?:$|\\s)`).test(normalizedAddress);
  }
  const escaped = token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(?:^|\\s)${escaped}(?:$|\\s)`).test(normalizedAddress);
}

function detectRenamedStreetsOnly(address: string): string[] {
  const norm = normalizeVietnameseSearchText(address);
  const matched: string[] = [];
  for (const group of BINH_THANH_OLD_NEW_STREET_ALIASES) {
    if (group.tokens.some((alias) => matchesStreetToken(norm, alias))) {
      matched.push(`${group.oldName} ↔ ${group.newName}`);
    }
  }
  return matched;
}

function detectAbbreviationsOnly(address: string): string[] {
  const norm = normalizeVietnameseSearchText(address);
  const matched: string[] = [];
  for (const group of BINH_THANH_STREET_ABBREVIATIONS) {
    if (group.tokens.some((alias) => matchesStreetToken(norm, alias))) {
      matched.push(`${group.abbr} (${group.fullName})`);
    }
  }
  return matched;
}

function detectLandmarksOnly(address: string): string[] {
  const norm = normalizeVietnameseSearchText(address);
  const matched: string[] = [];
  for (const group of BINH_THANH_REFERENCE_LANDMARKS) {
    if (group.queryTriggers.some((alias) => matchesStreetToken(norm, alias))) {
      matched.push(group.landmark);
    }
  }
  return matched;
}

function normalizeNameForDuplicateCheck(name: string): string {
  return normalizeVietnameseSearchText(name)
    .replace(/\b(quan|tiem|xe|hang|co|chu|chi|anh|cn\d+|chi nhanh \d+)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function cleanCandidateRecords(
  rawRows: readonly Partial<BinhThanhPlace>[],
  sourceName = 'data/demo/binh_thanh_places.json'
): DataCleaningBatchResult {
  const serializedSource = JSON.stringify(rawRows);
  const sourceChecksum = crypto.createHash('sha256').update(serializedSource).digest('hex');
  const batchCode = `IMP-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${sourceChecksum.slice(0, 8)}`;

  const records: CleanedCandidateRecord[] = [];
  const issues: ImportRowIssue[] = [];
  const seenExternalIds = new Set<string>();
  const seenNormalizedNames = new Map<string, { externalId: string; address: string }>();

  let rejectedCount = 0;
  let duplicateFlaggedCount = 0;
  let needsReviewCount = 0;

  rawRows.forEach((raw, idx) => {
    const externalId = String(raw.id ?? '').trim();
    const name = String(raw.name ?? '').trim();
    const slug = String(raw.slug ?? '').trim();

    if (!externalId || !name || !slug) {
      rejectedCount += 1;
      issues.push({
        rowIndex: idx,
        externalId: externalId || `row-${idx}`,
        severity: 'error',
        code: 'MISSING_IDENTITY_FIELDS',
        message: 'Thiếu trường định danh bắt buộc (id, name hoặc slug).',
      });
      return;
    }

    if (seenExternalIds.has(externalId)) {
      rejectedCount += 1;
      issues.push({
        rowIndex: idx,
        externalId,
        severity: 'error',
        code: 'DUPLICATE_EXTERNAL_ID',
        message: `Trùng mã nguồn ${externalId} trong cùng lô import.`,
      });
      return;
    }
    seenExternalIds.add(externalId);

    const minPrice =
      typeof raw.minPriceVnd === 'number' && Number.isFinite(raw.minPriceVnd) && raw.minPriceVnd >= 0
        ? Math.round(raw.minPriceVnd)
        : null;
    const maxPrice =
      typeof raw.maxPriceVnd === 'number' && Number.isFinite(raw.maxPriceVnd) && raw.maxPriceVnd >= 0
        ? Math.round(raw.maxPriceVnd)
        : null;

    if (minPrice !== null && maxPrice !== null && maxPrice < minPrice) {
      rejectedCount += 1;
      issues.push({
        rowIndex: idx,
        externalId,
        severity: 'error',
        code: 'INVALID_PRICE_RANGE',
        message: `Khoảng giá không hợp lệ (${minPrice} > ${maxPrice}).`,
      });
      return;
    }

    const categories = Array.isArray(raw.categories)
      ? raw.categories.filter((c) => VALID_L1.has(c))
      : [];
    const primaryCategoryId = categories[0] ?? 'com';
    const subcategories = Array.isArray(raw.subcategories) ? [...raw.subcategories] : [];

    const address = String(raw.address ?? '').trim();
    const locationType = raw.locationType === 'trong_hem' ? 'trong_hem' : 'mat_tien';
    const renamedStreetAliases = detectRenamedStreetsOnly(address);
    const streetAbbreviations = detectAbbreviationsOnly(address);
    const landmarkReferences = detectLandmarksOnly(address);

    const missingFields: string[] = [];
    if (!address) missingFields.push('address');
    if (minPrice === null || maxPrice === null) missingFields.push('price_range');
    missingFields.push('verified_gps_coordinates', 'verified_schedule', 'vendor_consent');

    const baseNameKey = normalizeNameForDuplicateCheck(name);
    let possibleDuplicateOfExternalId: string | null = null;
    if (baseNameKey.length >= 4 && seenNormalizedNames.has(baseNameKey)) {
      const prior = seenNormalizedNames.get(baseNameKey)!;
      // Flag for human review — NEVER auto-merge different branches!
      possibleDuplicateOfExternalId = prior.externalId;
      duplicateFlaggedCount += 1;
      issues.push({
        rowIndex: idx,
        externalId,
        severity: 'warning',
        code: 'POSSIBLE_DUPLICATE_OR_BRANCH',
        message: `Tên tương đồng với ${prior.externalId} (${prior.address}) — gắn cờ xem xét, không tự gộp chi nhánh.`,
      });
    } else if (baseNameKey.length >= 4) {
      seenNormalizedNames.set(baseNameKey, { externalId, address });
    }

    const priceUnit = inferPriceUnit({
      rawCategory: String(raw.rawCategory ?? ''),
      categories: (categories.length > 0 ? categories : ['com']) as BinhThanhPlace['categories'],
      subcategories: subcategories as BinhThanhPlace['subcategories'],
      minPriceVnd: minPrice ?? 0,
      maxPriceVnd: maxPrice ?? 0,
    });

    const zoneCode = getBinhThanhZoneId({ address });
    const needsReview = Boolean(
      possibleDuplicateOfExternalId || !/\d/.test(address) || minPrice === null
    );
    if (needsReview) needsReviewCount += 1;

    const sourceHash = crypto
      .createHash('sha256')
      .update(JSON.stringify(raw))
      .digest('hex')
      .slice(0, 24);

    records.push({
      sourceExternalId: externalId,
      sourceHash,
      rawPayload: raw as Record<string, unknown>,
      normalizedName: name,
      normalizedSlug: slug,
      primaryCategoryId,
      subcategoryIds: subcategories,
      mustTryDish: raw.mustTry ? String(raw.mustTry).trim() : null,
      mainDishes: String(raw.mainDishes ?? '').trim(),
      rawPriceText: String(raw.priceText ?? '').trim(),
      minPriceVnd: minPrice,
      maxPriceVnd: maxPrice,
      priceUnitLabel: priceUnit.shortUnit,
      rawAddress: address,
      locationType,
      renamedStreetAliases,
      streetAbbreviations,
      landmarkReferences,
      parkingLabel: String(raw.parking ?? 'Không rõ'),
      tasteLabel: String(raw.taste ?? 'Hài hòa'),
      zoneCode,
      missingFields,
      possibleDuplicateOfExternalId,
      needsReview,
    });
  });

  return {
    batchCode,
    sourceName,
    sourceChecksum,
    totalSourceRows: rawRows.length,
    validCount: records.length,
    needsReviewCount,
    duplicateFlaggedCount,
    rejectedCount,
    records,
    issues,
  };
}

export function loadRawBinhThanhSourceFromDisk(
  rootDir: string = process.cwd()
): BinhThanhPlace[] {
  const safeBase = path.resolve(rootDir, 'data', 'demo');
  const resolved = path.resolve(safeBase, 'binh_thanh_places.json');
  if (!resolved.startsWith(safeBase + path.sep)) {
    throw new Error('Blocked unsafe source path resolution');
  }
  const content = fs.readFileSync(resolved, 'utf-8');
  return JSON.parse(content) as BinhThanhPlace[];
}
