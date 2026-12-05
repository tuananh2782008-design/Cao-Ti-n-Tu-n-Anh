-- ============================================================================
-- GÓC ĂN NGON — Phase 5A Migration 0002: Core Relational & Spatial Schema
-- Strict Data Integrity: FKs, CHECKs, UNIQUEs, WGS84 bounds, anti-(0,0) guard,
-- append-only audit_logs trigger, strict Candidate vs Published separation.
-- ============================================================================

-- 1. Admin Profiles & RBAC Role Assignments
CREATE TABLE IF NOT EXISTS public.admin_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  auth_user_id UUID UNIQUE,
  email TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.role_assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_profile_id UUID NOT NULL REFERENCES public.admin_profiles(id) ON DELETE RESTRICT,
  role public.admin_role NOT NULL,
  assigned_by UUID REFERENCES public.admin_profiles(id) ON DELETE SET NULL,
  assigned_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  revoked_at TIMESTAMPTZ,
  UNIQUE (admin_profile_id, role)
);

-- 2. Food Taxonomy (2-Level Category Tree matching FILTER spec)
CREATE TABLE IF NOT EXISTS public.food_categories (
  id TEXT PRIMARY KEY,
  parent_id TEXT REFERENCES public.food_categories(id) ON DELETE RESTRICT,
  level SMALLINT NOT NULL CHECK (level IN (1, 2)),
  label_vi TEXT NOT NULL,
  sort_order SMALLINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3. Data Import Batches (Idempotent Import Tracking)
CREATE TABLE IF NOT EXISTS public.data_import_batches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  batch_code TEXT NOT NULL UNIQUE,
  source_name TEXT NOT NULL,
  source_checksum TEXT NOT NULL,
  dry_run BOOLEAN NOT NULL DEFAULT false,
  total_source_rows INTEGER NOT NULL DEFAULT 0 CHECK (total_source_rows >= 0),
  valid_rows INTEGER NOT NULL DEFAULT 0 CHECK (valid_rows >= 0),
  needs_review_rows INTEGER NOT NULL DEFAULT 0 CHECK (needs_review_rows >= 0),
  duplicate_flagged_rows INTEGER NOT NULL DEFAULT 0 CHECK (duplicate_flagged_rows >= 0),
  rejected_rows INTEGER NOT NULL DEFAULT 0 CHECK (rejected_rows >= 0),
  imported_rows INTEGER NOT NULL DEFAULT 0 CHECK (imported_rows >= 0),
  status TEXT NOT NULL CHECK (status IN ('dry_run', 'completed', 'rolled_back', 'failed')),
  row_errors JSONB NOT NULL DEFAULT '[]'::jsonb,
  executed_by UUID REFERENCES public.admin_profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 4. Candidate Vendors (STRICTLY INTERNAL — NEVER EXPOSED TO PUBLIC)
CREATE TABLE IF NOT EXISTS public.candidate_vendors (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source_external_id TEXT NOT NULL UNIQUE,
  source_hash TEXT NOT NULL,
  import_batch_id UUID REFERENCES public.data_import_batches(id) ON DELETE SET NULL,
  raw_payload JSONB NOT NULL,
  normalized_name TEXT NOT NULL,
  normalized_slug TEXT NOT NULL UNIQUE,
  primary_category_id TEXT REFERENCES public.food_categories(id) ON DELETE RESTRICT,
  subcategory_ids TEXT[] NOT NULL DEFAULT '{}',
  must_try_dish TEXT,
  main_dishes TEXT NOT NULL DEFAULT '',
  raw_price_text TEXT NOT NULL DEFAULT '',
  min_price_vnd INTEGER CHECK (min_price_vnd IS NULL OR min_price_vnd >= 0),
  max_price_vnd INTEGER CHECK (max_price_vnd IS NULL OR max_price_vnd >= 0),
  price_unit_label TEXT NOT NULL DEFAULT 'phần',
  raw_address TEXT NOT NULL DEFAULT '',
  location_type TEXT NOT NULL DEFAULT 'mat_tien' CHECK (location_type IN ('mat_tien', 'trong_hem')),
  renamed_street_aliases TEXT[] NOT NULL DEFAULT '{}',
  street_abbreviations TEXT[] NOT NULL DEFAULT '{}',
  landmark_references TEXT[] NOT NULL DEFAULT '{}',
  parking_label TEXT NOT NULL DEFAULT 'Không rõ',
  taste_label TEXT NOT NULL DEFAULT 'Hài hòa',
  zone_code TEXT NOT NULL DEFAULT 'other_binh_thanh',
  missing_fields TEXT[] NOT NULL DEFAULT '{}',
  possible_duplicate_of UUID REFERENCES public.candidate_vendors(id) ON DELETE SET NULL,
  candidate_status public.candidate_status NOT NULL DEFAULT 'candidate',
  promoted_vendor_id UUID,
  internal_notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (
    min_price_vnd IS NULL OR max_price_vnd IS NULL OR max_price_vnd >= min_price_vnd
  )
);

-- 5. Official Vendors (Published only after Backend Publication Gate)
CREATE TABLE IF NOT EXISTS public.vendors (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  candidate_vendor_id UUID UNIQUE REFERENCES public.candidate_vendors(id) ON DELETE RESTRICT,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  vendor_type public.vendor_operation_type NOT NULL DEFAULT 'fixed_stall',
  description TEXT NOT NULL DEFAULT '',
  must_try_dish TEXT,
  taste_profile TEXT NOT NULL DEFAULT 'Hài hòa',
  parking_label TEXT NOT NULL DEFAULT 'Không có',
  takeaway BOOLEAN NOT NULL DEFAULT true,
  dine_in BOOLEAN NOT NULL DEFAULT true,
  service_minutes SMALLINT CHECK (service_minutes IS NULL OR service_minutes >= 0),
  status public.vendor_status NOT NULL DEFAULT 'draft',
  screening_status TEXT NOT NULL DEFAULT 'pending' CHECK (screening_status IN ('pending', 'clear', 'flagged', 'failed')),
  blocking_flag BOOLEAN NOT NULL DEFAULT false,
  is_demo BOOLEAN NOT NULL DEFAULT false,
  verified_at TIMESTAMPTZ,
  expires_at TIMESTAMPTZ,
  published_at TIMESTAMPTZ,
  published_by UUID REFERENCES public.admin_profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (expires_at IS NULL OR verified_at IS NULL OR expires_at > verified_at)
);

ALTER TABLE public.candidate_vendors
  DROP CONSTRAINT IF EXISTS fk_candidate_promoted_vendor;
ALTER TABLE public.candidate_vendors
  ADD CONSTRAINT fk_candidate_promoted_vendor
  FOREIGN KEY (promoted_vendor_id) REFERENCES public.vendors(id) ON DELETE SET NULL;

-- 6. Vendor Categories (N:M)
CREATE TABLE IF NOT EXISTS public.vendor_categories (
  vendor_id UUID NOT NULL REFERENCES public.vendors(id) ON DELETE CASCADE,
  category_id TEXT NOT NULL REFERENCES public.food_categories(id) ON DELETE RESTRICT,
  is_primary BOOLEAN NOT NULL DEFAULT false,
  PRIMARY KEY (vendor_id, category_id)
);

-- 7. Vendor Locations (1:N Multi-Location + PostGIS WGS84 + Anti-(0,0) Placeholder Guard)
CREATE TABLE IF NOT EXISTS public.vendor_locations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  vendor_id UUID NOT NULL REFERENCES public.vendors(id) ON DELETE RESTRICT,
  location_label TEXT NOT NULL,
  address_text TEXT NOT NULL,
  location_type TEXT NOT NULL DEFAULT 'mat_tien' CHECK (location_type IN ('mat_tien', 'trong_hem')),
  landmark_hint TEXT NOT NULL DEFAULT '',
  zone_code TEXT NOT NULL DEFAULT 'ftu_d5',
  precision_level public.location_precision NOT NULL DEFAULT 'unverified_missing',
  lat DOUBLE PRECISION CHECK (lat IS NULL OR (lat BETWEEN -90 AND 90)),
  lng DOUBLE PRECISION CHECK (lng IS NULL OR (lng BETWEEN -180 AND 180)),
  geom GEOGRAPHY(Point, 4326),
  expected_area GEOGRAPHY(Polygon, 4326),
  is_public_approved BOOLEAN NOT NULL DEFAULT false,
  is_active BOOLEAN NOT NULL DEFAULT true,
  verification_source TEXT,
  verified_by UUID REFERENCES public.admin_profiles(id) ON DELETE SET NULL,
  verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  -- Both lat & lng must be null together or non-null together
  CHECK ((lat IS NULL AND lng IS NULL) OR (lat IS NOT NULL AND lng IS NOT NULL)),
  -- Strictly block (0,0) and near-(0,0) placeholder coordinates from ever entering real locations
  CHECK (
    lat IS NULL OR NOT (abs(lat) < 0.05 AND abs(lng) < 0.05)
  ),
  -- verified_point REQUIRES valid coords + verification_source + verified_at
  CHECK (
    precision_level <> 'verified_point'
    OR (lat IS NOT NULL AND lng IS NOT NULL AND verification_source IS NOT NULL AND verified_at IS NOT NULL)
  )
);

CREATE INDEX IF NOT EXISTS idx_vendor_locations_vendor ON public.vendor_locations(vendor_id);
CREATE INDEX IF NOT EXISTS idx_vendor_locations_geom_gist ON public.vendor_locations USING GIST (geom);
CREATE INDEX IF NOT EXISTS idx_vendor_locations_area_gist ON public.vendor_locations USING GIST (expected_area);

-- 8. Menu Items (1:N with non-negative VND & BR13 fail-closed allergy metadata)
CREATE TABLE IF NOT EXISTS public.menu_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  vendor_id UUID NOT NULL REFERENCES public.vendors(id) ON DELETE RESTRICT,
  name TEXT NOT NULL,
  category_id TEXT REFERENCES public.food_categories(id) ON DELETE RESTRICT,
  price_min_vnd INTEGER NOT NULL CHECK (price_min_vnd >= 0),
  price_max_vnd INTEGER NOT NULL CHECK (price_max_vnd >= price_min_vnd),
  price_unit_label TEXT NOT NULL DEFAULT 'phần',
  is_must_try BOOLEAN NOT NULL DEFAULT false,
  vegetarian BOOLEAN,
  ingredients TEXT[] NOT NULL DEFAULT '{}',
  ingredients_complete BOOLEAN NOT NULL DEFAULT false,
  cross_contact_known BOOLEAN NOT NULL DEFAULT false,
  cross_contact_allergens TEXT[] NOT NULL DEFAULT '{}',
  is_available BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_menu_items_vendor ON public.menu_items(vendor_id);

-- 9. Vendor Schedules (1:N bound to vendor_locations; Asia/Ho_Chi_Minh local HH:MM; overnight allowed)
CREATE TABLE IF NOT EXISTS public.vendor_schedules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  location_id UUID NOT NULL REFERENCES public.vendor_locations(id) ON DELETE RESTRICT,
  weekday_iso SMALLINT NOT NULL CHECK (weekday_iso BETWEEN 1 AND 7),
  start_local TIME NOT NULL,
  end_local TIME NOT NULL,
  timezone TEXT NOT NULL DEFAULT 'Asia/Ho_Chi_Minh',
  slot_label TEXT NOT NULL DEFAULT 'all' CHECK (slot_label IN ('all', 'morning', 'lunch', 'afternoon', 'evening')),
  is_active BOOLEAN NOT NULL DEFAULT true,
  confirmed_at TIMESTAMPTZ,
  confirmed_until TIMESTAMPTZ,
  override_status TEXT CHECK (override_status IS NULL OR override_status IN ('closed', 'sold_out', 'relocated_pending')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (start_local <> end_local)
);

CREATE INDEX IF NOT EXISTS idx_vendor_schedules_location ON public.vendor_schedules(location_id);

-- 10. Verification Records (Admin-only immutable history — ON DELETE RESTRICT)
CREATE TABLE IF NOT EXISTS public.verification_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  vendor_id UUID NOT NULL REFERENCES public.vendors(id) ON DELETE RESTRICT,
  location_id UUID REFERENCES public.vendor_locations(id) ON DELETE RESTRICT,
  verifier_id UUID NOT NULL REFERENCES public.admin_profiles(id) ON DELETE RESTRICT,
  verification_source TEXT NOT NULL,
  field_observations JSONB NOT NULL DEFAULT '{}'::jsonb,
  evidence_storage_paths TEXT[] NOT NULL DEFAULT '{}',
  verified_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  next_review_due_at TIMESTAMPTZ NOT NULL,
  outcome TEXT NOT NULL CHECK (outcome IN ('verified', 'needs_update', 'rejected')),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (next_review_due_at > verified_at)
);

CREATE INDEX IF NOT EXISTS idx_verification_records_vendor ON public.verification_records(vendor_id, verified_at DESC);

-- 11. Vendor Consents (Admin-only — NEVER exposed to public API)
CREATE TABLE IF NOT EXISTS public.vendor_consents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  vendor_id UUID NOT NULL REFERENCES public.vendors(id) ON DELETE RESTRICT,
  scope_profile BOOLEAN NOT NULL DEFAULT false,
  scope_location BOOLEAN NOT NULL DEFAULT false,
  scope_media BOOLEAN NOT NULL DEFAULT false,
  scope_story BOOLEAN NOT NULL DEFAULT false,
  granted_at TIMESTAMPTZ NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ,
  evidence_storage_path TEXT NOT NULL,
  recorded_by UUID NOT NULL REFERENCES public.admin_profiles(id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (expires_at > granted_at)
);

CREATE INDEX IF NOT EXISTS idx_vendor_consents_vendor ON public.vendor_consents(vendor_id);

-- 12. Vendor Media (Distinguishes public approved vs internal evidence/consent docs)
CREATE TABLE IF NOT EXISTS public.vendor_media (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  vendor_id UUID NOT NULL REFERENCES public.vendors(id) ON DELETE RESTRICT,
  visibility public.media_visibility NOT NULL DEFAULT 'internal_survey',
  bucket_name TEXT NOT NULL,
  storage_path TEXT NOT NULL UNIQUE,
  mime_type TEXT NOT NULL,
  file_size_bytes INTEGER NOT NULL CHECK (file_size_bytes > 0 AND file_size_bytes <= 10485760),
  rights_verified BOOLEAN NOT NULL DEFAULT false,
  rights_source TEXT NOT NULL,
  revoked_at TIMESTAMPTZ,
  uploaded_by UUID REFERENCES public.admin_profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 13. Local Stories (Editorial approved stories)
CREATE TABLE IF NOT EXISTS public.local_stories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  vendor_id UUID NOT NULL REFERENCES public.vendors(id) ON DELETE RESTRICT,
  title TEXT NOT NULL,
  excerpt TEXT NOT NULL,
  body TEXT NOT NULL,
  is_approved BOOLEAN NOT NULL DEFAULT false,
  approved_by UUID REFERENCES public.admin_profiles(id) ON DELETE SET NULL,
  approved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 14. Community Reports (Private moderated queue — NEVER auto-mutates official vendor fields)
CREATE TABLE IF NOT EXISTS public.community_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  vendor_id UUID REFERENCES public.vendors(id) ON DELETE RESTRICT,
  vendor_slug_snapshot TEXT NOT NULL,
  vendor_name_snapshot TEXT NOT NULL,
  session_token_hash TEXT,
  category public.report_category NOT NULL,
  severity TEXT NOT NULL DEFAULT 'normal' CHECK (severity IN ('normal', 'high', 'critical_p0')),
  summary TEXT NOT NULL CHECK (char_length(trim(summary)) >= 5),
  suggested_location_note TEXT,
  status public.report_status NOT NULL DEFAULT 'pending_review',
  moderator_id UUID REFERENCES public.admin_profiles(id) ON DELETE SET NULL,
  moderation_reason TEXT,
  moderated_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_community_reports_status ON public.community_reports(status, created_at DESC);

-- 15. Fair Discovery Exposure Events (Idempotent per session + mode + event_type + vendor)
CREATE TABLE IF NOT EXISTS public.exposure_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id TEXT NOT NULL,
  mode TEXT NOT NULL CHECK (mode IN ('food', 'surprise')),
  event_type public.exposure_event_type NOT NULL,
  vendor_id UUID NOT NULL REFERENCES public.vendors(id) ON DELETE RESTRICT,
  data_mode TEXT NOT NULL DEFAULT 'production' CHECK (data_mode IN ('demo', 'internal_preview', 'production')),
  idempotency_key TEXT NOT NULL UNIQUE,
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (data_mode, session_id, mode, event_type, vendor_id)
);

CREATE INDEX IF NOT EXISTS idx_exposure_events_window ON public.exposure_events(vendor_id, mode, event_type, occurred_at DESC);

-- 16. Append-Only Audit Logs (No UPDATE / DELETE allowed)
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id UUID REFERENCES public.admin_profiles(id) ON DELETE RESTRICT,
  actor_email TEXT NOT NULL,
  actor_role TEXT NOT NULL,
  action TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_id TEXT NOT NULL,
  outcome TEXT NOT NULL CHECK (outcome IN ('success', 'denied', 'failed')),
  reason TEXT,
  changes_summary JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON public.audit_logs(created_at DESC);

CREATE OR REPLACE FUNCTION public.prevent_audit_log_mutation()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'audit_logs is append-only; UPDATE and DELETE are forbidden';
END;
$$;

DROP TRIGGER IF EXISTS trg_audit_logs_immutable ON public.audit_logs;
CREATE TRIGGER trg_audit_logs_immutable
  BEFORE UPDATE OR DELETE ON public.audit_logs
  FOR EACH ROW EXECUTE FUNCTION public.prevent_audit_log_mutation();

-- Automatic PostGIS geography sync trigger for vendor_locations
CREATE OR REPLACE FUNCTION public.sync_vendor_location_geom()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.lat IS NOT NULL AND NEW.lng IS NOT NULL THEN
    -- GeoJSON / PostGIS order is strictly (longitude, latitude) in WGS84 SRID 4326
    NEW.geom := ST_SetSRID(ST_MakePoint(NEW.lng, NEW.lat), 4326)::geography;
  ELSE
    NEW.geom := NULL;
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_vendor_location_geom ON public.vendor_locations;
CREATE TRIGGER trg_sync_vendor_location_geom
  BEFORE INSERT OR UPDATE OF lat, lng ON public.vendor_locations
  FOR EACH ROW EXECUTE FUNCTION public.sync_vendor_location_geom();
