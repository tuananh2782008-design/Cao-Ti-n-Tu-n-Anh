import type { BinhThanhPlace } from './binh-thanh-catalog';
import type {
  AdminLocationEnrichmentRow,
  LocationCoverageSummary,
  LocationMatchLevel,
  LocationNavigationTargetType,
  LocationReviewStatus,
} from './location-enrichment-types';

/**
 * Phase 5D/5E — Admin API Client (Bearer Token strictly in React Memory)
 *
 * Security rule: Never stores admin Bearer tokens in localStorage or sessionStorage.
 */

export type AdminRole =
  | 'owner'
  | 'admin'
  | 'editor'
  | 'verifier'
  | 'moderator'
  | 'viewer';

export interface AdminUserProfile {
  id: string;
  email: string;
  displayName: string;
  role: AdminRole;
}

export interface AdminAuthStatus {
  needsBootstrap: boolean;
  hasEnvBootstrap: boolean;
  bootstrapDisabled?: boolean;
  requiresSetupCode?: boolean;
  adminCount: number;
}

export interface InternalPreviewModeStatus {
  activeMode: 'public_demo' | 'internal_preview';
  enabled: boolean;
  bannerText: string;
  candidateCount: number;
  publicDemoCount: number;
  realPilotEnabled: boolean;
  appDataMode: 'demo' | 'production';
  pilotKillSwitch: boolean;
  session: {
    enabled: boolean;
    enabledAt: string;
    actorId: string;
    actorEmail: string;
    actorRole: AdminRole;
  } | null;
}

export interface InternalPreviewVendorsResponse {
  source: 'internal_preview_candidate_db';
  activeMode: 'internal_preview';
  bannerText: string;
  verified: false;
  published: false;
  verifiedGpsCount: number;
  locationCoverageSummary?: LocationCoverageSummary;
  total: number;
  vendors: BinhThanhPlace[];
}

export interface AdminOverviewData {
  runtime: {
    dataMode: 'demo' | 'production';
    enableRealPilot: boolean;
    pilotKillSwitch: boolean;
    backendDriver: 'supabase_postgres' | 'local_sqlite_staging';
    supabaseConfigured: boolean;
    supabaseConnected: boolean;
    supabaseDetail: string;
    missingSupabaseVars: string[];
    healthState?: string;
    migrationStatus?: string;
    remoteConnectionReadiness?: string;
    schemaVersion?: string;
  };
  counts: {
    candidatesTotal: number;
    candidatesDuplicateReview: number;
    candidatesSurveyQueued: number;
    vendorsTotal: number;
    vendorsVerified: number;
    vendorsPublished: number;
    verifiedLocations: number;
    pendingReports: number;
    criticalReports: number;
    activeConsents: number;
    auditLogsTotal: number;
    importBatchesTotal: number;
    exposureEventsTotal: number;
  };
  pilotReadiness: {
    status: string;
    blockers: string[];
  };
  phase6AnalyticsStatus: string;
}

export interface CandidateRow {
  id: string;
  sourceExternalId: string;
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
  possibleDuplicateOf: string | null;
  candidateStatus: string;
  promotedVendorId: string | null;
  internalNotes: string;
  rawPayload: Record<string, unknown>;
  updatedAt: string;
}

export interface ManagedVendorRow {
  id: string;
  slug: string;
  name: string;
  vendor_type: string;
  primary_category_id: string;
  status: string;
  screening_status: string;
  blocking_flag: number;
  verified_at: string | null;
  expires_at: string | null;
  published_at: string | null;
  locations: Array<{
    id: string;
    location_label: string;
    address_text: string;
    landmark_hint: string;
    zone_code: string;
    precision_level: string;
    lat: number | null;
    lng: number | null;
    is_public_approved: number;
    is_active: number;
    verification_source: string | null;
    verified_at: string | null;
  }>;
  menus: Array<{
    id: string;
    name: string;
    price_min_vnd: number;
    price_max_vnd: number;
    price_unit_label: string;
  }>;
  consents: Array<{
    id: string;
    scope_profile: number;
    scope_location: number;
    scope_media: number;
    expires_at: string;
    revoked_at: string | null;
    evidence_ref: string;
  }>;
  verifications: Array<{
    id: string;
    verification_source: string;
    outcome: string;
    verified_at: string;
    next_review_due_at: string;
  }>;
  schedules?: Array<{
    id: string;
    location_id: string;
    weekday_iso: number;
    start_local: string;
    end_local: string;
    slot_label: string;
  }>;
  media?: Array<{
    id: string;
    visibility: string;
    storage_path: string;
    mime_type: string;
    rights_verified: number;
    rights_source: string;
  }>;
  publicationGate: {
    eligible: boolean;
    failedChecks: string[];
    details: Record<string, boolean>;
  };
}

export interface ModerationReportRow {
  id: string;
  vendor_id: string | null;
  vendor_slug_snapshot: string;
  vendor_name_snapshot: string;
  category: string;
  severity: string;
  summary: string;
  suggested_location_note: string | null;
  status: string;
  moderation_reason: string | null;
  moderated_at: string | null;
  created_at: string;
}

export interface AuditLogRow {
  id: string;
  actor_email: string;
  actor_role: string;
  action: string;
  target_type: string;
  target_id: string;
  outcome: string;
  reason: string | null;
  changes_summary_json: string;
  created_at: string;
}

async function apiRequest<T>(
  path: string,
  options: {
    method?: string;
    token?: string | null;
    body?: unknown;
    signal?: AbortSignal;
  } = {}
): Promise<T> {
  const headers: Record<string, string> = {
    Accept: 'application/json',
  };
  if (options.token) {
    headers.Authorization = `Bearer ${options.token}`;
  }
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  const res = await fetch(path, {
    method: options.method ?? 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    signal: options.signal,
  });

  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    const msg =
      typeof data.message === 'string'
        ? data.message
        : typeof data.error === 'string'
        ? data.error
        : `HTTP ${res.status}`;
    throw new Error(msg);
  }
  return data as T;
}

export const adminApi = {
  getAuthStatus: () => apiRequest<AdminAuthStatus>('/api/admin/auth/status'),

  bootstrapOwner: (body: {
    email: string;
    displayName: string;
    password: string;
    setupCode?: string;
  }) =>
    apiRequest<{ token: string; expiresAt: string; user: AdminUserProfile }>(
      '/api/admin/auth/bootstrap',
      { method: 'POST', body }
    ),

  login: (body: { email: string; password: string }) =>
    apiRequest<{ token: string; expiresAt: string; user: AdminUserProfile }>(
      '/api/admin/auth/login',
      { method: 'POST', body }
    ),

  logout: (token: string) =>
    apiRequest<{ ok: boolean }>('/api/admin/auth/logout', { method: 'POST', token }),

  getOverview: (token: string) =>
    apiRequest<AdminOverviewData>('/api/admin/overview', { token }),

  getCandidates: (
    token: string,
    params: { q?: string; category?: string; zone?: string; status?: string; page?: number; limit?: number }
  ) => {
    const sp = new URLSearchParams();
    if (params.q) sp.set('q', params.q);
    if (params.category && params.category !== 'all') sp.set('category', params.category);
    if (params.zone && params.zone !== 'all') sp.set('zone', params.zone);
    if (params.status && params.status !== 'all') sp.set('status', params.status);
    if (params.page) sp.set('page', String(params.page));
    if (params.limit) sp.set('limit', String(params.limit));
    return apiRequest<{ total: number; page: number; limit: number; items: CandidateRow[] }>(
      `/api/admin/candidates?${sp.toString()}`,
      { token }
    );
  },

  updateCandidate: (
    token: string,
    id: string,
    body: { candidateStatus?: string; internalNotes?: string; normalizedName?: string }
  ) => apiRequest<{ ok: boolean }>(`/api/admin/candidates/${id}`, { method: 'PATCH', token, body }),

  promoteCandidate: (token: string, id: string) =>
    apiRequest<{ vendorId: string; status: string; message: string }>(
      `/api/admin/candidates/${id}/promote`,
      { method: 'POST', token }
    ),

  runImport: (token: string, mode: 'dry-run' | 'execute') =>
    apiRequest<{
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
    }>(`/api/admin/import/${mode}`, { method: 'POST', token }),

  getVendors: (token: string) =>
    apiRequest<{ items: ManagedVendorRow[] }>('/api/admin/vendors', { token }),

  addLocation: (
    token: string,
    vendorId: string,
    body: {
      locationLabel: string;
      addressText: string;
      landmarkHint: string;
      zoneCode: string;
      precisionLevel: string;
      lat: number | null;
      lng: number | null;
      verificationSource: string;
      isPublicApproved: boolean;
    }
  ) =>
    apiRequest<{ id: string }>(`/api/admin/vendors/${vendorId}/locations`, {
      method: 'POST',
      token,
      body,
    }),

  recordConsent: (
    token: string,
    vendorId: string,
    body: {
      scopeProfile: boolean;
      scopeLocation: boolean;
      scopeMedia: boolean;
      scopeStory: boolean;
      evidenceRef: string;
      validDays: number;
    }
  ) =>
    apiRequest<{ id: string }>(`/api/admin/vendors/${vendorId}/consents`, {
      method: 'POST',
      token,
      body,
    }),

  verifyVendor: (
    token: string,
    vendorId: string,
    body: {
      verificationSource: string;
      evidenceNote: string;
      outcome: 'verified' | 'needs_update' | 'rejected';
      screeningStatus: 'clear' | 'flagged' | 'failed';
      freshnessDays: number;
    }
  ) =>
    apiRequest<{ verificationId: string; publicationGate: ManagedVendorRow['publicationGate'] }>(
      `/api/admin/vendors/${vendorId}/verify`,
      { method: 'POST', token, body }
    ),

  publishVendor: (token: string, vendorId: string) =>
    apiRequest<{ ok: boolean; status: string }>(`/api/admin/vendors/${vendorId}/publish`, {
      method: 'POST',
      token,
    }),

  unpublishVendor: (token: string, vendorId: string, reason: string) =>
    apiRequest<{ ok: boolean; status: string }>(`/api/admin/vendors/${vendorId}/unpublish`, {
      method: 'POST',
      token,
      body: { reason },
    }),

  getReports: (token: string) =>
    apiRequest<{ items: ModerationReportRow[] }>('/api/admin/reports', { token }),

  moderateReport: (
    token: string,
    reportId: string,
    body: { status: string; moderationReason: string }
  ) =>
    apiRequest<{ ok: boolean }>(`/api/admin/reports/${reportId}/moderate`, {
      method: 'PATCH',
      token,
      body,
    }),

  getAuditLogs: (token: string) =>
    apiRequest<{ items: AuditLogRow[] }>('/api/admin/audit-logs', { token }),

  getUsers: (token: string) =>
    apiRequest<{
      items: Array<{
        id: string;
        email: string;
        display_name: string;
        role: AdminRole;
        is_active: number;
        created_at: string;
      }>;
    }>('/api/admin/users', { token }),

  createUser: (
    token: string,
    body: { email: string; displayName: string; password: string; role: AdminRole }
  ) => apiRequest<{ user: AdminUserProfile }>('/api/admin/users', { method: 'POST', token, body }),

  updateUserRole: (token: string, id: string, role: AdminRole) =>
    apiRequest<{ ok: boolean }>(`/api/admin/users/${id}/role`, {
      method: 'PATCH',
      token,
      body: { role },
    }),

  addMenuItem: (
    token: string,
    vendorId: string,
    body: {
      name: string;
      priceMinVnd: number;
      priceMaxVnd: number;
      priceUnitLabel: string;
      isMustTry?: boolean;
    }
  ) =>
    apiRequest<{ id: string }>(`/api/admin/vendors/${vendorId}/menu-items`, {
      method: 'POST',
      token,
      body,
    }),

  addSchedule: (
    token: string,
    vendorId: string,
    body: {
      locationId: string;
      weekdayIso: number;
      startLocal: string;
      endLocal: string;
      slotLabel: 'all' | 'morning' | 'lunch' | 'afternoon' | 'evening';
    }
  ) =>
    apiRequest<{ id: string }>(`/api/admin/vendors/${vendorId}/schedules`, {
      method: 'POST',
      token,
      body,
    }),

  addMedia: (
    token: string,
    vendorId: string,
    body: {
      visibility:
        | 'public_approved'
        | 'internal_survey'
        | 'verification_evidence'
        | 'consent_document';
      storagePath: string;
      mimeType: 'image/jpeg' | 'image/png' | 'image/webp' | 'application/pdf';
      fileSizeBytes: number;
      rightsSource: string;
      rightsVerified: boolean;
    }
  ) =>
    apiRequest<{ id: string }>(`/api/admin/vendors/${vendorId}/media`, {
      method: 'POST',
      token,
      body,
    }),

  createSqliteSnapshot: (token: string) =>
    apiRequest<{
      ok: boolean;
      fileName: string;
      sizeBytes: number;
      sha256Prefix: string;
      integrityOk: boolean;
      candidateCount: number;
      vendorCount: number;
      auditLogCount: number;
      createdAt: string;
    }>('/api/admin/backup/snapshot', { method: 'POST', token }),

  getInternalPreviewMode: (token: string, signal?: AbortSignal) =>
    apiRequest<InternalPreviewModeStatus>('/api/admin/internal-preview/mode', { token, signal }),

  setInternalPreviewMode: (token: string, enabled: boolean, signal?: AbortSignal) =>
    apiRequest<InternalPreviewModeStatus>('/api/admin/internal-preview/mode', {
      method: 'POST',
      token,
      body: { enabled },
      signal,
    }),

  getInternalPreviewVendors: (token: string, signal?: AbortSignal) =>
    apiRequest<InternalPreviewVendorsResponse>('/api/internal-preview/vendors', { token, signal }),

  getInternalPreviewVendorBySlug: (token: string, slug: string) =>
    apiRequest<{
      source: 'internal_preview_candidate_db';
      activeMode: 'internal_preview';
      bannerText: string;
      verified: false;
      published: false;
      vendor: BinhThanhPlace;
    }>(`/api/internal-preview/vendors/${encodeURIComponent(slug)}`, { token }),

  recordInternalPreviewExposure: (
    token: string,
    body: {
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
    }
  ) =>
    apiRequest<{ inserted: boolean; idempotencyKey: string; dataMode: 'internal_preview' }>(
      '/api/internal-preview/exposure',
      { method: 'POST', token, body }
    ),

  getLocationEnrichments: (
    token: string,
    params?: {
      level?: string;
      reviewStatus?: string;
      q?: string;
      hasCoords?: 'all' | 'yes' | 'no';
      duplicateOnly?: boolean;
    }
  ) => {
    const sp = new URLSearchParams();
    if (params?.level && params.level !== 'all') sp.set('level', params.level);
    if (params?.reviewStatus && params.reviewStatus !== 'all') {
      sp.set('reviewStatus', params.reviewStatus);
    }
    if (params?.q) sp.set('q', params.q);
    if (params?.hasCoords && params.hasCoords !== 'all') sp.set('hasCoords', params.hasCoords);
    if (params?.duplicateOnly) sp.set('duplicateOnly', 'true');
    const qs = sp.toString();
    return apiRequest<{
      total: number;
      summary: LocationCoverageSummary;
      items: AdminLocationEnrichmentRow[];
    }>(`/api/admin/location-enrichments${qs ? `?${qs}` : ''}`, { token });
  },

  updateLocationEnrichment: (
    token: string,
    vendorId: string,
    body: {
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
    }
  ) =>
    apiRequest<{
      ok: boolean;
      item: AdminLocationEnrichmentRow;
      summary: LocationCoverageSummary;
    }>(`/api/admin/location-enrichments/${encodeURIComponent(vendorId)}`, {
      method: 'PATCH',
      token,
      body,
    }),

  runLocationEnrichment: (
    token: string,
    body: { dryRun: boolean; preserveManualEdits?: boolean }
  ) =>
    apiRequest<{
      ok: boolean;
      dryRun: boolean;
      totalCandidates: number;
      upsertedRows: number;
      preservedManualRows: number;
      sourceFilesLoaded: string[];
      summary: LocationCoverageSummary;
    }>('/api/admin/location-enrichments/run', { method: 'POST', token, body }),

  // Phase 6 — Product Analytics, Fair Discovery Evaluation Lab, UX Research & CSV Export
  getAnalyticsDashboard: (
    token: string,
    params?: {
      from?: string;
      to?: string;
      catalogMode?: 'public_demo' | 'internal_preview' | 'all';
      originScope?: 'human_valid' | 'staff_test' | 'automated_test' | 'synthetic_simulation' | 'all_non_sim';
      discoveryMethod?: string;
      categoryId?: string;
      zoneCode?: string;
      researchCohort?: string;
    }
  ) => {
    const sp = new URLSearchParams();
    if (params?.from) sp.set('from', params.from);
    if (params?.to) sp.set('to', params.to);
    if (params?.catalogMode) sp.set('catalogMode', params.catalogMode);
    if (params?.originScope) sp.set('originScope', params.originScope);
    if (params?.discoveryMethod && params.discoveryMethod !== 'all') {
      sp.set('discoveryMethod', params.discoveryMethod);
    }
    if (params?.categoryId && params.categoryId !== 'all') sp.set('categoryId', params.categoryId);
    if (params?.zoneCode && params.zoneCode !== 'all') sp.set('zoneCode', params.zoneCode);
    if (params?.researchCohort && params.researchCohort !== 'all') {
      sp.set('researchCohort', params.researchCohort);
    }
    const qs = sp.toString();
    return apiRequest<Record<string, any>>(`/api/admin/analytics/dashboard${qs ? `?${qs}` : ''}`, {
      token,
    });
  },

  runFairDiscoveryExperiment: (
    token: string,
    body: {
      datasetId: 'internal_preview_127' | 'public_demo_18';
      mode: 'food_session' | 'surprise_me';
      sessionCount: number;
      seed?: number;
      visibilityModel?: 'full_card_visibility' | 'position_decay_model';
    }
  ) =>
    apiRequest<{ ok: boolean; report: Record<string, any> }>(
      '/api/admin/analytics/experiments/run',
      { method: 'POST', token, body }
    ),

  createUxResearchRecord: (
    token: string,
    body: {
      participantCode: string;
      cohort?: string;
      taskId: string;
      method: 'current_behavior' | 'goc_an_ngon';
      taskOrder: 'AB' | 'BA';
      durationSeconds?: number | null;
      completionStatus: 'completed' | 'failed' | 'timeout';
      constraintSatisfied: boolean;
      easeOfUse?: number | null;
      confidenceScore?: number | null;
      satisfactionScore?: number | null;
      firstDiscovery?: 'yes' | 'no' | 'unknown';
      notes?: string;
    }
  ) =>
    apiRequest<{ ok: boolean; recordId: string; summary: Record<string, any> }>(
      '/api/admin/analytics/research',
      { method: 'POST', token, body }
    ),

  importUxResearchCsv: (token: string, csvText: string) =>
    apiRequest<{
      ok: boolean;
      importedCount: number;
      errorCount: number;
      errors: Array<{ line: number; reason: string }>;
      summary: Record<string, any>;
    }>('/api/admin/analytics/research/import-csv', {
      method: 'POST',
      token,
      body: { csvText },
    }),

  withdrawUxResearchParticipant: (token: string, participantCode: string) =>
    apiRequest<{ ok: boolean; participantCode: string; deletedRows: number }>(
      `/api/admin/analytics/research/${encodeURIComponent(participantCode)}`,
      { method: 'DELETE', token }
    ),

  downloadAnalyticsCsv: async (
    token: string,
    reportType: string,
    params?: {
      from?: string;
      to?: string;
      catalogMode?: string;
      originScope?: string;
      discoveryMethod?: string;
      categoryId?: string;
      zoneCode?: string;
      researchCohort?: string;
    }
  ): Promise<{ filename: string; content: string }> => {
    const sp = new URLSearchParams();
    sp.set('reportType', reportType);
    if (params?.from) sp.set('from', params.from);
    if (params?.to) sp.set('to', params.to);
    if (params?.catalogMode) sp.set('catalogMode', params.catalogMode);
    if (params?.originScope) sp.set('originScope', params.originScope);
    if (params?.discoveryMethod && params.discoveryMethod !== 'all') {
      sp.set('discoveryMethod', params.discoveryMethod);
    }
    if (params?.categoryId && params.categoryId !== 'all') sp.set('categoryId', params.categoryId);
    if (params?.zoneCode && params.zoneCode !== 'all') sp.set('zoneCode', params.zoneCode);
    if (params?.researchCohort && params.researchCohort !== 'all') {
      sp.set('researchCohort', params.researchCohort);
    }
    const res = await fetch(`/api/admin/analytics/export?${sp.toString()}`, {
      headers: { Authorization: `Bearer ${token}`, Accept: 'text/csv' },
    });
    if (!res.ok) {
      const errData = (await res.json().catch(() => ({}))) as { message?: string };
      throw new Error(errData.message ?? `HTTP ${res.status}`);
    }
    const content = await res.text();
    const disp = res.headers.get('Content-Disposition') ?? '';
    const match = disp.match(/filename="([^"]+)"/);
    return {
      filename: match ? match[1] : `goc-an-ngon-${reportType}.csv`,
      content,
    };
  },
};
