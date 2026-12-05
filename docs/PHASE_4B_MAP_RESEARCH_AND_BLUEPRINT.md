# PHASE 4A & 4B — VENDOR EXPERIENCE, MAP RESEARCH, COST ANALYSIS & GATE 4.1 ARCHITECTURE BLUEPRINT (V3.4)

- **Ngày thực hiện & hiệu chỉnh Gate 4.1:** `2026-11-27`
- **Chế độ dữ liệu:** `APP_DATA_MODE=demo`, `ENABLE_REAL_PILOT=false`
- **Trạng thái cổng kiểm duyệt:** **`GATE 4.1 APPROVED — EXECUTING PHASE 4C–4F (MapLibre GL JS + OpenFreeMap)`**
- **Hiệu chỉnh bắt buộc theo yêu cầu Product Owner:** Đã tính lại chính xác toàn bộ tổng điểm có trọng số, bổ sung ghi nhận OpenFreeMap không có cam kết SLA và chi phí miễn phí hiện tại không phải bảo đảm vĩnh viễn, làm rõ giả định lượt mở bản đồ và phân biệt rõ 127 hồ sơ ứng viên (`Candidate DB`) với `0` hồ sơ đủ điều kiện công bố production (`Published DB`).

---

## 1. Tóm tắt hoàn thiện Phase 4A — Vendor Experience

- **Module dữ liệu thống nhất (`src/lib/vendor-profile-model.ts` + `src/lib/vendor-profile-model.test.ts`):**
  - Chuẩn hóa cùng một cấu trúc hiển thị cho cả 127 quán Bình Thạnh (`Candidate DB` chế độ demo) và 8 hồ sơ mẫu V3.0 (`demo-v01..v08`; `demo-v09/v10` tiếp tục bị chặn 404 theo BR05/BR06/BR23).
  - **Tách bạch 5 chiều trạng thái (Section 9):**
    1. `publicationStatus` (trạng thái công bố hồ sơ: `candidate_demo_unverified` / `published_demo_fixture`)
    2. `scheduleStatus` (lịch bán dự kiến — tách hoàn toàn khỏi thực tế mở cửa)
    3. `verifiedActivityStatus` (xác nhận hoạt động hôm nay — **không bao giờ** tự gắn nhãn `"Đang bán"` thời gian thực)
    4. `communityReportCount` & `latestUnverifiedReportCategory` (báo cáo cộng đồng chưa kiểm duyệt — **không tự động ghi đè** địa chỉ, giá hay lịch bán gốc)
    5. `freshnessStatus` (độ mới dữ liệu & hạn xác nhận).
  - **Phân loại độ chính xác vị trí (Section 25 & 26):** `verified_point` (0/127 trong Candidate DB), `estimated_address`, `alley_address`, `expected_area`, `unverified_missing`. Tự động trích xuất mốc nhận diện có thật trong văn bản địa chỉ (`extractGroundedLandmarks`) và cảnh báo tên đường cũ/mới (`D2 ↔ Nguyễn Gia Trí`, `D3 ↔ Võ Oanh`), **tuyệt đối không chế tạo tọa độ hoặc hướng dẫn đường đi giả**.
  - **Tích hợp `/vendors/:slug` (`src/pages/VendorProfilePage.tsx`):** Sắp xếp đúng thứ tự 6 câu hỏi ra quyết định của Section 8 (Món ăn & Giá có đơn vị → Thực đơn tiêu biểu → Độ chính xác vị trí, Mốc nhận diện & Bản đồ cụm tuyến → Ma trận 5 chiều trạng thái & Minh bạch BR11 → Story Card chỉ hiển thị khi có đồng thuận). Nút chỉ đường Google Maps tiếp tục khóa an toàn theo Quyết định `D14`.

---

## 2. Nghiên cứu nền tảng bản đồ từ nguồn chính thức (Section 10)

> *Tất cả thông tin giấy phép, free tier và điều khoản dưới đây được kiểm tra trực tiếp ngày `2026-11-27` và tách biệt rõ 5 lớp: (1) Map Rendering Library, (2) Basemap/Tile Provider, (3) Geocoding, (4) Routing, (5) Hosting & Attribution.*

### 2.1. Google Maps Platform
- **Nguồn chính thức:** `https://developers.google.com/maps/pricing` (cập nhật cấu trúc giá tháng 3/2025, hiệu lực 2025–2026).
- **Cơ chế tính phí mới:** Đã bỏ gói tín dụng gộp `$200/tháng`; thay bằng **hạn mức miễn phí tách riêng theo từng SKU**:
  - **Essentials** (Maps JavaScript API Dynamic Maps, Static Maps, Routes cơ bản, Geocoding cơ bản): **10.000 lượt miễn phí/tháng/SKU**; vượt mức ~$7,00/1.000 map loads, ~$5,00/1.000 Geocoding hoặc Routes cơ bản.
  - **Pro:** 5.000 lượt miễn phí/tháng/SKU.
  - **Enterprise:** 1.000 lượt miễn phí/tháng/SKU.
- **Ưu điểm:** Chất lượng POI, hẻm nhỏ, số nhà gạch chéo và tên đường cũ/mới tại TP.HCM & Bình Thạnh tốt nhất thị trường; chỉ đường quen thuộc với sinh viên Việt Nam.
- **Nhược điểm & Rủi ro:** **Bắt buộc gắn thẻ tín dụng / Google Cloud Billing Account** ngay cả khi dùng free tier; điều khoản cấm lưu cache dài hạn kết quả Places/Geocoding (trừ Place ID); khó tùy chỉnh sâu nhận diện thương hiệu nếu không dùng Cloud-based Map Styling; vendor lock-in cao.

### 2.2. Mapbox (Mapbox GL JS + Mapbox APIs)
- **Nguồn chính thức:** `https://www.mapbox.com/pricing` (kiểm tra `2026-11-27`).
- **Free Tier & Giá:**
  - **Mapbox GL JS:** Miễn phí **50.000 map loads/tháng** (bao gồm vector/raster tiles trong phiên); vượt mức `$5,00 / 1.000 loads` (50k–100k).
  - **Temporary Geocoding:** Miễn phí **100.000 requests/tháng** (vượt mức ~$0,75–$5,00/1.000 tùy temporary/permanent).
- **Ưu điểm:** WebGL vector cực mượt trên di động, tùy chỉnh Map Style (Mapbox Studio) tuyệt vời cho palette Deep Forest / Ivory Cream / Golden Ochre.
- **Nhược điểm & Rủi ro:** SDK bản quyền độc quyền (từ v2); bắt buộc gắn tài khoản thanh toán Pay-as-you-go (không tự ngắt cứng mặc định nếu vượt ngưỡng); **Temporary Geocoding cấm lưu trữ/cache tọa độ dài hạn** (muốn lưu tọa độ quán vào DB phải dùng Permanent Geocoding trả phí); dữ liệu hẻm Bình Thạnh dựa trên OSM/nguồn kết hợp (kém hơn Google ở hẻm sâu).

### 2.3. MapLibre GL JS (Open-Source WebGL Renderer) + Nguồn Vector Tiles
- **Nguồn chính thức:** `https://maplibre.org/`, `https://openfreemap.org/`, `https://protomaps.com/`, `https://operations.osmfoundation.org/policies/tiles/` (kiểm tra `2026-11-27`).
- **Tách lớp rõ ràng:**
  - **Renderer (`MapLibre GL JS`):** Giấy phép **BSD-3-Clause**, hoàn toàn miễn phí, không API key, 100% tương thích style JSON WebGL (cho phép tùy biến hoàn hảo bảng màu thương hiệu GÓC ĂN NGON).
  - **Basemap / Vector Tile Providers (3 lựa chọn thay thế không lock-in):**
    1. **OpenFreeMap** (public instance miễn phí, không API key, không giới hạn cứng, không theo dõi người dùng; có thể tự host stack Planetiler + Martin). **Lưu ý rủi ro bắt buộc (Gate 4.1):** OpenFreeMap công khai **không có cam kết SLA thương mại**, có thể gián đoạn hoặc đổi chính sách bất cứ lúc nào, và **chi phí miễn phí hiện tại không được coi là bảo đảm miễn phí vĩnh viễn**. Do đó kiến trúc bắt buộc bọc qua `MapEngineAdapter` và có cơ chế fallback tức thì sang Danh sách + `BinhThanhMap` SVG (sơ đồ minh họa).
    2. **Protomaps (`.pmtiles`)**: Phương án mở rộng tự lưu trữ khi có nhu cầu thực tế và đã được phê duyệt chi phí (cắt đúng vùng TP.HCM ~50–120 MB một file tĩnh đặt trên CDN/object storage).
    3. **MapTiler Cloud / Stadia Maps:** Có free tier tham khảo (Stadia: **200.000 credits/tháng** tại thời điểm kiểm tra; chính sách có thể thay đổi).
- **Attribution bắt buộc (KHÔNG ĐƯỢC CHE KHUẤT):** `OpenFreeMap © OpenMapTiles · Data © OpenStreetMap contributors`.
- **Lưu ý cực kỳ quan trọng:** **KHÔNG** gọi trực tiếp `tile.openstreetmap.org` cho production web app vì chính sách OSMF (`operations.osmfoundation.org/policies/tiles/`) cấm ứng dụng thương mại/công khai gây tải lên máy chủ cộng đồng; **KHÔNG** gọi Nominatim công cộng cho autocomplete phía client hoặc geocoding hàng loạt.

### 2.4. Leaflet JS + Nguồn Raster Tiles (CARTO / Stadia)
- **Nguồn chính thức:** `https://leafletjs.com/`, `https://carto.com/basemaps/`, `https://stadiamaps.com/` (kiểm tra `2026-11-27`).
- **Giấy phép & Free Tier:**
  - **Leaflet JS:** **BSD-2-Clause**, siêu nhẹ (~42 KB gzip), chạy mượt trên máy điện thoại cấu hình yếu (không đòi WebGL).
  - **CARTO Basemaps:** Miễn phí **5 triệu tile requests/tháng** cho dự án phi lợi nhuận/giáo dục/nghiên cứu (`non-commercial`) và **1 triệu tile/tháng** cho thương mại (yêu cầu attribution `© OpenStreetMap contributors, © CARTO`).
  - **Stadia Maps:** Miễn phí **200.000 credits/tháng** (không cần thẻ tín dụng).
- **Nhược điểm:** Raster tiles không tùy chỉnh sâu màu đường/nền theo brand palette như Vector WebGL (chỉ chọn style dựng sẵn như CARTO Dark Matter / Positron); zoom không mượt liên tục (fractional zoom) bằng MapLibre GL JS; xoay bản đồ hạn chế.

---

## 3. Ma trận so sánh công nghệ (Section 11 — Trọng số tham chiếu)

| Tiêu chí (Trọng số tham chiếu) | Google Maps Platform | Mapbox GL JS | MapLibre GL JS + OpenFreeMap / Protomaps | Leaflet + CARTO / Stadia |
|---|---:|---:|---:|---:|
| Chi phí & Kiểm soát ngân sách (20%) | 6.0 (cần thẻ Billing, vượt 10k load tốn $7/1k) | 7.5 (free 50k load, vượt mức auto-charge) | **9.5** ($0 với OpenFreeMap hoặc ~$0–$2 PMTiles R2) | **9.0** (free 5M non-commercial CARTO / 200k Stadia) |
| Chất lượng dữ liệu Bình Thạnh (20%) | **9.5** (mạnh nhất hẻm & số nhà VN) | 7.5 (dữ liệu đường chính tốt, hẻm trung bình) | 7.5 (dữ liệu OSM TP.HCM rất tốt ở đường chính, hẻm cần xác minh thực địa) | 7.5 (chung dữ liệu nền OSM) |
| Tùy chỉnh nhận diện thương hiệu (15%) | 7.0 (hạn chế style + bắt buộc logo Google) | **9.5** (Vector style toàn diện) | **9.5** (Vector style JSON toàn diện theo palette GÓC ĂN NGON) | 6.0 (chỉ chọn raster style có sẵn) |
| Hiệu năng trên di động (15%) | 8.5 | **9.0** (WebGL mượt, vector clustering tốt) | **9.0** (WebGL mượt + nhẹ, không telemetry) | 8.0 (rất nhẹ, không cần WebGL, nhưng raster nặng băng thông hơn khi pan) |
| Geocoding & Routing (10%) | **9.5** (tích hợp sẵn, chính xác nhất VN) | 8.0 (temporary cấm cache) | 7.0 (dùng khảo sát tọa độ thực địa + mở Google Maps deep-link ngoài cho chỉ đường) | 7.0 (tương tự, mở ứng dụng bản đồ ngoài) |
| Tương thích kiến trúc Vite/React hiện tại (10%) | 8.0 | 8.5 | **9.5** (TS thuần, không khóa bí mật, tương thích Adapter) | **9.0** (rất dễ bọc Adapter & fallback) |
| Giấy phép, Quyền sử dụng & Bảo mật (5%) | 6.5 (strict ToS, cấm cache, cần khóa domain) | 6.5 (proprietary SDK, cấm cache temporary geo) | **9.5** (BSD-3 + ODbL, 0 vendor tracking) | **9.5** (BSD-2 + ODbL) |
| Khả năng mở rộng (5%) | 8.5 (tốt nhưng đắt khi scale) | 8.5 | **9.5** (tự host `.pmtiles` scale cực rẻ) | 7.5 (raster tốn nhiều request hơn vector) |
| **Tổng điểm chính xác có trọng số (/10)** *(đã hiệu chỉnh Gate 4.1)* | **7.925** *(7.93)* | **8.175** *(8.18)* | **8.775** *(8.78 — ĐÃ DUYỆT GATE 4.1)* | **7.850** *(7.85 — CHỈ XÉT KHI CẦN)* |

### Kiến trúc đã được Product Owner phê duyệt tại Gate 4.1
- **Giải pháp chính (Approved):** **MapLibre GL JS (BSD-3) + OpenFreeMap Vector Map** bọc qua `MapEngineAdapter`, sử dụng bộ lọc dùng chung Phase 2, dữ liệu mô phỏng kiểm thử tách biệt hoàn toàn với Candidate DB, không gọi dịch vụ Geocoding/Routing trả phí.
- **Fallback trước mắt (Approved):** **Danh sách quán ăn (Vendor List)** + **`BinhThanhMap` SVG hiện có (ghi rõ là sơ đồ minh họa)** khi mất mạng, tile lỗi hoặc thiết bị không hỗ trợ WebGL.
- **Phương án mở rộng / dự phòng có điều kiện:** **Protomaps `.pmtiles`** tự lưu trữ khi có nhu cầu và được duyệt chi phí; **Leaflet** chỉ triển khai thêm nếu kiểm thử thực tế cho thấy cần thiết cho thiết bị không hỗ trợ WebGL (không dựng song song 2 hệ thống bản đồ đầy đủ).

---

## 4. Phân tích chi phí bản đồ (Section 12 — 3 kịch bản Pilot / Growth / Expansion)

### Giả định minh bạch *(chỉ phục vụ mô phỏng chi phí — KHÔNG phải KPI chính thức)*
- Kịch bản **Growth (`3.000`)** và **Expansion (`30.000`)** là các mốc thử tải chi phí giả định, **không phải KPI cam kết của dự án**.
- Tỷ lệ mở bản đồ giả định (`45%` phiên truy cập × `1.2` lần khởi tạo/phiên = `~0.54` map load / lượt truy cập) có thể dao động mạnh thực tế (`25%–80%` tùy đường dẫn vào từ `/explore#map` hay `/food-session`).
- **Mức chi phí `$0` hiện tại KHÔNG phải bảo đảm miễn phí vĩnh viễn**; mọi nhà cung cấp free tier (Google, Mapbox, OpenFreeMap, CARTO, Stadia) đều có quyền thay đổi giá/hạn mức và riêng OpenFreeMap không có cam kết SLA.
- **Geocoding runtime = 0 request** (tìm kiếm địa phương nội bộ; không gọi Nominatim công cộng). **Routing runtime = 0 request** (tắt chỉ đường trong Demo theo D14; khi sang Pilot chỉ dùng deep-link ngoài cho `verified_point`).

| Kịch bản mô phỏng chi phí | Lượt truy cập/tháng (giả định) | Số Map Loads ước tính/tháng | Google Maps Platform (10k free/SKU) | Mapbox GL JS (50k free) | MapLibre + OpenFreeMap / Protomaps | Leaflet + CARTO Non-Commercial (5M tiles) |
|---|---:|---:|---:|---:|---:|---:|
| **Pilot** *(tham chiếu Vision)* | `300` | `~162` | `$0` *(cần gắn thẻ Billing)* | `$0` *(cần gắn Billing)* | **`$0`** *(không cần thẻ, không SLA)* | **`$0`** *(attribution bắt buộc)* |
| **Growth** *(kịch bản mô phỏng, không phải KPI)* | `3.000` | `~1.620` | `$0` *(dưới 10k; dễ vượt nếu bật Places/Routes)* | `$0` | **`$0`** *(không SLA)* | **`$0`** (`~29k` tiles) |
| **Expansion** *(kịch bản mô phỏng, không phải KPI)* | `30.000` | `~16.200` | **`~$43,40/tháng`** *(vượt 6.200 loads × $7/1k; chưa tính Geocoding/Routes)* | `$0` *(còn trong 50k)* | **`$0 – $2/tháng`** *(nếu tự host PMTiles sau khi duyệt chi phí)* | **`$0`** (`~292k` tiles, trong 5M non-commercial) |

- **Biện pháp kiểm soát chi phí & chống request lặp:** Singleton Map instance (không remount khi đổi bộ lọc), debounce `Search This Area` (`>= 450ms` + chỉ tìm khi người dùng bấm nút `"Tìm trong vùng này"`), cache tile theo chuẩn HTTP header của nhà cung cấp, đặt hard budget alert ở Cloud console (nếu PO chọn Google/Mapbox), và tự động rơi về `BinhThanhMap` + danh sách lọc nếu tile server lỗi hoặc vượt quota.

---

## 5. Nghiên cứu Map UX & Ma trận chuyển hóa thiết kế (`MAP_DESIGN_TRANSLATION_MATRIX`, Section 13)

| Nền tảng tham khảo | Pattern nổi bật | Điểm bất tiện / Anti-pattern KHÔNG sao chép | Chuyển hóa cho GÓC ĂN NGON |
|---|---|---|---|
| **Google Maps** (`maps.google.com`) | Thanh lọc nhanh nằm ngang phía trên bản đồ; nút `"Tìm kiếm khu vực này"` chỉ kích hoạt khi kéo bản đồ; preview card tóm tắt dưới đáy; nút định vị rõ ràng. | Quá nhiều POI quảng cáo/thương mại gây nhiễu; hiển thị sao đánh giá & số review lấn át thông tin thực tế; tự động bật chỉ đường ngay cả với điểm chưa rõ vị trí. | Chỉ giữ nút **"Tìm trong vùng bản đồ này"** chủ động (không spam API khi kéo), lọc nhanh dùng chung Filter Taxonomy Phase 2, **0 quảng cáo / 0 sao đánh giá**, khóa chỉ đường nếu chưa xác minh tọa độ. |
| **Airbnb** (`airbnb.com`) | Đồng bộ 2 chiều Map/List mượt mà (hover thẻ làm nổi marker và ngược lại); marker hiển thị nhãn giá ngắn gọn giúp quét nhanh ngân sách; mobile chuyển đổi rõ giữa List / Map + Bottom Sheet. | Marker dạng pill dày đặc che hết tên đường khi có >50 điểm; khuyến khích so sánh giá cạnh tranh sát nút. | Giữ đồng bộ 2 chiều Map/List + nút chuyển **Danh sách / Bản đồ** trên mobile (không ép thao tác kéo drag duy nhất); áp dụng **Clustering** ở mức zoom thấp và phân tách rõ **Marker Điểm cố định** vs **Vùng tuyến đường dự kiến**. |
| **Foody / GrabFood** (tham khảo ẩm thực VN) | Nhóm món ăn trực quan, hiển thị món đặc trưng + khoảng giá dễ hiểu với sinh viên Việt Nam. | Đẩy top quán trả tiền/khuyến mãi, gắn nhãn "Gần bạn nhất" gây hiểu lầm về khoảng cách đường đi thực tế, ép cấp quyền GPS ngay khi mở app. | Không bao giờ ép xin quyền GPS khi mới vào web; giữ trung thực mốc **FTU CSII (Đường D5)** làm điểm tham chiếu mặc định; hiển thị đơn vị giá (`/ phần`, `/ tô`, `/ nồi / nhóm`) rõ ràng. |
| **Michelin Guide / Eater Map** (tham khảo biên tập ẩm thực) | Phong cách bản đồ biên tập có bản sắc màu sắc riêng, ít nhiễu địa lý, kết hợp câu chuyện địa phương với vị trí. | Ít hỗ trợ hàng rong/xe đẩy di động không có địa chỉ số nhà cố định. | Áp dụng nền bản đồ biên tập dễ đọc (giữ rõ tên đường, sông, hẻm chính), nhưng bổ sung lớp **Street Vendor Mapping** (Loại A: Quán cố định / Loại B: Xe đẩy theo lịch / Loại C: Khu vực dự kiến). |

---

## 6. Kiểm tra chất lượng dữ liệu địa phương Bình Thạnh (Section 14 — Đo thực tế trên 127 quán)

Chạy kiểm định trực tiếp bằng `auditBinhThanhAddressQuality()` (`src/lib/vendor-profile-model.ts`) trên toàn bộ **127 quán Bình Thạnh** (`src/lib/binh-thanh-catalog.ts`):

| Hạng mục địa chỉ Bình Thạnh | Số lượng | Tỷ lệ | Tác động kỹ thuật & Chính sách xử lý bắt buộc |
|---|---:|---:|---|
| **Tổng bản ghi ứng viên Bình Thạnh (`Candidate DB`)** | **127** | `100%` | **Phân biệt bắt buộc:** Đây là 127 bản ghi ứng viên chưa xác minh (`0/127` hồ sơ đủ điều kiện công bố production `Published DB`, `0/127` có tọa độ GPS thực địa `verified_point`). Không gán tọa độ giả. |
| Có số nhà mặt tiền tham chiếu (`estimated_address`) | **62** | `48.8%` | VD: `40 D5`, `154 Quốc lộ 13`, `337C Đinh Bộ Lĩnh` → vẫn là chưa xác minh tọa độ; không bỏ qua giới hạn xác minh thực địa |
| Địa chỉ trong hẻm / số nhà gạch chéo (`alley_address`) | **30** | `23.6%` | VD: `Hẻm 168 Nguyễn Gia Trí`, `140/11B Bình Quới`, `Hẻm 125/77 Bùi Đình Túy` → không tự xác minh tọa độ; bắt buộc kèm **mốc nhận diện** |
| Chỉ có mô tả tuyến đường / khu vực (`expected_area`) | **35** | `27.6%` | VD: `Phạm vi dọc tuyến Xô Viết Nghệ Tĩnh...`, `Nằm dọc đường D5 và Ung Văn Khiêm...` → **TUYỆT ĐỐI KHÔNG** đặt pin giả và **KHÔNG** tự vẽ polygon địa lý khi chỉ có mô tả văn bản; hiển thị trong danh sách |
| Chứa tên đường đã đổi tên (cũ ↔ mới Bình Thạnh) *(hiệu chỉnh Gate 4.2)* | **19** | `15.0%` | **Chỉ tính các tuyến thực sự đổi tên:** `D1 ↔ Nguyễn Văn Thương` (`1`), `D2 ↔ Nguyễn Gia Trí` (`18`), `D3 ↔ Võ Oanh` (`1`, có 1 giao thoa) → tổng **19 bản ghi duy nhất**. *(Lưu ý: `Đường D5` không đổi tên.)* |
| Chứa tuyến đường viết tắt phổ biến / trục chính *(tách riêng Gate 4.2)* | **32+** | `~25%` | Viết tắt tuyến đường (`XVNT` = Xô Viết Nghệ Tĩnh: `13`, `UVK` = Ung Văn Khiêm: `11`, `ĐBP` = Điện Biên Phủ) và trục `Đường D5` (`8`, không đổi tên — gần mốc công cộng `FTU CSII · 15 Đường D5`). |
| Đã có sẵn mốc nhận diện trong mô tả nguồn | **43** | `33.9%` | VD: `Ngã tư Hàng Xanh`, `Cổng ĐH Ngoại Thương CS2`, `Ngã ba giao Nguyễn Gia Trí` → trích xuất trực tiếp, không bịa thêm |

---

## 7. Kiến trúc Map Engine & Phân định Client / Server (Section 15)

```text
ExplorePage / VendorProfilePage
   │
   ├── Shared Filter State (100% reuse Phase 2 Filter Taxonomy + Food Session rules)
   ├── LocationPermissionService (opt-in only; default fallback = FTU CSII landmark)
   ├── SpatialFilterService (zone filter + viewport bounds + Haversine D08 distance disclosure)
   ├── VendorLocationProvider (reads VendorProfileModel + LocationPrecision; 0 unverified GPS fabrication)
   └── MapProviderAdapter (interface)
         ├── [Gate 4.1 Choice A] MapLibreAdapter (Vector style + GeoJSON Source + Supercluster)
         ├── [Gate 4.1 Choice B] LeafletAdapter (CARTO/Stadia Raster + MarkerCluster)
         └── [Always-On Fallback] BinhThanhSchematicFallback (current SVG zone map + accessible list)
```

- **Chạy ở Frontend:** Map rendering, client-side clustering (`<= 1.000` điểm), lọc trên tập demo/published đã tải, trạng thái đồng bộ Map/List, sự kiện bản đồ (`map_open`, `map_search`, `marker_click`, `vendor_preview`) — **tách biệt hoàn toàn khỏi Fair Discovery `impression` (`I`) của Phase 3**.
- **Chạy ở Server (Phase 5/6):** Quản trị duyệt báo cáo cộng đồng, lưu trữ Supabase PostGIS tọa độ đã xác minh, proxy cho API có bí mật (nếu PO chọn nhà cung cấp yêu cầu server key), rate limiting & quota guard.
- **Bảo mật API Key:** Không bao giờ đưa secret key vào repository/frontend; nếu dùng client tile token (Mapbox/Google/Stadia) phải khóa `HTTP Referer` theo domain chính thức và đặt hạn mức ngày.

---

## 8. Map Experience Blueprint — Desktop & Mobile (Section 16)

- **Giữ nguyên Final Design Lock:** Bảng màu dark-editorial (`#0D0B09`, `#161310`, `#D89C42`, `#F5ECE0`) và bảng màu bản đồ tùy biến rõ đường phố (nền đậm dịu, đường chính sáng vừa, sông/công viên tách lớp, tên đường tương phản cao, **không** phủ họa tiết trang trí che tên đường, **không** ẩn attribution).
- **Desktop (`>= 1024px`):**
  - Top sticky Filter Strip (dùng chung Phase 2 taxonomy: Nhóm món, Ngân sách, Khu vực, Chỉ quán chay, Chỗ đỗ xe, Must-try).
  - Split View **42% Danh sách quán** (trái, cuộn độc lập, hiện tổng kết quả hợp lệ — **không** giới hạn 5 quán như Food Session) × **58% Bản đồ tương tác** (phải, sticky).
  - Nút nổi trên bản đồ: **"Tìm trong vùng bản đồ này"** (chỉ xuất hiện sau khi người dùng kéo/zoom), nút **"Vị trí của tôi"** (opt-in có giải thích ngắn), nút **"Về FTU CSII"**, cụm Zoom `+/-`.
  - Chọn marker mở **Vendor Quick Preview Card** gọn ở góc dưới bản đồ (Ảnh, Tên, Món chính, Giá + đơn vị, Độ chính xác vị trí, Mốc nhận diện, Nút `"Xem hồ sơ"` + Nút chỉ đường chỉ bật khi có tọa độ xác minh).
- **Mobile (`360px – 767px`):**
  - Thanh công cụ chuyển đổi rõ ràng bằng nút bấm **[Danh sách | Bản đồ]** (đáp ứng WCAG — không bắt buộc cử chỉ kéo drag duy nhất).
  - Khi ở chế độ Bản đồ, chọn marker mở **Compact Preview Sheet** cao tối đa `38%` chiều cao màn hình kèm nút đóng (`×`) và nút mở rộng rõ ràng, bảo toàn trạng thái lọc & vị trí bản đồ khi quay lại từ `/vendors/:slug`.
- **Hệ thống Marker phân biệt rõ độ chính xác (Section 20 & 26):**
  - **Điểm đã xác minh (`verified_point`):** Pin đặc màu Golden Ochre `#D89C42` có icon nhóm món.
  - **Địa chỉ trong hẻm / ước tính (`alley_address` / `estimated_address`):** Pin viền nét đứt kèm nhãn `"Chưa xác minh tọa độ"`.
  - **Khu vực / tuyến đường dự kiến (`expected_area`):** Vòng/dải vùng mờ theo cụm tuyến đường (không vẽ pin giả), nhấn vào hiển thị danh sách các quán thuộc tuyến đó.
  - **Cluster:** Vòng tròn đếm số `Vendor ID` duy nhất (chống đếm trùng).
- **Trạng thái Fallback / Lỗi:** Nếu tile server lỗi, thiết bị không hỗ trợ WebGL, hoặc người dùng từ chối GPS → tự động hiển thị thông báo ngắn không gây gián đoạn, chuyển về bản đồ cụm tuyến `BinhThanhMap` + danh sách lọc đầy đủ.

---

## 9. GATE 4.1 — DANH SÁCH QUYẾT ĐỊNH CẦN PRODUCT OWNER PHÊ DUYỆT

Trước khi triển khai **Phase 4C (Bản đồ tương tác thật), 4D (Street Vendor Mapping), 4E (Community Reporting Lifecycle) và 4F (QA hiệu năng 30/100/300/1.000 điểm)**, đề nghị Product Owner xác nhận 4 quyết định sau:

1. **Chọn nền tảng bản đồ chính & dự phòng:**
   - *(Đề xuất)* **Chính:** MapLibre GL JS + OpenFreeMap (Pilot) / Protomaps `.pmtiles` (Growth) | **Dự phòng:** Leaflet + CARTO Non-Commercial (hoặc Google Maps Platform nếu PO muốn gắn Billing Account để tối ưu POI/hẻm).
2. **Xác nhận chính sách Chỉ đường (Routing) cho MVP:**
   - *(Đề xuất)* Dùng liên kết mở ứng dụng Google Maps / Apple Maps bên ngoài (`$0`) **chỉ dành cho điểm đã xác minh tọa độ thực địa**; tiếp tục khóa ở chế độ Demo (`D14`) và cảnh báo rõ với điểm `expected_area`.
3. **Xác nhận phân loại 3 nhóm điểm bán Street Vendor (Loại A / B / C) & 5 chiều trạng thái hồ sơ:**
   - Phê duyệt hiển thị nhãn độ chính xác vị trí (`Địa chỉ tham chiếu`, `Địa chỉ trong hẻm`, `Khu vực bán dự kiến`) và tách biệt trạng thái lịch bán vs xác nhận hôm nay.
4. **Xác nhận nghiệm thu Phase 3 (và các tham số `D03/D05/D06/D07/D11`)** nếu muốn khóa đồng bộ trước khi bước vào Phase 4C–4F.
