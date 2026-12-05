/**
 * GÓC ĂN NGON — Phase 6 Canonical Metric Dictionary, Math Helpers & Evidence Framework
 *
 * Guarantees a single canonical definition across SQLite Repository, API responses,
 * Dashboard KPI cards/charts, CSV Exports, and Documentation.
 *
 * Hard invariants:
 * - Zero-denominator ALWAYS yields `null` (rendered as "N/A" with explanation), NEVER 0% or 100%.
 * - Exposure integrity `0 <= I <= N` is strictly verified; `I > N` flags `DATA_INTEGRITY_ERROR`
 *   and is NEVER silently clamped.
 * - Fair Discovery formulas remain locked to V3.0 (D05/D07/D11):
 *     E = (I + 2) / (N + 4), F = 1 - E, w = 0.2 + 0.8 * F.
 */

export const METRIC_DICTIONARY_VERSION = '6.0.0' as const;
export const LOW_SAMPLE_WARNING_THRESHOLD = 20;

export interface MetricDefinition {
  id: string;
  vietnameseLabel: string;
  englishTechnicalName: string;
  businessQuestion: string;
  numerator: string;
  denominator: string;
  unit: 'count' | 'percent' | 'ratio' | 'seconds' | 'ms' | 'score_1_5' | 'score_0_100' | 'index_0_1';
  inclusionRules: string;
  exclusionRules: string;
  deduplicationRules: string;
  timeWindow: string;
  dataSource: string;
  knownLimitation: string;
}

export const METRIC_DICTIONARY: Record<string, MetricDefinition> = {
  M01_LANDING_VIEWS: {
    id: 'M01',
    vietnameseLabel: 'Lượt mở trang chủ',
    englishTechnicalName: 'Recorded Landing Views',
    businessQuestion: 'Có bao nhiêu lượt truy cập bắt đầu từ trang chủ trong kỳ phân tích?',
    numerator: 'Số sự kiện landing_view hợp lệ',
    denominator: 'Không áp dụng (chỉ số đếm tuyệt đối)',
    unit: 'count',
    inclusionRules: 'Sự kiện landing_view khớp Catalog Mode và Event Origin đang chọn',
    exclusionRules: 'Mặc định loại automated_test, synthetic_simulation, staff_test, unknown',
    deduplicationRules: 'Unique theo idempotency_key mỗi lần tải trang thực sự',
    timeWindow: 'Theo bộ lọc Date Range (mặc định 28 ngày gần nhất)',
    dataSource: 'SQLite analytics_events',
    knownLimitation: 'Không đồng nhất lượt mở trang với số người dùng duy nhất do không theo dõi tài khoản/fingerprint.',
  },
  M02_ANONYMOUS_JOURNEYS: {
    id: 'M02',
    vietnameseLabel: 'Hành trình ẩn danh (Journey)',
    englishTechnicalName: 'Anonymous Journeys',
    businessQuestion: 'Có bao nhiêu hành trình khám phá rời rạc được ghi nhận?',
    numerator: 'Số journey_id duy nhất có ít nhất 1 sự kiện hợp lệ',
    denominator: 'Không áp dụng (chỉ số đếm)',
    unit: 'count',
    inclusionRules: 'Sự kiện không thuộc nhóm operational có journey_id hợp lệ',
    exclusionRules: 'Loại operational events và origins bị loại trừ',
    deduplicationRules: 'COUNT(DISTINCT journey_id)',
    timeWindow: 'Theo Date Range',
    dataSource: 'SQLite analytics_events',
    knownLimitation: 'Một người dùng mở tab mới hoặc thiết bị mới sẽ tạo journey_id mới; không suy ra Unique Users.',
  },
  M03_DISCOVERY_SESSIONS: {
    id: 'M03',
    vietnameseLabel: 'Phiên tìm món (Discovery Sessions)',
    englishTechnicalName: 'Discovery Sessions',
    businessQuestion: 'Có bao nhiêu ý định tìm món (Food Session + Surprise Me) được khởi tạo hợp lệ?',
    numerator: 'Số phiên hợp lệ trong analytics_sessions',
    denominator: 'Không áp dụng',
    unit: 'count',
    inclusionRules: 'Phiên food_session và surprise_me khớp bộ lọc Catalog Mode & Event Origin',
    exclusionRules: 'Loại phiên bị hủy do validation error trước khi tạo session hợp lệ',
    deduplicationRules: 'Unique theo session_id cấp bởi server',
    timeWindow: 'Theo Date Range',
    dataSource: 'SQLite analytics_sessions',
    knownLimitation: 'Một người dùng có thể thực hiện nhiều phiên tìm món trong cùng một buổi.',
  },
  M04_FOOD_SESSION_SUCCESS_RATE: {
    id: 'M04',
    vietnameseLabel: 'Tỷ lệ Food Session có kết quả',
    englishTechnicalName: 'Food Session Result Success Rate',
    businessQuestion: 'Tỷ lệ phiên Food Session trả về ít nhất 1 quán đáp ứng đủ Hard Constraints là bao nhiêu?',
    numerator: 'Số phiên Food Session hợp lệ có generated_count >= 1',
    denominator: 'Tổng số phiên Food Session được submit hợp lệ (status ok + empty)',
    unit: 'percent',
    inclusionRules: 'Phiên food_session có status ∈ {ok, empty}',
    exclusionRules: 'Không tính system failure (status=failed) vào empty result; loại origins không hợp lệ',
    deduplicationRules: 'Mỗi session_id tính tối đa 1 lần',
    timeWindow: 'Theo Date Range',
    dataSource: 'SQLite analytics_sessions',
    knownLimitation: 'Có kết quả đề xuất không đồng nghĩa người dùng đã chọn quán hoặc hài lòng.',
  },
  M05_FOOD_SESSION_EMPTY_RATE: {
    id: 'M05',
    vietnameseLabel: 'Tỷ lệ không tìm thấy quán (Empty Result Rate)',
    englishTechnicalName: 'Food Session Empty Result Rate',
    businessQuestion: 'Bao nhiêu phần trăm bộ lọc hợp lệ không có quán nào phù hợp trong catalog?',
    numerator: 'Số phiên Food Session có status = empty (0 quán đủ điều kiện)',
    denominator: 'Tổng số phiên Food Session được submit hợp lệ (status ok + empty)',
    unit: 'percent',
    inclusionRules: 'Phiên hợp lệ vượt validation nhưng eligible_count = 0',
    exclusionRules: 'Tách biệt hoàn toàn khỏi system failure (food_session_failed)',
    deduplicationRules: 'Mỗi session_id tính 1 lần',
    timeWindow: 'Theo Date Range',
    dataSource: 'SQLite analytics_sessions',
    knownLimitation: 'Empty result hợp lệ phản ánh khoảng trống dữ liệu hoặc tiêu chí rất hẹp, không tự nới Hard Constraints.',
  },
  M06_SYSTEM_ERROR_RATE: {
    id: 'M06',
    vietnameseLabel: 'Tỷ lệ lỗi kỹ thuật',
    englishTechnicalName: 'System Error Rate',
    businessQuestion: 'Tỷ lệ phiên gặp lỗi kỹ thuật không hoàn thành được tác vụ là bao nhiêu?',
    numerator: 'Số sự kiện food_session_failed + system_error',
    denominator: 'Tổng số phiên Food Session + Surprise Me + số lỗi kỹ thuật',
    unit: 'percent',
    inclusionRules: 'Lỗi kỹ thuật thực sự (API/runtime)',
    exclusionRules: 'Không bao gồm empty result hợp lệ',
    deduplicationRules: 'Unique theo idempotency_key',
    timeWindow: 'Theo Date Range',
    dataSource: 'SQLite analytics_events & analytics_sessions',
    knownLimitation: 'Không phản ánh lỗi mất mạng hoàn toàn phía thiết bị trước khi gửi báo cáo.',
  },
  M07_MEDIAN_SEARCH_TO_RESULT_MS: {
    id: 'M07',
    vietnameseLabel: 'Trung vị thời gian tìm đến kết quả (Hệ thống)',
    englishTechnicalName: 'Median Search-to-Result Duration',
    businessQuestion: 'Hệ thống mất bao lâu (ms) từ lúc xác nhận lọc đến khi hiển thị kết quả?',
    numerator: 'Trung vị giá trị search_to_result_ms trên các phiên hợp lệ',
    denominator: 'Số phiên có đo search_to_result_ms hợp lệ (> 0)',
    unit: 'ms',
    inclusionRules: 'Phiên Food Session hợp lệ có ghi nhận duration kỹ thuật',
    exclusionRules: 'Loại giá trị null hoặc âm',
    deduplicationRules: '1 giá trị / session_id',
    timeWindow: 'Theo Date Range',
    dataSource: 'SQLite analytics_sessions',
    knownLimitation: 'Đây là tốc độ phản hồi kỹ thuật, TUYỆT ĐỐI KHÔNG dùng thay thế thời gian sinh viên ra quyết định (Human Decision Time).',
  },
  M08_SURPRISE_INITIAL_REVEAL_RATE: {
    id: 'M08',
    vietnameseLabel: 'Tỷ lệ tạo Reveal ban đầu (Surprise Me)',
    englishTechnicalName: 'Surprise Initial Reveal Success Rate',
    businessQuestion: 'Tỷ lệ phiên Surprise Me mở ra được ít nhất 1 quán phù hợp là bao nhiêu?',
    numerator: 'Số phiên Surprise Me có >= 1 sự kiện surprise_revealed',
    denominator: 'Tổng số phiên Surprise Me đã khởi tạo (surprise_started)',
    unit: 'percent',
    inclusionRules: 'Phiên discovery_method = surprise_me khớp bộ lọc',
    exclusionRules: 'Loại origins không hợp lệ',
    deduplicationRules: 'Mỗi session_id tính 1 lần',
    timeWindow: 'Theo Date Range',
    dataSource: 'SQLite analytics_sessions & analytics_events',
    knownLimitation: 'Reveal thành công không đồng nghĩa người dùng hài lòng với quán được mở.',
  },
  M09_SURPRISE_REROLL_ADOPTION: {
    id: 'M09',
    vietnameseLabel: 'Tỷ lệ dùng Reroll (Surprise Me)',
    englishTechnicalName: 'Surprise Reroll Adoption Rate',
    businessQuestion: 'Trong các phiên có reveal ban đầu hợp lệ, bao nhiêu phần trăm dùng ít nhất 1 lượt reroll?',
    numerator: 'Số phiên có >= 1 sự kiện surprise_rerolled hợp lệ',
    denominator: 'Số phiên có reveal ban đầu hợp lệ',
    unit: 'percent',
    inclusionRules: 'Phiên surprise_me đã có reveal #1',
    exclusionRules: 'Không tăng reroll do retry/refresh',
    deduplicationRules: 'Mỗi session_id tính 1 lần',
    timeWindow: 'Theo Date Range',
    dataSource: 'SQLite analytics_events',
    knownLimitation: 'Reroll không đồng nghĩa không hài lòng; không reroll không đồng nghĩa hài lòng.',
  },
  M10_SURPRISE_SECOND_REROLL_RATE: {
    id: 'M10',
    vietnameseLabel: 'Tỷ lệ dùng Reroll lần 2',
    englishTechnicalName: 'Surprise Second Reroll Rate',
    businessQuestion: 'Trong các phiên đã dùng reroll lần 1, bao nhiêu phần trăm tiếp tục dùng reroll lần 2?',
    numerator: 'Số phiên có sự kiện surprise_rerolled với reroll_number = 2',
    denominator: 'Số phiên có sự kiện surprise_rerolled với reroll_number = 1',
    unit: 'percent',
    inclusionRules: 'Phiên surprise_me đã thực hiện reroll #1 hợp lệ',
    exclusionRules: 'Tối đa 2 reroll (D03), không tính retry',
    deduplicationRules: 'Unique theo (session_id, reroll_number)',
    timeWindow: 'Theo Date Range',
    dataSource: 'SQLite analytics_events',
    knownLimitation: 'Mẫu số là các phiên đã reroll lần 1 (conditional rate).',
  },
  M11_MAP_READY_RATE: {
    id: 'M11',
    vietnameseLabel: 'Tỷ lệ bản đồ tải sẵn sàng',
    englishTechnicalName: 'Explore Map Ready Rate',
    businessQuestion: 'Khi mở Explore Map, tỷ lệ MapLibre GL JS khởi tạo thành công là bao nhiêu?',
    numerator: 'Số sự kiện map_ready',
    denominator: 'Số sự kiện map_opened',
    unit: 'percent',
    inclusionRules: 'Sự kiện Explore Map khớp bộ lọc',
    exclusionRules: 'Loại origins không hợp lệ',
    deduplicationRules: 'Unique theo idempotency_key mỗi lần mở trang',
    timeWindow: 'Theo Date Range',
    dataSource: 'SQLite analytics_events',
    knownLimitation: 'Nếu người dùng rời trang trước khi tile sẵn sàng, tỷ lệ có thể thấp hơn thực tế kỹ thuật.',
  },
  M12_ELIGIBLE_VENDOR_COVERAGE: {
    id: 'M12',
    vietnameseLabel: 'Độ phủ quán đủ điều kiện (Eligible Coverage)',
    englishTechnicalName: 'Eligible Vendor Coverage',
    businessQuestion: 'Bao nhiêu quán trong catalog hiện tại từng vượt Hard Constraints ít nhất 1 lần?',
    numerator: 'Số quán duy nhất có N >= 1 trong cửa sổ phân tích',
    denominator: 'Tổng số quán đang có trong catalog của mode tương ứng',
    unit: 'percent',
    inclusionRules: 'Sự kiện eligibility_calculated hợp lệ (0 <= I <= N)',
    exclusionRules: 'Loại bản ghi vi phạm toàn vẹn I > N; không trộn catalog modes',
    deduplicationRules: 'COUNT(DISTINCT vendor identity)',
    timeWindow: 'Theo Date Range (mặc định 28 ngày)',
    dataSource: 'SQLite analytics_events + live catalog count',
    knownLimitation: 'Quán có N = 0 nghĩa là chưa có nhu cầu khớp trong kỳ, không phải bằng chứng bất công.',
  },
  M13_GENERATED_COVERAGE: {
    id: 'M13',
    vietnameseLabel: 'Độ phủ quán được đề xuất (Generated Coverage)',
    englishTechnicalName: 'Generated Recommendation Coverage',
    businessQuestion: 'Trong các quán từng đủ điều kiện (N > 0), bao nhiêu phần trăm từng được thuật toán chọn?',
    numerator: 'Số quán duy nhất có G >= 1 trong tập quán có N >= 1',
    denominator: 'Tổng số quán duy nhất từng đủ điều kiện (N >= 1)',
    unit: 'percent',
    inclusionRules: 'Sự kiện recommendation_generated / surprise_revealed hợp lệ',
    exclusionRules: 'Loại bản ghi I > N hoặc thiếu eligibility tương ứng',
    deduplicationRules: 'Unique theo (session_id, vendor_identity)',
    timeWindow: 'Theo Date Range',
    dataSource: 'SQLite analytics_events',
    knownLimitation: 'Được đề xuất (Generation) không đồng nghĩa người dùng đã nhìn thấy thẻ (Actual Impression).',
  },
  M14_ACTUAL_IMPRESSION_COVERAGE: {
    id: 'M14',
    vietnameseLabel: 'Độ phủ hiển thị thực tế (Actual Impression Coverage)',
    englishTechnicalName: 'Actual Impression Coverage',
    businessQuestion: 'Trong các quán từng đủ điều kiện (N > 0), bao nhiêu phần trăm thực sự đạt hiển thị D11?',
    numerator: 'Số quán duy nhất có I >= 1 (đạt >=50% diện tích, >=1s liên tục) trong tập N >= 1',
    denominator: 'Tổng số quán duy nhất từng đủ điều kiện (N >= 1)',
    unit: 'percent',
    inclusionRules: 'recommendation_impression / surprise_impression đạt D11 và 0 <= I <= N',
    exclusionRules: 'Không bao gồm Map marker render hay API return chưa cuộn tới',
    deduplicationRules: 'Tối đa 1 impression cho mỗi (session_id, vendor_identity)',
    timeWindow: 'Theo Date Range',
    dataSource: 'SQLite analytics_events',
    knownLimitation: 'Actual Impression đo card hiển thị trong viewport, không chứng minh ánh mắt người dùng.',
  },
  M15_NEVER_EXPOSED_ELIGIBLE: {
    id: 'M15',
    vietnameseLabel: 'Quán đủ điều kiện nhưng chưa hiển thị (N > 0, I = 0)',
    englishTechnicalName: 'Never-Exposed Eligible Vendors',
    businessQuestion: 'Có bao nhiêu quán đã từng đủ điều kiện (N > 0) nhưng chưa từng nhận Actual Impression (I = 0)?',
    numerator: 'Số quán duy nhất có N > 0 và I = 0',
    denominator: 'Tổng số quán duy nhất có N > 0',
    unit: 'percent',
    inclusionRules: 'Quán hợp lệ có N > 0 trong cửa sổ',
    exclusionRules: 'Không đưa quán N = 0 vào nhóm này',
    deduplicationRules: 'Unique theo vendor identity',
    timeWindow: 'Theo Date Range',
    dataSource: 'SQLite analytics_events',
    knownLimitation: 'Khi tổng số phiên ít, tỷ lệ chưa hiển thị tự nhiên cao hơn do giới hạn 5 quán/phiên.',
  },
  M16_RAW_EXPOSURE_RATE: {
    id: 'M16',
    vietnameseLabel: 'Tỷ lệ hiển thị thô (Raw Exposure Rate = I / N)',
    englishTechnicalName: 'Raw Exposure Rate',
    businessQuestion: 'Tỷ lệ phiên đủ điều kiện mà quán thực sự đạt Actual Impression là bao nhiêu?',
    numerator: 'I = Số phiên đủ điều kiện có Actual Impression hợp lệ',
    denominator: 'N = Số phiên khác nhau mà quán đủ điều kiện (chỉ tính khi N > 0)',
    unit: 'percent',
    inclusionRules: 'Bản ghi thỏa 0 <= I <= N',
    exclusionRules: 'Trả N/A khi N = 0; đánh dấu DATA_INTEGRITY_ERROR nếu I > N (không clamp)',
    deduplicationRules: 'Mỗi cặp (session_id, vendor) tối đa 1 N và 1 I',
    timeWindow: 'Rolling 28 ngày hoặc theo Date Range',
    dataSource: 'SQLite analytics_events',
    knownLimitation: 'Với N nhỏ, tỷ lệ thô dao động mạnh — dùng Smoothed Exposure E trong thuật toán.',
  },
  M17_SMOOTHED_EXPOSURE: {
    id: 'M17',
    vietnameseLabel: 'Chỉ số Exposure làm mượt E = (I + 2) / (N + 4)',
    englishTechnicalName: 'Smoothed Exposure Rate (Bayesian Prior)',
    businessQuestion: 'Giá trị điều tiết công bằng V3.0 (D05) giúp quán mới bắt đầu tại prior 0.5 là bao nhiêu?',
    numerator: 'I + 2',
    denominator: 'N + 4',
    unit: 'ratio',
    inclusionRules: 'Mọi quán hợp lệ thỏa 0 <= I <= N (với N=0, I=0 => E = 0.500)',
    exclusionRules: 'Loại bản ghi vi phạm I > N',
    deduplicationRules: 'Tính trên cặp (N, I) đã khử trùng theo phiên',
    timeWindow: 'Rolling 28 ngày (D05)',
    dataSource: 'SQLite analytics_events / Fair Discovery Engine',
    knownLimitation: 'Công thức khóa theo V3.0 D05, không tự ý thay đổi tham số prior.',
  },
  M18_JAIN_FAIRNESS_INDEX: {
    id: 'M18',
    vietnameseLabel: "Chỉ số công bằng Jain (Jain's Fairness Index)",
    englishTechnicalName: "Jain's Fairness Index",
    businessQuestion: 'Mức độ đồng đều của phân bổ tỷ lệ exposure giữa các quán có cơ hội so sánh là bao nhiêu (0→1)?',
    numerator: '(Tổng x_i)^2 với x_i là tỷ lệ hiển thị của từng quán đủ điều kiện',
    denominator: 'n × Tổng (x_i^2) với n là số quán đủ điều kiện',
    unit: 'index_0_1',
    inclusionRules: 'Tính trên nhóm quán cùng mode và N > 0',
    exclusionRules: 'Trả N/A nếu n = 0 hoặc mọi x_i = 0',
    deduplicationRules: 'Mỗi quán 1 quan sát x_i trong nhóm so sánh',
    timeWindow: 'Theo Date Range hoặc Experiment Run',
    dataSource: 'Analytics Repository / Fair Discovery Lab',
    knownLimitation: 'Chỉ số chẩn đoán phân bổ hiển thị (Phase 6), không đại diện cho sự bằng nhau về doanh thu.',
  },
  M19_GINI_COEFFICIENT: {
    id: 'M19',
    vietnameseLabel: 'Hệ số tập trung Gini (Exposure Gini)',
    englishTechnicalName: 'Exposure Gini Coefficient',
    businessQuestion: 'Lượt hiển thị có đang tập trung vào một nhóm nhỏ quán hay không (0 = đều, 1 = tập trung tuyệt đối)?',
    numerator: 'Tổng độ lệch có trọng số giữa các cặp quán đủ điều kiện',
    denominator: 'n × Tổng giá trị hiển thị của tập quán đủ điều kiện',
    unit: 'index_0_1',
    inclusionRules: 'Tập quán đủ điều kiện N > 0 cùng chế độ',
    exclusionRules: 'Trả N/A nếu n = 0 hoặc tổng hiển thị = 0',
    deduplicationRules: 'Mỗi quán 1 quan sát',
    timeWindow: 'Theo Date Range hoặc Experiment Run',
    dataSource: 'Analytics Repository / Fair Discovery Lab',
    knownLimitation: 'Cần đọc song song với Relevance Preservation để không đánh đổi độ phù hợp.',
  },
  M20_DIRECTIONS_INTENT: {
    id: 'M20',
    vietnameseLabel: 'Lượt mở chỉ đường Google Maps (tách theo loại đích)',
    englishTechnicalName: 'Google Maps Directions Clicks',
    businessQuestion: 'Bao nhiêu lượt người dùng yêu cầu mở chỉ đường thực sự (tách coordinate / address / landmark)?',
    numerator: 'Số sự kiện directions_clicked (tách biệt hoàn toàn khỏi external_map_search_clicked)',
    denominator: 'Đếm tuyệt đối (hoặc chia theo các phiên liên kết hợp lệ khi tính tỷ lệ)',
    unit: 'count',
    inclusionRules: 'directions_clicked với navigation_target_type ∈ {coordinate_dir, address_dir, landmark_dir, place_id_dir}',
    exclusionRules: 'TUYỆT ĐỐI KHÔNG gộp search_only (external_map_search_clicked) vào chỉ đường',
    deduplicationRules: 'Unique theo idempotency_key',
    timeWindow: 'Theo Date Range',
    dataSource: 'SQLite analytics_events',
    knownLimitation: 'Bấm chỉ đường chỉ là ý định điều hướng (E2), KHÔNG chứng minh người dùng đã tới quán hoặc mua món.',
  },
  M21_FIRST_DISCOVERY_RATE: {
    id: 'M21',
    vietnameseLabel: 'Tỷ lệ khám phá quán mới lần đầu (Tự báo cáo E3)',
    englishTechnicalName: 'Self-Reported First Discovery Rate',
    businessQuestion: 'Trong số phản hồi tự nguyện hợp lệ, bao nhiêu phần trăm cho biết đây là lần đầu biết đến quán?',
    numerator: 'Số phản hồi tự nguyện chọn first_discovery = yes',
    denominator: 'Tổng số phản hồi tự nguyện trả lời câu hỏi biết đến quán (yes + no)',
    unit: 'percent',
    inclusionRules: 'Phản hồi trong analytics_voluntary_feedback trả lời rõ yes/no',
    exclusionRules: 'Không mặc định mọi profile_open là khám phá lần đầu; loại câu trả lời decline/unknown khỏi mẫu số biết/chưa biết',
    deduplicationRules: 'Mỗi feedback_id tính 1 lần',
    timeWindow: 'Theo Date Range',
    dataSource: 'SQLite analytics_voluntary_feedback',
    knownLimitation: 'Là dữ liệu tự báo cáo (mức bằng chứng E3), có thể chịu thiên lệch chọn mẫu tự nguyện.',
  },
  M22_UX_TASK_COMPLETION_RATE: {
    id: 'M22',
    vietnameseLabel: 'Tỷ lệ hoàn thành tác vụ nghiên cứu UX',
    englishTechnicalName: 'UX Research Task Completion Rate',
    businessQuestion: 'Tỷ lệ tác vụ tìm món được người tham gia nghiên cứu hoàn thành đạt tiêu chí là bao nhiêu?',
    numerator: 'Số bản ghi ux_research_records có completion_status = completed và constraint_satisfied = 1',
    denominator: 'Tổng số tác vụ hợp lệ được giao trong phương thức tương ứng',
    unit: 'percent',
    inclusionRules: 'Bản ghi nghiên cứu UX ẩn danh hợp lệ (phân tách Method A vs Method B)',
    exclusionRules: 'Báo cáo riêng failed và timeout, không ẩn thất bại',
    deduplicationRules: 'Unique theo (participant_code, task_id, method)',
    timeWindow: 'Theo Research Cohort / Date Range',
    dataSource: 'SQLite ux_research_records',
    knownLimitation: 'Phụ thuộc quá trình thu thập UX Testing thực tế với sinh viên (Phase 7 nếu chưa chạy).',
  },
  M23_UX_TIME_REDUCTION: {
    id: 'M23',
    vietnameseLabel: 'Mức giảm thời gian tìm món trung vị (%)',
    englishTechnicalName: 'Median Task Time Reduction (%)',
    businessQuestion: 'GÓC ĂN NGON giúp giảm bao nhiêu phần trăm thời gian tìm món trung vị so với cách tìm thông thường?',
    numerator: '(Median Baseline Time − Median GÓC ĂN NGON Time) × 100',
    denominator: 'Median Baseline Time (chỉ tính khi cả 2 nhóm đều có tác vụ hoàn thành > 0)',
    unit: 'percent',
    inclusionRules: 'Các tác vụ hoàn thành của Method A (current_behavior) và Method B (goc_an_ngon)',
    exclusionRules: 'Không âm thầm loại timeout — luôn báo cáo kèm số lượng timeout/failed của cả hai phương thức',
    deduplicationRules: '1 bản ghi / (participant_code, task_id, method)',
    timeWindow: 'Theo Research Cohort',
    dataSource: 'SQLite ux_research_records',
    knownLimitation: 'Trả N/A khi chưa có dữ liệu nghiên cứu UX thực tế cho cả hai phương thức.',
  },
  M24_RETURNING_USER_RATE: {
    id: 'M24',
    vietnameseLabel: 'Tỷ lệ người dùng quay lại (Returning User Rate)',
    englishTechnicalName: 'Returning User Rate',
    businessQuestion: 'Tỷ lệ người dùng quay lại sử dụng sản phẩm là bao nhiêu?',
    numerator: 'NOT MEASURABLE (Không theo dõi tài khoản hoặc fingerprint)',
    denominator: 'NOT MEASURABLE',
    unit: 'percent',
    inclusionRules: 'Chưa áp dụng cơ chế định danh lặp theo D12',
    exclusionRules: 'Cấm suy diễn từ lượt tải trang hay browser fingerprint',
    deduplicationRules: 'Không áp dụng',
    timeWindow: 'Không áp dụng',
    dataSource: 'Chưa thu thập theo chính sách bảo vệ quyền riêng tư D12',
    knownLimitation: 'Luôn hiển thị NOT MEASURABLE trong phạm vi MVP Demo ẩn danh.',
  },
};

/**
 * Zero-denominator safe rate calculator.
 * NEVER returns 0% or 100% when denominator is 0; returns null so UI renders "N/A".
 */
export function safeRate(numerator: number, denominator: number): number | null {
  if (!Number.isFinite(numerator) || !Number.isFinite(denominator) || denominator <= 0) {
    return null;
  }
  return Math.round((numerator / denominator) * 10000) / 10000;
}

export function safePercent(numerator: number, denominator: number): number | null {
  const r = safeRate(numerator, denominator);
  return r === null ? null : Math.round(r * 10000) / 100;
}

export function computeMedian(values: readonly number[]): number | null {
  const valid = values.filter((v) => Number.isFinite(v)).sort((a, b) => a - b);
  if (valid.length === 0) return null;
  const mid = Math.floor(valid.length / 2);
  if (valid.length % 2 === 1) return Math.round(valid[mid] * 100) / 100;
  return Math.round(((valid[mid - 1] + valid[mid]) / 2) * 100) / 100;
}

export function computeMean(values: readonly number[]): number | null {
  const valid = values.filter((v) => Number.isFinite(v));
  if (valid.length === 0) return null;
  const sum = valid.reduce((a, b) => a + b, 0);
  return Math.round((sum / valid.length) * 10000) / 10000;
}

export function computeStdDev(values: readonly number[]): number | null {
  const valid = values.filter((v) => Number.isFinite(v));
  if (valid.length === 0) return null;
  const mean = valid.reduce((a, b) => a + b, 0) / valid.length;
  const variance = valid.reduce((acc, v) => acc + (v - mean) ** 2, 0) / valid.length;
  return Math.round(Math.sqrt(variance) * 10000) / 10000;
}

export function computeIQR(values: readonly number[]): number | null {
  const sorted = values.filter((v) => Number.isFinite(v)).sort((a, b) => a - b);
  if (sorted.length === 0) return null;
  const quantile = (p: number) => {
    const idx = (sorted.length - 1) * p;
    const lo = Math.floor(idx);
    const hi = Math.ceil(idx);
    if (lo === hi) return sorted[lo];
    return sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo);
  };
  return Math.round((quantile(0.75) - quantile(0.25)) * 10000) / 10000;
}

/**
 * Jain's Fairness Index: J = (sum x_i)^2 / (n * sum x_i^2).
 * Returns null (N/A) if n === 0 or all x_i === 0 (per Section 36).
 */
export function computeJainsFairnessIndex(values: readonly number[]): number | null {
  const valid = values.filter((v) => Number.isFinite(v) && v >= 0);
  const n = valid.length;
  if (n === 0) return null;
  const sum = valid.reduce((acc, x) => acc + x, 0);
  const sumSq = valid.reduce((acc, x) => acc + x * x, 0);
  if (sum <= 0 || sumSq <= 0) return null;
  return Math.round(((sum * sum) / (n * sumSq)) * 10000) / 10000;
}

/**
 * Gini Coefficient of non-negative distribution.
 * Returns null (N/A) if n === 0 or sum === 0.
 */
export function computeSafeGini(values: readonly number[]): number | null {
  const valid = values.filter((v) => Number.isFinite(v) && v >= 0).sort((a, b) => a - b);
  const n = valid.length;
  if (n === 0) return null;
  const sum = valid.reduce((acc, v) => acc + v, 0);
  if (sum <= 0) return null;
  let weighted = 0;
  for (let i = 0; i < n; i += 1) {
    weighted += (2 * (i + 1) - n - 1) * valid[i];
  }
  return Math.round((weighted / (n * sum)) * 10000) / 10000;
}

export function computeSafeTopKShare(values: readonly number[], topFraction = 0.2): number | null {
  const valid = values.filter((v) => Number.isFinite(v) && v >= 0);
  const n = valid.length;
  if (n === 0) return null;
  const total = valid.reduce((acc, v) => acc + v, 0);
  if (total <= 0) return null;
  const desc = [...valid].sort((a, b) => b - a);
  const topCount = Math.max(1, Math.ceil(n * topFraction));
  const topSum = desc.slice(0, topCount).reduce((acc, v) => acc + v, 0);
  return Math.round((topSum / total) * 10000) / 10000;
}

export interface VendorExposureEvaluation {
  vendorId: string;
  eligibleSessionsN: number;
  generatedSessionsG: number;
  actualImpressionsI: number;
  integrityStatus: 'valid' | 'DATA_INTEGRITY_ERROR';
  integrityReason: string | null;
  exposureBucket: 'no_demand_N0' | 'never_exposed_Npos_I0' | 'exposed_Npos_Ipos' | 'corrupt_I_gt_N';
  rawExposureRate: number | null;
  smoothedExposureE: number | null;
  generationRate: number | null;
}

/**
 * Strictly validates 0 <= I <= N without silent clamping (Section 33).
 * Flags `DATA_INTEGRITY_ERROR` if I > N or G > N or negative counts.
 */
export function evaluateVendorExposureIntegrity(
  vendorId: string,
  eligibleSessionsN: number,
  generatedSessionsG: number,
  actualImpressionsI: number
): VendorExposureEvaluation {
  if (eligibleSessionsN < 0 || generatedSessionsG < 0 || actualImpressionsI < 0) {
    return {
      vendorId,
      eligibleSessionsN,
      generatedSessionsG,
      actualImpressionsI,
      integrityStatus: 'DATA_INTEGRITY_ERROR',
      integrityReason: 'Giá trị đếm âm không hợp lệ.',
      exposureBucket: 'corrupt_I_gt_N',
      rawExposureRate: null,
      smoothedExposureE: null,
      generationRate: null,
    };
  }

  if (actualImpressionsI > eligibleSessionsN) {
    return {
      vendorId,
      eligibleSessionsN,
      generatedSessionsG,
      actualImpressionsI,
      integrityStatus: 'DATA_INTEGRITY_ERROR',
      integrityReason: `Vi phạm bất biến 0 <= I <= N (I=${actualImpressionsI} > N=${eligibleSessionsN}). Bản ghi bị loại khỏi đánh giá thuật toán và không được tự động clamp.`,
      exposureBucket: 'corrupt_I_gt_N',
      rawExposureRate: null,
      smoothedExposureE: null,
      generationRate: null,
    };
  }

  const rawExposureRate = eligibleSessionsN > 0 ? safeRate(actualImpressionsI, eligibleSessionsN) : null;
  const smoothedExposureE =
    Math.round(((actualImpressionsI + 2) / (eligibleSessionsN + 4)) * 10000) / 10000;
  const generationRate = eligibleSessionsN > 0 ? safeRate(generatedSessionsG, eligibleSessionsN) : null;

  const exposureBucket =
    eligibleSessionsN === 0
      ? 'no_demand_N0'
      : actualImpressionsI === 0
      ? 'never_exposed_Npos_I0'
      : 'exposed_Npos_Ipos';

  return {
    vendorId,
    eligibleSessionsN,
    generatedSessionsG,
    actualImpressionsI,
    integrityStatus: 'valid',
    integrityReason: null,
    exposureBucket,
    rawExposureRate,
    smoothedExposureE,
    generationRate,
  };
}

export type EvidenceLevelCode = 'E0' | 'E1' | 'E2' | 'E3' | 'E4' | 'E5';

export interface EvidenceLevelSpec {
  code: EvidenceLevelCode;
  label: string;
  vietnameseTitle: string;
  description: string;
}

export const SOCIAL_IMPACT_EVIDENCE_LADDER: readonly EvidenceLevelSpec[] = [
  {
    code: 'E0',
    label: 'E0 — Product Capability',
    vietnameseTitle: 'Năng lực sản phẩm',
    description: 'Website sở hữu đầy đủ tính năng Smart Choice, Fair Discovery, Explore Map và điều hướng Google Maps.',
  },
  {
    code: 'E1',
    label: 'E1 — Simulation Evidence',
    vietnameseTitle: 'Bằng chứng mô phỏng kiểm soát',
    description: 'Thí nghiệm phản thực (Counterfactual Simulation) có thể tái lập kiểm chứng phân bổ cơ hội hiển thị so với baseline.',
  },
  {
    code: 'E2',
    label: 'E2 — Observed Usage',
    vietnameseTitle: 'Hành vi sử dụng quan sát được',
    description: 'Người dùng thật tương tác với website trong phạm vi Demo (phiên tìm món, impression D11, mở hồ sơ, mở Google Maps).',
  },
  {
    code: 'E3',
    label: 'E3 — Self-reported Outcome',
    vietnameseTitle: 'Kết quả người dùng tự báo cáo',
    description: 'Người dùng tự nguyện xác nhận khám phá quán lần đầu, đã ghé quán hoặc đã mua món qua biểu mẫu riêng tư.',
  },
  {
    code: 'E4',
    label: 'E4 — Independently Corroborated Outcome',
    vietnameseTitle: 'Kết quả có đối chiếu độc lập',
    description: 'Kết quả được xác nhận chéo từ người bán đã đồng thuận hoặc bằng chứng độc lập trong Real Pilot.',
  },
  {
    code: 'E5',
    label: 'E5 — Causal Impact',
    vietnameseTitle: 'Tác động nhân quả đã chứng minh',
    description: 'Thiết kế nghiên cứu đủ mạnh (thử nghiệm đối chứng thực địa dài hạn) chứng minh tác động nhân quả.',
  },
] as const;

export type KpiMeasurementStatus =
  | 'MEASURED'
  | 'PARTIAL_DEMO'
  | 'NOT_MEASURED'
  | 'DEFERRED_REAL_PILOT'
  | 'NOT_MEASURABLE_PRIVACY';

export interface ProductKpiReconciliationRow {
  kpiId: string;
  group: 'Smart Choice' | 'Fair Discovery' | 'Local Discovery' | 'Social Outcomes';
  source: string;
  metricName: string;
  originalTarget: string;
  latestApprovedScopeTarget: string;
  applicableScope: 'Functional MVP Demo' | 'Controlled UX Testing (Phase 7)' | 'Real Pilot (Deferred)';
  actualValueDisplay: string;
  gapDisplay: string;
  sampleSize: number | null;
  evidenceLevel: EvidenceLevelCode;
  measurementStatus: KpiMeasurementStatus;
  limitation: string;
}
