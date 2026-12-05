import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import {
  cleanCandidateRecords,
  loadRawBinhThanhSourceFromDisk,
  type DataCleaningBatchResult,
} from './data-import-pipeline';
import { hashPasswordScrypt, verifyPasswordScrypt, type AdminRole } from './auth-rbac';
import type {
  BinhThanhPlace,
  Level1CategoryId,
  Level2SubcategoryId,
} from '../src/lib/binh-thanh-catalog';
import {
  validateEnrichedCoordinate,
  type AdminLocationEnrichmentRow,
  type LocationCoverageSummary,
  type LocationMatchLevel,
  type LocationNavigationTargetType,
  type LocationReviewStatus,
} from '../src/lib/location-enrichment-types';
import {
  buildExternalSearchQuery,
  loadLocalOsmOdblCatalog,
  mapDbEnrichmentRowToPublicView,
  normalizeBinhThanhAddress,
  runDeterministicLocationEnrichment,
  type CandidateEnrichmentInput,
} from './location-enrichment-pipeline';

/**
 * Phase 5A–5E — Local Relational SQLite Store (1:1 PostgreSQL/Supabase Schema Mirror)
 *
 * Used for local development, integration/security testing, and staging whenever
 * remote Supabase credentials are not yet configured.
 * Enforces:
 * - PRAGMA foreign_keys = ON
 * - Strict CHECK constraints (price >= 0, valid WGS84 bounds, anti-(0,0) guard)
 * - UNIQUE constraints (exposure idempotency, slugs, external IDs)
 * - Append-only audit_logs triggers (blocks UPDATE and DELETE at DB level)
 * - Backend Publication Gate evaluation
 * - Atomic transactions & full JSON backup export
 */

export interface PublicationGateResult {
  eligible: boolean;
  failedChecks: string[];
  details: Record<string, boolean>;
}

export interface AdminUserRecord {
  id: string;
  email: string;
  display_name: string;
  role: AdminRole;
  is_active: number;
  created_at: string;
}

export class LocalPhase5Database {
  public readonly db: DatabaseSync;
  public readonly dbPath: string;

  constructor(dbPath?: string) {
    this.dbPath =
      dbPath ??
      path.resolve(process.cwd(), 'data', '.local_backend', 'goc_an_ngon_phase5.sqlite');

    if (this.dbPath !== ':memory:') {
      fs.mkdirSync(path.dirname(this.dbPath), { recursive: true });
    }

    this.db = new DatabaseSync(this.dbPath);
    this.initSchema();
  }

  private initSchema(): void {
    this.db.exec(`
      PRAGMA foreign_keys = ON;
      PRAGMA journal_mode = WAL;

      CREATE TABLE IF NOT EXISTS admin_profiles (
        id TEXT PRIMARY KEY,
        email TEXT NOT NULL UNIQUE,
        display_name TEXT NOT NULL,
        password_hash TEXT NOT NULL,
        role TEXT NOT NULL CHECK (role IN ('owner','admin','editor','verifier','moderator','viewer')),
        is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS data_import_batches (
        id TEXT PRIMARY KEY,
        batch_code TEXT NOT NULL UNIQUE,
        source_name TEXT NOT NULL,
        source_checksum TEXT NOT NULL,
        dry_run INTEGER NOT NULL DEFAULT 0 CHECK (dry_run IN (0, 1)),
        total_source_rows INTEGER NOT NULL CHECK (total_source_rows >= 0),
        valid_rows INTEGER NOT NULL CHECK (valid_rows >= 0),
        needs_review_rows INTEGER NOT NULL CHECK (needs_review_rows >= 0),
        duplicate_flagged_rows INTEGER NOT NULL CHECK (duplicate_flagged_rows >= 0),
        rejected_rows INTEGER NOT NULL CHECK (rejected_rows >= 0),
        imported_rows INTEGER NOT NULL CHECK (imported_rows >= 0),
        skipped_rows INTEGER NOT NULL DEFAULT 0 CHECK (skipped_rows >= 0),
        status TEXT NOT NULL CHECK (status IN ('dry_run','completed','rolled_back','failed')),
        row_errors_json TEXT NOT NULL DEFAULT '[]',
        executed_by TEXT REFERENCES admin_profiles(id) ON DELETE SET NULL,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS candidate_vendors (
        id TEXT PRIMARY KEY,
        source_external_id TEXT NOT NULL UNIQUE,
        source_hash TEXT NOT NULL,
        import_batch_id TEXT REFERENCES data_import_batches(id) ON DELETE SET NULL,
        raw_payload_json TEXT NOT NULL,
        normalized_name TEXT NOT NULL,
        normalized_slug TEXT NOT NULL UNIQUE,
        primary_category_id TEXT NOT NULL,
        subcategory_ids_json TEXT NOT NULL DEFAULT '[]',
        must_try_dish TEXT,
        main_dishes TEXT NOT NULL DEFAULT '',
        raw_price_text TEXT NOT NULL DEFAULT '',
        min_price_vnd INTEGER CHECK (min_price_vnd IS NULL OR min_price_vnd >= 0),
        max_price_vnd INTEGER CHECK (max_price_vnd IS NULL OR max_price_vnd >= 0),
        price_unit_label TEXT NOT NULL DEFAULT 'phần',
        raw_address TEXT NOT NULL DEFAULT '',
        location_type TEXT NOT NULL DEFAULT 'mat_tien' CHECK (location_type IN ('mat_tien','trong_hem')),
        renamed_street_aliases_json TEXT NOT NULL DEFAULT '[]',
        street_abbreviations_json TEXT NOT NULL DEFAULT '[]',
        landmark_references_json TEXT NOT NULL DEFAULT '[]',
        parking_label TEXT NOT NULL DEFAULT 'Không rõ',
        taste_label TEXT NOT NULL DEFAULT 'Hài hòa',
        zone_code TEXT NOT NULL DEFAULT 'other_binh_thanh',
        missing_fields_json TEXT NOT NULL DEFAULT '[]',
        possible_duplicate_of TEXT,
        candidate_status TEXT NOT NULL DEFAULT 'candidate' CHECK (
          candidate_status IN ('candidate','survey_queued','in_verification','promoted','duplicate_review','rejected','archived')
        ),
        promoted_vendor_id TEXT REFERENCES vendors(id) ON DELETE SET NULL,
        internal_notes TEXT DEFAULT '',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        CHECK (min_price_vnd IS NULL OR max_price_vnd IS NULL OR max_price_vnd >= min_price_vnd)
      );

      CREATE TABLE IF NOT EXISTS vendors (
        id TEXT PRIMARY KEY,
        candidate_vendor_id TEXT UNIQUE REFERENCES candidate_vendors(id) ON DELETE RESTRICT,
        slug TEXT NOT NULL UNIQUE,
        name TEXT NOT NULL,
        vendor_type TEXT NOT NULL DEFAULT 'fixed_stall' CHECK (
          vendor_type IN ('fixed_stall','street_cart','multi_location_vendor','home_kitchen','cafe_drink')
        ),
        primary_category_id TEXT NOT NULL DEFAULT 'com',
        description TEXT NOT NULL DEFAULT '',
        must_try_dish TEXT,
        taste_profile TEXT NOT NULL DEFAULT 'Hài hòa',
        parking_label TEXT NOT NULL DEFAULT 'Không có',
        takeaway INTEGER NOT NULL DEFAULT 1,
        dine_in INTEGER NOT NULL DEFAULT 1,
        service_minutes INTEGER CHECK (service_minutes IS NULL OR service_minutes >= 0),
        status TEXT NOT NULL DEFAULT 'draft' CHECK (
          status IN ('draft','pending_verification','under_review','verified','published','needs_update','suspended','rejected','archived')
        ),
        screening_status TEXT NOT NULL DEFAULT 'pending' CHECK (screening_status IN ('pending','clear','flagged','failed')),
        blocking_flag INTEGER NOT NULL DEFAULT 0 CHECK (blocking_flag IN (0, 1)),
        is_demo INTEGER NOT NULL DEFAULT 0 CHECK (is_demo IN (0, 1)),
        verified_at TEXT,
        expires_at TEXT,
        published_at TEXT,
        published_by TEXT REFERENCES admin_profiles(id) ON DELETE SET NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS vendor_locations (
        id TEXT PRIMARY KEY,
        vendor_id TEXT NOT NULL REFERENCES vendors(id) ON DELETE RESTRICT,
        location_label TEXT NOT NULL,
        address_text TEXT NOT NULL,
        location_type TEXT NOT NULL DEFAULT 'mat_tien' CHECK (location_type IN ('mat_tien','trong_hem')),
        landmark_hint TEXT NOT NULL DEFAULT '',
        zone_code TEXT NOT NULL DEFAULT 'ftu_d5',
        precision_level TEXT NOT NULL DEFAULT 'unverified_missing' CHECK (
          precision_level IN ('verified_point','estimated_address','alley_address','verified_area','expected_area','unverified_missing','synthetic_demo')
        ),
        lat REAL CHECK (lat IS NULL OR (lat >= -90 AND lat <= 90)),
        lng REAL CHECK (lng IS NULL OR (lng >= -180 AND lng <= 180)),
        is_public_approved INTEGER NOT NULL DEFAULT 0 CHECK (is_public_approved IN (0, 1)),
        is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
        verification_source TEXT,
        verified_by TEXT REFERENCES admin_profiles(id) ON DELETE SET NULL,
        verified_at TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        CHECK ((lat IS NULL AND lng IS NULL) OR (lat IS NOT NULL AND lng IS NOT NULL)),
        CHECK (lat IS NULL OR NOT (abs(lat) < 0.05 AND abs(lng) < 0.05)),
        CHECK (
          precision_level <> 'verified_point'
          OR (lat IS NOT NULL AND lng IS NOT NULL AND verification_source IS NOT NULL AND verified_at IS NOT NULL)
        )
      );

      CREATE TABLE IF NOT EXISTS menu_items (
        id TEXT PRIMARY KEY,
        vendor_id TEXT NOT NULL REFERENCES vendors(id) ON DELETE RESTRICT,
        name TEXT NOT NULL,
        category_id TEXT NOT NULL DEFAULT 'com',
        price_min_vnd INTEGER NOT NULL CHECK (price_min_vnd >= 0),
        price_max_vnd INTEGER NOT NULL CHECK (price_max_vnd >= price_min_vnd),
        price_unit_label TEXT NOT NULL DEFAULT 'phần',
        is_must_try INTEGER NOT NULL DEFAULT 0 CHECK (is_must_try IN (0, 1)),
        vegetarian INTEGER,
        ingredients_complete INTEGER NOT NULL DEFAULT 0,
        cross_contact_known INTEGER NOT NULL DEFAULT 0,
        is_available INTEGER NOT NULL DEFAULT 1 CHECK (is_available IN (0, 1)),
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS vendor_schedules (
        id TEXT PRIMARY KEY,
        location_id TEXT NOT NULL REFERENCES vendor_locations(id) ON DELETE RESTRICT,
        weekday_iso INTEGER NOT NULL CHECK (weekday_iso BETWEEN 1 AND 7),
        start_local TEXT NOT NULL,
        end_local TEXT NOT NULL,
        slot_label TEXT NOT NULL DEFAULT 'all' CHECK (slot_label IN ('all','morning','lunch','afternoon','evening')),
        is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
        override_status TEXT CHECK (override_status IS NULL OR override_status IN ('closed','sold_out','relocated_pending')),
        created_at TEXT NOT NULL,
        CHECK (start_local <> end_local)
      );

      CREATE TABLE IF NOT EXISTS verification_records (
        id TEXT PRIMARY KEY,
        vendor_id TEXT NOT NULL REFERENCES vendors(id) ON DELETE RESTRICT,
        location_id TEXT REFERENCES vendor_locations(id) ON DELETE RESTRICT,
        verifier_id TEXT NOT NULL REFERENCES admin_profiles(id) ON DELETE RESTRICT,
        verification_source TEXT NOT NULL,
        evidence_note TEXT NOT NULL DEFAULT '',
        verified_at TEXT NOT NULL,
        next_review_due_at TEXT NOT NULL,
        outcome TEXT NOT NULL CHECK (outcome IN ('verified','needs_update','rejected')),
        notes TEXT DEFAULT '',
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS vendor_consents (
        id TEXT PRIMARY KEY,
        vendor_id TEXT NOT NULL REFERENCES vendors(id) ON DELETE RESTRICT,
        scope_profile INTEGER NOT NULL DEFAULT 0 CHECK (scope_profile IN (0, 1)),
        scope_location INTEGER NOT NULL DEFAULT 0 CHECK (scope_location IN (0, 1)),
        scope_media INTEGER NOT NULL DEFAULT 0 CHECK (scope_media IN (0, 1)),
        scope_story INTEGER NOT NULL DEFAULT 0 CHECK (scope_story IN (0, 1)),
        granted_at TEXT NOT NULL,
        expires_at TEXT NOT NULL,
        revoked_at TEXT,
        evidence_ref TEXT NOT NULL,
        recorded_by TEXT NOT NULL REFERENCES admin_profiles(id) ON DELETE RESTRICT,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS vendor_media (
        id TEXT PRIMARY KEY,
        vendor_id TEXT NOT NULL REFERENCES vendors(id) ON DELETE RESTRICT,
        visibility TEXT NOT NULL CHECK (
          visibility IN ('public_approved','internal_survey','verification_evidence','consent_document','demo_placeholder')
        ),
        storage_path TEXT NOT NULL UNIQUE,
        mime_type TEXT NOT NULL,
        file_size_bytes INTEGER NOT NULL CHECK (file_size_bytes > 0 AND file_size_bytes <= 10485760),
        rights_verified INTEGER NOT NULL DEFAULT 0 CHECK (rights_verified IN (0, 1)),
        rights_source TEXT NOT NULL,
        revoked_at TEXT,
        uploaded_by TEXT REFERENCES admin_profiles(id) ON DELETE SET NULL,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS community_reports (
        id TEXT PRIMARY KEY,
        vendor_id TEXT REFERENCES vendors(id) ON DELETE RESTRICT,
        vendor_slug_snapshot TEXT NOT NULL,
        vendor_name_snapshot TEXT NOT NULL,
        category TEXT NOT NULL CHECK (
          category IN ('wrong_info','closed_today','relocated','not_found','hygiene','suspected_illness')
        ),
        severity TEXT NOT NULL DEFAULT 'normal' CHECK (severity IN ('normal','high','critical_p0')),
        summary TEXT NOT NULL CHECK (length(trim(summary)) >= 5),
        suggested_location_note TEXT,
        status TEXT NOT NULL DEFAULT 'pending_review' CHECK (
          status IN ('submitted','pending_review','under_review','verified','rejected','resolved')
        ),
        moderator_id TEXT REFERENCES admin_profiles(id) ON DELETE SET NULL,
        moderation_reason TEXT,
        moderated_at TEXT,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS exposure_events (
        id TEXT PRIMARY KEY,
        session_id TEXT NOT NULL,
        mode TEXT NOT NULL CHECK (mode IN ('food','surprise')),
        event_type TEXT NOT NULL CHECK (
          event_type IN ('eligible_opportunity','selected','presented','impression','profile_view','direction_click')
        ),
        vendor_id TEXT NOT NULL,
        data_mode TEXT NOT NULL DEFAULT 'demo' CHECK (data_mode IN ('demo','internal_preview','production')),
        idempotency_key TEXT NOT NULL UNIQUE,
        occurred_at TEXT NOT NULL,
        UNIQUE (data_mode, session_id, mode, event_type, vendor_id)
      );

      CREATE TABLE IF NOT EXISTS audit_logs (
        id TEXT PRIMARY KEY,
        actor_id TEXT REFERENCES admin_profiles(id) ON DELETE RESTRICT,
        actor_email TEXT NOT NULL,
        actor_role TEXT NOT NULL,
        action TEXT NOT NULL,
        target_type TEXT NOT NULL,
        target_id TEXT NOT NULL,
        outcome TEXT NOT NULL CHECK (outcome IN ('success','denied','failed')),
        reason TEXT,
        changes_summary_json TEXT NOT NULL DEFAULT '{}',
        created_at TEXT NOT NULL
      );

      CREATE TRIGGER IF NOT EXISTS trg_audit_logs_no_update
        BEFORE UPDATE ON audit_logs
      BEGIN
        SELECT RAISE(ABORT, 'audit_logs is append-only; UPDATE is forbidden');
      END;

      CREATE TRIGGER IF NOT EXISTS trg_audit_logs_no_delete
        BEFORE DELETE ON audit_logs
      BEGIN
        SELECT RAISE(ABORT, 'audit_logs is append-only; DELETE is forbidden');
      END;

      CREATE TABLE IF NOT EXISTS candidate_location_enrichments (
        id TEXT PRIMARY KEY,
        candidate_vendor_id TEXT NOT NULL UNIQUE REFERENCES candidate_vendors(id) ON DELETE CASCADE,
        vendor_id TEXT NOT NULL UNIQUE,
        original_address TEXT NOT NULL DEFAULT '',
        normalized_address TEXT NOT NULL DEFAULT '',
        latitude REAL CHECK (latitude IS NULL OR (latitude >= -90 AND latitude <= 90)),
        longitude REAL CHECK (longitude IS NULL OR (longitude >= -180 AND longitude <= 180)),
        location_match_level TEXT NOT NULL DEFAULT 'level_d_unresolved_or_review_required' CHECK (
          location_match_level IN (
            'level_a_online_matched_venue',
            'level_b_address_matched',
            'level_c_landmark_or_area_matched',
            'level_d_unresolved_or_review_required'
          )
        ),
        geocoding_provider TEXT NOT NULL DEFAULT 'osm_odbl_local_extract',
        location_source_type TEXT NOT NULL DEFAULT 'unresolved_address',
        location_source_url TEXT,
        source_license TEXT NOT NULL DEFAULT 'none',
        matched_at TEXT NOT NULL,
        last_checked_at TEXT NOT NULL,
        review_status TEXT NOT NULL DEFAULT 'unresolved' CHECK (
          review_status IN ('auto_matched', 'confirmed', 'needs_review', 'revoked', 'unresolved')
        ),
        review_notes TEXT NOT NULL DEFAULT '',
        field_verified INTEGER NOT NULL DEFAULT 0 CHECK (field_verified = 0),
        map_display_allowed INTEGER NOT NULL DEFAULT 0 CHECK (map_display_allowed IN (0, 1)),
        navigation_target_type TEXT NOT NULL DEFAULT 'search_only' CHECK (
          navigation_target_type IN (
            'coordinate_dir',
            'address_dir',
            'landmark_dir',
            'place_id_dir',
            'search_only',
            'unavailable'
          )
        ),
        navigation_target TEXT,
        landmark_label TEXT,
        google_place_id TEXT,
        external_search_query TEXT NOT NULL DEFAULT '',
        coordinate_rejected_reason TEXT,
        updated_by TEXT REFERENCES admin_profiles(id) ON DELETE SET NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        CHECK ((latitude IS NULL AND longitude IS NULL) OR (latitude IS NOT NULL AND longitude IS NOT NULL)),
        CHECK (latitude IS NULL OR NOT (abs(latitude) < 0.05 AND abs(longitude) < 0.05)),
        CHECK (
          map_display_allowed = 0
          OR (
            latitude IS NOT NULL
            AND longitude IS NOT NULL
            AND location_match_level <> 'level_d_unresolved_or_review_required'
            AND review_status <> 'revoked'
            AND source_license IN ('ODbL-1.0', 'internal_owner_verified_reference')
          )
        )
      );
    `);

    // Seamlessly upgrade older local SQLite exposure_events table to include 'internal_preview'
    const expTableSql = this.db
      .prepare(`SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'exposure_events'`)
      .get() as { sql?: string } | undefined;
    if (expTableSql?.sql && !expTableSql.sql.includes('internal_preview')) {
      this.db.exec(`
        BEGIN IMMEDIATE;
        ALTER TABLE exposure_events RENAME TO exposure_events_legacy_v1;
        CREATE TABLE exposure_events (
          id TEXT PRIMARY KEY,
          session_id TEXT NOT NULL,
          mode TEXT NOT NULL CHECK (mode IN ('food','surprise')),
          event_type TEXT NOT NULL CHECK (
            event_type IN ('eligible_opportunity','selected','presented','impression','profile_view','direction_click')
          ),
          vendor_id TEXT NOT NULL,
          data_mode TEXT NOT NULL DEFAULT 'demo' CHECK (data_mode IN ('demo','internal_preview','production')),
          idempotency_key TEXT NOT NULL UNIQUE,
          occurred_at TEXT NOT NULL,
          UNIQUE (data_mode, session_id, mode, event_type, vendor_id)
        );
        INSERT INTO exposure_events (id, session_id, mode, event_type, vendor_id, data_mode, idempotency_key, occurred_at)
        SELECT id, session_id, mode, event_type, vendor_id, data_mode, idempotency_key, occurred_at
        FROM exposure_events_legacy_v1;
        DROP TABLE exposure_events_legacy_v1;
        COMMIT;
      `);
    }

    // Phase 6A — Additive Analytics, Voluntary Feedback, UX Research & Fair Discovery Experiment Tables
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS analytics_sessions (
        session_id TEXT PRIMARY KEY,
        journey_id TEXT NOT NULL,
        catalog_mode TEXT NOT NULL CHECK (catalog_mode IN ('public_demo', 'internal_preview', 'real_pilot')),
        event_origin TEXT NOT NULL CHECK (
          event_origin IN ('automated_test', 'synthetic_simulation', 'staff_test', 'human_demo_test', 'human_usage', 'unknown')
        ),
        discovery_method TEXT NOT NULL CHECK (discovery_method IN ('food_session', 'surprise_me', 'explore_map', 'direct')),
        environment TEXT NOT NULL DEFAULT 'demo_local',
        status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'ok', 'empty', 'failed', 'expired')),
        eligible_vendor_ids_json TEXT NOT NULL DEFAULT '[]',
        generated_vendor_ids_json TEXT NOT NULL DEFAULT '[]',
        eligible_count INTEGER NOT NULL DEFAULT 0 CHECK (eligible_count >= 0),
        generated_count INTEGER NOT NULL DEFAULT 0 CHECK (generated_count >= 0),
        filters_json TEXT NOT NULL DEFAULT '{}',
        processing_ms REAL CHECK (processing_ms IS NULL OR processing_ms >= 0),
        search_to_result_ms REAL CHECK (search_to_result_ms IS NULL OR search_to_result_ms >= 0),
        research_cohort TEXT,
        started_at TEXT NOT NULL,
        expires_at TEXT NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_analytics_sessions_mode_origin_created
        ON analytics_sessions (catalog_mode, event_origin, created_at DESC);

      CREATE INDEX IF NOT EXISTS idx_analytics_sessions_method_created
        ON analytics_sessions (discovery_method, created_at DESC);

      CREATE TABLE IF NOT EXISTS analytics_events (
        event_id TEXT PRIMARY KEY,
        schema_version TEXT NOT NULL DEFAULT '6.0.0',
        event_type TEXT NOT NULL,
        occurred_at TEXT NOT NULL,
        received_at TEXT NOT NULL,
        journey_id TEXT,
        session_id TEXT REFERENCES analytics_sessions(session_id) ON DELETE RESTRICT,
        recommendation_id TEXT,
        catalog_mode TEXT NOT NULL CHECK (catalog_mode IN ('public_demo', 'internal_preview', 'real_pilot')),
        event_origin TEXT NOT NULL CHECK (
          event_origin IN ('automated_test', 'synthetic_simulation', 'staff_test', 'human_demo_test', 'human_usage', 'unknown')
        ),
        discovery_method TEXT NOT NULL CHECK (
          discovery_method IN ('food_session', 'surprise_me', 'explore_map', 'direct', 'operations')
        ),
        environment TEXT NOT NULL DEFAULT 'demo_local',
        vendor_id TEXT,
        candidate_vendor_id TEXT,
        location_id TEXT,
        idempotency_key TEXT NOT NULL UNIQUE,
        metadata_json TEXT NOT NULL DEFAULT '{}',
        CHECK (NOT (vendor_id IS NOT NULL AND candidate_vendor_id IS NOT NULL))
      );

      CREATE INDEX IF NOT EXISTS idx_analytics_events_mode_origin_type_time
        ON analytics_events (catalog_mode, event_origin, event_type, received_at DESC);

      CREATE INDEX IF NOT EXISTS idx_analytics_events_session_type
        ON analytics_events (session_id, event_type);

      CREATE INDEX IF NOT EXISTS idx_analytics_events_vendor_time
        ON analytics_events (vendor_id, candidate_vendor_id, received_at DESC);

      CREATE TABLE IF NOT EXISTS analytics_voluntary_feedback (
        feedback_id TEXT PRIMARY KEY,
        session_id TEXT REFERENCES analytics_sessions(session_id) ON DELETE SET NULL,
        catalog_mode TEXT NOT NULL CHECK (catalog_mode IN ('public_demo', 'internal_preview', 'real_pilot')),
        event_origin TEXT NOT NULL CHECK (
          event_origin IN ('automated_test', 'synthetic_simulation', 'staff_test', 'human_demo_test', 'human_usage', 'unknown')
        ),
        vendor_id TEXT,
        candidate_vendor_id TEXT,
        found_suitable TEXT CHECK (found_suitable IS NULL OR found_suitable IN ('yes', 'no', 'skip')),
        decision_seconds INTEGER CHECK (decision_seconds IS NULL OR (decision_seconds >= 0 AND decision_seconds <= 7200)),
        first_discovery TEXT NOT NULL DEFAULT 'skip' CHECK (first_discovery IN ('yes', 'no', 'unknown', 'skip')),
        info_helpful TEXT NOT NULL DEFAULT 'skip' CHECK (info_helpful IN ('accurate', 'minor_diff', 'inaccurate', 'skip')),
        opened_maps TEXT CHECK (opened_maps IS NULL OR opened_maps IN ('yes', 'no', 'skip')),
        self_reported_visit TEXT NOT NULL DEFAULT 'skip' CHECK (self_reported_visit IN ('yes', 'no', 'skip')),
        self_reported_purchase TEXT NOT NULL DEFAULT 'skip' CHECK (self_reported_purchase IN ('yes', 'no', 'skip')),
        satisfaction_score INTEGER CHECK (satisfaction_score IS NULL OR (satisfaction_score BETWEEN 1 AND 5)),
        comment_sanitized TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL,
        CHECK (NOT (vendor_id IS NOT NULL AND candidate_vendor_id IS NOT NULL))
      );

      CREATE INDEX IF NOT EXISTS idx_analytics_feedback_mode_origin_created
        ON analytics_voluntary_feedback (catalog_mode, event_origin, created_at DESC);

      CREATE TABLE IF NOT EXISTS ux_research_records (
        record_id TEXT PRIMARY KEY,
        participant_code TEXT NOT NULL,
        cohort TEXT NOT NULL DEFAULT 'demo_ux_cohort_1',
        task_id TEXT NOT NULL,
        method TEXT NOT NULL CHECK (method IN ('current_behavior', 'goc_an_ngon')),
        task_order TEXT NOT NULL CHECK (task_order IN ('AB', 'BA')),
        duration_seconds REAL CHECK (duration_seconds IS NULL OR duration_seconds >= 0),
        completion_status TEXT NOT NULL CHECK (completion_status IN ('completed', 'failed', 'timeout')),
        constraint_satisfied INTEGER NOT NULL DEFAULT 0 CHECK (constraint_satisfied IN (0, 1)),
        ease_of_use INTEGER CHECK (ease_of_use IS NULL OR (ease_of_use BETWEEN 1 AND 5)),
        confidence_score INTEGER CHECK (confidence_score IS NULL OR (confidence_score BETWEEN 1 AND 5)),
        satisfaction_score INTEGER CHECK (satisfaction_score IS NULL OR (satisfaction_score BETWEEN 1 AND 5)),
        first_discovery TEXT NOT NULL DEFAULT 'unknown' CHECK (first_discovery IN ('yes', 'no', 'unknown')),
        notes TEXT NOT NULL DEFAULT '',
        actor_id TEXT REFERENCES admin_profiles(id) ON DELETE SET NULL,
        created_at TEXT NOT NULL,
        UNIQUE (participant_code, task_id, method)
      );

      CREATE INDEX IF NOT EXISTS idx_ux_research_cohort_method
        ON ux_research_records (cohort, method, created_at DESC);

      CREATE TABLE IF NOT EXISTS fair_discovery_experiments (
        experiment_id TEXT PRIMARY KEY,
        dataset_id TEXT NOT NULL,
        dataset_hash TEXT NOT NULL,
        algorithm_version TEXT NOT NULL,
        business_rule_version TEXT NOT NULL,
        random_seed INTEGER NOT NULL,
        mode TEXT NOT NULL CHECK (mode IN ('food_session', 'surprise_me')),
        session_count INTEGER NOT NULL CHECK (session_count > 0),
        parameters_json TEXT NOT NULL,
        assumptions_json TEXT NOT NULL,
        result_summary_json TEXT NOT NULL,
        runtime_ms REAL NOT NULL CHECK (runtime_ms >= 0),
        environment TEXT NOT NULL DEFAULT 'demo_local',
        actor_id TEXT REFERENCES admin_profiles(id) ON DELETE SET NULL,
        created_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_fair_experiments_mode_created
        ON fair_discovery_experiments (mode, created_at DESC);
    `);
  }

  public ensureCandidatesSeededFromDisk(rootDir: string = process.cwd()): {
    alreadySeeded: boolean;
    importedRows: number;
    totalCandidates: number;
  } {
    const countRow = this.db
      .prepare('SELECT COUNT(*) AS cnt FROM candidate_vendors')
      .get() as { cnt: number };

    if (countRow.cnt > 0) {
      return {
        alreadySeeded: true,
        importedRows: 0,
        totalCandidates: countRow.cnt,
      };
    }

    const raw = loadRawBinhThanhSourceFromDisk(rootDir);
    const cleaned = cleanCandidateRecords(raw, 'data/demo/binh_thanh_places.json');
    const result = this.executeCandidateImport(cleaned, {
      dryRun: false,
      actorId: null,
      actorEmail: 'system-seed@internal',
      actorRole: 'owner',
    });

    return {
      alreadySeeded: false,
      importedRows: result.importedRows,
      totalCandidates: result.totalCandidatesAfter,
    };
  }

  public executeCandidateImport(
    cleaned: DataCleaningBatchResult,
    opts: {
      dryRun: boolean;
      actorId: string | null;
      actorEmail: string;
      actorRole: AdminRole;
    }
  ): {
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
  } {
    const now = new Date().toISOString();
    const batchId = crypto.randomUUID();
    const uniqueBatchCode = `${cleaned.batchCode}-${crypto.randomBytes(2).toString('hex')}`;

    let importedRows = 0;
    let skippedDuplicateRows = 0;

    this.db.exec('BEGIN IMMEDIATE');
    try {
      this.db
        .prepare(
          `INSERT INTO data_import_batches (
            id, batch_code, source_name, source_checksum, dry_run,
            total_source_rows, valid_rows, needs_review_rows, duplicate_flagged_rows,
            rejected_rows, imported_rows, skipped_rows, status, row_errors_json, executed_by, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          batchId,
          uniqueBatchCode,
          cleaned.sourceName,
          cleaned.sourceChecksum,
          opts.dryRun ? 1 : 0,
          cleaned.totalSourceRows,
          cleaned.validCount,
          cleaned.needsReviewCount,
          cleaned.duplicateFlaggedCount,
          cleaned.rejectedCount,
          0,
          0,
          opts.dryRun ? 'dry_run' : 'completed',
          JSON.stringify(cleaned.issues),
          opts.actorId,
          now
        );

      const existsStmt = this.db.prepare(
        'SELECT id FROM candidate_vendors WHERE source_external_id = ?'
      );

      if (!opts.dryRun) {
        const insertStmt = this.db.prepare(`
          INSERT INTO candidate_vendors (
            id, source_external_id, source_hash, import_batch_id, raw_payload_json,
            normalized_name, normalized_slug, primary_category_id, subcategory_ids_json,
            must_try_dish, main_dishes, raw_price_text, min_price_vnd, max_price_vnd,
            price_unit_label, raw_address, location_type, renamed_street_aliases_json,
            street_abbreviations_json, landmark_references_json, parking_label, taste_label,
            zone_code, missing_fields_json, possible_duplicate_of, candidate_status,
            created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);

        for (const rec of cleaned.records) {
          const existing = existsStmt.get(rec.sourceExternalId) as { id: string } | undefined;
          if (existing) {
            skippedDuplicateRows += 1;
            continue;
          }
          insertStmt.run(
            crypto.randomUUID(),
            rec.sourceExternalId,
            rec.sourceHash,
            batchId,
            JSON.stringify(rec.rawPayload),
            rec.normalizedName,
            rec.normalizedSlug,
            rec.primaryCategoryId,
            JSON.stringify(rec.subcategoryIds),
            rec.mustTryDish,
            rec.mainDishes,
            rec.rawPriceText,
            rec.minPriceVnd,
            rec.maxPriceVnd,
            rec.priceUnitLabel,
            rec.rawAddress,
            rec.locationType,
            JSON.stringify(rec.renamedStreetAliases),
            JSON.stringify(rec.streetAbbreviations),
            JSON.stringify(rec.landmarkReferences),
            rec.parkingLabel,
            rec.tasteLabel,
            rec.zoneCode,
            JSON.stringify(rec.missingFields),
            rec.possibleDuplicateOfExternalId,
            rec.possibleDuplicateOfExternalId ? 'duplicate_review' : 'candidate',
            now,
            now
          );
          importedRows += 1;
        }

        this.db
          .prepare(
            'UPDATE data_import_batches SET imported_rows = ?, skipped_rows = ? WHERE id = ?'
          )
          .run(importedRows, skippedDuplicateRows, batchId);
      } else {
        for (const rec of cleaned.records) {
          const existing = existsStmt.get(rec.sourceExternalId) as { id: string } | undefined;
          if (existing) skippedDuplicateRows += 1;
        }
      }

      this.appendAuditLog({
        actorId: opts.actorId,
        actorEmail: opts.actorEmail,
        actorRole: opts.actorRole,
        action: opts.dryRun ? 'IMPORT_DRY_RUN' : 'IMPORT_EXECUTE',
        targetType: 'data_import_batch',
        targetId: batchId,
        outcome: 'success',
        reason: opts.dryRun ? 'Dry-run validation only' : `Imported ${importedRows}, skipped ${skippedDuplicateRows}`,
        changesSummary: {
          batchCode: uniqueBatchCode,
          totalSourceRows: cleaned.totalSourceRows,
          importedRows,
          skippedDuplicateRows,
        },
      });

      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }

    const totalRow = this.db
      .prepare('SELECT COUNT(*) AS cnt FROM candidate_vendors')
      .get() as { cnt: number };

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
      totalCandidatesAfter: totalRow.cnt,
      issues: cleaned.issues,
    };
  }

  public appendAuditLog(entry: {
    actorId: string | null;
    actorEmail: string;
    actorRole: string;
    action: string;
    targetType: string;
    targetId: string;
    outcome: 'success' | 'denied' | 'failed';
    reason?: string | null;
    changesSummary?: Record<string, unknown>;
  }): string {
    const id = crypto.randomUUID();
    this.db
      .prepare(
        `INSERT INTO audit_logs (
          id, actor_id, actor_email, actor_role, action, target_type, target_id,
          outcome, reason, changes_summary_json, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        id,
        entry.actorId,
        entry.actorEmail,
        entry.actorRole,
        entry.action,
        entry.targetType,
        entry.targetId,
        entry.outcome,
        entry.reason ?? null,
        JSON.stringify(entry.changesSummary ?? {}),
        new Date().toISOString()
      );
    return id;
  }

  public getAdminCount(): number {
    const row = this.db.prepare('SELECT COUNT(*) AS cnt FROM admin_profiles').get() as {
      cnt: number;
    };
    return row.cnt;
  }

  public createAdminUser(params: {
    email: string;
    displayName: string;
    password: string;
    role: AdminRole;
  }): AdminUserRecord {
    const now = new Date().toISOString();
    const id = crypto.randomUUID();
    const emailNorm = params.email.trim().toLowerCase();
    const hash = hashPasswordScrypt(params.password);
    this.db
      .prepare(
        `INSERT INTO admin_profiles (id, email, display_name, password_hash, role, is_active, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, 1, ?, ?)`
      )
      .run(id, emailNorm, params.displayName.trim(), hash, params.role, now, now);

    return {
      id,
      email: emailNorm,
      display_name: params.displayName.trim(),
      role: params.role,
      is_active: 1,
      created_at: now,
    };
  }

  /**
   * Atomically creates the very first Owner account inside a `BEGIN IMMEDIATE`
   * SQLite write transaction so concurrent bootstrap requests can NEVER create
   * two initial Owner accounts (DEF-G5D-05).
   */
  public bootstrapFirstOwnerAtomically(params: {
    email: string;
    displayName: string;
    password: string;
  }): { created: true; user: AdminUserRecord } | { created: false; reason: 'ALREADY_BOOTSTRAPPED' } {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const countRow = this.db
        .prepare('SELECT COUNT(*) AS cnt FROM admin_profiles')
        .get() as { cnt: number };
      if (countRow.cnt > 0) {
        this.db.exec('ROLLBACK');
        return { created: false, reason: 'ALREADY_BOOTSTRAPPED' };
      }

      const user = this.createAdminUser({
        email: params.email,
        displayName: params.displayName,
        password: params.password,
        role: 'owner',
      });
      this.appendAuditLog({
        actorId: user.id,
        actorEmail: user.email,
        actorRole: 'owner',
        action: 'BOOTSTRAP_OWNER',
        targetType: 'admin_profile',
        targetId: user.id,
        outcome: 'success',
        reason: 'Atomic initial Owner bootstrap completed',
      });
      this.db.exec('COMMIT');
      return { created: true, user };
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
  }

  public authenticateAdmin(email: string, password: string): AdminUserRecord | null {
    const emailNorm = email.trim().toLowerCase();
    const row = this.db
      .prepare(
        'SELECT id, email, display_name, password_hash, role, is_active, created_at FROM admin_profiles WHERE email = ?'
      )
      .get(emailNorm) as (AdminUserRecord & { password_hash: string }) | undefined;

    if (!row || row.is_active !== 1) return null;
    if (!verifyPasswordScrypt(password, row.password_hash)) return null;
    return {
      id: row.id,
      email: row.email,
      display_name: row.display_name,
      role: row.role,
      is_active: row.is_active,
      created_at: row.created_at,
    };
  }

  /**
   * Backend Publication Gate Evaluator (Section 29 — strictly enforced server-side).
   */
  public evaluateVendorPublicationGate(
    vendorId: string,
    nowIso: string = new Date().toISOString()
  ): PublicationGateResult {
    const vendor = this.db.prepare('SELECT * FROM vendors WHERE id = ?').get(vendorId) as
      | Record<string, unknown>
      | undefined;

    if (!vendor) {
      return {
        eligible: false,
        failedChecks: ['VENDOR_NOT_FOUND'],
        details: { vendorExists: false },
      };
    }

    const notBlocked = vendor.blocking_flag === 0;
    const screeningClear = vendor.screening_status === 'clear';
    const statusAllowed = !['suspended', 'rejected', 'archived'].includes(String(vendor.status));
    const verificationNotExpired =
      typeof vendor.verified_at === 'string' &&
      typeof vendor.expires_at === 'string' &&
      nowIso >= vendor.verified_at &&
      nowIso < vendor.expires_at;

    const verRec = this.db
      .prepare(
        `SELECT COUNT(*) AS cnt FROM verification_records
         WHERE vendor_id = ? AND outcome = 'verified' AND next_review_due_at > ?`
      )
      .get(vendorId, nowIso) as { cnt: number };
    const hasVerificationRecord = verRec.cnt > 0;

    const consentRec = this.db
      .prepare(
        `SELECT COUNT(*) AS cnt FROM vendor_consents
         WHERE vendor_id = ? AND scope_profile = 1 AND scope_location = 1
           AND revoked_at IS NULL AND expires_at > ?`
      )
      .get(vendorId, nowIso) as { cnt: number };
    const hasActiveConsent = consentRec.cnt > 0;

    const locRec = this.db
      .prepare(
        `SELECT COUNT(*) AS cnt FROM vendor_locations
         WHERE vendor_id = ? AND is_active = 1 AND is_public_approved = 1`
      )
      .get(vendorId) as { cnt: number };
    const hasApprovedLocation = locRec.cnt > 0;

    const menuRec = this.db
      .prepare(
        `SELECT COUNT(*) AS cnt FROM menu_items WHERE vendor_id = ? AND is_available = 1`
      )
      .get(vendorId) as { cnt: number };
    const hasMenu = menuRec.cnt > 0;

    let noUnresolvedDuplicate = true;
    if (typeof vendor.candidate_vendor_id === 'string' && vendor.candidate_vendor_id.trim()) {
      const dupRow = this.db
        .prepare(
          `SELECT COUNT(*) AS cnt FROM candidate_vendors WHERE id = ? AND candidate_status = 'duplicate_review'`
        )
        .get(vendor.candidate_vendor_id) as { cnt: number };
      noUnresolvedDuplicate = dupRow.cnt === 0;
    }

    const badMediaRec = this.db
      .prepare(
        `SELECT COUNT(*) AS cnt FROM vendor_media
         WHERE vendor_id = ? AND visibility = 'public_approved' AND (rights_verified = 0 OR revoked_at IS NOT NULL)`
      )
      .get(vendorId) as { cnt: number };
    const noUnverifiedPublicMedia = badMediaRec.cnt === 0;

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

  /**
   * Post-Publication Continuous Validation (Gate 5.1 V3.6 P1).
   * Evaluated on EVERY public read so consent revocation/expiry, location deactivation,
   * public media revocation, verification expiry, or vendor suspension takes effect immediately.
   */
  public isVendorCurrentlyPubliclyEligible(
    vendorId: string,
    nowIso: string = new Date().toISOString()
  ): PublicationGateResult {
    const vendor = this.db
      .prepare('SELECT id, status, is_demo FROM vendors WHERE id = ?')
      .get(vendorId) as { id: string; status: string; is_demo: number } | undefined;

    if (!vendor) {
      return {
        eligible: false,
        failedChecks: ['VENDOR_NOT_FOUND'],
        details: { vendorExists: false },
      };
    }

    const gate = this.evaluateVendorPublicationGate(vendorId, nowIso);
    const isPublished = vendor.status === 'published';
    const isNonDemo = vendor.is_demo === 0;
    const failedChecks = [...gate.failedChecks];

    if (!isPublished) {
      failedChecks.unshift('STATUS_NOT_PUBLISHED');
    }
    if (!isNonDemo) {
      failedChecks.push('DEMO_RECORD_NOT_PUBLIC_PRODUCTION');
    }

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

  public setVendorLocationActive(
    vendorId: string,
    locationId: string,
    updates: { isActive?: boolean; isPublicApproved?: boolean }
  ): { found: boolean; isActive: boolean; isPublicApproved: boolean; updatedAt: string } {
    const existing = this.db
      .prepare('SELECT id, is_active, is_public_approved FROM vendor_locations WHERE id = ? AND vendor_id = ?')
      .get(locationId, vendorId) as
      | { id: string; is_active: number; is_public_approved: number }
      | undefined;

    const now = new Date().toISOString();
    if (!existing) {
      return { found: false, isActive: false, isPublicApproved: false, updatedAt: now };
    }

    const nextActive = typeof updates.isActive === 'boolean' ? (updates.isActive ? 1 : 0) : existing.is_active;
    const nextPublic =
      typeof updates.isPublicApproved === 'boolean'
        ? updates.isPublicApproved
          ? 1
          : 0
        : existing.is_public_approved;

    this.db
      .prepare(
        'UPDATE vendor_locations SET is_active = ?, is_public_approved = ?, updated_at = ? WHERE id = ? AND vendor_id = ?'
      )
      .run(nextActive, nextPublic, now, locationId, vendorId);

    return {
      found: true,
      isActive: nextActive === 1,
      isPublicApproved: nextPublic === 1,
      updatedAt: now,
    };
  }

  public revokeVendorConsent(
    vendorId: string,
    consentId: string,
    revokedAtIso: string = new Date().toISOString()
  ): { found: boolean; revokedAt: string } {
    const existing = this.db
      .prepare('SELECT id FROM vendor_consents WHERE id = ? AND vendor_id = ?')
      .get(consentId, vendorId) as { id: string } | undefined;

    if (!existing) {
      return { found: false, revokedAt: revokedAtIso };
    }

    this.db
      .prepare('UPDATE vendor_consents SET revoked_at = ? WHERE id = ? AND vendor_id = ?')
      .run(revokedAtIso, consentId, vendorId);

    return { found: true, revokedAt: revokedAtIso };
  }

  public revokeVendorMedia(
    vendorId: string,
    mediaId: string,
    revokedAtIso: string = new Date().toISOString()
  ): { found: boolean; revokedAt: string } {
    const existing = this.db
      .prepare('SELECT id FROM vendor_media WHERE id = ? AND vendor_id = ?')
      .get(mediaId, vendorId) as { id: string } | undefined;

    if (!existing) {
      return { found: false, revokedAt: revokedAtIso };
    }

    this.db
      .prepare('UPDATE vendor_media SET revoked_at = ?, rights_verified = 0 WHERE id = ? AND vendor_id = ?')
      .run(revokedAtIso, mediaId, vendorId);

    return { found: true, revokedAt: revokedAtIso };
  }

  public recordExposureEventIdempotent(input: {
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
  }): { inserted: boolean; idempotencyKey: string } {
    const idempotencyKey = `${input.dataMode}::${input.sessionId.trim()}::${input.mode}::${input.eventType}::${input.vendorId.trim()}`;
    const existing = this.db
      .prepare('SELECT id FROM exposure_events WHERE idempotency_key = ?')
      .get(idempotencyKey);
    if (existing) {
      return { inserted: false, idempotencyKey };
    }
    this.db
      .prepare(
        `INSERT INTO exposure_events (id, session_id, mode, event_type, vendor_id, data_mode, idempotency_key, occurred_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        crypto.randomUUID(),
        input.sessionId.trim(),
        input.mode,
        input.eventType,
        input.vendorId.trim(),
        input.dataMode,
        idempotencyKey,
        new Date().toISOString()
      );
    return { inserted: true, idempotencyKey };
  }

  public listCandidateVendorsAsPreviewPlaces(): BinhThanhPlace[] {
    const rows = this.db
      .prepare(
        `SELECT cv.*,
                cle.vendor_id AS cle_vendor_id,
                cle.original_address AS cle_original_address,
                cle.normalized_address AS cle_normalized_address,
                cle.latitude AS cle_latitude,
                cle.longitude AS cle_longitude,
                cle.location_match_level AS cle_location_match_level,
                cle.geocoding_provider AS cle_geocoding_provider,
                cle.location_source_type AS cle_location_source_type,
                cle.location_source_url AS cle_location_source_url,
                cle.source_license AS cle_source_license,
                cle.matched_at AS cle_matched_at,
                cle.last_checked_at AS cle_last_checked_at,
                cle.review_status AS cle_review_status,
                cle.review_notes AS cle_review_notes,
                cle.map_display_allowed AS cle_map_display_allowed,
                cle.navigation_target_type AS cle_navigation_target_type,
                cle.navigation_target AS cle_navigation_target,
                cle.landmark_label AS cle_landmark_label,
                cle.google_place_id AS cle_google_place_id,
                cle.external_search_query AS cle_external_search_query,
                cle.coordinate_rejected_reason AS cle_coordinate_rejected_reason
         FROM candidate_vendors cv
         LEFT JOIN candidate_location_enrichments cle ON cle.candidate_vendor_id = cv.id
         WHERE cv.candidate_status NOT IN ('rejected', 'archived')
         ORDER BY cv.source_external_id ASC`
      )
      .all() as Record<string, unknown>[];
    return rows.map((row) => mapCandidateRowToPreviewPlace(row));
  }

  public getCandidateVendorAsPreviewPlaceBySlug(slug: string): BinhThanhPlace | null {
    const row = this.db
      .prepare(
        `SELECT cv.*,
                cle.vendor_id AS cle_vendor_id,
                cle.original_address AS cle_original_address,
                cle.normalized_address AS cle_normalized_address,
                cle.latitude AS cle_latitude,
                cle.longitude AS cle_longitude,
                cle.location_match_level AS cle_location_match_level,
                cle.geocoding_provider AS cle_geocoding_provider,
                cle.location_source_type AS cle_location_source_type,
                cle.location_source_url AS cle_location_source_url,
                cle.source_license AS cle_source_license,
                cle.matched_at AS cle_matched_at,
                cle.last_checked_at AS cle_last_checked_at,
                cle.review_status AS cle_review_status,
                cle.review_notes AS cle_review_notes,
                cle.map_display_allowed AS cle_map_display_allowed,
                cle.navigation_target_type AS cle_navigation_target_type,
                cle.navigation_target AS cle_navigation_target,
                cle.landmark_label AS cle_landmark_label,
                cle.google_place_id AS cle_google_place_id,
                cle.external_search_query AS cle_external_search_query,
                cle.coordinate_rejected_reason AS cle_coordinate_rejected_reason
         FROM candidate_vendors cv
         LEFT JOIN candidate_location_enrichments cle ON cle.candidate_vendor_id = cv.id
         WHERE cv.normalized_slug = ? AND cv.candidate_status NOT IN ('rejected', 'archived')`
      )
      .get(slug.trim()) as Record<string, unknown> | undefined;
    return row ? mapCandidateRowToPreviewPlace(row) : null;
  }

  public ensureLocationEnrichmentsPopulated(rootDir: string = process.cwd()): {
    alreadyPopulated: boolean;
    enrichedRows: number;
    totalEnrichments: number;
    summary: LocationCoverageSummary;
  } {
    const candCount = (
      this.db.prepare('SELECT COUNT(*) AS cnt FROM candidate_vendors').get() as { cnt: number }
    ).cnt;
    const enrCount = (
      this.db.prepare('SELECT COUNT(*) AS cnt FROM candidate_location_enrichments').get() as {
        cnt: number;
      }
    ).cnt;

    const mappedPinCount = (
      this.db
        .prepare('SELECT COUNT(*) AS cnt FROM candidate_location_enrichments WHERE map_display_allowed = 1')
        .get() as { cnt: number }
    ).cnt;

    if (candCount > 0 && enrCount >= candCount) {
      // Self-heal if SQLite was previously initialized in a degraded state without OSM reference files
      // (DEF-G5D-01: dot-dir wipe on container restart) while our persistent OSM reference extract exists.
      if (mappedPinCount === 0) {
        const osmCatalog = loadLocalOsmOdblCatalog(rootDir);
        if (osmCatalog.sourceFilesLoaded.length > 0) {
          const healed = this.runLocationEnrichmentBatch({
            rootDir,
            dryRun: false,
            preserveManualEdits: true,
            actorId: null,
            actorEmail: 'system-enrichment-heal@internal',
            actorRole: 'owner',
          });
          return {
            alreadyPopulated: false,
            enrichedRows: healed.upsertedRows,
            totalEnrichments: healed.summary.lookedUpCount,
            summary: healed.summary,
          };
        }
      }
      return {
        alreadyPopulated: true,
        enrichedRows: 0,
        totalEnrichments: enrCount,
        summary: this.getLocationCoverageSummary(),
      };
    }

    const batch = this.runLocationEnrichmentBatch({
      rootDir,
      dryRun: false,
      preserveManualEdits: true,
      actorId: null,
      actorEmail: 'system-enrichment@internal',
      actorRole: 'owner',
    });

    return {
      alreadyPopulated: false,
      enrichedRows: batch.upsertedRows,
      totalEnrichments: batch.summary.lookedUpCount,
      summary: batch.summary,
    };
  }

  public runLocationEnrichmentBatch(opts: {
    rootDir?: string;
    dryRun: boolean;
    preserveManualEdits?: boolean;
    actorId: string | null;
    actorEmail: string;
    actorRole: AdminRole;
  }): {
    dryRun: boolean;
    totalCandidates: number;
    upsertedRows: number;
    preservedManualRows: number;
    sourceFilesLoaded: string[];
    summary: LocationCoverageSummary;
  } {
    const rootDir = opts.rootDir ?? process.cwd();
    const preserveManual = opts.preserveManualEdits !== false;
    const nowIso = new Date().toISOString();

    const candidateRows = this.db
      .prepare(
        `SELECT id, source_external_id, normalized_slug, normalized_name, raw_address,
                location_type, candidate_status, possible_duplicate_of
         FROM candidate_vendors
         ORDER BY source_external_id ASC`
      )
      .all() as Array<{
      id: string;
      source_external_id: string;
      normalized_slug: string;
      normalized_name: string;
      raw_address: string;
      location_type: 'mat_tien' | 'trong_hem';
      candidate_status: string;
      possible_duplicate_of: string | null;
    }>;

    const inputs: CandidateEnrichmentInput[] = candidateRows.map((r) => ({
      candidateId: r.id,
      sourceExternalId: r.source_external_id,
      slug: r.normalized_slug,
      name: r.normalized_name,
      rawAddress: r.raw_address,
      locationType: r.location_type === 'trong_hem' ? 'trong_hem' : 'mat_tien',
      candidateStatus: r.candidate_status,
      possibleDuplicateOf: r.possible_duplicate_of,
    }));

    const osmCatalog = loadLocalOsmOdblCatalog(rootDir);
    const computed = runDeterministicLocationEnrichment(inputs, osmCatalog, nowIso);

    let upsertedRows = 0;
    let preservedManualRows = 0;

    if (!opts.dryRun) {
      const existingStmt = this.db.prepare(
        'SELECT id, review_status FROM candidate_location_enrichments WHERE candidate_vendor_id = ?'
      );
      const insertStmt = this.db.prepare(`
        INSERT INTO candidate_location_enrichments (
          id, candidate_vendor_id, vendor_id, original_address, normalized_address,
          latitude, longitude, location_match_level, geocoding_provider,
          location_source_type, location_source_url, source_license,
          matched_at, last_checked_at, review_status, review_notes,
          field_verified, map_display_allowed, navigation_target_type, navigation_target,
          landmark_label, google_place_id, external_search_query, coordinate_rejected_reason,
          updated_by, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      const updateStmt = this.db.prepare(`
        UPDATE candidate_location_enrichments
        SET original_address = ?, normalized_address = ?, latitude = ?, longitude = ?,
            location_match_level = ?, geocoding_provider = ?, location_source_type = ?,
            location_source_url = ?, source_license = ?, matched_at = ?, last_checked_at = ?,
            review_status = ?, review_notes = ?, field_verified = 0, map_display_allowed = ?,
            navigation_target_type = ?, navigation_target = ?, landmark_label = ?,
            google_place_id = ?, external_search_query = ?, coordinate_rejected_reason = ?,
            updated_by = ?, updated_at = ?
        WHERE candidate_vendor_id = ?
      `);

      this.db.exec('BEGIN IMMEDIATE');
      try {
        for (const item of computed) {
          const existing = existingStmt.get(item.candidateId) as
            | { id: string; review_status: string }
            | undefined;

          if (
            existing &&
            preserveManual &&
            (existing.review_status === 'confirmed' || existing.review_status === 'revoked')
          ) {
            preservedManualRows += 1;
            continue;
          }

          if (existing) {
            updateStmt.run(
              item.originalAddress,
              item.normalizedAddress,
              item.latitude,
              item.longitude,
              item.locationMatchLevel,
              item.geocodingProvider,
              item.locationSourceType,
              item.locationSourceUrl,
              item.sourceLicense,
              item.matchedAt,
              item.lastCheckedAt,
              item.reviewStatus,
              item.reviewNotes,
              item.mapDisplayAllowed ? 1 : 0,
              item.navigationTargetType,
              item.navigationTarget,
              item.landmarkLabel,
              item.googlePlaceId,
              item.externalSearchQuery,
              item.coordinateRejectedReason,
              opts.actorId,
              nowIso,
              item.candidateId
            );
          } else {
            insertStmt.run(
              crypto.randomUUID(),
              item.candidateId,
              item.vendorId,
              item.originalAddress,
              item.normalizedAddress,
              item.latitude,
              item.longitude,
              item.locationMatchLevel,
              item.geocodingProvider,
              item.locationSourceType,
              item.locationSourceUrl,
              item.sourceLicense,
              item.matchedAt,
              item.lastCheckedAt,
              item.reviewStatus,
              item.reviewNotes,
              item.mapDisplayAllowed ? 1 : 0,
              item.navigationTargetType,
              item.navigationTarget,
              item.landmarkLabel,
              item.googlePlaceId,
              item.externalSearchQuery,
              item.coordinateRejectedReason,
              opts.actorId,
              nowIso,
              nowIso
            );
          }
          upsertedRows += 1;
        }

        this.appendAuditLog({
          actorId: opts.actorId,
          actorEmail: opts.actorEmail,
          actorRole: opts.actorRole,
          action: 'LOCATION_ENRICHMENT_BATCH_RUN',
          targetType: 'candidate_location_enrichments',
          targetId: 'batch-127',
          outcome: 'success',
          reason: `Enriched ${upsertedRows} records (${preservedManualRows} manual edits preserved) using OSM ODbL 1.0`,
          changesSummary: {
            totalCandidates: inputs.length,
            upsertedRows,
            preservedManualRows,
            sourceFilesLoaded: osmCatalog.sourceFilesLoaded,
          },
        });
        this.db.exec('COMMIT');
      } catch (err) {
        this.db.exec('ROLLBACK');
        throw err;
      }
    }

    return {
      dryRun: opts.dryRun,
      totalCandidates: inputs.length,
      upsertedRows,
      preservedManualRows,
      sourceFilesLoaded: osmCatalog.sourceFilesLoaded,
      summary: this.getLocationCoverageSummary(),
    };
  }

  public getLocationCoverageSummary(): LocationCoverageSummary {
    const totalCandidates = (
      this.db.prepare('SELECT COUNT(*) AS cnt FROM candidate_vendors').get() as { cnt: number }
    ).cnt;
    const duplicateReviewCount = (
      this.db
        .prepare(
          `SELECT COUNT(*) AS cnt FROM candidate_vendors WHERE candidate_status = 'duplicate_review'`
        )
        .get() as { cnt: number }
    ).cnt;
    const publishedVendorCount = (
      this.db
        .prepare(`SELECT COUNT(*) AS cnt FROM vendors WHERE status = 'published' AND is_demo = 0`)
        .get() as { cnt: number }
    ).cnt;

    const rows = this.db
      .prepare('SELECT * FROM candidate_location_enrichments')
      .all() as Record<string, unknown>[];

    let levelACount = 0;
    let levelBCount = 0;
    let levelBWithPinCount = 0;
    let levelBAddressOnlyCount = 0;
    let levelCCount = 0;
    let levelDCount = 0;
    let mapReferenceMarkerCount = 0;
    let directAddressOrCoordDirectionCount = 0;
    let landmarkDirectionCount = 0;
    let searchOnlyCount = 0;
    let unavailableCount = 0;
    let needsReviewCount = 0;
    let confirmedCount = 0;
    let revokedCount = 0;
    let rejectedCoordinateCount = 0;

    for (const r of rows) {
      const level = String(r.location_match_level ?? '');
      const reviewStatus = String(r.review_status ?? '');
      const navType = String(r.navigation_target_type ?? '');
      const mapAllowed = Number(r.map_display_allowed ?? 0) === 1;

      if (level === 'level_a_online_matched_venue') levelACount += 1;
      else if (level === 'level_b_address_matched') {
        levelBCount += 1;
        if (mapAllowed) levelBWithPinCount += 1;
        else levelBAddressOnlyCount += 1;
      } else if (level === 'level_c_landmark_or_area_matched') levelCCount += 1;
      else levelDCount += 1;

      if (mapAllowed) mapReferenceMarkerCount += 1;
      if (navType === 'coordinate_dir' || navType === 'address_dir' || navType === 'place_id_dir') {
        directAddressOrCoordDirectionCount += 1;
      } else if (navType === 'landmark_dir') {
        landmarkDirectionCount += 1;
      } else if (navType === 'search_only') {
        searchOnlyCount += 1;
      } else {
        unavailableCount += 1;
      }

      if (reviewStatus === 'needs_review') needsReviewCount += 1;
      if (reviewStatus === 'confirmed') confirmedCount += 1;
      if (reviewStatus === 'revoked') revokedCount += 1;
      if (typeof r.coordinate_rejected_reason === 'string' && r.coordinate_rejected_reason.trim()) {
        rejectedCoordinateCount += 1;
      }
    }

    const coordBuckets = new Map<string, number>();
    const coordRows = this.db
      .prepare(
        `SELECT latitude, longitude
         FROM candidate_location_enrichments
         WHERE map_display_allowed = 1 AND latitude IS NOT NULL AND longitude IS NOT NULL`
      )
      .all() as Array<{ latitude: number; longitude: number }>;
    for (const cr of coordRows) {
      const k = `${Number(cr.latitude).toFixed(6)},${Number(cr.longitude).toFixed(6)}`;
      coordBuckets.set(k, (coordBuckets.get(k) ?? 0) + 1);
    }
    const uniqueMapCoordCount = coordBuckets.size;
    let sharedLandmarkCoordCount = 0;
    for (const cnt of coordBuckets.values()) {
      if (cnt > 1) sharedLandmarkCoordCount += 1;
    }

    return {
      totalCandidates,
      lookedUpCount: rows.length,
      notLookedUpCount: Math.max(0, totalCandidates - rows.length),
      levelACount,
      levelBCount,
      levelBWithPinCount,
      levelBAddressOnlyCount,
      levelCCount,
      levelDCount,
      mapReferenceMarkerCount,
      uniqueMapCoordCount,
      sharedLandmarkCoordCount,
      directAddressOrCoordDirectionCount,
      landmarkDirectionCount,
      searchOnlyCount,
      unavailableCount,
      duplicateReviewCount,
      needsReviewCount,
      confirmedCount,
      revokedCount,
      rejectedCoordinateCount,
      fieldVerifiedCount: 0,
      publishedVendorCount,
    };
  }

  public listAdminLocationEnrichments(filters?: {
    level?: string;
    reviewStatus?: string;
    q?: string;
    hasCoords?: 'all' | 'yes' | 'no';
    duplicateOnly?: boolean;
  }): {
    items: AdminLocationEnrichmentRow[];
    summary: LocationCoverageSummary;
  } {
    const rows = this.db
      .prepare(
        `SELECT cv.id AS candidate_id,
                cv.source_external_id,
                cv.normalized_slug,
                cv.normalized_name,
                cv.primary_category_id,
                cv.raw_address,
                cv.location_type,
                cv.candidate_status,
                cv.possible_duplicate_of,
                cv.zone_code,
                cle.vendor_id,
                cle.original_address,
                cle.normalized_address,
                cle.latitude,
                cle.longitude,
                cle.location_match_level,
                cle.geocoding_provider,
                cle.location_source_type,
                cle.location_source_url,
                cle.source_license,
                cle.matched_at,
                cle.last_checked_at,
                cle.review_status,
                cle.review_notes,
                cle.map_display_allowed,
                cle.navigation_target_type,
                cle.navigation_target,
                cle.landmark_label,
                cle.google_place_id,
                cle.external_search_query,
                cle.coordinate_rejected_reason
         FROM candidate_vendors cv
         LEFT JOIN candidate_location_enrichments cle ON cle.candidate_vendor_id = cv.id
         ORDER BY cv.source_external_id ASC`
      )
      .all() as Record<string, unknown>[];

    let items: AdminLocationEnrichmentRow[] = rows.map((r) => {
      const hasEnr = typeof r.vendor_id === 'string' && r.vendor_id.length > 0;
      const pub = hasEnr
        ? mapDbEnrichmentRowToPublicView(r, r.candidate_status === 'duplicate_review')
        : {
            vendorId: String(r.source_external_id),
            originalAddress: String(r.raw_address ?? ''),
            normalizedAddress: normalizeBinhThanhAddress(String(r.raw_address ?? '')),
            latitude: null,
            longitude: null,
            locationMatchLevel: 'level_d_unresolved_or_review_required' as LocationMatchLevel,
            geocodingProvider: 'not_looked_up',
            locationSourceType: 'not_looked_up',
            locationSourceUrl: null,
            sourceLicense: 'none',
            matchedAt: '',
            lastCheckedAt: '',
            reviewStatus: 'unresolved' as LocationReviewStatus,
            reviewNotes: 'Chưa chạy đối chiếu vị trí.',
            fieldVerified: false as const,
            mapDisplayAllowed: false,
            navigationTargetType: 'search_only' as LocationNavigationTargetType,
            navigationTarget: buildExternalSearchQuery(
              String(r.normalized_name ?? ''),
              String(r.raw_address ?? '')
            ),
            landmarkLabel: null,
            googlePlaceId: null,
            externalSearchQuery: buildExternalSearchQuery(
              String(r.normalized_name ?? ''),
              String(r.raw_address ?? '')
            ),
            coordinateRejectedReason: 'NOT_LOOKED_UP',
            isDuplicateReview: r.candidate_status === 'duplicate_review',
          };

      return {
        ...pub,
        candidateId: String(r.candidate_id),
        slug: String(r.normalized_slug),
        vendorName: String(r.normalized_name),
        primaryCategoryId: String(r.primary_category_id),
        locationType: r.location_type === 'trong_hem' ? 'trong_hem' : 'mat_tien',
        candidateStatus: String(r.candidate_status),
        possibleDuplicateOf:
          typeof r.possible_duplicate_of === 'string' ? r.possible_duplicate_of : null,
        zoneCode: String(r.zone_code ?? 'other_binh_thanh'),
      };
    });

    if (filters?.level && filters.level !== 'all') {
      items = items.filter((item) => item.locationMatchLevel === filters.level);
    }
    if (filters?.reviewStatus && filters.reviewStatus !== 'all') {
      items = items.filter((item) => item.reviewStatus === filters.reviewStatus);
    }
    if (filters?.hasCoords === 'yes') {
      items = items.filter((item) => item.mapDisplayAllowed && item.latitude !== null);
    } else if (filters?.hasCoords === 'no') {
      items = items.filter((item) => !item.mapDisplayAllowed || item.latitude === null);
    }
    if (filters?.duplicateOnly) {
      items = items.filter((item) => item.candidateStatus === 'duplicate_review');
    }
    if (filters?.q && filters.q.trim()) {
      const qLower = filters.q.trim().toLowerCase();
      items = items.filter(
        (item) =>
          item.vendorId.toLowerCase().includes(qLower) ||
          item.vendorName.toLowerCase().includes(qLower) ||
          item.originalAddress.toLowerCase().includes(qLower) ||
          item.normalizedAddress.toLowerCase().includes(qLower) ||
          (item.landmarkLabel ?? '').toLowerCase().includes(qLower)
      );
    }

    return {
      items,
      summary: this.getLocationCoverageSummary(),
    };
  }

  public updateLocationEnrichment(
    vendorId: string,
    updates: {
      normalizedAddress?: string;
      latitude?: number | null;
      longitude?: number | null;
      locationMatchLevel?: LocationMatchLevel;
      reviewStatus?: LocationReviewStatus;
      reviewNotes?: string;
      landmarkLabel?: string | null;
      locationSourceUrl?: string | null;
      sourceLicense?: string;
      revokeCoordinates?: boolean;
      navigationTargetType?: LocationNavigationTargetType;
      navigationTarget?: string | null;
    },
    actor: { id: string; email: string; role: AdminRole }
  ):
    | { ok: true; item: AdminLocationEnrichmentRow }
    | { ok: false; status: number; error: string; message: string } {
    const cand = this.db
      .prepare('SELECT * FROM candidate_vendors WHERE source_external_id = ?')
      .get(vendorId.trim()) as Record<string, unknown> | undefined;

    if (!cand) {
      return {
        ok: false,
        status: 404,
        error: 'CANDIDATE_NOT_FOUND',
        message: 'Không tìm thấy hồ sơ ứng viên tương ứng.',
      };
    }

    const existing = this.db
      .prepare('SELECT * FROM candidate_location_enrichments WHERE candidate_vendor_id = ?')
      .get(String(cand.id)) as Record<string, unknown> | undefined;

    const nowIso = new Date().toISOString();
    const nextNormalizedAddress =
      typeof updates.normalizedAddress === 'string' && updates.normalizedAddress.trim()
        ? updates.normalizedAddress.trim().slice(0, 320)
        : String(existing?.normalized_address ?? normalizeBinhThanhAddress(String(cand.raw_address ?? '')));

    let nextLat: number | null =
      updates.revokeCoordinates
        ? null
        : updates.latitude !== undefined
        ? updates.latitude
        : typeof existing?.latitude === 'number'
        ? existing.latitude
        : null;
    let nextLng: number | null =
      updates.revokeCoordinates
        ? null
        : updates.longitude !== undefined
        ? updates.longitude
        : typeof existing?.longitude === 'number'
        ? existing.longitude
        : null;

    let nextLevel: LocationMatchLevel =
      updates.revokeCoordinates
        ? 'level_d_unresolved_or_review_required'
        : updates.locationMatchLevel ??
          ((existing?.location_match_level as LocationMatchLevel | undefined) ??
            'level_d_unresolved_or_review_required');

    let nextReviewStatus: LocationReviewStatus =
      updates.revokeCoordinates
        ? 'revoked'
        : updates.reviewStatus ??
          ((existing?.review_status as LocationReviewStatus | undefined) ?? 'needs_review');

    const nextLicense = updates.revokeCoordinates
      ? 'none'
      : typeof updates.sourceLicense === 'string' && updates.sourceLicense.trim()
      ? updates.sourceLicense.trim()
      : String(
          existing?.source_license ??
            (nextLat !== null && nextLng !== null ? 'internal_owner_verified_reference' : 'none')
        );

    const nextSourceUrl =
      updates.locationSourceUrl !== undefined
        ? updates.locationSourceUrl?.trim() || null
        : (existing?.location_source_url as string | null) ?? null;

    const nextLandmarkLabel =
      updates.landmarkLabel !== undefined
        ? updates.landmarkLabel?.trim() || null
        : (existing?.landmark_label as string | null) ?? null;

    const nextNotes =
      typeof updates.reviewNotes === 'string'
        ? updates.reviewNotes.trim().slice(0, 600)
        : updates.revokeCoordinates
        ? 'Đã thu hồi tọa độ tham khảo theo yêu cầu quản trị để rà soát lại.'
        : String(existing?.review_notes ?? '');

    let coordinateRejectedReason: string | null = null;
    let mapDisplayAllowed = false;

    if (nextLat !== null || nextLng !== null) {
      const check = validateEnrichedCoordinate({
        latitude: nextLat,
        longitude: nextLng,
        sourceLicense: nextLicense,
        geocodingProvider:
          nextLicense === 'internal_owner_verified_reference'
            ? 'admin_manual_review'
            : String(existing?.geocoding_provider ?? 'osm_odbl_local_extract'),
      });
      if (!check.valid) {
        return {
          ok: false,
          status: 400,
          error: check.reason ?? 'INVALID_COORDINATES',
          message: `Tọa độ hoặc nguồn giấy phép không hợp lệ (${check.reason}): phải nằm trong phạm vi Bình Thạnh, không phải (0,0), không đảo lat/lng và có giấy phép hiển thị hợp lệ.`,
        };
      }
      nextLat = Number(nextLat!.toFixed(6));
      nextLng = Number(nextLng!.toFixed(6));
      mapDisplayAllowed =
        nextLevel !== 'level_d_unresolved_or_review_required' && nextReviewStatus !== 'revoked';
    } else if (updates.revokeCoordinates) {
      coordinateRejectedReason = 'ADMIN_REVOKED_COORDINATES';
    } else if (nextLevel === 'level_b_address_matched') {
      coordinateRejectedReason = 'NO_EXACT_OSM_ADDRESS_NODE';
    }

    const externalSearchQuery = buildExternalSearchQuery(
      String(cand.normalized_name ?? ''),
      String(cand.raw_address ?? '')
    );

    let nextNavType: LocationNavigationTargetType = updates.navigationTargetType ?? 'search_only';
    let nextNavTarget: string | null = updates.navigationTarget ?? null;

    if (!updates.navigationTargetType) {
      if (nextReviewStatus === 'revoked' || nextLevel === 'level_d_unresolved_or_review_required') {
        nextNavType = 'search_only';
        nextNavTarget = externalSearchQuery;
      } else if (nextLevel === 'level_c_landmark_or_area_matched') {
        nextNavType = 'landmark_dir';
        nextNavTarget =
          nextLat !== null && nextLng !== null
            ? `${nextLat.toFixed(6)},${nextLng.toFixed(6)}`
            : nextLandmarkLabel ?? nextNormalizedAddress;
      } else if (nextLevel === 'level_b_address_matched') {
        nextNavType = mapDisplayAllowed ? 'coordinate_dir' : 'address_dir';
        nextNavTarget =
          mapDisplayAllowed && nextLat !== null && nextLng !== null
            ? `${nextLat.toFixed(6)},${nextLng.toFixed(6)}`
            : nextNormalizedAddress;
      } else {
        nextNavType = mapDisplayAllowed ? 'coordinate_dir' : 'address_dir';
        nextNavTarget =
          mapDisplayAllowed && nextLat !== null && nextLng !== null
            ? `${nextLat.toFixed(6)},${nextLng.toFixed(6)}`
            : nextNormalizedAddress;
      }
    }

    this.db.exec('BEGIN IMMEDIATE');
    try {
      if (existing) {
        this.db
          .prepare(
            `UPDATE candidate_location_enrichments
             SET normalized_address = ?, latitude = ?, longitude = ?,
                 location_match_level = ?, location_source_url = ?, source_license = ?,
                 last_checked_at = ?, review_status = ?, review_notes = ?,
                 field_verified = 0, map_display_allowed = ?,
                 navigation_target_type = ?, navigation_target = ?,
                 landmark_label = ?, external_search_query = ?,
                 coordinate_rejected_reason = ?, updated_by = ?, updated_at = ?
             WHERE candidate_vendor_id = ?`
          )
          .run(
            nextNormalizedAddress,
            nextLat,
            nextLng,
            nextLevel,
            nextSourceUrl,
            nextLicense,
            nowIso,
            nextReviewStatus,
            nextNotes,
            mapDisplayAllowed ? 1 : 0,
            nextNavType,
            nextNavTarget,
            nextLandmarkLabel,
            externalSearchQuery,
            coordinateRejectedReason,
            actor.id,
            nowIso,
            String(cand.id)
          );
      } else {
        this.db
          .prepare(
            `INSERT INTO candidate_location_enrichments (
              id, candidate_vendor_id, vendor_id, original_address, normalized_address,
              latitude, longitude, location_match_level, geocoding_provider,
              location_source_type, location_source_url, source_license,
              matched_at, last_checked_at, review_status, review_notes,
              field_verified, map_display_allowed, navigation_target_type, navigation_target,
              landmark_label, google_place_id, external_search_query, coordinate_rejected_reason,
              updated_by, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'admin_manual_review', 'admin_curated_reference', ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?)`
          )
          .run(
            crypto.randomUUID(),
            String(cand.id),
            String(cand.source_external_id),
            String(cand.raw_address ?? ''),
            nextNormalizedAddress,
            nextLat,
            nextLng,
            nextLevel,
            nextSourceUrl,
            nextLicense,
            nowIso,
            nowIso,
            nextReviewStatus,
            nextNotes,
            mapDisplayAllowed ? 1 : 0,
            nextNavType,
            nextNavTarget,
            nextLandmarkLabel,
            externalSearchQuery,
            coordinateRejectedReason,
            actor.id,
            nowIso,
            nowIso
          );
      }

      this.appendAuditLog({
        actorId: actor.id,
        actorEmail: actor.email,
        actorRole: actor.role,
        action: updates.revokeCoordinates
          ? 'LOCATION_ENRICHMENT_REVOKED'
          : 'LOCATION_ENRICHMENT_UPDATED',
        targetType: 'candidate_location_enrichment',
        targetId: String(cand.source_external_id),
        outcome: 'success',
        reason: nextNotes || `Updated location enrichment to ${nextLevel} (${nextReviewStatus})`,
        changesSummary: {
          vendorId: String(cand.source_external_id),
          locationMatchLevel: nextLevel,
          reviewStatus: nextReviewStatus,
          mapDisplayAllowed,
          hasCoords: nextLat !== null && nextLng !== null,
          fieldVerified: false,
        },
      });
      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }

    const updatedList = this.listAdminLocationEnrichments({ q: String(cand.source_external_id) });
    const item = updatedList.items.find((i) => i.vendorId === String(cand.source_external_id))!;
    return { ok: true, item };
  }

  public exportSanitizedBackupSnapshot(): Record<string, unknown> {
    const tables = [
      'data_import_batches',
      'candidate_vendors',
      'candidate_location_enrichments',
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

    const snapshot: Record<string, unknown> = {
      exportedAt: new Date().toISOString(),
      schemaVersion: 'phase5-v4.0-demo-map',
      // Explicitly excludes admin password hashes
      adminProfiles: this.db
        .prepare('SELECT id, email, display_name, role, is_active, created_at FROM admin_profiles')
        .all(),
    };

    for (const table of tables) {
      snapshot[table] = this.db.prepare(`SELECT * FROM ${table}`).all();
    }
    return snapshot;
  }

  public checkIntegrity(): boolean {
    try {
      const row = this.db.prepare('PRAGMA integrity_check').get() as
        | { integrity_check?: string }
        | undefined;
      return row?.integrity_check === 'ok';
    } catch {
      return false;
    }
  }

  /**
   * Creates a consistent, WAL-checkpointed SQLite backup using VACUUM INTO
   * strictly confined inside the allowed backup directory.
   */
  public createConsistentBackup(
    backupDir: string,
    fileName: string
  ): {
    backupPath: string;
    sizeBytes: number;
    sha256: string;
    integrityOk: boolean;
    candidateCount: number;
    vendorCount: number;
    auditLogCount: number;
    createdAt: string;
  } {
    const safeBaseDir = path.resolve(backupDir);
    fs.mkdirSync(safeBaseDir, { recursive: true });
    const sanitizedName = path.basename(fileName).replace(/[^a-zA-Z0-9._-]/g, '_');
    const resolvedTarget = path.resolve(safeBaseDir, sanitizedName);
    if (!resolvedTarget.startsWith(safeBaseDir + path.sep)) {
      throw new Error('INVALID_BACKUP_PATH');
    }
    if (fs.existsSync(resolvedTarget)) {
      fs.unlinkSync(resolvedTarget);
    }

    const escapedSqlPath = resolvedTarget.replace(/'/g, "''");
    this.db.exec(`VACUUM INTO '${escapedSqlPath}'`);

    const verification = LocalPhase5Database.verifyBackupIntegrity(resolvedTarget);
    return {
      backupPath: resolvedTarget,
      sizeBytes: verification.sizeBytes,
      sha256: verification.sha256,
      integrityOk: verification.integrityOk,
      candidateCount: verification.candidateCount,
      vendorCount: verification.vendorCount,
      auditLogCount: verification.auditLogCount,
      createdAt: new Date().toISOString(),
    };
  }

  /**
   * Verifies a backup SQLite file in isolation without touching the live database.
   */
  public static verifyBackupIntegrity(backupFilePath: string): {
    integrityOk: boolean;
    sizeBytes: number;
    sha256: string;
    candidateCount: number;
    vendorCount: number;
    auditLogCount: number;
  } {
    const resolved = path.resolve(backupFilePath);
    const bytes = fs.readFileSync(resolved);
    const sha256 = crypto.createHash('sha256').update(bytes).digest('hex');
    const isolated = new DatabaseSync(resolved, { readOnly: true });
    try {
      const integrityRow = isolated.prepare('PRAGMA integrity_check').get() as
        | { integrity_check?: string }
        | undefined;
      const cand = isolated.prepare('SELECT COUNT(*) AS cnt FROM candidate_vendors').get() as {
        cnt: number;
      };
      const vend = isolated.prepare('SELECT COUNT(*) AS cnt FROM vendors').get() as {
        cnt: number;
      };
      const audit = isolated.prepare('SELECT COUNT(*) AS cnt FROM audit_logs').get() as {
        cnt: number;
      };
      return {
        integrityOk: integrityRow?.integrity_check === 'ok',
        sizeBytes: bytes.length,
        sha256,
        candidateCount: Number(cand.cnt ?? 0),
        vendorCount: Number(vend.cnt ?? 0),
        auditLogCount: Number(audit.cnt ?? 0),
      };
    } finally {
      isolated.close();
    }
  }

  public close(): void {
    this.db.close();
  }
}

/**
 * Shared honest projection from candidate_vendors row (SQLite TEXT JSON or PostgreSQL JSONB)
 * into BinhThanhPlace for Internal Preview Mode.
 * Strict honesty policy: NEVER fabricates GPS coordinates, operating hours, verified/published flags.
 */
export function mapCandidateRowToPreviewPlace(row: Record<string, unknown>): BinhThanhPlace {
  let raw: Partial<BinhThanhPlace> = {};
  const rawField = row.raw_payload ?? row.raw_payload_json;
  if (rawField && typeof rawField === 'object' && !Array.isArray(rawField)) {
    raw = rawField as Partial<BinhThanhPlace>;
  } else if (typeof rawField === 'string') {
    try {
      raw = JSON.parse(rawField) as Partial<BinhThanhPlace>;
    } catch {
      raw = {};
    }
  }

  const validCategories = new Set<Exclude<Level1CategoryId, 'all'>>([
    'com',
    'bun_pho',
    'chay',
    'lau_nuong',
    'an_vat',
    'nuoc_uong',
  ]);

  const parsedCategories: Exclude<Level1CategoryId, 'all'>[] = Array.isArray(raw.categories)
    ? raw.categories.filter((c): c is Exclude<Level1CategoryId, 'all'> =>
        validCategories.has(c as Exclude<Level1CategoryId, 'all'>)
      )
    : [];

  if (parsedCategories.length === 0) {
    const primary = String(row.primary_category_id ?? 'com') as Exclude<Level1CategoryId, 'all'>;
    parsedCategories.push(validCategories.has(primary) ? primary : 'com');
  }

  let parsedSubcategories: Exclude<Level2SubcategoryId, 'all'>[] = [];
  if (Array.isArray(raw.subcategories)) {
    parsedSubcategories = raw.subcategories as Exclude<Level2SubcategoryId, 'all'>[];
  } else if (Array.isArray(row.subcategory_ids)) {
    parsedSubcategories = row.subcategory_ids as Exclude<Level2SubcategoryId, 'all'>[];
  } else {
    try {
      const subArr = JSON.parse(String(row.subcategory_ids_json ?? '[]'));
      if (Array.isArray(subArr)) {
        parsedSubcategories = subArr as Exclude<Level2SubcategoryId, 'all'>[];
      }
    } catch {
      parsedSubcategories = [];
    }
  }

  const rawParking = String(raw.parking ?? row.parking_label ?? 'Không có');
  const parking: BinhThanhPlace['parking'] =
    rawParking === 'Rộng' || rawParking === 'Hẹp' || rawParking === 'Không có'
      ? rawParking
      : 'Không có';

  const rawTaste = String(raw.taste ?? row.taste_label ?? 'Hài hòa');
  const taste: BinhThanhPlace['taste'] =
    rawTaste === 'Hài hòa' || rawTaste === 'Thiên ngọt' || rawTaste === 'Thiên mặn'
      ? rawTaste
      : 'Hài hòa';

  const locationType: BinhThanhPlace['locationType'] =
    row.location_type === 'trong_hem' || raw.locationType === 'trong_hem'
      ? 'trong_hem'
      : 'mat_tien';

  const minPriceVnd =
    typeof raw.minPriceVnd === 'number'
      ? raw.minPriceVnd
      : typeof row.min_price_vnd === 'number'
      ? row.min_price_vnd
      : 0;
  const maxPriceVnd =
    typeof raw.maxPriceVnd === 'number'
      ? raw.maxPriceVnd
      : typeof row.max_price_vnd === 'number'
      ? row.max_price_vnd
      : minPriceVnd;

  const locationEnrichment =
    typeof row.cle_vendor_id === 'string' && row.cle_vendor_id.trim().length > 0
      ? mapDbEnrichmentRowToPublicView(
          {
            vendor_id: row.cle_vendor_id,
            original_address: row.cle_original_address,
            normalized_address: row.cle_normalized_address,
            latitude: row.cle_latitude,
            longitude: row.cle_longitude,
            location_match_level: row.cle_location_match_level,
            geocoding_provider: row.cle_geocoding_provider,
            location_source_type: row.cle_location_source_type,
            location_source_url: row.cle_location_source_url,
            source_license: row.cle_source_license,
            matched_at: row.cle_matched_at,
            last_checked_at: row.cle_last_checked_at,
            review_status: row.cle_review_status,
            review_notes: row.cle_review_notes,
            map_display_allowed: row.cle_map_display_allowed,
            navigation_target_type: row.cle_navigation_target_type,
            navigation_target: row.cle_navigation_target,
            landmark_label: row.cle_landmark_label,
            google_place_id: row.cle_google_place_id,
            external_search_query: row.cle_external_search_query,
            coordinate_rejected_reason: row.cle_coordinate_rejected_reason,
          },
          row.candidate_status === 'duplicate_review'
        )
      : undefined;

  return {
    id: String(row.source_external_id ?? raw.id ?? row.id),
    slug: String(row.normalized_slug ?? raw.slug ?? ''),
    name: String(row.normalized_name ?? raw.name ?? ''),
    rawCategory: String(raw.rawCategory ?? row.primary_category_id ?? ''),
    categories: parsedCategories,
    subcategories: parsedSubcategories,
    mustTry:
      row.must_try_dish !== null &&
      row.must_try_dish !== undefined &&
      String(row.must_try_dish).trim() !== ''
        ? String(row.must_try_dish)
        : raw.mustTry ?? null,
    mainDishes: String(row.main_dishes ?? raw.mainDishes ?? ''),
    address: String(row.raw_address ?? raw.address ?? ''),
    locationType,
    isNearCampusCenter: Boolean(
      raw.isNearCampusCenter ??
        (row.zone_code === 'ftu_d5' ||
          row.zone_code === 'd2_nguyen_gia_tri' ||
          row.zone_code === 'd3_vo_oanh')
    ),
    priceText: String(row.raw_price_text ?? raw.priceText ?? ''),
    minPriceVnd,
    maxPriceVnd,
    parking,
    taste,
    photoKey: String(raw.photoKey ?? parsedCategories[0] ?? 'com'),
    locationEnrichment,
  };
}

