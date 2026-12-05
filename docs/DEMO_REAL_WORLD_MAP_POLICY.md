# DEMO_REAL_WORLD_MAP_POLICY — GÓC ĂN NGON V4.0

**Quyết định liên quan:** `D38` (bổ sung cho `D14`, `D25–D28`, `D30–D37`)  
**Ngày ban hành:** 2026-11-30  
**Phạm vi hiệu lực:** Functional MVP Demo (môn học Vibe Coding, trình diễn sản phẩm & kiểm thử UX). **Không** áp dụng cho Production hoặc Real Pilot.

---

## 1. Điều Chỉnh Phạm Vi Dự Án (Theo Quyết Định Product Owner)
- **Mục tiêu hiện tại:** Hoàn thiện trải nghiệm khám phá địa điểm thực tế, bản đồ MapLibre và tra cứu/chỉ đường Google Maps trên toàn bộ **127 hồ sơ Candidate Database** trong **Internal Preview Mode** (`D34`).
- **Tạm hoãn Remote Supabase Integration:** Tạm hoãn kết nối PostgreSQL từ xa, Live RLS và Storage Validation; giữ nguyên trạng thái **Gate 5.1 chưa phê duyệt** (`LOCAL BACKEND READY — REMOTE SUPABASE BLOCKED`) và không xóa bất kỳ mã nguồn, migration (`0001–0007`), `SupabasePhase5DataProvider`, hay script kiểm thử Supabase nào.
- **Backend hoạt động:** Tiếp tục chạy **SQLite Local Backend** (`node:sqlite`, `data/.local_backend/goc_an_ngon_phase5.sqlite`) với `APP_DATA_MODE=demo`, `ENABLE_REAL_PILOT=false`, `PILOT_KILL_SWITCH=false`.

---

## 2. Kiến Trúc Ba Chế Độ Độc Lập (Bảo Toàn Tuyệt Đối)

| Chế độ | Đối tượng | Bộ dữ liệu | Lớp Bản đồ MapLibre | Chính sách Google Maps |
| :--- | :--- | :--- | :--- | :--- |
| **Public Demo Mode** | Khách ẩn danh (mặc định) | **18 Synthetic Demo Places** (`16` điểm bản đồ mô phỏng) | 16 fixture mô phỏng (gắn nhãn rõ ràng) | **Chặn tuyệt đối** (`D14` — không mở chỉ đường đến quán giả; `0` byte Candidate DB trong `dist/`) |
| **Internal Preview Mode** (`D34 + D38`) | Team nội bộ đã đăng nhập + kích hoạt server-side session | **127 Candidate Database** (`126 candidate`, `1 duplicate_review`) | **56 pin tham khảo OSM ODbL 1.0** (`1` Level A + `3` Level B + `52` Level C); `71` hồ sơ chưa có pin vẫn hiện đủ trong danh sách | Cho phép theo mức **A/B/C/D** (`D38`) qua Official Google Maps URLs (`api=1`), kèm microcopy minh bạch *chưa xác minh thực địa* |
| **Real Pilot Mode** (Đang khóa) | Người dùng thực tế khi mở Pilot | **0 Published Vendors** (`ENABLE_REAL_PILOT=false`) | Chỉ `verified_point` / `verified_area` đã qua Publication Gate (10 điều kiện) | **Giữ nguyên `D14` gốc**: bắt buộc `verified_point` + `published` + đồng thuận còn hiệu lực + không bị kill-switch |

---

## 3. Nguyên Tắc Bất Biến Về Trung Thực Dữ Liệu & Pháp Lý
1. **Không tạo GPS giả (`0` fabricated coordinates):** Tuyệt đối không dùng tọa độ mặc định của FTU CSII, tâm quận/phường, hay rải ngẫu nhiên trên tuyến đường cho `66` quán Level B thiếu OSM address node hoặc `5` quán Level D.
2. **Không giả mạo xác minh thực địa (`field_verified = 0`, `verified_point = 0`, `published = 0`):** Đối chiếu trực tuyến (`location_match_level`) tách biệt hoàn toàn với `verification_records`, `vendor_consents` và **Publication Gate**. Endpoint quản trị (`PATCH /api/admin/locations/:vendorId`) chặn cứng (`400 FIELD_VERIFICATION_FORBIDDEN`) nếu cố đặt `fieldVerified = true`.
3. **Chỉ dùng nguồn hợp pháp & miễn phí:**
   - Dữ liệu tọa độ lưu và hiển thị trên MapLibre: **100% OpenStreetMap `ODbL 1.0`** (`© OpenStreetMap contributors`, giữ nguyên attribution không bị che khuất).
   - Tra cứu/chỉ đường: **Official Google Maps URLs (`api=1`)** không cần API key, không tạo Billing Account, không phát sinh chi phí.
   - **Cấm tuyệt đối:** scrape Google Maps, lưu tọa độ Google Geocoding/Places để hiển thị trên MapLibre, tạo Place ID giả, hay gọi public Nominatim làm autocomplete/bulk geocoding từ frontend.
4. **Không làm sai lệch Business Rules:** Không thay đổi công thức Fair Discovery (`E = (I + 2) / (N + 4)`), không ưu tiên xếp hạng quán có tọa độ, không ghi nhận Map Click / Direction Click thành Fair Discovery `impression`, không áp dụng giới hạn 5 quán của Food Session lên Explore Map.
5. **Quyền riêng tư (Privacy):** Không gửi dữ liệu cá nhân, khảo sát nội bộ, hay tọa độ GPS người dùng làm tham số `origin` mặc định trong URL Google Maps; giữ nguyên cơ chế `sanitizePersistedMapSessionState` từ Gate 4.2.
