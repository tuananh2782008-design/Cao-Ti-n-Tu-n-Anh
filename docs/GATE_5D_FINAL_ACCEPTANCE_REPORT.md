# GATE_5D_FINAL_ACCEPTANCE_REPORT — GÓC ĂN NGON (V4.1)

**Ngày nghiệm thu độc lập:** 2026-12-01  
**Cổng nghiệm thu:** **G5D — Functional MVP Demo Final Acceptance (Vibe Coding Course Scope)**  
**Quyết định ghi nhận:** `D39 — G5D Final Acceptance Audit V4.1`  
**Trạng thái đề xuất (Chờ Product Owner phê duyệt):** **`G5D — READY FOR PRODUCT OWNER APPROVAL (FUNCTIONAL MVP DEMO)`**  
*(Không tự phê duyệt thay Product Owner · Không kích hoạt Real Pilot · Không bắt đầu Phase 6 · Gate 5.1 Remote Supabase giữ nguyên trạng thái **CHƯA PHÊ DUYỆT** theo quyết định tạm hoãn của PO).*

---

## 1. Phạm Vi Kiểm Định & Mối Quan Hệ Với Gate 5.1 / Real Pilot

| Hạng mục | Trạng thái xác minh thực tế |
| :--- | :--- |
| **Chế độ dữ liệu công khai (`APP_DATA_MODE`)** | `demo` (`18` Synthetic Demo Places + `16` Map Demo Fixtures) |
| **Cờ kích hoạt Pilot (`ENABLE_REAL_PILOT`)** | `false` (`PILOT_KILL_SWITCH = false`) |
| **Backend đang chạy (Functional MVP Demo)** | Express + `node:sqlite` Local Backend (`data/.local_backend/goc_an_ngon_phase5.sqlite`, `integrity_check = ok`) |
| **Remote Supabase / Gate 5.1** | **Tạm hoãn theo phạm vi MVP Demo (CHƯA PHÊ DUYỆT)** — toàn bộ mã nguồn `SupabasePhase5DataProvider`, migrations `0001–0007`, RLS/import scripts vẫn được bảo toàn nguyên vẹn (`supabaseConfigured: false`) |
| **Candidate Database gốc (`data/demo/binh_thanh_places.json`)** | **127 / 127** (`126 candidate` + `1 duplicate_review`), nguyên vẹn không sửa/xóa |
| **Published Vendors / Field-Verified GPS** | **`0` Published Vendors** · **`0` `field_verified`** · **`0` `verified_point`** |
| **Tài khoản Owner trong SQLite hiện tại** | **`0` `admin_profiles`** (`needsBootstrap: true`, `adminCount: 0`) — để Product Owner tự khởi tạo Owner đầu tiên an toàn |

---

## 2. Sổ Đăng Ký Lỗi Phát Hiện & Khắc Phục Độc Lập (`DEF-G5D-01` – `DEF-G5D-05` & P2)

Quá trình kiểm định độc lập không mặc định báo cáo V4.0 đúng hoàn toàn và đã phát hiện **5 lỗi thực tế mức P0/P1** (đã khắc phục triệt để + thêm regression tests) cùng **2 giới hạn mức P2** (ghi nhận minh bạch cho Phase 6):

| Mã lỗi | Mức độ | Phát hiện kiểm toán độc lập | Khắc phục đã áp dụng & bằng chứng kiểm chứng | Trạng thái |
| :--- | :---: | :--- | :--- | :---: |
| **`DEF-G5D-01`** | **P0** | Pipeline đối chiếu OSM ở V4.0 đọc từ tệp tạm `/tmp/osm_bt_*.json`. Khi container bị tái tạo (`redeploy`/`recycle`), `/tmp` bị xóa sạch khiến SQLite mới rơi về trạng thái `0` pin OSM (`70` Level B2 + `57` Level D). | Đóng gói bản trích xuất OSM ODbL 1.0 đã xác minh sống qua OSM API 0.6 tại **`server/data/osm_binh_thanh_odbl_reference.json`** (`31` đối tượng Bình Thạnh), chặn khỏi client bundle trong `vite.config.ts`, và bổ sung cơ chế tự phục hồi `ensureLocationEnrichmentsPopulated()` trong `server/db-store.ts` (bảo toàn 100% bản sửa tay `confirmed`/`revoked`). **Đã kiểm chứng thực tế khi container tự tái tạo trong phiên kiểm định + Test #25.** | **ĐÃ SỬA & XÁC MINH** |
| **`DEF-G5D-02`** | **P1 (GIS)** | Xác minh trực tiếp trên OpenStreetMap API 0.6 phát hiện **2 nhóm khớp sai quận** từ V4.0: (a) `node/7017574256` (*Chung Cư Thành Đạt*, 121 Phan Đăng Lưu, **Q. Phú Nhuận**) khớp nhầm cho 4 quán Thanh Đa (`bt-081, bt-086, bt-096, bt-104`); (b) `node/6791460508` (*17 Hẻm 468 Phan Văn Trị*, **Q. Gò Vấp**) khớp nhầm cho `bt-061` (*Quán Hải Sản Hùng*, Bình Thạnh); (c) `node/4789326921` là tiệm tạp hóa thay vì mốc công cộng Bình Lợi. | Lọc bỏ đối tượng gắn thẻ Phú Nhuận/Gò Vấp, áp ràng buộc kinh độ Thanh Đa (`lng >= 106.715`), khớp 4 quán Thanh Đa về mốc thực `node/11775511373` (*Chợ Thanh Đa*, `10.816717, 106.719778`) và `way/1037121097` (*Công viên Thanh Đa*); chặn khóa `^hem \d+` khỏi bảng đường chính để hạ `bt-061` trung thực về **Level B2** (`lat=null, lng=null`, `address_dir`); thay mốc Bình Lợi bằng `node/11771728002` (*Cầu Bình Lợi*). **Xác minh sống trên Google Maps (`bt-081` trỏ đúng `25 Bình Quới, Cư xá Thanh Đa`) + Test #26.** | **ĐÃ SỬA & XÁC MINH** |
| **`DEF-G5D-03`** | **P1 (UX)** | **55** hồ sơ có pin phân bổ trên **`30` tọa độ OSM duy nhất**, trong đó **`9` mốc công cộng dùng chung** (HUTECH 7 quán, FTU CSII 5, Cầu Bình Lợi 5, Hẻm 168 Nguyễn Gia Trí 4, Chợ Cây Quéo 4, Chợ Thanh Đa 3, Hàng Xanh 2, Bến xe Miền Đông cũ 2, Thủy Lợi 4 2). Trên MapLibre V4.0, các pin trùng tọa độ xếp đè lên nhau khiến người dùng không thể click chọn các quán bên dưới. | Giữ nguyên kỷ luật **0 tọa độ lệch giả (zero fake offset GPS)**; bổ sung `uniqueMapCoordCount` (`30`) & `sharedLandmarkCoordCount` (`9`), nhãn pin `Mốc·N` trong `map-engine-adapter.ts`, cơ chế click cụm cùng tọa độ mở thẳng Quick Preview kèm bộ chọn **`shared-landmark-picker`** cho phép chuyển qua lại mọi quán tại cùng mốc. **Đã xác minh trực quan bằng screenshot & Playwright click chuyển `bt-081` → `bt-086` + Test #66.** | **ĐÃ SỬA & XÁC MINH** |
| **`DEF-G5D-04`** | **P1 (UX)** | Mức Level B gồm 2 nhóm khác bản chất: **B1** (`2` quán có pin OSM: `bt-008`, `bt-075`) và **B2** (`67` quán chỉ chuẩn hóa địa chỉ, `lat=null`), nhưng nhãn rút gọn trước đó hiển thị chung `B·ĐC` dễ gây hiểu nhầm. | Tách rõ nhãn hiển thị trên cả `LocationConfidenceBadge`, `AdminLocationWorkspace`, và `ENRICHED_LEVEL_MARKER_STYLE`: **B1** = **`B·OSM`** (*Địa chỉ khớp OSM — tham khảo*), **B2** = **`B·ĐC`** (*Địa chỉ chuẩn hóa — chưa có pin OSM*). **Đã xác minh bằng screenshot + Test #66.** | **ĐÃ SỬA & XÁC MINH** |
| **`DEF-G5D-05`** | **P0/P1 (Sec)** | Hai rủi ro bảo mật ở `/admin`: (a) `POST /api/admin/auth/bootstrap` chưa nguyên tử (`race condition`), chưa có rate limit và chưa hỗ trợ mã bảo vệ `ADMIN_BOOTSTRAP_SETUP_CODE` khi chia sẻ URL Demo; (b) Vai trò `admin` có thể tự tạo hoặc nâng người dùng khác lên `owner` qua `POST /api/admin/users` hoặc `PATCH /api/admin/users/:id/role`. | Thêm `bootstrapFirstOwnerAtomically()` (`BEGIN IMMEDIATE`), rate limit tách theo router cho bootstrap & login, hỗ trợ tùy chọn `ADMIN_BOOTSTRAP_SETUP_CODE` (`timingSafeEqual`) & `ADMIN_BOOTSTRAP_DISABLED=true`, chặn cứng **`403 OWNER_ROLE_PROTECTED`** đối với actor không phải `owner`, và hiển thị cảnh báo bảo mật bootstrap trong `AdminDashboardPage.tsx`. **Xác minh bằng Test #27 (`phase5-backend.test.ts`).** | **ĐÃ SỬA & XÁC MINH** |
| **`OBS-G5D-P2-01`** | **P2** | Bundle JS chính (`dist/assets/index-BHuva7Bk.js`) nặng **`2,248.61 kB`** chưa nén (**`585.55 kB`** gzip) do MapLibre GL JS & AdminDashboard được import trực tiếp ở entry point. | Không chặn Functional MVP Demo (Homepage load `613 ms`, Explore `1,460 ms` desktop / `2,727 ms` mobile). Khuyến nghị áp dụng `React.lazy()` code-splitting theo route trong **Phase 6**. | **GHI NHẬN PHASE 6** |
| **`OBS-G5D-P2-02`** | **P2** | `package.json` ánh xạ `"lint": "tsc --noEmit"` (chưa cài đặt ESLint độc lập) và `maplibre-gl` đang dùng bản `^6.20.0` (đã có fix `?url` worker ổn định từ Rev 13, khác ghi chú bản v5 trong tài liệu Phase 4 cũ). | Báo cáo tách bạch minh bạch `tsc --noEmit` (**PASS**) vs ESLint (**chưa cấu hình**); khuyến nghị bổ sung ESLint flat config ở Phase 6. | **GHI NHẬN PHASE 6** |

---

## 3. Số Liệu Đối Soát GIS Đã Kiểm Toán (127/127 Hồ Sơ — V4.1)

Chi tiết từng Vendor ID (`bt-001` – `bt-127`) xem tại [`docs/LOCATION_MATCH_REPORT.md`](./LOCATION_MATCH_REPORT.md):

- **Level A (`Online Matched Venue`):** **`1`** (`bt-033`, OSM `way/1466439116`, pin `A·Q`, `coordinate_dir`)
- **Level B (`Address Matched`):** **`69`** tổng cộng:
  - **Level B1 (Có pin OSM):** **`2`** (`bt-008`, `bt-075`, pin `B·OSM`, `coordinate_dir`) *(sau khi hạ `bt-061` khớp nhầm Gò Vấp về B2)*
  - **Level B2 (Chỉ địa chỉ chuẩn hóa):** **`67`** (`lat = null, lng = null`, **0** pin giả, nhãn `B·ĐC`, `address_dir`)
- **Level C (`Landmark or Area Matched`):** **`52`** (mốc công cộng Bình Thạnh + 14 tọa độ đại diện tuyến hẻm OSM, pin `C·Mốc`, `landmark_dir`)
- **Level D (`Unresolved or Review Required`):** **`5`** (`bt-035` `duplicate_review`, `bt-095` & `bt-102` hai địa chỉ `"hoặc"`, `bt-034`, `bt-051` → **0** pin, `search_only`)
- **Tổng pin tham khảo trên MapLibre:** **`55` hồ sơ** trên **`30` tọa độ OSM duy nhất** (**`9` mốc công cộng/tuyến hẻm dùng chung**).
- **Tổng hành động Google Maps:** **`127 / 127`** (`3` `coordinate_dir` + `67` `address_dir` + `52` `landmark_dir` + `5` `search_only`, `0` unavailable).
- **Kỷ luật trung thực:** **`0` GPS bịa**, **`0` `field_verified`**, **`0` `verified_point`**, **`0` Published Vendors**, **`$0` chi phí API trả phí**.

---

## 4. Kết Quả Kiểm Thử Sống 38 URL Google Maps Trên Trình Duyệt Thật (Section 12)

Mở trực tiếp **38 URL Google Maps thật** được sinh từ `resolveVendorNavigationAction()` (`src/lib/google-maps-url-builder.ts`) bằng Headless Chromium (`playwright-cli`), cộng thêm kiểm định tĩnh cấu trúc/bảo mật cho **127/127** URL (Test #67):

| Nhóm hành động | Mẫu kiểm thử sống | HTTP 200 & Mở Google Maps | Thời gian tải trung bình | Nhận định trung thực (`MAPS_OPENED` / `DESTINATION_RESOLVED` / `DESTINATION_AMBIGUOUS`) |
| :--- | :---: | :---: | :---: | :--- |
| **Coordinate Directions (`coordinate_dir` — A & B1)** | **3 / 3** (`bt-033`, `bt-008`, `bt-075`) | **3 / 3** (`100%`) | `1,705 ms` | Cả 3/3 mở Google Maps Directions sạch; kiểm tra hydrate 3.8s xác nhận **3/3 `DESTINATION_RESOLVED`** đúng tuyến đường Bình Thạnh (`G19 Nguyễn Gia Trí`, `2D5 Nguyễn Văn Thương`, `24/5/17 Võ Oanh` — P. Thạnh Mỹ Tây / Bình Thạnh). |
| **Address Directions (`address_dir` — Level B2)** | **15 / 67** (`bt-001`..`bt-019`) | **15 / 15** (`100%`) | `1,472 ms` | 15/15 mở Google Maps Directions sạch (`MAPS_OPENED`), nhiều điểm hydrate tức thì thành `DESTINATION_RESOLVED` (`353 Phan Văn Trị`, `148 Phan Văn Trị`, `03 Bình Lợi`). **Lưu ý trung thực ở kiểm tra 3.8s:** `bt-001` (`40 Đường D5`) được Google Maps phân giải tới `NHA KHOA THÁI DƯƠNG D5 Bình Thạnh` (cùng số nhà/lân cận 40 D5) → xếp **`DESTINATION_AMBIGUOUS`**, chứng minh việc gắn nhãn *Địa chỉ chuẩn hóa (chưa khảo sát thực địa)* là hoàn toàn cần thiết. |
| **Landmark Directions (`landmark_dir` — Level C)** | **15 / 52** (gồm Hẻm 168 Nguyễn Gia Trí, Chợ Thanh Đa `bt-081`, Cầu Bình Lợi `bt-074`) | **15 / 15** (`100%`) | `1,477 ms` | 15/15 mở Google Maps Directions sạch (`MAPS_OPENED`); kiểm tra hydrate xác nhận `bt-049/053/054` trỏ đúng `168/23 Nguyễn Gia Trí` và **`bt-081` trỏ đúng `25 Bình Quới, Cư xá Thanh Đa`** (`DESTINATION_RESOLVED`, xác nhận sửa xong lỗi Phú Nhuận `DEF-G5D-02`). |
| **Search Only (`search_only` — Level D)** | **5 / 5** (`bt-034`, `bt-035`, `bt-051`, `bt-095`, `bt-102`) | **5 / 5** (`100%`) | `1,623 ms` | 5/5 mở Google Maps Search (`MAPS_OPENED` / `DESTINATION_AMBIGUOUS`) đúng khu vực Bình Thạnh (`@10.7992805,106.7085704,15z` cho `bt-035`) mà không ép chỉ đường nhầm chi nhánh. |
| **Kiểm toán 127/127 URL tự động** | **127 / 127** | `127/127` `URL_VALID` | — | 100% qua `isSafeGoogleMapsUrl`, đúng `https://www.google.com/maps/...?api=1`, độ dài `< 2048`, **0** rò rỉ tham số `origin=` chứa GPS người dùng. |

---

## 5. Đo Hiệu Năng Bản Production Build (`NODE_ENV=production`) & Bảo Mật Bundle

Đo thực tế trên bản biên dịch production (`npm run build` → `dist/`, Vite `8.3.8`, build trong `1.16s`) chạy qua `NODE_ENV=production PORT=3099 npx tsx server.ts`:

| Chỉ số hiệu năng / Tài nguyên | Kết quả đo thực tế | Đánh giá |
| :--- | :--- | :---: |
| **`dist/index.html`** | `1.97 kB` (`gzip: 0.94 kB`) | Đạt |
| **`dist/assets/index-BHuva7Bk.js`** | `2,248.61 kB` (`gzip: 585.55 kB`) | Chấp nhận cho MVP Demo *(đề xuất lazy split ở Phase 6 — `OBS-G5D-P2-01`)* |
| **`dist/assets/index-gItYzJV_.css`** | `139.30 kB` (`gzip: 22.86 kB`) | Đạt |
| **`dist/assets/maplibre-gl-worker-B9FtPRkf.mjs`** | `556.63 kB` (nạp riêng trên WebWorker) | Đạt |
| **`GET /api/health` (p50 / max)** | `4.0 ms` / `94.0 ms` (`503 B`) | Đạt |
| **`GET /api/public/vendors` (p50 / max)** | `2.7 ms` / `5.2 ms` (`10,386 B`) | Đạt |
| **`GET /api/admin/auth/status` (p50 / max)** | `1.9 ms` / `2.0 ms` (`114 B`) | Đạt |
| **Homepage Desktop `1440×900` (`networkidle` / DCL / TTFB)** | `613 ms` / `27 ms` / `4 ms` | Đạt |
| **Explore Map Desktop `1440×900` (`map-layer-pill` ready)** | `1,460 ms` | Đạt |
| **Explore Map Mobile `390×844` (`networkidle` / overflow)** | `2,727 ms` / **`0 px`** | Đạt |
| **Kiểm toán rò rỉ `dist/`** | **`0`** Candidate DB (`bt-*`, tên quán nguồn), **`0`** `osm_binh_thanh_odbl_reference.json`, **`0`** giá trị secret thật | Đạt |
| **Kiểm toán lỗi Console trình duyệt (6 viewport + Fallbacks)** | **`0` console errors**, **`0` uncaught page errors**, **`0 px` tràn ngang** (`1440/1280/1024/768/390/360px`) | Đạt |

---

## 6. Kiểm Chứng Sao Lưu & Khôi Phục SQLite Độc Lập

- **Tệp sao lưu nhất quán (`VACUUM INTO`):** `data/.local_backend/backups/checkpoint_g5d_verified.sqlite` (`495,616` bytes · SHA-256 `9a37f29f059abb211df6cf439efd60045ed386f6b12bbd0f0da05349e9bd65e2`).
- **Kiểm tra khôi phục cô lập (trên tệp tách biệt `/tmp/g5d_restore_test.sqlite`, đã xóa sạch sau khi kiểm thử):**
  - `PRAGMA integrity_check`: **`ok`** (`true`)
  - `totalCandidates`: **`127`**
  - `mapReferenceMarkerCount`: **`55`** (`30` tọa độ duy nhất, `9` mốc dùng chung)
  - `adminCount`: **`0`** (`needsBootstrap: true`)
  - `fieldVerifiedCount`: **`0`**, `publishedVendorCount`: **`0`**.

---

## 7. Kiểm Toán Lại Ma Trận Demo Map V4.0 (`DM-01` – `DM-23`)

| Phạm vi | Kết quả tái kiểm toán G5D V4.1 |
| :--- | :--- |
| **`DM-01` – `DM-03`** | **PASS** — 127/127 nguyên vẹn, tự phục hồi sau container recycle (`DEF-G5D-01`). |
| **`DM-04` – `DM-07`** | **PASS** *(đã sửa 2 lỗi từ V4.0)* — 55/55 pin OSM ODbL 1.0 đều nằm trong Bình Thạnh sau khi loại lỗi Phú Nhuận & Gò Vấp (`DEF-G5D-02`), nhãn `B·OSM` tách biệt `B·ĐC` (`DEF-G5D-04`), shared landmark switcher `Mốc·N` mở được toàn bộ 55 quán (`DEF-G5D-03`). |
| **`DM-08` – `DM-14`** | **PASS** — Đủ 127 quán trên danh sách, Smart Local Search hoạt động, 38/38 URL Google Maps mở thành công trên Chromium thật, không chỉ đường nhầm chi nhánh (`bt-035/095/102`), D14 gốc bảo toàn. |
| **`DM-15` – `DM-23`** | **PASS** — 0 rò rỉ Candidate DB/OSM JSON/secret trong `dist/`, chạy độc lập không cần Supabase, Real Pilot khóa, Final Design Lock nguyên vẹn, 85/85 tests PASS, `$0` chi phí, 0 lỗi P0/P1. |

---

## 8. Ma Trận Nghiệm Thu Cuối G5D (`G5D-01` – `G5D-30`)

**Tổng hợp trung thực:** **`28 PASS`** · **`2 PARTIAL`** *(các giới hạn P2 phi chặn đã ghi nhận minh bạch: `G5D-25` chưa cài ESLint độc lập & `G5D-27` bundle JS chưa lazy-split)* · **`0 FAIL`** · **`0 P0/P1 OPEN`**.

| ID | Hạng mục nghiệm thu G5D | Kết quả thực tế & Bằng chứng | Trạng thái |
| :--- | :--- | :--- | :---: |
| **G5D-01** | Final Design Lock & Brand Integrity (Phase 1) | Palette `#093B2C/#F7EFDC/#D89C42`, typography, Hero Homepage `01_home_1440.png` nguyên vẹn, không nhãn kỹ thuật nội bộ | **PASS** |
| **G5D-02** | Responsive 6 viewports (`1440/1280/1024/768/390/360px`) | `0 px` tràn ngang trên cả 6 viewport + Mobile Explore `04_explore_mobile_390.png` | **PASS** |
| **G5D-03** | Food Session & Smart Filtering (Phase 2) | Wizard 3 bước → `/results` hiển thị đúng `5` quán (`<= 5`), không tự nới lỏng bộ lọc ăn chay/dị ứng (Tests #48–#60 + Prod browser check) | **PASS** |
| **G5D-04** | Fair Discovery Formula & Determinism (Phase 3) | `E = (I+2)/(N+4)`, 10-pt bands, SHA-256 tie-break giữ nguyên không đổi (Tests #1–#47) | **PASS** |
| **G5D-05** | Surprise Me & Reroll Cap (Phase 3) | Khởi tạo *"Mở món bất ngờ"*, giới hạn tối đa 2 lượt đổi không lặp, khóa chỉ đường trên Public Demo (Prod browser + Unit tests) | **PASS** |
| **G5D-06** | Vendor Profile 6-Question Priority & Multi-Dimension Status (Phase 4A) | 5 chiều trạng thái tách biệt, không tự khẳng định *"Đang bán"* trực tiếp, giữ nút báo cáo cộng đồng | **PASS** |
| **G5D-07** | MapLibre GL JS + OpenFreeMap & Fallbacks (Phase 4C) | MapLibre v6 + `?url` worker chạy mượt, attribution OpenFreeMap/OSM rõ ràng, `?forceNoWebgl=1` & `?forceOfflineMap=1` hiển thị fallback an toàn | **PASS** |
| **G5D-08** | Smart Local Search & Old/New Bình Thạnh Aliases | Tìm có/không dấu, `D1/D2/D3`, `XVNT`, `FTU` trên đủ 127 hồ sơ + fallback Google Maps Search khi 0 kết quả | **PASS** |
| **G5D-09** | 3-Mode Isolation (`Public Demo` / `Internal Preview` / `Real Pilot`) | Ẩn danh nhận 18 synthetic places & `401/403` trên `/api/internal-preview/*`; Internal Preview yêu cầu Bearer session + toggle có Audit Log | **PASS** |
| **G5D-10** | Zero Candidate DB & OSM Extract Leak in Public Bundle | Quét `dist/` xác nhận `0` bản ghi Candidate DB, `0` `osm_binh_thanh_odbl_reference.json`, `0` secret thật | **PASS** |
| **G5D-11** | Candidate Source Preservation (`127/127`) | `data/demo/binh_thanh_places.json` nguyên vẹn 127 hồ sơ (`126 candidate` + `1 duplicate_review`) | **PASS** |
| **G5D-12** | Persistent OSM ODbL 1.0 Enrichment Survival (`DEF-G5D-01`) | `server/data/osm_binh_thanh_odbl_reference.json` + tự phục hồi `ensureLocationEnrichmentsPopulated()` đã vượt qua container recycle thực tế | **PASS** |
| **G5D-13** | GIS District Accuracy — Zero Phú Nhuận/Gò Vấp False Positives (`DEF-G5D-02`) | 55/55 pin OSM nằm gọn trong Bình Thạnh; 4 quán Thanh Đa trỏ đúng Chợ/Công viên Thanh Đa; `bt-061` hạ về B2 | **PASS** |
| **G5D-14** | Shared Landmark Accessibility — Zero Fake Offset GPS (`DEF-G5D-03`) | 30 tọa độ duy nhất / 9 mốc dùng chung hiển thị `Mốc·N` & `shared-landmark-picker` cho phép chọn mọi quán không bị đè pin | **PASS** |
| **G5D-15** | Clear Level B1 vs B2 Distinction (`DEF-G5D-04`) | `B·OSM` (2 quán có pin OSM) tách bạch hoàn toàn với `B·ĐC` (67 quán chỉ địa chỉ chuẩn hóa, `lat=null`) trên Map, Badge và Admin | **PASS** |
| **G5D-16** | Anti-Fake GPS & Anti-Fake Field Verification | `0` tọa độ `(0,0)`, `0` GPS bịa, `0` `field_verified`, API trả `400` nếu cố gửi `fieldVerified=true` | **PASS** |
| **G5D-17** | Official Google Maps URLs (`api=1`, `$0` Cost, No `origin=` Leak) | 127/127 URL qua `isSafeGoogleMapsUrl` (Test #67); 38/38 mẫu mở sống HTTP 200 trên Chromium thật | **PASS** |
| **G5D-18** | Split Navigation Policy (`D14` vs `D38`) | Public Demo khóa chỉ đường thân thiện; Internal Preview phân tầng A/B1/B2/C/D; Real Pilot bảo toàn 100% điều kiện `D14` | **PASS** |
| **G5D-19** | Duplicate & Multi-Address Branch Safety | `bt-035`, `bt-095`, `bt-102` giữ tại Level D (`search_only`, `lat=null`), không tự chọn nhánh | **PASS** |
| **G5D-20** | Admin Operations Console & Location Workspace | 7 tab `/admin` hoạt động đầy đủ với Express/SQLite; KPI Tab *Vị trí 127 quán* khớp `127/127`, `1 A`, `69 B (2 B1 · 67 B2)`, `52 C`, `5 D`, `55 / 0` | **PASS** |
| **G5D-21** | Owner Bootstrap Safety & Anti-Privilege Escalation (`DEF-G5D-05`) | Atomic `BEGIN IMMEDIATE` bootstrap, rate limit, hỗ trợ `ADMIN_BOOTSTRAP_SETUP_CODE`, chặn `403 OWNER_ROLE_PROTECTED` khi `admin` tạo/nâng `owner` | **PASS** |
| **G5D-22** | Clean Admin State For Product Owner Handoff | SQLite hiện hành có `adminCount = 0` (`needsBootstrap: true`), không tạo sẵn mật khẩu mặc định | **PASS** |
| **G5D-23** | Publication Gate & Immutable Audit Logs | 10-check Publication Gate (`422`), 6-point Post-Publication Validation, trigger SQLite chặn `DELETE/UPDATE` trên `audit_logs` | **PASS** |
| **G5D-24** | SQLite Consistent Backup & Isolated Restore | `checkpoint_g5d_verified.sqlite` (`495,616 B`, SHA-256 `9a37f29f...`) khôi phục cô lập `integrityOk: true`, đủ `127` ứng viên & `55` pin OSM | **PASS** |
| **G5D-25** | Build, TypeScript & Static Analysis Transparency | `vite build` **PASS** (`1.16s`), `tsc --noEmit` **PASS** (`0` lỗi), **`85/85` automated tests PASS**. *(Ghi nhận P2: chưa cấu hình ESLint riêng trong `package.json`)* | **PARTIAL** *(P2)* |
| **G5D-26** | Zero Browser Console / Runtime Errors | `0` console errors & `0` page errors qua toàn bộ kịch bản Chromium QA (Desktop + Mobile + Fallbacks) | **PASS** |
| **G5D-27** | Production Build Performance | Homepage `613 ms`, API p50 `< 4 ms`, Explore `1,460 ms` desktop / `2,727 ms` mobile (`0px` overflow). *(Ghi nhận P2: main chunk `585.55 kB` gzip nên lazy-split ở Phase 6)* | **PARTIAL** *(P2)* |
| **G5D-28** | Privacy & Personal Geolocation Safety | Không lưu GPS cá nhân vào `sessionStorage`/`localStorage`/URL Google Maps; không lưu Bearer token/127 hồ sơ vào Web Storage | **PASS** |
| **G5D-29** | Supabase Artifacts Preserved & Gate 5.1 Honesty | Toàn bộ `supabase/migrations/0001–0007*.sql`, `SupabasePhase5DataProvider`, scripts RLS/import nguyên vẹn; Gate 5.1 giữ nguyên trạng thái chưa phê duyệt | **PASS** |
| **G5D-30** | Zero Unapproved Scope / Real Pilot Locked / Phase 6 Not Started | `APP_DATA_MODE=demo`, `ENABLE_REAL_PILOT=false`, `PILOT_KILL_SWITCH=false`, `published_vendors = 0`, `$0` chi phí, chưa mở Phase 6 | **PASS** |

---

## 9. Thang Điểm Nghiệm Thu Độc Lập (100 Điểm)

| Nhóm tiêu chí | Điểm tối đa | Điểm đạt | Cơ sở chấm điểm |
| :--- | :---: | :---: | :--- |
| 1. UI/UX, Final Design Lock & Responsive (Phase 1) | 15 | **15 / 15** | 6 viewports `0px` tràn ngang, visual screenshot sạch, không nhãn kỹ thuật nội bộ |
| 2. Food Session, Filtering, Fair Discovery & Surprise Me (Phase 2–3) | 15 | **15 / 15** | Đủ hard constraints, tối đa 5 quán, công thức Fair Discovery giữ nguyên, reroll cap = 2 |
| 3. MapLibre Real-World Layer, GIS Quality & OSM ODbL (Phase 4 + D38) | 20 | **19.5 / 20** | 55 pin chuẩn Bình Thạnh sau sửa `DEF-G5D-01..04`, shared landmark picker mượt (`-0.5` do phụ thuộc mật độ số nhà OSM nên 67 B2 chưa có pin bản đồ — giới hạn khách quan nguồn mở) |
| 4. Google Maps Navigation & Search Accuracy | 15 | **14.5 / 15** | 127/127 URL hợp lệ, 38/38 mở sống HTTP 200, 0 rò rỉ `origin=` (`-0.5` do 1 số địa chỉ B2 như `bt-001` có thể giải ra cơ sở lân cận cùng số nhà trên Google Maps — đã cảnh báo rõ trên UI) |
| 5. Local Backend, Admin Console, Backup & Data Integrity (Phase 5) | 15 | **15 / 15** | SQLite + 7 tab Admin + `VACUUM INTO` backup/restore cô lập + 10-check Gate + 127/127 nguyên vẹn |
| 6. Security, RBAC, Privacy & Bundle Isolation | 10 | **10 / 10** | Đóng triệt để `DEF-G5D-05` (Owner bootstrap & privilege escalation), `0` leak trong `dist/` |
| 7. Engineering Quality, Tests & Production Performance | 10 | **8.5 / 10** | `85/85` tests PASS, `vite build` & `tsc` PASS, API `< 4ms`, `0` console error (`-1.0` main JS bundle `585 kB` gzip chưa lazy-split, `-0.5` chưa có ESLint riêng) |
| **TỔNG ĐIỂM NGHIỆM THU G5D** | **100** | **97.5 / 100** | **Đạt chuẩn Functional MVP Demo — Không còn lỗi P0/P1** |

---

## 10. Mức Độ Sẵn Sàng Chuyển Sang Phase 6 & Hành Động Bắt Buộc Cho Product Owner

1. **Hành động bắt buộc của Product Owner trước khi chia sẻ URL Demo công khai:**
   - Truy cập `/admin` để **tự khởi tạo tài khoản `owner` đầu tiên** (hiện `adminCount = 0`), **hoặc** cấu hình biến môi trường `ADMIN_BOOTSTRAP_SETUP_CODE=<mã bí mật>` / `ADMIN_BOOTSTRAP_DISABLED=true` nếu không muốn mở form bootstrap từ xa.
2. **Đề xuất ưu tiên khi Product Owner chính thức mở Phase 6:**
   - Áp dụng `React.lazy()` code-splitting cho `/admin` và `InteractiveMapLibreView` để giảm mạnh kích thước bundle đầu (`OBS-G5D-P2-01`).
   - Bổ sung cấu hình ESLint độc lập bên cạnh `tsc --noEmit` (`OBS-G5D-P2-02`).
   - Triển khai Analytics & Community Report Moderation Pipeline (idempotent impression 50%/1s, hàng đợi kiểm duyệt, xuất CSV ẩn danh) theo lộ trình Phase 6.
3. **Phán quyết đề xuất tại G5D:** **`G5D — READY FOR PRODUCT OWNER APPROVAL (FUNCTIONAL MVP DEMO)`** — Dừng tại G5D chờ Product Owner nghiệm thu và quyết định chuyển sang Phase 6.

---

## 11. Ghi Nhận Phê Duyệt Chính Thức Từ Product Owner (`D41` — 2026-12-01)

- **Trạng thái chính thức:** **`G5D — OFFICIALLY APPROVED BY PRODUCT OWNER (FUNCTIONAL MVP DEMO)`** theo quyết định **`D41`** (`docs/DECISIONS.md`).
- **Phạm vi phê duyệt:** Functional MVP Demo phục vụ môn học Vibe Coding.
- **Bảo toàn trung thực kiểm định:** Giữ nguyên toàn bộ kết quả kiểm toán độc lập `97.5 / 100` và ma trận **`28 PASS · 2 PARTIAL (P2: G5D-25, G5D-27) · 0 FAIL`** (không tự đổi các tiêu chí chưa kiểm chứng sang `PASS`). Ghi nhận thêm `OBS-G5D-P2-01` (`AdminAnalyticsWorkspace` code-splitting `React.lazy()`) đã được giải quyết một phần trong Phase 6, còn Gate 5.1 Remote Supabase & Real Pilot tiếp tục giữ trạng thái tạm hoãn/khóa theo chấp thuận của Product Owner.
- **Khóa phạm vi & Checkpoint:** Toàn bộ tính năng G5D đã được khóa trong checkpoint cuối Phase 6 (`CHECKPOINT-P6-GATE6-20261201`, `docs/PHASE_6_HANDOFF_CHECKPOINT.md`), dự án chuyển sang trạng thái **`PHASE 7 READY`**.
