import type {
  DataMode,
  DemoConsentRecord,
  DemoScheduleRecord,
  DemoSellingPointRecord,
  DemoVendorRecord,
  LandingQuickFilter,
  MealCategory,
  PublicVendorSummary,
  VendorType,
} from '../types/domain';

const EARTH_RADIUS_M = 6_371_000;
const WALKING_DETOUR_FACTOR = 1.3;
const WALKING_SPEED_M_PER_MIN = 75;

export function haversineDistanceMeters(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number }
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const latA = toRad(a.lat);
  const latB = toRad(b.lat);
  const dLat = latB - latA;
  const dLng = toRad(b.lng - a.lng);

  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);
  const h = sinDLat * sinDLat + Math.cos(latA) * Math.cos(latB) * sinDLng * sinDLng;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function estimateTotalMinutes(
  distanceMeters: number,
  serviceMinutes: number | null
): number | null {
  if (serviceMinutes === null || serviceMinutes < 0) return null;
  const travelMinutes = Math.ceil((distanceMeters * WALKING_DETOUR_FACTOR) / WALKING_SPEED_M_PER_MIN);
  return travelMinutes + serviceMinutes;
}

function getHoChiMinhParts(isoTimestamp: string): { weekdayIso: number; hhmm: string } {
  const date = new Date(isoTimestamp);
  const formatter = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Ho_Chi_Minh',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
  const parts = formatter.formatToParts(date);
  const weekdayText = parts.find((p) => p.type === 'weekday')?.value ?? 'Mon';
  const hour = parts.find((p) => p.type === 'hour')?.value ?? '00';
  const minute = parts.find((p) => p.type === 'minute')?.value ?? '00';

  const weekdayMap: Record<string, number> = {
    Mon: 1,
    Tue: 2,
    Wed: 3,
    Thu: 4,
    Fri: 5,
    Sat: 6,
    Sun: 7,
  };
  return {
    weekdayIso: weekdayMap[weekdayText] ?? 1,
    hhmm: `${hour}:${minute}`,
  };
}

/**
 * Checks whether a half-open schedule interval [start_local, end_local) is open
 * at the given ISO timestamp in Asia/Ho_Chi_Minh timezone, including overnight spans.
 */
export function isScheduleOpenAt(schedule: DemoScheduleRecord, isoTimestamp: string): boolean {
  if (!schedule.active) return false;
  if (schedule.override_status === 'closed' || schedule.override_status === 'sold_out') {
    return false;
  }
  const { start_local: start, end_local: end, weekday_iso: scheduleDay } = schedule;
  if (start === end) return false;

  const { weekdayIso, hhmm } = getHoChiMinhParts(isoTimestamp);

  if (start < end) {
    return weekdayIso === scheduleDay && start <= hhmm && hhmm < end;
  }

  // Overnight window (e.g. 22:00 -> 02:00)
  const prevWeekdayIso = weekdayIso === 1 ? 7 : weekdayIso - 1;
  return (weekdayIso === scheduleDay && hhmm >= start) || (prevWeekdayIso === scheduleDay && hhmm < end);
}

/**
 * Enforces BR05, BR06, BR15, D04 public visibility gate.
 * Every public read MUST pass through this gate.
 */
export function isVendorPubliclyEligible(
  vendor: DemoVendorRecord,
  consent: DemoConsentRecord | undefined,
  point: DemoSellingPointRecord | undefined,
  nowIso: string,
  dataMode: DataMode
): boolean {
  if (!consent || !point) return false;

  const nowMs = Date.parse(nowIso);
  const verifiedMs = Date.parse(vendor.verified_at);
  const expiresMs = Date.parse(vendor.expires_at);
  const grantedMs = Date.parse(consent.granted_at);
  const consentExpiresMs = consent.expires_at ? Date.parse(consent.expires_at) : null;

  if (
    Number.isNaN(nowMs) ||
    Number.isNaN(verifiedMs) ||
    Number.isNaN(expiresMs) ||
    Number.isNaN(grantedMs)
  ) {
    return false;
  }

  const isDemoMode = dataMode === 'demo';
  if (vendor.is_demo !== isDemoMode || point.is_demo !== vendor.is_demo) return false;
  if (vendor.status !== 'published') return false;
  if (vendor.blocking_flag) return false;
  if (vendor.screening_status !== 'clear') return false;
  if (!point.is_public_approved || !point.location_reviewed) return false;

  // Freshness gate: verified_at <= now < expires_at (exact expiry excluded per D04)
  if (!(verifiedMs <= nowMs && nowMs < expiresMs)) return false;

  // Consent gate: granted, unrevoked, unexpired, profile & point scopes explicitly approved
  if (grantedMs > nowMs) return false;
  if (consent.revoked_at !== null) return false;
  if (consentExpiresMs !== null && nowMs >= consentExpiresMs) return false;
  if (!consent.scope.profile || !consent.scope.point) return false;

  return true;
}

export function filterPublicVendorsForPreview(
  vendors: PublicVendorSummary[],
  filter: LandingQuickFilter
): PublicVendorSummary[] {
  return vendors.filter((vendor) => {
    if (filter.serviceMode === 'takeaway' && !vendor.takeaway) return false;
    if (filter.serviceMode === 'dine_in' && !vendor.dineIn) return false;

    const hasMatchingMenuItem = vendor.menuItems.some((item) => {
      if (filter.category !== 'all' && item.category !== filter.category) return false;
      if (filter.maxPriceVnd !== null && item.priceVnd > filter.maxPriceVnd) return false;
      return true;
    });

    return hasMatchingMenuItem;
  });
}

export function formatVnd(amount: number): string {
  return `${new Intl.NumberFormat('vi-VN').format(amount)}đ`;
}

export function formatVietnamDate(isoTimestamp: string): string {
  const date = new Date(isoTimestamp);
  return new Intl.DateTimeFormat('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(date);
}

export function getVendorTypeLabel(type: VendorType): string {
  switch (type) {
    case 'street_cart':
      return 'Xe đẩy hàng rong';
    case 'small_stall':
      return 'Quán nhỏ địa phương';
    case 'family_eatery':
      return 'Quán gia đình';
  }
}

export function getCategoryLabel(category: MealCategory): string {
  switch (category) {
    case 'full_meal':
      return 'Bữa no';
    case 'light':
      return 'Ăn nhẹ';
    case 'snack':
      return 'Ăn vặt';
  }
}
