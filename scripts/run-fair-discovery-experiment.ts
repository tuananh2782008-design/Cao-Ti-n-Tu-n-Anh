import { LocalPhase5Database } from '../server/db-store';
import { AnalyticsRepository } from '../server/analytics-repository';
import {
  runCounterfactualExperiment,
  type ExperimentDatasetId,
  type ExperimentMode,
} from '../server/fair-discovery-lab';

/**
 * Reproducible CLI Runner for Phase 6C Fair Discovery Evaluation Lab.
 * Executes deterministic counterfactual experiments on isolated in-memory ExposureDataProvider
 * and persists metadata + results strictly into `fair_discovery_experiments` (NEVER touching
 * product `analytics_events` or `exposure_events`).
 */

const BENCHMARK_CONFIGS: ReadonlyArray<{
  datasetId: ExperimentDatasetId;
  mode: ExperimentMode;
  sessionCount: number;
  seed: number;
  visibilityModel: 'full_card_visibility' | 'position_decay_model';
}> = [
  { datasetId: 'internal_preview_127', mode: 'food_session', sessionCount: 100, seed: 20261201, visibilityModel: 'full_card_visibility' },
  { datasetId: 'internal_preview_127', mode: 'food_session', sessionCount: 500, seed: 20261201, visibilityModel: 'full_card_visibility' },
  { datasetId: 'internal_preview_127', mode: 'food_session', sessionCount: 1000, seed: 20261201, visibilityModel: 'full_card_visibility' },
  { datasetId: 'internal_preview_127', mode: 'food_session', sessionCount: 500, seed: 20261201, visibilityModel: 'position_decay_model' },
  { datasetId: 'internal_preview_127', mode: 'surprise_me', sessionCount: 500, seed: 20261201, visibilityModel: 'full_card_visibility' },
  { datasetId: 'public_demo_18', mode: 'food_session', sessionCount: 500, seed: 20261201, visibilityModel: 'full_card_visibility' },
];

const store = new LocalPhase5Database();
store.ensureCandidatesSeededFromDisk(process.cwd());
store.ensureLocationEnrichmentsPopulated(process.cwd());

const repo = new AnalyticsRepository(store);

const beforeEventsCount = (
  store.db.prepare('SELECT COUNT(*) AS cnt FROM analytics_events').get() as { cnt: number }
).cnt;
const beforeExposureCount = (
  store.db.prepare('SELECT COUNT(*) AS cnt FROM exposure_events').get() as { cnt: number }
).cnt;

const summaryRows: Array<Record<string, unknown>> = [];

for (const cfg of BENCHMARK_CONFIGS) {
  const report = runCounterfactualExperiment(store, {
    ...cfg,
    environment: 'demo_local',
  });
  const expId =
    cfg.visibilityModel === 'position_decay_model'
      ? `${report.experimentId}-posdecay`
      : report.experimentId;

  repo.saveExperiment({
    experimentId: expId,
    datasetId: report.datasetId,
    datasetHash: report.datasetHash,
    algorithmVersion: report.algorithmVersion,
    businessRuleVersion: report.businessRuleVersion,
    randomSeed: report.randomSeed,
    mode: report.mode,
    sessionCount: report.sessionCount,
    parameters: report.parameters,
    assumptions: report.assumptions,
    resultSummary: {
      catalogCount: report.catalogCount,
      algorithmA: report.algorithmA,
      sensitivityBaseline: report.sensitivityBaseline,
      algorithmB: report.algorithmB,
      deltas: report.deltas,
      honestConclusion: report.honestConclusion,
    },
    runtimeMs: report.runtimeMs,
    environment: report.environment,
    actorId: null,
  });

  summaryRows.push({
    experimentId: expId,
    dataset: `${report.datasetId} (n=${report.catalogCount}, hash=${report.datasetHash})`,
    mode: report.mode,
    sessions: report.sessionCount,
    visModel: cfg.visibilityModel,
    runtimeMs: report.runtimeMs,
    eligibleVendors: report.algorithmB.uniqueEligibleVendors,
    baseCoveragePct: report.algorithmA.simulatedImpressionCoveragePct,
    sensCoveragePct: report.sensitivityBaseline?.simulatedImpressionCoveragePct ?? null,
    fairCoveragePct: report.algorithmB.simulatedImpressionCoveragePct,
    coverageDeltaPct: report.deltas.coverageDeltaPct,
    baseNeverExposed: report.algorithmA.neverExposedEligibleCount,
    fairNeverExposed: report.algorithmB.neverExposedEligibleCount,
    baseGini: report.algorithmA.impressionGini,
    fairGini: report.algorithmB.impressionGini,
    baseJain: report.algorithmA.jainsFairnessIndex,
    fairJain: report.algorithmB.jainsFairnessIndex,
    baseTop20Pct: report.algorithmA.top20PercentSharePct,
    fairTop20Pct: report.algorithmB.top20PercentSharePct,
    baseMeanRel: report.algorithmA.meanRelevanceScore,
    fairMeanRel: report.algorithmB.meanRelevanceScore,
    relDelta: report.deltas.relevanceDelta,
    baseColdStartPct: report.algorithmA.coldStartCoveragePct,
    fairColdStartPct: report.algorithmB.coldStartCoveragePct,
    hcViolations: report.algorithmB.hardConstraintViolations,
    repeatViolations: report.algorithmB.repeatVendorViolations,
  });
}

const afterEventsCount = (
  store.db.prepare('SELECT COUNT(*) AS cnt FROM analytics_events').get() as { cnt: number }
).cnt;
const afterExposureCount = (
  store.db.prepare('SELECT COUNT(*) AS cnt FROM exposure_events').get() as { cnt: number }
).cnt;

console.log(
  JSON.stringify(
    {
      isolationVerified:
        beforeEventsCount === afterEventsCount && beforeExposureCount === afterExposureCount,
      analyticsEventsDelta: afterEventsCount - beforeEventsCount,
      exposureEventsDelta: afterExposureCount - beforeExposureCount,
      runs: summaryRows,
    },
    null,
    2
  )
);
store.close();
