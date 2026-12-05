import { useState, type FormEvent } from 'react';
import {
  ClipboardList,
  HeartHandshake,
  Lock,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import { adminApi } from '../../lib/admin-api-client';
import { KpiStatCard, formatNullableMetric } from './AnalyticsCharts';

interface SocialImpactResearchPanelProps {
  token: string;
  canManageResearch: boolean;
  socialImpactAndResearch: Record<string, any>;
  onRefresh: () => Promise<void>;
  onNotify: (kind: 'success' | 'error', text: string) => void;
}

const THEORY_OF_CHANGE = [
  {
    stage: '01 · Đầu vào (Inputs)',
    items: [
      '127 hồ sơ quán Bình Thạnh (Candidate DB nội bộ) + 55 pin OSM ODbL',
      'Thuật toán Smart Filtering (Hard Constraints) + Fair Discovery V3.0',
      'Quy trình đồng thuận, minh bạch nguồn & không xếp hạng trả phí',
    ],
  },
  {
    stage: '02 · Đầu ra (Outputs)',
    items: [
      'Food Session giới hạn tối đa 5 quán khác nhau',
      'Surprise Me 1+2 lượt không lặp, có trọng số công bằng',
      'Explore Map & Google Maps chỉ đường theo mức tin cậy A–D',
    ],
  },
  {
    stage: '03 · Kết quả trung gian (Intermediate)',
    items: [
      'Giảm thời gian tìm món & giảm quá tải lựa chọn (E2 UX Research)',
      'Tăng tỷ lệ khám phá quán nhỏ lần đầu (E3 Voluntary Feedback)',
      'Phân bổ cơ hội hiện diện công bằng hơn cho quán ít được biết tới (E1)',
    ],
  },
  {
    stage: '04 · Tác động dài hạn (Real Pilot · Deferred)',
    items: [
      'Hồ sơ người bán đồng thuận & xác minh thực địa (E4 — chưa mở)',
      'Lượt ghé / mua đối chiếu với người bán (E4 — DEFERRED)',
      'Hỗ trợ sinh kế bền vững cho hàng quán nhỏ địa phương (E5 — chưa đo)',
    ],
  },
];

const STATUS_BADGE: Record<string, { label: string; cls: string }> = {
  MEASURED: { label: 'Đã đo lường', cls: 'bg-[#173628] text-[#A7F3C8] border-[#3FA370]/50' },
  PARTIAL_DEMO: { label: 'Đo một phần (Demo)', cls: 'bg-[#2B2110] text-[#F6D38E] border-[#D89C42]/50' },
  NOT_MEASURED: { label: 'Chưa đo lường', cls: 'bg-[#1F1A15] text-[#C8BBA8] border-[#F5ECE0]/20' },
  DEFERRED_REAL_PILOT: { label: 'Hoãn sang Real Pilot', cls: 'bg-[#2A1D12] text-[#F6AD55] border-[#C8663E]/50' },
  NOT_MEASURABLE_PRIVACY: { label: 'Không đo (Bảo vệ D12)', cls: 'bg-[#18212D] text-[#90CDF4] border-[#63B3ED]/40' },
};

export function SocialImpactResearchPanel({
  token,
  canManageResearch,
  socialImpactAndResearch,
  onRefresh,
  onNotify,
}: SocialImpactResearchPanelProps) {
  const ladder: Array<Record<string, any>> = socialImpactAndResearch?.evidenceLadder ?? [];
  const kpis: Array<Record<string, any>> = socialImpactAndResearch?.kpiReconciliation ?? [];
  const fb = socialImpactAndResearch?.voluntaryFeedbackSummary ?? {};
  const ux = socialImpactAndResearch?.uxResearch ?? {};
  const presence = socialImpactAndResearch?.vendorDigitalPresence ?? {};

  // Single UX record form
  const [participantCode, setParticipantCode] = useState('');
  const [cohort, setCohort] = useState('phase7_demo_pilot');
  const [taskId, setTaskId] = useState('T1_lunch_budget');
  const [method, setMethod] = useState<'current_behavior' | 'goc_an_ngon'>('goc_an_ngon');
  const [taskOrder, setTaskOrder] = useState<'AB' | 'BA'>('AB');
  const [durationSeconds, setDurationSeconds] = useState('45');
  const [completionStatus, setCompletionStatus] = useState<'completed' | 'failed' | 'timeout'>(
    'completed'
  );
  const [constraintSatisfied, setConstraintSatisfied] = useState(true);
  const [easeOfUse, setEaseOfUse] = useState('4');
  const [confidenceScore, setConfidenceScore] = useState('4');
  const [satisfactionScore, setSatisfactionScore] = useState('4');
  const [firstDiscovery, setFirstDiscovery] = useState<'yes' | 'no' | 'unknown'>('yes');
  const [notes, setNotes] = useState('');
  const [csvText, setCsvText] = useState('');
  const [withdrawCode, setWithdrawCode] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmitRecord = async (e: FormEvent) => {
    e.preventDefault();
    if (!canManageResearch || submitting) return;
    setSubmitting(true);
    try {
      await adminApi.createUxResearchRecord(token, {
        participantCode: participantCode.trim(),
        cohort: cohort.trim() || 'demo_cohort',
        taskId: taskId.trim(),
        method,
        taskOrder,
        durationSeconds:
          completionStatus === 'completed' && durationSeconds.trim() !== ''
            ? Number(durationSeconds)
            : null,
        completionStatus,
        constraintSatisfied,
        easeOfUse: easeOfUse ? Number(easeOfUse) : null,
        confidenceScore: confidenceScore ? Number(confidenceScore) : null,
        satisfactionScore: satisfactionScore ? Number(satisfactionScore) : null,
        firstDiscovery,
        notes: notes.trim(),
      });
      setParticipantCode('');
      setNotes('');
      await onRefresh();
      onNotify('success', 'Đã lưu bản ghi nghiên cứu UX ẩn danh vào SQLite.');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Lỗi lưu bản ghi UX.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleImportCsv = async () => {
    if (!canManageResearch || !csvText.trim() || submitting) return;
    setSubmitting(true);
    try {
      const res = await adminApi.importUxResearchCsv(token, csvText);
      setCsvText('');
      await onRefresh();
      onNotify(
        'success',
        `Đã nhập ${res.importedCount} bản ghi UX từ CSV${res.errorCount > 0 ? ` (${res.errorCount} dòng lỗi bị từ chối)` : ''}.`
      );
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Lỗi nhập CSV nghiên cứu UX.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleWithdraw = async () => {
    if (!canManageResearch || !withdrawCode.trim() || submitting) return;
    setSubmitting(true);
    try {
      const res = await adminApi.withdrawUxResearchParticipant(token, withdrawCode.trim());
      setWithdrawCode('');
      await onRefresh();
      onNotify(
        'success',
        `Đã xóa toàn bộ ${res.deletedRows} bản ghi của mã người tham gia ${res.participantCode}.`
      );
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Lỗi rút dữ liệu người tham gia.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6" data-testid="analytics-social-impact-panel">
      {/* 1. Theory of Change */}
      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <HeartHandshake className="w-4 h-4 text-[#D89C42]" aria-hidden="true" />
          <h2 className="text-[16px] font-bold text-[#F5ECE0]">
            1. Lý thuyết Thay đổi (Theory of Change) &amp; Khung Bằng chứng E0–E5
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {THEORY_OF_CHANGE.map((col) => (
            <div
              key={col.stage}
              className="bg-[#161310] border border-[#F5ECE0]/12 rounded-xl p-4 space-y-2.5"
            >
              <h3 className="text-[12.5px] font-bold text-[#D89C42] uppercase tracking-[0.06em]">
                {col.stage}
              </h3>
              <ul className="space-y-1.5 text-[12px] text-[#C8BBA8] list-disc pl-4 leading-relaxed">
                {col.items.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        {/* Evidence Ladder E0-E5 */}
        <div className="bg-[#161310] border border-[#F5ECE0]/12 rounded-xl p-4 overflow-x-auto">
          <h3 className="text-[13px] font-bold text-[#F5ECE0] mb-3">
            Thang cấp độ bằng chứng tác động xã hội (Evidence Ladder E0–E5)
          </h3>
          <table className="w-full text-left text-[12px] border-collapse">
            <thead>
              <tr className="border-b border-[#F5ECE0]/10 text-[#9E9180]">
                <th className="py-2 pr-3">Cấp độ</th>
                <th className="py-2 px-3">Loại bằng chứng</th>
                <th className="py-2 px-3">Trạng thái MVP Demo</th>
                <th className="py-2 pl-3">Ghi chú trung thực</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F5ECE0]/8">
              {ladder.map((row: any, idx: number) => {
                const code = row.code ?? row.level ?? `E${idx}`;
                const statusMap: Record<string, string> = {
                  E0: 'Đạt (MVP Demo)',
                  E1: 'Đã mô phỏng phản thực',
                  E2: 'Sẵn sàng đo Phase 7',
                  E3: 'Sẵn sàng thu thập (D18)',
                  E4: 'Hoãn sang Real Pilot',
                  E5: 'Chưa đo lường',
                };
                return (
                  <tr key={code}>
                    <td className="py-2 pr-3 font-mono font-bold text-[#D89C42]">{code}</td>
                    <td className="py-2 px-3 text-[#F5ECE0] font-medium">
                      {row.vietnameseTitle ?? row.labelVi ?? row.label}
                    </td>
                    <td className="py-2 px-3">
                      <span className="px-2 py-0.5 rounded bg-[#0D0B09] border border-[#F5ECE0]/15 text-[11px] text-[#E6DDD0] whitespace-nowrap">
                        {row.mvpDemoStatus ?? statusMap[code] ?? 'Theo phạm vi MVP'}
                      </span>
                    </td>
                    <td className="py-2 pl-3 text-[#9E9180]">{row.description ?? row.claimBoundary}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* 2. Product KPI Target vs Actual Reconciliation Table */}
      <section className="bg-[#161310] border border-[#F5ECE0]/12 rounded-xl p-5 space-y-3 overflow-x-auto">
        <div>
          <h3 className="text-[15px] font-bold text-[#F5ECE0]">
            2. Đối chiếu Mục tiêu KPI Sản phẩm (Target vs Actual · Không làm đẹp số liệu)
          </h3>
          <p className="text-[12px] text-[#9E9180] mt-0.5">
            Phân tách rõ các chỉ tiêu đã đo ở bản Demo, chỉ tiêu chờ Phase 7 UX Testing và chỉ tiêu hoãn sang Real Pilot.
          </p>
        </div>

        <table className="w-full text-left text-[12px] border-collapse min-w-[760px]">
          <thead>
            <tr className="border-b border-[#F5ECE0]/12 text-[#9E9180]">
              <th className="py-2.5 pr-3">Mã &amp; Chỉ số</th>
              <th className="py-2.5 px-3">Mục tiêu ban đầu / Phạm vi hiện tại</th>
              <th className="py-2.5 px-3">Thực đo hiện tại</th>
              <th className="py-2.5 px-3">Cỡ mẫu / Cấp</th>
              <th className="py-2.5 pl-3">Trạng thái</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F5ECE0]/8">
            {kpis.map((row: any) => {
              const badge = STATUS_BADGE[row.measurementStatus] ?? STATUS_BADGE.NOT_MEASURED;
              return (
                <tr key={row.kpiId} className="align-top">
                  <td className="py-2.5 pr-3">
                    <p className="font-semibold text-[#F5ECE0]">
                      <span className="font-mono text-[#D89C42] mr-1.5">{row.kpiId}</span>
                      {row.metricName}
                    </p>
                    <p className="text-[11px] text-[#8E8272] mt-0.5">{row.limitation}</p>
                  </td>
                  <td className="py-2.5 px-3 text-[#C8BBA8]">
                    <p>{row.originalTarget}</p>
                    <p className="text-[11px] text-[#9E9180] mt-0.5">
                      Phạm vi hiện tại: {row.latestApprovedScopeTarget}
                    </p>
                  </td>
                  <td className="py-2.5 px-3 font-medium text-[#F5ECE0] tabular-nums">
                    {row.actualValueDisplay}
                  </td>
                  <td className="py-2.5 px-3 font-mono text-[#C8BBA8] whitespace-nowrap">
                    n={row.sampleSize ?? 'N/A'} · {row.evidenceLevel}
                  </td>
                  <td className="py-2.5 pl-3 whitespace-nowrap">
                    <span className={`px-2 py-0.5 rounded border text-[11px] font-semibold ${badge.cls}`}>
                      {badge.label}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>

      {/* 3. Voluntary Feedback (D18 Private) & Vendor Digital Presence */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-[#161310] border border-[#F5ECE0]/12 rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-[14px] font-bold text-[#F5ECE0]">
              3. Phản hồi tự nguyện (Riêng tư theo D18 · E3)
            </h3>
            <span className="px-2 py-0.5 rounded bg-[#0D0B09] border border-[#F5ECE0]/15 text-[11px] font-mono text-[#D89C42]">
              n = {fb.totalResponses ?? 0}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <KpiStatCard
              label="Khám phá quán lần đầu"
              value={formatNullableMetric(fb.firstDiscoveryRatePct, '%')}
              sublabel={`${fb.firstDiscoveryYes ?? 0} / ${fb.firstDiscoveryKnownDenominator ?? 0} câu trả lời`}
            />
            <KpiStatCard
              label="Thông tin đúng thực tế"
              value={formatNullableMetric(fb.infoAccuracyRatePct, '%')}
              sublabel={`${fb.infoAccurateCount ?? 0} / ${fb.infoAccuracyDenominator ?? 0} câu trả lời`}
            />
            <KpiStatCard
              label="Tự báo cáo ghé / mua (E3)"
              value={`${fb.selfReportedVisits ?? 0} / ${fb.selfReportedPurchases ?? 0}`}
              sublabel="Không suy luận từ bấm Maps"
            />
            <KpiStatCard
              label="Hài lòng trung bình"
              value={formatNullableMetric(fb.meanSatisfactionScore, ' / 5')}
              sublabel="Chỉ hiển thị nội bộ (D18)"
            />
          </div>
          <p className="text-[11.5px] text-[#9E9180]">{fb.privacyNotice}</p>
        </div>

        <div className="bg-[#161310] border border-[#F5ECE0]/12 rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-[14px] font-bold text-[#F5ECE0]">
              4. Hiện diện số của điểm bán (Live SQLite)
            </h3>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#2A1D12] border border-[#C8663E]/50 text-[11px] text-[#F6AD55]">
              <Lock className="w-3 h-3" aria-hidden="true" /> Real Pilot Locked
            </span>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <KpiStatCard
              label="Hồ sơ Candidate DB nội bộ"
              value={String(presence.candidateRecordsTotal ?? 0)}
              sublabel={`${presence.candidateWithOsmCoordinates ?? 0} có pin OSM`}
            />
            <KpiStatCard
              label="Hồ sơ có chỉ đường Maps"
              value={String(presence.candidateWithDirections ?? 0)}
              sublabel="Nguồn địa chỉ chuẩn hóa / OSM"
            />
            <KpiStatCard
              label="Đồng thuận Real Pilot"
              value={String(presence.consentedVendorsRealPilot ?? 0)}
              sublabel="DEFERRED — chưa khảo sát thực địa"
              tone="muted"
            />
            <KpiStatCard
              label="Quán công bố Real Pilot"
              value={String(presence.publishedVendorsRealPilot ?? 0)}
              sublabel="Tuyệt đối không công bố 127 ứng viên"
              tone="muted"
            />
          </div>
        </div>
      </section>

      {/* 4. Controlled Comparative UX Research Workspace (AB/BA) */}
      <section className="bg-[#161310] border border-[#F5ECE0]/12 rounded-xl p-5 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <ClipboardList className="w-4 h-4 text-[#D89C42]" aria-hidden="true" />
              <h3 className="text-[15px] font-bold text-[#F5ECE0]">
                5. Không gian Nghiên cứu UX Đối chứng AB/BA (Ẩn danh · Không PII)
              </h3>
            </div>
            <p className="text-[12px] text-[#9E9180] mt-0.5">
              So sánh Cách tìm thông thường (Current Behavior) vs GÓC ĂN NGON. Tách biệt số tác vụ hoàn thành, thất bại (failed) và quá giờ (timeout).
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#0D0B09] border border-[#F5ECE0]/15 text-[12px] font-mono text-[#D89C42]">
            <Users className="w-3.5 h-3.5" aria-hidden="true" />
            {ux.uniqueParticipants ?? 0} người tham gia · {ux.totalRecords ?? 0} bản ghi · AB={ux.orderSplit?.AB ?? 0} / BA={ux.orderSplit?.BA ?? 0}
          </span>
        </div>

        {/* Comparative Summary Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-[12.5px] border-collapse min-w-[640px]">
            <thead>
              <tr className="border-b border-[#F5ECE0]/12 text-[#9E9180]">
                <th className="py-2 pr-3">Chỉ số đối chứng UX</th>
                <th className="py-2 px-3">Cách thông thường (Baseline)</th>
                <th className="py-2 px-3 text-[#D89C42]">GÓC ĂN NGON</th>
                <th className="py-2 pl-3">Chênh lệch / Đối cặp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F5ECE0]/8 tabular-nums">
              <tr>
                <td className="py-2 pr-3 text-[#E6DDD0]">Số tác vụ (Hoàn thành / Thất bại / Timeout)</td>
                <td className="py-2 px-3">
                  {ux.currentBehavior?.totalTasks ?? 0} ({ux.currentBehavior?.completedTasks ?? 0} /{' '}
                  {ux.currentBehavior?.failedTasks ?? 0} / {ux.currentBehavior?.timeoutTasks ?? 0})
                </td>
                <td className="py-2 px-3 font-semibold text-[#F5ECE0]">
                  {ux.gocAnNgon?.totalTasks ?? 0} ({ux.gocAnNgon?.completedTasks ?? 0} /{' '}
                  {ux.gocAnNgon?.failedTasks ?? 0} / {ux.gocAnNgon?.timeoutTasks ?? 0})
                </td>
                <td className="py-2 pl-3 text-[#9E9180]">Báo cáo tách biệt Failed &amp; Timeout</td>
              </tr>
              <tr>
                <td className="py-2 pr-3 text-[#E6DDD0]">Tỷ lệ hoàn thành đúng ràng buộc (%)</td>
                <td className="py-2 px-3">
                  {formatNullableMetric(ux.currentBehavior?.completionRatePct, '%')}
                </td>
                <td className="py-2 px-3 font-semibold text-[#D89C42]">
                  {formatNullableMetric(ux.gocAnNgon?.completionRatePct, '%')}
                </td>
                <td className="py-2 pl-3 text-[#9E9180]">Mục tiêu KPI: ≥ 80%</td>
              </tr>
              <tr>
                <td className="py-2 pr-3 text-[#E6DDD0]">Thời gian ra quyết định trung vị (giây)</td>
                <td className="py-2 px-3">
                  {formatNullableMetric(ux.currentBehavior?.medianDurationSeconds, 's')}
                </td>
                <td className="py-2 px-3 font-semibold text-[#D89C42]">
                  {formatNullableMetric(ux.gocAnNgon?.medianDurationSeconds, 's')}
                </td>
                <td className="py-2 pl-3 font-semibold text-[#6EE7B7]">
                  Giảm: {formatNullableMetric(ux.comparison?.timeReductionPct, '%')} (Cặp: n={ux.comparison?.pairedParticipantCount ?? 0}, tiết kiệm {formatNullableMetric(ux.comparison?.medianWithinParticipantSecondsSaved, 's')})
                </td>
              </tr>
              <tr>
                <td className="py-2 pr-3 text-[#E6DDD0]">Dễ dùng / Tự tin / Hài lòng (thang 1–5)</td>
                <td className="py-2 px-3">
                  {formatNullableMetric(ux.currentBehavior?.meanEaseOfUse)} /{' '}
                  {formatNullableMetric(ux.currentBehavior?.meanConfidence)} /{' '}
                  {formatNullableMetric(ux.currentBehavior?.meanSatisfaction)}
                </td>
                <td className="py-2 px-3 font-semibold text-[#F5ECE0]">
                  {formatNullableMetric(ux.gocAnNgon?.meanEaseOfUse)} /{' '}
                  {formatNullableMetric(ux.gocAnNgon?.meanConfidence)} /{' '}
                  {formatNullableMetric(ux.gocAnNgon?.meanSatisfaction)}
                </td>
                <td className="py-2 pl-3 text-[#9E9180]">Mục tiêu Hài lòng: ≥ 4.0/5</td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* Owner / Admin Research Data Entry + CSV Import + Withdrawal */}
        {canManageResearch ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 pt-4 border-t border-[#F5ECE0]/10">
            <form onSubmit={handleSubmitRecord} className="lg:col-span-7 space-y-3">
              <h4 className="text-[13px] font-bold text-[#D89C42]">
                Nhập 1 bản ghi kiểm thử UX (Chỉ dùng mã ẩn danh như SV-001, tuyệt đối không nhập tên/email/SĐT)
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <input
                  required
                  value={participantCode}
                  onChange={(e) => setParticipantCode(e.target.value)}
                  placeholder="Mã ẩn danh (VD: SV-001)"
                  className="min-h-[38px] px-3 rounded-lg bg-[#0D0B09] border border-[#F5ECE0]/15 text-[12.5px] text-[#F5ECE0]"
                />
                <input
                  value={cohort}
                  onChange={(e) => setCohort(e.target.value)}
                  placeholder="Cohort (VD: phase7_demo)"
                  className="min-h-[38px] px-3 rounded-lg bg-[#0D0B09] border border-[#F5ECE0]/15 text-[12.5px] text-[#F5ECE0]"
                />
                <input
                  required
                  value={taskId}
                  onChange={(e) => setTaskId(e.target.value)}
                  placeholder="Mã tác vụ (VD: T1_lunch)"
                  className="min-h-[38px] px-3 rounded-lg bg-[#0D0B09] border border-[#F5ECE0]/15 text-[12.5px] text-[#F5ECE0]"
                />
                <select
                  value={method}
                  onChange={(e) => setMethod(e.target.value as any)}
                  className="min-h-[38px] px-3 rounded-lg bg-[#0D0B09] border border-[#F5ECE0]/15 text-[12.5px] text-[#F5ECE0]"
                >
                  <option value="goc_an_ngon">GÓC ĂN NGON</option>
                  <option value="current_behavior">Cách thông thường (Baseline)</option>
                </select>
                <select
                  value={taskOrder}
                  onChange={(e) => setTaskOrder(e.target.value as any)}
                  className="min-h-[38px] px-3 rounded-lg bg-[#0D0B09] border border-[#F5ECE0]/15 text-[12.5px] text-[#F5ECE0]"
                >
                  <option value="AB">Thứ tự AB (Thường → GAN)</option>
                  <option value="BA">Thứ tự BA (GAN → Thường)</option>
                </select>
                <select
                  value={completionStatus}
                  onChange={(e) => setCompletionStatus(e.target.value as any)}
                  className="min-h-[38px] px-3 rounded-lg bg-[#0D0B09] border border-[#F5ECE0]/15 text-[12.5px] text-[#F5ECE0]"
                >
                  <option value="completed">Hoàn thành (completed)</option>
                  <option value="failed">Thất bại (failed)</option>
                  <option value="timeout">Quá giờ (timeout)</option>
                </select>
                <input
                  type="number"
                  min={1}
                  max={3600}
                  value={durationSeconds}
                  onChange={(e) => setDurationSeconds(e.target.value)}
                  placeholder="Thời gian (giây)"
                  className="min-h-[38px] px-3 rounded-lg bg-[#0D0B09] border border-[#F5ECE0]/15 text-[12.5px] text-[#F5ECE0]"
                />
                <select
                  value={firstDiscovery}
                  onChange={(e) => setFirstDiscovery(e.target.value as any)}
                  className="min-h-[38px] px-3 rounded-lg bg-[#0D0B09] border border-[#F5ECE0]/15 text-[12.5px] text-[#F5ECE0]"
                >
                  <option value="yes">Lần đầu biết quán: Có</option>
                  <option value="no">Lần đầu biết quán: Không</option>
                  <option value="unknown">Lần đầu biết quán: Không rõ</option>
                </select>
                <label className="flex items-center gap-2 px-3 min-h-[38px] rounded-lg bg-[#0D0B09] border border-[#F5ECE0]/15 text-[12px] text-[#E6DDD0]">
                  <input
                    type="checkbox"
                    checked={constraintSatisfied}
                    onChange={(e) => setConstraintSatisfied(e.target.checked)}
                    className="accent-[#D89C42]"
                  />
                  <span>Đúng ràng buộc cứng</span>
                </label>
              </div>
              <div className="grid grid-cols-3 gap-2.5">
                <input
                  type="number"
                  min={1}
                  max={5}
                  value={easeOfUse}
                  onChange={(e) => setEaseOfUse(e.target.value)}
                  placeholder="Dễ dùng (1-5)"
                  className="min-h-[38px] px-3 rounded-lg bg-[#0D0B09] border border-[#F5ECE0]/15 text-[12.5px] text-[#F5ECE0]"
                />
                <input
                  type="number"
                  min={1}
                  max={5}
                  value={confidenceScore}
                  onChange={(e) => setConfidenceScore(e.target.value)}
                  placeholder="Tự tin (1-5)"
                  className="min-h-[38px] px-3 rounded-lg bg-[#0D0B09] border border-[#F5ECE0]/15 text-[12.5px] text-[#F5ECE0]"
                />
                <input
                  type="number"
                  min={1}
                  max={5}
                  value={satisfactionScore}
                  onChange={(e) => setSatisfactionScore(e.target.value)}
                  placeholder="Hài lòng (1-5)"
                  className="min-h-[38px] px-3 rounded-lg bg-[#0D0B09] border border-[#F5ECE0]/15 text-[12.5px] text-[#F5ECE0]"
                />
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                <input
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Ghi chú ngắn (không chứa PII)"
                  className="flex-1 min-w-[200px] min-h-[38px] px-3 rounded-lg bg-[#0D0B09] border border-[#F5ECE0]/15 text-[12.5px] text-[#F5ECE0]"
                />
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 min-h-[38px] rounded-full bg-[#F5ECE0] text-[#0D0B09] text-[12.5px] font-semibold hover:bg-[#D89C42] transition-colors cursor-pointer"
                >
                  Lưu bản ghi UX
                </button>
              </div>
            </form>

            <div className="lg:col-span-5 space-y-4">
              <div className="space-y-2">
                <h4 className="text-[13px] font-bold text-[#E6DDD0] flex items-center gap-1.5">
                  <Upload className="w-3.5 h-3.5 text-[#D89C42]" aria-hidden="true" />
                  <span>Nhập hàng loạt bằng CSV</span>
                </h4>
                <textarea
                  rows={3}
                  value={csvText}
                  onChange={(e) => setCsvText(e.target.value)}
                  placeholder="participant_code,cohort,task_id,method,task_order,duration_seconds,completion_status,constraint_satisfied,ease_of_use,confidence_score,satisfaction_score,first_discovery"
                  className="w-full p-2.5 rounded-lg bg-[#0D0B09] border border-[#F5ECE0]/15 text-[11.5px] font-mono text-[#F5ECE0]"
                />
                <button
                  type="button"
                  disabled={submitting || !csvText.trim()}
                  onClick={() => void handleImportCsv()}
                  className="px-4 py-1.5 rounded-full border border-[#D89C42]/50 text-[#D89C42] text-[12px] font-semibold hover:bg-[#D89C42] hover:text-[#0D0B09] transition-colors disabled:opacity-40 cursor-pointer"
                >
                  Import CSV Research
                </button>
              </div>

              <div className="pt-3 border-t border-[#F5ECE0]/10 space-y-2">
                <h4 className="text-[12.5px] font-bold text-[#FFB4B4] flex items-center gap-1.5">
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Quyền rút dữ liệu nghiên cứu (Withdrawal)</span>
                </h4>
                <div className="flex items-center gap-2">
                  <input
                    value={withdrawCode}
                    onChange={(e) => setWithdrawCode(e.target.value)}
                    placeholder="Nhập mã ẩn danh cần xóa (VD: SV-001)"
                    className="flex-1 min-h-[36px] px-3 rounded-lg bg-[#0D0B09] border border-[#E06B6B]/40 text-[12px] text-[#F5ECE0]"
                  />
                  <button
                    type="button"
                    disabled={submitting || !withdrawCode.trim()}
                    onClick={() => void handleWithdraw()}
                    className="px-3.5 py-1.5 min-h-[36px] rounded-full border border-[#E06B6B]/60 text-[#FFB4B4] text-[12px] font-semibold hover:bg-[#9B2929]/30 transition-colors disabled:opacity-40 cursor-pointer"
                  >
                    Xóa mã này
                  </button>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <p className="text-[12px] text-[#F6AD55] pt-3 border-t border-[#F5ECE0]/10">
            Vai trò hiện tại chỉ được xem bảng tổng hợp UX Research; nhập/xóa bản ghi yêu cầu quyền Owner hoặc Admin.
          </p>
        )}
      </section>
    </div>
  );
}
