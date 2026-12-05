-- ============================================================================
-- GÓC ĂN NGON — Phase 5A Migration 0001: Extensions & Domain Enums
-- PostgreSQL 15+ / Supabase compatible | Idempotent
-- Timezone contract: timestamptz in UTC; local schedules in Asia/Ho_Chi_Minh
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS postgis;

DO $$ BEGIN
  CREATE TYPE public.vendor_status AS ENUM (
    'draft',
    'pending_verification',
    'under_review',
    'verified',
    'published',
    'needs_update',
    'suspended',
    'rejected',
    'archived'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.candidate_status AS ENUM (
    'candidate',
    'survey_queued',
    'in_verification',
    'promoted',
    'duplicate_review',
    'rejected',
    'archived'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.location_precision AS ENUM (
    'verified_point',
    'estimated_address',
    'alley_address',
    'verified_area',
    'expected_area',
    'unverified_missing',
    'synthetic_demo'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.vendor_operation_type AS ENUM (
    'fixed_stall',
    'street_cart',
    'multi_location_vendor',
    'home_kitchen',
    'cafe_drink'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.report_category AS ENUM (
    'wrong_info',
    'closed_today',
    'relocated',
    'not_found',
    'hygiene',
    'suspected_illness'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.report_status AS ENUM (
    'submitted',
    'pending_review',
    'under_review',
    'verified',
    'rejected',
    'resolved'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.exposure_event_type AS ENUM (
    'eligible_opportunity',
    'selected',
    'presented',
    'impression',
    'profile_view',
    'direction_click'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.admin_role AS ENUM (
    'owner',
    'admin',
    'editor',
    'verifier',
    'moderator',
    'viewer'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.media_visibility AS ENUM (
    'public_approved',
    'internal_survey',
    'verification_evidence',
    'consent_document',
    'demo_placeholder'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
