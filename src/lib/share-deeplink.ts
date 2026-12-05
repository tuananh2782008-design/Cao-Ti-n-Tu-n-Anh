import {
  CATEGORY_TREE,
  INITIAL_BINH_THANH_FILTER,
  PRICE_SEGMENT_OPTIONS,
  SORT_OPTIONS,
  type BinhThanhFilterState,
  type BinhThanhPlace,
  type Level1CategoryId,
  type Level2SubcategoryId,
  type LocationTypeFilter,
  type ParkingFilter,
  type PriceSegmentId,
  type SortOptionId,
  type TasteFilter,
} from './binh-thanh-catalog';
import {
  BINH_THANH_MAP_ZONES,
  INITIAL_BT_SESSION_CRITERIA,
  type BinhThanhSessionCriteria,
  type BinhThanhZoneId,
} from './binh-thanh-map';

export interface PriceUnitInfo {
  /** Short unit suffix displayed next to price, e.g. 'phần', 'tô', 'nồi / nhóm' */
  shortUnit: string;
  /** Descriptive label explaining the pricing unit to avoid apples-to-oranges comparisons */
  label: string;
  /** True when pricing is typically shared by a group (e.g. hotpot / BBQ combos) */
  isGroupUnit: boolean;
}

/**
 * Infers a transparent pricing unit for a Bình Thạnh place so a group hotpot
 * (e.g. 150.000 – 250.000đ / nồi · nhóm) is clearly distinguished from a single student meal.
 */
export function inferPriceUnit(
  place: Pick<BinhThanhPlace, 'categories' | 'subcategories' | 'rawCategory' | 'minPriceVnd' | 'maxPriceVnd'>
): PriceUnitInfo {
  const raw = place.rawCategory.toLowerCase();

  if (
    place.subcategories.includes('lau') ||
    place.subcategories.includes('lau_chay') ||
    raw.includes('lẩu')
  ) {
    return {
      shortUnit: 'nồi / nhóm',
      label: 'Giá tham khảo theo nồi / nhóm đi chung',
      isGroupUnit: true,
    };
  }

  if (
    place.categories.includes('lau_nuong') ||
    place.subcategories.includes('nuong') ||
    raw.includes('nướng')
  ) {
    if (place.maxPriceVnd >= 100000) {
      return {
        shortUnit: 'bàn / người',
        label: 'Giá tham khảo theo món nướng / nhóm',
        isGroupUnit: true,
      };
    }
    return {
      shortUnit: 'phần',
      label: 'Giá tham khảo theo phần nướng',
      isGroupUnit: false,
    };
  }

  if (place.categories.includes('nuoc_uong') && place.categories.length === 1) {
    return {
      shortUnit: 'ly',
      label: 'Giá tham khảo theo ly nước uống',
      isGroupUnit: false,
    };
  }

  if (
    place.categories.includes('bun_pho') ||
    place.subcategories.includes('mon_nuoc_chay')
  ) {
    return {
      shortUnit: 'tô',
      label: 'Giá tham khảo theo tô',
      isGroupUnit: false,
    };
  }

  if (place.categories.includes('an_vat') && !place.categories.includes('com')) {
    return {
      shortUnit: 'món',
      label: 'Giá tham khảo theo món ăn vặt',
      isGroupUnit: false,
    };
  }

  return {
    shortUnit: 'phần',
    label: 'Giá tham khảo theo phần ăn',
    isGroupUnit: false,
  };
}

const VALID_LEVEL1 = new Set<Level1CategoryId>([
  'all',
  ...CATEGORY_TREE.map((c) => c.id),
]);

const VALID_LEVEL2 = new Set<Level2SubcategoryId>([
  'all',
  ...CATEGORY_TREE.flatMap((c) => c.subcategories.map((s) => s.id)),
]);

const VALID_PRICE_SEGMENTS = new Set<PriceSegmentId>(
  PRICE_SEGMENT_OPTIONS.map((p) => p.id)
);

const VALID_SORTS = new Set<SortOptionId>(SORT_OPTIONS.map((s) => s.id));
const VALID_ZONES = new Set<BinhThanhZoneId | 'all'>([
  'all',
  ...BINH_THANH_MAP_ZONES.map((z) => z.id),
]);
const VALID_LOCATIONS = new Set<LocationTypeFilter>(['all', 'mat_tien', 'trong_hem']);
const VALID_PARKING = new Set<ParkingFilter>(['all', 'Rộng', 'Hẹp', 'Không có']);
const VALID_TASTE = new Set<TasteFilter>(['all', 'Hài hòa', 'Thiên ngọt', 'Thiên mặn']);

/**
 * Serializes active Explore filters + selected map zone into a compact Smart Filter Deep Link
 * suitable for sharing in social posts, group chats, or quick bookmarks.
 */
export function serializeExploreDeepLink(
  filter: BinhThanhFilterState,
  zoneId: BinhThanhZoneId | 'all' = 'all'
): string {
  const params = new URLSearchParams();
  if (filter.category !== 'all') params.set('cat', filter.category);
  if (filter.subcategory !== 'all') params.set('sub', filter.subcategory);
  if (filter.priceSegment !== 'all') params.set('price', filter.priceSegment);
  if (filter.locationType !== 'all') params.set('loc', filter.locationType);
  if (filter.parking !== 'all') params.set('parking', filter.parking);
  if (filter.taste !== 'all') params.set('taste', filter.taste);
  if (filter.sortBy !== 'default') params.set('sort', filter.sortBy);
  if (filter.searchQuery.trim()) params.set('q', filter.searchQuery.trim());
  if (filter.mustTryOnly) params.set('mustTry', '1');
  if (filter.easyAccessOnly) params.set('easy', '1');
  if (filter.wideParkingOnly) params.set('wide', '1');
  if (filter.ultraBudgetOnly) params.set('cheap', '1');
  if (zoneId !== 'all') params.set('zone', zoneId);

  const query = params.toString();
  return query ? `/explore?${query}` : '/explore';
}

/**
 * Parses URL search parameters into a safe, validated Explore filter state + map zone.
 * Unknown or malformed values gracefully fall back to defaults without throwing.
 */
export function parseExploreDeepLink(search: string): {
  filter: BinhThanhFilterState;
  zoneId: BinhThanhZoneId | 'all';
  hasParams: boolean;
} {
  const params = new URLSearchParams(search);
  const filter: BinhThanhFilterState = { ...INITIAL_BINH_THANH_FILTER };
  let zoneId: BinhThanhZoneId | 'all' = 'all';
  let hasParams = false;

  const cat = params.get('cat') as Level1CategoryId | null;
  if (cat && VALID_LEVEL1.has(cat) && cat !== 'all') {
    filter.category = cat;
    hasParams = true;
  }

  const sub = params.get('sub') as Level2SubcategoryId | null;
  if (sub && VALID_LEVEL2.has(sub) && sub !== 'all') {
    // Ensure subcategory belongs to selected category (or infer parent category automatically)
    const owner = CATEGORY_TREE.find((node) =>
      node.subcategories.some((item) => item.id === sub)
    );
    if (owner) {
      filter.category = owner.id;
      filter.subcategory = sub;
      hasParams = true;
    }
  }

  const price = params.get('price') as PriceSegmentId | null;
  if (price && VALID_PRICE_SEGMENTS.has(price) && price !== 'all') {
    filter.priceSegment = price;
    hasParams = true;
  }

  const loc = params.get('loc') as LocationTypeFilter | null;
  if (loc && VALID_LOCATIONS.has(loc) && loc !== 'all') {
    filter.locationType = loc;
    hasParams = true;
  }

  const parking = params.get('parking') as ParkingFilter | null;
  if (parking && VALID_PARKING.has(parking) && parking !== 'all') {
    filter.parking = parking;
    hasParams = true;
  }

  const taste = params.get('taste') as TasteFilter | null;
  if (taste && VALID_TASTE.has(taste) && taste !== 'all') {
    filter.taste = taste;
    hasParams = true;
  }

  const sort = params.get('sort') as SortOptionId | null;
  if (sort && VALID_SORTS.has(sort) && sort !== 'default') {
    filter.sortBy = sort;
    hasParams = true;
  }

  const q = params.get('q')?.trim();
  if (q) {
    filter.searchQuery = q.slice(0, 80);
    hasParams = true;
  }

  if (params.get('mustTry') === '1') {
    filter.mustTryOnly = true;
    hasParams = true;
  }
  if (params.get('easy') === '1') {
    filter.easyAccessOnly = true;
    hasParams = true;
  }
  if (params.get('wide') === '1') {
    filter.wideParkingOnly = true;
    hasParams = true;
  }
  if (params.get('cheap') === '1') {
    filter.ultraBudgetOnly = true;
    hasParams = true;
  }

  const zone = params.get('zone') as BinhThanhZoneId | 'all' | null;
  if (zone && VALID_ZONES.has(zone) && zone !== 'all') {
    zoneId = zone;
    hasParams = true;
  }

  return { filter, zoneId, hasParams };
}

/**
 * Serializes Food Session criteria into a shareable `/results?...` Smart Filter Deep Link.
 */
export function serializeFoodSessionDeepLink(
  criteria: BinhThanhSessionCriteria
): string {
  const params = new URLSearchParams();
  if (criteria.category !== 'all') params.set('cat', criteria.category);
  if (criteria.subcategory && criteria.subcategory !== 'all') {
    params.set('sub', criteria.subcategory);
  }
  if (criteria.maxPriceVnd !== null) {
    params.set('budget', String(criteria.maxPriceVnd));
  }
  if (criteria.zoneId !== 'all') params.set('zone', criteria.zoneId);
  if (criteria.locationType !== 'all') params.set('loc', criteria.locationType);
  if (criteria.wideParkingOnly) params.set('wide', '1');
  if (criteria.taste !== 'all') params.set('taste', criteria.taste);
  if (criteria.mustTryOnly) params.set('mustTry', '1');
  if (criteria.vegetarianOnly) params.set('veg', '1');

  const query = params.toString();
  return query ? `/results?${query}` : '/results';
}

export function parseFoodSessionDeepLink(search: string): {
  criteria: BinhThanhSessionCriteria;
  hasParams: boolean;
} {
  const params = new URLSearchParams(search);
  const criteria: BinhThanhSessionCriteria = { ...INITIAL_BT_SESSION_CRITERIA };
  let hasParams = false;

  const cat = params.get('cat') as Level1CategoryId | null;
  if (cat && VALID_LEVEL1.has(cat) && cat !== 'all') {
    criteria.category = cat;
    hasParams = true;
  }

  const sub = params.get('sub') as Level2SubcategoryId | null;
  if (sub && VALID_LEVEL2.has(sub) && sub !== 'all') {
    const owner = CATEGORY_TREE.find((node) =>
      node.subcategories.some((item) => item.id === sub)
    );
    if (owner) {
      criteria.category = owner.id;
      criteria.subcategory = sub;
      hasParams = true;
    }
  }

  const budgetRaw = params.get('budget');
  if (budgetRaw !== null) {
    const parsed = Number(budgetRaw);
    if (Number.isFinite(parsed) && parsed >= 5000 && parsed <= 500000) {
      criteria.maxPriceVnd = Math.round(parsed);
      hasParams = true;
    }
  }

  const zone = params.get('zone') as BinhThanhZoneId | 'all' | null;
  if (zone && VALID_ZONES.has(zone) && zone !== 'all') {
    criteria.zoneId = zone;
    hasParams = true;
  }

  const loc = params.get('loc') as LocationTypeFilter | null;
  if (loc && VALID_LOCATIONS.has(loc) && loc !== 'all') {
    criteria.locationType = loc;
    hasParams = true;
  }

  if (params.get('wide') === '1') {
    criteria.wideParkingOnly = true;
    hasParams = true;
  }

  const taste = params.get('taste') as TasteFilter | null;
  if (taste && VALID_TASTE.has(taste) && taste !== 'all') {
    criteria.taste = taste;
    hasParams = true;
  }

  if (params.get('mustTry') === '1') {
    criteria.mustTryOnly = true;
    hasParams = true;
  }

  if (params.get('veg') === '1') {
    criteria.vegetarianOnly = true;
    hasParams = true;
  }

  return { criteria, hasParams };
}

export function buildAbsoluteShareUrl(relativePath: string): string {
  if (typeof window === 'undefined') return relativePath;
  const normalized = relativePath.startsWith('/') ? relativePath : `/${relativePath}`;
  return `${window.location.origin}${normalized}`;
}
