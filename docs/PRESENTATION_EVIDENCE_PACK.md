# GÓC ĂN NGON — PRESENTATION EVIDENCE PACK, DEMO SCRIPTS & SCREENSHOT INDEX (PHASE 7 V4.3)

> **Môn học:** Vibe Coding · **Dự án xã hội phi lợi nhuận quanh ĐH Ngoại thương Cơ sở II (FTU CSII, Bình Thạnh)**
> **Mọi số liệu đều đối soát trực tiếp từ hệ thống sống & SQLite ngày 2026-12-01 — tuyệt đối không thổi phồng hay bịa kết quả thực nghiệm.**

---

## PHẦN 1 · EVIDENCE PACK (6 CHƯƠNG A – F)

### A. Tóm tắt Sản phẩm & Bài toán Xã hội
- **Vấn đề:** Quanh FTU CSII (15 Đường D5, Bình Thạnh), sinh viên thường mất thời gian quyết định ăn gì trong khi hàng chục xe đẩy, gánh hàng rong và quán gia đình trong hẻm gần như "vô hình" trên các nền tảng thương mại trả phí quảng cáo.
- **Giải pháp GÓC ĂN NGON:** Nền tảng khám phá ẩm thực đường phố phi lợi nhuận gồm **Food Session (4 bước, tiêu chí cứng không nới lỏng)**, **Surprise Me! (tối đa 3 lượt không lặp)**, **Fair Discovery Engine** (xoay vòng công bằng cho quán ít lượt hiển thị), **Bản đồ Bình Thạnh + Google Maps không tốn phí API (`$0`)**, và **Cổng Quản trị & Phân tích Minh bạch**.
- **Cam kết minh bạch (`D01`–`D41`):** Không chấm điểm sao công khai, không quảng cáo trả tiền, không cấp chứng nhận ATTP, không thu thập GPS/tài khoản sinh viên.

### B. Kiến trúc & Kỹ thuật Thực chứng
- **Frontend:** React 19 + TypeScript + Vite 8 + Tailwind CSS v4 + MapLibre GL JS (OpenFreeMap) + Contemporary Saigon Design System (dark editorial, zero horizontal overflow trên 6 kích thước màn hình `1440/1280/1024/768/390/360px`).
- **Backend & Persistence:** Express 4 (`server.ts`) + Node SQLite (`WAL` mode, `19` bảng, trigger `audit_logs` append-only cấm DELETE/UPDATE), 6 vai trò RBAC (`401`/`403`), token chỉ giữ trong RAM React Context, chặn cứng static Source Pack (`403` — `DEF-P7-01`).
- **Hiệu năng sau tối ưu Phase 7 (`DEF-P7-03`):** Tách lazy route `ExplorePage` (`1.5 MB`), `AdminDashboardPage` (`156 KB`), `AdminAnalyticsWorkspace` (`184 KB`) → giảm chunk JS chính ban đầu **`2.8 MB → 1.3 MB` (`-53.6%`)**, CSS chính **`159 KB → 89 KB` (`-44.0%`)**, Homepage cục bộ `TTFB 4 ms · Load 191 ms · FCP 476 ms`.
- **Chất lượng mã nguồn:** **`91 / 91` automated tests PASS**, `vite build` PASS, `tsc --noEmit` PASS (`0` lỗi).

### C. Tính Toàn vẹn Dữ liệu & Trung thực Địa lý (GIS Honesty)
- **Tách biệt 3 chế độ dữ liệu độc lập:**
  1. **Public Demo (công khai):** `18` điểm mô phỏng + `16` fixture bản đồ mẫu (`0` byte dữ liệu 127 hồ sơ lọt vào `dist/`). Điều hướng ngoài Google Maps bị khóa hoàn toàn (`18/18 disabled`).
  2. **Internal Preview (có đăng nhập `D34`/`D38`):** **`127` hồ sơ ứng viên Bình Thạnh** (`126 candidate` + `1 duplicate_review` [`bt-035`]).
  3. **Real Pilot (đang khóa):** `ENABLE_REAL_PILOT=false`, `0` Published Vendors, `0` `field_verified`.
- **Phân tầng độ tin cậy vị trí `127/127` (OSM `ODbL 1.0`, `0` GPS giả):**
  - **Level A (Khớp quán trực tuyến OSM):** `1` (`bt-033` Bún Bò Huế Kim Hương).
  - **Level B (Địa chỉ cố định):** `69` = **`2` B1 (`B·OSM`)** + **`67` B2 (`B·ĐC` chuẩn hóa, không gắn pin suy đoán)**.
  - **Level C (Mốc / Đầu hẻm OSM):** `52` (hiển thị nhãn `C·Mốc` rõ ràng, hỗ trợ `shared-landmark-picker` `Mốc·N` tại `9` mốc chung — `0` tọa độ dịch giả).
  - **Level D (Cần rà soát / Trùng lặp):** `5` (`bt-034`, `bt-035`, `bt-051`, `bt-095`, `bt-102`) → chỉ cho phép **Tìm quán trên Google Maps** (`search_only`).
  - **Tổng bản đồ & Google Maps:** **`55` pin OSM** trên `30` tọa độ duy nhất (`9` mốc chung) · **`127/127` URL Google Maps (`api=1`, `$0`) đạt chuẩn kỹ thuật** (`122` Directions + `5` Search Only, `0` rò rỉ `origin`).

### D. Đối soát Bằng chứng Fair Discovery (`E1` Controlled Simulation — Seed `20261201`)
Công thức khóa V3.0: $E = \frac{I + 2}{N + 4}$, dải bảo vệ độ phù hợp `10` điểm, tối đa `5` gợi ý/phiên, trọng số Surprise Me $w = 0.2 + 0.8 \cdot (1 - E)$.

| Kịch bản mô phỏng (`E1`, Seed `20261201`) | Chỉ số chính | Baseline A (Relevance) | Fair Discovery B (V3.0) | Nhận xét trung thực |
| :--- | :--- | :---: | :---: | :--- |
| **Flagship: Food Session 127 quán (500 phiên)** | **Vendor Coverage** | `37.63%` (`35/93`) | **`69.89%` (`65/93`)** | **+32.26 điểm %** (vs Sensitivity `45.16%`) |
| *(Hash `9554753feeedfa25`, 0 vi phạm HC)* | **Never-Exposed / Gini / Jain** | `58` / `0.6945` / `0.3575` | **`28` / `0.4338` / `0.6599`** | Giảm mạnh tập trung Top-20% (`67.21% → 44.12%`) |
| *(0 DB pollution)* | **Cold-Start / Mean Relevance** | `50.00%` / `85.80` | **`77.27%` / `83.40`** | Đổi `-2.40/100` điểm phù hợp để tăng vượt trội độ công bằng |
| **Surprise Me! 127 quán (500 phiên)** | Coverage / Gini / Jain | `72.04%` / `0.5223` / `0.5875` | **`72.04%` / `0.4982` / `0.6209`** | **Trung thực:** Coverage giữ ngang `72.04%`, nhưng Fair Discovery giảm bất bình đẳng (Gini giảm, Jain tăng) |
| **Public Demo 18 quán (200 phiên)** | Coverage / Gini | `100%` / `0.21` | `100%` / thấp hơn | **Trung thực:** Tập 18 quán nhỏ nên cả hai đều đạt `100%` coverage; tác động công bằng thể hiện rõ nhất ở quy mô `127` quán |

### E. Bảo mật & Quyền riêng tư (Privacy-by-Design)
- `0` tài khoản khách công khai, `0` cookie quảng cáo, `0` dấu vân tay trình duyệt, `0` lưu IP thô hay GPS sinh viên.
- `42` loại sự kiện Analytics (schema `6.0.0`) lọc allowlist + PII scrubber (`0` sự kiện chứa PII), chuẩn Impression `D11` (`>=50%`, `>=1s`, `tab_active`) kiểm tra hai lớp client + server, xuất 6 báo cáo CSV UTF-8 BOM chống CSV Formula Injection.
- `audit_logs` bị khóa ở tầng SQLite Trigger (cấm `DELETE`/`UPDATE`).

### F. Giới hạn Trung thực & Tác động Xã hội (`E0` – `E5`)
- **Đã chứng minh:** Cơ chế kỹ thuật (`E0`) và hiệu quả phân bổ công bằng trong mô phỏng kiểm soát (`E1`).
- **Chưa đo lường (Pending Human Validation):** Nghiên cứu UX trên `15–30` sinh viên thật (`E2`/`E3`: `n = 0`), kiểm thử đi đường thực địa tại Bình Thạnh (`0/127 field_verified`), và kết quả kinh doanh thực tế của người bán (`E4`/`E5`: `DEFERRED` cho giai đoạn Real Pilot sau đồng thuận).

---

## PHẦN 2 · BẢNG KIỂM ĐỊNH TUYÊN BỐ TÁC ĐỘNG XÃ HỘI (CLAIM VALIDATION)

| Tuyên bố | Trạng thái | Cách nói ĐƯỢC PHÉP trong thuyết trình | Cách nói BỊ CẤM |
| :--- | :---: | :--- | :--- |
| **Công bằng lượt hiển thị** | **VERIFIED (`E1`)** | "Trong mô phỏng phản thực 500 phiên trên 127 quán Bình Thạnh, Fair Discovery tăng độ phủ quán được thấy từ 37.63% lên 69.89% và tăng Jain Index từ 0.36 lên 0.66." | "Hệ thống đã giúp 65 quán nhỏ tăng doanh thu thực tế." |
| **Hỗ trợ tìm đường Google Maps** | **TECH VERIFIED (`127/127`)** | "122/127 hồ sơ có nút chỉ đường và 5/127 có nút tìm kiếm Google Maps đạt chuẩn kỹ thuật, không tốn phí API, phân tầng rõ A/B/C/D." | "127 quán đều đã được xác minh GPS thực địa chính xác." |
| **Trải nghiệm sinh viên** | **NOT MEASURED (`E2`)** | "Bộ công cụ nghiên cứu AB/BA và dashboard nhập kết quả UX đã sẵn sàng triển khai trên 15–30 sinh viên FTU CSII." | "Sinh viên đánh giá 4.8/5 và giảm 40% thời gian chọn món." |
| **An toàn thực phẩm** | **POLICY LOCKED** | "Góc Ăn Ngon không cấp chứng nhận ATTP và hiển thị rõ nguồn khảo sát cùng kênh báo cáo cộng đồng riêng tư." | "Các quán trên Góc Ăn Ngon đều đảm bảo vệ sinh ATTP." |

---

## PHẦN 3 · 3 KỊCH BẢN DEMO CHUẨN (60 GIÂY · 3 PHÚT · 5 PHÚT)

### Kịch bản 1 — Elevator Pitch (60 giây)
1. **0–15s (Trang chủ — `01`):** Giới thiệu bài toán "Hôm nay ăn gì quanh FTU CSII?" và việc quán nhỏ/xe đẩy bị chìm trên app thương mại.
2. **15–35s (Food Session + Empty State — `05`, `18`):** Quét nhanh 4 bước lọc cứng (không tự ý nới lỏng), tối đa 5 gợi ý xoay vòng công bằng theo Fair Discovery.
3. **35–50s (Internal Preview Map 127 — `07`, `12`):** Chuyển sang bản đồ 127 hồ sơ Bình Thạnh (`55` pin OSM thật, `0` GPS bịa), bấm **Chỉ đường Google Maps** an toàn.
4. **50–60s (Presentation View — `17`):** Chốt bằng kết quả mô phỏng 500 phiên (`37.63% → 69.89%` coverage) và cam kết trung thực khoa học.

### Kịch bản 2 — Demo Tiêu chuẩn trên Lớp (3 phút)
1. **0:00–0:35:** Mở Trang chủ (`01`), chỉ ra triết lý không quảng cáo, không sao ảo, tách biệt Public Demo (18 quán mẫu).
2. **0:35–1:15:** Chạy **Food Session** (`03`→`05`) và thử **ngân sách 5.000đ** (`18`) chứng minh không bao giờ nới lỏng tiêu chí cứng + gợi ý điều chỉnh khả thi; mở nhanh **Surprise Me!** (`06`) và đổi món 2 lần (khóa ở `3/3`).
3. **1:15–2:15:** Vào `/admin`, bật **Internal Preview (127 quán)** → bấm **Khám phá** (`07`): tìm `D2` (tự nhận diện Nguyễn Gia Trí), tìm `Góc Ăn Vặt Sinh Viên D5` (`09` — mốc dùng chung FTU CSII), tìm `Phở Gốm` (Level D chỉ cho Tìm quán), rồi mở **Bún Bò Huế Kim Hương** (`11`→`12`) trình diễn nút Google Maps + 5 chiều minh bạch.
4. **2:15–3:00:** Mở **Analytics → Demo Presentation View** (`17`) trình bày biểu đồ Fair Discovery (`E1`), thừa nhận thẳng thắn phần chưa đo thực địa/sinh viên (`E2`/`E4`) và kế hoạch kiểm thử thực tế.

### Kịch bản 3 — Bảo vệ Chuyên sâu Kỹ thuật & Tác động (5 phút)
- Mở rộng từ Kịch bản 3 phút thêm:
  - **+1:00 Kiến trúc & Bảo mật:** Giải thích 3 chế độ dữ liệu tách biệt, `0` byte Candidate DB trong `dist/`, `403` chặn Source Pack (`DEF-P7-01`), token chỉ nằm trong RAM, SQLite append-only `audit_logs`, và giảm `-53.6%` JS khởi đầu (`DEF-P7-03`).
  - **+1:00 Fair Discovery Lab & Quản trị:** Mở `Admin Location Workspace` (`13`), `Fair Discovery Lab` (`15`), và `Tác động & UX Research` (`16`) giải thích thang bằng chứng `E0–E5`, bộ công cụ AB/BA sẵn sàng đo sinh viên thật, và 10 điều kiện khóa Real Pilot.

---

## PHẦN 4 · CẤU TRÚC 15 SLIDE THUYẾT TRÌNH

| Slide | Tiêu đề | Nội dung cốt lõi | Ảnh minh họa dùng |
| :-: | :--- | :--- | :---: |
| **01** | Bìa: **GÓC ĂN NGON** | "Hỏi đâu cho xa, quán ngon sát nhà" — Dự án xã hội quanh FTU CSII | `01` |
| **02** | Bài toán sinh viên & Quán nhỏ vô hình | Decision fatigue + bất bình đẳng hiển thị trên app thương mại | `02` |
| **03** | Nguyên tắc thiết kế & Minh bạch | Phi lợi nhuận, không sao ảo, không ATTP giả, Privacy-by-Design | `01`, `11` |
| **04** | Hành trình 1: Food Session 4 bước | Tiêu chí cứng vs mềm, không nới lỏng ngầm, tối đa 5 gợi ý | `03`, `04`, `05` |
| **05** | Bảo vệ người dùng ở biên | Zero-result empty state + gợi ý điều chỉnh có đồng thuận | `18` |
| **06** | Hành trình 2: Surprise Me! | Trọng số công bằng `0.2 + 0.8*(1-E)`, khóa `3/3` không lặp | `06` |
| **07** | Hành trình 3: Bản đồ Bình Thạnh & 127 hồ sơ | MapLibre + OpenFreeMap + Tìm đường đổi tên (`D2`, `XVNT`, `FTU`) | `07`, `08` |
| **08** | Trung thực Địa lý (Mô hình A/B1/B2/C/D) | `55` pin OSM thật, `9` mốc chung (`Mốc·N`), `0` GPS giả | `09`, `10`, `13` |
| **09** | Điều hướng Google Maps `$0` & An toàn | `122` Directions + `5` Search Only, tách biệt Public Demo & Pilot | `11`, `12` |
| **10** | Kiến trúc Kỹ thuật & Tối ưu Hiệu năng | React/Express/SQLite WAL, 6-role RBAC, `-53.6%` initial JS | `13`, `14` |
| **11** | Fair Discovery Lab (Mô phỏng phản thực `E1`) | 500 phiên trên 127 quán: Coverage `+32.26 pp`, Gini `0.69→0.43` | `15`, `17` |
| **12** | Trung thực khoa học về số liệu | So sánh Food Session vs Surprise Me (`72.04%`) & Public 18 (`100%`) | `15` |
| **13** | Thang bằng chứng `E0–E5` & Nghiên cứu UX | Bộ giao thức AB/BA `15–30` sinh viên + 8 điểm thực địa Bình Thạnh | `16` |
| **14** | Kiểm chứng chất lượng & Bảo mật (Gate 7) | `91/91` tests PASS, `0` lỗi console, `0px` tràn ngang 6 viewport | `17` |
| **15** | Lộ trình sau MVP & Lời kết | Hoàn tất UX thật → Thực địa → Gate 5.1 Supabase → Real Pilot | `01` |

---

## PHẦN 5 · DEMO REHEARSAL CHECKLIST & SHOT LIST (SEQUENCES A – E)

### 5.1 Demo Rehearsal Checklist (Kiểm tra 15 phút trước giờ trình chiếu)
- [ ] `GET /api/health` trả `"ok": true` và `"healthState": "state_a_local_sqlite_staging"`.
- [ ] Product Owner đã tự khởi tạo/đăng nhập `/admin` (không để màn hình bootstrap mở cho người ngoài).
- [ ] Đã chạy thử 1 lượt `Food Session → Empty State → Surprise Me → Internal Preview 127 → Explore Map → Kim Hương → Presentation View`.
- [ ] Đã kiểm tra nút fallback **Chỉ xem danh sách** phòng khi Wi-Fi phòng học chập chờn.
- [ ] Đã chuẩn bị sẵn bộ **18 ảnh chụp thật** làm phương án dự phòng slide nếu mất kết nối hoàn toàn.
- [ ] Đã sao lưu `checkpoint_phase7_final.sqlite` về laptop cá nhân.

### 5.2 Project Journey Shot List (Quay video/cắt clip 5 phân đoạn A – E)
- **Sequence A — Khởi nguồn & Vấn đề (15s):** Quay màn hình `01`/`02` trên desktop & mobile thể hiện bản sắc Contemporary Saigon.
- **Sequence B — Ra quyết định công bằng (25s):** Quay thao tác 4 bước `Food Session` (`03`–`05`), thử ngân sách `5.000đ` (`18`) và 3 lượt `Surprise Me!` (`06`).
- **Sequence C — Bản đồ Bình Thạnh thật, không GPS giả (30s):** Quay `/explore` ở Internal Preview 127 (`07`–`10`), gõ `D2`, `Góc Ăn Vặt Sinh Viên D5`, `Phở Gốm`, và mở hồ sơ `Bún Bò Huế Kim Hương` + nút Google Maps (`11`–`12`).
- **Sequence D — Quản trị & Bằng chứng Khoa học (25s):** Quay `Admin Location Workspace` (`13`), `Analytics Overview` (`14`), `Fair Discovery Lab` (`15`), `Social Impact` (`16`) và `Demo Presentation View` (`17`).
- **Sequence E — Kế hoạch Thực nghiệm & Tầm nhìn (15s):** Chuyển cảnh sang bộ hồ sơ nghiên cứu sinh viên (`USER_RESEARCH_AND_FIELD_TEST_KIT.md`) & bản đồ 8 điểm thực địa quanh FTU CSII.

---

## PHẦN 6 · PRODUCT SCREENSHOT INDEX (`18 / 18` ẢNH CHỤP THẬT)

Toàn bộ **18 ảnh chụp màn hình thật** từ trình duyệt Chromium chạy trực tiếp trên ứng dụng tại `http://localhost:3000`, lưu tại `.aistudio/artifacts/computer_use/p7_screenshots/`:

| # | Tên tệp PNG | Viewport | Chế độ | Nội dung minh chứng |
| :-: | :--- | :---: | :---: | :--- |
| 01 | `01_homepage_desktop_1440.png` | `1440×900` | Public Demo | Trang chủ Contemporary Saigon, Hero, Danh bạ 18 quán mẫu, Sơ đồ Bình Thạnh |
| 02 | `02_homepage_mobile_390.png` | `390×844` | Public Demo | Trang chủ trên di động, `0px` tràn ngang, typography sắc nét |
| 03 | `03_food_session_desktop_1440.png` | `1440×900` | Public Demo | Food Session Bước 1 (chọn nhóm món & tiếp cận mặt tiền/hẻm) |
| 04 | `04_smart_filtering_desktop_1440.png` | `1440×900` | Public Demo | Food Session Bước 4 (khẩu vị & điều kiện lọc cứng, ngôn ngữ sạch theo chế độ) |
| 05 | `05_food_session_results_desktop_1440.png` | `1440×900` | Public Demo | Trang kết quả Food Session (tối đa 5 quán khác nhau, không sao ảo) |
| 06 | `06_surprise_me_desktop_1440.png` | `1440×900` | Public Demo | Surprise Me! lượt 1/3, nút đổi món `còn 2 lượt`, nút chỉ đường khóa an toàn |
| 07 | `07_explore_map_desktop_1440.png` | `1440×900` | Internal 127 | Trang Khám phá & Bản đồ nội bộ 127 hồ sơ (`55` pin OSM, banner rõ ràng) |
| 08 | `08_explore_map_mobile_390.png` | `390×844` | Internal 127 | Bản đồ & Danh sách Khám phá trên di động `390px`, `0px` tràn ngang |
| 09 | `09_shared_landmark_desktop_1440.png` | `1440×900` | Internal 127 | Điểm mốc dùng chung `Góc Ăn Vặt Sinh Viên D5` (`C·Mốc`, FTU CSII 15 D5) |
| 10 | `10_vendor_quick_preview_desktop_1440.png` | `1440×900` | Internal 127 | Quick Preview `Bún Bò Huế Kim Hương` (`bt-033` Level A vs `bt-035` trùng lặp) |
| 11 | `11_vendor_profile_desktop_1440.png` | `1440×900` | Internal 127 | Hồ sơ quán chi tiết + 5 chiều minh bạch + thực đơn tham khảo |
| 12 | `12_google_maps_cta_desktop_1440.png` | `1440×900` | Internal 127 | Cận cảnh nút **Chỉ đường Google Maps** & **Tìm quán trên Google Maps** (`bt-033`) |
| 13 | `13_admin_location_workspace_1440.png` | `1440×900` | Admin Owner | Không gian quản trị Vị trí & Bản đồ 127 hồ sơ (`A/B1/B2/C/D`) |
| 14 | `14_analytics_overview_1440.png` | `1440×900` | Admin Owner | Tổng quan Product Analytics (cảnh báo cỡ mẫu nhỏ & độ phủ dữ liệu sống) |
| 15 | `15_fair_discovery_lab_1440.png` | `1440×900` | Admin Owner | Fair Discovery Lab — kết quả 6 thí nghiệm `E1` tái lập (`Seed 20261201`) |
| 16 | `16_social_impact_dashboard_1440.png` | `1440×900` | Admin Owner | Bảng Tác động Xã hội `E0–E5`, KPI Target vs Actual & công cụ UX Research |
| 17 | `17_presentation_view_1440.png` | `1440×900` | Admin Owner | **Demo Presentation View** (chỉ đọc, sạch cho slide, gắn nhãn bằng chứng) |
| 18 | `18_empty_state_zero_result_1440.png` | `1440×900` | Public Demo | Zero-Result Empty State (ngân sách `5.000đ`, `0` nới lỏng ngầm, gợi ý khả thi) |
