import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Filter,
  FlaskConical,
  HeartHandshake,
  Layers,
  MapPin,
  Presentation,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Store,
  TrendingUp,
} from 'lucide-react';
import { adminApi, type AdminRole } from '../lib/admin-api-client';
import { METRIC_DICTIONARY } from '../lib/analytics-metrics';
import { CATEGORY_TREE } from '../lib/binh-thanh-catalog';
import { BINH_THANH_MAP_ZONES } from '../lib/binh-thanh-map';
import {
  ComparisonGroupedBars,
  DailySeriesSvgChart,
  FunnelChart,
  HorizontalBarChart,
  KpiStatCard,
  formatNullableMetric,
} from './analytics/AnalyticsCharts';
import { FairDiscoveryLabPanel } from './analytics/FairDiscoveryLabPanel';
import { SocialImpactResearchPanel } from './analytics/SocialImpactResearchPanel';
import { DataQualityExportPanel } from './analytics/DataQualityExportPanel';

type AnalyticsSectionId =
  | 'overview'
  | 'journeys'
  | 'food_session'
  | 'surprise_me'
  | 'explore_map'
  | 'fair_lab'
  | 'vendor_exposure'
  | 'social_impact'
  | 'data_quality';

interface AdminAnalyticsWorkspaceProps {
  token: string;
  userRole: AdminRole;
  onNotify: (kind: 'success' | 'error', text: string) => void;
}

const SECTION_TABS: Array<{ id: AnalyticsSectionId; label: string; icon: typeof BarChart3 }> = [
  { id: 'overview', label: '1. Tổng quan', icon: BarChart3 },
  { id: 'journeys', label: '2. Hành trình (3 Funnels)', icon: TrendingUp },
  { id: 'food_session', label: '3. Food Session', icon: Layers },
  { id: 'surprise_me', label: '4. Surprise Me', icon: Sparkles },
  { id: 'explore_map', label: '5. Explore Map & Maps', icon: MapPin },
  { id: 'fair_lab', label: '6. Fair Discovery Lab', icon: FlaskConical },
  { id: 'vendor_exposure', label: '7. Exposure Điểm bán', icon: Store },
  { id: 'social_impact', label: '8. Tác động & UX Research', icon: HeartHandshake },
  { id: 'data_quality', label: '9. Toàn vẹn & CSV', icon: ShieldCheck },
];

export function AdminAnalyticsWorkspace({
  token,
  userRole,
  onNotify,
}: AdminAnalyticsWorkspaceProps) {
  const canMutateOrExport = userRole === 'owner' || userRole === 'admin';

  // Global Filters (Default: human_valid — NEVER mixes simulation into human view!)
  const [catalogMode, setCatalogMode] = useState<'all' | 'public_demo' | 'internal_preview'>('all');
  const [originScope, setOriginScope] = useState<
    'human_valid' | 'staff_test' | 'automated_test' | 'synthetic_simulation' | 'all_non_sim'
  >('human_valid');
  const [discoveryMethod, setDiscoveryMethod] = useState<string>('all');
  const [categoryId, setCategoryId] = useState<string>('all');
  const [zoneCode, setZoneCode] = useState<string>('all');
  const [dateFrom, setDateFrom] = useState<string>(() => {
    const d = new Date(Date.now() - 28 * 86400 * 1000);
    return d.toISOString().slice(0, 10);
  });
  const [dateTo, setDateTo] = useState<string>(() => new Date().toISOString().slice(0, 10));

  const [activeSection, setActiveSection] = useState<AnalyticsSectionId>('overview');
  const [presentationMode, setPresentationMode] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [snapshot, setSnapshot] = useState<Record<string, any> | null>(null);

  // Vendor exposure table controls
  const [vendorMethodTab, setVendorMethodTab] = useState<'food_session' | 'surprise_me' | 'explore_map'>('food_session');
  const [vendorSearch, setVendorSearch] = useState('');
  const [vendorSort, setVendorSort] = useState<'eligible' | 'impressions' | 'rate_asc' | 'name'>('eligible');
  const [vendorPage, setVendorPage] = useState(1);
  const VENDOR_PAGE_SIZE = 15;

  const fetchDashboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await adminApi.getAnalyticsDashboard(token, {
        from: dateFrom ? `${dateFrom}T00:00:00.000Z` : undefined,
        to: dateTo ? `${dateTo}T23:59:59.999Z` : undefined,
        catalogMode,
        originScope,
        discoveryMethod,
        categoryId,
        zoneCode,
      });
      setSnapshot(data);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Không tải được bảng điều khiển Analytics.';
      setError(msg);
      onNotify('error', msg);
    } finally {
      setLoading(false);
    }
  }, [token, dateFrom, dateTo, catalogMode, originScope, discoveryMethod, categoryId, zoneCode, onNotify]);

  useEffect(() => {
    void fetchDashboard();
  }, [fetchDashboard]);

  const meta = snapshot?.meta ?? null;
  const exec = snapshot?.executiveOverview ?? null;
  const journeys = snapshot?.userJourneys ?? null;
  const fsPerf = snapshot?.foodSessionPerformance ?? null;
  const surpPerf = snapshot?.surpriseMePerformance ?? null;
  const mapPerf = snapshot?.exploreMapAndNavigation ?? null;
  const fairDisc = snapshot?.fairDiscovery ?? null;
  const vendorExp = snapshot?.vendorExposure ?? null;
  const social = snapshot?.socialImpactAndResearch ?? null;
  const quality = snapshot?.dataQualityAndReports ?? null;

  // Filtered & sorted vendor exposure list
  const vendorRows = useMemo(() => {
    if (!vendorExp) return [];
    const base: Array<Record<string, any>> =
      vendorMethodTab === 'food_session'
        ? vendorExp.byFoodSession ?? []
        : vendorMethodTab === 'surprise_me'
        ? vendorExp.bySurpriseMe ?? []
        : vendorExp.byExploreMap ?? [];

    const q = vendorSearch.trim().toLowerCase();
    const filtered = q
      ? base.filter(
          (v) =>
            String(v.vendorName ?? '').toLowerCase().includes(q) ||
            String(v.vendorId ?? '').toLowerCase().includes(q)
        )
      : base;

    if (vendorMethodTab === 'explore_map') return filtered;

    return [...filtered].sort((a, b) => {
      if (vendorSort === 'impressions') {
        return (b.actualImpressionsI ?? 0) - (a.actualImpressionsI ?? 0);
      }
      if (vendorSort === 'rate_asc') {
        return (a.rawExposureRate ?? 99) - (b.rawExposureRate ?? 99);
      }
      if (vendorSort === 'name') {
        return String(a.vendorName ?? '').localeCompare(String(b.vendorName ?? ''), 'vi');
      }
      return (b.eligibleSessionsN ?? 0) - (a.eligibleSessionsN ?? 0);
    });
  }, [vendorExp, vendorMethodTab, vendorSearch, vendorSort]);

  const totalVendorPages = Math.max(1, Math.ceil(vendorRows.length / VENDOR_PAGE_SIZE));
  const pagedVendorRows = vendorRows.slice(
    (vendorPage - 1) * VENDOR_PAGE_SIZE,
    vendorPage * VENDOR_PAGE_SIZE
  );

  // Flagship E1 simulation experiment for Presentation View (prioritize 127-DB 500-session Food Session)
  const allExperiments: Array<Record<string, any>> = fairDisc?.experiments ?? [];
  const latestExp =
    allExperiments.find(
      (e) =>
        e.datasetId === 'internal_preview_127' &&
        e.mode === 'food_session' &&
        e.sessionCount === 500 &&
        !String(e.experimentId).includes('posdecay')
    ) ??
    allExperiments[0] ??
    null;
  const latestExpSummary = latestExp?.resultSummary ?? null;

  return (
    <div className="space-y-6" data-testid="admin-analytics-workspace">
      {/* Top Analytics Header + Demo Presentation Mode Toggle */}
      <div className="bg-[#161310] border border-[#D89C42]/40 rounded-2xl p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#D89C42]">
              Phase 6 · Product Analytics, Fair Discovery Evaluation &amp; Social Impact
            </p>
            <h2 className="font-display-preview text-[24px] sm:text-[28px] font-medium text-[#F5ECE0] leading-tight">
              Bảng Phân tích Minh bạch &amp; Đánh giá Công bằng
            </h2>
            <p className="text-[12.5px] text-[#B4A796]">
              {meta?.dataSourceLabel ?? 'SQLite Local Backend · Đọc dữ liệu trực tiếp (không hard-code số liệu)'}
              {meta?.queryLatencyMs !== undefined && (
                <span className="ml-2 font-mono text-[#9E9180]">({meta.queryLatencyMs} ms)</span>
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => setPresentationMode((v) => !v)}
              aria-pressed={presentationMode}
              data-testid="toggle-presentation-view-btn"
              className={`inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] rounded-full border text-[12.5px] font-semibold transition-colors cursor-pointer ${
                presentationMode
                  ? 'bg-[#D89C42] border-[#D89C42] text-[#0D0B09]'
                  : 'bg-[#0D0B09] border-[#D89C42]/50 text-[#D89C42] hover:bg-[#D89C42]/15'
              }`}
            >
              <Presentation className="w-4 h-4" aria-hidden="true" />
              <span>{presentationMode ? 'Thoát Demo Presentation View' : 'Demo Presentation View'}</span>
            </button>

            <button
              type="button"
              onClick={() => void fetchDashboard()}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-full border border-[#F5ECE0]/20 text-[12.5px] font-medium text-[#E6DDD0] hover:border-[#D89C42] hover:text-[#D89C42] transition-colors cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
              <span>Làm mới số liệu</span>
            </button>
          </div>
        </div>

        {/* Global Filters Bar (Hidden in clean Demo Presentation View unless exited) */}
        {!presentationMode && (
          <div className="pt-4 border-t border-[#F5ECE0]/10 space-y-2.5">
            <div className="flex items-center gap-1.5 text-[11.5px] font-semibold uppercase tracking-[0.12em] text-[#9E9180]">
              <Filter className="w-3.5 h-3.5 text-[#D89C42]" aria-hidden="true" />
              <span>Bộ lọc toàn cục (Tách biệt rạch ròi Dữ liệu người dùng vs Mô phỏng)</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7 gap-2.5">
              <label className="space-y-1 text-[11px] text-[#9E9180]">
                <span>Nguồn dữ liệu (Origin)</span>
                <select
                  aria-label="Lọc nguồn dữ liệu Analytics"
                  value={originScope}
                  onChange={(e) => setOriginScope(e.target.value as any)}
                  className="w-full min-h-[36px] px-2.5 rounded-lg bg-[#0D0B09] border border-[#D89C42]/45 text-[12px] text-[#F5ECE0]"
                >
                  <option value="human_valid">Người dùng thật (Demo/Usage)</option>
                  <option value="staff_test">Kiểm thử nội bộ (staff_test)</option>
                  <option value="all_non_sim">Tất cả phi mô phỏng (Human + Staff)</option>
                  <option value="automated_test">Kiểm thử tự động (automated_test)</option>
                  <option value="synthetic_simulation">Mô phỏng (synthetic_simulation)</option>
                </select>
              </label>

              <label className="space-y-1 text-[11px] text-[#9E9180]">
                <span>Chế độ danh mục</span>
                <select
                  aria-label="Lọc chế độ danh mục"
                  value={catalogMode}
                  onChange={(e) => setCatalogMode(e.target.value as any)}
                  className="w-full min-h-[36px] px-2.5 rounded-lg bg-[#0D0B09] border border-[#F5ECE0]/15 text-[12px] text-[#F5ECE0]"
                >
                  <option value="all">Tất cả (Demo + Nội bộ)</option>
                  <option value="public_demo">Public Demo (18 quán mẫu)</option>
                  <option value="internal_preview">Internal Preview (127 hồ sơ)</option>
                </select>
              </label>

              <label className="space-y-1 text-[11px] text-[#9E9180]">
                <span>Phương thức khám phá</span>
                <select
                  aria-label="Lọc phương thức khám phá"
                  value={discoveryMethod}
                  onChange={(e) => setDiscoveryMethod(e.target.value)}
                  className="w-full min-h-[36px] px-2.5 rounded-lg bg-[#0D0B09] border border-[#F5ECE0]/15 text-[12px] text-[#F5ECE0]"
                >
                  <option value="all">Tất cả phương thức</option>
                  <option value="food_session">Food Session</option>
                  <option value="surprise_me">Surprise Me</option>
                  <option value="explore_map">Explore Map</option>
                  <option value="direct">Truy cập trực tiếp</option>
                </select>
              </label>

              <label className="space-y-1 text-[11px] text-[#9E9180]">
                <span>Nhóm món</span>
                <select
                  aria-label="Lọc nhóm món"
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                  className="w-full min-h-[36px] px-2.5 rounded-lg bg-[#0D0B09] border border-[#F5ECE0]/15 text-[12px] text-[#F5ECE0]"
                >
                  <option value="all">Tất cả nhóm món</option>
                  {CATEGORY_TREE.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1 text-[11px] text-[#9E9180]">
                <span>Khu vực Bình Thạnh</span>
                <select
                  aria-label="Lọc khu vực Bình Thạnh"
                  value={zoneCode}
                  onChange={(e) => setZoneCode(e.target.value)}
                  className="w-full min-h-[36px] px-2.5 rounded-lg bg-[#0D0B09] border border-[#F5ECE0]/15 text-[12px] text-[#F5ECE0]"
                >
                  <option value="all">Toàn Bình Thạnh</option>
                  {BINH_THANH_MAP_ZONES.map((z) => (
                    <option key={z.id} value={z.id}>
                      {z.shortLabel}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1 text-[11px] text-[#9E9180]">
                <span>Từ ngày</span>
                <input
                  type="date"
                  aria-label="Từ ngày"
                  value={dateFrom}
                  onChange={(e) => setDateFrom(e.target.value)}
                  className="w-full min-h-[36px] px-2.5 rounded-lg bg-[#0D0B09] border border-[#F5ECE0]/15 text-[12px] text-[#F5ECE0]"
                />
              </label>

              <label className="space-y-1 text-[11px] text-[#9E9180]">
                <span>Đến ngày</span>
                <input
                  type="date"
                  aria-label="Đến ngày"
                  value={dateTo}
                  onChange={(e) => setDateTo(e.target.value)}
                  className="w-full min-h-[36px] px-2.5 rounded-lg bg-[#0D0B09] border border-[#F5ECE0]/15 text-[12px] text-[#F5ECE0]"
                />
              </label>
            </div>
          </div>
        )}
      </div>

      {/* Error State */}
      {error && (
        <div role="alert" className="p-4 rounded-xl bg-[#2C1515] border border-[#E06B6B]/50 text-[13px] text-[#FFB4B4]">
          {error}
        </div>
      )}

      {/* Honest Empty State & Low Sample Warning */}
      {meta && meta.isEmpty && !presentationMode && (
        <div
          role="status"
          data-testid="analytics-empty-state"
          className="p-5 rounded-xl bg-[#161310] border border-[#D89C42]/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="space-y-1">
            <p className="text-[14px] font-bold text-[#F5ECE0]">{meta.emptyStateMessage}</p>
            <p className="text-[12.5px] text-[#B4A796]">
              Mọi chỉ số có mẫu số bằng 0 được hiển thị trung thực là <strong className="font-mono text-[#D89C42]">N/A</strong>. Các thí nghiệm mô phỏng Fair Discovery (E1) và độ phủ dữ liệu sống SQLite vẫn có thể xem tại Tab 5 &amp; Tab 6.
            </p>
          </div>
          <span className="px-3 py-1 rounded-full bg-[#0D0B09] border border-[#F5ECE0]/15 text-[11.5px] font-mono text-[#D89C42] shrink-0">
            n = 0 phiên · Không tạo số giả
          </span>
        </div>
      )}

      {meta && meta.lowSampleWarning && (
        <div
          role="status"
          data-testid="analytics-low-sample-warning"
          className="p-3.5 rounded-xl bg-[#2B2110] border border-[#D89C42]/50 text-[12.5px] text-[#F6D38E] flex items-center gap-2.5"
        >
          <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>
            <strong>Cảnh báo cỡ mẫu nhỏ (n = {meta.sampleSizeSessions} &lt; {meta.lowSampleThreshold} phiên):</strong>{' '}
            Các tỷ lệ phần trăm dưới đây chỉ mang tính quan sát ban đầu, chưa đủ ý nghĩa thống kê tổng quát.
          </span>
        </div>
      )}

      {/* =================================================================== */}
      {/* DEMO PRESENTATION VIEW (Clean, zero randomize/edit, honest badges)  */}
      {/* =================================================================== */}
      {presentationMode && snapshot ? (
        <div className="space-y-6" data-testid="analytics-presentation-view">
          <div className="p-4 rounded-xl bg-[#1B1713] border border-[#D89C42]/50 flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-0.5">
              <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#D89C42]">
                GÓC ĂN NGON · Demo Presentation Mode · Chỉ đọc (Read-only)
              </p>
              <p className="text-[13px] text-[#E6DDD0]">
                Mọi số liệu gắn rõ nhãn nguồn bằng chứng: Live SQLite · Dữ liệu kiểm thử người dùng Demo · Bằng chứng mô phỏng E1 · Chưa đo lường.
              </p>
            </div>
            <span className="px-2.5 py-1 rounded bg-[#173628] border border-[#3FA370]/50 text-[11px] font-semibold text-[#A7F3C8]">
              Real Pilot Locked · 0 GPS giả
            </span>
          </div>

          {/* Slide 1: Live Dataset & Map Readiness */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
            <KpiStatCard
              label="Candidate DB nội bộ (Live)"
              value={String(mapPerf?.liveDataCoverage?.totalCandidates ?? meta?.liveCandidateCount ?? 0)}
              sublabel="Chưa công bố công khai"
              badge="Live SQLite"
              tone="gold"
            />
            <KpiStatCard
              label="Điểm tham khảo OSM (ODbL)"
              value={String(mapPerf?.liveDataCoverage?.withCoordinates ?? 0)}
              sublabel={`${mapPerf?.liveDataCoverage?.uniqueCoordinateCount ?? 0} tọa độ riêng · 0 GPS giả`}
              badge="Live SQLite"
              tone="emerald"
            />
            <KpiStatCard
              label="Hỗ trợ Google Maps"
              value={`${mapPerf?.liveDataCoverage?.directionsEligible ?? 0} / ${mapPerf?.liveDataCoverage?.totalCandidates ?? 0}`}
              sublabel={`+${mapPerf?.liveDataCoverage?.searchOnlyCount ?? 0} tìm kiếm dự phòng`}
              badge="Live SQLite"
            />
            <KpiStatCard
              label="Phiên người dùng Demo (Human)"
              value={String(meta?.sampleSizeSessions ?? 0)}
              sublabel={meta?.sampleSizeSessions ? 'Dữ liệu kiểm thử người dùng trên bản Demo' : 'Chưa đo lường trên phiên này'}
              badge={meta?.sampleSizeSessions ? 'Human Demo' : 'Chưa đo lường'}
            />
          </div>

          {/* Slide 2: Reproducible Fair Discovery Counterfactual Comparison (E1) */}
          {latestExp && latestExpSummary?.algorithmA && latestExpSummary?.algorithmB ? (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <ComparisonGroupedBars
                title={`Fair Discovery V3.0 vs Baseline A (${latestExp.sessionCount} phiên · Seed ${latestExp.randomSeed})`}
                subtitle={`Dataset: ${latestExp.datasetId} · 0 vi phạm Hard Constraints`}
                badgeText="Dữ liệu mô phỏng (E1)"
                maxOverride={100}
                unit="%"
                rows={[
                  {
                    label: 'Độ phủ quán được hiển thị (%)',
                    baselineA: latestExpSummary.algorithmA.simulatedImpressionCoveragePct,
                    sensitivity: latestExpSummary.sensitivityBaseline?.simulatedImpressionCoveragePct,
                    fairB: latestExpSummary.algorithmB.simulatedImpressionCoveragePct,
                    unit: '%',
                  },
                  {
                    label: 'Jain Fairness Index (×100)',
                    baselineA:
                      latestExpSummary.algorithmA.jainsFairnessIndex !== null
                        ? Math.round(latestExpSummary.algorithmA.jainsFairnessIndex * 1000) / 10
                        : null,
                    sensitivity:
                      latestExpSummary.sensitivityBaseline?.jainsFairnessIndex !== undefined &&
                      latestExpSummary.sensitivityBaseline?.jainsFairnessIndex !== null
                        ? Math.round(latestExpSummary.sensitivityBaseline.jainsFairnessIndex * 1000) / 10
                        : undefined,
                    fairB:
                      latestExpSummary.algorithmB.jainsFairnessIndex !== null
                        ? Math.round(latestExpSummary.algorithmB.jainsFairnessIndex * 1000) / 10
                        : null,
                    unit: ' đ',
                  },
                  {
                    label: 'Điểm phù hợp trung bình (Mean Relevance)',
                    baselineA: latestExpSummary.algorithmA.meanRelevanceScore,
                    sensitivity: latestExpSummary.sensitivityBaseline?.meanRelevanceScore,
                    fairB: latestExpSummary.algorithmB.meanRelevanceScore,
                    unit: ' /100',
                  },
                ]}
              />

              <div className="bg-[#161310] border border-[#F5ECE0]/12 rounded-xl p-5 flex flex-col justify-between gap-4">
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-[14px] font-bold text-[#F5ECE0]">
                      Kết luận Trung thực &amp; Phạm vi Tác động Xã hội
                    </h3>
                    <span className="px-2 py-0.5 rounded bg-[#2B2110] border border-[#D89C42]/45 text-[10.5px] text-[#F6D38E]">
                      E1 Simulation + E0/E2 Scope
                    </span>
                  </div>
                  <p className="text-[13px] text-[#E6DDD0] leading-relaxed">
                    {latestExpSummary.honestConclusion}
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-3 pt-3 border-t border-[#F5ECE0]/10 text-[12px]">
                  <div className="p-3 rounded-lg bg-[#0D0B09]">
                    <p className="text-[#9E9180]">UX Research AB/BA (E2)</p>
                    <p className="font-semibold text-[#F5ECE0] mt-0.5">
                      {(social?.uxResearch?.uniqueParticipants ?? 0) > 0
                        ? `${social.uxResearch.uniqueParticipants} người tham gia`
                        : 'Chưa đo lường (Chờ Phase 7)'}
                    </p>
                  </div>
                  <div className="p-3 rounded-lg bg-[#0D0B09]">
                    <p className="text-[#9E9180]">Real Pilot Outcomes (E4)</p>
                    <p className="font-semibold text-[#F6AD55] mt-0.5">
                      DEFERRED (0 quán công bố)
                    </p>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="p-6 rounded-xl bg-[#161310] border border-[#F5ECE0]/12 text-[13px] text-[#B4A796]">
              Chưa có thí nghiệm Fair Discovery nào được lưu. Vào Tab 6 (Fair Discovery Lab) để chạy thí nghiệm tái lập.
            </div>
          )}
        </div>
      ) : null}

      {/* =================================================================== */}
      {/* FULL 9-SECTION ANALYTICS DASHBOARD                                  */}
      {/* =================================================================== */}
      {!presentationMode && (
        <>
          {/* 9 IA Section Sub-Navigation */}
          <div
            role="tablist"
            aria-label="9 phân mục bảng điều khiển Analytics"
            className="flex flex-wrap gap-1.5 border-b border-[#F5ECE0]/10 pb-3"
          >
            {SECTION_TABS.map((tab) => {
              const Icon = tab.icon;
              const active = activeSection === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  data-testid={`analytics-subtab-${tab.id}`}
                  onClick={() => setActiveSection(tab.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-xl text-[12px] font-semibold transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#D89C42] text-[#0D0B09]'
                      : 'bg-[#161310] border border-[#F5ECE0]/12 text-[#C8BBA8] hover:border-[#D89C42]/60 hover:text-[#F5ECE0]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {loading && !snapshot ? (
            <div className="p-10 text-center text-[13px] text-[#9E9180]">
              Đang tổng hợp dữ liệu Analytics trực tiếp từ SQLite...
            </div>
          ) : snapshot ? (
            <>
              {/* SECTION 1: EXECUTIVE OVERVIEW */}
              {activeSection === 'overview' && exec && (
                <div className="space-y-6" data-testid="analytics-section-overview">
                  {/* Row 1: Traffic & Participation */}
                  <div className="space-y-2.5">
                    <h3 className="text-[13px] font-bold uppercase tracking-[0.12em] text-[#D89C42]">
                      A. Lưu lượng &amp; Tham gia (Tách biệt theo đơn vị đo · Bảo vệ D12)
                    </h3>
                    <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
                      <KpiStatCard
                        label="Landing Views"
                        value={formatNullableMetric(exec.trafficAndParticipation?.landingViews)}
                        sublabel="Lượt tải trang chủ"
                        metricDef={METRIC_DICTIONARY.M01}
                      />
                      <KpiStatCard
                        label="Anonymous Journeys"
                        value={formatNullableMetric(exec.trafficAndParticipation?.anonymousJourneys)}
                        sublabel="Phiên tab ẩn danh (không định danh)"
                      />
                      <KpiStatCard
                        label="Discovery Sessions"
                        value={formatNullableMetric(exec.trafficAndParticipation?.discoverySessions)}
                        sublabel="Food Session + Surprise Me"
                        tone="gold"
                      />
                      <KpiStatCard
                        label="UX Research Participants"
                        value={formatNullableMetric(exec.trafficAndParticipation?.researchParticipants)}
                        sublabel="Mã ẩn danh AB/BA"
                        metricDef={METRIC_DICTIONARY.M21}
                      />
                      <KpiStatCard
                        label="Returning User Rate"
                        value="NOT MEASURABLE"
                        sublabel="Không cookie / fingerprint (D12)"
                        tone="muted"
                        metricDef={METRIC_DICTIONARY.M02}
                      />
                    </div>
                  </div>

                  {/* Row 2: Product Usage & Quality */}
                  <div className="space-y-2.5">
                    <h3 className="text-[13px] font-bold uppercase tracking-[0.12em] text-[#D89C42]">
                      B. Sử dụng tính năng &amp; Chất lượng sản phẩm
                    </h3>
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                      <KpiStatCard
                        label="Food Session Result Rate"
                        value={formatNullableMetric(exec.productQuality?.resultSuccessRatePct, '%')}
                        sublabel={`${exec.productUsage?.foodSessionsWithResults ?? 0} / ${exec.productUsage?.foodSessionSubmissions ?? 0} phiên hợp lệ`}
                        metricDef={METRIC_DICTIONARY.M03}
                      />
                      <KpiStatCard
                        label="Empty Result Rate (Strict)"
                        value={formatNullableMetric(exec.productQuality?.emptyResultRatePct, '%')}
                        sublabel="Không tự nới lỏng ràng buộc cứng"
                        metricDef={METRIC_DICTIONARY.M04}
                      />
                      <KpiStatCard
                        label="Directions vs Maps Search"
                        value={`${exec.productUsage?.directionsClicks ?? 0} / ${exec.productUsage?.googleMapsSearchClicks ?? 0}`}
                        sublabel="Bấm chỉ đường / Tìm trên Maps"
                        tone="gold"
                        metricDef={METRIC_DICTIONARY.M07}
                      />
                      <KpiStatCard
                        label="Actual Impression Coverage"
                        value={formatNullableMetric(exec.fairDiscovery?.actualImpressionCoveragePct, '%')}
                        sublabel={`Jain: ${formatNullableMetric(exec.fairDiscovery?.jainsFairnessIndex, '', 4)} · Lỗi I>N: ${exec.fairDiscovery?.integrityErrorCount ?? 0}`}
                        tone="emerald"
                        metricDef={METRIC_DICTIONARY.M11}
                      />
                    </div>
                  </div>

                  {/* Row 3: Daily Time-Series SVG Chart */}
                  <DailySeriesSvgChart
                    title="Xu hướng theo ngày (UTC+7): Phiên khám phá · Actual Impressions (D11) · Điều hướng Maps"
                    series={exec.dailySeries ?? []}
                  />
                </div>
              )}

              {/* SECTION 2: USER JOURNEYS (3 COHORT-MATCHED FUNNELS) */}
              {activeSection === 'journeys' && journeys && (
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-4" data-testid="analytics-section-journeys">
                  <FunnelChart
                    title="Phễu A · Food Session"
                    cohortUnit={journeys.foodSession?.cohortUnit ?? 'discovery_session'}
                    cohortSize={journeys.foodSession?.cohortSize ?? 0}
                    steps={journeys.foodSession?.steps ?? []}
                    footnote={`Điều hướng trực tiếp từ trang kết quả không qua Hồ sơ: ${journeys.foodSession?.directNavWithoutProfileCount ?? 0} phiên.`}
                  />
                  <FunnelChart
                    title="Phễu B · Surprise Me!"
                    cohortUnit={journeys.surpriseMe?.cohortUnit ?? 'discovery_session'}
                    cohortSize={journeys.surpriseMe?.cohortSize ?? 0}
                    steps={journeys.surpriseMe?.steps ?? []}
                    footnote={`Nhánh đổi món (Reroll >= 1 lần): ${journeys.surpriseMe?.rerollBranchCount ?? 0} phiên.`}
                  />
                  <FunnelChart
                    title="Phễu C · Explore Map"
                    cohortUnit={journeys.exploreMap?.cohortUnit ?? 'anonymous_journey'}
                    cohortSize={journeys.exploreMap?.cohortSize ?? 0}
                    steps={journeys.exploreMap?.steps ?? []}
                    footnote="Tương tác bản đồ tách biệt hoàn toàn, không làm sai lệch Exposure của Fair Discovery."
                  />
                </div>
              )}

              {/* SECTION 3: FOOD SESSION PERFORMANCE */}
              {activeSection === 'food_session' && fsPerf && (
                <div className="space-y-5" data-testid="analytics-section-food-session">
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                    <KpiStatCard
                      label="Phiên hợp lệ (Valid Submitted)"
                      value={String(fsPerf.validSubmitted ?? 0)}
                      sublabel={`${fsPerf.withResults ?? 0} có kết quả · ${fsPerf.emptyResults ?? 0} rỗng`}
                    />
                    <KpiStatCard
                      label="Tỷ lệ có đề xuất (Result Rate)"
                      value={formatNullableMetric(fsPerf.resultSuccessRatePct, '%')}
                      sublabel={`Lỗi hệ thống: ${fsPerf.systemFailed ?? 0}`}
                      tone="gold"
                      metricDef={METRIC_DICTIONARY.M03}
                    />
                    <KpiStatCard
                      label="Trung bình Eligible / Đề xuất"
                      value={`${formatNullableMetric(fsPerf.meanEligiblePoolSize)} / ${formatNullableMetric(fsPerf.meanGeneratedCount)}`}
                      sublabel="Giới hạn tối đa 5 quán/phiên"
                    />
                    <KpiStatCard
                      label="Search-to-Result (ms)"
                      value={formatNullableMetric(fsPerf.medianSearchToResultMs, ' ms')}
                      sublabel="Tách riêng khỏi Human Decision Time (s)"
                    />
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    <HorizontalBarChart
                      title="Phân bố số quán trả về mỗi phiên (0–5 quán)"
                      subtitle="Cap 5 quán theo quyết định V3.0"
                      items={(fsPerf.resultCountDistribution ?? []).map((r: any) => ({
                        label: `${r.count} quán`,
                        value: r.sessions,
                      }))}
                      unit=" phiên"
                    />
                    <HorizontalBarChart
                      title="Tổ hợp bộ lọc được chọn nhiều nhất"
                      subtitle="Nhóm món · Khu vực · Ngân sách"
                      items={(fsPerf.topFilterCombinations ?? []).map((c: any) => ({
                        label: c.combo,
                        value: c.count,
                      }))}
                      unit=" lần"
                    />
                  </div>
                </div>
              )}

              {/* SECTION 4: SURPRISE ME PERFORMANCE */}
              {activeSection === 'surprise_me' && surpPerf && (
                <div className="space-y-5" data-testid="analytics-section-surprise-me">
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                    <KpiStatCard
                      label="Tổng phiên Surprise Me"
                      value={String(surpPerf.totalSessions ?? 0)}
                      sublabel={`Mở thành công lần 1: ${formatNullableMetric(surpPerf.initialRevealSuccessRatePct, '%')}`}
                    />
                    <KpiStatCard
                      label="Tỷ lệ dùng Reroll lần 1"
                      value={formatNullableMetric(surpPerf.rerollAdoptionRatePct, '%')}
                      sublabel={`${surpPerf.firstRerollSessions ?? 0} / ${surpPerf.initialRevealSessions ?? 0} phiên`}
                      tone="gold"
                      metricDef={METRIC_DICTIONARY.M05}
                    />
                    <KpiStatCard
                      label="Tỷ lệ dùng Reroll lần 2"
                      value={formatNullableMetric(surpPerf.secondRerollRatePct, '%')}
                      sublabel={surpPerf.secondRerollDenominatorNote}
                      metricDef={METRIC_DICTIONARY.M06}
                    />
                    <KpiStatCard
                      label="Chạm trần 3 lượt / Cạn pool"
                      value={`${surpPerf.limitReachedSessions ?? 0} / ${surpPerf.exhaustedSessions ?? 0}`}
                      sublabel="Tối đa 1+2 lượt không lặp"
                    />
                  </div>
                </div>
              )}

              {/* SECTION 5: EXPLORE MAP & GOOGLE MAPS NAVIGATION */}
              {activeSection === 'explore_map' && mapPerf && (
                <div className="space-y-5" data-testid="analytics-section-explore-map">
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                    <KpiStatCard
                      label="Lượt mở bản đồ / Tìm kiếm"
                      value={`${mapPerf.mapOpens ?? 0} / ${mapPerf.mapSearchSubmitted ?? 0}`}
                      sublabel={`Tỷ lệ tìm có kết quả: ${formatNullableMetric(mapPerf.mapSearchResultRatePct, '%')}`}
                    />
                    <KpiStatCard
                      label="Bấm Chỉ đường Google Maps"
                      value={String(mapPerf.navigationBreakdown?.totalDirectionsClicks ?? 0)}
                      sublabel={`Tọa độ: ${mapPerf.navigationBreakdown?.coordinateDirectionsClicks ?? 0} · Địa chỉ: ${mapPerf.navigationBreakdown?.addressDirectionsClicks ?? 0} · Mốc: ${mapPerf.navigationBreakdown?.landmarkDirectionsClicks ?? 0}`}
                      tone="gold"
                      metricDef={METRIC_DICTIONARY.M07}
                    />
                    <KpiStatCard
                      label="Bấm Tìm trên Google Maps"
                      value={String(mapPerf.navigationBreakdown?.externalMapsSearchClicks ?? 0)}
                      sublabel="Tách biệt với bấm Chỉ đường"
                      metricDef={METRIC_DICTIONARY.M08}
                    />
                    <KpiStatCard
                      label="Độ phủ dữ liệu sống SQLite"
                      value={`${mapPerf.liveDataCoverage?.withCoordinates ?? 0} pin / ${mapPerf.liveDataCoverage?.totalCandidates ?? 0}`}
                      sublabel={`${mapPerf.liveDataCoverage?.directionsEligible ?? 0} chỉ đường · ${mapPerf.liveDataCoverage?.searchOnlyCount ?? 0} search-only`}
                      tone="emerald"
                    />
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    <HorizontalBarChart
                      title="Phân bổ mức độ tin cậy vị trí (Live SQLite · D38)"
                      subtitle="Truy vấn trực tiếp từ bảng candidate_location_enrichments"
                      barColor="#3FA370"
                      items={[
                        { label: 'Mức A — Khớp POI / địa điểm OSM', value: mapPerf.liveDataCoverage?.byLevel?.level_a_poi_matched ?? 0 },
                        { label: 'Mức B — Địa chỉ chuẩn hóa / OSM', value: mapPerf.liveDataCoverage?.byLevel?.level_b_address_matched ?? 0 },
                        { label: 'Mức C — Mốc tham khảo lân cận', value: mapPerf.liveDataCoverage?.byLevel?.level_c_landmark_reference ?? 0 },
                        { label: 'Mức D — Cần rà soát / Chưa rõ', value: mapPerf.liveDataCoverage?.byLevel?.level_d_unresolved_or_review_required ?? 0 },
                      ]}
                      unit=" hồ sơ"
                    />
                    <HorizontalBarChart
                      title="Tương tác người dùng trên Explore Map"
                      subtitle="Không ghi vào Fair Discovery N/I"
                      items={[
                        { label: 'Áp dụng bộ lọc thông minh', value: mapPerf.smartFilterApplied ?? 0 },
                        { label: 'Chọn marker trên bản đồ', value: mapPerf.markerSelected ?? 0 },
                        { label: 'Chọn mục trong danh sách đồng bộ', value: mapPerf.listSelected ?? 0 },
                        { label: 'Mở thẻ Quick Preview', value: mapPerf.quickPreviewOpened ?? 0 },
                        { label: 'Bấm Chỉ đường (Directions)', value: mapPerf.navigationBreakdown?.totalDirectionsClicks ?? 0 },
                        { label: 'Bấm Tìm trên Maps (Search)', value: mapPerf.navigationBreakdown?.externalMapsSearchClicks ?? 0 },
                      ]}
                    />
                  </div>
                </div>
              )}

              {/* SECTION 6: FAIR DISCOVERY EVALUATION LAB */}
              {activeSection === 'fair_lab' && fairDisc && (
                <FairDiscoveryLabPanel
                  token={token}
                  canRunExperiments={canMutateOrExport}
                  fairDiscovery={fairDisc}
                  onExperimentComplete={fetchDashboard}
                  onNotify={onNotify}
                />
              )}

              {/* SECTION 7: VENDOR EXPOSURE & DISCOVERY PERFORMANCE (SEPARATED BY METHOD) */}
              {activeSection === 'vendor_exposure' && vendorExp && (
                <div className="space-y-4" data-testid="analytics-section-vendor-exposure">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="inline-flex rounded-full bg-[#161310] border border-[#F5ECE0]/15 p-1 text-[12px]">
                      {(
                        [
                          { id: 'food_session', label: `Food Session (${(vendorExp.byFoodSession ?? []).length})` },
                          { id: 'surprise_me', label: `Surprise Me (${(vendorExp.bySurpriseMe ?? []).length})` },
                          { id: 'explore_map', label: `Explore Map Engagement (${(vendorExp.byExploreMap ?? []).length})` },
                        ] as const
                      ).map((t) => (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => {
                            setVendorMethodTab(t.id);
                            setVendorPage(1);
                          }}
                          className={`px-3 py-1.5 rounded-full font-semibold cursor-pointer transition-colors ${
                            vendorMethodTab === t.id
                              ? 'bg-[#D89C42] text-[#0D0B09]'
                              : 'text-[#C8BBA8] hover:text-[#F5ECE0]'
                          }`}
                        >
                          {t.label}
                        </button>
                      ))}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="search"
                        value={vendorSearch}
                        onChange={(e) => {
                          setVendorSearch(e.target.value);
                          setVendorPage(1);
                        }}
                        placeholder="Tìm theo tên quán hoặc mã..."
                        className="min-h-[36px] px-3 rounded-lg bg-[#0D0B09] border border-[#F5ECE0]/15 text-[12px] text-[#F5ECE0]"
                      />
                      {vendorMethodTab !== 'explore_map' && (
                        <select
                          aria-label="Sắp xếp bảng Exposure điểm bán"
                          value={vendorSort}
                          onChange={(e) => setVendorSort(e.target.value as any)}
                          className="min-h-[36px] px-3 rounded-lg bg-[#0D0B09] border border-[#F5ECE0]/15 text-[12px] text-[#F5ECE0]"
                        >
                          <option value="eligible">Sắp xếp: Nhiều Eligible (N)</option>
                          <option value="impressions">Sắp xếp: Nhiều Impressions (I)</option>
                          <option value="rate_asc">Sắp xếp: Tỷ lệ I/N thấp nhất</option>
                          <option value="name">Sắp xếp: Tên quán A–Z</option>
                        </select>
                      )}
                    </div>
                  </div>

                  <div className="bg-[#161310] border border-[#F5ECE0]/12 rounded-xl overflow-x-auto">
                    {pagedVendorRows.length === 0 ? (
                      <p className="p-8 text-center text-[13px] text-[#8E8272]">
                        Chưa có dữ liệu điểm bán trong phân mục này với bộ lọc hiện tại.
                      </p>
                    ) : vendorMethodTab === 'explore_map' ? (
                      <table className="w-full text-left text-[12px] border-collapse min-w-[680px]">
                        <thead>
                          <tr className="border-b border-[#F5ECE0]/12 bg-[#1B1713] text-[#D89C42]">
                            <th className="py-2.5 px-3">Điểm bán</th>
                            <th className="py-2.5 px-3">Marker</th>
                            <th className="py-2.5 px-3">Danh sách</th>
                            <th className="py-2.5 px-3">Quick Preview</th>
                            <th className="py-2.5 px-3">Mở hồ sơ</th>
                            <th className="py-2.5 px-3">Chỉ đường / Tìm Maps</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#F5ECE0]/8 tabular-nums">
                          {pagedVendorRows.map((v) => (
                            <tr key={v.vendorId}>
                              <td className="py-2.5 px-3">
                                <p className="font-semibold text-[#F5ECE0]">{v.vendorName}</p>
                                <p className="font-mono text-[11px] text-[#8E8272]">{v.vendorId}</p>
                              </td>
                              <td className="py-2.5 px-3">{v.markerSelects}</td>
                              <td className="py-2.5 px-3">{v.listSelects}</td>
                              <td className="py-2.5 px-3">{v.quickPreviews}</td>
                              <td className="py-2.5 px-3">{v.profileOpens}</td>
                              <td className="py-2.5 px-3 text-[#D89C42]">
                                {v.directions} / {v.searches}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    ) : (
                      <table className="w-full text-left text-[12px] border-collapse min-w-[760px]">
                        <thead>
                          <tr className="border-b border-[#F5ECE0]/12 bg-[#1B1713] text-[#D89C42]">
                            <th className="py-2.5 px-3">Điểm bán</th>
                            <th className="py-2.5 px-3">Eligible (N)</th>
                            <th className="py-2.5 px-3">Generated (G)</th>
                            <th className="py-2.5 px-3">Actual Imp (I)</th>
                            <th className="py-2.5 px-3">Raw Rate (I/N)</th>
                            <th className="py-2.5 px-3">Smoothed E</th>
                            <th className="py-2.5 px-3">Hồ sơ / Chỉ đường</th>
                            <th className="py-2.5 px-3">Toàn vẹn</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#F5ECE0]/8 tabular-nums">
                          {pagedVendorRows.map((v) => (
                            <tr key={v.vendorId}>
                              <td className="py-2.5 px-3">
                                <p className="font-semibold text-[#F5ECE0]">{v.vendorName}</p>
                                <p className="font-mono text-[11px] text-[#8E8272]">{v.vendorId}</p>
                              </td>
                              <td className="py-2.5 px-3">{v.eligibleSessionsN}</td>
                              <td className="py-2.5 px-3">{v.generatedSessionsG}</td>
                              <td className="py-2.5 px-3 font-semibold text-[#F5ECE0]">{v.actualImpressionsI}</td>
                              <td className="py-2.5 px-3 text-[#D89C42]">
                                {v.rawExposureRate !== null
                                  ? `${Math.round(v.rawExposureRate * 10000) / 100}%`
                                  : 'N/A'}
                              </td>
                              <td className="py-2.5 px-3 font-mono">{v.smoothedExposureE}</td>
                              <td className="py-2.5 px-3">
                                {v.profileOpens} / {v.directionsClicks}
                              </td>
                              <td className="py-2.5 px-3">
                                {v.integrityStatus === 'valid' ? (
                                  <span className="text-[#6EE7B7] font-mono text-[11px]">OK</span>
                                ) : (
                                  <span className="text-[#FFB4B4] font-mono text-[11px]">
                                    DATA_INTEGRITY_ERROR
                                  </span>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </div>

                  {totalVendorPages > 1 && (
                    <div className="flex items-center justify-between text-[12px] text-[#B4A796]">
                      <span>
                        Trang {vendorPage} / {totalVendorPages} ({vendorRows.length} mục)
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={vendorPage <= 1}
                          onClick={() => setVendorPage((p) => Math.max(1, p - 1))}
                          className="px-3 py-1 rounded-lg border border-[#F5ECE0]/15 disabled:opacity-40 cursor-pointer"
                        >
                          Trước
                        </button>
                        <button
                          type="button"
                          disabled={vendorPage >= totalVendorPages}
                          onClick={() => setVendorPage((p) => Math.min(totalVendorPages, p + 1))}
                          className="px-3 py-1 rounded-lg border border-[#F5ECE0]/15 disabled:opacity-40 cursor-pointer"
                        >
                          Sau
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* SECTION 8: SOCIAL IMPACT & UX RESEARCH */}
              {activeSection === 'social_impact' && social && (
                <SocialImpactResearchPanel
                  token={token}
                  canManageResearch={canMutateOrExport}
                  socialImpactAndResearch={social}
                  onRefresh={fetchDashboard}
                  onNotify={onNotify}
                />
              )}

              {/* SECTION 9: DATA QUALITY, REPORTS & CSV EXPORT */}
              {activeSection === 'data_quality' && quality && (
                <DataQualityExportPanel
                  token={token}
                  canExport={canMutateOrExport}
                  dataQualityAndReports={quality}
                  activeFilters={{
                    from: dateFrom ? `${dateFrom}T00:00:00.000Z` : undefined,
                    to: dateTo ? `${dateTo}T23:59:59.999Z` : undefined,
                    catalogMode,
                    originScope,
                    discoveryMethod,
                    categoryId,
                    zoneCode,
                  }}
                  onNotify={onNotify}
                />
              )}
            </>
          ) : null}
        </>
      )}
    </div>
  );
}

export default AdminAnalyticsWorkspace;
