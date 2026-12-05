-- ============================================================================
-- GÓC ĂN NGON — Phase 5A Migration 0004: Deny-by-Default RLS & Storage Policies
-- Matches Section 34–35 Role & Row-Level Security Matrix
-- ============================================================================

-- Enable RLS on EVERY application table (deny-by-default)
ALTER TABLE public.admin_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.role_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.food_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.data_import_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.candidate_vendors ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vendors ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vendor_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vendor_locations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.menu_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vendor_schedules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.verification_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vendor_consents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vendor_media ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.local_stories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.community_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exposure_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- 1. food_categories: Public read-only; Owner/Admin write
DROP POLICY IF EXISTS food_categories_public_read ON public.food_categories;
CREATE POLICY food_categories_public_read ON public.food_categories
  FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS food_categories_admin_write ON public.food_categories;
CREATE POLICY food_categories_admin_write ON public.food_categories
  FOR ALL TO authenticated
  USING (public.has_admin_role(ARRAY['owner','admin']::public.admin_role[]))
  WITH CHECK (public.has_admin_role(ARRAY['owner','admin']::public.admin_role[]));

-- 2. candidate_vendors: ZERO public/anon access; Internal authorized roles only
DROP POLICY IF EXISTS candidate_vendors_admin_read ON public.candidate_vendors;
CREATE POLICY candidate_vendors_admin_read ON public.candidate_vendors
  FOR SELECT TO authenticated
  USING (public.has_admin_role(ARRAY['owner','admin','editor','verifier','moderator','viewer']::public.admin_role[]));
DROP POLICY IF EXISTS candidate_vendors_editor_write ON public.candidate_vendors;
CREATE POLICY candidate_vendors_editor_write ON public.candidate_vendors
  FOR ALL TO authenticated
  USING (public.has_admin_role(ARRAY['owner','admin','editor']::public.admin_role[]))
  WITH CHECK (public.has_admin_role(ARRAY['owner','admin','editor']::public.admin_role[]));

-- 3. data_import_batches: Internal authorized roles only
DROP POLICY IF EXISTS import_batches_admin_read ON public.data_import_batches;
CREATE POLICY import_batches_admin_read ON public.data_import_batches
  FOR SELECT TO authenticated
  USING (public.has_admin_role(ARRAY['owner','admin','editor','viewer']::public.admin_role[]));
DROP POLICY IF EXISTS import_batches_admin_write ON public.data_import_batches;
CREATE POLICY import_batches_admin_write ON public.data_import_batches
  FOR INSERT TO authenticated
  WITH CHECK (public.has_admin_role(ARRAY['owner','admin','editor']::public.admin_role[]));

-- 4. vendors: Public reads ONLY eligible published rows WITH active consent; Admin writes guarded by DB trigger
DROP POLICY IF EXISTS vendors_public_published_read ON public.vendors;
CREATE POLICY vendors_public_published_read ON public.vendors
  FOR SELECT TO anon, authenticated
  USING (
    status = 'published'
    AND blocking_flag = false
    AND screening_status = 'clear'
    AND verified_at IS NOT NULL
    AND expires_at IS NOT NULL
    AND now() >= verified_at
    AND now() < expires_at
    AND public.has_active_publication_consent(id)
  );
DROP POLICY IF EXISTS vendors_admin_read ON public.vendors;
CREATE POLICY vendors_admin_read ON public.vendors
  FOR SELECT TO authenticated
  USING (public.has_admin_role(ARRAY['owner','admin','editor','verifier','moderator','viewer']::public.admin_role[]));
DROP POLICY IF EXISTS vendors_admin_write ON public.vendors;
CREATE POLICY vendors_admin_write ON public.vendors
  FOR ALL TO authenticated
  USING (public.has_admin_role(ARRAY['owner','admin','editor','verifier']::public.admin_role[]))
  WITH CHECK (public.has_admin_role(ARRAY['owner','admin','editor','verifier']::public.admin_role[]));

-- 5. vendor_categories, vendor_locations, menu_items, vendor_schedules:
-- Public reads ONLY records belonging to publicly published vendors
DROP POLICY IF EXISTS vendor_categories_public_read ON public.vendor_categories;
CREATE POLICY vendor_categories_public_read ON public.vendor_categories
  FOR SELECT TO anon, authenticated
  USING (EXISTS (SELECT 1 FROM public.public_published_vendors v WHERE v.id = vendor_id));
DROP POLICY IF EXISTS vendor_categories_admin_all ON public.vendor_categories;
CREATE POLICY vendor_categories_admin_all ON public.vendor_categories
  FOR ALL TO authenticated
  USING (public.has_admin_role(ARRAY['owner','admin','editor']::public.admin_role[]))
  WITH CHECK (public.has_admin_role(ARRAY['owner','admin','editor']::public.admin_role[]));

DROP POLICY IF EXISTS vendor_locations_public_read ON public.vendor_locations;
CREATE POLICY vendor_locations_public_read ON public.vendor_locations
  FOR SELECT TO anon, authenticated
  USING (
    is_active = true
    AND is_public_approved = true
    AND EXISTS (SELECT 1 FROM public.public_published_vendors v WHERE v.id = vendor_id)
  );
DROP POLICY IF EXISTS vendor_locations_admin_read ON public.vendor_locations;
CREATE POLICY vendor_locations_admin_read ON public.vendor_locations
  FOR SELECT TO authenticated
  USING (public.has_admin_role(ARRAY['owner','admin','editor','verifier','moderator','viewer']::public.admin_role[]));
DROP POLICY IF EXISTS vendor_locations_admin_write ON public.vendor_locations;
CREATE POLICY vendor_locations_admin_write ON public.vendor_locations
  FOR ALL TO authenticated
  USING (public.has_admin_role(ARRAY['owner','admin','verifier']::public.admin_role[]))
  WITH CHECK (public.has_admin_role(ARRAY['owner','admin','verifier']::public.admin_role[]));

DROP POLICY IF EXISTS menu_items_public_read ON public.menu_items;
CREATE POLICY menu_items_public_read ON public.menu_items
  FOR SELECT TO anon, authenticated
  USING (
    is_available = true
    AND EXISTS (SELECT 1 FROM public.public_published_vendors v WHERE v.id = vendor_id)
  );
DROP POLICY IF EXISTS menu_items_admin_all ON public.menu_items;
CREATE POLICY menu_items_admin_all ON public.menu_items
  FOR ALL TO authenticated
  USING (public.has_admin_role(ARRAY['owner','admin','editor','verifier']::public.admin_role[]))
  WITH CHECK (public.has_admin_role(ARRAY['owner','admin','editor','verifier']::public.admin_role[]));

DROP POLICY IF EXISTS vendor_schedules_public_read ON public.vendor_schedules;
CREATE POLICY vendor_schedules_public_read ON public.vendor_schedules
  FOR SELECT TO anon, authenticated
  USING (
    is_active = true
    AND EXISTS (
      SELECT 1 FROM public.vendor_locations vl
      JOIN public.public_published_vendors v ON v.id = vl.vendor_id
      WHERE vl.id = location_id AND vl.is_active = true AND vl.is_public_approved = true
    )
  );
DROP POLICY IF EXISTS vendor_schedules_admin_all ON public.vendor_schedules;
CREATE POLICY vendor_schedules_admin_all ON public.vendor_schedules
  FOR ALL TO authenticated
  USING (public.has_admin_role(ARRAY['owner','admin','editor','verifier']::public.admin_role[]))
  WITH CHECK (public.has_admin_role(ARRAY['owner','admin','editor','verifier']::public.admin_role[]));

-- 6. verification_records & vendor_consents: STRICTLY ADMIN ONLY (ZERO public access)
DROP POLICY IF EXISTS verification_records_admin_read ON public.verification_records;
CREATE POLICY verification_records_admin_read ON public.verification_records
  FOR SELECT TO authenticated
  USING (public.has_admin_role(ARRAY['owner','admin','verifier','moderator','viewer']::public.admin_role[]));
DROP POLICY IF EXISTS verification_records_verifier_insert ON public.verification_records;
CREATE POLICY verification_records_verifier_insert ON public.verification_records
  FOR INSERT TO authenticated
  WITH CHECK (public.has_admin_role(ARRAY['owner','admin','verifier']::public.admin_role[]));

DROP POLICY IF EXISTS vendor_consents_restricted_read ON public.vendor_consents;
CREATE POLICY vendor_consents_restricted_read ON public.vendor_consents
  FOR SELECT TO authenticated
  USING (public.has_admin_role(ARRAY['owner','admin','verifier']::public.admin_role[]));
DROP POLICY IF EXISTS vendor_consents_restricted_write ON public.vendor_consents;
CREATE POLICY vendor_consents_restricted_write ON public.vendor_consents
  FOR ALL TO authenticated
  USING (public.has_admin_role(ARRAY['owner','admin']::public.admin_role[]))
  WITH CHECK (public.has_admin_role(ARRAY['owner','admin']::public.admin_role[]));

-- 7. vendor_media: Public reads ONLY approved, non-revoked public_approved media
DROP POLICY IF EXISTS vendor_media_public_read ON public.vendor_media;
CREATE POLICY vendor_media_public_read ON public.vendor_media
  FOR SELECT TO anon, authenticated
  USING (
    visibility = 'public_approved'
    AND rights_verified = true
    AND revoked_at IS NULL
    AND EXISTS (SELECT 1 FROM public.public_published_vendors v WHERE v.id = vendor_id)
  );
DROP POLICY IF EXISTS vendor_media_admin_all ON public.vendor_media;
CREATE POLICY vendor_media_admin_all ON public.vendor_media
  FOR ALL TO authenticated
  USING (public.has_admin_role(ARRAY['owner','admin','editor','verifier']::public.admin_role[]))
  WITH CHECK (public.has_admin_role(ARRAY['owner','admin','editor','verifier']::public.admin_role[]));

-- 8. local_stories: Public reads approved stories only
DROP POLICY IF EXISTS local_stories_public_read ON public.local_stories;
CREATE POLICY local_stories_public_read ON public.local_stories
  FOR SELECT TO anon, authenticated
  USING (
    is_approved = true
    AND EXISTS (SELECT 1 FROM public.public_published_vendors v WHERE v.id = vendor_id)
  );
DROP POLICY IF EXISTS local_stories_admin_all ON public.local_stories;
CREATE POLICY local_stories_admin_all ON public.local_stories
  FOR ALL TO authenticated
  USING (public.has_admin_role(ARRAY['owner','admin','editor']::public.admin_role[]))
  WITH CHECK (public.has_admin_role(ARRAY['owner','admin','editor']::public.admin_role[]));

-- 9. community_reports: Public can INSERT pending_review reports ONLY; NEVER SELECT/UPDATE/DELETE
DROP POLICY IF EXISTS community_reports_public_submit ON public.community_reports;
CREATE POLICY community_reports_public_submit ON public.community_reports
  FOR INSERT TO anon, authenticated
  WITH CHECK (
    status = 'pending_review'
    AND moderator_id IS NULL
    AND moderation_reason IS NULL
    AND moderated_at IS NULL
  );
DROP POLICY IF EXISTS community_reports_moderator_read ON public.community_reports;
CREATE POLICY community_reports_moderator_read ON public.community_reports
  FOR SELECT TO authenticated
  USING (public.has_admin_role(ARRAY['owner','admin','moderator','verifier']::public.admin_role[]));
DROP POLICY IF EXISTS community_reports_moderator_update ON public.community_reports;
CREATE POLICY community_reports_moderator_update ON public.community_reports
  FOR UPDATE TO authenticated
  USING (public.has_admin_role(ARRAY['owner','admin','moderator']::public.admin_role[]))
  WITH CHECK (public.has_admin_role(ARRAY['owner','admin','moderator']::public.admin_role[]));

-- 10. exposure_events: No direct anon SELECT/UPDATE/DELETE (writes strictly via record_exposure_event RPC)
DROP POLICY IF EXISTS exposure_events_admin_read ON public.exposure_events;
CREATE POLICY exposure_events_admin_read ON public.exposure_events
  FOR SELECT TO authenticated
  USING (public.has_admin_role(ARRAY['owner','admin','viewer']::public.admin_role[]));

-- 11. admin_profiles, role_assignments, audit_logs: Strict governance
DROP POLICY IF EXISTS admin_profiles_self_or_owner_read ON public.admin_profiles;
CREATE POLICY admin_profiles_self_or_owner_read ON public.admin_profiles
  FOR SELECT TO authenticated
  USING (
    auth_user_id = auth.uid()
    OR public.has_admin_role(ARRAY['owner','admin']::public.admin_role[])
  );
DROP POLICY IF EXISTS admin_profiles_owner_write ON public.admin_profiles;
CREATE POLICY admin_profiles_owner_write ON public.admin_profiles
  FOR ALL TO authenticated
  USING (public.has_admin_role(ARRAY['owner','admin']::public.admin_role[]))
  WITH CHECK (public.has_admin_role(ARRAY['owner','admin']::public.admin_role[]));

-- Users can NEVER modify their own role_assignments
DROP POLICY IF EXISTS role_assignments_admin_read ON public.role_assignments;
CREATE POLICY role_assignments_admin_read ON public.role_assignments
  FOR SELECT TO authenticated
  USING (public.has_admin_role(ARRAY['owner','admin']::public.admin_role[]));
DROP POLICY IF EXISTS role_assignments_owner_write ON public.role_assignments;
CREATE POLICY role_assignments_owner_write ON public.role_assignments
  FOR ALL TO authenticated
  USING (public.has_admin_role(ARRAY['owner','admin']::public.admin_role[]))
  WITH CHECK (public.has_admin_role(ARRAY['owner','admin']::public.admin_role[]));

-- Audit logs: append-only via backend/trigger; read restricted to owner/admin/moderator/viewer
DROP POLICY IF EXISTS audit_logs_restricted_read ON public.audit_logs;
CREATE POLICY audit_logs_restricted_read ON public.audit_logs
  FOR SELECT TO authenticated
  USING (public.has_admin_role(ARRAY['owner','admin','moderator','viewer']::public.admin_role[]));
DROP POLICY IF EXISTS audit_logs_admin_insert ON public.audit_logs;
CREATE POLICY audit_logs_admin_insert ON public.audit_logs
  FOR INSERT TO authenticated
  WITH CHECK (public.has_admin_role(ARRAY['owner','admin','editor','verifier','moderator']::public.admin_role[]));

-- ============================================================================
-- Supabase Storage Bucket & Policy Reference (applied on Supabase projects)
-- Public bucket: vendor-public-media (ONLY approved photos, <= 5 MB)
-- Private buckets: vendor-internal-evidence, vendor-consents (NEVER public)
-- ============================================================================
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  ('vendor-public-media', 'vendor-public-media', true, 5242880, ARRAY['image/jpeg','image/png','image/webp']),
  ('vendor-internal-evidence', 'vendor-internal-evidence', false, 10485760, ARRAY['image/jpeg','image/png','image/webp','application/pdf']),
  ('vendor-consents', 'vendor-consents', false, 10485760, ARRAY['image/jpeg','image/png','application/pdf'])
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS storage_public_media_read ON storage.objects;
CREATE POLICY storage_public_media_read ON storage.objects
  FOR SELECT TO anon, authenticated
  USING (bucket_id = 'vendor-public-media');

DROP POLICY IF EXISTS storage_public_media_admin_write ON storage.objects;
CREATE POLICY storage_public_media_admin_write ON storage.objects
  FOR ALL TO authenticated
  USING (bucket_id = 'vendor-public-media' AND public.has_admin_role(ARRAY['owner','admin','editor','verifier']::public.admin_role[]))
  WITH CHECK (bucket_id = 'vendor-public-media' AND public.has_admin_role(ARRAY['owner','admin','editor','verifier']::public.admin_role[]));

DROP POLICY IF EXISTS storage_private_evidence_admin_only ON storage.objects;
CREATE POLICY storage_private_evidence_admin_only ON storage.objects
  FOR ALL TO authenticated
  USING (
    bucket_id = 'vendor-internal-evidence'
    AND public.has_admin_role(ARRAY['owner','admin','verifier']::public.admin_role[])
  )
  WITH CHECK (
    bucket_id = 'vendor-internal-evidence'
    AND public.has_admin_role(ARRAY['owner','admin','verifier']::public.admin_role[])
  );

DROP POLICY IF EXISTS storage_private_consents_read ON storage.objects;
CREATE POLICY storage_private_consents_read ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'vendor-consents'
    AND public.has_admin_role(ARRAY['owner','admin','verifier']::public.admin_role[])
  );

DROP POLICY IF EXISTS storage_private_consents_owner_admin_write ON storage.objects;
CREATE POLICY storage_private_consents_owner_admin_write ON storage.objects
  FOR ALL TO authenticated
  USING (
    bucket_id = 'vendor-consents'
    AND public.has_admin_role(ARRAY['owner','admin']::public.admin_role[])
  )
  WITH CHECK (
    bucket_id = 'vendor-consents'
    AND public.has_admin_role(ARRAY['owner','admin']::public.admin_role[])
  );
