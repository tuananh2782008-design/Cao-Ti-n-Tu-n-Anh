# ACCEPTANCE_CRITERIA — GÓC ĂN NGON V3.0

Status Legend: `PASS (Demo)` = executed and verified in `APP_DATA_MODE=demo` with `data/demo/` fixtures | `PARTIAL` = client/logic verified in demo mode, pending real Supabase persistence | `NOT RUN` = requires real Supabase / backend phase | `BLOCKED` = requires human fieldwork gate.

| ID | Scope | Phase Target | Current Status | Notes |
| :--- | :--- | :--- | :--- | :--- |
| AC01 | Landing page, 3 CTAs, keyboard nav, back-preserved Food Session | Phase 0 / 1 / 2 | PASS (Demo) | Verified on 1440px & 390px; draft state preserved across Back/Next & reload |
| AC02 | Hard filters, 0–5 unique vendors, exact item price, no silent relaxation | Phase 2 | PASS (Demo) | Verified by TS `node:test` (TC01–TC12), Python oracle (20/20), and browser E2E |
| AC03 | Visibility gates (paused `v09`, expired, revoked consent `v10` excluded everywhere) | Phase 0 / 5 | PARTIAL | Verified in demo repo, discovery engine, and `/vendors/demo-v09|v10` 404 gate; DB/RLS pending real DB |
| AC04 | Fair Discovery formula `E=(I+2)/(N+4)`, 10-pt bands, deterministic SHA-256 ties | Phase 3 | PASS (Demo) | Exact parity with `tests/reference_engine.py` across TC01–TC12; persistent global ledger pending DB |
| AC05 | Surprise Me weighted RNG `0.2+0.8*(1-E)`, max 3 unique reveals, no repeats | Phase 3 | PASS (Demo) | Verified by unit tests and browser E2E (3/3 reveals + disabled reroll + sessionStorage persistence) |
| AC06 | Overnight schedules, `Asia/Ho_Chi_Minh`, predicted vs confirmed labels | Phase 2 / 4 | PASS (Demo) | Half-open `[start, end)` & overnight wrap unit tested; UI distinguishes `"Dự kiến đang bán theo lịch"` |
| AC07 | Separate eligible/generated/impression events, idempotent server ledger | Phase 6 | NOT RUN | Disclosed as non-persistent in demo mode; requires real Supabase DB |
| AC08 | Explore map/list sync, schematic demo map (D14), list fallback | Phase 4 | PASS (Demo) | Synchronized `SchematicDemoMap`, time-slot filter, and list-only fallback verified in browser |
| AC09 | Vendor profile approved content, field provenance, D14 live-only directions | Phase 4 | PASS (Demo) | Verified provenance table, ingredient/cross-contact notes, and disabled live directions in demo |
| AC10 | No hygiene score, private report urgent 115 medical guidance | Phase 4 / 6 | PARTIAL | Accessible `ReportDialog` with urgent 115 guidance verified in browser; server suppression & queue pending DB |
| AC11 | Unknown ingredients / cross-contact fail closed on allergy exclusions (BR13) | Phase 2 | PASS (Demo) | Verified in TS unit tests (`v04` fail-closed), Python oracle, and Food Session step 4 |
| AC12 | Admin server auth, RLS, private evidence storage | Phase 5 | PARTIAL | `/admin` strictly locked (401/403, no mock bypass); `env-config` fails closed in production without Supabase keys |
| AC13 | Visible demo label on all screens, no live directions or pilot metrics | Phase 0 | PASS (Demo) | Verified across all routes + explicit `PrototypeNoticeBanner` non-persistence disclosures |
| AC14 | Analytics categories, de-identified CSV, no fake sales claims | Phase 6 | NOT RUN | Disclosed as non-persistent in demo mode; requires real Supabase DB |
| AC15 | Mobile 390 & desktop 1440, contrast, focus, reduced motion, zero overflow | Phase 0 / 1 | PASS (Demo) | Verified 0 console errors & 0 horizontal overflow on desktop & mobile |
| AC16 | Operational pilot gates G1/G2, 10 real consenting profiles | Human Gate | BLOCKED | Requires real fieldwork (`ENABLE_REAL_PILOT=false`) |
| AC17 | Full build, lint, typecheck, unit, integration, E2E, staging sign-off | Phase 7 | PARTIAL | Local build, `tsc --noEmit`, `85/85` TS/backend tests & browser E2E pass (no standalone ESLint yet); remote staging DB & G2 pilot sign-off deferred per `D38`/`D39` |

---

## V4.0 → V4.1 G5D Final Acceptance Criteria (`DM-01` – `DM-23` & `G5D-01` – `G5D-30`, `D38` / `D39`)

- **Phạm vi:** Functional MVP Demo trên SQLite Local Backend (`APP_DATA_MODE=demo`, `ENABLE_REAL_PILOT=false`, `PILOT_KILL_SWITCH=false`); **Gate 5.1 Remote Supabase giữ nguyên trạng thái chưa phê duyệt** (`LOCAL BACKEND READY — REMOTE SUPABASE BLOCKED`).
- **Kết quả kiểm định độc lập G5D V4.1:**
  - Đã phát hiện và khắc phục triệt để **5 lỗi P0/P1** (`DEF-G5D-01` – `DEF-G5D-05`), nâng bộ kiểm thử lên **`85/85` PASS**.
  - Tái kiểm toán **`23/23` tiêu chí `DM-01` – `DM-23` đạt `PASS`** (hiệu chỉnh trung thực từ `56` → **`55` pin OSM** trên `30` tọa độ duy nhất / `9` mốc dùng chung sau khi loại 2 khớp sai quận Phú Nhuận & Gò Vấp).
  - Ma trận **`G5D-01` – `G5D-30`:** **`28 PASS` · `2 PARTIAL` (P2: chưa cài ESLint riêng & bundle JS chưa lazy-split) · `0 FAIL` · `0 P0/P1`** — Điểm độc lập **`97.5 / 100`** — xem chi tiết tại [`docs/GATE_5D_FINAL_ACCEPTANCE_REPORT.md`](./docs/GATE_5D_FINAL_ACCEPTANCE_REPORT.md) và [`docs/LOCATION_MATCH_REPORT.md`](./docs/LOCATION_MATCH_REPORT.md).
- **Trạng thái cổng nghiệm thu:** **`G5D — OFFICIALLY APPROVED BY PRODUCT OWNER (D41 — FUNCTIONAL MVP DEMO)`** *(Ngày phê duyệt: 2026-12-01; giữ nguyên trung thực `28 PASS / 2 PARTIAL (P2) / 0 FAIL`, không chuyển tiêu chí P2 chưa kiểm chứng sang PASS).*

---

## V4.2 Phase 6 Acceptance Criteria (`G6-01` – `G6-45`, `D40` / `D41`)

- **Phạm vi:** Product Analytics, Fair Discovery Evaluation Lab, Social Impact & User Research, Privacy/Security & CSV Export trên **SQLite Local Backend** (`APP_DATA_MODE=demo`, `ENABLE_REAL_PILOT=false`, `PILOT_KILL_SWITCH=false`; Gate 5.1 Remote Supabase vẫn giữ nguyên trạng thái chưa phê duyệt).
- **Cập nhật trạng thái `AC07` & `AC14` (trong phạm vi Functional MVP Demo trên Local SQLite):**
  - `AC07`: **`PASS (Demo SQLite)`** — Tách biệt `recommendation_eligible_pool_recorded` (`N`), `recommendation_generated`, và `recommendation_impression` (`I`, chuẩn D11 `>=50%` / `>=1s` / `tab_active`), lưu lũy đẳng trên SQLite (remote Supabase tiếp tục deferred).
  - `AC14`: **`PASS (Demo SQLite)`** — 42 sự kiện phân nhóm rõ ràng, 6 báo cáo CSV ẩn danh có UTF-8 BOM + chống CSV Formula Injection, tuyệt đối không tạo số liệu lượt mua/doanh thu giả.
  - *(Lưu ý trung thực: các tiêu chí chưa kiểm chứng/chờ giai đoạn sau như `AC03`, `AC10`, `AC12`, `AC16`, `AC17` tiếp tục giữ nguyên trạng thái `PARTIAL` / `BLOCKED`.)*
- **Kết quả kiểm định Gate 6 (`G6-01` – `G6-45`):**
  - **`45 / 45 PASS` · `0 PARTIAL` · `0 FAIL` · `0 BLOCKED` · `0 P0/P1`** *(đã đóng **`G6-01` → `PASS`** sau khi Product Owner chính thức phê duyệt G5D V4.1 & Gate 6 V4.2 theo **`D41`**).*
  - **`89/89` automated tests PASS** (`85` test trước đó + `4` suite Phase 6), `compile_applet` & `lint_applet` PASS, `AdminAnalyticsWorkspace` tách chunk `React.lazy()` (`183 KB`), `0` lỗi console & `0px` tràn ngang qua 6 viewport Chromium (`1440/1280/1024/768/390/360px`), 6 thí nghiệm Fair Discovery `E1` tái lập (`Flagship 500 phiên 127 quán: Coverage 37.63% → 69.89%, Gini 0.6945 → 0.4338, Jain 0.3575 → 0.6599, 0 HC violations, 0 DB pollution`).
  - Xem chi tiết ma trận đầy đủ tại [`docs/PHASE_6_SECURITY_AND_ACCEPTANCE_REPORT.md`](./docs/PHASE_6_SECURITY_AND_ACCEPTANCE_REPORT.md), [`docs/PHASE_6_HANDOFF_CHECKPOINT.md`](./docs/PHASE_6_HANDOFF_CHECKPOINT.md), [`docs/ANALYTICS_SPEC_AND_REGISTRY.md`](./docs/ANALYTICS_SPEC_AND_REGISTRY.md), [`docs/FAIR_DISCOVERY_EVALUATION.md`](./docs/FAIR_DISCOVERY_EVALUATION.md), và [`docs/SOCIAL_IMPACT_AND_USER_RESEARCH.md`](./docs/SOCIAL_IMPACT_AND_USER_RESEARCH.md).
- **Trạng thái cổng nghiệm thu & Dự án:** **`G6 — OFFICIALLY APPROVED BY PRODUCT OWNER (D41)`** · Khóa checkpoint **`CHECKPOINT-P6-GATE6-20261201`** · **`PHASE 7 READY`** *(không bổ sung tính năng mới cho đến khi nhận Master Prompt Phase 7).*

---

## V4.3 Phase 7 Final Acceptance Criteria (`G7-01` – `G7-50`, `D42` Proposed — Pending PO)
- **Phạm vi:** Kiểm định sản phẩm cuối cùng, tối ưu bảo mật/microcopy/hiệu năng (`DEF-P7-01..03`), bộ công cụ nghiên cứu UX & thực địa, tài liệu vận hành & trình chiếu cho **Functional MVP Demo** (`APP_DATA_MODE=demo`, `ENABLE_REAL_PILOT=false`, `PILOT_KILL_SWITCH=false`; Gate 5.1 Remote Supabase tiếp tục hoãn).
- **Kết quả kiểm định Gate 7 (`G7-01` – `G7-50`):**
  - **`45 / 50 PASS` · `3 NOT MEASURED (HUMAN PENDING)`** (`G7-23`, `G7-24` UX sinh viên thật `n = 0`; `G7-28` đi thực địa Bình Thạnh `0` lượt) · **`1 DEFERRED BY PO`** (`G7-40` Cloud/Supabase) · **`1 PENDING PO`** (`G7-50` phê duyệt Gate 7) · **`0 FAIL` · `0 P0/P1 mở`**.
  - **`91/91` automated tests PASS**, `vite build` & `tsc --noEmit` PASS (`0` errors), **`127/127` Google Maps URL PASS**, `10/10` hành trình Chromium & `6/6` viewport `0px` tràn ngang / `0` lỗi console, Initial JS giảm **`-53.6%`** (`2.8 MB → 1.3 MB`), Source Pack chặn cứng **`403`** (`dist/assets/aistudio/` giảm **`-95.6%`**), **`18/18` ảnh chụp thật**, và checkpoint sạch `checkpoint_phase7_final.sqlite` (`integrity_check = ok`).
  - **Thang điểm trọng số trung thực:** **`89.5 / 90`** (phần kỹ thuật & sẵn sàng trình chiếu đã đo) + **`10` điểm phần Thực nghiệm UX & Thực địa ở trạng thái `UNMEASURED`** (không chuẩn hóa về 100).
  - Xem đầy đủ tại [`docs/PHASE_7_FINAL_DELIVERY_REPORT.md`](./docs/PHASE_7_FINAL_DELIVERY_REPORT.md), [`docs/USER_RESEARCH_AND_FIELD_TEST_KIT.md`](./docs/USER_RESEARCH_AND_FIELD_TEST_KIT.md), [`docs/DEMO_OPERATIONS_AND_DEPLOYMENT_GUIDE.md`](./docs/DEMO_OPERATIONS_AND_DEPLOYMENT_GUIDE.md), và [`docs/PRESENTATION_EVIDENCE_PACK.md`](./docs/PRESENTATION_EVIDENCE_PACK.md).
- **Trạng thái cổng nghiệm thu đề xuất:** **`G7 — ENGINEERING READY, HUMAN VALIDATION PENDING`** *(Dừng đúng cổng Gate 7 chờ quyết định chính thức của Product Owner; tuyệt đối không tự phê duyệt).*

