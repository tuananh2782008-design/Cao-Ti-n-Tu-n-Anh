# GÓC ĂN NGON — BÁO CÁO KIỂM ĐỊNH CUỐI CÙNG GATE 4.2 (FINAL ACCEPTANCE AUDIT)

- **Ngày kiểm định:** `2026-11-27`
- **Chế độ vận hành hiện tại:** `APP_DATA_MODE=demo`, `ENABLE_REAL_PILOT=false`
- **Cơ sở dữ liệu hiện trạng:** `127` hồ sơ Candidate Database (`data/demo/binh_thanh_places.json`, giữ nguyên không xóa), `0` hồ sơ Published Database, `0` tọa độ GPS xác minh thực địa (`verified_point`), `16` điểm/vùng Synthetic Demo Fixtures trên bản đồ.
- **Trạng thái kết nối ngoài:** Chưa kết nối Supabase, chưa kích hoạt Pilot, chưa import dữ liệu sản xuất.
- **Trạng thái nghiệm thu:** **`APPROVED BY PRODUCT OWNER — GATE 4.2 OFFICIAL APPROVAL (2026-11-27)`** *(Chuyển sang Phase 5 — Database, Supabase & Admin sau khi nhận Master Prompt Phase 5; xem `docs/PHASE_4_HANDOFF_CHECKPOINT.md`)*.

---

## 1. Các vấn đề phát hiện trong đợt kiểm định & 2. Mức độ nghiêm trọng

| Mã | Hạng mục kiểm định | Mô tả vấn đề phát hiện trước khi sửa | Mức độ | Trạng thái |
|---|---|---|---|---|
| **AUDIT-01** | **Privacy (`sessionStorage`)** | Khi người dùng bật `Locate Me`, `InteractiveMapLibreView` gọi `map.easeTo` tới tọa độ GPS cá nhân và phát sự kiện `moveend` → `ExplorePage` gọi `saveMapSessionState({ center, searchAreaBounds })`, vô tình lưu tọa độ GPS cá nhân chính xác 5 chữ số thập phân (~1,1m) vào `sessionStorage` (`goc_an_ngon_explore_map_state_v4`). Tài liệu trước cũng ghi sai tên key (`gan_map_session_v1`). | **HIGH** | **ĐÃ SỬA & KIỂM CHỨNG** |
| **AUDIT-02** | **Candidate DB Isolation & Bundle** | `getBinhThanhPlaces()` và `getBinhThanhPlaceBySlug()` không kiểm tra `APP_DATA_MODE` / `ENABLE_REAL_PILOT`, nên nếu bật `production` hoặc `ENABLE_REAL_PILOT=true`, toàn bộ 127 hồ sơ ứng viên vẫn lọt ra `/explore`, `/vendors/:slug` và các luồng tìm kiếm/đề xuất. Ngoài ra, import tĩnh `binh_thanh_places.json` đưa toàn bộ 127 hồ sơ vào bundle JS client. | **HIGH** | **ĐÃ SỬA (Fail-Closed Runtime + Build-Time Prod Strip)** *(còn lưu ý Demo bundle ở Mục 7)* |
| **AUDIT-03** | **Visual QA (`768px`, `1024px`, `360px`)** | (a) Nút `"Tìm trong vùng bản đồ này"` chồng lấn trực tiếp lên badge `"Nền địa lý thật · 14 điểm/vùng mô phỏng"` ở `768px` và `1024px`. (b) Ở `360px`, thẻ Quick Preview không giới hạn `max-h` đủ chặt nên che phủ badge trên cùng và bị cắt mất nút hành động đáy (`Mở hồ sơ`, `Báo cáo`). | **HIGH** | **ĐÃ SỬA & CHỤP LẠI** |
| **AUDIT-04** | **Hiệu năng render thực tế (`N=1.000` DOM)** | Báo cáo cũ chỉ chạy benchmark JS spatial (`6,48 ms`) mà chưa đo render WebGL thực tế. Khi đo thật trên Chromium với `1.000` điểm, danh sách đồng bộ bên trái render cả `1.000` thẻ `<li>` cùng lúc tạo ra `24.593` DOM nodes (`mapIdleMs = 4.620 ms`). | **MEDIUM** | **ĐÃ ĐO THẬT & TỐI ƯU (`1.171` DOM nodes, `3.638 ms`)** |
| **AUDIT-05** | **Độ chính xác báo cáo tên đường Bình Thạnh** | `map-data-policy.ts`, `binh-thanh-catalog.ts` và `vendor-profile-model.ts` gộp lẫn **đường thực sự đổi tên** (`D1, D2, D3`) với **đường không đổi tên** (`Đường D5`), **viết tắt** (`XVNT`, `UVK`) và **mốc địa lý** (`FTU CSII`, `Hàng Xanh`), làm báo cáo Phase 4B đếm nhầm `44 (34,6%)` thay vì đúng **`19 (15,0%)`**. | **MEDIUM** | **ĐÃ SỬA & ĐỒNG BỘ TÀI LIỆU** |
| **AUDIT-06** | **Nhãn báo cáo Demo cục bộ & Chồng thẻ Legend/Preview** | (a) Nhãn báo cáo cục bộ chưa ghi rõ chữ `"Demo cục bộ"`. (b) Ở `1280px`, nếu mở đồng thời cả `Map Legend` và `Quick Preview` cùng lúc thì mép trái `Map Legend` bị `Quick Preview` che nhẹ. | **LOW** | **(a) ĐÃ SỬA / (b) GHI NHẬN TỒN ĐỌNG LOW** |

---

## 3. Các chỉnh sửa đã thực hiện (không xóa `data/demo/binh_thanh_places.json`, không thay đổi Business Rules)

1. **Chặn rò rỉ GPS cá nhân qua `sessionStorage` (`src/lib/map-data-policy.ts`, `src/pages/ExplorePage.tsx`):**
   - Xuất `MAP_STATE_STORAGE_KEY = 'goc_an_ngon_explore_map_state_v4'` và hàm thuần `sanitizePersistedMapSessionState(state, activeUserLocation)`.
   - Khi `userLocation` đang bật, `center` luôn được khử về `BINH_THANH_DEFAULT_VIEW.center` (`10.80586, 106.71265`) và `searchAreaBounds` đặt về `null` trước khi ghi `sessionStorage`. URL chia sẻ (`serializeExploreDeepLink`) xác nhận không chứa `lat/lng/center`.
2. **Bảo vệ fail-closed cho 127 hồ sơ Candidate DB (`src/lib/binh-thanh-catalog.ts`, `src/lib/binh-thanh-map.ts`, `src/pages/ExplorePage.tsx`, `vite.config.ts`):**
   - Thêm `isCandidateDatabaseAllowedInPublicUI()` chỉ trả `true` khi `dataMode === 'demo' && !enableRealPilot`.
   - `getBinhThanhPlaces()` trả `[]` và `getBinhThanhPlaceBySlug()` trả `null` (dẫn tới trang 404 an toàn) khi ở chế độ `production` hoặc `enableRealPilot = true`.
   - Thêm plugin Vite điều kiện `exclude-candidate-db-in-production` trong `vite.config.ts`: khi build `APP_DATA_MODE=production` hoặc `ENABLE_REAL_PILOT=true`, `data/demo/binh_thanh_places.json` bị thay bằng `export default []` ngay lúc build (kiểm chứng trực tiếp `0` kết quả chuỗi `"Cơm chay Diệu Hương"` trong bundle production).
3. **Tách bạch 3 từ điển địa danh & sửa số liệu audit 127 quán (`src/lib/map-data-policy.ts`, `src/lib/vendor-profile-model.ts`, `docs/PHASE_4B_MAP_RESEARCH_AND_BLUEPRINT.md`):**
   - Tách rõ: (1) `BINH_THANH_OLD_NEW_STREET_ALIASES` chỉ gồm `D1 ↔ Nguyễn Văn Thương`, `D2 ↔ Nguyễn Gia Trí`, `D3 ↔ Võ Oanh` (**19 bản ghi / 127 = 15,0%** — `Đường D5` không đổi tên); (2) `BINH_THANH_STREET_ABBREVIATIONS` (`XVNT`, `UVK`, `ĐBP`, `BĐT`, `NTL`, `LQĐ`, `PVT`, `PVĐ`, `ĐBL`, `QL13`); (3) `BINH_THANH_REFERENCE_LANDMARKS` (`FTU CSII · 15 Đường D5`, `Ngã tư Hàng Xanh`, `Chợ Bà Chiểu`, `ĐH Hutech`, `ĐH GTVT`).
   - Ghi nhãn rõ `"báo cáo Demo cục bộ trong phiên (chưa kiểm duyệt — không tự sửa dữ liệu gốc)"`.
4. **Tối ưu danh sách đồng bộ & sửa layout overlay (`src/pages/ExplorePage.tsx`, `src/components/InteractiveMapLibreView.tsx`):**
   - Phân trang danh sách đồng bộ bản đồ (`24` mục/trang + nút `"Xem thêm"`), giữ toàn bộ điểm vẽ & cluster trên WebGL MapLibre trong khi giảm DOM ở `N=1.000` từ `24.593` xuống `1.171` nodes.
   - Đưa nút `"Tìm trong vùng bản đồ này"` xuống `top-[52px]` để không bao giờ đè badge góc trái trên ở `768px`/`1024px`; giới hạn `max-h` và cuộn trong cho Quick Preview (`bottom-11 max-h-[calc(100%-6.75rem)]`) và Map Legend trên `360px`/`390px`.

---

## 4. Kết quả đo đạc và kiểm thử lại (chỉ báo cáo số liệu đo thực tế)

### 4.1. Phân biệt rõ Benchmark JS Spatial vs Hiệu năng Render Bản đồ Thực tế trên Chromium

- **Pure JS Spatial Pipeline (`runClientSpatialBenchmark`, không phải render bản đồ):** `30`: `0,526 ms` | `100`: `0,242 ms` | `300`: `0,742 ms` | `1.000`: `6,480 ms`.
- **Hiệu năng Render MapLibre GL JS + OpenFreeMap thực tế trên Headless Chromium (SwiftShader CPU WebGL, đo bằng Playwright):**

| Kịch bản đo thực tế (Chromium) | Số điểm trên bản đồ | Map Ready (`ms`) | Map Full Idle (`ms`) | Pan & Zoom (`ms`) | FPS thực (`rAF`) | Avg Frame (`ms`) | JS Heap (`MB`) | DOM Nodes | Map Requests | Console Errors |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Desktop `1440×900` · `N=30` | `30` | `3.398` | `3.747` | `1.028` | `60,0` | `16,7` | `73,1` | `1.313` | `30` | `0` |
| Desktop `1440×900` · `N=100` | `100` | `2.748` | `2.962` | `1.045` | `59,0` | `16,9` | `73,1` | `2.993` | `24` | `0` |
| Desktop `1440×900` · `N=300` | `300` | `2.853` | `3.163` | `1.038` | `58,0` | `17,2` | `73,1` | `7.793` | `24` | `0` |
| Desktop `1440×900` · `N=1.000` *(trước tối ưu DOM)* | `1.000` | `4.276` | `4.620` | `1.042` | `60,0` | `16,7` | `73,1` | `24.593` | `24` | `0` |
| Desktop `1440×900` · `N=1.000` *(sau tối ưu phân trang)* | `1.000` | — | **`3.638`** | — | — | — | `73,1` | **`1.171`** | — | `0` |
| Mobile `390×844` · `4x CPU + Slow 4G` · `N=300` | `300` | `50.647`* | `51.022`* *(Map delta: `2.270 ms`)* | `1.086` | `60,0` | `16,7` | `73,1` | `7.793` | `22` | `0` |
| **WebGL Fallback** (`?forceNoWebgl=1`) | `0` (Fallback UI) | `1.366` | — | — | — | — | — | — | `0` | `0` |
| **Offline Fallback** (`?forceOfflineMap=1`) | `0` (Fallback UI) | `607` | — | — | — | — | — | — | `0` | `0` |

*\*Giải thích trung thực về số `50.647 ms` ở Mobile Slow 4G:* Do môi trường đo chạy Vite dev server (phục vụ hàng trăm file ESM chưa bundle + `maplibre-gl` qua băng thông giả lập 1,6 Mbps), phần tải trang dev mất `48.752 ms`; **thời gian khởi tạo bản đồ MapLibre + tải tile OpenFreeMap + cluster 300 điểm thực tế từ lúc mount wrapper tới Idle là `2.270 ms`** (`51.022 - 48.752 ms`).

### 4.2. Kiểm chứng Privacy thực tế trên Chromium (GPS giả lập `10.812345, 106.709876`)
- Bấm `[data-testid="locate-me-btn"]` → UI hiển thị thông báo khoảng cách theo `"vị trí của bạn"` (`locationNoticeVisible: true`).
- Sau khi MapLibre hoàn tất `easeTo` + `moveend` (`1.400 ms`):
  - `sessionStorage['goc_an_ngon_explore_map_state_v4'].center` = `{ lat: 10.80586, lng: 106.71265 }` (mốc công cộng FTU CSII, **KHÔNG** phải GPS người dùng).
  - `searchAreaBounds` = `null`.
  - Rò rỉ trong `sessionStorage`: **`false`** | `localStorage`: **`false`** | URL: **`false`** | Outbound Network: **`false`**.
  - `goc_an_ngon_phase3_exposure_demo_v1` bị ghi từ Explore Map: **`false`** (`localKeys: []`).

### 4.3. Kiểm chứng ma trận công nghệ (công thức chính xác)
Công thức: `Tổng = 0.20×C1 + 0.20×C2 + 0.15×C3 + 0.15×C4 + 0.10×C5 + 0.10×C6 + 0.05×C7 + 0.05×C8`
- **MapLibre GL JS + OpenFreeMap / Protomaps:** `0.20(9.5) + 0.20(7.5) + 0.15(9.5) + 0.15(9.0) + 0.10(7.0) + 0.10(9.5) + 0.05(9.5) + 0.05(9.5)` = **`8.775`** (`8.78/10`)
- **Mapbox GL JS:** `0.20(7.5) + 0.20(7.5) + 0.15(9.5) + 0.15(9.0) + 0.10(8.0) + 0.10(8.5) + 0.05(6.5) + 0.05(8.5)` = **`8.175`** (`8.18/10`)
- **Google Maps Platform:** `0.20(6.0) + 0.20(9.5) + 0.15(7.0) + 0.15(8.5) + 0.10(9.5) + 0.10(8.0) + 0.05(6.5) + 0.05(8.5)` = **`7.925`** (`7.93/10`)
- **Leaflet + CARTO / Stadia:** `0.20(9.0) + 0.20(7.5) + 0.15(6.0) + 0.15(8.0) + 0.10(7.0) + 0.10(9.0) + 0.05(9.5) + 0.05(7.5)` = **`7.850`** (`7.85/10`)

### 4.4. Kiểm chứng 6 Viewport & Hồi quy toàn bộ tính năng
- **6 viewports (`360px, 390px, 768px, 1024px, 1280px, 1440px`):** `overflowX = 0px`, `brokenImgs = 0`, `consoleErrors = 0`, tên đường đọc rõ (`Nguyễn Gia Trí`, `Võ Oanh`, `Ung Văn Khiêm`, `Xô Viết Nghệ Tĩnh`), attribution OpenFreeMap/OpenMapTiles/OSM hiển thị đầy đủ.
- **Hồi quy 7 route cốt lõi:** `/` (Landing), `/food-session`, `/results` (Fair Discovery), `/surprise` (Surprise Me), `/vendors/demo-v02`, `/vendors/com-chay-dieu-huong`, `/vendors/demo-v09` (chặn 404 theo BR05/BR06/BR23) — **100% PASS, 0px overflow, 0 broken images, 0 console errors**.

---

## 5. Ảnh chụp & Video kiểm thử thực tế (lưu tại `.aistudio/artifacts/computer_use/`)
- `r15-vw-1440.png` — Desktop `1440×900` Split-View + Quick Preview + MapLibre OpenFreeMap
- `r16-vw-1280.png` — Desktop `1280×800` + Map Legend + Quick Preview
- `r16-vw-1024.png` — Laptop `1024×768` (đã sửa lỗi chồng badge `"Tìm trong vùng bản đồ này"`)
- `r15-vw-768.png` — Tablet `768×1024`
- `r16-vw-390.png` — Mobile `390×844` Map-First + FTU CSII landmark + Markers/VÙNG + 3-state Bottom Sheet
- `r16-vw-360.png` — Mobile nhỏ `360×800` (đã sửa tràn Quick Preview, giữ thoáng badge & attribution)
- `r16-gate42-audit-walkthrough.webm` — Video tương tác thực tế (pan, Search This Area, đa điểm, Map Legend, Smart Local Search `"D2"`, lọc khung giờ tối, chuyển responsive)

---

## 6. Kết quả Build, Lint và Test
- **Unit & Integration Tests (`npx --yes tsx --test src/lib/*.test.ts`):** **`56 / 56 PASS`** (`0` fail, gồm 4 test kiểm định Gate 4.2 mới + 52 test hiện có đã siết chặt `hasOldNewStreetAliasCount === 19`).
- **TypeScript (`npm run lint` / `tsc --noEmit`):** **PASS (0 lỗi)**.
- **Production Demo Build (`npm run build`):** **PASS**.
- **Production Bundle Isolation Check (`APP_DATA_MODE=production npx vite build`):** **PASS (`0` bản ghi Candidate DB trong JS bundle)**.

---

## 7. Vấn đề tồn đọng & Rủi ro cần lưu ý
1. **[LOW — Kiến trúc Demo Bundle]:** Trong bản build **Demo Mode** (`APP_DATA_MODE=demo`), tệp `data/demo/binh_thanh_places.json` vẫn nằm trong JS bundle phía client để phục vụ duyệt Demo không cần backend. Khi chuyển sang Phase 5, bắt buộc chuyển 127 bản ghi ứng viên vào bảng nội bộ trên Supabase có RLS chỉ dành cho Admin, không phục vụ qua client static JSON. *(Bản build `APP_DATA_MODE=production` hiện đã chặn sạch bằng Vite plugin.)*
2. **[LOW — Visual `1280px` đồng thời]:** Nếu người dùng cố tình mở đồng thời cả `Map Legend` lẫn `Quick Preview` trên khung bản đồ `1280px`, mép trái của `Map Legend` bị `Quick Preview` che một phần nhỏ (có thể cải thiện nhỏ ở Phase 5 bằng cách tự đóng `Map Legend` khi chọn marker).
3. **[OPERATIONAL — OpenFreeMap Non-SLA]:** OpenFreeMap công khai không có SLA thương mại; fallback sang Danh sách + `BinhThanhMap` SVG đã hoạt động, cần theo dõi thực tế trước khi quyết định tự host Protomaps `.pmtiles`.

---

## 8. Đánh giá mức độ sẵn sàng cho Phase 5 (Phase 5 Readiness Review)

| # | Thành phần kiến trúc | Trạng thái | Chi tiết & Phụ thuộc cần hoàn thiện ở Phase 5 |
|---|---|---|---|
| 1 | **Database Schema** | Sẵn sàng thiết kế | Có đặc tả kiểu dữ liệu Domain + 5 chiều trạng thái; Phase 5 cần tạo SQL migrations Postgres/PostGIS (`vendors`, `vendor_locations`, `menu_items`, `vendor_schedules`, `exposure_events`, `community_reports`, `candidate_vendors`). |
| 2 | **API Contract** | Sẵn sàng khung | Đã tách luồng read-only public vs write reports; Phase 5 cần thiết kế REST/RPC endpoints kèm validation & rate limiting. |
| 3 | **Vendor ID & Location ID** | Sẵn sàng | Đã tách 1 Vendor có nhiều `pointId` (`sellingPoints[]`); Phase 5 ánh xạ thành quan hệ `1:N` (`vendors.id` → `vendor_locations.id`). |
| 4 | **Menu Item** | Sẵn sàng | Đã có `VendorMenuItemModel` kèm đơn vị giá, cờ chay, dị ứng/nhiễm chéo fail-closed (BR13). |
| 5 | **Vendor Schedule** | Sẵn sàng | Hỗ trợ múi giờ `Asia/Ho_Chi_Minh`, ca qua đêm và trạng thái `unverified_missing`; tách biệt khỏi trạng thái mở cửa thực tế. |
| 6 | **Candidate DB** | Đã cô lập | 127 bản ghi đã có guard fail-closed ở runtime + build production; Phase 5 đưa vào bảng `candidate_vendors` bảo vệ bằng Admin RLS. |
| 7 | **Published DB** | Sẵn sàng (`0` bản ghi) | Chưa có hồ sơ công bố thật; chỉ nhận dữ liệu sau quy trình khảo sát + đồng thuận + duyệt Admin (Gate G2). |
| 8 | **Exposure Events** | Sẵn sàng | `ExposureProvider` interface đã tách khỏi UI; Phase 5 thay `localStorage` adapter bằng Postgres/Supabase RPC idempotent (`UNIQUE(session_id, mode, event_type, vendor_id)`). |
| 9 | **Community Reports** | Sẵn sàng | Có đủ danh mục (`closed_today`, `relocated`, `not_found`, `wrong_info`, `hygiene`, `suspected_illness`), `suggestedLocationNote`, `moderationStatus: 'pending_review'`, không tự ghi đè dữ liệu gốc. |
| 10 | **Verification Workflow** | Chờ xây dựng ở Phase 5 | Cần màn hình duyệt Admin nối DB thật: duyệt hồ sơ ứng viên → xác minh GPS thực địa → ghi `verified_at`/`expires_at` → công bố `Published DB`; duyệt báo cáo cộng đồng & tạm ẩn phòng ngừa sự cố y tế. |
| 11 | **Data Provider** | Sẵn sàng | `VendorDataProvider` và `ExposureProvider` đã decoupling; chỉ cần cắm Supabase adapter ở Phase 5. |
| 12 | **MapEngineAdapter** | Sẵn sàng | `MapLibre GL JS + OpenFreeMap` đã bọc sạch sau `MapEngineAdapter`, có fallback WebGL/Offline và sẵn đường nâng cấp Protomaps `.pmtiles`. |

---

## 9. Các quyết định cần Product Owner phê duyệt tại Gate 4.2

1. **Phê duyệt (hoặc yêu cầu bổ sung) Gate 4.2** cho toàn bộ phạm vi Phase 4A–4F ở chế độ Demo (`APP_DATA_MODE=demo`, `ENABLE_REAL_PILOT=false`).
2. **Xác nhận phạm vi Phase 5 (Backend, Supabase Schema, Auth/RLS & Verification Workflow):** Có bật triển khai kết nối Supabase + Admin Moderation Queue trước khi nhập dữ liệu khảo sát thực địa (Gate G2) hay không.
3. **Xác nhận xử lý tồn đọng mức Low:** Có đồng ý đưa việc tự đóng `Map Legend` khi chọn marker và việc tách Candidate DB khỏi Demo bundle vào backlog đầu Phase 5 hay không.

**QUYẾT ĐỊNH CHÍNH THỨC CỦA PRODUCT OWNER (2026-11-27):** **`GATE 4.2 OFFICIALLY APPROVED`** *(Xem `docs/DECISIONS.md` mục `D29–D30` và checkpoint kết thúc Phase 4 tại `docs/PHASE_4_HANDOFF_CHECKPOINT.md`)*.
