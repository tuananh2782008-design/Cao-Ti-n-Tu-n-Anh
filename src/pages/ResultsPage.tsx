import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Car,
  CheckCircle2,
  Clock,
  Compass,
  Info,
  MapPin,
  RefreshCw,
  Scale,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react';
import { ImpressionTracker } from '../components/ImpressionTracker';
import { PrototypeNoticeBanner } from '../components/PrototypeNoticeBanner';
import { RevealOnScroll } from '../components/RevealOnScroll';
import { ShareActionButton } from '../components/ShareActionButton';
import {
  LocationConfidenceBadge,
  VendorNavigationAction,
} from '../components/VendorNavigationAction';
import {
  CATEGORY_TREE,
  getCategoryLabelById,
  getLocationTypeLabel,
} from '../lib/binh-thanh-catalog';
import {
  useActiveCatalogPlaces,
  useActiveExposureProvider,
  useInternalPreview,
} from '../lib/internal-preview-context';
import {
  INITIAL_BT_SESSION_CRITERIA,
  createSessionSeed,
  getBinhThanhZoneById,
  loadBtFoodSession,
  saveBtFoodSession,
  type PersistedBtFoodSession,
} from '../lib/binh-thanh-map';
import { formatVnd } from '../lib/eligibility';
import { runFairFoodSession } from '../lib/fair-discovery-engine';
import {
  createBinhThanhCandidateProvider,
  type ZeroResultSuggestion,
} from '../lib/food-session-engine';
import { getBinhThanhCategoryPhoto } from '../lib/preview-media';
import {
  parseFoodSessionDeepLink,
  serializeFoodSessionDeepLink,
} from '../lib/share-deeplink';
import {
  getViewportBucket,
  registerAnalyticsSession,
  trackAnalyticsEvent,
} from '../lib/analytics-client';

export function ResultsPage() {
  const location = useLocation();
  const { isInternalPreview, adminToken } = useInternalPreview();
  const allPlaces = useActiveCatalogPlaces();
  const vendorProvider = useMemo(
    () => createBinhThanhCandidateProvider(allPlaces),
    [allPlaces]
  );
  const exposureProvider = useActiveExposureProvider();

  const [session, setSession] = useState<PersistedBtFoodSession>(() => {
    const deepLink = parseFoodSessionDeepLink(location.search);
    if (deepLink.hasParams) {
      const fromUrl: PersistedBtFoodSession = {
        sessionId: createSessionSeed('bt-url'),
        criteria: deepLink.criteria,
        createdAt: new Date().toISOString(),
      };
      if (!isInternalPreview) saveBtFoodSession(fromUrl);
      return fromUrl;
    }
    const existing = isInternalPreview ? null : loadBtFoodSession();
    if (existing) return existing;
    const fresh: PersistedBtFoodSession = {
      sessionId: createSessionSeed('bt-fs'),
      criteria: INITIAL_BT_SESSION_CRITERIA,
      createdAt: new Date().toISOString(),
    };
    if (!isInternalPreview) saveBtFoodSession(fresh);
    return fresh;
  });

  const fairResult = useMemo(
    () =>
      runFairFoodSession(
        { ...session.criteria, sessionSeed: session.sessionId },
        { vendorProvider, exposureProvider }
      ),
    [exposureProvider, session, vendorProvider]
  );
  const engineResult = fairResult.phase2;

  const eligibleCount = fairResult.eligiblePool.length;
  const results = fairResult.recommendations;

  useEffect(() => {
    const catalogMode = isInternalPreview ? 'internal_preview' : 'public_demo';
    const tokenForReq = isInternalPreview ? adminToken : null;
    const eligibleVendorIds = fairResult.eligiblePool.map((e) => e.record.vendorId);
    const generatedVendorIds = results.map((r) => r.record.vendorId);
    const sessionStatus =
      engineResult.status === 'validation_error'
        ? 'failed'
        : results.length > 0
        ? 'ok'
        : 'empty';
    const createdMs = Date.parse(session.createdAt);
    const searchToResultMs = Number.isFinite(createdMs)
      ? Math.max(0, Math.min(300000, Date.now() - createdMs))
      : null;

    let cancelled = false;
    void (async () => {
      await registerAnalyticsSession({
        sessionId: session.sessionId,
        catalogMode,
        discoveryMethod: 'food_session',
        status: sessionStatus,
        eligibleVendorIds,
        generatedVendorIds,
        filters: {
          category: session.criteria.category,
          subcategory: session.criteria.subcategory ?? 'all',
          maxPriceVnd: session.criteria.maxPriceVnd,
          zoneId: session.criteria.zoneId,
          locationType: session.criteria.locationType,
          taste: session.criteria.taste,
          vegetarianOnly: session.criteria.vegetarianOnly,
          wideParkingOnly: session.criteria.wideParkingOnly,
          mustTryOnly: session.criteria.mustTryOnly,
        },
        processingMs: null,
        searchToResultMs,
        adminToken: tokenForReq,
      });
      if (cancelled) return;

      await trackAnalyticsEvent({
        eventType: 'food_session_submitted',
        catalogMode,
        discoveryMethod: 'food_session',
        sessionId: session.sessionId,
        idempotencyKey: `fs_sub:${session.sessionId}`,
        metadata: {
          eligible_count: eligibleCount,
          result_count: results.length,
          category_id: session.criteria.category,
          zone_code: session.criteria.zoneId,
          viewport_bucket: getViewportBucket(),
        },
        adminToken: tokenForReq,
      });

      await trackAnalyticsEvent({
        eventType: results.length > 0 ? 'results_presented' : 'food_session_empty',
        catalogMode,
        discoveryMethod: 'food_session',
        sessionId: session.sessionId,
        idempotencyKey: `fs_res:${session.sessionId}:${results.length}`,
        metadata: {
          eligible_count: eligibleCount,
          result_count: results.length,
          category_id: session.criteria.category,
          zone_code: session.criteria.zoneId,
        },
        adminToken: tokenForReq,
      });
    })();

    return () => {
      cancelled = true;
    };
  }, [
    session.sessionId,
    session.createdAt,
    session.criteria,
    isInternalPreview,
    adminToken,
    eligibleCount,
    results,
    fairResult.eligiblePool,
    engineResult.status,
  ]);

  const shareResultsPath = useMemo(
    () => serializeFoodSessionDeepLink(session.criteria),
    [session.criteria]
  );

  const handleRotateSession = () => {
    const next: PersistedBtFoodSession = {
      ...session,
      sessionId: createSessionSeed('bt-fs'),
      createdAt: new Date().toISOString(),
    };
    if (!isInternalPreview) saveBtFoodSession(next);
    setSession(next);
  };

  const handleApplyZeroResultSuggestion = (suggestion: ZeroResultSuggestion) => {
    const next: PersistedBtFoodSession = {
      sessionId: createSessionSeed('bt-adj'),
      criteria: { ...session.criteria, ...suggestion.patch },
      createdAt: new Date().toISOString(),
    };
    if (!isInternalPreview) saveBtFoodSession(next);
    setSession(next);
  };

  const { criteria } = session;
  const hardSummary: string[] = [];
  if (criteria.category !== 'all') {
    hardSummary.push(`Nhóm món: ${getCategoryLabelById(criteria.category)}`);
  }
  if (criteria.subcategory && criteria.subcategory !== 'all') {
    const subLabel = CATEGORY_TREE.flatMap((c) => c.subcategories).find(
      (s) => s.id === criteria.subcategory
    )?.label;
    if (subLabel) {
      hardSummary.push(`Nhóm con: ${subLabel}`);
    }
  }
  if (criteria.vegetarianOnly) {
    hardSummary.push('Chỉ quán chay');
  }
  if (criteria.maxPriceVnd !== null) {
    hardSummary.push(`Giá ≤ ${formatVnd(criteria.maxPriceVnd)}`);
  }
  if (criteria.zoneId !== 'all') {
    hardSummary.push(`Khu vực: ${getBinhThanhZoneById(criteria.zoneId).shortLabel}`);
  }
  if (criteria.locationType !== 'all') {
    hardSummary.push(getLocationTypeLabel(criteria.locationType));
  }
  if (criteria.wideParkingOnly) {
    hardSummary.push('Chỗ đỗ xe rộng');
  }
  if (criteria.mustTryOnly) {
    hardSummary.push('Có món Must-try');
  }

  const softSummary: string[] = [];
  if (criteria.taste !== 'all') {
    softSummary.push(`Khẩu vị ưu tiên: ${criteria.taste}`);
  }
  if (criteria.zoneId === 'all' || criteria.zoneId === 'ftu_d5_d2') {
    softSummary.push('Ưu tiên cụm gần FTU CSII (D5/D2)');
  }

  return (
    <div className="bg-[#0D0B09] text-[#F5ECE0]">
      <section className="max-w-[1160px] mx-auto px-5 sm:px-8 py-12 sm:py-16 space-y-8">
        {/* Header */}
        <RevealOnScroll variant="heading">
          <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-5 border-b border-[#F5ECE0]/10 pb-7">
            <div className="space-y-3 max-w-2xl">
              <p className="text-[12px] font-semibold uppercase tracking-[0.2em] text-[#D89C42]">
                Food Session Engine · Tối đa 5 quán Bình Thạnh khác nhau
              </p>
              <h1 className="font-display-preview text-[34px] sm:text-[46px] font-medium leading-[1.08] tracking-[-0.015em] text-[#F5ECE0]">
                {engineResult.status === 'validation_error' ? (
                  'Tham số lọc chưa hợp lệ.'
                ) : results.length > 0 ? (
                  <>
                    Gợi ý{' '}
                    <em className="italic font-normal text-[#D89C42]">
                      {results.length} quán hợp gu
                    </em>{' '}
                    cho phiên này.
                  </>
                ) : (
                  'Không tìm thấy quán khớp toàn bộ tiêu chí cứng.'
                )}
              </h1>
              <p className="text-[15px] text-[#C8BBA8] leading-[1.7]">
                Tìm thấy{' '}
                <strong className="text-[#D89C42] tabular-nums">{eligibleCount}</strong> /{' '}
                {engineResult.meta.totalProviderRecords} quán Bình Thạnh đạt đủ điều kiện cứng (giữ trọn tập ứng viên cho Fair Discovery) và hiển thị{' '}
                <strong className="text-[#F5ECE0] tabular-nums">{results.length}</strong> gợi ý công bằng (giới hạn tối đa 5 quán/phiên theo V3.0).
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <Link
                to="/food-session"
                className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[44px] rounded-full border border-[#F5ECE0]/25 text-[#F5ECE0] text-[14px] font-semibold hover:border-[#D89C42] hover:text-[#D89C42] transition-colors whitespace-nowrap"
              >
                <SlidersHorizontal className="w-4 h-4" aria-hidden="true" />
                <span>Điều chỉnh bộ lọc</span>
              </Link>
              <button
                type="button"
                onClick={handleRotateSession}
                className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[44px] rounded-full bg-[#161310] border border-[#D89C42]/50 text-[#D89C42] text-[14px] font-semibold hover:bg-[#D89C42] hover:text-[#0D0B09] transition-colors whitespace-nowrap cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" aria-hidden="true" />
                <span>Thử phiên xoay vòng mới</span>
              </button>
              <ShareActionButton
                path={shareResultsPath}
                shareTitle="GÓC ĂN NGON — Gợi ý Food Session Bình Thạnh"
                shareText={`Xem gợi ý ${results.length} quán hợp gu tại Bình Thạnh.`}
                label="Chia sẻ kết quả"
                variant="subtle"
              />
            </div>
          </div>
        </RevealOnScroll>

        {/* Active Constraints Strip (Hard vs Soft clearly separated) */}
        <div className="bg-[#161310] border border-[#F5ECE0]/12 rounded-xl px-5 py-4 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 text-[13px]">
          <div className="space-y-2.5 min-w-0">
            <div className="space-y-0.5">
              <p className="font-semibold text-[#D89C42] uppercase tracking-[0.12em] text-[11px]">
                Điều kiện cứng (Hard Constraints — không tự động nới lỏng)
              </p>
              <p className="text-[#E6DDD0]">
                {hardSummary.length > 0
                  ? hardSummary.join(' · ')
                  : `Toàn bộ ${engineResult.meta.totalProviderRecords} quán Bình Thạnh · Chưa đặt giới hạn bắt buộc`}
              </p>
            </div>
            <div className="space-y-0.5 pt-2 border-t border-[#F5ECE0]/8">
              <p className="font-semibold text-[#B4A796] uppercase tracking-[0.12em] text-[11px]">
                Tiêu chí ưu tiên (Soft Preferences — chấm điểm phù hợp, không loại quán hợp lệ)
              </p>
              <p className="text-[#C8BBA8]">
                {softSummary.length > 0
                  ? softSummary.join(' · ')
                  : 'Cân bằng theo độ cụ thể món ăn, khoảng giá và mức thuận tiện'}
              </p>
            </div>
          </div>
          <span className="text-[12px] text-[#9E9180] tabular-nums whitespace-nowrap shrink-0">
            Mã phiên: {session.sessionId}
          </span>
        </div>

        {/* Validation Warning Banner (e.g., vegetarian + non-veg category) */}
        {engineResult.validation.normalized.warnings.length > 0 && (
          <div
            role="status"
            className="bg-[#241B10] border border-[#D89C42]/45 rounded-xl px-5 py-3.5 flex items-start gap-3 text-[13px] text-[#F5ECE0]"
          >
            <AlertTriangle className="w-4 h-4 text-[#D89C42] shrink-0 mt-0.5" aria-hidden="true" />
            <div className="space-y-1">
              {engineResult.validation.normalized.warnings.map((w) => (
                <p key={w}>{w}</p>
              ))}
            </div>
          </div>
        )}

        {/* Validation Error / Strict Zero-Result / Results List */}
        {engineResult.status === 'validation_error' ? (
          <div
            role="alert"
            className="bg-[#161310] border border-[#E06B6B]/40 rounded-2xl p-8 sm:p-10 space-y-4"
          >
            <h2 className="font-display-preview text-[26px] text-[#F5ECE0]">
              Dữ liệu bộ lọc đầu vào không hợp lệ
            </h2>
            <ul className="space-y-1.5 text-[14px] text-[#FFB4B4] list-disc pl-5">
              {engineResult.validation.issues.map((issue) => (
                <li key={`${issue.field}-${issue.code}`}>{issue.message}</li>
              ))}
            </ul>
            <div className="pt-2">
              <Link
                to="/food-session"
                className="inline-flex items-center gap-2 px-6 py-3 min-h-[44px] rounded-full bg-[#F5ECE0] text-[#0D0B09] text-[14px] font-semibold hover:bg-[#D89C42] transition-colors"
              >
                <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                <span>Quay lại chỉnh bộ lọc</span>
              </Link>
            </div>
          </div>
        ) : results.length === 0 ? (
          <div
            data-testid="zero-results-panel"
            className="bg-[#161310] border border-[#F5ECE0]/12 rounded-2xl p-8 sm:p-10 space-y-6"
          >
            <div className="space-y-2.5">
              <h2 className="font-display-preview text-[26px] text-[#F5ECE0]">
                Chưa có quán Bình Thạnh nào đáp ứng trọn vẹn tổ hợp điều kiện cứng này
              </h2>
              <p className="text-[15px] text-[#B4A796] leading-[1.7] max-w-2xl">
                GÓC ĂN NGON không tự ý bỏ qua giới hạn ngân sách, khu vực hay chế độ ăn bạn đặt. Bạn có thể tự chọn một điều chỉnh khả thi bên dưới — hệ thống chỉ thay đổi tiêu chí sau khi bạn đồng ý.
              </p>
              {criteria.vegetarianOnly && (
                <p className="text-[13px] text-[#D89C42] font-medium">
                  Chế độ &ldquo;Chỉ quán chay&rdquo; luôn được giữ nguyên tuyệt đối — hệ thống không bao giờ đề xuất bỏ điều kiện ăn chay.
                </p>
              )}
            </div>

            {engineResult.zeroResultSuggestions.length > 0 && (
              <div className="space-y-3 pt-4 border-t border-[#F5ECE0]/10">
                <p className="text-[12px] font-semibold uppercase tracking-[0.14em] text-[#D89C42]">
                  Gợi ý điều chỉnh khả thi (tính trực tiếp trên dữ liệu hiện có)
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {engineResult.zeroResultSuggestions.map((suggestion) => (
                    <button
                      key={suggestion.id}
                      type="button"
                      data-testid={`zero-suggestion-${suggestion.id}`}
                      onClick={() => handleApplyZeroResultSuggestion(suggestion)}
                      className="text-left p-4 rounded-xl border border-[#D89C42]/40 bg-[#110E0B] hover:border-[#D89C42] hover:bg-[#D89C42]/10 transition-colors cursor-pointer space-y-1"
                    >
                      <span className="block text-[14px] font-semibold text-[#F5ECE0]">
                        {suggestion.actionLabel}
                      </span>
                      <span className="block text-[12px] text-[#9E9180] leading-relaxed">
                        {suggestion.rationale}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="pt-2 flex flex-wrap gap-3">
              <Link
                to="/food-session"
                className="inline-flex items-center gap-2 px-6 py-3 min-h-[44px] rounded-full bg-[#F5ECE0] text-[#0D0B09] text-[14px] font-semibold hover:bg-[#D89C42] transition-colors"
              >
                <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                <span>Quay lại chỉnh bộ lọc</span>
              </Link>
              <Link
                to="/explore#map"
                className="inline-flex items-center px-6 py-3 min-h-[44px] rounded-full border border-[#F5ECE0]/25 text-[#F5ECE0] text-[14px] font-semibold hover:border-[#D89C42] hover:text-[#D89C42] transition-colors"
              >
                Mở Bản đồ Bình Thạnh
              </Link>
            </div>
          </div>
        ) : (
          <ol
            key={session.sessionId}
            aria-label="Danh sách tối đa 5 quán Bình Thạnh được đề xuất"
            className="space-y-5 motion-filter-settle"
          >
            {results.map((entry, idx) => {
              const { record, relevance, explanation } = entry;
              const { place, zone, priceUnit } = record;
              const photo = getBinhThanhCategoryPhoto(place.photoKey);
              return (
                <ImpressionTracker
                  as="li"
                  key={record.vendorId}
                  sessionId={session.sessionId}
                  mode="food"
                  vendorId={record.vendorId}
                  rank={entry.rank}
                  relevanceScore={relevance.totalScore}
                  exposureProvider={exposureProvider}
                  testId={`result-card-${idx + 1}`}
                  className="group bg-[#161310] border border-[#F5ECE0]/12 hover:border-[#D89C42]/50 rounded-2xl overflow-hidden transition-colors"
                >
                  <div className="grid grid-cols-1 md:grid-cols-12">
                    <div className="md:col-span-4 relative aspect-[16/10] md:aspect-auto bg-[#1B1713] overflow-hidden">
                      <img
                        src={photo}
                        alt={`Ảnh minh họa nhóm món cho ${place.name}`}
                        referrerPolicy="no-referrer"
                        onError={(e) => {
                          e.currentTarget.src = '/images/demo/v01.svg';
                        }}
                        className="w-full h-full object-cover motion-media-zoom"
                      />
                      <span className="absolute top-3 left-3 px-3 py-1 rounded-full bg-[#0D0B09]/85 border border-[#D89C42]/50 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#D89C42] tabular-nums">
                        Gợi ý #0{idx + 1}
                      </span>
                    </div>

                    <div className="md:col-span-8 p-6 sm:p-7 flex flex-col justify-between gap-4">
                      <div className="space-y-3">
                        <div className="flex flex-wrap items-baseline justify-between gap-3">
                          <p className="text-[12px] font-semibold uppercase tracking-[0.14em] text-[#D89C42]">
                            {place.categories.map((c) => getCategoryLabelById(c)).join(' · ')} ·{' '}
                            {zone.shortLabel}
                          </p>
                          <p className="text-[17px] sm:text-[18px] font-semibold text-[#D89C42] tabular-nums whitespace-nowrap">
                            {place.priceText}{' '}
                            <span className="text-[12px] font-normal text-[#9E9180]">
                              / {priceUnit.shortUnit}
                            </span>
                          </p>
                        </div>

                        <div>
                          <h2 className="font-display-preview text-[24px] sm:text-[28px] font-medium text-[#F5ECE0] leading-tight">
                            <Link
                              to={`/vendors/${place.slug}`}
                              onClick={() => {
                                exposureProvider.recordEvent({
                                  sessionId: session.sessionId,
                                  mode: 'food',
                                  vendorId: record.vendorId,
                                  type: 'profile_view',
                                  rank: entry.rank,
                                  relevanceScore: relevance.totalScore,
                                });
                                void trackAnalyticsEvent({
                                  eventType: 'vendor_profile_opened',
                                  catalogMode: isInternalPreview ? 'internal_preview' : 'public_demo',
                                  discoveryMethod: 'food_session',
                                  sessionId: session.sessionId,
                                  vendorId: record.vendorId,
                                  metadata: {
                                    rank: entry.rank,
                                    source_surface: 'results_title',
                                    category_id: place.categories[0] ?? 'unknown',
                                    zone_code: zone.id,
                                  },
                                  adminToken: isInternalPreview ? adminToken : null,
                                });
                              }}
                              className="hover:text-[#D89C42] transition-colors"
                            >
                              {place.name}
                            </Link>
                          </h2>
                          {place.mustTry ? (
                            <p className="text-[14px] text-[#E6DDD0] mt-1">
                              <Sparkles
                                className="w-3.5 h-3.5 text-[#D89C42] inline mr-1.5"
                                aria-hidden="true"
                              />
                              <strong className="text-[#D89C42] font-medium">Must-try:</strong>{' '}
                              {place.mustTry}
                              <span className="text-[#9E9180]"> · {place.mainDishes}</span>
                            </p>
                          ) : (
                            <p className="text-[14px] text-[#C8BBA8] mt-1">{place.mainDishes}</p>
                          )}
                        </div>

                        <dl className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-[13px] text-[#B4A796]">
                          <div className="flex items-start gap-1.5">
                            <MapPin
                              className="w-4 h-4 text-[#D89C42] shrink-0 mt-0.5"
                              aria-hidden="true"
                            />
                            <dd>
                              {place.address} · {getLocationTypeLabel(place.locationType)}
                              {isInternalPreview && place.locationEnrichment && (
                                <span className="block mt-1">
                                  <LocationConfidenceBadge
                                    level={place.locationEnrichment.locationMatchLevel}
                                    compact
                                    isDuplicateReview={place.locationEnrichment.isDuplicateReview}
                                    hasMapPin={place.locationEnrichment.mapDisplayAllowed}
                                  />
                                </span>
                              )}
                            </dd>
                          </div>
                          <div className="flex items-start gap-1.5">
                            <Car
                              className="w-4 h-4 text-[#D89C42] shrink-0 mt-0.5"
                              aria-hidden="true"
                            />
                            <dd>
                              Đỗ xe {place.parking} · Khẩu vị {place.taste}
                            </dd>
                          </div>
                        </dl>

                        {/* Explanation Engine Reasons (Data-grounded, zero hype) */}
                        <div className="pt-3 border-t border-[#F5ECE0]/10 space-y-2">
                          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#D89C42]">
                            Lý do đề xuất (dựa trên dữ liệu thực tế)
                          </p>
                          <ul className="space-y-1 text-[12.5px] text-[#D5C9B8]">
                            {explanation.reasons.slice(0, 4).map((reason) => (
                              <li key={reason} className="flex items-start gap-2">
                                <CheckCircle2
                                  className="w-3.5 h-3.5 text-[#D89C42] shrink-0 mt-0.5"
                                  aria-hidden="true"
                                />
                                <span>{reason}</span>
                              </li>
                            ))}
                          </ul>
                          <p className="text-[11.5px] text-[#9E9180] flex items-start gap-1.5 pt-1">
                            <Clock
                              className="w-3.5 h-3.5 text-[#9E9180] shrink-0 mt-0.5"
                              aria-hidden="true"
                            />
                            <span>{explanation.scheduleTransparencyNote}</span>
                          </p>
                        </div>

                        {/* Transparent Fit Summary (no internal Exposure telemetry leaked as quality score) */}
                        <p className="pt-2.5 border-t border-[#F5ECE0]/10 text-[12px] text-[#9E9180] flex items-start gap-1.5 tabular-nums">
                          <Scale
                            className="w-3.5 h-3.5 text-[#D89C42] shrink-0 mt-0.5"
                            aria-hidden="true"
                          />
                          <span>
                            Độ khớp tiêu chí:{' '}
                            <strong className="text-[#E6DDD0]">
                              {relevance.totalScore}/100
                            </strong>{' '}
                            · Xoay vòng công bằng trong nhóm cùng độ khớp (không quảng cáo trả tiền).
                          </span>
                        </p>
                      </div>

                      <div className="pt-3 border-t border-[#F5ECE0]/10 flex flex-wrap items-center justify-between gap-3">
                        <span className="text-[12px] text-[#9E9180]">
                          {zone.distanceBand} · {priceUnit.label}
                        </span>
                        <div className="flex flex-wrap items-center gap-2">
                          <VendorNavigationAction
                            place={place}
                            compact
                            testIdPrefix={`results-gmaps-${place.id}`}
                            analyticsContext={{
                              discoveryMethod: 'food_session',
                              sessionId: session.sessionId,
                              surface: 'results_card',
                            }}
                          />
                          <Link
                            to={`/explore?zone=${zone.id}#map`}
                            onClick={() =>
                              exposureProvider.recordEvent({
                                sessionId: session.sessionId,
                                mode: 'food',
                                vendorId: record.vendorId,
                                type: 'direction_click',
                                rank: entry.rank,
                                relevanceScore: relevance.totalScore,
                              })
                            }
                            className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[42px] rounded-full border border-[#F5ECE0]/20 text-[#E6DDD0] text-[13px] font-semibold hover:border-[#D89C42] hover:text-[#D89C42] transition-colors whitespace-nowrap"
                          >
                            <Compass className="w-3.5 h-3.5 text-[#D89C42]" aria-hidden="true" />
                            <span>Xem vị trí</span>
                          </Link>
                          <ShareActionButton
                            path={`/vendors/${place.slug}`}
                            shareTitle={`${place.name} — GÓC ĂN NGON`}
                            shareText={`${place.name} (${place.priceText}) tại ${place.address}`}
                            label="Chia sẻ"
                            ariaLabel={`Chia sẻ quán ${place.name}`}
                            variant="subtle"
                          />
                          <Link
                            to={`/vendors/${place.slug}`}
                            onClick={() => {
                              exposureProvider.recordEvent({
                                sessionId: session.sessionId,
                                mode: 'food',
                                vendorId: record.vendorId,
                                type: 'profile_view',
                                rank: entry.rank,
                                relevanceScore: relevance.totalScore,
                              });
                              void trackAnalyticsEvent({
                                eventType: 'vendor_profile_opened',
                                catalogMode: isInternalPreview ? 'internal_preview' : 'public_demo',
                                discoveryMethod: 'food_session',
                                sessionId: session.sessionId,
                                vendorId: record.vendorId,
                                metadata: {
                                  rank: entry.rank,
                                  source_surface: 'results_cta',
                                  category_id: place.categories[0] ?? 'unknown',
                                  zone_code: zone.id,
                                },
                                adminToken: isInternalPreview ? adminToken : null,
                              });
                            }}
                            className="inline-flex items-center gap-2 px-5 py-2 min-h-[42px] rounded-full bg-[#F5ECE0] text-[#0D0B09] text-[13px] font-semibold hover:bg-[#D89C42] transition-colors whitespace-nowrap"
                          >
                            <span>Xem hồ sơ chi tiết</span>
                            <ArrowRight className="w-4 h-4" aria-hidden="true" />
                          </Link>
                        </div>
                      </div>
                    </div>
                  </div>
                </ImpressionTracker>
              );
            })}
          </ol>
        )}

        {/* Fair Discovery Note + Surprise CTA */}
        <div className="bg-[#161310] border border-[#F5ECE0]/12 rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-start gap-3 text-[13px] sm:text-[14px] text-[#C8BBA8]">
            <Info className="w-4 h-4 text-[#D89C42] shrink-0 mt-0.5" aria-hidden="true" />
            <p className="leading-[1.65]">
              Không điểm sao công khai, không quảng cáo trả tiền. Fair Discovery Engine (Phase 3) bảo toàn toàn bộ{' '}
              <strong className="text-[#F5ECE0] tabular-nums">{eligibleCount}</strong> quán đủ điều kiện cứng, bảo vệ nhóm độ khớp cao (biên 10 điểm) rồi phân bổ lượt hiển thị công bằng bằng{' '}
              <code className="font-mono text-[12px] bg-[#0D0B09] text-[#D89C42] px-1.5 py-0.5 rounded border border-[#F5ECE0]/15">
                E = (I + 2) / (N + 4)
              </code>{' '}
              trước khi chọn tối đa 5 quán.
            </p>
          </div>
          <Link
            to="/surprise"
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[44px] rounded-full bg-[#D89C42] text-[#0D0B09] text-[14px] font-semibold hover:bg-[#F5ECE0] transition-colors whitespace-nowrap shrink-0 self-start sm:self-center"
          >
            <Sparkles className="w-4 h-4" aria-hidden="true" />
            <span>Thử Surprise Me!</span>
          </Link>
        </div>

        <PrototypeNoticeBanner
          theme="dark"
          contextNote={
            isInternalPreview
              ? `Chế độ xem nội bộ: Fair Discovery Engine đang chạy trên ${allPlaces.length} hồ sơ ứng viên chưa xác minh thực địa. Lịch sử Exposure nội bộ tách biệt hoàn toàn trong bộ nhớ tạm và không ghi vào Public Demo hay Real Pilot.`
              : `Kết quả Fair Discovery Engine vận hành trên ${allPlaces.length} địa điểm mô phỏng Bình Thạnh (Public Demo Mode, chưa phải dữ liệu người bán thật). Lịch sử Exposure (N/I) được lưu cục bộ trên trình duyệt này qua localStorage.`
          }
        />
      </section>
    </div>
  );
}
