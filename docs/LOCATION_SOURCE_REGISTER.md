# LOCATION_SOURCE_REGISTER — GÓC ĂN NGON V4.0

**Mục đích:** Đăng ký minh bạch mọi nguồn dữ liệu địa lý, giấy phép tái sử dụng, quy tắc hiển thị attribution và ranh giới pháp lý đã áp dụng cho 127 hồ sơ Candidate Database.

---

## 1. Danh Mục Nguồn Hợp Pháp Đang Sử Dụng (Chi phí: $0)

| # | Nguồn dữ liệu / Dịch vụ | Giấy phép / Điều khoản | Vai trò trong hệ thống | Tệp lưu trữ cục bộ / Tài liệu tham chiếu | Quyền lưu tọa độ & hiển thị trên MapLibre |
| :-: | :--- | :--- | :--- | :--- | :--- |
| 1 | **OpenStreetMap (Overpass API extracts — Quận Bình Thạnh)** | **ODbL 1.0** (`© OpenStreetMap contributors`) | Nguồn tọa độ duy nhất cho **56 pin tham khảo** (`1` Level A POI + `3` Level B address nodes + `52` Level C mốc công cộng & đầu hẻm) | `data/.local_backend/osm_bt_combined_odbl.json`, `osm_bt_pois.json`, `osm_bt_addresses.json`, `osm_bt_landmarks.json`, `osm_bt_alleys_extra.json` | **ĐƯỢC PHÉP** khi ghi rõ attribution `© OpenStreetMap contributors` và liên kết nguồn (`openstreetmap.org/node|way/...`) |
| 2 | **OpenFreeMap + MapLibre GL JS v6** | OpenFreeMap / OpenMapTiles / OSM ODbL + MapLibre BSD-3 | Nền bản đồ vector tương tác trên Explore Map (`InteractiveMapLibreView`) | `https://openfreemap.org/`, `https://maplibre.org/` | **ĐƯỢC PHÉP** (giữ nguyên attribution ở góc dưới không bị che khuất; lưu ý OpenFreeMap không có SLA cam kết vĩnh viễn theo `D25`) |
| 3 | **Official Google Maps URLs (`api=1`)** | Google Maps URLs Documentation (không cần API key, không tạo Billing) | Mở liên kết tìm kiếm (`/maps/search/?api=1&...`) và chỉ đường (`/maps/dir/?api=1&...`) ra ứng dụng/web Google Maps | `https://developers.google.com/maps/documentation/urls/get-started`, `src/lib/google-maps-url-builder.ts` | **CHỈ MỞ LIÊN KẾT NGOÀI** — không lưu tọa độ Google, không lưu Places Content lên MapLibre |
| 4 | **Dữ liệu nguồn nội bộ Team GÓP GÓC** | Dữ liệu nội bộ dự án (`Candidate DB`) | 127 hồ sơ gốc (`original_address`, tên quán, danh mục, món đặc trưng, alias đường Bình Thạnh) | `data/demo/binh_thanh_places.json` (SHA-256 `303e571a48d3ee6a`, không ghi đè) | Chỉ dùng để chuẩn hóa địa chỉ (`normalized_address`) và tạo truy vấn Google Maps; **không tự bịa tọa độ** |

---

## 2. Nguồn & Hành Vi Bị Cấm Tuyệt Đối (Đã Kiểm Định = 0 Vi Phạm)

| Nguồn / Hành vi bị cấm | Lý do pháp lý / kỹ thuật | Trạng thái tuân thủ |
| :--- | :--- | :--- |
| **Scrape Google Maps / tải hàng loạt nội dung Google Places** | Vi phạm Google Maps Platform Service Terms & Places Policies | **0 vi phạm** — không có mã nguồn scrape hay lưu dữ liệu Google |
| **Lưu tọa độ Google Geocoding / Places để vẽ pin trên MapLibre** | Google Maps Service Terms cấm hiển thị nội dung Google lên bản đồ không phải Google Maps | **0 vi phạm** — 100% pin trên MapLibre (`56/56`) đến từ `OSM ODbL 1.0` |
| **Gọi Public Nominatim làm autocomplete hoặc bulk geocoding từ trình duyệt** | Vi phạm OSMF Nominatim Usage Policy (`operations.osmfoundation.org/policies/nominatim/`) | **0 vi phạm** — Smart Local Search chạy cục bộ trên 127 hồ sơ; pipeline chạy offline trên bản trích xuất Overpass ODbL cục bộ |
| **Tạo Google Cloud Billing Account / kích hoạt API trả phí** | Vượt phạm vi phê duyệt chi phí (`$0` Functional MVP Demo) | **0 chi phí phát sinh** |
| **Gán `google_place_id` suy đoán / giả mạo** | Sai chi nhánh và trái chính sách dữ liệu | **0 `google_place_id` giả** (hiện toàn bộ 127 hồ sơ có `google_place_id = null`) |

---

## 3. Giới Hạn Thực Tế Của Dữ Liệu Nguồn (Báo Cáo Trung Thực)
- Độ phủ số nhà chi tiết (house-number nodes) và POI hàng quán vỉa hè tại Quận Bình Thạnh trên OpenStreetMap hiện còn thưa: chỉ có **1/127** quán khớp đồng thời cả tên + địa chỉ trên OSM (`bt-033`) và **3/69** địa chỉ cố định khớp nút số nhà OSM (`bt-008`, `bt-061`, `bt-075`).
- Thay vì vi phạm điều khoản Google hoặc bịa tọa độ cho **66** quán Level B còn lại, hệ thống chọn phương án **trung thực & hữu ích thực tế**: giữ `lat = null, lng = null` (không ghim pin giả trên MapLibre), vẫn hiển thị đầy đủ 127 hồ sơ trong danh sách + Smart Local Search, và cung cấp nút **"Chỉ đường đến địa chỉ"** chuẩn Google Maps URLs (`api=1`) với địa chỉ Bình Thạnh đã chuẩn hóa để người dùng mở định tuyến thực tế ngay lập tức.
