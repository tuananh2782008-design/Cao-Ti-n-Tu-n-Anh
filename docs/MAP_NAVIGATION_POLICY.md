# MAP_NAVIGATION_POLICY — GÓC ĂN NGON V4.0

**Module tập trung duy nhất:** `src/lib/google-maps-url-builder.ts`  
**Component UI thống nhất:** `src/components/VendorNavigationAction.tsx`  
**Tích hợp toàn website:** Explore Map (`InteractiveMapLibreView`, `ExplorePage`), Vendor Quick Preview, Vendor Profile (`VendorProfilePage`), Food Session Results (`ResultsPage`), Surprise Me (`SurprisePage`), Binh Thanh Place Dialog (`BinhThanhPlaceDialog`), và Admin Location Workspace (`AdminLocationWorkspace`).

---

## 1. Tách Biệt Quyết Định Điều Hướng (`D14` gốc vs `D38` Internal Preview)

Giữ nguyên `D14` gốc cho **Public Demo** và **Real Pilot**, bổ sung 3 cờ quyền độc lập trong `evaluateSplitNavigationPolicy()` (`src/lib/google-maps-url-builder.ts`) thay vì một boolean chung:

- **`canSearchExternalMap`**: Chỉ `true` trong `Internal Preview` (khi hồ sơ có đủ dữ liệu truy vấn hợp lệ). Luôn `false` trong `Public Demo`.
- **`canNavigateInInternalDemo`**: Chỉ `true` trong `Internal Preview` cho Level A (`venue_coord_dir` / `venue_place_id_dir`), Level B (`address_dir`), và Level C (`landmark_dir`). Luôn `false` cho Level D và `Public Demo`.
- **`canNavigateInRealPilot`**: Bảo toàn 100% điều kiện `D14` gốc (`APP_DATA_MODE = production`, `ENABLE_REAL_PILOT = true`, `PILOT_KILL_SWITCH = false`, `status = published`, `precision_level = verified_point`, `scheduleActiveForLocation = true`, tọa độ thật hợp lệ).

---

## 2. Năm Hàm Xây Dựng Official Google Maps URLs (`api=1`)

Toàn bộ URL được tạo bằng `URL` + `URLSearchParams`, chỉ chấp nhận `https://www.google.com/maps/...` (`isSafeGoogleMapsUrl`), **tuyệt đối không tạo open redirect** và **không bao giờ tự điền `origin=` từ tọa độ cá nhân người dùng**:

| # | Hàm trong `google-maps-url-builder.ts` | Mẫu URL chính thức (`api=1`) | Điều kiện áp dụng |
| :-: | :--- | :--- | :--- |
| A | `buildGoogleMapsSearchUrl(query)` | `https://www.google.com/maps/search/?api=1&query=...` | Level D (`search_only`), nút phụ *Tìm quán trên Google Maps*, và fallback không có kết quả trên Smart Local Search |
| B | `buildGoogleMapsAddressDirectionsUrl(address, travelMode?)` | `https://www.google.com/maps/dir/?api=1&destination=...` | Level B2 (`67` hồ sơ có địa chỉ số nhà + đường Bình Thạnh đã chuẩn hóa, `lat=null`, nhãn `B·ĐC`) |
| C | `buildGoogleMapsCoordinateDirectionsUrl(lat, lng, travelMode?)` | `https://www.google.com/maps/dir/?api=1&destination=LAT,LNG` | Level A (`1`: `bt-033`) & Level B1 (`2`: `bt-008`, `bt-075`) có tọa độ OSM ODbL hợp lệ trong vùng Bình Thạnh, không phải `(0,0)` |
| D | `buildGoogleMapsPlaceIdDirectionsUrl(dest, placeId, travelMode?)` | `https://www.google.com/maps/dir/?api=1&destination=...&destination_place_id=...` | Chỉ dùng khi có `google_place_id` có thật từ nguồn hợp lệ (hiện `0` hồ sơ) |
| E | `buildGoogleMapsLandmarkDirectionsUrl(landmarkTarget, travelMode?)` | `https://www.google.com/maps/dir/?api=1&destination=...` | Level C (`52` hồ sơ chỉ đường tới mốc công cộng / tuyến hẻm OSM ODbL trong Bình Thạnh, kèm cảnh báo rõ là mốc nhận diện) |

- Hỗ trợ tùy chọn `travelmode` hợp lệ theo tài liệu chính thức (`driving | walking | bicycling | transit`).
- Mở bằng `<a target="_blank" rel="noopener noreferrer">` để giữ nguyên trạng thái trang hiện tại trên cả Desktop lẫn Mobile (không mất state Food Session / Explore Map, không mở nhiều tab ngoài ý muốn, không yêu cầu cài ứng dụng riêng).

---

## 3. Ma Trận Nút Bấm & Microcopy (Chuẩn Contemporary Saigon — Không Dùng `"Tắt theo D14"`)

| Mức độ | Nhãn huy hiệu / Pin | Nhãn nút chính | Microcopy minh bạch đi kèm | Nút phụ |
| :--- | :--- | :--- | :--- | :--- |
| **Level A** | `A·Q` | `Chỉ đường Google Maps` | *Vị trí tham khảo từ nguồn trực tuyến. Chưa được khảo sát thực địa.* | `Tìm quán trên Google Maps` |
| **Level B1 (Có pin OSM)** | `B·OSM` | `Chỉ đường đến địa chỉ` | *Địa chỉ khớp OSM (tham khảo). Chưa được khảo sát thực địa.* | `Tìm quán trên Google Maps` |
| **Level B2 (Địa chỉ chuẩn hóa)** | `B·ĐC` | `Chỉ đường đến địa chỉ` | *Địa chỉ chuẩn hóa (chưa có pin OSM). Chưa được khảo sát thực địa.* | `Tìm quán trên Google Maps` |
| **Level C** | `C·Mốc` / `Mốc·N` | `Chỉ đường đến mốc nhận diện` | *Đây là mốc nhận diện hoặc tuyến hẻm tham khảo, không phải cửa quán chính xác.* | `Tìm quán trên Google Maps` |
| **Level D** | `D` | `Tìm quán trên Google Maps` | *Vui lòng kiểm tra kết quả địa điểm trên Google Maps.* | Báo cáo cập nhật vị trí |
| **Public Demo** | — | Trạng thái bị khóa thân thiện (*Chỉ đường chưa mở (Demo)*) | Không hiển thị thuật ngữ nội bộ `"Tắt theo D14"`. | — |

---

## 4. Quy Tắc Smart Local Search Không Có Kết Quả
- Khi người dùng nhập từ khóa trong Internal Preview mà không có kết quả trong 127 hồ sơ, giao diện hiển thị nút **"Tìm địa điểm này trên Google Maps"** dùng `buildGoogleMapsSearchUrl("<từ khóa>, Bình Thạnh, TP. Hồ Chí Minh")`.
- Tuyệt đối không tự nhập kết quả bên ngoài vào database và không coi kết quả Google Maps là hàng quán của GÓC ĂN NGON.
