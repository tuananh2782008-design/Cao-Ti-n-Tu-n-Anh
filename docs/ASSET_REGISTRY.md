# ASSET REGISTRY — GÓC ĂN NGON V3.2 (GATE 1 PREVIEW)

Danh mục quản trị toàn bộ tài sản hình ảnh, biểu trưng, ảnh chụp nghiên cứu trình duyệt và các tài sản còn thiếu bắt buộc con người cung cấp trước khi mở pilot thật. Tuyệt đối **không** trình bày ảnh xem trước AI như chứng cứ khảo sát thực địa, và **không** sao chép hay hotlink ảnh từ website tham chiếu.

---

## 1. Tài sản ảnh xem trước nội bộ tạm thời V3.2 (`src/lib/preview-media.ts`)

> **Phân loại bắt buộc (Master Prompt V3.2 Sec. 12 & Sec. 30):**
> Toàn bộ 10 ảnh dưới đây là **Tài sản xem trước nội bộ được phép (Permitted Private-Preview Asset — AI-generated temporary preview, phong cách phim 35mm Kodak Portra 400 ánh sáng tự nhiên, không chữ rác, không bóng 3D)**. Các ảnh này **KHÔNG phải chứng cứ khảo sát thực địa** và **KHÔNG mô tả người bán thật đang tham gia**. Bắt buộc thay thế 100% bằng ảnh chụp khảo sát thực địa có đồng thuận (`HUMAN-HERO-PHOTO-01`, `HUMAN-VENDOR-PHOTOS`, `HUMAN-STORY-PHOTOS`) trước khi xuất bản pilot công khai. Bộ `data/demo/*.json` và `public/images/demo/v01.svg`–`v10.svg` vẫn giữ nguyên vẹn.

| Asset ID | Filename (`src/assets/images/`) | Intended Use | Classification & Source | Approval Status | Aspect Ratio | Cropping Behavior | Alt Text (Vietnamese) | Replacement Requirement |
| :--- | :--- | :--- | :--- | :--- | :---: | :--- | :--- | :--- |
| **`PRV-HERO-01`** | `hero_saigon_clean_1795588660597.jpg` | Ảnh chính cột phải Hero (`EditorialHero.tsx`, tràn mép phải desktop / `4:3` trên cùng mobile) | Permitted private-preview asset — AI-generated temporary preview (**NOT fieldwork evidence**) | **Temporary Preview Only — Pending Gate 1** | `4:3` / full-height right | `object-cover`, 0 scrim | `Người bán chuẩn bị bánh mì bên xe đẩy vỉa hè Sài Gòn trong nắng chiều ấm áp (ảnh minh họa xem trước)` | Thay bằng **`HUMAN-HERO-PHOTO-01`** trước khi xuất bản |
| **`PRV-STORY-01`** | `story_saigon_vendor_1795588628691.jpg` | Ảnh chân dung mục *Chuyện góc phố / Mỗi góc ăn, một câu chuyện.* (`LandingPage.tsx`) | Permitted private-preview asset — AI-generated temporary preview (**NOT fieldwork evidence**) | **Temporary Preview Only — Pending Gate 1** | `4:3` | `object-cover`, `rounded-[6px]` | `Cô bán hàng múc nước lèo nóng bên quầy ăn vỉa hè Sài Gòn buổi chiều (ảnh minh họa xem trước)` | Thay bằng **`HUMAN-STORY-PHOTOS`** kèm `story_consent` |
| **`PRV-DISH-V01`** | `dish_xoi_man_1795588628631.jpg` | Thẻ món Xôi mặn (`v01`) trên Trang chủ | Permitted private-preview asset — AI-generated temporary preview (**NOT fieldwork evidence**) | **Temporary Preview Only — Pending Gate 1** | `4:3` | `object-cover` | `Ảnh minh họa xem trước món xôi mặn của Quán mẫu v01` | Thay bằng **`HUMAN-VENDOR-PHOTOS`** |
| **`PRV-DISH-V02`** | `dish_banh_mi_1795588630183.jpg` | Thẻ món Bánh mì (`v02`) trên Trang chủ | Permitted private-preview asset — AI-generated temporary preview (**NOT fieldwork evidence**) | **Temporary Preview Only — Pending Gate 1** | `4:3` | `object-cover` | `Ảnh minh họa xem trước món bánh mì của Quán mẫu v02` | Thay bằng **`HUMAN-VENDOR-PHOTOS`** |
| **`PRV-DISH-V03`** | `dish_com_phan_clean_1795588662257.jpg` | Thẻ món Cơm phần / Cơm tấm (`v03`) trên Trang chủ | Permitted private-preview asset — AI-generated temporary preview (**NOT fieldwork evidence**) | **Temporary Preview Only — Pending Gate 1** | `4:3` | `object-cover` | `Ảnh minh họa xem trước món cơm phần của Quán mẫu v03` | Thay bằng **`HUMAN-VENDOR-PHOTOS`** |
| **`PRV-DISH-V04`** | `dish_bun_rieu_1795588664053.jpg` | Thẻ món Bún riêu (`v04`) trên Trang chủ | Permitted private-preview asset — AI-generated temporary preview (**NOT fieldwork evidence**) | **Temporary Preview Only — Pending Gate 1** | `4:3` | `object-cover` | `Ảnh minh họa xem trước món bún riêu của Quán mẫu v04` | Thay bằng **`HUMAN-VENDOR-PHOTOS`** |
| **`PRV-DISH-V05`** | `dish_banh_cuon_1795588662910.jpg` | Thẻ món Bánh cuốn (`v05`) trên Trang chủ | Permitted private-preview asset — AI-generated temporary preview (**NOT fieldwork evidence**) | **Temporary Preview Only — Pending Gate 1** | `4:3` | `object-cover` | `Ảnh minh họa xem trước món bánh cuốn của Quán mẫu v05` | Thay bằng **`HUMAN-VENDOR-PHOTOS`** |
| **`PRV-DISH-V06`** | `dish_com_dau_phu_1795588664887.jpg` | Thẻ món Cơm đậu phụ chay (`v06`) trên Trang chủ | Permitted private-preview asset — AI-generated temporary preview (**NOT fieldwork evidence**) | **Temporary Preview Only — Pending Gate 1** | `4:3` | `object-cover` | `Ảnh minh họa xem trước món cơm đậu phụ của Quán mẫu v06` | Thay bằng **`HUMAN-VENDOR-PHOTOS`** |
| **`PRV-DISH-V07`** | `dish_che_1795588687301.jpg` | Thẻ món Chè (`v07`) trên Trang chủ | Permitted private-preview asset — AI-generated temporary preview (**NOT fieldwork evidence**) | **Temporary Preview Only — Pending Gate 1** | `4:3` | `object-cover` | `Ảnh minh họa xem trước món chè của Quán mẫu v07` | Thay bằng **`HUMAN-VENDOR-PHOTOS`** |
| **`PRV-DISH-V08`** | `dish_pho_1795588688276.jpg` | Thẻ món Phở (`v08`) trên Trang chủ | Permitted private-preview asset — AI-generated temporary preview (**NOT fieldwork evidence**) | **Temporary Preview Only — Pending Gate 1** | `4:3` | `object-cover` | `Ảnh minh họa xem trước món phở của Quán mẫu v08` | Thay bằng **`HUMAN-VENDOR-PHOTOS`** |

*(Ghi chú QA ảnh: 2 bản nháp đầu có chữ nền bị méo — `hero_saigon_cart` và `dish_com_phan` — đã bị loại bỏ và xóa sạch khỏi `src/assets/images/`, thay bằng bản sạch `hero_saigon_clean_1795588660597.jpg` và `dish_com_phan_clean_1795588662257.jpg`.)*

---

## 2. Biểu trưng, Tài sản Demo V3.0 & Bằng chứng nghiên cứu

| ID / Filename | Intended Use | Source | Ownership / Permission | Approval Status | Demo / Verified Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **`TMP-LOGO-02`** (`src/components/BrandWordmark.tsx`) | Logo tạm trên Header (`#F7EFDC`) và Footer (`#093B2C`) — wordmark `Góc Ăn Ngon` + nét nón lá tối giản | Thiết kế vector nội bộ bám `01-original-website.png` | Sở hữu dự án (tạm thời) | **Temporary — Chờ `HUMAN-LOGO-01`** | Temporary |
| `public/images/demo/v01.svg` – `v08.svg` | Dữ liệu ảnh fallback nguyên bản trong `data/demo/vendors.json` (giữ nguyên vẹn cho bộ kiểm thử & tuyến phụ) | Bộ Source Pack V3.0 | Sở hữu dự án (mô phỏng) | **Retained for Demo Fallback** | Demo (Synthetic) |
| `public/images/demo/v09.svg`, `v10.svg` | Dữ liệu kiểm thử hồ sơ tạm dừng (`v09`) & rút đồng thuận (`v10`) | Bộ Source Pack V3.0 | Sở hữu dự án (mô phỏng) | **Hidden from Public UI** | Demo (Excluded) |
| `references/design/benchmarks/{a-ban,trong-com,dishoom,noma,emp,saigoneer,eater}/*.png` | Bằng chứng nghiên cứu trực tiếp 7 website tham chiếu qua Playwright | Chụp trực tiếp trên Chromium | Tài liệu tham chiếu nội bộ — **không nhúng vào web** | **Research Reference Only** | Reference Only |
| `references/design/benchmarks/tasteatlas/observations.md` | Nhật ký truy cập TasteAtlas trả HTTP 403 Cloudflare | Kiểm tra trực tiếp Chromium | Tài liệu kiểm định nội bộ | **Blocked Log (Honest)** | Evidence |
| `references/design/benchmarks/starife/*.png` | Bằng chứng kiểm định Starife (`1001fonts-starife.png`, `starife-vietnamese-test.png`, `typography-specimen-v32.png`) | Chụp trực tiếp `1001fonts.com` & `/typography-specimen` | Tài liệu kiểm định nội bộ | **Validation Evidence (`D22`)** | Evidence |
| `public/assets/aistudio/01-original-website_21b3051c.png` | Tài liệu tham chiếu bản sắc gốc GÓC ĂN NGON | Chủ dự án cung cấp | Sở hữu dự án — **không dùng làm nền nguyên tấm** | **Reference Only** | Reference Only |
| *(Deleted)* `TMP-HERO-ATMOS-01` (`SaigonEditorialBackdrop.tsx`) | Nền kiến trúc vector hoàng hôn của bản `D20` | Bản cũ `D20` | Đã xóa theo Visual Subtraction | **Deleted** | Deleted |

---

## 3. Tài sản còn thiếu & Blocker bắt buộc con người cung cấp trước Pilot / Xuất bản

| Asset ID | Mô tả & Yêu cầu kỹ thuật | Trạng thái hiện tại | Ghi chú bản quyền & đạo đức |
| :--- | :--- | :--- | :--- |
| **`V31/V32-REFERENCE-PACK`** | Các ảnh tham chiếu nhắc trong V3.1/V3.2 (*Phố Xa, MỨC, Sài Gòn collage, Sài Gòn Xưa menu, Old Hanoi, Bánh bèo artwork, Starife specimen, Sans-serif specimen, Latest GÓC ĂN NGON homepage illustration*) | **Chưa được đính kèm trong hội thoại / không tồn tại trong repo** | Vui lòng đính kèm ở phản hồi Gate 1 nếu cần đối chiếu trực tiếp |
| **`HUMAN-LOGO-01`** | Logo vector chính thức của GÓC ĂN NGON (bản màu `#093B2C` trên nền kem & bản sáng `#F7EFDC` trên nền `#093B2C`) | Chưa cung cấp (đang dùng `TMP-LOGO-02`) | Sản phẩm chính thức của nhóm dự án |
| **`HUMAN-HERO-PHOTO-01`** | 01 ảnh chụp thực địa chân thực xe đẩy/gánh hàng đường phố Sài Gòn ánh sáng tự nhiên (`≥ 1600×1200`, `4:3`, WebP/JPEG) | Chưa cung cấp (đang dùng `PRV-HERO-01` xem trước tạm) | Bắt buộc có biên bản đồng thuận nếu nhận diện được người bán |
| **`HUMAN-VENDOR-PHOTOS`** | Bộ ảnh chụp khảo sát thực địa ánh sáng tự nhiên cho ~10 điểm bán pilot (`≥ 1200×900`, `4:3`) | Chưa cung cấp (đang dùng `PRV-DISH-V01`–`V08` xem trước tạm) | Gắn biên bản đồng thuận theo `VENDOR_ONBOARDING.md` |
| **`HUMAN-STORY-PHOTOS`** | 3–5 ảnh chân dung lao động / nấu nướng tôn trọng cho mục *Chuyện góc phố* (`≥ 1200×900`, `4:3`) | Chưa cung cấp (đang dùng `PRV-STORY-01` xem trước tạm) | Bắt buộc có `story_consent` riêng |
| **`HUMAN-DISPLAY-FONT`** | Phông chữ tiêu đề tiếng Việt chính thức (do `Starife Demo` bị chặn ở `D22`) | Chờ quyết định ở Gate 1 (đang chạy tạm `Fraunces` SIL OFL) | Phải có giấy phép webfont hợp lệ & đủ dấu tiếng Việt |
