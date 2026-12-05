import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Clock,
  Compass,
  Info,
  List,
  Map as MapIcon,
  MapPin,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react';
import { BinhThanhMap } from '../components/BinhThanhMap';
import { BinhThanhPlaceDialog } from '../components/BinhThanhPlaceDialog';
import { InteractiveMapLibreView } from '../components/InteractiveMapLibreView';
import { PrototypeNoticeBanner } from '../components/PrototypeNoticeBanner';
import { RevealOnScroll } from '../components/RevealOnScroll';
import { ShareActionButton } from '../components/ShareActionButton';
import { ReportDialog } from '../components/VendorDialogs';
import {
  LocationConfidenceBadge,
  VendorNavigationAction,
} from '../components/VendorNavigationAction';
import {
  CATEGORY_TREE,
  INITIAL_BINH_THANH_FILTER,
  PRICE_SEGMENT_OPTIONS,
  SORT_OPTIONS,
  filterAndSortBinhThanhPlaces,
  getLocationTypeLabel,
  isCandidateDatabaseAllowedInPublicUI,
  type BinhThanhFilterState,
  type BinhThanhPlace,
  type LocationTypeFilter,
  type ParkingFilter,
  type PriceSegmentId,
  type SortOptionId,
  type TasteFilter,
} from '../lib/binh-thanh-catalog';
import {
  useActiveCatalogPlaces,
  useInternalPreview,
} from '../lib/internal-preview-context';
import {
  BINH_THANH_MAP_ZONES,
  getBinhThanhZoneId,
  type BinhThanhZoneId,
} from '../lib/binh-thanh-map';
import { getLocalReportsForVendor } from '../lib/demo-session-store';
import { canSearchExternalMap } from '../lib/google-maps-url-builder';
import {
  BINH_THANH_DEFAULT_VIEW,
  FTU_CSII_LANDMARK,
  TIME_DISCOVERY_SLOTS,
  buildSyntheticBenchmarkDemoFixtures,
  clearMapSessionState,
  formatHonestDistanceLabel,
  getDemoMapFixtures,
  loadMapSessionState,
  saveMapSessionState,
  type GeoBounds,
  type GeoPoint,
  type MapDatasetLens,
  type MobileSheetSnap,
  type TimeDiscoverySlot,
} from '../lib/map-data-policy';
import {
  evaluateDemoMapFixtures,
  evaluateInternalCandidateMapItems,
} from '../lib/map-engine-adapter';
import { getBinhThanhCategoryPhoto } from '../lib/preview-media';
import {
  inferPriceUnit,
  parseExploreDeepLink,
  serializeExploreDeepLink,
} from '../lib/share-deeplink';
import {
  getOrCreateAnonymousJourneyId,
  getViewportBucket,
  trackAnalyticsEvent,
} from '../lib/analytics-client';

const DISTANCE_FILTER_OPTIONS: ReadonlyArray<{ value: number | null; label: string }> = [
  { value: null, label: 'Khoảng cách: Mọi phạm vi' },
  { value: 400, label: '≤ 400m đường thẳng' },
  { value: 800, label: '≤ 800m đường thẳng' },
  { value: 1500, label: '≤ 1,5 km đường thẳng' },
];

export function ExplorePage() {
  const location = useLocation();
  const initialDeepLink = useMemo(
    () => parseExploreDeepLink(location.search),
    [location.search]
  );

  // Restore preserved Map State when navigating back from Vendor Profile (Section 05.B)
  const restoredState = useMemo(
    () => (initialDeepLink.hasParams ? null : loadMapSessionState()),
    [initialDeepLink.hasParams]
  );

  const { isInternalPreview, bannerText, adminToken } = useInternalPreview();
  const candidateDbAllowed = useMemo(
    () => isInternalPreview || isCandidateDatabaseAllowedInPublicUI(),
    [isInternalPreview]
  );
  const allBinhThanhPlaces = useActiveCatalogPlaces();

  // Invisible Demo-only rendering benchmark hook (?benchPoints=30|100|300|1000) — zero visible debug UI
  const benchmarkPointCount = useMemo<30 | 100 | 300 | 1000 | null>(() => {
    if (!candidateDbAllowed) return null;
    const raw = new URLSearchParams(location.search).get('benchPoints');
    if (raw === '30' || raw === '100' || raw === '300' || raw === '1000') {
      return Number(raw) as 30 | 100 | 300 | 1000;
    }
    return null;
  }, [candidateDbAllowed, location.search]);

  const allDemoFixtures = useMemo(
    () =>
      benchmarkPointCount
        ? buildSyntheticBenchmarkDemoFixtures(benchmarkPointCount)
        : getDemoMapFixtures(),
    [benchmarkPointCount]
  );

  // Shared Phase 2 Filter Taxonomy state (used by BOTH Interactive Map and 127 Candidate Catalog)
  const [btFilter, setBtFilter] = useState<BinhThanhFilterState>(
    () => restoredState?.filter ?? initialDeepLink.filter
  );
  const [activeMapZoneId, setActiveMapZoneId] = useState<BinhThanhZoneId | 'all'>(
    () => restoredState?.zoneId ?? initialDeepLink.zoneId
  );
  const [timeSlot, setTimeSlot] = useState<TimeDiscoverySlot>(
    () => restoredState?.timeSlot ?? 'all'
  );
  const [maxDistanceMeters, setMaxDistanceMeters] = useState<number | null>(
    () => restoredState?.maxDistanceMeters ?? null
  );

  // Interactive MapLibre Viewport & Selection state
  const [mapCenter, setMapCenter] = useState<GeoPoint>(
    () => restoredState?.center ?? BINH_THANH_DEFAULT_VIEW.center
  );
  const [mapZoom, setMapZoom] = useState<number>(
    () => restoredState?.zoom ?? BINH_THANH_DEFAULT_VIEW.zoom
  );
  const [selectedFixtureId, setSelectedFixtureId] = useState<string | null>(
    () => restoredState?.selectedFixtureId ?? null
  );
  const [searchAreaBounds, setSearchAreaBounds] = useState<GeoBounds | null>(
    () => restoredState?.searchAreaBounds ?? null
  );
  const [activeLens, setActiveLens] = useState<MapDatasetLens>(() => {
    if (isInternalPreview) {
      return restoredState?.activeLens === 'candidate_127_schematic'
        ? 'candidate_127_schematic'
        : 'internal_127_real_map';
    }
    if (!candidateDbAllowed) return 'demo_geo_map';
    return restoredState?.activeLens === 'candidate_127_schematic'
      ? 'candidate_127_schematic'
      : 'demo_geo_map';
  });
  const [mobileSheetSnap, setMobileSheetSnap] = useState<MobileSheetSnap>(
    () => restoredState?.mobileSheetSnap ?? 'half'
  );
  const [listFallbackOnly, setListFallbackOnly] = useState(false);

  // Opt-in User Geolocation (ephemeral in memory only — NEVER persisted to storage!)
  const [userLocation, setUserLocation] = useState<GeoPoint | null>(null);
  const [locationNotice, setLocationNotice] = useState<string | null>(null);

  // Candidate DB 127-place catalog pagination & dialog
  const [btPageSize, setBtPageSize] = useState(12);
  const [mapListPageSize, setMapListPageSize] = useState(24);
  const [btTransitionKey, setBtTransitionKey] = useState(0);
  const [selectedPlace, setSelectedPlace] = useState<BinhThanhPlace | null>(null);

  // Phase 4E Community Reporting modal state
  const [reportTarget, setReportTarget] = useState<{ id: string; name: string } | null>(null);
  const [reportVersion, setReportVersion] = useState(0);

  const listCardRefs = useRef<Record<string, HTMLLIElement | null>>({});

  useEffect(() => {
    const parsed = parseExploreDeepLink(location.search);
    if (parsed.hasParams) {
      setBtFilter(parsed.filter);
      setActiveMapZoneId(parsed.zoneId);
      setBtPageSize(12);
    }
  }, [location.search]);

  useEffect(() => {
    if (location.hash === '#map') {
      setListFallbackOnly(false);
    }
  }, [location.hash]);

  useEffect(() => {
    if (isInternalPreview) {
      if (activeLens === 'demo_geo_map') {
        setActiveLens('internal_127_real_map');
        setSelectedFixtureId(null);
      }
    } else {
      if (activeLens === 'internal_127_real_map' || (!candidateDbAllowed && activeLens !== 'demo_geo_map')) {
        setActiveLens('demo_geo_map');
        setSelectedFixtureId(null);
      }
    }
  }, [isInternalPreview, candidateDbAllowed, activeLens]);

  const persistCurrentMapState = useCallback(() => {
    saveMapSessionState(
      {
        center: mapCenter,
        zoom: mapZoom,
        filter: btFilter,
        zoneId: activeMapZoneId,
        timeSlot,
        maxDistanceMeters,
        selectedFixtureId,
        activeLens: candidateDbAllowed ? activeLens : 'demo_geo_map',
        mobileSheetSnap,
        searchAreaBounds,
      },
      userLocation
    );
  }, [
    mapCenter,
    mapZoom,
    btFilter,
    activeMapZoneId,
    timeSlot,
    maxDistanceMeters,
    selectedFixtureId,
    activeLens,
    candidateDbAllowed,
    mobileSheetSnap,
    searchAreaBounds,
    userLocation,
  ]);

  useEffect(() => {
    persistCurrentMapState();
  }, [persistCurrentMapState]);

  const shareDeepLinkPath = useMemo(
    () => serializeExploreDeepLink(btFilter, activeMapZoneId),
    [btFilter, activeMapZoneId]
  );

  // Reference origin: user-granted location if active, otherwise FTU CSII landmark
  const referenceOrigin = userLocation ?? FTU_CSII_LANDMARK.coords;
  const referenceOriginLabel = userLocation ? 'vị trí của bạn' : 'FTU CSII';

  const isInternalRealMap = isInternalPreview && activeLens === 'internal_127_real_map';

  // Evaluate Demo Map Fixtures (Public Demo Mode)
  const evaluatedMapFixtures = useMemo(
    () =>
      evaluateDemoMapFixtures(allDemoFixtures, {
        filter: btFilter,
        zoneId: activeMapZoneId,
        timeSlot,
        maxDistanceMeters,
        referenceOrigin,
        searchAreaBounds,
      }),
    [
      allDemoFixtures,
      btFilter,
      activeMapZoneId,
      timeSlot,
      maxDistanceMeters,
      referenceOrigin,
      searchAreaBounds,
    ]
  );

  // Evaluate 127 Candidate DB Real-World Reference Items (Internal Preview Mode — D38)
  const evaluatedInternalMapItems = useMemo(
    () =>
      isInternalPreview
        ? evaluateInternalCandidateMapItems(allBinhThanhPlaces, {
            filter: btFilter,
            zoneId: activeMapZoneId,
            timeSlot: 'all',
            maxDistanceMeters,
            referenceOrigin,
            searchAreaBounds,
          })
        : [],
    [
      isInternalPreview,
      allBinhThanhPlaces,
      btFilter,
      activeMapZoneId,
      maxDistanceMeters,
      referenceOrigin,
      searchAreaBounds,
    ]
  );

  const activeMapEntries = isInternalRealMap ? evaluatedInternalMapItems : evaluatedMapFixtures;
  const activeMapPinCount = useMemo(
    () => activeMapEntries.filter((e) => e.hasValidMapCoordinates).length,
    [activeMapEntries]
  );

  const zeroResultExternalSearch = useMemo(() => {
    const q = btFilter.searchQuery.trim();
    if (q.length < 2) return null;
    const res = canSearchExternalMap({
      query: `${q} Bình Thạnh TP.HCM`,
      allowZeroResultFallback: true,
    });
    return res.allowed && res.url ? res : null;
  }, [btFilter.searchQuery]);

  // Evaluate 127 Bình Thạnh Candidate DB records using exact Phase 2 engine
  const filteredBinhThanh = useMemo(
    () => filterAndSortBinhThanhPlaces(allBinhThanhPlaces, btFilter),
    [allBinhThanhPlaces, btFilter]
  );

  const activeCategoryNode = useMemo(
    () => CATEGORY_TREE.find((cat) => cat.id === btFilter.category) ?? null,
    [btFilter.category]
  );

  const visibleBinhThanh = useMemo(
    () => filteredBinhThanh.slice(0, btPageSize),
    [filteredBinhThanh, btPageSize]
  );

  const mapZonePlaces = useMemo(() => {
    if (activeMapZoneId === 'all') return filteredBinhThanh;
    return filteredBinhThanh.filter((p) => getBinhThanhZoneId(p) === activeMapZoneId);
  }, [filteredBinhThanh, activeMapZoneId]);

  const hasActiveFilters = useMemo(() => {
    return (
      btFilter.category !== 'all' ||
      btFilter.subcategory !== 'all' ||
      btFilter.mustTryOnly ||
      btFilter.easyAccessOnly ||
      btFilter.wideParkingOnly ||
      btFilter.ultraBudgetOnly ||
      btFilter.priceSegment !== 'all' ||
      btFilter.locationType !== 'all' ||
      btFilter.parking !== 'all' ||
      btFilter.taste !== 'all' ||
      btFilter.sortBy !== 'default' ||
      btFilter.searchQuery.trim() !== '' ||
      activeMapZoneId !== 'all' ||
      timeSlot !== 'all' ||
      maxDistanceMeters !== null ||
      searchAreaBounds !== null
    );
  }, [btFilter, activeMapZoneId, timeSlot, maxDistanceMeters, searchAreaBounds]);

  useEffect(() => {
    const catalogMode = isInternalPreview ? 'internal_preview' : 'public_demo';
    const journeyId = getOrCreateAnonymousJourneyId();
    const tokenForReq = isInternalPreview ? adminToken : null;
    void trackAnalyticsEvent({
      eventType: 'explore_entered',
      catalogMode,
      discoveryMethod: 'explore_map',
      idempotencyKey: `explore_entered:${journeyId}:${catalogMode}`,
      metadata: {
        viewport_bucket: getViewportBucket(),
        route_path: '/explore',
      },
      adminToken: tokenForReq,
    });
    void trackAnalyticsEvent({
      eventType: 'map_opened',
      catalogMode,
      discoveryMethod: 'explore_map',
      idempotencyKey: `map_opened:${journeyId}:${catalogMode}`,
      metadata: {
        viewport_bucket: getViewportBucket(),
        lens: activeLens,
      },
      adminToken: tokenForReq,
    });
  }, [isInternalPreview, adminToken]);

  const searchDebounceRef = useRef<number | null>(null);
  useEffect(() => {
    const q = btFilter.searchQuery.trim();
    if (q.length < 2) return;
    if (searchDebounceRef.current) window.clearTimeout(searchDebounceRef.current);
    searchDebounceRef.current = window.setTimeout(() => {
      const catalogMode = isInternalPreview ? 'internal_preview' : 'public_demo';
      const tokenForReq = isInternalPreview ? adminToken : null;
      const resultCount = activeMapEntries.length;
      void trackAnalyticsEvent({
        eventType: resultCount > 0 ? 'map_search_submitted' : 'map_search_empty',
        catalogMode,
        discoveryMethod: 'explore_map',
        metadata: {
          query_length: q.length,
          result_count: resultCount,
          category_id: btFilter.category,
          zone_code: activeMapZoneId,
        },
        adminToken: tokenForReq,
      });
    }, 650);
    return () => {
      if (searchDebounceRef.current) window.clearTimeout(searchDebounceRef.current);
    };
  }, [btFilter.searchQuery, btFilter.category, activeMapZoneId, activeMapEntries.length, isInternalPreview, adminToken]);

  // Bidirectional sync: selecting a marker on map scrolls its synchronized list item into view
  const handleSelectFixtureFromMap = useCallback(
    (fixtureId: string | null) => {
      setSelectedFixtureId(fixtureId);
      if (fixtureId) {
        const cardEl = listCardRefs.current[fixtureId];
        if (cardEl && typeof cardEl.scrollIntoView === 'function') {
          cardEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
        const catalogMode = isInternalPreview ? 'internal_preview' : 'public_demo';
        const tokenForReq = isInternalPreview ? adminToken : null;
        void trackAnalyticsEvent({
          eventType: 'map_marker_selected',
          catalogMode,
          discoveryMethod: 'explore_map',
          vendorId: fixtureId,
          metadata: { source_surface: 'explore_map_marker' },
          adminToken: tokenForReq,
        });
        void trackAnalyticsEvent({
          eventType: 'map_quick_preview_opened',
          catalogMode,
          discoveryMethod: 'explore_map',
          vendorId: fixtureId,
          metadata: { source_surface: 'explore_map_marker' },
          adminToken: tokenForReq,
        });
      }
    },
    [isInternalPreview, adminToken]
  );

  const handleRequestUserLocation = useCallback(() => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setLocationNotice(
        'Trình duyệt không hỗ trợ định vị. Tiếp tục sử dụng mốc tham chiếu FTU CSII (15 Đường D5).'
      );
      return;
    }

    setLocationNotice('Đang xin quyền định vị trình duyệt...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setUserLocation({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        });
        setLocationNotice(
          'Đã cập nhật vị trí tạm thời trong phiên (không lưu trữ lâu dài). Khoảng cách hiển thị là đường thẳng ước tính.'
        );
      },
      () => {
        setUserLocation(null);
        setLocationNotice(
          'Bạn đã từ chối hoặc chưa bật quyền định vị. Bản đồ tiếp tục dùng mốc tham chiếu FTU CSII (15 Đường D5).'
        );
      },
      { enableHighAccuracy: false, timeout: 7000, maximumAge: 60000 }
    );
  }, []);

  const updateBtFilter = (
    updater: (prev: BinhThanhFilterState) => BinhThanhFilterState
  ) => {
    setBtFilter((prev) => {
      const next = updater(prev);
      if (
        next.category !== prev.category ||
        next.priceSegment !== prev.priceSegment ||
        next.locationType !== prev.locationType ||
        next.taste !== prev.taste ||
        next.mustTryOnly !== prev.mustTryOnly ||
        next.easyAccessOnly !== prev.easyAccessOnly ||
        next.wideParkingOnly !== prev.wideParkingOnly ||
        next.ultraBudgetOnly !== prev.ultraBudgetOnly
      ) {
        void trackAnalyticsEvent({
          eventType: 'map_filter_applied',
          catalogMode: isInternalPreview ? 'internal_preview' : 'public_demo',
          discoveryMethod: 'explore_map',
          metadata: {
            category_id: next.category,
            price_segment: next.priceSegment,
            zone_code: activeMapZoneId,
          },
          adminToken: isInternalPreview ? adminToken : null,
        });
      }
      return next;
    });
    setBtPageSize(12);
    setBtTransitionKey((prev) => prev + 1);
  };

  const resetAllFilters = () => {
    setBtFilter(INITIAL_BINH_THANH_FILTER);
    setActiveMapZoneId('all');
    setTimeSlot('all');
    setMaxDistanceMeters(null);
    setSearchAreaBounds(null);
    setSelectedFixtureId(null);
    setBtPageSize(12);
    setBtTransitionKey((prev) => prev + 1);
    clearMapSessionState();
  };

  const cycleMobileSheet = (next: MobileSheetSnap) => {
    setMobileSheetSnap(next);
  };

  // Mobile Bottom Sheet height classes for Peek / Half / Full
  const mobileSheetHeightClass =
    mobileSheetSnap === 'peek'
      ? 'max-h-[126px]'
      : mobileSheetSnap === 'half'
      ? 'max-h-[340px]'
      : 'max-h-[72vh]';

  return (
    <div className="bg-[#0D0B09] text-[#F5ECE0]">
      {/* Page Hero Banner */}
      <section className="border-b border-[#F5ECE0]/10 pt-10 pb-8 sm:pt-14 sm:pb-10">
        <div className="max-w-[1320px] mx-auto px-5 sm:px-8 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="space-y-3 max-w-3xl">
            <p className="text-[12px] font-semibold tracking-[0.2em] uppercase text-[#D89C42]">
              {isInternalPreview
                ? `Khám phá Bình Thạnh · Chế độ xem nội bộ (${allBinhThanhPlaces.length} hồ sơ ứng viên)`
                : 'Khám phá Bình Thạnh · Bản đồ tương tác & Danh bạ mẫu (Demo)'}
            </p>
            <h1 className="font-display-preview text-[34px] sm:text-[46px] lg:text-[54px] font-medium leading-[1.06] tracking-[-0.02em] text-[#F5ECE0]">
              Chọn quán quen đường,{' '}
              <em className="italic font-normal text-[#D89C42]">
                rõ giá từng góc phố.
              </em>
            </h1>
            <p className="text-[14px] sm:text-[16px] text-[#C8BBA8] leading-[1.7] max-w-2xl">
              {isInternalPreview
                ? `${bannerText} Trải nghiệm bản đồ địa lý Bình Thạnh cùng ${activeMapPinCount} điểm tham khảo đối chiếu OpenStreetMap (ODbL 1.0) và chỉ đường / tìm kiếm Google Maps cho toàn bộ ${allBinhThanhPlaces.length} hồ sơ ứng viên. Các hồ sơ chưa có tọa độ OSM hoặc cần rà soát không gắn pin suy đoán.`
                : 'Bản đồ địa lý Bình Thạnh dùng MapLibre GL JS + OpenFreeMap đồng bộ hai chiều với danh sách lọc theo khẩu vị, khung giờ, khoảng cách đường thẳng và tên đường cũ/mới quanh FTU Cơ sở II.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <a
              href="#explore-catalog-heading"
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[44px] rounded-full border border-[#F5ECE0]/25 bg-[#161310] text-[#F5ECE0] text-[14px] font-medium hover:border-[#D89C42] hover:text-[#D89C42] transition-colors whitespace-nowrap"
            >
              <List className="w-4 h-4 text-[#D89C42]" aria-hidden="true" />
              <span>
                {isInternalPreview
                  ? `Danh bạ nội bộ (${allBinhThanhPlaces.length})`
                  : `Danh bạ mô phỏng (${allBinhThanhPlaces.length})`}
              </span>
            </a>

            <Link
              to="/food-session"
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[44px] rounded-full bg-[#F5ECE0] text-[#0D0B09] text-[14px] font-semibold hover:bg-[#D89C42] transition-colors whitespace-nowrap"
            >
              <SlidersHorizontal className="w-4 h-4" aria-hidden="true" />
              <span>Mở Food Session</span>
            </Link>
          </div>
        </div>
      </section>

      {/* Section 01 (#map) — Interactive Vector Map (MapLibre + OpenFreeMap) + Synchronized Split-View & Mobile Bottom Sheet */}
      <section
        id="map"
        aria-labelledby="explore-map-heading"
        className="scroll-mt-[84px] py-8 sm:py-12 border-b border-[#F5ECE0]/10"
      >
        <div className="max-w-[1320px] mx-auto px-4 sm:px-8 space-y-6">
          {/* Header & Data Layer Switcher */}
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-4 border-b border-[#F5ECE0]/10">
            <div className="space-y-1.5">
              <p className="text-[11px] font-semibold tracking-[0.2em] uppercase text-[#D89C42]">
                {isInternalPreview
                  ? '01 · Bản đồ tham khảo thực tế (Nội bộ 127 hồ sơ · OSM ODbL 1.0) · Đồng bộ hai chiều'
                  : '01 · Bản đồ tương tác Bình Thạnh · Đồng bộ bộ lọc hai chiều'}
              </p>
              <h2
                id="explore-map-heading"
                className="font-display-preview text-[26px] sm:text-[36px] font-medium leading-[1.12] text-[#F5ECE0]"
              >
                Khám phá bản đồ{' '}
                <em className="italic font-normal text-[#D89C42]">
                  quanh FTU Cơ sở II.
                </em>
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <div
                role="tablist"
                aria-label="Chọn lớp bản đồ hiển thị"
                className="inline-flex p-1 rounded-full bg-[#161310] border border-[#F5ECE0]/15"
              >
                {isInternalPreview ? (
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeLens === 'internal_127_real_map'}
                    data-testid="lens-internal-real-map-tab"
                    onClick={() => {
                      setActiveLens('internal_127_real_map');
                      setListFallbackOnly(false);
                    }}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] rounded-full text-[12px] sm:text-[13px] font-semibold transition-colors cursor-pointer ${
                      activeLens === 'internal_127_real_map'
                        ? 'bg-[#D89C42] text-[#0D0B09]'
                        : 'text-[#C8BBA8] hover:text-[#F5ECE0]'
                    }`}
                  >
                    <MapIcon className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>
                      Bản đồ thật · 127 hồ sơ ({evaluatedInternalMapItems.length})
                    </span>
                  </button>
                ) : (
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeLens === 'demo_geo_map'}
                    data-testid="lens-maplibre-tab"
                    onClick={() => {
                      setActiveLens('demo_geo_map');
                      setListFallbackOnly(false);
                    }}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] rounded-full text-[12px] sm:text-[13px] font-semibold transition-colors cursor-pointer ${
                      activeLens === 'demo_geo_map'
                        ? 'bg-[#D89C42] text-[#0D0B09]'
                        : 'text-[#C8BBA8] hover:text-[#F5ECE0]'
                    }`}
                  >
                    <MapIcon className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Bản đồ thật + Điểm mô phỏng ({evaluatedMapFixtures.length})</span>
                  </button>
                )}
                {candidateDbAllowed && (
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeLens === 'candidate_127_schematic'}
                    data-testid="lens-schematic-tab"
                    onClick={() => {
                      setActiveLens('candidate_127_schematic');
                      setListFallbackOnly(false);
                    }}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] rounded-full text-[12px] sm:text-[13px] font-semibold transition-colors cursor-pointer ${
                      activeLens === 'candidate_127_schematic'
                        ? 'bg-[#D89C42] text-[#0D0B09]'
                        : 'text-[#C8BBA8] hover:text-[#F5ECE0]'
                    }`}
                  >
                    <Compass className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>
                      {isInternalPreview
                        ? `Sơ đồ 8 cụm đường nội bộ (${allBinhThanhPlaces.length} hồ sơ)`
                        : 'Sơ đồ minh họa SVG · 8 cụm đường (Demo)'}
                    </span>
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => setListFallbackOnly((prev) => !prev)}
                aria-pressed={listFallbackOnly}
                data-testid="toggle-list-only-btn"
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-full border text-[12px] sm:text-[13px] font-semibold transition-colors cursor-pointer ${
                  listFallbackOnly
                    ? 'bg-[#F5ECE0] border-[#F5ECE0] text-[#0D0B09]'
                    : 'bg-[#161310] border-[#F5ECE0]/18 text-[#E6DDD0] hover:border-[#D89C42]'
                }`}
              >
                <List className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{listFallbackOnly ? 'Hiện lại bản đồ' : 'Chỉ xem danh sách'}</span>
              </button>

              <ShareActionButton
                path={shareDeepLinkPath}
                shareTitle="GÓC ĂN NGON — Bản đồ & Bộ lọc quán ăn Bình Thạnh"
                shareText={`Khám phá quán ăn quanh FTU II Bình Thạnh trên Góc Ăn Ngon.`}
                label="Chia sẻ bộ lọc"
                variant="gold"
              />
            </div>
          </div>

          {/* Shared Smart Map Filter Bar (Reuses Phase 2 Taxonomy + Time + Distance + Smart Local Search) */}
          <div
            className="bg-[#14110E] border border-[#F5ECE0]/12 rounded-2xl p-4 sm:p-5 space-y-3.5"
            aria-label="Bộ lọc bản đồ và danh sách thông minh"
          >
            {/* Row 1: Smart Local Search + Time-based Food Discovery + Grounded Distance + Zone */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
              <label className="relative flex items-center">
                <span className="sr-only">Tìm quán, món ăn, tên đường cũ/mới hoặc mốc nhận diện</span>
                <Search
                  className="w-4 h-4 text-[#D89C42] absolute left-3.5 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  data-testid="smart-local-search-input"
                  value={btFilter.searchQuery}
                  onChange={(e) =>
                    updateBtFilter((prev) => ({ ...prev, searchQuery: e.target.value }))
                  }
                  placeholder="Tìm món, đường đổi tên (D1/D2/D3), viết tắt (XVNT) hoặc mốc (FTU, Hàng Xanh)..."
                  className="w-full min-h-[44px] pl-10 pr-3.5 rounded-xl bg-[#0D0B09] border border-[#F5ECE0]/18 text-[13px] text-[#F5ECE0] placeholder:text-[#8E8272] focus:border-[#D89C42] focus:outline-none"
                />
              </label>

              <label className="relative flex items-center">
                <span className="sr-only">Khám phá theo khung giờ dự kiến</span>
                <Clock
                  className="w-4 h-4 text-[#D89C42] absolute left-3.5 pointer-events-none"
                  aria-hidden="true"
                />
                <select
                  aria-label="Khung giờ khám phá dự kiến"
                  data-testid="time-slot-select"
                  value={timeSlot}
                  onChange={(e) => setTimeSlot(e.target.value as TimeDiscoverySlot)}
                  className="w-full min-h-[44px] pl-10 pr-3.5 rounded-xl bg-[#0D0B09] border border-[#F5ECE0]/18 text-[13px] text-[#F5ECE0] focus:border-[#D89C42] focus:outline-none"
                >
                  {TIME_DISCOVERY_SLOTS.map((slot) => (
                    <option key={slot.id} value={slot.id} className="bg-[#161310]">
                      {slot.id === 'all' ? slot.label : `${slot.label} (${slot.windowLabel})`}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block">
                <span className="sr-only">Khoảng cách đường thẳng ước tính</span>
                <select
                  aria-label="Lọc khoảng cách đường thẳng"
                  data-testid="distance-filter-select"
                  value={maxDistanceMeters === null ? '' : String(maxDistanceMeters)}
                  onChange={(e) =>
                    setMaxDistanceMeters(e.target.value ? Number(e.target.value) : null)
                  }
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#0D0B09] border border-[#F5ECE0]/18 text-[13px] text-[#F5ECE0] focus:border-[#D89C42] focus:outline-none"
                >
                  {DISTANCE_FILTER_OPTIONS.map((opt) => (
                    <option
                      key={opt.label}
                      value={opt.value === null ? '' : String(opt.value)}
                      className="bg-[#161310]"
                    >
                      {opt.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block">
                <span className="sr-only">Khu vực Bình Thạnh</span>
                <select
                  aria-label="Lọc khu vực Bình Thạnh"
                  data-testid="zone-filter-select"
                  value={activeMapZoneId}
                  onChange={(e) => setActiveMapZoneId(e.target.value as BinhThanhZoneId | 'all')}
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#0D0B09] border border-[#F5ECE0]/18 text-[13px] text-[#F5ECE0] focus:border-[#D89C42] focus:outline-none"
                >
                  <option value="all" className="bg-[#161310]">
                    Khu vực: Toàn Bình Thạnh (8 cụm)
                  </option>
                  {BINH_THANH_MAP_ZONES.map((z) => (
                    <option key={z.id} value={z.id} className="bg-[#161310]">
                      {z.shortLabel}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {/* Row 2: Phase 2 Level 1 Categories + Quick Filters + Reset */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                aria-pressed={btFilter.category === 'all'}
                onClick={() =>
                  updateBtFilter((prev) => ({ ...prev, category: 'all', subcategory: 'all' }))
                }
                className={`px-3.5 py-1.5 min-h-[38px] rounded-full text-[12px] sm:text-[13px] font-semibold transition-colors cursor-pointer ${
                  btFilter.category === 'all'
                    ? 'bg-[#F5ECE0] text-[#0D0B09]'
                    : 'border border-[#F5ECE0]/20 text-[#C8BBA8] hover:border-[#F5ECE0]/50 hover:text-[#F5ECE0]'
                }`}
              >
                Tất cả món
              </button>

              {CATEGORY_TREE.map((cat) => {
                const active = btFilter.category === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() =>
                      updateBtFilter((prev) => ({
                        ...prev,
                        category: cat.id,
                        subcategory: 'all',
                      }))
                    }
                    className={`px-3.5 py-1.5 min-h-[38px] rounded-full text-[12px] sm:text-[13px] font-medium transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#F5ECE0] text-[#0D0B09] font-semibold'
                        : 'border border-[#F5ECE0]/20 text-[#C8BBA8] hover:border-[#F5ECE0]/50 hover:text-[#F5ECE0]'
                    }`}
                  >
                    {cat.label}
                  </button>
                );
              })}

              <span className="h-5 w-px bg-[#F5ECE0]/15 mx-1 hidden sm:inline-block" aria-hidden="true" />

              {(
                [
                  { key: 'mustTryOnly', label: 'Must-try', active: btFilter.mustTryOnly },
                  { key: 'easyAccessOnly', label: 'Mặt tiền', active: btFilter.easyAccessOnly },
                  { key: 'wideParkingOnly', label: 'Đỗ xe rộng', active: btFilter.wideParkingOnly },
                  { key: 'ultraBudgetOnly', label: '< 35.000đ', active: btFilter.ultraBudgetOnly },
                ] as const
              ).map((item) => (
                <button
                  key={item.key}
                  type="button"
                  aria-pressed={item.active}
                  onClick={() =>
                    updateBtFilter((prev) => ({ ...prev, [item.key]: !prev[item.key] }))
                  }
                  className={`px-3 py-1.5 min-h-[38px] rounded-full text-[12px] font-medium transition-colors cursor-pointer ${
                    item.active
                      ? 'bg-[#D89C42] text-[#0D0B09] font-semibold'
                      : 'bg-[#0D0B09] border border-[#F5ECE0]/15 text-[#CFC4B4] hover:border-[#D89C42]'
                  }`}
                >
                  {item.label}
                </button>
              ))}

              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={resetAllFilters}
                  data-testid="reset-map-filters-btn"
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 min-h-[38px] rounded-full border border-[#D89C42]/50 text-[12px] font-semibold text-[#D89C42] hover:bg-[#D89C42] hover:text-[#0D0B09] transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Đặt lại</span>
                </button>
              )}
            </div>

            {/* Row 3: Deep Filters (Budget, Taste, Parking, Sort) */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 pt-1">
              <select
                aria-label="Phân khúc giá"
                value={btFilter.priceSegment}
                onChange={(e) =>
                  updateBtFilter((prev) => ({
                    ...prev,
                    priceSegment: e.target.value as PriceSegmentId,
                  }))
                }
                className="min-h-[40px] px-3 rounded-xl bg-[#0D0B09] border border-[#F5ECE0]/15 text-[12px] sm:text-[13px] text-[#F5ECE0] focus:border-[#D89C42] focus:outline-none"
              >
                {PRICE_SEGMENT_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id} className="bg-[#161310]">
                    {opt.label}
                  </option>
                ))}
              </select>

              <select
                aria-label="Khẩu vị đặc trưng"
                value={btFilter.taste}
                onChange={(e) =>
                  updateBtFilter((prev) => ({
                    ...prev,
                    taste: e.target.value as TasteFilter,
                  }))
                }
                className="min-h-[40px] px-3 rounded-xl bg-[#0D0B09] border border-[#F5ECE0]/15 text-[12px] sm:text-[13px] text-[#F5ECE0] focus:border-[#D89C42] focus:outline-none"
              >
                <option value="all" className="bg-[#161310]">Khẩu vị: Tất cả</option>
                <option value="Hài hòa" className="bg-[#161310]">Khẩu vị: Hài hòa</option>
                <option value="Thiên ngọt" className="bg-[#161310]">Khẩu vị: Thiên ngọt</option>
                <option value="Thiên mặn" className="bg-[#161310]">Khẩu vị: Thiên mặn</option>
              </select>

              <select
                aria-label="Vị trí mặt tiền hoặc hẻm"
                value={btFilter.locationType}
                onChange={(e) =>
                  updateBtFilter((prev) => ({
                    ...prev,
                    locationType: e.target.value as LocationTypeFilter,
                  }))
                }
                className="min-h-[40px] px-3 rounded-xl bg-[#0D0B09] border border-[#F5ECE0]/15 text-[12px] sm:text-[13px] text-[#F5ECE0] focus:border-[#D89C42] focus:outline-none"
              >
                <option value="all" className="bg-[#161310]">Vị trí: Tất cả</option>
                <option value="mat_tien" className="bg-[#161310]">Vị trí: Mặt tiền</option>
                <option value="trong_hem" className="bg-[#161310]">Vị trí: Trong hẻm</option>
              </select>

              <select
                aria-label="Sắp xếp kết quả"
                value={btFilter.sortBy}
                onChange={(e) =>
                  updateBtFilter((prev) => ({
                    ...prev,
                    sortBy: e.target.value as SortOptionId,
                  }))
                }
                className="min-h-[40px] px-3 rounded-xl bg-[#0D0B09] border border-[#F5ECE0]/15 text-[12px] sm:text-[13px] text-[#F5ECE0] focus:border-[#D89C42] focus:outline-none"
              >
                {SORT_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id} className="bg-[#161310]">
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* LENS 1: Interactive MapLibre GL JS + OpenFreeMap (Real-World 127 Internal Reference OR Synthetic Demo Fixtures) */}
          {activeLens === 'internal_127_real_map' || activeLens === 'demo_geo_map' || !candidateDbAllowed ? (
            <div className="space-y-4">
              {/* Honest Data Separation Banner */}
              <div
                data-testid="explore-map-policy-banner"
                className="rounded-xl bg-[#161310] border border-[#D89C42]/30 px-4 py-3 flex items-start gap-2.5 text-[12px] sm:text-[13px] text-[#C8BBA8] leading-[1.6]"
              >
                <Info className="w-4 h-4 text-[#D89C42] shrink-0 mt-0.5" aria-hidden="true" />
                {isInternalRealMap ? (
                  <p>
                    <strong className="text-[#F5ECE0]">
                      Lớp bản đồ tham khảo thực tế — Chế độ xem nội bộ (127 hồ sơ Bình Thạnh):
                    </strong>{' '}
                    Bản đồ nền OpenFreeMap hiển thị <strong className="text-[#D89C42] tabular-nums">{activeMapPinCount}</strong> điểm tham khảo đối chiếu trực tuyến từ OpenStreetMap (ODbL 1.0) theo vị trí quán, địa chỉ hoặc mốc nhận diện. Các hồ sơ chỉ có địa chỉ tham khảo hoặc chưa xác định vị trí nằm đầy đủ trong danh sách kèm nút chỉ đường hoặc tìm kiếm trên Google Maps — <strong className="text-[#F5ECE0]">0 điểm xác minh thực địa, 0 pin suy đoán, không trộn dữ liệu mô phỏng.</strong>
                  </p>
                ) : (
                  <p>
                    <strong className="text-[#F5ECE0]">Tách bạch dữ liệu (Chế độ Demo):</strong>{' '}
                    Bản đồ nền là địa lý thật Quận Bình Thạnh (OpenFreeMap); các điểm bán &amp; vùng bán hiển thị bên dưới là{' '}
                    <strong className="text-[#D89C42]">dữ liệu mô phỏng kiểm thử</strong> (không gắn tên quán thật, chưa mở chỉ đường Google Maps trong bản demo). 127 hồ sơ ứng viên nội bộ đã được tách hoàn toàn sang máy chủ quản trị — không hiển thị công khai khi chưa xác minh thực địa.
                  </p>
                )}
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                {/* MAP COLUMN (Mobile-first order-1, Desktop Right 58% = col-span-7 order-2) */}
                {!listFallbackOnly && (
                  <div className="lg:col-span-7 lg:order-2 lg:sticky lg:top-24">
                    <InteractiveMapLibreView
                      evaluatedFixtures={activeMapEntries}
                      layerMode={isInternalRealMap ? 'internal_127_real_reference' : 'demo_fixtures'}
                      selectedFixtureId={selectedFixtureId}
                      onSelectFixture={handleSelectFixtureFromMap}
                      initialCenter={mapCenter}
                      initialZoom={mapZoom}
                      searchAreaBounds={searchAreaBounds}
                      onApplySearchAreaBounds={setSearchAreaBounds}
                      onViewportChange={(center, zoom) => {
                        setMapCenter(center);
                        setMapZoom(zoom);
                      }}
                      userLocation={userLocation}
                      onRequestUserLocation={handleRequestUserLocation}
                      locationNotice={locationNotice}
                      activeTimeSlot={timeSlot}
                      onOpenReportForFixture={(id, name) => setReportTarget({ id, name })}
                      onSwitchToSchematicFallback={() => setActiveLens('candidate_127_schematic')}
                      onSwitchToListFallback={() => setListFallbackOnly(true)}
                      onPersistStateBeforeNavigate={persistCurrentMapState}
                    />
                  </div>
                )}

                {/* SYNCHRONIZED LIST / MOBILE 3-STATE BOTTOM SHEET (Desktop Left 42% = col-span-5 order-1) */}
                <div
                  data-testid="synchronized-map-list"
                  data-mobile-snap={mobileSheetSnap}
                  className={`${
                    listFallbackOnly ? 'lg:col-span-12' : 'lg:col-span-5 lg:order-1'
                  } bg-[#161310] border border-[#F5ECE0]/14 rounded-2xl overflow-hidden flex flex-col`}
                >
                  {/* Mobile Bottom Sheet Handle & 3-State Controls (Peek / Half / Full) */}
                  <div className="px-4 py-3.5 border-b border-[#F5ECE0]/10 bg-[#1B1713] space-y-2.5">
                    <div className="w-10 h-1 rounded-full bg-[#F5ECE0]/25 mx-auto lg:hidden" aria-hidden="true" />
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#D89C42]">
                          {isInternalRealMap
                            ? 'Danh sách 127 hồ sơ nội bộ đồng bộ bản đồ'
                            : 'Danh sách đồng bộ bản đồ (Mô phỏng)'}
                        </p>
                        <p className="text-[13px] text-[#E6DDD0] tabular-nums mt-0.5">
                          <strong>{activeMapEntries.length}</strong> mục khớp bộ lọc ·{' '}
                          <span className="text-[#9E9180]">
                            {isInternalRealMap
                              ? `${activeMapPinCount} có pin OSM · không giới hạn 5 quán`
                              : 'không giới hạn 5 quán như Food Session'}
                          </span>
                        </p>
                      </div>

                      {/* Mobile 3-state snap buttons (Peek / Half / Full) */}
                      {!listFallbackOnly && (
                        <div
                          role="group"
                          aria-label="Chiều cao ngăn danh sách trên di động"
                          className="inline-flex lg:hidden rounded-full bg-[#110E0B] border border-[#F5ECE0]/15 p-0.5 text-[11px]"
                        >
                          {(
                            [
                              { id: 'peek', label: 'Thu gọn' },
                              { id: 'half', label: 'Vừa' },
                              { id: 'full', label: 'Mở rộng' },
                            ] as const
                          ).map((snap) => (
                            <button
                              key={snap.id}
                              type="button"
                              aria-pressed={mobileSheetSnap === snap.id}
                              data-testid={`sheet-snap-${snap.id}`}
                              onClick={() => cycleMobileSheet(snap.id)}
                              className={`px-2.5 py-1.5 min-h-[34px] rounded-full font-semibold transition-colors cursor-pointer ${
                                mobileSheetSnap === snap.id
                                  ? 'bg-[#D89C42] text-[#0D0B09]'
                                  : 'text-[#C8BBA8]'
                              }`}
                            >
                              {snap.label}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    {timeSlot !== 'all' && !isInternalRealMap && (
                      <p className="text-[11px] text-[#D89C42] flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>
                          Đang lọc theo <strong>lịch bán dự kiến</strong> (không phải trạng thái mở cửa thời gian thực).
                        </span>
                      </p>
                    )}
                    {isInternalRealMap && timeSlot !== 'all' && (
                      <p className="text-[11px] text-[#B4A796] flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5 shrink-0 text-[#D89C42]" aria-hidden="true" />
                        <span>
                          127 hồ sơ nội bộ chưa có lịch giờ bán khảo sát thực địa nên bộ lọc khung giờ chưa loại trừ hồ sơ.
                        </span>
                      </p>
                    )}
                  </div>

                  {/* Synchronized List Body */}
                  {activeMapEntries.length === 0 ? (
                    <div className="p-8 text-center space-y-3.5">
                      <p className="font-display-preview text-[20px] text-[#F5ECE0]">
                        {isInternalRealMap
                          ? 'Không tìm thấy hồ sơ nào khớp bộ lọc trong 127 địa điểm.'
                          : 'Không tìm thấy điểm mô phỏng nào khớp bộ lọc.'}
                      </p>
                      <p className="text-[13px] text-[#9E9180] leading-[1.6]">
                        Hệ thống không tự động nới lỏng bộ lọc. Bạn có thể đặt lại bộ lọc hoặc bỏ khung vùng bản đồ.
                      </p>
                      <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                        <button
                          type="button"
                          onClick={resetAllFilters}
                          className="px-5 py-2.5 min-h-[42px] rounded-full bg-[#F5ECE0] text-[#0D0B09] text-[13px] font-semibold hover:bg-[#D89C42] transition-colors cursor-pointer"
                        >
                          Đặt lại bộ lọc
                        </button>
                        {zeroResultExternalSearch?.url && (
                          <a
                            href={zeroResultExternalSearch.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            data-testid="zero-result-gmaps-fallback"
                            className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[42px] rounded-full border border-[#D89C42]/60 bg-[#1D1813] text-[#F5ECE0] text-[13px] font-semibold hover:bg-[#D89C42] hover:text-[#0D0B09] transition-colors"
                          >
                            <Search className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>{zeroResultExternalSearch.buttonLabel}</span>
                          </a>
                        )}
                      </div>
                    </div>
                  ) : (
                    <ul
                      data-report-version={reportVersion}
                      className={`divide-y divide-[#F5ECE0]/10 overflow-y-auto transition-all duration-200 ${
                        listFallbackOnly
                          ? 'grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 divide-y-0 gap-px bg-[#F5ECE0]/10'
                          : `${mobileSheetHeightClass} lg:max-h-[620px]`
                      }`}
                    >
                      {activeMapEntries.slice(0, mapListPageSize).map((entry) => {
                        const isSelected = entry.fixture.id === selectedFixtureId;
                        const localReports = getLocalReportsForVendor(entry.fixture.id);
                        return (
                          <li
                            key={entry.fixture.id}
                            ref={(el) => {
                              listCardRefs.current[entry.fixture.id] = el;
                            }}
                            data-testid={`map-list-item-${entry.fixture.id}`}
                            data-selected={isSelected ? 'true' : 'false'}
                            className={`p-4 transition-colors space-y-2.5 ${
                              isSelected
                                ? 'bg-[#241D14] ring-1 ring-inset ring-[#D89C42]/60'
                                : 'bg-[#161310] hover:bg-[#1C1813]'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-3">
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedFixtureId(entry.fixture.id);
                                  void trackAnalyticsEvent({
                                    eventType: 'map_list_selected',
                                    catalogMode: isInternalPreview ? 'internal_preview' : 'public_demo',
                                    discoveryMethod: 'explore_map',
                                    vendorId: entry.fixture.id,
                                    metadata: { source_surface: 'explore_sync_list' },
                                    adminToken: isInternalPreview ? adminToken : null,
                                  });
                                }}
                                className="text-left min-w-0 flex-1 space-y-1.5 cursor-pointer"
                              >
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#D89C42]">
                                    {entry.fixture.categoryLabel}
                                  </span>
                                  {entry.enrichment ? (
                                    <LocationConfidenceBadge
                                      level={entry.enrichment.locationMatchLevel}
                                      compact
                                      isDuplicateReview={entry.enrichment.isDuplicateReview}
                                      hasMapPin={entry.hasValidMapCoordinates}
                                    />
                                  ) : (
                                    <>
                                      <span className="text-[#9E9180]" aria-hidden="true">·</span>
                                      <span className="text-[11px] text-[#C8BBA8]">
                                        {entry.fixture.streetVendorType === 'multi_location_vendor'
                                          ? `Đa điểm (${entry.fixture.sellingPoints.length} khung giờ)`
                                          : entry.fixture.streetVendorType === 'expected_area_demo'
                                          ? 'Vùng bán dự kiến'
                                          : entry.fixture.streetVendorType === 'scheduled_mobile_cart'
                                          ? 'Xe đẩy theo lịch'
                                          : 'Điểm cố định mẫu'}
                                      </span>
                                    </>
                                  )}
                                </div>

                                <h3 className="font-display-preview text-[18px] font-medium text-[#F5ECE0] leading-snug">
                                  {entry.fixture.name}
                                </h3>

                                <p className="text-[12px] text-[#C8BBA8] line-clamp-1">
                                  {entry.fixture.mustTry
                                    ? `Must-try: ${entry.fixture.mustTry} · ${entry.fixture.dishes}`
                                    : entry.fixture.dishes}
                                </p>

                                {entry.activePoint && (
                                  <p className="text-[12px] text-[#9E9180] flex items-start gap-1">
                                    <MapPin
                                      className="w-3.5 h-3.5 text-[#D89C42] shrink-0 mt-0.5"
                                      aria-hidden="true"
                                    />
                                    <span className="line-clamp-1">
                                      {entry.candidatePlace
                                        ? entry.candidatePlace.address
                                        : entry.activePoint.landmarkHint}
                                    </span>
                                  </p>
                                )}

                                {!entry.candidatePlace && entry.activePoint && (
                                  <p className="text-[11px] text-[#9E9180] flex items-center gap-1">
                                    <Clock className="w-3 h-3 text-[#D89C42] shrink-0" aria-hidden="true" />
                                    <span className="truncate">{entry.activePoint.expectedHoursLabel}</span>
                                  </p>
                                )}

                                {entry.hasValidMapCoordinates && (
                                  <p className="text-[11px] text-[#B4A796]">
                                    {formatHonestDistanceLabel(entry.distanceMeters, referenceOriginLabel)}
                                  </p>
                                )}

                                {entry.excludedFromMapReason && (
                                  <p
                                    data-testid={`unmapped-reason-${entry.fixture.id}`}
                                    className={`inline-flex items-start gap-1.5 px-2.5 py-1 rounded-lg text-[11px] ${
                                      entry.matchLevelCode === 'B'
                                        ? 'bg-[#2B2110]/70 border border-[#D89C42]/35 text-[#F6D38E]'
                                        : 'bg-[#9B2929]/20 border border-[#E06B6B]/40 text-[#FFB4B4]'
                                    }`}
                                  >
                                    <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden="true" />
                                    <span>{entry.excludedFromMapReason}</span>
                                  </p>
                                )}

                                {localReports.length > 0 && (
                                  <p
                                    data-testid={`list-report-badge-${entry.fixture.id}`}
                                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#D89C42]/15 border border-[#D89C42]/45 text-[11px] text-[#F5D69E]"
                                  >
                                    <AlertTriangle className="w-3 h-3 shrink-0" aria-hidden="true" />
                                    <span>
                                      Có {localReports.length} báo cáo Demo cục bộ trong phiên (chưa kiểm duyệt — không tự sửa dữ liệu gốc)
                                    </span>
                                  </p>
                                )}
                              </button>

                              <div className="text-right shrink-0 flex flex-col items-end gap-2">
                                <p className="text-[13px] font-semibold text-[#D89C42] tabular-nums whitespace-nowrap">
                                  {entry.fixture.priceText}
                                </p>
                                <span className="text-[11px] text-[#9E9180]">
                                  {entry.fixture.priceUnitLabel}
                                </span>
                                <Link
                                  to={`/vendors/${entry.fixture.slug}`}
                                  onClick={persistCurrentMapState}
                                  className="text-[11px] font-semibold text-[#F5ECE0] hover:text-[#D89C42] underline underline-offset-4 whitespace-nowrap"
                                >
                                  Hồ sơ →
                                </Link>
                              </div>
                            </div>

                            {entry.candidatePlace && (
                              <div className="pt-1 flex flex-wrap items-center justify-between gap-2">
                                <VendorNavigationAction
                                  place={entry.candidatePlace}
                                  compact
                                  testIdPrefix={`list-gmaps-${entry.fixture.id}`}
                                  analyticsContext={{
                                    discoveryMethod: 'explore_map',
                                    surface: 'explore_sync_list',
                                  }}
                                />
                              </div>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  )}

                  {activeMapEntries.length > mapListPageSize && (
                    <div className="p-3 bg-[#1B1713] border-t border-[#F5ECE0]/10 text-center">
                      <button
                        type="button"
                        onClick={() => setMapListPageSize((prev) => prev + 24)}
                        className="w-full py-2 min-h-[40px] rounded-xl border border-[#F5ECE0]/18 text-[12px] font-semibold text-[#D89C42] hover:border-[#D89C42] hover:bg-[#241D14] transition-colors cursor-pointer"
                      >
                        Xem thêm ({Math.min(mapListPageSize, activeMapEntries.length)} / {activeMapEntries.length} mục)
                      </button>
                    </div>
                  )}

                  {/* Mobile quick expand bar when in peek mode */}
                  {!listFallbackOnly && mobileSheetSnap === 'peek' && activeMapEntries.length > 0 && (
                    <button
                      type="button"
                      onClick={() => cycleMobileSheet('half')}
                      className="lg:hidden w-full py-2.5 bg-[#1B1713] border-t border-[#F5ECE0]/10 text-[12px] font-semibold text-[#D89C42] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <ChevronUp className="w-4 h-4" aria-hidden="true" />
                      <span>Mở danh sách {activeMapEntries.length} quán</span>
                    </button>
                  )}
                  {!listFallbackOnly && mobileSheetSnap === 'full' && (
                    <button
                      type="button"
                      onClick={() => cycleMobileSheet('half')}
                      className="lg:hidden w-full py-2.5 bg-[#1B1713] border-t border-[#F5ECE0]/10 text-[12px] font-semibold text-[#C8BBA8] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <ChevronDown className="w-4 h-4" aria-hidden="true" />
                      <span>Thu gọn để xem bản đồ</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          ) : (
            /* LENS 2: Fallback BinhThanhMap SVG Schematic Illustration + 127 Candidate DB Synchronized List */
            <div className="space-y-4">
              <div className="rounded-xl bg-[#161310] border border-[#D89C42]/30 px-4 py-3 flex items-start gap-2.5 text-[12px] sm:text-[13px] text-[#C8BBA8] leading-[1.6]">
                <Info className="w-4 h-4 text-[#D89C42] shrink-0 mt-0.5" aria-hidden="true" />
                <p>
                  <strong className="text-[#F5ECE0]">Sơ đồ minh họa (SVG) cho cụm tuyến đường Bình Thạnh (Demo):</strong>{' '}
                  Sơ đồ minh họa phân bố các điểm mẫu theo 8 cụm tuyến đường quanh FTU II (dùng làm phương án dự phòng trực quan khi thiết bị không tải được bản đồ vector).
                </p>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
                {!listFallbackOnly && (
                  <div className="lg:col-span-7 space-y-3.5">
                    <BinhThanhMap
                      places={filteredBinhThanh}
                      activeZoneId={activeMapZoneId}
                      onZoneChange={setActiveMapZoneId}
                      onInspectPlace={setSelectedPlace}
                    />
                  </div>
                )}

                <div className={listFallbackOnly ? 'lg:col-span-12' : 'lg:col-span-5'}>
                  <div className="bg-[#161310] border border-[#F5ECE0]/12 rounded-2xl overflow-hidden">
                    <div className="px-5 py-4 border-b border-[#F5ECE0]/10 bg-[#1B1713] flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#D89C42]">
                          {activeMapZoneId === 'all'
                            ? 'Toàn bộ cụm đường Bình Thạnh (Dữ liệu mô phỏng)'
                            : BINH_THANH_MAP_ZONES.find((z) => z.id === activeMapZoneId)?.label}
                        </p>
                        <p className="text-[13px] text-[#C8BBA8] tabular-nums mt-0.5">
                          {mapZonePlaces.length} điểm mẫu mô phỏng · Không phải điểm bán đã công bố
                        </p>
                      </div>
                      {activeMapZoneId !== 'all' && (
                        <button
                          type="button"
                          onClick={() => setActiveMapZoneId('all')}
                          className="text-[12px] font-semibold text-[#D89C42] hover:text-[#F5ECE0] underline underline-offset-4 cursor-pointer"
                        >
                          Tất cả 8 cụm
                        </button>
                      )}
                    </div>

                    {mapZonePlaces.length === 0 ? (
                      <div className="p-7 text-center space-y-3">
                        <p className="font-display-preview text-[20px] text-[#F5ECE0]">
                          Không có quán ứng viên nào khớp trong cụm đường này.
                        </p>
                        <button
                          type="button"
                          onClick={resetAllFilters}
                          className="px-5 py-2.5 min-h-[42px] rounded-full bg-[#F5ECE0] text-[#0D0B09] text-[13px] font-semibold hover:bg-[#D89C42] transition-colors cursor-pointer"
                        >
                          Đặt lại bộ lọc
                        </button>
                      </div>
                    ) : (
                      <ul
                        className={`divide-y divide-[#F5ECE0]/10 ${
                          listFallbackOnly
                            ? 'grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 divide-y-0 gap-px bg-[#F5ECE0]/10'
                            : 'max-h-[600px] overflow-y-auto'
                        }`}
                      >
                        {mapZonePlaces.slice(0, listFallbackOnly ? 36 : 24).map((place) => (
                          <li
                            key={place.id}
                            className="p-4 bg-[#161310] hover:bg-[#1C1813] transition-colors flex items-start justify-between gap-3"
                          >
                            <div className="min-w-0 space-y-1">
                              <Link
                                to={`/vendors/${place.slug}`}
                                onClick={persistCurrentMapState}
                                className="font-display-preview text-[18px] font-medium text-[#F5ECE0] hover:text-[#D89C42] transition-colors block truncate"
                              >
                                {place.name}
                              </Link>
                              <p className="text-[12px] text-[#9E9180] flex items-center gap-1 truncate">
                                <MapPin className="w-3.5 h-3.5 text-[#D89C42] shrink-0" aria-hidden="true" />
                                <span className="truncate">{place.address}</span>
                              </p>
                              <p className="text-[12px] text-[#C8BBA8] truncate">
                                {place.mustTry ? `Must-try: ${place.mustTry}` : place.mainDishes}
                              </p>
                            </div>

                            <div className="text-right shrink-0 space-y-1">
                              <p className="text-[13px] font-semibold text-[#D89C42] tabular-nums whitespace-nowrap">
                                {place.priceText}
                              </p>
                              <p className="text-[11px] text-[#9E9180]">
                                {getLocationTypeLabel(place.locationType)}
                              </p>
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Section 02 — Full Bình Thạnh 127-Place 2-Tier Candidate Catalog (Demo Mode ONLY — Blocked in Production/Pilot) */}
      {candidateDbAllowed && (
      <section
        aria-labelledby="explore-catalog-heading"
        className="py-12 sm:py-16"
      >
        <div className="max-w-[1320px] mx-auto px-5 sm:px-8 space-y-8">
          <RevealOnScroll variant="heading">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div className="space-y-2 max-w-2xl">
                <p className="text-[12px] font-semibold tracking-[0.18em] uppercase text-[#D89C42]">
                  {isInternalPreview
                    ? `02 · Chế độ xem nội bộ · Danh bạ ${allBinhThanhPlaces.length} hồ sơ ứng viên Bình Thạnh (0 GPS xác minh)`
                    : '02 · Danh bạ mẫu mô phỏng quanh Bình Thạnh (Demo Only · Không chứa Candidate DB)'}
                </p>
                <h2
                  id="explore-catalog-heading"
                  className="font-display-preview text-[28px] sm:text-[36px] font-medium leading-[1.12] text-[#F5ECE0]"
                >
                  Bộ lọc 2 cấp{' '}
                  <em className="italic font-normal text-[#D89C42]">
                    theo đúng nhu cầu sinh viên.
                  </em>
                </h2>
                <p className="text-[13px] text-[#9E9180] leading-[1.6]">
                  {isInternalPreview
                    ? `${bannerText} Hỗ trợ tìm toàn bộ ${allBinhThanhPlaces.length} hồ sơ ứng viên theo tên đường cũ/mới (D1 ↔ Nguyễn Văn Thương, D2 ↔ Nguyễn Gia Trí, D3 ↔ Võ Oanh), viết tắt (XVNT, UVK, ĐBP) và mốc tham chiếu quanh FTU CSII. Quán chưa có tọa độ GPS xác minh vẫn xuất hiện đầy đủ tại đây và không tạo pin giả trên bản đồ.`
                    : 'Hỗ trợ tìm theo tên đường đã đổi tên (D1 ↔ Nguyễn Văn Thương, D2 ↔ Nguyễn Gia Trí, D3 ↔ Võ Oanh), viết tắt tuyến đường (XVNT, UVK, ĐBP) và mốc tham chiếu (FTU CSII · Đường D5, Ngã tư Hàng Xanh). Danh bạ bên dưới sử dụng dữ liệu mô phỏng cho chế độ Demo; 127 hồ sơ ứng viên nội bộ chỉ quản lý tại Cổng quản trị có phân quyền.'}
                </p>
              </div>
              <p
                data-testid="explore-catalog-count"
                className="text-[14px] font-medium text-[#D89C42] tabular-nums shrink-0"
              >
                {isInternalPreview
                  ? `Đang hiển thị ${filteredBinhThanh.length} / ${allBinhThanhPlaces.length} hồ sơ ứng viên nội bộ`
                  : `Đang hiển thị ${filteredBinhThanh.length} / ${allBinhThanhPlaces.length} điểm mẫu mô phỏng (Demo)`}
              </p>
            </div>
          </RevealOnScroll>

          {/* Level 2 Subcategories (when a Level 1 category is selected) */}
          {activeCategoryNode && (
            <div
              role="group"
              aria-label={`Danh mục con của ${activeCategoryNode.label}`}
              className="flex flex-wrap items-center gap-2 pl-3 border-l-2 border-[#D89C42]/60 motion-filter-settle"
            >
              <span className="text-[12px] uppercase tracking-[0.14em] text-[#D89C42] font-semibold mr-1">
                {activeCategoryNode.label}:
              </span>
              <button
                type="button"
                aria-pressed={btFilter.subcategory === 'all'}
                onClick={() => updateBtFilter((prev) => ({ ...prev, subcategory: 'all' }))}
                className={`px-3.5 py-1.5 min-h-[38px] rounded-full text-[13px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  btFilter.subcategory === 'all'
                    ? 'bg-[#D89C42] text-[#0D0B09]'
                    : 'border border-[#D89C42]/35 text-[#E6DDD0] hover:border-[#D89C42]'
                }`}
              >
                Tất cả nhóm con
              </button>
              {activeCategoryNode.subcategories.map((sub) => {
                const active = btFilter.subcategory === sub.id;
                return (
                  <button
                    key={sub.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => updateBtFilter((prev) => ({ ...prev, subcategory: sub.id }))}
                    className={`px-3.5 py-1.5 min-h-[38px] rounded-full text-[13px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? 'bg-[#D89C42] text-[#0D0B09]'
                        : 'border border-[#D89C42]/35 text-[#E6DDD0] hover:border-[#D89C42]'
                    }`}
                  >
                    {sub.label}
                  </button>
                );
              })}
            </div>
          )}

          {/* Filtered 2-Column Editorial Catalog List */}
          <div key={btTransitionKey} className="motion-filter-settle">
            {filteredBinhThanh.length === 0 ? (
              <div className="bg-[#161310] border border-[#F5ECE0]/12 rounded-2xl p-8 sm:p-10 text-center space-y-4">
                <h3 className="font-display-preview text-[24px] text-[#F5ECE0]">
                  Không có quán ứng viên nào khớp đồng thời các tiêu chí bạn chọn.
                </h3>
                <p className="text-[15px] text-[#B4A796] max-w-xl mx-auto leading-[1.7]">
                  Bộ lọc áp dụng chính xác theo tiêu chí đã chọn và không tự ý nới lỏng điều kiện. Bạn có thể đặt lại bộ lọc để xem toàn bộ {allBinhThanhPlaces.length} bản ghi tại Bình Thạnh.
                </p>
                <div className="flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={resetAllFilters}
                    className="inline-flex items-center justify-center gap-2 px-6 py-3 min-h-[44px] rounded-full bg-[#F5ECE0] text-[#0D0B09] text-[14px] font-semibold hover:bg-[#D89C42] transition-colors cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4" aria-hidden="true" />
                    <span>Đặt lại toàn bộ bộ lọc</span>
                  </button>
                  {zeroResultExternalSearch?.url && (
                    <a
                      href={zeroResultExternalSearch.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      data-testid="catalog-zero-result-gmaps-fallback"
                      className="inline-flex items-center justify-center gap-2 px-5 py-3 min-h-[44px] rounded-full border border-[#D89C42]/60 bg-[#1D1813] text-[#F5ECE0] text-[14px] font-semibold hover:bg-[#D89C42] hover:text-[#0D0B09] transition-colors"
                    >
                      <Search className="w-4 h-4" aria-hidden="true" />
                      <span>{zeroResultExternalSearch.buttonLabel}</span>
                    </a>
                  )}
                </div>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-x-12">
                  {visibleBinhThanh.map((place) => {
                    const photo = getBinhThanhCategoryPhoto(place.photoKey);
                    return (
                      <article
                        key={place.id}
                        className="group flex items-center gap-5 py-6 border-b border-[#F5ECE0]/10"
                      >
                        <button
                          type="button"
                          onClick={() => setSelectedPlace(place)}
                          aria-label={`Xem chi tiết ${place.name}`}
                          className="w-20 h-20 sm:w-24 sm:h-24 rounded-full overflow-hidden shrink-0 ring-1 ring-[#F5ECE0]/18 group-hover:ring-[#D89C42] transition-colors duration-200 bg-[#1B1713] cursor-pointer"
                        >
                          <img
                            src={photo}
                            alt={`Ảnh minh họa theo nhóm món cho ${place.name}`}
                            loading="eager"
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover motion-media-zoom"
                          />
                        </button>

                        <div className="flex-1 min-w-0">
                          <div className="flex items-baseline justify-between gap-3">
                            <h3 className="font-display-preview text-[20px] sm:text-[22px] font-medium text-[#F5ECE0] truncate">
                              <button
                                type="button"
                                onClick={() => setSelectedPlace(place)}
                                className="text-left hover:text-[#D89C42] transition-colors truncate max-w-full cursor-pointer"
                              >
                                {place.name}
                              </button>
                            </h3>
                            <span className="text-[14px] sm:text-[15px] font-semibold text-[#D89C42] tabular-nums whitespace-nowrap shrink-0">
                              {place.priceText}{' '}
                              <span className="text-[11px] font-normal text-[#9E9180]">
                                / {inferPriceUnit(place).shortUnit}
                              </span>
                            </span>
                          </div>

                          <p className="mt-1 text-[13px] sm:text-[14px] text-[#C8BBA8] line-clamp-1">
                            {place.mustTry ? (
                              <>
                                <span className="text-[#D89C42] font-medium inline-flex items-center gap-1 mr-1.5">
                                  <Sparkles className="w-3 h-3 inline" aria-hidden="true" />
                                  Must-try: {place.mustTry}
                                </span>
                                · {place.mainDishes}
                              </>
                            ) : (
                              place.mainDishes
                            )}
                          </p>

                          <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] sm:text-[13px] text-[#9E9180]">
                            <span className="truncate max-w-[240px]">{place.address}</span>
                            <span aria-hidden="true">·</span>
                            <span>{place.locationType === 'mat_tien' ? 'Mặt tiền' : 'Trong hẻm'}</span>
                            <span aria-hidden="true">·</span>
                            <span>Đỗ xe {place.parking}</span>
                            <span aria-hidden="true">·</span>
                            <span>{place.taste}</span>
                          </div>

                          {isInternalPreview && (
                            <div className="mt-2.5 flex flex-wrap items-center gap-2">
                              {place.locationEnrichment && (
                                <LocationConfidenceBadge
                                  level={place.locationEnrichment.locationMatchLevel}
                                  compact
                                  isDuplicateReview={place.locationEnrichment.isDuplicateReview}
                                  hasMapPin={place.locationEnrichment.mapDisplayAllowed}
                                />
                              )}
                              <VendorNavigationAction
                                place={place}
                                compact
                                testIdPrefix={`catalog-gmaps-${place.id}`}
                              />
                            </div>
                          )}
                        </div>
                      </article>
                    );
                  })}
                </div>

                {filteredBinhThanh.length > visibleBinhThanh.length && (
                  <div className="pt-8 text-center">
                    <button
                      type="button"
                      onClick={() => setBtPageSize((prev) => prev + 12)}
                      className="inline-flex items-center justify-center gap-2 px-7 py-3 min-h-[46px] rounded-full border border-[#F5ECE0]/25 bg-[#161310] text-[#F5ECE0] text-[14px] font-medium hover:border-[#D89C42] hover:text-[#D89C42] transition-colors cursor-pointer"
                    >
                      <span>
                        Xem thêm quán ({visibleBinhThanh.length} / còn{' '}
                        {filteredBinhThanh.length - visibleBinhThanh.length} quán)
                      </span>
                      <ArrowRight className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                )}
              </>
            )}
          </div>

          <PrototypeNoticeBanner
            theme="dark"
            contextNote="Chế độ Demo (APP_DATA_MODE=demo · ENABLE_REAL_PILOT=false): Bản đồ sử dụng nền địa lý thật OpenFreeMap kết hợp điểm mô phỏng kiểm thử; 127 hồ sơ ứng viên nội bộ đã tách hoàn toàn sang Cổng quản trị có phân quyền (không đóng gói lên giao diện công khai)."
          />
        </div>
      </section>
      )}

      <BinhThanhPlaceDialog
        place={selectedPlace}
        photoSrc={
          selectedPlace ? getBinhThanhCategoryPhoto(selectedPlace.photoKey) : ''
        }
        onClose={() => setSelectedPlace(null)}
      />

      <ReportDialog
        isOpen={Boolean(reportTarget)}
        onClose={() => setReportTarget(null)}
        vendorId={reportTarget?.id ?? ''}
        vendorName={reportTarget?.name ?? ''}
        onSubmitted={() => setReportVersion((prev) => prev + 1)}
      />
    </div>
  );
}
