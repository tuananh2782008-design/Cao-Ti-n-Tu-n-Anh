# SCREEN SPECIFICATIONS — GÓC ĂN NGON V3.2 (GATE 1 HOMEPAGE & SPECIMEN)

Tài liệu đặc tả chi tiết hai màn hình thuộc phạm vi **Gate 1 Approval** (`/` và `/typography-specimen`), đồng thời giữ nguyên ranh giới dừng trước khi nhân rộng V3.2 sang các màn hình thứ cấp (Gate 2).

---

## 1. Màn hình Trang chủ — `/` (`src/pages/LandingPage.tsx`) — Đã thiết kế lại V3.2 (`D23`)

1. **Top Demo Notice (`#302C25`, không dính cuộn):** Hiển thị `Dữ liệu mô phỏng – không phải điểm bán thực tế.` + liên kết `/trust`.
2. **Header (`#F7EFDC`, `73px`, viền đáy `1px #E2D7C0`, lưới nội dung `1280px`):** `BrandWordmark` (`TMP-LOGO-02`) | đúng 4 liên kết (`Khám phá`, `Bản đồ`, `Câu chuyện`, `Về dự án` — `Inter 500 16px`) | 1 nút chính (`Tìm món hợp gu` — `#093B2C`, `rounded-[6px]`).
3. **Hero bất đối xứng kiến trúc (`#093B2C` Deep Forest — `EditorialHero.tsx`):**
   - **Desktop (`1280px–1440px`, cao `620px`):** Cột trái `46%` căn thẳng lưới `1280px` gồm `<h1>` chính xác 2 vế cân đối **`Hỏi đâu cho xa,`** / **`quán ngon sát "nhà"`** (`54px` tại `1280/1440px`, `44px` tại `1024px`, `48px` tại `768px`, phông tiêu đề tạm `Fraunces 600`), phụ đề ngắn, 2 CTA rõ phân cấp (`Tìm món hợp gu` `#D89C42` + `Surprise Me!` viền sáng `#F7EFDC/40`), chú thích *Quanh FTU cơ sở II.*; Cột phải `54%` hiển thị ảnh xe đẩy bánh mì Sài Gòn tràn sát mép phải (`PRV-HERO-01` — ảnh xem trước tạm, 0 khung kỹ thuật, 0 scrim tối).
   - **Mobile (`360px` & `390px`):** Bố cục đảo ưu tiên hình ảnh lên đầu (`4:3` ảnh xe đẩy đường phố) → mảng `#093B2C` bên dưới chứa đúng 2 dòng `<h1>` (`36px` ở `360px`, `40px` ở `390px`) và 2 CTA vùng chạm `>= 44px`.
4. **Dải khám phá đường kẻ mảnh 3 cột (`#F7EFDC`):**
   - `01 Food Session` (tối đa 5 điểm bán phù hợp tiêu chí) → `/food-session`.
   - `02 Surprise Me` (mở từng quán công bằng, tối đa 3 lượt) → `/surprise`.
   - `03 Khám phá bản đồ` (xem vị trí & khung giờ dự kiến) → `/explore`.
5. **Bộ sưu tập `Gợi ý hôm nay` (`#F7EFDC`):**
   - Bộ lọc nhanh gọn theo nhóm món (`Tất cả`, `Cơm / xôi`, `Món nước`, `Bánh mì`, `Ăn vặt`, `Đồ uống`) + nút `Đặt lại bộ lọc`.
   - Lưới 3 cột desktop (`gap-6` = `24px`) gồm 8 thẻ `VendorPreviewCard` (`#FFFAF0`, `rounded-[6px]`, viền `1px #E2D7C0`, loại trừ tuyệt đối `v09` & `v10`): mỗi thẻ hiển thị 1 ảnh món riêng biệt (`PRV-DISH-V01`–`V08`), tên quán `Inter 600 20px`, món khớp, giá `#934B2B` `Inter 600 18px`, siêu dữ liệu `15px`, lịch dự kiến 1 dòng sạch (`justify-between`, không dấu `·` lơ lửng) và duy nhất 1 hành động `Xem hồ sơ →`.
   - Trên Desktop (`lg:`) khi hiển thị đủ 8 thẻ chưa lọc, ô thứ 9 là thẻ biên tập nền sáng `#FFFAF0` (`border-t-2 border-t-[#093B2C]`) mời mở `/food-session`, cân đối gọn lưới 3×3.
6. **Dải `Chuyện góc phố` — `Mỗi góc ăn, một câu chuyện.` (`#F7EFDC`):**
   - Bố cục tạp chí bất đối xứng với ảnh chân dung lao động nắng chiều (`PRV-STORY-01` — ảnh xem trước tạm), lời kể ngắn tự nhiên, 0 mã kỹ thuật (`HUMAN-*`), chú thích dữ liệu xem trước trung thực cùng liên kết `/vendors/:slug` và `/stories`.
7. **Dải `Vị trí dự kiến và lịch bán rõ ràng` (`#EFE6D1`):**
   - Tích hợp `SchematicDemoMap` (`rounded-[6px]`) đồng bộ với thẻ xem nhanh và liên kết sang `/explore`, công khai chế độ sơ đồ mô phỏng (tắt chỉ đường Google Maps thật theo `D14`).
8. **Dải Sứ mệnh phi lợi nhuận + `PrototypeNoticeBanner`:**
   - Bố cục biên tập bất đối xứng với danh sách tuyên ngôn 3 hàng đường kẻ mảnh (thay thế hoàn toàn khối 3 cột SaaS) + `PrototypeNoticeBanner` đồng bộ màu `#F7EFDC`/`#E2D7C0`/`#093B2C`/`#934B2B`, cỡ chữ `15px`/`14px`, xếp chi tiết biến môi trường vào mục mở rộng.
9. **Footer (`#093B2C`):** 3 cột gọn mang khẩu hiệu `Hỏi đâu cho xa, quán ngon sát "nhà"`, dòng tuyên bố pháp lý không thay thế chứng nhận ATTP, dùng chữ `và` thuần Việt và liên kết tới `/typography-specimen`.

---

## 2. Màn hình Mẫu chữ & Bảng màu — `/typography-specimen` (`src/pages/TypographySpecimenPage.tsx`) — Đã cập nhật V3.2

- Công bố minh bạch **Cổng kiểm định Starife (`FAILED` — `D22`)**: lý do giấy phép (`Personal Use Only`) và thiếu tiếng Việt (`198 ký tự`).
- Trình diễn trực tiếp trên trình duyệt toàn bộ **6 câu mẫu tiếng Việt bắt buộc** (đã cập nhật khẩu hiệu chính thức V3.2):
  1. *Góc Ăn Ngon*
  2. *Hỏi đâu cho xa, quán ngon sát "nhà"*
  3. *Gợi ý hôm nay*
  4. *Mỗi góc ăn, một câu chuyện.*
  5. *Những người giữ hương vị Sài Gòn.*
  6. *Bánh mì, bột chiên, hủ tiếu, xôi mặn.*
- Hiển thị thang cỡ chữ V3.2 Section 10 (`Fraunces` tạm thời + `Inter` chính thức) và toàn bộ **8 ô màu đề xuất** kèm mã HEX, vai trò và thông báo *Chưa khóa — Chờ duyệt Gate 1*.

---

## 3. Các màn hình thứ cấp (Tạm dừng ở Gate 1 — Chờ duyệt để triển khai Gate 2)

Các tuyến `/food-session`, `/results`, `/surprise`, `/explore`, `/vendors/:slug`, `/stories`, `/trust`, `/about` *(đã đồng bộ khẩu hiệu V3.2)*, `/privacy`, `/admin` **giữ nguyên toàn bộ tính năng và quy tắc nghiệp vụ V3.0** đang hoạt động ổn định trong `APP_DATA_MODE=demo`, và chỉ đồng bộ ngôn ngữ thị giác V3.2 sau khi Trang chủ được phê duyệt chính thức.
