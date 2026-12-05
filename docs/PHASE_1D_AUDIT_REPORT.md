# GÓC ĂN NGON — BÁO CÁO KIỂM ĐỊNH PHASE 1D (V3.4)

**Trạng thái đề xuất cổng G2 (Final Design Lock Candidate):** `READY FOR PRODUCT OWNER REVIEW`  
*(Lưu ý bắt buộc: Coding agent không tự phê duyệt Gate 2; không sử dụng trạng thái `APPROVED` khi chưa có xác nhận trực tiếp từ Product Owner.)*

- **Ngày kiểm định:** 2026-11-27
- **Phiên bản mã nguồn:** V3.2 (Rev 6 — Phase 1D QA & Remediation)
- **Chế độ dữ liệu:** `APP_DATA_MODE=demo`, `ENABLE_REAL_PILOT=false`
- **Điểm tự kiểm định sơ bộ (Coding Agent Self-Audit Rubric):** **92.5 / 100** (tăng từ **88.0 / 100** ở Baseline; tách biệt hoàn toàn với điểm nghiệm thu chính thức của Product Owner).

---

## 1. Điều kiện đầu vào & Phạm vi kiểm định

- **Đã kiểm tra trực tiếp trong repository:** Toàn bộ mã nguồn `src/`, bộ dữ liệu mẫu `data/demo/` (`127` quán Bình Thạnh + `10` hồ sơ synthetic `v01–v10` + `exposure_history.json`), `CHANGELOG.md`, `docs/PHASE_1C_HANDOFF.md`, `docs/MOTION_DESIGN_SYSTEM.md`, và Master Prompt Phase 1D V3.4.
- **Tài liệu chưa tồn tại riêng lẻ / ghi nhận trung thực:** Một số tài liệu tham chiếu đặt tên trong prompt gốc (ví dụ `references/team/*`, báo cáo CrUX thực tế, chứng chỉ WCAG bên thứ ba) không có sẵn trong workspace hoặc nằm ngoài phạm vi phòng thí nghiệm local — được ghi nhận trung thực là `NOT VERIFIED` / `NOT RUN` thay vì tự suy diễn.
- **Bảo toàn phạm vi Phase 1D:** Không redesign từ đầu, không sửa bố cục Homepage đã duyệt (`LandingPage.tsx`, `EditorialHero.tsx`), không thay đổi Business Rules, không kết nối Supabase production và không công bố dữ liệu người bán chưa xác minh.

---

## 2. Issue Register (Vòng 1 Baseline → Vòng 3 Remediation → Vòng 4 Retest)

| Issue ID | Mức độ | Route / Component | Mô tả thực tế ở Baseline | Nguyên nhân gốc rễ | Cách xử lý | Trạng thái Retest |
|---|---|---|---|---|---|---|
| **ISSUE-01** | **P2** | `/*` (`src/App.tsx`, `src/pages/NotFoundPage.tsx`) | Truy cập route không tồn tại (`/khong-ton-tai-404`) bị redirect im lặng về `/` (mục 16 yêu cầu trạng thái 404 xác định). | Catch-all `<Route path="*" element={<Navigate to="/" replace />} />`. | Tạo `NotFoundPage` dark-editorial hiển thị rõ mã 404, đường dẫn truy cập và CTA về `/`, `/explore`, `/food-session`. | **CLOSED (PASS)** — `r8-notfound-mobile.png`, `0px` overflow ở `360px`. |
| **ISSUE-02** | **P2** | `/surprise`, `BinhThanhPlaceDialog.tsx` | Thiếu đơn vị giá (`/ phần`, `/ tô`, `/ nồi / nhóm`, `/ ly`, `/ món`) so với `/explore`, `/results`, `/vendors/:slug`; thẻ kết quả Surprise Me thiếu nút `"Xem vị trí"` và `"Chia sẻ"`; modal dùng `<h3>` thay vì `<h2>`. | Hai component chưa đồng bộ với `inferPriceUnit` và `ShareActionButton` từ Phase 1C. | Đồng bộ `inferPriceUnit(place).shortUnit`, bổ sung `"Xem vị trí"` + `ShareActionButton` và chuẩn hóa `<h2>` trong modal. | **CLOSED (PASS)** — `r8-surprise-fixed.png` (`hasPriceUnit: true`, `hasMapLink: 1`, `hasShareBtn: 1`). |
| **ISSUE-03** | **P2** | `VendorDialogs.tsx`, `PublicRouteSkeletons.tsx` (`/stories`) | `FeedbackDialog`, `ReportDialog` và modal đọc chuyện `/stories` chưa chuyển focus bàn phím vào hộp thoại khi mở và chưa trả focus về nút kích hoạt khi đóng (WCAG 2.2 AA Dialog Focus). | Thiếu `previousFocusRef` + `closeButtonRef.current?.focus()` trong `useEffect`. | Bổ sung vòng đời lưu/chuyển/khôi phục focus đồng nhất với `BinhThanhPlaceDialog`. | **CLOSED (PASS)** — Playwright xác nhận focus vào nút đóng khi mở và trả về đúng nút trigger sau phím `Escape`. |
| **ISSUE-04** | **P2** | `/admin` (`AdminDashboardPage.tsx`) | (1) Badge `Sẵn sàng Phase 1C` trên thẻ thứ 4 bị rớt 2 dòng; (2) Hàng đợi phản hồi hiển thị enum tiếng Anh thô (`accurate`/`minor_diff`/`inaccurate`) thay vì tiếng Việt. | Thiếu `whitespace-nowrap shrink-0` trên 4 pill trạng thái và thiếu bảng ánh xạ tiếng Việt `INFO_ACCURACY_LABELS`. | Chuẩn hóa `whitespace-nowrap shrink-0` trên cả 4 pill (`h: 19px`), đổi nhãn sang `Sẵn sàng Demo` và Việt hóa `INFO_ACCURACY_LABELS`. | **CLOSED (PASS)** — `r8-admin-fixed.png` (`pillHeights: 19px`, `feedbackLocalizedVn: true`). |
| **ISSUE-05** | **P2** | `Layout.tsx` (Mobile Drawer `360/390px`) | Menu di động chưa làm nổi bật mục đang hoạt động và chưa có lối vào nhanh `Surprise Me!`. | `NavLink` trong mobile drawer dùng `className` tĩnh và thiếu liên kết `/surprise`. | Bổ sung trạng thái active đồng bộ desktop và thêm mục `Surprise Me!` trong mobile drawer (giữ nguyên 100% desktop header). | **CLOSED (PASS)** — `r8-notfound-mobile.png` (`mobileDrawerHasSurprise: 1`). |
| **ISSUE-06** | **P3** | `SurprisePage.tsx`, `BinhThanhPlaceDialog.tsx`, `PublicRouteSkeletons.tsx` | Chưa có xử lý `onError` dự phòng nếu tệp ảnh minh họa tải thất bại. | Thẻ `<img>` chưa gắn trình xử lý fallback an toàn. | Bổ sung `onError` trỏ về ảnh dự phòng nội bộ `/assets/aistudio/detail0_b8a1c00d.jpg` có cờ chống lặp vô hạn. | **CLOSED (PASS)** — Đã rà soát mã nguồn & kiểm tra `brokenImgs: 0`. |

*(Ghi nhận: **0 lỗi P0**, **0 lỗi P1** phát hiện ở Baseline và sau Retest.)*

---

## 3. Ma trận kiểm định Màn hình × Viewport (15 routes × 6 viewports)

Kiểm tra trực tiếp bằng Chromium headless trên 6 kích thước **`360px`, `390px`, `768px`, `1024px`, `1280px`, `1440px`**:

| Route | Overflow X (6 VP) | Broken Imgs | Heading Skip | Console / Net Errors | Trạng thái |
|---|---|---|---|---|---|
| `/` (Homepage — Phase 1B Approved) | `0px` (tất cả 6 VP) | `0` | Không | `0 / 0` | **PASS (Không suy giảm)** |
| `/food-session` | `0px` | `0` | Không | `0 / 0` | **PASS** |
| `/results` | `0px` | `0` | Không | `0 / 0` | **PASS** |
| `/surprise` | `0px` | `0` | Không | `0 / 0` | **PASS (Đã sửa ISSUE-02)** |
| `/explore` & `/explore#map` | `0px` | `0` | Không | `0 / 0` | **PASS** |
| `/vendors/com-chay-dieu-huong` | `0px` | `0` | Không | `0 / 0` | **PASS** |
| `/vendors/xe-xoi-man-co-tam` (v09 paused) | `0px` | `0` | Không | `0 / 0` | **PASS (Chặn 404 an toàn)** |
| `/vendors/khong-ton-tai` | `0px` | `0` | Không | `0 / 0` | **PASS (Trạng thái không tìm thấy)** |
| `/stories` | `0px` | `0` | Không | `0 / 0` | **PASS (Đã sửa ISSUE-03)** |
| `/trust` | `0px` | `0` | Không | `0 / 0` | **PASS** |
| `/about` | `0px` | `0` | Không | `0 / 0` | **PASS** |
| `/privacy` | `0px` | `0` | Không | `0 / 0` | **PASS** |
| `/typography-specimen` | `0px` | `0` | Không | `0 / 0` | **PASS** |
| `/admin` | `0px` | `0` | Không | `0 / 0` | **PASS (Đã sửa ISSUE-04)** |
| `/duong-dan-khong-ton-tai` (404) | `0px` | `0` | Không | `0 / 0` | **PASS (Đã sửa ISSUE-01)** |

---

## 4. Hành trình người dùng (Giả lập QA — Không phải khảo sát thực tế) & Tuân thủ Business Rules

- **Persona A (Sinh viên ăn nhanh 30p):** Homepage → `"Tìm món hợp gu"` (`/food-session`) → 4 bước có Back/Next + kiểm tra ngân sách `5.000đ – 500.000đ` → `/results` tối đa **5 quán duy nhất**, có đơn vị giá, nút `"Xem vị trí"` và `"Chia sẻ"`. **PASS**.
- **Persona B (Chưa biết ăn gì):** `/surprise` → mở 1 quán/lượt, tối đa **3 lượt** (1 lần đầu + 2 reroll), không lặp quán (`unique: 3`), nút khóa ở lượt 4 và giữ nguyên trạng thái khi refresh (`disabledAfterReload: true`). **PASS**.
- **Persona C (Điều kiện cứng — Chay / Ngân sách / Không khớp):** Không tự động nới lỏng bộ lọc; tổ hợp bất khả thi trả về trạng thái rỗng rõ ràng (`MOT07`, kiểm chứng bằng unit test + `/explore?q=khongcoquannaonhuthenayxyz`). **PASS**.
- **Persona D & E (Khám phá địa phương & Mobile Social):** Sơ đồ 8 cụm đường Bình Thạnh đồng bộ 127 quán không yêu cầu GPS (D14); Smart Filter Deep Link `/explore?cat=...&zone=...` và nút chia sẻ/sao chép hoạt động trên mobile `360px/390px`. **PASS**.
- **Persona F & G (Báo cáo sai lệch & Quản trị Demo):** Gửi báo cáo (5 phân loại, gồm hướng dẫn y tế 115 cho `suspected_illness`) và phản hồi trên `/vendors/:slug` → lưu cục bộ `sessionStorage`, đồng bộ tức thì sang `/admin` tab Hàng đợi với nhãn tiếng Việt chuẩn, không ghi đè trạng thái chính thức. **PASS**.
- **Tính nhất quán dữ liệu (127 quán Bình Thạnh + 10 mẫu synthetic):** `0` ID trùng, `0` slug trùng, `0` lỗi `minPrice > maxPrice`, `0` ảnh vỡ, `v09`/`v10` luôn bị loại khỏi giao diện công khai.

---

## 5. Motion, Accessibility & Hiệu năng (Lab Local)

- **Motion & `prefers-reduced-motion`:** Kiểm thử media query `prefers-reduced-motion: reduce` trên Chromium xác nhận nội dung chính hiển thị ngay (`h1 opacity = 1`), không có fake loader hay scroll hijacking.
- **Accessibility (Tham chiếu WCAG 2.2 AA — KHÔNG tuyên bố chứng nhận WCAG):** Heading hierarchy hợp lệ (`0` skipped levels), toàn bộ modal (`BinhThanhPlaceDialog`, `FeedbackDialog`, `ReportDialog`, `Stories` modal) hỗ trợ `Escape` + focus trap/restore cơ bản, skip-to-content hoạt động, nút tương tác chính `>= 42–48px`.
- **Hiệu năng Lab Local:** Thời gian tải local `182ms – 777ms`, lab `CLS = 0` trên `/`, `0` lỗi console, `0` lỗi request. **Core Web Vitals thực tế (CrUX / Field LCP, INP, CLS) & Lighthouse CLI:** `NOT VERIFIED` trong môi trường container local.

---

## 6. Kiểm thử kỹ thuật (Sau chỉnh sửa cuối cùng)

| Hạng mục | Lệnh chạy | Kết quả |
|---|---|---|
| Build (`vite build`) | `compile_applet` | **PASS** |
| Type Check / Lint (`tsc --noEmit`) | `lint_applet` | **PASS (0 lỗi)** |
| Unit Tests (24 test cases) | `npx --yes tsx --test src/lib/eligibility.test.ts src/lib/fair-discovery.test.ts src/lib/binh-thanh-catalog.test.ts src/lib/binh-thanh-map.test.ts src/lib/share-deeplink.test.ts` | **PASS (24/24)** |
| Data Consistency Audit | `npx --yes tsx` kiểm tra 127 quán + 10 demo vendors | **PASS (0 trùng lặp, 0 ảnh lỗi)** |
| Browser Retest & Regression | `playwright-cli` Chromium (`r8-home-regression.png`, `r8-surprise-fixed.png`, `r8-admin-fixed.png`, `r8-notfound-mobile.png`) | **PASS (0 lỗi console/network/overflow)** |
| Lighthouse / CrUX Field CWV | Chưa tích hợp Lighthouse CLI / không có traffic thực | **NOT RUN / NOT VERIFIED** |

---

## 7. Rubric tự kiểm định (Coding Agent — Thang 100 điểm)

| Tiêu chí | Tối đa | Baseline | Sau Phase 1D | Nguyên nhân trừ điểm còn lại (Trung thực) |
|---|---:|---:|---:|---|
| 1. Nhận diện thương hiệu | 10 | 9.5 | 9.5 | -0.5: Wordmark vẫn dùng bản tạm (chưa khóa file vector brand cuối cùng). |
| 2. Typography & khả năng đọc | 10 | 8.0 | 8.0 | -2.0: **Blocker D22 (`Starife Demo`)** chưa có bản quyền thương mại & thiếu glyph tiếng Việt; đang dùng `Playfair Display` + `Plus Jakarta Sans` (SIL OFL) tạm. |
| 3. Composition & Visual Hierarchy | 10 | 9.0 | 9.5 | -0.5: Một số bảng Admin trên màn hình nhỏ `360px` cần cuộn ngang trong vùng bảng (`overflow-x-auto`). |
| 4. Tính nhất quán toàn hệ thống | 10 | 8.0 | 9.5 | -0.5: Đã đồng bộ đơn vị giá & Share trên Surprise/Dialog; vẫn có sự phân tách có chủ đích giữa tầng 127 Candidate DB và 8 Demo Synthetic. |
| 5. UX & User Flow | 15 | 13.5 | 14.5 | -0.5: Luồng hành trình là mô phỏng QA nội bộ, chưa có dữ liệu usability test từ sinh viên thật. |
| 6. Interaction Quality | 10 | 8.5 | 9.5 | -0.5: Chưa có modal focus-trap vòng lặp `Tab` đầy đủ kiểu thư viện chuyên dụng (hiện đã có auto-focus, `Escape` và restore focus). |
| 7. Tuân thủ Business Rules | 15 | 14.5 | 14.5 | -0.5: Quy tắc Fair Discovery / BR12 đang chạy trên dữ liệu mẫu cục bộ (`sessionStorage`), chưa có backend thật (thuộc Phase 2). |
| 8. Responsive & Accessibility | 10 | 8.5 | 9.0 | -1.0: Chưa kiểm định thực tế bằng screen reader chuyên dụng (NVDA/VoiceOver) nên không tuyên bố chứng nhận WCAG. |
| 9. Motion & Performance | 5 | 4.0 | 4.0 | -1.0: Chỉ đo được lab timing & `CLS = 0` trên local; Lighthouse & Field CWV là `NOT VERIFIED`. |
| 10. Technical Quality | 5 | 4.5 | 4.5 | -0.5: Chưa có bộ E2E CI tự động chạy dài hạn trong repo (hiện có 24 unit test + kịch bản Playwright trực tiếp). |
| **Tổng điểm tự kiểm định** | **100** | **88.0** | **92.5** | **Đạt ngưỡng đề nghị >= 90/100 cho Final Design Lock Candidate; chờ PO nghiệm thu Gate 2.** |

---

## 8. Blocker & Giới hạn còn tồn tại (Không che giấu)

1. **Blocker Typography `D22` (Starife Demo):** Font `Starife Demo` bị chặn bản quyền thương mại và thiếu dấu tiếng Việt (`198 glyphs`). Cần Product Owner quyết định chính thức: khóa `Playfair Display` + `Plus Jakarta Sans` (SIL OFL) hoặc cung cấp font có bản quyền đầy đủ tiếng Việt trước khi khóa nhận diện cuối.
2. **Dữ liệu 127 quán Bình Thạnh là Candidate DB (`missingHoursCount: 127`):** Chưa có giờ mở cửa xác minh thực địa và chưa có đồng thuận bằng văn bản của chủ quán — tuyệt đối không dùng làm dữ liệu production ở Phase 1.
3. **Backend Production & Auth/RLS:** `APP_DATA_MODE=demo` và `ENABLE_REAL_PILOT=false` được giữ nguyên theo quy định; mọi tác vụ Supabase Auth/RLS/tạm ẩn thực tế trên DB thuộc Phase 2.

---

## 9. Đánh giá sẵn sàng Phase 2 (Phase 2 Readiness Check)

- **Đã sẵn sàng:** UI 4 bước Food Session, Filter Taxonomy 2 cấp, Smart Filter Deep Links, cấu trúc dữ liệu vào/ra tách biệt rõ trong `src/lib/` (`eligibility.ts`, `fair-discovery.ts`, `binh-thanh-catalog.ts`, `binh-thanh-map.ts`, `share-deeplink.ts`), trạng thái empty/error/404 đầy đủ, dễ dàng thay thế lớp đọc demo bằng repository Supabase thật ở Phase 2 mà không phải viết lại giao diện.
- **Phụ thuộc trước khi vào Phase 2:** (1) Product Owner duyệt **Gate 2 — Final Design Lock**; (2) Chốt quyết định typography `D22`; (3) Hoàn tất khảo sát thực địa & ký đồng thuận bằng văn bản cho ~10 quán pilot thật trước khi bật `ENABLE_REAL_PILOT=true`.

---

**KẾT LUẬN CỔNG G2:** `READY FOR PRODUCT OWNER REVIEW` (KHÔNG tự chuyển sang Phase 2).
