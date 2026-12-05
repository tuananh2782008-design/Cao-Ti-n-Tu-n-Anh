# LOCATION_ENRICHMENT_SPEC — GÓC ĂN NGON V4.0

**Phạm vi:** Mô hình phân loại 4 cấp độ A/B/C/D, lược đồ bảng mở rộng `candidate_location_enrichments`, quy trình chuẩn hóa địa chỉ Bình Thạnh, kiểm định tọa độ và pipeline đối chiếu cục bộ.

---

## 1. Mô Hình Độ Tin Cậy Vị Trí (Location Confidence Model — 4 Mức A/B/C/D)

Tách biệt hoàn toàn khỏi trường `precision_level` của quy trình khảo sát thực địa (`verified_point`, `verified_area`, `estimated_address`, `expected_area`, `unverified_missing`, `synthetic_demo`). Không sử dụng điểm phần trăm tùy tiện.

| Mức độ (`location_match_level`) | Nhãn hiển thị UI | Điều kiện đối chiếu | Pin MapLibre | Hành động Google Maps |
| :--- | :--- | :--- | :--- | :--- |
| **`level_a_online_matched_venue`** | *Vị trí đối chiếu trực tuyến* | Khớp đồng thời danh tính quán + địa chỉ/số nhà tại Bình Thạnh trên nguồn được phép (OSM ODbL 1.0) | `A·Q` (`map_display_allowed = true`) | **Chỉ đường Google Maps** (`venue_coord_dir` / `venue_place_id_dir`) |
| **`level_b_address_matched`** | *Vị trí địa chỉ tham khảo* | Địa chỉ số nhà + tuyến đường Bình Thạnh hợp lệ đã chuẩn hóa; chưa đủ bằng chứng POI quán. Chỉ ghim pin nếu có OSM address node thật; nếu thiếu node thì `lat = null, lng = null` | `B·ĐC` chỉ khi có OSM node (`3` hồ sơ); không pin cho `66` hồ sơ còn lại | **Chỉ đường đến địa chỉ** (`address_dir` dùng `normalized_address`) |
| **`level_c_landmark_or_area_matched`** | *Khu vực bán tham khảo* | Xác định được mốc công cộng (trường, chợ, ngã tư, chung cư, đầu hẻm) từ OSM ODbL 1.0; phù hợp hàng rong, xe đẩy, hẻm/khu vực | `C·Mốc` (`map_display_allowed = true`, tọa độ của mốc công cộng) | **Chỉ đường đến mốc nhận diện** (`landmark_dir`, ghi rõ đây là mốc nhận diện) |
| **`level_d_unresolved_or_review_required`** | *Chưa xác định vị trí chính xác* | Địa chỉ quá chung (chỉ tên đường), mâu thuẫn 2 số nhà (`"hoặc"`), hoặc hồ sơ `duplicate_review` | Không ghim pin (`map_display_allowed = false`, `lat = null, lng = null`) | **Tìm quán trên Google Maps** (`search_only`) hoặc `unavailable` nếu thiếu dữ liệu |

---

## 2. Lược Đồ Dữ Liệu (`candidate_location_enrichments`)

Triển khai đồng bộ tại **SQLite Local Backend** (`server/db-store.ts`) và **PostgreSQL Migration `0007`** (`supabase/migrations/0007_candidate_location_enrichments.sql`, chỉ chuẩn bị tương thích, chưa chạy remote):

- **Khóa & Địa chỉ:** `vendor_id` (UNIQUE FK tham chiếu `candidate_vendors.source_external_id`), `original_address` (bảo toàn nguyên văn từ JSON nguồn), `normalized_address`.
- **Tọa độ & Ràng buộc toàn vẹn:** `latitude`, `longitude` (nullable; CHECK đồng bộ cả hai cùng có hoặc cùng null; chống `(0,0)` `NOT (abs(lat) < 0.05 AND abs(lng) < 0.05)`; biên Bình Thạnh `lat ∈ [10.775, 10.848]`, `lng ∈ [106.678, 106.742]`).
- **Nguồn & Giấy phép:** `location_match_level`, `geocoding_provider`, `location_source_type`, `location_source_url`, `source_license` (`ODbL-1.0 | public_official | manual_internal | none`), `matched_at`, `last_checked_at`.
- **Kiểm duyệt & Tách biệt Thực địa:** `review_status` (`auto_matched | confirmed | needs_review | unresolved | revoked`), `review_notes`, `field_verified` (CHECK `field_verified = false` trong Demo Enrichment), `map_display_allowed` (CHECK nếu `true` thì phải có tọa độ + `source_license = 'ODbL-1.0'`), `coordinate_rejected_reason`.
- **Điều hướng:** `navigation_target_type` (`venue_coord_dir | venue_place_id_dir | address_dir | landmark_dir | search_only | unavailable`), `navigation_target`, `landmark_label`, `google_place_id` (chỉ lưu khi có nguồn hợp lệ, hiện tại `0` bản ghi), `external_search_query`.

---

## 3. Quy Trình Pipeline (`server/location-enrichment-pipeline.ts` & `scripts/run-location-enrichment.ts`)

1. **Đọc 127 hồ sơ từ SQLite `candidate_vendors`** (tuyệt đối không sửa `data/demo/binh_thanh_places.json`).
2. **Đọc kho OSM ODbL 1.0 cục bộ** (`data/.local_backend/osm_bt_*.json`) — không gọi Nominatim/Geocoding API từ trình duyệt hay mỗi lần reload.
3. **Chuẩn hóa địa chỉ thông minh Bình Thạnh:** giữ nguyên `original_address`, mở rộng tên đường cũ/mới có căn cứ (`D1 ↔ Nguyễn Văn Thương`, `D2 ↔ Nguyễn Gia Trí`, `D3 ↔ Võ Oanh`), từ viết tắt (`XVNT`, `UVK`, `ĐBP`), **tách biệt `Đường D5` với mốc `FTU CSII`**, phát hiện đa địa chỉ (`"hoặc"`), hẻm (`/`), xe đẩy/hàng rong.
4. **Kiểm định tọa độ (`validateEnrichmentCoordinate`):**
   - Chặn `null`, `NaN`, `(0,0)`, tọa độ đảo `(lng, lat)`, tọa độ ngoài vùng Bình Thạnh, tọa độ thiếu `sourceUrl` hoặc thiếu `sourceLicense === 'ODbL-1.0'`, và chặn dùng tâm FTU (`10.8068, 106.7155`) cho quán chưa xác định.
5. **Đối chiếu 4 bước chặt chẽ:**
   - Hồ sơ `duplicate_review` (`bt-035`) hoặc có 2 địa chỉ mâu thuẫn (`bt-095`, `bt-102`) → lập tức phân vào **Level D (`needs_review`)**.
   - Khớp cả tên quán (so khớp chuẩn hóa không dấu + token có ý nghĩa) VÀ địa chỉ/tuyến đường với OSM POI → **Level A**.
   - Địa chỉ có số nhà rõ ràng: nếu khớp OSM address node (số nhà + đường) → **Level B (có pin `B·ĐC`)**; nếu chưa có OSM node → **Level B (chỉ chuẩn hóa địa chỉ, `lat=null, lng=null`, không bịa pin)**.
   - Khớp mốc công cộng hoặc đầu hẻm có thật trong kho OSM (VD: Cổng FTU CSII, Ngã tư Hàng Xanh, Chợ Bà Chiểu, Landmark 81, Đầu hẻm 69 Đặng Thùy Trâm...) → **Level C (pin mốc `C·Mốc`)**.
   - Còn lại (chỉ có tên đường chung chung như `bt-034`, `bt-051`) → **Level D (`unresolved`)**.
6. **Lũy đẳng & Hỗ trợ bảo toàn chỉnh sửa thủ công:** `runLocationEnrichmentPipeline({ dryRun, preserveManualEdits })` cho phép chạy khô (dry-run), chạy lại lũy đẳng không tạo trùng, bảo toàn các bản ghi quản trị viên đã xác nhận/thu hồi, và xuất snapshot kiểm toán `data/.local_backend/location_enrichment_audit_snapshot.json`.

---

## 4. API & Phân Quyền Quản Trị (RBAC + Audit Logs)

- `GET /api/admin/locations` (`manage_locations` / mọi vai trò nội bộ đọc được; `Cache-Control: no-store`): trả toàn bộ 127 bản ghi + thống kê đối soát `summary`.
- `POST /api/admin/locations/run-enrichment` (`owner`, `admin`, `editor`, `verifier`): chạy pipeline dry-run hoặc ghi SQLite + ghi `audit_logs`.
- `PATCH /api/admin/locations/:vendorId` (`owner`, `admin`, `editor`, `verifier`; `viewer` nhận `403`): cập nhật địa chỉ chuẩn hóa, tọa độ hợp lệ, xác nhận đối chiếu (`confirm`), hoặc **thu hồi tọa độ sai (`revokeCoordinates: true`)**; từ chối `400` với `fieldVerified=true`, `(0,0)`, ngoài Bình Thạnh, hoặc tọa độ thiếu giấy phép. Mọi thay đổi đều ghi vào bảng bất biến `audit_logs`.
