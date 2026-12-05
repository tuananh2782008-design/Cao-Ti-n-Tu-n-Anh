-- ============================================================================
-- GÓC ĂN NGON — Phase 5 Gate 5.1 V3.6 Migration 0006:
-- 1. P1 Fix: Exposure Events Foreign Key separation for Internal Preview
--    (candidate_vendor_id vs vendor_id with strict XOR CHECK + partial unique indexes)
-- 2. P1 Fix: Post-Publication Continuous Validation across all 6 revocation
--    conditions enforced continuously in View & RLS policies on every read.
--
-- Additive & idempotent. Zero fake vendors, zero auto-promotion, zero changes
-- to Fair Discovery formula or Business Rules.
-- ============================================================================

-- ============================================================================
-- PART 1: EXPOSURE EVENTS FK SEPARATION (PRODUCTION vs INTERNAL PREVIEW)
-- ============================================================================

ALTER TABLE public.exposure_events
  ALTER COLUMN vendor_id DROP NOT NULL;

ALTER TABLE public.exposure_events
  ADD COLUMN IF NOT EXISTS candidate_vendor_id UUID REFERENCES public.candidate_vendors(id) ON DELETE RESTRICT;

-- Drop legacy composite unique constraint that required vendor_id NOT NULL
ALTER TABLE public.exposure_events
  DROP CONSTRAINT IF EXISTS exposure_events_data_mode_session_id_mode_event_type_vendor_id_key;

ALTER TABLE public.exposure_events
  DROP CONSTRAINT IF EXISTS chk_exposure_target_by_mode;

ALTER TABLE public.exposure_events
  ADD CONSTRAINT chk_exposure_target_by_mode CHECK (
    (data_mode = 'production' AND vendor_id IS NOT NULL AND candidate_vendor_id IS NULL)
    OR (data_mode = 'internal_preview' AND candidate_vendor_id IS NOT NULL AND vendor_id IS NULL)
    OR (
      data_mode = 'demo'
      AND (
        (vendor_id IS NOT NULL AND candidate_vendor_id IS NULL)
        OR (vendor_id IS NULL AND candidate_vendor_id IS NOT NULL)
      )
    )
  );

CREATE UNIQUE INDEX IF NOT EXISTS uq_exposure_events_vendor_target
  ON public.exposure_events (data_mode, session_id, mode, event_type, vendor_id)
  WHERE vendor_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_exposure_events_candidate_target
  ON public.exposure_events (data_mode, session_id, mode, event_type, candidate_vendor_id)
  WHERE candidate_vendor_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_exposure_events_candidate_mode
  ON public.exposure_events (candidate_vendor_id, data_mode, mode, occurred_at DESC)
  WHERE candidate_vendor_id IS NOT NULL;

-- ============================================================================
-- PART 2: POST-PUBLICATION CONTINUOUS VALIDATION (ALL 6 REVOCATION CHECKS)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.is_vendor_currently_publicly_eligible(p_vendor_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.vendors v
    WHERE v.id = p_vendor_id
      -- 1. Published, not suspended/rejected/archived, no blocking flag, clear screening, non-demo
      AND v.status = 'published'
      AND v.blocking_flag = false
      AND v.screening_status = 'clear'
      AND v.is_demo = false
      -- 2. Verification active & not expired (both vendor window and active verification_record)
      AND v.verified_at IS NOT NULL
      AND v.expires_at IS NOT NULL
      AND now() >= v.verified_at
      AND now() < v.expires_at
      AND EXISTS (
        SELECT 1
        FROM public.verification_records vr
        WHERE vr.vendor_id = v.id
          AND vr.outcome = 'verified'
          AND vr.next_review_due_at > now()
      )
      -- 3. Active, non-revoked, non-expired publication consent (profile + location)
      AND public.has_active_publication_consent(v.id)
      -- 4. At least 1 active, public-approved location remains
      AND EXISTS (
        SELECT 1
        FROM public.vendor_locations vl
        WHERE vl.vendor_id = v.id
          AND vl.is_active = true
          AND vl.is_public_approved = true
      )
      -- 5. Zero unverified or revoked public_approved media
      AND NOT EXISTS (
        SELECT 1
        FROM public.vendor_media vm
        WHERE vm.vendor_id = v.id
          AND vm.visibility = 'public_approved'
          AND (vm.rights_verified = false OR vm.revoked_at IS NOT NULL)
      )
      -- 6. Zero unresolved duplicate_review candidate link
      AND (
        v.candidate_vendor_id IS NULL
        OR NOT EXISTS (
          SELECT 1
          FROM public.candidate_vendors cv
          WHERE cv.id = v.candidate_vendor_id
            AND cv.candidate_status = 'duplicate_review'
        )
      )
  );
$$;

REVOKE ALL ON FUNCTION public.is_vendor_currently_publicly_eligible(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_vendor_currently_publicly_eligible(UUID) TO anon, authenticated;

-- Update safe public projection view to continuously enforce all 6 checks on every read
CREATE OR REPLACE VIEW public.public_published_vendors AS
SELECT
  v.id,
  v.slug,
  v.name,
  v.vendor_type,
  v.description,
  v.must_try_dish,
  v.taste_profile,
  v.parking_label,
  v.takeaway,
  v.dine_in,
  v.service_minutes,
  v.is_demo,
  v.verified_at,
  v.expires_at,
  v.published_at
FROM public.vendors v
WHERE public.is_vendor_currently_publicly_eligible(v.id);

GRANT SELECT ON public.public_published_vendors TO anon, authenticated;

-- Refresh public SELECT RLS policies so direct table reads immediately honor post-publication revocations
DROP POLICY IF EXISTS vendors_public_published_read ON public.vendors;
CREATE POLICY vendors_public_published_read ON public.vendors
  FOR SELECT TO anon, authenticated
  USING (public.is_vendor_currently_publicly_eligible(id));

DROP POLICY IF EXISTS vendor_categories_public_read ON public.vendor_categories;
CREATE POLICY vendor_categories_public_read ON public.vendor_categories
  FOR SELECT TO anon, authenticated
  USING (public.is_vendor_currently_publicly_eligible(vendor_id));

DROP POLICY IF EXISTS vendor_locations_public_read ON public.vendor_locations;
CREATE POLICY vendor_locations_public_read ON public.vendor_locations
  FOR SELECT TO anon, authenticated
  USING (
    is_active = true
    AND is_public_approved = true
    AND public.is_vendor_currently_publicly_eligible(vendor_id)
  );

DROP POLICY IF EXISTS menu_items_public_read ON public.menu_items;
CREATE POLICY menu_items_public_read ON public.menu_items
  FOR SELECT TO anon, authenticated
  USING (
    is_available = true
    AND public.is_vendor_currently_publicly_eligible(vendor_id)
  );

DROP POLICY IF EXISTS vendor_schedules_public_read ON public.vendor_schedules;
CREATE POLICY vendor_schedules_public_read ON public.vendor_schedules
  FOR SELECT TO anon, authenticated
  USING (
    is_active = true
    AND EXISTS (
      SELECT 1
      FROM public.vendor_locations vl
      WHERE vl.id = location_id
        AND vl.is_active = true
        AND vl.is_public_approved = true
        AND public.is_vendor_currently_publicly_eligible(vl.vendor_id)
    )
  );

DROP POLICY IF EXISTS vendor_media_public_read ON public.vendor_media;
CREATE POLICY vendor_media_public_read ON public.vendor_media
  FOR SELECT TO anon, authenticated
  USING (
    visibility = 'public_approved'
    AND rights_verified = true
    AND revoked_at IS NULL
    AND public.is_vendor_currently_publicly_eligible(vendor_id)
  );

DROP POLICY IF EXISTS local_stories_public_read ON public.local_stories;
CREATE POLICY local_stories_public_read ON public.local_stories
  FOR SELECT TO anon, authenticated
  USING (
    is_approved = true
    AND public.is_vendor_currently_publicly_eligible(vendor_id)
  );

-- ============================================================================
-- PART 3: CONTROLLED EXPOSURE RPC FOR INTERNAL PREVIEW (AUTHORIZED STAFF ONLY)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.record_exposure_event(
  p_session_id TEXT,
  p_mode TEXT,
  p_event_type public.exposure_event_type,
  p_vendor_id UUID
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_key TEXT;
  v_vendor_public BOOLEAN;
BEGIN
  IF p_session_id IS NULL OR char_length(trim(p_session_id)) < 6 THEN
    RAISE EXCEPTION 'Invalid session_id';
  END IF;
  IF p_mode NOT IN ('food', 'surprise') THEN
    RAISE EXCEPTION 'Invalid mode';
  END IF;

  SELECT public.is_vendor_currently_publicly_eligible(p_vendor_id) INTO v_vendor_public;
  IF NOT COALESCE(v_vendor_public, false) THEN
    RETURN false;
  END IF;

  v_key := 'production::' || trim(p_session_id) || '::' || p_mode || '::' || p_event_type::text || '::' || p_vendor_id::text;

  INSERT INTO public.exposure_events (
    session_id, mode, event_type, vendor_id, candidate_vendor_id, data_mode, idempotency_key
  )
  VALUES (
    trim(p_session_id), p_mode, p_event_type, p_vendor_id, NULL, 'production', v_key
  )
  ON CONFLICT (idempotency_key) DO NOTHING;

  RETURN true;
END;
$$;

CREATE OR REPLACE FUNCTION public.record_internal_preview_exposure_event(
  p_session_id TEXT,
  p_mode TEXT,
  p_event_type public.exposure_event_type,
  p_candidate_vendor_id UUID
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_key TEXT;
  v_candidate_active BOOLEAN;
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.has_admin_role(
    ARRAY['owner','admin','editor','verifier','moderator','viewer']::public.admin_role[]
  ) THEN
    RAISE EXCEPTION 'INTERNAL_PREVIEW_ROLE_DENIED: authorized internal role required';
  END IF;

  IF p_session_id IS NULL OR char_length(trim(p_session_id)) < 4 THEN
    RAISE EXCEPTION 'Invalid session_id';
  END IF;
  IF p_mode NOT IN ('food', 'surprise') THEN
    RAISE EXCEPTION 'Invalid mode';
  END IF;

  SELECT EXISTS (
    SELECT 1
    FROM public.candidate_vendors cv
    WHERE cv.id = p_candidate_vendor_id
      AND cv.candidate_status NOT IN ('rejected', 'archived')
  ) INTO v_candidate_active;

  IF NOT COALESCE(v_candidate_active, false) THEN
    RETURN false;
  END IF;

  v_key := 'internal_preview::' || trim(p_session_id) || '::' || p_mode || '::' || p_event_type::text || '::' || p_candidate_vendor_id::text;

  INSERT INTO public.exposure_events (
    session_id, mode, event_type, vendor_id, candidate_vendor_id, data_mode, idempotency_key
  )
  VALUES (
    trim(p_session_id), p_mode, p_event_type, NULL, p_candidate_vendor_id, 'internal_preview', v_key
  )
  ON CONFLICT (idempotency_key) DO NOTHING;

  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.record_exposure_event(TEXT, TEXT, public.exposure_event_type, UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.record_exposure_event(TEXT, TEXT, public.exposure_event_type, UUID) TO anon, authenticated;

REVOKE ALL ON FUNCTION public.record_internal_preview_exposure_event(TEXT, TEXT, public.exposure_event_type, UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.record_internal_preview_exposure_event(TEXT, TEXT, public.exposure_event_type, UUID) TO authenticated;
