# GÓC ĂN NGON — PHASE 2 FOOD SESSION ENGINE & HANDOFF SPECIFICATION (V3.4)

- **Ngày thực hiện:** 2026-11-27
- **Chế độ dữ liệu:** `APP_DATA_MODE=demo`, `ENABLE_REAL_PILOT=false` (bảo toàn cách ly hoàn toàn, không kết nối Supabase production, không công bố Candidate DB chưa xác minh như dữ liệu pilot chính thức)
- **Trạng thái cổng bàn giao (Section 32):** **`READY FOR PRODUCT OWNER REVIEW`** (không tự phê duyệt Phase 2, không tự chuyển sang Phase 3)

---

## 1. Điều kiện đầu vào & Tài liệu thực tế đã đọc

Các nguồn thực tế trong repository đã được kiểm tra trực tiếp trước và trong quá trình triển khai Phase 2:

- **Tài liệu nghiệp vụ & thiết kế có trong repo:** `PROJECT_SPEC.md`, `DATABASE_SCHEMA.md`, `DESIGN_SYSTEM.md`, `ACCEPTANCE_CRITERIA.md`, `IMPLEMENTATION_PLAN.md`, `CHANGELOG.md`, `docs/DECISIONS.md`, `docs/PHASE_1C_HANDOFF.md`, `docs/PHASE_1D_AUDIT_REPORT.md`, `docs/MOTION_DESIGN_SYSTEM.md`.
- **Source gốc của team đã đọc:** `public/assets/aistudio/FILTER_29502e24` (`FILTER`), `public/assets/aistudio/DATABASE___N_NGON_B_NH_TH_NH_b6f33cb8` (`DATABASE: ĂN NGON BÌNH THẠNH` → chuẩn hóa thành `data/demo/binh_thanh_places.json`, 127 quán ứng viên), `public/assets/aistudio/Paste_November_27__2026_-_9_27PM_fa85922b` (`MASTER PROMPT PHASE 2 V3.4`).
- **Mã nguồn nghiệp vụ hiện hữu đã đối chiếu:** `src/lib/binh-thanh-catalog.ts`, `src/lib/binh-thanh-map.ts`, `src/lib/eligibility.ts`, `src/lib/fair-discovery.ts`, `src/lib/share-deeplink.ts`, `src/pages/FoodSessionPage.tsx`, `src/pages/ResultsPage.tsx`.
- **Tài liệu không tồn tại độc lập trong repo (ghi nhận trung thực, không tạo giả):** `AGENTS.md`, `FEATURE_SPEC.md`, `BUSINESS_RULES.md`, `USER_FLOW.md`, `FAIR_DISCOVERY.md`, `API_CONTRACT.md`, `TRUST_AND_SAFETY.md`, `SECURITY.md`, `TEAM_REQUIREMENTS.md`, `PRODUCT_KPI.md`, `GROWTH_BACKLOG.md`, `FINAL_DESIGN_LOCK_CANDIDATE.md`, `docs/DESIGN_APPROVAL.md` (các quy tắc cốt lõi đã được hợp nhất trong `PROJECT_SPEC.md`, `ACCEPTANCE_CRITERIA.md`, `docs/DECISIONS.md`, và `docs/PHASE_1D_AUDIT_REPORT.md`).

### Ghi nhận Open Decisions / Blockers chưa tự phê duyệt
1. **Gate 2 (Final Design Lock) & `D22` (`Starife Demo`):** Vẫn chờ Product Owner ký duyệt chính thức; Phase 2 bảo toàn nguyên trạng Final Design Lock (`LandingPage.tsx`, `EditorialHero.tsx`, bảng màu, typography, layout không bị phá vỡ).
2. **Mô hình chấm điểm Relevance Score Phase 2 (`scoringModel: 'phase2_explainable_baseline_pending_po_lock'`):** Chưa có bộ trọng số chính thức được PO phê duyệt trong repo → đã tách thành baseline giải thích được (`0..100`) và gắn nhãn rõ ràng là **tạm thời chờ PO chốt**; tuyệt đối không sử dụng điểm độ nổi tiếng, lượt review hay quảng cáo trả tiền.
3. **Phạm vi dữ liệu Candidate DB Bình Thạnh (127 quán):** Không có giờ mở cửa xác minh thực địa (`scheduleStatus: 'unverified_missing'`), không có tọa độ GPS chính xác và chưa có đồng thuận công bố từ chủ quán → chỉ vận hành dưới `datasetLayer: 'candidate_bt'` trong `APP_DATA_MODE=demo`, bị chặn cứng (`DATA_MODE_MISMATCH`) nếu chạy ở `production`.
4. **Taxonomy món ăn sáng (`Bánh mì`, `Xôi`):** Kiểm tra trực tiếp 127 bản ghi cho thấy `0` quán chưa phân loại, `16` quán đa danh mục, `3` quán có bánh mì (`bt-014` → `chay / banh_mi_chay`, `bt-101` & `bt-110` → `an_vat / an_vat_khac`), và `0` quán xôi. Không tự ý thêm nhóm mới `Bánh mì & Xôi` / `Ăn sáng` vào taxonomy chính thức khi chưa có quyết định PO (đề xuất đưa vào review trước Phase 3/pilot).

---

## 2. Kiến trúc 10 bước của Food Session Engine (`src/lib/food-session-engine.ts`)

Toàn bộ nghiệp vụ lọc, chấm điểm, giải thích và xử lý zero-result được tách khỏi UI component thành 10 bước tuần tự, thuần khiết, dễ kiểm thử và sẵn sàng hoán đổi nguồn dữ liệu ở Phase 3:

1. **Input Schema (`FoodSessionRawInput`)**: Tiếp nhận toàn bộ tiêu chí từ Form 4 bước, `sessionStorage`, hoặc Smart Filter Deep Link (`?cat=&sub=&budget=&zone=...`).
2. **Input Validation (`validateAndNormalizeFoodSessionInput`)**: Kiểm tra ngân sách (`5.000đ – 500.000đ` hoặc `null`), mã nhóm món/nhóm phụ hợp lệ, mã 8 cụm đường Bình Thạnh, định dạng ISO timestamp cho `intendedAt`; phát hiện tổ hợp mâu thuẫn (`vegetarianOnly=true` kết hợp nhóm món không phải chay) bằng cảnh báo minh bạch mà không bao giờ tắt `vegetarianOnly`.
3. **Preference Normalization (`NormalizedFoodSessionInput`)**: Tách biệt cứng **`hard: HardConstraintsSpec`** và **`soft: SoftPreferencesSpec`**; không biến trạng thái chưa chọn thành bộ lọc ngầm.
4. **Vendor Data Provider (`VendorDataProvider`)**: Giao diện trừu tượng (`providerId`, `datasetLayer`, `dataMode`, `getVendors()`), hiện cài đặt `createBinhThanhCandidateProvider()` cho 127 quán Bình Thạnh, cho phép Phase 3+ thay bằng Supabase provider dùng chung cùng 1 Engine.
5. **Eligibility Engine (`evaluateEligibility`)**: Loại bỏ bản ghi thiếu `vendorId`, trùng `vendorId`, thiếu trường bắt buộc, khoảng giá bất hợp lệ (`minPriceVnd <= 0 || maxPriceVnd < minPriceVnd`), trạng thái khác `'active'`, có `blockingFlag`, hoặc `DATA_MODE_MISMATCH` (chặn tuyệt đối `candidate_bt` / `demo_published` khi `dataMode === 'production'`). Trả về `eligible`, `excluded` (kèm mã lý do), và `missingDataSummary`.
6. **Hard Constraint & Schedule Engine (`applyHardConstraints`, `evaluateScheduleCompatibility`)**: Lọc nghiêm ngặt tất cả điều kiện cứng, trả về `passed` + `rejected` kèm mã lỗi cụ thể (`EXCLUDED_CATEGORY`, `EXCLUDED_SUBCATEGORY`, `EXCLUDED_VEGETARIAN`, `EXCLUDED_MAX_BUDGET`, `EXCLUDED_PRICE_SEGMENT`, `EXCLUDED_ZONE`, `EXCLUDED_LOCATION_TYPE`, `EXCLUDED_WIDE_PARKING`, `EXCLUDED_MUST_TRY`, `EXCLUDED_SCHEDULE_CLOSED`, `EXCLUDED_SCHEDULE_UNVERIFIED`). Tuyệt đối **không tự động nới lỏng**.
7. **Explainable Relevance Engine (`scoreCandidatesRelevance`)**: Chấm điểm giải thích được (`0..100`) trên tập đã vượt qua Hard Constraints, tất định (deterministic) cho cùng đầu vào, xử lý đồng điểm theo `totalScore DESC → minPriceVnd ASC → vendorId ASC`.
8. **Phase 3 Candidate Pool (`eligiblePool: ScoredCandidate[]`)**: Giữ **TOÀN BỘ** tập ứng viên đủ điều kiện kèm điểm Relevance và chỉ số exposure làm mượt — **KHÔNG cắt sớm xuống 5** trước lớp lựa chọn cuối cùng.
9. **Recommendation Selector (`selectFoodSessionRecommendations`)**: Áp dụng nhóm tương đương Relevance Band (`10 điểm`) kết hợp xoay vòng ưu tiên quán ít hiển thị `E = (I + 2) / (N + 4)` và giới hạn hiển thị tối đa **5 quán khác nhau** (0 → 0, 1 → 1, 2–4 → 2–4, ≥ 5 → 5; tuyệt đối không trùng `vendorId`, không cố lấp đủ 5).
10. **Explanation & Zero-Result Engines (`generateRecommendationExplanation`, `computeZeroResultSuggestions`)**: Sinh lý do đề xuất trực tiếp từ dữ liệu thật (không dùng câu chữ quảng cáo/khẳng định sai) và tính gợi ý nới lỏng từng tiêu chí khả thi khi gặp 0 kết quả (chỉ áp dụng khi người dùng chủ động bấm chọn; **KHÔNG BAO GIỜ** đề xuất bỏ `vegetarianOnly`).

---

## 3. Quy tắc Phân loại Hard Constraints vs Soft Preferences, Giá & Lịch bán

### 3.1 Hard Constraints (Điều kiện bắt buộc — không bao giờ tự nới lỏng)
| Tiêu chí | Trường | Khi không chọn | Quy tắc xử lý |
|---|---|---|---|
| Nhóm món chính | `category` (`Level1CategoryId`) | `'all'` (không lọc) | Quán phải có `category` trong `place.categories` (hỗ trợ đa danh mục) |
| Nhóm món phụ | `subcategory` (`Level2SubcategoryId`) | `'all'` (không lọc) | Quán phải có `subcategory` trong `place.subcategories` |
| Chế độ ăn chay | `vegetarianOnly` (`boolean`) | `false` | Khi `true`: chỉ giữ quán thuộc danh mục `chay`; không bao giờ tự tắt hoặc gợi ý tắt |
| Ngân sách tối đa | `maxPriceVnd` (`5000..500000 \| null`) | `null` | Loại quán có `minPriceVnd > maxPriceVnd`; phân biệt rõ khoảng giá trọn gói vs một phần vs đơn vị nồi/nhóm |
| Phân khúc giá | `priceSegment` (`PriceSegmentId`) | `'all'` | Không chồng lấn / không bỏ sót cho giá cố định: `<30.000đ`, `30.000–50.000đ`, `50.001–100.000đ`, `>100.000đ` (Quick Filter `<35.000đ`) |
| Khu vực Bình Thạnh | `zoneId` (`BinhThanhZoneId \| 'all'`) | `'all'` | Khớp chính xác 1 trong 8 cụm tuyến đường quanh FTU CSII; không tạo GPS giả |
| Vị trí tiếp cận | `locationType` (`mat_tien \| trong_hem \| all`) | `'all'` | Không đồng nhất mặt tiền = gần hoặc trong hẻm = khó tiếp cận |
| Chỗ đỗ xe rộng | `wideParkingOnly` (`boolean`) | `false` | Chỉ giữ quán có `parking === 'Rộng'`; không suy diễn khi thiếu dữ liệu |
| Món Must-try | `mustTryOnly` (`boolean`) | `false` | Chỉ giữ quán có trường `mustTry` trong dữ liệu (không tuyên bố "ngon nhất") |
| Khung giờ dự kiến | `intendedAt` + `requireVerifiedSchedule` | `null` / `false` | Múi giờ `Asia/Ho_Chi_Minh`, nửa mở `[start, end)`, hỗ trợ khung qua nửa đêm (`22:00–02:00`); chính sách bảo thủ: thiếu lịch → `'unverified_missing'` (bị loại khi `requireVerifiedSchedule=true`) |

### 3.2 Soft Preferences & Mô hình Relevance Baseline (Tạm thời — Chờ PO Chốt)
- **Định danh mô hình:** `scoringModel: 'phase2_explainable_baseline_pending_po_lock'` (tổng `0..100`, 0% trọng số cho độ nổi tiếng / review / quảng cáo):
  - `categoryFit` (`0..20`): khớp nhóm con (20), khớp nhóm chính + Must-try (19), khớp nhóm chính (17), có Must-try (16), mặc định (14).
  - `budgetFit` (`0..25`): toàn bộ khoảng giá trong ngân sách cá nhân (25), đơn vị nồi/nhóm trọn khoảng (22), một phần khoảng giá trong ngân sách (19), bình dân `<35k` khi không đặt trần (21), mặc định (18).
  - `proximityFit` (`0..20`): `20` khi khớp đúng cụm đường người dùng chọn hoặc cụm sát FTU CSII (`ftu_d5_d2`), giảm dần theo 8 vòng khoảng cách tham chiếu từ FTU CSII (`16 → 13 → 10 → 8`).
  - `tasteFit` (`0..25`, **Soft Preference**): khớp khẩu vị người dùng chọn (`25`), quán vị `Hài hòa` (`12`), vị khác (`4`); **không loại quán đạt đủ Hard Constraints**.
  - `convenienceFit` (`0..10`): nền `4`, mặt tiền `+3`, đỗ xe rộng `+3` / hẹp `+1`.

---

## 4. Hợp đồng kỹ thuật bàn giao cho Phase 3 (Fair Discovery & API Contract)

- **Đầu ra đầy đủ nội bộ (`FoodSessionEngineResult.eligiblePool`)**: Trả về toàn bộ mảng `ScoredCandidate[]` đã vượt qua Eligibility Gate + Hard Constraints kèm `relevance` breakdown (`totalScore`, `priceCertainty`, `tasteMatched`) và `exposureRate` / `historyI` / `historyN`. Phase 3 chỉ cần thay `selectFoodSessionRecommendations` bằng Fair Discovery Production Selector (kết nối lịch sử `I`, `N` thật từ database) mà **không phải viết lại Eligibility, Validation, Hard Constraints hay Relevance Engine**.
- **Tách dữ liệu nội bộ vs hiển thị công khai**: UI chỉ hiển thị tối đa 5 phần tử từ `recommendations` cùng lý do minh bạch (`explanation.reasons`, `priceCertaintyNote`, `scheduleTransparencyNote`), không lộ dữ liệu riêng tư hay khóa cấu hình.
- **Smart Filter Deep Link**: Tiếp tục hỗ trợ đầy đủ trên `/explore` và `/results` (`?cat=&sub=&budget=&zone=&veg=`), đi qua `parseFoodSessionDeepLink` và luôn chạy lại toàn bộ `runFoodSessionEngine` theo dữ liệu hiện hành (không thể dùng tham số URL để vượt Hard Constraints hay Eligibility Gate).

---

## 5. Ma trận Acceptance Criteria (P2-01 – P2-25)

| ID | Tiêu chí | Trạng thái | Bằng chứng kiểm thử |
|---|---|---|---|
| P2-01 | Food Session sử dụng Engine xử lý nghiệp vụ thực tế | **PASS** | `src/lib/food-session-engine.ts` nối trực tiếp vào `FoodSessionPage.tsx` & `ResultsPage.tsx` |
| P2-02 | Input được kiểm tra và chuẩn hóa | **PASS** | Test A (`food-session-engine.test.ts`), cảnh báo mâu thuẫn hiển thị trên UI |
| P2-03 | Taxonomy nhất quán với phiên bản đã duyệt | **PASS** | Kiểm toán 127 quán: `0` thiếu danh mục, `16` đa danh mục, không tự thêm nhóm chưa duyệt |
| P2-04 | Hard Constraints được bảo toàn | **PASS** | Test B + Playwright Zero-Result (`0` kết quả, không tự nới lỏng) |
| P2-05 | Soft Preferences xử lý đúng đặc tả | **PASS** | Test C (`taste` cộng điểm Relevance mà không loại quán hợp lệ) + nhãn rõ ở Step 4 & `/results` |
| P2-06 | Phân khúc giá không chồng lấn | **PASS** | Test D kiểm tra toàn bộ 9 mốc `29.999đ`..`100.001đ` (`0` chồng lấn, `0` khoảng trống) |
| P2-07 | Đơn vị giá được xử lý chính xác | **PASS** | Test D + `share-deeplink.test.ts` (`inferPriceUnit`: `phần`, `tô`, `nồi / nhóm`, `ly`) |
| P2-08 | Không tự tạo tọa độ hoặc khoảng cách | **PASS** | Dùng 8 cụm tuyến đường tham chiếu quanh FTU CSII, không tạo GPS giả |
| P2-09 | Lịch bán dự kiến không bị diễn giải thành trạng thái thời gian thực | **PASS** | Test G (`Asia/Ho_Chi_Minh`, qua nửa đêm, thiếu lịch → `'unverified_missing'`) + `scheduleTransparencyNote` trên card |
| P2-10 | Eligibility Engine loại đúng ứng viên không hợp lệ | **PASS** | Test E & F (trùng ID, thiếu trường, giá sai, `paused`, `blockingFlag`, `DATA_MODE_MISMATCH`) |
| P2-11 | Relevance Engine sử dụng mô hình đã duyệt hoặc baseline được ghi rõ | **PASS** | Gắn cờ `phase2_explainable_baseline_pending_po_lock` trong code, UI và tài liệu |
| P2-12 | Kết quả hiển thị tối đa 5 người bán khác nhau | **PASS** | Test H + Playwright `/results` (5 thẻ duy nhất khi `eligiblePool = 12`) |
| P2-13 | Không cố lấp đủ 5 kết quả | **PASS** | Test H kiểm chứng `0 → 0`, `1 → 1`, `3 → 3`, `5 → 5`, `>5 → 5` |
| P2-14 | Lý do đề xuất có căn cứ | **PASS** | Test I kiểm tra dữ liệu thật + regex chặn từ cấm ("ngon nhất", "tốt nhất", "chắc chắn đang bán") |
| P2-15 | Zero-result không tự nới điều kiện | **PASS** | Test J + Playwright Zero-Result (`0` thẻ, nút điều chỉnh chỉ chạy khi người dùng bấm, không bao giờ đề xuất bỏ chay) |
| P2-16 | Trạng thái Food Session được bảo toàn đúng đặc tả | **PASS** | `sessionStorage` + URL Deep Link + xoay vòng phiên mới + Back/Next hoạt động trơn tru |
| P2-17 | Deep Link đáp ứng đặc tả nếu được duyệt | **PASS** | `share-deeplink.test.ts` (4 tests) + Playwright `/results?cat=chay&sub=banh_mi_chay&budget=10000&zone=bq_td&veg=1` |
| P2-18 | Không bắt buộc đăng nhập | **PASS** | Toàn bộ `/food-session` và `/results` hoạt động không cần tài khoản |
| P2-19 | Dữ liệu demo và dữ liệu thật được phân biệt | **PASS** | `APP_DATA_MODE=demo`, `ENABLE_REAL_PILOT=false`, `PrototypeNoticeBanner` hiển thị rõ |
| P2-20 | Candidate database chưa xác minh không bị công bố | **PASS** | Test E & F chứng minh `candidate_bt` bị chặn (`DATA_MODE_MISMATCH`) ở chế độ `production` |
| P2-21 | Fair Discovery nhận được tập ứng viên đầy đủ | **PASS** | Test L xác nhận `eligiblePool.length` giữ nguyên toàn bộ (vd: `12`), không bị cắt còn `5` |
| P2-22 | Không thay đổi Business Rules trái phép | **PASS** | Bảo toàn toàn bộ 24 test nghiệp vụ cũ (`TC01–TC12`, BR04/BR10/BR13/BR15/BR18) |
| P2-23 | Final Design Lock không bị phá vỡ | **PASS** | `LandingPage.tsx` & `EditorialHero.tsx` không bị chỉnh sửa; Playwright regression `0px` overflow |
| P2-24 | Có bằng chứng kiểm thử tự động và trình duyệt | **PASS** | `32/32` unit tests, `vite build`, `tsc --noEmit`, Playwright desktop `1440×900` + mobile `360×844` |
| P2-25 | Không còn lỗi nghiêm trọng trong phạm vi Phase 2 | **PASS** | `0` lỗi P0/P1, `0` console error, `0` failed request, `0` broken image |

---

## 6. Kết quả Kiểm thử & Đo hiệu năng (Trung thực)

- **Unit & Integration Tests (`npx --yes tsx --test`):** **`32 / 32 PASS`** (`eligibility`, `fair-discovery`, `binh-thanh-catalog`, `binh-thanh-map`, `share-deeplink`, `food-session-engine`), tổng thời gian `~0.70s`.
- **Build & Type Check:** `vite build` **PASS**; `tsc --noEmit` (`npm run lint`) **PASS** (0 errors).
- **Thời gian xử lý Engine (trên 127 bản ghi Candidate Bình Thạnh):** `~19.18ms` cho phiên mẫu (cold) và `< 5ms` ấm. *(Lưu ý minh bạch theo Section 26: đây là thời gian tính toán của Engine, **KHÔNG** khẳng định đạt KPI trải nghiệm người dùng thực tế ≤ 60 giây khi chưa khảo sát sinh viên thực địa.)*
- **Playwright Chromium E2E & Regression:**
  - Flow `/food-session` (Step 1 → Step 4 → Submit → `/results` ở `1440×900`): PASS (`5` thẻ duy nhất từ `12` ứng viên đủ điều kiện, hiển thị Relevance Score baseline, lý do dữ liệu thật, minh bạch lịch bán, tách Hard vs Soft).
  - Flow Zero-Result Deep Link (`/results?cat=chay&sub=banh_mi_chay&budget=10000&zone=bq_td&veg=1` & `/results?cat=chay&sub=banh_mi_chay&zone=bq_td&veg=1`): PASS (`0` thẻ khi chưa đồng ý, không gợi ý bỏ chay, bấm nút mở rộng khu vực lập tức trả về quán phù hợp).
  - Responsive mobile `360×844` (`/results`): PASS (`0px` horizontal overflow).
  - Regression (`/`, `/explore`, `/surprise`, `/vendors/com-chay-dieu-huong`): PASS (`0px` overflow, `0` broken images, `0` console errors, `0` failed requests).
