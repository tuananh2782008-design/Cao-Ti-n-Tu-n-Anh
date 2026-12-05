import binhThanhRaw from '../../data/demo/binh_thanh_places.json';
import type { DataMode } from '../types/domain';
import { getClientRuntimeConfig } from './env-config';
import type { LocationEnrichmentPublicView } from './location-enrichment-types';
import { matchesSmartLocalSearch } from './map-data-policy';

export type Level1CategoryId =
  | 'all'
  | 'com'
  | 'bun_pho'
  | 'chay'
  | 'lau_nuong'
  | 'an_vat'
  | 'nuoc_uong';

export type Level2SubcategoryId =
  | 'all'
  | 'com_phan'
  | 'com_tam'
  | 'com_ga'
  | 'pho'
  | 'bun'
  | 'hu_tieu_mi'
  | 'com_chay'
  | 'mon_nuoc_chay'
  | 'lau_chay'
  | 'banh_mi_chay'
  | 'lau'
  | 'nuong'
  | 'do_chien'
  | 'do_lanh'
  | 'an_vat_khac'
  | 'ca_phe_tra_sua'
  | 'nuoc_giai_khat';

export type PriceSegmentId =
  | 'all'
  | 'under_30k'
  | '30k_50k'
  | '50k_100k'
  | 'over_100k';

export type LocationTypeFilter = 'all' | 'mat_tien' | 'trong_hem';
export type ParkingFilter = 'all' | 'Rộng' | 'Hẹp' | 'Không có';
export type TasteFilter = 'all' | 'Hài hòa' | 'Thiên ngọt' | 'Thiên mặn';
export type SortOptionId = 'default' | 'price_asc' | 'location_priority';

export interface BinhThanhPlace {
  id: string;
  slug: string;
  name: string;
  rawCategory: string;
  categories: Exclude<Level1CategoryId, 'all'>[];
  subcategories: Exclude<Level2SubcategoryId, 'all'>[];
  mustTry: string | null;
  mainDishes: string;
  address: string;
  locationType: 'mat_tien' | 'trong_hem';
  isNearCampusCenter: boolean;
  priceText: string;
  minPriceVnd: number;
  maxPriceVnd: number;
  parking: 'Rộng' | 'Hẹp' | 'Không có';
  taste: 'Hài hòa' | 'Thiên ngọt' | 'Thiên mặn';
  photoKey: string;
  /** Populated strictly on authenticated Internal Preview API responses (never on Public Demo synthetic places). */
  locationEnrichment?: LocationEnrichmentPublicView;
}

export interface BinhThanhFilterState {
  searchQuery: string;
  // Section II: Quick Filters
  mustTryOnly: boolean;
  easyAccessOnly: boolean;
  wideParkingOnly: boolean;
  ultraBudgetOnly: boolean; // < 35.000đ/phần
  // Section III: 2-Level Food Category Tree
  category: Level1CategoryId;
  subcategory: Level2SubcategoryId;
  // Section IV: Deep Filters & Sort
  sortBy: SortOptionId;
  priceSegment: PriceSegmentId;
  locationType: LocationTypeFilter;
  parking: ParkingFilter;
  taste: TasteFilter;
}

export const INITIAL_BINH_THANH_FILTER: BinhThanhFilterState = {
  searchQuery: '',
  mustTryOnly: false,
  easyAccessOnly: false,
  wideParkingOnly: false,
  ultraBudgetOnly: false,
  category: 'all',
  subcategory: 'all',
  sortBy: 'default',
  priceSegment: 'all',
  locationType: 'all',
  parking: 'all',
  taste: 'all',
};

export interface CategoryTreeNode {
  id: Exclude<Level1CategoryId, 'all'>;
  label: string;
  subcategories: { id: Exclude<Level2SubcategoryId, 'all'>; label: string }[];
}

/** Exact 2-level category hierarchy from FILTER specification (Section III). */
export const CATEGORY_TREE: readonly CategoryTreeNode[] = [
  {
    id: 'com',
    label: 'Cơm',
    subcategories: [
      { id: 'com_phan', label: 'Cơm phần' },
      { id: 'com_tam', label: 'Cơm tấm' },
      { id: 'com_ga', label: 'Cơm gà' },
    ],
  },
  {
    id: 'bun_pho',
    label: 'Bún, Phở & Món nước',
    subcategories: [
      { id: 'pho', label: 'Phở' },
      { id: 'bun', label: 'Bún' },
      { id: 'hu_tieu_mi', label: 'Hủ tiếu / Mì' },
    ],
  },
  {
    id: 'chay',
    label: 'Chay',
    subcategories: [
      { id: 'com_chay', label: 'Cơm chay' },
      { id: 'mon_nuoc_chay', label: 'Món nước chay' },
      { id: 'lau_chay', label: 'Lẩu chay' },
      { id: 'banh_mi_chay', label: 'Bánh mì chay' },
    ],
  },
  {
    id: 'lau_nuong',
    label: 'Lẩu & Nướng',
    subcategories: [
      { id: 'lau', label: 'Lẩu' },
      { id: 'nuong', label: 'Nướng' },
    ],
  },
  {
    id: 'an_vat',
    label: 'Đồ ăn vặt',
    subcategories: [
      { id: 'do_chien', label: 'Đồ chiên' },
      { id: 'do_lanh', label: 'Đồ lạnh' },
      { id: 'an_vat_khac', label: 'Ăn vặt khác' },
    ],
  },
  {
    id: 'nuoc_uong',
    label: 'Nước uống',
    subcategories: [
      { id: 'ca_phe_tra_sua', label: 'Cà phê & Trà sữa' },
      { id: 'nuoc_giai_khat', label: 'Nước ép, Sinh tố & Giải khát' },
    ],
  },
] as const;

export const PRICE_SEGMENT_OPTIONS: readonly { id: PriceSegmentId; label: string }[] = [
  { id: 'all', label: 'Tất cả phân khúc giá' },
  { id: 'under_30k', label: 'Dưới 30.000đ' },
  { id: '30k_50k', label: '30.000đ – 50.000đ' },
  { id: '50k_100k', label: '50.000đ – 100.000đ' },
  { id: 'over_100k', label: 'Trên 100.000đ' },
] as const;

export const SORT_OPTIONS: readonly { id: SortOptionId; label: string }[] = [
  { id: 'default', label: 'Mặc định (Danh sách gốc)' },
  { id: 'price_asc', label: 'Giá: Thấp đến Cao' },
  { id: 'location_priority', label: 'Vị trí: Mặt tiền / Gần trung tâm' },
] as const;

const PLACES: BinhThanhPlace[] = binhThanhRaw as BinhThanhPlace[];

export interface CandidateDatabaseAccessOptions {
  dataMode?: DataMode;
  enableRealPilot?: boolean;
  /** Strictly for offline/unit-test quality audits; NEVER true in public UI calls. */
  allowInternalAudit?: boolean;
}

/**
 * Gate 4.2 Candidate DB Publication Guard:
 * The 127 Bình Thạnh Candidate DB records have 0 field-verified GPS coordinates and 0 Published records.
 * They are strictly allowed in public UI ONLY in Demo Mode (`APP_DATA_MODE=demo` and `ENABLE_REAL_PILOT=false`).
 * In production or real Pilot mode, public routes MUST fail closed (0 Candidate records exposed).
 */
export function isCandidateDatabaseAllowedInPublicUI(
  options?: Pick<CandidateDatabaseAccessOptions, 'dataMode' | 'enableRealPilot'>
): boolean {
  const runtime = getClientRuntimeConfig();
  const mode = options?.dataMode ?? runtime.dataMode;
  const realPilot = options?.enableRealPilot ?? runtime.enableRealPilot;
  return mode === 'demo' && !realPilot;
}

export function getBinhThanhPlaces(
  options?: CandidateDatabaseAccessOptions
): BinhThanhPlace[] {
  if (!options?.allowInternalAudit && !isCandidateDatabaseAllowedInPublicUI(options)) {
    return [];
  }
  return PLACES;
}

export function getCategoryLabelById(id: Exclude<Level1CategoryId, 'all'>): string {
  return CATEGORY_TREE.find((node) => node.id === id)?.label ?? id;
}

export function getLocationTypeLabel(loc: 'mat_tien' | 'trong_hem'): string {
  return loc === 'mat_tien' ? 'Mặt tiền' : 'Trong hẻm';
}

export function matchesPriceSegment(
  place: Pick<BinhThanhPlace, 'minPriceVnd' | 'maxPriceVnd'>,
  segment: PriceSegmentId
): boolean {
  switch (segment) {
    case 'all':
      return true;
    case 'under_30k':
      return place.minPriceVnd < 30000;
    case '30k_50k':
      return place.minPriceVnd <= 50000 && place.maxPriceVnd >= 30000;
    case '50k_100k':
      return place.minPriceVnd <= 100000 && place.maxPriceVnd > 50000;
    case 'over_100k':
      return place.maxPriceVnd > 100000;
  }
}

export function hasActiveBinhThanhFilters(state: BinhThanhFilterState): boolean {
  return (
    state.searchQuery.trim().length > 0 ||
    state.mustTryOnly ||
    state.easyAccessOnly ||
    state.wideParkingOnly ||
    state.ultraBudgetOnly ||
    state.category !== 'all' ||
    state.subcategory !== 'all' ||
    state.sortBy !== 'default' ||
    state.priceSegment !== 'all' ||
    state.locationType !== 'all' ||
    state.parking !== 'all' ||
    state.taste !== 'all'
  );
}

/**
 * Pure, deterministic filter & sort engine matching FILTER_29502e24.
 * Strictly enforces every selected constraint without silent relaxation (MOT07).
 */
export function filterAndSortBinhThanhPlaces(
  places: readonly BinhThanhPlace[],
  state: BinhThanhFilterState
): BinhThanhPlace[] {
  const trimmedQuery = state.searchQuery.trim();

  const filtered = places.filter((place) => {
    // Quick Filters (Section II)
    if (state.mustTryOnly && !place.mustTry) return false;
    if (state.easyAccessOnly && place.locationType !== 'mat_tien') return false;
    if (state.wideParkingOnly && place.parking !== 'Rộng') return false;
    if (state.ultraBudgetOnly && place.minPriceVnd >= 35000) return false;

    // 2-Level Category Filters (Section III)
    if (state.category !== 'all' && !place.categories.includes(state.category)) {
      return false;
    }
    if (
      state.subcategory !== 'all' &&
      !place.subcategories.includes(state.subcategory)
    ) {
      return false;
    }

    // Deep Filters (Section IV)
    if (!matchesPriceSegment(place, state.priceSegment)) return false;
    if (state.locationType !== 'all' && place.locationType !== state.locationType) {
      return false;
    }
    if (state.parking !== 'all' && place.parking !== state.parking) return false;
    if (state.taste !== 'all' && place.taste !== state.taste) return false;

    // Smart Local Search (reuses unified taxonomy: renamed streets D1/D2/D3, abbreviations, and public landmarks)
    if (trimmedQuery.length > 0) {
      const matched = matchesSmartLocalSearch(trimmedQuery, [
        place.name,
        place.mustTry,
        place.mainDishes,
        place.address,
        place.rawCategory,
      ]);
      if (!matched) return false;
    }

    return true;
  });

  if (state.sortBy === 'price_asc') {
    return [...filtered].sort(
      (a, b) =>
        a.minPriceVnd - b.minPriceVnd ||
        a.maxPriceVnd - b.maxPriceVnd ||
        a.name.localeCompare(b.name, 'vi')
    );
  }

  if (state.sortBy === 'location_priority') {
    return [...filtered].sort((a, b) => {
      const scoreA =
        (a.isNearCampusCenter ? 2 : 0) + (a.locationType === 'mat_tien' ? 1 : 0);
      const scoreB =
        (b.isNearCampusCenter ? 2 : 0) + (b.locationType === 'mat_tien' ? 1 : 0);
      return (
        scoreB - scoreA ||
        a.minPriceVnd - b.minPriceVnd ||
        a.name.localeCompare(b.name, 'vi')
      );
    });
  }

  return filtered;
}
