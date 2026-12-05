-- =============================================================================
-- Migration 0007: Candidate Location Enrichments (Demo Real-World Map V4.0 / D38)
-- =============================================================================
-- Additive PostgreSQL/Supabase-compatible schema for storing online reference
-- location enrichment strictly separated from `vendor_locations.verified_point`
-- and the 10-point Publication Gate.
--
-- NOTE: Prepared for future Remote Supabase sync (Gate 5.1 remains UNAPPROVED
-- and deferred per Product Owner scope adjustment V4.0).
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.candidate_location_enrichments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  candidate_vendor_id UUID NOT NULL UNIQUE REFERENCES public.candidate_vendors(id) ON DELETE CASCADE,
  vendor_id TEXT NOT NULL UNIQUE,
  original_address TEXT NOT NULL DEFAULT '',
  normalized_address TEXT NOT NULL DEFAULT '',
  latitude DOUBLE PRECISION CHECK (latitude IS NULL OR (latitude >= -90 AND latitude <= 90)),
  longitude DOUBLE PRECISION CHECK (longitude IS NULL OR (longitude >= -180 AND longitude <= 180)),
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
  matched_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_checked_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  review_status TEXT NOT NULL DEFAULT 'unresolved' CHECK (
    review_status IN ('auto_matched', 'confirmed', 'needs_review', 'revoked', 'unresolved')
  ),
  review_notes TEXT NOT NULL DEFAULT '',
  -- Hard DB constraint: online enrichment can NEVER assert field verification
  field_verified BOOLEAN NOT NULL DEFAULT FALSE CHECK (field_verified = FALSE),
  map_display_allowed BOOLEAN NOT NULL DEFAULT FALSE,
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
  updated_by UUID REFERENCES public.admin_profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK ((latitude IS NULL AND longitude IS NULL) OR (latitude IS NOT NULL AND longitude IS NOT NULL)),
  CHECK (latitude IS NULL OR NOT (ABS(latitude) < 0.05 AND ABS(longitude) < 0.05)),
  CHECK (
    map_display_allowed = FALSE
    OR (
      latitude IS NOT NULL
      AND longitude IS NOT NULL
      AND location_match_level <> 'level_d_unresolved_or_review_required'
      AND review_status <> 'revoked'
      AND source_license IN ('ODbL-1.0', 'internal_owner_verified_reference')
    )
  )
);

CREATE INDEX IF NOT EXISTS idx_candidate_location_enrichments_level
  ON public.candidate_location_enrichments (location_match_level);

CREATE INDEX IF NOT EXISTS idx_candidate_location_enrichments_review
  ON public.candidate_location_enrichments (review_status);

ALTER TABLE public.candidate_location_enrichments ENABLE ROW LEVEL SECURITY;

-- Strict internal-only RLS: anonymous public users can NEVER read candidate enrichments
DROP POLICY IF EXISTS "candidate_location_enrichments_internal_read"
  ON public.candidate_location_enrichments;
CREATE POLICY "candidate_location_enrichments_internal_read"
  ON public.candidate_location_enrichments
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.admin_profiles ap
      WHERE ap.id = auth.uid() AND ap.is_active = TRUE
    )
  );

DROP POLICY IF EXISTS "candidate_location_enrichments_editor_write"
  ON public.candidate_location_enrichments;
CREATE POLICY "candidate_location_enrichments_editor_write"
  ON public.candidate_location_enrichments
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.admin_profiles ap
      WHERE ap.id = auth.uid()
        AND ap.is_active = TRUE
        AND ap.role IN ('owner', 'admin', 'editor', 'verifier')
    )
  )
  WITH CHECK (
    field_verified = FALSE
    AND EXISTS (
      SELECT 1 FROM public.admin_profiles ap
      WHERE ap.id = auth.uid()
        AND ap.is_active = TRUE
        AND ap.role IN ('owner', 'admin', 'editor', 'verifier')
    )
  );
