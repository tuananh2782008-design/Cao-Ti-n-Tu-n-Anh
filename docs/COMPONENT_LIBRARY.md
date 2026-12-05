# COMPONENT LIBRARY — GÓC ĂN NGON V3.2 (PROPOSED FOR GATE 1 APPROVAL)

Tài liệu chuẩn hóa hệ thống Design Tokens đề xuất V3.1/V3.2 và danh mục Component đang dùng trên Trang chủ (`/`) và Trang mẫu chữ (`/typography-specimen`), đồng thời phân rõ các component màn hình thứ cấp chờ Gate 2.

---

## 1. Proposed Design Tokens (`src/index.css` — Chưa khóa, chờ Gate 1)

| Token | Proposed HEX | Vai trò sử dụng | Tương phản & Ràng buộc |
| :--- | :--- | :--- | :--- |
| `--color-primary` | `#093B2C` | Hero, Footer, tiêu đề lớn, nút CTA chính trên nền kem | Đạt AAA trên `#F7EFDC` / `#FFFAF0`; chữ sáng `#F7EFDC` khi làm nền |
| `--color-background` | `#F7EFDC` | Nền trang chính & Header (`73px`) — phẳng sạch, không texture hạt giả | ≥ 60% diện tích thị giác |
| `--color-highlight` | `#D89C42` | CTA chính `Tìm món hợp gu` trên Hero `#093B2C`, điểm nhấn nón lá | Luôn đi kèm chữ đậm `#093B2C` (không chữ trắng nhỏ) |
| `--color-secondary` | `#286044` | Nhấn phụ xanh phố, trạng thái bản đồ, điểm nhấn cấu trúc | Dùng tiết chế |
| `--color-action-accent` | `#934B2B` | Giá món ăn (`tabular-nums`), nhãn phụ nhấn, viền `:focus-visible` | Đạt AA trên `#F7EFDC` và `#FFFAF0` |
| `--color-ink` | `#302C25` | Chữ thân bài chính & thanh `Dữ liệu mô phỏng` trên cùng | ≥ 12:1 trên `#F7EFDC` |
| `--color-surface` | `#FFFAF0` | Nền thẻ `VendorPreviewCard` và ô thứ 9 cân lưới desktop | Viền mảnh `1px solid #E2D7C0`, `rounded-[6px]` |
| `--color-danger` | `#9B2929` | Cảnh báo lỗi, dị ứng fail-closed, hướng dẫn y tế 115 | Tuyệt đối không dùng làm điểm vệ sinh |
| `--color-ink-muted` | `#575045` | Siêu dữ liệu phụ (`15px` khoảng cách, lịch dự kiến) | Đạt ≥ 6.5:1 trên `#FFFAF0` |
| `--color-surface-muted` | `#EFE6D1` | Dải nền bản đồ & panel phụ | Phân tách nhẹ không cần đổ bóng nặng |

- **Typography:** `Inter` (`400–700` — SIL OFL, chính thức V3.2: `Body 18px/17px`, `Vendor Name 20px`, `Metadata 15px`) + `.font-display-preview` (`Fraunces`, `SOFT 80`, `opsz 72`, `500–700` — SIL OFL, **tạm thời do Starife bị chặn `D22`**).
- **Grid & Radius:** Lưới nội dung thật `1280px` (`max-w-[1344px] mx-auto px-5 sm:px-6 lg:px-8`), `gap-6` (`24px`), bo góc `4px–8px` (`rounded-[6px]`), `>= 44px` vùng chạm di động.

---

## 2. Danh mục Component & Media Layer hiện hành (Gate 1 vs. Chờ Gate 2)

| Component / Module | File | Vai trò & Đặc điểm V3.2 | Trạng thái |
| :--- | :--- | :--- | :--- |
| **`preview-media`** | `src/lib/preview-media.ts` | Lớp ánh xạ tập trung 10 ảnh xem trước tạm phong cách phim 35mm (`src/assets/images/*.jpg`) cho Hero, Story và `v01`–`v08` mà không đụng `data/demo/*.json` | **Mới bổ sung cho V3.2 Gate 1** |
| **`BrandWordmark` (`TMP-LOGO-02`)** | `src/components/BrandWordmark.tsx` | Wordmark `Góc Ăn Ngon` chữ thường hoa + nét nón lá tối giản (`#093B2C`/`#D89C42`), biến thể `dark`/`light` | **Đang dùng tạm** (chờ `HUMAN-LOGO-01`) |
| **`Layout`** | `src/components/Layout.tsx` | Thanh Demo Notice `#302C25` không dính cuộn + Header phẳng `#F7EFDC` (`73px`, 4 mục + 1 CTA) căn lưới thật `1280px` + Mobile Drawer (`Escape`) + Footer `#093B2C` mang khẩu hiệu `Hỏi đâu cho xa, quán ngon sát "nhà"` | **Đã cập nhật V3.2** |
| **`EditorialHero`** | `src/components/EditorialHero.tsx` | Hero bất đối xứng `46%/54%` (`620px` desktop) tràn ảnh sát mép phải 0 scrim; mobile đảo ảnh `4:3` lên đầu; `<h1>` đúng 2 vế cân `Hỏi đâu cho xa,` / `quán ngon sát "nhà"` trên đủ 6 mốc màn hình | **Đã cập nhật V3.2** |
| **`VendorPreviewCard`** | `src/components/VendorPreviewCard.tsx` | Thẻ ảnh dẫn dắt `#FFFAF0` `rounded-[6px]`, tên `Inter 600 20px`, giá `#934B2B` `18px`, siêu dữ liệu `15px`, lịch dự kiến 1 dòng `justify-between`, 1 hành động `Xem hồ sơ →` trên Trang chủ (giữ prop tùy chọn `onFocusMapMarker` cho `/explore`) | **Đã cập nhật V3.2** |
| **`PrototypeNoticeBanner`** | `src/components/PrototypeNoticeBanner.tsx` | Đồng bộ bảng màu `#F7EFDC`/`#E2D7C0`/`#093B2C`/`#934B2B`, cỡ chữ `15px`/`14px`, gập chi tiết biến môi trường vào mục mở rộng | **Đã cập nhật V3.2** |
| **`SchematicDemoMap`** | `src/components/SchematicDemoMap.tsx` | Sơ đồ khoảng cách quanh mốc trường mô phỏng, đồng bộ `rounded-[6px]` và bảng màu V3.1/V3.2, tắt Google Maps thật theo `D14` | **Đã đồng bộ token** |
| **`TypographySpecimenPage`** | `src/pages/TypographySpecimenPage.tsx` | Trang `/typography-specimen` trình diễn 6 câu tiếng Việt (có `Hỏi đâu cho xa, quán ngon sát "nhà"`), thang cỡ chữ V3.2 Sec. 10, 8 màu đề xuất và công bố chặn Starife `D22` | **Đã cập nhật V3.2** |
| **`FeedbackDialog` & `ReportDialog`** | `src/components/VendorDialogs.tsx` | Hộp thoại ARIA phản hồi riêng tư & báo cáo sự cố kèm hướng dẫn 115 | Chờ đồng bộ thị giác ở Gate 2 |
| *(Đã xóa)* `SaigonEditorialBackdrop` | *Đã xóa `src/components/SaigonEditorialBackdrop.tsx`* | Nền kiến trúc vector & đèn treo giả của bản `D20` | **Đã xóa theo Visual Subtraction** |
| *(Chờ Gate 2)* `ResultCard`, `ProvenancePanel`, `PreferenceStep`, `StateFeedback` | Nằm trong các tuyến thứ cấp | Chỉ đồng bộ ngôn ngữ V3.2 sau khi Trang chủ được duyệt ở Gate 1 | Tạm dừng tại Gate 1 |
