# PHASE 4C–4F — BÁO CÁO TRIỂN KHAI BẢN ĐỒ TƯƠNG TÁC, STREET VENDOR MAPPING & QA (GATE 4.2)

- **Dự án:** Góc Ăn Ngon (quanh FTU Cơ sở II — Quận Bình Thạnh, TP.HCM)
- **Môi trường hiện tại:** `APP_DATA_MODE=demo`, `ENABLE_REAL_PILOT=false`
- **Cổng phê duyệt:** **GATE 4.2 — ĐÃ PHÊ DUYỆT CHÍNH THỨC (2026-11-27)** *(Phạm vi Demo; tiếp tục giữ `APP_DATA_MODE=demo`, `ENABLE_REAL_PILOT=false`; xem checkpoint bàn giao tại `docs/PHASE_4_HANDOFF_CHECKPOINT.md`)*
- **Kiến trúc bản đồ chính thức (theo Gate 4.1 / D25–D28):** MapLibre GL JS v5 + OpenFreeMap (Vector Map) thông qua `MapEngineAdapter`, dự phòng bằng Danh sách quán & Sơ đồ minh họa SVG (`BinhThanhMap`).

---

## 1. Kiến trúc bản đồ đã triển khai

| Thành phần | Tệp triển khai | Vai trò & Ràng buộc |
|---|---|---|
| **Data Policy & 5-Layer Separation** | `src/lib/map-data-policy.ts` | Tách bạch tuyệt đối: (1) Real Geographic Base Map (OpenFreeMap), (2) Real Public Landmarks (`FTU_CSII_LANDMARK` tại 15 Đường D5), (3) Synthetic Demo Map Fixtures (`isSimulatedDemo: true`, `publishedEligible: false`, 16 bản ghi kiểm thử gồm 14 điểm/vùng hợp lệ + 1 thiếu tọa độ `null` + 1 placeholder `(0,0)` bị chặn), (4) 127 Candidate DB (0 tọa độ GPS xác minh, không dựng pin giả), (5) Published Production Profiles (`0` bản ghi trong Demo Mode). |
| **Map Engine Adapter** | `src/lib/map-engine-adapter.ts` | Cô lập hoàn toàn phụ thuộc MapLibre GL JS + OpenFreeMap (`https://tiles.openfreemap.org/styles/positron`), biến đổi style sang bảng màu **Contemporary Saigon** (`#13100D` nền đất, `#11222A` sông/kênh Sài Gòn, `#4E3E2A`/`#7C5A2B` hệ thống đường, `#EFE5D6` nhãn tiếng Việt), sinh GeoJSON điểm & vùng bán, Smart Fit Bounds, kiểm tra WebGL và benchmark spatial client-side. |
| **Interactive Map Renderer** | `src/components/InteractiveMapLibreView.tsx` | Singleton MapLibre GL JS + WebGL clustering (`cluster: true`), lớp vùng bán dự kiến nét đứt (`fill` + `line-dasharray`), hệ thống marker không chỉ dùng màu, Quick Preview Card, Map Legend có thể thu gọn, nút Search This Area / Fit Bounds / Recenter FTU / Locate Me (opt-in), thanh Attribution luôn rõ ràng (`OpenFreeMap © OpenMapTiles · Data © OpenStreetMap contributors`), cùng 2 trạng thái dự phòng WebGL & Offline. |
| **Explore Map & Split-View Shell** | `src/pages/ExplorePage.tsx` | Desktop Split-View (`~42%` danh sách đồng bộ trái / `~58%` bản đồ sticky phải), Mobile Map-First + Bottom Sheet 3 mức (`Thu gọn` / `Vừa` / `Mở rộng`), bảo toàn ngữ cảnh qua `sessionStorage` (không lưu tọa độ GPS cá nhân), chuyển đổi lớp `Bản đồ thật + Điểm mô phỏng` ↔ `Sơ đồ minh họa SVG · 127 ứng viên` ↔ `Chỉ xem danh sách`. |
| **Schematic SVG Fallback** | `src/components/BinhThanhMap.tsx` | Giữ nguyên sơ đồ minh họa 8 cụm tuyến đường Bình Thạnh cho 127 bản ghi ứng viên, gắn nhãn công khai **"Sơ đồ minh họa (SVG) — không phải tọa độ GPS xác minh thực địa (D14 & D25)"**. |
| **Vite Worker Config** | `vite.config.ts` | Loại `maplibre-gl` khỏi `optimizeDeps` để ESM Web Worker (`maplibre-gl-worker.mjs`) nạp ổn định không lỗi 504 ở cả dev và production build. |

---

## 2. Sáu nhóm chức năng bắt buộc (Section 04)

1. **Interactive Map & List:** Đồng bộ hai chiều bản đồ ↔ danh sách (chọn thẻ danh sách làm nổi bật marker/bay tới điểm; bấm marker mở Quick Preview & đồng bộ mục danh sách); Desktop Split-View; Mobile Map-First + Bottom Sheet 3 trạng thái; giữ nguyên bộ lọc, mục đang chọn và vùng nhìn khi mở `/vendors/:slug` rồi quay lại.
2. **Smart Map Filtering:** Tái sử dụng đúng taxonomy & `matchesPriceSegment` / `SortOptionId` của Phase 2 (món ăn, phân khúc giá, khoảng cách đường thẳng, khẩu vị, mặt tiền/hẻm, khu vực, khung giờ dự kiến, nút nhanh Must-try / Mặt tiền / Đỗ xe rộng / `< 35k`); **không áp đặt giới hạn 5 quán** của Food Session trên Explore Map; hỗ trợ **"Tìm trong vùng bản đồ này"** (`Search This Area`) khi kéo/zoom bản đồ.
3. **Custom Marker System:** Thiết kế theo nhận diện Contemporary Saigon (không dùng pin mặc định); phân biệt không chỉ bằng màu sắc qua ký hiệu nhóm món (`C`, `B`, `Ch`, `V`, `N`, `L`), điểm cố định, xe đẩy/đa điểm (`XE`, viền trắng nổi bật), vùng bán dự kiến (`VÙNG`, đa giác nét đứt), mốc FTU CSII (`★`), và clustering WebGL khi nhiều điểm chồng lấp.
4. **Vendor Quick Preview:** Hiển thị tên điểm mẫu, ảnh minh họa theo nhóm món, phân loại & khung giá, món Must-try, mốc nhận diện (`landmarkHint`), lịch bán dự kiến & trạng thái hoạt động, khoảng cách đường thẳng ước tính + độ chính xác vị trí, bộ chuyển điểm bán (với hàng rong 2 khung giờ), nút **"Mở hồ sơ"**, nút **"Chỉ đường (Tắt theo D14)"** (disabled trong Demo Mode), và nút **"Báo cáo"**.
5. **Location & Navigation:** Định vị người dùng hoàn toàn opt-in (chỉ gọi `navigator.geolocation` khi bấm nút); xử lý từ chối quyền lịch sự bằng thông báo rõ ràng và tiếp tục dùng mốc FTU CSII; hiển thị khoảng cách đường thẳng (`~xxx m đường thẳng — không phải lộ trình di chuyển`); khóa điều hướng ngoài theo D14 (không dùng Routing API trả phí).
6. **Street Vendor Mapping (Phase 4D):** Hỗ trợ đủ 4 kiểu thực tế: điểm cố định, xe đẩy theo lịch dự kiến, hàng rong đa điểm theo khung giờ (2 bản ghi mô phỏng chuyển đổi giữa điểm sáng & điểm tối), và vùng bán dự kiến dạng đa giác có hình học riêng (`demo_expected_area`); tuyệt đối không vẽ polygon từ mô tả chữ và không giả lập định vị GPS trực tiếp của người bán.

---

## 3. Năm chi tiết nâng cao (Section 05)

- **A. Smart Fit Bounds (`computeSmartFitBounds`):** Tự động tính bounding box cho các điểm/vùng hợp lệ (loại bỏ tọa độ `null` và `(0,0)`), có giới hạn `maxZoom` tránh zoom quá sát, không tự nhảy khi người dùng đang tự kéo bản đồ.
- **B. Map State Preservation (`saveMapSessionState` / `loadMapSessionState`):** Lưu trung tâm, mức zoom, bộ lọc, khung giờ, mục đang chọn, tab bản đồ và mức Bottom Sheet vào `sessionStorage` (`gan_map_session_v1`); **tuyệt đối không lưu tọa độ GPS cá nhân dài hạn**.
- **C. Map Legend (`map-legend-panel`):** Bảng chú giải có thể mở/thu gọn giải thích 7 ký hiệu trực quan không dựa hoàn toàn vào màu sắc, ghi rõ `0 điểm đã xác minh thực địa (Pilot)` trong chế độ Demo.
- **D. Time-based Food Discovery (`TIME_DISCOVERY_SLOTS`):** Lọc theo 4 khung giờ dự kiến (`morning`, `lunch`, `afternoon`, `evening`), tự động ưu tiên điểm bán tương ứng với khung giờ của hàng rong đa điểm, và luôn ghi rõ đây là **lịch bán dự kiến, không phải trạng thái đang mở trực tiếp**.
- **E. Smart Local Search (`matchesSmartLocalSearch` + `binh-thanh-catalog.ts`):** Tìm kiếm cục bộ trên cả Demo Map Fixtures và 127 Candidate DB theo tên quán, món ăn, mốc nhận diện và từ điển tên đường cũ/mới hai chiều của Bình Thạnh (`D2 ↔ Nguyễn Gia Trí`, `D3 ↔ Võ Oanh`, `D1 ↔ Nguyễn Văn Thương`, `D5 ↔ FTU`, `XVNT ↔ Xô Viết Nghệ Tĩnh`, `UVK ↔ Ung Văn Khiêm`, `ĐBP ↔ Điện Biên Phủ`) — **0 lời gọi Nominatim công cộng**.

---

## 4. Báo cáo cộng đồng (Phase 4E)

- Mở rộng `LocalDemoReportCategory` với mục **`not_found`** ("Không tìm thấy quán tại địa chỉ / mốc nhận diện đã ghi"), bổ sung trường gợi ý địa chỉ/mốc nhận diện mới (`suggestedLocationNote`) cho `relocated` và `not_found`.
- Mở trực tiếp từ Quick Preview Card trên bản đồ và trang Hồ sơ quán; mọi báo cáo lưu cục bộ ở trạng thái `moderationStatus: 'pending_review'` (chưa kiểm duyệt), gắn nhãn minh bạch trong phiên và **tuyệt đối không tự động sửa dữ liệu chính thức**.

---

## 5. Kết quả Kiểm thử, Build & Hiệu năng (Phase 4F)

### 5.1. Build, Type-check & Unit Tests
- `npm run build` (`compile_applet`): **PASS**
- `npm run lint` (`tsc --noEmit`): **PASS (0 lỗi)**
- Unit Tests (`npx --yes tsx --test`, 10 test suites): **52 / 52 PASS** (`1.24s`), trong đó `src/lib/map-engine-adapter.test.ts` (7 bài kiểm thử chuyên sâu) xác minh:
  - Chặn tọa độ `null`, `NaN`, ngoài phạm vi, và placeholder `(0,0)` / gần `(0,0)`.
  - D14 fail-closed: chặn chỉ đường ngoài trong Demo/Simulated/Unverified, chỉ cho phép `verified_point` khi `production + pilot`.
  - Chuyển điểm đa khung giờ, vùng bán dự kiến và loại bỏ hoàn toàn bản ghi thiếu/placeholder khỏi GeoJSON.
  - Tìm kiếm đường cũ/mới Bình Thạnh trên cả Fixtures và 127 Candidate DB.
  - `Search This Area` + `applyContemporarySaigonMapTheme` + **không ghi sự kiện `impression` vào Fair Discovery**.
  - Báo cáo `not_found` giữ trạng thái `pending_review` và không sửa dữ liệu gốc.

### 5.2. Benchmark Spatial Client-Side (`runClientSpatialBenchmark`)
| Số lượng điểm kiểm thử | Build GeoJSON (ms) | Lọc theo Bounds (ms) | Tính & Sắp xếp Khoảng cách (ms) | Tổng Pipeline (ms) | Điểm trong khung mặc định |
|---:|---:|---:|---:|---:|---:|
| **30** | 0.097 | 0.131 | 0.298 | **0.526** | 19 |
| **100** | 0.029 | 0.041 | 0.173 | **0.242** | 76 |
| **300** | 0.084 | 0.112 | 0.546 | **0.742** | 209 |
| **1,000** | 0.703 | 0.746 | 5.031 | **6.480** | 736 |

### 5.3. Kiểm thử trình duyệt thật (Playwright Headless Chromium — Round `r13` & `r14`)
- **Desktop `1440×900`:** OpenFreeMap vector tiles & fonts `Noto Sans Regular` tải `200 OK`, **0 lỗi console**, Split-View, Clustering, Map Legend, Quick Preview (kèm chuyển điểm bán), Search `D2`, Time slot `evening`, Zero-result, Fit Bounds, Geolocation denial, Audit mục thiếu/placeholder, Báo cáo `not_found` và State Preservation qua `/vendors/demo-v02` → Back đều PASS.
- **Mobile `360×844`:** Map-First + Bottom Sheet 3 mức (`Thu gọn` / `Vừa` / `Mở rộng`), Quick Preview Card không bị cắt đầu (`headerUnclipped: true`), `overflowX = 0`, 0 lỗi console.
- **Fallback:** WebGL không khả dụng (`?forceNoWebgl=1`) và Ngoại tuyến (`?forceOfflineMap=1`) hiển thị chế độ dự phòng sạch sẽ và chuyển tức thì sang `BinhThanhMap` SVG minh họa hoặc Danh sách quán.
- **Hồi quy Phase 1–3:** `/`, `/food-session`, `/results`, `/surprise` đều `overflowX = 0`, `brokenImgs = 0`, 0 lỗi console; `gan_exposure_records_v1` không bị ghi nhầm bởi Explore Map (`exposureClean: true`).
- **Bằng chứng hình ảnh & video lưu tại `.aistudio/artifacts/computer_use/`:**
  - `r13-desktop-map-live.png` (Desktop Split-View + Quick Preview Card)
  - `r13-desktop-legend-search.png` (Desktop + Chú giải ký hiệu bản đồ)
  - `r14-mobile-360-map.png` (Mobile 360px Map-First + Bottom Sheet + Quick Preview không cắt viền)
  - `r13-fallback-webgl.png` (Trạng thái dự phòng WebGL + huy hiệu báo cáo chưa kiểm duyệt)
  - `r13-map-interactions.webm` (Video ghi lại chuỗi thao tác bản đồ chính)

---

## 6. Giới hạn dữ liệu Demo, Rủi ro còn lại & Phụ thuộc chuyển giao Phase 5

- **Giới hạn dữ liệu Demo:** Hiện có **0 hồ sơ Published DB** và **0 tọa độ GPS xác minh thực địa** cho 127 bản ghi ứng viên Bình Thạnh. 16 điểm/vùng trên bản đồ vector đều là **Synthetic Demo Fixtures** (`isSimulatedDemo: true`), chỉ dùng kiểm thử giao diện và hành vi bản đồ.
- **Rủi ro & Hạn chế kỹ thuật còn lại:**
  1. **OpenFreeMap không có SLA thương mại** và chi phí miễn phí hiện tại không có bảo đảm vĩnh viễn; hệ thống đã có fallback (Danh sách + SVG) và kiến trúc `MapEngineAdapter` sẵn sàng chuyển sang Protomaps `.pmtiles` tự lưu trữ nếu lưu lượng tăng và được duyệt ngân sách.
  2. **Kiểm thử trên thiết bị di động thật không hỗ trợ WebGL** mới mô phỏng qua `?forceNoWebgl=1` trong Chromium; Leaflet vẫn chưa cài đặt (theo D25) và chỉ cân nhắc nếu khảo sát thiết bị thực tế của sinh viên phát hiện tỷ lệ lỗi WebGL đáng kể.
  3. **3 cảnh báo (warning) từ style gốc Positron của OpenFreeMap** (`highway-shield-*` cho biển báo cao tốc Mỹ) không phải lỗi ứng dụng và không ảnh hưởng hiển thị bản đồ Bình Thạnh.
- **Phụ thuộc bắt buộc cho Phase 5 (Pilot & Khảo sát thực địa):**
  1. Phê duyệt Gate 4.2 từ Product Owner.
  2. Kế hoạch khảo sát thực địa quanh FTU CSII để thu thập tọa độ `verified_point` / `verified_area`, ảnh thật có đồng thuận của chủ quán và xác minh độ chính xác vị trí (đặc biệt hẻm sâu & hàng rong).
  3. Kết nối Supabase, bật quy trình kiểm duyệt báo cáo cộng đồng (`pending_review` → moderator), và kiểm tra điều kiện kích hoạt `ENABLE_REAL_PILOT=true` cùng D14 chỉ đường cho các điểm `verified_point`.
