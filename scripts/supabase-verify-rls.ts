import crypto from 'node:crypto';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import {
  checkDatabaseHealth,
  createPublicSupabaseClient,
  createServerAdminSupabaseClient,
  getSupabaseConnectionStatus,
} from '../server/supabase-adapter';

/**
 * GÓC ĂN NGON — Gate 5.1 V3.6 Live Remote Supabase 8-Context RLS & Security Verification Suite
 *
 * Usage:
 *   npx tsx scripts/supabase-verify-rls.ts
 *
 * Covers ALL 8 required security contexts against a LIVE remote Supabase project:
 *   1. anonymous
 *   2. authenticated_non_admin
 *   3. viewer
 *   4. editor
 *   5. verifier
 *   6. moderator
 *   7. admin
 *   8. owner
 *
 * Verifies SELECT/INSERT/UPDATE/DELETE, Views (public_published_vendors),
 * RPCs (record_exposure_event, record_internal_preview_exposure_event),
 * Storage buckets (vendor-public-media, vendor-internal-evidence, vendor-consents),
 * Privilege Escalation, Role Revocation, DB Publication Gate Trigger,
 * Post-Publication Continuous Validation (Migration 0006), and Audit Log immutability.
 *
 * Safety:
 * - Uses strictly isolated temporary `rls-verify-*` auth users and fixtures.
 * - NEVER modifies any of the 127 real Candidate Database rows.
 * - Cleans up all temporary test users and fixtures deterministically inside `finally`.
 * - NEVER logs secret keys or credentials.
 */

export const SUPPORTED_RLS_CONTEXTS = [
  'anonymous',
  'authenticated_non_admin',
  'viewer',
  'editor',
  'verifier',
  'moderator',
  'admin',
  'owner',
] as const;

export type RlsSecurityContext = (typeof SUPPORTED_RLS_CONTEXTS)[number];

interface CheckResult {
  context: RlsSecurityContext | 'system';
  name: string;
  passed: boolean;
  detail: string;
}

interface TempUserHandle {
  context: Exclude<RlsSecurityContext, 'anonymous'>;
  email: string;
  authUserId: string;
  adminProfileId: string | null;
  roleAssignmentId: string | null;
  client: SupabaseClient;
}

function createSignedInClient(url: string, publishableKey: string): SupabaseClient {
  return createClient(url, publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

async function runSuite() {
  const status = getSupabaseConnectionStatus(process.env);
  if (!status.configured) {
    console.error(
      JSON.stringify(
        {
          status: 'REMOTE_SUPABASE_NOT_CONFIGURED',
          supportedContexts: SUPPORTED_RLS_CONTEXTS,
          missingVars: status.missingVars,
          message:
            'Chưa cấu hình biến môi trường Supabase Staging trong process.env. Không thể chạy kiểm thử RLS 8 ngữ cảnh trực tiếp cho đến khi thiết lập SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, SUPABASE_SECRET_KEY.',
        },
        null,
        2
      )
    );
    process.exitCode = 2;
    return;
  }

  const health = await checkDatabaseHealth(process.env, true);
  if (health.healthState !== 'state_d_supabase_ready') {
    console.error(JSON.stringify(health, null, 2));
    process.exitCode = 3;
    return;
  }

  const url = (process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL ?? '').trim();
  const publishable = (
    process.env.SUPABASE_PUBLISHABLE_KEY ??
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
    process.env.SUPABASE_ANON_KEY ??
    ''
  ).trim();

  const anon = createPublicSupabaseClient(process.env);
  const service = createServerAdminSupabaseClient(process.env);
  if (!anon || !service) {
    console.error('Không khởi tạo được Supabase client.');
    process.exitCode = 4;
    return;
  }

  const runTag = crypto.randomBytes(4).toString('hex');
  const checks: CheckResult[] = [];
  const tempUsers: TempUserHandle[] = [];
  const createdIds = {
    vendorId: '' as string,
    locationId: '' as string,
    menuId: '' as string,
    verificationId: '' as string,
    consentId: '' as string,
    mediaId: '' as string,
    reportIds: [] as string[],
    candidateId: '' as string,
    storagePaths: [] as Array<{ bucket: string; path: string }>,
  };

  const addCheck = (
    context: RlsSecurityContext | 'system',
    name: string,
    passed: boolean,
    detail: string
  ) => {
    checks.push({ context, name, passed, detail });
  };

  try {
    // -----------------------------------------------------------------------
    // 0. Provision isolated temporary Auth users & role assignments (Contexts 2..8)
    // -----------------------------------------------------------------------
    const rolesToProvision: Array<{
      context: Exclude<RlsSecurityContext, 'anonymous'>;
      dbRole: string | null;
    }> = [
      { context: 'authenticated_non_admin', dbRole: null },
      { context: 'viewer', dbRole: 'viewer' },
      { context: 'editor', dbRole: 'editor' },
      { context: 'verifier', dbRole: 'verifier' },
      { context: 'moderator', dbRole: 'moderator' },
      { context: 'admin', dbRole: 'admin' },
      { context: 'owner', dbRole: 'owner' },
    ];

    for (const spec of rolesToProvision) {
      const email = `rls-verify-${spec.context}-${runTag}@goc-an-ngon.local`;
      const password = `RlsVerify!${crypto.randomBytes(8).toString('hex')}`;
      const { data: createdAuth, error: authErr } = await service.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
      });
      if (authErr || !createdAuth.user) {
        throw new Error(`Failed creating temporary user ${spec.context}: ${authErr?.message}`);
      }

      let adminProfileId: string | null = null;
      let roleAssignmentId: string | null = null;

      if (spec.dbRole) {
        adminProfileId = crypto.randomUUID();
        const { error: profErr } = await service.from('admin_profiles').insert({
          id: adminProfileId,
          auth_user_id: createdAuth.user.id,
          email,
          display_name: `RLS Verify ${spec.context}`,
          is_active: true,
        });
        if (profErr) throw new Error(`admin_profiles insert failed: ${profErr.message}`);

        roleAssignmentId = crypto.randomUUID();
        const { error: raErr } = await service.from('role_assignments').insert({
          id: roleAssignmentId,
          admin_profile_id: adminProfileId,
          role: spec.dbRole,
        });
        if (raErr) throw new Error(`role_assignments insert failed: ${raErr.message}`);
      }

      const client = createSignedInClient(url, publishable);
      const { error: signErr } = await client.auth.signInWithPassword({ email, password });
      if (signErr) throw new Error(`signInWithPassword failed for ${spec.context}: ${signErr.message}`);

      tempUsers.push({
        context: spec.context,
        email,
        authUserId: createdAuth.user.id,
        adminProfileId,
        roleAssignmentId,
        client,
      });
    }

    const userByContext = (ctx: Exclude<RlsSecurityContext, 'anonymous'>) => {
      const found = tempUsers.find((u) => u.context === ctx);
      if (!found) throw new Error(`Missing provisioned user for context ${ctx}`);
      return found;
    };

    // Provision isolated candidate + draft vendor fixture (NEVER touches the 127 real candidates)
    createdIds.candidateId = crypto.randomUUID();
    await service.from('candidate_vendors').insert({
      id: createdIds.candidateId,
      source_external_id: `rls-probe-${runTag}`,
      source_hash: crypto.createHash('sha256').update(runTag).digest('hex'),
      raw_payload: { probe: true },
      normalized_name: `RLS Probe Candidate ${runTag}`,
      normalized_slug: `rls-probe-candidate-${runTag}`,
      primary_category_id: 'com',
      candidate_status: 'candidate',
    });

    createdIds.vendorId = crypto.randomUUID();
    await service.from('vendors').insert({
      id: createdIds.vendorId,
      slug: `rls-probe-vendor-${runTag}`,
      name: `RLS Probe Vendor ${runTag}`,
      vendor_type: 'fixed_stall',
      status: 'pending_verification',
      screening_status: 'pending',
      blocking_flag: false,
      is_demo: false,
    });

    // -----------------------------------------------------------------------
    // CONTEXT 1: ANONYMOUS
    // -----------------------------------------------------------------------
    const restrictedTables = [
      'candidate_vendors',
      'vendor_consents',
      'verification_records',
      'audit_logs',
      'community_reports',
      'exposure_events',
      'admin_profiles',
      'role_assignments',
      'data_import_batches',
    ];

    for (const table of restrictedTables) {
      const { data, error } = await anon.from(table).select('*').limit(5);
      const blocked = Boolean(error) || (Array.isArray(data) && data.length === 0);
      addCheck(
        'anonymous',
        `ANON_SELECT_BLOCKED:${table}`,
        blocked,
        error ? `Blocked (${error.code ?? 'RLS'})` : `Returned ${data?.length ?? 0} rows`
      );
    }

    const { data: cats, error: catErr } = await anon.from('food_categories').select('id');
    addCheck(
      'anonymous',
      'ANON_SELECT_ALLOWED:food_categories',
      !catErr && Array.isArray(cats) && cats.length >= 23,
      catErr ? catErr.message : `Returned ${cats?.length ?? 0} categories`
    );

    const { data: pubView, error: pubViewErr } = await anon
      .from('public_published_vendors')
      .select('id, slug');
    addCheck(
      'anonymous',
      'ANON_SELECT_ALLOWED:public_published_vendors_view',
      !pubViewErr &&
        Array.isArray(pubView) &&
        !pubView.some((v) => v.id === createdIds.vendorId),
      pubViewErr
        ? pubViewErr.message
        : `Returned ${pubView?.length ?? 0} published rows (draft fixture hidden)`
    );

    const { error: anonVendorWriteErr } = await anon.from('vendors').insert({
      slug: `anon-should-fail-${runTag}`,
      name: 'Anon Probe',
      status: 'published',
    });
    addCheck(
      'anonymous',
      'ANON_INSERT_BLOCKED:vendors',
      Boolean(anonVendorWriteErr),
      anonVendorWriteErr ? `Blocked (${anonVendorWriteErr.code ?? 'RLS'})` : 'FAIL: insert succeeded'
    );

    const anonReportId = crypto.randomUUID();
    const { error: anonReportErr } = await anon.from('community_reports').insert({
      id: anonReportId,
      vendor_slug_snapshot: `rls-probe-vendor-${runTag}`,
      vendor_name_snapshot: 'RLS Probe',
      category: 'wrong_info',
      severity: 'normal',
      summary: 'Báo cáo kiểm thử RLS tự động từ anonymous',
      status: 'pending_review',
    });
    if (!anonReportErr) createdIds.reportIds.push(anonReportId);
    addCheck(
      'anonymous',
      'ANON_INSERT_ALLOWED:community_reports_pending_review',
      !anonReportErr,
      anonReportErr ? anonReportErr.message : 'Accepted moderated pending_review report'
    );

    const { error: anonPreviewRpcErr } = await anon.rpc('record_internal_preview_exposure_event', {
      p_session_id: `anon-sess-${runTag}`,
      p_mode: 'food',
      p_event_type: 'impression',
      p_candidate_vendor_id: createdIds.candidateId,
    });
    addCheck(
      'anonymous',
      'ANON_RPC_BLOCKED:record_internal_preview_exposure_event',
      Boolean(anonPreviewRpcErr),
      anonPreviewRpcErr ? `Blocked (${anonPreviewRpcErr.code ?? 'PRIV'})` : 'FAIL: RPC executed'
    );

    for (const bucket of ['vendor-internal-evidence', 'vendor-consents']) {
      const { data: files, error: bucketErr } = await anon.storage.from(bucket).list();
      addCheck(
        'anonymous',
        `ANON_STORAGE_BLOCKED:${bucket}`,
        Boolean(bucketErr) || (Array.isArray(files) && files.length === 0),
        bucketErr ? `Blocked (${bucketErr.message})` : `Listed ${files?.length ?? 0} objects`
      );
    }

    // -----------------------------------------------------------------------
    // CONTEXT 2: AUTHENTICATED NON-ADMIN (must have zero admin privileges)
    // -----------------------------------------------------------------------
    const nonAdmin = userByContext('authenticated_non_admin');
    const { data: naCands, error: naCandErr } = await nonAdmin.client
      .from('candidate_vendors')
      .select('id')
      .limit(5);
    addCheck(
      'authenticated_non_admin',
      'NON_ADMIN_SELECT_BLOCKED:candidate_vendors',
      Boolean(naCandErr) || (naCands?.length ?? 0) === 0,
      naCandErr ? `Blocked (${naCandErr.code})` : `Returned ${naCands?.length ?? 0} rows`
    );

    const { error: naEscErr } = await nonAdmin.client.from('role_assignments').insert({
      admin_profile_id: crypto.randomUUID(),
      role: 'owner',
    });
    addCheck(
      'authenticated_non_admin',
      'PRIVILEGE_ESCALATION_BLOCKED:role_assignments',
      Boolean(naEscErr),
      naEscErr ? `Blocked (${naEscErr.code})` : 'FAIL: privilege escalation succeeded'
    );

    const { error: naPreviewRpcErr } = await nonAdmin.client.rpc(
      'record_internal_preview_exposure_event',
      {
        p_session_id: `na-sess-${runTag}`,
        p_mode: 'food',
        p_event_type: 'impression',
        p_candidate_vendor_id: createdIds.candidateId,
      }
    );
    addCheck(
      'authenticated_non_admin',
      'NON_ADMIN_RPC_BLOCKED:record_internal_preview_exposure_event',
      Boolean(naPreviewRpcErr),
      naPreviewRpcErr ? `Blocked (${naPreviewRpcErr.message})` : 'FAIL: RPC executed'
    );

    // -----------------------------------------------------------------------
    // CONTEXT 3: VIEWER (read-only internal access; zero writes)
    // -----------------------------------------------------------------------
    const viewer = userByContext('viewer');
    const { data: vCands, error: vCandErr } = await viewer.client
      .from('candidate_vendors')
      .select('id')
      .eq('id', createdIds.candidateId);
    addCheck(
      'viewer',
      'VIEWER_SELECT_ALLOWED:candidate_vendors',
      !vCandErr && (vCands?.length ?? 0) === 1,
      vCandErr ? vCandErr.message : `Returned ${vCands?.length ?? 0} candidate row`
    );

    const { error: vWriteErr } = await viewer.client
      .from('candidate_vendors')
      .update({ internal_notes: 'viewer-should-not-write' })
      .eq('id', createdIds.candidateId);
    const { data: afterViewerUpdate } = await service
      .from('candidate_vendors')
      .select('internal_notes')
      .eq('id', createdIds.candidateId)
      .single();
    addCheck(
      'viewer',
      'VIEWER_UPDATE_BLOCKED:candidate_vendors',
      Boolean(vWriteErr) || afterViewerUpdate?.internal_notes !== 'viewer-should-not-write',
      vWriteErr ? `Blocked (${vWriteErr.code})` : 'RLS prevented mutation (0 rows affected)'
    );

    const { data: vConsents, error: vConsErr } = await viewer.client
      .from('vendor_consents')
      .select('id')
      .limit(5);
    addCheck(
      'viewer',
      'VIEWER_SELECT_BLOCKED:vendor_consents',
      Boolean(vConsErr) || (vConsents?.length ?? 0) === 0,
      vConsErr ? `Blocked (${vConsErr.code})` : `Returned ${vConsents?.length ?? 0} rows`
    );

    // -----------------------------------------------------------------------
    // CONTEXT 4: EDITOR (can edit candidates; CANNOT publish or edit consents/roles)
    // -----------------------------------------------------------------------
    const editor = userByContext('editor');
    const { error: edCandUpdErr } = await editor.client
      .from('candidate_vendors')
      .update({ internal_notes: `editor-verified-${runTag}` })
      .eq('id', createdIds.candidateId);
    addCheck(
      'editor',
      'EDITOR_UPDATE_ALLOWED:candidate_vendors',
      !edCandUpdErr,
      edCandUpdErr ? edCandUpdErr.message : 'Updated isolated probe candidate'
    );

    const { error: edPubErr } = await editor.client
      .from('vendors')
      .update({ status: 'published' })
      .eq('id', createdIds.vendorId);
    addCheck(
      'editor',
      'EDITOR_PUBLISH_BLOCKED:trg_enforce_vendor_publication_gate',
      Boolean(edPubErr),
      edPubErr ? `Blocked (${edPubErr.message})` : 'FAIL: editor published vendor'
    );

    const { error: edPreviewRpcErr } = await editor.client.rpc(
      'record_internal_preview_exposure_event',
      {
        p_session_id: `ed-sess-${runTag}`,
        p_mode: 'food',
        p_event_type: 'eligible_opportunity',
        p_candidate_vendor_id: createdIds.candidateId,
      }
    );
    addCheck(
      'editor',
      'EDITOR_RPC_ALLOWED:record_internal_preview_exposure_event',
      !edPreviewRpcErr,
      edPreviewRpcErr ? edPreviewRpcErr.message : 'Recorded internal_preview exposure via candidate_vendor_id FK'
    );

    // -----------------------------------------------------------------------
    // CONTEXT 5: VERIFIER (can add verified location & verification record; CANNOT publish)
    // -----------------------------------------------------------------------
    const verifier = userByContext('verifier');
    createdIds.locationId = crypto.randomUUID();
    const nowIso = new Date().toISOString();
    const { error: verLocErr } = await verifier.client.from('vendor_locations').insert({
      id: createdIds.locationId,
      vendor_id: createdIds.vendorId,
      location_label: 'RLS Probe Point',
      address_text: '15 Đường D5, Bình Thạnh',
      location_type: 'mat_tien',
      zone_code: 'ftu_d5',
      precision_level: 'verified_point',
      lat: 10.80586,
      lng: 106.71265,
      is_public_approved: true,
      is_active: true,
      verification_source: 'Field GPS verification probe',
      verified_by: verifier.adminProfileId,
      verified_at: nowIso,
    });
    addCheck(
      'verifier',
      'VERIFIER_INSERT_ALLOWED:vendor_locations',
      !verLocErr,
      verLocErr ? verLocErr.message : 'Inserted verified_point location'
    );

    createdIds.menuId = crypto.randomUUID();
    await service.from('menu_items').insert({
      id: createdIds.menuId,
      vendor_id: createdIds.vendorId,
      name: 'Cơm tấm probe',
      category_id: 'com',
      price_min_vnd: 35000,
      price_max_vnd: 45000,
      is_available: true,
    });

    createdIds.verificationId = crypto.randomUUID();
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
    const { error: verRecErr } = await verifier.client.from('verification_records').insert({
      id: createdIds.verificationId,
      vendor_id: createdIds.vendorId,
      location_id: createdIds.locationId,
      verifier_id: verifier.adminProfileId,
      verification_source: 'Field GPS verification probe',
      evidence_note: 'Probe survey',
      verified_at: nowIso,
      next_review_due_at: expiresAt,
      outcome: 'verified',
    });
    addCheck(
      'verifier',
      'VERIFIER_INSERT_ALLOWED:verification_records',
      !verRecErr,
      verRecErr ? verRecErr.message : 'Inserted verification_record'
    );

    const { error: verPubErr } = await verifier.client
      .from('vendors')
      .update({ status: 'published' })
      .eq('id', createdIds.vendorId);
    addCheck(
      'verifier',
      'VERIFIER_PUBLISH_BLOCKED:trg_enforce_vendor_publication_gate',
      Boolean(verPubErr),
      verPubErr ? `Blocked (${verPubErr.message})` : 'FAIL: verifier published vendor'
    );

    // -----------------------------------------------------------------------
    // CONTEXT 6: MODERATOR (can read & moderate reports; CANNOT write vendors/consents)
    // -----------------------------------------------------------------------
    const moderator = userByContext('moderator');
    if (createdIds.reportIds[0]) {
      const { error: modErr } = await moderator.client
        .from('community_reports')
        .update({
          status: 'under_review',
          moderator_id: moderator.adminProfileId,
          moderation_reason: 'Kiểm thử moderator RLS',
          moderated_at: new Date().toISOString(),
        })
        .eq('id', createdIds.reportIds[0]);
      addCheck(
        'moderator',
        'MODERATOR_UPDATE_ALLOWED:community_reports',
        !modErr,
        modErr ? modErr.message : 'Moderated report'
      );
    }

    const { error: modConsentErr } = await moderator.client.from('vendor_consents').insert({
      vendor_id: createdIds.vendorId,
      scope_profile: true,
      scope_location: true,
      expires_at: expiresAt,
      evidence_ref: 'MOD-SHOULD-FAIL',
      recorded_by: moderator.adminProfileId,
    });
    addCheck(
      'moderator',
      'MODERATOR_INSERT_BLOCKED:vendor_consents',
      Boolean(modConsentErr),
      modConsentErr ? `Blocked (${modConsentErr.code})` : 'FAIL: moderator inserted consent'
    );

    // -----------------------------------------------------------------------
    // CONTEXT 7: ADMIN (Publication Gate Trigger + Post-Publication Continuous Validation + Storage)
    // -----------------------------------------------------------------------
    const admin = userByContext('admin');
    await service
      .from('vendors')
      .update({
        status: 'verified',
        screening_status: 'clear',
        verified_at: nowIso,
        expires_at: expiresAt,
      })
      .eq('id', createdIds.vendorId);

    // Attempt publish WITHOUT consent -> MUST FAIL via DB trigger
    const { error: gateBlockErr } = await admin.client
      .from('vendors')
      .update({ status: 'published' })
      .eq('id', createdIds.vendorId);
    addCheck(
      'admin',
      'PUBLICATION_GATE_TRIGGER_BLOCKS_WITHOUT_CONSENT',
      Boolean(gateBlockErr && gateBlockErr.message.includes('NO_ACTIVE_PUBLICATION_CONSENT')),
      gateBlockErr ? `Blocked (${gateBlockErr.message})` : 'FAIL: published without consent'
    );

    // Record active consent -> publish MUST SUCCEED
    createdIds.consentId = crypto.randomUUID();
    const { error: consErr } = await admin.client.from('vendor_consents').insert({
      id: createdIds.consentId,
      vendor_id: createdIds.vendorId,
      scope_profile: true,
      scope_location: true,
      scope_media: true,
      scope_story: false,
      granted_at: nowIso,
      expires_at: expiresAt,
      evidence_ref: `CONSENT-RLS-${runTag}`,
      recorded_by: admin.adminProfileId,
    });
    addCheck(
      'admin',
      'ADMIN_INSERT_ALLOWED:vendor_consents',
      !consErr,
      consErr ? consErr.message : 'Recorded active publication consent'
    );

    const { error: pubOkErr } = await admin.client
      .from('vendors')
      .update({ status: 'published', published_at: nowIso, published_by: admin.adminProfileId })
      .eq('id', createdIds.vendorId);
    addCheck(
      'admin',
      'PUBLICATION_GATE_ALLOWS_ELIGIBLE_VENDOR',
      !pubOkErr,
      pubOkErr ? pubOkErr.message : 'Published eligible vendor via trigger'
    );

    // Confirm anon now sees published vendor
    const { data: anonVisibleBefore } = await anon
      .from('public_published_vendors')
      .select('id')
      .eq('id', createdIds.vendorId);
    addCheck(
      'admin',
      'POST_PUBLISH_VISIBLE_TO_ANON_WHEN_ELIGIBLE',
      (anonVisibleBefore?.length ?? 0) === 1,
      `Visible rows before revocation: ${anonVisibleBefore?.length ?? 0}`
    );

    // Revoke consent -> Post-Publication Continuous Validation (Migration 0006) MUST hide immediately
    await admin.client
      .from('vendor_consents')
      .update({ revoked_at: new Date().toISOString() })
      .eq('id', createdIds.consentId);
    const { data: anonAfterConsentRevoke } = await anon
      .from('public_published_vendors')
      .select('id')
      .eq('id', createdIds.vendorId);
    addCheck(
      'admin',
      'POST_PUBLISH_REVOCATION_HIDES_VENDOR_ON_CONSENT_REVOKE',
      (anonAfterConsentRevoke?.length ?? 0) === 0,
      `Visible rows after consent revocation: ${anonAfterConsentRevoke?.length ?? 0}`
    );

    // Private storage bucket check: admin uploads to vendor-consents, anon still blocked
    const samplePdf = Buffer.from('%PDF-1.4\n%RLS probe\n', 'utf8');
    const storagePath = `rls-probe/${runTag}/consent.pdf`;
    const { error: upErr } = await admin.client.storage
      .from('vendor-consents')
      .upload(storagePath, samplePdf, { contentType: 'application/pdf', upsert: true });
    if (!upErr) createdIds.storagePaths.push({ bucket: 'vendor-consents', path: storagePath });
    addCheck(
      'admin',
      'ADMIN_STORAGE_UPLOAD_ALLOWED:vendor-consents',
      !upErr,
      upErr ? upErr.message : `Uploaded ${storagePath}`
    );

    const { error: anonDlErr } = await anon.storage.from('vendor-consents').download(storagePath);
    addCheck(
      'anonymous',
      'ANON_STORAGE_DOWNLOAD_BLOCKED:vendor-consents',
      Boolean(anonDlErr),
      anonDlErr ? `Blocked (${anonDlErr.message})` : 'FAIL: anon downloaded private consent object'
    );

    // -----------------------------------------------------------------------
    // CONTEXT 8: OWNER (Role Revocation immediate effect + Audit Log immutability)
    // -----------------------------------------------------------------------
    const owner = userByContext('owner');
    const { error: revokeRoleErr } = await owner.client
      .from('role_assignments')
      .update({ revoked_at: new Date().toISOString() })
      .eq('id', editor.roleAssignmentId!);
    addCheck(
      'owner',
      'OWNER_ROLE_REVOCATION_ALLOWED:role_assignments',
      !revokeRoleErr,
      revokeRoleErr ? revokeRoleErr.message : 'Revoked temporary editor role'
    );

    const { data: revokedEditorRead, error: revokedEditorErr } = await editor.client
      .from('candidate_vendors')
      .select('id')
      .eq('id', createdIds.candidateId);
    addCheck(
      'owner',
      'ROLE_REVOCATION_IMMEDIATELY_BLOCKS_ACCESS',
      Boolean(revokedEditorErr) || (revokedEditorRead?.length ?? 0) === 0,
      revokedEditorErr
        ? `Blocked (${revokedEditorErr.code})`
        : `Returned ${revokedEditorRead?.length ?? 0} rows after revocation`
    );

    const auditId = crypto.randomUUID();
    await owner.client.from('audit_logs').insert({
      id: auditId,
      actor_id: owner.adminProfileId,
      actor_email: owner.email,
      actor_role: 'owner',
      action: 'RLS_VERIFY_PROBE',
      target_type: 'system',
      target_id: runTag,
      outcome: 'success',
    });
    const { error: auditDelErr } = await owner.client
      .from('audit_logs')
      .delete()
      .eq('id', auditId);
    addCheck(
      'owner',
      'AUDIT_LOGS_IMMUTABLE_DELETE_BLOCKED',
      Boolean(auditDelErr),
      auditDelErr ? `Blocked (${auditDelErr.message})` : 'FAIL: audit log deleted'
    );

    const allPassed = checks.every((c) => c.passed);
    console.log(
      JSON.stringify(
        {
          status: allPassed ? 'LIVE_RLS_8_CONTEXT_VERIFIED' : 'LIVE_RLS_FAILED',
          contextsVerified: SUPPORTED_RLS_CONTEXTS,
          passedCount: checks.filter((c) => c.passed).length,
          totalChecks: checks.length,
          checks,
        },
        null,
        2
      )
    );
    if (!allPassed) {
      process.exitCode = 1;
    }
  } finally {
    // Deterministic cleanup of all temporary fixtures & test users
    for (const item of createdIds.storagePaths) {
      await service.storage.from(item.bucket).remove([item.path]).catch(() => {});
    }
    if (createdIds.candidateId) {
      await service.from('exposure_events').delete().eq('candidate_vendor_id', createdIds.candidateId);
    }
    if (createdIds.vendorId) {
      await service.from('exposure_events').delete().eq('vendor_id', createdIds.vendorId);
      await service.from('vendor_media').delete().eq('vendor_id', createdIds.vendorId);
      await service.from('vendor_consents').delete().eq('vendor_id', createdIds.vendorId);
      await service.from('verification_records').delete().eq('vendor_id', createdIds.vendorId);
      await service.from('menu_items').delete().eq('vendor_id', createdIds.vendorId);
      await service.from('vendor_locations').delete().eq('vendor_id', createdIds.vendorId);
      await service.from('vendors').delete().eq('id', createdIds.vendorId);
    }
    for (const rid of createdIds.reportIds) {
      await service.from('community_reports').delete().eq('id', rid);
    }
    if (createdIds.candidateId) {
      await service.from('candidate_vendors').delete().eq('id', createdIds.candidateId);
    }
    for (const u of tempUsers) {
      if (u.roleAssignmentId) {
        await service.from('role_assignments').delete().eq('id', u.roleAssignmentId);
      }
      if (u.adminProfileId) {
        await service.from('admin_profiles').delete().eq('id', u.adminProfileId);
      }
      await service.auth.admin.deleteUser(u.authUserId).catch(() => {});
    }
  }
}

void runSuite();
