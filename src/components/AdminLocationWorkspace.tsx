import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  MapPin,
  RefreshCw,
  Search,
  ShieldAlert,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { adminApi, type AdminRole } from '../lib/admin-api-client';
import {
  canNavigateInInternalDemo,
  isSafeGoogleMapsUrl,
} from '../lib/google-maps-url-builder';
import { useInternalPreview } from '../lib/internal-preview-context';
import {
  getLocationMatchLevelMeta,
  type AdminLocationEnrichmentRow,
  type LocationCoverageSummary,
  type LocationMatchLevel,
  type LocationReviewStatus,
} from '../lib/location-enrichment-types';
import { LocationConfidenceBadge } from './VendorNavigationAction';

interface AdminLocationWorkspaceProps {
  token: string;
  userRole: AdminRole;
  onNotify: (kind: 'success' | 'error', text: string) => void;
}

const CAN_EDIT_LOCATION_ROLES: ReadonlySet<AdminRole> = new Set([
  'owner',
  'admin',
  'editor',
  'verifier',
]);

const CAN_RUN_BATCH_ROLES: ReadonlySet<AdminRole> = new Set([
  'owner',
  'admin',
  'editor',
]);

const REVIEW_STATUS_LABELS: Record<LocationReviewStatus, string> = {
  auto_matched: 'Tự động đối chiếu',
  confirmed: 'Đã xác nhận tham khảo',
  needs_review: 'Cần rà soát',
  revoked: 'Đã thu hồi tọa độ',
  unresolved: 'Chưa xác định',
};

export function AdminLocationWorkspace({
  token,
  userRole,
  onNotify,
}: AdminLocationWorkspaceProps) {
  const { refreshPreviewCandidates } = useInternalPreview();

  const [rows, setRows] = useState<AdminLocationEnrichmentRow[]>([]);
  const [summary, setSummary] = useState<LocationCoverageSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [runningBatch, setRunningBatch] = useState(false);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [levelFilter, setLevelFilter] = useState<'all' | LocationMatchLevel>('all');
  const [reviewFilter, setReviewFilter] = useState<'all' | LocationReviewStatus>('all');
  const [pinFilter, setPinFilter] = useState<'all' | 'yes' | 'no'>('all');
  const [duplicateOnly, setDuplicateOnly] = useState(false);

  // Edit / Review modal state
  const [editingRow, setEditingRow] = useState<AdminLocationEnrichmentRow | null>(null);
  const [formNormalizedAddress, setFormNormalizedAddress] = useState('');
  const [formLevel, setFormLevel] = useState<LocationMatchLevel>('level_b_address_matched');
  const [formReviewStatus, setFormReviewStatus] = useState<LocationReviewStatus>('confirmed');
  const [formLat, setFormLat] = useState('');
  const [formLng, setFormLng] = useState('');
  const [formLandmarkLabel, setFormLandmarkLabel] = useState('');
  const [formSourceUrl, setFormSourceUrl] = useState('');
  const [formSourceLicense, setFormSourceLicense] = useState('ODbL-1.0');
  const [formNotes, setFormNotes] = useState('');
  const [formMapDisplayAllowed, setFormMapDisplayAllowed] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);

  const canEdit = CAN_EDIT_LOCATION_ROLES.has(userRole);
  const canRunBatch = CAN_RUN_BATCH_ROLES.has(userRole);

  const loadLocations = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminApi.getLocationEnrichments(token, {
        q: searchQuery || undefined,
        level: levelFilter !== 'all' ? levelFilter : undefined,
        reviewStatus: reviewFilter !== 'all' ? reviewFilter : undefined,
        hasCoords: pinFilter !== 'all' ? pinFilter : undefined,
        duplicateOnly: duplicateOnly || undefined,
      });
      setRows(res.items);
      setSummary(res.summary);
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error ? err.message : 'Không tải được dữ liệu đối chiếu vị trí.'
      );
    } finally {
      setLoading(false);
    }
  }, [token, searchQuery, levelFilter, reviewFilter, pinFilter, duplicateOnly, onNotify]);

  useEffect(() => {
    void loadLocations();
  }, [loadLocations]);

  const visibleRows = useMemo(() => {
    if (!duplicateOnly) return rows;
    return rows.filter(
      (r) => r.candidateStatus === 'duplicate_review' || Boolean(r.possibleDuplicateOf)
    );
  }, [rows, duplicateOnly]);

  const openEditor = (row: AdminLocationEnrichmentRow) => {
    setEditingRow(row);
    setFormNormalizedAddress(row.normalizedAddress);
    setFormLevel(row.locationMatchLevel);
    setFormReviewStatus(row.reviewStatus);
    setFormLat(row.latitude !== null ? String(row.latitude) : '');
    setFormLng(row.longitude !== null ? String(row.longitude) : '');
    setFormLandmarkLabel(row.landmarkLabel ?? '');
    setFormSourceUrl(row.locationSourceUrl ?? '');
    setFormSourceLicense(row.sourceLicense || 'ODbL-1.0');
    setFormNotes(row.reviewNotes ?? '');
    setFormMapDisplayAllowed(row.mapDisplayAllowed);
  };

  const handleSaveEdit = async (e: FormEvent, overrideAction?: 'confirm' | 'revoke') => {
    e.preventDefault();
    if (!editingRow || !canEdit) return;
    setSavingEdit(true);
    try {
      const isRevoke = overrideAction === 'revoke';
      const parsedLat = !isRevoke && formLat.trim() !== '' ? Number(formLat.trim()) : null;
      const parsedLng = !isRevoke && formLng.trim() !== '' ? Number(formLng.trim()) : null;

      if (!isRevoke && ((parsedLat !== null && !Number.isFinite(parsedLat)) || (parsedLng !== null && !Number.isFinite(parsedLng)))) {
        throw new Error('Vĩ độ / kinh độ phải là số hợp lệ hoặc để trống.');
      }

      const nextLevel: LocationMatchLevel = isRevoke
        ? 'level_d_unresolved_or_review_required'
        : formLevel;
      const nextReviewStatus: LocationReviewStatus = isRevoke
        ? 'revoked'
        : overrideAction === 'confirm'
        ? 'confirmed'
        : formReviewStatus;

      await adminApi.updateLocationEnrichment(token, editingRow.vendorId, {
        normalizedAddress: formNormalizedAddress.trim() || editingRow.originalAddress,
        latitude: parsedLat,
        longitude: parsedLng,
        locationMatchLevel: nextLevel,
        reviewStatus: nextReviewStatus,
        landmarkLabel: formLandmarkLabel.trim() || null,
        locationSourceUrl: formSourceUrl.trim() || null,
        sourceLicense: isRevoke ? 'none' : formSourceLicense.trim() || 'internal_owner_verified_reference',
        reviewNotes: isRevoke
          ? formNotes.trim() || 'Thu hồi tọa độ tham khảo để rà soát lại (chưa khảo sát thực địa).'
          : formNotes.trim(),
        revokeCoordinates: isRevoke || (!formMapDisplayAllowed && parsedLat !== null && parsedLng !== null),
      });

      onNotify(
        'success',
        isRevoke
          ? `Đã thu hồi tọa độ tham khảo cho ${editingRow.vendorId} (${editingRow.vendorName}) và ghi Audit Log.`
          : `Đã cập nhật vị trí tham khảo cho ${editingRow.vendorId} (${editingRow.vendorName}) — field_verified luôn giữ = false.`
      );
      setEditingRow(null);
      await loadLocations();
      await refreshPreviewCandidates();
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error ? err.message : 'Không thể lưu cập nhật vị trí tham khảo.'
      );
    } finally {
      setSavingEdit(false);
    }
  };

  const handleRunEnrichmentBatch = async () => {
    if (!canRunBatch) return;
    setRunningBatch(true);
    try {
      const res = await adminApi.runLocationEnrichment(token, {
        dryRun: false,
        preserveManualEdits: true,
      });
      onNotify(
        'success',
        `Đã đối chiếu lại vị trí (${res.summary.lookedUpCount}/${res.summary.totalCandidates} hồ sơ, ${res.summary.mapReferenceMarkerCount} marker OSM ODbL, giữ nguyên các hồ sơ đã xác nhận/thu hồi thủ công).`
      );
      await loadLocations();
      await refreshPreviewCandidates();
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error ? err.message : 'Không chạy lại được pipeline đối chiếu vị trí.'
      );
    } finally {
      setRunningBatch(false);
    }
  };

  return (
    <div className="space-y-6" data-testid="admin-location-workspace">
      {/* Top Policy & Reconciliation Strip */}
      <div className="bg-[#161310] border border-[#D89C42]/40 rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#D89C42]">
              Decision D38 · Demo Real-World Map Activation V4.0
            </p>
            <h2 className="text-[20px] font-bold text-[#F5ECE0]">
              Quản trị Vị trí Tham khảo &amp; Báo cáo Độ phủ 127 Hồ sơ (OSM ODbL 1.0)
            </h2>
            <p className="text-[13px] text-[#C8BBA8] leading-[1.6] max-w-3xl">
              Quản lý lớp vị trí tham khảo trực tuyến cho 127 hồ sơ trong Chế độ xem nội bộ. Tách biệt hoàn toàn với khảo sát thực địa: mọi chỉnh sửa tại đây luôn giữ{' '}
              <code className="font-mono text-[#D89C42]">field_verified = false</code> và không bao giờ tự mở Real Pilot hay vượt qua Publication Gate.
            </p>
          </div>

          {canRunBatch && (
            <button
              type="button"
              disabled={runningBatch}
              data-testid="run-location-enrichment-btn"
              onClick={() => void handleRunEnrichmentBatch()}
              className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[42px] rounded-xl bg-[#D89C42] text-[#0D0B09] text-[13px] font-bold hover:bg-[#F5ECE0] transition-colors cursor-pointer disabled:opacity-50 shrink-0 self-start lg:self-center"
            >
              <RefreshCw className={`w-4 h-4 ${runningBatch ? 'animate-spin' : ''}`} aria-hidden="true" />
              <span>{runningBatch ? 'Đang đối chiếu OSM...' : 'Chạy lại đối chiếu OSM (giữ bản sửa tay)'}</span>
            </button>
          )}
        </div>

        {/* 127-ID Reconciled Coverage KPIs */}
        {summary && (
          <div
            data-testid="location-coverage-kpi-grid"
            className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 pt-2"
          >
            <div className="rounded-xl bg-[#110E0B] border border-[#F5ECE0]/10 p-3.5 space-y-1">
              <p className="text-[11px] uppercase tracking-[0.12em] text-[#9E9180] font-semibold">
                Tổng đối soát
              </p>
              <p className="text-[22px] font-bold text-[#F5ECE0] tabular-nums">
                {summary.lookedUpCount}/{summary.totalCandidates}
              </p>
              <p className="text-[11px] text-[#9E9180]">
                {summary.notLookedUpCount} chưa tra cứu
              </p>
            </div>

            <div className="rounded-xl bg-[#110E0B] border border-[#3FA370]/35 p-3.5 space-y-1">
              <p className="text-[11px] uppercase tracking-[0.12em] text-[#A7F3C8] font-semibold">
                Mức A · Khớp quán
              </p>
              <p className="text-[22px] font-bold text-[#A7F3C8] tabular-nums">
                {summary.levelACount}
              </p>
              <p className="text-[11px] text-[#9E9180]">OSM POI chính xác</p>
            </div>

            <div className="rounded-xl bg-[#110E0B] border border-[#D89C42]/40 p-3.5 space-y-1">
              <p className="text-[11px] uppercase tracking-[0.12em] text-[#F6D38E] font-semibold">
                Mức B · Khớp địa chỉ
              </p>
              <p className="text-[22px] font-bold text-[#F6D38E] tabular-nums">
                {summary.levelBCount}
              </p>
              <p className="text-[11px] text-[#9E9180] tabular-nums">
                B1: {summary.levelBWithPinCount} pin OSM · B2: {summary.levelBAddressOnlyCount} chuẩn hóa
              </p>
            </div>

            <div className="rounded-xl bg-[#110E0B] border border-[#C8663E]/40 p-3.5 space-y-1">
              <p className="text-[11px] uppercase tracking-[0.12em] text-[#F7B99D] font-semibold">
                Mức C · Mốc / Hẻm OSM
              </p>
              <p className="text-[22px] font-bold text-[#F7B99D] tabular-nums">
                {summary.levelCCount}
              </p>
              <p className="text-[11px] text-[#9E9180]">
                Mốc công cộng &amp; tuyến hẻm OSM
              </p>
            </div>

            <div className="rounded-xl bg-[#110E0B] border border-[#E06B6B]/40 p-3.5 space-y-1">
              <p className="text-[11px] uppercase tracking-[0.12em] text-[#FFB4B4] font-semibold">
                Mức D · Rà soát / Tìm kiếm
              </p>
              <p className="text-[22px] font-bold text-[#FFB4B4] tabular-nums">
                {summary.levelDCount}
              </p>
              <p className="text-[11px] text-[#9E9180] tabular-nums">
                0 pin giả · {summary.duplicateReviewCount} trùng lặp
              </p>
            </div>

            <div className="rounded-xl bg-[#110E0B] border border-[#F5ECE0]/14 p-3.5 space-y-1">
              <p className="text-[11px] uppercase tracking-[0.12em] text-[#D89C42] font-semibold">
                Pin OSM / Thực địa
              </p>
              <p className="text-[22px] font-bold text-[#F5ECE0] tabular-nums">
                {summary.mapReferenceMarkerCount} / {summary.fieldVerifiedCount}
              </p>
              <p className="text-[11px] text-[#9E9180] tabular-nums">
                {summary.uniqueMapCoordCount ?? summary.mapReferenceMarkerCount} vị trí ({summary.sharedLandmarkCoordCount ?? 0} mốc chung)
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Filter Bar */}
      <div className="bg-[#161310] border border-[#F5ECE0]/12 rounded-2xl p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <label className="relative flex items-center lg:col-span-2">
            <Search className="w-4 h-4 text-[#D89C42] absolute left-3 pointer-events-none" aria-hidden="true" />
            <input
              type="search"
              data-testid="admin-location-search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm theo mã bt-xxx, tên quán, địa chỉ gốc/chuẩn hóa..."
              className="w-full min-h-[42px] pl-9 pr-3 rounded-xl bg-[#0D0B09] border border-[#F5ECE0]/16 text-[13px] text-[#F5ECE0] placeholder:text-[#8E8272] focus:border-[#D89C42] focus:outline-none"
            />
          </label>

          <select
            aria-label="Lọc mức tin cậy vị trí"
            data-testid="admin-location-level-filter"
            value={levelFilter}
            onChange={(e) => setLevelFilter(e.target.value as 'all' | LocationMatchLevel)}
            className="min-h-[42px] px-3 rounded-xl bg-[#0D0B09] border border-[#F5ECE0]/16 text-[13px] text-[#F5ECE0] focus:border-[#D89C42] focus:outline-none"
          >
            <option value="all">Mức tin cậy: Tất cả (A–D)</option>
            <option value="level_a_online_matched_venue">Mức A · Khớp quán (OSM)</option>
            <option value="level_b_address_matched">Mức B · Khớp địa chỉ</option>
            <option value="level_c_landmark_or_area_matched">Mức C · Mốc / Khu vực</option>
            <option value="level_d_unresolved_or_review_required">Mức D · Cần rà soát</option>
          </select>

          <select
            aria-label="Lọc trạng thái rà soát"
            value={reviewFilter}
            onChange={(e) => setReviewFilter(e.target.value as 'all' | LocationReviewStatus)}
            className="min-h-[42px] px-3 rounded-xl bg-[#0D0B09] border border-[#F5ECE0]/16 text-[13px] text-[#F5ECE0] focus:border-[#D89C42] focus:outline-none"
          >
            <option value="all">Rà soát: Tất cả</option>
            <option value="auto_matched">Tự động đối chiếu</option>
            <option value="confirmed">Đã xác nhận tham khảo</option>
            <option value="needs_review">Cần rà soát</option>
            <option value="revoked">Đã thu hồi tọa độ</option>
            <option value="unresolved">Chưa xác định</option>
          </select>

          <select
            aria-label="Lọc pin bản đồ"
            value={pinFilter}
            onChange={(e) => setPinFilter(e.target.value as 'all' | 'yes' | 'no')}
            className="min-h-[42px] px-3 rounded-xl bg-[#0D0B09] border border-[#F5ECE0]/16 text-[13px] text-[#F5ECE0] focus:border-[#D89C42] focus:outline-none"
          >
            <option value="all">Hiển thị pin MapLibre: Tất cả</option>
            <option value="yes">Có pin OSM hợp lệ</option>
            <option value="no">Chưa có pin (chỉ danh sách)</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-[12px]">
          <label className="inline-flex items-center gap-2 text-[#C8BBA8] cursor-pointer">
            <input
              type="checkbox"
              checked={duplicateOnly}
              onChange={(e) => setDuplicateOnly(e.target.checked)}
              className="w-4 h-4 accent-[#D89C42]"
            />
            <span>Chỉ hiển thị hồ sơ nghi trùng lặp (duplicate_review)</span>
          </label>
          <p className="text-[#9E9180] tabular-nums">
            Hiển thị <strong className="text-[#F5ECE0]">{visibleRows.length}</strong> bản ghi
          </p>
        </div>
      </div>

      {/* Location Enrichment Table */}
      <div className="bg-[#161310] border border-[#F5ECE0]/12 rounded-2xl overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-[13px] text-[#9E9180]">
            Đang tải bảng đối soát 127 hồ sơ vị trí...
          </div>
        ) : visibleRows.length === 0 ? (
          <div className="p-8 text-center text-[13px] text-[#9E9180]">
            Không có hồ sơ vị trí nào khớp bộ lọc hiện tại.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[12.5px] border-collapse">
              <thead>
                <tr className="bg-[#1C1712] border-b border-[#F5ECE0]/12 text-[#D89C42] uppercase tracking-[0.08em] text-[11px]">
                  <th className="py-3 px-3.5 font-semibold">Mã &amp; Tên quán</th>
                  <th className="py-3 px-3.5 font-semibold">Địa chỉ gốc / Chuẩn hóa</th>
                  <th className="py-3 px-3.5 font-semibold">Mức tin cậy &amp; Rà soát</th>
                  <th className="py-3 px-3.5 font-semibold">Tọa độ OSM / Nguồn</th>
                  <th className="py-3 px-3.5 font-semibold">Google Maps</th>
                  <th className="py-3 px-3.5 font-semibold text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F5ECE0]/8">
                {visibleRows.map((row) => {
                  const navPreview = canNavigateInInternalDemo({
                    isInternalPreviewActive: true,
                    isSimulatedDemo: false,
                    vendorName: row.vendorName,
                    rawAddress: row.originalAddress,
                    enrichment: row,
                  });
                  const safeUrl = isSafeGoogleMapsUrl(navPreview.url) ? navPreview.url : null;
                  return (
                    <tr
                      key={row.vendorId}
                      data-testid={`admin-loc-row-${row.vendorId}`}
                      className="hover:bg-[#1B1713] transition-colors align-top"
                    >
                      <td className="py-3 px-3.5 min-w-[190px]">
                        <p className="font-mono text-[11px] text-[#D89C42] font-semibold">
                          {row.vendorId}
                          {row.candidateStatus === 'duplicate_review' && (
                            <span className="ml-1.5 text-[#FFB4B4]">· DUPLICATE</span>
                          )}
                        </p>
                        <p className="font-semibold text-[#F5ECE0] mt-0.5">{row.vendorName}</p>
                        <p className="text-[11px] text-[#9E9180] mt-0.5">
                          {row.locationType === 'mat_tien' ? 'Mặt tiền' : 'Trong hẻm'} · {row.zoneCode}
                        </p>
                      </td>

                      <td className="py-3 px-3.5 min-w-[230px] max-w-[300px] space-y-1">
                        <p className="text-[#E6DDD0]">{row.originalAddress}</p>
                        {row.normalizedAddress !== row.originalAddress && (
                          <p className="text-[11px] text-[#9E9180]">
                            Chuẩn hóa: {row.normalizedAddress}
                          </p>
                        )}
                        {row.landmarkLabel && (
                          <p className="text-[11px] text-[#D89C42]">
                            Mốc: {row.landmarkLabel}
                          </p>
                        )}
                      </td>

                      <td className="py-3 px-3.5 min-w-[210px] space-y-1.5">
                        <LocationConfidenceBadge
                          level={row.locationMatchLevel}
                          compact
                          isDuplicateReview={row.candidateStatus === 'duplicate_review'}
                          hasMapPin={row.mapDisplayAllowed}
                        />
                        <p className="text-[11px] text-[#C8BBA8]">
                          {REVIEW_STATUS_LABELS[row.reviewStatus]} ·{' '}
                          <span className="text-[#9E9180]">field_verified=false</span>
                        </p>
                      </td>

                      <td className="py-3 px-3.5 min-w-[175px] tabular-nums space-y-1">
                        {row.mapDisplayAllowed && row.latitude !== null && row.longitude !== null ? (
                          <p className="font-mono text-[11.5px] text-[#A7F3C8]">
                            {row.latitude.toFixed(6)}, {row.longitude.toFixed(6)}
                          </p>
                        ) : (
                          <p className="text-[11.5px] text-[#9E9180] italic">Không gắn pin</p>
                        )}
                        <p className="text-[11px] text-[#9E9180]">
                          {row.sourceLicense}
                          {row.locationSourceUrl && (
                            <>
                              {' '}
                              ·{' '}
                              <a
                                href={row.locationSourceUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-[#D89C42] underline underline-offset-2"
                              >
                                OSM ↗
                              </a>
                            </>
                          )}
                        </p>
                      </td>

                      <td className="py-3 px-3.5 min-w-[160px]">
                        {safeUrl ? (
                          <a
                            href={safeUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-[#D89C42] hover:text-[#F5ECE0] underline underline-offset-2"
                          >
                            <span>{navPreview.buttonLabel}</span>
                            <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
                          </a>
                        ) : (
                          <span className="text-[11px] text-[#9E9180]">Chưa khả dụng</span>
                        )}
                      </td>

                      <td className="py-3 px-3.5 text-right whitespace-nowrap">
                        {canEdit ? (
                          <button
                            type="button"
                            data-testid={`admin-loc-edit-${row.vendorId}`}
                            onClick={() => openEditor(row)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#D89C42]/50 bg-[#1D1813] text-[#F5ECE0] text-[12px] font-semibold hover:bg-[#D89C42] hover:text-[#0D0B09] transition-colors cursor-pointer"
                          >
                            <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Rà soát / Sửa</span>
                          </button>
                        ) : (
                          <span className="text-[11px] text-[#9E9180]">Chỉ xem</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Edit / Confirm / Revoke Location Enrichment Drawer Modal */}
      {editingRow && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-location-title"
          data-testid="admin-location-edit-modal"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#090806]/82 backdrop-blur-xs"
          onClick={(e) => {
            if (e.target === e.currentTarget) setEditingRow(null);
          }}
        >
          <form
            onSubmit={(e) => void handleSaveEdit(e)}
            className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl bg-[#161310] border border-[#D89C42]/45 p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3 border-b border-[#F5ECE0]/10 pb-3">
              <div>
                <p className="font-mono text-[11.5px] text-[#D89C42] font-semibold">
                  {editingRow.vendorId} · {getLocationMatchLevelMeta(editingRow.locationMatchLevel).shortLabel}
                </p>
                <h3 id="edit-location-title" className="text-[19px] font-bold text-[#F5ECE0] mt-0.5">
                  Rà soát vị trí tham khảo: {editingRow.vendorName}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setEditingRow(null)}
                aria-label="Đóng cửa sổ chỉnh sửa vị trí"
                className="p-1.5 text-[#9E9180] hover:text-[#F5ECE0] cursor-pointer"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            <div className="rounded-xl bg-[#21180C] border border-[#D89C42]/40 p-3 flex items-start gap-2.5 text-[12px] text-[#E6DDD0]">
              <ShieldAlert className="w-4 h-4 text-[#D89C42] shrink-0 mt-0.5" aria-hidden="true" />
              <p>
                <strong>Quy tắc bất biến V4.0:</strong> Thao tác tại đây chỉ cập nhật vị trí tham khảo cho Chế độ xem nội bộ (<code className="font-mono text-[#D89C42]">field_verified = false</code>). Tuyệt đối không đặt tọa độ suy đoán, không sao chép tọa độ Google Maps lên MapLibre, và tọa độ phải nằm trong ranh giới Quận Bình Thạnh.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-[13px]">
              <label className="sm:col-span-2 space-y-1">
                <span className="text-[11.5px] font-semibold text-[#C8BBA8]">
                  Địa chỉ chuẩn hóa (Địa chỉ gốc: {editingRow.originalAddress})
                </span>
                <input
                  type="text"
                  value={formNormalizedAddress}
                  onChange={(e) => setFormNormalizedAddress(e.target.value)}
                  className="w-full min-h-[40px] px-3 rounded-xl bg-[#0D0B09] border border-[#F5ECE0]/16 text-[#F5ECE0]"
                />
              </label>

              <label className="space-y-1">
                <span className="text-[11.5px] font-semibold text-[#C8BBA8]">Mức độ tin cậy (A–D)</span>
                <select
                  value={formLevel}
                  onChange={(e) => setFormLevel(e.target.value as LocationMatchLevel)}
                  className="w-full min-h-[40px] px-3 rounded-xl bg-[#0D0B09] border border-[#F5ECE0]/16 text-[#F5ECE0]"
                >
                  <option value="level_a_online_matched_venue">Mức A · Khớp quán trực tuyến</option>
                  <option value="level_b_address_matched">Mức B · Khớp địa chỉ</option>
                  <option value="level_c_landmark_or_area_matched">Mức C · Mốc / Khu vực tham khảo</option>
                  <option value="level_d_unresolved_or_review_required">Mức D · Chưa xác định / Cần rà soát</option>
                </select>
              </label>

              <label className="space-y-1">
                <span className="text-[11.5px] font-semibold text-[#C8BBA8]">Trạng thái rà soát</span>
                <select
                  value={formReviewStatus}
                  onChange={(e) => setFormReviewStatus(e.target.value as LocationReviewStatus)}
                  className="w-full min-h-[40px] px-3 rounded-xl bg-[#0D0B09] border border-[#F5ECE0]/16 text-[#F5ECE0]"
                >
                  <option value="auto_matched">Tự động đối chiếu</option>
                  <option value="confirmed">Đã xác nhận vị trí tham khảo</option>
                  <option value="needs_review">Cần rà soát thêm</option>
                  <option value="unresolved">Chưa xác định</option>
                  <option value="revoked">Đã thu hồi tọa độ</option>
                </select>
              </label>

              <label className="space-y-1">
                <span className="text-[11.5px] font-semibold text-[#C8BBA8]">
                  Vĩ độ (Latitude · Bình Thạnh 10.785–10.836)
                </span>
                <input
                  type="text"
                  value={formLat}
                  onChange={(e) => setFormLat(e.target.value)}
                  placeholder="Để trống nếu không gắn pin"
                  className="w-full min-h-[40px] px-3 rounded-xl bg-[#0D0B09] border border-[#F5ECE0]/16 text-[#F5ECE0] font-mono"
                />
              </label>

              <label className="space-y-1">
                <span className="text-[11.5px] font-semibold text-[#C8BBA8]">
                  Kinh độ (Longitude · Bình Thạnh 106.680–106.736)
                </span>
                <input
                  type="text"
                  value={formLng}
                  onChange={(e) => setFormLng(e.target.value)}
                  placeholder="Để trống nếu không gắn pin"
                  className="w-full min-h-[40px] px-3 rounded-xl bg-[#0D0B09] border border-[#F5ECE0]/16 text-[#F5ECE0] font-mono"
                />
              </label>

              <label className="space-y-1">
                <span className="text-[11.5px] font-semibold text-[#C8BBA8]">Nhãn mốc tham khảo (Mức C)</span>
                <input
                  type="text"
                  value={formLandmarkLabel}
                  onChange={(e) => setFormLandmarkLabel(e.target.value)}
                  placeholder="VD: Gần cổng ĐH Ngoại thương CSII"
                  className="w-full min-h-[40px] px-3 rounded-xl bg-[#0D0B09] border border-[#F5ECE0]/16 text-[#F5ECE0]"
                />
              </label>

              <label className="space-y-1">
                <span className="text-[11.5px] font-semibold text-[#C8BBA8]">Giấy phép nguồn dữ liệu</span>
                <select
                  value={formSourceLicense}
                  onChange={(e) => setFormSourceLicense(e.target.value)}
                  className="w-full min-h-[40px] px-3 rounded-xl bg-[#0D0B09] border border-[#F5ECE0]/16 text-[#F5ECE0]"
                >
                  <option value="ODbL-1.0">ODbL-1.0 (OpenStreetMap)</option>
                  <option value="internal_owner_verified_reference">internal_owner_verified_reference</option>
                  <option value="none">none (không hiển thị pin MapLibre)</option>
                </select>
              </label>

              <label className="sm:col-span-2 space-y-1">
                <span className="text-[11.5px] font-semibold text-[#C8BBA8]">Liên kết nguồn đối chiếu (OSM URL)</span>
                <input
                  type="url"
                  value={formSourceUrl}
                  onChange={(e) => setFormSourceUrl(e.target.value)}
                  placeholder="https://www.openstreetmap.org/..."
                  className="w-full min-h-[40px] px-3 rounded-xl bg-[#0D0B09] border border-[#F5ECE0]/16 text-[#F5ECE0]"
                />
              </label>

              <label className="sm:col-span-2 space-y-1">
                <span className="text-[11.5px] font-semibold text-[#C8BBA8]">Ghi chú rà soát (ghi Audit Log)</span>
                <textarea
                  rows={2}
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  className="w-full p-3 rounded-xl bg-[#0D0B09] border border-[#F5ECE0]/16 text-[#F5ECE0]"
                />
              </label>

              <label className="sm:col-span-2 inline-flex items-center gap-2.5 text-[13px] text-[#E6DDD0] cursor-pointer">
                <input
                  type="checkbox"
                  checked={formMapDisplayAllowed}
                  onChange={(e) => setFormMapDisplayAllowed(e.target.checked)}
                  className="w-4 h-4 accent-[#D89C42]"
                />
                <span>Cho phép gắn pin tham khảo trên MapLibre (chỉ hợp lệ khi có tọa độ Bình Thạnh + giấy phép ODbL/nội bộ)</span>
              </label>
            </div>

            <div className="pt-3 border-t border-[#F5ECE0]/10 flex flex-wrap items-center justify-between gap-2.5">
              <button
                type="button"
                disabled={savingEdit}
                data-testid="admin-loc-revoke-btn"
                onClick={(e) => void handleSaveEdit(e, 'revoke')}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[42px] rounded-xl border border-[#E06B6B]/60 text-[#FFB4B4] text-[13px] font-semibold hover:bg-[#9B2929]/25 transition-colors cursor-pointer"
              >
                <AlertTriangle className="w-4 h-4" aria-hidden="true" />
                <span>Thu hồi tọa độ → Mức D</span>
              </button>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={savingEdit}
                  data-testid="admin-loc-confirm-btn"
                  onClick={(e) => void handleSaveEdit(e, 'confirm')}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[42px] rounded-xl border border-[#3FA370]/60 bg-[#173628] text-[#A7F3C8] text-[13px] font-semibold hover:bg-[#2F855A] hover:text-[#FFF8EE] transition-colors cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                  <span>Xác nhận tham khảo</span>
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  data-testid="admin-loc-save-btn"
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 min-h-[42px] rounded-xl bg-[#D89C42] text-[#0D0B09] text-[13px] font-bold hover:bg-[#F5ECE0] transition-colors cursor-pointer"
                >
                  <MapPin className="w-4 h-4" aria-hidden="true" />
                  <span>{savingEdit ? 'Đang lưu...' : 'Lưu cập nhật'}</span>
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
