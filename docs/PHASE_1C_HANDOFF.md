# GÓC ĂN NGON — PHASE 1C HANDOFF REPORT

## 1. Phạm vi & Trạng thái hiện tại
- **Trạng thái môi trường**: `APP_DATA_MODE=demo`, `ENABLE_REAL_PILOT=false` (Demo Prototype / Preview — chưa kết nối Supabase Auth, RLS hay CSDL production).
- **Bảo toàn Homepage (`/`)**: Trang chủ đã duyệt ở Phase 1B (`EditorialHero.tsx`, `LandingPage.tsx`, hệ thống chuyển động Motion Design System, màu nền `#0D0B09` / `#D89C42` / `#F5ECE0`) được giữ nguyên hoàn toàn không bị hồi quy.
- **Tách biệt 3 tầng dữ liệu**:
  1. **Demo Published Fixtures** (`data/demo/vendors.json`): 8 điểm bán mẫu công bố (`demo-v01..v08`) + 2 điểm bán bị chặn an toàn (`demo-v09` tạm ngừng, `demo-v10` rút đồng thuận -> trả trạng thái 404 công khai).
  2. **Candidate Bình Thạnh Database** (`data/demo/binh_thanh_places.json`): 127 quán khu vực Bình Thạnh dùng cho bộ lọc 2 cấp, bản đồ 8 cụm tuyến đường quanh FTU II, Food Session và Surprise Me (gắn nhãn rõ chưa phải danh sách đã ký đồng thuận thực địa sau cổng G2).
  3. **Production Published Database**: `0` điểm bán (chỉ mở sau khi hoàn tất Backend Phase 2 & cổng kiểm duyệt G2).

## 2. Danh mục màn hình Phase 1C (Screen Inventory)
| Route | Màn hình | Trạng thái | Ghi chú chính |
| --- | --- | --- | --- |
| `/` | Homepage (Editorial Dark) | Bảo toàn Phase 1B | Hero, slogan, Motion Design System, Quick Explore & Map preview |
| `/explore` | Danh bạ 127 quán + Bản đồ 8 cụm đường (`#map`) | Hoàn thiện Phase 1C | Bộ lọc 2 cấp, đồng bộ trực tiếp bản đồ, Smart Filter Deep Links (`?cat=&sub=&cheap=&zone=...`), đơn vị giá rõ ràng, nút Chia sẻ bộ lọc |
| `/food-session` | Bảng hỏi 4 bước Food Session | Hoàn thiện Phase 1C | Hỗ trợ danh mục con cấp 2 ở Bước 1, kiểm tra hợp lệ ngân sách tùy chỉnh (5.000đ–500.000đ), giữ lựa chọn khi quay lại bước trước |
| `/results` | Kết quả Fair Discovery (≤ 5 quán) | Hoàn thiện Phase 1C | Hỗ trợ đọc/chia sẻ Smart Filter Deep Links, đơn vị giá, nút Xem vị trí (`/explore?zone=...#map`), Chia sẻ từng quán và xoay vòng phiên mới |
| `/surprise` | Surprise Me! (≤ 3 lượt không lặp) | Hoàn thiện Phase 1B/1C | Khóa lượt 4, tôn trọng tiêu chí cứng, Fair Discovery weighted draw |
| `/vendors/:slug` | Hồ sơ chi tiết điểm bán | Hoàn thiện Phase 1C | Đơn vị giá rõ ràng, phân biệt trạng thái lịch bán chính thức/mẫu vs báo cáo người dùng chưa kiểm duyệt trong phiên, nút Chia sẻ, hộp thoại Phản hồi & Báo cáo (5 loại + hướng dẫn 115), trả 404 an toàn cho `v09`/`v10` |
| `/stories` | Chuyện góc phố + Modal đọc chi tiết | Hoàn thiện Phase 1C | Thẻ câu chuyện có đồng thuận mẫu, hộp thoại đọc đầy đủ, tuyên bố dữ liệu mô phỏng, chia sẻ & mở hồ sơ quán |
| `/about` | Về dự án — Đội GÓP GÓC | Hoàn thiện Phase 1C | Ý nghĩa đội GÓP GÓC, bài toán 2 chiều (SV & người bán nhỏ), quy trình Design Thinking 5 bước, bảng phân biệt 3 cột (Mục tiêu dự kiến / Đã làm / Kết quả đã kiểm chứng) |
| `/trust` | Minh bạch & An toàn thực phẩm | Hoàn thiện Phase 1C | Ngôn ngữ gần gũi sinh viên, nguyên tắc Fair Discovery, làm mới 7 ngày, xử lý báo cáo 115, chính sách 0 quảng cáo và danh mục 4 điều nền tảng KHÔNG tuyên bố |
| `/privacy` | Quyền riêng tư & Dữ liệu tối thiểu | Hoàn thiện | Không yêu cầu đăng nhập công khai, ẩn danh phiên tìm món |
| `/admin/*` | Bảng điều khiển Quản trị & Analytics (Demo Sandbox) | Hoàn thiện Phase 1C | Tách biệt giao diện chức năng, nhãn Demo Sandbox chỉ đọc cục bộ rõ ràng, 3 tab: Tổng quan & Analytics mô phỏng (4 trụ cột + biểu đồ E), Quản lý điểm bán 3 tầng dữ liệu, Hàng đợi Phản hồi & Báo cáo đồng bộ trực tiếp từ `sessionStorage` |

## 3. Ma trận kiểm tra tiêu chí C01–C27 (Trung thực theo thực trạng Demo)
- **C01–C03 (Bảo toàn Homepage & nhất quán Dark Editorial)**: **PASS** — Không sửa `LandingPage.tsx`/`EditorialHero.tsx`, toàn bộ trang phụ dùng chung thiết kế và thanh điều hướng.
- **C04–C07 (Explore 2 cấp, Map sync 127 quán, Deep Links)**: **PASS** — Đồng bộ trực tiếp danh bạ & 8 cụm đường Bình Thạnh, hỗ trợ đọc & sao chép URL Smart Filter Deep Link.
- **C08–C11 (Food Session 4 bước, L2 subcats, validation, Results ≤ 5, không tự nới lỏng)**: **PASS** — Đã kiểm thử bằng unit test (`share-deeplink.test.ts`, `binh-thanh-map.test.ts`) và trình duyệt.
- **C12–C13 (Surprise Me ≤ 3 lượt không lặp)**: **PASS** — Đã kiểm chứng cả ở unit test và Playwright.
- **C14–C16 (Vendor Profile: đơn vị giá, phân biệt trạng thái chính thức vs báo cáo chưa kiểm duyệt, D14 tắt Google Maps thật)**: **PASS** — Báo cáo nghỉ bán/dời chỗ hiển thị badge chưa kiểm duyệt mà không ghi đè trạng thái chính thức.
- **C17–C18 (Feedback & Report 5 nhóm, cảnh báo 115 cho nghi ngờ ngộ độc)**: **PASS** — Lưu cục bộ `sessionStorage` và đồng bộ sang `/admin` tab Hàng đợi; chưa ghi backend thật.
- **C19–C21 (Stories đọc chi tiết, About GÓP GÓC + Design Thinking + 3 cột trung thực, Trust gần gũi sinh viên)**: **PASS**.
- **C22–C24 (Admin Demo Sandbox Preview & 4 nhóm Analytics mô phỏng)**: **PASS (Demo Sandbox)** — Minh họa đầy đủ giao diện vận hành và tách biệt 3 tầng dữ liệu; **chưa có xác thực máy chủ/RLS** (để lại cho Phase 2).
- **C25–C27 (Không tự nhận điểm PO, không bịa số liệu thực địa, không cài Auth/DB/GPS/Payment thật ở Phase 1C)**: **PASS** — Mọi số liệu pilot đều ghi rõ “Mục tiêu dự kiến” hoặc “Dữ liệu mô phỏng”.

## 4. Giới hạn của bản Demo & Các đầu việc chuyển giao Phase 2 (Backend & Pilot)
1. **Xác thực & Phân quyền**: Triển khai Supabase Auth + RLS + kiểm tra vai trò phía máy chủ cho `/admin/*` trước khi mở ghi dữ liệu.
2. **Lưu trữ & Khảo sát thực địa**: Kết nối bảng `vendors`, `menu_items`, `selling_points`, `schedules`, `vendor_consents`, `field_surveys`, `feedback`, `reports` và bật quy tắc hết hạn 7 ngày thực tế.
3. **Cổng kiểm duyệt G2**: Chỉ chuyển điểm bán từ Candidate Database sang Production Published sau khi có khảo sát thực địa và văn bản đồng thuận hợp lệ của người bán.
4. **Đo lường sự kiện thật**: Gắn ghi nhận ẩn danh cho Food Session, Surprise Me, Smart Filter Deep Link và phản hồi sau bữa ăn (giữ nguyên nguyên tắc lượt mở hồ sơ ≠ doanh thu thực tế).
