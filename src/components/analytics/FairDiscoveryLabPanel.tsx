import { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FlaskConical,
  Play,
  Scale,
  ShieldCheck,
} from 'lucide-react';
import { adminApi } from '../../lib/admin-api-client';
import { METRIC_DICTIONARY } from '../../lib/analytics-metrics';
import {
  ComparisonGroupedBars,
  KpiStatCard,
  formatNullableMetric,
} from './AnalyticsCharts';

interface FairDiscoveryLabPanelProps {
  token: string;
  canRunExperiments: boolean;
  fairDiscovery: Record<string, any>;
  onExperimentComplete: () => Promise<void>;
  onNotify: (kind: 'success' | 'error', text: string) => void;
}

export function FairDiscoveryLabPanel({
  token,
  canRunExperiments,
  fairDiscovery,
  onExperimentComplete,
  onNotify,
}: FairDiscoveryLabPanelProps) {
  const [observedTab, setObservedTab] = useState<'all' | 'food' | 'surprise'>('all');
  const [datasetId, setDatasetId] = useState<'internal_preview_127' | 'public_demo_18'>(
    'internal_preview_127'
  );
  const [mode, setMode] = useState<'food_session' | 'surprise_me'>('food_session');
  const [sessionCount, setSessionCount] = useState<number>(500);
  const [seedInput, setSeedInput] = useState<string>('20260601');
  const [visibilityModel, setVisibilityModel] = useState<
    'full_card_visibility' | 'position_decay_model'
  >('full_card_visibility');
  const [running, setRunning] = useState(false);

  const experiments: Array<Record<string, any>> = fairDiscovery?.experiments ?? [];
  const defaultExp =
    experiments.find(
      (e) =>
        e.datasetId === 'internal_preview_127' &&
        e.mode === 'food_session' &&
        e.sessionCount === 500 &&
        !String(e.experimentId).includes('posdecay')
    ) ?? experiments[0];
  const [selectedExpId, setSelectedExpId] = useState<string | null>(
    defaultExp?.experimentId ?? null
  );

  const activeExperiment =
    experiments.find((e) => e.experimentId === selectedExpId) ?? defaultExp ?? null;
  const activeSummary = activeExperiment?.resultSummary ?? null;
  const algA = activeSummary?.algorithmA ?? null;
  const algSens = activeSummary?.sensitivityBaseline ?? null;
  const algB = activeSummary?.algorithmB ?? null;
  const deltas = activeSummary?.deltas ?? null;

  const observed =
    observedTab === 'food'
      ? fairDiscovery?.observedFoodSession
      : observedTab === 'surprise'
      ? fairDiscovery?.observedSurpriseMe
      : fairDiscovery?.observedAllFair;

  const locked = fairDiscovery?.lockedFormula;

  const handleRun = async () => {
    if (!canRunExperiments || running) return;
    setRunning(true);
    try {
      const seed = Number(seedInput);
      const res = await adminApi.runFairDiscoveryExperiment(token, {
        datasetId,
        mode,
        sessionCount,
        seed: Number.isFinite(seed) && seed > 0 ? Math.floor(seed) : 20260601,
        visibilityModel,
      });
      setSelectedExpId(res.report?.experimentId ?? null);
      await onExperimentComplete();
      onNotify(
        'success',
        `Đã chạy thí nghiệm counterfactual ${res.report?.experimentId ?? ''} (${sessionCount} phiên, 0 bản ghi ghi vào Production/Human analytics).`
      );
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error ? err.message : 'Không thể chạy thí nghiệm Fair Discovery.'
      );
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="space-y-6" data-testid="analytics-fair-lab-panel">
      {/* Locked Formula Audit Banner */}
      <div className="bg-[#161310] border border-[#D89C42]/45 rounded-2xl p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-[#D89C42]">
            <Scale className="w-4 h-4" aria-hidden="true" />
            <h2 className="text-[15px] font-bold">
              Công thức Fair Discovery V3.0 đã khóa (Không thay đổi trong Phase 6)
            </h2>
          </div>
          <span className="px-2.5 py-0.5 rounded bg-[#173628] border border-[#3FA370]/50 text-[11px] font-semibold text-[#A7F3C8]">
            LOCKED · V3.0 / D05 / D07 / D11
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-[12px]">
          <div className="p-3 rounded-xl bg-[#0D0B09] border border-[#F5ECE0]/10">
            <p className="text-[#9E9180] text-[11px]">Smoothed Exposure</p>
            <p className="font-mono text-[#D89C42] font-semibold mt-0.5">
              {locked?.smoothedExposure ?? 'E = (I + 2) / (N + 4)'}
            </p>
          </div>
          <div className="p-3 rounded-xl bg-[#0D0B09] border border-[#F5ECE0]/10">
            <p className="text-[#9E9180] text-[11px]">Fairness Priority &amp; Weight</p>
            <p className="font-mono text-[#D89C42] font-semibold mt-0.5">
              {locked?.fairnessPriority ?? 'F = 1 - E'} · {locked?.surpriseWeight ?? 'w = 0.2 + 0.8 * F'}
            </p>
          </div>
          <div className="p-3 rounded-xl bg-[#0D0B09] border border-[#F5ECE0]/10">
            <p className="text-[#9E9180] text-[11px]">Relevance Band &amp; Caps</p>
            <p className="font-mono text-[#F5ECE0] mt-0.5">
              ±{locked?.relevanceBandWidth ?? 10}pt · FS ≤ {locked?.foodSessionCap ?? 5} · Surp ≤{' '}
              {locked?.surpriseMaxReveals ?? 3}
            </p>
          </div>
          <div className="p-3 rounded-xl bg-[#0D0B09] border border-[#F5ECE0]/10">
            <p className="text-[#9E9180] text-[11px]">D11 Impression &amp; Window</p>
            <p className="font-mono text-[#F5ECE0] mt-0.5">
              ≥50% &amp; ≥1.000ms · {locked?.rollingWindowDays ?? 28} ngày
            </p>
          </div>
        </div>
      </div>

      {/* Observed Production/Demo Usage Fair Discovery Metrics */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-[16px] font-bold text-[#F5ECE0]">
              A. Chỉ số Fair Discovery quan sát thực tế (Theo bộ lọc Origin hiện tại)
            </h3>
            <p className="text-[12.5px] text-[#9E9180]">
              Phân tách rạch ròi Eligible Opportunities (N), Generated Recommendations (G) và Actual Impressions (I).
            </p>
          </div>
          <div className="inline-flex rounded-full bg-[#161310] border border-[#F5ECE0]/15 p-1 text-[12px]">
            {(
              [
                { id: 'all', label: 'Tất cả Fair' },
                { id: 'food', label: 'Food Session' },
                { id: 'surprise', label: 'Surprise Me' },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setObservedTab(t.id)}
                className={`px-3 py-1 rounded-full font-semibold cursor-pointer transition-colors ${
                  observedTab === t.id
                    ? 'bg-[#D89C42] text-[#0D0B09]'
                    : 'text-[#C8BBA8] hover:text-[#F5ECE0]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          <KpiStatCard
            label="Eligible Vendor Coverage"
            value={formatNullableMetric(observed?.eligibleCoveragePct, '%')}
            sublabel={`${observed?.uniqueEligibleCount ?? 0} quán đủ điều kiện`}
            metricDef={METRIC_DICTIONARY.M09}
          />
          <KpiStatCard
            label="Actual Impression Coverage"
            value={formatNullableMetric(observed?.actualImpressionCoveragePct, '%')}
            sublabel={`${observed?.uniqueImpressedCount ?? 0} / ${observed?.uniqueEligibleCount ?? 0} quán có D11`}
            tone="gold"
            metricDef={METRIC_DICTIONARY.M11}
          />
          <KpiStatCard
            label="Never-Exposed Eligible"
            value={`${observed?.neverExposedCount ?? 0} (${formatNullableMetric(observed?.neverExposedPct, '%')})`}
            sublabel="Đủ điều kiện nhưng I = 0"
            metricDef={METRIC_DICTIONARY.M12}
          />
          <KpiStatCard
            label="Jain's Index / Gini"
            value={`${formatNullableMetric(observed?.jainsFairnessIndex, '', 4)} / ${formatNullableMetric(observed?.impressionGini, '', 4)}`}
            sublabel={`StdDev I/N: ${formatNullableMetric(observed?.exposureRateStdDev, '', 4)}`}
            metricDef={METRIC_DICTIONARY.M15}
          />
        </div>

        {/* Position 1-5 Exposure Breakdown */}
        <div className="bg-[#161310] border border-[#F5ECE0]/12 rounded-xl p-4 overflow-x-auto">
          <h4 className="text-[13px] font-bold text-[#F5ECE0] mb-3">
            Phân bổ vị trí hiển thị (Position Exposure · Vị trí 1–5)
          </h4>
          <table className="w-full text-left text-[12.5px] border-collapse">
            <thead>
              <tr className="border-b border-[#F5ECE0]/10 text-[#9E9180]">
                <th className="py-2 pr-3">Vị trí (Rank)</th>
                <th className="py-2 px-3">Generated (G)</th>
                <th className="py-2 px-3">Actual Impressions (I)</th>
                <th className="py-2 pl-3">Tỷ lệ xem thật (I / G)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F5ECE0]/8 tabular-nums">
              {(observed?.positionExposure ?? []).map((row: any) => (
                <tr key={row.position}>
                  <td className="py-2 pr-3 font-mono text-[#D89C42]">Vị trí #{row.position}</td>
                  <td className="py-2 px-3 text-[#E6DDD0]">{row.generated}</td>
                  <td className="py-2 px-3 text-[#F5ECE0] font-semibold">{row.impressions}</td>
                  <td className="py-2 pl-3 text-[#C8BBA8]">
                    {formatNullableMetric(row.impressionRatePct, '%')}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* B. Isolated Counterfactual Evaluation Lab (E1 Simulation) */}
      <section className="space-y-4 pt-4 border-t border-[#F5ECE0]/12">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <FlaskConical className="w-4 h-4 text-[#D89C42]" aria-hidden="true" />
              <h3 className="text-[16px] font-bold text-[#F5ECE0]">
                B. Counterfactual Fair Discovery Evaluation Lab (Mô phỏng tách biệt · E1)
              </h3>
            </div>
            <p className="text-[12.5px] text-[#9E9180] mt-0.5">
              Chạy trên bộ nhớ cô lập (in-memory ExposureProvider), không ghi bất kỳ dòng nào vào bảng{' '}
              <code className="font-mono text-[#D89C42]">analytics_events</code> hay{' '}
              <code className="font-mono text-[#D89C42]">exposure_events</code>.
            </p>
          </div>
          <span className="px-2.5 py-1 rounded-md bg-[#2B2110] border border-[#D89C42]/50 text-[11px] font-semibold text-[#F6D38E]">
            BẰNG CHỨNG MÔ PHỎNG (E1) — KHÔNG PHẢI DỮ LIỆU THỰC ĐỊA
          </span>
        </div>

        {/* Runner Form */}
        <div className="bg-[#161310] border border-[#F5ECE0]/12 rounded-xl p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <label className="space-y-1 text-[11.5px] text-[#B4A796]">
              <span>Bộ dữ liệu kiểm thử</span>
              <select
                value={datasetId}
                onChange={(e) => setDatasetId(e.target.value as any)}
                className="w-full min-h-[38px] px-3 rounded-lg bg-[#0D0B09] border border-[#F5ECE0]/15 text-[12.5px] text-[#F5ECE0]"
              >
                <option value="internal_preview_127">Candidate DB (127 hồ sơ)</option>
                <option value="public_demo_18">Public Demo (18 quán mẫu)</option>
              </select>
            </label>

            <label className="space-y-1 text-[11.5px] text-[#B4A796]">
              <span>Chế độ thuật toán</span>
              <select
                value={mode}
                onChange={(e) => setMode(e.target.value as any)}
                className="w-full min-h-[38px] px-3 rounded-lg bg-[#0D0B09] border border-[#F5ECE0]/15 text-[12.5px] text-[#F5ECE0]"
              >
                <option value="food_session">Food Session (Cap 5)</option>
                <option value="surprise_me">Surprise Me (1+2 rerolls)</option>
              </select>
            </label>

            <label className="space-y-1 text-[11.5px] text-[#B4A796]">
              <span>Số phiên mô phỏng</span>
              <select
                value={sessionCount}
                onChange={(e) => setSessionCount(Number(e.target.value))}
                className="w-full min-h-[38px] px-3 rounded-lg bg-[#0D0B09] border border-[#F5ECE0]/15 text-[12.5px] text-[#F5ECE0]"
              >
                <option value={100}>100 phiên</option>
                <option value={500}>500 phiên</option>
                <option value={1000}>1.000 phiên</option>
              </select>
            </label>

            <label className="space-y-1 text-[11.5px] text-[#B4A796]">
              <span>Mô hình hiển thị (D11)</span>
              <select
                value={visibilityModel}
                onChange={(e) => setVisibilityModel(e.target.value as any)}
                className="w-full min-h-[38px] px-3 rounded-lg bg-[#0D0B09] border border-[#F5ECE0]/15 text-[12.5px] text-[#F5ECE0]"
              >
                <option value="full_card_visibility">Full Card Visibility (100%)</option>
                <option value="position_decay_model">Position Decay (Rank 1..5)</option>
              </select>
            </label>

            <label className="space-y-1 text-[11.5px] text-[#B4A796]">
              <span>Random Seed (Tái lập)</span>
              <input
                type="number"
                value={seedInput}
                onChange={(e) => setSeedInput(e.target.value)}
                className="w-full min-h-[38px] px-3 rounded-lg bg-[#0D0B09] border border-[#F5ECE0]/15 text-[12.5px] font-mono text-[#F5ECE0]"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#F5ECE0]/8">
            <p className="text-[12px] text-[#9E9180]">
              So sánh trực tiếp <strong>Algorithm A (Relevance-only Fixed)</strong> &amp;{' '}
              <strong>Sensitivity (Random Tie-break)</strong> với{' '}
              <strong className="text-[#D89C42]">Algorithm B (Fair Discovery V3.0)</strong> trên cùng bộ lọc cứng.
            </p>
            {canRunExperiments ? (
              <button
                type="button"
                disabled={running}
                onClick={() => void handleRun()}
                data-testid="run-fair-experiment-btn"
                className="inline-flex items-center gap-2 px-5 py-2 min-h-[40px] rounded-full bg-[#D89C42] text-[#0D0B09] text-[13px] font-semibold hover:bg-[#F5ECE0] transition-colors disabled:opacity-50 cursor-pointer"
              >
                <Play className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{running ? 'Đang chạy mô phỏng...' : 'Chạy thí nghiệm Counterfactual'}</span>
              </button>
            ) : (
              <span className="text-[12px] text-[#F6AD55]">
                Vai trò hiện tại chỉ có quyền xem kết quả thí nghiệm (yêu cầu Owner / Admin để chạy mới).
              </span>
            )}
          </div>
        </div>

        {/* Saved Experiments Selector */}
        {experiments.length === 0 ? (
          <div className="bg-[#161310] border border-dashed border-[#F5ECE0]/15 rounded-xl p-8 text-center space-y-2">
            <p className="text-[14px] font-semibold text-[#F5ECE0]">
              Chưa có thí nghiệm mô phỏng nào được lưu trong SQLite.
            </p>
            <p className="text-[12.5px] text-[#9E9180]">
              Bấm nút &ldquo;Chạy thí nghiệm Counterfactual&rdquo; ở trên để tạo bằng chứng E1 có thể tái lập bằng seed cố định.
            </p>
          </div>
        ) : (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center gap-2">
              {experiments.slice(0, 8).map((exp) => (
                <button
                  key={exp.experimentId}
                  type="button"
                  onClick={() => setSelectedExpId(exp.experimentId)}
                  className={`px-3 py-1.5 rounded-lg border text-[12px] font-mono transition-colors cursor-pointer ${
                    activeExperiment?.experimentId === exp.experimentId
                      ? 'bg-[#D89C42]/18 border-[#D89C42] text-[#F5ECE0]'
                      : 'bg-[#161310] border-[#F5ECE0]/12 text-[#B4A796] hover:border-[#D89C42]/50'
                  }`}
                >
                  {exp.mode === 'food_session' ? 'FS' : 'SURP'} · {exp.datasetId === 'internal_preview_127' ? '127' : '18'} · n={exp.sessionCount} · s={exp.randomSeed}
                </button>
              ))}
            </div>

            {activeExperiment && algA && algB && (
              <>
                {/* Experiment Provenance & Honest Conclusion */}
                <div className="bg-[#161310] border border-[#D89C42]/35 rounded-xl p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[12px]">
                    <span className="font-mono text-[#D89C42]">
                      ID: {activeExperiment.experimentId} · Hash: {String(activeExperiment.datasetHash ?? '').slice(0, 12)}
                    </span>
                    <span className="font-mono text-[#9E9180]">
                      Seed: {activeExperiment.randomSeed} · Runtime: {activeExperiment.runtimeMs}ms ·{' '}
                      {activeExperiment.parameters?.visibilityModel ?? 'full_card_visibility'}
                    </span>
                  </div>
                  <p className="text-[13.5px] text-[#F5ECE0] leading-relaxed">
                    {activeSummary?.honestConclusion}
                  </p>
                  {Array.isArray(activeExperiment.assumptions) && activeExperiment.assumptions.length > 0 && (
                    <ul className="text-[11.5px] text-[#9E9180] list-disc pl-5 space-y-0.5">
                      {activeExperiment.assumptions.map((a: string) => (
                        <li key={a}>{a}</li>
                      ))}
                    </ul>
                  )}
                </div>

                {/* 6 Mandatory Presentation Comparison Charts (Section 41) */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  {/* Chart 1: Coverage & Fairness Indices */}
                  <ComparisonGroupedBars
                    title="1. Độ phủ & Chỉ số Công bằng (Coverage & Jain)"
                    subtitle={`Dataset ${activeExperiment.datasetId} · ${activeExperiment.sessionCount} phiên mô phỏng`}
                    maxOverride={100}
                    unit="%"
                    rows={[
                      {
                        label: 'Simulated Impression Coverage (%)',
                        baselineA: algA.simulatedImpressionCoveragePct,
                        sensitivity: algSens?.simulatedImpressionCoveragePct,
                        fairB: algB.simulatedImpressionCoveragePct,
                      },
                      {
                        label: 'Jain Fairness Index (×100)',
                        baselineA: algA.jainsFairnessIndex !== null ? Math.round(algA.jainsFairnessIndex * 1000) / 10 : null,
                        sensitivity: algSens?.jainsFairnessIndex !== null && algSens?.jainsFairnessIndex !== undefined ? Math.round(algSens.jainsFairnessIndex * 1000) / 10 : undefined,
                        fairB: algB.jainsFairnessIndex !== null ? Math.round(algB.jainsFairnessIndex * 1000) / 10 : null,
                      },
                      {
                        label: 'Top-20% Concentration (thấp hơn = công bằng hơn)',
                        baselineA: algA.top20PercentSharePct,
                        sensitivity: algSens?.top20PercentSharePct,
                        fairB: algB.top20PercentSharePct,
                      },
                    ]}
                  />

                  {/* Chart 2: Never-Exposed & Inequality (Gini) */}
                  <ComparisonGroupedBars
                    title="2. Quán chưa từng xuất hiện (Never-Exposed) & Gini"
                    subtitle="Thấp hơn đồng nghĩa ít quán bị bỏ sót hơn"
                    rows={[
                      {
                        label: 'Số quán đủ điều kiện có I = 0 (quán)',
                        baselineA: algA.neverExposedEligibleCount,
                        sensitivity: algSens?.neverExposedEligibleCount,
                        fairB: algB.neverExposedEligibleCount,
                      },
                      {
                        label: 'Gini Coefficient (×100, thấp hơn tốt hơn)',
                        baselineA: algA.impressionGini !== null ? Math.round(algA.impressionGini * 1000) / 10 : null,
                        sensitivity: algSens?.impressionGini !== null && algSens?.impressionGini !== undefined ? Math.round(algSens.impressionGini * 1000) / 10 : undefined,
                        fairB: algB.impressionGini !== null ? Math.round(algB.impressionGini * 1000) / 10 : null,
                      },
                      {
                        label: 'StdDev Exposure Rate I/N (×100)',
                        baselineA: algA.exposureRateStdDev !== null ? Math.round(algA.exposureRateStdDev * 1000) / 10 : null,
                        sensitivity: algSens?.exposureRateStdDev !== null && algSens?.exposureRateStdDev !== undefined ? Math.round(algSens.exposureRateStdDev * 1000) / 10 : undefined,
                        fairB: algB.exposureRateStdDev !== null ? Math.round(algB.exposureRateStdDev * 1000) / 10 : null,
                      },
                    ]}
                  />

                  {/* Chart 3: Relevance Preservation & Cold-Start Opportunity */}
                  <ComparisonGroupedBars
                    title="3. Bảo toàn Độ phù hợp (Relevance) & Cơ hội Cold-Start"
                    subtitle={`Delta Relevance B − A = ${formatNullableMetric(deltas?.relevanceDelta, ' điểm')} (trong biên bảo vệ ±10 điểm)`}
                    maxOverride={100}
                    rows={[
                      {
                        label: 'Điểm phù hợp trung bình (Mean Relevance / 100)',
                        baselineA: algA.meanRelevanceScore,
                        sensitivity: algSens?.meanRelevanceScore,
                        fairB: algB.meanRelevanceScore,
                      },
                      {
                        label: 'Tỷ lệ khám phá nhóm quán mới Cold-Start (%)',
                        baselineA: algA.coldStartCoveragePct,
                        sensitivity: algSens?.coldStartCoveragePct,
                        fairB: algB.coldStartCoveragePct,
                      },
                    ]}
                  />

                  {/* Chart 4: Exposure Distribution Histogram (A vs B) */}
                  <div className="bg-[#161310] border border-[#F5ECE0]/12 rounded-xl p-5 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <h4 className="text-[14px] font-bold text-[#F5ECE0]">
                          4. Phân phối Tỷ lệ Xuất hiện (I/N Histogram)
                        </h4>
                        <p className="text-[12px] text-[#9E9180]">
                          Số quán theo từng khoảng tỷ lệ hiển thị I/N (Baseline A vs Fair Discovery B)
                        </p>
                      </div>
                      <span className="px-2 py-0.5 rounded bg-[#2B2110] border border-[#D89C42]/45 text-[10.5px] text-[#F6D38E]">
                        E1 Simulation
                      </span>
                    </div>
                    <div className="space-y-2">
                      {(algB.exposureRateHistogram ?? []).map((bucketB: any, idx: number) => {
                        const bucketA = (algA.exposureRateHistogram ?? [])[idx];
                        const maxC = Math.max(
                          1,
                          ...(algA.exposureRateHistogram ?? []).map((x: any) => x.count),
                          ...(algB.exposureRateHistogram ?? []).map((x: any) => x.count)
                        );
                        return (
                          <div key={bucketB.bucket} className="grid grid-cols-12 items-center gap-2 text-[11.5px]">
                            <span className="col-span-3 font-mono text-[#C8BBA8]">{bucketB.bucket}</span>
                            <div className="col-span-7 space-y-1">
                              <div className="h-2 rounded bg-[#0D0B09] overflow-hidden">
                                <div
                                  className="h-full bg-[#8E8272]"
                                  style={{ width: `${((bucketA?.count ?? 0) / maxC) * 100}%` }}
                                />
                              </div>
                              <div className="h-2 rounded bg-[#0D0B09] overflow-hidden">
                                <div
                                  className="h-full bg-[#D89C42]"
                                  style={{ width: `${(bucketB.count / maxC) * 100}%` }}
                                />
                              </div>
                            </div>
                            <span className="col-span-2 text-right font-mono tabular-nums text-[#E6DDD0]">
                              {bucketA?.count ?? 0} / <strong className="text-[#D89C42]">{bucketB.count}</strong>
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Chart 5 & 6: Hard Constraint Validation + Zero-Result Integrity */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                  <div className="bg-[#161310] border border-[#3FA370]/45 rounded-xl p-4 flex items-start gap-3">
                    <ShieldCheck className="w-5 h-5 text-[#6EE7B7] shrink-0 mt-0.5" aria-hidden="true" />
                    <div>
                      <p className="text-[12px] font-bold text-[#A7F3C8]">
                        5. Kiểm định Hard Constraints
                      </p>
                      <p className="text-[20px] font-bold font-mono text-[#F5ECE0] mt-0.5">
                        {algB.hardConstraintViolations} vi phạm
                      </p>
                      <p className="text-[11.5px] text-[#9E9180]">
                        Baseline A: {algA.hardConstraintViolations} · Fair B: {algB.hardConstraintViolations}
                      </p>
                    </div>
                  </div>
                  <div className="bg-[#161310] border border-[#3FA370]/45 rounded-xl p-4 flex items-start gap-3">
                    <CheckCircle2 className="w-5 h-5 text-[#6EE7B7] shrink-0 mt-0.5" aria-hidden="true" />
                    <div>
                      <p className="text-[12px] font-bold text-[#A7F3C8]">
                        6. Kiểm định Không lặp quán trong phiên
                      </p>
                      <p className="text-[20px] font-bold font-mono text-[#F5ECE0] mt-0.5">
                        {algB.repeatVendorViolations} lặp lại
                      </p>
                      <p className="text-[11.5px] text-[#9E9180]">
                        Zero-result stress sessions giữ nguyên: {algB.zeroResultSessions} phiên
                      </p>
                    </div>
                  </div>
                  <div className="bg-[#161310] border border-[#D89C42]/35 rounded-xl p-4 flex items-start gap-3">
                    <AlertTriangle className="w-5 h-5 text-[#D89C42] shrink-0 mt-0.5" aria-hidden="true" />
                    <div>
                      <p className="text-[12px] font-bold text-[#D89C42]">
                        Giới hạn trung thực (E1)
                      </p>
                      <p className="text-[11.5px] text-[#C8BBA8] mt-1 leading-relaxed">
                        Thí nghiệm chứng minh tính chất toán học của thuật toán, không thay thế kiểm chứng hành vi mua hàng thực tế ngoài đời.
                      </p>
                    </div>
                  </div>
                </div>
              </>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
