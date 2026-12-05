import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import express from 'express';
import { LocalPhase5Database } from './db-store';
import { createApiRouter } from './api-routes';
import { AnalyticsRepository } from './analytics-repository';
import { runCounterfactualExperiment } from './fair-discovery-lab';
import { sanitizeCsvCell } from './analytics-csv';
import {
  computeJainsFairnessIndex,
  evaluateVendorExposureIntegrity,
  safePercent,
  safeRate,
} from '../src/lib/analytics-metrics';
import { SYNTHETIC_DEMO_PLACES } from '../src/lib/synthetic-demo-catalog';

function createTempTestEnv() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gan-phase6-test-'));
  const dbPath = path.join(dir, 'phase6.sqlite');
  const store = new LocalPhase5Database(dbPath);
  store.ensureCandidatesSeededFromDisk();
  const analytics = new AnalyticsRepository(store);
  return { dir, dbPath, store, analytics };
}

async function startTestServer(store: LocalPhase5Database) {
  const app = express();
  app.use(express.json({ limit: '4mb' }));
  app.use('/api', createApiRouter(store));
  const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const port = (server.address() as AddressInfo).port;
  const baseUrl = `http://127.0.0.1:${port}`;
  return {
    baseUrl,
    close: () =>
      new Promise<void>((resolve, reject) =>
        server.close((err) => (err ? reject(err) : resolve()))
      ),
  };
}

test('Phase 6 — 25 Mandatory Analytics Data Integrity Cases (Section 66)', async () => {
  const { dir, dbPath, store, analytics } = createTempTestEnv();
  try {
    const demoA = SYNTHETIC_DEMO_PLACES[0].id;
    const demoB = SYNTHETIC_DEMO_PLACES[1].id;
    const demoC = SYNTHETIC_DEMO_PLACES[2].id;

    // Register Session S1: eligible = [A, B, C], generated = [A, B]
    const s1 = analytics.registerSession({
      sessionId: 'sess-integrity-1',
      journeyId: 'jrny-test-1',
      catalogMode: 'public_demo',
      eventOrigin: 'human_demo_test',
      discoveryMethod: 'food_session',
      status: 'ok',
      eligibleVendorIds: [demoA, demoB, demoC],
      generatedVendorIds: [demoA, demoB],
    });
    assert.equal(s1.ok, true);

    // Case 1: Eligible without recommendation (demoC -> N=1, G=0, I=0)
    // Case 2: Recommendation generated without impression (demoB -> N=1, G=1, I=0)
    // Case 3: Card < 50% visibility rejected
    const c3 = analytics.recordEvent({
      eventType: 'recommendation_impression',
      sessionId: 'sess-integrity-1',
      catalogMode: 'public_demo',
      eventOrigin: 'human_demo_test',
      discoveryMethod: 'food_session',
      vendorId: demoA,
      metadata: { visibility_ratio: 0.45, dwell_ms: 1500, tab_active: true, rank: 1 },
    });
    assert.equal(c3.accepted, false);
    assert.equal(c3.httpStatus, 400);

    // Case 4: Card >= 50% visibility but < 1000ms rejected
    const c4 = analytics.recordEvent({
      eventType: 'recommendation_impression',
      sessionId: 'sess-integrity-1',
      catalogMode: 'public_demo',
      eventOrigin: 'human_demo_test',
      discoveryMethod: 'food_session',
      vendorId: demoA,
      metadata: { visibility_ratio: 0.75, dwell_ms: 850, tab_active: true, rank: 1 },
    });
    assert.equal(c4.accepted, false);
    assert.equal(c4.httpStatus, 400);

    // Case 6: Hidden mid-dwell / interrupted dwell (<1000ms) rejected
    const c6 = analytics.recordEvent({
      eventType: 'recommendation_impression',
      sessionId: 'sess-integrity-1',
      catalogMode: 'public_demo',
      eventOrigin: 'human_demo_test',
      discoveryMethod: 'food_session',
      vendorId: demoA,
      metadata: { visibility_ratio: 0.9, dwell_ms: 600, tab_active: true, rank: 1 },
    });
    assert.equal(c6.accepted, false);

    // Case 7: Tab hidden rejected
    const c7 = analytics.recordEvent({
      eventType: 'recommendation_impression',
      sessionId: 'sess-integrity-1',
      catalogMode: 'public_demo',
      eventOrigin: 'human_demo_test',
      discoveryMethod: 'food_session',
      vendorId: demoA,
      metadata: { visibility_ratio: 1, dwell_ms: 2000, tab_active: false, rank: 1 },
    });
    assert.equal(c7.accepted, false);
    assert.equal(c7.httpStatus, 400);

    // Case 5: Full D11 impression accepted
    const c5 = analytics.recordEvent({
      eventType: 'recommendation_impression',
      sessionId: 'sess-integrity-1',
      catalogMode: 'public_demo',
      eventOrigin: 'human_demo_test',
      discoveryMethod: 'food_session',
      vendorId: demoA,
      idempotencyKey: 'imp:sess-integrity-1:demoA',
      metadata: { visibility_ratio: 0.85, dwell_ms: 1200, tab_active: true, rank: 1 },
    });
    assert.equal(c5.accepted, true);
    assert.equal(c5.duplicate, false);

    // Case 8 & 9: Page refresh / retry same idempotency key is idempotent
    const c8 = analytics.recordEvent({
      eventType: 'recommendation_impression',
      sessionId: 'sess-integrity-1',
      catalogMode: 'public_demo',
      eventOrigin: 'human_demo_test',
      discoveryMethod: 'food_session',
      vendorId: demoA,
      idempotencyKey: 'imp:sess-integrity-1:demoA',
      metadata: { visibility_ratio: 0.9, dwell_ms: 1500, tab_active: true, rank: 1 },
    });
    assert.equal(c8.httpStatus, 200);
    assert.equal(c8.accepted, false);
    assert.equal(c8.duplicate, true);

    // Case 10: Concurrent duplicate impression requests create only 1 row
    const concurrentResults = await Promise.all(
      Array.from({ length: 5 }, () =>
        Promise.resolve(
          analytics.recordEvent({
            eventType: 'recommendation_impression',
            sessionId: 'sess-integrity-1',
            catalogMode: 'public_demo',
            eventOrigin: 'human_demo_test',
            discoveryMethod: 'food_session',
            vendorId: demoA,
            idempotencyKey: 'imp:sess-integrity-1:demoA',
            metadata: { visibility_ratio: 0.85, dwell_ms: 1200, tab_active: true, rank: 1 },
          })
        )
      )
    );
    assert.ok(concurrentResults.every((r) => r.duplicate === true));

    // Case 11: Impression for vendor NOT in generated recommendations (demoC) rejected
    const c11 = analytics.recordEvent({
      eventType: 'recommendation_impression',
      sessionId: 'sess-integrity-1',
      catalogMode: 'public_demo',
      eventOrigin: 'human_demo_test',
      discoveryMethod: 'food_session',
      vendorId: demoC,
      metadata: { visibility_ratio: 0.9, dwell_ms: 1200, tab_active: true, rank: 3 },
    });
    assert.equal(c11.accepted, false);
    assert.equal(c11.httpStatus, 400);

    // Case 12: Impression for vendor NOT in eligible pool (demoD) rejected
    const demoD = SYNTHETIC_DEMO_PLACES[3].id;
    const c12 = analytics.recordEvent({
      eventType: 'recommendation_impression',
      sessionId: 'sess-integrity-1',
      catalogMode: 'public_demo',
      eventOrigin: 'human_demo_test',
      discoveryMethod: 'food_session',
      vendorId: demoD,
      metadata: { visibility_ratio: 0.9, dwell_ms: 1200, tab_active: true, rank: 1 },
    });
    assert.equal(c12.accepted, false);
    assert.equal(c12.httpStatus, 400);

    // Case 13: Non-existent session -> 404
    const c13 = analytics.recordEvent({
      eventType: 'recommendation_impression',
      sessionId: 'sess-does-not-exist',
      catalogMode: 'public_demo',
      eventOrigin: 'human_demo_test',
      discoveryMethod: 'food_session',
      vendorId: demoA,
      metadata: { visibility_ratio: 0.9, dwell_ms: 1200, tab_active: true, rank: 1 },
    });
    assert.equal(c13.accepted, false);
    assert.equal(c13.httpStatus, 404);

    // Case 14: Expired session -> 410
    const pastIso = new Date(Date.now() - 86400 * 1000).toISOString();
    analytics.registerSession({
      sessionId: 'sess-expired',
      journeyId: 'jrny-exp',
      catalogMode: 'public_demo',
      eventOrigin: 'human_demo_test',
      discoveryMethod: 'food_session',
      status: 'ok',
      eligibleVendorIds: [demoA],
      generatedVendorIds: [demoA],
      ttlSeconds: 60,
      nowIso: pastIso,
    });
    const c14 = analytics.recordEvent({
      eventType: 'recommendation_impression',
      sessionId: 'sess-expired',
      catalogMode: 'public_demo',
      eventOrigin: 'human_demo_test',
      discoveryMethod: 'food_session',
      vendorId: demoA,
      metadata: { visibility_ratio: 0.9, dwell_ms: 1200, tab_active: true, rank: 1 },
    });
    assert.equal(c14.accepted, false);
    assert.equal(c14.httpStatus, 410);

    // Case 15: Invalid vendor for mode rejected
    const c15 = analytics.recordEvent({
      eventType: 'vendor_profile_opened',
      catalogMode: 'public_demo',
      eventOrigin: 'human_demo_test',
      discoveryMethod: 'direct',
      vendorId: 'bt-fake-not-demo',
    });
    assert.equal(c15.accepted, false);
    assert.equal(c15.httpStatus, 400);

    // Case 16 & 20: Internal Preview requires candidate_vendor_id (not vendor_id) and real candidate
    const firstCand = store.db
      .prepare(`SELECT id FROM candidate_vendors LIMIT 1`)
      .get() as { id: string };
    const c16 = analytics.recordEvent({
      eventType: 'vendor_profile_opened',
      catalogMode: 'internal_preview',
      eventOrigin: 'staff_test',
      discoveryMethod: 'direct',
      candidateVendorId: firstCand.id,
    });
    assert.equal(c16.accepted, true);

    const c20Xor = analytics.recordEvent({
      eventType: 'vendor_profile_opened',
      catalogMode: 'internal_preview',
      eventOrigin: 'staff_test',
      discoveryMethod: 'direct',
      vendorId: demoA,
      candidateVendorId: firstCand.id,
    });
    assert.equal(c20Xor.accepted, false);

    // Case 17, 18, 19: Synthetic demo vs synthetic_simulation vs human_demo_test isolation
    const simEv = analytics.recordEvent({
      eventType: 'landing_view',
      catalogMode: 'public_demo',
      eventOrigin: 'synthetic_simulation',
      discoveryMethod: 'direct',
    });
    assert.equal(simEv.accepted, true);

    const humanDash = analytics.getDashboardSnapshot({
      catalogMode: 'public_demo',
      originScope: 'human_valid',
    });
    assert.equal(humanDash.executiveOverview.trafficAndParticipation.landingViews, 0);
    const vA = humanDash.fairDiscovery.observedFoodSession.vendors.find(
      (v: any) => v.vendorId === demoA
    );
    const vB = humanDash.fairDiscovery.observedFoodSession.vendors.find(
      (v: any) => v.vendorId === demoB
    );
    const vC = humanDash.fairDiscovery.observedFoodSession.vendors.find(
      (v: any) => v.vendorId === demoC
    );
    // demoA was eligible & generated in both sess-integrity-1 and sess-expired (24h old), impressed only in sess-integrity-1
    assert.equal(vA?.eligibleSessionsN, 2);
    assert.equal(vA?.generatedSessionsG, 2);
    assert.equal(vA?.actualImpressionsI, 1);
    assert.equal(vB?.generatedSessionsG, 1);
    assert.equal(vB?.actualImpressionsI, 0);
    assert.equal(vC?.eligibleSessionsN, 1);
    assert.equal(vC?.generatedSessionsG, 0);
    assert.equal(vC?.actualImpressionsI, 0);

    // Case 21: Direct I > N corruption flagged as DATA_INTEGRITY_ERROR without clamping
    const badEval = evaluateVendorExposureIntegrity('corrupt-v', 2, 2, 5);
    assert.equal(badEval.integrityStatus, 'DATA_INTEGRITY_ERROR');
    assert.equal(badEval.rawExposureRate, null);
    assert.equal(badEval.smoothedExposureE, null);

    // Case 22: N = 0 returns rawExposureRate = null & smoothed E = 0.5
    const zeroN = evaluateVendorExposureIntegrity('zero-n-v', 0, 0, 0);
    assert.equal(zeroN.integrityStatus, 'valid');
    assert.equal(zeroN.rawExposureRate, null);
    assert.equal(zeroN.smoothedExposureE, 0.5);

    // Case 23: Zero denominators return null (N/A), never 0% or 100%
    assert.equal(safeRate(0, 0), null);
    assert.equal(safePercent(0, 0), null);
    assert.equal(computeJainsFairnessIndex([0, 0, 0]), null);

    // Case 24: SQLite transaction rollback leaves zero phantom rows
    const beforeCount = (
      store.db.prepare(`SELECT COUNT(*) AS cnt FROM analytics_events`).get() as { cnt: number }
    ).cnt;
    assert.throws(() => {
      store.db.exec('BEGIN');
      store.db
        .prepare(
          `INSERT INTO analytics_events (
            event_id, schema_version, event_type, occurred_at, received_at,
            catalog_mode, event_origin, discovery_method, environment, idempotency_key, metadata_json
          ) VALUES ('rollback-1', '6.0.0', 'landing_view', ?, ?, 'public_demo', 'human_demo_test', 'direct', 'demo', 'rb-key-1', '{}')`
        )
        .run(new Date().toISOString(), new Date().toISOString());
      throw new Error('simulated failure');
    });
    store.db.exec('ROLLBACK');
    const afterCount = (
      store.db.prepare(`SELECT COUNT(*) AS cnt FROM analytics_events`).get() as { cnt: number }
    ).cnt;
    assert.equal(afterCount, beforeCount);

    // Case 25: DB close + reopen persists analytics cleanly
    store.close();
    const reopened = new LocalPhase5Database(dbPath);
    const reopenedAnalytics = new AnalyticsRepository(reopened);
    const reopenedDash = reopenedAnalytics.getDashboardSnapshot({
      catalogMode: 'public_demo',
      originScope: 'human_valid',
    });
    assert.equal(reopenedDash.fairDiscovery.observedFoodSession.uniqueImpressedCount, 1);
    reopened.close();
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('Phase 6 — Manual Metric Reconciliation Fixture (Section 67: SQLite = Repository = API = CSV)', async () => {
  const { dir, store, analytics } = createTempTestEnv();
  const srv = await startTestServer(store);
  try {
    // Bootstrap owner to access API & CSV
    const bootRes = await fetch(`${srv.baseUrl}/api/admin/auth/bootstrap`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'owner@gopgoc.vn',
        displayName: 'Owner QA',
        password: 'StrongPassword!2026',
      }),
    });
    assert.equal(bootRes.status, 201);
    const { token } = (await bootRes.json()) as { token: string };

    const vendorA = SYNTHETIC_DEMO_PLACES[0].id;
    const vendorB = SYNTHETIC_DEMO_PLACES[1].id;

    // 10 sessions: Vendor A eligible in 8 (S1..S8), generated in 5 (S1..S5), impressed in 3 (S1..S3)
    for (let i = 1; i <= 10; i += 1) {
      const sid = `reconcile-s${i}`;
      const elig = i <= 8 ? [vendorA, vendorB] : [vendorB];
      const gen = i <= 5 ? [vendorA, vendorB] : [vendorB];
      analytics.registerSession({
        sessionId: sid,
        journeyId: `jrny-rec-${i}`,
        catalogMode: 'public_demo',
        eventOrigin: 'human_demo_test',
        discoveryMethod: 'food_session',
        status: 'ok',
        eligibleVendorIds: elig,
        generatedVendorIds: gen,
      });
      if (i <= 3) {
        const res = analytics.recordEvent({
          eventType: 'recommendation_impression',
          sessionId: sid,
          catalogMode: 'public_demo',
          eventOrigin: 'human_demo_test',
          discoveryMethod: 'food_session',
          vendorId: vendorA,
          idempotencyKey: `rec-imp-${sid}-${vendorA}`,
          metadata: { visibility_ratio: 0.9, dwell_ms: 1400, tab_active: true, rank: 1 },
        });
        assert.equal(res.accepted, true);
      }
    }

    // 1. Check Repository
    const repoSnap = analytics.getDashboardSnapshot({
      catalogMode: 'public_demo',
      originScope: 'human_valid',
    });
    const repoA = repoSnap.fairDiscovery.observedFoodSession.vendors.find(
      (v: any) => v.vendorId === vendorA
    );
    assert.ok(repoA, 'Expected vendorA to exist in observedFoodSession vendors');
    assert.equal(repoA.eligibleSessionsN, 8);
    assert.equal(repoA.generatedSessionsG, 5);
    assert.equal(repoA.actualImpressionsI, 3);
    assert.equal(repoA.rawExposureRate, 0.375); // 3/8 = 37.5%
    assert.equal(repoA.smoothedExposureE, 0.4167); // (3+2)/(8+4) = 5/12 = 0.4167
    assert.equal(repoA.generationRate, 0.625); // 5/8 = 62.5%

    // 2. Check API Dashboard matches Repository identically
    const apiRes = await fetch(
      `${srv.baseUrl}/api/admin/analytics/dashboard?catalogMode=public_demo&originScope=human_valid`,
      { headers: { Authorization: `Bearer ${token}` } }
    );
    assert.equal(apiRes.status, 200);
    assert.ok((apiRes.headers.get('cache-control') ?? '').includes('no-store'));
    const apiSnap = (await apiRes.json()) as any;
    const apiA = apiSnap.fairDiscovery.observedFoodSession.vendors.find(
      (v: any) => v.vendorId === vendorA
    );
    assert.deepEqual(apiA, repoA);

    // 3. Check CSV Export matches Repository & API identically
    const csvRes = await fetch(
      `${srv.baseUrl}/api/admin/analytics/export?reportType=vendor_exposure_summary&catalogMode=public_demo&originScope=human_valid`,
      { headers: { Authorization: `Bearer ${token}` } }
    );
    assert.equal(csvRes.status, 200);
    const csvBytes = new Uint8Array(await csvRes.arrayBuffer());
    assert.equal(csvBytes[0], 0xef, 'CSV must start with UTF-8 BOM byte 0xEF');
    assert.equal(csvBytes[1], 0xbb, 'CSV must start with UTF-8 BOM byte 0xBB');
    assert.equal(csvBytes[2], 0xbf, 'CSV must start with UTF-8 BOM byte 0xBF');
    const csvText = new TextDecoder('utf-8').decode(csvBytes);
    assert.ok(csvText.includes(`${vendorA}`), 'CSV must include Vendor A');
    assert.ok(csvText.includes(',8,5,3,37.5,0.4167,62.5,valid'), 'CSV row values must reconcile 100%');
  } finally {
    await srv.close();
    store.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('Phase 6 — Fair Discovery Evaluation Lab: Reproducibility, 0 Violations & 0 Production DB Pollution (Section 68)', () => {
  const { dir, store } = createTempTestEnv();
  try {
    const eventsBefore = (
      store.db.prepare(`SELECT COUNT(*) AS cnt FROM analytics_events`).get() as { cnt: number }
    ).cnt;
    const legacyBefore = (
      store.db.prepare(`SELECT COUNT(*) AS cnt FROM exposure_events`).get() as { cnt: number }
    ).cnt;

    const run1 = runCounterfactualExperiment(store, {
      datasetId: 'internal_preview_127',
      mode: 'food_session',
      sessionCount: 100,
      seed: 20260601,
      visibilityModel: 'full_card_visibility',
    });
    const run2 = runCounterfactualExperiment(store, {
      datasetId: 'internal_preview_127',
      mode: 'food_session',
      sessionCount: 100,
      seed: 20260601,
      visibilityModel: 'full_card_visibility',
    });

    // Deterministic reproducibility
    assert.deepEqual(run1.algorithmA, run2.algorithmA);
    assert.deepEqual(run1.algorithmB, run2.algorithmB);
    assert.deepEqual(run1.sensitivityBaseline, run2.sensitivityBaseline);
    assert.deepEqual(run1.deltas, run2.deltas);

    // Zero hard constraint or repeat violations
    assert.equal(run1.algorithmA.hardConstraintViolations, 0);
    assert.equal(run1.algorithmB.hardConstraintViolations, 0);
    assert.equal(run1.algorithmB.repeatVendorViolations, 0);
    assert.ok(run1.sensitivityBaseline, 'Sensitivity baseline must be present');

    // Surprise Me mode also has 0 violations
    const surpRun = runCounterfactualExperiment(store, {
      datasetId: 'internal_preview_127',
      mode: 'surprise_me',
      sessionCount: 100,
      seed: 20260602,
      visibilityModel: 'full_card_visibility',
    });
    assert.equal(surpRun.algorithmB.hardConstraintViolations, 0);
    assert.equal(surpRun.algorithmB.repeatVendorViolations, 0);

    // Zero pollution in analytics_events and exposure_events
    const eventsAfter = (
      store.db.prepare(`SELECT COUNT(*) AS cnt FROM analytics_events`).get() as { cnt: number }
    ).cnt;
    const legacyAfter = (
      store.db.prepare(`SELECT COUNT(*) AS cnt FROM exposure_events`).get() as { cnt: number }
    ).cnt;
    assert.equal(eventsAfter, eventsBefore);
    assert.equal(legacyAfter, legacyBefore);
  } finally {
    store.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('Phase 6 — RBAC, Privacy Guardrails, UX Research AB/BA & Anti-CSV-Formula-Injection (Section 65)', async () => {
  const { dir, store } = createTempTestEnv();
  const srv = await startTestServer(store);
  try {
    // 1. Anti-CSV-Formula-Injection preserves valid negative numbers while neutralizing formulas
    assert.equal(sanitizeCsvCell('=SUM(A1:A5)'), "'=SUM(A1:A5)");
    assert.equal(sanitizeCsvCell('+cmd|calc'), "'+cmd|calc");
    assert.equal(sanitizeCsvCell('@HYPERLINK("http://evil")'), `"'@HYPERLINK(""http://evil"")"`);
    assert.equal(sanitizeCsvCell('-cmd|calc'), "'-cmd|calc");
    assert.equal(sanitizeCsvCell('-12.5'), '-12.5');
    assert.equal(sanitizeCsvCell('-0.0412'), '-0.0412');
    assert.equal(sanitizeCsvCell(-12.5), '-12.5');

    // 2. Anonymous blocked from Admin Analytics (401)
    const anonDash = await fetch(`${srv.baseUrl}/api/admin/analytics/dashboard`);
    assert.equal(anonDash.status, 401);

    // 3. Anonymous blocked from tampering with internal_preview or client-supplied aggregates or PII
    const tamperMode = await fetch(`${srv.baseUrl}/api/analytics/events`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        eventType: 'landing_view',
        catalogMode: 'internal_preview',
        discoveryMethod: 'direct',
      }),
    });
    assert.equal(tamperMode.status, 403);

    const tamperAgg = await fetch(`${srv.baseUrl}/api/analytics/events`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        eventType: 'landing_view',
        catalogMode: 'public_demo',
        discoveryMethod: 'direct',
        exposureScore: 0.01,
        N: 999,
      }),
    });
    assert.equal(tamperAgg.status, 400);

    const piiBlocked = await fetch(`${srv.baseUrl}/api/analytics/events`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        eventType: 'landing_view',
        catalogMode: 'public_demo',
        discoveryMethod: 'direct',
        metadata: { email: 'student@ftu.edu.vn', latitude: 10.805 },
      }),
    });
    assert.equal(piiBlocked.status, 400);

    // 4. Bootstrap Owner + create Viewer user -> verify RBAC matrix
    const bootRes = await fetch(`${srv.baseUrl}/api/admin/auth/bootstrap`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'owner2@gopgoc.vn',
        displayName: 'Owner',
        password: 'StrongPassword!2026',
      }),
    });
    const { token: ownerToken } = (await bootRes.json()) as { token: string };

    const createViewerRes = await fetch(`${srv.baseUrl}/api/admin/users`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${ownerToken}`,
      },
      body: JSON.stringify({
        email: 'viewer@gopgoc.vn',
        displayName: 'Viewer QA',
        password: 'ViewerPassword!2026',
        role: 'viewer',
      }),
    });
    assert.equal(createViewerRes.status, 201);

    const loginViewer = await fetch(`${srv.baseUrl}/api/admin/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'viewer@gopgoc.vn',
        password: 'ViewerPassword!2026',
      }),
    });
    const { token: viewerToken } = (await loginViewer.json()) as { token: string };

    // Viewer can read aggregated dashboard (200) but CANNOT access raw events, feedback, export, or research mutations (403)
    assert.equal(
      (await fetch(`${srv.baseUrl}/api/admin/analytics/dashboard`, {
        headers: { Authorization: `Bearer ${viewerToken}` },
      })).status,
      200
    );
    assert.equal(
      (await fetch(`${srv.baseUrl}/api/admin/analytics/events`, {
        headers: { Authorization: `Bearer ${viewerToken}` },
      })).status,
      403
    );
    assert.equal(
      (await fetch(`${srv.baseUrl}/api/admin/analytics/feedback`, {
        headers: { Authorization: `Bearer ${viewerToken}` },
      })).status,
      403
    );
    assert.equal(
      (await fetch(`${srv.baseUrl}/api/admin/analytics/export?reportType=executive_summary`, {
        headers: { Authorization: `Bearer ${viewerToken}` },
      })).status,
      403
    );

    // 5. UX Research AB/BA CRUD + CSV Import + Withdrawal by Owner
    const csvImport = await fetch(`${srv.baseUrl}/api/admin/analytics/research/import-csv`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${ownerToken}`,
      },
      body: JSON.stringify({
        csvText: [
          'participant_code,cohort,task_id,method,task_order,duration_seconds,completion_status,constraint_satisfied,ease_of_use,confidence_score,satisfaction_score,first_discovery',
          'SV-001,qa_cohort,T1,current_behavior,AB,120,completed,true,3,3,3,no',
          'SV-001,qa_cohort,T1,goc_an_ngon,AB,60,completed,true,5,5,5,yes',
          'SV-002,qa_cohort,T1,current_behavior,BA,,timeout,false,2,2,2,no',
          'SV-002,qa_cohort,T1,goc_an_ngon,BA,50,completed,true,4,4,4,yes',
        ].join('\n'),
      }),
    });
    assert.equal(csvImport.status, 201);
    const impJson = (await csvImport.json()) as any;
    assert.equal(impJson.importedCount, 4);
    assert.equal(impJson.summary.currentBehavior.timeoutTasks, 1);
    assert.equal(impJson.summary.gocAnNgon.completionRatePct, 100);
    assert.equal(impJson.summary.comparison.timeReductionPct, 54.17); // (120 - 55)/120

    // Withdrawal deletes all rows for SV-001
    const delRes = await fetch(`${srv.baseUrl}/api/admin/analytics/research/SV-001`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${ownerToken}` },
    });
    assert.equal(delRes.status, 200);
    const delJson = (await delRes.json()) as any;
    assert.equal(delJson.deletedRows, 2);
  } finally {
    await srv.close();
    store.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
