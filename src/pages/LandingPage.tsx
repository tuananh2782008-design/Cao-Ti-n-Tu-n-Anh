import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Search, SlidersHorizontal, Sparkles } from 'lucide-react';
import { BinhThanhMap } from '../components/BinhThanhMap';
import { BinhThanhPlaceDialog } from '../components/BinhThanhPlaceDialog';
import { EditorialHero } from '../components/EditorialHero';
import { PrototypeNoticeBanner } from '../components/PrototypeNoticeBanner';
import { RevealOnScroll } from '../components/RevealOnScroll';
import {
  CATEGORY_TREE,
  filterAndSortBinhThanhPlaces,
  getLocationTypeLabel,
  hasActiveBinhThanhFilters,
  INITIAL_BINH_THANH_FILTER,
  PRICE_SEGMENT_OPTIONS,
  SORT_OPTIONS,
  type BinhThanhFilterState,
  type BinhThanhPlace,
  type Level1CategoryId,
  type LocationTypeFilter,
  type ParkingFilter,
  type PriceSegmentId,
  type SortOptionId,
  type TasteFilter,
} from '../lib/binh-thanh-catalog';
import { useActiveCatalogPlaces, useInternalPreview } from '../lib/internal-preview-context';
import {
  getOrCreateAnonymousJourneyId,
  getViewportBucket,
  trackAnalyticsEvent,
} from '../lib/analytics-client';
import { getPublicDemoVendors } from '../lib/demo-repository';
import { formatVnd, getVendorTypeLabel } from '../lib/eligibility';
import {
  getBinhThanhCategoryPhoto,
  getVendorPreviewPhoto,
  PREVIEW_HERO_IMAGE,
  PREVIEW_STORY_IMAGE,
} from '../lib/preview-media';

const PAGE_SIZE = 12;

const MARQUEE_DISHES = [
  'Cơm Tấm Sườn Bì',
  'Phở Bò Nóng',
  'Bún Riêu Cua Đồng',
  'Cơm Chay Thanh Đạm',
  'Lẩu Gà Lá É',
  'Gà Nướng Mật Ong',
  'Bánh Tráng Nướng',
  'Chè & Ăn Vặt Sinh Viên',
] as const;

// ANIMATION_SPEC.json M07 recommends max_editorial_examples: 2
const FEATURED_SHOWCASE_IDS = ['v01', 'v03'] as const;

const FEATURED_META: Record<
  string,
  { number: string; tag: string; headlinePrefix: string; headlineItalic: string; narrative: string }
> = {
  v01: {
    number: '01',
    tag: 'Bữa sáng gọn nhanh',
    headlinePrefix: 'Gói xôi nóng hổi',
    headlineItalic: 'trước giờ vào lớp.',
    narrative:
      'Ghi nhận từ xe xôi buổi sáng ngay lối vào khu vực trường — nếp dẻo, chả lụa và hành phi vừa đủ no suốt hai ca học đầu ngày mà không tốn thời gian chờ.',
  },
  v03: {
    number: '02',
    tag: 'Bữa trưa chắc bụng',
    headlinePrefix: 'Đĩa cơm phần ấm áp',
    headlineItalic: 'như bữa cơm nhà.',
    narrative:
      'Quán cơm nhỏ phục vụ sinh viên quanh khu D2 – D5 với mức giá rõ ràng từ đầu buổi, phần ăn đầy đặn và lựa chọn mang đi hoặc ngồi lại linh hoạt.',
  },
};

export function LandingPage() {
  // V3.0 Demo Fair-Discovery fixture vendors (used for Story, Featured Showcase & Schematic Map)
  const allEligibleDemoVendors = useMemo(() => getPublicDemoVendors(), []);

  // Active Catalog: Public Demo (18 synthetic) OR Server-Verified Internal Preview (127 Candidate DB)
  const { isInternalPreview, adminToken } = useInternalPreview();
  const allBinhThanhPlaces = useActiveCatalogPlaces();

  useEffect(() => {
    const catalogMode = isInternalPreview ? 'internal_preview' : 'public_demo';
    const journeyId = getOrCreateAnonymousJourneyId();
    void trackAnalyticsEvent({
      eventType: 'landing_view',
      catalogMode,
      discoveryMethod: 'direct',
      idempotencyKey: `landing:${journeyId}:${catalogMode}`,
      metadata: {
        viewport_bucket: getViewportBucket(),
        route_path: '/',
      },
      adminToken: isInternalPreview ? adminToken : null,
    });
  }, [isInternalPreview, adminToken]);
  const [btFilter, setBtFilter] = useState<BinhThanhFilterState>(INITIAL_BINH_THANH_FILTER);
  const [visibleCount, setVisibleCount] = useState<number>(PAGE_SIZE);
  const [selectedPlace, setSelectedPlace] = useState<BinhThanhPlace | null>(null);
  const [filterTransitionKey, setFilterTransitionKey] = useState<number>(0);

  const filteredPlaces = useMemo(
    () => filterAndSortBinhThanhPlaces(allBinhThanhPlaces, btFilter),
    [allBinhThanhPlaces, btFilter]
  );

  const displayedPlaces = useMemo(
    () => filteredPlaces.slice(0, visibleCount),
    [filteredPlaces, visibleCount]
  );

  const activeCategoryNode = useMemo(
    () => CATEGORY_TREE.find((node) => node.id === btFilter.category) ?? null,
    [btFilter.category]
  );

  const isFiltered = hasActiveBinhThanhFilters(btFilter);

  const updateFilter = (updater: (prev: BinhThanhFilterState) => BinhThanhFilterState) => {
    setBtFilter(updater);
    setVisibleCount(PAGE_SIZE);
    setFilterTransitionKey((k) => k + 1);
  };

  const handleSelectCategory = (category: Level1CategoryId) => {
    updateFilter((prev) => ({
      ...prev,
      category,
      subcategory: 'all',
    }));
  };

  const resetFilters = () => {
    updateFilter(() => INITIAL_BINH_THANH_FILTER);
  };

  const featuredVendors = useMemo(() => {
    const byId = new Map(allEligibleDemoVendors.map((v) => [v.id, v]));
    return FEATURED_SHOWCASE_IDS.map((id) => byId.get(id)).filter(
      (v): v is NonNullable<typeof v> => Boolean(v)
    );
  }, [allEligibleDemoVendors]);

  const storyVendors = useMemo(
    () => allEligibleDemoVendors.filter((v) => v.approvedStory !== null),
    [allEligibleDemoVendors]
  );
  const leadStory = storyVendors[0] ?? null;

  const discoveryGallery = [
    {
      index: '01',
      to: '/food-session',
      label: 'Food Session',
      caption: 'Chọn theo khẩu vị, ngân sách & dị ứng — tối đa 5 gợi ý công bằng',
      image: getVendorPreviewPhoto('v03', '/images/demo/v03.svg'),
      alt: 'Đĩa cơm phần Sài Gòn minh họa cho chế độ Food Session',
    },
    {
      index: '02',
      to: '/surprise',
      label: 'Surprise Me!',
      caption: 'Gợi ý ngẫu nhiên có trọng số công bằng, tối đa 3 lượt không lặp',
      image: getVendorPreviewPhoto('v02', '/images/demo/v02.svg'),
      alt: 'Ổ bánh mì ốp la minh họa cho tính năng Surprise Me',
    },
    {
      index: '03',
      to: '/explore',
      label: 'Khám phá bản đồ',
      caption: 'Xem khoảng cách ước tính quanh trường và lịch bán dự kiến',
      image: PREVIEW_HERO_IMAGE.src,
      alt: 'Xe đẩy ẩm thực vỉa hè Sài Gòn minh họa cho bản đồ khám phá',
    },
  ];

  return (
    <div className="bg-[#0D0B09] text-[#F5ECE0]">
      {/* Section 01 — Full-Bleed Hero with Uploaded Collage Background + M03 Motion */}
      <EditorialHero />

      {/* Section 02 — Editorial Dish Strip (calm, pauses on hover/focus, stops on reduced-motion) */}
      <section
        aria-label="Các món ăn quen thuộc tại Bình Thạnh"
        className="border-y border-[#F5ECE0]/10 bg-[#120F0C] py-5 overflow-hidden select-none"
      >
        <div className="animate-editorial-marquee items-center">
          {[0, 1].map((loopIndex) => (
            <div
              key={loopIndex}
              aria-hidden={loopIndex === 1}
              className="flex items-center shrink-0"
            >
              {MARQUEE_DISHES.map((dish, idx) => (
                <span
                  key={`${loopIndex}-${dish}`}
                  className="inline-flex items-center whitespace-nowrap"
                >
                  <span
                    className={`font-display-preview text-[22px] sm:text-[28px] px-5 sm:px-7 ${
                      idx % 2 === 1
                        ? 'italic text-[#D89C42] font-normal'
                        : 'text-[#F5ECE0]/90 font-medium'
                    }`}
                  >
                    {dish}
                  </span>
                  <span aria-hidden="true" className="text-[#D89C42]/50 text-[12px]">
                    ✦
                  </span>
                </span>
              ))}
            </div>
          ))}
        </div>
      </section>

      {/* Section 03 — Editorial Story Split with Drop Cap (M05 one-time reveal) */}
      <section
        id="stories-preview"
        aria-labelledby="stories-heading"
        className="py-16 sm:py-24 lg:py-28 border-b border-[#F5ECE0]/10"
      >
        <div className="max-w-[1280px] mx-auto px-5 sm:px-8 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-16 items-center">
          <RevealOnScroll variant="media" className="lg:col-span-6">
            <figure className="relative rounded-2xl overflow-hidden border border-[#F5ECE0]/10 bg-[#161310]">
              <div className="aspect-[4/3]">
                <img
                  src={PREVIEW_STORY_IMAGE.src}
                  alt={PREVIEW_STORY_IMAGE.alt}
                  loading="eager"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover block"
                />
              </div>
              <div
                aria-hidden="true"
                className="absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-[#0D0B09]/90 via-[#0D0B09]/45 to-transparent"
              />
              <figcaption className="absolute bottom-4 left-5 right-5 text-[13px] text-[#E6DDD0]/90">
                Hình minh họa không khí quán ăn vỉa hè Sài Gòn cho bản xem trước — không phải chân dung người bán thực tế.
              </figcaption>
            </figure>
          </RevealOnScroll>

          <RevealOnScroll variant="heading" delayMs={100} className="lg:col-span-6 space-y-6">
            <p className="text-[12px] font-semibold tracking-[0.2em] uppercase text-[#D89C42]">
              Chuyện góc phố · Khảo sát thực địa
            </p>

            <h2
              id="stories-heading"
              className="font-display-preview text-[34px] sm:text-[44px] lg:text-[50px] font-medium leading-[1.1] tracking-[-0.015em] text-[#F5ECE0]"
            >
              Từ góc vỉa hè quen thuộc đến{' '}
              <em className="italic font-normal text-[#D89C42]">
                cơ hội hiện diện công bằng.
              </em>
            </h2>

            <p className="editorial-drop-cap text-[16px] sm:text-[17px] text-[#CFC4B4] leading-[1.78]">
              Đằng sau mỗi ổ bánh mì giòn hay tô bún nóng gần cổng trường là nhịp mưu sinh bền bỉ của những cô chú giữ bếp từng ngày. Góc Ăn Ngon được nhóm sinh viên xây dựng hoàn toàn phi lợi nhuận để những xe đẩy và quán nhỏ có cơ hội được tìm thấy công bằng hơn.
            </p>

            <p className="text-[15px] sm:text-[16px] text-[#A89B89] leading-[1.75]">
              Mọi hồ sơ và câu chuyện đều chỉ hiển thị khi có sự đồng thuận rõ ràng của người bán, ghi rõ nguồn khảo sát và ngày cập nhật — không tô hồng hoàn cảnh, không xếp hạng trả phí và không cấp chứng nhận an toàn thực phẩm.
            </p>

            {leadStory && (
              <div className="pt-5 border-t border-[#F5ECE0]/10 flex flex-wrap items-center justify-between gap-4 text-[14px]">
                <div className="space-y-0.5">
                  <p className="text-[#F5ECE0] font-medium">
                    Hồ sơ mẫu tiêu biểu: {leadStory.name}
                  </p>
                  <p className="text-[#B4A796] tabular-nums">
                    {getVendorTypeLabel(leadStory.vendorType)} ·{' '}
                    <span className="text-[#D89C42] font-medium">
                      {formatVnd(leadStory.featuredItem.priceVnd)}
                    </span>{' '}
                    · {leadStory.scheduleSummary}
                  </p>
                </div>

                <Link
                  to="/stories"
                  className="inline-flex items-center gap-2 text-[#D89C42] hover:text-[#F5ECE0] font-medium transition-colors whitespace-nowrap"
                >
                  <span>Đọc Chuyện góc phố</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </Link>
              </div>
            )}
          </RevealOnScroll>
        </div>
      </section>

      {/* Section 04 — Bình Thạnh Food Database & 2-Tier Filter System (M06 180ms transitions) */}
      <section
        id="binh-thanh-catalog"
        aria-labelledby="collection-heading"
        className="py-16 sm:py-24 lg:py-28 border-b border-[#F5ECE0]/10 bg-[#100E0B]"
      >
        <div className="max-w-[1280px] mx-auto px-5 sm:px-8">
          <RevealOnScroll variant="heading">
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
              <div className="space-y-3">
                <p className="text-[12px] font-semibold tracking-[0.2em] uppercase text-[#D89C42]">
                  Danh bạ ẩm thực Bình Thạnh · Bộ lọc 2 cấp
                </p>
                <h2
                  id="collection-heading"
                  className="font-display-preview text-[36px] sm:text-[48px] lg:text-[54px] font-medium leading-[1.08] tracking-[-0.015em] text-[#F5ECE0]"
                >
                  Quán nhỏ quen đường,{' '}
                  <em className="italic font-normal text-[#D89C42]">hương vị đậm đà.</em>
                </h2>
                {/* Section I: Default baseline criteria notice */}
                <p className="text-[13px] text-[#9E9180] leading-[1.6] max-w-2xl">
                  Tiêu chí mặc định: Quán địa phương, quán gia đình, quán vỉa hè/hẻm tại Bình Thạnh ưu tiên sạch sẽ · Ghi nhận cộng đồng trong bản thử nghiệm, không thay thế chứng nhận ATTP.
                </p>
              </div>

              <div className="space-y-1.5 lg:text-right max-w-md">
                <p className="text-[15px] text-[#B4A796] leading-[1.6]">
                  Dữ liệu tổng hợp {allBinhThanhPlaces.length} quán ăn khu vực Bình Thạnh theo 6 nhóm món, bộ lọc nhanh và tiêu chí khẩu vị.
                </p>
                <p
                  data-testid="bt-result-count"
                  className="text-[13px] text-[#D89C42] font-medium tabular-nums"
                >
                  Đang tìm thấy {filteredPlaces.length} / {allBinhThanhPlaces.length} quán phù hợp
                </p>
              </div>
            </div>
          </RevealOnScroll>

          {/* Complete FILTER_29502e24 Filter Console */}
          <div
            aria-label="Hệ thống bộ lọc quán ăn Bình Thạnh"
            className="mt-9 pb-7 border-b border-[#F5ECE0]/10 space-y-5"
          >
            {/* Level 1 Categories (Section III) */}
            <div
              role="group"
              aria-label="Danh mục loại đồ ăn cấp 1"
              className="flex flex-wrap items-center gap-2"
            >
              <button
                type="button"
                aria-pressed={btFilter.category === 'all'}
                onClick={() => handleSelectCategory('all')}
                className={`px-4 py-2 min-h-[42px] rounded-full text-[14px] font-medium transition-colors duration-150 whitespace-nowrap shrink-0 ${
                  btFilter.category === 'all'
                    ? 'bg-[#F5ECE0] text-[#0D0B09]'
                    : 'border border-[#F5ECE0]/18 text-[#C8BBA8] hover:border-[#D89C42] hover:text-[#F5ECE0]'
                }`}
              >
                Tất cả ({allBinhThanhPlaces.length})
              </button>
              {CATEGORY_TREE.map((cat) => {
                const active = btFilter.category === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => handleSelectCategory(cat.id)}
                    className={`px-4 py-2 min-h-[42px] rounded-full text-[14px] font-medium transition-colors duration-150 whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-[#F5ECE0] text-[#0D0B09]'
                        : 'border border-[#F5ECE0]/18 text-[#C8BBA8] hover:border-[#D89C42] hover:text-[#F5ECE0]'
                    }`}
                  >
                    {cat.label}
                  </button>
                );
              })}
            </div>

            {/* Level 2 Subcategories (expands cleanly when a Level-1 category is active) */}
            {activeCategoryNode && (
              <div
                key={activeCategoryNode.id}
                role="group"
                aria-label={`Danh mục con của ${activeCategoryNode.label}`}
                className="flex flex-wrap items-center gap-2 pl-1 motion-filter-settle"
              >
                <span className="text-[12px] uppercase tracking-[0.14em] text-[#D89C42] mr-1 whitespace-nowrap">
                  Nhóm {activeCategoryNode.label}:
                </span>
                <button
                  type="button"
                  aria-pressed={btFilter.subcategory === 'all'}
                  onClick={() =>
                    updateFilter((prev) => ({ ...prev, subcategory: 'all' }))
                  }
                  className={`px-3.5 py-1.5 min-h-[38px] rounded-full text-[13px] font-medium transition-colors duration-150 whitespace-nowrap shrink-0 ${
                    btFilter.subcategory === 'all'
                      ? 'bg-[#D89C42] text-[#0D0B09]'
                      : 'border border-[#D89C42]/35 text-[#E6DDD0] hover:border-[#D89C42]'
                  }`}
                >
                  Tất cả {activeCategoryNode.label}
                </button>
                {activeCategoryNode.subcategories.map((sub) => {
                  const active = btFilter.subcategory === sub.id;
                  return (
                    <button
                      key={sub.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() =>
                        updateFilter((prev) => ({ ...prev, subcategory: sub.id }))
                      }
                      className={`px-3.5 py-1.5 min-h-[38px] rounded-full text-[13px] font-medium transition-colors duration-150 whitespace-nowrap shrink-0 ${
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

            {/* Section II: Quick Filters (4 multi-toggle filters) */}
            <div
              role="group"
              aria-label="Bộ lọc nhanh"
              className="flex flex-wrap items-center gap-2.5 pt-1"
            >
              <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold uppercase tracking-[0.14em] text-[#9E9180] mr-1">
                <SlidersHorizontal className="w-3.5 h-3.5 text-[#D89C42]" aria-hidden="true" />
                <span>Lọc nhanh:</span>
              </span>

              {(
                [
                  {
                    key: 'mustTryOnly',
                    label: 'Ngon / Must-try',
                    active: btFilter.mustTryOnly,
                  },
                  {
                    key: 'easyAccessOnly',
                    label: 'Dễ tiếp cận (Mặt tiền)',
                    active: btFilter.easyAccessOnly,
                  },
                  {
                    key: 'wideParkingOnly',
                    label: 'Có chỗ đỗ xe rộng',
                    active: btFilter.wideParkingOnly,
                  },
                  {
                    key: 'ultraBudgetOnly',
                    label: 'Giá siêu rẻ (< 35.000đ)',
                    active: btFilter.ultraBudgetOnly,
                  },
                ] as const
              ).map((item) => (
                <button
                  key={item.key}
                  type="button"
                  aria-pressed={item.active}
                  onClick={() =>
                    updateFilter((prev) => ({
                      ...prev,
                      [item.key]: !prev[item.key],
                    }))
                  }
                  className={`px-3.5 py-2 min-h-[40px] rounded-full text-[13px] font-medium transition-colors duration-150 whitespace-nowrap shrink-0 ${
                    item.active
                      ? 'bg-[#D89C42] text-[#0D0B09]'
                      : 'bg-[#161310] border border-[#F5ECE0]/15 text-[#CFC4B4] hover:border-[#D89C42]/70 hover:text-[#F5ECE0]'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            {/* Section IV: Deep Filters, Sort & Search */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 pt-1">
              {/* Search input */}
              <label className="relative flex items-center">
                <span className="sr-only">Tìm theo tên quán, món ăn hoặc tên đường</span>
                <Search
                  className="w-4 h-4 text-[#9E9180] absolute left-3.5 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={btFilter.searchQuery}
                  onChange={(e) =>
                    updateFilter((prev) => ({ ...prev, searchQuery: e.target.value }))
                  }
                  placeholder="Tìm quán, món ăn hoặc tên đường..."
                  className="w-full min-h-[42px] pl-10 pr-3.5 rounded-xl bg-[#161310] border border-[#F5ECE0]/15 text-[13px] text-[#F5ECE0] placeholder:text-[#8E8272] focus:border-[#D89C42] focus:outline-none"
                />
              </label>

              {/* Price Segment */}
              <label className="block">
                <span className="sr-only">Phân khúc giá</span>
                <select
                  aria-label="Phân khúc giá"
                  value={btFilter.priceSegment}
                  onChange={(e) =>
                    updateFilter((prev) => ({
                      ...prev,
                      priceSegment: e.target.value as PriceSegmentId,
                    }))
                  }
                  className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#161310] border border-[#F5ECE0]/15 text-[13px] text-[#F5ECE0] focus:border-[#D89C42] focus:outline-none"
                >
                  {PRICE_SEGMENT_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id} className="bg-[#161310]">
                      {opt.label}
                    </option>
                  ))}
                </select>
              </label>

              {/* Location Type */}
              <label className="block">
                <span className="sr-only">Vị trí quán</span>
                <select
                  aria-label="Vị trí quán"
                  value={btFilter.locationType}
                  onChange={(e) =>
                    updateFilter((prev) => ({
                      ...prev,
                      locationType: e.target.value as LocationTypeFilter,
                    }))
                  }
                  className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#161310] border border-[#F5ECE0]/15 text-[13px] text-[#F5ECE0] focus:border-[#D89C42] focus:outline-none"
                >
                  <option value="all" className="bg-[#161310]">
                    Vị trí: Tất cả
                  </option>
                  <option value="mat_tien" className="bg-[#161310]">
                    Vị trí: Mặt tiền
                  </option>
                  <option value="trong_hem" className="bg-[#161310]">
                    Vị trí: Trong hẻm
                  </option>
                </select>
              </label>

              {/* Parking */}
              <label className="block">
                <span className="sr-only">Chỗ đỗ xe</span>
                <select
                  aria-label="Chỗ đỗ xe"
                  value={btFilter.parking}
                  onChange={(e) =>
                    updateFilter((prev) => ({
                      ...prev,
                      parking: e.target.value as ParkingFilter,
                    }))
                  }
                  className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#161310] border border-[#F5ECE0]/15 text-[13px] text-[#F5ECE0] focus:border-[#D89C42] focus:outline-none"
                >
                  <option value="all" className="bg-[#161310]">
                    Đỗ xe: Tất cả
                  </option>
                  <option value="Rộng" className="bg-[#161310]">
                    Đỗ xe: Rộng
                  </option>
                  <option value="Hẹp" className="bg-[#161310]">
                    Đỗ xe: Hẹp
                  </option>
                  <option value="Không có" className="bg-[#161310]">
                    Đỗ xe: Không có
                  </option>
                </select>
              </label>

              {/* Taste */}
              <label className="block">
                <span className="sr-only">Khẩu vị đặc trưng</span>
                <select
                  aria-label="Khẩu vị đặc trưng"
                  value={btFilter.taste}
                  onChange={(e) =>
                    updateFilter((prev) => ({
                      ...prev,
                      taste: e.target.value as TasteFilter,
                    }))
                  }
                  className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#161310] border border-[#F5ECE0]/15 text-[13px] text-[#F5ECE0] focus:border-[#D89C42] focus:outline-none"
                >
                  <option value="all" className="bg-[#161310]">
                    Khẩu vị: Tất cả
                  </option>
                  <option value="Hài hòa" className="bg-[#161310]">
                    Khẩu vị: Hài hòa
                  </option>
                  <option value="Thiên ngọt" className="bg-[#161310]">
                    Khẩu vị: Thiên ngọt
                  </option>
                  <option value="Thiên mặn" className="bg-[#161310]">
                    Khẩu vị: Thiên mặn
                  </option>
                </select>
              </label>

              {/* Sort */}
              <label className="block">
                <span className="sr-only">Sắp xếp theo</span>
                <select
                  aria-label="Sắp xếp theo"
                  value={btFilter.sortBy}
                  onChange={(e) =>
                    updateFilter((prev) => ({
                      ...prev,
                      sortBy: e.target.value as SortOptionId,
                    }))
                  }
                  className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#161310] border border-[#F5ECE0]/15 text-[13px] text-[#F5ECE0] focus:border-[#D89C42] focus:outline-none"
                >
                  {SORT_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id} className="bg-[#161310]">
                      {opt.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {isFiltered && (
              <div className="flex items-center justify-between pt-1">
                <p className="text-[13px] text-[#B4A796]">
                  Bộ lọc đang áp dụng chặt chẽ — không tự nới lỏng tiêu chí.
                </p>
                <button
                  type="button"
                  onClick={resetFilters}
                  className="min-h-[40px] px-3 text-[13px] font-semibold text-[#D89C42] hover:text-[#F5ECE0] underline underline-offset-4 whitespace-nowrap transition-colors"
                >
                  Đặt lại bộ lọc
                </button>
              </div>
            )}
          </div>

          {/* 2-Column Editorial Menu Rows with Circular Thumbnails (M06 180ms settle) */}
          <div key={filterTransitionKey} className="mt-4 motion-filter-settle">
            {displayedPlaces.length > 0 ? (
              <>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-x-12 lg:gap-x-16">
                  {displayedPlaces.map((place) => {
                    const photo = getBinhThanhCategoryPhoto(place.photoKey);
                    return (
                      <article
                        key={place.id}
                        data-testid={`bt-place-${place.id}`}
                        className="group py-6 border-b border-[#F5ECE0]/10 flex items-center gap-5 sm:gap-6"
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

                        <div className="flex-1 min-w-0 space-y-1.5">
                          <div className="flex items-baseline justify-between gap-3">
                            <h3 className="font-display-preview text-[20px] sm:text-[22px] font-medium text-[#F5ECE0] group-hover:text-[#D89C42] transition-colors truncate">
                              <button
                                type="button"
                                onClick={() => setSelectedPlace(place)}
                                className="text-left hover:text-[#D89C42] transition-colors truncate max-w-full cursor-pointer"
                              >
                                {place.name}
                              </button>
                            </h3>
                            <span className="text-[14px] sm:text-[15px] font-semibold text-[#D89C42] tabular-nums whitespace-nowrap shrink-0">
                              {place.priceText}
                            </span>
                          </div>

                          <p className="text-[14px] text-[#CFC4B4] leading-[1.5] line-clamp-1">
                            {place.mustTry ? (
                              <>
                                <span className="text-[#D89C42] font-medium inline-flex items-center gap-1">
                                  <Sparkles className="w-3 h-3 inline shrink-0" aria-hidden="true" />
                                  Must-try: {place.mustTry}
                                </span>
                                {' · '}
                                {place.mainDishes}
                              </>
                            ) : (
                              place.mainDishes
                            )}
                          </p>

                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12px] sm:text-[13px] text-[#9E9180]">
                            <span className="truncate max-w-[260px] sm:max-w-[300px]">
                              {place.address}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>{getLocationTypeLabel(place.locationType)}</span>
                            <span aria-hidden="true">·</span>
                            <span>Đỗ xe {place.parking}</span>
                            <span aria-hidden="true">·</span>
                            <span>{place.taste}</span>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>

                {/* Pagination bar when more results exist */}
                {filteredPlaces.length > visibleCount && (
                  <div className="mt-10 flex flex-col sm:flex-row items-center justify-center gap-4 text-center">
                    <button
                      type="button"
                      onClick={() => setVisibleCount((prev) => prev + PAGE_SIZE)}
                      className="inline-flex items-center justify-center gap-2 px-7 py-3 min-h-[46px] rounded-full border border-[#F5ECE0]/25 bg-[#161310] text-[#F5ECE0] text-[14px] font-semibold hover:border-[#D89C42] hover:text-[#D89C42] transition-colors whitespace-nowrap"
                    >
                      <span>
                        Xem thêm quán ({Math.min(PAGE_SIZE, filteredPlaces.length - visibleCount)} / còn {filteredPlaces.length - visibleCount} quán)
                      </span>
                      <ArrowRight className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                )}
              </>
            ) : (
              <div
                role="status"
                className="mt-8 bg-[#161310] border border-[#F5ECE0]/12 rounded-2xl p-10 text-center space-y-4 max-w-xl mx-auto"
              >
                <p className="font-display-preview text-[24px] font-medium text-[#F5ECE0]">
                  Chưa tìm thấy quán ăn phù hợp với tổ hợp tiêu chí bạn chọn.
                </p>
                <p className="text-[15px] text-[#B4A796] leading-[1.65]">
                  Hệ thống giữ nguyên ràng buộc bạn đặt và không tự ý nới lỏng ngân sách hay tiêu chí lọc. Hãy đặt lại bộ lọc hoặc thử Food Session.
                </p>
                <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="px-6 py-2.5 min-h-[46px] rounded-full bg-[#F5ECE0] text-[#0D0B09] text-[14px] font-semibold hover:bg-[#D89C42] transition-colors"
                  >
                    Đặt lại bộ lọc
                  </button>
                  <Link
                    to="/food-session"
                    className="px-6 py-2.5 min-h-[46px] rounded-full border border-[#F5ECE0]/25 text-[#F5ECE0] text-[14px] font-medium hover:border-[#D89C42] hover:text-[#D89C42] transition-colors"
                  >
                    Mở Food Session
                  </Link>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Section 05 — Alternating 01 / 02 Featured Showcase (M07: max 2 editorial examples per ANIMATION_SPEC.json) */}
      <section
        aria-labelledby="featured-heading"
        className="py-16 sm:py-24 lg:py-28 border-b border-[#F5ECE0]/10"
      >
        <div className="max-w-[1280px] mx-auto px-5 sm:px-8">
          <RevealOnScroll variant="heading" className="max-w-2xl space-y-3 mb-14 sm:mb-20">
            <p className="text-[12px] font-semibold tracking-[0.2em] uppercase text-[#D89C42]">
              Gợi ý tiêu biểu · Dữ liệu mô phỏng
            </p>
            <h2
              id="featured-heading"
              className="font-display-preview text-[36px] sm:text-[48px] lg:text-[56px] font-medium leading-[1.08] tracking-[-0.015em] text-[#F5ECE0]"
            >
              Hai góc ăn quen{' '}
              <em className="italic font-normal text-[#D89C42]">mỗi ngày quanh trường.</em>
            </h2>
            <p className="text-[15px] sm:text-[16px] text-[#B4A796] leading-[1.7]">
              Không xếp hạng theo độ nổi tiếng, không quảng cáo trả tiền — hai khung giờ minh họa giúp sinh viên trải nghiệm hồ sơ minh bạch và cơ chế Fair Discovery.
            </p>
          </RevealOnScroll>

          <div className="space-y-16 sm:space-y-24">
            {featuredVendors.map((vendor, index) => {
              const meta = FEATURED_META[vendor.id];
              const photo = getVendorPreviewPhoto(vendor.id, vendor.photoUrl);
              const isReversed = index % 2 === 1;

              return (
                <article
                  key={vendor.id}
                  className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-14 items-center"
                >
                  <RevealOnScroll
                    variant="media"
                    className={`lg:col-span-6 ${isReversed ? 'lg:order-2' : 'lg:order-1'}`}
                  >
                    <Link
                      to={`/vendors/${vendor.slug}`}
                      className="group block relative rounded-2xl overflow-hidden border border-[#F5ECE0]/10 bg-[#161310]"
                    >
                      <div className="aspect-[16/10] overflow-hidden">
                        <img
                          src={photo}
                          alt={`Ảnh minh họa ${vendor.featuredItem.name} — ${vendor.name}`}
                          loading="eager"
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover motion-media-zoom"
                        />
                      </div>
                    </Link>
                  </RevealOnScroll>

                  <RevealOnScroll
                    variant="heading"
                    delayMs={100}
                    className={`lg:col-span-6 space-y-5 ${
                      isReversed ? 'lg:order-1' : 'lg:order-2'
                    }`}
                  >
                    <p className="text-[12px] font-semibold tracking-[0.2em] uppercase text-[#D89C42] tabular-nums">
                      {meta?.number ?? `0${index + 1}`} · {meta?.tag ?? getVendorTypeLabel(vendor.vendorType)}
                    </p>

                    <h3 className="font-display-preview text-[30px] sm:text-[38px] lg:text-[42px] font-medium leading-[1.12] text-[#F5ECE0]">
                      {meta ? (
                        <>
                          {meta.headlinePrefix}{' '}
                          <em className="italic font-normal text-[#D89C42]">
                            {meta.headlineItalic}
                          </em>
                        </>
                      ) : (
                        vendor.name
                      )}
                    </h3>

                    <p className="text-[15px] sm:text-[16px] text-[#B4A796] leading-[1.75]">
                      {meta?.narrative ?? vendor.approvedStory ?? vendor.featuredItem.name}
                    </p>

                    <dl className="pt-4 border-t border-[#F5ECE0]/10 grid grid-cols-2 sm:grid-cols-3 gap-4 text-[13px]">
                      <div>
                        <dt className="text-[#9E9180]">Điểm bán mẫu</dt>
                        <dd className="text-[#F5ECE0] font-medium mt-0.5">{vendor.name}</dd>
                      </div>
                      <div>
                        <dt className="text-[#9E9180]">Mức giá</dt>
                        <dd className="text-[#D89C42] font-semibold tabular-nums mt-0.5">
                          {formatVnd(vendor.featuredItem.priceVnd)}
                        </dd>
                      </div>
                      <div className="col-span-2 sm:col-span-1">
                        <dt className="text-[#9E9180]">Lịch bán dự kiến</dt>
                        <dd className="text-[#F5ECE0] tabular-nums mt-0.5">
                          {vendor.scheduleSummary}
                        </dd>
                      </div>
                    </dl>

                    <div className="pt-2">
                      <Link
                        to={`/vendors/${vendor.slug}`}
                        className="inline-flex items-center gap-2 text-[14px] font-semibold text-[#F5ECE0] hover:text-[#D89C42] transition-colors"
                      >
                        <span>Xem hồ sơ chi tiết</span>
                        <ArrowRight className="w-4 h-4" aria-hidden="true" />
                      </Link>
                    </div>
                  </RevealOnScroll>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      {/* Section 06 — Immersive Street-Photo Interlude & 3-Card Discovery Gallery (M08 & M09) */}
      <section
        aria-labelledby="mission-heading"
        className="relative py-20 sm:py-28 border-b border-[#F5ECE0]/10 overflow-hidden"
      >
        <img
          src={PREVIEW_HERO_IMAGE.src}
          alt=""
          aria-hidden="true"
          loading="eager"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover object-center opacity-20 select-none pointer-events-none"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-b from-[#0D0B09] via-[#0D0B09]/75 to-[#0D0B09] pointer-events-none"
        />

        <div className="relative z-10 max-w-[1280px] mx-auto px-5 sm:px-8 space-y-14 sm:space-y-16">
          <RevealOnScroll variant="heading" className="max-w-3xl mx-auto text-center space-y-6">
            <p className="text-[12px] font-semibold tracking-[0.22em] uppercase text-[#D89C42]">
              Dự án xã hội phi lợi nhuận
            </p>
            <h2
              id="mission-heading"
              className="font-display-preview text-[36px] sm:text-[50px] lg:text-[60px] font-medium leading-[1.08] tracking-[-0.015em] text-[#F5ECE0]"
            >
              <em className="italic font-normal text-[#D89C42]">Quán nhỏ,</em> góc quen,
              <br className="hidden sm:inline" /> và cơ hội{' '}
              <em className="italic font-normal text-[#D89C42]">công bằng</em> cho mọi người bán.
            </h2>
            <p className="text-[15px] sm:text-[17px] text-[#CFC4B4] leading-[1.75] max-w-2xl mx-auto">
              Trong cùng nhóm phù hợp với ngân sách và tiêu chí dị ứng, hệ thống ưu tiên hiển thị những hàng quán ít được thấy hơn thay vì dồn hết lượt xem cho một vài quán quen mặt.
            </p>

            <div className="pt-2 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-[12px] tracking-[0.14em] uppercase text-[#D89C42]">
              <span>Smart Choice</span>
              <span aria-hidden="true" className="text-[#F5ECE0]/25">·</span>
              <span>Fair Discovery</span>
              <span aria-hidden="true" className="text-[#F5ECE0]/25">·</span>
              <span>Local Impact</span>
              <span aria-hidden="true" className="text-[#F5ECE0]/25">·</span>
              <span>100% Minh bạch khảo sát</span>
            </div>
          </RevealOnScroll>

          {/* M09: 3-Card Discovery Gallery with +100ms staggered reveal, zero autoplay */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {discoveryGallery.map((card, index) => (
              <RevealOnScroll key={card.to} variant="media" delayMs={index * 100}>
                <Link
                  to={card.to}
                  className="group relative rounded-2xl overflow-hidden border border-[#F5ECE0]/12 bg-[#161310] block"
                >
                  <div className="aspect-[4/3] overflow-hidden">
                    <img
                      src={card.image}
                      alt={card.alt}
                      loading="eager"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover motion-media-zoom"
                    />
                  </div>
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 bg-gradient-to-t from-[#0D0B09]/92 via-[#0D0B09]/35 to-transparent"
                  />
                  <div className="absolute inset-x-0 bottom-0 p-5 sm:p-6 flex items-end justify-between gap-4">
                    <div className="space-y-1">
                      <p className="text-[12px] font-semibold tracking-[0.16em] uppercase text-[#D89C42] tabular-nums">
                        {card.index}. {card.label}
                      </p>
                      <p className="text-[14px] text-[#F5ECE0] leading-[1.45]">
                        {card.caption}
                      </p>
                    </div>
                    <ArrowRight
                      className="w-4 h-4 text-[#D89C42] shrink-0 transition-transform duration-200 group-hover:translate-x-1"
                      aria-hidden="true"
                    />
                  </div>
                </Link>
              </RevealOnScroll>
            ))}
          </div>
        </div>
      </section>

      {/* Section 07 — Visit / Interactive Schematic Map & Schedule Split (M10) */}
      <section
        id="demo-map-band"
        aria-labelledby="map-band-heading"
        className="py-16 sm:py-24 lg:py-28 scroll-mt-24"
      >
        <div className="max-w-[1280px] mx-auto px-5 sm:px-8 space-y-12">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-start">
            <RevealOnScroll variant="heading" className="lg:col-span-5 space-y-6">
              <p className="text-[12px] font-semibold tracking-[0.2em] uppercase text-[#D89C42]">
                Bản đồ {allBinhThanhPlaces.length} quán Bình Thạnh · Đồng bộ danh bạ
              </p>

              <h2
                id="map-band-heading"
                className="font-display-preview text-[36px] sm:text-[46px] font-medium leading-[1.1] tracking-[-0.015em] text-[#F5ECE0]"
              >
                Ghé thử một góc{' '}
                <em className="italic font-normal text-[#D89C42]">ngay sát trường.</em>
              </h2>

              <p className="text-[15px] sm:text-[16px] text-[#B4A796] leading-[1.75]">
                Toàn bộ {allBinhThanhPlaces.length} quán ăn trong danh bạ Bình Thạnh được phân bố theo 8 cụm tuyến đường thật quanh cơ sở II Trường ĐH Ngoại thương (Đường D5) — giúp bạn chọn nhanh theo khu vực mà không cần GPS thời gian thực.
              </p>

              <dl className="pt-5 border-t border-[#F5ECE0]/10 grid grid-cols-2 gap-6 text-[14px]">
                <div className="space-y-1">
                  <dt className="text-[12px] uppercase tracking-[0.14em] text-[#9E9180]">
                    Tâm điểm khu vực
                  </dt>
                  <dd className="text-[#F5ECE0] font-medium">
                    FTU Cơ sở II · Đường D5
                  </dd>
                  <dd className="text-[13px] text-[#9E9180]">
                    Bình Thạnh, TP.HCM
                  </dd>
                </div>

                <div className="space-y-1">
                  <dt className="text-[12px] uppercase tracking-[0.14em] text-[#9E9180]">
                    Phạm vi danh bạ
                  </dt>
                  <dd className="text-[#F5ECE0] font-medium tabular-nums">
                    {allBinhThanhPlaces.length} quán · 8 cụm đường
                  </dd>
                  <dd className="text-[13px] text-[#9E9180]">
                    D5, D2, XVNT, Phan Văn Trị, Thanh Đa...
                  </dd>
                </div>
              </dl>

              <div className="pt-2 flex flex-wrap items-center gap-5">
                <Link
                  to="/explore#map"
                  className="inline-flex items-center justify-center gap-2 px-7 py-3.5 min-h-[48px] rounded-full bg-[#F5ECE0] text-[#0D0B09] text-[14px] font-semibold hover:bg-[#D89C42] transition-colors whitespace-nowrap"
                >
                  <span>Mở Bản đồ Khám phá</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </Link>
                <Link
                  to="/trust"
                  className="text-[14px] font-medium text-[#D89C42] hover:text-[#F5ECE0] underline underline-offset-4 transition-colors"
                >
                  Nguyên tắc minh bạch
                </Link>
              </div>
            </RevealOnScroll>

            <RevealOnScroll variant="media" delayMs={100} className="lg:col-span-7">
              <BinhThanhMap
                places={allBinhThanhPlaces}
                defaultSelectedSlug="demo-diem-mau-com-tam-d5"
                onInspectPlace={setSelectedPlace}
              />
            </RevealOnScroll>
          </div>

          <PrototypeNoticeBanner theme="dark" />
        </div>
      </section>

      {/* Accessible Detail Modal for Bình Thạnh Database Entries */}
      <BinhThanhPlaceDialog
        place={selectedPlace}
        photoSrc={
          selectedPlace ? getBinhThanhCategoryPhoto(selectedPlace.photoKey) : ''
        }
        onClose={() => setSelectedPlace(null)}
      />
    </div>
  );
}
