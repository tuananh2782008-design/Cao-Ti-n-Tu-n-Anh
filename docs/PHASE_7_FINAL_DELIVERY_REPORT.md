# GÓC ĂN NGON — PHASE 7 FINAL DELIVERY & GATE 7 ACCEPTANCE REPORT (V4.3)

> **Ngày lập báo cáo:** 2026-12-01 · **Phạm vi:** Functional MVP Demo (`APP_DATA_MODE=demo`, `ENABLE_REAL_PILOT=false`, `PILOT_KILL_SWITCH=false`)
> **Điểm dừng cổng nghiệm thu:** **GATE 7** — Chờ Product Owner xem xét & phê duyệt (không tự phê duyệt).
> **Trạng thái đề xuất:** **`G7 — ENGINEERING READY, HUMAN VALIDATION PENDING`**

---

## 1. BASELINE & RECONCILIATION (PHASE 7A)

| Hạng mục đối soát | Trạng thái đầu Phase 7 (`D41`) | Trạng thái cuối Phase 7 (`V4.3`) | Ghi chú xác minh |
| :--- | :---: | :---: | :--- |
| **Automated Tests** | `89/89 PASS` | **`91/91 PASS`** | +2 test hồi quy Phase 7 (`DEF-P7-01` & 127-record Maps URL audit) |
| **Build & TypeScript** | `PASS` | **`PASS` (`0` errors)** | `vite build` + `tsc --noEmit` đều xanh |
| **SQLite Integrity & Mode** | `ok` · `wal` | **`ok` · `wal` · `19` bảng** | Làm sạch dấu vết QA, khóa `checkpoint_phase7_final.sqlite` |
| **Candidate Vendors** | `127` (`126` + `1` dup) | **`127` (`126` + `1` dup)** | `bt-035` giữ nguyên `duplicate_review` |
| **Location Enrichments** | `127` (`55` OSM pins) | **`127` (`55` OSM pins / `30` coords)** | `1` A + `2` B1 + `67` B2 + `52` C + `5` D · `0` `field_verified` |
| **Public Demo / Map Fixtures** | `18` / `16` | **`18` / `16`** | Đều đang sử dụng thực tế, tách biệt hoàn toàn với 127 hồ sơ |
| **Published Vendors / Real Pilot** | `0` / `false` | **`0` / `false`** | Real Pilot tiếp tục khóa |
| **Admin Profiles (Live DB)** | `0` (`needsBootstrap`) | **`0` (`needsBootstrap`)** | Không để sót mật khẩu QA trong DB |
| **E1 Fair Discovery Experiments** | `6` | **`6`** | Bảo toàn toàn bộ 6 thí nghiệm tái lập (Seed `20261201`) |
| **Human UX Records (`E2`)** | `0` | **`0`** | **Trung thực:** `EMPIRICAL_EVIDENCE_PENDING` |
| **Field Navigation Visits** | `0` | **`0`** | **Trung thực:** Chờ nhóm thực địa tại Bình Thạnh |

---

## 2. FINAL DEFECT REGISTER (PHASE 7 — `DEF-P7-01` ĐẾN `DEF-P7-03`)

| ID | Mức độ | Phát hiện | Khắc phục đã triển khai | Kiểm chứng |
| :--- | :---: | :--- | :--- | :---: |
| **`DEF-P7-01`** | **P1 (Security)** | `public/assets/aistudio/` chứa `22 MB` tài liệu Source Pack (`.md`, `.json`, `.py`, `.pdf`) bị sao chép vào `dist/assets/aistudio/` và có thể truy cập qua HTTP. | Hardening `/server.ts` chặn cứng (`403 FORBIDDEN_STATIC_ACCESS`) mọi file ngoài danh sách trắng đúng 2 ảnh UI hợp lệ + chặn `/docs/*`, `/scripts/*`, `/supabase/*`, `/tests/*`, `/.aistudio/*`, `/.env*`, `*.sqlite`; cập nhật `/vite.config.ts` dọn sạch `dist/assets/aistudio/` (`22 MB → 973 KB`, `-95.6%`). | **FIXED & TESTED** (HTTP `403` live + unit test mới) |
| **`DEF-P7-02`** | **P2 (UX Copy)** | Còn vài chuỗi ngôn ngữ kỹ thuật nội bộ (`Quyết định D14`, `D38`, `BR11`, `BR04/BR10`, `Gate G2`) và copy cũ nói `"127 quán"` ở chế độ Public Demo trên `FoodSessionPage` / `VendorProfilePage` / `ResultsPage` / `PrototypeNoticeBanner`. | Làm sạch toàn bộ microcopy phía người dùng sang tiếng Việt tự nhiên, đồng bộ theo chế độ dữ liệu hiện hoạt (`18` quán ở Public Demo vs `127` hồ sơ ở Internal Preview). | **FIXED & VERIFIED** (Chromium QA + Ảnh chụp `04`, `07`, `11`, `18`) |
| **`DEF-P7-03`** | **P2 (Performance)** | Bundle JS/CSS khởi đầu chứa cả MapLibre GL JS & Admin Dashboard (`2.8 MB` JS + `159 KB` CSS). | Áp dụng route-level `React.lazy()` + `Suspense` trong `/src/App.tsx` cho `ExplorePage`, `AdminDashboardPage`, `TypographySpecimenPage`. Đo thực tế cùng môi trường: Initial JS **`2.8 MB → 1.3 MB` (`-53.6%`)**, Initial CSS **`159 KB → 89 KB` (`-44.0%`)**. | **FIXED & MEASURED** (`vite build` + Chromium perf) |

---

## 3. FINAL REQUIREMENTS TRACEABILITY MATRIX (PHASE 0 → PHASE 7)

| Giai đoạn | Phạm vi chính | Cổng / Quyết định | Trạng thái |
| :--- | :--- | :---: | :---: |
| **Phase 0–1** | Foundation, Contemporary Saigon Design Lock, Accessible Dialogs, Responsive 6 viewports | `D01`–`D20` | **LOCKED & PASS** |
| **Phase 2** | Food Session 4 bước, Hard Constraints không nới lỏng ngầm, Zero-result empty state | `D04`–`D10` | **LOCKED & PASS** |
| **Phase 3** | Fair Discovery Engine (`E=(I+2)/(N+4)`, band 10đ, cap 5) & Surprise Me! (`3/3` không lặp) | `D05`, `D06` | **LOCKED & PASS** |
| **Phase 4** | Vendor Profile 5 chiều minh bạch, MapLibre + OpenFreeMap + List Sync + Fallback | **Gate 4.2 APPROVED** (`D25`–`D30`) | **APPROVED & PASS** |
| **Phase 5 (Local)** | SQLite Local Backend, 6-role RBAC, Internal Preview (`D34`), Admin Console, Publication Gate | `D34`–`D37` | **LOCAL READY** |
| **Phase 5 (Remote)** | Remote Supabase, Live PG Migrations, Live RLS/Storage | **Gate 5.1 gốc** | **DEFERRED BY PO (`D38`/`D41`)** |
| **V4.0 → V4.1 (G5D)** | OSM ODbL `55` pins (`A/B1/B2/C/D`), Split `D14/D38` Google Maps, Security Hardening | **G5D APPROVED (`D41`)** | **APPROVED (`97.5/100`)** |
| **Phase 6 (V4.2)** | 42-event Analytics (`D11`), 9-tab Admin Analytics, Fair Discovery Lab (`6` E1), Social Impact | **Gate 6 APPROVED (`D41`)** | **APPROVED (`45/45 PASS`)** |
| **Phase 7 (V4.3)** | Final QA 10 journeys, Security/Copy/Perf fixes, UX & Field Kit, Ops Guide, Evidence Pack, 18 PNGs | **Gate 7 (`D42` Proposed)** | **AWAITING PO REVIEW** |

---

## 4. MA TRẬN NGHIỆM THU GATE 7 (`G7-01` – `G7-50`)

> **Quy tắc trung thực:** Mọi tiêu chí cần con người/thiết bị thật ngoài container (`Human UX`, `Field Visit`, `Live External Cloud`, `PO Sign-off`) được giữ nguyên trạng thái trung thực `NOT MEASURED — HUMAN PENDING` / `DEFERRED` / `PENDING PO` — **tuyệt đối không gán `PASS` ảo**.

| Mã | Hạng mục kiểm định | Trạng thái | Bằng chứng xác minh |
| :-: | :--- | :---: | :--- |
| **G7-01** | Gate Preflight (`D41` phê duyệt G5D & Gate 6) | **PASS** | Đã ghi nhận `D41`, `G6-01 = PASS`, `CHECKPOINT-P6-GATE6-20261201`. |
| **G7-02** | Không mở rộng tính năng MVP / không phá Design Lock | **PASS** | Chỉ sửa 3 lỗi thực tế `DEF-P7-01..03`, bảo toàn 100% tính năng & công thức. |
| **G7-03** | Pre-Phase 7 SQLite Checkpoint & Restore Test | **PASS** | `checkpoint_pre_phase7.sqlite` (`626,688 B`, restore `integrity_check = ok`). |
| **G7-04** | Đối soát số liệu sống SQLite (127/55/18/16/0/0) | **PASS** | `127` cand (`126`+`1` dup), `55` OSM pins, `0` published, `0` field_verified. |
| **G7-05** | 91/91 Automated Tests PASS (`0` fail, `0` skip) | **PASS** | `npx tsx --test src/lib/*.test.ts server/*.test.ts` → `91/91 PASS`. |
| **G7-06** | `vite build` & `tsc --noEmit` PASS (`0` errors) | **PASS** | `compile_applet` & `lint_applet` đều PASS. |
| **G7-07** | Hành trình A: Homepage → Food Session → 5 gợi ý | **PASS** | Chromium QA Pass A + ảnh `01`, `03`, `04`, `05`. |
| **G7-08** | Hành trình B: Surprise Me! + 2 reroll + khóa 3/3 | **PASS** | Chromium QA Pass B1 (`reroll1Ok/reroll2Ok/limitReached = true`) + ảnh `06`. |
| **G7-09** | Hành trình C: Explore Map (Public & Internal 127) | **PASS** | Chromium QA Pass B2/B3 (`has127Banner`, `has55PinsText`) + ảnh `07`, `08`. |
| **G7-10** | Hành trình D: Smart Search (`D2`, `Kim Hương`) | **PASS** | `D2` → `20` khớp; `Kim Hương` → `2` khớp (`bt-033` + `bt-035`) + ảnh `10`. |
| **G7-11** | Hành trình E: Shared Landmark Disclosure (`D5`) | **PASS** | `Góc Ăn Vặt Sinh Viên D5` hiện `C·Mốc` & mốc FTU CSII + ảnh `09`. |
| **G7-12** | Hành trình F: Zero-Result Empty State (`5.000đ`) | **PASS** | `0` quán, `0` nới lỏng ngầm, gợi ý nâng `<= 20.000đ` + ảnh `18`. |
| **G7-13** | Hành trình G: Level D Search Only (`Phở Gốm`) | **PASS** | Mở `google.com/maps/search/?api=1&query=...`, không dẫn đường mù. |
| **G7-14** | Hành trình H: Profile + Google Maps + Report + `Esc` | **PASS** | `bt-033` `maps/dir/?api=1`, `noopener noreferrer`, `Esc` đóng modal, gửi báo cáo OK + ảnh `11`, `12`. |
| **G7-15** | Hành trình I: Admin + Preview 127 + Analytics + View | **PASS** | Đăng nhập UI, bật 127, chụp đủ 5 màn hình quản trị `13`–`17`. |
| **G7-16** | Hành trình J: Map Fallback "Chỉ xem danh sách" | **PASS** | `toggle-list-only-btn` ẩn bản đồ, danh sách đồng bộ hoạt động bình thường. |
| **G7-17** | Responsive `0px` tràn ngang qua 6 viewport | **PASS** | `1440/1280/1024/768/390/360px` (Homepage + Explore 390/360): đều `overflowPx = 0`. |
| **G7-18** | Zero lỗi Console/Page/5xx trong toàn bộ hành trình | **PASS** | `consoleErrors = 0`, `pageErrors = 0`, `failedApi = 0`. |
| **G7-19** | Accessibility cơ bản (H1, alt, lang, skip-link, `Esc`) | **PASS** | `h1Count=1`, `missingAlt=0`, `brokenImgs=0`, `lang="vi"`, `skipLink=true`, `Esc` đóng modal. |
| **G7-20** | Làm sạch ngôn ngữ kỹ thuật & đồng bộ copy theo mode | **PASS** | Đã sửa `DEF-P7-02` trên toàn bộ UI người dùng. |
| **G7-21** | Bộ Giao thức Nghiên cứu UX AB/BA (Protocol) | **PASS** | Đã hoàn thiện trong `docs/USER_RESEARCH_AND_FIELD_TEST_KIT.md`. |
| **G7-22** | Mẫu CSV dữ liệu UX rỗng đúng chuẩn importer | **PASS** | Đã tạo `docs/USER_TEST_DATA_TEMPLATE.csv` (headers chuẩn, 0 dòng giả). |
| **G7-23** | Thực thi kiểm thử UX trên `15–30` sinh viên thật | **NOT MEASURED (HUMAN PENDING)** | `n = 0` trong `ux_research_records`; tuyệt đối không bịa số liệu (`EMPIRICAL_EVIDENCE_PENDING`). |
| **G7-24** | Tổng hợp kết quả định lượng UX (`E2`/`E3`) | **NOT MEASURED (HUMAN PENDING)** | Chờ PO nhập dữ liệu sinh viên thật vào `/admin` Tab 8. |
| **G7-25** | Kiểm định kỹ thuật 127/127 URL Google Maps (`api=1`) | **PASS** | `127/127 PASS` (`122` dir + `5` search, `0` origin leak, `0` `(0,0)`, `18/18` demo blocked). |
| **G7-26** | Kế hoạch kiểm thử thực địa 8 điểm Bình Thạnh | **PASS** | `docs/USER_RESEARCH_AND_FIELD_TEST_KIT.md` (phủ đủ `A/B1/B2/C-hẻm/C-mốc/D`). |
| **G7-27** | Mẫu CSV ghi nhận thực địa rỗng | **PASS** | Đã tạo `docs/FIELD_NAVIGATION_RECORD_TEMPLATE.csv` (0 dòng giả). |
| **G7-28** | Kiểm thử đi đường thực tế trên điện thoại iOS/Android | **NOT MEASURED (HUMAN PENDING)** | `0` lượt đi thực địa tại Bình Thạnh (`field_verified = 0/127`). |
| **G7-29** | Bảo mật chặn Source Pack & file nội bộ (`403`) | **PASS** | `DEF-P7-01` đã sửa & verify HTTP `403` + `dist/assets/aistudio` giảm `-95.6%`. |
| **G7-30** | Chống lộ 127 Candidate DB vào `dist/` công khai | **PASS** | `0` byte Candidate DB / OSM JSON trong client bundle. |
| **G7-31** | RBAC `401/403` cho Admin & Internal Preview | **PASS** | `/api/admin/overview` → `401`, `/api/internal-preview/vendors` → `401`. |
| **G7-32** | Token phiên quản trị chỉ lưu trong RAM (không storage) | **PASS** | Xác minh trong `InternalPreviewContext` & luồng SPA navigation. |
| **G7-33** | Bảo vệ Owner Bootstrap khi `adminCount = 0` | **PASS** | Atomic `BEGIN IMMEDIATE` + optional `ADMIN_BOOTSTRAP_SETUP_CODE` + cảnh báo UI + tài liệu PO. |
| **G7-34** | Bảo toàn SQLite append-only `audit_logs` trigger | **PASS** | Xác minh thực tế: SQLite từ chối lệnh `DELETE FROM audit_logs`. |
| **G7-35** | Quyền riêng tư `D12` (không tài khoản khách, không PII) | **PASS** | Không thu thập tên/SĐT/GPS sinh viên; scrubber PII giữ `0` vi phạm. |
| **G7-36** | Tối ưu hiệu năng đóng gói JS/CSS (`DEF-P7-03`) | **PASS** | Initial JS `-53.6%` (`2.8 MB → 1.3 MB`), Initial CSS `-44.0%` (`159 KB → 89 KB`). |
| **G7-37** | Đo tốc độ phản hồi thực tế (Homepage & API) | **PASS** | Homepage `TTFB 4ms · Load 191ms · FCP 476ms`; API `< 40ms` cục bộ. |
| **G7-38** | Chính sách truy cập Demo (Phương án A Facilitated) | **PASS** | Tài liệu hóa rõ trong `docs/DEMO_OPERATIONS_AND_DEPLOYMENT_GUIDE.md`. |
| **G7-39** | Khai báo trung thực giới hạn bền vững SQLite container | **PASS** | Ghi nhận rõ rủi ro container recycle + hướng dẫn backup/laptop dự phòng. |
| **G7-40** | Triển khai Cloud Production / Remote Supabase | **DEFERRED BY PO** | Ngoài phạm vi Functional MVP Demo (`D38`/`D41`); Gate 5.1 chưa mở. |
| **G7-41** | Final Phase 7 SQLite Checkpoint sạch & Restore Test | **PASS** | `checkpoint_phase7_final.sqlite` (`626,688 B`, `0` admin, `integrity_check = ok`). |
| **G7-42** | Chụp đủ `18/18` ảnh màn hình sản phẩm thật | **PASS** | Đủ `01_` → `18_` trong `.aistudio/artifacts/computer_use/p7_screenshots/` + Index. |
| **G7-43** | Evidence Pack (6 chương A–F) & Đối soát Fair Discovery | **PASS** | `docs/PRESENTATION_EVIDENCE_PACK.md` đối soát đủ Flagship, Surprise Me (`72.04%`), Public 18 (`100%`). |
| **G7-44** | 3 Kịch bản Demo (60s / 3m / 5m) & Cấu trúc 15 Slide | **PASS** | Hoàn thiện đầy đủ kèm ánh xạ ảnh `01`–`18`. |
| **G7-45** | Bảng kiểm định tuyên bố Tác động Xã hội (Allowed/Banned) | **PASS** | Tách bạch tuyệt đối bằng chứng `E0/E1` vs phần chưa đo `E2–E5`. |
| **G7-46** | Demo Rehearsal Checklist & Project Journey Shot List | **PASS** | Đủ 5 phân đoạn A–E & checklist 15 phút trước trình chiếu. |
| **G7-47** | Hướng dẫn Vận hành ngắn gọn tiếng Việt cho PO (Mục 54) | **PASS** | Mục 5 trong `docs/DEMO_OPERATIONS_AND_DEPLOYMENT_GUIDE.md`. |
| **G7-48** | Post-MVP Backlog & Phase 8+ Roadmap (Mục 55) | **PASS** | `docs/POST_MVP_BACKLOG.md` (ưu tiên UX thật → Thực địa → Gate 5.1 → Pilot). |
| **G7-49** | Cập nhật đồng bộ hồ sơ quản trị (`DECISIONS`/`CHANGELOG`/`AC`/`PLAN`) | **PASS** | Cập nhật `Rev 22` & đề xuất `D42 (PENDING PO)` — không tự ký phê duyệt. |
| **G7-50** | Phê duyệt chính thức cuối cùng của Product Owner (Gate 7) | **PENDING PO** | Dừng đúng cổng Gate 7 chờ quyết định của Product Owner. |

**Tổng hợp 50 tiêu chí Gate 7:** **`45 PASS` · `3 NOT MEASURED (HUMAN PENDING)`** (`G7-23`, `G7-24`, `G7-28`) · **`1 DEFERRED BY PO`** (`G7-40`) · **`1 PENDING PO`** (`G7-50`) · **`0 FAIL` · `0 P0/P1 mở`**.

---

## 5. ĐÁNH GIÁ 5 CHIỀU NGHIỆM THU (MỤC 51) & THANG ĐIỂM TRỌNG SỐ TRUNG THỰC (MỤC 52)

### 5.1 Năm chiều nghiệm thu (Section 51)
1. **Product & Functional Quality:** **PASS** — Toàn bộ 10 hành trình lõi (A–J) hoạt động trơn tru, `91/91` test xanh, không lỗi console, không nới lỏng tiêu chí cứng.
2. **Design, UX & Accessibility:** **PASS** — Contemporary Saigon đồng bộ, `0px` tràn ngang trên 6 kích thước màn hình, microcopy sạch không còn mã nội bộ (`DEF-P7-02`), modal hỗ trợ phím `Escape`.
3. **Security, Privacy & Data Integrity:** **PASS** — Đã bịt kín lỗ hổng lộ Source Pack (`DEF-P7-01`), `401/403` RBAC, token RAM-only, SQLite append-only `audit_logs`, `0` byte Candidate DB trong `dist/`, `checkpoint_phase7_final.sqlite` khôi phục `ok`.
4. **Empirical Human UX & Real-World Field Validation:** **EMPIRICAL_EVIDENCE_PENDING** — Bộ công cụ giao thức + CSV rỗng + 8 điểm Bình Thạnh đã sẵn sàng 100%, nhưng số lượng sinh viên thật (`n = 0`) và lượt đi thực địa (`0`) **chưa thực hiện** (cần con người ngoài container).
5. **Demo, Operations & Presentation Readiness:** **PASS** — Đủ 18 ảnh chụp thật, Evidence Pack A–F, 3 kịch bản demo, 15 slide, hướng dẫn vận hành PO tiếng Việt, và phương án dự phòng Offline/List-Only.

### 5.2 Thang điểm trọng số trung thực (Section 52 — KHÔNG quy đổi về 100 khi còn hạng mục chưa đo)
| Hạng mục | Trọng số | Điểm đạt | Ghi chú minh bạch |
| :--- | :---: | :---: | :--- |
| 1. Chức năng cốt lõi & Kiểm định tự động (`91/91`, 10 hành trình) | `25` | **`25.0 / 25`** | Hoàn tất 100%, `0` lỗi P0/P1 |
| 2. Giao diện, Responsive 6 viewport, A11y & Microcopy | `15` | **`15.0 / 15`** | `DEF-P7-02` đã xử lý triệt để |
| 3. Bảo mật, Quyền riêng tư, Toàn vẹn dữ liệu & Backup | `20` | **`20.0 / 20`** | `DEF-P7-01` đã vá, SQLite restore verified |
| 4. Độ chính xác kỹ thuật Bản đồ & Google Maps (`127/127`) + Hiệu năng | `15` | **`14.5 / 15`** | `-0.5` điểm trung thực: `ExplorePage` lazy chunk còn `1.5 MB` (P3 backlog) |
| 5. Tài liệu Trình chiếu, Vận hành PO & 18 Ảnh chụp thật | `15` | **`15.0 / 15`** | Đủ trọn bộ Evidence Pack, Scripts, Slide, Ops Guide |
| 6. **Kiểm chứng UX Sinh viên thật & Đi thực địa Bình Thạnh** | **`10`** | **`UNMEASURED`** | **Chưa chấm điểm (`n = 0` sinh viên, `0` lượt thực địa) — KHÔNG chuẩn hóa về 100** |
| **TỔNG ĐIỂM ĐÃ ĐO LƯỜNG (PHẦN KỸ THUẬT & SẴN SÀNG DEMO)** | **`90`** | **`89.5 / 90`** | **+ `10` điểm phần Thực nghiệm Con người đang ở trạng thái `PENDING`** |

---

## 6. ĐỀ XUẤT CỔNG NGHIỆM THU GATE 7 (CHỜ PRODUCT OWNER QUYẾT ĐỊNH)

- **Trạng thái đề xuất:** **`G7 — ENGINEERING READY, HUMAN VALIDATION PENDING`** *(hoặc **`G7 — CONDITIONAL ACCEPTANCE`** nếu Product Owner chấp thuận sử dụng bản Functional MVP Demo hiện tại cho buổi trình bày môn Vibe Coding trong khi song song triển khai `POST-01` UX sinh viên thật và `POST-02` thực địa 8 điểm Bình Thạnh).*
- **3 việc còn lại cần con người trực tiếp thực hiện:**
  1. Product Owner rà soát và ký quyết định **Gate 7** (`D42`).
  2. Nhóm triển khai khảo sát AB/BA trên `15–30` sinh viên FTU CSII theo `docs/USER_RESEARCH_AND_FIELD_TEST_KIT.md` và nhập CSV vào `/admin`.
  3. Nhóm đi thực địa 8 điểm đại diện quanh FTU CSII bằng điện thoại iOS/Android thật theo `docs/FIELD_NAVIGATION_RECORD_TEMPLATE.csv`.
