import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Car,
  Check,
  MapPin,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react';
import { PrototypeNoticeBanner } from '../components/PrototypeNoticeBanner';
import { RevealOnScroll } from '../components/RevealOnScroll';
import {
  CATEGORY_TREE,
  type Level1CategoryId,
  type Level2SubcategoryId,
  type LocationTypeFilter,
  type TasteFilter,
} from '../lib/binh-thanh-catalog';
import { useActiveCatalogPlaces, useInternalPreview } from '../lib/internal-preview-context';
import {
  getOrCreateAnonymousJourneyId,
  getViewportBucket,
  trackAnalyticsEvent,
} from '../lib/analytics-client';
import {
  BINH_THANH_MAP_ZONES,
  INITIAL_BT_SESSION_CRITERIA,
  createSessionSeed,
  loadBtFoodSession,
  saveBtFoodSession,
  type BinhThanhSessionCriteria,
  type BinhThanhZoneId,
} from '../lib/binh-thanh-map';
import { formatVnd } from '../lib/eligibility';
import {
  createBinhThanhCandidateProvider,
  runFoodSessionEngine,
} from '../lib/food-session-engine';

const STEP_LABELS = [
  'Nhóm món',
  'Ngân sách & Đỗ xe',
  'Khu vực Bình Thạnh',
  'Khẩu vị & Xác nhận',
];

const BUDGET_PRESETS: Array<{ value: number | null; label: string }> = [
  { value: 25000, label: '≤ 25.000đ' },
  { value: 35000, label: '≤ 35.000đ' },
  { value: 50000, label: '≤ 50.000đ' },
  { value: 80000, label: '≤ 80.000đ' },
  { value: 120000, label: '≤ 120.000đ' },
  { value: null, label: 'Không giới hạn' },
];

const LOCATION_OPTIONS: Array<{ value: LocationTypeFilter; label: string; hint: string }> = [
  { value: 'all', label: 'Mặt tiền hoặc trong hẻm', hint: 'Tìm toàn bộ quán phù hợp' },
  { value: 'mat_tien', label: 'Ưu tiên mặt tiền', hint: 'Dễ tìm, tiện ghé nhanh' },
  { value: 'trong_hem', label: 'Khám phá quán trong hẻm', hint: 'Quán địa phương, ít đông hơn' },
];

const TASTE_OPTIONS: Array<{ value: TasteFilter; label: string; hint: string }> = [
  { value: 'all', label: 'Mọi khẩu vị', hint: 'Không giới hạn vị nêm' },
  { value: 'Hài hòa', label: 'Hài hòa', hint: 'Dễ ăn, cân bằng mặn ngọt' },
  { value: 'Thiên ngọt', label: 'Thiên ngọt', hint: 'Đậm nét vị Nam Bộ' },
  { value: 'Thiên mặn', label: 'Thiên mặn', hint: 'Đậm đà, ít ngọt' },
];

export function FoodSessionPage() {
  const navigate = useNavigate();
  const { isInternalPreview, adminToken } = useInternalPreview();
  const allPlaces = useActiveCatalogPlaces();
  const provider = useMemo(
    () => createBinhThanhCandidateProvider(allPlaces),
    [allPlaces]
  );

  useEffect(() => {
    const catalogMode = isInternalPreview ? 'internal_preview' : 'public_demo';
    const journeyId = getOrCreateAnonymousJourneyId();
    void trackAnalyticsEvent({
      eventType: 'food_session_entered',
      catalogMode,
      discoveryMethod: 'food_session',
      idempotencyKey: `fs_entered:${journeyId}:${catalogMode}`,
      metadata: {
        viewport_bucket: getViewportBucket(),
        route_path: '/food-session',
      },
      adminToken: isInternalPreview ? adminToken : null,
    });
  }, [isInternalPreview, adminToken]);

  const [step, setStep] = useState(0);
  const [criteria, setCriteria] = useState<BinhThanhSessionCriteria>(() => {
    const saved = loadBtFoodSession();
    return saved?.criteria ?? INITIAL_BT_SESSION_CRITERIA;
  });
  const [customBudgetInput, setCustomBudgetInput] = useState<string>(() => {
    const saved = loadBtFoodSession();
    return saved?.criteria.maxPriceVnd ? String(saved.criteria.maxPriceVnd) : '';
  });
  const [budgetError, setBudgetError] = useState<string | null>(null);

  const activeCategoryNode = useMemo(
    () => CATEGORY_TREE.find((cat) => cat.id === criteria.category) ?? null,
    [criteria.category]
  );

  const enginePreview = useMemo(
    () => runFoodSessionEngine(criteria, provider, 5),
    [criteria, provider]
  );
  const liveEligibleCount = enginePreview.meta.eligibleAfterHardConstraints;
  const validationWarnings = enginePreview.validation.normalized.warnings;

  const validateBudgetInput = (raw: string): boolean => {
    const trimmed = raw.trim();
    if (trimmed === '') {
      setBudgetError(null);
      return true;
    }
    const parsed = Number(trimmed);
    if (!Number.isFinite(parsed) || parsed < 5000 || parsed > 500000) {
      setBudgetError(
        'Ngân sách hợp lệ nằm trong khoảng 5.000đ – 500.000đ (hoặc để trống nếu không giới hạn).'
      );
      return false;
    }
    setBudgetError(null);
    return true;
  };

  const handleReset = () => {
    setCriteria(INITIAL_BT_SESSION_CRITERIA);
    setCustomBudgetInput('');
    setBudgetError(null);
    setStep(0);
    const catalogMode = isInternalPreview ? 'internal_preview' : 'public_demo';
    void trackAnalyticsEvent({
      eventType: 'food_session_restarted',
      catalogMode,
      discoveryMethod: 'food_session',
      metadata: { step_from: step },
      adminToken: isInternalPreview ? adminToken : null,
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateBudgetInput(customBudgetInput)) {
      setStep(1);
      return;
    }
    saveBtFoodSession({
      sessionId: createSessionSeed('bt-fs'),
      criteria,
      createdAt: new Date().toISOString(),
    });
    navigate('/results');
  };

  return (
    <div className="bg-[#0D0B09] text-[#F5ECE0]">
      <section className="max-w-[1040px] mx-auto px-5 sm:px-8 py-12 sm:py-16 space-y-8">
        {/* Header */}
        <RevealOnScroll variant="heading">
          <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-5 border-b border-[#F5ECE0]/10 pb-7">
            <div className="space-y-3 max-w-2xl">
              <p className="text-[12px] font-semibold uppercase tracking-[0.2em] text-[#D89C42]">
                Food Session · Danh bạ {allPlaces.length} quán Bình Thạnh · Tối đa 5 gợi ý
              </p>
              <h1 className="font-display-preview text-[36px] sm:text-[48px] font-medium leading-[1.08] tracking-[-0.015em] text-[#F5ECE0]">
                Tìm món{' '}
                <em className="italic font-normal text-[#D89C42]">hợp gu hôm nay.</em>
              </h1>
              <p className="text-[15px] text-[#C8BBA8] leading-[1.7]">
                Chọn nhanh nhu cầu của bạn qua 4 bước ngắn trên danh bạ {allPlaces.length} quán Bình Thạnh. Hệ thống áp dụng tiêu chí cứng nghiêm ngặt, không tự động nới lỏng và xoay vòng công bằng theo Fair Discovery.
              </p>
            </div>

            <Link
              to="/surprise"
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[44px] rounded-full border border-[#D89C42]/50 bg-[#161310] text-[#F5ECE0] text-[14px] font-semibold hover:bg-[#D89C42] hover:text-[#0D0B09] transition-colors whitespace-nowrap self-start md:self-auto"
            >
              <Sparkles className="w-4 h-4 text-[#D89C42]" aria-hidden="true" />
              <span>Muốn chọn nhanh? Surprise Me!</span>
            </Link>
          </div>
        </RevealOnScroll>

        {/* Stepper */}
        <nav
          aria-label="Tiến trình bảng hỏi Food Session"
          className="grid grid-cols-2 sm:grid-cols-4 gap-2.5"
        >
          {STEP_LABELS.map((label, idx) => {
            const isActive = idx === step;
            const isCompleted = idx < step;
            return (
              <button
                key={label}
                type="button"
                onClick={() => setStep(idx)}
                aria-current={isActive ? 'step' : undefined}
                className={`flex items-center gap-2.5 px-4 py-3 min-h-[48px] rounded-xl border text-left text-[13px] font-semibold transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-[#F5ECE0] border-[#F5ECE0] text-[#0D0B09]'
                    : isCompleted
                    ? 'bg-[#1A1611] border-[#D89C42]/50 text-[#F5ECE0]'
                    : 'bg-[#161310] border-[#F5ECE0]/12 text-[#B4A796] hover:border-[#D89C42]/50 hover:text-[#F5ECE0]'
                }`}
              >
                <span
                  className={`w-6 h-6 rounded-full flex items-center justify-center text-[12px] font-bold shrink-0 border ${
                    isActive
                      ? 'border-[#0D0B09]/40 bg-[#0D0B09]/10'
                      : isCompleted
                      ? 'border-[#D89C42] bg-[#D89C42] text-[#0D0B09]'
                      : 'border-[#F5ECE0]/20'
                  }`}
                >
                  {isCompleted ? <Check className="w-3.5 h-3.5" aria-hidden="true" /> : idx + 1}
                </span>
                <span className="truncate">{label}</span>
              </button>
            );
          })}
        </nav>

        {/* Live Matching Indicator */}
        <div className="bg-[#161310] border border-[#F5ECE0]/12 rounded-xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 text-[13px] sm:text-[14px]">
          <div className="flex items-center gap-2.5 text-[#E6DDD0]">
            <SlidersHorizontal className="w-4 h-4 text-[#D89C42] shrink-0" aria-hidden="true" />
            <span>
              Đang khớp tiêu chí cứng:{' '}
              <strong className="text-[#D89C42] tabular-nums">{liveEligibleCount}</strong> /{' '}
              {allPlaces.length} quán Bình Thạnh
              <span className="text-[#9E9180]"> (hiển thị tối đa 5 quán khác nhau ở trang kết quả)</span>
            </span>
          </div>
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#D89C42] hover:text-[#F5ECE0] underline underline-offset-4 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Đặt lại mặc định</span>
          </button>
        </div>

        {validationWarnings.length > 0 && (
          <div
            role="status"
            data-testid="food-session-warnings"
            className="bg-[#241B10] border border-[#D89C42]/45 rounded-xl px-5 py-3.5 flex items-start gap-3 text-[13px] text-[#F5ECE0]"
          >
            <AlertTriangle className="w-4 h-4 text-[#D89C42] shrink-0 mt-0.5" aria-hidden="true" />
            <div className="space-y-1">
              {validationWarnings.map((warning) => (
                <p key={warning}>{warning}</p>
              ))}
            </div>
          </div>
        )}

        {/* Multi-step Form Card */}
        <form
          onSubmit={handleSubmit}
          className="bg-[#161310] border border-[#F5ECE0]/12 rounded-2xl p-6 sm:p-8 space-y-7"
        >
          {step === 0 && (
            <div className="space-y-7 motion-filter-settle">
              <fieldset className="space-y-3.5">
                <legend className="font-display-preview text-[22px] sm:text-[26px] font-medium text-[#F5ECE0]">
                  1. Bạn đang muốn ăn nhóm món nào?
                </legend>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  <label
                    className={`flex items-start gap-3 p-4 rounded-xl border cursor-pointer transition-colors ${
                      criteria.category === 'all'
                        ? 'border-[#D89C42] bg-[#D89C42]/12'
                        : 'border-[#F5ECE0]/12 bg-[#110E0B] hover:border-[#F5ECE0]/35'
                    }`}
                  >
                    <input
                      type="radio"
                      name="category"
                      value="all"
                      checked={criteria.category === 'all'}
                      onChange={() =>
                        setCriteria((prev) => ({
                          ...prev,
                          category: 'all' as Level1CategoryId,
                          subcategory: 'all',
                        }))
                      }
                      className="mt-1 accent-[#D89C42]"
                    />
                    <div>
                      <span className="block text-[14px] font-semibold text-[#F5ECE0]">
                        Tất cả nhóm món
                      </span>
                      <span className="block text-[12px] text-[#9E9180] mt-0.5">
                        Đầy đủ {allPlaces.length} quán Bình Thạnh
                      </span>
                    </div>
                  </label>

                  {CATEGORY_TREE.map((cat) => {
                    const selected = criteria.category === cat.id;
                    return (
                      <label
                        key={cat.id}
                        className={`flex items-start gap-3 p-4 rounded-xl border cursor-pointer transition-colors ${
                          selected
                            ? 'border-[#D89C42] bg-[#D89C42]/12'
                            : 'border-[#F5ECE0]/12 bg-[#110E0B] hover:border-[#F5ECE0]/35'
                        }`}
                      >
                        <input
                          type="radio"
                          name="category"
                          value={cat.id}
                          checked={selected}
                          onChange={() =>
                            setCriteria((prev) => ({
                              ...prev,
                              category: cat.id,
                              subcategory: 'all',
                            }))
                          }
                          className="mt-1 accent-[#D89C42]"
                        />
                        <div>
                          <span className="block text-[14px] font-semibold text-[#F5ECE0]">
                            {cat.label}
                          </span>
                          <span className="block text-[12px] text-[#9E9180] mt-0.5">
                            {cat.subcategories.map((s) => s.label).join(', ')}
                          </span>
                        </div>
                      </label>
                    );
                  })}
                </div>

                {activeCategoryNode && (
                  <div
                    role="group"
                    aria-label={`Chọn chi tiết nhóm con của ${activeCategoryNode.label}`}
                    className="pt-3 pl-3.5 border-l-2 border-[#D89C42]/60 flex flex-wrap items-center gap-2 motion-filter-settle"
                  >
                    <span className="text-[12px] font-semibold uppercase tracking-[0.14em] text-[#D89C42] mr-1">
                      Nhóm con ({activeCategoryNode.label}):
                    </span>
                    <button
                      type="button"
                      aria-pressed={!criteria.subcategory || criteria.subcategory === 'all'}
                      onClick={() =>
                        setCriteria((prev) => ({ ...prev, subcategory: 'all' }))
                      }
                      className={`px-3.5 py-1.5 min-h-[38px] rounded-full text-[13px] font-medium transition-colors cursor-pointer ${
                        !criteria.subcategory || criteria.subcategory === 'all'
                          ? 'bg-[#D89C42] text-[#0D0B09]'
                          : 'border border-[#D89C42]/35 text-[#E6DDD0] hover:border-[#D89C42]'
                      }`}
                    >
                      Tất cả nhóm con
                    </button>
                    {activeCategoryNode.subcategories.map((sub) => {
                      const active = criteria.subcategory === sub.id;
                      return (
                        <button
                          key={sub.id}
                          type="button"
                          aria-pressed={active}
                          onClick={() =>
                            setCriteria((prev) => ({
                              ...prev,
                              subcategory: sub.id as Level2SubcategoryId,
                            }))
                          }
                          className={`px-3.5 py-1.5 min-h-[38px] rounded-full text-[13px] font-medium transition-colors cursor-pointer ${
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
              </fieldset>

              <fieldset className="space-y-3.5 pt-6 border-t border-[#F5ECE0]/10">
                <legend className="font-display-preview text-[20px] sm:text-[22px] font-medium text-[#F5ECE0]">
                  Vị trí tiếp cận mong muốn
                </legend>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {LOCATION_OPTIONS.map((opt) => {
                    const selected = criteria.locationType === opt.value;
                    return (
                      <label
                        key={opt.value}
                        className={`flex items-start gap-3 p-4 rounded-xl border cursor-pointer transition-colors ${
                          selected
                            ? 'border-[#D89C42] bg-[#D89C42]/12'
                            : 'border-[#F5ECE0]/12 bg-[#110E0B] hover:border-[#F5ECE0]/35'
                        }`}
                      >
                        <input
                          type="radio"
                          name="locationType"
                          value={opt.value}
                          checked={selected}
                          onChange={() =>
                            setCriteria((prev) => ({ ...prev, locationType: opt.value }))
                          }
                          className="mt-1 accent-[#D89C42]"
                        />
                        <div>
                          <span className="block text-[14px] font-semibold text-[#F5ECE0]">
                            {opt.label}
                          </span>
                          <span className="block text-[12px] text-[#9E9180] mt-0.5">
                            {opt.hint}
                          </span>
                        </div>
                      </label>
                    );
                  })}
                </div>
              </fieldset>
            </div>
          )}

          {step === 1 && (
            <div className="space-y-7 motion-filter-settle">
              <fieldset className="space-y-3.5">
                <legend className="font-display-preview text-[22px] sm:text-[26px] font-medium text-[#F5ECE0]">
                  2. Ngân sách tối đa cho một phần ăn
                </legend>
                <p className="text-[13px] text-[#B4A796]">
                  Chỉ giữ lại những quán có mức giá khởi điểm nằm trong ngân sách bạn chọn — tuyệt đối không tự ý nới lỏng.
                </p>
                <div className="flex flex-wrap gap-2.5">
                  {BUDGET_PRESETS.map((preset) => {
                    const selected = criteria.maxPriceVnd === preset.value;
                    return (
                      <button
                        key={String(preset.value)}
                        type="button"
                        onClick={() => {
                          setCriteria((prev) => ({ ...prev, maxPriceVnd: preset.value }));
                          setCustomBudgetInput(preset.value ? String(preset.value) : '');
                          setBudgetError(null);
                        }}
                        aria-pressed={selected}
                        className={`px-4 py-2.5 min-h-[44px] rounded-full border text-[14px] font-semibold tabular-nums whitespace-nowrap transition-colors cursor-pointer ${
                          selected
                            ? 'bg-[#F5ECE0] border-[#F5ECE0] text-[#0D0B09]'
                            : 'bg-[#110E0B] border-[#F5ECE0]/18 text-[#E6DDD0] hover:border-[#D89C42]'
                        }`}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>

                <div className="pt-2 space-y-2">
                  <div className="flex flex-wrap items-center gap-3">
                    <label htmlFor="custom-budget" className="text-[13px] font-medium text-[#C8BBA8]">
                      Hoặc nhập mức giá tối đa (VNĐ):
                    </label>
                    <input
                      id="custom-budget"
                      type="number"
                      min={5000}
                      max={500000}
                      step={5000}
                      value={customBudgetInput}
                      aria-invalid={budgetError ? 'true' : undefined}
                      onChange={(e) => {
                        const val = e.target.value;
                        setCustomBudgetInput(val);
                        const trimmed = val.trim();
                        if (trimmed === '') {
                          setBudgetError(null);
                          setCriteria((prev) => ({ ...prev, maxPriceVnd: null }));
                          return;
                        }
                        const parsed = Number(trimmed);
                        if (!Number.isFinite(parsed) || parsed < 5000 || parsed > 500000) {
                          setBudgetError(
                            'Ngân sách hợp lệ nằm trong khoảng 5.000đ – 500.000đ (hoặc để trống nếu không giới hạn).'
                          );
                        } else {
                          setBudgetError(null);
                          setCriteria((prev) => ({ ...prev, maxPriceVnd: Math.round(parsed) }));
                        }
                      }}
                      placeholder="Ví dụ: 40000"
                      className={`w-40 px-3.5 py-2 min-h-[42px] rounded-xl border bg-[#0D0B09] text-[14px] text-[#F5ECE0] placeholder:text-[#7E7366] tabular-nums focus:outline-none ${
                        budgetError
                          ? 'border-[#E06B6B] focus:border-[#E06B6B]'
                          : 'border-[#F5ECE0]/18 focus:border-[#D89C42]'
                      }`}
                    />
                    {!budgetError && criteria.maxPriceVnd !== null && (
                      <span className="text-[13px] font-semibold text-[#D89C42] tabular-nums">
                        Đang chọn: ≤ {formatVnd(criteria.maxPriceVnd)}
                      </span>
                    )}
                  </div>
                  {budgetError && (
                    <p role="alert" className="text-[12px] font-semibold text-[#FFB4B4]">
                      {budgetError}
                    </p>
                  )}
                </div>
              </fieldset>

              <fieldset className="space-y-3 pt-6 border-t border-[#F5ECE0]/10">
                <legend className="font-display-preview text-[20px] sm:text-[22px] font-medium text-[#F5ECE0] flex items-center gap-2">
                  <Car className="w-5 h-5 text-[#D89C42]" aria-hidden="true" />
                  <span>Tiện ích đỗ xe</span>
                </legend>
                <label className="flex items-start gap-3 p-4 rounded-xl border border-[#F5ECE0]/15 bg-[#110E0B] cursor-pointer hover:border-[#D89C42]/60">
                  <input
                    type="checkbox"
                    checked={criteria.wideParkingOnly}
                    onChange={(e) =>
                      setCriteria((prev) => ({ ...prev, wideParkingOnly: e.target.checked }))
                    }
                    className="mt-1 w-4 h-4 accent-[#D89C42]"
                  />
                  <div>
                    <span className="block text-[14px] font-semibold text-[#F5ECE0]">
                      Chỉ chọn quán có chỗ đỗ xe rộng
                    </span>
                    <span className="block text-[12px] text-[#9E9180] mt-0.5">
                      Phù hợp khi đi theo nhóm đông sinh viên hoặc đi xe máy nhiều chiếc.
                    </span>
                  </div>
                </label>
              </fieldset>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4 motion-filter-settle">
              <div className="space-y-1.5">
                <h2 className="font-display-preview text-[22px] sm:text-[26px] font-medium text-[#F5ECE0] flex items-center gap-2">
                  <MapPin className="w-5 h-5 text-[#D89C42]" aria-hidden="true" />
                  <span>3. Chọn cụm tuyến đường Bình Thạnh</span>
                </h2>
                <p className="text-[13px] text-[#B4A796]">
                  Đồng bộ trực tiếp với 8 cụm đường quanh FTU Cơ sở II (Đường D5) trên bản đồ danh bạ.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label
                  className={`flex items-start gap-3 p-4 rounded-xl border cursor-pointer transition-colors ${
                    criteria.zoneId === 'all'
                      ? 'border-[#D89C42] bg-[#D89C42]/12'
                      : 'border-[#F5ECE0]/12 bg-[#110E0B] hover:border-[#F5ECE0]/35'
                  }`}
                >
                  <input
                    type="radio"
                    name="zoneId"
                    value="all"
                    checked={criteria.zoneId === 'all'}
                    onChange={() =>
                      setCriteria((prev) => ({ ...prev, zoneId: 'all' }))
                    }
                    className="mt-1 accent-[#D89C42]"
                  />
                  <div>
                    <span className="block text-[14px] font-semibold text-[#F5ECE0]">
                      Toàn khu vực Bình Thạnh
                    </span>
                    <span className="block text-[12px] text-[#9E9180] mt-0.5">
                      Tất cả 8 cụm tuyến đường quanh FTU II
                    </span>
                  </div>
                </label>

                {BINH_THANH_MAP_ZONES.map((zone) => {
                  const selected = criteria.zoneId === zone.id;
                  return (
                    <label
                      key={zone.id}
                      className={`flex items-start gap-3 p-4 rounded-xl border cursor-pointer transition-colors ${
                        selected
                          ? 'border-[#D89C42] bg-[#D89C42]/12'
                          : 'border-[#F5ECE0]/12 bg-[#110E0B] hover:border-[#F5ECE0]/35'
                      }`}
                    >
                      <input
                        type="radio"
                        name="zoneId"
                        value={zone.id}
                        checked={selected}
                        onChange={() =>
                          setCriteria((prev) => ({
                            ...prev,
                            zoneId: zone.id as BinhThanhZoneId,
                          }))
                        }
                        className="mt-1 accent-[#D89C42]"
                      />
                      <div className="min-w-0">
                        <span className="block text-[14px] font-semibold text-[#F5ECE0]">
                          {zone.shortLabel}
                        </span>
                        <span className="block text-[12px] text-[#9E9180] mt-0.5">
                          {zone.distanceBand} · {zone.streetsHint}
                        </span>
                      </div>
                    </label>
                  );
                })}
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-7 motion-filter-settle">
              <fieldset className="space-y-3.5">
                <legend className="font-display-preview text-[22px] sm:text-[26px] font-medium text-[#F5ECE0]">
                  4. Khẩu vị ưu tiên (Soft Preference) &amp; Xác nhận
                </legend>
                <p className="text-[13px] text-[#B4A796]">
                  Khẩu vị là <strong className="text-[#E6DDD0] font-medium">tiêu chí ưu tiên</strong> dùng trong Relevance Engine để cộng điểm phù hợp cho quán đúng vị — không loại bỏ các quán đạt đủ điều kiện cứng.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {TASTE_OPTIONS.map((opt) => {
                    const selected = criteria.taste === opt.value;
                    return (
                      <label
                        key={opt.value}
                        className={`flex items-start gap-3 p-4 rounded-xl border cursor-pointer transition-colors ${
                          selected
                            ? 'border-[#D89C42] bg-[#D89C42]/12'
                            : 'border-[#F5ECE0]/12 bg-[#110E0B] hover:border-[#F5ECE0]/35'
                        }`}
                      >
                        <input
                          type="radio"
                          name="taste"
                          value={opt.value}
                          checked={selected}
                          onChange={() =>
                            setCriteria((prev) => ({ ...prev, taste: opt.value }))
                          }
                          className="mt-1 accent-[#D89C42]"
                        />
                        <div>
                          <span className="block text-[14px] font-semibold text-[#F5ECE0]">
                            {opt.label}
                          </span>
                          <span className="block text-[12px] text-[#9E9180] mt-0.5">
                            {opt.hint}
                          </span>
                        </div>
                      </label>
                    );
                  })}
                </div>
              </fieldset>

              <fieldset className="space-y-3 pt-6 border-t border-[#F5ECE0]/10">
                <legend className="font-display-preview text-[20px] font-medium text-[#F5ECE0]">
                  Điều kiện lọc cứng bổ sung (Hard Constraints)
                </legend>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="flex items-start gap-3 p-4 rounded-xl border border-[#F5ECE0]/15 bg-[#110E0B] cursor-pointer hover:border-[#D89C42]/60">
                    <input
                      type="checkbox"
                      checked={criteria.vegetarianOnly}
                      onChange={(e) =>
                        setCriteria((prev) => ({ ...prev, vegetarianOnly: e.target.checked }))
                      }
                      className="mt-1 w-4 h-4 accent-[#D89C42]"
                    />
                    <div>
                      <span className="block text-[14px] font-semibold text-[#F5ECE0]">
                        Chỉ hiển thị quán chay
                      </span>
                      <span className="block text-[12px] text-[#9E9180] mt-0.5">
                        {isInternalPreview
                          ? 'Lọc chặt trong nhóm quán chay của 127 hồ sơ Bình Thạnh.'
                          : 'Lọc chặt chỉ hiển thị các địa điểm chay trong dữ liệu mẫu.'}
                      </span>
                    </div>
                  </label>

                  <label className="flex items-start gap-3 p-4 rounded-xl border border-[#F5ECE0]/15 bg-[#110E0B] cursor-pointer hover:border-[#D89C42]/60">
                    <input
                      type="checkbox"
                      checked={criteria.mustTryOnly}
                      onChange={(e) =>
                        setCriteria((prev) => ({ ...prev, mustTryOnly: e.target.checked }))
                      }
                      className="mt-1 w-4 h-4 accent-[#D89C42]"
                    />
                    <div>
                      <span className="block text-[14px] font-semibold text-[#F5ECE0]">
                        Ưu tiên quán có món Must-try
                      </span>
                      <span className="block text-[12px] text-[#9E9180] mt-0.5">
                        Chỉ chọn những quán có ghi chú món đặc trưng nên thử.
                      </span>
                    </div>
                  </label>
                </div>
              </fieldset>
            </div>
          )}

          {/* Navigation Controls */}
          <div className="pt-6 border-t border-[#F5ECE0]/10 flex flex-wrap items-center justify-between gap-3">
            {step > 0 ? (
              <button
                type="button"
                onClick={() => setStep((s) => Math.max(0, s - 1))}
                className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[46px] rounded-full border border-[#F5ECE0]/25 text-[#F5ECE0] text-[14px] font-semibold hover:border-[#D89C42] hover:text-[#D89C42] transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                <span>Bước trước</span>
              </button>
            ) : (
              <Link
                to="/"
                className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[46px] rounded-full border border-[#F5ECE0]/20 text-[#C8BBA8] text-[14px] font-medium hover:border-[#D89C42] hover:text-[#F5ECE0] transition-colors"
              >
                <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                <span>Trang chủ</span>
              </Link>
            )}

            <div className="flex items-center gap-3">
              {step < STEP_LABELS.length - 1 ? (
                <button
                  key="food-session-next-btn"
                  type="button"
                  onClick={(e) => {
                    e.preventDefault();
                    if (step === 1 && !validateBudgetInput(customBudgetInput)) {
                      return;
                    }
                    setStep((s) => Math.min(STEP_LABELS.length - 1, s + 1));
                  }}
                  className="inline-flex items-center gap-2 px-6 py-2.5 min-h-[46px] rounded-full bg-[#F5ECE0] text-[#0D0B09] text-[14px] font-semibold hover:bg-[#D89C42] transition-colors cursor-pointer"
                >
                  <span>Bước tiếp theo</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
              ) : (
                <button
                  key="food-session-submit-btn"
                  type="submit"
                  className="inline-flex items-center gap-2 px-7 py-2.5 min-h-[46px] rounded-full bg-[#D89C42] text-[#0D0B09] text-[14px] font-semibold hover:bg-[#F5ECE0] transition-colors cursor-pointer"
                >
                  <span>Xem đề xuất (tối đa 5 quán)</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>
        </form>

        <PrototypeNoticeBanner
          theme="dark"
          contextNote={
            isInternalPreview
              ? `Food Session đang lọc trên ${allPlaces.length} hồ sơ ứng viên Bình Thạnh (Chế độ xem nội bộ), giữ chặt các điều kiện bắt buộc và giới hạn tối đa 5 gợi ý công bằng mỗi phiên.`
              : `Food Session đang chạy trên ${allPlaces.length} địa điểm mô phỏng quanh Bình Thạnh (Chế độ Demo), giữ chặt các điều kiện lọc bắt buộc và giới hạn tối đa 5 gợi ý công bằng mỗi phiên.`
          }
        />
      </section>
    </div>
  );
}
