# GÓC ĂN NGON — TÀI LIỆU BÀN GIAO & CHECKPOINT KẾT THÚC PHASE 4 (GATE 4.2 APPROVED)

- **Mã Checkpoint:** `CHECKPOINT-P4-GATE42-20261127`
- **Ngày phê duyệt chính thức:** `2026-11-27`
- **Người phê duyệt:** Product Owner
- **Trạng thái Gate 4.2:** **`OFFICIALLY APPROVED (DEMO SCOPE)`**
- **Giai đoạn kế tiếp được phê duyệt:** **Phase 5 — Database, Supabase & Admin** *(chỉ triển khai sau khi nhận Master Prompt Phase 5)*
- **Trạng thái thực thi hiện tại:** **ĐÃ ĐÓNG PHASE 4 — CHƯA BẮT ĐẦU PHASE 5**

---

## 1. Quyết định nghiệm thu được ghi nhận (`D29–D30`)

1. Phê duyệt chính thức **Gate 4.2** và toàn bộ kết quả **Phase 4A–4F** trong phạm vi **Demo**.
2. Chấp nhận kết quả **Gate 4.2 Final Acceptance Audit** (`docs/GATE_4_2_FINAL_ACCEPTANCE_AUDIT.md`) cùng các giới hạn đã báo cáo trung thực.
3. Phê duyệt chuyển sang **Phase 5 — Database, Supabase & Admin**, nhưng **không tự triển khai Phase 5** trước khi nhận Master Prompt Phase 5 và **không chạy lại Phase 4**.

---

## 2. Trạng thái Baseline được khóa & bảo toàn tại Checkpoint Phase 4

### 2.1. Cấu hình môi trường & Ràng buộc vận hành đang giữ nguyên
- `APP_DATA_MODE=demo`
- `ENABLE_REAL_PILOT=false`
- **Chưa kết nối Supabase**, chưa import dữ liệu sản xuất, chưa kích hoạt Pilot.
- **Khóa chỉ đường Google Maps ngoài (D14):** Tiếp tục tắt cho mọi bản ghi chưa xác minh thực địa (`unverified` / `demo` / `simulated`).
- **Tách bạch Fair Discovery (D28):** Explore Map không áp giới hạn 5 quán và không ghi `impression` (`I`) vào Phase 3 Exposure Manager.
- **Bảo mật quyền riêng tư (AUDIT-01):** `Locate Me` opt-in không lưu tọa độ GPS cá nhân vào `sessionStorage`, `localStorage`, URL hay outbound network.
- **Bảo toàn dữ liệu gốc:** Giữ nguyên toàn bộ `data/demo/binh_thanh_places.json` (**127 hồ sơ Candidate Database**); **0 hồ sơ Published Database**; **0 tọa độ GPS xác minh thực địa**; **16 điểm/vùng Synthetic Demo Map Fixtures** (`isSimulatedDemo: true`, `publishedEligible: false`).
- **Bảo toàn Final Design Lock & Business Rules:** Toàn bộ kết quả **Phase 1–4** (Homepage `/` khóa thiết kế Contemporary Saigon, Motion Design System, Phase 2 Food Session 10-stage Engine, Phase 3 Fair Discovery & Surprise Me, Phase 4A–4F Vendor Profile & MapLibre GL JS + OpenFreeMap) và các Business Rules đã phê duyệt (D01–D30, BR05/BR06/BR11/BR13/BR23) được giữ nguyên vẹn.

### 2.2. Trạng thái kiểm định kỹ thuật tại thời điểm khóa Checkpoint
*(Không chỉnh sửa mã nguồn ứng dụng sau khi vượt qua vòng kiểm định cuối cùng của Gate 4.2)*

| Hạng mục kiểm định | Kết quả khóa Checkpoint |
|---|---|
| Unit & Integration Tests (`npx --yes tsx --test src/lib/*.test.ts`) | **56 / 56 PASS** |
| TypeScript Check (`npm run lint` / `tsc --noEmit`) | **PASS (0 lỗi)** |
| Demo Build (`npm run build`) | **PASS** |
| Production Bundle Candidate DB Strip (`APP_DATA_MODE=production npx vite build`) | **PASS (`0` bản ghi Candidate DB trong JS bundle)** |
| Visual QA 6 Viewports (`360, 390, 768, 1024, 1280, 1440px`) | **PASS (`0px` overflow, `0` broken images, `0` console errors)** |
| Regression 7 Route cốt lõi (`/`, `/food-session`, `/results`, `/surprise`, `/vendors/demo-v02`, `/vendors/com-chay-dieu-huong`, `/vendors/demo-v09` → 404) | **PASS (100%)** |
| Real Browser Map Benchmarks (`N=30, 100, 300, 1.000`, `4x CPU + Slow 4G`, WebGL/Offline Fallback) | **ĐÃ ĐO THỰC TẾ & GHI NHẬN** (`docs/GATE_4_2_FINAL_ACCEPTANCE_AUDIT.md`) |

---

## 3. Danh mục bàn giao Phase 4 (4A–4F)

### 3.1. Mã nguồn & Mô-đun cốt lõi
- `src/lib/vendor-profile-model.ts` & `src/lib/vendor-profile-model.test.ts` — Mô hình hồ sơ quán 5 chiều trạng thái, phân loại độ chính xác vị trí, nhận diện chính xác 19/127 quán trên đường đổi tên `D1/D2/D3`.
- `src/lib/map-data-policy.ts` — Tách bạch 5 lớp dữ liệu bản đồ, chuẩn hóa/từ chối `(0,0)` & `null`, 3 từ điển địa danh Bình Thạnh, khử GPS cá nhân trước khi lưu `sessionStorage`, dữ liệu Synthetic Demo Fixtures & benchmark fixtures.
- `src/lib/map-engine-adapter.ts` & `src/lib/map-engine-adapter.test.ts` — Bộ chuyển đổi cô lập MapLibre GL JS v5 + OpenFreeMap, bảng màu Contemporary Saigon, GeoJSON điểm/đa giác vùng, Smart Fit Bounds, kiểm thử đơn vị Gate 4.1–4.2.
- `src/components/InteractiveMapLibreView.tsx` — Bản đồ vector MapLibre + WebGL clustering, marker không chỉ dựa vào màu sắc, Quick Preview Card, Map Legend, Search This Area, Locate Me opt-in, Attribution luôn rõ, WebGL/Offline fallback.
- `src/pages/ExplorePage.tsx` — Desktop Split-View, Mobile Map-First + 3-state Bottom Sheet, phân trang danh sách đồng bộ (`24` mục/trang), giữ nguyên ngữ cảnh phiên, cô lập Candidate DB theo `APP_DATA_MODE` & `ENABLE_REAL_PILOT`.
- `src/components/BinhThanhMap.tsx` — Sơ đồ minh họa SVG (gắn nhãn minh họa rõ ràng) làm lớp dự phòng trực tiếp.
- `src/lib/binh-thanh-catalog.ts`, `src/lib/binh-thanh-map.ts`, `vite.config.ts` — Guard fail-closed runtime + Vite plugin loại bỏ Candidate DB khỏi production bundle.
- `src/lib/demo-session-store.ts`, `src/components/VendorDialogs.tsx`, `src/pages/VendorProfilePage.tsx`, `src/pages/AdminDashboardPage.tsx` — Hồ sơ quán thống nhất & quy trình báo cáo cộng đồng (`not_found`, `suggestedLocationNote`, `pending_review`, nhãn Demo cục bộ).

### 3.2. Tài liệu & Bằng chứng nghiệm thu Phase 4
- `docs/PHASE_4B_MAP_RESEARCH_AND_BLUEPRINT.md` — Nghiên cứu công nghệ bản đồ, ma trận trọng số đã hiệu chỉnh (`8.775`), phân tích chi phí & kiểm toán 127 hồ sơ Bình Thạnh.
- `docs/PHASE_4C_4F_MAP_DELIVERY.md` — Báo cáo triển khai Phase 4C–4F.
- `docs/GATE_4_2_FINAL_ACCEPTANCE_AUDIT.md` — Báo cáo kiểm định cuối cùng Gate 4.2 (privacy, Candidate DB isolation, real Chromium map benchmarks, 6-viewport visual QA, Phase 5 Readiness Review).
- `docs/DECISIONS.md` (`D25–D30`) & `CHANGELOG.md` (`Rev 9–Rev 12`).
- Bằng chứng hình ảnh & video tại `.aistudio/artifacts/computer_use/`: `r15-vw-1440.png`, `r16-vw-1280.png`, `r16-vw-1024.png`, `r15-vw-768.png`, `r16-vw-390.png`, `r16-vw-360.png`, `r16-gate42-audit-walkthrough.webm`.

---

## 4. Bốn hạng mục tồn đọng chuyển chính thức vào đầu Phase 5 (`D30`)

| # | Hạng mục chuyển giao đầu Phase 5 | Mục tiêu xử lý trong Phase 5 |
|---|---|---|
| **P5-B1** | **Khắc phục chồng lấn `Map Legend` và `Quick Preview` tại `1280px`** | Tự động đóng `Map Legend` khi chọn marker (hoặc tối ưu vị trí tương hỗ) và xác minh lại tại `1280px`. |
| **P5-B2** | **Tách hoàn toàn Candidate Database khỏi frontend bundle** | Di chuyển 127 hồ sơ Candidate DB sang bảng nội bộ trên cơ sở dữ liệu (Supabase/Postgres) với chính sách RLS/RBAC chỉ dành cho Admin; không phục vụ qua JSON tĩnh phía client kể cả ở luồng Demo/Staging. |
| **P5-B3** | **Kiểm thử lại hiệu năng bản production trên mobile** | Chạy lại bộ đo hiệu năng MapLibre + bundle thực tế từ bản `vite build` / production preview (không phải Vite dev server) trên cấu hình mobile throttling (`4x CPU + Slow 4G`). |
| **P5-B4** | **Duy trì cơ chế fallback khi OpenFreeMap không khả dụng** | Bảo toàn lớp dự phòng sang Danh sách quán + Sơ đồ minh họa `BinhThanhMap` SVG (WebGL/Offline/tile outage) và giữ sạch giao diện `MapEngineAdapter` để sẵn sàng nâng cấp Protomaps `.pmtiles` khi được duyệt. |

---

## 5. Khẳng định sẵn sàng chuyển giao

- **Phase 4 (4A–4F):** Đã hoàn thành, nghiệm thu chính thức tại Gate 4.2 và khóa checkpoint `CHECKPOINT-P4-GATE42-20261127`.
- **Phase 5 (Database, Supabase & Admin):** Chưa khởi chạy bất kỳ thay đổi mã nguồn, schema hay kết nối DB nào; hệ thống ở trạng thái sạch, sẵn sàng tiếp nhận **Master Prompt Phase 5** từ Product Owner.
