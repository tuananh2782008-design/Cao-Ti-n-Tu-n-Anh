# LOCATION_MATCH_REPORT — ĐỐI SOÁT VỊ TRÍ 127/127 HỒ SƠ (G5D V4.1 AUDITED)

**Ngày đối soát lại (G5D V4.1):** 2026-12-01  
**Nguồn đối chiếu trực tuyến duy nhất:** `server/data/osm_binh_thanh_odbl_reference.json` (31 đối tượng OpenStreetMap API 0.6 ODbL 1.0 xác minh sống trong Quận Bình Thạnh)  
**Trạng thái xác minh thực địa & công bố:** `field_verified = 0` · `verified_point = 0` · `published_vendors = 0`  

## 1. Tóm Tắt Phân Bổ Mức Độ Vị Trí (127/127 Hồ Sơ — Đã Hiệu Chỉnh Sau Kiểm Toán G5D)

| Mức độ / Phân tầng | Số hồ sơ | Pin MapLibre | Hành động Google Maps | Ghi chú kiểm toán G5D V4.1 |
| :--- | :---: | :---: | :--- | :--- |
| **Level A (`level_a_online_matched_venue`)** | **1** | **1** | `coordinate_dir` | `bt-033` — khớp đối tượng OSM `way/1466439116` tại Bình Thạnh (pin `A·Q`) |
| **Level B1 (`level_b_address_matched` — Có pin OSM)** | **2** | **2** | `coordinate_dir` | `bt-008` (`2D5 Nguyễn Văn Thương`) & `bt-075` (`24/5/17 Võ Oanh`) — pin `B·OSM`. *(G5D đã loại `bt-061` khớp nhầm Gò Vấp về B2)* |
| **Level B2 (`level_b_address_matched` — Chỉ địa chỉ chuẩn hóa)** | **67** | **0** | `address_dir` | Đủ số nhà + tên đường Bình Thạnh, `lat=null, lng=null`, **0 pin bịa**, nhãn `B·ĐC` |
| **Level C (`level_c_landmark_or_area_matched`)** | **52** | **52** | `landmark_dir` | Mốc công cộng Bình Thạnh (kể cả Thanh Đa đã hiệu chỉnh về `Chợ Thanh Đa` / `Công viên Thanh Đa`, `Cầu Bình Lợi`) & 14 tọa độ đại diện tuyến hẻm OSM, pin `C·Mốc` |
| **Level D (`level_d_unresolved_or_review_required`)** | **5** | **0** | `search_only` | `bt-035` (`duplicate_review`), `bt-095` & `bt-102` (2 địa chỉ `"hoặc"`), `bt-034`, `bt-051` — **0 pin suy đoán** |
| **TỔNG CỘNG** | **127 / 127** | **55** | **70 direct + 52 landmark + 5 search** | **30 vị trí tọa độ OSM duy nhất** (**9 mốc dùng chung**), **0 GPS giả**, **0 khảo sát thực địa** |

## 2. Hiệu Chỉnh GIS Trọng Yếu Trong Đợt Kiểm Toán G5D (`DEF-G5D-01` & `DEF-G5D-02`)

1. **`DEF-G5D-01` (Bền vững nguồn OSM khi container khởi động lại):** Đóng gói bản trích xuất OSM ODbL 1.0 đã xác minh sống tại `server/data/osm_binh_thanh_odbl_reference.json` (chỉ nằm ở server, bị `vite.config.ts` chặn tuyệt đối khỏi `dist/`) và cơ chế tự phục hồi `ensureLocationEnrichmentsPopulated()` trong `server/db-store.ts` (bảo toàn 100% bản sửa tay `confirmed`/`revoked`).
2. **`DEF-G5D-02a` (Sai quận Phú Nhuận cho 4 quán Thanh Đa):** V4.0 khớp nhầm `node/7017574256` (*Chung Cư Thành Đạt*, 121 Phan Đăng Lưu, Q. Phú Nhuận) cho `bt-081, bt-086, bt-096, bt-104`. G5D đã loại thẻ Phú Nhuận/Gò Vấp, áp ràng buộc kinh độ Thanh Đa (`lng >= 106.715`) và khớp về `node/11775511373` (*Chợ Thanh Đa*, `10.816717, 106.719778`) cho `bt-081, bt-086, bt-096` và `way/1037121097` (*Công viên Thanh Đa*, `10.816579, 106.722004`) cho `bt-104`.
3. **`DEF-G5D-02b` (Sai quận Gò Vấp cho `bt-061`):** V4.0 khớp nhầm `node/6791460508` (*17 Hẻm 468 Phan Văn Trị, Q. Gò Vấp*) cho *Quán Hải Sản Hùng* (`17 Đ. Phan Văn Trị, Bình Thạnh`). G5D đã chặn khóa địa chỉ dạng hẻm `^hem \d+` làm bẩn bảng đường chính và hạ `bt-061` về **Level B2** (`address_dir`, `lat=null, lng=null`, `mapDisplayAllowed=false`).
4. **`DEF-G5D-02c` (Mốc Bình Lợi):** Thay mốc tiệm tạp hóa `node/4789326921` bằng mốc công cộng chuẩn `node/11771728002` (*Cầu Bình Lợi*, `10.823156, 106.707096`).

## 3. Danh Sách 9 Mốc Tham Khảo OSM Dùng Chung (55 Pin / 30 Vị Trí Duy Nhất)

Trên bản đồ MapLibre (`InteractiveMapLibreView`), tuyệt đối **không tạo lệch tọa độ giả**; thay vào đó các mốc dùng chung hiển thị nhãn `Mốc·N` và mở bộ chọn chuyển đổi từng quán (`shared-landmark-picker`) trong Quick Preview:

| Tọa độ OSM (lat, lng) | Mốc / Tuyến hẻm tham khảo | Số quán | Danh sách Vendor ID |
| :--- | :--- | :---: | :--- |
| `10.800842,106.714258` | Trường ĐH HUTECH (Trục Điện Biên Phủ – Nguyễn Gia Trí) | **7** | bt-072, bt-077, bt-084, bt-089, bt-097, bt-098, bt-112 |
| `10.807021,106.713205` | Trường ĐH Ngoại thương Cơ sở II (15 Đường D5) | **5** | bt-069, bt-078, bt-083, bt-094, bt-106 |
| `10.823156,106.707096` | Khu vực Cầu Bình Lợi – Trục Bình Lợi | **5** | bt-074, bt-080, bt-085, bt-103, bt-113 |
| `10.806251,106.717498` | Đầu Hẻm 168 Nguyễn Gia Trí | **4** | bt-005, bt-049, bt-053, bt-054 |
| `10.808929,106.686875` | Chợ Cây Quéo (Hoàng Hoa Thám – Phan Văn Trị) | **4** | bt-079, bt-090, bt-111, bt-123 |
| `10.816717,106.719778` | Chợ Thanh Đa – Cư xá Thanh Đa | **3** | bt-081, bt-086, bt-096 |
| `10.800700,106.713124` | Ngã tư Hàng Xanh (Xô Viết Nghệ Tĩnh – Điện Biên Phủ) | **2** | bt-082, bt-105 |
| `10.813728,106.710217` | Khu vực Bến xe Miền Đông cũ (Đinh Bộ Lĩnh) | **2** | bt-088, bt-101 |
| `10.815636,106.706765` | Chung cư Richmond City – Thủy Lợi 4 (Nguyễn Xí) | **2** | bt-091, bt-107 |

## 4. Bảng Đối Soát Đầy Đủ 127/127 Hồ Sơ (`bt-001` – `bt-127`)

| Vendor ID | Tên quán | Mức vị trí | Pin MapLibre | Tọa độ OSM (nếu có) | Chế độ Google Maps | Nguồn / Ghi chú |
| :--- | :--- | :--- | :---: | :--- | :--- | :--- |
| `bt-001` | Cơm chay Diệu Hương | B2 (ĐC) | Không | — (`null`) | `address_dir` | 40 Đường D5, Quận Bình Thạnh, TP. Hồ Chí Minh |
| `bt-002` | Quán Chay Chơn Lạc | B2 (ĐC) | Không | — (`null`) | `address_dir` | 154 Quốc lộ 13, Quận Bình Thạnh, TP. Hồ Chí Minh |
| `bt-003` | Sala Buffet Chay | B2 (ĐC) | Không | — (`null`) | `address_dir` | 16 Lê Quang Định, Quận Bình Thạnh, TP. Hồ Chí Minh |
| `bt-004` | Bếp Chay Tuệ My | B2 (ĐC) | Không | — (`null`) | `address_dir` | 337C Đinh Bộ Lĩnh, Quận Bình Thạnh, TP. Hồ Chí Minh |
| `bt-005` | Lẩu Chay Hằng Thiện | C | Có | `10.806251, 106.717498` | `landmark_dir` | [OSM](https://www.openstreetmap.org/way/263603380) · Đầu Hẻm 168 Nguyễn Gia Trí |
| `bt-006` | Hủ Tiếu Chay Cô Hạnh | B2 (ĐC) | Không | — (`null`) | `address_dir` | 353 Phan Văn Trị, Quận Bình Thạnh, TP. Hồ Chí Minh |
| `bt-007` | Cơm Chay Bình An | B2 (ĐC) | Không | — (`null`) | `address_dir` | 230 Nguyễn Xí, Quận Bình Thạnh, TP. Hồ Chí Minh |
| `bt-008` | Bếp Chay & Cafe NHÀ MẤY DÌ | B1 (OSM) | Có | `10.795509, 106.710097` | `coordinate_dir` | [OSM](https://www.openstreetmap.org/node/13255699901) · 80 Xô Viết Nghệ Tĩnh, Quận Bình Thạnh, TP. Hồ Chí Minh |
| `bt-009` | Quán Cơm Chay Thiên Châu | C | Có | `10.816903, 106.723202` | `landmark_dir` | [OSM](https://www.openstreetmap.org/way/32583238) · Đầu Hẻm 140 Bình Quới |
| `bt-010` | Quán chay Tâm Từ | B2 (ĐC) | Không | — (`null`) | `address_dir` | 128 Bình Lợi, Quận Bình Thạnh, TP. Hồ Chí Minh |
| `bt-011` | Lẩu chay Tịnh Ý | B2 (ĐC) | Không | — (`null`) | `address_dir` | 43 Bùi Đình Túy, Quận Bình Thạnh, TP. Hồ Chí Minh |
| `bt-012` | Hủ Tiếu Mì chay | B2 (ĐC) | Không | — (`null`) | `address_dir` | 148 Phan Văn Trị, Quận Bình Thạnh, TP. Hồ Chí Minh |
| `bt-013` | Cơm Chay Má Kệ | B2 (ĐC) | Không | — (`null`) | `address_dir` | 288A Ung Văn Khiêm, Quận Bình Thạnh, TP. Hồ Chí Minh |
| `bt-014` | Bánh Mì Chay Chơn Lạc | B2 (ĐC) | Không | — (`null`) | `address_dir` | 369 Đinh Bộ Lĩnh, Quận Bình Thạnh, TP. Hồ Chí Minh |
| `bt-015` | Quán Chay Hoa Đàm | C | Có | `10.805888, 106.705629` | `landmark_dir` | [OSM](https://www.openstreetmap.org/way/32581189) · Đầu Hẻm 125 Bùi Đình Túy |
| `bt-016` | Lẩu Quê | B2 (ĐC) | Không | — (`null`) | `address_dir` | 183 Đường Số 1, Cư xá Chu Văn An, Quận Bình Thạnh, TP. Hồ Chí Minh |
| `bt-017` | Quán Lẩu Của Cha | B2 (ĐC) | Không | — (`null`) | `address_dir` | 232 Bùi Đình Túy, Quận Bình Thạnh, TP. Hồ Chí Minh |
| `bt-018` | Lẩu Mi Thứ | B2 (ĐC) | Không | — (`null`) | `address_dir` | 03 Bình Lợi, Quận Bình Thạnh, TP. Hồ Chí Minh |
| `bt-019` | Lẩu Mini 39k King HotPot | B2 (ĐC) | Không | — (`null`) | `address_dir` | 13 Bùi Đình Túy, Quận Bình Thạnh, TP. Hồ Chí Minh |
| `bt-020` | Lẩu xí quách – khổ qua rừng | B2 (ĐC) | Không | — (`null`) | `address_dir` | 240 Chu Văn An, Quận Bình Thạnh, TP. Hồ Chí Minh |
| `bt-021` | Vạn Quán – Lẩu gà lá é | C | Có | `10.813023, 106.708702` | `landmark_dir` | [OSM](https://www.openstreetmap.org/way/55451574) · Đầu Hẻm 123 Nguyễn Xí |
| `bt-022` | Lẩu Mắm Ngon Bên Sông | B2 (ĐC) | Không | — (`null`) | `address_dir` | 401/32 Bình Lợi, Quận Bình Thạnh, TP. Hồ Chí Minh |
| `bt-023` | Lẩu Mắm – Lẩu Cá Hồng Bàng | B2 (ĐC) | Không | — (`null`) | `address_dir` | 197 Điện Biên Phủ, Quận Bình Thạnh, TP. Hồ Chí Minh |
| `bt-024` | Chị Em Quán – Lẩu cá 69k | B2 (ĐC) | Không | — (`null`) | `address_dir` | 118 Chu Văn An, Quận Bình Thạnh, TP. Hồ Chí Minh |
| `bt-025` | Lẩu Bò 444 | B2 (ĐC) | Không | — (`null`) | `address_dir` | 444 Điện Biên Phủ, Quận Bình Thạnh, TP. Hồ Chí Minh |
| `bt-026` | Lẩu Bò 62 | B2 (ĐC) | Không | — (`null`) | `address_dir` | 422 Phạm Văn Đồng, Quận Bình Thạnh, TP. Hồ Chí Minh |
| `bt-027` | Lẩu Cù Lao | B2 (ĐC) | Không | — (`null`) | `address_dir` | 410 Nguyễn Xí, Quận Bình Thạnh, TP. Hồ Chí Minh |
| `bt-028` | Lẩu Bò SuBin | B2 (ĐC) | Không | — (`null`) | `address_dir` | 149 Bình Quới, Thanh Đa, Quận Bình Thạnh, TP. Hồ Chí Minh |
| `bt-029` | Lẩu dê Tài Ký | B2 (ĐC) | Không | — (`null`) | `address_dir` | 57A Ung Văn Khiêm, Quận Bình Thạnh, TP. Hồ Chí Minh |
| `bt-030` | Lẩu gà lá é Phú Yên | B2 (ĐC) | Không | — (`null`) | `address_dir` | 479 Phạm Văn Đồng, Quận Bình Thạnh, TP. Hồ Chí Minh |
| `bt-031` | Phở Gia Hân | B2 (ĐC) | Không | — (`null`) | `address_dir` | 390 Chu Văn An, Quận Bình Thạnh, TP. Hồ Chí Minh |
| `bt-032` | Bún Riêu – Canh Bún Dì 8 | B2 (ĐC) | Không | — (`null`) | `address_dir` | 374 Điện Biên Phủ, Quận Bình Thạnh, TP. Hồ Chí Minh |
| `bt-033` | Bún Bò Huế Kim Hương | A | Có | `10.809199, 106.696641` | `coordinate_dir` | [OSM](https://www.openstreetmap.org/way/1466439116) · 118 Phan Văn Trị, Quận Bình Thạnh, TP. Hồ Chí Minh |
| `bt-034` | Phở Gốm | D | Không | — (`null`) | `search_only` | Đường Nguyễn Xí, Quận Bình Thạnh, TP. Hồ Chí Minh |
| `bt-035` | Bún Bò Huế Kim Hương | D | Không | — (`null`) | `search_only` | 82 Hoàng Hoa Thám, Quận Bình Thạnh, TP. Hồ Chí Minh |
| `bt-036` | Bún Bò Má Nấu | C | Có | `10.807626, 106.691088` | `landmark_dir` | [OSM](https://www.openstreetmap.org/way/608876740) · Đầu Hẻm 42 Hoàng Hoa Thám |
| `bt-037` | Bún Bò Huế Đông Ba | B2 (ĐC) | Không | — (`null`) | `address_dir` | 140 Nguyễn Gia Trí, Quận Bình Thạnh, TP. Hồ Chí Minh |
| `bt-038` | Bún Bò Huế O Bé | B2 (ĐC) | Không | — (`null`) | `address_dir` | 47B Bùi Đình Túy, Quận Bình Thạnh, TP. Hồ Chí Minh |
| `bt-039` | Quán Bún Riêu Sáu Tầm Vu | B2 (ĐC) | Không | — (`null`) | `address_dir` | 801/5 Xô Viết Nghệ Tĩnh, Quận Bình Thạnh, TP. Hồ Chí Minh |
| `bt-040` | Bún Bò An Lý | C | Có | `10.792691, 106.709807` | `landmark_dir` | [OSM](https://www.openstreetmap.org/way/604819696) · Đầu Hẻm 14 Ngô Tất Tố |
| `bt-041` | Phở Hương Bình Xưa | C | Có | `10.811109, 106.699402` | `landmark_dir` | [OSM](https://www.openstreetmap.org/way/608987901) · Đầu Hẻm 329 Chu Văn An |
| `bt-042` | Phở Cây Quéo | B2 (ĐC) | Không | — (`null`) | `address_dir` | 148 Hoàng Hoa Thám, Quận Bình Thạnh, TP. Hồ Chí Minh |
| `bt-043` | Phở SaiGon – Hương Vị Việt | B2 (ĐC) | Không | — (`null`) | `address_dir` | 42 Nguyễn Gia Trí, Quận Bình Thạnh, TP. Hồ Chí Minh |
| `bt-044` | Phở Thanh Đa | B2 (ĐC) | Không | — (`null`) | `address_dir` | 61D Bình Quới, Quận Bình Thạnh, TP. Hồ Chí Minh |
| `bt-045` | Phở Hùng – Phở Vạn Kiếp 91 | B2 (ĐC) | Không | — (`null`) | `address_dir` | 91 Vạn Kiếp, Quận Bình Thạnh, TP. Hồ Chí Minh |
| `bt-046` | 24/24 – Bún Riêu | B2 (ĐC) | Không | — (`null`) | `address_dir` | 160 Nguyễn Gia Trí, Quận Bình Thạnh, TP. Hồ Chí Minh |
| `bt-047` | Bún Riêu, Bún Bò Thành Đạt | B2 (ĐC) | Không | — (`null`) | `address_dir` | 24 Nguyễn Gia Trí, Quận Bình Thạnh, TP. Hồ Chí Minh |
| `bt-048` | Quán Phượng – Bún Riêu & Bún Bò | B2 (ĐC) | Không | — (`null`) | `address_dir` | 26 Bình Lợi, Quận Bình Thạnh, TP. Hồ Chí Minh |
| `bt-049` | Bún Riêu Khoa Cua | C | Có | `10.806251, 106.717498` | `landmark_dir` | [OSM](https://www.openstreetmap.org/way/263603380) · Đầu Hẻm 168 Nguyễn Gia Trí |
| `bt-050` | Kẻng BBQ - CN Bình Thạnh - Lẩu Nướng 29k | B2 (ĐC) | Không | — (`null`) | `address_dir` | 390 Xô Viết Nghệ Tĩnh, Thạnh Mỹ Tây, Bình Thạnh, TP. Hồ Chí Minh |
| `bt-051` | Khế Nướng - Bình Thạnh | D | Không | — (`null`) | `search_only` | Điện Biên Phủ, Gia Định, Bình Thạnh, TP. Hồ Chí Minh |
| `bt-052` | The Chill Buffet (Chi Nhánh 1) - Buffet nướng 139K | B2 (ĐC) | Không | — (`null`) | `address_dir` | 585 Điện Biên Phủ, Thạnh Mỹ Tây, Bình Thạnh, TP. Hồ Chí Minh |
| `bt-053` | Tiệm Nướng Trên Lầu | C | Có | `10.806251, 106.717498` | `landmark_dir` | [OSM](https://www.openstreetmap.org/way/263603380) · Đầu Hẻm 168 Nguyễn Gia Trí |
| `bt-054` | Lẩu Bò Nhúng Giấm Hương Vị Xưa - Pong quán | C | Có | `10.806251, 106.717498` | `landmark_dir` | [OSM](https://www.openstreetmap.org/way/263603380) · Đầu Hẻm 168 Nguyễn Gia Trí |
| `bt-055` | BÒ LEO THANG - Bờ sông Bình Lợi | B2 (ĐC) | Không | — (`null`) | `address_dir` | 401 Bình Lợi, Bình Lợi Trung, Bình Thạnh, TP. Hồ Chí Minh |
| `bt-056` | Xiên Nướng - Tiệm Nướng Hai Người | B2 (ĐC) | Không | — (`null`) | `address_dir` | 79 Lê Quang Định, Bình Thạnh, TP. Hồ Chí Minh |
| `bt-057` | NƯỚNG JUMBO BBQ | B2 (ĐC) | Không | — (`null`) | `address_dir` | Đường Số 8/12 Chu Văn An, Bình Thạnh, TP. Hồ Chí Minh |
| `bt-058` | Xiên nướng Quang | B2 (ĐC) | Không | — (`null`) | `address_dir` | 62A Trần Bình Trọng, Bình Lợi Trung, Bình Thạnh, TP. Hồ Chí Minh |
| `bt-059` | Gà Nướng Anh Tư | B2 (ĐC) | Không | — (`null`) | `address_dir` | 449 Lê Quang Định, Bình Lợi Trung, Bình Thạnh, TP. Hồ Chí Minh |
| `bt-060` | BÒ SỐT HÀU - LẨU NƯỚNG CORGI - CN 2 | B2 (ĐC) | Không | — (`null`) | `address_dir` | 575 Điện Biên Phủ, Bình Thạnh, TP. Hồ Chí Minh |
| `bt-061` | Quán Hải Sản Hùng | B2 (ĐC) | Không | — (`null`) | `address_dir` | 17 Đ. Phan Văn Trị, Bình Thạnh, TP. Hồ Chí Minh |
| `bt-062` | Vú Heo Nướng - Ngã Tư Thanh Đa | B2 (ĐC) | Không | — (`null`) | `address_dir` | 81 Bình Quới, Cư xá Thanh Đa, Bình Thạnh, TP. Hồ Chí Minh |
| `bt-063` | Nem Nướng Nha Trang Hùng Việt CN 34 | C | Có | `10.809673, 106.714509` | `landmark_dir` | [OSM](https://www.openstreetmap.org/way/32575790) · Đầu Hẻm 31 Ung Văn Khiêm |
| `bt-064` | Ẩm Thực Nem Nướng Cô Thu | B2 (ĐC) | Không | — (`null`) | `address_dir` | 223 Phan Văn Trị, Bình Lợi Trung, Bình Thạnh, TP. Hồ Chí Minh |
| `bt-065` | ỐC TRỨNG MUỐI 21 - BÌNH THẠNH | B2 (ĐC) | Không | — (`null`) | `address_dir` | 295 Nguyễn Gia Trí, Thạnh Mỹ Tây, Bình Thạnh, TP. Hồ Chí Minh |
| `bt-066` | ỐC CỦ HÀNH | C | Có | `10.808491, 106.713656` | `landmark_dir` | [OSM](https://www.openstreetmap.org/way/358136776) · Đầu Hẻm 42 Ung Văn Khiêm |
| `bt-067` | Gà nướng Zô Zô - Zo Zo Grilled Chicken | B2 (ĐC) | Không | — (`null`) | `address_dir` | 46 Đ. Ung Văn Khiêm, Thạnh Mỹ Tây, Bình Thạnh, TP. Hồ Chí Minh |
| `bt-068` | Lẩu và nướng ngon Số dzách! | B2 (ĐC) | Không | — (`null`) | `address_dir` | 191 Đ. Phan Văn Trị, Bình Thạnh, TP. Hồ Chí Minh |
| `bt-069` | Cơm Tấm Ba Ghiền (quán lẻ khu D5/Ung Văn Khiêm) | C | Có | `10.807021, 106.713205` | `landmark_dir` | [OSM](https://www.openstreetmap.org/way/318679201) · Trường ĐH Ngoại thương Cơ sở II (15 Đường D5) |
| `bt-070` | Cơm Tấm Phúc Lộc Thọ (chi nhánh lẻ / quán gia đình khu vực) | B2 (ĐC) | Không | — (`null`) | `address_dir` | 304–306 Xô Viết Nghệ Tĩnh, Bình Thạnh, TP. Hồ Chí Minh |
| `bt-071` | Cơm Tấm Tài | B2 (ĐC) | Không | — (`null`) | `address_dir` | 63S Đường Ung Văn Khiêm, Thạnh Mỹ Tây, Bình Thạnh, TP. Hồ Chí Minh |
| `bt-072` | Cơm Tấm Bụi (quán địa phương khu vực) | C | Có | `10.800842, 106.714258` | `landmark_dir` | [OSM](https://www.openstreetmap.org/node/9585048355) · Trường ĐH HUTECH (Trục Điện Biên Phủ – Nguyễn Gia Trí) |
| `bt-073` | Cơm Tấm Ngon D5 | B2 (ĐC) | Không | — (`null`) | `address_dir` | 2 Đường D5, Thạnh Mỹ Tây, Bình Thạnh, TP. Hồ Chí Minh |
| `bt-074` | Cơm Tấm Bình Lợi | C | Có | `10.823156, 106.707096` | `landmark_dir` | [OSM](https://www.openstreetmap.org/node/11771728002) · Khu vực Cầu Bình Lợi – Trục Bình Lợi |
| `bt-075` | Cơm Tấm Thanh Đa | B1 (OSM) | Có | `10.818981, 106.722746` | `coordinate_dir` | [OSM](https://www.openstreetmap.org/node/11759944689) · Lô H, Cư xá Thanh Đa |
| `bt-076` | Cơm Gà Xối Mỡ 142 | B2 (ĐC) | Không | — (`null`) | `address_dir` | 26/16A Lê Văn Duyệt, Gia Định, Bình Thạnh, TP. Hồ Chí Minh |
| `bt-077` | Cơm Gà Hải Nam Bình Dân | C | Có | `10.800842, 106.714258` | `landmark_dir` | [OSM](https://www.openstreetmap.org/node/9585048355) · Trường ĐH HUTECH (Trục Điện Biên Phủ – Nguyễn Gia Trí) |
| `bt-078` | Cơm Gà Xé Phay Cô Ba | C | Có | `10.807021, 106.713205` | `landmark_dir` | [OSM](https://www.openstreetmap.org/way/318679201) · Trường ĐH Ngoại thương Cơ sở II (15 Đường D5) |
| `bt-079` | Cơm Gà Hội An (quán nhỏ địa phương) | C | Có | `10.808929, 106.686875` | `landmark_dir` | [OSM](https://www.openstreetmap.org/node/12606376174) · Chợ Cây Quéo (Hoàng Hoa Thám – Phan Văn Trị) |
| `bt-080` | Cơm Gà Bình Lợi | C | Có | `10.823156, 106.707096` | `landmark_dir` | [OSM](https://www.openstreetmap.org/node/11771728002) · Khu vực Cầu Bình Lợi – Trục Bình Lợi |
| `bt-081` | Cơm Gà Thanh Đa | C | Có | `10.816717, 106.719778` | `landmark_dir` | [OSM](https://www.openstreetmap.org/node/11775511373) · Chợ Thanh Đa – Cư xá Thanh Đa |
| `bt-082` | Cơm Phần Gia Đình Xô Viết | C | Có | `10.800700, 106.713124` | `landmark_dir` | [OSM](https://www.openstreetmap.org/node/2028465909) · Ngã tư Hàng Xanh (Xô Viết Nghệ Tĩnh – Điện Biên Phủ) |
| `bt-083` | Cơm Phần D5 Sinh Viên & Văn Phòng | C | Có | `10.807021, 106.713205` | `landmark_dir` | [OSM](https://www.openstreetmap.org/way/318679201) · Trường ĐH Ngoại thương Cơ sở II (15 Đường D5) |
| `bt-084` | Cơm Phần Nguyễn Gia Trí | C | Có | `10.800842, 106.714258` | `landmark_dir` | [OSM](https://www.openstreetmap.org/node/9585048355) · Trường ĐH HUTECH (Trục Điện Biên Phủ – Nguyễn Gia Trí) |
| `bt-085` | Cơm Phần Bình Lợi | C | Có | `10.823156, 106.707096` | `landmark_dir` | [OSM](https://www.openstreetmap.org/node/11771728002) · Khu vực Cầu Bình Lợi – Trục Bình Lợi |
| `bt-086` | Cơm Phần Thanh Đa | C | Có | `10.816717, 106.719778` | `landmark_dir` | [OSM](https://www.openstreetmap.org/node/11775511373) · Chợ Thanh Đa – Cư xá Thanh Đa |
| `bt-087` | Cơm Phần Cô Út | C | Có | `10.800704, 106.718940` | `landmark_dir` | [OSM](https://www.openstreetmap.org/way/136505803) · Đầu Hẻm 16 Nguyễn Văn Thương |
| `bt-088` | Cơm Tấm & Cơm Phần 24h Bình Thạnh | C | Có | `10.813728, 106.710217` | `landmark_dir` | [OSM](https://www.openstreetmap.org/node/9587329646) · Khu vực Bến xe Miền Đông cũ (Đinh Bộ Lĩnh) |
| `bt-089` | Cơm Gà & Cơm Phần Ung Văn Khiêm | C | Có | `10.800842, 106.714258` | `landmark_dir` | [OSM](https://www.openstreetmap.org/node/9585048355) · Trường ĐH HUTECH (Trục Điện Biên Phủ – Nguyễn Gia Trí) |
| `bt-090` | Cơm Phần Văn Phòng Phan Văn Trị | C | Có | `10.808929, 106.686875` | `landmark_dir` | [OSM](https://www.openstreetmap.org/node/12606376174) · Khu vực giao lộ Phan Văn Trị – Lê Quang Định |
| `bt-091` | Cơm Tấm Mẹ Làm | C | Có | `10.815636, 106.706765` | `landmark_dir` | [OSM](https://www.openstreetmap.org/way/405481828) · Chung cư Richmond City – Thủy Lợi 4 (Nguyễn Xí) |
| `bt-092` | Cơm Phần Bình Dân Bùi Đình Túy | C | Có | `10.802078, 106.698743` | `landmark_dir` | [OSM](https://www.openstreetmap.org/way/292075521) · Chợ Bà Chiểu (Bình Thạnh) |
| `bt-093` | Tiệm Chè & Ăn Vặt Cô Ba | B2 (ĐC) | Không | — (`null`) | `address_dir` | 371 Bùi Đình Túy, Bình Thạnh, TP. Hồ Chí Minh |
| `bt-094` | Góc Ăn Vặt Sinh Viên D5 | C | Có | `10.807021, 106.713205` | `landmark_dir` | [OSM](https://www.openstreetmap.org/way/318679201) · Trường ĐH Ngoại thương Cơ sở II (15 Đường D5) |
| `bt-095` | Tiệm Trà Sữa Nhà Làm Bình Lợi | D | Không | — (`null`) | `search_only` | 127/40 Bình Lợi, Bình Lợi Trung, Bình Thạnh (hoặc 56 Bình Lợi), TP. Hồ Chí Minh |
| `bt-096` | Quán Nước Sâm & Rau Má Thanh Đa | C | Có | `10.816717, 106.719778` | `landmark_dir` | [OSM](https://www.openstreetmap.org/node/11775511373) · Chợ Thanh Đa – Cư xá Thanh Đa |
| `bt-097` | Tiệm Bánh Tráng Nướng & Trà Chanh XVNT | C | Có | `10.800842, 106.714258` | `landmark_dir` | [OSM](https://www.openstreetmap.org/node/9585048355) · Trường ĐH HUTECH (Trục Điện Biên Phủ – Nguyễn Gia Trí) |
| `bt-098` | Tiệm Cà Phê Bệt & Trà Tắc Ung Văn Khiêm | C | Có | `10.800842, 106.714258` | `landmark_dir` | [OSM](https://www.openstreetmap.org/node/9585048355) · Trường ĐH HUTECH (Trục Điện Biên Phủ – Nguyễn Gia Trí) |
| `bt-099` | Quán Bánh Flan & Rau Câu Phan Văn Trị | B2 (ĐC) | Không | — (`null`) | `address_dir` | 115C Hồ Xuân Hương, Bình Thạnh, TP. Hồ Chí Minh |
| `bt-100` | Tiệm Gỏi Cuốn & Trà Đào Nguyễn Gia Trí | B2 (ĐC) | Không | — (`null`) | `address_dir` | 304 Nguyễn Gia Trí, Thạnh Mỹ Tây, Bình Thạnh, TP. Hồ Chí Minh |
| `bt-101` | Xe Phá Lấu & Nước Sâm Đinh Bộ Lĩnh | C | Có | `10.813728, 106.710217` | `landmark_dir` | [OSM](https://www.openstreetmap.org/node/9587329646) · Khu vực Bến xe Miền Đông cũ (Đinh Bộ Lĩnh) |
| `bt-102` | Quán Sữa Đậu Nành & Bánh Ngọt Bùi Đình Túy | D | Không | — (`null`) | `search_only` | 114/5 Bùi Đình Túy, Bình Thạnh (hoặc 34 Bùi Đình Túy, gần chợ Bà Chiểu), TP. Hồ Chí Minh |
| `bt-103` | Tiệm Trà Chanh & Hướng Dương Bình Lợi | C | Có | `10.823156, 106.707096` | `landmark_dir` | [OSM](https://www.openstreetmap.org/node/11771728002) · Khu vực Cầu Bình Lợi – Trục Bình Lợi |
| `bt-104` | Quán Bắp Xào & Nước Ép Thanh Đa | C | Có | `10.816579, 106.722004` | `landmark_dir` | [OSM](https://www.openstreetmap.org/way/1037121097) · Công viên Thanh Đa – Khu vực bờ sông Thanh Đa |
| `bt-105` | Tiệm Trà Thảo Mộc & Mứt Trái Cây XVNT | C | Có | `10.800700, 106.713124` | `landmark_dir` | [OSM](https://www.openstreetmap.org/node/2028465909) · Ngã tư Hàng Xanh (Xô Viết Nghệ Tĩnh – Điện Biên Phủ) |
| `bt-106` | Quán Chân Gà Sả Tắc & Trà Sữa D5 | C | Có | `10.807021, 106.713205` | `landmark_dir` | [OSM](https://www.openstreetmap.org/way/318679201) · Trường ĐH Ngoại thương Cơ sở II (15 Đường D5) |
| `bt-107` | Tiệm Chè Khúc Bạch & Nước Mát Nguyễn Xí | C | Có | `10.815636, 106.706765` | `landmark_dir` | [OSM](https://www.openstreetmap.org/way/405481828) · Chung cư Richmond City – Thủy Lợi 4 (Nguyễn Xí) |
| `bt-108` | Quán Tào Phớ & Tàu Hũ Nóng Lê Quang Định | B2 (ĐC) | Không | — (`null`) | `address_dir` | 332 Lê Quang Định, Bình Lợi Trung, Bình Thạnh, TP. Hồ Chí Minh |
| `bt-109` | Tiệm Nước Mía & Bánh Tráng Trộn Chu Văn An | C | Có | `10.812742, 106.701881` | `landmark_dir` | [OSM](https://www.openstreetmap.org/way/289042058) · Học viện Cán bộ TP.HCM (Chu Văn An) |
| `bt-110` | Tiệm Bánh Mì Que & Cà Phê Ung Văn Khiêm | C | Có | `10.798905, 106.722797` | `landmark_dir` | [OSM](https://www.openstreetmap.org/node/11627173669) · Khu vực Công viên Cầu Sài Gòn – Ung Văn Khiêm |
| `bt-111` | Quán Trà Vải & Đồ Chiên Vặt Phan Văn Trị | C | Có | `10.808929, 106.686875` | `landmark_dir` | [OSM](https://www.openstreetmap.org/node/12606376174) · Chợ Cây Quéo (Hoàng Hoa Thám – Phan Văn Trị) |
| `bt-112` | Tiệm Sinh Tố & Kem Ly Nguyễn Gia Trí | C | Có | `10.800842, 106.714258` | `landmark_dir` | [OSM](https://www.openstreetmap.org/node/9585048355) · Trường ĐH HUTECH (Trục Điện Biên Phủ – Nguyễn Gia Trí) |
| `bt-113` | Quán Bánh Giò & Sữa Bắp Bình Lợi | C | Có | `10.823156, 106.707096` | `landmark_dir` | [OSM](https://www.openstreetmap.org/node/11771728002) · Khu vực Cầu Bình Lợi – Trục Bình Lợi |
| `bt-114` | Biufood – Cá Viên Chiên & Ăn Vặt | B2 (ĐC) | Không | — (`null`) | `address_dir` | 42 Vạn Kiếp, Quận Bình Thạnh, TP. Hồ Chí Minh |
| `bt-115` | Miti – Thế Giới Ăn Vặt | B2 (ĐC) | Không | — (`null`) | `address_dir` | 801/69 Xô Viết Nghệ Tĩnh, Quận Bình Thạnh, TP. Hồ Chí Minh |
| `bt-116` | Quán Tí Đô | B2 (ĐC) | Không | — (`null`) | `address_dir` | 801/91B Xô Viết Nghệ Tĩnh, Quận Bình Thạnh, TP. Hồ Chí Minh |
| `bt-117` | Bé Cưng Food | C | Có | `10.796266, 106.711797` | `landmark_dir` | [OSM](https://www.openstreetmap.org/way/192512291) · Đầu Hẻm 124 Xô Viết Nghệ Tĩnh |
| `bt-118` | Bột Chiên Ngon | B2 (ĐC) | Không | — (`null`) | `address_dir` | 23/15 Trần Văn Kỷ, Quận Bình Thạnh, TP. Hồ Chí Minh |
| `bt-119` | Cá Viên Chiên – Quán Không G | B2 (ĐC) | Không | — (`null`) | `address_dir` | 155 Lê Quang Định, Quận Bình Thạnh, TP. Hồ Chí Minh |
| `bt-120` | Ăn Vặt Thanh Thảo | C | Có | `10.811470, 106.718586` | `landmark_dir` | [OSM](https://www.openstreetmap.org/way/604535048) · Đầu Hẻm 860 Xô Viết Nghệ Tĩnh |
| `bt-121` | Cá Viên Chiên 33 Vạn Kiếp | B2 (ĐC) | Không | — (`null`) | `address_dir` | 33 Vạn Kiếp, Quận Bình Thạnh, TP. Hồ Chí Minh |
| `bt-122` | Xóm Xèo – Ăn Vặt Chất Bắc | B2 (ĐC) | Không | — (`null`) | `address_dir` | 87 Phan Văn Trị, Quận Bình Thạnh, TP. Hồ Chí Minh |
| `bt-123` | Cái Tiệm Chân Gà | C | Có | `10.808929, 106.686875` | `landmark_dir` | [OSM](https://www.openstreetmap.org/node/12606376174) · Khu vực giao lộ Phan Văn Trị – Lê Quang Định |
| `bt-124` | Ăn Vặt Cậu Vàng | C | Có | `10.810167, 106.686336` | `landmark_dir` | [OSM](https://www.openstreetmap.org/way/127299422) · Đầu Hẻm 220 Hoàng Hoa Thám |
| `bt-125` | Ăn Vặt Xêkô | C | Có | `10.826095, 106.702321` | `landmark_dir` | [OSM](https://www.openstreetmap.org/way/594957098) · Đầu Hẻm 23 Đặng Thùy Trâm |
| `bt-126` | Thế Giới Ăn Vặt Bình Thạnh | C | Có | `10.803780, 106.713468` | `landmark_dir` | [OSM](https://www.openstreetmap.org/way/268563988) · Đầu Hẻm 69 Nguyễn Gia Trí |
| `bt-127` | Trà Sữa Chất | B2 (ĐC) | Không | — (`null`) | `address_dir` | 035 Lô L, Cư xá Thanh Đa, Quận Bình Thạnh, TP. Hồ Chí Minh |
