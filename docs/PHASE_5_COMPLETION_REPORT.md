# GÓC ĂN NGON — BÁO CÁO NGHIỆM THU PHASE 5 & KIỂM ĐỊNH GATE 5.1 (V3.6 RESUME)

**Ngày kiểm định:** 2026-11-30 (Gate 5.1 V3.6 Resume — `D37`)  
**Phán quyết Gate 5.1:** **`LOCAL BACKEND READY — REMOTE SUPABASE BLOCKED`**  
**Trạng thái Real Pilot (Section 27):** **`PILOT BLOCKED BY REMOTE SUPABASE & FIELD VERIFICATION`** *(toàn bộ 3 blocker kiến trúc P0/P1 đã được đóng hoàn chỉnh bằng mã nguồn, Migration `0006` và `75/75` bài test; duy nhất blocker môi trường ngoài là 4 biến Supabase Staging chưa được truyền vào `process.env` của container preview)*  
**Cấu hình hiện hành:** `APP_DATA_MODE=demo` · `ENABLE_REAL_PILOT=false` · `PILOT_KILL_SWITCH=false` · `schemaVersion = phase5-v3.6` · `Candidate DB = 127` (`126 candidate`, `1 duplicate_review`) · `Published DB = 0` · `verified_point GPS = 0` · `Synthetic Demo = 18` · `Map Demo Fixtures = 16`.

---

## 1. Kiểm Tra Môi Trường Chuyên Sâu (Environment Preflight — Section 2)

| Biến môi trường | Trạng thái trong `process.env` & `/proc/562/environ` | Tác vụ phụ thuộc |
| :--- | :---: | :--- |
| `SUPABASE_URL` | **`MISSING`** | Kết nối API Supabase, `SupabasePhase5DataProvider`, 4-state Health Check (`state_d`), Import/RLS CLI |
| `SUPABASE_PUBLISHABLE_KEY` | **`MISSING`** | Public RLS client & kiểm thử 8 ngữ cảnh `scripts/supabase-verify-rls.ts` |
| `SUPABASE_SECRET_KEY` | **`MISSING`** | Server admin client (`SupabasePhase5DataProvider`) & `scripts/supabase-import-and-reconcile.ts` |
| `DATABASE_URL` | **`MISSING`** | Áp dụng SQL migrations `0001–0006`, truy vấn schema PostgreSQL/PostGIS & `pg_dump` |
| `APP_DATA_MODE` | Chưa đặt *(mặc định `demo`)* | Kiểm soát chế độ công khai |
| `ENABLE_REAL_PILOT` | Chưa đặt *(mặc định `false`)* | Khóa Real Pilot |
| `PILOT_KILL_SWITCH` | Chưa đặt *(mặc định `false`)* | Khóa khẩn cấp Pilot |

- **Chẩn đoán nguyên nhân truyền biến môi trường (Forensic Proof, không in bất kỳ giá trị secret nào):**
  - `server.ts` dòng 1 đã gọi `import 'dotenv/config'`; workspace `/app/applet` không có tệp `.env` hoặc `.env.local`.
  - Đã gọi `restart_dev_server` và kiểm tra trực tiếp danh sách tên khóa môi trường của tiến trình dev server (`/proc/562/environ`): container preview AI Studio chỉ gắn các khóa nền tảng (`PORT`, `NODE_ENV`, `APP_URL`, `DISABLE_HMR`, v.v.) và **không tự mount biến Supabase Staging từ bên ngoài vào container**.
  - `GET /api/health` trên port `3000` trả trung thực: `healthState: "state_a_local_sqlite_staging"`, `supabaseConfigured: false`, `supabaseConnected: false`, `backendDriver: "local_sqlite_staging"`, `runtimeDataProviderActive: "local_sqlite_staging"`, `schemaVersion: "phase5-v3.6"`, `remoteConnectionReadiness: "REMOTE_SUPABASE_NOT_CONFIGURED"` (0 rò rỉ bí mật).

---

## 2. Đóng Hoàn Chỉnh 3 Blocker Kiến Trúc Từ V3.6 (Section 3)

| Hạng mục | Mức độ | Giải pháp đã triển khai & xác minh |
| :--- | :---: | :--- |
| **1. Runtime Supabase CRUD Data Provider** | **P0 — ĐÃ ĐÓNG (Code & Contract)** | Xây dựng `server/supabase-data-provider.ts` (`SupabasePhase5DataProvider`) dùng `@supabase/supabase-js` bao phủ toàn bộ 12 miền nghiệp vụ (`Candidate DB`, `Internal Preview`, `Vendors`, `Locations`, `Menus`, `Schedules`, `Verifications`, `Consents`, `Media`, `Community Reports`, `Exposure Events`, `Audit Logs / Overview / Backup`) và nối vào `server/api-routes.ts` + `server.ts`. Khi Supabase là backend chính mà gặp lỗi, trả `503 DATABASE_UNAVAILABLE` và **tuyệt đối không ghi âm thầm sang SQLite** (đã xác minh bằng Unit/Contract tests #17–#18). |
| **2. Tách khóa ngoại `exposure_events` cho Internal Preview** | **P1 — ĐÃ ĐÓNG (SQL & Code)** | Bổ sung `supabase/migrations/0006_exposure_fk_and_post_publish_validation.sql` (cộng thêm, không sửa phá hủy `0001–0005`): cho phép `vendor_id` nullable, thêm `candidate_vendor_id UUID REFERENCES public.candidate_vendors(id) ON DELETE RESTRICT`, ràng buộc XOR `chk_exposure_target_by_mode`, 2 partial unique index (`uq_exposure_events_vendor_target`, `uq_exposure_events_candidate_target`) và RPC nội bộ `record_internal_preview_exposure_event()` (thu hồi `PUBLIC`, chỉ cấp `authenticated` + `has_admin_role`). |
| **3. Kiểm định liên tục 6 điều kiện hậu công bố (Post-Publication Continuous Validation)** | **P1 — ĐÃ ĐÓNG (SQL & Local Runtime)** | Tạo hàm `is_vendor_currently_publicly_eligible(UUID)` trong Migration `0006`, làm mới View `public_published_vendors` và 7 chính sách RLS đọc công khai; đồng bộ hàm kiểm định tương đương trong `server/db-store.ts`, `server/supabase-data-provider.ts`, `server/api-routes.ts`; bổ sung 3 API quản trị thu hồi/vô hiệu hóa (`PATCH /api/admin/vendors/:id/locations/:locationId`, `PATCH /api/admin/vendors/:id/consents/:consentId/revoke`, `PATCH /api/admin/vendors/:id/media/:mediaId/revoke`). Đã kiểm thử tích hợp cục bộ đủ cả 6 tình huống (Test #16). |
| **4. Bộ kiểm thử sống RLS 8 ngữ cảnh** | **P1 — ĐÃ MỞ RỘNG (Chờ Remote Env)** | Mở rộng `scripts/supabase-verify-rls.ts` bao phủ đủ **8 ngữ cảnh bảo mật** (`anonymous`, `authenticated_non_admin`, `viewer`, `editor`, `verifier`, `moderator`, `admin`, `owner`) + views + RPCs + 3 Storage buckets + thu hồi vai trò (`revoked_at`) + chống nâng quyền + trigger `trg_enforce_vendor_publication_gate` + thu hồi hậu công bố + dọn sạch dữ liệu kiểm thử trong khối `finally`. Hiện thoát mã `2` (`REMOTE_SUPABASE_NOT_CONFIGURED`) an toàn khi chưa có env. |

---

## 3. Ánh Xạ Truy Xuất Tài Liệu Nguồn (Section 4 — Document Traceability Mapping)

*Thông báo trung thực cho Product Owner: 5 tên tệp độc lập (`BUSINESS_RULES.md`, `API_CONTRACT.md`, `SECURITY.md`, `TRUST_AND_SAFETY.md`, `PILOT_GATE.md`) hiện **chưa tồn tại dưới dạng tệp riêng** trong repository. Không tự tạo tài liệu giả hay bịa quy tắc mới; toàn bộ quy tắc thực thi được ánh xạ chính xác vào tài liệu gốc & mã nguồn hiện có:*

| Tài liệu chuẩn được tham chiếu | Trạng thái tệp độc lập | Tài liệu & mã nguồn đối chiếu thực tế trong repo |
| :--- | :---: | :--- |
| `BUSINESS_RULES.md` | **Chưa có tệp riêng** | `PROJECT_SPEC.md`, `docs/DECISIONS.md` (`D01–D37`), `src/lib/filtering.ts`, `src/lib/fair-discovery.ts`, `src/lib/vendor-profile-model.ts`, `src/lib/map-data-policy.ts` |
| `API_CONTRACT.md` | **Chưa có tệp riêng** | `docs/PHASE_5_BACKEND_AND_SUPABASE.md` (Mục 4 & 8), `server/api-routes.ts`, `server/supabase-data-provider.ts` |
| `SECURITY.md` | **Chưa có tệp riêng** | `docs/PHASE_5_BACKEND_AND_SUPABASE.md` (Mục 4–5), `supabase/migrations/0004_rls_and_storage_policies.sql`, `supabase/migrations/0006_exposure_fk_and_post_publish_validation.sql`, `server/auth-rbac.ts`, `scripts/supabase-verify-rls.ts` |
| `TRUST_AND_SAFETY.md` | **Chưa có tệp riêng** | `PROJECT_SPEC.md`, `docs/DECISIONS.md` (`D04`, `D14`, `D17`, `D18`, `D27`, `D34–D37`), `server/db-store.ts` (10-check Publication Gate & 6-point Post-Publication Validation), `src/lib/map-data-policy.ts` |
| `PILOT_GATE.md` | **Chưa có tệp riêng** | `ACCEPTANCE_CRITERIA.md`, `docs/PHASE_5_COMPLETION_REPORT.md` (Mục 5–6), `docs/SUPABASE_AND_OPERATIONS_GUIDE.md` |

---

## 4. Kiểm Tra Checkpoint, Dữ Liệu Gốc & Phân Tách Kết Quả Kiểm Thử

- **Bản sao lưu nhất quán:** `data/.local_backend/backups/checkpoint_v36_preflight.sqlite` (`327,680` bytes · `PRAGMA integrity_check = ok` · tiền tố SHA-256 `d4a66cd413a41271`).
- **Đối soát SQLite trực tiếp sau V3.6 Resume:** `PRAGMA integrity_check = ok` · `candidate_vendors = 127` (`126 candidate` + `1 duplicate_review`) · `vendors = 0` · `published = 0` · `verified_point = 0` · `Synthetic Demo = 18` · `Map Demo Fixtures = 16`.
- **Phân tách rõ tầng kiểm thử (tuyệt đối không đánh đồng Unit/Contract/Local với Remote PostgreSQL):**
  - **Unit / Contract / Local SQLite Staging Tests:** **`75 / 75 PASS`** (`0` fail) — bao gồm 5 bộ kiểm thử mới của V3.6 Resume (Static SQL Audit Migration `0006`; Local Integration 6 tình huống thu hồi hậu công bố; Unit/Contract In-Memory Spy `SupabasePhase5DataProvider`; Unit/Contract chứng minh không ghi âm thầm SQLite khi Supabase lỗi; Preflight 8 ngữ cảnh `supabase-verify-rls.ts`).
  - **Build & Type Check:** `vite build` **PASS** · `npm run lint` (`tsc --noEmit`) **PASS** (0 lỗi; chưa cài ESLint độc lập).
  - **Bundle Security Audit (`dist/`):** `0` chuỗi Candidate DB (`binh_thanh_places`, `Quán Ốc Vũ`, `Cơm Tấm Phúc Lộc Thọ`), `0` giá trị bí mật (`SERVICE_ROLE`, `DATABASE_URL`, `scrypt$`); chỉ có 1 hằng tên khóa kiểm tra cấu hình trong `src/lib/env-config.ts` (không chứa bất kỳ giá trị secret nào).
  - **Remote PostgreSQL / PostGIS / Live 8-Context RLS / Live Storage Tests:** **`0 / 6` migrations áp dụng từ xa — `BLOCKED`** do 4 biến môi trường Supabase Staging chưa có trong `process.env`.

---

## 5. Ma Trận Nghiệm Thu Nguyên Văn C5-01 Đến C5-26 (Cập Nhật Trung Thực V3.6 Resume)

**Tổng hợp chính xác:** **`12 PASS`** · **`8 PARTIAL`** · **`6 BLOCKED`** · **`0 FAIL`** *(tổng `26/26` tiêu chí — giữ nguyên nguyên tắc tuyệt đối không gắn `PASS` cho bất kỳ tiêu chí nào yêu cầu xác minh sống trên Remote Supabase Staging).*

| ID | Expected Result *(Nguyên văn V3.5)* | Actual Result | Evidence | Environment | Status |
| :--- | :--- | :--- | :--- | :--- | :---: |
| **C5-01** | Source gốc 127 hồ sơ được bảo toàn | Đủ 127 bản ghi gốc (`bt-001`..`bt-127`), không mất/sửa nguồn | `data/demo/binh_thanh_places.json` + kiểm tra SQLite trực tiếp (`127/127`, `126 candidate`, `1 duplicate_review`) | Local Repo + SQLite | **PASS** |
| **C5-02** | Internal Preview truy cập đúng dữ liệu theo quyền | Ẩn danh bị chặn (`401`/`403`); tài khoản có quyền `use_internal_preview` xem đủ 127 ứng viên kèm banner cố định | `server/phase5-backend.test.ts` (`75/75`) + Playwright E2E V3.5 | Local Staging + Browser | **PASS** |
| **C5-03** | Public Demo không rò rỉ Candidate Database | `0` chuỗi Candidate DB trong `dist/`, `/data/*` trả `403`, slug ứng viên trả `404`, `ResultsPage` hết chuỗi cứng `"127"` | Quét `dist/` V3.6 Resume + Playwright `/`, `/results`, `/explore` | Production Build `dist/` + Browser | **PASS** |
| **C5-04** | Supabase được kết nối thực tế | Chưa kết nối được vì 4 biến `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`, `DATABASE_URL` đều `MISSING` trong container | Preflight V3.6 Resume (`/proc/562/environ`) + `GET /api/health` (`state_a_local_sqlite_staging`) | Remote Supabase | **BLOCKED** |
| **C5-05** | Migrations được áp dụng đúng | Đã soạn & kiểm toán tĩnh **6 tệp** `0001–0006*.sql`; **0/6 migration** đã áp dụng lên PostgreSQL từ xa | `supabase/migrations/0001–0006*.sql` + Test #9 & #15 | Remote Supabase | **BLOCKED** |
| **C5-06** | Schema và constraints được kiểm chứng | Local SQLite + Static SQL Audit `0001–0006` (17 bảng, XOR FK `exposure_events`, anti-`(0,0)`, immutable `audit_logs`, continuous 6-point function) đạt; **chưa kiểm chứng sống trên PostgreSQL/PostGIS** | `server/phase5-backend.test.ts` (#2, #9, #15) + `DATABASE_SCHEMA.md` | Local SQLite + Static SQL *(Remote BLOCKED)* | **PARTIAL** |
| **C5-07** | 127 hồ sơ được đối chiếu sau migration | Local JSON ↔ SQLite khớp 127/127 ID; **chưa chạy import & đối soát trên Remote Supabase** | `scripts/supabase-import-and-reconcile.ts` (`REMOTE_SUPABASE_NOT_CONFIGURED`) | Local OK / Remote **BLOCKED** | **BLOCKED** |
| **C5-08** | Import lại không tạo trùng | Đã kiểm chứng lũy đẳng trên Local SQLite (`0` thêm mới, `127` bỏ qua); **chưa chạy lặp trên Remote Supabase** | `server/phase5-backend.test.ts` (#2) + `supabase-import-and-reconcile.ts` | Local SQLite *(Remote BLOCKED)* | **PARTIAL** |
| **C5-09** | Không tự xác minh hoặc công bố người bán | `vendors = 0`, `published = 0`, `verified_point = 0`; pipeline import không bao giờ tự xác minh/công bố | Kiểm tra SQLite trực tiếp + `server/data-import-pipeline.ts` | Local Staging | **PASS** |
| **C5-10** | Data Provider sử dụng đúng nguồn dữ liệu | **ĐÃ ĐÓNG BLOCKER P0 MÃ NGUỒN:** `SupabasePhase5DataProvider` (12 miền CRUD) đã nối vào `server/api-routes.ts` và chứng minh không ghi âm thầm SQLite (`503 DATABASE_UNAVAILABLE`) qua Unit/Contract spy (#17–#18); **chưa kiểm thử đọc/ghi sống trên Supabase Staging** | `server/supabase-data-provider.ts` + `server/api-routes.ts` + Tests #17–#18 | Unit/Contract + Local Staging *(Remote BLOCKED)* | **PARTIAL** |
| **C5-11** | Admin Dashboard thao tác được với backend tập trung | 6 tab Admin + Mobile Field Workspace + 3 API thu hồi hậu công bố hoạt động với Express/SQLite & đã nối tầng `SupabasePhase5DataProvider`; **chưa thao tác sống trên Supabase tập trung** | `server/api-routes.ts` + Playwright E2E V3.5 | Local Staging *(Remote BLOCKED)* | **PARTIAL** |
| **C5-12** | Authentication hoạt động | Xác thực `scrypt` + HMAC Bearer token trong RAM đạt cục bộ; **chưa kiểm thử Supabase Auth sống** | `server/auth-rbac.ts` + `server/phase5-backend.test.ts` | Local Staging *(Supabase Auth BLOCKED)* | **PARTIAL** |
| **C5-13** | RBAC được kiểm thử | Ma trận 6 vai trò kiểm thử trên Express API + harness 8 ngữ cảnh hoàn thiện trong `scripts/supabase-verify-rls.ts`; **chưa chạy sống JWT/RLS 8 ngữ cảnh trên Supabase** | `server/phase5-backend.test.ts` (#4, #19) + `scripts/supabase-verify-rls.ts` | Local Staging *(Remote BLOCKED)* | **PARTIAL** |
| **C5-14** | RLS được kiểm thử thực tế | `scripts/supabase-verify-rls.ts` đã mở rộng đủ 8 ngữ cảnh + views + RPC + revocation + escalation + trigger + cleanup; **chưa thể chạy sống do thiếu env** | `npx tsx scripts/supabase-verify-rls.ts` thoát mã `2` (`REMOTE_SUPABASE_NOT_CONFIGURED`) | Remote Supabase | **BLOCKED** |
| **C5-15** | Storage Policies hoạt động | Chính sách 3 buckets trong `0004` + kiểm thử tự động trong `scripts/supabase-verify-rls.ts`; **chưa chạy sống trên Supabase Storage** | `supabase/migrations/0004_rls_and_storage_policies.sql` + `scripts/supabase-verify-rls.ts` | Remote Supabase | **BLOCKED** |
| **C5-16** | Publication Gate không thể bị bỏ qua trái quyền | **ĐÃ ĐÓNG BLOCKER P1 HẬU CÔNG BỐ:** 10-check Publication Gate + trigger `0003` + kiểm định liên tục 6 điều kiện hậu công bố (`0006` + `db-store.ts` + `supabase-data-provider.ts` + 3 API thu hồi, Test #16 PASS cục bộ); **chưa test trigger & view sống trên PostgreSQL** | `0003` + `0006` + `server/phase5-backend.test.ts` (#11, #15, #16) | Local Integration + Static SQL *(Remote BLOCKED)* | **PARTIAL** |
| **C5-17** | Community Report Moderation hoạt động | Rate limit 15 req/phút/IP, `pending_review`, không tự sửa hồ sơ chính thức, Moderator duyệt & hạ ẩn có Audit Log | `server/api-routes.ts` + `server/phase5-backend.test.ts` (#4) | Local Staging | **PASS** |
| **C5-18** | Exposure được bảo toàn | Lũy đẳng, tách riêng 3 `data_mode`, **đã đóng P1 tách khóa ngoại `exposure_events` (`vendor_id` XOR `candidate_vendor_id`) trong `0006`**, không tính Map Marker là Impression | `0006` + `src/lib/exposure-manager.test.ts` + `server/phase5-backend.test.ts` (#7, #15, #17) | Unit + Local Staging + Static SQL | **PASS** |
| **C5-19** | Food Session và Surprise Me không suy giảm | Hard constraints, tối đa 5 quán, Surprise Me 1+2 reroll không lặp, không ghi `bt-*` vào `sessionStorage` | `75/75` tests PASS | Unit + Browser | **PASS** |
| **C5-20** | Explore Map được bảo toàn | MapLibre GL JS + OpenFreeMap, clustering, Smart Local Search, fallback, production mobile `2.75s / 52 FPS` | `src/lib/map-engine-adapter.test.ts` + Playwright Mobile `390×844` | Production Build + Browser | **PASS** |
| **C5-21** | Google Maps Navigation Guard hoạt động đúng | D14 khóa Demo, Internal Preview, tọa độ null/invalid/(0,0), hết hạn, chưa công bố, Kill-Switch và sai khung giờ đa điểm | `src/lib/map-data-policy.ts` + `server/phase5-backend.test.ts` (#5, #13) | Unit + Integration | **PASS** |
| **C5-22** | Pilot Kill Switch được kiểm thử | `PILOT_KILL_SWITCH=true` trả `503 PILOT_KILL_SWITCH_ACTIVE` (`vendors: []`), tuyệt đối không âm thầm fallback sang Demo | `server/api-routes.ts` + `server/phase5-backend.test.ts` (#10) | Local Integration | **PASS** |
| **C5-23** | Không có secret trong public bundle | `0` giá trị bí mật (`SERVICE_ROLE`, `DATABASE_URL`, `scrypt$`, `SESSION_SIGNING_SECRET`, khóa Supabase) trong `dist/` | Bundle Audit `dist/` V3.6 Resume | Production Build `dist/` | **PASS** |
| **C5-24** | Backup và Recovery được kiểm chứng theo phạm vi | Đã kiểm chứng SQLite `VACUUM INTO` (`checkpoint_v36_preflight.sqlite`, `integrity_check = ok`) + khôi phục cô lập; **chưa kiểm thử `pg_dump`/export trên Supabase** | `checkpoint_v36_preflight.sqlite` (`d4a66cd413a41271`) + Test #12 | Local SQLite *(Remote BLOCKED)* | **PARTIAL** |
| **C5-25** | Final Design Lock được bảo toàn | Homepage, typography, bảng màu, bố cục Desktop (`1440×900`) & Mobile (`390×844`) nguyên vẹn, `0px` tràn ngang, `0` lỗi console | Playwright screenshots V3.5 + `vite build` PASS | Browser E2E | **PASS** |
| **C5-26** | Không còn lỗi P0/P1 thuộc phạm vi Gate 5.1 | **0 lỗi P0/P1 mã nguồn/SQL** (đã đóng cả 3 blocker kiến trúc V3.6); **còn duy nhất 1 Blocker P0 Môi trường**: 4 biến Remote Supabase Staging chưa có trong runtime `process.env` | Preflight V3.6 Resume (`C5-04`, `C5-05`, `C5-07`, `C5-14`, `C5-15`) | Toàn hệ thống | **BLOCKED** |

---

## 6. Blocker Duy Nhất Còn Lại & Trạng Thái Real Pilot

1. **[P0 — Môi trường ngoài] Thiếu 4 biến Remote Supabase Staging trong runtime `process.env`:**
   - Toàn bộ mã nguồn (`SupabasePhase5DataProvider`), SQL (`0001–0006*.sql`), script import/reconcile và script kiểm thử RLS 8 ngữ cảnh đã sẵn sàng 100%.
   - Ngay khi Product Owner cấp/nạp `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`, `DATABASE_URL` vào môi trường chạy (hoặc chạy trực tiếp trên máy có quyền kết nối Staging):
     1. Áp dụng tuần tự `supabase/migrations/0001–0006*.sql` qua `DATABASE_URL`.
     2. Chạy `npx tsx scripts/supabase-import-and-reconcile.ts --dry-run` → `--execute` để nhập & đối soát 127 hồ sơ.
     3. Chạy `npx tsx scripts/supabase-verify-rls.ts` để kiểm định sống đủ 8 ngữ cảnh + Storage + trigger + post-publish revocation.
     4. Xác nhận `GET /api/health` trả `healthState: "state_d_supabase_ready"` & `runtimeDataProviderActive: "remote_supabase"`.
2. **Real Pilot Handoff:**
   - **Candidate DB:** `127` (`126 candidate` + `1 duplicate_review`) · **Published DB:** `0` · **`verified_point`:** `0` · **Đủ điều kiện chỉ đường D14:** `0`.
   - **Phán quyết Gate 5.1:** **`LOCAL BACKEND READY — REMOTE SUPABASE BLOCKED`**
   - **Trạng thái Real Pilot:** **`PILOT BLOCKED BY REMOTE SUPABASE & FIELD VERIFICATION`** *(dừng tại Gate 5.1; chưa bật Real Pilot; chưa chuyển sang Phase 6)*.

---

## 7. Phụ Lục Cập Nhật G5D V4.1 (`D38` / `D39` — 2026-12-01)

- **Gate 5.1 Remote Supabase vẫn giữ nguyên trạng thái CHƯA PHÊ DUYỆT** (`LOCAL BACKEND READY — REMOTE SUPABASE BLOCKED`, toàn bộ mã nguồn `SupabasePhase5DataProvider`, migrations `0001–0007`, và scripts RLS/import được bảo toàn nguyên vẹn).
- Trong phạm vi **Functional MVP Demo (Vibe Coding)** chạy trên SQLite Local Backend, vòng nghiệm thu độc lập **G5D V4.1** đã khắc phục 5 lỗi P0/P1 (`DEF-G5D-01` – `DEF-G5D-05`, gồm hardening Owner bootstrap & chặn nâng quyền `admin`→`owner`), nâng bộ test lên **`85/85` PASS**, và tạo bản sao lưu xác minh `data/.local_backend/backups/checkpoint_g5d_verified.sqlite` (`adminCount = 0`). Xem toàn bộ báo cáo tại [`docs/GATE_5D_FINAL_ACCEPTANCE_REPORT.md`](./GATE_5D_FINAL_ACCEPTANCE_REPORT.md).

