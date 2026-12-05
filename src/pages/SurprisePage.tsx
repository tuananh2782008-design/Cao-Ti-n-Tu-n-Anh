import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Car,
  CheckCircle2,
  Clock,
  MapPin,
  RotateCcw,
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
  type BinhThanhPlace,
  type Level1CategoryId,
} from '../lib/binh-thanh-catalog';
import {
  useActiveCatalogPlaces,
  useActiveExposureProvider,
  useInternalPreview,
} from '../lib/internal-preview-context';
import {
  BINH_THANH_MAP_ZONES,
  INITIAL_BT_SESSION_CRITERIA,
  createSessionSeed,
  getBinhThanhZone,
  loadBtSurpriseSession,
  saveBtSurpriseSession,
  type BinhThanhSessionCriteria,
  type BinhThanhZoneId,
  type PersistedBtSurpriseSession,
} from '../lib/binh-thanh-map';
import {
  runSurpriseMeReveal,
  SURPRISE_MAX_REVEALS,
} from '../lib/fair-discovery-engine';
import {
  createBinhThanhCandidateProvider,
  generateRecommendationExplanation,
  runFoodSessionEngine,
  type ZeroResultSuggestion,
} from '../lib/food-session-engine';
import { getBinhThanhCategoryPhoto } from '../lib/preview-media';
import { inferPriceUnit } from '../lib/share-deeplink';
import {
  getOrCreateAnonymousJourneyId,
  getViewportBucket,
  registerAnalyticsSession,
  trackAnalyticsEvent,
} from '../lib/analytics-client';

const MAX_REVEALS = SURPRISE_MAX_REVEALS;

export function SurprisePage() {
  const { isInternalPreview, adminToken } = useInternalPreview();
  const allPlaces = useActiveCatalogPlaces();
  const vendorProvider = useMemo(
    () => createBinhThanhCandidateProvider(allPlaces),
    [allPlaces]
  );
  const exposureProvider = useActiveExposureProvider();
  const placeById = useMemo(
    () => new Map<string, BinhThanhPlace>(allPlaces.map((p) => [p.id, p])),
    [allPlaces]
  );

  // Guard against rapid double clicks consuming multiple rerolls in the same tick
  const revealLockRef = useRef(false);

  const [session, setSession] = useState<PersistedBtSurpriseSession | null>(() =>
    isInternalPreview ? null : loadBtSurpriseSession()
  );
  const [criteria, setCriteria] = useState<BinhThanhSessionCriteria>(() => {
    const saved = isInternalPreview ? null : loadBtSurpriseSession();
    return saved?.criteria ?? INITIAL_BT_SESSION_CRITERIA;
  });

  useEffect(() => {
    const catalogMode = isInternalPreview ? 'internal_preview' : 'public_demo';
    const journeyId = getOrCreateAnonymousJourneyId();
    void trackAnalyticsEvent({
      eventType: 'surprise_entered',
      catalogMode,
      discoveryMethod: 'surprise_me',
      idempotencyKey: `surp_entered:${journeyId}:${catalogMode}`,
      metadata: {
        viewport_bucket: getViewportBucket(),
        route_path: '/surprise',
      },
      adminToken: isInternalPreview ? adminToken : null,
    });
  }, [isInternalPreview, adminToken]);

  // Compute full eligible pool via Phase 2 Engine (shared Eligibility + Hard Constraints + Relevance)
  const poolPreview = useMemo(
    () => runFoodSessionEngine(criteria, vendorProvider, 5),
    [criteria, vendorProvider]
  );
  const eligibleCandidates = poolPreview.eligiblePool;

  const revealPlaces = useMemo(
    () =>
      (session?.revealIds ?? [])
        .map((id) => placeById.get(id))
        .filter((p): p is BinhThanhPlace => Boolean(p)),
    [session, placeById]
  );

  const latestPlace =
    revealPlaces.length > 0 ? revealPlaces[revealPlaces.length - 1] : null;
  const remainingRerolls = Math.max(0, MAX_REVEALS - revealPlaces.length);
  const seenSet = useMemo(() => new Set(session?.revealIds ?? []), [session]);
  const unseenCount = useMemo(
    () =>
      eligibleCandidates.filter((c) => !seenSet.has(c.record.vendorId)).length,
    [eligibleCandidates, seenSet]
  );
  const canRevealMore = revealPlaces.length < MAX_REVEALS && unseenCount > 0;

  const updateCriteria = (patch: Partial<BinhThanhSessionCriteria>) => {
    const next = { ...criteria, ...patch };
    setCriteria(next);
    // Changing hard constraints starts a fresh Surprise session cleanly
    saveBtSurpriseSession(null);
    setSession(null);
  };

  const handleApplyZeroSuggestion = (suggestion: ZeroResultSuggestion) => {
    updateCriteria(suggestion.patch);
  };

  const handleRevealOrReroll = () => {
    if (revealLockRef.current || !canRevealMore) return;
    revealLockRef.current = true;

    try {
      const activeSessionId = session?.sessionId ?? createSessionSeed('bt-surp');
      const seenIds = session?.revealIds ?? [];
      const result = runSurpriseMeReveal(
        { ...criteria, sessionSeed: activeSessionId },
        seenIds,
        { vendorProvider, exposureProvider }
      );

      if (result.status !== 'revealed' || !result.picked) return;

      const nextReveals = result.seenVendorIds.slice(0, MAX_REVEALS);
      const nextSession: PersistedBtSurpriseSession = {
        sessionId: activeSessionId,
        criteria,
        revealIds: nextReveals,
        createdAt: session?.createdAt ?? new Date().toISOString(),
      };
      if (!isInternalPreview) {
        saveBtSurpriseSession(nextSession);
      }
      setSession(nextSession);

      // Authoritative backend session & event analytics (non-blocking)
      const catalogMode = isInternalPreview ? 'internal_preview' : 'public_demo';
      const tokenForReq = isInternalPreview ? adminToken : null;
      const revealNumber = nextReveals.length;
      const pickedId = result.picked.record.vendorId;
      const eligibleIds = eligibleCandidates.map((c) => c.record.vendorId);
      const remainingAfter = eligibleIds.filter((id) => !nextReveals.includes(id)).length;

      void (async () => {
        await registerAnalyticsSession({
          sessionId: activeSessionId,
          catalogMode,
          discoveryMethod: 'surprise_me',
          status: 'ok',
          eligibleVendorIds: eligibleIds,
          generatedVendorIds: nextReveals,
          filters: {
            category: criteria.category,
            maxPriceVnd: criteria.maxPriceVnd,
            zoneId: criteria.zoneId,
            vegetarianOnly: criteria.vegetarianOnly,
          },
          adminToken: tokenForReq,
        });

        if (revealNumber === 1) {
          await trackAnalyticsEvent({
            eventType: 'surprise_started',
            catalogMode,
            discoveryMethod: 'surprise_me',
            sessionId: activeSessionId,
            vendorId: pickedId,
            idempotencyKey: `surp_start:${activeSessionId}`,
            metadata: {
              eligible_count: eligibleIds.length,
              reveal_number: 1,
              category_id: criteria.category,
              zone_code: criteria.zoneId,
            },
            adminToken: tokenForReq,
          });
        } else {
          await trackAnalyticsEvent({
            eventType: 'surprise_rerolled',
            catalogMode,
            discoveryMethod: 'surprise_me',
            sessionId: activeSessionId,
            vendorId: pickedId,
            idempotencyKey: `surp_reroll:${activeSessionId}:${revealNumber}`,
            metadata: {
              reveal_number: revealNumber,
              reroll_number: revealNumber - 1,
              eligible_count: eligibleIds.length,
            },
            adminToken: tokenForReq,
          });
        }

        if (revealNumber >= MAX_REVEALS) {
          await trackAnalyticsEvent({
            eventType: 'surprise_limit_reached',
            catalogMode,
            discoveryMethod: 'surprise_me',
            sessionId: activeSessionId,
            idempotencyKey: `surp_limit:${activeSessionId}`,
            metadata: { reveal_count: revealNumber },
            adminToken: tokenForReq,
          });
        } else if (remainingAfter === 0) {
          await trackAnalyticsEvent({
            eventType: 'surprise_exhausted',
            catalogMode,
            discoveryMethod: 'surprise_me',
            sessionId: activeSessionId,
            idempotencyKey: `surp_exhausted:${activeSessionId}`,
            metadata: { reveal_count: revealNumber, eligible_count: eligibleIds.length },
            adminToken: tokenForReq,
          });
        }
      })();
    } finally {
      window.setTimeout(() => {
        revealLockRef.current = false;
      }, 150);
    }
  };

  const handleStartFreshSession = () => {
    saveBtSurpriseSession(null);
    setSession(null);
  };

  const latestScored = useMemo(() => {
    if (!latestPlace) return null;
    return (
      eligibleCandidates.find((c) => c.record.vendorId === latestPlace.id) ??
      null
    );
  }, [eligibleCandidates, latestPlace]);

  const latestExplanation = useMemo(() => {
    if (!latestScored) return null;
    return generateRecommendationExplanation(
      latestScored,
      poolPreview.validation.normalized
    );
  }, [latestScored, poolPreview.validation.normalized]);

  const latestZone = latestPlace ? getBinhThanhZone(latestPlace) : null;

  return (
    <div className="bg-[#0D0B09] text-[#F5ECE0]">
      <section className="max-w-[1040px] mx-auto px-5 sm:px-8 py-12 sm:py-16 space-y-8">
        {/* Header */}
        <RevealOnScroll variant="heading">
          <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-5 border-b border-[#F5ECE0]/10 pb-7">
            <div className="space-y-3 max-w-2xl">
              <p className="text-[12px] font-semibold uppercase tracking-[0.2em] text-[#D89C42]">
                Surprise Me! · Fair Discovery có kiểm soát
              </p>
              <h1 className="font-display-preview text-[36px] sm:text-[48px] font-medium leading-[1.08] tracking-[-0.015em] text-[#F5ECE0]">
                Để Góc Ăn{' '}
                <em className="italic font-normal text-[#D89C42]">chọn giúp bạn.</em>
              </h1>
              <p className="text-[15px] text-[#C8BBA8] leading-[1.7]">
                Dùng chung Eligibility, Hard Constraints và Relevance Protection với Food Session trên {allPlaces.length} quán Bình Thạnh. Mở 1 quán mỗi lượt, tối đa 3 lượt (1 lượt đầu + 2 lượt đổi món) và không bao giờ lặp lại quán đã mở.
              </p>
            </div>

            <Link
              to="/food-session"
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[44px] rounded-full border border-[#F5ECE0]/25 bg-[#161310] text-[#F5ECE0] text-[14px] font-semibold hover:border-[#D89C42] hover:text-[#D89C42] transition-colors whitespace-nowrap self-start md:self-auto"
            >
              <SlidersHorizontal className="w-4 h-4" aria-hidden="true" />
              <span>Chuyển sang Food Session</span>
            </Link>
          </div>
        </RevealOnScroll>

        {/* Quick Hard-Constraint Controls */}
        <div className="bg-[#161310] border border-[#F5ECE0]/12 rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-[12px] font-semibold uppercase tracking-[0.16em] text-[#D89C42]">
              Giới hạn cứng nhanh (tùy chỉnh trước khi mở)
            </h2>
            <span className="text-[13px] font-medium text-[#C8BBA8] tabular-nums">
              Đang khớp:{' '}
              <strong className="text-[#D89C42]">{eligibleCandidates.length}</strong> /{' '}
              {allPlaces.length} quán Bình Thạnh
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            <label className="space-y-1.5 text-[12px] font-semibold uppercase tracking-[0.1em] text-[#B4A796]">
              <span>Nhóm món</span>
              <select
                aria-label="Nhóm món"
                value={criteria.category}
                onChange={(e) =>
                  updateCriteria({ category: e.target.value as Level1CategoryId })
                }
                className="w-full min-h-[42px] px-3.5 rounded-xl border border-[#F5ECE0]/15 bg-[#0D0B09] text-[13px] font-medium normal-case tracking-normal text-[#F5ECE0] focus:border-[#D89C42] focus:outline-none"
              >
                <option value="all">Tất cả nhóm món</option>
                {CATEGORY_TREE.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1.5 text-[12px] font-semibold uppercase tracking-[0.1em] text-[#B4A796]">
              <span>Ngân sách tối đa</span>
              <select
                aria-label="Ngân sách tối đa"
                value={criteria.maxPriceVnd ?? ''}
                onChange={(e) =>
                  updateCriteria({
                    maxPriceVnd: e.target.value ? Number(e.target.value) : null,
                  })
                }
                className="w-full min-h-[42px] px-3.5 rounded-xl border border-[#F5ECE0]/15 bg-[#0D0B09] text-[13px] font-medium normal-case tracking-normal text-[#F5ECE0] focus:border-[#D89C42] focus:outline-none"
              >
                <option value="">Không giới hạn</option>
                <option value="25000">≤ 25.000đ</option>
                <option value="35000">≤ 35.000đ</option>
                <option value="50000">≤ 50.000đ</option>
                <option value="80000">≤ 80.000đ</option>
              </select>
            </label>

            <label className="space-y-1.5 text-[12px] font-semibold uppercase tracking-[0.1em] text-[#B4A796]">
              <span>Khu vực Bình Thạnh</span>
              <select
                aria-label="Khu vực Bình Thạnh"
                value={criteria.zoneId}
                onChange={(e) =>
                  updateCriteria({
                    zoneId: e.target.value as BinhThanhZoneId | 'all',
                  })
                }
                className="w-full min-h-[42px] px-3.5 rounded-xl border border-[#F5ECE0]/15 bg-[#0D0B09] text-[13px] font-medium normal-case tracking-normal text-[#F5ECE0] focus:border-[#D89C42] focus:outline-none"
              >
                <option value="all">Toàn Bình Thạnh</option>
                {BINH_THANH_MAP_ZONES.map((z) => (
                  <option key={z.id} value={z.id}>
                    {z.shortLabel}
                  </option>
                ))}
              </select>
            </label>

            <div className="flex flex-col justify-end gap-2">
              <label className="flex items-center gap-2.5 px-3.5 min-h-[42px] rounded-xl border border-[#F5ECE0]/15 bg-[#0D0B09] text-[13px] font-medium text-[#E6DDD0] cursor-pointer hover:border-[#D89C42]/60">
                <input
                  type="checkbox"
                  checked={criteria.vegetarianOnly}
                  onChange={(e) => updateCriteria({ vegetarianOnly: e.target.checked })}
                  className="w-4 h-4 accent-[#D89C42]"
                />
                <span>Chỉ món chay</span>
              </label>
            </div>
          </div>
        </div>

        {/* Reveal Stage */}
        <div className="bg-[#161310] border border-[#F5ECE0]/12 rounded-2xl p-6 sm:p-8 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#F5ECE0]/10 pb-5">
            <div>
              <p
                data-testid="surprise-reveal-counter"
                className="text-[13px] font-semibold text-[#D89C42] tabular-nums"
              >
                Lượt mở trong phiên: {revealPlaces.length} / {MAX_REVEALS}
              </p>
              <p className="text-[12px] text-[#9E9180] mt-0.5">
                Trọng số chọn công bằng trong dải Relevance ±10đ: Weight = 0.2 + 0.8 × (1 − E) · Không lặp lại quán đã mở
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {revealPlaces.length > 0 && (
                <button
                  type="button"
                  onClick={handleStartFreshSession}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[44px] rounded-full border border-[#F5ECE0]/20 text-[13px] font-semibold text-[#C8BBA8] hover:border-[#D89C42] hover:text-[#F5ECE0] transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Phiên mới</span>
                </button>
              )}

              <button
                type="button"
                data-testid="surprise-action-btn"
                onClick={handleRevealOrReroll}
                disabled={!canRevealMore}
                className={`inline-flex items-center gap-2 px-6 py-2.5 min-h-[46px] rounded-full text-[14px] font-semibold whitespace-nowrap transition-colors ${
                  canRevealMore
                    ? 'bg-[#D89C42] text-[#0D0B09] hover:bg-[#F5ECE0] cursor-pointer'
                    : 'bg-[#26211B] text-[#7E7366] border border-[#F5ECE0]/10 cursor-not-allowed'
                }`}
              >
                <Sparkles className="w-4 h-4" aria-hidden="true" />
                <span>
                  {revealPlaces.length === 0
                    ? 'Mở món bất ngờ'
                    : canRevealMore
                    ? `Đổi món khác (còn ${remainingRerolls} lượt)`
                    : revealPlaces.length >= MAX_REVEALS
                    ? 'Đã hết 3 lượt phiên này'
                    : 'Không còn quán khác khớp bộ lọc'}
                </span>
              </button>
            </div>
          </div>

          {eligibleCandidates.length === 0 ? (
            <div className="py-6 space-y-5">
              <div className="text-center space-y-2.5">
                <p className="font-display-preview text-[24px] text-[#F5ECE0]">
                  Không có quán Bình Thạnh nào khớp giới hạn hiện tại
                </p>
                <p className="text-[14px] text-[#B4A796] max-w-lg mx-auto leading-[1.7]">
                  GÓC ĂN NGON không tự động nới lỏng giới hạn cứng của bạn. Bạn có thể tự chọn một điều chỉnh bên dưới hoặc chỉnh bộ lọc ở trên.
                </p>
              </div>
              {poolPreview.zeroResultSuggestions.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-2xl mx-auto">
                  {poolPreview.zeroResultSuggestions.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => handleApplyZeroSuggestion(s)}
                      className="text-left p-3.5 rounded-xl border border-[#D89C42]/40 bg-[#110E0B] hover:border-[#D89C42] hover:bg-[#D89C42]/10 transition-colors cursor-pointer"
                    >
                      <span className="block text-[13px] font-semibold text-[#F5ECE0]">
                        {s.actionLabel}
                      </span>
                      <span className="block text-[12px] text-[#9E9180] mt-0.5">
                        {s.rationale}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : latestPlace && latestZone ? (
            <ImpressionTracker
              key={`${session?.sessionId ?? 'surp'}-${latestPlace.id}`}
              sessionId={session?.sessionId ?? 'bt-surp-active'}
              mode="surprise"
              vendorId={latestPlace.id}
              rank={revealPlaces.length}
              relevanceScore={latestScored?.relevance.totalScore}
              exposureProvider={exposureProvider}
              testId="surprise-revealed-card"
            >
              <article
                aria-live="polite"
                className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center motion-filter-settle"
              >
                <div className="md:col-span-5 rounded-xl overflow-hidden border border-[#F5ECE0]/12 bg-[#110E0B] aspect-[4/3]">
                  <img
                    src={getBinhThanhCategoryPhoto(latestPlace.photoKey)}
                    alt={`Ảnh minh họa nhóm món cho ${latestPlace.name}`}
                    referrerPolicy="no-referrer"
                    onError={(e) => {
                      if (e.currentTarget.dataset.fallbackApplied) return;
                      e.currentTarget.dataset.fallbackApplied = '1';
                      e.currentTarget.src = '/assets/aistudio/detail0_b8a1c00d.jpg';
                    }}
                    className="w-full h-full object-cover"
                  />
                </div>

                <div className="md:col-span-7 space-y-4">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <p className="text-[12px] font-semibold uppercase tracking-[0.14em] text-[#D89C42]">
                      Lượt mở #{revealPlaces.length} ·{' '}
                      {latestPlace.categories.map((c) => getCategoryLabelById(c)).join(' · ')}
                    </p>
                    <p className="text-[20px] font-semibold text-[#D89C42] tabular-nums whitespace-nowrap">
                      {latestPlace.priceText}{' '}
                      <span className="text-[12px] font-normal text-[#9E9180]">
                        / {inferPriceUnit(latestPlace).shortUnit}
                      </span>
                    </p>
                  </div>

                  <div>
                    <h2 className="font-display-preview text-[28px] sm:text-[34px] font-medium text-[#F5ECE0] leading-tight">
                      {latestPlace.name}
                    </h2>
                    {latestPlace.mustTry ? (
                      <p className="text-[15px] text-[#E6DDD0] mt-1.5">
                        <Sparkles
                          className="w-4 h-4 text-[#D89C42] inline mr-1.5"
                          aria-hidden="true"
                        />
                        <strong className="text-[#D89C42] font-medium">Must-try:</strong>{' '}
                        {latestPlace.mustTry}
                      </p>
                    ) : (
                      <p className="text-[15px] text-[#C8BBA8] mt-1.5">{latestPlace.mainDishes}</p>
                    )}
                  </div>

                  <dl className="space-y-2 text-[14px] text-[#B4A796]">
                    <div className="flex items-start gap-2">
                      <MapPin
                        className="w-4 h-4 text-[#D89C42] shrink-0 mt-0.5"
                        aria-hidden="true"
                      />
                      <dd>
                        {latestPlace.address} ({latestZone.shortLabel} ·{' '}
                        {getLocationTypeLabel(latestPlace.locationType)})
                        {isInternalPreview && latestPlace.locationEnrichment && (
                          <span className="block mt-1">
                            <LocationConfidenceBadge
                              level={latestPlace.locationEnrichment.locationMatchLevel}
                              compact
                              isDuplicateReview={latestPlace.locationEnrichment.isDuplicateReview}
                              hasMapPin={latestPlace.locationEnrichment.mapDisplayAllowed}
                            />
                          </span>
                        )}
                      </dd>
                    </div>
                    <div className="flex items-start gap-2">
                      <Car className="w-4 h-4 text-[#D89C42] shrink-0 mt-0.5" aria-hidden="true" />
                      <dd>
                        Đỗ xe {latestPlace.parking} · Khẩu vị {latestPlace.taste}
                      </dd>
                    </div>
                  </dl>

                  {latestExplanation && (
                    <div className="pt-3 border-t border-[#F5ECE0]/10 space-y-1.5">
                      <ul className="space-y-1 text-[12.5px] text-[#D5C9B8]">
                        {latestExplanation.reasons.slice(0, 3).map((reason) => (
                          <li key={reason} className="flex items-start gap-2">
                            <CheckCircle2
                              className="w-3.5 h-3.5 text-[#D89C42] shrink-0 mt-0.5"
                              aria-hidden="true"
                            />
                            <span>{reason}</span>
                          </li>
                        ))}
                      </ul>
                      <p className="text-[11.5px] text-[#9E9180] flex items-start gap-1.5">
                        <Clock
                          className="w-3.5 h-3.5 text-[#9E9180] shrink-0 mt-0.5"
                          aria-hidden="true"
                        />
                        <span>{latestExplanation.scheduleTransparencyNote}</span>
                      </p>
                    </div>
                  )}

                  <p className="text-[12px] text-[#9E9180] flex items-start gap-1.5 pt-3 border-t border-[#F5ECE0]/10 tabular-nums">
                    <Scale className="w-3.5 h-3.5 text-[#D89C42] shrink-0 mt-0.5" aria-hidden="true" />
                    <span>
                      {latestScored ? (
                        <>
                          Độ khớp tiêu chí:{' '}
                          <strong className="text-[#E6DDD0]">
                            {latestScored.relevance.totalScore}/100
                          </strong>{' '}
                          ·{' '}
                        </>
                      ) : null}
                      Chọn ngẫu nhiên công bằng trong nhóm quán đủ điều kiện (không lặp lại trong phiên, không quảng cáo trả tiền).
                    </span>
                  </p>

                  <div className="pt-1 flex flex-wrap items-center gap-2.5">
                    <Link
                      to={`/vendors/${latestPlace.slug}`}
                      onClick={() => {
                        exposureProvider.recordEvent({
                          sessionId: session?.sessionId ?? 'bt-surp-active',
                          mode: 'surprise',
                          vendorId: latestPlace.id,
                          type: 'profile_view',
                        });
                        void trackAnalyticsEvent({
                          eventType: 'vendor_profile_opened',
                          catalogMode: isInternalPreview ? 'internal_preview' : 'public_demo',
                          discoveryMethod: 'surprise_me',
                          sessionId: session?.sessionId ?? null,
                          vendorId: latestPlace.id,
                          metadata: {
                            reveal_number: revealPlaces.length,
                            source_surface: 'surprise_card',
                            category_id: latestPlace.categories[0] ?? 'unknown',
                            zone_code: latestZone.id,
                          },
                          adminToken: isInternalPreview ? adminToken : null,
                        });
                      }}
                      className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[44px] rounded-full bg-[#F5ECE0] text-[#0D0B09] text-[14px] font-semibold hover:bg-[#D89C42] transition-colors"
                    >
                      <span>Xem hồ sơ chi tiết</span>
                      <ArrowRight className="w-4 h-4" aria-hidden="true" />
                    </Link>
                    <VendorNavigationAction
                      place={latestPlace}
                      testIdPrefix="surprise-gmaps"
                      analyticsContext={{
                        discoveryMethod: 'surprise_me',
                        sessionId: session?.sessionId ?? null,
                        surface: 'surprise_card',
                      }}
                    />
                    <Link
                      to={`/explore?zone=${latestZone.id}#map`}
                      onClick={() =>
                        exposureProvider.recordEvent({
                          sessionId: session?.sessionId ?? 'bt-surp-active',
                          mode: 'surprise',
                          vendorId: latestPlace.id,
                          type: 'direction_click',
                        })
                      }
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[44px] rounded-full border border-[#F5ECE0]/20 text-[13px] font-semibold text-[#E6DDD0] hover:border-[#D89C42] hover:text-[#D89C42] transition-colors"
                    >
                      <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Xem vị trí</span>
                    </Link>
                    <ShareActionButton
                      path={`/vendors/${latestPlace.slug}`}
                      shareTitle={`${latestPlace.name} — Surprise Me! GÓC ĂN NGON`}
                      shareText={`Gợi ý ngẫu nhiên quanh Bình Thạnh: ${latestPlace.name} (${latestPlace.priceText} / ${inferPriceUnit(latestPlace).shortUnit}).`}
                      label="Chia sẻ"
                      variant="outline"
                    />
                  </div>
                </div>
              </article>
            </ImpressionTracker>
          ) : (
            <div className="py-10 text-center space-y-3">
              <p className="font-display-preview italic text-[26px] sm:text-[30px] text-[#D89C42]">
                “Hôm nay phân vân chưa biết ăn gì quanh Bình Thạnh?”
              </p>
              <p className="text-[15px] text-[#C8BBA8] max-w-lg mx-auto leading-[1.7]">
                Bấm <strong className="text-[#F5ECE0]">Mở món bất ngờ</strong> để nhận ngay 1 quán ăn địa phương từ danh bạ {allPlaces.length} quán. Bạn có tối đa 2 lượt đổi món không trùng lặp.
              </p>
            </div>
          )}

          {revealPlaces.length > 0 && !canRevealMore && (
            <p
              data-testid="surprise-exhausted-note"
              className="text-[13px] text-[#C8BBA8] pt-3 border-t border-[#F5ECE0]/10"
            >
              {revealPlaces.length >= MAX_REVEALS
                ? 'Bạn đã hoàn tất đủ 3 lượt mở của phiên này (1 lượt đầu + 2 lượt đổi món). Hãy xem lại các quán đã mở bên dưới hoặc bấm "Phiên mới" để bắt đầu lại.'
                : 'Đã hiển thị hết toàn bộ quán đủ điều kiện khớp giới hạn hiện tại mà không lặp lại. Hãy điều chỉnh bộ lọc ở trên hoặc chuyển sang Food Session.'}
            </p>
          )}
        </div>

        {/* Previous Reveals History */}
        {revealPlaces.length > 1 && (
          <section aria-labelledby="session-history-heading" className="space-y-4">
            <h2
              id="session-history-heading"
              className="font-display-preview text-[22px] font-medium text-[#F5ECE0]"
            >
              Các quán đã mở trong phiên này ({revealPlaces.length}/{MAX_REVEALS} — không trùng lặp)
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {revealPlaces.map((place, idx) => (
                <div
                  key={place.id}
                  data-testid={`surprise-history-card-${idx + 1}`}
                  className="bg-[#161310] border border-[#F5ECE0]/12 rounded-xl p-4 space-y-2"
                >
                  <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#D89C42]">
                    Lượt #{idx + 1}
                  </p>
                  <p className="font-display-preview text-[19px] text-[#F5ECE0] leading-snug">
                    {place.name}
                  </p>
                  <p className="text-[13px] text-[#C8BBA8] tabular-nums">
                    {place.priceText} / {inferPriceUnit(place).shortUnit} ·{' '}
                    {getLocationTypeLabel(place.locationType)}
                  </p>
                  <p className="text-[12px] text-[#9E9180] truncate">{place.address}</p>
                  <Link
                    to={`/vendors/${place.slug}`}
                    className="inline-flex items-center gap-1 text-[13px] font-semibold text-[#D89C42] hover:text-[#F5ECE0] pt-1"
                  >
                    <span>Mở hồ sơ</span>
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </Link>
                </div>
              ))}
            </div>
          </section>
        )}

        <PrototypeNoticeBanner
          theme="dark"
          contextNote={
            isInternalPreview
              ? `Chế độ xem nội bộ: Surprise Me đang gợi ý trên ${allPlaces.length} hồ sơ ứng viên chưa xác minh thực địa (giới hạn 3 lượt không lặp trong bộ nhớ tạm; tuyệt đối không lưu mã quán ứng viên vào sessionStorage/localStorage).`
              : `Phiên Surprise Me đang chạy trên ${allPlaces.length} địa điểm mô phỏng (lưu tạm trong sessionStorage để giữ giới hạn tối đa 3 lượt không lặp khi tải lại trang); lịch sử Exposure demo lưu cục bộ trong localStorage trình duyệt này.`
          }
        />
      </section>
    </div>
  );
}
