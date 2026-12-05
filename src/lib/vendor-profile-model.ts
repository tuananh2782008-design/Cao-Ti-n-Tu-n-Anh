import type { BinhThanhPlace } from './binh-thanh-catalog';
import { getBinhThanhPlaces, getCategoryLabelById, getLocationTypeLabel } from './binh-thanh-catalog';
import { getBinhThanhZone, type BinhThanhMapZone } from './binh-thanh-map';
import type { LocalDemoReportSubmission } from './demo-session-store';
import type { PublicVendorSummary } from '../types/domain';
import { formatVietnamDate, formatVnd, getCategoryLabel, getVendorTypeLabel } from './eligibility';
import { inferPriceUnit, type PriceUnitInfo } from './share-deeplink';

/**
 * Phase 4A — Unified Vendor Data Model, Location Precision & Multi-Dimension Status Policy.
 *
 * Strictly enforces:
 * - Separation of Publication Status, Expected Schedule, Verified Activity, Community Reports, and Freshness (Section 9).
 * - Never claims real-time "Đang bán" solely from expected schedule or unverified candidate records.
 * - Never fabricates exact GPS coordinates for corridor/area-only descriptions (Section 14 & 26).
 * - Never mutates official vendor fields from unverified community reports (Section 29 & 30).
 */

export type VendorLocationKind =
  | 'fixed_address'
  | 'scheduled_mobile_cart'
  | 'expected_corridor_area';

export type LocationPrecisionLevel =
  | 'verified_point'
  | 'estimated_address'
  | 'alley_address'
  | 'expected_area'
  | 'unverified_missing';

export type PublicationStatus =
  | 'candidate_demo_unverified'
  | 'published_demo_fixture';

export type ScheduleStatus =
  | 'has_demo_schedule_in_window'
  | 'has_demo_schedule_outside_window'
  | 'unverified_no_schedule_data';

export type VerifiedActivityStatus =
  | 'unconfirmed_today'
  | 'demo_fixture_unverified_realtime';

export type FreshnessStatus =
  | 'needs_field_verification'
  | 'demo_within_window'
  | 'demo_expired';

export interface VendorStatusDimensions {
  publicationStatus: PublicationStatus;
  publicationLabel: string;
  scheduleStatus: ScheduleStatus;
  scheduleLabel: string;
  verifiedActivityStatus: VerifiedActivityStatus;
  verifiedActivityLabel: string;
  communityReportCount: number;
  latestUnverifiedReportCategory: LocalDemoReportSubmission['category'] | null;
  communityReportLabel: string;
  freshnessStatus: FreshnessStatus;
  freshnessLabel: string;
  isRealTimeActivityGuaranteed: false;
}

export interface VendorMenuItemModel {
  id: string;
  name: string;
  categoryLabel: string;
  priceText: string;
  unitLabel: string;
  isMustTry: boolean;
  tasteNote: string | null;
  dietaryNote: string;
  sourceLabel: string;
  ingredients?: string[];
  ingredientsComplete?: boolean;
  crossContactKnown?: boolean;
  crossContactIngredients?: string[];
}

export interface VendorLocationModel {
  rawAddress: string;
  zone: BinhThanhMapZone | null;
  zoneLabel: string;
  locationTypeLabel: string;
  locationKind: VendorLocationKind;
  locationKindLabel: string;
  precisionLevel: LocationPrecisionLevel;
  precisionLabel: string;
  precisionDisclosure: string;
  landmarkHints: string[];
  streetAliases: string[];
  hasVerifiedCoordinates: boolean;
  canOpenDirectTurnByTurn: boolean;
  navigationBlockedReason: string;
  distanceNote: string;
}

export interface UnifiedVendorProfileModel {
  vendorId: string;
  slug: string;
  name: string;
  sourceKind: 'binh_thanh_candidate' | 'legacy_demo_fixture';
  vendorTypeLabel: string;
  categoryLabels: string[];
  priceSummaryText: string;
  priceUnit: PriceUnitInfo;
  parkingLabel: string | null;
  tasteLabel: string | null;
  mustTryText: string | null;
  description: string;
  menuItems: VendorMenuItemModel[];
  location: VendorLocationModel;
  status: VendorStatusDimensions;
  approvedStory: string | null;
  sourceSummary: string;
  lastUpdatedLabel: string;
  mandatorySafetyDisclaimer: string;
}

export interface AddressQualityAuditSummary {
  total: number;
  estimatedAddressCount: number;
  alleyAddressCount: number;
  expectedAreaCount: number;
  verifiedPointCount: number;
  /** Strictly genuinely renamed old/new streets: D1↔Nguyễn Văn Thương, D2↔Nguyễn Gia Trí, D3↔Võ Oanh */
  hasOldNewStreetAliasCount: number;
  /** Separate count for major corridors / abbreviations (D5, XVNT, Ung Văn Khiêm, Điện Biên Phủ) — NOT renamed streets */
  hasKeyCorridorReferenceCount: number;
  hasLandmarkHintCount: number;
  byLocationKind: Record<VendorLocationKind, number>;
}

/**
 * Strictly genuinely renamed old ↔ new streets in Bình Thạnh.
 * Note: Đường D5 was NEVER renamed and is excluded here so audit counts remain 100% accurate.
 */
const RENAMED_OLD_NEW_STREET_PAIRS: ReadonlyArray<{ pattern: RegExp; aliasNote: string }> = [
  {
    pattern: /nguyễn văn thương|nguyen van thuong|\bd1\b/i,
    aliasNote: 'Đường Nguyễn Văn Thương (tên cũ: Đường D1)',
  },
  {
    pattern: /nguyễn gia trí|nguyen gia tri|\bd2\b/i,
    aliasNote: 'Đường Nguyễn Gia Trí (tên cũ: Đường D2)',
  },
  {
    pattern: /võ oanh|vo oanh|\bd3\b/i,
    aliasNote: 'Đường Võ Oanh (tên cũ: Đường D3)',
  },
];

/**
 * Separate reference notes for major Bình Thạnh corridors / common abbreviations (NOT renamed streets).
 */
const KEY_CORRIDOR_REFERENCE_PATTERNS: ReadonlyArray<{ pattern: RegExp; note: string }> = [
  {
    pattern: /\bd5\b/i,
    note: 'Đường D5 (tuyến không đổi tên · gần mốc tham chiếu FTU CSII)',
  },
  {
    pattern: /xô viết nghệ tĩnh|xo viet nghe tinh|\bxvnt\b/i,
    note: 'Đường Xô Viết Nghệ Tĩnh (viết tắt phổ biến: XVNT)',
  },
  {
    pattern: /ung văn khiêm|ung van khiem|\buvk\b/i,
    note: 'Đường Ung Văn Khiêm (viết tắt phổ biến: UVK)',
  },
  {
    pattern: /điện biên phủ|dien bien phu|\bdbp\b|\bđbp\b/i,
    note: 'Đường Điện Biên Phủ (viết tắt phổ biến: ĐBP)',
  },
];

const UNVERIFIED_REPORT_LABELS: Record<LocalDemoReportSubmission['category'], string> = {
  closed_today: 'Có báo cáo nghỉ bán từ cộng đồng (chưa kiểm duyệt)',
  relocated: 'Có báo cáo thay đổi vị trí từ cộng đồng (chưa kiểm duyệt)',
  not_found: 'Có báo cáo không tìm thấy quán tại địa chỉ/mốc đã ghi (chưa kiểm duyệt)',
  wrong_info: 'Có báo cáo sai lệch giá / món ăn (chưa kiểm duyệt)',
  hygiene: 'Có phản ánh riêng tư về vệ sinh (chưa kiểm duyệt)',
  suspected_illness: 'Có báo cáo sự cố sức khỏe (chờ xử lý ưu tiên — chế độ demo)',
};

/**
 * Extracts explicit landmark clues already present inside the address text
 * (e.g. parenthetical references like "(ngay khu vực Ngã tư Hàng Xanh)" or "quanh cổng...").
 * NEVER invents landmarks or directions not grounded in the source text.
 */
export function extractGroundedLandmarks(rawAddress: string): string[] {
  const hints: string[] = [];
  const trimmed = rawAddress.trim();

  // Extract parenthetical notes
  const parenMatches = trimmed.match(/\(([^)]+)\)/g);
  if (parenMatches) {
    for (const match of parenMatches) {
      const inner = match.slice(1, -1).trim();
      if (inner.length >= 4 && !hints.includes(inner)) {
        hints.push(inner);
      }
    }
  }

  // Extract explicit landmark phrases if present
  const landmarkRegex =
    /(ngã tư[^,;()]+|ngã ba[^,;()]+|cổng [^,;()]+|chợ [^,;()]+|cầu [^,;()]+|cư xá [^,;()]+|đh [^,;()]+)/gi;
  const found = trimmed.match(landmarkRegex);
  if (found) {
    for (const item of found) {
      const cleaned = item.trim();
      if (
        cleaned.length >= 4 &&
        !hints.some((h) => h.toLowerCase().includes(cleaned.toLowerCase()))
      ) {
        hints.push(cleaned);
      }
    }
  }

  return hints.slice(0, 3);
}

/** Detects ONLY genuinely renamed old ↔ new streets (D1, D2, D3). */
export function detectStreetAliases(rawAddress: string): string[] {
  return RENAMED_OLD_NEW_STREET_PAIRS.filter((pair) => pair.pattern.test(rawAddress)).map(
    (pair) => pair.aliasNote
  );
}

/** Detects major Bình Thạnh corridor abbreviations/references (non-renamed streets like D5, XVNT, UVK, ĐBP). */
export function detectKeyCorridorReferences(rawAddress: string): string[] {
  return KEY_CORRIDOR_REFERENCE_PATTERNS.filter((item) => item.pattern.test(rawAddress)).map(
    (item) => item.note
  );
}

/**
 * Classifies address precision honestly without ever promoting unverified Candidate DB entries
 * to `verified_point` or fabricating GPS coordinates for corridor-only descriptions.
 */
export function classifyBinhThanhLocationPrecision(place: BinhThanhPlace): {
  locationKind: VendorLocationKind;
  precisionLevel: LocationPrecisionLevel;
  locationKindLabel: string;
  precisionLabel: string;
  precisionDisclosure: string;
} {
  const addr = place.address.trim();

  // Pure corridor or area-wide description (no specific house number)
  const startsWithStreetNumber = /^\d+[A-Za-z]?(?:[–-]\d+[A-Za-z]?)?(\s|,|\/)/.test(addr);
  const isAlleyPattern =
    /^\d+\/\d+/.test(addr) || /\bhẻm\s+\d+/i.test(addr) || /\bsố\s+\d+\/\d+/i.test(addr);
  const isPureCorridor =
    /^phạm vi\b|^nằm dọc\b|^khu vực\b|^dọc\b|^quanh\b|^gần\b/i.test(addr) ||
    (!startsWithStreetNumber && !isAlleyPattern && !/^lô\s+[a-z0-9]/i.test(addr));

  if (isPureCorridor) {
    return {
      locationKind: 'expected_corridor_area',
      precisionLevel: 'expected_area',
      locationKindLabel: 'Khu vực / tuyến đường bán dự kiến',
      precisionLabel: 'Khu vực bán dự kiến (chưa có số nhà cố định)',
      precisionDisclosure:
        'Dữ liệu hiện chỉ ghi nhận phạm vi tuyến đường / cụm khu vực. Hệ thống không tự tạo tọa độ chính xác và không chỉ đường tới điểm pin giả.',
    };
  }

  if (isAlleyPattern || place.locationType === 'trong_hem') {
    return {
      locationKind: 'fixed_address',
      precisionLevel: 'alley_address',
      locationKindLabel: 'Điểm bán trong hẻm (địa chỉ tham chiếu)',
      precisionLabel: 'Địa chỉ trong hẻm (chưa xác minh tọa độ thực địa)',
      precisionDisclosure:
        'Địa chỉ trong hẻm / số nhà có dấu gạch chéo thường bị lệch trên bản đồ tự động; cần đối chiếu mốc nhận diện và xác minh thực địa trước khi bật chỉ đường.',
    };
  }

  return {
    locationKind: 'fixed_address',
    precisionLevel: 'estimated_address',
    locationKindLabel: 'Điểm bán mặt tiền (địa chỉ tham chiếu)',
    precisionLabel: 'Địa chỉ tham chiếu chưa xác minh tọa độ (Candidate DB)',
    precisionDisclosure:
      'Có số nhà mặt tiền trong danh bạ ứng viên Bình Thạnh, nhưng chưa qua khảo sát tọa độ thực địa (chế độ demo — tắt chỉ đường Google Maps theo D14).',
  };
}

/**
 * Splits mainDishes + mustTry into clean, consistent menu items without duplicating records
 * or inventing prices for individual sub-items.
 */
function buildBinhThanhMenuItems(
  place: BinhThanhPlace,
  priceUnit: PriceUnitInfo
): VendorMenuItemModel[] {
  const categoryLabel = place.categories.map((c) => getCategoryLabelById(c)).join(' · ');
  const isVegetarian = place.categories.includes('chay');
  const dietaryNote = isVegetarian
    ? 'Thuộc nhóm món Chay trong danh bạ (chưa xác minh chi tiết thành phần dị ứng / nhiễm chéo)'
    : 'Chưa xác minh danh sách thành phần dị ứng chi tiết';

  const items: VendorMenuItemModel[] = [];
  const seenNames = new Set<string>();

  if (place.mustTry) {
    const mustTrySegments = place.mustTry
      .split(/,|;|\+/)
      .map((s) => s.trim())
      .filter((s) => s.length > 0);

    for (let i = 0; i < mustTrySegments.length; i += 1) {
      const label = mustTrySegments[i];
      const key = label.toLowerCase();
      if (seenNames.has(key)) continue;
      seenNames.add(key);
      items.push({
        id: `${place.id}-must-${i + 1}`,
        name: label,
        categoryLabel,
        priceText: place.priceText,
        unitLabel: priceUnit.shortUnit,
        isMustTry: true,
        tasteNote: place.taste,
        dietaryNote,
        sourceLabel: 'Danh bạ ứng viên Bình Thạnh (khoảng giá chung của quán)',
      });
    }
  }

  const mainSegments = place.mainDishes
    .split(/,|;/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);

  for (let i = 0; i < mainSegments.length; i += 1) {
    const label = mainSegments[i];
    const key = label.toLowerCase();
    if (seenNames.has(key)) continue;
    seenNames.add(key);
    items.push({
      id: `${place.id}-main-${i + 1}`,
      name: label,
      categoryLabel,
      priceText: place.priceText,
      unitLabel: priceUnit.shortUnit,
      isMustTry: false,
      tasteNote: place.taste,
      dietaryNote,
      sourceLabel: 'Danh bạ ứng viên Bình Thạnh (khoảng giá chung của quán)',
    });
  }

  return items;
}

export function buildBinhThanhVendorProfileModel(
  place: BinhThanhPlace,
  localReports: readonly LocalDemoReportSubmission[] = []
): UnifiedVendorProfileModel {
  const zone = getBinhThanhZone(place);
  const priceUnit = inferPriceUnit(place);
  const precision = classifyBinhThanhLocationPrecision(place);
  const landmarks = extractGroundedLandmarks(place.address);
  const streetAliases = detectStreetAliases(place.address);
  const latestReport = localReports[0] ?? null;

  return {
    vendorId: place.id,
    slug: place.slug,
    name: place.name,
    sourceKind: 'binh_thanh_candidate',
    vendorTypeLabel: `${place.rawCategory} · ${getLocationTypeLabel(place.locationType)}`,
    categoryLabels: place.categories.map((c) => getCategoryLabelById(c)),
    priceSummaryText: place.priceText,
    priceUnit,
    parkingLabel: place.parking,
    tasteLabel: place.taste,
    mustTryText: place.mustTry,
    description: place.mainDishes,
    menuItems: buildBinhThanhMenuItems(place, priceUnit),
    location: {
      rawAddress: place.address,
      zone,
      zoneLabel: zone.label,
      locationTypeLabel: getLocationTypeLabel(place.locationType),
      locationKind: precision.locationKind,
      locationKindLabel: precision.locationKindLabel,
      precisionLevel: precision.precisionLevel,
      precisionLabel: precision.precisionLabel,
      precisionDisclosure: precision.precisionDisclosure,
      landmarkHints: landmarks,
      streetAliases,
      hasVerifiedCoordinates: false,
      canOpenDirectTurnByTurn: false,
      navigationBlockedReason:
        'Chỉ đường Google Maps trực tiếp đang khóa đối với dữ liệu mẫu mô phỏng hoặc điểm bán chưa có vị trí tham khảo hợp lệ.',
      distanceNote: `${zone.distanceBand} (ước tính theo cụm tuyến đường, không phải lộ trình GPS thực tế)`,
    },
    status: {
      publicationStatus: 'candidate_demo_unverified',
      publicationLabel: 'Hồ sơ ứng viên Demo (chưa công bố production)',
      scheduleStatus: 'unverified_no_schedule_data',
      scheduleLabel: 'Chưa có dữ liệu khung giờ bán xác minh',
      verifiedActivityStatus: 'unconfirmed_today',
      verifiedActivityLabel: 'Chưa xác nhận tình trạng mở bán hôm nay',
      communityReportCount: localReports.length,
      latestUnverifiedReportCategory: latestReport?.category ?? null,
      communityReportLabel: latestReport
        ? `${UNVERIFIED_REPORT_LABELS[latestReport.category]} (${localReports.length} báo cáo Demo cục bộ trong phiên — không tự động sửa hồ sơ gốc)`
        : 'Chưa ghi nhận báo cáo bất thường trong phiên demo này',
      freshnessStatus: 'needs_field_verification',
      freshnessLabel: 'Cần khảo sát thực địa & xin đồng thuận trước khi công bố rộng rãi',
      isRealTimeActivityGuaranteed: false,
    },
    approvedStory: null,
    sourceSummary: 'Danh bạ ứng viên 127 quán Bình Thạnh (Team GÓP GÓC — chế độ Demo)',
    lastUpdatedLabel: 'Chưa khảo sát thực địa (dữ liệu tổng hợp tham chiếu)',
    mandatorySafetyDisclaimer:
      'Thông tin ghi nhận tại thời điểm tổng hợp phục vụ bản thử nghiệm; không thay thế kiểm tra thực địa hoặc chứng nhận an toàn thực phẩm của cơ quan có thẩm quyền. Không có điểm chấm vệ sinh hay xếp hạng sao công khai trên hồ sơ này.',
  };
}

export function buildLegacyDemoVendorProfileModel(
  vendor: PublicVendorSummary,
  localReports: readonly LocalDemoReportSubmission[] = []
): UnifiedVendorProfileModel {
  const latestReport = localReports[0] ?? null;
  const isMobileCart =
    vendor.vendorType === 'street_cart' || vendor.vendorType === 'small_stall';
  const minPrice = Math.min(...vendor.menuItems.map((m) => m.priceVnd));
  const maxPrice = Math.max(...vendor.menuItems.map((m) => m.priceVnd));
  const priceSummaryText =
    minPrice === maxPrice
      ? formatVnd(minPrice)
      : `${formatVnd(minPrice)} – ${formatVnd(maxPrice)}`;

  return {
    vendorId: vendor.id,
    slug: vendor.slug,
    name: vendor.name,
    sourceKind: 'legacy_demo_fixture',
    vendorTypeLabel: `${getVendorTypeLabel(vendor.vendorType)} · Hồ sơ mẫu V3.0`,
    categoryLabels: Array.from(new Set(vendor.menuItems.map((m) => getCategoryLabel(m.category)))),
    priceSummaryText,
    priceUnit: {
      shortUnit: 'món',
      label: 'Giá thực tế từng món (bộ mẫu V3.0)',
      isGroupUnit: false,
    },
    parkingLabel: null,
    tasteLabel: null,
    mustTryText: vendor.menuItems[0]?.name ?? null,
    description: vendor.description,
    menuItems: vendor.menuItems.map((item) => ({
      id: item.id,
      name: item.name,
      categoryLabel: getCategoryLabel(item.category),
      priceText: formatVnd(item.priceVnd),
      unitLabel: 'món',
      isMustTry: false,
      tasteNote: null,
      dietaryNote:
        item.vegetarian === true
          ? 'Món chay (dữ liệu mẫu)'
          : item.vegetarian === false
          ? 'Món mặn (dữ liệu mẫu)'
          : 'Chưa xác nhận chay/mặn',
      sourceLabel: vendor.sourceLabel,
      ingredients: item.ingredients,
      ingredientsComplete: item.ingredientsComplete,
      crossContactKnown: item.crossContactKnown,
      crossContactIngredients: item.crossContactIngredients,
    })),
    location: {
      rawAddress: vendor.pointLabel,
      zone: null,
      zoneLabel: vendor.pointLabel,
      locationTypeLabel: getVendorTypeLabel(vendor.vendorType),
      locationKind: isMobileCart ? 'scheduled_mobile_cart' : 'fixed_address',
      locationKindLabel: isMobileCart
        ? 'Xe đẩy / gánh hàng có điểm bán theo lịch mẫu'
        : 'Quán cố định (dữ liệu mẫu V3.0)',
      precisionLevel: 'unverified_missing',
      precisionLabel: 'Tọa độ mô phỏng gần (0,0) — không phải điểm bán thực tế',
      precisionDisclosure:
        'Hồ sơ mẫu dùng tọa độ mô phỏng để bảo vệ tuyệt đối người dùng khỏi điều hướng nhầm tới điểm bán ảo.',
      landmarkHints: [vendor.pointLabel],
      streetAliases: [],
      hasVerifiedCoordinates: false,
      canOpenDirectTurnByTurn: false,
      navigationBlockedReason:
        'Chỉ đường Google Maps bị khóa trong bản Demo vì tọa độ mẫu không phải địa chỉ thực tế.',
      distanceNote: `Ước tính ~${vendor.distanceMeters}m đường thẳng${
        vendor.estimatedMinutes !== null ? ` · ~${vendor.estimatedMinutes} phút ước tính` : ''
      }`,
    },
    status: {
      publicationStatus: 'published_demo_fixture',
      publicationLabel: 'Hồ sơ mẫu V3.0 (Demo Fixture)',
      scheduleStatus: vendor.isScheduledOpenNow
        ? 'has_demo_schedule_in_window'
        : 'has_demo_schedule_outside_window',
      scheduleLabel: vendor.isScheduledOpenNow
        ? `Lịch dự kiến: ${vendor.scheduleSummary} (đang nằm trong khung giờ mẫu — không khẳng định trạng thái thực tế)`
        : `Lịch dự kiến: ${vendor.scheduleSummary} (ngoài khung giờ mẫu hiện tại)`,
      verifiedActivityStatus: 'demo_fixture_unverified_realtime',
      verifiedActivityLabel: 'Không có tín hiệu mở bán thời gian thực (chế độ Demo)',
      communityReportCount: localReports.length,
      latestUnverifiedReportCategory: latestReport?.category ?? null,
      communityReportLabel: latestReport
        ? `${UNVERIFIED_REPORT_LABELS[latestReport.category]} (${localReports.length} báo cáo Demo cục bộ — không tự động sửa hồ sơ gốc)`
        : 'Chưa ghi nhận báo cáo bất thường trong phiên demo này',
      freshnessStatus: 'demo_within_window',
      freshnessLabel: `Xác nhận mẫu: ${formatVietnamDate(vendor.verifiedAt)} · Hết hạn: ${formatVietnamDate(vendor.expiresAt)}`,
      isRealTimeActivityGuaranteed: false,
    },
    approvedStory: vendor.approvedStory ?? null,
    sourceSummary: vendor.sourceLabel,
    lastUpdatedLabel: `${formatVietnamDate(vendor.verifiedAt)} (hạn xác nhận mẫu: ${formatVietnamDate(vendor.expiresAt)})`,
    mandatorySafetyDisclaimer:
      'Thông tin ghi nhận tại thời điểm khảo sát; không thay thế kiểm tra hoặc chứng nhận an toàn thực phẩm của cơ quan có thẩm quyền. Không có điểm chấm vệ sinh hay đánh giá sao công khai trên hồ sơ này.',
  };
}

/**
 * Pure audit helper over the 127-place Bình Thạnh Candidate Database (Section 14).
 * Produces reproducible, truthful address precision statistics without fabricating GPS points.
 */
export function auditBinhThanhAddressQuality(
  places: readonly BinhThanhPlace[] = getBinhThanhPlaces({ allowInternalAudit: true })
): AddressQualityAuditSummary {
  let estimatedAddressCount = 0;
  let alleyAddressCount = 0;
  let expectedAreaCount = 0;
  let verifiedPointCount = 0;
  let hasOldNewStreetAliasCount = 0;
  let hasKeyCorridorReferenceCount = 0;
  let hasLandmarkHintCount = 0;

  const byLocationKind: Record<VendorLocationKind, number> = {
    fixed_address: 0,
    scheduled_mobile_cart: 0,
    expected_corridor_area: 0,
  };

  for (const place of places) {
    const classified = classifyBinhThanhLocationPrecision(place);
    byLocationKind[classified.locationKind] += 1;

    if (classified.precisionLevel === 'estimated_address') estimatedAddressCount += 1;
    else if (classified.precisionLevel === 'alley_address') alleyAddressCount += 1;
    else if (classified.precisionLevel === 'expected_area') expectedAreaCount += 1;
    else if (classified.precisionLevel === 'verified_point') verifiedPointCount += 1;

    if (detectStreetAliases(place.address).length > 0) hasOldNewStreetAliasCount += 1;
    if (detectKeyCorridorReferences(place.address).length > 0) hasKeyCorridorReferenceCount += 1;
    if (extractGroundedLandmarks(place.address).length > 0) hasLandmarkHintCount += 1;
  }

  return {
    total: places.length,
    estimatedAddressCount,
    alleyAddressCount,
    expectedAreaCount,
    verifiedPointCount,
    hasOldNewStreetAliasCount,
    hasKeyCorridorReferenceCount,
    hasLandmarkHintCount,
    byLocationKind,
  };
}
