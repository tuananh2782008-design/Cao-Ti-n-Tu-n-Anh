import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Download,
  FileWarning,
  Search,
  ShieldCheck,
} from 'lucide-react';
import { adminApi } from '../../lib/admin-api-client';
import { KpiStatCard, formatNullableMetric } from './AnalyticsCharts';

interface DataQualityExportPanelProps {
  token: string;
  canExport: boolean;
  dataQualityAndReports: Record<string, any>;
  activeFilters: {
    from?: string;
    to?: string;
    catalogMode: string;
    originScope: string;
    discoveryMethod: string;
    categoryId: string;
    zoneCode: string;
  };
  onNotify: (kind: 'success' | 'error', text: string) => void;
}

const CSV_REPORTS = [
  { id: 'executive_summary', label: '1. Tổng quan điều hành (Executive Summary)' },
  { id: 'funnel_summary', label: '2. Phễu hành trình người dùng (3 Funnels)' },
  { id: 'food_session_summary', label: '3. Hiệu năng Food Session & Bộ lọc' },
  { id: 'surprise_me_summary', label: '4. Hiệu năng Surprise Me & Reroll' },
  { id: 'explore_map_summary', label: '5. Explore Map & Điều hướng Google Maps' },
  { id: 'fair_discovery_experiments', label: '6. Thí nghiệm Counterfactual Fair Discovery (E1)' },
  { id: 'vendor_exposure_summary', label: '7. Bảng phân bổ Exposure từng điểm bán (N/G/I/E)' },
  { id: 'ux_research_summary', label: '8. Tổng hợp Nghiên cứu UX đối chứng AB/BA' },
] as const;

export function DataQualityExportPanel({
  token,
  canExport,
  dataQualityAndReports,
  activeFilters,
  onNotify,
}: DataQualityExportPanelProps) {
  const [exportingId, setExportingId] = useState<string | null>(null);
  const [dictSearch, setDictSearch] = useState('');

  const rep = dataQualityAndReports?.reportAnalytics ?? {};
  const integrity = dataQualityAndReports?.integrityChecks ?? {};
  const dict: Array<Record<string, any>> = dataQualityAndReports?.metricDictionary ?? [];

  const filteredDict = useMemo(() => {
    const q = dictSearch.trim().toLowerCase();
    if (!q) return dict;
    return dict.filter(
      (m) =>
        String(m.id ?? '').toLowerCase().includes(q) ||
        String(m.nameVi ?? '').toLowerCase().includes(q) ||
        String(m.nameEn ?? '').toLowerCase().includes(q) ||
        String(m.formula ?? '').toLowerCase().includes(q)
    );
  }, [dict, dictSearch]);

  const handleDownloadCsv = async (reportType: string) => {
    if (!canExport || exportingId) return;
    setExportingId(reportType);
    try {
      const { filename, content } = await adminApi.downloadAnalyticsCsv(
        token,
        reportType,
        activeFilters
      );
      const blob = new Blob([content], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.click();
      URL.revokeObjectURL(url);
      onNotify('success', `Đã xuất tệp CSV an toàn (UTF-8 BOM, chống Formula Injection): ${filename}`);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Lỗi xuất báo cáo CSV.');
    } finally {
      setExportingId(null);
    }
  };

  return (
    <div className="space-y-6" data-testid="analytics-data-quality-panel">
      {/* 1. Data Integrity Checks */}
      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-[#D89C42]" aria-hidden="true" />
          <h2 className="text-[16px] font-bold text-[#F5ECE0]">
            1. Kiểm định Toàn vẹn Dữ liệu Analytics &amp; Cô lập Chế độ
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          <KpiStatCard
            label="Lỗi toàn vẹn I > N (Exposure)"
            value={String(integrity.exposureViolationsIN ?? 0)}
            sublabel={
              (integrity.exposureViolationsIN ?? 0) === 0
                ? 'Hợp lệ tuyệt đối (0 <= I <= N)'
                : 'DATA_INTEGRITY_ERROR — không tự làm tròn!'
            }
            tone={(integrity.exposureViolationsIN ?? 0) === 0 ? 'emerald' : 'warn'}
          />
          <KpiStatCard
            label="SQLite Integrity Check"
            value={integrity.sqliteIntegrityOk ? 'OK' : 'ERROR'}
            sublabel="PRAGMA integrity_check live"
            tone={integrity.sqliteIntegrityOk ? 'emerald' : 'warn'}
          />
          <KpiStatCard
            label="Trạng thái Real Pilot"
            value={integrity.realPilotLocked ? 'LOCKED' : 'ACTIVE'}
            sublabel="ENABLE_REAL_PILOT=false"
            tone="gold"
          />
          <KpiStatCard
            label="Cô lập 127 Candidate DB"
            value={integrity.candidateDbIsolated ? 'ISOLATED' : 'CHECK'}
            sublabel="0 quán ứng viên công bố công khai"
            tone={integrity.candidateDbIsolated ? 'emerald' : 'warn'}
          />
        </div>

        {Array.isArray(integrity.exposureViolationsDetail) &&
          integrity.exposureViolationsDetail.length > 0 && (
            <div className="p-4 rounded-xl bg-[#2C1515] border border-[#E06B6B]/50 space-y-2 text-[12.5px] text-[#FFB4B4]">
              <p className="font-bold flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4" aria-hidden="true" />
                Phát hiện DATA_INTEGRITY_ERROR (không kẹp/clamping âm thầm):
              </p>
              <ul className="list-disc pl-5 font-mono text-[11.5px]">
                {integrity.exposureViolationsDetail.map((err: any) => (
                  <li key={err.vendorId}>
                    {err.vendorId}: N={err.N}, G={err.G}, I={err.I} — {err.reason}
                  </li>
                ))}
              </ul>
            </div>
          )}
      </section>

      {/* 2. Live Community Reports Analytics */}
      <section className="bg-[#161310] border border-[#F5ECE0]/12 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <FileWarning className="w-4 h-4 text-[#D89C42]" aria-hidden="true" />
            <h3 className="text-[15px] font-bold text-[#F5ECE0]">
              2. Thống kê Phản ánh Cộng đồng (Live từ bảng community_reports)
            </h3>
          </div>
          <span className="text-[11.5px] font-mono text-[#9E9180]">
            Hồ sơ thiếu dữ liệu vị trí (Mức D / cần rà soát): {rep.recordsNeedingDataCount ?? 0}
          </span>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
          <KpiStatCard label="Tổng phản ánh gửi lên" value={String(rep.totalSubmitted ?? 0)} />
          <KpiStatCard label="Đang chờ / xử lý" value={String(rep.inProgressCount ?? 0)} />
          <KpiStatCard label="Đã xác minh / đóng" value={`${rep.verifiedCount ?? 0} / ${rep.resolvedCount ?? 0}`} />
          <KpiStatCard
            label="Trung vị duyệt lần đầu"
            value={formatNullableMetric(rep.medianTimeToFirstReviewHours, ' giờ')}
          />
          <KpiStatCard
            label="Cảnh báo khẩn (P0)"
            value={String(rep.criticalCount ?? 0)}
            tone={(rep.criticalCount ?? 0) > 0 ? 'warn' : 'emerald'}
          />
        </div>

        <p className="text-[12px] text-[#9E9180]">{rep.disclaimer}</p>
      </section>

      {/* 3. Safe UTF-8 Anti-CSV-Injection Export Center (8 Reports) */}
      <section className="bg-[#161310] border border-[#F5ECE0]/12 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h3 className="text-[15px] font-bold text-[#F5ECE0] flex items-center gap-2">
              <Download className="w-4 h-4 text-[#D89C42]" aria-hidden="true" />
              <span>3. Xuất Báo cáo CSV An toàn (8 mẫu báo cáo · UTF-8 BOM · Anti-Formula Injection)</span>
            </h3>
            <p className="text-[12px] text-[#9E9180] mt-0.5">
              Đính kèm đầy đủ metadata (schema_version, bộ lọc, origin, thời gian), vô hiệu hóa công thức độc hại (=, +, @, -) nhưng bảo toàn số âm hợp lệ như -12.5.
            </p>
          </div>
          {!canExport && (
            <span className="px-2.5 py-1 rounded bg-[#2B2110] border border-[#D89C42]/45 text-[11px] font-semibold text-[#F6D38E]">
              RBAC: Chỉ Owner / Admin được xuất CSV
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {CSV_REPORTS.map((r) => (
            <button
              key={r.id}
              type="button"
              disabled={!canExport || exportingId !== null}
              data-testid={`export-csv-${r.id}`}
              onClick={() => void handleDownloadCsv(r.id)}
              className="flex items-center justify-between gap-2 px-3.5 py-3 rounded-xl bg-[#0D0B09] border border-[#F5ECE0]/15 text-left text-[12px] font-medium text-[#E6DDD0] hover:border-[#D89C42] hover:text-[#D89C42] transition-colors disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
            >
              <span className="leading-snug">{r.label}</span>
              <Download className="w-3.5 h-3.5 shrink-0 text-[#D89C42]" aria-hidden="true" />
            </button>
          ))}
        </div>
      </section>

      {/* 4. Searchable Canonical Metric Dictionary (M01-M24) */}
      <section className="bg-[#161310] border border-[#F5ECE0]/12 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-[#D89C42]" aria-hidden="true" />
            <h3 className="text-[15px] font-bold text-[#F5ECE0]">
              4. Từ điển Chỉ số Chuẩn (Metric Dictionary · {dict.length} chỉ số M01–M24)
            </h3>
          </div>
          <label className="relative flex items-center w-full sm:w-72">
            <Search className="w-3.5 h-3.5 text-[#9E9180] absolute left-3" aria-hidden="true" />
            <input
              type="search"
              value={dictSearch}
              onChange={(e) => setDictSearch(e.target.value)}
              placeholder="Tìm mã M01..M24 hoặc công thức..."
              className="w-full min-h-[36px] pl-9 pr-3 rounded-lg bg-[#0D0B09] border border-[#F5ECE0]/15 text-[12px] text-[#F5ECE0]"
            />
          </label>
        </div>

        <div className="overflow-x-auto max-h-[420px] overflow-y-auto">
          <table className="w-full text-left text-[12px] border-collapse min-w-[780px]">
            <thead className="sticky top-0 bg-[#1B1713] z-10">
              <tr className="border-b border-[#F5ECE0]/12 text-[#D89C42]">
                <th className="py-2.5 px-3">Mã &amp; Tên chỉ số</th>
                <th className="py-2.5 px-3">Công thức chuẩn</th>
                <th className="py-2.5 px-3">Mẫu số = 0</th>
                <th className="py-2.5 px-3">Giới hạn &amp; Cấp bằng chứng</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F5ECE0]/8">
              {filteredDict.map((m: any) => (
                <tr key={m.id} className="align-top">
                  <td className="py-2.5 px-3">
                    <p className="font-semibold text-[#F5ECE0]">
                      <span className="font-mono text-[#D89C42] mr-1.5">{m.id}</span>
                      {m.nameVi}
                    </p>
                    <p className="text-[11px] text-[#8E8272]">{m.nameEn} · {m.unit}</p>
                  </td>
                  <td className="py-2.5 px-3 font-mono text-[11px] text-[#E6DDD0]">
                    {m.formula}
                  </td>
                  <td className="py-2.5 px-3 text-[#B4A796]">{m.zeroDenominatorRule}</td>
                  <td className="py-2.5 px-3 text-[#9E9180]">
                    <span className="inline-flex items-center gap-1 text-[#A7F3C8] font-mono text-[11px] mr-1.5">
                      <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                      {m.evidenceLevel}
                    </span>
                    {m.limitation}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
