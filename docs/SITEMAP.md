# SITEMAP & WEBSITE ARCHITECTURE — GÓC ĂN NGON V3.2

Tài liệu này xác định kiến trúc thông tin (Information Architecture), danh sách đường dẫn (routes), điều hướng và phân tách phạm vi theo từng giai đoạn cho **GÓC ĂN NGON** (*Hỏi đâu cho xa, quán ngon sát "nhà"*), bám sát V3.0 (`PROJECT_SPEC.md`, `FEATURE_SPEC.md`, `USER_FLOW.md`, `BUSINESS_RULES.md`) và `docs/DECISIONS.md` (`D01`–`D23`).

> **Trạng thái môi trường hiện hành:** `APP_DATA_MODE=demo`, `ENABLE_REAL_PILOT=false`. Không yêu cầu kết nối Supabase trong Phase 1; toàn bộ màn hình công khai hiển thị nhãn `DỮ LIỆU MÔ PHỎNG – không phải điểm bán thực tế.` và thông báo phạm vi chưa lưu CSDL lâu dài.

---

## 1. Cấu trúc Public Website (Không yêu cầu đăng nhập)

| Nhóm | Route | Tên màn hình | Mục đích chính | Quy tắc bắt buộc | Trạng thái hiện tại / Lộ trình |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Lối vào chính** | `/` | Trang chủ (Landing Page) | Truyền tải bản sắc Sài Gòn đương đại (V3.2), khẩu hiệu `Hỏi đâu cho xa, quán ngon sát "nhà"` & mở 3 lối khám phá: *Food Session*, *Surprise Me!*, *Khám phá bản đồ* | Hero bất đối xứng `46%/54%`, 2 CTA trong Hero + dải 3 lối khám phá đường kẻ mảnh; 0 placeholder kỹ thuật; không có số liệu tác động ảo | **Đã thiết kế lại theo V3.2 (`D23`) — Chờ duyệt Gate 1** |
| **Quyết định có tiêu chí** | `/food-session` | Tìm món hợp gu (Food Session) | Bảng hỏi tương tác 4 bước thu thập tiêu chí cứng & sở thích mềm | Không tự nới lỏng tiêu chí cứng; giữ giá trị khi quay lại; dị ứng fail-closed (BR13) | Giữ nguyên bản chạy demo V3.0 (chờ duyệt Gate 1 trước khi đồng bộ V3.2) |
| **Đề xuất công bằng** | `/results` | Kết quả đề xuất (Results) | Hiển thị **0 đến tối đa 5 người bán khác nhau** kèm 1 món khớp giá thực tế mỗi quán | Tối đa 5 quán (D01); Fair Discovery `E=(I+2)/(N+4)` trong dải ≤10đ; không dùng sao/độ phổ biến | Giữ nguyên bản chạy demo V3.0 (chờ duyệt Gate 1) |
| **Chọn nhanh** | `/surprise` | Surprise Me! | Mở ngẫu nhiên có trọng số công bằng `0.2 + 0.8*(1-E)` từng quán một | 1 quán/lượt; tối đa 3 lượt/phiên (1 mở + 2 đổi); không lặp quán; hỗ trợ `reduced-motion` | Giữ nguyên bản chạy demo V3.0 (chờ duyệt Gate 1) |
| **Tự khám phá** | `/explore` | Bản đồ & Danh sách (Explore) | Đồng bộ bản đồ và danh sách điểm bán theo khung giờ, giá, khoảng cách | Không giới hạn 5 quán; phân biệt *Dự kiến theo lịch*; có chế độ chỉ xem danh sách (AC08); tắt Google Maps thật ở demo (D14) | Giữ nguyên bản chạy demo V3.0 (chờ duyệt Gate 1) |
| **Hồ sơ chi tiết** | `/vendors/[slug]` | Hồ sơ điểm bán | Ảnh duyệt, thực đơn & giá, thành phần/nhiễm chéo, lịch dự kiến, nguồn từng trường, Story Card, Phản hồi & Báo cáo | Quán tạm ẩn (`v09`), rút đồng thuận (`v10`) hoặc hết hạn trả 404; không chấm điểm vệ sinh; tắt chỉ đường thật ở demo | Giữ nguyên bản chạy demo V3.0 (chờ duyệt Gate 1) |
| **Kể chuyện** | `/stories` | Câu chuyện địa phương | Tập hợp Story Card của các người bán đã có đồng thuận riêng | Chỉ hiển thị câu chuyện đã duyệt đồng thuận; gắn nhãn dữ liệu mô phỏng trong demo | Giữ nguyên bản chạy demo V3.0 (chờ duyệt Gate 1) |
| **Minh bạch & Pháp lý** | `/trust` | Minh bạch thông tin & ATTP | Giải thích giới hạn khảo sát, quy tắc Fair Discovery, quy trình xử lý báo cáo 115, cấu hình môi trường | Khẳng định không cấp chứng nhận ATTP; công khai phạm vi chưa lưu CSDL ở demo | Giữ nguyên bản chạy demo V3.0 (chờ duyệt Gate 1) |
| **Minh bạch & Pháp lý** | `/about` | Về dự án & Sứ mệnh | Giới thiệu sứ mệnh phi lợi nhuận FTU Cơ sở II và khẩu hiệu `Hỏi đâu cho xa, quán ngon sát "nhà"` | Không dựng số liệu tác động giả hay lời chứng thực bịa đặt | Đã đồng bộ khẩu hiệu V3.2; giao diện chi tiết chờ Gate 2 |
| **Minh bạch & Pháp lý** | `/privacy` | Thông báo quyền riêng tư | Chính sách thu thập tối thiểu, không cần tài khoản, quyền rút đồng thuận của người bán | Không lộ thông tin cá nhân người bán; giải thích mã phiên ẩn danh | Giữ nguyên bản chạy demo V3.0 (chờ duyệt Gate 1) |
| **Kiểm duyệt thiết kế** | `/typography-specimen` | Mẫu chữ & Bảng màu V3.2 | Trình diễn trực tiếp kết quả chặn Starife (`D22`), 6 cụm tiếng Việt có `Hỏi đâu cho xa, quán ngon sát "nhà"`, thang cỡ chữ V3.2 Sec. 10 và 8 mã màu đề xuất | Công bố rõ Starife bị chặn & hệ nhận diện chưa khóa | **Đã cập nhật V3.2 cho Gate 1 Approval** |

> **Hộp thoại dùng chung (Dialog / Modal, không phải trang riêng):**
> - `FeedbackDialog`: Mở từ `/vendors/[slug]` — ghi nhận phản hồi có cấu trúc riêng tư (có mua hay không, lần đầu biết hay chưa, độ chính xác thông tin, điểm hài lòng nội bộ tùy chọn, ghi chú).
> - `ReportDialog`: Mở từ `/vendors/[slug]` — phân loại `wrong_info`, `hygiene`, `suspected_illness`; hiển thị hướng dẫn y tế khẩn cấp (ngừng ăn, đi khám, gọi 115) ngay lập tức khi chọn `suspected_illness`.

---

## 2. Cấu trúc Admin Dashboard (Lên kế hoạch cho Phase 5–6 — Khóa ở Phase 1)

Theo `SECURITY.md`, `BUSINESS_RULES.md` (BR14) và `PHASE_05_ADMIN.md`, toàn bộ nhánh `/admin/*` yêu cầu xác thực phía máy chủ (Supabase Auth + Role + RLS). Trong Phase 1 (`APP_DATA_MODE=demo`), `/admin/*` giữ trạng thái **khóa bảo vệ (401/403)**, tuyệt đối không tạo màn hình đăng nhập giả lập phía trình duyệt.

| Route (Dự kiến Phase 5–6) | Tên màn hình | Chức năng cốt lõi theo V3.0 | Giai đoạn triển khai |
| :--- | :--- | :--- | :--- |
| `/admin/login` | Đăng nhập nội bộ | Xác thực vai trò `admin` / `reviewer` / `moderator` phía máy chủ | Phase 5 |
| `/admin` | Tổng quan vận hành | Đếm hồ sơ theo trạng thái (`DRAFT`, `PENDING`, `PUBLISHED`, `PAUSED`), cảnh báo sắp hết hạn 7 ngày, số báo cáo chưa xử lý | Phase 5 |
| `/admin/vendors` | Quản lý hồ sơ người bán | Bảng dữ liệu `AdminTable` có lọc trạng thái, tìm kiếm, thao tác tạo mới/chỉnh sửa | Phase 5 |
| `/admin/vendors/[id]` | Chi tiết & Kiểm duyệt hồ sơ | Chỉnh sửa thông tin, thực đơn, điểm bán, lịch bán, tải chứng cứ đồng thuận (bucket riêng tư), kiểm tra đủ 6 cổng điều kiện trước khi Publish/Pause/Reinstate | Phase 5 |
| `/admin/reports` | Hàng đợi phản ánh & sự cố | Phân tách hàng đợi khẩn cấp (`suspected_illness` đã tạm ẩn phòng ngừa) và tiêu chuẩn; ghi nhận kết luận kiểm duyệt | Phase 5–6 |
| `/admin/analytics` | Thống kê Fair Discovery & Tác động | Lọc theo khoảng ngày và chế độ (`food` / `surprise`), theo dõi `N`, `Generated`, `I`, mở hồ sơ, nhấp chỉ đường, tự báo cáo mua hàng; xuất CSV đã ẩn danh (loại trừ demo và nhân sự nội bộ) | Phase 6 |
| `/admin/audit` | Nhật ký kiểm toán (Audit Log) | Lịch sử mọi thay đổi trạng thái công bố, rút đồng thuận, tạm ẩn/khôi phục | Phase 5 |

---

## 3. Hệ thống điều hướng V3.2 (Navigation Architecture — Proposed Gate 1)

### 3.1. Thanh thông báo môi trường (Top Demo Notice — không dính cuộn)
- Nền `#302C25` gọn mảnh đặt phía trên Header (không chiếm diện tích sticky khi cuộn).
- Nội dung bắt buộc: `Dữ liệu mô phỏng – không phải điểm bán thực tế.` kèm liên kết `Minh bạch` (`/trust`).

### 3.2. Header công khai (1 hàng gọn `73px`, nền phẳng `#F7EFDC`, lưới nội dung `1280px`)
- **Vùng trái (Thương hiệu):** `BrandWordmark` (`TMP-LOGO-02`) — chữ `Góc Ăn Ngon` + nét nón lá tối giản (`#093B2C`/`#D89C42`) dẫn về `/`.
- **Vùng giữa (Đúng 4 mục điều hướng — `Inter 500 16px`):**
  1. `Khám phá` (`/food-session`)
  2. `Bản đồ` (`/explore`)
  3. `Câu chuyện` (`/stories`)
  4. `Về dự án` (`/about`)
- **Vùng phải (1 hành động chính duy nhất):** Nút `#093B2C` chữ `#F7EFDC` (`rounded-[6px]`) `Tìm món hợp gu` (`/food-session`).
- **Trên di động (`< 768px`):** Thương hiệu bên trái + nút mở ngăn kéo điều hướng (`>= 44×44px`, hỗ trợ phím `Escape`) chứa đầy đủ các lối đi chính cùng `Surprise Me!`, `Minh bạch`, `Quyền riêng tư`.

### 3.3. Footer công khai (`#093B2C` Deep Forest — 3 cột gọn)
- **Cột 1:** Thương hiệu `Góc Ăn Ngon`, khẩu hiệu chính thức *Hỏi đâu cho xa, quán ngon sát "nhà"* và mô tả dự án phi lợi nhuận quanh FTU Cơ sở II.
- **Cột 2 (`Khám phá`):** `/food-session`, `/surprise`, `/explore`, `/stories`.
- **Cột 3 (`Minh bạch và Thiết kế`):** `/trust`, `/about`, `/privacy`, `/typography-specimen` (mẫu chữ và bảng màu V3.2), `/admin` (nhãn `Cổng quản trị nội bộ`).
- **Dòng đáy bắt buộc:** `Thông tin ghi nhận tại thời điểm khảo sát; không thay thế kiểm tra hoặc chứng nhận của cơ quan có thẩm quyền.`

---

## 4. Sơ đồ luồng người dùng (End-to-End User Flows)

```text
                        ┌──────────────────────┐
                        │   / (Trang chủ)      │
                        │ 3 lối vào nổi bật    │
                        └──┬────────┬────────┬─┘
                           │        │        │
        ┌──────────────────┘        │        └──────────────────┐
        ▼                           ▼                           ▼
┌───────────────────┐     ┌───────────────────┐       ┌───────────────────┐
│ /food-session     │     │ /surprise         │       │ /explore          │
│ 4 bước tiêu chí   │     │ Giới hạn nhanh    │       │ Bản đồ + Danh sách│
│ (Back giữ giá trị)│     │ (Lọc cứng chung)  │       │ (Fallback DS AC08)│
└─────────┬─────────┘     └─────────┬─────────┘       └─────────┬─────────┘
          │ Submit tường minh       │ Mở 1 quán / lượt          │ Chọn ghim/thẻ
          ▼                         │ (Tối đa 3 lượt,           │
┌───────────────────┐               │  không lặp quán)          │
│ /results          │               │                           │
│ 0–5 điểm bán      │               │                           │
│ Fair Discovery    │               │                           │
└──┬─────────────┬──┘               ▼                           │
   │ 0 kết quả   │ 1–5 quán   ┌───────────────┐                 │
   ▼             │            │ Hết 3 lượt?   │                 │
[Sửa tiêu chí]   │            │ -> Food/Explore│                │
(Không tự nới)   │            └───────┬───────┘                 │
                 └────────────────────┼─────────────────────────┘
                                      ▼
                        ┌───────────────────────────┐
                        │ /vendors/[slug]           │
                        │ (v09/v10/hết hạn -> 404)  │
                        └──┬──────────┬──────────┬──┘
                           │          │          │
                           ▼          ▼          ▼
                     [Chỉ đường] [Phản hồi] [Báo cáo vấn đề]
                     (Tắt ở demo) (Riêng tư) (115 nếu ngộ độc)
```

---

## 5. Ranh giới ngoài phạm vi (Out-of-Scope Guardrails)

Không bổ sung vào bất kỳ màn hình nào các chức năng sau:
- Đăng ký / đăng nhập tài khoản sinh viên hoặc tài khoản người bán công khai.
- Giỏ hàng, đặt món, thanh toán trực tuyến, giao đồ ăn.
- Chấm điểm sao công khai, bảng xếp hạng độ phổ biến, gói đẩy tin trả phí hoặc điểm chấm vệ sinh ATTP.
- Theo dõi vị trí GPS trực tiếp của xe hàng rong hoặc hiển thị trạng thái "Đang mở cửa trực tiếp" không có nguồn xác nhận.
- Hiển thị công khai nội dung báo cáo sự cố, số điện thoại cá nhân hoặc giấy tờ của người bán.
