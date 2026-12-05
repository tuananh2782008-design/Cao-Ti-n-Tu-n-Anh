# GÓC ĂN NGON — HƯỚNG DẪN THIẾT LẬP SUPABASE, VẬN HÀNH ADMIN, BACKUP & PILOT RUNBOOK

**Phiên bản:** Phase 5 Completion V3.5 (`D35`)  
**Nguyên tắc bảo mật bắt buộc:** Tuyệt đối **không** dán khóa bí mật (`SUPABASE_SECRET_KEY`, `DATABASE_URL`, mật khẩu DB) vào khung chat hoặc commit vào Git; luôn cấu hình qua bảng **Secrets / Environment Variables** của môi trường triển khai.

---

## 1. Thiết Lập Kết Nối Supabase Từ Xa (Để Gỡ Chặn Gate 5.1)

### Bước 1 — Tạo Project & Cấu hình Biến Môi Trường (Secrets)
Thiết lập đúng 4 biến sau ở tầng máy chủ (tuyệt đối **không** gắn tiền tố `VITE_`):
- `SUPABASE_URL`: `https://<project-ref>.supabase.co`
- `SUPABASE_PUBLISHABLE_KEY`: Khóa công khai (`sb_publishable_...`) chỉ dùng cho truy vấn tuân thủ RLS.
- `SUPABASE_SECRET_KEY`: Khóa bí mật máy chủ (`sb_secret_...`) chỉ dùng trong `server/supabase-adapter.ts` và script quản trị.
- `DATABASE_URL`: Chuỗi kết nối PostgreSQL trực tiếp để chạy SQL migrations và `pg_dump`.

*(Khuyến nghị bổ sung cho môi trường Staging/Production: đặt `SESSION_SIGNING_SECRET` là chuỗi ngẫu nhiên ≥ 32 ký tự và giữ nguyên `APP_DATA_MODE=demo`, `ENABLE_REAL_PILOT=false`, `PILOT_KILL_SWITCH=false` cho đến khi PO duyệt Gate Pilot.)*

### Bước 2 — Chạy Bộ SQL Migrations Theo Đúng Thứ Tự (`0001` → `0005`)
Chạy lần lượt qua Supabase SQL Editor hoặc `psql "$DATABASE_URL"`:
1. `supabase/migrations/0001_extensions_and_enums.sql` — Bật `pgcrypto`, `postgis` và tạo 9 domain enums.
2. `supabase/migrations/0002_core_schema.sql` — Tạo 17 bảng chuẩn hóa, GIST spatial index, ràng buộc anti-`(0,0)`, trigger bất biến `audit_logs`.
3. `supabase/migrations/0003_views_and_functions.sql` — Tạo `has_active_publication_consent()`, `evaluate_vendor_publication_gate()` (10 tiêu chí), trigger chống bypass `trg_enforce_vendor_publication_gate`, view `public_published_vendors`, RPC `record_exposure_event` & `search_published_locations_in_bounds`.
4. `supabase/migrations/0004_rls_and_storage_policies.sql` — Bật RLS deny-by-default cho cả 17 bảng và tạo 3 Storage buckets (`vendor-public-media`, `vendor-internal-evidence`, `vendor-consents`) với chính sách phân quyền chặt.
5. `supabase/migrations/0005_seed_taxonomy.sql` — Nạp chuẩn 6 danh mục Cấp 1 và 17 danh mục con Cấp 2.

### Bước 3 — Xác Minh Trạng Thái Health 4 Cấp
Khởi động lại máy chủ và kiểm tra:
```bash
curl -s http://localhost:3000/api/health
```
- **Chưa cấu hình:** `healthState = "state_a_local_sqlite_staging"` · `remoteConnectionReadiness = "REMOTE_SUPABASE_NOT_CONFIGURED"`
- **Sai khóa / mất mạng:** `healthState = "state_b_supabase_unreachable"`
- **Thiếu bảng migration:** `healthState = "state_c_supabase_migrations_incomplete"`
- **Sẵn sàng hoàn toàn:** `healthState = "state_d_supabase_ready"` · `supabaseConnected = true`

### Bước 4 — Nhập & Đối Soát 127 Hồ Sơ Candidate DB (1 Lệnh, Lũy Đẳng)
```bash
# 1. Chạy thử kiểm tra đối soát (không ghi dữ liệu)
npx tsx scripts/supabase-import-and-reconcile.ts --dry-run

# 2. Thực thi nhập lũy đẳng và đối soát tự động 127 bản ghi (0 tự công bố, 0 GPS giả)
npx tsx scripts/supabase-import-and-reconcile.ts --execute
```
Kiểm tra đầu ra báo `reconciled: true`, tổng `127` (`126 candidate` + `1 duplicate_review`), `publishedVendors: 0`, `verifiedGpsPoints: 0`.

### Bước 5 — Chạy Kiểm Thử RLS & Storage Sống Trên Remote Supabase
```bash
npx tsx scripts/supabase-verify-rls.ts
```
Xác nhận toàn bộ 9 bảng nội bộ bị chặn với Publishable Key, ghi trực tiếp ẩn danh bị chặn, `food_categories` & `public_published_vendors` đọc hợp lệ (0 hồ sơ khi chưa publish), và 2 bucket riêng tư (`vendor-internal-evidence`, `vendor-consents`) chặn truy cập ẩn danh.

---

## 2. Hướng Dẫn Vận Hành Cổng Quản Trị (`/admin`) & Khảo Sát Thực Địa Di Động

### 2.1 Quản trị phiên & 3 chế độ dữ liệu
- **Public Demo Mode (mặc định):** Toàn bộ người dùng ẩn danh chỉ thấy `18` địa điểm mô phỏng và `16` điểm/vùng bản đồ mô phỏng.
- **Internal Preview Mode:** Đăng nhập `/admin` → bật nút **Chế độ xem nội bộ** ở Tab Tổng quan để trải nghiệm toàn bộ `127` hồ sơ ứng viên trên mọi trang (luôn hiện thanh cảnh báo vàng cố định). Khi bấm **Về Public Demo (18 mẫu)** hoặc **Đăng xuất**, hệ thống tự hủy request đang chạy và xóa sạch trạng thái phiên/exposure cục bộ.
- **Real Pilot Mode:** Khóa mặc định cho tới khi đạt đủ điều kiện Mục 4.

### 2.2 Quy trình khảo sát thực địa trên điện thoại (`Tab 3: Xác minh, Vị trí & Công bố`)
1. Tại `Tab 2 (Candidate DB & Import)`, chọn ứng viên cần khảo sát và bấm **Chuyển xác minh** (tạo bản ghi `vendors` ở trạng thái `draft`).
2. Mở `Tab 3` trên điện thoại tại điểm bán:
   - **Điểm bán & Vị trí:** Điền địa chỉ thực tế, mốc nhận diện; có thể bấm **Lấy tọa độ thiết bị tại điểm khảo sát** (chỉ chạy khi nhân sự bấm chủ động; mặc định giữ `precision_level = 'estimated_address'`, chỉ chuyển sang `verified_point` khi đã đối chiếu thực địa và đính kèm nguồn bằng chứng).
   - **Đồng thuận công bố:** Ghi nhận mã phiếu đồng thuận của chủ quán (hiệu lực 90 ngày, có phạm vi hồ sơ & vị trí).
   - **Biên bản khảo sát:** Ghi nhận nguồn khảo sát thực địa (hiệu lực freshness 7 ngày theo `D04`).
   - **Thực đơn & Giá / Lịch bán / Ảnh khảo sát:** Bổ sung tối thiểu 1 món ăn có giá hợp lệ, lịch bán dự kiến theo khung giờ, và ảnh/bằng chứng khảo sát (`internal_evidence` hoặc `public_approved` đã duyệt).
3. Kiểm tra bảng **10 điều kiện Publication Gate**: nút **Công bố** chỉ hợp lệ cho `owner`/`admin` khi 10/10 điều kiện đạt (nếu thiếu, backend trả `422` và trigger DB chặn mọi thao tác ghi thẳng).

---

## 3. Kế Hoạch Sao Lưu (Backup) & Khôi Phục (Recovery)

Vì Supabase Free Plan **không bao gồm backup tự động** và tự tạm dừng sau 7 ngày không có lưu lượng, đội vận hành duy trì 2 lớp sao lưu:

1. **Lớp Local SQLite Staging (nhất quán giao dịch qua `VACUUM INTO`):**
   - Trong `/admin`, bấm **Snapshot SQLite** (`POST /api/admin/backup/snapshot`, yêu cầu quyền `owner`/`admin`) để tạo bản sao lưu nhất quán kèm kiểm tra `PRAGMA integrity_check = ok` và mã băm SHA-256 trong `data/.local_backend/backups/`.
   - Có thể tải thêm bản **Xuất Backup JSON** đã khử mật khẩu/băm (`GET /api/admin/backup/export`).
   - **Khôi phục thử cô lập:** Mở bản sao lưu ở chế độ chỉ đọc (`readOnly: true`), chạy `PRAGMA integrity_check` và đối chiếu số bản ghi `candidate_vendors` / `vendors` / `audit_logs` trước khi thay thế tệp chính.
2. **Lớp Remote Supabase PostgreSQL (sau khi kết nối):**
   - Lịch tuần: chạy `pg_dump "$DATABASE_URL" --format=custom --no-owner --file="backups/goc_an_ngon_$(date +%F).dump"`.
   - Diễn tập khôi phục định kỳ tối thiểu 1 lần/tháng vào một database/schema tạm (`pg_restore`) và đối soát số lượng 17 bảng.
   - Giữ nhịp kiểm tra `GET /api/health` ít nhất 2 lần/tuần để tránh cơ chế auto-pause 7 ngày của Free Plan.

---

## 4. Quy Trình Kích Hoạt Real Pilot & Rollback Khẩn Cấp (Kill-Switch)

### 4.1 Điều kiện bắt buộc trước khi bật Real Pilot (Gate G2)
Chỉ chuyển sang Real Pilot khi **tất cả** điều kiện sau đều thỏa mãn và có phê duyệt bằng văn bản của Product Owner:
1. `GET /api/health` trả `healthState = "state_d_supabase_ready"` và `scripts/supabase-verify-rls.ts` đạt `100% PASS`.
2. Đã nhập và đối soát `127` Candidate DB trên Supabase (`scripts/supabase-import-and-reconcile.ts --execute`).
3. Có tối thiểu **10 hồ sơ quán thật** đạt `status = 'published'` qua đủ 10 điều kiện Publication Gate (đồng thuận còn hạn, biên bản khảo sát ≤ 7 ngày, tọa độ `verified_point` có bằng chứng, không có cờ khóa khẩn cấp).
4. Thiết lập biến môi trường: `APP_DATA_MODE=production`, `ENABLE_REAL_PILOT=true`, `PILOT_KILL_SWITCH=false`.

### 4.2 Quy trình Rollback / Tắt Khẩn Cấp (Emergency Kill-Switch)
- **Tình huống sự cố dữ liệu, ATTP hoặc lỗi kết nối production:**
  1. Đặt ngay `PILOT_KILL_SWITCH=true` và khởi động lại máy chủ → Mọi endpoint `/api/public/vendors*` lập tức trả **`503 PILOT_KILL_SWITCH_ACTIVE`** (`vendors: []`, tuyệt đối không âm thầm hiển thị dữ liệu mô phỏng thay cho dữ liệu thật) và chính sách D14 khóa toàn bộ liên kết Google Maps Directions.
  2. Để quay về chế độ xem trước mô phỏng an toàn: đặt `ENABLE_REAL_PILOT=false`, `APP_DATA_MODE=demo`, `PILOT_KILL_SWITCH=false`.
  3. Để hạ ẩn riêng 1 quán có báo cáo nghiêm trọng (`D13`): Moderator/Admin thực hiện **Hạ ẩn (Unpublish)** tại `/admin` Tab 3 hoặc Tab 4 — có hiệu lực tức thì và ghi bất biến vào `audit_logs`.
