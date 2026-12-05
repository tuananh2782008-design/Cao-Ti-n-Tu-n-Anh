import { METRIC_DICTIONARY_VERSION } from '../src/lib/analytics-metrics';
import type { AnalyticsQueryFilters, AnalyticsRepository } from './analytics-repository';

/**
 * GÓC ĂN NGON — Phase 6E Safe UTF-8 CSV Exporter with Anti-CSV-Formula-Injection
 *
 * Security invariants (Section 63):
 * - UTF-8 BOM (\uFEFF) for clean Vietnamese rendering in Excel / Google Sheets.
 * - Full RFC-4180 escaping for commas, quotes, and newlines.
 * - Anti-CSV-Formula-Injection: neutralizes text cells starting with `=`, `+`, `@`, `\t`, `\r`
 *   AND non-numeric strings starting with `-` (e.g. `-cmd|' /C calc'!A0`),
 *   WHILE preserving legitimate negative numbers (e.g. `-12.5`, `-0.0412`, `-3`).
 * - Mandatory metadata header block on every export.
 * - Never includes secrets, tokens, private contacts, consent documents, or user GPS.
 */

export type AnalyticsExportReportType =
  | 'product_kpi_summary'
  | 'food_session_performance'
  | 'surprise_me_performance'
  | 'map_navigation_summary'
  | 'vendor_exposure_summary'
  | 'fair_discovery_evaluation'
  | 'social_impact_summary'
  | 'research_aggregate_results';

export const VALID_EXPORT_REPORT_TYPES = new Set<AnalyticsExportReportType>([
  'product_kpi_summary',
  'food_session_performance',
  'surprise_me_performance',
  'map_navigation_summary',
  'vendor_exposure_summary',
  'fair_discovery_evaluation',
  'social_impact_summary',
  'research_aggregate_results',
]);

const VALID_NEGATIVE_NUMBER_REGEX = /^-\d+(?:\.\d+)?%?$/;

/**
 * Escapes and neutralizes a single CSV cell safely.
 * Preserves valid negative numeric values (-12.5, -0.04, -5%) without prefixing an apostrophe,
 * while neutralizing dangerous formula starters (=, +, @, \t, \r, or non-numeric - strings).
 */
export function sanitizeCsvCell(value: unknown): string {
  if (value === null || value === undefined) return 'N/A';
  if (typeof value === 'number') {
    return Number.isFinite(value) ? String(value) : 'N/A';
  }
  if (typeof value === 'boolean') {
    return value ? 'true' : 'false';
  }

  let str = String(value);
  const trimmedLeading = str.replace(/^[\u0000-\u001F]+/, (m) => m);
  if (trimmedLeading.length > 0) {
    const firstChar = trimmedLeading[0];
    const isDangerousFormula =
      firstChar === '=' ||
      firstChar === '+' ||
      firstChar === '@' ||
      firstChar === '\t' ||
      firstChar === '\r' ||
      (firstChar === '-' && !VALID_NEGATIVE_NUMBER_REGEX.test(trimmedLeading.trim()));
    if (isDangerousFormula) {
      str = `'${str}`;
    }
  }

  // RFC-4180 quoting if contains comma, double-quote, CR, or LF
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function formatCsvRow(cells: readonly unknown[]): string {
  return cells.map((c) => sanitizeCsvCell(c)).join(',');
}

export function buildAnalyticsCsvExport(
  repo: AnalyticsRepository,
  reportType: AnalyticsExportReportType,
  filters: AnalyticsQueryFilters
): { filename: string; content: string; rowCount: number } {
  const snapshot = repo.getDashboardSnapshot(filters);
  const meta = snapshot.meta;
  const exportedAt = new Date().toISOString();

  const headerMetadataLines = [
    formatCsvRow(['Metadata Field', 'Value']),
    formatCsvRow(['Report Type', reportType]),
    formatCsvRow(['Exported At', exportedAt]),
    formatCsvRow(['Date Range', `${meta.dateWindow.from} -> ${meta.dateWindow.to}`]),
    formatCsvRow(['Catalog Mode', filters.catalogMode]),
    formatCsvRow(['Event Origin Scope', `${filters.originScope} (${meta.includedOrigins.join('; ')})`]),
    formatCsvRow(['Metric Version', METRIC_DICTIONARY_VERSION]),
    formatCsvRow(['Sample Size', `Sessions=${meta.sampleSizeSessions}; Events=${meta.sampleSizeEvents}`]),
    formatCsvRow([
      'Filters',
      `method=${filters.discoveryMethod ?? 'all'}; category=${filters.categoryId ?? 'all'}; zone=${filters.zoneCode ?? 'all'}; cohort=${filters.researchCohort ?? 'all'}`,
    ]),
    formatCsvRow(['Data Source', meta.dataSourceLabel]),
    formatCsvRow([
      'Known Limitations',
      'Functional MVP Demo tren Local SQLite; khong suy dien luot click thanh ghe/mua/doanh thu; chi so mau so = 0 hien thi N/A.',
    ]),
    '',
  ];

  const bodyLines: string[] = [];

  if (reportType === 'product_kpi_summary') {
    bodyLines.push(formatCsvRow(['Metric ID', 'Metric Name', 'Value', 'Unit', 'Sample Size', 'Status']));
    const ex = snapshot.executiveOverview;
    const rows = [
      ['M01', 'Recorded Landing Views', ex.trafficAndParticipation.landingViews, 'count', meta.sampleSizeEvents, 'MEASURED'],
      ['M02', 'Anonymous Journeys', ex.trafficAndParticipation.anonymousJourneys, 'count', meta.sampleSizeEvents, 'MEASURED'],
      ['M03', 'Discovery Sessions', ex.trafficAndParticipation.discoverySessions, 'count', meta.sampleSizeSessions, 'MEASURED'],
      ['M04', 'Food Session Result Success Rate', ex.productQuality.resultSuccessRatePct ?? 'N/A', 'percent', snapshot.foodSessionPerformance.validSubmitted, snapshot.foodSessionPerformance.validSubmitted > 0 ? 'MEASURED' : 'NOT_MEASURED'],
      ['M05', 'Food Session Empty Result Rate', ex.productQuality.emptyResultRatePct ?? 'N/A', 'percent', snapshot.foodSessionPerformance.validSubmitted, snapshot.foodSessionPerformance.validSubmitted > 0 ? 'MEASURED' : 'NOT_MEASURED'],
      ['M06', 'System Error Rate', ex.productQuality.systemErrorRatePct ?? 'N/A', 'percent', meta.sampleSizeSessions, 'MEASURED'],
      ['M07', 'Median Search-to-Result Duration', ex.productQuality.medianSearchToResultMs ?? 'N/A', 'ms', snapshot.foodSessionPerformance.validSubmitted, ex.productQuality.medianSearchToResultMs !== null ? 'MEASURED' : 'NOT_MEASURED'],
      ['M12', 'Eligible Vendor Coverage', ex.fairDiscovery.eligibleVendorCoveragePct ?? 'N/A', 'percent', meta.activeCatalogSize, 'MEASURED'],
      ['M13', 'Generated Recommendation Coverage', ex.fairDiscovery.generatedRecommendationCoveragePct ?? 'N/A', 'percent', snapshot.fairDiscovery.observedAllFair.uniqueEligibleCount, 'MEASURED'],
      ['M14', 'Actual Impression Coverage', ex.fairDiscovery.actualImpressionCoveragePct ?? 'N/A', 'percent', snapshot.fairDiscovery.observedAllFair.uniqueEligibleCount, 'MEASURED'],
      ['M20', 'Google Maps Directions Clicks', ex.productUsage.directionsClicks, 'count', meta.sampleSizeEvents, 'MEASURED'],
      ['M20b', 'Google Maps External Search Clicks', ex.productUsage.googleMapsSearchClicks, 'count', meta.sampleSizeEvents, 'MEASURED'],
      ['M24', 'Returning User Rate', 'NOT MEASURABLE', 'percent', 'N/A', 'NOT_MEASURABLE_PRIVACY'],
    ];
    for (const r of rows) bodyLines.push(formatCsvRow(r));
  } else if (reportType === 'food_session_performance') {
    const fs = snapshot.foodSessionPerformance;
    bodyLines.push(formatCsvRow(['Indicator', 'Value', 'Unit']));
    bodyLines.push(formatCsvRow(['Valid Submitted Sessions', fs.validSubmitted, 'count']));
    bodyLines.push(formatCsvRow(['Sessions With Results (>=1)', fs.withResults, 'count']));
    bodyLines.push(formatCsvRow(['Empty Result Sessions', fs.emptyResults, 'count']));
    bodyLines.push(formatCsvRow(['System Failed Sessions', fs.systemFailed, 'count']));
    bodyLines.push(formatCsvRow(['Result Success Rate', fs.resultSuccessRatePct ?? 'N/A', 'percent']));
    bodyLines.push(formatCsvRow(['Empty Result Rate', fs.emptyResultRatePct ?? 'N/A', 'percent']));
    bodyLines.push(formatCsvRow(['Mean Eligible Pool Size', fs.meanEligiblePoolSize ?? 'N/A', 'vendors']));
    bodyLines.push(formatCsvRow(['Median Server Processing Time', fs.medianServerProcessingMs ?? 'N/A', 'ms']));
    bodyLines.push(formatCsvRow(['Median Search-to-Result Time', fs.medianSearchToResultMs ?? 'N/A', 'ms']));
    bodyLines.push(formatCsvRow(['Profile Opens (Food Session)', fs.profileOpens, 'count']));
    bodyLines.push(formatCsvRow(['Directions Clicks (Food Session)', fs.directionsClicks, 'count']));
  } else if (reportType === 'surprise_me_performance') {
    const sm = snapshot.surpriseMePerformance;
    bodyLines.push(formatCsvRow(['Indicator', 'Value', 'Unit']));
    bodyLines.push(formatCsvRow(['Total Surprise Sessions', sm.totalSessions, 'count']));
    bodyLines.push(formatCsvRow(['Initial Reveal Sessions', sm.initialRevealSessions, 'count']));
    bodyLines.push(formatCsvRow(['Initial Reveal Success Rate', sm.initialRevealSuccessRatePct ?? 'N/A', 'percent']));
    bodyLines.push(formatCsvRow(['First Reroll Sessions', sm.firstRerollSessions, 'count']));
    bodyLines.push(formatCsvRow(['Second Reroll Sessions', sm.secondRerollSessions, 'count']));
    bodyLines.push(formatCsvRow(['Reroll Adoption Rate', sm.rerollAdoptionRatePct ?? 'N/A', 'percent']));
    bodyLines.push(formatCsvRow(['Second Reroll Rate (denom=Reroll 1)', sm.secondRerollRatePct ?? 'N/A', 'percent']));
    bodyLines.push(formatCsvRow(['Exhausted Sessions', sm.exhaustedSessions, 'count']));
    bodyLines.push(formatCsvRow(['Limit Reached Sessions', sm.limitReachedSessions, 'count']));
  } else if (reportType === 'map_navigation_summary') {
    const mn = snapshot.exploreMapAndNavigation;
    const cov = mn.liveDataCoverage;
    bodyLines.push(formatCsvRow(['Metric', 'Value', 'Category']));
    bodyLines.push(formatCsvRow(['Explore Map Opens', mn.mapOpens, 'Usage']));
    bodyLines.push(formatCsvRow(['Map Ready Rate (%)', mn.mapReadyRatePct ?? 'N/A', 'Usage']));
    bodyLines.push(formatCsvRow(['Map Search Submitted', mn.mapSearchSubmitted, 'Usage']));
    bodyLines.push(formatCsvRow(['External Google Maps Search Clicks', mn.navigationBreakdown.externalMapsSearchClicks, 'Navigation']));
    bodyLines.push(formatCsvRow(['Total Directions Clicks', mn.navigationBreakdown.totalDirectionsClicks, 'Navigation']));
    bodyLines.push(formatCsvRow(['Coordinate Directions Clicks', mn.navigationBreakdown.coordinateDirectionsClicks, 'Navigation']));
    bodyLines.push(formatCsvRow(['Address Directions Clicks', mn.navigationBreakdown.addressDirectionsClicks, 'Navigation']));
    bodyLines.push(formatCsvRow(['Landmark Directions Clicks', mn.navigationBreakdown.landmarkDirectionsClicks, 'Navigation']));
    bodyLines.push(formatCsvRow(['Live Candidate DB Total', cov.totalCandidates, 'Live SQLite Coverage']));
    bodyLines.push(formatCsvRow(['Live Records With OSM Coordinates', cov.withCoordinates, 'Live SQLite Coverage']));
    bodyLines.push(formatCsvRow(['Live Unique Coordinates', cov.uniqueCoordinatesCount, 'Live SQLite Coverage']));
    bodyLines.push(formatCsvRow(['Live Shared Landmarks', cov.sharedLandmarkGroupsCount, 'Live SQLite Coverage']));
    bodyLines.push(formatCsvRow(['Live Directions Eligible', cov.directionsEligible, 'Live SQLite Coverage']));
    bodyLines.push(formatCsvRow(['Live Search-Only Records', cov.searchOnlyCount, 'Live SQLite Coverage']));
  } else if (reportType === 'vendor_exposure_summary') {
    bodyLines.push(
      formatCsvRow([
        'Vendor ID',
        'Vendor Name',
        'Eligible Sessions (N)',
        'Generated Sessions (G)',
        'Actual Impressions (I)',
        'Raw Exposure Rate (%)',
        'Smoothed Exposure E',
        'Generation Rate (%)',
        'Integrity Status',
        'Profile Opens',
        'Directions Clicks',
        'External Search Clicks',
      ])
    );
    for (const v of snapshot.fairDiscovery.observedAllFair.vendors) {
      bodyLines.push(
        formatCsvRow([
          v.vendorId,
          v.vendorName,
          v.eligibleSessionsN,
          v.generatedSessionsG,
          v.actualImpressionsI,
          v.rawExposureRate !== null ? Math.round(v.rawExposureRate * 10000) / 100 : 'N/A',
          v.smoothedExposureE ?? 'N/A',
          v.generationRate !== null ? Math.round(v.generationRate * 10000) / 100 : 'N/A',
          v.integrityStatus,
          v.profileOpens,
          v.directionsClicks,
          v.externalSearchClicks,
        ])
      );
    }
  } else if (reportType === 'fair_discovery_evaluation') {
    bodyLines.push(
      formatCsvRow([
        'Experiment ID',
        'Dataset',
        'Mode',
        'Sessions',
        'Seed',
        'Baseline Coverage (%)',
        'Fair Coverage (%)',
        'Coverage Delta (%)',
        'Baseline Gini',
        'Fair Gini',
        'Fair Jain Index',
        'Relevance Delta',
        'HC Violations',
      ])
    );
    for (const exp of snapshot.fairDiscovery.experiments) {
      const summary = exp.resultSummary as {
        algorithmA?: { simulatedImpressionCoveragePct?: number | null; impressionGini?: number | null };
        algorithmB?: {
          simulatedImpressionCoveragePct?: number | null;
          impressionGini?: number | null;
          jainsFairnessIndex?: number | null;
          hardConstraintViolations?: number;
        };
        deltas?: { coverageDeltaPct?: number | null; relevanceDelta?: number | null };
      };
      bodyLines.push(
        formatCsvRow([
          exp.experimentId,
          exp.datasetId,
          exp.mode,
          exp.sessionCount,
          exp.randomSeed,
          summary.algorithmA?.simulatedImpressionCoveragePct ?? 'N/A',
          summary.algorithmB?.simulatedImpressionCoveragePct ?? 'N/A',
          summary.deltas?.coverageDeltaPct ?? 'N/A',
          summary.algorithmA?.impressionGini ?? 'N/A',
          summary.algorithmB?.impressionGini ?? 'N/A',
          summary.algorithmB?.jainsFairnessIndex ?? 'N/A',
          summary.deltas?.relevanceDelta ?? 'N/A',
          summary.algorithmB?.hardConstraintViolations ?? 0,
        ])
      );
    }
  } else if (reportType === 'social_impact_summary') {
    bodyLines.push(
      formatCsvRow([
        'KPI ID',
        'Group',
        'Metric Name',
        'Original Target',
        'Approved Demo Scope Target',
        'Actual Value',
        'Evidence Level',
        'Measurement Status',
        'Limitation',
      ])
    );
    for (const row of snapshot.socialImpactAndResearch.kpiReconciliation) {
      bodyLines.push(
        formatCsvRow([
          row.kpiId,
          row.group,
          row.metricName,
          row.originalTarget,
          row.latestApprovedScopeTarget,
          row.actualValueDisplay,
          row.evidenceLevel,
          row.measurementStatus,
          row.limitation,
        ])
      );
    }
  } else if (reportType === 'research_aggregate_results') {
    const ux = snapshot.socialImpactAndResearch.uxResearch;
    bodyLines.push(
      formatCsvRow([
        'Method',
        'Total Tasks',
        'Completed & Satisfied',
        'Failed Tasks',
        'Timeout Tasks',
        'Completion Rate (%)',
        'Constraint Satisfaction (%)',
        'Median Duration (s)',
        'Mean Ease (1-5)',
        'Mean Confidence (1-5)',
        'Mean Satisfaction (1-5)',
        'First Discovery Rate (%)',
      ])
    );
    for (const m of [ux.currentBehavior, ux.gocAnNgon]) {
      bodyLines.push(
        formatCsvRow([
          m.method,
          m.totalTasks,
          m.completedAndSatisfiedTasks,
          m.failedTasks,
          m.timeoutTasks,
          m.completionRatePct ?? 'N/A',
          m.constraintSatisfactionRatePct ?? 'N/A',
          m.medianDurationSeconds ?? 'N/A',
          m.meanEaseOfUse ?? 'N/A',
          m.meanConfidence ?? 'N/A',
          m.meanSatisfaction ?? 'N/A',
          m.firstDiscoveryRatePct ?? 'N/A',
        ])
      );
    }
    bodyLines.push('');
    bodyLines.push(
      formatCsvRow([
        'Time Reduction (%)',
        ux.comparison.timeReductionPct ?? 'N/A',
        'Paired Participants',
        ux.comparison.pairedParticipantCount,
      ])
    );
  }

  const content = '\uFEFF' + [...headerMetadataLines, ...bodyLines].join('\r\n') + '\r\n';
  const safeStamp = exportedAt.slice(0, 10);
  return {
    filename: `goc-an-ngon-${reportType}-${safeStamp}.csv`,
    content,
    rowCount: bodyLines.length,
  };
}
