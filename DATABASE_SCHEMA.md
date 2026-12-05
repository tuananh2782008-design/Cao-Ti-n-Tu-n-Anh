# DATABASE_SCHEMA — GÓC ĂN NGON (Phase 5 Physical PostgreSQL/PostGIS & Local SQLite Staging)

**Cập nhật:** 2026-11-30 (Demo Real-World Map Activation V4.0 — bổ sung bảng 18 `candidate_location_enrichments` và `supabase/migrations/0007_candidate_location_enrichments.sql`)  
**Trạng thái:** 7 tệp migration PostgreSQL 15+ / PostGIS / RLS (`0001–0007`) đã hoàn thiện và kiểm toán tĩnh; Remote Supabase Integration được tạm hoãn theo quyết định PO (`D38`) trong giai đoạn Functional MVP Demo (Gate 5.1 gốc giữ nguyên chưa phê duyệt); hệ thống vận hành trên **SQLite Local Backend** (`node:sqlite`, `server/db-store.ts`).

---

## 1. Nguyên Tắc Thiết Kế CSDL
- **PostgreSQL 15+ + `pgcrypto` + PostGIS:** Khóa chính UUID (`gen_random_uuid()`), hình học `GEOGRAPHY(Point, 4326)` & `GEOGRAPHY(Polygon, 4326)` kèm GIST spatial index và trigger `trg_sync_vendor_location_geom` tự đồng bộ từ `(lng, lat)`.
- **Thời gian & Tiền tệ:** `TIMESTAMPTZ` lưu UTC; lịch bán lưu theo `weekday_iso` (`1–7`) và `TIME` (`start_local`, `end_local`) hiểu theo `Asia/Ho_Chi_Minh`; giá bán là số nguyên VND không âm (`>= 0`).
- **Toàn vẹn tọa độ:** Biên WGS84 (`lat ∈ [-90, 90]`, `lng ∈ [-180, 180]`), **ràng buộc chống tọa độ giả `(0,0)`** (`NOT (abs(lat) < 0.05 AND abs(lng) < 0.05)`), và `precision_level = 'verified_point'` bắt buộc có `lat`, `lng`, `verification_source`, `verified_at`. Riêng `candidate_location_enrichments` (`0007`) kiểm tra thêm biên Quận Bình Thạnh (`lat ∈ [10.775, 10.848]`, `lng ∈ [106.678, 106.742]`), `field_verified = false`, và chỉ cho `map_display_allowed = true` khi có tọa độ + nguồn `ODbL-1.0`.
- **Bảo mật & Kiểm toán:** Bật RLS deny-by-default trên toàn bộ 18 bảng; `audit_logs` bất biến nhờ trigger `trg_audit_logs_immutable` (`BEFORE UPDATE OR DELETE`); `vendors` có trigger `trg_enforce_vendor_publication_gate` chặn ghi thẳng `status = 'published'`; `is_vendor_currently_publicly_eligible(UUID)` (Migration `0006`) kiểm tra liên tục 6 điều kiện hậu công bố trên View và toàn bộ 7 chính sách RLS công khai.

---

## 2. Danh Mục Chính Xác 18 Bảng Trong `supabase/migrations/0002` + `0006` + `0007`

| # | Tên bảng vật lý (`public.*`) | Vai trò & Phạm vi truy cập |
| :-: | :--- | :--- |
| 1 | `admin_profiles` | Hồ sơ nhân sự quản trị liên kết `auth_user_id` (Nội bộ — RLS chặn ẩn danh) |
| 2 | `role_assignments` | Phân quyền 6 vai trò (`owner`, `admin`, `editor`, `verifier`, `moderator`, `viewer`) + hỗ trợ `revoked_at` |
| 3 | `food_categories` | Cây danh mục 2 cấp (`6` L1 + `17` L2 = `23` mục từ `0005_seed_taxonomy.sql`; công khai chỉ đọc) |
| 4 | `data_import_batches` | Lịch sử batch nhập dữ liệu lũy đẳng + checksum + `row_errors` (Nội bộ) |
| 5 | `candidate_vendors` | **127 hồ sơ ứng viên nội bộ** (`source_external_id` UNIQUE, `raw_payload` JSONB, `renamed_street_aliases`, `candidate_status`) — **tuyệt đối chặn công khai** |
| 6 | `vendors` | Hồ sơ người bán chính thức sau khi promote từ `candidate_vendors` (chỉ đọc công khai khi đạt `is_vendor_currently_publicly_eligible(id)`) |
| 7 | `vendor_categories` | Quan hệ N:M giữa `vendors` và `food_categories` |
| 8 | `vendor_locations` | Đa điểm bán 1:N + PostGIS `geom`/`expected_area` + anti-`(0,0)` + ràng buộc `verified_point` |
| 9 | `menu_items` | Thực đơn & giá VND + cờ dị ứng fail-closed (`ingredients_complete`, `cross_contact_known`) |
| 10 | `vendor_schedules` | Lịch bán dự kiến theo điểm bán (`location_id`, `weekday_iso`, `start_local`, `end_local`, `Asia/Ho_Chi_Minh`) |
| 11 | `verification_records` | Biên bản khảo sát thực địa + `evidence_storage_paths` + `next_review_due_at` (Nội bộ) |
| 12 | `vendor_consents` | Đồng thuận công bố (`scope_profile`, `scope_location`, `scope_media`, `scope_story`, `expires_at`, `revoked_at`) — **Nội bộ, cấm lộ công khai** |
| 13 | `vendor_media` | Tài sản ảnh phân loại `visibility` (`public_approved`, `internal_survey`, `consent_document`), `rights_verified`, `revoked_at` |
| 14 | `local_stories` | Chuyện góc phố đã biên tập duyệt (`is_approved`) |
| 15 | `community_reports` | Hàng đợi báo cáo cộng đồng (`pending_review`, `severity`, `moderation_reason`) — không tự sửa bảng `vendors` |
| 16 | `exposure_events` | Sự kiện Fair Discovery lũy đẳng tách khóa ngoại theo chế độ (`0006`): `vendor_id` (`production`) XOR `candidate_vendor_id` (`internal_preview`) với partial unique index riêng |
| 17 | `audit_logs` | Nhật ký kiểm toán chỉ ghi thêm (`BEFORE UPDATE OR DELETE` nâng lỗi) |
| 18 | `candidate_location_enrichments` | **Đối chiếu vị trí trực tuyến 127 hồ sơ (`0007`, V4.0):** `original_address`, `normalized_address`, `latitude`/`longitude`, `location_match_level` (`A/B/C/D`), `source_license`, `review_status`, `field_verified = false`, `map_display_allowed`, `navigation_target_type`/`navigation_target`, `external_search_query` — **Nội bộ (RLS chặn ẩn danh), không vượt Publication Gate** |
| 19 | `analytics_sessions` | **Phase 6 (`0008`):** Phiên ẩn danh first-party (`anonymous_session_id` PK, `catalog_mode`, `event_origin`, `device_class`, `viewport_bucket`, `study_id`) — không lưu IP thô, tài khoản công khai hay fingerprint (`D12`) |
| 20 | `analytics_events` | **Phase 6 (`0008`):** Sổ cái 42 sự kiện schema `6.0.0` (`event_id` UNIQUE, `idempotency_key` UNIQUE, `catalog_mode`, `event_origin`, `journey_id`, `vendor_id`, `d11_qualified`, `metadata_json` qua allowlist chống PII) |
| 21 | `analytics_voluntary_feedback` | **Phase 6 (`0008`):** Phản hồi tự nguyện riêng tư theo `D18` (`satisfaction_score 1..5`, `info_accuracy`, tự báo cáo `E3` ghé/mua, không bảng xếp hạng sao công khai) |
| 22 | `ux_research_records` | **Phase 6 (`0008`):** Dữ liệu nghiên cứu UX AB/BA có kiểm soát (`participant_code` ẩn danh, `scenario_id`, `condition`, `order_group`, `duration_sec`, `completion_status`, `consent_confirmed`, `withdrawn_at`) |
| 23 | `fair_discovery_experiments` | **Phase 6 (`0008`):** Kết quả mô phỏng Counterfactual `E1` có thể tái lập (`seed`, `dataset_type`, `dataset_hash`, `mode`, `session_count`, `exposure_assumption`, `config_json`, `results_json`) — **cách ly hoàn toàn khỏi `analytics_events` và `exposure_events`** |

---

## 3. Views, Functions, Triggers & Storage Buckets (`0003`, `0004`, `0006`, `0007`, `0008`)
- **Functions & Triggers (`0003_views_and_functions.sql` + `0006_exposure_fk_and_post_publish_validation.sql`):**
  - `has_admin_role(admin_role[])` (`SECURITY DEFINER`)
  - `has_active_publication_consent(UUID)` (`SECURITY DEFINER`)
  - `is_vendor_currently_publicly_eligible(UUID)` (`SECURITY DEFINER`, `0006`) — **kiểm định liên tục 6 điều kiện hậu công bố**: (1) `status = 'published'`, `blocking_flag = false`, `screening_status = 'clear'`; (2) `expires_at` chưa quá hạn; (3) `has_active_publication_consent(id)` còn hiệu lực; (4) còn tối thiểu 1 `vendor_locations` `is_active = true AND is_public_approved = true`; (5) không có `vendor_media` `public_approved` nào chưa xác minh quyền hoặc đã bị thu hồi; (6) không gắn ứng viên `candidate_status = 'duplicate_review'`.
  - `evaluate_vendor_publication_gate(UUID)` — **10 điều kiện bắt buộc** trước khi chuyển `status = 'published'`.
  - `trg_enforce_vendor_publication_gate` (`BEFORE INSERT OR UPDATE OF status ON public.vendors`) — chặn ghi thẳng `status = 'published'` trái quyền hoặc chưa đạt 10 điều kiện.
  - `public_published_vendors` (View công khai được làm mới trong `0006` dùng `is_vendor_currently_publicly_eligible`), `record_exposure_event()` (chỉ nhận `production`/`demo` với `vendor_id`), `record_internal_preview_exposure_event()` (`0006`, thu hồi quyền từ `PUBLIC`, chỉ cấp `authenticated` + kiểm tra `has_admin_role` với `candidate_vendor_id`), `search_published_locations_in_bounds()`.
- **Storage Buckets (`0004_rls_and_storage_policies.sql`):**
  - `vendor-public-media` (public read, admin write).
  - `vendor-internal-evidence` (private — `owner/admin/verifier`).
  - `vendor-consents` (private — `owner/admin/verifier` đọc; chỉ `owner/admin` ghi/xóa).
- **Demo Location Enrichment & Phase 6 Analytics RLS (`0007`, `0008`):**
  - Bật RLS deny-by-default trên `candidate_location_enrichments` (`0007`) và toàn bộ 5 bảng Phase 6 (`0008`): chỉ nhân sự nội bộ theo RBAC đọc Dashboard/thí nghiệm/nghiên cứu UX; mô phỏng `fair_discovery_experiments` tách biệt khỏi sổ cái hành vi người dùng.

---

## 4. Ghi Chú Tương Thích SQLite ↔ PostgreSQL
1. **Khóa chính & ID:** SQLite staging dùng `TEXT` UUID/ID; PostgreSQL dùng `UUID` chuẩn (`gen_random_uuid()`), giữ mã gốc `bt-001`..`bt-127` trong cột `candidate_vendors.source_external_id`.
2. **ĐÃ ĐÓNG (P1 — Migration `0006`):** `exposure_events` tách hoàn toàn exposure `internal_preview` khỏi `production` bằng XOR FK và 2 partial unique index.
3. **ĐÃ ĐÓNG (P1 — Migration `0006` + Backend Runtime):** Cả `public_published_vendors`, 7 chính sách RLS đọc công khai và hai tầng backend (`server/db-store.ts`, `server/supabase-data-provider.ts`) áp dụng nhất quán `is_vendor_currently_publicly_eligible`.
4. **V4.0 → V4.1 (`0007` — SQLite Active / PostgreSQL Ready):** Bảng `candidate_location_enrichments` hoạt động thực tế trên SQLite với `127/127` bản ghi đã kiểm định (`1` A, `2` B1, `67` B2, `52` C, `5` D; **`55` pin OSM trên `30` tọa độ riêng / `9` mốc chung**; `0` `field_verified`).
5. **V4.2 (`0008` — Phase 6 SQLite Active / PostgreSQL Mirror Ready):** 5 bảng Phase 6 (`analytics_sessions`, `analytics_events`, `analytics_voluntary_feedback`, `ux_research_records`, `fair_discovery_experiments`) đang vận hành thực tế trên SQLite (`server/db-store.ts`) kèm bản chiếu PostgreSQL tương thích `supabase/migrations/0008_phase6_analytics_and_research.sql` (không chạy remote Supabase migration trong phạm vi Demo).

