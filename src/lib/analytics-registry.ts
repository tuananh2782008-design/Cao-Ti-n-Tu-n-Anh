/**
 * GÓC ĂN NGON — Phase 6A Canonical Analytics Event Registry & Privacy Contract
 *
 * Single source of truth shared between Frontend instrumentation and Backend SQLite persistence.
 * Enforces:
 * - Versioned event schema (`ANALYTICS_SCHEMA_VERSION = '6.0.0'`)
 * - Strict 2-dimensional segmentation: Catalog Mode x Event Origin
 * - Explicit allowlisted metadata keys (zero uncontrolled JSON dumps)
 * - Hard rejection of secrets, tokens, raw GPS coordinates, PII, and consent docs
 * - Clear separation of Fair Discovery Exposure events vs Product Analytics events
 */

export const ANALYTICS_SCHEMA_VERSION = '6.0.0' as const;

export type AnalyticsCatalogMode = 'public_demo' | 'internal_preview' | 'real_pilot';

export type AnalyticsEventOrigin =
  | 'automated_test'
  | 'synthetic_simulation'
  | 'staff_test'
  | 'human_demo_test'
  | 'human_usage'
  | 'unknown';

export type AnalyticsDiscoveryMethod =
  | 'food_session'
  | 'surprise_me'
  | 'explore_map'
  | 'direct'
  | 'operations';

export type AnalyticsEnvironment = 'development' | 'demo_local' | 'staging' | 'test';

export const VALID_CATALOG_MODES: readonly AnalyticsCatalogMode[] = [
  'public_demo',
  'internal_preview',
  'real_pilot',
] as const;

export const VALID_EVENT_ORIGINS: readonly AnalyticsEventOrigin[] = [
  'automated_test',
  'synthetic_simulation',
  'staff_test',
  'human_demo_test',
  'human_usage',
  'unknown',
] as const;

/** Default Human view strictly excludes automated_test, synthetic_simulation, staff_test, unknown */
export const HUMAN_VALID_ORIGINS: readonly AnalyticsEventOrigin[] = [
  'human_demo_test',
  'human_usage',
] as const;

export const EXCLUDED_NON_HUMAN_ORIGINS: readonly AnalyticsEventOrigin[] = [
  'automated_test',
  'synthetic_simulation',
  'staff_test',
  'unknown',
] as const;

export type AnalyticsEventType =
  // A. Entry & Journey Events
  | 'landing_view'
  | 'food_session_entered'
  | 'surprise_entered'
  | 'explore_entered'
  | 'search_started'
  // B. Food Session Events
  | 'food_session_submitted'
  | 'eligibility_calculated'
  | 'recommendation_generated'
  | 'results_presented'
  | 'recommendation_impression'
  | 'food_session_empty'
  | 'food_session_failed'
  | 'food_session_restarted'
  // C. Surprise Me Events
  | 'surprise_started'
  | 'surprise_revealed'
  | 'surprise_impression'
  | 'surprise_rerolled'
  | 'surprise_exhausted'
  | 'surprise_limit_reached'
  // D. Explore Map Events
  | 'map_opened'
  | 'map_ready'
  | 'map_filter_applied'
  | 'map_search_submitted'
  | 'map_search_empty'
  | 'map_marker_selected'
  | 'map_landmark_selected'
  | 'map_list_selected'
  | 'map_quick_preview_opened'
  | 'map_search_this_area'
  | 'map_fallback_used'
  // E. Vendor Engagement Events
  | 'vendor_profile_opened'
  | 'external_map_search_clicked'
  | 'directions_clicked'
  | 'feedback_submitted'
  | 'visit_self_reported'
  | 'purchase_self_reported'
  // F. Operational Events (never counted as regular user behavior)
  | 'report_submitted'
  | 'report_triaged'
  | 'report_resolved'
  | 'listing_suppressed'
  | 'location_corrected'
  | 'system_error';

export type EventGroup =
  | 'entry_journey'
  | 'food_session'
  | 'surprise_me'
  | 'explore_map'
  | 'vendor_engagement'
  | 'operational';

export interface EventRegistrySpec {
  eventType: AnalyticsEventType;
  group: EventGroup;
  vietnameseMeaning: string;
  affectsFairDiscovery: boolean;
  reusesLegacyExposureType:
    | 'eligible_opportunity'
    | 'selected'
    | 'presented'
    | 'impression'
    | 'profile_view'
    | 'direction_click'
    | null;
  requiresSession: boolean;
  requiresVendorIdentity: boolean;
  dedupScope: 'session_vendor' | 'session_once' | 'session_step' | 'idempotency_key';
  allowedMetadataKeys: readonly string[];
}

export const ANALYTICS_EVENT_REGISTRY: Record<AnalyticsEventType, EventRegistrySpec> = {
  // A. Entry & Journey
  landing_view: {
    eventType: 'landing_view',
    group: 'entry_journey',
    vietnameseMeaning: 'Trang chủ thực sự được tải',
    affectsFairDiscovery: false,
    reusesLegacyExposureType: null,
    requiresSession: false,
    requiresVendorIdentity: false,
    dedupScope: 'idempotency_key',
    allowedMetadataKeys: ['viewport_bucket', 'entry_source', 'route_path'],
  },
  food_session_entered: {
    eventType: 'food_session_entered',
    group: 'entry_journey',
    vietnameseMeaning: 'Người dùng mở trang Food Session',
    affectsFairDiscovery: false,
    reusesLegacyExposureType: null,
    requiresSession: false,
    requiresVendorIdentity: false,
    dedupScope: 'idempotency_key',
    allowedMetadataKeys: ['viewport_bucket', 'entry_source', 'route_path'],
  },
  surprise_entered: {
    eventType: 'surprise_entered',
    group: 'entry_journey',
    vietnameseMeaning: 'Người dùng mở trang Surprise Me',
    affectsFairDiscovery: false,
    reusesLegacyExposureType: null,
    requiresSession: false,
    requiresVendorIdentity: false,
    dedupScope: 'idempotency_key',
    allowedMetadataKeys: ['viewport_bucket', 'entry_source', 'route_path'],
  },
  explore_entered: {
    eventType: 'explore_entered',
    group: 'entry_journey',
    vietnameseMeaning: 'Người dùng mở Explore Map',
    affectsFairDiscovery: false,
    reusesLegacyExposureType: null,
    requiresSession: false,
    requiresVendorIdentity: false,
    dedupScope: 'idempotency_key',
    allowedMetadataKeys: ['viewport_bucket', 'entry_source', 'route_path'],
  },
  search_started: {
    eventType: 'search_started',
    group: 'entry_journey',
    vietnameseMeaning: 'Bắt đầu một tác vụ tìm kiếm được định nghĩa rõ',
    affectsFairDiscovery: false,
    reusesLegacyExposureType: null,
    requiresSession: false,
    requiresVendorIdentity: false,
    dedupScope: 'idempotency_key',
    allowedMetadataKeys: ['surface', 'category_id', 'zone_code'],
  },

  // B. Food Session
  food_session_submitted: {
    eventType: 'food_session_submitted',
    group: 'food_session',
    vietnameseMeaning: 'Người dùng xác nhận bộ tiêu chí Food Session',
    affectsFairDiscovery: false,
    reusesLegacyExposureType: null,
    requiresSession: true,
    requiresVendorIdentity: false,
    dedupScope: 'session_once',
    allowedMetadataKeys: [
      'category_id',
      'zone_code',
      'max_price_vnd',
      'taste',
      'vegetarian_only',
      'wide_parking_only',
      'filter_count',
      'eligible_count',
      'generated_count',
      'result_count',
      'viewport_bucket',
      'processing_ms',
      'search_to_result_ms',
      'research_cohort',
    ],
  },
  eligibility_calculated: {
    eventType: 'eligibility_calculated',
    group: 'food_session',
    vietnameseMeaning: 'Hệ thống xác định quán vượt qua toàn bộ Hard Constraints (tính N)',
    affectsFairDiscovery: true,
    reusesLegacyExposureType: 'eligible_opportunity',
    requiresSession: true,
    requiresVendorIdentity: true,
    dedupScope: 'session_vendor',
    allowedMetadataKeys: ['category_id', 'zone_code', 'relevance_score', 'relevance_band_index'],
  },
  recommendation_generated: {
    eventType: 'recommendation_generated',
    group: 'food_session',
    vietnameseMeaning: 'Thuật toán lựa chọn quán trả về trong kết quả (tối đa 5 quán)',
    affectsFairDiscovery: true,
    reusesLegacyExposureType: 'selected',
    requiresSession: true,
    requiresVendorIdentity: true,
    dedupScope: 'session_vendor',
    allowedMetadataKeys: ['rank', 'relevance_score', 'relevance_band_index', 'category_id', 'zone_code'],
  },
  results_presented: {
    eventType: 'results_presented',
    group: 'food_session',
    vietnameseMeaning: 'Giao diện danh sách kết quả Food Session được hiển thị',
    affectsFairDiscovery: false,
    reusesLegacyExposureType: 'presented',
    requiresSession: true,
    requiresVendorIdentity: false,
    dedupScope: 'session_once',
    allowedMetadataKeys: ['returned_count', 'result_count', 'eligible_count', 'search_to_result_ms', 'category_id', 'zone_code'],
  },
  recommendation_impression: {
    eventType: 'recommendation_impression',
    group: 'food_session',
    vietnameseMeaning: 'Thẻ đề xuất đạt ngưỡng D11 (>=50% diện tích, >=1s liên tục, tab visible)',
    affectsFairDiscovery: true,
    reusesLegacyExposureType: 'impression',
    requiresSession: true,
    requiresVendorIdentity: true,
    dedupScope: 'session_vendor',
    allowedMetadataKeys: [
      'visibility_ratio',
      'dwell_ms',
      'tab_active',
      'rank',
      'relevance_score',
      'category_id',
      'zone_code',
    ],
  },
  food_session_empty: {
    eventType: 'food_session_empty',
    group: 'food_session',
    vietnameseMeaning: 'Không có quán phù hợp bộ lọc (empty result hợp lệ, không phải lỗi hệ thống)',
    affectsFairDiscovery: false,
    reusesLegacyExposureType: null,
    requiresSession: true,
    requiresVendorIdentity: false,
    dedupScope: 'session_once',
    allowedMetadataKeys: ['category_id', 'zone_code', 'max_price_vnd', 'empty_reason', 'eligible_count', 'result_count'],
  },
  food_session_failed: {
    eventType: 'food_session_failed',
    group: 'food_session',
    vietnameseMeaning: 'Lỗi kỹ thuật khiến phiên Food Session không hoàn thành',
    affectsFairDiscovery: false,
    reusesLegacyExposureType: null,
    requiresSession: false,
    requiresVendorIdentity: false,
    dedupScope: 'idempotency_key',
    allowedMetadataKeys: ['error_code'],
  },
  food_session_restarted: {
    eventType: 'food_session_restarted',
    group: 'food_session',
    vietnameseMeaning: 'Người dùng chủ động bắt đầu phiên Food Session mới',
    affectsFairDiscovery: false,
    reusesLegacyExposureType: null,
    requiresSession: false,
    requiresVendorIdentity: false,
    dedupScope: 'idempotency_key',
    allowedMetadataKeys: ['previous_session_status'],
  },

  // C. Surprise Me
  surprise_started: {
    eventType: 'surprise_started',
    group: 'surprise_me',
    vietnameseMeaning: 'Bắt đầu phiên Surprise Me hợp lệ',
    affectsFairDiscovery: false,
    reusesLegacyExposureType: null,
    requiresSession: true,
    requiresVendorIdentity: false,
    dedupScope: 'session_once',
    allowedMetadataKeys: ['category_id', 'zone_code', 'max_price_vnd', 'eligible_count', 'reveal_number', 'research_cohort'],
  },
  surprise_revealed: {
    eventType: 'surprise_revealed',
    group: 'surprise_me',
    vietnameseMeaning: 'Tạo kết quả cho lượt reveal hợp lệ (reveal 1..3)',
    affectsFairDiscovery: true,
    reusesLegacyExposureType: 'selected',
    requiresSession: true,
    requiresVendorIdentity: true,
    dedupScope: 'session_vendor',
    allowedMetadataKeys: ['reveal_number', 'relevance_score', 'category_id', 'zone_code'],
  },
  surprise_impression: {
    eventType: 'surprise_impression',
    group: 'surprise_me',
    vietnameseMeaning: 'Thẻ Surprise Me đạt ngưỡng hiển thị D11 (>=50%, >=1s, tab visible)',
    affectsFairDiscovery: true,
    reusesLegacyExposureType: 'impression',
    requiresSession: true,
    requiresVendorIdentity: true,
    dedupScope: 'session_vendor',
    allowedMetadataKeys: ['visibility_ratio', 'dwell_ms', 'tab_active', 'reveal_number', 'category_id', 'zone_code'],
  },
  surprise_rerolled: {
    eventType: 'surprise_rerolled',
    group: 'surprise_me',
    vietnameseMeaning: 'Lượt reroll hợp lệ mới được chấp nhận (tối đa 2 lần, idempotent)',
    affectsFairDiscovery: false,
    reusesLegacyExposureType: null,
    requiresSession: true,
    requiresVendorIdentity: false,
    dedupScope: 'session_step',
    allowedMetadataKeys: ['reroll_number', 'reveal_number', 'eligible_count'],
  },
  surprise_exhausted: {
    eventType: 'surprise_exhausted',
    group: 'surprise_me',
    vietnameseMeaning: 'Hết ứng viên phù hợp chưa xem trong phiên Surprise Me',
    affectsFairDiscovery: false,
    reusesLegacyExposureType: null,
    requiresSession: true,
    requiresVendorIdentity: false,
    dedupScope: 'session_once',
    allowedMetadataKeys: ['total_reveals', 'reveal_count', 'eligible_count'],
  },
  surprise_limit_reached: {
    eventType: 'surprise_limit_reached',
    group: 'surprise_me',
    vietnameseMeaning: 'Đạt giới hạn tối đa 3 lượt reveal (1 ban đầu + 2 reroll)',
    affectsFairDiscovery: false,
    reusesLegacyExposureType: null,
    requiresSession: true,
    requiresVendorIdentity: false,
    dedupScope: 'session_once',
    allowedMetadataKeys: ['total_reveals', 'reveal_count'],
  },

  // D. Explore Map (NEVER increments Fair Discovery Impression!)
  map_opened: {
    eventType: 'map_opened',
    group: 'explore_map',
    vietnameseMeaning: 'Trang bản đồ Explore Map được mở',
    affectsFairDiscovery: false,
    reusesLegacyExposureType: null,
    requiresSession: false,
    requiresVendorIdentity: false,
    dedupScope: 'idempotency_key',
    allowedMetadataKeys: ['viewport_bucket', 'catalog_count', 'lens'],
  },
  map_ready: {
    eventType: 'map_ready',
    group: 'explore_map',
    vietnameseMeaning: 'Map Engine (MapLibre GL JS) tải xong và sẵn sàng tương tác',
    affectsFairDiscovery: false,
    reusesLegacyExposureType: null,
    requiresSession: false,
    requiresVendorIdentity: false,
    dedupScope: 'idempotency_key',
    allowedMetadataKeys: ['map_engine', 'load_ms', 'mappable_count'],
  },
  map_filter_applied: {
    eventType: 'map_filter_applied',
    group: 'explore_map',
    vietnameseMeaning: 'Bộ lọc thông minh trên Explore Map được xác nhận',
    affectsFairDiscovery: false,
    reusesLegacyExposureType: null,
    requiresSession: false,
    requiresVendorIdentity: false,
    dedupScope: 'idempotency_key',
    allowedMetadataKeys: ['category_id', 'zone_code', 'max_price_vnd', 'price_segment', 'result_count'],
  },
  map_search_submitted: {
    eventType: 'map_search_submitted',
    group: 'explore_map',
    vietnameseMeaning: 'Tìm kiếm địa điểm/món ăn cục bộ trên Explore Map',
    affectsFairDiscovery: false,
    reusesLegacyExposureType: null,
    requiresSession: false,
    requiresVendorIdentity: false,
    dedupScope: 'idempotency_key',
    allowedMetadataKeys: ['query_length_bucket', 'query_length', 'result_count', 'has_results', 'category_id', 'zone_code'],
  },
  map_search_empty: {
    eventType: 'map_search_empty',
    group: 'explore_map',
    vietnameseMeaning: 'Tìm kiếm nội bộ trên Explore Map không trả về kết quả',
    affectsFairDiscovery: false,
    reusesLegacyExposureType: null,
    requiresSession: false,
    requiresVendorIdentity: false,
    dedupScope: 'idempotency_key',
    allowedMetadataKeys: ['query_length_bucket', 'query_length', 'result_count', 'category_id', 'zone_code'],
  },
  map_marker_selected: {
    eventType: 'map_marker_selected',
    group: 'explore_map',
    vietnameseMeaning: 'Người dùng chọn marker quán trên bản đồ (không phải Fair Discovery impression)',
    affectsFairDiscovery: false,
    reusesLegacyExposureType: null,
    requiresSession: false,
    requiresVendorIdentity: true,
    dedupScope: 'idempotency_key',
    allowedMetadataKeys: ['location_match_level', 'category_id', 'zone_code'],
  },
  map_landmark_selected: {
    eventType: 'map_landmark_selected',
    group: 'explore_map',
    vietnameseMeaning: 'Người dùng chọn mốc nhận diện dùng chung (shared landmark)',
    affectsFairDiscovery: false,
    reusesLegacyExposureType: null,
    requiresSession: false,
    requiresVendorIdentity: false,
    dedupScope: 'idempotency_key',
    allowedMetadataKeys: ['landmark_group_size', 'zone_code'],
  },
  map_list_selected: {
    eventType: 'map_list_selected',
    group: 'explore_map',
    vietnameseMeaning: 'Người dùng chọn hồ sơ quán từ danh sách song song bản đồ',
    affectsFairDiscovery: false,
    reusesLegacyExposureType: null,
    requiresSession: false,
    requiresVendorIdentity: true,
    dedupScope: 'idempotency_key',
    allowedMetadataKeys: ['has_map_pin', 'location_match_level', 'category_id', 'zone_code'],
  },
  map_quick_preview_opened: {
    eventType: 'map_quick_preview_opened',
    group: 'explore_map',
    vietnameseMeaning: 'Mở thẻ xem nhanh Quick Preview trên bản đồ',
    affectsFairDiscovery: false,
    reusesLegacyExposureType: null,
    requiresSession: false,
    requiresVendorIdentity: true,
    dedupScope: 'idempotency_key',
    allowedMetadataKeys: ['source_trigger', 'location_match_level'],
  },
  map_search_this_area: {
    eventType: 'map_search_this_area',
    group: 'explore_map',
    vietnameseMeaning: 'Người dùng bấm Tìm trong khu vực bản đồ hiện tại',
    affectsFairDiscovery: false,
    reusesLegacyExposureType: null,
    requiresSession: false,
    requiresVendorIdentity: false,
    dedupScope: 'idempotency_key',
    allowedMetadataKeys: ['result_count'],
  },
  map_fallback_used: {
    eventType: 'map_fallback_used',
    group: 'explore_map',
    vietnameseMeaning: 'Hệ thống chuyển sang chế độ danh sách/bản đồ dự phòng',
    affectsFairDiscovery: false,
    reusesLegacyExposureType: null,
    requiresSession: false,
    requiresVendorIdentity: false,
    dedupScope: 'idempotency_key',
    allowedMetadataKeys: ['fallback_reason'],
  },

  // E. Vendor Engagement
  vendor_profile_opened: {
    eventType: 'vendor_profile_opened',
    group: 'vendor_engagement',
    vietnameseMeaning: 'Người dùng mở trang chi tiết hồ sơ quán',
    affectsFairDiscovery: false,
    reusesLegacyExposureType: 'profile_view',
    requiresSession: false,
    requiresVendorIdentity: true,
    dedupScope: 'idempotency_key',
    allowedMetadataKeys: ['source_surface', 'category_id', 'zone_code', 'location_match_level', 'rank', 'reveal_number'],
  },
  external_map_search_clicked: {
    eventType: 'external_map_search_clicked',
    group: 'vendor_engagement',
    vietnameseMeaning: 'Người dùng mở tìm kiếm Google Maps (tách riêng khỏi chỉ đường)',
    affectsFairDiscovery: false,
    reusesLegacyExposureType: null,
    requiresSession: false,
    requiresVendorIdentity: true,
    dedupScope: 'idempotency_key',
    allowedMetadataKeys: [
      'navigation_target_type',
      'location_match_level',
      'source_surface',
      'category_id',
      'zone_code',
    ],
  },
  directions_clicked: {
    eventType: 'directions_clicked',
    group: 'vendor_engagement',
    vietnameseMeaning: 'Người dùng yêu cầu mở chỉ đường Google Maps (tách coordinate/address/landmark)',
    affectsFairDiscovery: false,
    reusesLegacyExposureType: 'direction_click',
    requiresSession: false,
    requiresVendorIdentity: true,
    dedupScope: 'idempotency_key',
    allowedMetadataKeys: [
      'navigation_target_type',
      'location_match_level',
      'source_surface',
      'category_id',
      'zone_code',
    ],
  },
  feedback_submitted: {
    eventType: 'feedback_submitted',
    group: 'vendor_engagement',
    vietnameseMeaning: 'Người dùng gửi phản hồi tự nguyện riêng tư (D18)',
    affectsFairDiscovery: false,
    reusesLegacyExposureType: null,
    requiresSession: false,
    requiresVendorIdentity: true,
    dedupScope: 'idempotency_key',
    allowedMetadataKeys: ['info_accuracy', 'first_discovery', 'has_satisfaction_score'],
  },
  visit_self_reported: {
    eventType: 'visit_self_reported',
    group: 'vendor_engagement',
    vietnameseMeaning: 'Người dùng tự nguyện xác nhận đã ghé quán (bằng chứng mức E3)',
    affectsFairDiscovery: false,
    reusesLegacyExposureType: null,
    requiresSession: false,
    requiresVendorIdentity: true,
    dedupScope: 'idempotency_key',
    allowedMetadataKeys: ['evidence_level'],
  },
  purchase_self_reported: {
    eventType: 'purchase_self_reported',
    group: 'vendor_engagement',
    vietnameseMeaning: 'Người dùng tự nguyện xác nhận đã mua món (bằng chứng mức E3)',
    affectsFairDiscovery: false,
    reusesLegacyExposureType: null,
    requiresSession: false,
    requiresVendorIdentity: true,
    dedupScope: 'idempotency_key',
    allowedMetadataKeys: ['evidence_level'],
  },

  // F. Operational Events (Excluded from regular user behavior)
  report_submitted: {
    eventType: 'report_submitted',
    group: 'operational',
    vietnameseMeaning: 'Gửi phản ánh cộng đồng về thông tin quán',
    affectsFairDiscovery: false,
    reusesLegacyExposureType: null,
    requiresSession: false,
    requiresVendorIdentity: false,
    dedupScope: 'idempotency_key',
    allowedMetadataKeys: ['report_category', 'severity'],
  },
  report_triaged: {
    eventType: 'report_triaged',
    group: 'operational',
    vietnameseMeaning: 'Kiểm duyệt viên tiếp nhận phân loại phản ánh',
    affectsFairDiscovery: false,
    reusesLegacyExposureType: null,
    requiresSession: false,
    requiresVendorIdentity: false,
    dedupScope: 'idempotency_key',
    allowedMetadataKeys: ['report_status'],
  },
  report_resolved: {
    eventType: 'report_resolved',
    group: 'operational',
    vietnameseMeaning: 'Phản ánh cộng đồng được xử lý hoàn tất',
    affectsFairDiscovery: false,
    reusesLegacyExposureType: null,
    requiresSession: false,
    requiresVendorIdentity: false,
    dedupScope: 'idempotency_key',
    allowedMetadataKeys: ['report_status'],
  },
  listing_suppressed: {
    eventType: 'listing_suppressed',
    group: 'operational',
    vietnameseMeaning: 'Tạm ẩn phòng ngừa hồ sơ quán theo quy trình an toàn',
    affectsFairDiscovery: false,
    reusesLegacyExposureType: null,
    requiresSession: false,
    requiresVendorIdentity: false,
    dedupScope: 'idempotency_key',
    allowedMetadataKeys: ['trigger_category'],
  },
  location_corrected: {
    eventType: 'location_corrected',
    group: 'operational',
    vietnameseMeaning: 'Cập nhật hoặc hiệu chỉnh vị trí tham khảo trong Location Workspace',
    affectsFairDiscovery: false,
    reusesLegacyExposureType: null,
    requiresSession: false,
    requiresVendorIdentity: false,
    dedupScope: 'idempotency_key',
    allowedMetadataKeys: ['location_match_level', 'review_status'],
  },
  system_error: {
    eventType: 'system_error',
    group: 'operational',
    vietnameseMeaning: 'Lỗi kỹ thuật được ghi nhận có kiểm soát (không chứa stack trace/secret)',
    affectsFairDiscovery: false,
    reusesLegacyExposureType: null,
    requiresSession: false,
    requiresVendorIdentity: false,
    dedupScope: 'idempotency_key',
    allowedMetadataKeys: ['error_code', 'surface'],
  },
};

export const VALID_ANALYTICS_EVENT_TYPES = new Set<AnalyticsEventType>(
  Object.keys(ANALYTICS_EVENT_REGISTRY) as AnalyticsEventType[]
);

const FORBIDDEN_METADATA_KEY_PATTERN =
  /(password|passwd|secret|token|authorization|cookie|jwt|api_?key|email|phone|sdt|address|gps|lat|lng|latitude|longitude|coords|ip_?addr|user_?agent|consent|raw_?query|student_?id|mssv)/i;

const FORBIDDEN_METADATA_VALUE_PATTERN =
  /(Bearer\s+[A-Za-z0-9._-]+|scrypt\$|[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}|\b0\d{9,10}\b)/i;

export interface SanitizedMetadataResult {
  ok: boolean;
  sanitized: Record<string, string | number | boolean | null>;
  rejectedKeys: string[];
}

/**
 * Strictly allowlists metadata keys per EventRegistrySpec and blocks secrets/PII/GPS.
 */
export function sanitizeEventMetadata(
  eventType: AnalyticsEventType,
  rawMetadata: unknown
): SanitizedMetadataResult {
  const spec = ANALYTICS_EVENT_REGISTRY[eventType];
  if (!spec) {
    return { ok: false, sanitized: {}, rejectedKeys: ['__unknown_event_type__'] };
  }
  if (rawMetadata === undefined || rawMetadata === null) {
    return { ok: true, sanitized: {}, rejectedKeys: [] };
  }
  if (typeof rawMetadata !== 'object' || Array.isArray(rawMetadata)) {
    return { ok: false, sanitized: {}, rejectedKeys: ['__non_object_metadata__'] };
  }

  const allowedSet = new Set(spec.allowedMetadataKeys);
  const sanitized: Record<string, string | number | boolean | null> = {};
  const rejectedKeys: string[] = [];

  for (const [key, value] of Object.entries(rawMetadata as Record<string, unknown>)) {
    if (FORBIDDEN_METADATA_KEY_PATTERN.test(key)) {
      rejectedKeys.push(key);
      continue;
    }
    if (!allowedSet.has(key)) {
      rejectedKeys.push(key);
      continue;
    }
    if (value === null || typeof value === 'boolean') {
      sanitized[key] = value;
    } else if (typeof value === 'number' && Number.isFinite(value)) {
      sanitized[key] = Math.round(value * 10000) / 10000;
    } else if (typeof value === 'string') {
      const trimmed = value.trim().slice(0, 120);
      if (FORBIDDEN_METADATA_VALUE_PATTERN.test(trimmed)) {
        rejectedKeys.push(key);
        continue;
      }
      sanitized[key] = trimmed;
    } else {
      rejectedKeys.push(key);
    }
  }

  return { ok: rejectedKeys.length === 0, sanitized, rejectedKeys };
}

export function isOperationalEvent(eventType: AnalyticsEventType): boolean {
  return ANALYTICS_EVENT_REGISTRY[eventType]?.group === 'operational';
}
