import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  Car,
  Clock,
  ExternalLink,
  FileCheck2,
  Info,
  MapPin,
  MessageSquare,
  ShieldAlert,
  Sparkles,
  Utensils,
} from 'lucide-react';
import { BinhThanhMap } from '../components/BinhThanhMap';
import { PrototypeNoticeBanner } from '../components/PrototypeNoticeBanner';
import { ShareActionButton } from '../components/ShareActionButton';
import { FeedbackDialog, ReportDialog } from '../components/VendorDialogs';
import {
  LocationConfidenceBadge,
  VendorNavigationAction,
} from '../components/VendorNavigationAction';
import type { BinhThanhPlace } from '../lib/binh-thanh-catalog';
import { getBinhThanhZone } from '../lib/binh-thanh-map';
import {
  useActiveCatalogPlaceBySlug,
  useInternalPreview,
} from '../lib/internal-preview-context';
import {
  FTU_CSII_LANDMARK,
  computeStraightLineDistanceMeters,
  formatHonestDistanceLabel,
} from '../lib/map-data-policy';
import { getPublicDemoVendorBySlug } from '../lib/demo-repository';
import {
  getLocalReportsForVendor,
  getPublicFieldProvenance,
} from '../lib/demo-session-store';
import {
  formatVietnamDate,
  formatVnd,
  getCategoryLabel,
  getVendorTypeLabel,
} from '../lib/eligibility';
import { getBinhThanhCategoryPhoto, getVendorPreviewPhoto } from '../lib/preview-media';
import {
  buildBinhThanhVendorProfileModel,
  buildLegacyDemoVendorProfileModel,
} from '../lib/vendor-profile-model';
import {
  getOrCreateAnonymousJourneyId,
  trackAnalyticsEvent,
} from '../lib/analytics-client';

const PROVENANCE_FIELD_LABELS: Record<string, string> = {
  price: 'Giá bán niêm yết',
  schedule: 'Khung giờ bán dự kiến',
  location: 'Vị trí điểm bán',
  photos: 'Hình ảnh minh họa',
  story: 'Story Card người bán',
  ingredients: 'Danh sách thành phần',
};

const SOURCE_VALUE_LABELS: Record<string, string> = {
  demo_fixture: 'Bộ dữ liệu mô phỏng (data/demo/)',
  field_survey: 'Khảo sát thực địa trực tiếp',
  vendor_confirmed: 'Người bán tự xác nhận',
};

function BinhThanhPlaceProfileView({ place }: { place: BinhThanhPlace }) {
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportRefreshTick, setReportRefreshTick] = useState(0);

  const localReports = useMemo(
    () => getLocalReportsForVendor(place.id),
    [place.id, reportRefreshTick]
  );
  const profile = useMemo(
    () => buildBinhThanhVendorProfileModel(place, localReports),
    [place, localReports]
  );
  const zone = profile.location.zone ?? getBinhThanhZone(place);
  const photo = getBinhThanhCategoryPhoto(place.photoKey);

  const { isInternalPreview, bannerText, adminToken } = useInternalPreview();

  useEffect(() => {
    const catalogMode = isInternalPreview ? 'internal_preview' : 'public_demo';
    const journeyId = getOrCreateAnonymousJourneyId();
    void trackAnalyticsEvent({
      eventType: 'vendor_profile_opened',
      catalogMode,
      discoveryMethod: 'direct',
      vendorId: place.id,
      idempotencyKey: `profile:${journeyId}:${catalogMode}:${place.id}`,
      metadata: {
        source_surface: 'vendor_profile_page',
        category_id: place.categories[0] ?? 'unknown',
        zone_code: zone.id,
      },
      adminToken: isInternalPreview ? adminToken : null,
    });
  }, [place.id, place.categories, zone.id, isInternalPreview, adminToken]);

  return (
    <div className="bg-[#0D0B09] text-[#F5ECE0]">
      <article className="max-w-[1080px] mx-auto px-5 sm:px-8 py-10 sm:py-14 space-y-8">
        {/* Top Breadcrumb Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            to="/explore"
            className="inline-flex items-center gap-2 text-[14px] font-semibold text-[#D89C42] hover:text-[#F5ECE0] transition-colors"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>Quay lại Danh bạ &amp; Bản đồ Bình Thạnh</span>
          </Link>
          <Link
            to="/results"
            className="text-[13px] font-medium text-[#B4A796] hover:text-[#D89C42] underline underline-offset-4 transition-colors"
          >
            Xem lại kết quả Food Session
          </Link>
        </div>

        {isInternalPreview && (
          <div
            role="status"
            data-testid="vendor-internal-preview-notice"
            className="p-4 rounded-xl bg-[#23190B] border border-[#D89C42]/50 text-[#F5ECE0] space-y-1"
          >
            <p className="text-[13.5px] font-semibold text-[#D89C42]">{bannerText}</p>
            <p className="text-[12.5px] text-[#C8BBA8] leading-[1.6]">
              Hồ sơ ứng viên nội bộ ({place.id}) · Chưa xác minh thực địa · Chưa công bố công khai · Vị trí tham khảo từ nguồn trực tuyến (OSM ODbL 1.0) &amp; chỉ đường / tìm kiếm Google Maps theo mức độ tin cậy A–D.
            </p>
          </div>
        )}

        {/* 1 & 2. Hero Decision Summary (Muốn ăn gì? Đủ ngân sách không?) */}
        <div className="bg-[#161310] border border-[#F5ECE0]/12 rounded-2xl overflow-hidden">
          <div className="grid grid-cols-1 md:grid-cols-12">
            <div className="md:col-span-5 relative bg-[#1B1713] border-b md:border-b-0 md:border-r border-[#F5ECE0]/10 aspect-[4/3] md:aspect-auto flex flex-col">
              <img
                src={photo}
                alt={`Ảnh minh họa nhóm món cho ${profile.name}`}
                referrerPolicy="no-referrer"
                onError={(e) => {
                  if (e.currentTarget.dataset.fallbackApplied) return;
                  e.currentTarget.dataset.fallbackApplied = '1';
                  e.currentTarget.src = '/assets/aistudio/detail0_b8a1c00d.jpg';
                }}
                className="w-full h-full object-cover flex-1"
              />
              <div
                aria-hidden="true"
                className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[#0D0B09]/90 to-transparent"
              />
              <p className="absolute bottom-3 left-4 right-4 text-[11px] text-[#CFC4B4]">
                {isInternalPreview
                  ? 'Ảnh minh họa theo nhóm món · Chế độ xem nội bộ (Đang xác minh)'
                  : 'Ảnh minh họa theo nhóm món · Danh bạ mô phỏng Bình Thạnh (Demo)'}
              </p>
            </div>

            <div className="md:col-span-7 p-6 sm:p-8 space-y-5">
              <div className="space-y-2">
                <p className="text-[12px] font-semibold uppercase tracking-[0.16em] text-[#D89C42]">
                  {profile.categoryLabels.join(' · ')} · {zone.shortLabel}
                </p>
                <div className="flex flex-wrap items-baseline justify-between gap-3">
                  <h1 className="font-display-preview text-[30px] sm:text-[38px] font-medium text-[#F5ECE0] leading-[1.12]">
                    {profile.name}
                  </h1>
                  <div className="text-right shrink-0">
                    <span className="text-[20px] sm:text-[22px] font-semibold text-[#D89C42] tabular-nums whitespace-nowrap">
                      {profile.priceSummaryText}
                    </span>
                    <span className="block text-[11px] text-[#9E9180]">
                      / {profile.priceUnit.shortUnit} · {profile.priceUnit.label}
                    </span>
                  </div>
                </div>

                {/* Separated Operational Status & Location Precision Summary */}
                <div className="pt-1 flex flex-wrap items-center gap-2">
                  <span
                    data-testid="vendor-activity-status"
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#1E1914] border border-[#F5ECE0]/15 text-[12px] font-medium text-[#C8BBA8]"
                  >
                    <Clock className="w-3.5 h-3.5 text-[#D89C42]" aria-hidden="true" />
                    <span>{profile.status.verifiedActivityLabel}</span>
                  </span>
                  {isInternalPreview && place.locationEnrichment ? (
                    <LocationConfidenceBadge
                      level={place.locationEnrichment.locationMatchLevel}
                      isDuplicateReview={place.locationEnrichment.isDuplicateReview}
                      hasMapPin={place.locationEnrichment.mapDisplayAllowed}
                    />
                  ) : (
                    <span
                      data-testid="vendor-precision-badge"
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#1E1914] border border-[#D89C42]/40 text-[12px] font-medium text-[#E6DDD0]"
                    >
                      <MapPin className="w-3.5 h-3.5 text-[#D89C42]" aria-hidden="true" />
                      <span>{profile.location.precisionLabel}</span>
                    </span>
                  )}
                  {profile.status.communityReportCount > 0 && (
                    <span
                      role="status"
                      data-testid="vendor-pending-report-badge"
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#D89C42]/15 border border-[#D89C42]/50 text-[12px] font-semibold text-[#F5ECE0]"
                    >
                      <AlertTriangle className="w-3.5 h-3.5 text-[#D89C42]" aria-hidden="true" />
                      <span>{profile.status.communityReportLabel}</span>
                    </span>
                  )}
                </div>
              </div>

              {profile.mustTryText && (
                <div className="p-4 rounded-xl bg-[#1E1914] border border-[#D89C42]/35 flex items-start gap-3">
                  <Sparkles className="w-4 h-4 text-[#D89C42] shrink-0 mt-1" aria-hidden="true" />
                  <div className="text-[14px] space-y-0.5">
                    <p className="font-semibold text-[#D89C42]">Món nên thử (Must-try)</p>
                    <p className="text-[#F5ECE0]">{profile.mustTryText}</p>
                  </div>
                </div>
              )}

              <dl className="space-y-2.5 text-[14px] text-[#E6DDD0] pt-3 border-t border-[#F5ECE0]/10">
                <div className="flex items-start gap-2.5">
                  <Utensils className="w-4 h-4 text-[#D89C42] mt-0.5 shrink-0" aria-hidden="true" />
                  <dd>
                    <strong className="text-[#9E9180] font-medium">Món chủ yếu:</strong>{' '}
                    {profile.description}
                  </dd>
                </div>
                <div className="flex items-start gap-2.5">
                  <MapPin className="w-4 h-4 text-[#D89C42] mt-0.5 shrink-0" aria-hidden="true" />
                  <dd>
                    {profile.location.rawAddress} ·{' '}
                    <span className="text-[#D89C42]">{profile.location.locationKindLabel}</span>
                    <span className="block text-[12px] text-[#9E9180] mt-0.5">
                      {profile.location.distanceNote}
                    </span>
                  </dd>
                </div>
                <div className="flex items-start gap-2.5">
                  <Car className="w-4 h-4 text-[#D89C42] mt-0.5 shrink-0" aria-hidden="true" />
                  <dd>
                    Chỗ đỗ xe: <strong className="text-[#F5ECE0]">{profile.parkingLabel}</strong> · Khẩu vị đặc trưng:{' '}
                    <strong className="text-[#F5ECE0]">{profile.tasteLabel}</strong>
                  </dd>
                </div>
              </dl>

              {/* Primary Actions: Policy-Governed Google Maps Navigation + Feedback + Report + Share */}
              <div className="pt-4 border-t border-[#F5ECE0]/10 space-y-3">
                <div className="flex flex-wrap items-center gap-2.5">
                  <VendorNavigationAction
                    place={place}
                    showSecondarySearch={isInternalPreview}
                    testIdPrefix="vendor-profile-gmaps"
                    analyticsContext={{
                      discoveryMethod: 'direct',
                      surface: 'vendor_profile_hero',
                    }}
                  />

                  <button
                    type="button"
                    onClick={() => setFeedbackOpen(true)}
                    className="inline-flex items-center gap-1.5 px-5 py-2.5 min-h-[44px] rounded-full bg-[#F5ECE0] text-[#0D0B09] text-[13px] font-semibold hover:bg-[#D89C42] transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <MessageSquare className="w-4 h-4" aria-hidden="true" />
                    <span>Gửi phản hồi</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setReportOpen(true)}
                    className="inline-flex items-center gap-1.5 px-5 py-2.5 min-h-[44px] rounded-full border border-[#E06B6B]/60 text-[#F29C9C] text-[13px] font-semibold hover:bg-[#9B2929]/20 transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <AlertTriangle className="w-4 h-4" aria-hidden="true" />
                    <span>Báo cáo vấn đề</span>
                  </button>

                  <ShareActionButton
                    path={`/vendors/${profile.slug}`}
                    shareTitle={`${profile.name} — GÓC ĂN NGON`}
                    shareText={`${profile.name} (${profile.priceSummaryText} / ${profile.priceUnit.shortUnit}) tại ${profile.location.rawAddress}`}
                    label="Chia sẻ hồ sơ"
                    variant="outline"
                  />
                </div>
                {isInternalPreview && (
                  <p className="text-[12px] text-[#9E9180] leading-[1.6]">
                    Vị trí tham khảo từ nguồn trực tuyến · Chưa khảo sát thực địa. Liên kết Google Maps không gửi tọa độ GPS cá nhân của bạn.
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Structured Menu & Price Transparency (Phase 4A Unified Model) */}
        <section
          aria-labelledby="bt-menu-heading"
          data-testid="vendor-menu-section"
          className="bg-[#161310] border border-[#F5ECE0]/12 rounded-2xl p-6 sm:p-7 space-y-4"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <p className="text-[12px] font-semibold uppercase tracking-[0.16em] text-[#D89C42]">
                Thực đơn ghi nhận &amp; Khoảng giá tham khảo
              </p>
              <h2
                id="bt-menu-heading"
                className="font-display-preview text-[24px] sm:text-[26px] font-medium text-[#F5ECE0]"
              >
                Các món tiêu biểu ({profile.menuItems.length} mục)
              </h2>
            </div>
            <span className="text-[12px] text-[#9E9180]">
              Đơn vị: {profile.priceUnit.label}
            </span>
          </div>

          <ul className="divide-y divide-[#F5ECE0]/10">
            {profile.menuItems.map((item) => (
              <li
                key={item.id}
                className="py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2"
              >
                <div className="space-y-0.5">
                  <p className="text-[15px] font-semibold text-[#F5ECE0] flex items-center gap-2">
                    <span>{item.name}</span>
                    {item.isMustTry && (
                      <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-[#D89C42]/18 text-[#D89C42] border border-[#D89C42]/35">
                        Must-try
                      </span>
                    )}
                  </p>
                  <p className="text-[12px] text-[#9E9180]">
                    {item.categoryLabel}
                    {item.tasteNote ? ` · Khẩu vị ${item.tasteNote}` : ''} · {item.dietaryNote}
                  </p>
                </div>
                <p className="text-[15px] font-semibold text-[#D89C42] tabular-nums whitespace-nowrap">
                  {item.priceText}{' '}
                  <span className="text-[12px] font-normal text-[#9E9180]">
                    / {item.unitLabel}
                  </span>
                </p>
              </li>
            ))}
          </ul>
        </section>

        {/* 3. Findability, Location Precision & Street-Zone Map */}
        <section
          aria-labelledby="vendor-zone-map-heading"
          data-testid="vendor-findability-section"
          className="space-y-4"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <p className="text-[12px] font-semibold uppercase tracking-[0.16em] text-[#D89C42]">
                Độ chính xác vị trí &amp; Mốc nhận diện Bình Thạnh
              </p>
              <h2
                id="vendor-zone-map-heading"
                className="font-display-preview text-[24px] sm:text-[28px] font-medium text-[#F5ECE0]"
              >
                {zone.label}
              </h2>
            </div>
            <Link
              to="/explore#map"
              className="text-[13px] font-semibold text-[#D89C42] hover:text-[#F5ECE0] underline underline-offset-4"
            >
              {isInternalPreview
                ? 'Xem toàn bộ 127 hồ sơ trên bản đồ →'
                : 'Xem bản đồ khám phá Bình Thạnh →'}
            </Link>
          </div>

          <div className="bg-[#161310] border border-[#F5ECE0]/12 rounded-2xl p-5 sm:p-6 space-y-3 text-[13.5px]">
            {isInternalPreview && place.locationEnrichment ? (
              <>
                <div className="flex flex-wrap items-center gap-2">
                  <LocationConfidenceBadge
                    level={place.locationEnrichment.locationMatchLevel}
                    isDuplicateReview={place.locationEnrichment.isDuplicateReview}
                    hasMapPin={place.locationEnrichment.mapDisplayAllowed}
                  />
                  <span className="text-[12px] text-[#9E9180]">
                    Chưa khảo sát thực địa · Nguồn: {place.locationEnrichment.geocodingProvider} (
                    {place.locationEnrichment.sourceLicense})
                  </span>
                </div>
                <p className="text-[#E6DDD0]">
                  <strong className="text-[#D89C42]">Địa chỉ chuẩn hóa:</strong>{' '}
                  {place.locationEnrichment.normalizedAddress}
                </p>
                {place.locationEnrichment.landmarkLabel && (
                  <p className="text-[#E6DDD0]">
                    <strong className="text-[#D89C42]">Mốc tham khảo OSM:</strong>{' '}
                    {place.locationEnrichment.landmarkLabel}
                  </p>
                )}
                {place.locationEnrichment.mapDisplayAllowed &&
                  place.locationEnrichment.latitude !== null &&
                  place.locationEnrichment.longitude !== null && (
                    <p className="text-[#C8BBA8] tabular-nums">
                      <strong className="text-[#E6DDD0]">Khoảng cách tham khảo:</strong>{' '}
                      {formatHonestDistanceLabel(
                        computeStraightLineDistanceMeters(FTU_CSII_LANDMARK.coords, {
                          lat: place.locationEnrichment.latitude,
                          lng: place.locationEnrichment.longitude,
                        }),
                        'FTU CSII'
                      )}
                    </p>
                  )}
                {place.locationEnrichment.locationSourceUrl && (
                  <p className="text-[#C8BBA8]">
                    <strong className="text-[#E6DDD0]">Liên kết đối chiếu OpenStreetMap:</strong>{' '}
                    <a
                      href={place.locationEnrichment.locationSourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[#D89C42] underline underline-offset-2 hover:text-[#F5ECE0]"
                    >
                      {place.locationEnrichment.locationSourceUrl}
                    </a>
                  </p>
                )}
                {place.locationEnrichment.reviewNotes && (
                  <p className="text-[12.5px] text-[#9E9180]">
                    Ghi chú đối chiếu: {place.locationEnrichment.reviewNotes}
                  </p>
                )}
              </>
            ) : (
              <p className="text-[#E6DDD0]">
                <strong className="text-[#D89C42]">Mức độ chính xác:</strong>{' '}
                {profile.location.precisionLabel} —{' '}
                <span className="text-[#C8BBA8]">{profile.location.precisionDisclosure}</span>
              </p>
            )}
            {profile.location.landmarkHints.length > 0 && (
              <p className="text-[#E6DDD0]">
                <strong className="text-[#D89C42]">Mốc nhận diện ghi nhận trong dữ liệu:</strong>{' '}
                {profile.location.landmarkHints.join(' · ')}
              </p>
            )}
            {profile.location.streetAliases.length > 0 && (
              <p className="text-[#C8BBA8]">
                <strong className="text-[#E6DDD0]">Lưu ý tên đường cũ / mới:</strong>{' '}
                {profile.location.streetAliases.join(' · ')}
              </p>
            )}
          </div>

          <BinhThanhMap places={[place]} defaultSelectedSlug={place.slug} compact />
        </section>

        {/* 4 & 5. Multi-Dimension Status, Freshness & Mandatory Safety Disclosure (Section 9 & BR11) */}
        <section
          aria-labelledby="provenance-heading"
          data-testid="vendor-status-matrix"
          className="bg-[#161310] border border-[#F5ECE0]/12 rounded-2xl p-6 sm:p-7 space-y-4 text-[14px]"
        >
          <div className="flex items-center gap-2.5">
            <FileCheck2 className="w-5 h-5 text-[#D89C42] shrink-0" aria-hidden="true" />
            <h2
              id="provenance-heading"
              className="font-display-preview text-[22px] font-medium text-[#F5ECE0]"
            >
              Trạng thái thông tin (5 chiều tách biệt) &amp; Minh bạch
            </h2>
          </div>

          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[13px] bg-[#110E0B] border border-[#F5ECE0]/10 rounded-xl p-4">
            <div>
              <dt className="text-[11px] uppercase tracking-[0.12em] text-[#9E9180] font-semibold">
                1. Trạng thái công bố hồ sơ
              </dt>
              <dd className="text-[#E6DDD0] mt-0.5">{profile.status.publicationLabel}</dd>
            </div>
            <div>
              <dt className="text-[11px] uppercase tracking-[0.12em] text-[#9E9180] font-semibold">
                2. Lịch bán dự kiến
              </dt>
              <dd className="text-[#E6DDD0] mt-0.5">{profile.status.scheduleLabel}</dd>
            </div>
            <div>
              <dt className="text-[11px] uppercase tracking-[0.12em] text-[#9E9180] font-semibold">
                3. Xác nhận hoạt động hôm nay
              </dt>
              <dd className="text-[#E6DDD0] mt-0.5">{profile.status.verifiedActivityLabel}</dd>
            </div>
            <div>
              <dt className="text-[11px] uppercase tracking-[0.12em] text-[#9E9180] font-semibold">
                4. Báo cáo từ cộng đồng
              </dt>
              <dd className="text-[#E6DDD0] mt-0.5">{profile.status.communityReportLabel}</dd>
            </div>
            <div className="sm:col-span-2 pt-2 border-t border-[#F5ECE0]/8">
              <dt className="text-[11px] uppercase tracking-[0.12em] text-[#9E9180] font-semibold">
                5. Độ mới &amp; Nguồn dữ liệu
              </dt>
              <dd className="text-[#C8BBA8] mt-0.5">
                {profile.status.freshnessLabel} · Nguồn: {profile.sourceSummary} · Phân loại gốc:{' '}
                {place.rawCategory}.
              </dd>
            </div>
          </dl>

          <p className="text-[13px] text-[#9E9180] leading-[1.7]">
            <strong className="text-[#E6DDD0]">Tuyên bố minh bạch bắt buộc:</strong>{' '}
            {profile.mandatorySafetyDisclaimer}
          </p>
        </section>

        <PrototypeNoticeBanner
          theme="dark"
          contextNote="Hồ sơ người bán Phase 4A tách bạch 5 chiều trạng thái và độ chính xác vị trí; báo cáo cộng đồng trong phiên demo không tự sửa dữ liệu gốc và chưa gửi lên đội ngũ kiểm duyệt thực tế."
        />

        <FeedbackDialog
          isOpen={feedbackOpen}
          onClose={() => setFeedbackOpen(false)}
          vendorId={place.id}
          vendorName={place.name}
        />
        <ReportDialog
          isOpen={reportOpen}
          onClose={() => setReportOpen(false)}
          vendorId={place.id}
          vendorName={place.name}
          onSubmitted={() => setReportRefreshTick((t) => t + 1)}
        />
      </article>
    </div>
  );
}

export function VendorProfilePage() {
  const { slug } = useParams<{ slug: string }>();

  // 1. Resolve against active mode: Public Demo (18 synthetic) OR Server-Verified Internal Preview (127 Candidate DB)
  const binhThanhPlace = useActiveCatalogPlaceBySlug(slug);

  // 2. Fallback to legacy V3.0 public demo fixtures (demo-v01..v08; v09/v10 remain blocked -> 404)
  const vendor = useMemo(
    () => (!binhThanhPlace && slug ? getPublicDemoVendorBySlug(slug) : null),
    [binhThanhPlace, slug]
  );
  const provenance = useMemo(
    () => (vendor ? getPublicFieldProvenance(vendor.id) : null),
    [vendor]
  );

  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [demoReportTick, setDemoReportTick] = useState(0);
  const demoLocalReports = useMemo(
    () => (vendor ? getLocalReportsForVendor(vendor.id) : []),
    [vendor, demoReportTick]
  );

  if (binhThanhPlace) {
    return <BinhThanhPlaceProfileView place={binhThanhPlace} />;
  }

  // Enforces BR05/BR06/BR23: paused, revoked, expired, or unknown slugs return safe dark-themed 404 state
  if (!vendor) {
    return (
      <div className="bg-[#0D0B09] text-[#F5ECE0]">
        <section className="max-w-3xl mx-auto px-5 sm:px-8 py-16 sm:py-24">
          <div className="bg-[#161310] border border-[#F5ECE0]/14 rounded-2xl p-8 sm:p-10 space-y-5">
            <div className="flex items-center gap-2 text-[#F29C9C]">
              <ShieldAlert className="w-5 h-5" aria-hidden="true" />
              <p className="text-[13px] font-semibold uppercase tracking-[0.14em]">
                Hồ sơ không khả dụng (404)
              </p>
            </div>
            <h1 className="font-display-preview text-[30px] sm:text-[36px] font-medium text-[#F5ECE0] leading-tight">
              Điểm bán này hiện không hiển thị công khai
            </h1>
            <p className="text-[15px] text-[#B4A796] leading-[1.75]">
              Hồ sơ có thể không tồn tại, đang tạm dừng hiển thị, đã hết hạn xác nhận thông tin hoặc người bán đã rút lại sự đồng thuận công bố.
            </p>
            <div className="pt-2 flex flex-wrap gap-3">
              <Link
                to="/"
                className="inline-flex items-center gap-2 px-6 py-3 min-h-[44px] rounded-full bg-[#F5ECE0] text-[#0D0B09] text-[14px] font-semibold hover:bg-[#D89C42] transition-colors"
              >
                <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                <span>Quay về trang chủ</span>
              </Link>
              <Link
                to="/explore"
                className="inline-flex items-center px-6 py-3 min-h-[44px] rounded-full border border-[#F5ECE0]/25 text-[#F5ECE0] text-[14px] font-semibold hover:border-[#D89C42] hover:text-[#D89C42] transition-colors"
              >
                Khám phá danh bạ Bình Thạnh
              </Link>
            </div>
          </div>
        </section>
      </div>
    );
  }

  const previewPhoto = getVendorPreviewPhoto(vendor.id, vendor.photoUrl);
  const demoProfile = buildLegacyDemoVendorProfileModel(vendor, demoLocalReports);

  return (
    <div className="bg-[#0D0B09] text-[#F5ECE0]">
      <article className="max-w-[1040px] mx-auto px-5 sm:px-8 py-10 sm:py-14 space-y-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            to="/explore"
            className="inline-flex items-center gap-2 text-[14px] font-semibold text-[#D89C42] hover:text-[#F5ECE0] transition-colors"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>Quay lại Khám phá</span>
          </Link>
          <Link
            to="/results"
            className="text-[13px] font-medium text-[#B4A796] hover:text-[#D89C42] underline underline-offset-4 transition-colors"
          >
            Xem lại kết quả Food Session
          </Link>
        </div>

        {/* Hero Summary Card */}
        <div className="bg-[#161310] border border-[#F5ECE0]/12 rounded-2xl overflow-hidden">
          <div className="grid grid-cols-1 md:grid-cols-12">
            <div className="md:col-span-5 relative bg-[#1B1713] border-b md:border-b-0 md:border-r border-[#F5ECE0]/10 aspect-[4/3] md:aspect-auto flex flex-col">
              <img
                src={previewPhoto}
                alt={`Ảnh minh họa mô phỏng của ${vendor.name}`}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover flex-1"
              />
              <div
                aria-hidden="true"
                className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[#0D0B09]/90 to-transparent"
              />
              <p className="absolute bottom-3 left-4 right-4 text-[11px] text-[#CFC4B4]">
                Ảnh minh họa mô phỏng · DỮ LIỆU DEMO
              </p>
            </div>

            <div className="md:col-span-7 p-6 sm:p-8 space-y-5">
              <div className="space-y-1.5">
                <p className="text-[12px] font-semibold uppercase tracking-[0.16em] text-[#D89C42]">
                  {getVendorTypeLabel(vendor.vendorType)} · Hồ sơ mẫu V3.0
                </p>
                <h1 className="font-display-preview text-[30px] sm:text-[38px] font-medium text-[#F5ECE0] leading-[1.12]">
                  {vendor.name}
                </h1>
                <div className="pt-1 flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#1E1914] border border-[#D89C42]/35 text-[12px] font-medium text-[#E6DDD0]">
                    <Clock className="w-3.5 h-3.5 text-[#D89C42]" aria-hidden="true" />
                    <span>{demoProfile.status.verifiedActivityLabel}</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#1E1914] border border-[#F5ECE0]/15 text-[12px] font-medium text-[#C8BBA8]">
                    <MapPin className="w-3.5 h-3.5 text-[#D89C42]" aria-hidden="true" />
                    <span>{demoProfile.location.precisionLabel}</span>
                  </span>
                  {demoLocalReports.length > 0 && (
                    <span
                      role="status"
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#D89C42]/15 border border-[#D89C42]/50 text-[12px] font-semibold text-[#F5ECE0]"
                    >
                      <AlertTriangle className="w-3.5 h-3.5 text-[#D89C42]" aria-hidden="true" />
                      <span>{demoProfile.status.communityReportLabel}</span>
                    </span>
                  )}
                </div>
              </div>

              <p className="text-[15px] text-[#C8BBA8] leading-[1.7]">{vendor.description}</p>

              <dl className="space-y-2.5 text-[14px] text-[#E6DDD0] pt-3 border-t border-[#F5ECE0]/10">
                <div className="flex items-start gap-2.5">
                  <MapPin className="w-4 h-4 text-[#D89C42] mt-0.5 shrink-0" aria-hidden="true" />
                  <dd>
                    {vendor.pointLabel} · ước tính ~{vendor.distanceMeters}m đường thẳng
                    {vendor.estimatedMinutes !== null ? ` (~${vendor.estimatedMinutes} phút)` : ''}
                  </dd>
                </div>
                <div className="flex items-start gap-2.5">
                  <Clock className="w-4 h-4 text-[#D89C42] mt-0.5 shrink-0" aria-hidden="true" />
                  <dd>
                    Lịch dự kiến: {vendor.scheduleSummary} (
                    <strong className="text-[#D89C42]">
                      {vendor.isScheduledOpenNow
                        ? 'Dự kiến đang bán theo lịch'
                        : 'Ngoài khung giờ dự kiến'}
                    </strong>
                    )
                  </dd>
                </div>
                <div className="text-[13px] text-[#9E9180]">
                  Hình thức phục vụ:{' '}
                  {[vendor.takeaway ? 'Mang đi' : null, vendor.dineIn ? 'Có chỗ ngồi lại' : null]
                    .filter(Boolean)
                    .join(' · ')}
                </div>
              </dl>

              {/* Primary Actions: Disabled Directions (D14) + Feedback + Report */}
              <div className="pt-4 border-t border-[#F5ECE0]/10 flex flex-wrap gap-2.5">
                <button
                  type="button"
                  disabled
                  title="Chế độ Demo sử dụng địa điểm mô phỏng nên chưa mở chỉ đường Google Maps."
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[44px] rounded-full bg-[#241F1A] border border-[#F5ECE0]/10 text-[#8E8272] text-[13px] font-semibold cursor-not-allowed whitespace-nowrap"
                >
                  <ExternalLink className="w-4 h-4" aria-hidden="true" />
                  <span>Chỉ đường chưa mở trong bản Demo</span>
                </button>

                <button
                  type="button"
                  onClick={() => setFeedbackOpen(true)}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 min-h-[44px] rounded-full bg-[#F5ECE0] text-[#0D0B09] text-[13px] font-semibold hover:bg-[#D89C42] transition-colors whitespace-nowrap cursor-pointer"
                >
                  <MessageSquare className="w-4 h-4" aria-hidden="true" />
                  <span>Gửi phản hồi</span>
                </button>

                <button
                  type="button"
                  onClick={() => setReportOpen(true)}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 min-h-[44px] rounded-full border border-[#E06B6B]/60 text-[#F29C9C] text-[13px] font-semibold hover:bg-[#9B2929]/20 transition-colors whitespace-nowrap cursor-pointer"
                >
                  <AlertTriangle className="w-4 h-4" aria-hidden="true" />
                  <span>Báo cáo vấn đề</span>
                </button>

                <ShareActionButton
                  path={`/vendors/${vendor.slug}`}
                  shareTitle={`${vendor.name} — GÓC ĂN NGON`}
                  shareText={`${vendor.name} (${vendor.pointLabel}) trên Góc Ăn Ngon.`}
                  label="Chia sẻ hồ sơ"
                  variant="outline"
                />
              </div>

              <div className="flex items-start gap-2 text-[12px] text-[#9E9180]">
                <Info className="w-4 h-4 text-[#D89C42] shrink-0 mt-0.5" aria-hidden="true" />
                <p>
                  Chỉ đường Google Maps thật chưa mở trong chế độ dữ liệu mô phỏng vì tọa độ mẫu không phải địa chỉ thực tế.
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Menu items with Ingredient Completeness & Cross-Contact Disclosure */}
        <section
          aria-labelledby="menu-heading"
          className="bg-[#161310] border border-[#F5ECE0]/12 rounded-2xl p-6 sm:p-8 space-y-5"
        >
          <div className="space-y-1.5">
            <h2
              id="menu-heading"
              className="font-display-preview text-[24px] sm:text-[28px] font-medium text-[#F5ECE0]"
            >
              Thực đơn mẫu &amp; Giá niêm yết
            </h2>
            <p className="text-[13px] text-[#9E9180]">
              Giá hiển thị là giá tham khảo từng món theo bộ dữ liệu mẫu; thông tin thành phần và nguy cơ nhiễm chéo được công bố minh bạch để bảo vệ người có dị ứng thực phẩm.
            </p>
          </div>

          <ul className="divide-y divide-[#F5ECE0]/10">
            {vendor.menuItems.map((item) => (
              <li key={item.id} className="py-4 space-y-2">
                <div className="flex items-baseline justify-between gap-4">
                  <div>
                    <p className="font-semibold text-[16px] text-[#F5ECE0]">{item.name}</p>
                    <p className="text-[12px] text-[#B4A796] mt-0.5">
                      {getCategoryLabel(item.category)}
                      {item.vegetarian === true
                        ? ' · Món chay'
                        : item.vegetarian === false
                        ? ' · Món mặn'
                        : ' · Chưa xác nhận chay/mặn'}
                    </p>
                  </div>
                  <p className="font-semibold text-[16px] text-[#D89C42] tabular-nums whitespace-nowrap">
                    {formatVnd(item.priceVnd)}
                  </p>
                </div>

                <div className="text-[13px] text-[#B4A796] space-y-1">
                  <p>
                    Thành phần ghi nhận:{' '}
                    <span className="text-[#E6DDD0]">
                      {item.ingredients.length > 0 ? item.ingredients.join(', ') : 'Chưa ghi nhận'}
                    </span>
                    {!item.ingredientsComplete && (
                      <span className="text-[#F29C9C] font-medium">
                        {' '}
                        · Danh sách thành phần chưa đầy đủ (tự động loại khi lọc dị ứng)
                      </span>
                    )}
                  </p>
                  {!item.crossContactKnown ? (
                    <p className="text-[#F29C9C] font-medium">
                      Lưu ý dị ứng: Chưa rõ khả năng nhiễm chéo dụng cụ/nguyên liệu — hệ thống sẽ fail-closed (loại trừ) khi bạn bật bộ lọc dị ứng.
                    </p>
                  ) : item.crossContactIngredients.length > 0 ? (
                    <p>
                      Nguy cơ nhiễm chéo ghi nhận: {item.crossContactIngredients.join(', ')}.
                    </p>
                  ) : (
                    <p>Chưa ghi nhận nguyên liệu nhiễm chéo phổ biến trong dữ liệu mẫu.</p>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </section>

        {/* Approved Story Card */}
        {vendor.approvedStory && (
          <section
            aria-labelledby="story-heading"
            className="bg-[#161310] border border-[#F5ECE0]/12 rounded-2xl p-6 sm:p-8 space-y-3"
          >
            <h2
              id="story-heading"
              className="text-[12px] font-semibold uppercase tracking-[0.16em] text-[#D89C42]"
            >
              Story Card (nội dung mẫu đã đồng thuận)
            </h2>
            <blockquote className="font-display-preview italic text-[22px] sm:text-[24px] text-[#F5ECE0] leading-[1.5]">
              “{vendor.approvedStory}”
            </blockquote>
          </section>
        )}

        {/* Field-by-field Provenance & Mandatory Safety Disclosure */}
        <section
          aria-labelledby="provenance-heading"
          className="bg-[#161310] border border-[#F5ECE0]/12 rounded-2xl p-6 sm:p-8 space-y-4 text-[14px]"
        >
          <div className="flex items-center gap-2.5">
            <FileCheck2 className="w-5 h-5 text-[#D89C42] shrink-0" aria-hidden="true" />
            <h2
              id="provenance-heading"
              className="font-display-preview text-[22px] font-medium text-[#F5ECE0]"
            >
              Nguồn thông tin, Ngày cập nhật &amp; Phạm vi ghi nhận
            </h2>
          </div>

          <p className="text-[#C8BBA8]">
            Nguồn chung: <strong className="text-[#F5ECE0]">{vendor.sourceLabel}</strong> · Cập nhật mẫu:{' '}
            <strong className="text-[#F5ECE0] tabular-nums">
              {formatVietnamDate(vendor.verifiedAt)}
            </strong>{' '}
            · Hạn hiệu lực xác nhận mẫu:{' '}
            <strong className="text-[#F5ECE0] tabular-nums">
              {formatVietnamDate(vendor.expiresAt)}
            </strong>
            .
          </p>

          {provenance && (
            <div className="overflow-x-auto bg-[#110E0B] border border-[#F5ECE0]/10 rounded-xl">
              <table className="w-full text-left text-[13px] border-collapse">
                <thead>
                  <tr className="border-b border-[#F5ECE0]/10 bg-[#1B1713] text-[#D89C42]">
                    <th className="py-3 px-4 font-semibold">Nhóm thông tin</th>
                    <th className="py-3 px-4 font-semibold">Nguồn ghi nhận</th>
                    <th className="py-3 px-4 font-semibold">Ngày khảo sát mẫu</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F5ECE0]/10 text-[#E6DDD0]">
                  {Object.entries(provenance.sourceByField).map(([field, source]) => (
                    <tr key={field}>
                      <td className="py-2.5 px-4 font-medium">
                        {PROVENANCE_FIELD_LABELS[field] ?? field}
                      </td>
                      <td className="py-2.5 px-4 text-[#C8BBA8]">
                        {SOURCE_VALUE_LABELS[source] ?? source}
                      </td>
                      <td className="py-2.5 px-4 tabular-nums text-[#9E9180]">
                        {formatVietnamDate(provenance.surveyAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <p className="text-[12px] text-[#9E9180] leading-[1.7]">
            <strong className="text-[#E6DDD0]">Tuyên bố minh bạch bắt buộc:</strong> Thông tin ghi nhận tại thời điểm khảo sát; không thay thế kiểm tra hoặc chứng nhận an toàn thực phẩm của cơ quan có thẩm quyền. Không có điểm chấm vệ sinh hay đánh giá sao công khai trên hồ sơ này.
          </p>
        </section>

        <PrototypeNoticeBanner
          theme="dark"
          contextNote="Biểu mẫu Phản hồi và Báo cáo vấn đề trên trang này hoạt động đầy đủ cùng hướng dẫn y tế khẩn cấp 115; báo cáo gửi từ bản Demo được chuyển tới hàng đợi kiểm duyệt nội bộ cục bộ."
        />

        <FeedbackDialog
          isOpen={feedbackOpen}
          onClose={() => setFeedbackOpen(false)}
          vendorId={vendor.id}
          vendorName={vendor.name}
        />
        <ReportDialog
          isOpen={reportOpen}
          onClose={() => setReportOpen(false)}
          vendorId={vendor.id}
          vendorName={vendor.name}
          onSubmitted={() => setDemoReportTick((t) => t + 1)}
        />
      </article>
    </div>
  );
}
