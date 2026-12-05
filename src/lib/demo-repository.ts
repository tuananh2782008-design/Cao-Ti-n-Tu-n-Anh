import contextRaw from '../../data/demo/context.json';
import menuItemsRaw from '../../data/demo/menu_items.json';
import schedulesRaw from '../../data/demo/schedules.json';
import sellingPointsRaw from '../../data/demo/selling_points.json';
import consentsRaw from '../../data/demo/vendor_consents.json';
import vendorsRaw from '../../data/demo/vendors.json';
import type {
  DataMode,
  DemoConsentRecord,
  DemoContext,
  DemoMenuItemRecord,
  DemoScheduleRecord,
  DemoSellingPointRecord,
  DemoVendorRecord,
  PublicMenuProjection,
  PublicVendorSummary,
} from '../types/domain';
import {
  estimateTotalMinutes,
  haversineDistanceMeters,
  isScheduleOpenAt,
  isVendorPubliclyEligible,
} from './eligibility';

const context = contextRaw as DemoContext;
const vendors = vendorsRaw as DemoVendorRecord[];
const menuItems = menuItemsRaw as DemoMenuItemRecord[];
const sellingPoints = sellingPointsRaw as DemoSellingPointRecord[];
const schedules = schedulesRaw as DemoScheduleRecord[];
const consents = consentsRaw as DemoConsentRecord[];

export function getDemoContext(): DemoContext {
  return context;
}

export function getPublicDemoVendors(options?: {
  nowIso?: string;
  dataMode?: DataMode;
}): PublicVendorSummary[] {
  const nowIso = options?.nowIso ?? context.now;
  const dataMode = options?.dataMode ?? context.data_mode;
  const origin = context.landmarks[0];

  const projections: PublicVendorSummary[] = [];

  for (const vendor of vendors) {
    const consent = consents.find((c) => c.vendor_id === vendor.id);
    const point = sellingPoints.find((p) => p.vendor_id === vendor.id);

    if (!isVendorPubliclyEligible(vendor, consent, point, nowIso, dataMode)) {
      continue;
    }

    if (!point || !consent) continue;

    const vendorMenu: PublicMenuProjection[] = menuItems
      .filter((item) => item.vendor_id === vendor.id && item.available)
      .sort((a, b) => a.price_vnd - b.price_vnd || a.id.localeCompare(b.id))
      .map((item) => ({
        id: item.id,
        name: item.name,
        priceVnd: item.price_vnd,
        category: item.category,
        tasteTags: item.taste_tags,
        vegetarian: item.vegetarian,
        ingredients: item.ingredients,
        ingredientsComplete: item.ingredients_complete,
        crossContactKnown: item.cross_contact_known,
        crossContactIngredients: item.cross_contact_ingredients,
      }));

    if (vendorMenu.length === 0) continue;

    const pointSchedules = schedules.filter((s) => s.point_id === point.id && s.active);
    const isScheduledOpenNow = pointSchedules.some((s) => isScheduleOpenAt(s, nowIso));
    const sampleSchedule = pointSchedules[0];
    const scheduleSummary = sampleSchedule
      ? `${sampleSchedule.start_local}–${sampleSchedule.end_local} (Thứ 2–CN)`
      : 'Chưa có lịch dự kiến';

    const distanceMeters = Math.round(haversineDistanceMeters(origin, point));
    const estimatedMinutes = estimateTotalMinutes(distanceMeters, vendor.service_minutes);
    const prices = vendorMenu.map((m) => m.priceVnd);

    projections.push({
      id: vendor.id,
      slug: vendor.slug,
      name: vendor.name,
      vendorType: vendor.vendor_type,
      description: vendor.description,
      approvedStory:
        vendor.story_approved && consent.scope.story && vendor.story ? vendor.story : null,
      photoUrl:
        consent.scope.photos && vendor.approved_photo_keys.length > 0
          ? vendor.approved_photo_keys[0]
          : '/images/demo/v01.svg',
      isDemo: vendor.is_demo,
      verifiedAt: vendor.verified_at,
      expiresAt: vendor.expires_at,
      serviceMinutes: vendor.service_minutes,
      takeaway: vendor.takeaway,
      dineIn: vendor.dine_in,
      pointLabel: point.label,
      pointCoords: { lat: point.lat, lng: point.lng },
      distanceMeters,
      estimatedMinutes,
      scheduleSummary,
      isScheduledOpenNow,
      featuredItem: vendorMenu[0],
      menuItems: vendorMenu,
      minPriceVnd: Math.min(...prices),
      maxPriceVnd: Math.max(...prices),
      sourceLabel: 'Dữ liệu mô phỏng (không phải khảo sát thực tế)',
    });
  }

  return projections;
}

export function getPublicDemoVendorBySlug(
  slug: string,
  options?: { nowIso?: string; dataMode?: DataMode }
): PublicVendorSummary | null {
  const eligible = getPublicDemoVendors(options);
  return eligible.find((v) => v.slug === slug) ?? null;
}

export function getDemoFixtureCounts(): {
  totalFixtures: number;
  eligiblePublicCount: number;
  excludedCount: number;
} {
  const eligible = getPublicDemoVendors();
  return {
    totalFixtures: vendors.length,
    eligiblePublicCount: eligible.length,
    excludedCount: vendors.length - eligible.length,
  };
}
