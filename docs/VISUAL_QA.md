# VISUAL QA REPORT — GÓC ĂN NGON V3.2 (PHASE 1 — GATE 1: HOMEPAGE VISUAL APPROVAL)

Báo cáo kiểm định kỹ thuật và thị giác thực tế trên trình duyệt Chromium (`playwright-cli`) cho bản thiết kế lại **Master Prompt V3.2 (Gate 1 — Homepage Preview & Typography Specimen)**, hoàn tất đủ **2 vòng kiểm tra trình duyệt thực tế (`Pass 1` → `Stage F Fixes` → `Pass 2 Final Verification`) trên đủ 6 mốc màn hình (`360px`, `390px`, `768px`, `1024px`, `1280px`, `1440px`)** trước khi dừng lại xin phê duyệt từ Chủ dự án.

---

## 1. Phạm vi thay đổi ở V3.2 Gate 1 & Bảo lưu ranh giới

- **Tệp mã nguồn đã cập nhật (9 tệp):**
  1. `src/lib/preview-media.ts` *(MỚI)*: Ánh xạ tập trung 10 ảnh xem trước tạm thời phong cách phim 35mm trong `src/assets/images/` (Hero, Story, `v01`–`v08`), tách biệt khỏi `data/demo/*.json`.
  2. `index.html`: Cập nhật `<title>`, `description`, `og:title`, `og:description` theo khẩu hiệu chính thức `Hỏi đâu cho xa, quán ngon sát "nhà"`. *(Lưu ý nền tảng: `metadata.json` giữ nguyên tên turn đầu theo quy định môi trường AI Studio.)*
  3. `src/components/EditorialHero.tsx`: Hero bất đối xứng `46fr/54fr` (`620px` desktop), ảnh tràn sát mép phải không viền/không scrim, di động đảo ảnh `4:3` lên đầu; `<h1>` ngắt chính xác 2 vế cân đối (`Hỏi đâu cho xa,` / `quán ngon sát "nhà"`) trên cả 6 mốc màn hình.
  4. `src/components/VendorPreviewCard.tsx`: Thẻ `#FFFAF0` (`rounded-[6px]`), `Inter 600 20px` tên quán, `18px` giá, `15px` siêu dữ liệu, lịch dự kiến 1 dòng sạch (`justify-between`), 1 hành động `Xem hồ sơ →` trên Trang chủ (giữ prop tùy chọn `onFocusMapMarker` cho `/explore`).
  5. `src/components/PrototypeNoticeBanner.tsx`: Đồng bộ bảng màu V3.1/V3.2 (`#F7EFDC`, `#E2D7C0`, `#093B2C`, `#934B2B`), cỡ chữ đọc rõ `15px`/`14px`, gập chi tiết biến môi trường vào mục mở rộng.
  6. `src/components/Layout.tsx`: Chuẩn hóa container về lưới nội dung thật `1280px` (`max-w-[1344px] px-5 sm:px-6 lg:px-8` = đúng lề `80px` ở `1440px`), cập nhật Footer theo khẩu hiệu chính thức và thay `&` thành `và`.
  7. `src/pages/LandingPage.tsx`: Chuẩn hóa đầy đủ hành trình V3.2 Section 15 (Hero → 3 lối khám phá đường kẻ mảnh → `Gợi ý hôm nay` lưới 3 cột `gap-6`/`24px` + ô 9 nền sáng `#FFFAF0` → `Chuyện góc phố` với ảnh tư liệu tôn trọng & 0 mã kỹ thuật → `Vị trí dự kiến và lịch bán rõ ràng` → `Sứ mệnh` biên tập bất đối xứng 3 hàng đường kẻ mảnh + `PrototypeNoticeBanner`).
  8. `src/pages/TypographySpecimenPage.tsx`: Cập nhật 6 cụm tiếng Việt có `Hỏi đâu cho xa, quán ngon sát "nhà"`, thang cỡ chữ V3.2 Sec. 10, công bố chặn Starife `D22` và 8 ô màu đề xuất.
  9. `src/pages/PublicRouteSkeletons.tsx`: Cập nhật phụ đề `AboutPage` sang khẩu hiệu chính thức `Hỏi đâu cho xa, quán ngon sát "nhà"`.
- **Phạm vi giữ nguyên (chưa nhân rộng V3.2 trước khi qua Gate 1):**
  - Toàn bộ quy tắc nghiệp vụ V3.0 (`src/lib/eligibility.ts`, `src/lib/fair-discovery.ts`, `src/lib/env-config.ts`, `data/demo/*`, `tests/*`) và giao diện chi tiết các tuyến thứ cấp (`/food-session`, `/results`, `/surprise`, `/explore`, `/vendors/:slug`, `/stories`, `/trust`, `/about`, `/privacy`, `/admin`).
- **Môi trường kiểm thử:** `APP_DATA_MODE=demo`, `ENABLE_REAL_PILOT=false`, không cấu hình Supabase, `http://localhost:3000`.
- **Lưu ý hạ tầng:** Kho làm việc `/app/applet` chưa khởi tạo `.git` nên không có mã Git commit hash.

---

## 2. Kết quả kiểm thử kỹ thuật (Chạy lại SAU chỉnh sửa mã nguồn cuối cùng)

| Hạng mục kiểm thử | Lệnh / Công cụ thực thi | Trạng thái | Ghi chú thực tế |
| :--- | :--- | :---: | :--- |
| Production Build | `compile_applet` (`vite build`) | **PASS** | Đóng gói production thành công |
| TypeScript Lint / Typecheck | `lint_applet` (`tsc --noEmit`) | **PASS** | 0 lỗi cú pháp, 0 lỗi kiểu dữ liệu (đã xác nhận tương thích `ExplorePage.tsx`) |
| TypeScript Unit Tests | `npx --yes tsx --test src/lib/eligibility.test.ts src/lib/fair-discovery.test.ts` | **PASS (12/12)** | Đạt đủ TC01–TC12, BR04/BR10/BR13/BR15/BR18, `env-config` fail-closed |
| Python Reference Oracle Tests | `python3 -m unittest discover -s tests -p 'test_*.py' -v` | **PASS (20/20)** | Khớp 100% chuẩn Fair Discovery & Surprise Me |
| Source Pack Validator (`validate_pack.py`) | Không chạy trong vòng Gate 1 UI | **NOT RUN** | Tập lệnh tĩnh kiểm tra cây thư mục Source Pack, không kiểm tra ứng dụng React |

---

## 3. So sánh 2 vòng kiểm tra thị giác trên trình duyệt (`Pass 1` → `Stage F` → `Pass 2`)

### 3.1. Các lỗi phát hiện ở Pass 1 & Khắc phục ở Stage F

| # | Lỗi phát hiện thực tế trên ảnh Pass 1 (`.playwright-cli/v32-pass1-*.png`) | Khắc phục đã triển khai ở Stage F | Xác minh lại trên ảnh Pass 2 (`.playwright-cli/v32-pass2-*.png`) |
| :---: | :--- | :--- | :--- |
| 1 | Tiêu đề `<h1>` trên Desktop bị ngắt thành **4 dòng** (`h1Height: 279px`) do `px-16` bên trong `max-w-[1280px]` ép hẹp bề rộng thực còn `1152px` | Chuẩn hóa container về lưới nội dung thật `1280px` (`max-w-[1344px] px-8`), tỷ lệ cột `46fr/54fr` và cỡ chữ `54px` (`1280/1440px`), `44px` (`1024px`), `48px` (`768px`) | **PASS** — `h1Lines: 2` cân đúng 2 vế `Hỏi đâu cho xa,` / `quán ngon sát "nhà"` trên mọi mốc desktop & tablet (`v32-pass2-desktop-1440.png`, `v32-pass2-desktop-1280.png`) |
| 2 | Dòng lịch dự kiến trên `VendorPreviewCard` xuất hiện dấu chấm giữa `·` lơ lửng ở cuối dòng 1 | Đổi sang hàng flex `justify-between` tách gọn `Dự kiến đang bán` (trái) và `07:00–21:00 (Thứ 2–CN)` (phải) trên 1 dòng sạch | **PASS** — Không còn dấu `·` thừa hay gãy dòng lỡ cỡ (`v32-pass2-desktop-full.png`) |
| 3 | Ô thứ 9 cân lưới desktop dùng nền `#093B2C` đậm làm nặng khối ở giữa lưới kem sáng | Chuyển sang nền sáng `#FFFAF0` kèm nhấn viền trên `border-t-2 border-t-[#093B2C]` | **PASS** — Lưới 3×3 sáng, nhẹ nhàng và cân đối (`v32-pass2-desktop-full.png`) |
| 4 | Mobile `360px` ngắt từ `"nhà"` xuống dòng thứ 3 (`h1Height: 131px`) | Điều chỉnh cỡ `<h1>` mobile thành `text-[36px] min-[390px]:text-[40px]` | **PASS** — Đúng **2 dòng** tại `360px` (`h1Height: 79px`) và `390px` (`h1Height: 88px`, `v32-pass2-mobile-390.png`) |
| 5 | *(QA ảnh trong Stage C)* 2 bản ảnh nháp đầu (`hero_saigon_cart`, `dish_com_phan`) có chữ nền biển hiệu bị méo | Tạo lại 2 ảnh không chữ sạch (`hero_saigon_clean_1795588660597.jpg`, `dish_com_phan_clean_1795588662257.jpg`) và xóa bỏ 2 bản nháp | **PASS** — Toàn bộ 10 ảnh đều sắc nét, không chữ rác, `brokenImgs: []` |

---

## 4. Ma trận xác minh Pass 2 trên đủ 6 mốc màn hình & Tương tác thực tế

Thực thi trên `http://localhost:3000` **sau** `compile_applet`, `lint_applet` và `restart_dev_server`:

| Mốc màn hình | `innerWidth` | `scrollWidth` | Tràn ngang (`overflow`) | Cỡ `<h1>` & Số dòng | Kết quả | Tệp ảnh bằng chứng Pass 2 |
| :--- | :---: | :---: | :---: | :---: | :---: | :--- |
| **Mobile nhỏ** | `360px` | `360px` | `false` (`0px`) | `36px` · **2 dòng** | **PASS** | Đã xác minh trực tiếp DOM & layout |
| **Mobile chuẩn** | `390px` | `390px` | `false` (`0px`) | `40px` · **2 dòng** | **PASS** | `.playwright-cli/v32-pass2-mobile-390.png`, `.playwright-cli/v32-pass2-mobile-full.png` |
| **Tablet** | `768px` | `768px` | `false` (`0px`) | `48px` · **2 dòng** | **PASS** | Đã xác minh trực tiếp DOM & layout |
| **Desktop nhỏ** | `1024px` | `1024px` | `false` (`0px`) | `44px` · **2 dòng** | **PASS** | Đã xác minh trực tiếp DOM & layout |
| **Desktop tiêu chuẩn** | `1280px` | `1280px` | `false` (`0px`) | `54px` · **2 dòng** | **PASS** | `.playwright-cli/v32-pass2-desktop-1280.png` |
| **Desktop rộng** | `1440px` | `1440px` | `false` (`0px`) | `54px` · **2 dòng** | **PASS** | `.playwright-cli/v32-pass2-desktop-1440.png`, `.playwright-cli/v32-pass2-desktop-full.png` |

*(Ghi chú kỹ thuật Chromium: Trong ảnh chụp ghép toàn trang di động rất dài `v32-pass2-mobile-full.png`, bộ ghép `fullPage: true` của Chromium lặp phần tử sticky header/hero ở mép cuối ảnh PNG; kiểm tra cây DOM thật xác nhận chỉ tồn tại đúng 1 `<header>`, 1 Hero và 1 `<footer>` — không có lỗi lặp DOM thực tế.)*

**Kiểm tra Runtime, Phông chữ, Nội dung & Tương tác (Pass 2 tại `1440px`):**
- **Kích thước thực đo:** `headerHeight: 73px`, `heroHeight: 620px`, `articles: 8`, `imgCount: 10`, `brokenImgs: []`.
- **Kiểm tra nội dung & an toàn V3.0:** `hasOldTagline: false`, `hasDevCode: false`, `hasV09: false`, `hasV10: false`.
- **Phông chữ nạp thực tế (`document.fonts`):** `Fraunces` (`500`, `700` — tạm thời) + `Inter` (`400`, `500`, `600`, `700`).
- **Console trình duyệt:** `errors: []`, `warnings: []`.
- **Tương tác bộ lọc:** Nhấn `Ăn vặt` → lọc còn `1` quán → nhấn `Đặt lại bộ lọc` → khôi phục đủ `8` quán (**PASS**).
- **Điều hướng bàn phím (`Tab`):** Tiêu điểm rơi đúng liên kết (`focusedTag: "A"`) với viền tiêu điểm rõ ràng (**PASS**).
- **Smoke test các tuyến phụ:** `/food-session`, `/surprise`, `/explore`, `/vendors/demo-v01`, `/about`, `/typography-specimen` đều `overflow: false` và `hasOldTagline: false` (**PASS**).
- **Ảnh bằng chứng mẫu chữ V3.2:** `references/design/benchmarks/starife/typography-specimen-v32.png`.

---

## 5. Đối chiếu bằng chứng theo Tiêu chí chất lượng V3.2 (Section 26 — Không tự chấm điểm)

*(Trình bày bằng chứng quan sát thực tế để Chủ dự án đánh giá độc lập — tuyệt đối không tự chấm điểm số như "92/100" hay tự gán tỷ lệ giống mockup.)*

| Nhóm tiêu chí | Bằng chứng thực tế trên bản dựng Pass 2 | Điểm nghẽn / Giới hạn trung thực |
| :--- | :--- | :--- |
| **Bản sắc & Khẩu hiệu V3.2** | `Hỏi đâu cho xa, quán ngon sát "nhà"` hiển thị đúng nguyên văn 2 vế cân đối trên cả 6 mốc màn hình; `hasOldTagline: false`; giữ vững tinh thần *Contemporary Saigon Editorial* | `metadata.json` giữ nguyên tên turn đầu theo ràng buộc kỹ thuật nền tảng |
| **Loại bỏ chi tiết thừa & Lỗi V3.1** | Xóa sạch khung `HUMAN-HERO-PHOTO-01`, mã `HUMAN-STORY-PHOTOS`, chuỗi SVG vòng tròn xanh lặp trên Trang chủ, nền vector giả, texture hạt giấy, ký tự `&` và khối Sứ mệnh 3 cột SaaS | 10 ảnh xem trước hiện hành là ảnh tạm AI phong cách 35mm (không phải chứng cứ thực địa thật) — bắt buộc thay bằng ảnh khảo sát có đồng thuận trước khi mở pilot |
| **Hệ chữ & Độ chuẩn tiếng Việt** | `Inter` áp dụng đúng thang V3.2 Sec. 10 (`18/17px` body, `20px` tên quán, `15px` metadata); `Fraunces` tạm thời tròn dấu 100% tiếng Việt tại `/typography-specimen` | `Starife Demo` **không đạt cổng kiểm định (`D22`)** — cần Chủ dự án chốt phông tiêu đề chính thức ở Gate 1 |
| **Tài liệu & Tham chiếu** | Đủ ma trận truy xuất `DESIGN_REQUIREMENT_TRACEABILITY.md`, 7 website chụp trực tiếp + kiểm định Starife | `tasteatlas.com` trả HTTP 403 Cloudflare (ghi nhận trung thực); bộ ảnh tham chiếu V3.1/V3.2 chưa được đính kèm trong hội thoại |
| **Bảo toàn nghiệp vụ V3.0** | `vite build`, `tsc --noEmit`, `12/12` TS tests, `20/20` Python oracle tests PASS; `v09`/`v10` ẩn hoàn toàn; không yêu cầu Supabase | Các màn hình thứ cấp cố ý chưa đồng bộ thị giác V3.2 do dừng đúng ranh giới Gate 1 |

---

## 6. Điểm dừng Gate 1 (Human Visual Approval Gate)

- **Dừng tại đây** chờ phê duyệt tường minh của Chủ dự án đối với Trang chủ (`/`) và Mẫu chữ – Bảng màu (`/typography-specimen`).
- Chưa đồng bộ thị giác sang các màn hình thứ cấp (Gate 2), **chưa tạo** `docs/DESIGN_APPROVAL.md` hay `references/design/approved/`, và **chưa chuyển** sang Phase 2.
