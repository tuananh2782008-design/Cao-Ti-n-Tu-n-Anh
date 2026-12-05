# PHASE 3 HANDOFF — Fair Discovery Engine, Exposure Management & Surprise Me (V3.4)

- **Ngày cập nhật:** 2026-11-27
- **Phạm vi:** Phase 3A–3G (`APP_DATA_MODE=demo`, `ENABLE_REAL_PILOT=false`)
- **Trạng thái cổng thoát (Exit Gate):** **`READY FOR PRODUCT OWNER REVIEW`** (không tự nghiệm thu, không tự chuyển sang Phase 4)

---

## 1. Kiến trúc thuật toán (Pipeline Phase 2 → Phase 3)

```text
User Input (Food Session / Surprise Me)
  │
  ▼
[1] Input Validation & Normalization (Phase 2 — food-session-engine.ts)
  │   Rejects invalid budgets/taxonomy/zones; flags contradictory inputs without silent mutation
  ▼
[2] Vendor Data Provider & Eligibility Gate (Phase 2)
  │   Validates IDs, deduplicates vendors, rejects paused/blocked/corrupt records,
  │   blocks Candidate DB in APP_DATA_MODE=production
  ▼
[3] Hard Constraints & Schedule Compatibility (Phase 2)
  │   ZERO silent relaxation (category, subcategory, vegetarianOnly, maxPriceVnd, zone, locationType, parking, mustTry)
  │   Returns FULL eligiblePool (NEVER pre-capped at 5!)
  ▼
[4] Relevance Scoring & Relevance Protection (Phase 2 + Phase 3C)
  │   Scores 0..100 (provisional Phase 2 explainable baseline, pending PO lock)
  │   Applies minRelevanceThreshold (default 0) and groups into 10-point Relevance Bands
  ▼
[5] Fair Discovery Policy (Phase 3C — fair-discovery-engine.ts)
  │   Reads sanitized Exposure (N, I) from ExposureDataProvider (Cold Start prior E = 0.500)
  │   - Food Session: lowest E=(I+2)/(N+4) ASC -> least-recent lastGeneratedAt ASC -> SHA-256(sessionId|vendorId)
  │     within each 10-pt band, then deterministic within-band position rotation; capped at <= 5 unique vendors
  │   - Surprise Me: top relevant band(s), excludes seenVendorIds, weighted selection W = 0.2 + 0.8 * (1 - E);
  │     1 reveal/turn, max 1 initial + 2 rerolls = 3 unique vendors/session
  │   - Same-session idempotency: refreshing an existing Food Session replays exact locked vendors & 0 extra events
  ▼
[6] Honest Explainability (Phase 2 + Phase 3)
  │   Data-grounded Vietnamese reasons + price certainty + unverified schedule disclaimer
  │   No hype claims, no internal E/N/I leaked as quality score, no unapproved badges
  ▼
[7] Exposure Lifecycle Hooks (Phase 3B — exposure-manager.ts + ImpressionTracker.tsx)
      eligible_opportunity (N) | selected | presented | impression (I, >=50% visible & >=1000ms)
      profile_view | direction_click (analytics only, never mutates E)
```

---

## 2. Công thức, Ngưỡng & Trạng thái phê duyệt

| Hạng mục | Công thức / Quy tắc đã triển khai | Nguồn tài liệu | Trạng thái phê duyệt |
|---|---|---|---|
| Giới hạn số kết quả Food Session | `<= 5` quán khác nhau mỗi phiên; không cố lấp đủ 5 nếu ít ứng viên | `docs/DECISIONS.md` (`D01`) | **APPROVED** |
| Giới hạn Surprise Me | `1` quán/lượt; tối đa `1 reveal đầu + 2 reroll = 3` quán khác nhau/phiên | `docs/DECISIONS.md` (`D03`) | **DEFAULT (PENDING PO REVIEW)** |
| Tỷ lệ hiển thị làm mượt (Exposure Rate) | `E = (I + 2) / (N + 4)` với `0 <= I <= N`, làm mượt Laplace `(alpha=2, beta=4)` | `docs/DECISIONS.md` (`D05`) | **DEFAULT (PENDING PO REVIEW)** |
| Cold Start Prior | Khi `N = 0, I = 0` → `E = 2 / 4 = 0.500` (trung tính, không quá ưu ái, không bị loại) | `docs/DECISIONS.md` (`D07`) | **DEFAULT (PENDING PO REVIEW)** |
| Relevance Protection Band | Nhóm các quán trong biên `10 điểm` tính từ quán cao điểm nhất còn lại (`best - 10`) | `docs/DECISIONS.md` (`D05`) | **DEFAULT (PENDING PO REVIEW)** |
| Thứ tự ưu tiên trong cùng Band | `E ASC` → `lastGeneratedAt ASC` (`null` trước) → `SHA-256(sessionId \| vendorId) ASC` | `docs/DECISIONS.md` (`D07`) | **DEFAULT (PENDING PO REVIEW)** |
| Xoay vòng vị trí hiển thị | Trong nhóm đã chọn thuộc cùng Band, xoay vị trí bằng `SHA-256(sessionId \| vendorId)` | `docs/DECISIONS.md` (`D07`) | **DEFAULT (PENDING PO REVIEW)** |
| Trọng số chọn Surprise Me | `W = 0.2 + 0.8 * (1 - E)` (luôn trong `[0.2, 1.0]`, mọi quán hợp lệ vẫn có cơ hội) | `docs/DECISIONS.md` (`D05`) | **DEFAULT (PENDING PO REVIEW)** |
| Ngưỡng ghi nhận Impression | Card hiển thị `>= 50%` diện tích viewport trong liên tục `>= 1000ms` (`IntersectionObserver`) | `docs/DECISIONS.md` (`D11`) | **DEFAULT (PENDING PO REVIEW)** |
| Tách biệt sự kiện Exposure | Tách rõ `eligible_opportunity` (`N`), `selected`, `presented`, `impression` (`I`), `profile_view`, `direction_click` | `docs/DECISIONS.md` (`D06`) | **DEFAULT (PENDING PO REVIEW)** |
| Mô hình điểm Relevance (0–100) | Tổng hợp giải thích được `20/25/20/25/10` (món, giá, khu vực, khẩu vị/tiện ích, độ đầy đủ hồ sơ) — không dùng sao/lượt xem/quảng cáo | `src/lib/food-session-engine.ts` | **`phase2_explainable_baseline_pending_po_lock`** |

---

## 3. Quản trị Exposure & Giới hạn lưu trữ Demo

- **6 loại sự kiện tách biệt (`src/lib/exposure-manager.ts`):**
  1. `eligible_opportunity`: tăng `N` cho toàn bộ ứng viên trong `eligiblePool` (kể cả khi > 5).
  2. `selected`: đánh dấu quán được thuật toán chọn (`selectedSessions`, cập nhật `lastGeneratedAt`), **không** tăng `I`.
  3. `presented`: đánh dấu card đã mount vào DOM, **không** tăng `I`.
  4. `impression`: chỉ được chấp nhận khi `visibilityRatio >= 0.50` và `dwellMs >= 1000ms`, tăng `I` (bảo đảm bất biến `I <= N`).
  5. `profile_view` & `direction_click`: ghi nhận tương tác hành vi cho Phase 6 Analytics, **không** làm biến dạng công thức `E`.
- **Chống trùng (Idempotency):** Khóa duy nhất `${sessionId}::${mode}::${type}::${vendorId}`. Refresh, điều hướng Back, double-click hay React StrictMode không thể làm tăng trùng `N` hay `I`.
- **Xử lý dữ liệu bất thường (`sanitizeExposureCounts`):** Giá trị `NaN`, `Infinity`, âm, không nguyên hoặc `I > N` được chuẩn hóa an toàn (`I = min(I, N)`) và ghi log bất thường.
- **Minh bạch Storage Adapter hiện tại (`getDemoBrowserExposureProvider`):**
  - **Nơi lưu:** `window.localStorage` dưới khóa `goc_an_ngon_phase3_exposure_demo_v1`.
  - **Thời gian tồn tại:** Tồn tại qua refresh và giữa các phiên trên **cùng một trình duyệt** cho đến khi người dùng xóa dữ liệu trình duyệt hoặc gọi `reset()`.
  - **Chia sẻ giữa thiết bị / toàn hệ thống:** **KHÔNG.** Đây là bộ lưu cục bộ phục vụ kiểm thử demo, **không** phải hệ thống theo dõi Exposure toàn cục production.
  - **Quyền riêng tư:** Không yêu cầu đăng nhập, không dùng device fingerprinting, không gửi dữ liệu ra máy chủ bên ngoài.

---

## 4. Báo cáo Fairness Simulation (200 phiên tái lập, `seed = 20261127`)

- **Nguồn dữ liệu:** 127 quán Bình Thạnh (tập demo ứng viên; không dùng làm danh sách đã xác minh).
- **Phân bố nhu cầu (`DEFAULT_BINH_THANH_DEMAND_MIX`):** 6 nhóm nhu cầu thực tế sinh viên Bình Thạnh (Cơm quanh D5 ≤ 50k; Bún/Phở ≤ 50k; Ăn vặt ≤ 35k; Chay; Toàn Bình Thạnh ≤ 45k; Cơm toàn Bình Thạnh thiên mặn).
- **Tổng số đề xuất được tạo:** `1000` lượt (200 phiên × 5 quán), trên `100` quán duy nhất đủ điều kiện ít nhất 1 lần.

| Chỉ số | Baseline (Relevance-Only) | Fair Discovery V3.0 | Chênh lệch | Ý nghĩa thực tế |
|---|---:|---:|---:|---|
| Vi phạm Hard Constraints | `0` | `0` | `0` | Bảo toàn 100% điều kiện cứng |
| Điểm Relevance trung bình (0–100) | `86.44` | `83.32` | **`-3.12 điểm`** | Nằm gọn trong biên Relevance Protection `±10đ` |
| Số quán duy nhất được khám phá | `30 / 100` | **`85 / 100`** | **`+55 quán`** | Tăng gần gấp 3 lần số hàng quán có cơ hội xuất hiện |
| Vendor Coverage (`uniqueRec / uniqueEligible`) | `30.0%` | **`85.0%`** | **`+55.0 pp`** | Phủ rộng hơn rất nhiều tập ứng viên hợp lệ |
| Tỷ lệ quán hợp lệ chưa từng xuất hiện | `70.0%` | **`15.0%`** | **`-55.0 pp`** | Giảm mạnh tình trạng "quán chìm" |
| Chỉ số tập trung Gini (Impressions) | `0.7370` | **`0.4487`** | **`-0.2883`** | Giảm mạnh bất bình đẳng phân bổ lượt hiển thị |
| Thị phần hiển thị của Top 20% quán | `73.5%` | **`45.6%`** | **`-27.9 pp`** | Phá thế độc quyền Top-5 cố định của Baseline |
| Độ lệch chuẩn tỷ lệ cơ hội `σ(I/N)` | `0.4535` | **`0.2038`** | **`-0.2497`** | Phân bổ theo cơ hội đủ điều kiện cân bằng hơn |
| Số quán Cold Start được khám phá | `30` | **`85`** | **`+55`** | Quán mới có cơ hội thực tế mà không phá Relevance |

### Trade-off Analysis (Section 19)
- **Tác động lên Relevance:** Giảm trung bình `3.12/100` điểm (chỉ bằng ~31% biên bảo vệ 10 điểm cho phép), hoàn toàn chấp nhận được để đổi lấy `+55.0 pp` Vendor Coverage và `-0.2883` Gini.
- **Lý do còn 15/100 quán chưa xuất hiện trong 200 phiên:** Đây là những quán có điểm Relevance nằm ở các Band thấp hơn (chênh > 10 điểm so với nhóm đầu trong cùng nhu cầu) — chứng minh **Relevance Protection thực sự hoạt động**, không ép hiển thị quán kém phù hợp chỉ để đạt 100% đồng đều giả tạo.
- **Giới hạn mô phỏng:** Giả lập ấn tượng (`impression`) ở chế độ mô phỏng mặc định coi các card được chọn đều đạt ngưỡng nhìn `>=50% / >=1s`; ngoài thực tế trình duyệt, card ở vị trí #4–#5 có thể nhận ít `impression` hơn nếu người dùng không cuộn hết danh sách.

---

## 5. Ma trận kiểm định Acceptance Criteria (P3-01 → P3-27)

| ID | Tiêu chí | Trạng thái | Bằng chứng kiểm chứng |
|---|---|---|---|
| P3-01 | Fair Discovery tích hợp với Food Session Engine | **PASS** | `runFairFoodSession` tiêu thụ trực tiếp `runFoodSessionEngine`; `ResultsPage.tsx` chạy trực tiếp engine |
| P3-02 | Tập ứng viên không bị giới hạn sớm còn 5 | **PASS** | Unit test Scenario A/F + Browser `/results?cat=com&budget=50000&zone=ftu_d5_d2` ghi nhận `eligible_opportunity = 12` |
| P3-03 | Không vi phạm Hard Constraints | **PASS** | `0` vi phạm trong 200 phiên mô phỏng (Baseline & Fair) + unit test Scenario B/I |
| P3-04 | Relevance Protection hoạt động đúng | **PASS** | Unit test Scenario B (quán thấp >10đ không vượt mặt quán đầu dù `E` thấp hơn) + delta mô phỏng `-3.12đ <= 10đ` |
| P3-05 | Công thức fairness đúng đặc tả V3.0 (chờ PO khóa chính thức) | **PARTIAL** | Đúng 100% đặc tả `D05/D07` trong `docs/DECISIONS.md`; ghi `PARTIAL` trung thực vì `D03/D05/D06/D07/D11` vẫn ở trạng thái `DEFAULT (PENDING PO REVIEW)` |
| P3-06 | Exposure được định nghĩa rõ ràng | **PASS** | 6 loại sự kiện tách biệt trong `src/lib/exposure-manager.ts` |
| P3-07 | Không ghi nhận Exposure trùng | **PASS** | Unit test `exposure-manager.test.ts` + same-session idempotency test + Chromium reload (`23` → `23` sự kiện, 0 trùng) |
| P3-08 | Không ghi nhận Exposure sai thời điểm | **PASS** | Chromium chứng minh `impression = 0` khi card `<50%` viewport ở `scrollY=0`, tăng lên `1` chỉ sau khi cuộn `>=50%` & chờ `>=1000ms` |
| P3-09 | Food Session tối đa 5 quán khác nhau | **PASS** | `FOOD_SESSION_MAX_RESULTS = 5`, deduplicate Vendor ID, verified in unit + Chromium (`5` unique cards) |
| P3-10 | Không cố lấp đủ 5 kết quả | **PASS** | Unit test Scenario E (`0..4` ứng viên trả đúng `0..4`, không độn thêm) |
| P3-11 | Surprise Me chỉ trả 1 quán mỗi lượt | **PASS** | `runSurpriseMeReveal` + `SurprisePage.tsx` verified in unit + Chromium |
| P3-12 | Tối đa 2 reroll sau reveal ban đầu (tổng 3) | **PASS** | Unit test Scenario I (lượt 4 trả `limit_reached`) + Chromium (`3 / 3`, nút disabled, giữ nguyên sau reload) |
| P3-13 | Không lặp quán trong cùng phiên Surprise Me | **PASS** | Unit test + Chromium (`3/3` quán duy nhất trong lịch sử phiên) |
| P3-14 | Không tự nới lỏng điều kiện bắt buộc | **PASS** | Zero-result suggestions chỉ kích hoạt khi người dùng tự bấm chọn; không gợi ý bỏ `vegetarianOnly` |
| P3-15 | Xử lý đúng khi hết ứng viên | **PASS** | Unit test (pool 2 quán -> lượt 3 `exhausted`) + Chromium (`Chay + D5/D2`: 2/3 lượt, nút disabled `"Không còn quán khác khớp bộ lọc"`) |
| P3-16 | Xử lý đúng dữ liệu Exposure thiếu hoặc lỗi | **PASS** | Unit test `exposure-manager.test.ts` (NaN, âm, `I > N` tự chuẩn hóa an toàn & ghi log) |
| P3-17 | Cold Start được xử lý theo đặc tả | **PASS** | `N=0, I=0 → E=0.500` verified in Scenario C + `exposure-manager.test.ts` |
| P3-18 | Lý do đề xuất có căn cứ, không bịa đặt | **PASS** | Regex assertion chặn cụm từ cấm + xóa hoàn toàn telemetry nội bộ `E/N/I` khỏi card người dùng |
| P3-19 | Có kết quả Fairness Simulation | **PASS** | `src/lib/fairness-simulation.ts` tái lập 200 phiên (`seed=20261127`) |
| P3-20 | Có so sánh với baseline | **PASS** | Baseline Relevance-Only vs Fair Discovery V3.0 trên cùng dữ liệu & phân bố nhu cầu |
| P3-21 | Mức độ phù hợp không suy giảm vượt ngưỡng | **PASS** | Suy giảm trung bình `-3.12đ`, nhỏ hơn nhiều biên `10đ` |
| P3-22 | Không tuyên bố dữ liệu demo là dữ liệu thật | **PASS** | `PrototypeNoticeBanner` ghi rõ dữ liệu ứng viên demo + `localStorage` cục bộ |
| P3-23 | Không làm suy giảm Phase 2 | **PASS** | Toàn bộ 8 bộ test Phase 2 + 24 test nền tảng tiếp tục PASS (`41/41`) |
| P3-24 | Final Design Lock được bảo toàn | **PASS** | Zero edits tới `LandingPage.tsx`, `EditorialHero.tsx`, palette/type/motion; Regression 4 route `0px` overflow, `0` broken images |
| P3-25 | Có bằng chứng kiểm thử tự động và trình duyệt | **PASS** | `41/41` `node:test`, `vite build`, `tsc --noEmit`, 4 ảnh Chromium `r10b-*.png` + kiểm tra DOM/localStorage thực tế |
| P3-26 | Không còn lỗi P0/P1 thuộc phạm vi Phase 3 | **PASS** | Đã phát hiện & sửa dứt điểm lỗi re-rotation khi reload cùng `sessionId` trong vòng Chromium verification |
| P3-27 | Kiến trúc sẵn sàng chuyển giao Phase 4/5/6 | **PASS** | Tách sạch `VendorDataProvider` & `ExposureDataProvider` để thay adapter Supabase ở Phase 5/6 |

---

## 6. Tự đánh giá Rubric Phase 3 (Section 27 — Trung thực, không tự chấm 100/100)

| Tiêu chí | Điểm | Tối đa | Bằng chứng & Lý do trừ điểm trung thực |
|---|---:|---:|---|
| Tuân thủ Business Rules | 19 | 20 | 0 vi phạm Hard Constraints, giữ `APP_DATA_MODE=demo`, xóa badge/telemetry dễ hiểu nhầm. Trừ `1đ` vì các tham số `D03/D05/D06/D07/D11` vẫn chờ PO ký chốt chính thức. |
| Bảo vệ Relevance | 19 | 20 | Band 10 điểm & delta mô phỏng `-3.12đ`. Trừ `1đ` vì mô hình điểm Relevance `20/25/20/25/10` vẫn là baseline Phase 2 chờ PO khóa trọng số. |
| Chất lượng Fair Discovery Policy | 19 | 20 | V3.0 `E=(I+2)/(N+4)`, Cold Start `0.500`, SHA-256 rotation, same-session reload idempotency. Trừ `1đ` vì chưa có dữ liệu pilot thực tế ngoài đời để kiểm chứng độ nhạy `alpha/beta`. |
| Độ chính xác Exposure Tracking | 9 | 10 | 6 sự kiện tách biệt, D11 `IntersectionObserver` (`>=50% / >=1000ms`), 0 trùng sau reload. Trừ `1đ` vì mới lưu cục bộ `localStorage` (chưa đồng bộ liên thiết bị trước Phase 5/6). |
| Surprise Me & Reroll Management | 10 | 10 | 1+2 reroll, `150ms` chống double-click, không lặp, bền vững qua reload, xử lý cạn pool (<3 quán) chuẩn xác. |
| Fairness Simulation & Bằng chứng | 9 | 10 | 200 phiên tái lập, so sánh Baseline đầy đủ, Scenarios A–J đều có test độc lập. Trừ `1đ` vì mô phỏng dùng giả định `impression = selected` thay vì mô hình xác suất cuộn theo vị trí. |
| Tích hợp UI & UX | 5 | 5 | Bảo toàn Final Design Lock, 0 badge chưa duyệt, responsive mobile `360px` (`0px` overflow), 0 lỗi console/network. |
| Chất lượng kỹ thuật | 5 | 5 | `41/41` unit/integration tests PASS, `vite build` PASS, `tsc --noEmit` PASS, kiến trúc adapter sạch. |
| **Tổng tự đánh giá tham khảo** | **95** | **100** | *Lưu ý: Điểm tự kiểm không thay thế quyết định nghiệm thu chính thức của Product Owner.* |

---

## 7. Handoff & Dependency cho Phase 4 / 5 / 6

- **Phase 4 (Vendor Experience):** Giữ nguyên `VendorDataProvider` và chuẩn hóa lịch bán thực địa (`operatingHours`) để chuyển trạng thái lịch bán từ `unverified_missing` sang xác minh thực tế.
- **Phase 5 (Database & Admin):** Thay `createBinhThanhCandidateProvider` và `getDemoBrowserExposureProvider` bằng adapter Postgres/Supabase (bảng `exposure_events` + `vendor_exposure_aggregates` với ràng buộc `UNIQUE(session_id, mode, event_type, vendor_id)`).
- **Phase 6 (Analytics & Security):** Khai thác luồng `profile_view` và `direction_click` đã gắn sẵn trên `/results` và `/surprise`; bổ sung server-side rate limiting & anti-tampering cho API ghi nhận Exposure.
