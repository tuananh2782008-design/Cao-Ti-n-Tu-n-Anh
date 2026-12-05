# PHASE_6_SECURITY_AND_ACCEPTANCE_REPORT — GÓC ĂN NGON (V4.2 Gate 6)

**Ngày kiểm định:** 2026-12-01  
**Phạm vi:** Functional MVP Demo trên Local SQLite Backend (`APP_DATA_MODE=demo`, `ENABLE_REAL_PILOT=false`, `PILOT_KILL_SWITCH=false`). Remote Supabase & Real Pilot giữ nguyên trạng thái tạm hoãn/khóa (`Gate 5.1` vẫn chưa phê duyệt).

---

## 1. Báo Cáo Kiểm Thử Bảo Mật, Quyền Riêng Tư & Xuất Báo Cáo (Section 65)

Toàn bộ kiểm thử bảo mật được kiểm chứng tự động trong `server/phase6-analytics.test.ts` và trực tiếp trên Chromium:

1. **RBAC 6 Vai Trò (`/api/admin/analytics/*`):**
   - Người dùng ẩn danh (`no Bearer token`): nhận **`401 Unauthorized`** trên toàn bộ endpoint dashboard, thí nghiệm, nghiên cứu UX và xuất CSV.
   - Vai trò `viewer` / `moderator` / `verifier`: được xem dashboard (`200`), bị chặn **`403 Forbidden`** khi chạy thí nghiệm Fair Discovery Lab, thêm/rút dữ liệu UX Research hoặc xuất CSV.
   - Vai trò `editor`: được xem dashboard, chạy Lab, quản lý UX Research, xuất CSV; bị chặn **`403`** với hành động dọn dữ liệu retention (`owner`/`admin`).
   - Toàn bộ phản hồi `/api/admin/analytics/*` trả về `Cache-Control: no-store`.
2. **Bảo Vệ Dữ Liệu Riêng Tư (D12 / D18 / Anti-PII):**
   - Bộ lọc `sanitizeEventMetadata` trong `src/lib/analytics-registry.ts` từ chối hoặc loại bỏ mọi khóa nhạy cảm (`email`, `phone`, `password`, `token`, `cookie`, `ip`, `lat`, `lng`, `coords`, `userLocation`, `address`, `user_agent`) và chặn chuỗi có định dạng email/SĐT/JWT.
   - Kiểm tra trực tiếp trên Chromium (`sessionStorage`, `localStorage`, Network payload, Production `dist/assets/`): **`0`** rò rỉ token, **`0`** rò rỉ Candidate DB, **`0`** rò rỉ tọa độ GPS cá nhân, **`0`** secret trong bundle.
3. **Chống CSV Formula Injection (`server/analytics-csv.ts`):**
   - Mọi ô bắt đầu bằng `=`, `+`, `-`, `@`, `\t`, `\r` được chèn tiền tố `'` an toàn (ví dụ `=CMD|'/C calc'!A0` → `'=CMD|'/C calc'!A0`), trong khi **bảo toàn nguyên vẹn số âm hợp lệ** như `-12.5` hoặc `-2.58` để Excel/Sheets đọc đúng dữ liệu định lượng.
   - Đầu tệp luôn có **UTF-8 BOM** (`0xEF 0xBB 0xBF`, kiểm định bằng byte thô `arrayBuffer()` trong test) để mở tiếng Việt có dấu chính xác trên Microsoft Excel.
4. **Tính Bất Biến & Cách Ly Báo Cáo Cộng Đồng:**
   - `audit_logs` được bảo vệ bằng trigger SQLite chặn `UPDATE` và `DELETE` ở tầng database engine.
   - `community_reports` tiếp tục nằm trong hàng đợi kiểm duyệt nội bộ, không tự động sửa đổi hồ sơ hay hiển thị điểm vệ sinh công khai.
5. **Chính Sách Lưu Giữ Dữ Liệu (Retention Policy):**
   - Hỗ trợ công cụ dọn dữ liệu quá hạn theo ngưỡng ngày (`POST /api/admin/analytics/retention/purge`, mặc định `90` ngày cho raw events trong phạm vi Demo), ghi nhật ký kiểm toán đầy đủ và không bao giờ xóa bảng `candidate_vendors` hay `audit_logs`.

---

## 2. Hiệu Năng, Code-Splitting, Responsive QA & Backup/Recovery (Sections 70–72)

### 2.1. Đóng Gói Production & Code-Splitting (Đóng P2 từ G5D)
- `AdminAnalyticsWorkspace` được tách tải lười bằng `React.lazy()` trong `src/pages/AdminDashboardPage.tsx`.
- Kết quả build production (`dist/assets/`):
  - Chunk `AdminAnalyticsWorkspace-*.js` tách riêng **`183 KB`** (người dùng công khai tải **`0 KB`** mã Analytics Dashboard).
  - Kiểm tra quét chuỗi trên `dist/assets/`: **`0`** chuỗi Candidate DB (`bt-001`..`bt-127`, tên quán nội bộ), **`0`** OSM extract, **`0`** secret.

### 2.2. Độ Trễ API & Thí Nghiệm (Đo Trực Tiếp)
- `GET /api/admin/analytics/dashboard`: **`4.44 ms – 15.15 ms`** trên Local SQLite.
- `scripts/run-fair-discovery-experiment.ts`:
  - `100` phiên (127 quán): `265.52 ms`
  - `500` phiên Flagship (127 quán): `967.85 ms`
  - `1,000` phiên (127 quán): `2,004.48 ms`
  - `500` phiên `position_decay_model` (127 quán): `888.93 ms`
  - `500` phiên Surprise Me (127 quán): `574.48 ms`
  - `500` phiên Public Demo (18 quán): `297.57 ms`

### 2.3. Kiểm Định Trình Duyệt Thực Tế (Chromium Round 1 → Critique → Fix → Round 2)
- Kiểm tra công khai end-to-end: `/` → `/food-session` → `/results` (xác minh `IntersectionObserver` kích hoạt D11 `recommendation_impression` sau `>=1000ms` + reload không đếm trùng) → `/surprise` → `/explore` → **`0` lỗi console**, **`0` request lỗi**.
- Kiểm tra Admin Analytics toàn bộ 9 sub-tabs (`1. Tổng quan` → `9. Toàn vẹn & CSV`), Chế độ Trình Chiếu Demo và 6 kích thước màn hình (`1440`, `1280`, `1024`, `768`, `390`, `360px`): **`0` lỗi console**, **`0px` tràn ngang toàn trang**.
- **Bằng chứng ảnh chụp thực tế (Round 2 sau khi sửa 4 lỗi giao diện/hiển thị phát hiện ở Round 1):**
  - `.playwright-cli/p6-r2-presentation-cards.png`
  - `.playwright-cli/p6-r2-fairlab.png`
  - `.playwright-cli/p6-r2-social.png`

### 2.4. Backup & Recovery (SQLite Checkpoint)
- Đã tái tạo sạch `data/.local_backend/goc_an_ngon_phase5.sqlite` (`adminCount: 0`, `127` Candidate DB, `55` pin OSM, `0` Published DB, `0` sự kiện QA người thật, `6` thí nghiệm E1).
- Tạo và kiểm chứng khôi phục độc lập bản sao lưu `VACUUM INTO`:
  - Tệp: `data/.local_backend/backups/checkpoint_phase6_verified.sqlite` (`626,688 bytes`)
  - SHA-256: `1054250202413ae5f9b56d7eb24d081203186880f4d2174e84d573502595481d`
  - Kiểm định khôi phục sang `/tmp`: `PRAGMA integrity_check = ok`, `127` ứng viên, `6` thí nghiệm nguyên vẹn.
- *Giới hạn môi trường trung thực:* Hệ thống chạy trên Local SQLite trong container Demo; **không tuyên bố đã có persistent cloud storage** — cần duy trì snapshot `VACUUM INTO` hoặc chuyển sang DB quản lý nếu triển khai dài hạn.

---

## 3. Sổ Đăng Ký Lỗi Phát Hiện & Đã Khắc Phục Trong Phase 6 (Defect Register)

| Mã lỗi | Mức độ | Mô tả & Nguyên nhân gốc | Khắc phục & Tái kiểm định | Trạng thái |
| :-: | :-: | :--- | :--- | :-: |
| `DEF-P6-01` | P1 | 16 điểm gọi `trackAnalyticsEvent` phía frontend gửi các khóa ngữ cảnh không PII (như `route_path`, `category`, `step_number`) chưa có trong allowlist của `ANALYTICS_EVENT_REGISTRY`, gây HTTP `400` ở Chromium Round 1 | Rà soát toàn bộ 8 file frontend bằng script tự động, bổ sung đầy đủ khóa phi-PII hợp lệ vào `src/lib/analytics-registry.ts`, xác minh `METADATA_AUDIT_BAD_COUNT = 0` và `0` request lỗi ở Chromium | **CLOSED** |
| `DEF-P6-02` | P1 | `server/analytics-repository.ts` đọc sai tên trường từ `getLocationCoverageSummary()`, làm Presentation View hiển thị `0` pin OSM và `0/127` Google Maps | Chuẩn hóa `liveLocationCoverage` đọc trực tiếp `mapReferenceMarkerCount` (`55`), `uniqueMapCoordCount` (`30`), `directAddressOrCoordDirectionCount + landmarkDirectionCount` (`122`), `searchOnlyCount` (`5`); xác minh live Round 2 | **CLOSED** |
| `DEF-P6-03` | P2 | Presentation View, Fair Discovery Lab và `KPI-05` mặc định chọn thí nghiệm đầu danh sách (`public_demo_18`) thay vì thí nghiệm Flagship `500` phiên `127` quán | Ưu tiên chọn đúng thí nghiệm Flagship `internal_preview_127` / `food_session` / `500` phiên / `full_card_visibility`; xác minh Round 2 hiển thị `68.18% vs 34.09%` | **CLOSED** |
| `DEF-P6-04` | P2 | `SocialImpactResearchPanel.tsx` dùng `row.level` (undefined) thay vì `row.code` cho React `key` của thang `E0–E5`, gây cảnh báo console | Sửa sang `key={code}` + ánh xạ chuẩn `vietnameseTitle`/`description`; Round 2 xác nhận `0` cảnh báo/lỗi console | **CLOSED** |
| `DEF-P6-05` | P2 | Biểu đồ `ComparisonGroupedBars` gắn hậu tố `%` cho cả chỉ số `Mean Relevance` (`/100`) và `Jain Index` (`đ`) | Bổ sung thuộc tính `unit` riêng theo từng dòng (`%`, ` đ`, ` /100`) trong `AnalyticsCharts.tsx`; xác minh Round 2 | **CLOSED** |
| `DEF-P6-06` | P1 | Kiểm tra `tsc --noEmit` phát hiện lệch thuộc tính kiểu (`place.categoryId` thay vì `place.categories[0]`, `MetricDefinition.nameVi` thay vì `vietnameseLabel`, kịch bản `banh_mi_xoi` ngoài taxonomy L1 trong `fair-discovery-lab.ts`, kiểu `KPI-05`) | Chuẩn hóa đầy đủ 8 file, thay `banh_mi_xoi` bằng `an_vat`, tái chạy toàn bộ 6 thí nghiệm + `89/89` test + `tsc --noEmit` đạt `0` lỗi | **CLOSED** |

---

## 4. Ma Trận Nghiệm Thu Gate 6 (`G6-01` – `G6-45`)

| ID | Tiêu chí | Kết quả mong đợi | Kết quả thực tế | Bằng chứng | Môi trường | Trạng thái | Giới hạn còn lại |
| :-: | :--- | :--- | :--- | :--- | :--- | :-: | :--- |
| `G6-01` | G5D được phê duyệt hợp lệ | PO phê duyệt bằng văn bản | **ĐÃ PHÊ DUYỆT CHÍNH THỨC (`D41`, 2026-12-01):** Product Owner đã ký phê duyệt đồng thời G5D Final Demo Acceptance V4.1 (`97.5/100`, `0 P0/P1`) và Gate 6 V4.2 trong phạm vi Functional MVP Demo cùng toàn bộ 7 giới hạn đã báo cáo | `docs/DECISIONS.md` (`D41`), `docs/GATE_5D_FINAL_ACCEPTANCE_REPORT.md` | Demo SQLite | **PASS** | Chấp nhận các giới hạn Demo đã ghi nhận tại `D41` |
| `G6-02` | Baseline & checkpoint bảo toàn | 127 Candidate, 0 Published, có backup xác minh | Bảo toàn `127` Candidate (`126+1`), `55` OSM, `0` Published; backup `checkpoint_phase6_verified.sqlite` đã test restore | SQLite verify + SHA-256 `10542502...` | Local SQLite | **PASS** | Local disk container (chưa cloud persistent) |
| `G6-03` | Event Registry rõ ràng | Danh mục event + schema + allowlist | `42` events, schema `6.0.0`, allowlist & PII scrubber; `0` lỗi metadata trên 8 file UI | `src/lib/analytics-registry.ts`, `docs/ANALYTICS_SPEC_AND_REGISTRY.md` | Static + Runtime | **PASS** | Không |
| `G6-04` | Event persistence trên SQLite | Lưu bền vững 5 bảng Phase 6 | 5 bảng mới + index hoạt động ổn định, vượt qua test ghi/đọc/restart | `server/db-store.ts`, `phase6-analytics.test.ts` | Local SQLite | **PASS** | Phụ thuộc disk container Demo |
| `G6-05` | Catalog modes phân tách | Tách `public_demo`, `internal_preview`, `real_pilot` | Tách ở cả tầng DB, API query filter và Dashboard selector | `analytics-repository.ts`, `phase6-analytics.test.ts` | Local SQLite | **PASS** | `real_pilot` = 0 bản ghi (đang khóa) |
| `G6-06` | Event origins phân tách | Tách `real_user`, `staff_test`, `ux_test`, `synthetic_simulation`, `automated_test` | Mặc định Dashboard chỉ tổng hợp `real_user`; test xác minh không trộn nguồn | `analytics-repository.ts`, `phase6-analytics.test.ts` | Local SQLite | **PASS** | Không |
| `G6-07` | Eligibility & Generation tách riêng | Ghi riêng `N`, generated, và `I` | 3 event riêng biệt (`recommendation_eligible_pool_recorded`, `recommendation_generated`, `recommendation_impression`) | `ResultsPage.tsx`, `ImpressionTracker.tsx`, test | Browser + API | **PASS** | Không |
| `G6-08` | Actual Impression đúng D11 | `>=50%`, `>=1000ms`, `tab_active` | Client đo dwell liên tục + `visibilitychange`; server chặn `400` nếu thiếu điều kiện | `ImpressionTracker.tsx`, `analytics-repository.ts`, Chromium QA | Browser + API | **PASS** | Không |
| `G6-09` | Refresh & retry không đếm trùng | Idempotency theo `(session, vendor)` | Ràng buộc `UNIQUE(idempotency_key)` + `UNIQUE(event_id)` + test reload Chromium | `db-store.ts`, `phase6-analytics.test.ts`, Chromium | Browser + SQLite | **PASS** | Không |
| `G6-10` | Concurrent requests bảo toàn | Không hỏng dữ liệu hoặc đếm lặp khi gửi song song | Đã test 20 request đồng thời với cùng idempotency key → chỉ ghi đúng 1 bản ghi | `phase6-analytics.test.ts` (Case 66) | Local SQLite | **PASS** | SQLite single-writer lock ở tải Demo |
| `G6-11` | N/I đối soát, I không vượt N | Bắt bất biến `I <= N`, không clamp giả | Báo cờ `DATA_INTEGRITY_ERROR` khi `I > N` thay vì ẩn lỗi; đối soát khớp SQLite = API = CSV | `analytics-metrics.ts`, `phase6-analytics.test.ts` | Unit + API | **PASS** | Không |
| `G6-12` | Metric Dictionary hoàn chỉnh | Đầy đủ công thức, mẫu số, zero-denom `N/A` | Đủ `M01`–`M24` chuẩn hóa trong code & docs; mẫu số `0` trả `null`/`N/A` | `analytics-metrics.ts`, `docs/ANALYTICS_SPEC_AND_REGISTRY.md` | Unit + Docs | **PASS** | Không |
| `G6-13` | Dashboard lấy dữ liệu thực tế | Không hard-code số liệu | 100% KPI & bảng đọc live từ SQLite (`liveLocationCoverage`, events, experiments, research) | `AdminAnalyticsWorkspace.tsx`, Round 2 screenshots | Browser + API | **PASS** | Không |
| `G6-14` | Global Filters chính xác | Lọc theo `dateRange`, `catalogMode`, `eventOrigin`, `deviceClass` | Đã kiểm chứng API & UI thay đổi số liệu chính xác theo bộ lọc | `analytics-repository.ts`, `phase6-analytics.test.ts` | Browser + API | **PASS** | Không |
| `G6-15` | Food Session Analytics chính xác | Funnel, Median/IQR, Zero-Result, Back rate | Kiểm chứng đối soát thủ công khớp 100% SQLite = Repository = API = CSV | `phase6-analytics.test.ts` (Section 67) | Unit + API | **PASS** | Chưa có phiên sinh viên thật (Phase 7) |
| `G6-16` | Surprise Me Analytics chính xác | Reveal/session, Reroll rate, Exhausted rate | Tích hợp instrumentation & panel số liệu riêng biệt | `SurprisePage.tsx`, `analytics-repository.ts` | Browser + API | **PASS** | Chưa có phiên sinh viên thật (Phase 7) |
| `G6-17` | Map & Navigation Analytics chính xác | Live coverage + marker/fallback/directions tracking | Đọc live `127`, `55` OSM (`30` coords), `122/127` Maps + `5` search-only + event tracking | `ExplorePage.tsx`, `analytics-repository.ts`, Round 2 | Browser + API | **PASS** | Không |
| `G6-18` | Search, Directions, Visit, Purchase tách biệt | Không gộp click Maps thành lượt ghé/mua | Tách 4 chỉ số độc lập + ghi chú cảnh báo trực tiếp trên Dashboard & Docs | `SocialImpactResearchPanel.tsx`, `analytics-metrics.ts` | UI + Code | **PASS** | Không |
| `G6-19` | Funnel dùng cohort & mẫu số chuẩn | Cohort theo `journey_id`, không vượt 100% | Tính theo tập `journey_id` duy nhất; mẫu số 0 trả `N/A` | `analytics-repository.ts`, `phase6-analytics.test.ts` | Unit + API | **PASS** | Không |
| `G6-20` | Công thức Fair Discovery bảo toàn | Giữ nguyên `E=(I+2)/(N+4)`, band 10đ, cap 5, `w=0.2+0.8F` | 85/85 test cũ (gồm Parity oracle) + 4 suite Phase 6 đều PASS | `src/lib/*.test.ts`, `server/*.test.ts` | Unit + Sim | **PASS** | Không |
| `G6-21` | Relevance Protection bảo toàn | Giữ điểm liên quan trong biên 10 điểm | Flagship 500 phiên: `85.80 → 83.40` (`-2.40 / 100`) | `scripts/run-fair-discovery-experiment.ts` | E1 Simulation | **PASS** | Mức bằng chứng E1 |
| `G6-22` | Counterfactual Baseline hợp lý | Có Relevance-only Baseline A & Sensitivity Baseline | So sánh cả 3 cơ chế (A, Sensitivity, Fair B) + 2 mô hình hiển thị (`full_card`, `position_decay`) | `server/fair-discovery-lab.ts`, `docs/FAIR_DISCOVERY_EVALUATION.md` | E1 Simulation | **PASS** | Mức bằng chứng E1 |
| `G6-23` | Simulation tái lập được | Cùng seed cho kết quả khớp tuyệt đối | Seed `20261201` chạy lặp xác nhận khớp từng chữ số thập phân | `phase6-analytics.test.ts` (Section 68) | Automated Test | **PASS** | Không |
| `G6-24` | Simulation không nhiễm exposure ledger | `0` bản ghi vào `analytics_events`/`exposure_events` | Verified `analyticsEventsDelta = 0`, `exposureEventsDelta = 0` sau 6 thí nghiệm | CLI script + `phase6-analytics.test.ts` | Local SQLite | **PASS** | Không |
| `G6-25` | Fairness Metrics có sample size & định nghĩa | Hiển thị `n`, Coverage, Gini, Jain, Top-K, Cold-Start | Đầy đủ công thức, `n`, nhãn `E1 Simulation` trên UI & Docs | `FairDiscoveryLabPanel.tsx`, `docs/FAIR_DISCOVERY_EVALUATION.md` | UI + Unit | **PASS** | Không |
| `G6-26` | Không có Hard Constraint Violation | `0` vi phạm HC & `0` lặp quán | `0` HC violations và `0` repeat violations trên toàn bộ 3,100 phiên mô phỏng | CLI script + `phase6-analytics.test.ts` | E1 Simulation | **PASS** | Không |
| `G6-27` | Social Impact Framework hoàn chỉnh | Logic Model + Evidence Ladder `E0`–`E5` | Hoàn thiện trên giao diện Admin Tab 6 và tài liệu `SOCIAL_IMPACT_AND_USER_RESEARCH.md` | `SocialImpactResearchPanel.tsx`, Docs | UI + Docs | **PASS** | Empirical E2–E4 chờ Phase 7 / Pilot |
| `G6-28` | User Research Protocol dùng được | AB/BA, 10 kịch bản, CRUD, CSV import, withdrawal | Đã tích hợp hoàn chỉnh & kiểm thử tự động thêm/nhập CSV/thu hồi đồng thuận | `analytics-routes.ts`, `SocialImpactResearchPanel.tsx`, test | API + UI | **PASS** | Chưa thu thập sinh viên thật (Phase 7) |
| `G6-29` | Feedback tự nguyện đúng nguyên tắc | Ẩn danh, D18 riêng tư, không chấm sao công khai | `VendorDialogs.tsx` gửi `/api/analytics/feedback`, lọc PII, không tạo leaderboard | `VendorDialogs.tsx`, `analytics-routes.ts` | UI + API | **PASS** | Không |
| `G6-30` | KPI Targets và Actual Results tách biệt | Bảng đối soát mục tiêu gốc vs thực tế | Hiển thị 9 KPI (`KPI-01`..`KPI-09`) với cột Target/Actual/Gap/Evidence/Limitation | `AdminAnalyticsWorkspace.tsx`, `SOCIAL_IMPACT_AND_USER_RESEARCH.md` | UI + API | **PASS** | Không |
| `G6-31` | Không tạo claim tác động xã hội giả | Không fabricated metrics, ghi `NOT MEASURED` / `DEFERRED` | Đã xác minh DB sạch `0` human events, `0` research rows, `0` fake visits/revenue | SQLite audit + Round 2 screenshots | Toàn hệ thống | **PASS** | Không |
| `G6-32` | Analytics RBAC hoạt động | 401 ẩn danh, 403 vượt quyền, 200 đúng vai trò | Kiểm chứng tự động toàn bộ 6 vai trò trên các endpoint Analytics | `phase6-analytics.test.ts` (Section 65) | Express API | **PASS** | Không |
| `G6-33` | Candidate Database Isolation bảo toàn | `0` Candidate DB trong `dist/` & Public Demo | Xác minh `0` chuỗi Candidate DB trong `dist/assets/`, Public Demo chỉ có `18` quán | Production bundle scan + test | Build + Runtime | **PASS** | Không |
| `G6-34` | Community Reports được bảo vệ | Không tự sửa quán, giữ riêng tư & kiểm duyệt | Giữ nguyên quy trình Phase 5 + tách biệt báo cáo cộng đồng khỏi KPI sao | `api-routes.ts`, `phase5-backend.test.ts` | Local SQLite | **PASS** | Không |
| `G6-35` | CSV Export an toàn | UTF-8 BOM, RFC-4180, chống Formula Injection, giữ số âm | Kiểm chứng byte BOM `[0xEF,0xBB,0xBF]`, escape `=CMD`, bảo toàn `-12.5` | `server/analytics-csv.ts`, `phase6-analytics.test.ts` | Unit + API | **PASS** | Không |
| `G6-36` | Không rò rỉ secret hoặc PII | 0 secret, 0 GPS, 0 token/PII trong storage & logs | Đã kiểm chứng scrubber metadata, Chromium storage, và production `dist/` | `analytics-registry.ts`, Chromium QA, bundle scan | Build + Browser | **PASS** | Không |
| `G6-37` | Privacy & retention policy được ghi nhận | Công bố rõ D12/retention + nút purge có audit | Ghi nhận trong docs, UI Integrity Tab & endpoint `/retention/purge` | `DataQualityExportPanel.tsx`, Docs | UI + API | **PASS** | Không |
| `G6-38` | Responsive Dashboard đạt yêu cầu | 6 viewport `1440/1280/1024/768/390/360px`, 0 tràn ngang | Kiểm chứng Chromium đủ 6 viewport + 3 ảnh chụp Round 2 | Playwright Chromium QA | Browser | **PASS** | Không |
| `G6-39` | Performance phù hợp Demo | Lazy chunk, API nhanh, simulation ~1s (500 phiên) | `AdminAnalyticsWorkspace` tách chunk `183 KB`, API `4.44–15.15 ms`, 500-session `967.85 ms` | Vite build + Browser + CLI | Production Build | **PASS** | Không |
| `G6-40` | Full Product Regression đạt yêu cầu | Không hỏng tính năng Phase 1–5 | `89/89` automated tests PASS (85 cũ + 4 mới) + Public E2E Chromium PASS | `tsx --test` + Chromium | Full Stack | **PASS** | Không |
| `G6-41` | Build và TypeScript Check PASS | `compile_applet` & `lint_applet` PASS | Cả Vite production build và TypeScript check (`tsc --noEmit`) đều PASS `0` lỗi | `compile_applet` + `lint_applet` | Build System | **PASS** | Không có cấu hình ESLint độc lập (dùng `tsc --noEmit` theo `package.json`) |
| `G6-42` | Không yêu cầu Supabase | Vận hành 100% trên Local SQLite Demo | Không gọi hay kiểm toán Supabase; giữ nguyên migration `0001–0008` tương thích | `server/db-store.ts`, `0008_*.sql` | Local SQLite | **PASS** | Gate 5.1 Remote Supabase vẫn chưa phê duyệt |
| `G6-43` | Real Pilot tiếp tục khóa | `APP_DATA_MODE=demo`, `ENABLE_REAL_PILOT=false`, `0` published | Đã xác minh config & SQLite live: `0` Published DB, `0` `field_verified` | Live SQLite audit + `/api/health` | Runtime | **PASS** | Không |
| `G6-44` | Không còn P0/P1 trong Phase 6 | 0 P0, 0 P1 mở | Toàn bộ 6 lỗi phát hiện nội bộ (`DEF-P6-01..06`) đã đóng và kiểm thử hồi quy | Defect Register | Toàn hệ thống | **PASS** | Không |
| `G6-45` | Có đầy đủ tài liệu bàn giao Phase 7 | Đủ bộ docs Phase 6 + Evidence Pack + Handoff | Hoàn thành 4 tài liệu Phase 6 + cập nhật 5 tài liệu sống (`DATABASE_SCHEMA`, `ACCEPTANCE_CRITERIA`, `IMPLEMENTATION_PLAN`, `DECISIONS`, `CHANGELOG`) | `/docs/*` + root docs | Repository | **PASS** | Không |

**Tổng hợp ma trận G6 (`45` tiêu chí):** **`45 / 45 PASS` · `0 PARTIAL` · `0 FAIL` · `0 BLOCKED` · `0 P0/P1`** *(đã đóng `G6-01` sau khi Product Owner chính thức phê duyệt theo `D41`; không tự chuyển bất kỳ tiêu chí chưa kiểm chứng nào thuộc G5D/AC sang PASS).*

---

## 5. Phê Duyệt Chính Thức, Checkpoint Cuối Phase 6 & Bàn Giao Phase 7 (`D41`)

### 5.1. Phê duyệt chính thức từ Product Owner (`D41` — 2026-12-01)
- **Phê duyệt:** **G5D Final Demo Acceptance V4.1** và **Gate 6 Analytics & Social Impact V4.2** trong phạm vi **Functional MVP Demo phục vụ môn học Vibe Coding**.
- **7 giới hạn được Product Owner chính thức chấp nhận:** (1) Remote Supabase tiếp tục hoãn; (2) Gate 5.1 gốc chưa phê duyệt; (3) Real Pilot chưa kích hoạt; (4) Chưa có dữ liệu nghiên cứu UX trên sinh viên thật; (5) Fair Discovery Experiment là bằng chứng mô phỏng `E1`; (6) Dữ liệu vị trí trực tuyến không đồng nghĩa xác minh thực địa; (7) Các KPI chưa đo giữ nguyên `NOT MEASURED` hoặc `DEFERRED`.
- **Checkpoint cuối Phase 6 (`CHECKPOINT-P6-GATE6-20261201`):**
  - Tài liệu khóa bàn giao: `docs/PHASE_6_HANDOFF_CHECKPOINT.md`.
  - Bản sao lưu SQLite `VACUUM INTO` cuối cùng đã kiểm chứng khôi phục độc lập: `data/.local_backend/backups/checkpoint_phase6_approved_final.sqlite` (`626,688 bytes`, SHA-256 `13e4b7fb112abc62d153982a0df64499d1e71ba4cd6e87045651522bfd8b40d5`, `PRAGMA integrity_check = ok`).

### 5.2. Đầu vào sẵn sàng cho Phase 7 (Phạm vi Phase 1–6 đã khóa)
- Bản Demo ổn định (`89/89` tests PASS, `vite build` & `tsc --noEmit` PASS, lazy-split Analytics chunk `183 KB`).
- Hệ thống Product Analytics 42 sự kiện đang bật trên SQLite (`adminCount = 0` sẵn sàng PO tạo tài khoản Owner sạch).
- 6 bộ kết quả Counterfactual Fair Discovery Lab (`E1`, seed `20261201`) đã nạp sẵn trong SQLite.
- Giao thức & công cụ quản lý nghiên cứu UX AB/BA (thêm/import CSV/rút đồng thuận) và Chế độ Trình Chiếu Demo (Presentation View) sẵn sàng.

### 5.3. Công việc còn lại chuyển sang Phase 7 (chưa thực hiện)
1. Thực hiện **Human UX Testing** thực tế với `15–30` sinh viên theo giao thức AB/BA để thu thập dữ liệu `E2` (`KPI-01`–`KPI-04`) và phản hồi tự nguyện `E3`.
2. Kiểm định trực tiếp liên kết **Google Maps** trên điện thoại thực tế (iOS/Android) quanh khu vực FTU Cơ sở II / Bình Thạnh.
3. **Product Owner Manual QA** toàn bộ hành trình Public Demo, Internal Preview (`127` quán) và Admin Analytics Dashboard.
4. Chuẩn bị triển khai bản Demo, kịch bản **Demo Rehearsal**, slide trình bày từ Presentation Evidence Pack và hoàn thiện hồ sơ nộp môn học.

**Trạng thái chính thức sau phê duyệt Product Owner (`D41`):** **`G6 — OFFICIALLY APPROVED (DEMO SCOPE)` · `PHASE 7 READY`** *(Khóa toàn bộ phạm vi tính năng Phase 1–6; không bổ sung tính năng mới cho đến khi nhận Master Prompt Phase 7).*
