# ANALYTICS_SPEC_AND_REGISTRY — GÓC ĂN NGON (Phase 6 V4.2)

**Phiên bản:** Schema `6.0.0` · Metric Dictionary `6.0.0`  
**Cập nhật:** 2026-12-01  
**Phạm vi:** Functional MVP Demo trên Local SQLite Backend (`APP_DATA_MODE=demo`, `ENABLE_REAL_PILOT=false`, `PILOT_KILL_SWITCH=false`). Không yêu cầu kết nối Supabase trong Phase 6; bản chiếu PostgreSQL tương thích nằm tại `supabase/migrations/0008_phase6_analytics_and_research.sql`.

---

## 1. Kiến Trúc Analytics & Nguyên Tắc Dữ Liệu (Product Analytics Spec)

Hệ thống Product Analytics của GÓC ĂN NGON được thiết kế theo kiến trúc **first-party, privacy-by-design, $0 chi phí** (`src/lib/analytics-registry.ts`, `src/lib/analytics-metrics.ts`, `src/lib/analytics-client.ts`, `server/analytics-repository.ts`, `server/analytics-routes.ts`):

1. **Tách biệt 3 chế độ dữ liệu (`catalog_mode`):**
   - `public_demo`: 18 địa điểm mô phỏng dành cho người dùng ẩn danh.
   - `internal_preview`: 127 hồ sơ Candidate Database dành riêng cho đội ngũ nội bộ đã xác thực RBAC (`D34`).
   - `real_pilot`: Chỉ kích hoạt khi mở Pilot thật (hiện tại khóa `ENABLE_REAL_PILOT=false`, `0` hồ sơ).
2. **Tách biệt 5 nguồn sự kiện (`event_origin`):**
   - `real_user`: Hành vi người dùng thật (mặc định hiển thị trong Product Analytics).
   - `staff_test`: Kiểm thử nội bộ của team/admin.
   - `ux_test`: Phiên kiểm thử UX có kiểm soát (gắn `study_id`).
   - `synthetic_simulation`: Mô phỏng Counterfactual Fair Discovery Lab (lưu bảng riêng `fair_discovery_experiments`, **tuyệt đối không ghi** vào `analytics_events` hay `exposure_events`).
   - `automated_test`: Bài kiểm thử tự động (bị tách khỏi Human Usage mặc định).
3. **Ẩn danh tuyệt đối theo D12:**
   - Không tạo tài khoản người dùng công khai, không thu thập IP thô, không đặt cross-site tracking cookie, không thu thập browser fingerprint, không lưu tọa độ GPS cá nhân (`lat`/`lng`/`coords`/`userLocation` bị chặn và gạt bỏ tự động bởi bộ lọc metadata).
   - Mỗi phiên ẩn danh dùng mã `anonymous_session_id` ngẫu nhiên (`crypto.randomUUID()`) lưu cục bộ trong `sessionStorage` và tự động đặt lại khi hết phiên duyệt.
4. **Hợp đồng toàn vẹn Fair Discovery (D05 / D06 / D07 / D11):**
   - Ghi nhận riêng biệt 3 lớp: `recommendation_eligible_pool_recorded` (`N`), `recommendation_generated` (gợi ý được sinh), và `recommendation_impression` (`I` thực tế).
   - Mọi `recommendation_impression` bắt buộc thỏa D11 ở cả client (`IntersectionObserver` + `visibilitychange` đếm thời gian liên tục trong `src/components/ImpressionTracker.tsx`) lẫn server (`server/analytics-repository.ts` từ chối HTTP 400 nếu `visibility_ratio < 0.5` hoặc `dwell_ms < 1000` hoặc `tab_active === false`).
   - Lũy đẳng tuyệt đối qua khóa `idempotency_key UNIQUE` và `event_id UNIQUE`; đồng thời kiểm tra bất biến `I <= N` (nếu phát hiện dữ liệu bất thường sẽ gắn cờ `DATA_INTEGRITY_ERROR`, tuyệt đối không tự làm tròn hoặc che giấu bằng `Math.min`).

---

## 2. Event Registry — 42 Sự Kiện Chính Thức (`src/lib/analytics-registry.ts`)

Tất cả 42 sự kiện đều có `category`, `allowedMetadataKeys` nghiêm ngặt (allowlist), `requiresVendorId`, `requiresSessionId`, `requiresIdempotencyKey`, và bộ lọc chặn PII (`email`, `phone`, `password`, `token`, `cookie`, `ip`, `lat`, `lng`, `address`, `street`, `user_agent`).

| Nhóm (`category`) | Số lượng | Danh sách `event_type` chuẩn |
| :--- | :-: | :--- |
| **Core Navigation** (`navigation`) | 5 | `page_viewed`, `cta_clicked`, `entry_mode_selected`, `route_navigation_completed`, `session_started` |
| **Food Session** (`food_session`) | 10 | `food_session_started`, `food_session_step_viewed`, `food_session_step_completed`, `food_session_step_back`, `food_session_filter_selected`, `food_session_submitted`, `food_session_completed`, `food_session_abandoned`, `food_session_zero_result`, `food_session_zero_result_adjustment_clicked` |
| **Recommendation & Fair Discovery** (`recommendation`) | 6 | `recommendation_eligible_pool_recorded`, `recommendation_generated`, `recommendation_impression`, `recommendation_card_clicked`, `recommendation_share_clicked`, `recommendation_view_map_clicked` |
| **Surprise Me** (`surprise_me`) | 5 | `surprise_started`, `surprise_revealed`, `surprise_rerolled`, `surprise_pool_exhausted`, `surprise_selected_action` |
| **Explore Map & Search** (`explore_map`) | 7 | `explore_map_loaded`, `explore_map_fallback_triggered`, `explore_filter_applied`, `explore_search_executed`, `explore_marker_clicked`, `explore_shared_landmark_selected`, `explore_quick_preview_opened` |
| **Vendor Profile & Navigation** (`vendor_navigation`) | 5 | `vendor_profile_viewed`, `google_maps_search_clicked`, `google_maps_directions_clicked`, `google_maps_blocked_policy_shown`, `vendor_share_clicked` |
| **Feedback & Safety** (`feedback_safety`) | 2 | `feedback_submitted`, `community_report_submitted` |
| **System & Reliability** (`system_reliability`) | 2 | `food_session_failed`, `system_error` |
| **Tổng cộng** | **42** | **100% khớp allowlist giữa Frontend Instrumentation và Backend Validation (`METADATA_AUDIT_BAD_COUNT = 0`)** |

---

## 3. Data Model — 5 Bảng Bổ Sung Phase 6 (`server/db-store.ts` & `supabase/migrations/0008_phase6_analytics_and_research.sql`)

| # | Bảng vật lý | Mục đích & Ràng buộc chính | Index tối ưu |
| :-: | :--- | :--- | :--- |
| 19 | `analytics_sessions` | Lưu phiên ẩn danh (`anonymous_session_id` PK), `catalog_mode`, `event_origin`, `device_class`, `viewport_bucket`, `study_id`, `started_at`, `last_seen_at` | `idx_analytics_sessions_mode_origin_time` |
| 20 | `analytics_events` | Sổ cái sự kiện bất biến theo schema `6.0.0`: `event_id` UNIQUE, `idempotency_key` UNIQUE, `catalog_mode`, `event_origin`, `event_type`, `journey_id`, `vendor_id`, `metadata_json`, `d11_qualified` | `idx_analytics_events_mode_origin_time`, `idx_analytics_events_type_time`, `idx_analytics_events_vendor_type`, `idx_analytics_events_journey` |
| 21 | `analytics_voluntary_feedback` | Phản hồi tự nguyện riêng tư theo D18: `satisfaction_score` (`1..5`), `info_accuracy`, `visited_status` (`E3`), `purchased_status` (`E3`), `decision_helped`, `comment_sanitized` (không lưu PII) | `idx_analytics_feedback_mode_origin_time` |
| 22 | `ux_research_records` | Dữ liệu nghiên cứu UX AB/BA có kiểm soát (`participant_code` ẩn danh, `study_id`, `scenario_id`, `condition` `A_control|B_goc_an_ngon`, `order_group` `AB|BA`, `duration_sec`, `completion_status`, `consent_confirmed`, `withdrawn_at`) | `idx_ux_research_study_condition`, `idx_ux_research_participant` |
| 23 | `fair_discovery_experiments` | Lưu kết quả mô phỏng Counterfactual E1 có thể tái lập (`experiment_id` PK, `seed`, `dataset_type`, `dataset_hash`, `mode`, `session_count`, `exposure_assumption`, `config_json`, `results_json`, `duration_ms`) — **tách biệt hoàn toàn khỏi `analytics_events` và `exposure_events`** | `idx_fair_exp_created` |

---

## 4. Metric Dictionary — 24 Chỉ Số Chuẩn (`M01` – `M24`, `src/lib/analytics-metrics.ts`)

**Quy tắc toán học bất biến:**
- Mẫu số bằng `0` → trả về `null` và hiển thị `N/A` (không bao giờ chia cho `0` hoặc hiển thị `0%` gây hiểu nhầm).
- Toàn bộ chỉ số phân vị/tập trung (Median, IQR, Gini, Jain, Top-10%/20%, HHI, Entropy) được cài đặt dưới dạng hàm thuần túy (`pure functions`) có kiểm thử đơn vị trong `server/phase6-analytics.test.ts`.
- Tách biệt rạch ròi giữa **Search Intent**, **Directions Intent**, **Self-Reported Visit (E3)** và **Self-Reported Purchase (E3)**; không bao giờ quy đổi click Google Maps thành lượt ghé quán hay doanh thu.

| Mã | Tên chỉ số | Công thức & Mẫu số | Mức bằng chứng |
| :-: | :--- | :--- | :-: |
| `M01` | Tổng phiên ẩn danh (Unique Sessions) | Số `anonymous_session_id` duy nhất trong bộ lọc | E2 |
| `M02` | Tỷ lệ hoàn thành Food Session | `food_session_completed / food_session_started` (theo cohort `journey_id`) | E2 |
| `M03` | Thời gian hoàn thành Food Session (Median & IQR) | Trung vị & P25–P75 của `(completed_at - started_at)` tính bằng giây | E2 |
| `M04` | Tỷ lệ Zero-Result Food Session | `food_session_zero_result / food_session_submitted` | E2 |
| `M05` | Tỷ lệ khôi phục sau Zero-Result | Số phiên bấm điều chỉnh gợi ý zero-result / số phiên zero-result | E2 |
| `M06` | Tỷ lệ chuyển đổi Funnel từng bước | `step_k_completed / food_session_started` (Step 1 → 2 → 3 → 4 → Results → Detail → Maps) | E2 |
| `M07` | Số lượt quay lại bước trước (Back Rate) | `food_session_step_back / food_session_started` | E2 |
| `M08` | Surprise Me Reveal trung bình / phiên | `surprise_revealed / surprise_started` (giới hạn chuẩn `<= 3`) | E2 |
| `M09` | Tỷ lệ dùng Reroll Surprise Me | `surprise_rerolled / surprise_started` | E2 |
| `M10` | Tỷ lệ cạn pool Surprise Me | `surprise_pool_exhausted / surprise_started` | E2 |
| `M11` | Tỷ lệ tương tác Explore Map | Phiên có `explore_marker_clicked` hoặc `explore_quick_preview_opened` / `explore_map_loaded` | E2 |
| `M12` | Tỷ lệ kích hoạt Map Fallback | `explore_map_fallback_triggered / explore_map_loaded` | E2 |
| `M13` | Tỷ lệ chuyển đổi Google Maps Directions | `google_maps_directions_clicked / vendor_profile_viewed` (phân tách riêng với Search) | E2 |
| `M14` | Tỷ lệ chuyển đổi Google Maps Search | `google_maps_search_clicked / vendor_profile_viewed` | E2 |
| `M15` | Tỷ lệ hoàn thành D11 Impression (I/N) | `actual_impressions (I) / eligible_opportunities (N)` — gắn cờ `DATA_INTEGRITY_ERROR` nếu `I > N` | E1 / E2 |
| `M16` | Độ phủ nhà bán hàng (Vendor Coverage) | `Số quán có I >= 1 / Tổng quán đủ điều kiện (N >= 1)` | E1 / E2 |
| `M17` | Số quán chưa từng hiển thị (Never-Exposed) | `Tổng quán đủ điều kiện - Số quán có I >= 1` | E1 / E2 |
| `M18` | Hệ số bất bình đẳng Gini (Exposure Gini) | `Σ_i Σ_j |x_i - x_j| / (2 n^2 μ)` (`0` = bình đẳng tuyệt đối, `1` = tập trung tuyệt đối) | E1 / E2 |
| `M19` | Chỉ số công bằng Jain (Jain's Fairness Index) | `(Σ x_i)^2 / (n · Σ x_i^2)` (`1.0` = công bằng tối đa) | E1 / E2 |
| `M20` | Tỷ trọng Top-10% & Top-20% (Top-K Share) | Tổng `I` của Top 10%/20% quán cao nhất / Tổng `I` toàn bộ | E1 / E2 |
| `M21` | HHI & Normalized Shannon Entropy | `Σ p_i^2` và `-Σ p_i ln(p_i) / ln(n)` | E1 / E2 |
| `M22` | Cold-Start Coverage | Tỷ lệ quán có `N >= 1` đạt ít nhất `1` lượt hiển thị trong cửa sổ đánh giá | E1 / E2 |
| `M23` | Relevance Protection Delta | `Mean Relevance (Fair B) - Mean Relevance (Baseline A)` (giữ trong biên bảo vệ 10 điểm) | E1 |
| `M24` | Tỷ lệ lỗi hệ thống & Mức hài lòng tự nguyện | Error Rate (`(food_session_failed + system_error) / total_sessions`) & Mean Satisfaction (`1..5`) | E2 / E3 |

---

## 5. API Contract Mapping (`server/analytics-routes.ts`)

Tất cả endpoint `/api/admin/analytics/*` yêu cầu Bearer Token hợp lệ, trả về `Cache-Control: no-store`, ghi nhận thao tác nhạy cảm vào `audit_logs` bất biến, và kiểm tra RBAC 6 vai trò (`owner`, `admin`, `editor`, `verifier`, `moderator`, `viewer`).

| Endpoint | Quyền truy cập | Chức năng |
| :--- | :--- | :--- |
| `POST /api/analytics/events` | Công khai (ẩn danh) & Nội bộ | Ghi 1 hoặc lô sự kiện (tối đa 50/request), kiểm tra allowlist, D11, rate-limit, idempotency |
| `POST /api/analytics/feedback` | Công khai (ẩn danh) & Nội bộ | Ghi phản hồi tự nguyện D18 (ẩn danh, lọc PII) |
| `GET /api/admin/analytics/dashboard` | `view_analytics_dashboard` (6 vai trò nội bộ) | Trả về snapshot 9 phân hệ + KPI Target vs Actual + Live SQLite Location Coverage |
| `GET /api/admin/analytics/experiments` | `view_analytics_dashboard` | Liệt kê các thí nghiệm Counterfactual E1 đã lưu |
| `POST /api/admin/analytics/experiments/run` | `run_fair_discovery_experiments` (`owner`, `admin`, `editor`) | Chạy mô phỏng Counterfactual mới với seed xác định (`0` ghi vào sổ cái người dùng) |
| `GET /api/admin/analytics/research` | `view_analytics_dashboard` | Xem danh sách bản ghi nghiên cứu UX (ẩn bản ghi đã `withdrawn_at`) & thống kê AB/BA |
| `POST /api/admin/analytics/research` | `manage_ux_research` (`owner`, `admin`, `editor`) | Thêm bản ghi nghiên cứu UX cá nhân ẩn danh (`consent_confirmed = true`) |
| `POST /api/admin/analytics/research/import-csv` | `manage_ux_research` (`owner`, `admin`, `editor`) | Nhập hàng loạt dữ liệu nghiên cứu UX từ CSV chuẩn |
| `POST /api/admin/analytics/research/:participantCode/withdraw` | `manage_ux_research` (`owner`, `admin`) | Thu hồi sự đồng ý của người tham gia UX (xóa/ẩn dữ liệu theo yêu cầu đạo đức nghiên cứu) |
| `GET /api/admin/analytics/export/:reportType` | `export_analytics_csv` (`owner`, `admin`, `editor`) | Xuất 6 loại báo cáo CSV (`summary`, `funnel`, `fairness`, `experiments`, `research`, `feedback`) có UTF-8 BOM + chống CSV Formula Injection (`=`, `+`, `-`, `@`, `\t`, `\r` — bảo toàn số âm `-12.5`) |
| `POST /api/admin/analytics/retention/purge` | `owner`, `admin` | Dọn dẹp sự kiện quá hạn lưu giữ theo Retention Policy (ghi `audit_logs`) |
