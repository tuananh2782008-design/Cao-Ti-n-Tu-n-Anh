# GÓC ĂN NGON — DEMO DEPLOYMENT, ACCESS POLICY, BACKUP & PO OPERATIONS GUIDE (PHASE 7 V4.3)

> **Phiên bản:** V4.3 (Phase 7 Final Demo Readiness) · **Ngày cập nhật:** 2026-12-01
> **Chế độ vận hành bắt buộc:** `APP_DATA_MODE=demo` · `ENABLE_REAL_PILOT=false` · `PILOT_KILL_SWITCH=false` · **Local SQLite Staging Backend**

---

## 1. DEMO DEPLOYMENT & ENVIRONMENT AUDIT (`DEMO_DEPLOYMENT_GUIDE`)

### 1.1 Đánh giá môi trường triển khai hiện có
| Môi trường | Vai trò | Trạng thái | Lưu ý kỹ thuật quan trọng |
| :--- | :--- | :---: | :--- |
| **1. AI Studio Preview Runtime (Port 3000)** | Kênh chạy demo chính trong lớp học | **ACTIVE & VERIFIED** | Express (`server.ts`) + Vite build phục vụ cả API và SPA trên cổng `3000`. |
| **2. Local Backup Demo (`localhost:3000`)** | Phương án dự phòng ngoại tuyến / laptop nhóm | **READY** | Chạy trực tiếp trên máy tính nhóm khi mạng phòng học yếu (`npm install && npm run build && npm run start`). |
| **3. Remote Supabase / Production Cloud** | Môi trường Pilot thực tế | **DEFERRED BY PO (`D38`/`D41`)** | Không kích hoạt trong phạm vi Functional MVP Demo; Gate 5.1 vẫn giữ trạng thái chưa phê duyệt. |

### 1.2 Cảnh báo trung thực về tính bền vững của SQLite trong Container (Rất quan trọng)
- Tập tin cơ sở dữ liệu `data/.local_backend/goc_an_ngon_phase5.sqlite` nằm trong hệ thống tệp của container runtime:
  - Khi container khởi động lại hoặc tái tạo (**container recycle**), dữ liệu nền gồm **`127` hồ sơ ứng viên** và **`55` điểm tham khảo OSM (`ODbL 1.0`)** được cơ chế tự phục hồi (`DEF-G5D-01`) tái nạp tự động từ file tĩnh máy chủ (`data/demo/binh_thanh_places.json` + `server/data/osm_binh_thanh_odbl_reference.json`).
  - Tuy nhiên, các dữ liệu ghi mới trong phiên (tài khoản Admin, kết quả `ux_research_records`, báo cáo cộng đồng `community_reports`, sự kiện analytics mới) **có thể bị mất nếu container bị cấp phát lại mà chưa sao lưu**.
- **Biện pháp bắt buộc:**
  1. Trước khi mở phiên nghiên cứu UX thật hoặc demo quan trọng, luôn xuất **Snapshot SQLite (`VACUUM INTO`)** hoặc **JSON Backup** và tải về máy cá nhân của Product Owner.
  2. Nếu chạy trình chiếu tại lớp học, chuẩn bị sẵn bản **Local Backup Demo** trên laptop (mục 5.2 bên dưới) để không phụ thuộc 100% vào container đám mây.

---

## 2. DEMO ACCESS & SECURITY POLICY (`DEMO_ACCESS_POLICY`)

### 2.1 Chính sách truy cập mặc định: Phương án A — Facilitated Demo
- **Không chia sẻ tài khoản Owner (`email`/`password`)** cho giảng viên, khách mời hoặc sinh viên thử nghiệm.
- **Không mở công khai 127 hồ sơ ứng viên nội bộ** (chế độ công khai chỉ hiển thị **18 điểm mô phỏng Public Demo**; toàn bộ 127 hồ sơ nằm sau tường xác thực `401/403` của `/api/internal-preview/*`).
- **Cách trình diễn Internal Preview (127 quán) & Analytics an toàn:**
  - Product Owner tự đăng nhập `/admin` trên máy trình chiếu, bật **Internal Preview (127 quán)** (token lưu hoàn toàn trong RAM của React Context, **không lưu** `localStorage`/`sessionStorage`; tải lại trang hoặc đóng tab sẽ tự động thoát về Public Demo 18 quán).
  - Nếu muốn mời giảng viên/người dùng tự trải nghiệm trên thiết bị riêng có dữ liệu thật (Phương án B — Tài khoản `viewer` hạn chế), **bắt buộc phải có sự phê duyệt rõ ràng của Product Owner trước** và chỉ cấp vai trò `viewer` đọc giới hạn, thu hồi ngay sau buổi học.

### 2.2 Bảo vệ cổng khởi tạo Owner khi `admin_profiles = 0` (`DEF-G5D-05`)
- Ở trạng thái bàn giao sạch sau Phase 7, `admin_profiles = 0` (`needsBootstrap = true`) để không tồn tại mật khẩu QA cứng trong hệ thống.
- **NGUYÊN TẮC BẮT BUỘC TRƯỚC KHI CHIA SẺ LINK DEMO:**
  1. Product Owner phải tự truy cập `/admin` và khởi tạo tài khoản Owner đầu tiên **TRƯỚC** khi gửi đường dẫn cho bất kỳ ai khác; **HOẶC**
  2. Cấu hình biến môi trường `ADMIN_BOOTSTRAP_SETUP_CODE=<mã-bí-mật>` trước khi bật server để ngăn người truy cập sớm chiếm quyền khởi tạo Owner.
- Không hard-code secret vào mã nguồn hoặc frontend.

### 2.3 Hardening tĩnh mới bổ sung trong Phase 7 (`DEF-P7-01`)
- `server.ts` chặn cứng (`403 FORBIDDEN_STATIC_ACCESS`) mọi truy cập HTTP tới thư mục nội bộ (`/docs/*`, `/scripts/*`, `/supabase/*`, `/tests/*`, `/references/*`, `/.aistudio/*`, `/.env*`, `*.sqlite`, `*.log`, `*.bak`) và chỉ cho phép đúng **2 tệp ảnh minh họa UI hợp lệ** trong `/assets/aistudio/`.
- `vite.config.ts` tự động lọc sạch toàn bộ tài liệu Source Pack không phải ảnh UI khỏi `dist/assets/aistudio/` khi build (`22 MB → 973 KB`, giảm `95.6%`).

---

## 3. BACKUP & RECOVERY GUIDE (`BACKUP_AND_RECOVERY_GUIDE`)

### 3.1 Danh mục Checkpoint SQLite đã xác minh
| Checkpoint | Đường dẫn | Kích thước | SHA-256 | Kiểm thử khôi phục |
| :--- | :--- | :---: | :--- | :---: |
| **Phase 6 Approved Final** | `data/.local_backend/backups/checkpoint_phase6_approved_final.sqlite` | `626,688 B` | `13e4b7fb112abc62d153982a0df64499d1e71ba4cd6e87045651522bfd8b40d5` | `integrity_check = ok` |
| **Pre-Phase 7 Snapshot** | `data/.local_backend/backups/checkpoint_pre_phase7.sqlite` | `626,688 B` | `b30ba1dfababa960b08ff25d0af8ec15d7b3492ce6bef621cae3e7b76e2f1cb9` | `integrity_check = ok` |
| **Phase 7 Final Locked** | `data/.local_backend/backups/checkpoint_phase7_final.sqlite` | `626,688 B` | `b062ccbeef9e22448eed3a919baf0bfeea64dfe0f5707cc8e6fc30a50ec82278` | `integrity_check = ok` (`127` cand, `127` loc, `6` E1, `0` admin) |

### 3.2 Quy trình Sao lưu & Khôi phục chuẩn (WAL-safe)
1. **Sao lưu nóng (không khóa database):**
   - Trong UI `/admin`: bấm nút **Snapshot SQLite** hoặc **Xuất Backup JSON**.
   - Hoặc qua dòng lệnh Node:
     ```bash
     node -e "const {DatabaseSync}=require('node:sqlite'); const db=new DatabaseSync('data/.local_backend/goc_an_ngon_phase5.sqlite'); db.exec(\"VACUUM INTO 'data/.local_backend/backups/manual_backup.sqlite'\"); db.close();"
     ```
2. **Khôi phục an toàn (khi cần quay về trạng thái sạch):**
   - Dừng server Node → xóa 3 tệp `goc_an_ngon_phase5.sqlite`, `-wal`, `-shm` → sao chép `checkpoint_phase7_final.sqlite` vào `data/.local_backend/goc_an_ngon_phase5.sqlite` → bật lại server → xác nhận `GET /api/health` trả `"ok": true`.

---

## 4. RELEASE MANIFEST (`RELEASE_MANIFEST`)

- **Phiên bản bàn giao:** `GÓC ĂN NGON V4.3 (Phase 7 Gate 7 Delivery)` · **Ngày:** `2026-12-01`
- **Ngăn xếp kỹ thuật:** React 19 + Vite 8 + TypeScript + Tailwind CSS v4 + Express 4 + Node SQLite (`WAL` mode) + MapLibre GL JS (`OpenFreeMap` + OSM `ODbL 1.0`).
- **Hiệu năng đóng gói sau tối ưu Phase 7 (`DEF-P7-03` — Route-Level Lazy Splitting):**
  - Chunk JS chính ban đầu (`dist/assets/index-*.js`): **`2.8 MB` → `1.3 MB`** (**`-53.6%`**).
  - Chunk CSS chính ban đầu (`dist/assets/index-*.css`): **`159 KB` → `89 KB`** (**`-44.0%`**; MapLibre CSS `70 KB` tách sang lazy route `/explore`).
  - Lazy chunks tách riêng: `ExplorePage` (`1.5 MB`), `AdminAnalyticsWorkspace` (`184 KB`), `AdminDashboardPage` (`156 KB`).
  - Thư mục `dist/assets/aistudio/`: **`22 MB` → `973 KB`** (**`-95.6%`** sau `DEF-P7-01`).
- **Tốc độ phản hồi đo thực tế cục bộ (`localhost:3000`):**
  - Homepage: `TTFB 4 ms` · `DCL 190 ms` · `Load 191 ms` · `FCP 476 ms`.
  - API: `/api/health` (`10.5 ms`), `/api/public/runtime-config` (`36.6 ms`), `/api/public/vendors` (`3.3 ms`).
- **Kiểm định tự động:** **`91 / 91` automated tests PASS** (`0` fail, `0` skipped) · `vite build` **PASS** · `tsc --noEmit` **PASS (`0` errors)**.
- **Dữ liệu nền chuẩn xác:** `127` Candidate Vendors (`126 candidate` + `1 duplicate_review` [`bt-035`]) · `127` Location Enrichments (`1` A + `69` B [`2` B1 + `67` B2] + `52` C + `5` D = **`55` OSM pins** / `30` tọa độ duy nhất / `9` mốc chung) · `18` Public Demo Places · `16` Synthetic Map Fixtures · `6` E1 Fair Discovery Benchmarks · `0` Published Vendors · `0` `field_verified`.
- **Ảnh chụp màn hình sản phẩm thật:** **`18 / 18` PNG** tại `.aistudio/artifacts/computer_use/p7_screenshots/` (xem danh mục chi tiết trong `docs/PRESENTATION_EVIDENCE_PACK.md`).

---

## 5. HƯỚNG DẪN VẬN HÀNH NGẮN GỌN CHO PRODUCT OWNER (TIẾNG VIỆT — MỤC 54)

### 5.1 Cách chạy bản Demo trong 3 bước (Phòng học / Thuyết trình)
1. **Kiểm tra server đang chạy** tại cổng `3000` (hoặc trên laptop dự phòng chạy: `npm run build && npm run start`).
2. **Mở trình duyệt** truy cập `http://localhost:3000/api/health` xác nhận trả về `"ok": true` và `"healthState": "state_a_local_sqlite_staging"`.
3. **Trình diễn công khai trước (Public Demo — 18 quán mẫu):** Đi lần lượt Trang chủ → Food Session (`/food-session`) → Surprise Me (`/surprise`) để khán giả thấy giao diện và luật không nới lỏng tiêu chí cứng.

### 5.2 Cách bật Internal Preview (127 quán Bình Thạnh) & Presentation View
1. Mở `/admin`. Nếu lần đầu trên bản sạch (`adminCount = 0`), điền **Email Owner**, **Tên hiển thị**, **Mật khẩu mạnh (>= 8 ký tự)** và bấm **Khởi tạo Product Owner & Đăng nhập**. *(Làm bước này TRƯỚC khi gửi link cho người khác!)*
2. Tại tab **Tổng quan & Pilot Gate**, bấm nút **Bật Internal Preview (127 quán)**. Thanh vàng trên cùng xác nhận `INTERNAL PREVIEW · 127 HỒ SƠ`.
3. Dùng thanh điều hướng trên cùng (bấm chữ **Khám phá** — **không gõ lại URL bằng thanh địa chỉ / không F5** để giữ phiên bộ nhớ RAM an toàn) → trình diễn bản đồ 55 pin OSM, tìm `D2`, `Kim Hương`, `Góc Ăn Vặt Sinh Viên D5`, `Phở Gốm`, và mở hồ sơ quán + nút **Chỉ đường Google Maps**.
4. Quay lại **Cổng quản trị** → tab **Analytics & Đánh giá** → bấm nút **Demo Presentation View** để chiếu bảng so sánh Fair Discovery (`E1`) sạch đẹp cho hội đồng.
5. Khi kết thúc buổi trình chiếu, bấm **Tắt Internal Preview → Về Public Demo (18 mẫu)** và **Đăng xuất**.

### 5.3 Cách sao lưu dữ liệu trước/sau khi test sinh viên thật
- Vào `/admin` → bấm **Snapshot SQLite** (tạo bản sao lưu tức thời trong `data/.local_backend/backups/`) và bấm **Xuất Backup JSON** để lưu 1 bản về máy tính cá nhân của bạn.
- Nếu cần nhập kết quả khảo sát sinh viên thật (`USER_TEST_DATA_TEMPLATE.csv`), vào `/admin` → **Analytics & Đánh giá** → tab **8. Tác động & UX Research** → chọn **Nhập CSV**.

### 5.4 Xử lý nhanh sự cố khi đang thuyết trình (Incident Playbook)
- **Mạng phòng học mất / bản đồ nền OpenFreeMap tải chậm:** Bấm ngay nút **Chỉ xem danh sách** trên `/explore` — toàn bộ 127 hồ sơ, tìm kiếm thông minh (`D2`, `XVNT`, `FTU`) và nút Google Maps vẫn chạy mượt 100% không cần bản đồ nền.
- **Lỡ bấm F5 khiến Internal Preview tự tắt:** Đây là tính năng bảo mật (token chỉ lưu trong RAM). Chỉ cần vào `/admin`, đăng nhập lại và bật lại Internal Preview trong 5 giây.
- **Cần quay về dữ liệu sạch tức thời:** Khôi phục từ `data/.local_backend/backups/checkpoint_phase7_final.sqlite` theo mục 3.2.
