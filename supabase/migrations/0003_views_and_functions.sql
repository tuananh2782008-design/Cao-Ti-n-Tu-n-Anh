-- ============================================================================
-- GÓC ĂN NGON — Phase 5A Migration 0003: Safe Public Views, Publication Gate
-- & Controlled RPC Functions (SECURITY DEFINER with strict role & input guards)
-- ============================================================================

-- 1. RBAC Helper for RLS Policies (evaluates current auth.uid() active roles)
CREATE OR REPLACE FUNCTION public.has_admin_role(allowed_roles public.admin_role[])
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.admin_profiles ap
    JOIN public.role_assignments ra ON ra.admin_profile_id = ap.id
    WHERE ap.auth_user_id = auth.uid()
      AND ap.is_active = true
      AND ra.revoked_at IS NULL
      AND ra.role = ANY(allowed_roles)
  );
$$;

-- 1B. Active Publication Consent Helper (SECURITY DEFINER so anon RLS on vendors can enforce consent)
CREATE OR REPLACE FUNCTION public.has_active_publication_consent(p_vendor_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.vendor_consents vc
    WHERE vc.vendor_id = p_vendor_id
      AND vc.scope_profile = true
      AND vc.scope_location = true
      AND vc.revoked_at IS NULL
      AND vc.expires_at > now()
  );
$$;

-- 2. Backend Publication Gate Evaluator (Section 29 / Phase 5 V3.5 — enforced at DB layer)
CREATE OR REPLACE FUNCTION public.evaluate_vendor_publication_gate(p_vendor_id UUID)
RETURNS TABLE (
  eligible BOOLEAN,
  failed_checks TEXT[]
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_rec public.vendors%ROWTYPE;
  v_has_consent BOOLEAN;
  v_has_location BOOLEAN;
  v_has_verification BOOLEAN;
  v_has_menu BOOLEAN;
  v_has_unresolved_duplicate BOOLEAN := false;
  v_has_unverified_public_media BOOLEAN := false;
  v_failures TEXT[] := '{}';
BEGIN
  SELECT * INTO v_rec FROM public.vendors WHERE id = p_vendor_id;
  IF NOT FOUND THEN
    RETURN QUERY SELECT false, ARRAY['VENDOR_NOT_FOUND'];
    RETURN;
  END IF;

  IF v_rec.blocking_flag THEN
    v_failures := array_append(v_failures, 'BLOCKING_FLAG_ACTIVE');
  END IF;

  IF v_rec.screening_status <> 'clear' THEN
    v_failures := array_append(v_failures, 'SCREENING_NOT_CLEAR');
  END IF;

  IF v_rec.status IN ('suspended', 'rejected', 'archived') THEN
    v_failures := array_append(v_failures, 'STATUS_SUSPENDED_OR_REJECTED');
  END IF;

  IF v_rec.verified_at IS NULL OR v_rec.expires_at IS NULL OR now() >= v_rec.expires_at THEN
    v_failures := array_append(v_failures, 'VERIFICATION_MISSING_OR_EXPIRED');
  END IF;

  IF v_rec.candidate_vendor_id IS NOT NULL THEN
    SELECT EXISTS (
      SELECT 1 FROM public.candidate_vendors cv
      WHERE cv.id = v_rec.candidate_vendor_id
        AND cv.candidate_status = 'duplicate_review'
    ) INTO v_has_unresolved_duplicate;

    IF v_has_unresolved_duplicate THEN
      v_failures := array_append(v_failures, 'UNRESOLVED_DUPLICATE_CANDIDATE');
    END IF;
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.verification_records vr
    WHERE vr.vendor_id = p_vendor_id
      AND vr.outcome = 'verified'
      AND vr.next_review_due_at > now()
  ) INTO v_has_verification;

  IF NOT v_has_verification THEN
    v_failures := array_append(v_failures, 'NO_ACTIVE_VERIFICATION_RECORD');
  END IF;

  SELECT public.has_active_publication_consent(p_vendor_id) INTO v_has_consent;

  IF NOT v_has_consent THEN
    v_failures := array_append(v_failures, 'NO_ACTIVE_PUBLICATION_CONSENT');
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.vendor_locations vl
    WHERE vl.vendor_id = p_vendor_id
      AND vl.is_active = true
      AND vl.is_public_approved = true
  ) INTO v_has_location;

  IF NOT v_has_location THEN
    v_failures := array_append(v_failures, 'NO_APPROVED_PUBLIC_LOCATION');
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.menu_items mi
    WHERE mi.vendor_id = p_vendor_id
      AND mi.is_available = true
  ) INTO v_has_menu;

  IF NOT v_has_menu THEN
    v_failures := array_append(v_failures, 'NO_AVAILABLE_MENU_ITEM');
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.vendor_media vm
    WHERE vm.vendor_id = p_vendor_id
      AND vm.visibility = 'public_approved'
      AND (vm.rights_verified = false OR vm.revoked_at IS NOT NULL)
  ) INTO v_has_unverified_public_media;

  IF v_has_unverified_public_media THEN
    v_failures := array_append(v_failures, 'UNVERIFIED_OR_REVOKED_PUBLIC_MEDIA');
  END IF;

  RETURN QUERY SELECT (array_length(v_failures, 1) IS NULL), v_failures;
END;
$$;

-- 2B. Unbypassable DB-layer Publication Gate Trigger (blocks direct status='published' override)
CREATE OR REPLACE FUNCTION public.enforce_vendor_publication_gate()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_eligible BOOLEAN;
  v_failed TEXT[];
BEGIN
  IF NEW.status = 'published' AND (TG_OP = 'INSERT' OR OLD.status IS DISTINCT FROM 'published') THEN
    -- When called by an authenticated JWT session (PostgREST), require owner or admin role
    IF auth.uid() IS NOT NULL AND NOT public.has_admin_role(ARRAY['owner','admin']::public.admin_role[]) THEN
      RAISE EXCEPTION 'PUBLICATION_ROLE_DENIED: only owner or admin may publish vendors';
    END IF;

    SELECT eligible, failed_checks INTO v_eligible, v_failed
    FROM public.evaluate_vendor_publication_gate(NEW.id);

    IF NOT COALESCE(v_eligible, false) THEN
      RAISE EXCEPTION 'PUBLICATION_GATE_FAILED: %', array_to_string(COALESCE(v_failed, ARRAY['UNKNOWN']), ', ');
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_vendor_publication_gate ON public.vendors;
CREATE TRIGGER trg_enforce_vendor_publication_gate
  BEFORE INSERT OR UPDATE OF status ON public.vendors
  FOR EACH ROW EXECUTE FUNCTION public.enforce_vendor_publication_gate();

-- 3. Safe Public Projections (NEVER exposes consents, surveys, private notes, or candidates)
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
WHERE v.status = 'published'
  AND v.blocking_flag = false
  AND v.screening_status = 'clear'
  AND v.verified_at IS NOT NULL
  AND v.expires_at IS NOT NULL
  AND now() >= v.verified_at
  AND now() < v.expires_at
  AND public.has_active_publication_consent(v.id);

GRANT SELECT ON public.public_published_vendors TO anon, authenticated;

-- 4. Idempotent Public Exposure Event Recorder (Prevents arbitrary client exposure manipulation)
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

  SELECT EXISTS (
    SELECT 1 FROM public.public_published_vendors WHERE id = p_vendor_id
  ) INTO v_vendor_public;

  IF NOT v_vendor_public THEN
    RETURN false;
  END IF;

  v_key := trim(p_session_id) || '::' || p_mode || '::' || p_event_type::text || '::' || p_vendor_id::text;

  INSERT INTO public.exposure_events (
    session_id, mode, event_type, vendor_id, data_mode, idempotency_key
  )
  VALUES (
    trim(p_session_id), p_mode, p_event_type, p_vendor_id, 'production', v_key
  )
  ON CONFLICT (idempotency_key) DO NOTHING;

  RETURN true;
END;
$$;

-- 5. Spatial Bounds Query for Published Verified Locations (WGS84 lon/lat)
CREATE OR REPLACE FUNCTION public.search_published_locations_in_bounds(
  p_west DOUBLE PRECISION,
  p_south DOUBLE PRECISION,
  p_east DOUBLE PRECISION,
  p_north DOUBLE PRECISION,
  p_ref_lat DOUBLE PRECISION DEFAULT 10.80586,
  p_ref_lng DOUBLE PRECISION DEFAULT 106.71265
)
RETURNS TABLE (
  location_id UUID,
  vendor_id UUID,
  vendor_slug TEXT,
  vendor_name TEXT,
  location_label TEXT,
  address_text TEXT,
  landmark_hint TEXT,
  precision_level public.location_precision,
  lat DOUBLE PRECISION,
  lng DOUBLE PRECISION,
  straight_line_meters INTEGER
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    vl.id AS location_id,
    v.id AS vendor_id,
    v.slug AS vendor_slug,
    v.name AS vendor_name,
    vl.location_label,
    vl.address_text,
    vl.landmark_hint,
    vl.precision_level,
    vl.lat,
    vl.lng,
    ROUND(
      ST_Distance(
        vl.geom,
        ST_SetSRID(ST_MakePoint(p_ref_lng, p_ref_lat), 4326)::geography
      )
    )::INTEGER AS straight_line_meters
  FROM public.vendor_locations vl
  JOIN public.public_published_vendors v ON v.id = vl.vendor_id
  WHERE vl.is_active = true
    AND vl.is_public_approved = true
    AND vl.geom IS NOT NULL
    AND ST_Intersects(
      vl.geom::geometry,
      ST_MakeEnvelope(p_west, p_south, p_east, p_north, 4326)
    )
  ORDER BY straight_line_meters ASC;
$$;

REVOKE ALL ON FUNCTION public.has_active_publication_consent(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.has_active_publication_consent(UUID) TO anon, authenticated;

REVOKE ALL ON FUNCTION public.evaluate_vendor_publication_gate(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.evaluate_vendor_publication_gate(UUID) TO authenticated;

REVOKE ALL ON FUNCTION public.record_exposure_event(TEXT, TEXT, public.exposure_event_type, UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.record_exposure_event(TEXT, TEXT, public.exposure_event_type, UUID) TO anon, authenticated;

REVOKE ALL ON FUNCTION public.search_published_locations_in_bounds(DOUBLE PRECISION, DOUBLE PRECISION, DOUBLE PRECISION, DOUBLE PRECISION, DOUBLE PRECISION, DOUBLE PRECISION) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.search_published_locations_in_bounds(DOUBLE PRECISION, DOUBLE PRECISION, DOUBLE PRECISION, DOUBLE PRECISION, DOUBLE PRECISION, DOUBLE PRECISION) TO anon, authenticated;
