import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { createAppServer } from '../server';
import {
  cleanCandidateRecords,
  loadRawBinhThanhSourceFromDisk,
} from './data-import-pipeline';
import { LocalPhase5Database } from './db-store';
import {
  checkDatabaseHealth,
  EXPECTED_SUPABASE_TABLES,
  resolveRuntimeDataBackend,
} from './supabase-adapter';
import {
  SupabasePhase5DataProvider,
  SupabaseUnavailableError,
} from './supabase-data-provider';
import { evaluateExternalNavigationPolicy } from '../src/lib/map-data-policy';
import {
  isSafeGoogleMapsUrl,
  resolveVendorNavigationAction,
} from '../src/lib/google-maps-url-builder';
import { SYNTHETIC_DEMO_PLACES } from '../src/lib/synthetic-demo-catalog';

async function startTestServer(opts?: {
  supabaseProvider?: SupabasePhase5DataProvider | null;
}) {
  const { app, store } = await createAppServer({
    dbPath: ':memory:',
    mountFrontend: false,
    supabaseProvider: opts?.supabaseProvider,
  });
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = (server.address() as AddressInfo).port;
  const baseUrl = `http://127.0.0.1:${port}`;
  return {
    baseUrl,
    store,
    close: async () => {
      await new Promise<void>((resolve) => server.close(() => resolve()));
      store.close();
    },
  };
}

test('Phase 5B Data Cleaning Pipeline: preserves 127 source records, separates D1/D2/D3 from D5, never auto-publishes', () => {
  const raw = loadRawBinhThanhSourceFromDisk(process.cwd());
  assert.equal(raw.length, 127);

  const cleaned = cleanCandidateRecords(raw);
  assert.equal(cleaned.totalSourceRows, 127);
  assert.equal(cleaned.validCount, 127);
  assert.equal(cleaned.rejectedCount, 0);

  // Đường D5 was NOT renamed — pure D5 addresses must never appear in renamedStreetAliases
  const d5Only = cleaned.records.filter((r) => {
    const lower = r.rawAddress.toLowerCase();
    const mentionsD5 = /\bd5\b/.test(lower);
    const mentionsRenamed =
      /\b(d1|d2|d3)\b/.test(lower) ||
      lower.includes('nguyễn gia trí') ||
      lower.includes('võ oanh') ||
      lower.includes('nguyễn văn thương');
    return mentionsD5 && !mentionsRenamed;
  });
  assert.ok(d5Only.length > 0);
  for (const r of d5Only) {
    assert.equal(r.renamedStreetAliases.length, 0);
  }

  // Exact count of genuinely renamed old/new streets (D1, D2, D3) = 19
  const renamedCount = cleaned.records.filter((r) => r.renamedStreetAliases.length > 0).length;
  assert.equal(renamedCount, 19);
});

test('Phase 5A/5B DB Integrity: anti-(0,0) guard, verified_point evidence check, idempotent import & immutable audit_logs', async () => {
  const ctx = await startTestServer();
  try {
    // 1. Seeded 127 candidates strictly in candidate_vendors, 0 in vendors
    const candCount = ctx.store.db.prepare('SELECT COUNT(*) AS cnt FROM candidate_vendors').get() as { cnt: number };
    const vendCount = ctx.store.db.prepare('SELECT COUNT(*) AS cnt FROM vendors').get() as { cnt: number };
    assert.equal(candCount.cnt, 127);
    assert.equal(vendCount.cnt, 0);

    // 2. Re-running executeCandidateImport is idempotent (0 new rows, 127 skipped)
    const raw = loadRawBinhThanhSourceFromDisk(process.cwd());
    const cleaned = cleanCandidateRecords(raw);
    const reimport = ctx.store.executeCandidateImport(cleaned, {
      dryRun: false,
      actorId: null,
      actorEmail: 'test@gopgoc.vn',
      actorRole: 'owner',
    });
    assert.equal(reimport.importedRows, 0);
    assert.equal(reimport.skippedDuplicateRows, 127);
    assert.equal(reimport.totalCandidatesAfter, 127);

    // 3. Append-only audit_logs blocks UPDATE and DELETE at DB trigger level
    assert.throws(() => {
      ctx.store.db.prepare("UPDATE audit_logs SET action = 'TAMPERED'").run();
    }, /append-only/);
    assert.throws(() => {
      ctx.store.db.prepare('DELETE FROM audit_logs').run();
    }, /append-only/);
  } finally {
    await ctx.close();
  }
});

test('Phase 5E Security & Isolation: Anonymous blocked from Candidate DB, Admin APIs, static /data/*, and candidate slugs', async () => {
  const ctx = await startTestServer();
  try {
    // Public vendors in demo mode return strictly synthetic fixtures (0 real Candidate DB records)
    const pubRes = await fetch(`${ctx.baseUrl}/api/public/vendors`);
    assert.equal(pubRes.status, 200);
    const pubData = (await pubRes.json()) as { source: string; vendors: Array<{ slug: string; name: string }> };
    assert.equal(pubData.source, 'synthetic_demo');
    assert.equal(pubData.vendors.length, SYNTHETIC_DEMO_PLACES.length);
    assert.equal(
      pubData.vendors.some((v) => v.name.includes('Diệu Hương')),
      false
    );

    // Candidate DB slug returns 404 publicly
    const candSlugRes = await fetch(`${ctx.baseUrl}/api/public/vendors/com-chay-dieu-huong`);
    assert.equal(candSlugRes.status, 404);

    // Direct static access to /data/demo/binh_thanh_places.json returns 403
    const staticRes = await fetch(`${ctx.baseUrl}/data/demo/binh_thanh_places.json`);
    assert.equal(staticRes.status, 403);

    // Admin endpoints require authentication (401 for anonymous)
    for (const ep of [
      '/api/admin/overview',
      '/api/admin/candidates',
      '/api/admin/vendors',
      '/api/admin/reports',
      '/api/admin/audit-logs',
      '/api/admin/users',
    ]) {
      const r = await fetch(`${ctx.baseUrl}${ep}`);
      assert.equal(r.status, 401, `Expected 401 on ${ep}, got ${r.status}`);
    }
  } finally {
    await ctx.close();
  }
});

test('Phase 5D/5E End-to-End Auth, RBAC, Verification Workflow, Backend Publication Gate, Report Moderation & Exposure Idempotency', async () => {
  const ctx = await startTestServer();
  try {
    // 1. First-run Owner bootstrap succeeds once and locks afterwards
    const bootRes = await fetch(`${ctx.baseUrl}/api/admin/auth/bootstrap`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'owner@gopgoc.vn',
        displayName: 'PO Test',
        password: 'StrongPassword#2026',
      }),
    });
    assert.equal(bootRes.status, 201);
    const bootData = (await bootRes.json()) as { token: string; user: { id: string; role: string } };
    assert.equal(bootData.user.role, 'owner');
    const ownerHeaders = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${bootData.token}`,
    };

    const secondBoot = await fetch(`${ctx.baseUrl}/api/admin/auth/bootstrap`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'attacker@evil.com',
        displayName: 'Attacker',
        password: 'StrongPassword#2026',
      }),
    });
    assert.equal(secondBoot.status, 409);

    // 2. Owner creates a Viewer and a Verifier; verify strict RBAC
    const createViewerRes = await fetch(`${ctx.baseUrl}/api/admin/users`, {
      method: 'POST',
      headers: ownerHeaders,
      body: JSON.stringify({
        email: 'viewer@gopgoc.vn',
        displayName: 'Viewer Staff',
        password: 'ViewerPassword#2026',
        role: 'viewer',
      }),
    });
    assert.equal(createViewerRes.status, 201);

    const viewerLogin = await fetch(`${ctx.baseUrl}/api/admin/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'viewer@gopgoc.vn', password: 'ViewerPassword#2026' }),
    });
    const viewerToken = ((await viewerLogin.json()) as { token: string }).token;
    const viewerHeaders = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${viewerToken}`,
    };

    // Viewer can read candidates (200) but is forbidden (403) from running import or creating users
    const candListRes = await fetch(`${ctx.baseUrl}/api/admin/candidates?limit=5`, {
      headers: viewerHeaders,
    });
    assert.equal(candListRes.status, 200);
    const candList = (await candListRes.json()) as { total: number; items: Array<{ id: string }> };
    assert.equal(candList.total, 127);

    const viewerImportForbidden = await fetch(`${ctx.baseUrl}/api/admin/import/dry-run`, {
      method: 'POST',
      headers: viewerHeaders,
    });
    assert.equal(viewerImportForbidden.status, 403);

    // Owner cannot self-modify own role
    const selfEscalate = await fetch(`${ctx.baseUrl}/api/admin/users/${bootData.user.id}/role`, {
      method: 'PATCH',
      headers: ownerHeaders,
      body: JSON.stringify({ role: 'admin' }),
    });
    assert.equal(selfEscalate.status, 403);

    // 3. Promote 1 candidate → pending_verification; Backend Publication Gate blocks premature publish
    const candidateId = candList.items[0].id;
    const promoteRes = await fetch(`${ctx.baseUrl}/api/admin/candidates/${candidateId}/promote`, {
      method: 'POST',
      headers: ownerHeaders,
    });
    assert.equal(promoteRes.status, 201);
    const { vendorId } = (await promoteRes.json()) as { vendorId: string };

    const prematurePublish = await fetch(`${ctx.baseUrl}/api/admin/vendors/${vendorId}/publish`, {
      method: 'POST',
      headers: ownerHeaders,
    });
    assert.equal(prematurePublish.status, 422);

    // 4. Anti-(0,0) coordinate guard & verified_point evidence enforcement
    const badCoordRes = await fetch(`${ctx.baseUrl}/api/admin/vendors/${vendorId}/locations`, {
      method: 'POST',
      headers: ownerHeaders,
      body: JSON.stringify({
        locationLabel: 'Bad Zero Coord',
        addressText: '15 D5',
        precisionLevel: 'verified_point',
        lat: 0.001,
        lng: 0.001,
        verificationSource: 'Field survey 2026',
        isPublicApproved: true,
      }),
    });
    assert.equal(badCoordRes.status, 400);

    const missingEvidenceRes = await fetch(`${ctx.baseUrl}/api/admin/vendors/${vendorId}/locations`, {
      method: 'POST',
      headers: ownerHeaders,
      body: JSON.stringify({
        locationLabel: 'No Evidence Point',
        addressText: '15 D5',
        precisionLevel: 'verified_point',
        lat: 10.8061,
        lng: 106.713,
        verificationSource: '',
        isPublicApproved: true,
      }),
    });
    assert.equal(missingEvidenceRes.status, 400);

    // 5. Complete full Verification Workflow (verified location + consent + verification) → Publish → Unpublish
    const goodLocRes = await fetch(`${ctx.baseUrl}/api/admin/vendors/${vendorId}/locations`, {
      method: 'POST',
      headers: ownerHeaders,
      body: JSON.stringify({
        locationLabel: 'Quán chính D5',
        addressText: '40 Đường D5, Bình Thạnh',
        landmarkHint: 'Cách cổng FTU 150m',
        precisionLevel: 'verified_point',
        lat: 10.8061,
        lng: 106.713,
        verificationSource: 'Khảo sát trực tiếp có biên bản 28/11',
        isPublicApproved: true,
      }),
    });
    assert.equal(goodLocRes.status, 201);

    const consentRes = await fetch(`${ctx.baseUrl}/api/admin/vendors/${vendorId}/consents`, {
      method: 'POST',
      headers: ownerHeaders,
      body: JSON.stringify({
        scopeProfile: true,
        scopeLocation: true,
        scopeMedia: true,
        scopeStory: false,
        evidenceRef: 'CONSENT-TEST-001',
        validDays: 90,
      }),
    });
    assert.equal(consentRes.status, 201);

    const verifyRes = await fetch(`${ctx.baseUrl}/api/admin/vendors/${vendorId}/verify`, {
      method: 'POST',
      headers: ownerHeaders,
      body: JSON.stringify({
        verificationSource: 'Khảo sát viên Team GÓP GÓC',
        evidenceNote: 'Đã đối chiếu bảng giá thực tế',
        outcome: 'verified',
        screeningStatus: 'clear',
        freshnessDays: 7,
      }),
    });
    assert.equal(verifyRes.status, 201);

    const publishRes = await fetch(`${ctx.baseUrl}/api/admin/vendors/${vendorId}/publish`, {
      method: 'POST',
      headers: ownerHeaders,
    });
    assert.equal(publishRes.status, 200);

    const unpublishRes = await fetch(`${ctx.baseUrl}/api/admin/vendors/${vendorId}/unpublish`, {
      method: 'POST',
      headers: ownerHeaders,
      body: JSON.stringify({ reason: 'Kiểm thử gỡ công bố' }),
    });
    assert.equal(unpublishRes.status, 200);

    // 6. Community Report submission & Moderation (never auto-mutates vendor)
    const reportSubmit = await fetch(`${ctx.baseUrl}/api/public/reports`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        vendorSlug: 'demo-diem-mau-com-tam-d5',
        vendorName: 'Điểm mẫu 01',
        category: 'suspected_illness',
        summary: 'Kiểm thử gửi báo cáo P0 vào hàng đợi kiểm duyệt',
      }),
    });
    assert.equal(reportSubmit.status, 201);
    const { id: reportId, severity } = (await reportSubmit.json()) as { id: string; severity: string };
    assert.equal(severity, 'critical_p0');

    const modRes = await fetch(`${ctx.baseUrl}/api/admin/reports/${reportId}/moderate`, {
      method: 'PATCH',
      headers: ownerHeaders,
      body: JSON.stringify({
        status: 'resolved',
        moderationReason: 'Đã xác minh quy trình xử lý báo cáo P0',
      }),
    });
    assert.equal(modRes.status, 200);

    // 7. Fair Discovery Exposure Idempotency
    const exp1 = await fetch(`${ctx.baseUrl}/api/public/exposure`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sessionId: 'sess-idem-01',
        mode: 'food',
        eventType: 'impression',
        vendorId: 'sim-bt-01',
      }),
    });
    assert.equal(exp1.status, 201);
    const exp2 = await fetch(`${ctx.baseUrl}/api/public/exposure`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sessionId: 'sess-idem-01',
        mode: 'food',
        eventType: 'impression',
        vendorId: 'sim-bt-01',
      }),
    });
    assert.equal(exp2.status, 200);
    const exp2Body = (await exp2.json()) as { inserted: boolean };
    assert.equal(exp2Body.inserted, false);

    // 8. Logout revokes Bearer token immediately
    const logoutRes = await fetch(`${ctx.baseUrl}/api/admin/auth/logout`, {
      method: 'POST',
      headers: ownerHeaders,
    });
    assert.equal(logoutRes.status, 200);
    const afterLogout = await fetch(`${ctx.baseUrl}/api/admin/overview`, {
      headers: ownerHeaders,
    });
    assert.equal(afterLogout.status, 401);
  } finally {
    await ctx.close();
  }
});

test('Phase 5F Section 44-45: 7-condition D14 Google Maps Navigation Policy & user-friendly labels', () => {
  const demoBlocked = evaluateExternalNavigationPolicy({
    precisionLevel: 'verified_point',
    coords: { lat: 10.8061, lng: 106.713 },
    isSimulatedDemo: false,
    publishedEligible: true,
    appDataMode: 'demo',
    enableRealPilot: false,
  });
  assert.equal(demoBlocked.allowed, false);
  assert.equal(demoBlocked.liveUrl, null);
  assert.equal(demoBlocked.buttonLabel.includes('D14'), false);

  const expiredBlocked = evaluateExternalNavigationPolicy({
    precisionLevel: 'verified_point',
    coords: { lat: 10.8061, lng: 106.713 },
    isSimulatedDemo: false,
    publishedEligible: true,
    appDataMode: 'production',
    enableRealPilot: true,
    isSuspendedOrExpired: true,
  });
  assert.equal(expiredBlocked.allowed, false);
  assert.equal(expiredBlocked.liveUrl, null);

  const noEvidenceBlocked = evaluateExternalNavigationPolicy({
    precisionLevel: 'verified_point',
    coords: { lat: 10.8061, lng: 106.713 },
    isSimulatedDemo: false,
    publishedEligible: true,
    appDataMode: 'production',
    enableRealPilot: true,
    verificationEvidenceValid: false,
  });
  assert.equal(noEvidenceBlocked.allowed, false);

  const allowedVerified = evaluateExternalNavigationPolicy({
    precisionLevel: 'verified_point',
    coords: { lat: 10.8061, lng: 106.713 },
    isSimulatedDemo: false,
    publishedEligible: true,
    appDataMode: 'production',
    enableRealPilot: true,
    verificationEvidenceValid: true,
    isSuspendedOrExpired: false,
  });
  assert.equal(allowedVerified.allowed, true);
  assert.equal(
    allowedVerified.liveUrl,
    'https://www.google.com/maps/dir/?api=1&destination=10.806100,106.713000'
  );
});

test('Phase 5 Audit: Admin API provides full paginated & diacritic-insensitive access to all 127 Candidate DB records while public API returns 18 synthetic demo places', async () => {
  const ctx = await startTestServer();
  try {
    // Public Demo API strictly serves 18 synthetic fixtures (0 Candidate DB leaks)
    const pubRes = await fetch(`${ctx.baseUrl}/api/public/vendors`);
    assert.equal(pubRes.status, 200);
    const pubBody = (await pubRes.json()) as { source: string; vendors: Array<{ id: string }> };
    assert.equal(pubBody.source, 'synthetic_demo');
    assert.equal(pubBody.vendors.length, 18);

    // Bootstrap Owner to query protected /api/admin/candidates
    const bootRes = await fetch(`${ctx.baseUrl}/api/admin/auth/bootstrap`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'audit-owner@gocangon.vn',
        displayName: 'Audit Owner',
        password: 'StrongPassword#2026',
      }),
    });
    assert.equal(bootRes.status, 201);
    const { token } = (await bootRes.json()) as { token: string };
    const headers = { Authorization: `Bearer ${token}` };

    // Paginated traversal: 50 + 50 + 27 = 127 unique candidates
    const p1 = (await (await fetch(`${ctx.baseUrl}/api/admin/candidates?page=1&limit=50`, { headers })).json()) as { total: number; items: Array<{ sourceExternalId: string }> };
    const p2 = (await (await fetch(`${ctx.baseUrl}/api/admin/candidates?page=2&limit=50`, { headers })).json()) as { total: number; items: Array<{ sourceExternalId: string }> };
    const p3 = (await (await fetch(`${ctx.baseUrl}/api/admin/candidates?page=3&limit=50`, { headers })).json()) as { total: number; items: Array<{ sourceExternalId: string }> };
    assert.equal(p1.total, 127);
    assert.equal(p1.items.length, 50);
    assert.equal(p2.items.length, 50);
    assert.equal(p3.items.length, 27);
    const uniqueIds = new Set([...p1.items, ...p2.items, ...p3.items].map((r) => r.sourceExternalId));
    assert.equal(uniqueIds.size, 127);

    // Full fetch in one page (limit=150) returns all 127
    const allRes = (await (await fetch(`${ctx.baseUrl}/api/admin/candidates?page=1&limit=150`, { headers })).json()) as { total: number; items: Array<{ sourceExternalId: string }> };
    assert.equal(allRes.total, 127);
    assert.equal(allRes.items.length, 127);

    // Diacritic-insensitive Vietnamese search works across all 127 candidates
    const searchRes = (await (await fetch(`${ctx.baseUrl}/api/admin/candidates?q=dieu+huong`, { headers })).json()) as { total: number; items: Array<{ normalizedName: string }> };
    assert.ok(searchRes.total >= 1);
    assert.ok(searchRes.items.some((r) => /Diệu Hương/i.test(r.normalizedName)));
  } finally {
    await ctx.close();
  }
});

test('Phase 5 Internal Preview Mode: strict RBAC, 127 Candidate DB serving, Public Demo isolation, exposure separation & revocation', async () => {
  const ctx = await startTestServer();
  try {
    // 1. Anonymous user is strictly blocked (401) from activating or reading Internal Preview
    const anonModeGet = await fetch(`${ctx.baseUrl}/api/admin/internal-preview/mode`);
    assert.equal(anonModeGet.status, 401);

    const anonModePost = await fetch(`${ctx.baseUrl}/api/admin/internal-preview/mode`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ enabled: true }),
    });
    assert.equal(anonModePost.status, 401);

    const anonVendors = await fetch(`${ctx.baseUrl}/api/internal-preview/vendors`);
    assert.equal(anonVendors.status, 401);

    const anonSlug = await fetch(`${ctx.baseUrl}/api/internal-preview/vendors/com-chay-dieu-huong`);
    assert.equal(anonSlug.status, 401);

    // 2. Bootstrap Owner & verify BEFORE activation: /api/internal-preview/vendors returns 403
    const bootRes = await fetch(`${ctx.baseUrl}/api/admin/auth/bootstrap`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'po-preview@gocangon.vn',
        displayName: 'PO Internal Preview',
        password: 'StrongPassword#2026',
      }),
    });
    assert.equal(bootRes.status, 201);
    const { token } = (await bootRes.json()) as { token: string };
    const authHeaders = {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    };

    const preEnableVendors = await fetch(`${ctx.baseUrl}/api/internal-preview/vendors`, {
      headers: authHeaders,
    });
    assert.equal(preEnableVendors.status, 403);

    // 3. Activate Internal Preview Mode via backend-verified endpoint
    const enableRes = await fetch(`${ctx.baseUrl}/api/admin/internal-preview/mode`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ enabled: true }),
    });
    assert.equal(enableRes.status, 200);
    const enableBody = (await enableRes.json()) as {
      activeMode: string;
      enabled: boolean;
      bannerText: string;
      candidateCount: number;
      realPilotEnabled: boolean;
    };
    assert.equal(enableBody.activeMode, 'internal_preview');
    assert.equal(enableBody.enabled, true);
    assert.equal(
      enableBody.bannerText,
      'Chế độ xem nội bộ — Thông tin hàng quán đang được xác minh.'
    );
    assert.equal(enableBody.candidateCount, 127);
    assert.equal(enableBody.realPilotEnabled, false);

    // 4. Fetch all 127 Candidate DB records in Internal Preview Mode
    const ipVendorsRes = await fetch(`${ctx.baseUrl}/api/internal-preview/vendors`, {
      headers: authHeaders,
    });
    assert.equal(ipVendorsRes.status, 200);
    const ipVendorsBody = (await ipVendorsRes.json()) as {
      source: string;
      verified: boolean;
      published: boolean;
      verifiedGpsCount: number;
      total: number;
      vendors: Array<{ id: string; slug: string; name: string; lat?: unknown; lng?: unknown }>;
    };
    assert.equal(ipVendorsBody.source, 'internal_preview_candidate_db');
    assert.equal(ipVendorsBody.verified, false);
    assert.equal(ipVendorsBody.published, false);
    assert.equal(ipVendorsBody.verifiedGpsCount, 0);
    assert.equal(ipVendorsBody.total, 127);
    assert.equal(ipVendorsBody.vendors.length, 127);
    // Zero fabricated GPS coordinates on any candidate
    for (const v of ipVendorsBody.vendors) {
      assert.equal(v.lat, undefined);
      assert.equal(v.lng, undefined);
    }

    // 5. Fetch single Candidate DB vendor profile by slug in Internal Preview Mode
    const sampleSlug = ipVendorsBody.vendors[0].slug;
    const ipSlugRes = await fetch(
      `${ctx.baseUrl}/api/internal-preview/vendors/${encodeURIComponent(sampleSlug)}`,
      { headers: authHeaders }
    );
    assert.equal(ipSlugRes.status, 200);
    const ipSlugBody = (await ipSlugRes.json()) as {
      verified: boolean;
      published: boolean;
      vendor: { slug: string };
    };
    assert.equal(ipSlugBody.verified, false);
    assert.equal(ipSlugBody.published, false);
    assert.equal(ipSlugBody.vendor.slug, sampleSlug);

    // 6. Public Demo routes remain 100% isolated (18 synthetic fixtures, 404 on Candidate DB slug!)
    const pubVendors = (await (await fetch(`${ctx.baseUrl}/api/public/vendors`)).json()) as {
      source: string;
      vendors: Array<{ id: string }>;
    };
    assert.equal(pubVendors.source, 'synthetic_demo');
    assert.equal(pubVendors.vendors.length, 18);

    const pubCandSlug = await fetch(
      `${ctx.baseUrl}/api/public/vendors/${encodeURIComponent(sampleSlug)}`
    );
    assert.equal(pubCandSlug.status, 404);

    // 7. Internal Preview exposure events are strictly isolated in data_mode='internal_preview'
    const ipExp1 = await fetch(`${ctx.baseUrl}/api/internal-preview/exposure`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        sessionId: 'ip-sess-01',
        mode: 'food',
        eventType: 'eligible_opportunity',
        vendorId: ipVendorsBody.vendors[0].id,
      }),
    });
    assert.equal(ipExp1.status, 201);
    const ipExp1Body = (await ipExp1.json()) as { dataMode: string; inserted: boolean };
    assert.equal(ipExp1Body.dataMode, 'internal_preview');
    assert.equal(ipExp1Body.inserted, true);

    const ipExpSummary = (await (
      await fetch(`${ctx.baseUrl}/api/internal-preview/exposure/summary?mode=food`, {
        headers: authHeaders,
      })
    ).json()) as { dataMode: string; stats: Array<{ vendorId: string; eligibleSessions: number }> };
    assert.equal(ipExpSummary.dataMode, 'internal_preview');
    assert.equal(ipExpSummary.stats.length, 1);
    assert.equal(ipExpSummary.stats[0].vendorId, ipVendorsBody.vendors[0].id);

    // Public Demo exposure summary MUST NOT contain Internal Preview exposure events
    const demoExpSummary = (await (
      await fetch(`${ctx.baseUrl}/api/public/exposure/summary?mode=food`)
    ).json()) as { dataMode: string; stats: Array<{ vendorId: string }> };
    assert.equal(demoExpSummary.dataMode, 'demo');
    assert.equal(
      demoExpSummary.stats.some((s) => s.vendorId === ipVendorsBody.vendors[0].id),
      false
    );

    // 8. Disabling Internal Preview Mode immediately blocks /api/internal-preview/vendors (403)
    const disableRes = await fetch(`${ctx.baseUrl}/api/admin/internal-preview/mode`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ enabled: false }),
    });
    assert.equal(disableRes.status, 200);
    const disableBody = (await disableRes.json()) as { activeMode: string; enabled: boolean };
    assert.equal(disableBody.activeMode, 'public_demo');
    assert.equal(disableBody.enabled, false);

    const afterDisable = await fetch(`${ctx.baseUrl}/api/internal-preview/vendors`, {
      headers: authHeaders,
    });
    assert.equal(afterDisable.status, 403);

    // 9. Re-enable and then logout -> logout immediately revokes token & Internal Preview access (401)
    await fetch(`${ctx.baseUrl}/api/admin/internal-preview/mode`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ enabled: true }),
    });
    await fetch(`${ctx.baseUrl}/api/admin/auth/logout`, {
      method: 'POST',
      headers: authHeaders,
    });
    const afterLogout = await fetch(`${ctx.baseUrl}/api/internal-preview/vendors`, {
      headers: authHeaders,
    });
    assert.equal(afterLogout.status, 401);
  } finally {
    await ctx.close();
  }
});

// ============================================================================
// PHASE 5 COMPLETION V3.5 — COMPREHENSIVE HARDENING & VERIFICATION SUITE
// ============================================================================

test('Phase 5 V3.5 Health Check: honest 4-state diagnostics (State A unconfigured, State B unreachable, zero secret leakage)', async () => {
  const ctx = await startTestServer();
  try {
    const res = await fetch(`${ctx.baseUrl}/api/health`);
    assert.equal(res.status, 200);
    const body = (await res.json()) as Record<string, unknown>;
    assert.equal(body.appStatus, 'healthy');
    assert.equal(body.healthState, 'state_a_local_sqlite_staging');
    assert.equal(body.databaseConnected, true);
    assert.equal(body.supabaseConfigured, false);
    assert.equal(body.supabaseConnected, false);
    assert.equal(body.backendDriver, 'local_sqlite_staging');
    assert.equal(body.runtimeDataProviderActive, 'local_sqlite_staging');
    assert.equal(body.schemaVersion, 'phase5-v3.6');
    assert.equal(body.migrationStatus, 'local_sqlite_active');
    assert.equal(body.remoteConnectionReadiness, 'REMOTE_SUPABASE_NOT_CONFIGURED');
    assert.equal(body.dataMode, 'demo');
    assert.equal(body.enableRealPilot, false);

    // Must never leak secret keys or internal admin credentials
    const serialized = JSON.stringify(body);
    assert.equal(serialized.includes('SUPABASE_SECRET_KEY'), false);
    assert.equal(serialized.includes('password_hash'), false);
    assert.equal(serialized.includes('scrypt$'), false);

    // State B check: configured with unreachable endpoint must report state_b_supabase_unreachable honestly
    const unreachable = await checkDatabaseHealth(
      {
        SUPABASE_URL: 'http://127.0.0.1:1',
        SUPABASE_PUBLISHABLE_KEY: 'test-pub-placeholder',
        SUPABASE_SECRET_KEY: 'test-sec-placeholder',
      },
      true
    );
    assert.equal(unreachable.healthState, 'state_b_supabase_unreachable');
    assert.equal(unreachable.appStatus, 'degraded');
    assert.equal(unreachable.supabaseConnected, false);
    assert.equal(unreachable.remoteConnectionReadiness, 'REMOTE_SUPABASE_UNREACHABLE');
  } finally {
    await ctx.close();
  }
});

test('Phase 5 V3.5 SQL Migrations Static Integrity: all 17 tables, RLS enabled, idempotent policies, DB publication gate trigger & taxonomy seed', () => {
  const migDir = path.resolve(process.cwd(), 'supabase', 'migrations');
  const m1 = fs.readFileSync(path.join(migDir, '0001_extensions_and_enums.sql'), 'utf8');
  const m2 = fs.readFileSync(path.join(migDir, '0002_core_schema.sql'), 'utf8');
  const m3 = fs.readFileSync(path.join(migDir, '0003_views_and_functions.sql'), 'utf8');
  const m4 = fs.readFileSync(path.join(migDir, '0004_rls_and_storage_policies.sql'), 'utf8');
  const m5 = fs.readFileSync(path.join(migDir, '0005_seed_taxonomy.sql'), 'utf8');

  // Extensions
  assert.match(m1, /CREATE EXTENSION IF NOT EXISTS pgcrypto/i);
  assert.match(m1, /CREATE EXTENSION IF NOT EXISTS postgis/i);

  // All 17 expected tables exist in 0002 AND have RLS enabled in 0004
  assert.equal(EXPECTED_SUPABASE_TABLES.length, 17);
  for (const tbl of EXPECTED_SUPABASE_TABLES) {
    assert.match(m2, new RegExp(`CREATE TABLE IF NOT EXISTS public\\.${tbl}\\b`), `Missing table ${tbl}`);
    assert.match(
      m4,
      new RegExp(`ALTER TABLE public\\.${tbl} ENABLE ROW LEVEL SECURITY;`),
      `RLS not enabled on ${tbl}`
    );
  }

  // Anti-(0,0) guard, append-only audit_logs trigger, PostGIS sync trigger
  assert.match(m2, /abs\(lat\) < 0\.05 AND abs\(lng\) < 0\.05/);
  assert.match(m2, /trg_audit_logs_immutable/);
  assert.match(m2, /trg_sync_vendor_location_geom/);

  // Hardened Publication Gate + Consent helper + unbypassable DB trigger in 0003
  assert.match(m3, /CREATE OR REPLACE FUNCTION public\.has_active_publication_consent/);
  assert.match(m3, /UNRESOLVED_DUPLICATE_CANDIDATE/);
  assert.match(m3, /UNVERIFIED_OR_REVOKED_PUBLIC_MEDIA/);
  assert.match(m3, /trg_enforce_vendor_publication_gate/);
  assert.match(m3, /GRANT SELECT ON public\.public_published_vendors TO anon, authenticated/);

  // Every CREATE POLICY in 0004 has a preceding DROP POLICY IF EXISTS (idempotency)
  const createCount = (m4.match(/CREATE POLICY /g) ?? []).length;
  const dropCount = (m4.match(/DROP POLICY IF EXISTS /g) ?? []).length;
  assert.ok(createCount >= 25);
  assert.equal(dropCount, createCount);
  assert.match(m4, /has_active_publication_consent\(id\)/);
  assert.match(m4, /storage_private_consents_owner_admin_write/);

  // 0005 Taxonomy seed has exact 6 L1 + 17 L2 = 23 categories
  const l1Count = (m5.match(/, NULL, 1, /g) ?? []).length;
  const l2Count = (m5.match(/', 2, '/g) ?? []).length;
  assert.equal(l1Count, 6);
  assert.equal(l2Count, 17);
});

test('Phase 5 V3.5 Pilot Kill Switch & Switchover Safety: blocks production public routes cleanly without fake demo fallback', async () => {
  const ctx = await startTestServer();
  const prevDataMode = process.env.APP_DATA_MODE;
  const prevRealPilot = process.env.ENABLE_REAL_PILOT;
  const prevKillSwitch = process.env.PILOT_KILL_SWITCH;

  try {
    process.env.APP_DATA_MODE = 'production';
    process.env.ENABLE_REAL_PILOT = 'true';
    process.env.PILOT_KILL_SWITCH = 'true';

    const listRes = await fetch(`${ctx.baseUrl}/api/public/vendors`);
    assert.equal(listRes.status, 503);
    const listBody = (await listRes.json()) as {
      error: string;
      pilotPaused: boolean;
      vendors: unknown[];
    };
    assert.equal(listBody.error, 'PILOT_KILL_SWITCH_ACTIVE');
    assert.equal(listBody.pilotPaused, true);
    assert.equal(listBody.vendors.length, 0);

    const slugRes = await fetch(`${ctx.baseUrl}/api/public/vendors/demo-v01`);
    assert.equal(slugRes.status, 503);

    // Locked production mode (ENABLE_REAL_PILOT=false) MUST ALSO never substitute synthetic demo vendors
    process.env.PILOT_KILL_SWITCH = 'false';
    process.env.ENABLE_REAL_PILOT = 'false';
    const lockedRes = await fetch(`${ctx.baseUrl}/api/public/vendors`);
    assert.equal(lockedRes.status, 503);
    const lockedBody = (await lockedRes.json()) as { error: string; vendors: unknown[] };
    assert.equal(lockedBody.error, 'REAL_PILOT_LOCKED');
    assert.equal(lockedBody.vendors.length, 0);
  } finally {
    if (prevDataMode === undefined) delete process.env.APP_DATA_MODE;
    else process.env.APP_DATA_MODE = prevDataMode;
    if (prevRealPilot === undefined) delete process.env.ENABLE_REAL_PILOT;
    else process.env.ENABLE_REAL_PILOT = prevRealPilot;
    if (prevKillSwitch === undefined) delete process.env.PILOT_KILL_SWITCH;
    else process.env.PILOT_KILL_SWITCH = prevKillSwitch;
    await ctx.close();
  }
});

test('Phase 5 V3.5 Publication Gate Bypass Prevention, Field Verification Workspace APIs & Immediate Unpublish Propagation', async () => {
  const ctx = await startTestServer();
  const prevDataMode = process.env.APP_DATA_MODE;
  const prevRealPilot = process.env.ENABLE_REAL_PILOT;
  const prevKillSwitch = process.env.PILOT_KILL_SWITCH;

  try {
    // Bootstrap Owner
    const bootRes = await fetch(`${ctx.baseUrl}/api/admin/auth/bootstrap`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'owner-v35@gocangon.vn',
        displayName: 'Owner V35',
        password: 'StrongPassword#2026',
      }),
    });
    const { token: ownerToken } = (await bootRes.json()) as { token: string };
    const ownerHeaders = {
      Authorization: `Bearer ${ownerToken}`,
      'Content-Type': 'application/json',
    };

    // Protected routes MUST emit Cache-Control: no-store
    const overviewRes = await fetch(`${ctx.baseUrl}/api/admin/overview`, { headers: ownerHeaders });
    assert.match(String(overviewRes.headers.get('cache-control') ?? ''), /no-store/i);

    // Create Viewer and Verifier accounts to verify RBAC on Field Verification Workspace
    await fetch(`${ctx.baseUrl}/api/admin/users`, {
      method: 'POST',
      headers: ownerHeaders,
      body: JSON.stringify({
        email: 'viewer-v35@gocangon.vn',
        displayName: 'Viewer V35',
        password: 'ViewerPassword#2026',
        role: 'viewer',
      }),
    });
    await fetch(`${ctx.baseUrl}/api/admin/users`, {
      method: 'POST',
      headers: ownerHeaders,
      body: JSON.stringify({
        email: 'verifier-v35@gocangon.vn',
        displayName: 'Verifier V35',
        password: 'VerifierPassword#2026',
        role: 'verifier',
      }),
    });

    const viewerToken = (
      (await (
        await fetch(`${ctx.baseUrl}/api/admin/auth/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: 'viewer-v35@gocangon.vn', password: 'ViewerPassword#2026' }),
        })
      ).json()) as { token: string }
    ).token;

    const verifierToken = (
      (await (
        await fetch(`${ctx.baseUrl}/api/admin/auth/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: 'verifier-v35@gocangon.vn', password: 'VerifierPassword#2026' }),
        })
      ).json()) as { token: string }
    ).token;

    // Pick first candidate & promote to pending_verification
    const candList = (await (
      await fetch(`${ctx.baseUrl}/api/admin/candidates?limit=5`, { headers: ownerHeaders })
    ).json()) as { items: Array<{ id: string; normalizedSlug: string }> };
    const cand = candList.items[0];
    const promoteRes = await fetch(`${ctx.baseUrl}/api/admin/candidates/${cand.id}/promote`, {
      method: 'POST',
      headers: ownerHeaders,
    });
    assert.equal(promoteRes.status, 201);
    const { vendorId, locationId } = (await promoteRes.json()) as {
      vendorId: string;
      locationId: string;
    };

    // Viewer MUST be blocked (403) from adding menu/schedule/media
    const viewerMenu = await fetch(`${ctx.baseUrl}/api/admin/vendors/${vendorId}/menu-items`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${viewerToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Cơm sườn', priceMinVnd: 30000, priceMaxVnd: 40000, priceUnitLabel: 'phần' }),
    });
    assert.equal(viewerMenu.status, 403);

    // Verifier CAN add surveyed menu item, schedule & internal evidence media
    const verHeaders = { Authorization: `Bearer ${verifierToken}`, 'Content-Type': 'application/json' };
    const addMenu = await fetch(`${ctx.baseUrl}/api/admin/vendors/${vendorId}/menu-items`, {
      method: 'POST',
      headers: verHeaders,
      body: JSON.stringify({ name: 'Món khảo sát thực tế', priceMinVnd: 28000, priceMaxVnd: 35000, priceUnitLabel: 'phần' }),
    });
    assert.equal(addMenu.status, 201);

    const addSched = await fetch(`${ctx.baseUrl}/api/admin/vendors/${vendorId}/schedules`, {
      method: 'POST',
      headers: verHeaders,
      body: JSON.stringify({ locationId, weekdayIso: 1, startLocal: '07:00', endLocal: '20:30', slotLabel: 'all' }),
    });
    assert.equal(addSched.status, 201);

    // Add an UNVERIFIED public_approved media -> MUST block Publication Gate even if all other checks pass!
    const addBadPublicMedia = await fetch(`${ctx.baseUrl}/api/admin/vendors/${vendorId}/media`, {
      method: 'POST',
      headers: verHeaders,
      body: JSON.stringify({
        visibility: 'public_approved',
        storagePath: 'vendor-public-media/unverified-photo.jpg',
        mimeType: 'image/jpeg',
        fileSizeBytes: 120000,
        rightsSource: 'Chưa xác minh quyền ảnh',
        rightsVerified: false,
      }),
    });
    assert.equal(addBadPublicMedia.status, 201);

    // Complete location, consent, and verification
    await fetch(`${ctx.baseUrl}/api/admin/vendors/${vendorId}/locations`, {
      method: 'POST',
      headers: verHeaders,
      body: JSON.stringify({
        locationLabel: 'Điểm khảo sát chính',
        addressText: '15 Đường D5, Bình Thạnh',
        landmarkHint: 'Đối diện cổng FTU CSII',
        zoneCode: 'ftu_d5',
        precisionLevel: 'verified_point',
        lat: 10.80612,
        lng: 106.71305,
        verificationSource: 'Khảo sát trực tiếp 29/11 kèm ảnh biển hiệu',
        isPublicApproved: true,
      }),
    });
    await fetch(`${ctx.baseUrl}/api/admin/vendors/${vendorId}/consents`, {
      method: 'POST',
      headers: ownerHeaders,
      body: JSON.stringify({
        scopeProfile: true,
        scopeLocation: true,
        scopeMedia: true,
        scopeStory: false,
        evidenceRef: 'CONSENT-V35-001',
        validDays: 90,
      }),
    });
    await fetch(`${ctx.baseUrl}/api/admin/vendors/${vendorId}/verify`, {
      method: 'POST',
      headers: verHeaders,
      body: JSON.stringify({
        verificationSource: 'Khảo sát trực tiếp 29/11 tại D5',
        evidenceNote: 'Đã đối chiếu giá & giờ bán',
        outcome: 'verified',
        screeningStatus: 'clear',
        freshnessDays: 7,
      }),
    });

    // Verifier MUST NOT be allowed to publish (403)
    const verifierPub = await fetch(`${ctx.baseUrl}/api/admin/vendors/${vendorId}/publish`, {
      method: 'POST',
      headers: verHeaders,
    });
    assert.equal(verifierPub.status, 403);

    // Owner publish MUST STILL FAIL (422) because of unverified public_approved media!
    const blockedByMedia = await fetch(`${ctx.baseUrl}/api/admin/vendors/${vendorId}/publish`, {
      method: 'POST',
      headers: ownerHeaders,
    });
    assert.equal(blockedByMedia.status, 422);
    const blockedBody = (await blockedByMedia.json()) as { failedChecks: string[] };
    assert.ok(blockedBody.failedChecks.includes('UNVERIFIED_OR_REVOKED_PUBLIC_MEDIA'));

    // Fix media rights verification -> now Owner publish succeeds!
    ctx.store.db.prepare('UPDATE vendor_media SET rights_verified = 1 WHERE vendor_id = ?').run(vendorId);
    const publishOk = await fetch(`${ctx.baseUrl}/api/admin/vendors/${vendorId}/publish`, {
      method: 'POST',
      headers: ownerHeaders,
    });
    assert.equal(publishOk.status, 200);

    // Temporarily test production projection & IMMEDIATE Unpublish Propagation
    process.env.APP_DATA_MODE = 'production';
    process.env.ENABLE_REAL_PILOT = 'true';
    process.env.PILOT_KILL_SWITCH = 'false';

    const liveBeforeUnpub = (await (
      await fetch(`${ctx.baseUrl}/api/public/vendors`)
    ).json()) as { vendors: Array<{ id: string; slug: string }> };
    assert.equal(liveBeforeUnpub.vendors.length, 1);
    assert.equal(liveBeforeUnpub.vendors[0].id, vendorId);

    const liveSlugBefore = await fetch(`${ctx.baseUrl}/api/public/vendors/${cand.normalizedSlug}`);
    assert.equal(liveSlugBefore.status, 200);

    // Unpublish immediately removes vendor from public list AND slug returns 404
    const unpubRes = await fetch(`${ctx.baseUrl}/api/admin/vendors/${vendorId}/unpublish`, {
      method: 'POST',
      headers: ownerHeaders,
      body: JSON.stringify({ reason: 'Kiểm thử gỡ công bố tức thì V3.5' }),
    });
    assert.equal(unpubRes.status, 200);

    const liveAfterUnpub = (await (
      await fetch(`${ctx.baseUrl}/api/public/vendors`)
    ).json()) as { vendors: Array<{ id: string }> };
    assert.equal(liveAfterUnpub.vendors.length, 0);

    const liveSlugAfter = await fetch(`${ctx.baseUrl}/api/public/vendors/${cand.normalizedSlug}`);
    assert.equal(liveSlugAfter.status, 404);
  } finally {
    if (prevDataMode === undefined) delete process.env.APP_DATA_MODE;
    else process.env.APP_DATA_MODE = prevDataMode;
    if (prevRealPilot === undefined) delete process.env.ENABLE_REAL_PILOT;
    else process.env.ENABLE_REAL_PILOT = prevRealPilot;
    if (prevKillSwitch === undefined) delete process.env.PILOT_KILL_SWITCH;
    else process.env.PILOT_KILL_SWITCH = prevKillSwitch;
    await ctx.close();
  }
});

test('Phase 5 V3.5 Backup & Isolated Restore Verification: consistent VACUUM INTO preserves all 127 candidates & audit logs', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'goc-an-ngon-backup-test-'));
  const livePath = path.join(tmpDir, 'live.sqlite');
  const backupDir = path.join(tmpDir, 'backups');
  const restoredPath = path.join(tmpDir, 'restored.sqlite');

  const liveStore = new LocalPhase5Database(livePath);
  try {
    liveStore.ensureCandidatesSeededFromDisk(process.cwd());
    liveStore.appendAuditLog({
      actorId: null,
      actorEmail: 'backup-test@gocangon.vn',
      actorRole: 'owner',
      action: 'BACKUP_ROUNDTRIP_TEST',
      targetType: 'database',
      targetId: 'live',
      outcome: 'success',
    });

    const snap = liveStore.createConsistentBackup(backupDir, 'roundtrip_v35.sqlite');
    assert.equal(snap.integrityOk, true);
    assert.equal(snap.candidateCount, 127);
    assert.ok(snap.auditLogCount >= 2);
    assert.ok(snap.sizeBytes > 10_000);
    assert.equal(snap.sha256.length, 64);

    // Restore into a completely separate isolated file and verify full data & append-only triggers
    fs.copyFileSync(snap.backupPath, restoredPath);
    const restoredStore = new LocalPhase5Database(restoredPath);
    try {
      assert.equal(restoredStore.checkIntegrity(), true);
      const cands = restoredStore.db
        .prepare('SELECT COUNT(*) AS cnt FROM candidate_vendors')
        .get() as { cnt: number };
      assert.equal(cands.cnt, 127);
      const marker = restoredStore.db
        .prepare(`SELECT COUNT(*) AS cnt FROM audit_logs WHERE action = 'BACKUP_ROUNDTRIP_TEST'`)
        .get() as { cnt: number };
      assert.equal(marker.cnt, 1);
    } finally {
      restoredStore.close();
    }
  } finally {
    liveStore.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Phase 5 V3.5 D14 Navigation Guard: blocks under PILOT_KILL_SWITCH or inactive multi-location schedule & never leaks personal GPS', () => {
  const killed = evaluateExternalNavigationPolicy({
    precisionLevel: 'verified_point',
    coords: { lat: 10.80612, lng: 106.71305 },
    isSimulatedDemo: false,
    publishedEligible: true,
    appDataMode: 'production',
    enableRealPilot: true,
    pilotKillSwitch: true,
    verificationEvidenceValid: true,
    isSuspendedOrExpired: false,
  });
  assert.equal(killed.allowed, false);
  assert.equal(killed.liveUrl, null);

  const inactiveSlot = evaluateExternalNavigationPolicy({
    precisionLevel: 'verified_point',
    coords: { lat: 10.80612, lng: 106.71305 },
    isSimulatedDemo: false,
    publishedEligible: true,
    appDataMode: 'production',
    enableRealPilot: true,
    pilotKillSwitch: false,
    verificationEvidenceValid: true,
    isSuspendedOrExpired: false,
    scheduleActiveForLocation: false,
  });
  assert.equal(inactiveSlot.allowed, false);
  assert.equal(inactiveSlot.liveUrl, null);

  const allowed = evaluateExternalNavigationPolicy({
    precisionLevel: 'verified_point',
    coords: { lat: 10.80612, lng: 106.71305 },
    isSimulatedDemo: false,
    publishedEligible: true,
    appDataMode: 'production',
    enableRealPilot: true,
    pilotKillSwitch: false,
    verificationEvidenceValid: true,
    isSuspendedOrExpired: false,
    scheduleActiveForLocation: true,
  });
  assert.equal(allowed.allowed, true);
  assert.equal(
    allowed.liveUrl,
    'https://www.google.com/maps/dir/?api=1&destination=10.806120,106.713050'
  );
  assert.equal(allowed.liveUrl?.includes('origin='), false);
});

test('Phase 5 V3.5 Exact 127-Record Data Reconciliation: category breakdown, duplicate count, zero auto-published & zero fabricated GPS', () => {
  const store = new LocalPhase5Database(':memory:');
  try {
    store.ensureCandidatesSeededFromDisk(process.cwd());
    const catRows = store.db
      .prepare(
        `SELECT primary_category_id AS cat, COUNT(*) AS cnt FROM candidate_vendors GROUP BY primary_category_id`
      )
      .all() as Array<{ cat: string; cnt: number }>;
    const byCat = Object.fromEntries(catRows.map((r) => [r.cat, Number(r.cnt)]));
    assert.deepEqual(byCat, {
      lau_nuong: 34,
      an_vat: 32,
      com: 24,
      bun_pho: 19,
      chay: 15,
      nuoc_uong: 3,
    });

    const statusRows = store.db
      .prepare(
        `SELECT candidate_status AS st, COUNT(*) AS cnt FROM candidate_vendors GROUP BY candidate_status`
      )
      .all() as Array<{ st: string; cnt: number }>;
    const byStatus = Object.fromEntries(statusRows.map((r) => [r.st, Number(r.cnt)]));
    assert.deepEqual(byStatus, { candidate: 126, duplicate_review: 1 });

    const pubCount = (
      store.db.prepare(`SELECT COUNT(*) AS cnt FROM vendors WHERE status = 'published'`).get() as {
        cnt: number;
      }
    ).cnt;
    const gpsCount = (
      store.db
        .prepare(`SELECT COUNT(*) AS cnt FROM vendor_locations WHERE precision_level = 'verified_point'`)
        .get() as { cnt: number }
    ).cnt;
    assert.equal(pubCount, 0);
    assert.equal(gpsCount, 0);
  } finally {
    store.close();
  }
});

test('Gate 5.1 V3.6 Static SQL Audit (Migration 0006): exposure_events XOR FK, partial unique indexes, continuous 6-point post-publication validation & RLS refresh', () => {
  const m6 = fs.readFileSync(
    path.resolve(
      process.cwd(),
      'supabase',
      'migrations',
      '0006_exposure_fk_and_post_publish_validation.sql'
    ),
    'utf8'
  );

  // P1: Exposure Events FK separation
  assert.match(m6, /ALTER COLUMN vendor_id DROP NOT NULL/);
  assert.match(
    m6,
    /ADD COLUMN IF NOT EXISTS candidate_vendor_id UUID REFERENCES public\.candidate_vendors\(id\) ON DELETE RESTRICT/
  );
  assert.match(m6, /chk_exposure_target_by_mode/);
  assert.match(m6, /uq_exposure_events_vendor_target/);
  assert.match(m6, /uq_exposure_events_candidate_target/);
  assert.match(m6, /CREATE OR REPLACE FUNCTION public\.record_internal_preview_exposure_event/);
  assert.match(
    m6,
    /GRANT EXECUTE ON FUNCTION public\.record_internal_preview_exposure_event\(TEXT, TEXT, public\.exposure_event_type, UUID\) TO authenticated;/
  );

  // P1: Continuous 6-point post-publication validation in View & RLS policies
  assert.match(m6, /CREATE OR REPLACE FUNCTION public\.is_vendor_currently_publicly_eligible/);
  assert.match(m6, /public\.has_active_publication_consent\(v\.id\)/);
  assert.match(m6, /WHERE public\.is_vendor_currently_publicly_eligible\(v\.id\)/);

  const createPolicyCount = (m6.match(/CREATE POLICY /g) ?? []).length;
  const dropPolicyCount = (m6.match(/DROP POLICY IF EXISTS /g) ?? []).length;
  assert.equal(createPolicyCount, 7);
  assert.equal(dropPolicyCount, createPolicyCount);
});

test('Gate 5.1 V3.6 Local Integration — Post-Publication Continuous Validation across all 6 revocation scenarios', async () => {
  const ctx = await startTestServer();
  const prevDataMode = process.env.APP_DATA_MODE;
  const prevRealPilot = process.env.ENABLE_REAL_PILOT;
  const prevKillSwitch = process.env.PILOT_KILL_SWITCH;

  try {
    const bootRes = await fetch(`${ctx.baseUrl}/api/admin/auth/bootstrap`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'owner-v36@gocangon.vn',
        displayName: 'Owner V36',
        password: 'StrongPassword#2026',
      }),
    });
    const { token } = (await bootRes.json()) as { token: string };
    const headers = {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    };

    const candList = (await (
      await fetch(`${ctx.baseUrl}/api/admin/candidates?limit=3`, { headers })
    ).json()) as { items: Array<{ id: string; normalizedSlug: string }> };
    const cand = candList.items[0];

    const promote = (await (
      await fetch(`${ctx.baseUrl}/api/admin/candidates/${cand.id}/promote`, {
        method: 'POST',
        headers,
      })
    ).json()) as { vendorId: string };
    const vendorId = promote.vendorId;

    const locCreated = (await (
      await fetch(`${ctx.baseUrl}/api/admin/vendors/${vendorId}/locations`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          locationLabel: 'Điểm khảo sát V3.6',
          addressText: '15 Đường D5, Bình Thạnh',
          zoneCode: 'ftu_d5',
          precisionLevel: 'verified_point',
          lat: 10.80612,
          lng: 106.71305,
          verificationSource: 'Khảo sát trực tiếp V3.6 kèm ảnh',
          isPublicApproved: true,
        }),
      })
    ).json()) as { id: string };

    const mediaCreated = (await (
      await fetch(`${ctx.baseUrl}/api/admin/vendors/${vendorId}/media`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          visibility: 'public_approved',
          storagePath: 'vendor-public-media/v36-verified-photo.jpg',
          mimeType: 'image/jpeg',
          fileSizeBytes: 85000,
          rightsSource: 'Chủ quán ký xác nhận quyền dùng ảnh',
          rightsVerified: true,
        }),
      })
    ).json()) as { id: string };

    const consentCreated = (await (
      await fetch(`${ctx.baseUrl}/api/admin/vendors/${vendorId}/consents`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          scopeProfile: true,
          scopeLocation: true,
          scopeMedia: true,
          scopeStory: false,
          evidenceRef: 'CONSENT-V36-001',
          validDays: 90,
        }),
      })
    ).json()) as { id: string };

    await fetch(`${ctx.baseUrl}/api/admin/vendors/${vendorId}/verify`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        verificationSource: 'Khảo sát trực tiếp V3.6',
        outcome: 'verified',
        screeningStatus: 'clear',
        freshnessDays: 7,
      }),
    });

    const pubRes = await fetch(`${ctx.baseUrl}/api/admin/vendors/${vendorId}/publish`, {
      method: 'POST',
      headers,
    });
    assert.equal(pubRes.status, 200);

    process.env.APP_DATA_MODE = 'production';
    process.env.ENABLE_REAL_PILOT = 'true';
    process.env.PILOT_KILL_SWITCH = 'false';

    const expectPublicVisibility = async (expectedCount: number, expectedSlugStatus: number) => {
      const listBody = (await (
        await fetch(`${ctx.baseUrl}/api/public/vendors`)
      ).json()) as { vendors: unknown[] };
      assert.equal(listBody.vendors.length, expectedCount);
      const slugRes = await fetch(`${ctx.baseUrl}/api/public/vendors/${cand.normalizedSlug}`);
      assert.equal(slugRes.status, expectedSlugStatus);
      const runtimeBody = (await (
        await fetch(`${ctx.baseUrl}/api/public/runtime`)
      ).json()) as { publishedVendorCount: number };
      assert.equal(runtimeBody.publishedVendorCount, expectedCount);
    };

    // Baseline: visible when all 6 conditions hold
    await expectPublicVisibility(1, 200);

    // Scenario 1: Consent revoked -> immediately hidden
    const revokeConsent = await fetch(
      `${ctx.baseUrl}/api/admin/vendors/${vendorId}/consents/${consentCreated.id}/revoke`,
      { method: 'PATCH', headers, body: JSON.stringify({ reason: 'Chủ quán rút đồng thuận' }) }
    );
    assert.equal(revokeConsent.status, 200);
    await expectPublicVisibility(0, 404);

    // Restore consent -> visible again
    ctx.store.db.prepare('UPDATE vendor_consents SET revoked_at = NULL WHERE id = ?').run(consentCreated.id);
    await expectPublicVisibility(1, 200);

    // Scenario 2: Consent expired -> immediately hidden
    const pastIso = new Date(Date.now() - 60_000).toISOString();
    const futureIso = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
    ctx.store.db.prepare('UPDATE vendor_consents SET expires_at = ? WHERE id = ?').run(pastIso, consentCreated.id);
    await expectPublicVisibility(0, 404);
    ctx.store.db.prepare('UPDATE vendor_consents SET expires_at = ? WHERE id = ?').run(futureIso, consentCreated.id);
    await expectPublicVisibility(1, 200);

    // Scenario 3: Last public location deactivated -> immediately hidden
    const deactLoc = await fetch(
      `${ctx.baseUrl}/api/admin/vendors/${vendorId}/locations/${locCreated.id}`,
      { method: 'PATCH', headers, body: JSON.stringify({ isActive: false, reason: 'Quán đóng quầy' }) }
    );
    assert.equal(deactLoc.status, 200);
    await expectPublicVisibility(0, 404);
    await fetch(`${ctx.baseUrl}/api/admin/vendors/${vendorId}/locations/${locCreated.id}`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify({ isActive: true }),
    });
    await expectPublicVisibility(1, 200);

    // Scenario 4: Public media rights revoked -> immediately hidden
    const revokeMedia = await fetch(
      `${ctx.baseUrl}/api/admin/vendors/${vendorId}/media/${mediaCreated.id}/revoke`,
      { method: 'PATCH', headers, body: JSON.stringify({ reason: 'Rút quyền sử dụng ảnh' }) }
    );
    assert.equal(revokeMedia.status, 200);
    await expectPublicVisibility(0, 404);
    ctx.store.db
      .prepare('UPDATE vendor_media SET revoked_at = NULL, rights_verified = 1 WHERE id = ?')
      .run(mediaCreated.id);
    await expectPublicVisibility(1, 200);

    // Scenario 5: Verification expired -> immediately hidden
    ctx.store.db.prepare('UPDATE vendors SET expires_at = ? WHERE id = ?').run(pastIso, vendorId);
    await expectPublicVisibility(0, 404);
    ctx.store.db.prepare('UPDATE vendors SET expires_at = ? WHERE id = ?').run(futureIso, vendorId);
    await expectPublicVisibility(1, 200);

    // Scenario 6: Vendor suspended (unpublish) -> immediately hidden
    const unpub = await fetch(`${ctx.baseUrl}/api/admin/vendors/${vendorId}/unpublish`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ reason: 'Tạm ngưng công bố sau kiểm tra' }),
    });
    assert.equal(unpub.status, 200);
    await expectPublicVisibility(0, 404);

    // Verify audit_logs captured all revocation actions
    const auditActions = (
      ctx.store.db.prepare('SELECT action FROM audit_logs').all() as Array<{ action: string }>
    ).map((r) => r.action);
    assert.ok(auditActions.includes('VENDOR_CONSENT_REVOKED'));
    assert.ok(auditActions.includes('VENDOR_LOCATION_STATUS_UPDATED'));
    assert.ok(auditActions.includes('VENDOR_MEDIA_REVOKED'));
    assert.ok(auditActions.includes('VENDOR_UNPUBLISHED'));
  } finally {
    if (prevDataMode === undefined) delete process.env.APP_DATA_MODE;
    else process.env.APP_DATA_MODE = prevDataMode;
    if (prevRealPilot === undefined) delete process.env.ENABLE_REAL_PILOT;
    else process.env.ENABLE_REAL_PILOT = prevRealPilot;
    if (prevKillSwitch === undefined) delete process.env.PILOT_KILL_SWITCH;
    else process.env.PILOT_KILL_SWITCH = prevKillSwitch;
    await ctx.close();
  }
});

test('Gate 5.1 V3.6 Unit/Contract (In-Memory Spy, NOT Live Remote PostgreSQL) — SupabasePhase5DataProvider routes all domains & separates exposure_events FK', async () => {
  assert.equal(resolveRuntimeDataBackend({}), 'local_sqlite_staging');
  assert.equal(
    resolveRuntimeDataBackend({
      SUPABASE_URL: 'https://example.supabase.co',
      SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test',
      SUPABASE_SECRET_KEY: 'sb_secret_test',
    }),
    'supabase_postgres'
  );

  // Build an in-memory spy SupabaseClient (explicitly Unit/Contract test only)
  const insertedRows: Record<string, Array<Record<string, unknown>>> = {
    candidate_vendors: [
      {
        id: '11111111-1111-4111-8111-111111111111',
        source_external_id: 'bt-001',
        normalized_name: 'Quán Spy Contract',
        normalized_slug: 'quan-spy-contract',
        primary_category_id: 'com',
        subcategory_ids: ['com_tam'],
        raw_address: '15 Đường D5',
        location_type: 'mat_tien',
        zone_code: 'ftu_d5',
        candidate_status: 'candidate',
        raw_payload: { id: 'bt-001', name: 'Quán Spy Contract', categories: ['com'] },
      },
    ],
    exposure_events: [],
    community_reports: [],
    audit_logs: [],
  };

  function makeSpyClient() {
    return {
      from(table: string) {
        const rows = insertedRows[table] ?? (insertedRows[table] = []);
        const filters: Array<(r: Record<string, unknown>) => boolean> = [];
        let headOnly = false;
        const builder: Record<string, unknown> = {
          select(_cols?: string, opts?: { head?: boolean }) {
            headOnly = Boolean(opts?.head);
            return builder;
          },
          eq(col: string, val: unknown) {
            filters.push((r) => r[col] === val);
            return builder;
          },
          not() {
            return builder;
          },
          gte() {
            return builder;
          },
          order() {
            return builder;
          },
          limit() {
            return builder;
          },
          async maybeSingle() {
            const matched = rows.filter((r) => filters.every((f) => f(r)));
            return { data: matched[0] ?? null, error: null };
          },
          async insert(payload: Record<string, unknown> | Array<Record<string, unknown>>) {
            const arr = Array.isArray(payload) ? payload : [payload];
            rows.push(...arr);
            return { data: arr, error: null };
          },
          then(resolve: (val: unknown) => void) {
            const matched = rows.filter((r) => filters.every((f) => f(r)));
            resolve(
              headOnly
                ? { data: null, count: matched.length, error: null }
                : { data: matched, count: matched.length, error: null }
            );
          },
        };
        return builder;
      },
    };
  }

  const spy = makeSpyClient();
  const provider = new SupabasePhase5DataProvider({
    adminClient: spy as never,
    publicClient: spy as never,
  });

  // 1. Internal preview projection reads from Supabase candidate_vendors
  const previewPlaces = await provider.listCandidateVendorsAsPreviewPlaces();
  assert.equal(previewPlaces.length, 1);
  assert.equal(previewPlaces[0].slug, 'quan-spy-contract');

  // 2. Internal preview exposure event writes candidate_vendor_id (NOT vendor_id!) per Migration 0006
  const prevExp = await provider.recordExposureEventIdempotent({
    sessionId: 'sess-contract-1',
    mode: 'food',
    eventType: 'eligible_opportunity',
    vendorId: 'bt-001',
    dataMode: 'internal_preview',
  });
  assert.equal(prevExp.inserted, true);
  assert.equal(insertedRows.exposure_events.length, 1);
  assert.equal(insertedRows.exposure_events[0].vendor_id, null);
  assert.equal(
    insertedRows.exposure_events[0].candidate_vendor_id,
    '11111111-1111-4111-8111-111111111111'
  );

  // 3. Production exposure event writes vendor_id (NOT candidate_vendor_id!)
  const prodExp = await provider.recordExposureEventIdempotent({
    sessionId: 'sess-contract-2',
    mode: 'surprise',
    eventType: 'impression',
    vendorId: '22222222-2222-4222-8222-222222222222',
    dataMode: 'production',
  });
  assert.equal(prodExp.inserted, true);
  assert.equal(insertedRows.exposure_events.length, 2);
  assert.equal(insertedRows.exposure_events[1].vendor_id, '22222222-2222-4222-8222-222222222222');
  assert.equal(insertedRows.exposure_events[1].candidate_vendor_id, null);

  // 4. Community report & audit log persist cleanly via provider
  const report = await provider.submitCommunityReport({
    vendorSlug: 'quan-spy-contract',
    vendorName: 'Quán Spy Contract',
    category: 'wrong_info',
    severity: 'normal',
    summary: 'Kiểm thử contract ghi vào Supabase provider',
    suggestedLocationNote: null,
  });
  assert.ok(report.id);
  assert.equal(insertedRows.community_reports.length, 1);
});

test('Gate 5.1 V3.6 Unit/Contract — Zero Silent SQLite Writes when Supabase runtime provider fails (returns 503 DATABASE_UNAVAILABLE)', async () => {
  const failingClient = {
    from() {
      const failResult = {
        data: null,
        count: null,
        error: { message: 'simulated upstream timeout', code: '57014' },
      };
      const builder: Record<string, unknown> = {
        select: () => builder,
        eq: () => builder,
        not: () => builder,
        order: () => builder,
        limit: () => builder,
        maybeSingle: async () => failResult,
        insert: async () => failResult,
        update: () => builder,
        then: (resolve: (v: unknown) => void) => resolve(failResult),
      };
      return builder;
    },
  };

  const failingProvider = new SupabasePhase5DataProvider({
    adminClient: failingClient as never,
    publicClient: failingClient as never,
  });

  const ctx = await startTestServer({ supabaseProvider: failingProvider });
  try {
    const sqliteReportsBefore = (
      ctx.store.db.prepare('SELECT COUNT(*) AS cnt FROM community_reports').get() as { cnt: number }
    ).cnt;

    const res = await fetch(`${ctx.baseUrl}/api/public/reports`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        vendorSlug: 'demo-v01',
        vendorName: 'Demo Vendor',
        category: 'wrong_info',
        summary: 'Kiểm thử từ chối ghi âm thầm vào SQLite khi Supabase lỗi',
      }),
    });

    assert.equal(res.status, 503);
    const body = (await res.json()) as { error: string; backendDriver: string };
    assert.equal(body.error, 'DATABASE_UNAVAILABLE');
    assert.equal(body.backendDriver, 'supabase_postgres');

    // SQLite MUST have ZERO new writes!
    const sqliteReportsAfter = (
      ctx.store.db.prepare('SELECT COUNT(*) AS cnt FROM community_reports').get() as { cnt: number }
    ).cnt;
    assert.equal(sqliteReportsAfter, sqliteReportsBefore);
    assert.ok(new SupabaseUnavailableError('probe') instanceof Error);
  } finally {
    await ctx.close();
  }
});

test('Gate 5.1 V3.6 Preflight — scripts/supabase-verify-rls.ts covers all 8 required security contexts', () => {
  const scriptSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'scripts', 'supabase-verify-rls.ts'),
    'utf8'
  );
  for (const ctxName of [
    'anonymous',
    'authenticated_non_admin',
    'viewer',
    'editor',
    'verifier',
    'moderator',
    'admin',
    'owner',
  ]) {
    assert.ok(scriptSrc.includes(`'${ctxName}'`), `Missing security context ${ctxName}`);
  }
  assert.match(scriptSrc, /ROLE_REVOCATION_IMMEDIATELY_BLOCKS_ACCESS/);
  assert.match(scriptSrc, /PRIVILEGE_ESCALATION_BLOCKED:role_assignments/);
  assert.match(scriptSrc, /POST_PUBLISH_REVOCATION_HIDES_VENDOR_ON_CONSENT_REVOKE/);
  assert.match(scriptSrc, /PUBLICATION_GATE_TRIGGER_BLOCKS_WITHOUT_CONSENT/);
  assert.match(scriptSrc, /AUDIT_LOGS_IMMUTABLE_DELETE_BLOCKED/);
});

// ============================================================================
// DEMO REAL-WORLD MAP ACTIVATION V4.0 (DECISION D38) — BACKEND & DATA QUALITY
// ============================================================================

test('V4.0 (D38) Migration 0007 Static Audit: candidate_location_enrichments constraints, field_verified=false lock & zero public anon grant', () => {
  const m7 = fs.readFileSync(
    path.resolve(
      process.cwd(),
      'supabase',
      'migrations',
      '0007_candidate_location_enrichments.sql'
    ),
    'utf8'
  );
  assert.match(m7, /CREATE TABLE IF NOT EXISTS public\.candidate_location_enrichments/i);
  assert.match(m7, /field_verified BOOLEAN NOT NULL DEFAULT FALSE CHECK \(field_verified = FALSE\)/i);
  assert.match(m7, /abs\(latitude\) < 0\.05 AND abs\(longitude\) < 0\.05/i);
  assert.match(m7, /ENABLE ROW LEVEL SECURITY/i);
  assert.equal(/GRANT SELECT ON public\.candidate_location_enrichments TO anon/i.test(m7), false);
});

test('V4.0 (D38) 127/127 Enrichment Reconciliation, Quality Edge Cases, RBAC & Public/Internal Isolation', async () => {
  const ctx = await startTestServer();
  try {
    // Run deterministic offline-extract location enrichment against the 127 candidates
    ctx.store.ensureLocationEnrichmentsPopulated(process.cwd());

    // 1. Public Demo route remains 100% isolated (18 synthetic places, zero Candidate DB or locationEnrichment leakage)
    const pubRes = await fetch(`${ctx.baseUrl}/api/public/vendors`);
    assert.equal(pubRes.status, 200);
    const pubBody = (await pubRes.json()) as {
      source: string;
      vendors: Array<Record<string, unknown>>;
    };
    assert.equal(pubBody.source, 'synthetic_demo');
    assert.equal(pubBody.vendors.length, 18);
    assert.equal(JSON.stringify(pubBody).includes('Bún Bò Huế Kim Hương'), false);
    assert.equal(
      pubBody.vendors.some((v) => 'locationEnrichment' in v),
      false
    );

    // 2. Anonymous user is strictly blocked (401) from Admin Location Workspace endpoints
    const anonLocGet = await fetch(`${ctx.baseUrl}/api/admin/location-enrichments`);
    assert.equal(anonLocGet.status, 401);
    const anonLocRun = await fetch(`${ctx.baseUrl}/api/admin/location-enrichments/run`, {
      method: 'POST',
    });
    assert.equal(anonLocRun.status, 401);

    // 3. Bootstrap Owner + create Viewer to test RBAC
    const bootRes = await fetch(`${ctx.baseUrl}/api/admin/auth/bootstrap`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'owner-v40@gocangon.vn',
        displayName: 'Owner V40',
        password: 'StrongPassword#2026',
      }),
    });
    assert.equal(bootRes.status, 201);
    const { token: ownerToken } = (await bootRes.json()) as { token: string };
    const ownerHeaders = {
      Authorization: `Bearer ${ownerToken}`,
      'Content-Type': 'application/json',
    };

    await fetch(`${ctx.baseUrl}/api/admin/users`, {
      method: 'POST',
      headers: ownerHeaders,
      body: JSON.stringify({
        email: 'viewer-v40@gocangon.vn',
        displayName: 'Viewer V40',
        password: 'ViewerPassword#2026',
        role: 'viewer',
      }),
    });
    const viewerToken = (
      (await (
        await fetch(`${ctx.baseUrl}/api/admin/auth/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: 'viewer-v40@gocangon.vn', password: 'ViewerPassword#2026' }),
        })
      ).json()) as { token: string }
    ).token;
    const viewerHeaders = {
      Authorization: `Bearer ${viewerToken}`,
      'Content-Type': 'application/json',
    };

    // 4. Verify exact 127/127 reconciliation via Admin Location Enrichments endpoint
    const locRes = await fetch(`${ctx.baseUrl}/api/admin/location-enrichments?limit=200`, {
      headers: ownerHeaders,
    });
    assert.equal(locRes.status, 200);
    const locBody = (await locRes.json()) as {
      total: number;
      summary: {
        totalCandidates: number;
        lookedUpCount: number;
        notLookedUpCount: number;
        levelACount: number;
        levelBCount: number;
        levelBWithPinCount: number;
        levelBAddressOnlyCount: number;
        levelCCount: number;
        levelDCount: number;
        mapReferenceMarkerCount: number;
        fieldVerifiedCount: number;
        publishedVendorCount: number;
      };
      items: Array<{
        vendorId: string;
        locationMatchLevel: string;
        latitude: number | null;
        longitude: number | null;
        mapDisplayAllowed: boolean;
        navigationTargetType: string;
        fieldVerified: boolean;
        reviewStatus: string;
        landmarkLabel: string | null;
        isDuplicateReview?: boolean;
      }>;
    };

    assert.equal(locBody.total, 127);
    assert.equal(locBody.items.length, 127);
    assert.equal(locBody.summary.totalCandidates, 127);
    assert.equal(locBody.summary.lookedUpCount, 127);
    assert.equal(locBody.summary.notLookedUpCount, 0);
    assert.equal(
      locBody.summary.levelACount +
        locBody.summary.levelBCount +
        locBody.summary.levelCCount +
        locBody.summary.levelDCount,
      127
    );
    assert.equal(locBody.summary.levelACount, 1);
    assert.equal(locBody.summary.levelBCount, 69);
    assert.equal(locBody.summary.levelBWithPinCount, 2);
    assert.equal(locBody.summary.levelBAddressOnlyCount, 67);
    assert.equal(locBody.summary.levelCCount, 52);
    assert.equal(locBody.summary.levelDCount, 5);
    assert.equal(locBody.summary.mapReferenceMarkerCount, 55);
    assert.equal(locBody.summary.fieldVerifiedCount, 0);
    assert.equal(locBody.summary.publishedVendorCount, 0);

    // Every single row MUST have fieldVerified === false
    for (const row of locBody.items) {
      assert.equal(row.fieldVerified, false);
    }

    const byId = Object.fromEntries(locBody.items.map((r) => [r.vendorId, r]));

    // Edge Case A: Duplicate-name distinct branches preserved (bt-033 vs bt-035)
    assert.equal(byId['bt-033'].locationMatchLevel, 'level_a_online_matched_venue');
    assert.equal(byId['bt-033'].mapDisplayAllowed, true);
    assert.equal(byId['bt-035'].locationMatchLevel, 'level_d_unresolved_or_review_required');
    assert.equal(byId['bt-035'].mapDisplayAllowed, false);
    assert.equal(byId['bt-035'].latitude, null);
    assert.equal(byId['bt-035'].navigationTargetType, 'search_only');

    // Edge Case B: Dual-address records ("hoặc") held in Level D (bt-095, bt-102)
    assert.equal(byId['bt-095'].locationMatchLevel, 'level_d_unresolved_or_review_required');
    assert.equal(byId['bt-095'].mapDisplayAllowed, false);
    assert.equal(byId['bt-102'].locationMatchLevel, 'level_d_unresolved_or_review_required');
    assert.equal(byId['bt-102'].mapDisplayAllowed, false);

    // Edge Case C: Alley honesty (bt-053 -> Level C alley entrance, NOT fake deep-alley pin)
    assert.equal(byId['bt-053'].locationMatchLevel, 'level_c_landmark_or_area_matched');
    assert.equal(byId['bt-053'].navigationTargetType, 'landmark_dir');
    assert.match(String(byId['bt-053'].landmarkLabel ?? ''), /168/i);

    // Edge Case D: Fixed address without OSM address node (bt-001 -> Level B address_dir, lat=null, zero fabricated GPS)
    assert.equal(byId['bt-001'].locationMatchLevel, 'level_b_address_matched');
    assert.equal(byId['bt-001'].latitude, null);
    assert.equal(byId['bt-001'].longitude, null);
    assert.equal(byId['bt-001'].mapDisplayAllowed, false);
    assert.equal(byId['bt-001'].navigationTargetType, 'address_dir');

    // Edge Case E: Street vendor matched to public landmark (bt-078 -> Level C FTU CS2)
    assert.equal(byId['bt-078'].locationMatchLevel, 'level_c_landmark_or_area_matched');
    assert.equal(byId['bt-078'].mapDisplayAllowed, true);
    assert.equal(byId['bt-078'].navigationTargetType, 'landmark_dir');

    // 5. RBAC & Validation Guards on PATCH /api/admin/location-enrichments/:vendorId
    // Viewer CANNOT edit or re-run batch (403)
    const viewerPatch = await fetch(`${ctx.baseUrl}/api/admin/location-enrichments/bt-033`, {
      method: 'PATCH',
      headers: viewerHeaders,
      body: JSON.stringify({ reviewStatus: 'confirmed' }),
    });
    assert.equal(viewerPatch.status, 403);

    const viewerRun = await fetch(`${ctx.baseUrl}/api/admin/location-enrichments/run`, {
      method: 'POST',
      headers: viewerHeaders,
    });
    assert.equal(viewerRun.status, 403);

    // Owner CANNOT pass fieldVerified=true (400)
    const fakeFieldVerify = await fetch(`${ctx.baseUrl}/api/admin/location-enrichments/bt-033`, {
      method: 'PATCH',
      headers: ownerHeaders,
      body: JSON.stringify({ fieldVerified: true }),
    });
    assert.equal(fakeFieldVerify.status, 400);

    // Owner CANNOT save (0,0) or outside-Bình-Thạnh coordinates (400)
    const zeroCoord = await fetch(`${ctx.baseUrl}/api/admin/location-enrichments/bt-033`, {
      method: 'PATCH',
      headers: ownerHeaders,
      body: JSON.stringify({ latitude: 0, longitude: 0, mapDisplayAllowed: true }),
    });
    assert.equal(zeroCoord.status, 400);

    const outsideBt = await fetch(`${ctx.baseUrl}/api/admin/location-enrichments/bt-033`, {
      method: 'PATCH',
      headers: ownerHeaders,
      body: JSON.stringify({ latitude: 21.0285, longitude: 105.8542, mapDisplayAllowed: true }),
    });
    assert.equal(outsideBt.status, 400);

    // Owner CAN confirm bt-033 and revoke bt-078, writing audit_logs
    const confirmRes = await fetch(`${ctx.baseUrl}/api/admin/location-enrichments/bt-033`, {
      method: 'PATCH',
      headers: ownerHeaders,
      body: JSON.stringify({
        reviewStatus: 'confirmed',
        reviewNotes: 'Xác nhận đối chiếu OSM ODbL cho demo nội bộ.',
      }),
    });
    assert.equal(confirmRes.status, 200);
    const confirmBody = (await confirmRes.json()) as {
      ok: boolean;
      item: { reviewStatus: string; fieldVerified: boolean };
    };
    assert.equal(confirmBody.ok, true);
    assert.equal(confirmBody.item.reviewStatus, 'confirmed');
    assert.equal(confirmBody.item.fieldVerified, false);

    // 6. Enable Internal Preview Mode & verify /api/internal-preview/vendors returns all 127 enriched places + summary
    await fetch(`${ctx.baseUrl}/api/admin/internal-preview/mode`, {
      method: 'POST',
      headers: ownerHeaders,
      body: JSON.stringify({ enabled: true }),
    });
    const ipRes = await fetch(`${ctx.baseUrl}/api/internal-preview/vendors`, {
      headers: ownerHeaders,
    });
    assert.equal(ipRes.status, 200);
    const ipBody = (await ipRes.json()) as {
      total: number;
      verified: boolean;
      published: boolean;
      verifiedGpsCount: number;
      locationCoverageSummary: { totalCandidates: number; mapReferenceMarkerCount: number };
      vendors: Array<{
        id: string;
        locationEnrichment?: { locationMatchLevel: string; fieldVerified: boolean };
      }>;
    };
    assert.equal(ipBody.total, 127);
    assert.equal(ipBody.verified, false);
    assert.equal(ipBody.published, false);
    assert.equal(ipBody.verifiedGpsCount, 0);
    assert.equal(ipBody.locationCoverageSummary.totalCandidates, 127);
    assert.equal(ipBody.locationCoverageSummary.mapReferenceMarkerCount, 55);
    assert.equal(
      ipBody.vendors.every((v) => v.locationEnrichment && v.locationEnrichment.fieldVerified === false),
      true
    );

    // Verify audit_logs captured enrichment update
    const auditActions = (
      ctx.store.db.prepare('SELECT action FROM audit_logs').all() as Array<{ action: string }>
    ).map((r) => r.action);
    assert.ok(auditActions.includes('LOCATION_ENRICHMENT_UPDATED'));
  } finally {
    await ctx.close();
  }
});

test('G5D V4.1 DEF-G5D-01 & DEF-G5D-02: Persistent OSM extract auto-heal, zero Phú Nhuận/Gò Vấp coords, and 127/127 Google Maps URL audit', async () => {
  const { resolveVendorNavigationAction, isSafeGoogleMapsUrl } = await import(
    '../src/lib/google-maps-url-builder'
  );
  const store = new LocalPhase5Database(':memory:');
  try {
    store.ensureCandidatesSeededFromDisk(process.cwd());
    // Simulate a degraded DB that was populated with 0 pins (e.g. dot-dir wiped)
    store.ensureLocationEnrichmentsPopulated(process.cwd());
    store.db
      .prepare(
        `UPDATE candidate_location_enrichments SET latitude = NULL, longitude = NULL, map_display_allowed = 0, source_license = 'none'`
      )
      .run();
    assert.equal(store.getLocationCoverageSummary().mapReferenceMarkerCount, 0);

    // Self-heal from persistent server/data/osm_binh_thanh_odbl_reference.json
    const healed = store.ensureLocationEnrichmentsPopulated(process.cwd());
    assert.equal(healed.alreadyPopulated, false);
    assert.equal(healed.summary.mapReferenceMarkerCount, 55);
    assert.equal(healed.summary.uniqueMapCoordCount, 30);
    assert.equal(healed.summary.sharedLandmarkCoordCount, 9);

    const { items } = store.listAdminLocationEnrichments();
    assert.equal(items.length, 127);
    const byId = Object.fromEntries(items.map((x) => [x.vendorId, x]));

    // DEF-G5D-02: Thanh Đa vendors MUST be on Thanh Đa peninsula (lng >= 106.715), NOT Phú Nhuận (106.6846)
    for (const tdId of ['bt-075', 'bt-081', 'bt-086', 'bt-096', 'bt-104']) {
      assert.equal(byId[tdId].mapDisplayAllowed, true, `${tdId} should have valid Thanh Đa pin`);
      assert.ok((byId[tdId].longitude ?? 0) >= 106.715, `${tdId} lng must be in Thanh Đa, got ${byId[tdId].longitude}`);
      assert.equal(byId[tdId].locationSourceUrl?.includes('7017574256'), false);
    }

    // DEF-G5D-02: bt-061 (17 Phan Văn Trị, Bình Thạnh) MUST NOT match Gò Vấp Hẻm 468 node/6791460508
    assert.equal(byId['bt-061'].locationMatchLevel, 'level_b_address_matched');
    assert.equal(byId['bt-061'].mapDisplayAllowed, false);
    assert.equal(byId['bt-061'].latitude, null);
    assert.equal(byId['bt-061'].navigationTargetType, 'address_dir');

    // Automated 127/127 Google Maps URL structural & privacy audit (Section 12)
    let coordDir = 0;
    let addrDir = 0;
    let lmDir = 0;
    let searchOnly = 0;
    for (const row of items) {
      const nav = resolveVendorNavigationAction({
        isInternalPreviewActive: true,
        isSimulatedDemo: false,
        vendorName: row.vendorName,
        rawAddress: row.originalAddress,
        enrichment: row,
      });
      assert.equal(nav.allowed, true, `Navigation must be resolved for ${row.vendorId}`);
      assert.ok(nav.url && isSafeGoogleMapsUrl(nav.url), `Unsafe URL for ${row.vendorId}: ${nav.url}`);
      assert.equal(nav.url.includes('origin='), false);
      assert.equal(nav.url.includes('place_id='), false);
      assert.ok(nav.url.length < 2048);

      if (nav.targetType === 'coordinate_dir') coordDir += 1;
      else if (nav.targetType === 'address_dir') addrDir += 1;
      else if (nav.targetType === 'landmark_dir') lmDir += 1;
      else if (nav.targetType === 'search_only') searchOnly += 1;
    }
    assert.equal(coordDir + addrDir + lmDir + searchOnly, 127);
    assert.equal(coordDir, 3);
    assert.equal(addrDir, 67);
    assert.equal(lmDir, 52);
    assert.equal(searchOnly, 5);
  } finally {
    store.close();
  }
});

test('G5D V4.1 DEF-G5D-05: Owner Bootstrap Setup Code, Disabled Lock, Role Override Guard, Atomicity & Admin->Owner Escalation Block', async () => {
  const prevSetup = process.env.ADMIN_BOOTSTRAP_SETUP_CODE;
  const prevDisabled = process.env.ADMIN_BOOTSTRAP_DISABLED;
  const ctx = await startTestServer();
  try {
    // 1. ADMIN_BOOTSTRAP_DISABLED=true locks bootstrap completely
    process.env.ADMIN_BOOTSTRAP_DISABLED = 'true';
    const disabledStatus = (await (await fetch(`${ctx.baseUrl}/api/admin/auth/status`)).json()) as {
      needsBootstrap: boolean;
      bootstrapDisabled: boolean;
    };
    assert.equal(disabledStatus.needsBootstrap, false);
    assert.equal(disabledStatus.bootstrapDisabled, true);

    const disabledPost = await fetch(`${ctx.baseUrl}/api/admin/auth/bootstrap`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'blocked@gocangon.vn',
        displayName: 'Blocked',
        password: 'StrongPassword#2026',
      }),
    });
    assert.equal(disabledPost.status, 403);
    delete process.env.ADMIN_BOOTSTRAP_DISABLED;

    // 2. ADMIN_BOOTSTRAP_SETUP_CODE rejects wrong/missing code and accepts exact code
    process.env.ADMIN_BOOTSTRAP_SETUP_CODE = 'G5D-SECRET-CODE-99';
    const wrongCode = await fetch(`${ctx.baseUrl}/api/admin/auth/bootstrap`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'owner@gocangon.vn',
        displayName: 'Owner G5D',
        password: 'StrongPassword#2026',
        setupCode: 'WRONG-CODE',
      }),
    });
    assert.equal(wrongCode.status, 403);

    // 3. Reject client-supplied non-owner role tampering
    const roleTamper = await fetch(`${ctx.baseUrl}/api/admin/auth/bootstrap`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'owner@gocangon.vn',
        displayName: 'Owner G5D',
        password: 'StrongPassword#2026',
        setupCode: 'G5D-SECRET-CODE-99',
        role: 'admin',
      }),
    });
    assert.equal(roleTamper.status, 400);

    // 4. Valid bootstrap succeeds once, second attempt fails 409 ALREADY_BOOTSTRAPPED
    const okBoot = await fetch(`${ctx.baseUrl}/api/admin/auth/bootstrap`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'owner-g5d@gocangon.vn',
        displayName: 'Owner G5D',
        password: 'OwnerPassword#2026',
        setupCode: 'G5D-SECRET-CODE-99',
      }),
    });
    assert.equal(okBoot.status, 201);
    const { token: ownerToken, user: ownerUser } = (await okBoot.json()) as {
      token: string;
      user: { id: string; role: string };
    };
    assert.equal(ownerUser.role, 'owner');

    const secondBoot = await fetch(`${ctx.baseUrl}/api/admin/auth/bootstrap`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'second-owner@gocangon.vn',
        displayName: 'Second Owner',
        password: 'OwnerPassword#2026',
        setupCode: 'G5D-SECRET-CODE-99',
      }),
    });
    assert.equal(secondBoot.status, 409);

    // 5. Owner creates an Admin and an Editor
    const ownerHeaders = { Authorization: `Bearer ${ownerToken}`, 'Content-Type': 'application/json' };
    const createAdmin = await fetch(`${ctx.baseUrl}/api/admin/users`, {
      method: 'POST',
      headers: ownerHeaders,
      body: JSON.stringify({
        email: 'ops-admin@gocangon.vn',
        displayName: 'Ops Admin',
        password: 'AdminPassword#2026',
        role: 'admin',
      }),
    });
    assert.equal(createAdmin.status, 201);

    const createEditor = await fetch(`${ctx.baseUrl}/api/admin/users`, {
      method: 'POST',
      headers: ownerHeaders,
      body: JSON.stringify({
        email: 'ops-editor@gocangon.vn',
        displayName: 'Ops Editor',
        password: 'EditorPassword#2026',
        role: 'editor',
      }),
    });
    assert.equal(createEditor.status, 201);
    const { user: editorUser } = (await createEditor.json()) as { user: { id: string } };

    // Login as Ops Admin (role='admin')
    const adminLogin = (await (
      await fetch(`${ctx.baseUrl}/api/admin/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'ops-admin@gocangon.vn', password: 'AdminPassword#2026' }),
      })
    ).json()) as { token: string };
    const adminHeaders = { Authorization: `Bearer ${adminLogin.token}`, 'Content-Type': 'application/json' };

    // Admin CANNOT create a new Owner (403 OWNER_ROLE_PROTECTED)
    const adminCreateOwner = await fetch(`${ctx.baseUrl}/api/admin/users`, {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({
        email: 'rogue-owner@gocangon.vn',
        displayName: 'Rogue Owner',
        password: 'RoguePassword#2026',
        role: 'owner',
      }),
    });
    assert.equal(adminCreateOwner.status, 403);

    // Admin CANNOT promote Editor to Owner (403 OWNER_ROLE_PROTECTED)
    const adminPromoteOwner = await fetch(`${ctx.baseUrl}/api/admin/users/${editorUser.id}/role`, {
      method: 'PATCH',
      headers: adminHeaders,
      body: JSON.stringify({ role: 'owner' }),
    });
    assert.equal(adminPromoteOwner.status, 403);

    // Admin CANNOT demote existing Owner (403 OWNER_ROLE_PROTECTED)
    const adminDemoteOwner = await fetch(`${ctx.baseUrl}/api/admin/users/${ownerUser.id}/role`, {
      method: 'PATCH',
      headers: adminHeaders,
      body: JSON.stringify({ role: 'viewer' }),
    });
    assert.equal(adminDemoteOwner.status, 403);

    // Admin CAN still legitimately update Editor -> Verifier (200)
    const adminUpdateEditor = await fetch(`${ctx.baseUrl}/api/admin/users/${editorUser.id}/role`, {
      method: 'PATCH',
      headers: adminHeaders,
      body: JSON.stringify({ role: 'verifier' }),
    });
    assert.equal(adminUpdateEditor.status, 200);
  } finally {
    if (prevSetup === undefined) delete process.env.ADMIN_BOOTSTRAP_SETUP_CODE;
    else process.env.ADMIN_BOOTSTRAP_SETUP_CODE = prevSetup;
    if (prevDisabled === undefined) delete process.env.ADMIN_BOOTSTRAP_DISABLED;
    else process.env.ADMIN_BOOTSTRAP_DISABLED = prevDisabled;
    await ctx.close();
  }
});

test('Phase 7 DEF-P7-01 Static Source Pack Isolation: blocks /assets/aistudio docs/json/pdf/py, /docs/*, /scripts/*, /.env while preserving allowlisted hero media', async () => {
  const ctx = await startTestServer();
  try {
    const blockedPaths = [
      '/assets/aistudio/API_CONTRACT_90ad563e.md',
      '/assets/aistudio/vendor_consents_09d0b6bf.json',
      '/assets/aistudio/DESIGN_THINKING_COURSE_c84e6813.pdf',
      '/assets/aistudio/test_reference_e9587a4c.py',
      '/assets/aistudio/Paste_December_02__2026_-_8_03AM_1e57f569',
      '/docs/DECISIONS.md',
      '/scripts/run-fair-discovery-experiment.ts',
      '/supabase/migrations/0001_phase5_core_schema.sql',
      '/tests/reference_engine.py',
      '/.env',
      '/data/.local_backend/goc_an_ngon_phase5.sqlite',
    ];
    for (const p of blockedPaths) {
      const res = await fetch(`${ctx.baseUrl}${p}`);
      assert.equal(res.status, 403, `Expected 403 for blocked static path ${p}`);
      const body = (await res.json()) as { error?: string };
      assert.equal(body.error, 'FORBIDDEN_STATIC_ACCESS');
    }
  } finally {
    await ctx.close();
  }
});

test('Phase 7C Full 127-Record Google Maps URL Audit: 100% HTTPS api=1, 122 directions + 5 search, zero origin/place_id/(0,0)/synthetic leakage', () => {
  const store = new LocalPhase5Database(':memory:');
  try {
    store.ensureCandidatesSeededFromDisk(process.cwd());
    store.ensureLocationEnrichmentsPopulated(process.cwd());
    const places = store.listCandidateVendorsAsPreviewPlaces();
    assert.equal(places.length, 127);

    const synthNames = new Set(SYNTHETIC_DEMO_PLACES.map((p) => p.name.toLowerCase()));
    let dirCount = 0;
    let searchCount = 0;

    for (const place of places) {
      const nav = resolveVendorNavigationAction({
        isInternalPreviewActive: true,
        isSimulatedDemo: false,
        vendorName: place.name,
        rawAddress: place.address,
        enrichment: place.locationEnrichment ?? null,
      });
      assert.ok(nav.url, `Missing Google Maps URL for ${place.id}`);
      assert.equal(isSafeGoogleMapsUrl(nav.url), true, `Unsafe URL for ${place.id}: ${nav.url}`);
      if (nav.actionKind === 'directions') dirCount++;
      else if (nav.actionKind === 'search') searchCount++;

      const parsed = new URL(nav.url);
      assert.equal(parsed.protocol, 'https:');
      assert.equal(parsed.hostname, 'www.google.com');
      assert.equal(parsed.searchParams.get('api'), '1');
      assert.equal(parsed.searchParams.has('origin'), false);
      assert.equal(parsed.searchParams.has('destination_place_id'), false);
      assert.equal(parsed.searchParams.has('query_place_id'), false);
      const dest = parsed.searchParams.get('destination') ?? parsed.searchParams.get('query') ?? '';
      assert.equal(dest.includes('0,0'), false);
      assert.equal(dest.includes('null'), false);
      assert.equal(synthNames.has(place.name.toLowerCase()), false);
    }

    assert.equal(dirCount, 122);
    assert.equal(searchCount, 5);

    for (const sp of SYNTHETIC_DEMO_PLACES) {
      const nav = resolveVendorNavigationAction({
        isInternalPreviewActive: false,
        isSimulatedDemo: true,
        vendorName: sp.name,
        rawAddress: sp.address,
        enrichment: null,
      });
      assert.equal(nav.actionKind, 'disabled');
      assert.equal(nav.url, null);
    }
  } finally {
    store.close();
  }
});






