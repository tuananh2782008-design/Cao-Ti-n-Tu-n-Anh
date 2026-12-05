import crypto from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { AdminRole } from './auth-rbac';
import type { DataCleaningBatchResult } from './data-import-pipeline';
import {
  mapCandidateRowToPreviewPlace,
  type PublicationGateResult,
} from './db-store';
import {
  createPublicSupabaseClient,
  createServerAdminSupabaseClient,
  PHASE5_SCHEMA_VERSION,
} from './supabase-adapter';
import { normalizeVietnameseSearchText } from '../src/lib/map-data-policy';
import type { BinhThanhPlace } from '../src/lib/binh-thanh-catalog';

/**
 * GÓC ĂN NGON — Gate 5.1 V3.6 P0 Runtime Supabase PostgreSQL CRUD Data Provider
 *
 * Covers all 12 Phase 5 domains directly against Supabase PostgreSQL:
 *  1. Candidate DB (list, filter, update, promote, idempotent import, batches)
 *  2. Internal Preview (127 candidates projection without fabricating GPS/hours/verified)
 *  3. Vendors (admin read, public read with continuous 6-point post-publication validation,
 *     publish via DB/app Publication Gate, unpublish/suspend)
 *  4. Vendor Locations (create, activate/deactivate, public approval toggle)
 *  5. Menu Items (create)
 *  6. Vendor Schedules (create)
 *  7. Verification Records (record + update vendor verification window)
 *  8. Vendor Consents (record + revoke)
 *  9. Vendor Media (record + revoke)
 * 10. Community Reports (public submit pending_review, admin list, moderate)
 * 11. Exposure Events (Migration 0006 strict FK separation: candidate_vendor_id for
 *     internal_preview vs vendor_id for production; idempotent summary)
 * 12. Audit Logs, Overview Metrics & Sanitized Backup Snapshot
 *
 * CRITICAL GUARANTEE:
 * When Supabase is active as the primary runtime backend, ANY database failure throws
 * SupabaseUnavailableError (surfaced as HTTP 503 DATABASE_UNAVAILABLE) — NEVER silently
 * falling back to write into local SQLite.
 */

export class SupabaseUnavailableError extends Error {
  public readonly code: string;
  constructor(message: string, code = 'SUPABASE_QUERY_FAILED') {
    super(message);
    this.name = 'SupabaseUnavailableError';
    this.code = code;
  }
}

export interface SupabaseDataProviderClients {
  adminClient: SupabaseClient;
  publicClient: SupabaseClient;
}

function asArray<T = string>(val: unknown): T[] {
  if (Array.isArray(val)) return val as T[];
  if (typeof val === 'string') {
    try {
      const parsed = JSON.parse(val);
      return Array.isArray(parsed) ? (parsed as T[]) : [];
    } catch {
      return [];
    }
  }
  return [];
}

function asObject(val: unknown): Record<string, unknown> {
  if (val && typeof val === 'object' && !Array.isArray(val)) {
    return val as Record<string, unknown>;
  }
  if (typeof val === 'string') {
    try {
      const parsed = JSON.parse(val);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
    } catch {
      return {};
    }
  }
  return {};
}

function failIfError(error: { message: string; code?: string } | null, context: string): void {
  if (error) {
    throw new SupabaseUnavailableError(
      `Supabase error (${context}): ${error.message}`,
      error.code ?? 'SUPABASE_QUERY_FAILED'
    );
  }
}

export class SupabasePhase5DataProvider {
  public readonly adminClient: SupabaseClient;
  public readonly publicClient: SupabaseClient;

  constructor(clients: SupabaseDataProviderClients) {
    this.adminClient = clients.adminClient;
    this.publicClient = clients.publicClient;
  }

  public static fromEnv(
    env: Record<string, string | undefined> = process.env
  ): SupabasePhase5DataProvider | null {
    const adminClient = createServerAdminSupabaseClient(env);
    const publicClient = createPublicSupabaseClient(env);
    if (!adminClient || !publicClient) return null;
    return new SupabasePhase5DataProvider({ adminClient, publicClient });
  }

  // =========================================================================
  // 1. PUBLIC PROJECTIONS & CONTINUOUS POST-PUBLICATION VALIDATION
  // =========================================================================

  public async evaluateVendorPublicationGate(
    vendorId: string,
    nowIso: string = new Date().toISOString()
  ): Promise<PublicationGateResult> {
    const { data: vendor, error: vErr } = await this.adminClient
      .from('vendors')
      .select('*')
      .eq('id', vendorId)
      .maybeSingle();
    failIfError(vErr, 'evaluateVendorPublicationGate.vendors');

    if (!vendor) {
      return {
        eligible: false,
        failedChecks: ['VENDOR_NOT_FOUND'],
        details: { vendorExists: false },
      };
    }

    const notBlocked = vendor.blocking_flag === false;
    const screeningClear = vendor.screening_status === 'clear';
    const statusAllowed = !['suspended', 'rejected', 'archived'].includes(String(vendor.status));
    const verificationNotExpired =
      typeof vendor.verified_at === 'string' &&
      typeof vendor.expires_at === 'string' &&
      nowIso >= vendor.verified_at &&
      nowIso < vendor.expires_at;

    const [verRes, consentRes, locRes, menuRes, mediaRes] = await Promise.all([
      this.adminClient
        .from('verification_records')
        .select('id, outcome, next_review_due_at')
        .eq('vendor_id', vendorId),
      this.adminClient
        .from('vendor_consents')
        .select('id, scope_profile, scope_location, revoked_at, expires_at')
        .eq('vendor_id', vendorId),
      this.adminClient
        .from('vendor_locations')
        .select('id, is_active, is_public_approved')
        .eq('vendor_id', vendorId),
      this.adminClient
        .from('menu_items')
        .select('id, is_available')
        .eq('vendor_id', vendorId),
      this.adminClient
        .from('vendor_media')
        .select('id, visibility, rights_verified, revoked_at')
        .eq('vendor_id', vendorId),
    ]);

    failIfError(verRes.error, 'evaluateVendorPublicationGate.verifications');
    failIfError(consentRes.error, 'evaluateVendorPublicationGate.consents');
    failIfError(locRes.error, 'evaluateVendorPublicationGate.locations');
    failIfError(menuRes.error, 'evaluateVendorPublicationGate.menus');
    failIfError(mediaRes.error, 'evaluateVendorPublicationGate.media');

    const hasVerificationRecord = (verRes.data ?? []).some(
      (vr: Record<string, unknown>) =>
        vr.outcome === 'verified' &&
        typeof vr.next_review_due_at === 'string' &&
        vr.next_review_due_at > nowIso
    );

    const hasActiveConsent = (consentRes.data ?? []).some(
      (vc: Record<string, unknown>) =>
        vc.scope_profile === true &&
        vc.scope_location === true &&
        vc.revoked_at === null &&
        typeof vc.expires_at === 'string' &&
        vc.expires_at > nowIso
    );

    const hasApprovedLocation = (locRes.data ?? []).some(
      (vl: Record<string, unknown>) => vl.is_active === true && vl.is_public_approved === true
    );

    const hasMenu = (menuRes.data ?? []).some((mi: Record<string, unknown>) => mi.is_available === true);

    const noUnverifiedPublicMedia = !(mediaRes.data ?? []).some(
      (vm: Record<string, unknown>) =>
        vm.visibility === 'public_approved' &&
        (vm.rights_verified === false || vm.revoked_at !== null)
    );

    let noUnresolvedDuplicate = true;
    if (typeof vendor.candidate_vendor_id === 'string' && vendor.candidate_vendor_id.trim()) {
      const { data: candRow, error: cErr } = await this.adminClient
        .from('candidate_vendors')
        .select('candidate_status')
        .eq('id', vendor.candidate_vendor_id)
        .maybeSingle();
      failIfError(cErr, 'evaluateVendorPublicationGate.candidate');
      noUnresolvedDuplicate = candRow?.candidate_status !== 'duplicate_review';
    }

    const details = {
      notBlocked,
      screeningClear,
      statusAllowed,
      verificationNotExpired,
      hasVerificationRecord,
      hasActiveConsent,
      hasApprovedLocation,
      hasMenu,
      noUnresolvedDuplicate,
      noUnverifiedPublicMedia,
    };

    const failedChecks: string[] = [];
    if (!notBlocked) failedChecks.push('BLOCKING_FLAG_ACTIVE');
    if (!screeningClear) failedChecks.push('SCREENING_NOT_CLEAR');
    if (!statusAllowed) failedChecks.push('STATUS_SUSPENDED_OR_REJECTED');
    if (!verificationNotExpired) failedChecks.push('VERIFICATION_MISSING_OR_EXPIRED');
    if (!hasVerificationRecord) failedChecks.push('NO_ACTIVE_VERIFICATION_RECORD');
    if (!hasActiveConsent) failedChecks.push('NO_ACTIVE_PUBLICATION_CONSENT');
    if (!hasApprovedLocation) failedChecks.push('NO_APPROVED_PUBLIC_LOCATION');
    if (!hasMenu) failedChecks.push('NO_AVAILABLE_MENU_ITEM');
    if (!noUnresolvedDuplicate) failedChecks.push('UNRESOLVED_DUPLICATE_CANDIDATE');
    if (!noUnverifiedPublicMedia) failedChecks.push('UNVERIFIED_OR_REVOKED_PUBLIC_MEDIA');

    return {
      eligible: failedChecks.length === 0,
      failedChecks,
      details,
    };
  }

  public async isVendorCurrentlyPubliclyEligible(
    vendorId: string,
    nowIso: string = new Date().toISOString()
  ): Promise<PublicationGateResult> {
    const { data: vendor, error } = await this.adminClient
      .from('vendors')
      .select('id, status, is_demo')
      .eq('id', vendorId)
      .maybeSingle();
    failIfError(error, 'isVendorCurrentlyPubliclyEligible');

    if (!vendor) {
      return {
        eligible: false,
        failedChecks: ['VENDOR_NOT_FOUND'],
        details: { vendorExists: false },
      };
    }

    const gate = await this.evaluateVendorPublicationGate(vendorId, nowIso);
    const isPublished = vendor.status === 'published';
    const isNonDemo = vendor.is_demo === false;
    const failedChecks = [...gate.failedChecks];

    if (!isPublished) failedChecks.unshift('STATUS_NOT_PUBLISHED');
    if (!isNonDemo) failedChecks.push('DEMO_RECORD_NOT_PUBLIC_PRODUCTION');

    return {
      eligible: isPublished && isNonDemo && gate.eligible,
      failedChecks,
      details: {
        ...gate.details,
        isPublished,
        isNonDemo,
      },
    };
  }

  public async getPublicRuntimeCounts(nowIso: string = new Date().toISOString()): Promise<{
    publishedVendorCount: number;
    verifiedPointCount: number;
  }> {
    const published = await this.listPublicPublishedVendors(nowIso);
    let verifiedPointCount = 0;
    for (const v of published) {
      const locs = Array.isArray(v.locations) ? (v.locations as Record<string, unknown>[]) : [];
      verifiedPointCount += locs.filter(
        (l) => l.precision_level === 'verified_point' && l.lat !== null && l.lng !== null
      ).length;
    }
    return {
      publishedVendorCount: published.length,
      verifiedPointCount,
    };
  }

  public async listPublicPublishedVendors(
    nowIso: string = new Date().toISOString()
  ): Promise<Record<string, unknown>[]> {
    const { data: rows, error } = await this.publicClient
      .from('public_published_vendors')
      .select(
        'id, slug, name, vendor_type, description, must_try_dish, taste_profile, parking_label, takeaway, dine_in, service_minutes, verified_at, expires_at, published_at'
      )
      .order('name', { ascending: true });
    failIfError(error, 'listPublicPublishedVendors');

    const eligibleList: Record<string, unknown>[] = [];
    for (const v of (rows ?? []) as Record<string, unknown>[]) {
      const vendorId = String(v.id);
      const check = await this.isVendorCurrentlyPubliclyEligible(vendorId, nowIso);
      if (!check.eligible) continue;

      const [locRes, menuRes] = await Promise.all([
        this.publicClient
          .from('vendor_locations')
          .select(
            'id, location_label, address_text, location_type, landmark_hint, zone_code, precision_level, lat, lng, verified_at'
          )
          .eq('vendor_id', vendorId)
          .eq('is_active', true)
          .eq('is_public_approved', true),
        this.publicClient
          .from('menu_items')
          .select(
            'id, name, category_id, price_min_vnd, price_max_vnd, price_unit_label, is_must_try, vegetarian, ingredients_complete, cross_contact_known'
          )
          .eq('vendor_id', vendorId)
          .eq('is_available', true),
      ]);
      failIfError(locRes.error, 'listPublicPublishedVendors.locations');
      failIfError(menuRes.error, 'listPublicPublishedVendors.menuItems');

      eligibleList.push({
        ...v,
        locations: locRes.data ?? [],
        menuItems: menuRes.data ?? [],
      });
    }

    return eligibleList;
  }

  public async getPublicPublishedVendorBySlug(
    slug: string,
    nowIso: string = new Date().toISOString()
  ): Promise<Record<string, unknown> | null> {
    const { data: vendor, error } = await this.publicClient
      .from('public_published_vendors')
      .select(
        'id, slug, name, vendor_type, description, must_try_dish, taste_profile, parking_label, verified_at, expires_at'
      )
      .eq('slug', slug)
      .maybeSingle();
    failIfError(error, 'getPublicPublishedVendorBySlug');
    if (!vendor) return null;

    const check = await this.isVendorCurrentlyPubliclyEligible(String(vendor.id), nowIso);
    if (!check.eligible) return null;
    return vendor as Record<string, unknown>;
  }

  // =========================================================================
  // 2. CANDIDATE DATABASE & INTERNAL PREVIEW (127 CANDIDATES)
  // =========================================================================

  public async countActiveCandidates(): Promise<number> {
    const { count, error } = await this.adminClient
      .from('candidate_vendors')
      .select('id', { count: 'exact', head: true })
      .not('candidate_status', 'in', '("rejected","archived")');
    failIfError(error, 'countActiveCandidates');
    return Number(count ?? 0);
  }

  public async listCandidateVendorsAsPreviewPlaces(): Promise<BinhThanhPlace[]> {
    const { data, error } = await this.adminClient
      .from('candidate_vendors')
      .select('*')
      .not('candidate_status', 'in', '("rejected","archived")')
      .order('source_external_id', { ascending: true });
    failIfError(error, 'listCandidateVendorsAsPreviewPlaces');
    return ((data ?? []) as Record<string, unknown>[]).map((row) =>
      mapCandidateRowToPreviewPlace(row)
    );
  }

  public async getCandidateVendorAsPreviewPlaceBySlug(slug: string): Promise<BinhThanhPlace | null> {
    const { data, error } = await this.adminClient
      .from('candidate_vendors')
      .select('*')
      .eq('normalized_slug', slug.trim())
      .not('candidate_status', 'in', '("rejected","archived")')
      .maybeSingle();
    failIfError(error, 'getCandidateVendorAsPreviewPlaceBySlug');
    return data ? mapCandidateRowToPreviewPlace(data as Record<string, unknown>) : null;
  }

  public async listCandidates(params: {
    qRaw: string;
    category: string;
    zone: string;
    status: string;
    page: number;
    limit: number;
  }): Promise<{ total: number; page: number; limit: number; items: Record<string, unknown>[] }> {
    let query = this.adminClient
      .from('candidate_vendors')
      .select('*')
      .order('source_external_id', { ascending: true });

    if (params.category !== 'all') query = query.eq('primary_category_id', params.category);
    if (params.zone !== 'all') query = query.eq('zone_code', params.zone);
    if (params.status !== 'all') query = query.eq('candidate_status', params.status);

    const { data, error } = await query;
    failIfError(error, 'listCandidates');

    const qNorm = normalizeVietnameseSearchText(params.qRaw);
    const allRows = (data ?? []) as Record<string, unknown>[];
    const filtered = qNorm
      ? allRows.filter((r) => {
          const haystack = normalizeVietnameseSearchText(
            [
              r.source_external_id,
              r.normalized_name,
              r.raw_address,
              r.main_dishes,
              r.must_try_dish,
              JSON.stringify(r.renamed_street_aliases ?? []),
              JSON.stringify(r.street_abbreviations ?? []),
              JSON.stringify(r.landmark_references ?? []),
            ]
              .filter(Boolean)
              .join(' ')
          );
          return haystack.includes(qNorm);
        })
      : allRows;

    const total = filtered.length;
    const offset = (params.page - 1) * params.limit;
    const rows = filtered.slice(offset, offset + params.limit);

    return {
      total,
      page: params.page,
      limit: params.limit,
      items: rows.map((r) => ({
        id: r.id,
        sourceExternalId: r.source_external_id,
        normalizedName: r.normalized_name,
        normalizedSlug: r.normalized_slug,
        primaryCategoryId: r.primary_category_id,
        subcategoryIds: asArray(r.subcategory_ids ?? r.subcategory_ids_json),
        mustTryDish: r.must_try_dish,
        mainDishes: r.main_dishes,
        rawPriceText: r.raw_price_text,
        minPriceVnd: r.min_price_vnd,
        maxPriceVnd: r.max_price_vnd,
        priceUnitLabel: r.price_unit_label,
        rawAddress: r.raw_address,
        locationType: r.location_type,
        renamedStreetAliases: asArray(r.renamed_street_aliases ?? r.renamed_street_aliases_json),
        streetAbbreviations: asArray(r.street_abbreviations ?? r.street_abbreviations_json),
        landmarkReferences: asArray(r.landmark_references ?? r.landmark_references_json),
        parkingLabel: r.parking_label,
        tasteLabel: r.taste_label,
        zoneCode: r.zone_code,
        missingFields: asArray(r.missing_fields ?? r.missing_fields_json),
        possibleDuplicateOf: r.possible_duplicate_of,
        candidateStatus: r.candidate_status,
        promotedVendorId: r.promoted_vendor_id,
        internalNotes: r.internal_notes,
        rawPayload: asObject(r.raw_payload ?? r.raw_payload_json),
        updatedAt: r.updated_at,
      })),
    };
  }

  public async updateCandidate(
    id: string,
    body: {
      normalizedName?: unknown;
      rawAddress?: unknown;
      minPriceVnd?: unknown;
      maxPriceVnd?: unknown;
      candidateStatus?: unknown;
      internalNotes?: unknown;
    }
  ): Promise<
    | { status: 'not_found' }
    | { status: 'invalid_price_range' }
    | {
        status: 'ok';
        id: string;
        nextName: string;
        nextStatus: string;
        nextMin: number | null;
        nextMax: number | null;
        updatedAt: string;
      }
  > {
    const { data: existing, error: fetchErr } = await this.adminClient
      .from('candidate_vendors')
      .select('*')
      .eq('id', id)
      .maybeSingle();
    failIfError(fetchErr, 'updateCandidate.fetch');
    if (!existing) return { status: 'not_found' };

    const allowedStatuses = new Set([
      'candidate',
      'survey_queued',
      'in_verification',
      'duplicate_review',
      'rejected',
      'archived',
    ]);

    const nextName =
      typeof body.normalizedName === 'string' && body.normalizedName.trim().length >= 2
        ? body.normalizedName.trim()
        : String(existing.normalized_name);
    const nextAddress =
      typeof body.rawAddress === 'string' ? body.rawAddress.trim() : String(existing.raw_address);
    const nextMin =
      typeof body.minPriceVnd === 'number' && body.minPriceVnd >= 0
        ? Math.round(body.minPriceVnd)
        : (existing.min_price_vnd as number | null);
    const nextMax =
      typeof body.maxPriceVnd === 'number' && body.maxPriceVnd >= 0
        ? Math.round(body.maxPriceVnd)
        : (existing.max_price_vnd as number | null);

    if (nextMin !== null && nextMax !== null && nextMax < nextMin) {
      return { status: 'invalid_price_range' };
    }

    const nextStatus =
      typeof body.candidateStatus === 'string' && allowedStatuses.has(body.candidateStatus)
        ? body.candidateStatus
        : String(existing.candidate_status);
    const nextNotes =
      typeof body.internalNotes === 'string'
        ? body.internalNotes.slice(0, 1000)
        : String(existing.internal_notes ?? '');
    const now = new Date().toISOString();

    const { error: updErr } = await this.adminClient
      .from('candidate_vendors')
      .update({
        normalized_name: nextName,
        raw_address: nextAddress,
        min_price_vnd: nextMin,
        max_price_vnd: nextMax,
        candidate_status: nextStatus,
        internal_notes: nextNotes,
        updated_at: now,
      })
      .eq('id', id);
    failIfError(updErr, 'updateCandidate.update');

    return {
      status: 'ok',
      id,
      nextName,
      nextStatus,
      nextMin,
      nextMax,
      updatedAt: now,
    };
  }

  public async promoteCandidateToVendor(id: string): Promise<
    | { status: 'not_found' }
    | { status: 'already_promoted'; vendorId: string }
    | { status: 'ok'; vendorId: string; locationId: string }
  > {
    const { data: candidate, error: cErr } = await this.adminClient
      .from('candidate_vendors')
      .select('*')
      .eq('id', id)
      .maybeSingle();
    failIfError(cErr, 'promoteCandidateToVendor.fetch');
    if (!candidate) return { status: 'not_found' };
    if (candidate.promoted_vendor_id) {
      return { status: 'already_promoted', vendorId: String(candidate.promoted_vendor_id) };
    }

    const vendorId = crypto.randomUUID();
    const locationId = crypto.randomUUID();
    const menuId = crypto.randomUUID();
    const now = new Date().toISOString();

    const { error: vErr } = await this.adminClient.from('vendors').insert({
      id: vendorId,
      candidate_vendor_id: id,
      slug: String(candidate.normalized_slug),
      name: String(candidate.normalized_name),
      vendor_type: 'fixed_stall',
      description: String(candidate.main_dishes || ''),
      must_try_dish: candidate.must_try_dish ? String(candidate.must_try_dish) : null,
      taste_profile: String(candidate.taste_label || 'Hài hòa'),
      parking_label: String(candidate.parking_label || 'Không rõ'),
      status: 'pending_verification',
      screening_status: 'pending',
      blocking_flag: false,
      is_demo: false,
      created_at: now,
      updated_at: now,
    });
    failIfError(vErr, 'promoteCandidateToVendor.insertVendor');

    const { error: lErr } = await this.adminClient.from('vendor_locations').insert({
      id: locationId,
      vendor_id: vendorId,
      location_label: 'Điểm bán chính (chờ khảo sát)',
      address_text: String(candidate.raw_address || 'Chưa cập nhật'),
      location_type: String(candidate.location_type || 'mat_tien'),
      landmark_hint: '',
      zone_code: String(candidate.zone_code || 'other_binh_thanh'),
      precision_level: 'unverified_missing',
      lat: null,
      lng: null,
      is_public_approved: false,
      is_active: true,
      created_at: now,
      updated_at: now,
    });
    failIfError(lErr, 'promoteCandidateToVendor.insertLocation');

    const minPrice = Number(candidate.min_price_vnd ?? 0);
    const maxPrice = Math.max(minPrice, Number(candidate.max_price_vnd ?? minPrice));
    const { error: mErr } = await this.adminClient.from('menu_items').insert({
      id: menuId,
      vendor_id: vendorId,
      name: String(candidate.must_try_dish || candidate.main_dishes || candidate.normalized_name).slice(
        0,
        120
      ),
      category_id: String(candidate.primary_category_id || 'com'),
      price_min_vnd: minPrice,
      price_max_vnd: maxPrice,
      price_unit_label: String(candidate.price_unit_label || 'phần'),
      is_must_try: Boolean(candidate.must_try_dish),
      is_available: true,
      created_at: now,
    });
    failIfError(mErr, 'promoteCandidateToVendor.insertMenu');

    const { error: uErr } = await this.adminClient
      .from('candidate_vendors')
      .update({
        candidate_status: 'promoted',
        promoted_vendor_id: vendorId,
        updated_at: now,
      })
      .eq('id', id);
    failIfError(uErr, 'promoteCandidateToVendor.updateCandidate');

    return { status: 'ok', vendorId, locationId };
  }

  public async executeCandidateImport(
    cleaned: DataCleaningBatchResult,
    opts: {
      dryRun: boolean;
      actorId: string | null;
      actorEmail: string;
      actorRole: AdminRole;
    }
  ): Promise<{
    batchId: string;
    batchCode: string;
    dryRun: boolean;
    totalSourceRows: number;
    validRows: number;
    needsReviewRows: number;
    duplicateFlaggedRows: number;
    rejectedRows: number;
    importedRows: number;
    skippedDuplicateRows: number;
    totalCandidatesAfter: number;
    issues: DataCleaningBatchResult['issues'];
  }> {
    const batchId = crypto.randomUUID();
    const uniqueBatchCode = `${cleaned.batchCode}-${crypto.randomBytes(2).toString('hex')}`;
    const now = new Date().toISOString();

    const { data: existingRows, error: exErr } = await this.adminClient
      .from('candidate_vendors')
      .select('source_external_id');
    failIfError(exErr, 'executeCandidateImport.existing');
    const existingSet = new Set(
      ((existingRows ?? []) as Array<{ source_external_id: string }>).map(
        (r) => r.source_external_id
      )
    );

    const { error: batchErr } = await this.adminClient.from('data_import_batches').insert({
      id: batchId,
      batch_code: uniqueBatchCode,
      source_name: cleaned.sourceName,
      source_checksum: cleaned.sourceChecksum,
      dry_run: opts.dryRun,
      total_source_rows: cleaned.totalSourceRows,
      valid_rows: cleaned.validCount,
      needs_review_rows: cleaned.needsReviewCount,
      duplicate_flagged_rows: cleaned.duplicateFlaggedCount,
      rejected_rows: cleaned.rejectedCount,
      imported_rows: 0,
      skipped_rows: 0,
      status: opts.dryRun ? 'dry_run' : 'completed',
      row_errors: cleaned.issues,
      executed_by: null,
      created_at: now,
    });
    failIfError(batchErr, 'executeCandidateImport.insertBatch');

    const toInsert = cleaned.records.filter((r) => !existingSet.has(r.sourceExternalId));
    const skippedDuplicateRows = cleaned.records.length - toInsert.length;
    let importedRows = 0;

    if (!opts.dryRun && toInsert.length > 0) {
      const payload = toInsert.map((rec) => ({
        id: crypto.randomUUID(),
        source_external_id: rec.sourceExternalId,
        source_hash: rec.sourceHash,
        import_batch_id: batchId,
        raw_payload: rec.rawPayload,
        normalized_name: rec.normalizedName,
        normalized_slug: rec.normalizedSlug,
        primary_category_id: rec.primaryCategoryId,
        subcategory_ids: rec.subcategoryIds,
        must_try_dish: rec.mustTryDish,
        main_dishes: rec.mainDishes,
        raw_price_text: rec.rawPriceText,
        min_price_vnd: rec.minPriceVnd,
        max_price_vnd: rec.maxPriceVnd,
        price_unit_label: rec.priceUnitLabel,
        raw_address: rec.rawAddress,
        location_type: rec.locationType,
        renamed_street_aliases: rec.renamedStreetAliases,
        street_abbreviations: rec.streetAbbreviations,
        landmark_references: rec.landmarkReferences,
        parking_label: rec.parkingLabel,
        taste_label: rec.tasteLabel,
        zone_code: rec.zoneCode,
        missing_fields: rec.missingFields,
        possible_duplicate_of: rec.possibleDuplicateOfExternalId,
        candidate_status: rec.possibleDuplicateOfExternalId ? 'duplicate_review' : 'candidate',
        created_at: now,
        updated_at: now,
      }));
      const { error: insErr } = await this.adminClient.from('candidate_vendors').insert(payload);
      failIfError(insErr, 'executeCandidateImport.insertCandidates');
      importedRows = payload.length;

      const { error: updErr } = await this.adminClient
        .from('data_import_batches')
        .update({ imported_rows: importedRows, skipped_rows: skippedDuplicateRows })
        .eq('id', batchId);
      failIfError(updErr, 'executeCandidateImport.updateBatch');
    }

    await this.appendAuditLog({
      actorId: null,
      actorEmail: opts.actorEmail,
      actorRole: opts.actorRole,
      action: opts.dryRun ? 'IMPORT_DRY_RUN' : 'IMPORT_EXECUTE',
      targetType: 'data_import_batch',
      targetId: batchId,
      outcome: 'success',
      reason: opts.dryRun
        ? 'Dry-run validation only'
        : `Imported ${importedRows}, skipped ${skippedDuplicateRows}`,
      changesSummary: {
        batchCode: uniqueBatchCode,
        totalSourceRows: cleaned.totalSourceRows,
        importedRows,
        skippedDuplicateRows,
      },
    });

    const { count, error: cntErr } = await this.adminClient
      .from('candidate_vendors')
      .select('id', { count: 'exact', head: true });
    failIfError(cntErr, 'executeCandidateImport.countAfter');

    return {
      batchId,
      batchCode: uniqueBatchCode,
      dryRun: opts.dryRun,
      totalSourceRows: cleaned.totalSourceRows,
      validRows: cleaned.validCount,
      needsReviewRows: cleaned.needsReviewCount,
      duplicateFlaggedRows: cleaned.duplicateFlaggedCount,
      rejectedRows: cleaned.rejectedCount,
      importedRows,
      skippedDuplicateRows,
      totalCandidatesAfter: Number(count ?? 0),
      issues: cleaned.issues,
    };
  }

  public async listImportBatches(): Promise<Record<string, unknown>[]> {
    const { data, error } = await this.adminClient
      .from('data_import_batches')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(20);
    failIfError(error, 'listImportBatches');
    return (data ?? []) as Record<string, unknown>[];
  }

  // =========================================================================
  // 3–9. ADMIN VENDORS, LOCATIONS, MENUS, SCHEDULES, VERIFICATIONS, CONSENTS, MEDIA
  // =========================================================================

  public async listAdminVendors(): Promise<Record<string, unknown>[]> {
    const { data: rows, error } = await this.adminClient
      .from('vendors')
      .select('*')
      .order('updated_at', { ascending: false });
    failIfError(error, 'listAdminVendors');

    const items: Record<string, unknown>[] = [];
    for (const v of (rows ?? []) as Record<string, unknown>[]) {
      const id = String(v.id);
      const [locRes, menuRes, consentRes, verRes, mediaRes, gate] = await Promise.all([
        this.adminClient.from('vendor_locations').select('*').eq('vendor_id', id),
        this.adminClient.from('menu_items').select('*').eq('vendor_id', id),
        this.adminClient.from('vendor_consents').select('*').eq('vendor_id', id),
        this.adminClient.from('verification_records').select('*').eq('vendor_id', id),
        this.adminClient.from('vendor_media').select('*').eq('vendor_id', id),
        this.evaluateVendorPublicationGate(id),
      ]);
      failIfError(locRes.error, 'listAdminVendors.locations');
      failIfError(menuRes.error, 'listAdminVendors.menus');
      failIfError(consentRes.error, 'listAdminVendors.consents');
      failIfError(verRes.error, 'listAdminVendors.verifications');
      failIfError(mediaRes.error, 'listAdminVendors.media');

      const locationIds = ((locRes.data ?? []) as Array<{ id: string }>).map((l) => l.id);
      let schedules: unknown[] = [];
      if (locationIds.length > 0) {
        const schedRes = await this.adminClient
          .from('vendor_schedules')
          .select('*')
          .in('location_id', locationIds);
        failIfError(schedRes.error, 'listAdminVendors.schedules');
        schedules = schedRes.data ?? [];
      }

      items.push({
        ...v,
        locations: locRes.data ?? [],
        menus: menuRes.data ?? [],
        consents: consentRes.data ?? [],
        verifications: verRes.data ?? [],
        schedules,
        media: mediaRes.data ?? [],
        publicationGate: gate,
      });
    }

    return items;
  }

  public async createVendorLocation(input: {
    vendorId: string;
    locationLabel: string;
    addressText: string;
    locationType: 'mat_tien' | 'trong_hem';
    landmarkHint: string;
    zoneCode: string;
    precisionLevel: string;
    lat: number | null;
    lng: number | null;
    isPublicApproved: boolean;
    verificationSource: string | null;
  }): Promise<{ status: 'vendor_not_found' } | { status: 'ok'; id: string }> {
    const { data: vendor, error: vErr } = await this.adminClient
      .from('vendors')
      .select('id')
      .eq('id', input.vendorId)
      .maybeSingle();
    failIfError(vErr, 'createVendorLocation.vendor');
    if (!vendor) return { status: 'vendor_not_found' };

    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const { error } = await this.adminClient.from('vendor_locations').insert({
      id,
      vendor_id: input.vendorId,
      location_label: input.locationLabel,
      address_text: input.addressText,
      location_type: input.locationType,
      landmark_hint: input.landmarkHint,
      zone_code: input.zoneCode,
      precision_level: input.precisionLevel,
      lat: input.lat,
      lng: input.lng,
      is_public_approved: input.isPublicApproved,
      is_active: true,
      verification_source: input.precisionLevel === 'verified_point' ? input.verificationSource : null,
      verified_at: input.precisionLevel === 'verified_point' ? now : null,
      created_at: now,
      updated_at: now,
    });
    failIfError(error, 'createVendorLocation.insert');
    return { status: 'ok', id };
  }

  public async setVendorLocationActive(
    vendorId: string,
    locationId: string,
    updates: { isActive?: boolean; isPublicApproved?: boolean }
  ): Promise<{ found: boolean; isActive: boolean; isPublicApproved: boolean; updatedAt: string }> {
    const { data: existing, error: fErr } = await this.adminClient
      .from('vendor_locations')
      .select('id, is_active, is_public_approved')
      .eq('id', locationId)
      .eq('vendor_id', vendorId)
      .maybeSingle();
    failIfError(fErr, 'setVendorLocationActive.fetch');

    const now = new Date().toISOString();
    if (!existing) {
      return { found: false, isActive: false, isPublicApproved: false, updatedAt: now };
    }

    const nextActive =
      typeof updates.isActive === 'boolean' ? updates.isActive : Boolean(existing.is_active);
    const nextPublic =
      typeof updates.isPublicApproved === 'boolean'
        ? updates.isPublicApproved
        : Boolean(existing.is_public_approved);

    const { error: uErr } = await this.adminClient
      .from('vendor_locations')
      .update({
        is_active: nextActive,
        is_public_approved: nextPublic,
        updated_at: now,
      })
      .eq('id', locationId)
      .eq('vendor_id', vendorId);
    failIfError(uErr, 'setVendorLocationActive.update');

    return { found: true, isActive: nextActive, isPublicApproved: nextPublic, updatedAt: now };
  }

  public async createMenuItem(input: {
    vendorId: string;
    name: string;
    categoryId: string;
    priceMinVnd: number;
    priceMaxVnd: number;
    priceUnitLabel: string;
    isMustTry: boolean;
  }): Promise<{ status: 'vendor_not_found' } | { status: 'ok'; id: string }> {
    const { data: vendor, error: vErr } = await this.adminClient
      .from('vendors')
      .select('id')
      .eq('id', input.vendorId)
      .maybeSingle();
    failIfError(vErr, 'createMenuItem.vendor');
    if (!vendor) return { status: 'vendor_not_found' };

    const id = crypto.randomUUID();
    const { error } = await this.adminClient.from('menu_items').insert({
      id,
      vendor_id: input.vendorId,
      name: input.name,
      category_id: input.categoryId,
      price_min_vnd: input.priceMinVnd,
      price_max_vnd: input.priceMaxVnd,
      price_unit_label: input.priceUnitLabel,
      is_must_try: input.isMustTry,
      is_available: true,
      created_at: new Date().toISOString(),
    });
    failIfError(error, 'createMenuItem.insert');
    return { status: 'ok', id };
  }

  public async createVendorSchedule(input: {
    vendorId: string;
    locationId: string;
    weekdayIso: number;
    startLocal: string;
    endLocal: string;
    slotLabel: string;
  }): Promise<{ status: 'location_not_found' } | { status: 'ok'; id: string }> {
    const { data: loc, error: lErr } = await this.adminClient
      .from('vendor_locations')
      .select('id')
      .eq('id', input.locationId)
      .eq('vendor_id', input.vendorId)
      .maybeSingle();
    failIfError(lErr, 'createVendorSchedule.location');
    if (!loc) return { status: 'location_not_found' };

    const id = crypto.randomUUID();
    const { error } = await this.adminClient.from('vendor_schedules').insert({
      id,
      location_id: input.locationId,
      weekday_iso: input.weekdayIso,
      start_local: input.startLocal,
      end_local: input.endLocal,
      slot_label: input.slotLabel,
      is_active: true,
      created_at: new Date().toISOString(),
    });
    failIfError(error, 'createVendorSchedule.insert');
    return { status: 'ok', id };
  }

  public async recordVendorMedia(input: {
    vendorId: string;
    visibility: string;
    storagePath: string;
    mimeType: string;
    fileSizeBytes: number;
    rightsVerified: boolean;
    rightsSource: string;
  }): Promise<
    | { status: 'vendor_not_found' }
    | { status: 'path_exists' }
    | { status: 'ok'; id: string }
  > {
    const { data: vendor, error: vErr } = await this.adminClient
      .from('vendors')
      .select('id')
      .eq('id', input.vendorId)
      .maybeSingle();
    failIfError(vErr, 'recordVendorMedia.vendor');
    if (!vendor) return { status: 'vendor_not_found' };

    const id = crypto.randomUUID();
    const { error } = await this.adminClient.from('vendor_media').insert({
      id,
      vendor_id: input.vendorId,
      visibility: input.visibility,
      storage_path: input.storagePath,
      mime_type: input.mimeType,
      file_size_bytes: input.fileSizeBytes,
      rights_verified: input.rightsVerified,
      rights_source: input.rightsSource,
      revoked_at: null,
      created_at: new Date().toISOString(),
    });
    if (error && error.code === '23505') return { status: 'path_exists' };
    failIfError(error, 'recordVendorMedia.insert');
    return { status: 'ok', id };
  }

  public async revokeVendorMedia(
    vendorId: string,
    mediaId: string,
    revokedAtIso: string = new Date().toISOString()
  ): Promise<{ found: boolean; revokedAt: string }> {
    const { data: existing, error: fErr } = await this.adminClient
      .from('vendor_media')
      .select('id')
      .eq('id', mediaId)
      .eq('vendor_id', vendorId)
      .maybeSingle();
    failIfError(fErr, 'revokeVendorMedia.fetch');
    if (!existing) return { found: false, revokedAt: revokedAtIso };

    const { error: uErr } = await this.adminClient
      .from('vendor_media')
      .update({ revoked_at: revokedAtIso, rights_verified: false })
      .eq('id', mediaId)
      .eq('vendor_id', vendorId);
    failIfError(uErr, 'revokeVendorMedia.update');
    return { found: true, revokedAt: revokedAtIso };
  }

  public async recordVendorConsent(input: {
    vendorId: string;
    scopeProfile: boolean;
    scopeLocation: boolean;
    scopeMedia: boolean;
    scopeStory: boolean;
    evidenceRef: string;
    validDays: number;
    recordedByAdminId: string | null;
  }): Promise<{ status: 'vendor_not_found' } | { status: 'ok'; id: string; expiresAt: string }> {
    const { data: vendor, error: vErr } = await this.adminClient
      .from('vendors')
      .select('id')
      .eq('id', input.vendorId)
      .maybeSingle();
    failIfError(vErr, 'recordVendorConsent.vendor');
    if (!vendor) return { status: 'vendor_not_found' };

    const now = new Date();
    const expiresAt = new Date(now.getTime() + input.validDays * 24 * 60 * 60 * 1000).toISOString();
    const id = crypto.randomUUID();
    const { error } = await this.adminClient.from('vendor_consents').insert({
      id,
      vendor_id: input.vendorId,
      scope_profile: input.scopeProfile,
      scope_location: input.scopeLocation,
      scope_media: input.scopeMedia,
      scope_story: input.scopeStory,
      granted_at: now.toISOString(),
      expires_at: expiresAt,
      revoked_at: null,
      evidence_ref: input.evidenceRef,
      recorded_by: input.recordedByAdminId,
      created_at: now.toISOString(),
    });
    failIfError(error, 'recordVendorConsent.insert');
    return { status: 'ok', id, expiresAt };
  }

  public async revokeVendorConsent(
    vendorId: string,
    consentId: string,
    revokedAtIso: string = new Date().toISOString()
  ): Promise<{ found: boolean; revokedAt: string }> {
    const { data: existing, error: fErr } = await this.adminClient
      .from('vendor_consents')
      .select('id')
      .eq('id', consentId)
      .eq('vendor_id', vendorId)
      .maybeSingle();
    failIfError(fErr, 'revokeVendorConsent.fetch');
    if (!existing) return { found: false, revokedAt: revokedAtIso };

    const { error: uErr } = await this.adminClient
      .from('vendor_consents')
      .update({ revoked_at: revokedAtIso })
      .eq('id', consentId)
      .eq('vendor_id', vendorId);
    failIfError(uErr, 'revokeVendorConsent.update');
    return { found: true, revokedAt: revokedAtIso };
  }

  public async recordVerification(input: {
    vendorId: string;
    verifierAdminId: string | null;
    verificationSource: string;
    evidenceNote: string;
    outcome: 'verified' | 'needs_update' | 'rejected';
    screeningStatus: 'pending' | 'clear' | 'flagged' | 'failed';
    notes: string;
    freshnessDays: number;
  }): Promise<
    | { status: 'vendor_not_found' }
    | {
        status: 'ok';
        verificationId: string;
        expiresAt: string;
        publicationGate: PublicationGateResult;
      }
  > {
    const { data: vendor, error: vErr } = await this.adminClient
      .from('vendors')
      .select('id')
      .eq('id', input.vendorId)
      .maybeSingle();
    failIfError(vErr, 'recordVerification.vendor');
    if (!vendor) return { status: 'vendor_not_found' };

    const now = new Date();
    const nextReviewDueAt = new Date(
      now.getTime() + input.freshnessDays * 24 * 60 * 60 * 1000
    ).toISOString();
    const verId = crypto.randomUUID();

    const { error: insErr } = await this.adminClient.from('verification_records').insert({
      id: verId,
      vendor_id: input.vendorId,
      verifier_id: input.verifierAdminId,
      verification_source: input.verificationSource,
      evidence_note: input.evidenceNote,
      verified_at: now.toISOString(),
      next_review_due_at: nextReviewDueAt,
      outcome: input.outcome,
      notes: input.notes,
      created_at: now.toISOString(),
    });
    failIfError(insErr, 'recordVerification.insert');

    const { error: updErr } = await this.adminClient
      .from('vendors')
      .update({
        status: input.outcome === 'verified' ? 'verified' : input.outcome,
        screening_status: input.screeningStatus,
        verified_at: input.outcome === 'verified' ? now.toISOString() : null,
        expires_at: input.outcome === 'verified' ? nextReviewDueAt : null,
        updated_at: now.toISOString(),
      })
      .eq('id', input.vendorId);
    failIfError(updErr, 'recordVerification.updateVendor');

    const gate = await this.evaluateVendorPublicationGate(input.vendorId);
    return {
      status: 'ok',
      verificationId: verId,
      expiresAt: nextReviewDueAt,
      publicationGate: gate,
    };
  }

  public async publishVendor(vendorId: string): Promise<
    | { status: 'gate_failed'; gate: PublicationGateResult }
    | { status: 'ok'; publishedAt: string }
  > {
    const gate = await this.evaluateVendorPublicationGate(vendorId);
    if (!gate.eligible) return { status: 'gate_failed', gate };

    const now = new Date().toISOString();
    const { error } = await this.adminClient
      .from('vendors')
      .update({ status: 'published', published_at: now, updated_at: now })
      .eq('id', vendorId);
    failIfError(error, 'publishVendor.update');

    return { status: 'ok', publishedAt: now };
  }

  public async unpublishVendor(
    vendorId: string
  ): Promise<{ status: 'vendor_not_found' } | { status: 'ok' }> {
    const { data: existing, error: fErr } = await this.adminClient
      .from('vendors')
      .select('id')
      .eq('id', vendorId)
      .maybeSingle();
    failIfError(fErr, 'unpublishVendor.fetch');
    if (!existing) return { status: 'vendor_not_found' };

    const { error: uErr } = await this.adminClient
      .from('vendors')
      .update({ status: 'suspended', updated_at: new Date().toISOString() })
      .eq('id', vendorId);
    failIfError(uErr, 'unpublishVendor.update');
    return { status: 'ok' };
  }

  // =========================================================================
  // 10. COMMUNITY REPORTS (MODERATED QUEUE — NEVER AUTO-MUTATES VENDORS)
  // =========================================================================

  public async submitCommunityReport(input: {
    vendorSlug: string;
    vendorName: string;
    category: string;
    severity: 'normal' | 'high' | 'critical_p0';
    summary: string;
    suggestedLocationNote: string | null;
  }): Promise<{ id: string; createdAt: string }> {
    const { data: vendorRow, error: vErr } = await this.adminClient
      .from('vendors')
      .select('id')
      .eq('slug', input.vendorSlug)
      .maybeSingle();
    failIfError(vErr, 'submitCommunityReport.lookupVendor');

    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const { error } = await this.adminClient.from('community_reports').insert({
      id,
      vendor_id: vendorRow?.id ?? null,
      vendor_slug_snapshot: input.vendorSlug,
      vendor_name_snapshot: input.vendorName,
      category: input.category,
      severity: input.severity,
      summary: input.summary,
      suggested_location_note: input.suggestedLocationNote,
      status: 'pending_review',
      created_at: now,
    });
    failIfError(error, 'submitCommunityReport.insert');
    return { id, createdAt: now };
  }

  public async listCommunityReports(): Promise<Record<string, unknown>[]> {
    const { data, error } = await this.adminClient
      .from('community_reports')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(200);
    failIfError(error, 'listCommunityReports');
    return (data ?? []) as Record<string, unknown>[];
  }

  public async moderateCommunityReport(input: {
    id: string;
    status: string;
    moderationReason: string;
  }): Promise<
    | { status: 'not_found' }
    | { status: 'ok'; fromStatus: string; moderatedAt: string }
  > {
    const { data: existing, error: fErr } = await this.adminClient
      .from('community_reports')
      .select('id, status')
      .eq('id', input.id)
      .maybeSingle();
    failIfError(fErr, 'moderateCommunityReport.fetch');
    if (!existing) return { status: 'not_found' };

    const now = new Date().toISOString();
    const { error: uErr } = await this.adminClient
      .from('community_reports')
      .update({
        status: input.status,
        moderation_reason: input.moderationReason,
        moderated_at: now,
      })
      .eq('id', input.id);
    failIfError(uErr, 'moderateCommunityReport.update');

    return { status: 'ok', fromStatus: String(existing.status), moderatedAt: now };
  }

  // =========================================================================
  // 11. EXPOSURE EVENTS (MIGRATION 0006 STRICT FK SEPARATION)
  // =========================================================================

  private async resolveCandidateUuid(vendorOrExternalId: string): Promise<string | null> {
    const raw = vendorOrExternalId.trim();
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(raw);
    const query = this.adminClient.from('candidate_vendors').select('id');
    const { data, error } = isUuid
      ? await query.eq('id', raw).maybeSingle()
      : await query.eq('source_external_id', raw).maybeSingle();
    failIfError(error, 'resolveCandidateUuid');
    return data ? String(data.id) : null;
  }

  public async recordExposureEventIdempotent(input: {
    sessionId: string;
    mode: 'food' | 'surprise';
    eventType:
      | 'eligible_opportunity'
      | 'selected'
      | 'presented'
      | 'impression'
      | 'profile_view'
      | 'direction_click';
    vendorId: string;
    dataMode: 'demo' | 'internal_preview' | 'production';
  }): Promise<{ inserted: boolean; idempotencyKey: string }> {
    const targetRaw = input.vendorId.trim();
    const idempotencyKey = `${input.dataMode}::${input.sessionId.trim()}::${input.mode}::${input.eventType}::${targetRaw}`;

    const { data: existing, error: exErr } = await this.adminClient
      .from('exposure_events')
      .select('id')
      .eq('idempotency_key', idempotencyKey)
      .maybeSingle();
    failIfError(exErr, 'recordExposureEventIdempotent.check');
    if (existing) {
      return { inserted: false, idempotencyKey };
    }

    // Migration 0006 XOR FK rule:
    // - internal_preview -> candidate_vendor_id (vendor_id = NULL)
    // - production -> vendor_id (candidate_vendor_id = NULL)
    let vendorIdCol: string | null = null;
    let candidateVendorIdCol: string | null = null;

    if (input.dataMode === 'internal_preview') {
      candidateVendorIdCol = await this.resolveCandidateUuid(targetRaw);
      if (!candidateVendorIdCol) {
        return { inserted: false, idempotencyKey };
      }
    } else if (input.dataMode === 'production') {
      vendorIdCol = targetRaw;
    } else {
      // Demo mode: prefer candidate_vendor_id if resolvable, otherwise vendor_id
      const candUuid = await this.resolveCandidateUuid(targetRaw);
      if (candUuid) {
        candidateVendorIdCol = candUuid;
      } else {
        vendorIdCol = targetRaw;
      }
    }

    const { error: insErr } = await this.adminClient.from('exposure_events').insert({
      id: crypto.randomUUID(),
      session_id: input.sessionId.trim(),
      mode: input.mode,
      event_type: input.eventType,
      vendor_id: vendorIdCol,
      candidate_vendor_id: candidateVendorIdCol,
      data_mode: input.dataMode,
      idempotency_key: idempotencyKey,
      occurred_at: new Date().toISOString(),
    });
    if (insErr && insErr.code === '23505') {
      return { inserted: false, idempotencyKey };
    }
    failIfError(insErr, 'recordExposureEventIdempotent.insert');
    return { inserted: true, idempotencyKey };
  }

  public async getExposureSummary(params: {
    mode: 'food' | 'surprise';
    dataMode: 'demo' | 'internal_preview' | 'production';
    windowDays?: number;
  }): Promise<Array<{ vendorId: string; eligibleSessions: number; displayedSessions: number }>> {
    const windowDays = params.windowDays ?? 28;
    const cutoffIso = new Date(Date.now() - windowDays * 24 * 60 * 60 * 1000).toISOString();

    const { data, error } = await this.adminClient
      .from('exposure_events')
      .select('vendor_id, candidate_vendor_id, event_type')
      .eq('mode', params.mode)
      .eq('data_mode', params.dataMode)
      .gte('occurred_at', cutoffIso);
    failIfError(error, 'getExposureSummary');

    const map = new Map<string, { n: number; i: number }>();
    for (const row of (data ?? []) as Array<{
      vendor_id: string | null;
      candidate_vendor_id: string | null;
      event_type: string;
    }>) {
      const key =
        params.dataMode === 'internal_preview'
          ? String(row.candidate_vendor_id ?? '')
          : String(row.vendor_id ?? row.candidate_vendor_id ?? '');
      if (!key) continue;
      const cur = map.get(key) ?? { n: 0, i: 0 };
      if (row.event_type === 'eligible_opportunity') cur.n += 1;
      if (row.event_type === 'impression') cur.i += 1;
      map.set(key, cur);
    }

    return Array.from(map.entries()).map(([vendorId, counts]) => ({
      vendorId,
      eligibleSessions: counts.n,
      displayedSessions: Math.min(counts.i, counts.n),
    }));
  }

  // =========================================================================
  // 12. AUDIT LOGS, OVERVIEW COUNTS & SANITIZED BACKUP SNAPSHOT
  // =========================================================================

  public async appendAuditLog(entry: {
    actorId: string | null;
    actorEmail: string;
    actorRole: string;
    action: string;
    targetType: string;
    targetId: string;
    outcome: 'success' | 'denied' | 'failed';
    reason?: string | null;
    changesSummary?: Record<string, unknown>;
  }): Promise<string> {
    const id = crypto.randomUUID();
    const { error } = await this.adminClient.from('audit_logs').insert({
      id,
      actor_id: entry.actorId,
      actor_email: entry.actorEmail,
      actor_role: entry.actorRole,
      action: entry.action,
      target_type: entry.targetType,
      target_id: entry.targetId,
      outcome: entry.outcome,
      reason: entry.reason ?? null,
      changes_summary: entry.changesSummary ?? {},
      created_at: new Date().toISOString(),
    });
    failIfError(error, 'appendAuditLog');
    return id;
  }

  public async listAuditLogs(): Promise<Record<string, unknown>[]> {
    const { data, error } = await this.adminClient
      .from('audit_logs')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(200);
    failIfError(error, 'listAuditLogs');
    return (data ?? []) as Record<string, unknown>[];
  }

  public async getOverviewCounts(): Promise<Record<string, number>> {
    const countTable = async (
      table: string,
      filter?: (q: ReturnType<SupabaseClient['from']>) => ReturnType<SupabaseClient['from']>
    ) => {
      let q = this.adminClient.from(table).select('id', { count: 'exact', head: true });
      if (filter) q = filter(q as never) as never;
      const { count, error } = await q;
      failIfError(error, `getOverviewCounts.${table}`);
      return Number(count ?? 0);
    };

    const [
      candidatesTotal,
      candidatesDuplicateReview,
      candidatesSurveyQueued,
      vendorsTotal,
      vendorsVerified,
      vendorsPublished,
      verifiedLocations,
      pendingReports,
      criticalReports,
      activeConsents,
      auditLogsTotal,
      importBatchesTotal,
      exposureEventsTotal,
    ] = await Promise.all([
      countTable('candidate_vendors'),
      countTable('candidate_vendors', (q) => (q as never as { eq: Function }).eq('candidate_status', 'duplicate_review')),
      countTable('candidate_vendors', (q) => (q as never as { eq: Function }).eq('candidate_status', 'survey_queued')),
      countTable('vendors'),
      countTable('vendors', (q) => (q as never as { eq: Function }).eq('status', 'verified')),
      countTable('vendors', (q) => (q as never as { eq: Function }).eq('status', 'published')),
      countTable('vendor_locations', (q) =>
        (q as never as { eq: Function })
          .eq('precision_level', 'verified_point')
          .eq('is_active', true)
          .eq('is_public_approved', true)
      ),
      countTable('community_reports', (q) =>
        (q as never as { in: Function }).in('status', ['submitted', 'pending_review', 'under_review'])
      ),
      countTable('community_reports', (q) =>
        (q as never as { eq: Function }).eq('severity', 'critical_p0').neq('status', 'resolved')
      ),
      countTable('vendor_consents', (q) => (q as never as { is: Function }).is('revoked_at', null)),
      countTable('audit_logs'),
      countTable('data_import_batches'),
      countTable('exposure_events'),
    ]);

    return {
      candidatesTotal,
      candidatesDuplicateReview,
      candidatesSurveyQueued,
      vendorsTotal,
      vendorsVerified,
      vendorsPublished,
      verifiedLocations,
      pendingReports,
      criticalReports,
      activeConsents,
      auditLogsTotal,
      importBatchesTotal,
      exposureEventsTotal,
    };
  }

  public async exportSanitizedBackupSnapshot(): Promise<Record<string, unknown>> {
    const tables = [
      'data_import_batches',
      'candidate_vendors',
      'vendors',
      'vendor_locations',
      'menu_items',
      'vendor_schedules',
      'verification_records',
      'vendor_consents',
      'vendor_media',
      'community_reports',
      'exposure_events',
      'audit_logs',
    ] as const;

    const { data: adminProfiles, error: apErr } = await this.adminClient
      .from('admin_profiles')
      .select('id, email, display_name, is_active, created_at');
    failIfError(apErr, 'exportSanitizedBackupSnapshot.admin_profiles');

    const snapshot: Record<string, unknown> = {
      exportedAt: new Date().toISOString(),
      schemaVersion: PHASE5_SCHEMA_VERSION,
      backendDriver: 'supabase_postgres',
      adminProfiles: adminProfiles ?? [],
    };

    for (const table of tables) {
      const { data, error } = await this.adminClient.from(table).select('*');
      failIfError(error, `exportSanitizedBackupSnapshot.${table}`);
      snapshot[table] = data ?? [];
    }

    return snapshot;
  }
}
