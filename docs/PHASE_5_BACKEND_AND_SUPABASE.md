# GÓC ĂN NGON — PHASE 5 BACKEND, SUPABASE, ADMIN & GATE 5.1 HANDOFF

**Ngày cập nhật:** 2026-11-30 (Gate 5.1 V3.6 Resume — `D37`)  
**Trạng thái Gate 5.1:** `LOCAL BACKEND READY — REMOTE SUPABASE BLOCKED` *(Preflight V3.6 Resume xác nhận 4 biến `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`, `DATABASE_URL` vẫn `MISSING` trong container `process.env`; tuy nhiên cả 3 blocker kiến trúc P0/P1 đã được đóng hoàn chỉnh bằng `server/supabase-data-provider.ts`, Migration `0006`, kiểm định hậu công bố 6 điều kiện và bộ kiểm thử RLS 8 ngữ cảnh. Ma trận nguyên văn C5-01..C5-26: **`12 PASS / 8 PARTIAL / 6 BLOCKED`**; `75/75` automated tests PASS).*  
**Tài liệu bổ trợ:** Xem `docs/PHASE_5_COMPLETION_REPORT.md` (Ma trận nguyên văn C5-01..C5-26, ánh xạ tài liệu nguồn Section 4, đối soát 127 ID) và `docs/SUPABASE_AND_OPERATIONS_GUIDE.md` (Hướng dẫn thiết lập Supabase, chạy script nhập/kiểm thử RLS từ xa, backup/restore & quy trình Pilot/Kill-Switch).  
**Cấu hình hiện hành:** `APP_DATA_MODE=demo` · `ENABLE_REAL_PILOT=false` · `PILOT_KILL_SWITCH=false` · `schemaVersion = phase5-v3.6` · `Published DB = 0` · `verified_point GPS = 0` · `Candidate DB (nội bộ) = 127` (`126 candidate` + `1 duplicate_review`) · `Synthetic Demo Catalog = 18` · `Map Demo Fixtures = 16`.

---

## 1. Cấu hình Supabase & Chính sách Free Plan (Xác minh nguồn chính thức 2026)

### 1.1 Hạn mức Supabase Free Plan (đã đối chiếu tài liệu chính thức)
- **Chi phí:** $0/tháng (không phải bảo đảm miễn phí vĩnh viễn; cần theo dõi khi mở rộng).
- **Database:** 500 MB dung lượng lưu trữ (Shared CPU, ~500 MB RAM).
- **Băng thông (Egress):** 5 GB Database egress + 5 GB Cached egress / tháng.
- **Storage:** 1 GB dung lượng tệp.
- **Auth:** 50,000 Monthly Active Users (MAUs).
- **Giới hạn vận hành quan trọng cần lưu ý:**
  - Tối đa 2 project đang hoạt động.
  - **Tự động tạm dừng (auto-pause) sau 7 ngày không có lưu lượng** (không phù hợp nếu bỏ quên không giữ nhịp kiểm tra định kỳ).
  - **Không có backup tự động trên Free Plan** → Bắt buộc vận hành quy trình xuất backup thủ công + `pg_dump` định kỳ (Mục 6).
  - Log retention chỉ giữ 1 ngày.

### 1.2 Mô hình khóa API hiện đại của Supabase
- `SUPABASE_URL`: URL dự án (`https://<project-ref>.supabase.co`).
- `SUPABASE_PUBLISHABLE_KEY` (`sb_publishable_...`, thay thế `anon` cũ): Chỉ dùng với RLS chặt, không cấp quyền truy cập bảng nội bộ.
- `SUPABASE_SECRET_KEY` (`sb_secret_...`, thay thế `service_role` cũ): **Tuyệt đối chỉ dùng phía server (`server/supabase-adapter.ts`)**, không bao giờ gắn tiền tố `VITE_`, không commit vào git, không gửi qua chat.
- `DATABASE_URL`: Kết nối PostgreSQL trực tiếp để chạy migration (`supabase/migrations/0001–0005*.sql`).

### 1.3 Trạng thái kết nối thực tế hiện tại & Runtime Data Provider (`V3.6 Resume`)
- Kiểm tra runtime (`GET /api/health`): `supabaseConfigured: false`, `backendDriver: "local_sqlite_staging"`, `runtimeDataProviderActive: "local_sqlite_staging"`, `schemaVersion: "phase5-v3.6"`.
- **Kiến trúc Runtime Supabase CRUD Data Provider (`server/supabase-data-provider.ts`):** Toàn bộ 12 miền nghiệp vụ trong `server/api-routes.ts` đã hỗ trợ định tuyến tự động sang `SupabasePhase5DataProvider` (`@supabase/supabase-js`) ngay khi đủ biến môi trường Supabase Staging. Khi Supabase là backend chính mà xảy ra sự cố kết nối/truy vấn, API trả `503 DATABASE_UNAVAILABLE` và **tuyệt đối không ghi âm thầm vào SQLite cục bộ**.

---

## 2. Bộ Migration PostgreSQL + PostGIS + RLS (`supabase/migrations/0001–0006`)

| Tệp migration | Nội dung chính | Bảo chứng toàn vẹn |
| :--- | :--- | :--- |
| `0001_extensions_and_enums.sql` | `pgcrypto`, `postgis`, 9 domain enums | Idempotent (`IF NOT EXISTS` / guarded enum blocks) |
| `0002_core_schema.sql` | 17 bảng chuẩn hóa (`admin_profiles`, `role_assignments`, `food_categories`, `data_import_batches`, `candidate_vendors`, `vendors`, `vendor_categories`, `vendor_locations`, `menu_items`, `vendor_schedules`, `verification_records`, `vendor_consents`, `vendor_media`, `local_stories`, `community_reports`, `exposure_events`, `audit_logs`) | FK, CHECK giá `>= 0`, WGS84 bounds, **anti-`(0,0)`**, `verified_point` bắt buộc `verified_at` & `verification_source`, PostGIS `geography(Point/Polygon, 4326)` + GIST index + auto-sync trigger, `audit_logs` trigger chặn UPDATE/DELETE |
| `0003_views_and_functions.sql` | `has_admin_role()`, `has_active_publication_consent()`, `evaluate_vendor_publication_gate()` (10 tiêu chí), `trg_enforce_vendor_publication_gate`, `public_published_vendors`, `record_exposure_event()`, `search_published_locations_in_bounds()` | Thực thi 10 điều kiện Publication Gate + chặn bypass `status='published'` tại tầng DB & idempotency Fair Discovery |
| `0004_rls_and_storage_policies.sql` | Deny-by-default RLS lũy đẳng (`DROP POLICY IF EXISTS`) trên cả 17 bảng + 3 Storage buckets (`vendor-public-media` công khai; `vendor-internal-evidence` & `vendor-consents` riêng tư tách quyền) | Người dùng ẩn danh bị chặn hoàn toàn khỏi Candidate DB, consents, verifications, reports, audit logs, admin profiles |
| `0005_seed_taxonomy.sql` | 6 danh mục Cấp 1 + 17 danh mục con Cấp 2 chính xác theo Business Rules | Idempotent (`ON CONFLICT DO UPDATE`) |
| `0006_exposure_fk_and_post_publish_validation.sql` | Tách khóa ngoại `exposure_events` (`vendor_id` XOR `candidate_vendor_id` + 2 partial unique index + RPC `record_internal_preview_exposure_event`); hàm `is_vendor_currently_publicly_eligible(UUID)` (6 điều kiện hậu công bố) + làm mới View `public_published_vendors` và 7 chính sách RLS đọc công khai | Tách biệt hoàn toàn exposure Internal Preview vs Production; thu hồi điều kiện sau công bố phản ánh tức thì ở cả SQL View/RLS và Backend |

---

## 3. Pipeline Làm Sạch & Nhập Candidate DB (`server/data-import-pipeline.ts`)

- **Nguồn gốc:** `data/demo/binh_thanh_places.json` (**127 bản ghi** — **nguyên vẹn, không sửa/xóa**).
- **Kết quả kiểm thử thực tế:**
  - Tổng số dòng nguồn: **127** · Hợp lệ: **127** · Bị từ chối: **0**.
  - **Tách rạch ròi tên đường:**
    - Đường đổi tên thực sự (`D1 ↔ Nguyễn Văn Thương`, `D2 ↔ Nguyễn Gia Trí`, `D3 ↔ Võ Oanh`): **chính xác 19 / 127 bản ghi** (dùng word-boundary matching nên số nhà như `12/d1` trên đường D5 không bị nhận nhầm; **Đường D5 không đổi tên** và có **0** bản ghi D5 thuần bị gắn nhầm).
    - Chữ viết tắt (`XVNT`, `UVK`, `ĐBP`, ...) và mốc công cộng (`FTU CSII`, `Hàng Xanh`, `Chợ Bà Chiểu`): tách cột riêng.
  - **Phát hiện trùng lặp ứng viên:** Gắn cờ `duplicate_review` để con người rà soát (**1** trường hợp nghi trùng tên chuẩn hóa) — **tuyệt đối không tự gộp chi nhánh**.
  - **Tính lũy đẳng (Idempotent):** Chạy lại import trên cùng 127 bản ghi ghi nhận `0` thêm mới, `127` bỏ qua an toàn.
  - **Tự động công bố:** **0** tự xác minh, **0** tự công bố, **0** tọa độ GPS bịa đặt.

---

## 4. Tách Bạch Candidate DB & Hợp Đồng API (`server/api-routes.ts`)

### 4.1 Đảm bảo 0 byte Candidate DB trong Frontend Bundle
- `vite.config.ts`: Plugin `exclude-candidate-db-from-client-bundle` thay thế `binh_thanh_places.json` bằng `export default []` trong **mọi** build frontend (Demo, Staging, Production), đồng thời dọn sạch tệp nguồn thô (`DATABASE___N_NGON_*`, `Paste_*`) khỏi `dist/assets/aistudio/` mà không chạm tới `public/` hay `data/`.
- `server.ts`: Trả `403 FORBIDDEN_STATIC_ACCESS` cho mọi truy cập tĩnh tới `binh_thanh_places`, `DATABASE___N_NGON`, `.local_backend`, `.sqlite` và toàn bộ `/data/*` trên bản Production.
- Kết quả audit thực tế: **`0`** khớp chuỗi Candidate DB trong Demo `dist/` và **`0`** khớp trong Production `dist/`.

### 4.2 Danh mục API chính
- **Public (không cần đăng nhập, chỉ safe projection):**
  - `GET /api/health`
  - `GET /api/public/vendors` & `GET /api/public/vendors/:slug` (Demo Mode trả 18 Synthetic Demo Fixtures; slug của Candidate DB luôn trả `404`)
  - `POST /api/public/exposure` (idempotent theo `(session_id, vendor_id, mode, event_type)`) & `GET /api/public/exposure/summary`
  - `POST /api/public/reports` (rate-limit 15 req/phút/IP; luôn vào hàng đợi `pending_review`, không bao giờ tự sửa địa chỉ/giá chính thức)
- **Admin (bắt buộc Bearer Token trong bộ nhớ RAM + kiểm tra ma trận RBAC 6 vai trò):**
  - `GET /api/admin/auth/status`, `POST /api/admin/auth/bootstrap` (tự khóa ngay sau khi tạo Product Owner đầu tiên), `POST /api/admin/auth/login`, `POST /api/admin/auth/logout`, `GET /api/admin/auth/me`
  - `GET /api/admin/overview` (kèm kiểm tra `PILOT_BLOCKED` & trạng thái Supabase trung thực)
  - `GET /api/admin/candidates`, `POST /api/admin/candidates/:id/promote`, `POST /api/admin/imports/run` (`dryRun` / `execute`)
  - `GET /api/admin/vendors`, `POST /api/admin/vendors/:id/locations`, `PATCH /api/admin/vendors/:id/locations/:locationId` (vô hiệu hóa/kích hoạt điểm bán hậu công bố), `POST /api/admin/vendors/:id/menus`, `POST /api/admin/vendors/:id/schedules`, `POST /api/admin/vendors/:id/media`, `PATCH /api/admin/vendors/:id/media/:mediaId/revoke` (thu hồi quyền ảnh), `POST /api/admin/vendors/:id/verify`, `POST /api/admin/vendors/:id/consents`, `PATCH /api/admin/vendors/:id/consents/:consentId/revoke` (thu hồi đồng thuận), `POST /api/admin/vendors/:id/publish` (**Backend Publication Gate trả `422` nếu thiếu bất kỳ điều kiện nào**), `POST /api/admin/vendors/:id/unpublish`
  - `GET /api/admin/reports`, `PATCH /api/admin/reports/:id` (kiểm duyệt; báo cáo khẩn cấp hỗ trợ hạ ẩn phòng ngừa ngay)
  - `GET /api/admin/audit-logs`, `GET /api/admin/users`, `POST /api/admin/users`, `PATCH /api/admin/users/:id/role` (chặn tự nâng quyền / hạ quyền Owner cuối cùng), `GET /api/admin/backup/export`, `POST /api/admin/backup/snapshot`.
  - **Kiểm thử RLS sống (`scripts/supabase-verify-rls.ts`):** Bao phủ đủ 8 ngữ cảnh (`anonymous`, `authenticated_non_admin`, `viewer`, `editor`, `verifier`, `moderator`, `admin`, `owner`), views, RPCs, 3 Storage buckets, thu hồi vai trò, chống nâng quyền, trigger Publication Gate, thu hồi hậu công bố và dọn dẹp dữ liệu kiểm thử trong khối `finally`.

---

## 5. Xác Thực, Phân Quyền RBAC 6 Vai Trò & Bảo Mật

| Vai trò | Candidate DB / Import | Xác minh thực địa & Vị trí | Công bố / Hạ ẩn | Kiểm duyệt báo cáo | Audit Logs | Quản lý User & Backup |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| `owner` | Xem & Import | Có | Có | Có | Có | Có |
| `admin` | Xem & Import | Có | Có | Có | Có | Quản lý vai trò thấp hơn |
| `editor` | Xem & Promote | Sửa nháp | Không | Không | Xem | Không |
| `verifier` | Xem | Xác minh thực địa & GPS | Không | Không | Xem | Không |
| `moderator` | Xem | Không | Hạ ẩn khẩn cấp | Duyệt / Đóng | Xem | Không |
| `viewer` | Chỉ đọc | Không | Không | Chỉ đọc | Xem | Không |

- Mật khẩu quản trị được băm bằng **`scrypt`** với salt ngẫu nhiên 16 byte và so sánh hằng thời gian (`crypto.timingSafeEqual`).
- Token phiên quản trị ký HMAC-SHA256, hỗ trợ thu hồi ngay khi đăng xuất, và **chỉ giữ trong React memory** (không lưu `localStorage`/`sessionStorage`).

---

## 6. Kết Quả Đóng 4 Hạng Mục Tồn Đọng Gate 4.2 (`D30`)

1. **Chồng lấn `Map Legend` vs `Quick Preview` tại `1280px`:** Đã xử lý triệt để bằng cơ chế đóng loại trừ lẫn nhau trong `InteractiveMapLibreView.tsx` + bỏ mã `"D14"` khỏi nút hiển thị cho sinh viên. Xác minh trực tiếp trên Chromium `1280×800` (`0px` chồng lấn).
2. **Tách hoàn toàn 127 Candidate DB khỏi frontend bundle:** Đã hoàn tất cho cả Demo & Production (`0` khớp trong cả hai bundle `dist/`).
3. **Kiểm thử hiệu năng bản Production (`dist/`) trên Mobile `390×844` (`4x CPU + Slow 4G`):**
   - Trong quá trình kiểm thử production thật đã phát hiện và khắc phục lỗi **MapLibre GL JS v6 `Worker failed to load`** trên bundle production bằng `import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'` + `maplibregl.setWorkerUrl()`.
   - **Số đo thực tế (`NODE_ENV=production`, Chromium `390×844`, `0` lỗi console):**
     - Production không giới hạn mạng (`default` 16 điểm/vùng): `DCL 1,290 ms` · **`Map Ready 2,031 ms`** · **`59 FPS`** · `Heap 28 MB`.
     - Production **`4x CPU + Slow 4G`** (`default` 16 điểm/vùng): `DCL 983 ms` · **`Map Ready 2,753 ms`** · **`52 FPS`** · `Heap 28 MB` *(nhanh gấp ~9,7 lần so với ~26,7s trên Vite dev server tại Gate 4.2)*.
     - Production **`4x CPU + Slow 4G`** (`300` điểm gom cụm): `DCL 1,056 ms` · **`Map Ready 2,844 ms`** · **`50 FPS`** · `Heap 28 MB`.
   - **Dung lượng bundle sản xuất đo thực tế:** `index.js` `2,735 KB` raw / `596 KB` gzip · `maplibre-gl-worker.mjs` `557 KB` raw / `159 KB` gzip · `index.css` `155 KB` raw / `23 KB` gzip *(ghi chú cho Phase 6: có thể tách lazy-chunk cho MapLibre và `/admin` để giảm thêm thời gian tải lạnh lần đầu)*.
4. **Duy trì cơ chế fallback khi OpenFreeMap lỗi:** `MapEngineAdapter` + danh sách đồng bộ + sơ đồ SVG 8 cụm đường tiếp tục hoạt động độc lập.

---

## 7. Kế Hoạch Backup, Khôi Phục & Kích Hoạt Real Pilot

- **Backup:** Vì Supabase Free Plan không có backup tự động, vận hành 2 lớp: (1) nút **Xuất Backup JSON** đã khử thông tin nhạy cảm ngay trong `/admin` (yêu cầu quyền `owner`/`admin`); (2) chạy `pg_dump --format=custom --no-owner` hàng tuần bằng lịch nội bộ sau khi kết nối Supabase thật và kiểm thử restore sang schema tạm tối thiểu mỗi tháng 1 lần.
- **Điều kiện kích hoạt Real Pilot (7 điều kiện bắt buộc cho Google Maps & Pilot):**
  1. `APP_DATA_MODE=production` & `ENABLE_REAL_PILOT=true` & `PILOT_KILL_SWITCH=false`.
  2. Đã kết nối Supabase PostgreSQL/PostGIS thật, áp dụng đủ `0001–0005` và kiểm thử RLS thành công.
  3. Hồ sơ không phải dữ liệu mô phỏng (`is_demo = false`), đạt `status = 'published'`.
  4. Có `vendor_verifications` hợp lệ chưa hết hạn (khung 7 ngày freshness theo D04).
  5. Có `vendor_consents` đồng thuận hợp lệ chưa thu hồi (`scope_profile` & `scope_location`).
  6. `precision_level = 'verified_point'` với tọa độ WGS84 hợp lệ, khác `(0,0)`, có bằng chứng thực địa.
  7. Không có cờ khóa khẩn cấp (`blocking_flag = false`) hoặc trạng thái tạm ngưng.
- **Rollback khẩn cấp:** Đặt `PILOT_KILL_SWITCH=true` (hoặc `ENABLE_REAL_PILOT=false`, `APP_DATA_MODE=demo`) để lập tức khóa điều hướng thật và quay về trạng thái an toàn.

---

## 8. Internal Preview Mode — Trải Nghiệm Nội Bộ Trên 127 Hồ Sơ Ứng Viên (`D34`)

Theo phê duyệt của Product Owner (`D34`), hệ thống hỗ trợ **3 chế độ độc lập**:

| Chế độ | Đối tượng | Dữ liệu hiển thị | Kiểm soát truy cập | Trạng thái mặc định |
| :--- | :--- | :--- | :--- | :--- |
| **1. Public Demo Mode** | Toàn bộ người dùng ẩn danh / công khai | `18` địa điểm mô phỏng (`SYNTHETIC_DEMO_PLACES`) | Công khai — **0** dữ liệu Candidate DB | **Đang hoạt động mặc định** |
| **2. Internal Preview Mode** | Product Owner & thành viên team được cấp quyền | `127` hồ sơ ứng viên (`candidate_vendors`, chưa xác minh) | Bắt buộc Bearer token quản trị + quyền `use_internal_preview` + bật trạng thái phiên phía server (`POST /api/admin/internal-preview/mode`) | Tắt mặc định (bật từng phiên tại `/admin`) |
| **3. Real Pilot Mode** | Người dùng thật khi đạt đủ Pilot Gate | Chỉ hồ sơ đã xác minh thực địa & đủ 8 bước Publication Gate | `APP_DATA_MODE=production` & `ENABLE_REAL_PILOT=true` & `PILOT_KILL_SWITCH=false` | **Đang khóa (`false`)** |

### Bảo chứng an toàn & tách biệt dữ liệu
- **Không dùng feature flag frontend làm lớp bảo vệ duy nhất:** Mọi yêu cầu `GET /api/internal-preview/vendors`, `GET /api/internal-preview/vendors/:slug`, `POST /api/admin/internal-preview/mode` đều bị từ chối `401` nếu ẩn danh và `403` nếu phiên chưa bật chế độ nội bộ trên máy chủ.
- **Không đưa Candidate DB quay lại bundle frontend:** Cả bản build Demo và Production (`dist/`) vẫn giữ **0 bản ghi** Candidate DB; 127 hồ sơ chỉ được cấp động qua API đã xác thực và chỉ lưu tạm trong React memory (không lưu token hay Candidate DB vào `localStorage`/`sessionStorage`).
- **Thông báo bắt buộc toàn trang:** `"Chế độ xem nội bộ — Thông tin hàng quán đang được xác minh."`
- **Không bịa dữ liệu & giữ nguyên D14:** 127 hồ sơ giữ nguyên `verified = false`, `published = false`, `0` tọa độ GPS xác minh, không tạo pin giả trên MapLibre (hiển thị đầy đủ trong danh sách, Smart Local Search, sơ đồ 8 cụm đường SVG và hồ sơ quán), nút chỉ đường Google Maps vẫn khóa.
- **Tách biệt hoàn toàn dữ liệu phơi bày Fair Discovery:** Sự kiện exposure trong Internal Preview được cô lập vào adapter bộ nhớ riêng phía client và `data_mode = 'internal_preview'` phía server — không bao giờ trộn vào Public Demo hay Real Pilot.

