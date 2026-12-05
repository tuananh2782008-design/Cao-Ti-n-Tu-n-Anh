import { ExternalLink, Navigation, Search } from 'lucide-react';
import type { BinhThanhPlace } from '../lib/binh-thanh-catalog';
import {
  isSafeGoogleMapsUrl,
  resolveVendorNavigationAction,
  type GoogleMapsTravelMode,
} from '../lib/google-maps-url-builder';
import { useInternalPreview } from '../lib/internal-preview-context';
import {
  getLocationMatchLevelMeta,
  type LocationEnrichmentPublicView,
  type LocationMatchLevel,
} from '../lib/location-enrichment-types';
import { trackAnalyticsEvent } from '../lib/analytics-client';
import type { AnalyticsDiscoveryMethod } from '../lib/analytics-registry';

export function LocationConfidenceBadge({
  level,
  compact = false,
  isDuplicateReview = false,
  hasMapPin,
}: {
  level: LocationMatchLevel;
  compact?: boolean;
  isDuplicateReview?: boolean;
  hasMapPin?: boolean;
}) {
  const meta = getLocationMatchLevelMeta(level);
  const styleByCode: Record<'A' | 'B' | 'C' | 'D', string> = {
    A: 'bg-[#173628] border-[#3FA370]/60 text-[#A7F3C8]',
    B: 'bg-[#2B2110] border-[#D89C42]/55 text-[#F6D38E]',
    C: 'bg-[#2D1A12] border-[#C8663E]/60 text-[#F7B99D]',
    D: 'bg-[#2A1717] border-[#E06B6B]/55 text-[#FFB4B4]',
  };

  const isLevelB = level === 'level_b_address_matched';
  const isLevelBWithPin = isLevelB && hasMapPin === true;
  const isLevelBAddressOnly = isLevelB && hasMapPin === false;

  const badgeCode = isLevelBWithPin
    ? 'B·OSM'
    : isLevelBAddressOnly
    ? 'B·ĐC'
    : meta.pinBadge;

  const badgeText = isLevelBWithPin
    ? compact
      ? 'Địa chỉ khớp OSM'
      : 'Địa chỉ khớp OSM (tham khảo)'
    : isLevelBAddressOnly
    ? compact
      ? 'Địa chỉ chuẩn hóa (chưa có pin OSM)'
      : 'Địa chỉ chuẩn hóa (chưa có tọa độ OSM)'
    : meta.badgeLabel;

  const badgeTitle = isLevelBWithPin
    ? 'Số nhà/lô khớp trực tiếp với nút OpenStreetMap (ODbL 1.0). Chưa khảo sát thực địa.'
    : isLevelBAddressOnly
    ? 'Địa chỉ nguồn đã chuẩn hóa rõ ràng cho chỉ đường Google Maps, chưa có tọa độ OSM riêng nên không gắn pin giả trên bản đồ.'
    : meta.description;

  return (
    <span
      data-testid={`location-confidence-badge-${meta.shortCode}`}
      data-level-b-variant={isLevelBWithPin ? 'osm_pin' : isLevelBAddressOnly ? 'address_only' : undefined}
      title={badgeTitle}
      className={`inline-flex items-center gap-1.5 rounded-full border font-semibold leading-none ${
        compact ? 'px-2 py-0.5 text-[10.5px]' : 'px-2.5 py-1 text-[11.5px]'
      } ${styleByCode[meta.shortCode]}`}
    >
      <span className="font-mono font-bold tracking-tight">{badgeCode}</span>
      <span>{badgeText}</span>
      {isDuplicateReview && (
        <span className="text-[10px] uppercase tracking-wider text-[#FFB4B4] font-bold">
          · Trùng lặp
        </span>
      )}
    </span>
  );
}

interface VendorNavigationActionProps {
  place?: BinhThanhPlace | null;
  vendorName?: string;
  rawAddress?: string;
  enrichment?: LocationEnrichmentPublicView | null;
  isSimulatedDemo?: boolean;
  travelMode?: GoogleMapsTravelMode;
  compact?: boolean;
  showSecondarySearch?: boolean;
  showDisclosure?: boolean;
  testIdPrefix?: string;
  className?: string;
  analyticsContext?: {
    discoveryMethod: AnalyticsDiscoveryMethod;
    sessionId?: string | null;
    surface?: string;
  };
}

/**
 * Policy-governed Google Maps CTA used across Explore Map, Quick Preview,
 * Vendor Profile, Food Session Results, Surprise Me, and BinhThanhPlaceDialog.
 *
 * Hard invariants:
 * - Never writes to Fair Discovery Exposure / Impressions on click.
 * - Never leaks user GPS coordinates into Google Maps URLs.
 * - Strictly enforces `isSafeGoogleMapsUrl` before rendering any external anchor.
 * - Never renders internal rule codes like "Tắt theo D14" as primary user-facing copy.
 */
export function VendorNavigationAction({
  place,
  vendorName,
  rawAddress,
  enrichment,
  isSimulatedDemo,
  travelMode,
  compact = false,
  showSecondarySearch = false,
  showDisclosure = false,
  testIdPrefix = 'vendor-gmaps',
  className = '',
  analyticsContext,
}: VendorNavigationActionProps) {
  const { isInternalPreview, adminToken } = useInternalPreview();

  const resolvedName = vendorName ?? place?.name ?? '';
  const resolvedAddress = rawAddress ?? place?.address ?? '';
  const resolvedEnrichment = enrichment !== undefined ? enrichment : place?.locationEnrichment ?? null;
  // In Public Demo Mode, catalog entries are synthetic demo places (`demo-bt-*` / `sim-*`)
  const resolvedSimulated =
    isSimulatedDemo !== undefined
      ? isSimulatedDemo
      : !isInternalPreview || Boolean(place?.id.startsWith('demo-'));

  const resolution = resolveVendorNavigationAction({
    isInternalPreviewActive: isInternalPreview,
    isSimulatedDemo: resolvedSimulated,
    vendorName: resolvedName,
    rawAddress: resolvedAddress,
    enrichment: resolvedEnrichment,
    travelMode,
  });

  const safePrimaryUrl =
    resolution.allowed && isSafeGoogleMapsUrl(resolution.url) ? resolution.url : null;
  const safeSecondaryUrl =
    showSecondarySearch && isSafeGoogleMapsUrl(resolution.secondarySearchUrl)
      ? resolution.secondarySearchUrl
      : null;

  const trackNavClick = (kind: 'directions' | 'search', targetType: string) => {
    const vid = place?.id ?? null;
    if (!vid) return;
    const catalogMode = isInternalPreview ? 'internal_preview' : 'public_demo';
    void trackAnalyticsEvent({
      eventType: kind === 'directions' ? 'directions_clicked' : 'external_map_search_clicked',
      catalogMode,
      discoveryMethod: analyticsContext?.discoveryMethod ?? 'explore_map',
      sessionId: analyticsContext?.sessionId ?? null,
      vendorId: vid,
      metadata: {
        navigation_target_type: targetType,
        location_match_level: resolvedEnrichment?.locationMatchLevel ?? 'unknown',
        source_surface: analyticsContext?.surface ?? testIdPrefix,
        category_id: place?.categories?.[0] ?? 'unknown',
        zone_code: place?.locationType ?? 'unknown',
      },
      adminToken: isInternalPreview ? adminToken : null,
    });
  };

  const sizeClass = compact
    ? 'px-3 py-1.5 min-h-[34px] text-[11.5px]'
    : 'px-4 py-2.5 min-h-[44px] text-[13px]';

  return (
    <div className={`inline-flex flex-col gap-1.5 ${className}`}>
      <div className="flex flex-wrap items-center gap-2">
        {safePrimaryUrl ? (
          <a
            href={safePrimaryUrl}
            target="_blank"
            rel="noopener noreferrer"
            data-testid={`${testIdPrefix}-${resolution.actionKind}`}
            data-nav-target-type={resolution.targetType}
            title={resolution.helperNote}
            onClick={(e) => {
              e.stopPropagation();
              trackNavClick(
                resolution.actionKind === 'directions' ? 'directions' : 'search',
                resolution.targetType
              );
            }}
            className={`inline-flex items-center justify-center gap-1.5 rounded-full font-semibold transition-colors whitespace-nowrap ${sizeClass} ${
              resolution.actionKind === 'directions'
                ? 'bg-[#D89C42] text-[#0D0B09] hover:bg-[#F5ECE0] border border-[#D89C42]'
                : 'bg-[#1D1813] text-[#F5ECE0] border border-[#D89C42]/60 hover:bg-[#D89C42] hover:text-[#0D0B09]'
            }`}
          >
            {resolution.actionKind === 'directions' ? (
              <Navigation className={compact ? 'w-3.5 h-3.5 shrink-0' : 'w-4 h-4 shrink-0'} aria-hidden="true" />
            ) : (
              <Search className={compact ? 'w-3.5 h-3.5 shrink-0' : 'w-4 h-4 shrink-0'} aria-hidden="true" />
            )}
            <span>{resolution.buttonLabel}</span>
            <ExternalLink className={compact ? 'w-3 h-3 shrink-0 opacity-80' : 'w-3.5 h-3.5 shrink-0 opacity-80'} aria-hidden="true" />
          </a>
        ) : (
          <button
            type="button"
            disabled
            data-testid={`${testIdPrefix}-disabled`}
            title={resolution.helperNote}
            className={`inline-flex items-center justify-center gap-1.5 rounded-full border border-[#F5ECE0]/15 bg-[#191511] text-[#8E8272] font-medium cursor-not-allowed whitespace-nowrap ${sizeClass}`}
          >
            <ExternalLink className={compact ? 'w-3.5 h-3.5 shrink-0' : 'w-4 h-4 shrink-0'} aria-hidden="true" />
            <span>{resolution.buttonLabel}</span>
          </button>
        )}

        {safeSecondaryUrl && resolution.secondarySearchLabel && (
          <a
            href={safeSecondaryUrl}
            target="_blank"
            rel="noopener noreferrer"
            data-testid={`${testIdPrefix}-secondary-search`}
            title="Mở tìm kiếm quán trên Google Maps trong tab mới"
            onClick={(e) => {
              e.stopPropagation();
              trackNavClick('search', 'search_only');
            }}
            className={`inline-flex items-center justify-center gap-1.5 rounded-full border border-[#F5ECE0]/22 bg-[#161310] text-[#E6DDD0] font-medium hover:border-[#D89C42] hover:text-[#D89C42] transition-colors whitespace-nowrap ${sizeClass}`}
          >
            <Search className={compact ? 'w-3 h-3 shrink-0' : 'w-3.5 h-3.5 shrink-0'} aria-hidden="true" />
            <span>{resolution.secondarySearchLabel}</span>
          </a>
        )}
      </div>

      {showDisclosure && (
        <p className="text-[11.5px] text-[#9E9180] leading-[1.55]">
          {resolution.disclosureText} {resolution.helperNote}
        </p>
      )}
    </div>
  );
}
