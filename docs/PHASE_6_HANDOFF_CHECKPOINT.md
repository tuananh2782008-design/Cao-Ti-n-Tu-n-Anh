# GÓC ĂN NGON — TÀI LIỆU BÀN GIAO & CHECKPOINT CUỐI PHASE 6 (G5D & GATE 6 APPROVED)

- **Mã Checkpoint:** `CHECKPOINT-P6-GATE6-20261201`
- **Ngày phê duyệt chính thức:** `2026-12-01`
- **Người phê duyệt:** Product Owner
- **Quyết định quản trị:** `D41` (`docs/DECISIONS.md`) · `CHANGELOG V4.2 Rev 21`
- **Trạng thái G5D Final Demo Acceptance V4.1:** **`OFFICIALLY APPROVED (FUNCTIONAL MVP DEMO)`** *(giữ nguyên `28 PASS / 2 PARTIAL (P2) / 0 FAIL`, `97.5/100`)*
- **Trạng thái Gate 6 Analytics & Social Impact V4.2:** **`OFFICIALLY APPROVED (FUNCTIONAL MVP DEMO)`** *(`45/45 PASS` sau khi đóng `G6-01`)*
- **Trạng thái dự án hiện tại:** **`PHASE 7 READY`** *(Khóa toàn bộ phạm vi tính năng Phase 1–6 — không bổ sung tính năng mới cho đến khi nhận Master Prompt Phase 7)*

---

## 1. Phạm Vi Phê Duyệt & 7 Giới Hạn Được Chấp Thuận Chính Thức (`D41`)

Product Owner chính thức phê duyệt **G5D V4.1** và **Gate 6 V4.2** trong phạm vi **Functional MVP Demo phục vụ môn học Vibe Coding**, đồng thời ghi nhận và chấp nhận đầy đủ 7 giới hạn đã báo cáo trung thực:

1. **Remote Supabase** tiếp tục được tạm hoãn (bộ migration `0001–0008` và `SupabasePhase5DataProvider` được bảo toàn nguyên vẹn ở trạng thái sẵn sàng cho tương lai).
2. **Gate 5.1 gốc** vẫn giữ nguyên trạng thái **chưa được phê duyệt**.
3. **Real Pilot** tiếp tục khóa (`APP_DATA_MODE=demo`, `ENABLE_REAL_PILOT=false`, `PILOT_KILL_SWITCH=false`, `0` hồ sơ công bố thật).
4. **Chưa có dữ liệu nghiên cứu UX trên sinh viên thật** (`E2`/`E3` chuyển giao sang Phase 7).
5. **Fair Discovery Experiment** là **bằng chứng mô phỏng có kiểm soát mức `E1`**, không phải hành vi thực địa.
6. **Dữ liệu vị trí trực tuyến** (`55` pin OSM `ODbL 1.0`, `122/127` phương án chỉ đường Google Maps + `5` tìm kiếm dự phòng) **không đồng nghĩa với xác minh thực địa** (`0` `field_verified`, `0` `verified_point`, `0` GPS giả).
7. **Toàn bộ KPI chưa đo** (`KPI-01`–`KPI-04`, `KPI-07`–`KPI-09`) phải giữ nguyên trạng thái **`NOT MEASURED`**, **`DEFERRED_REAL_PILOT`**, hoặc **`NOT_MEASURABLE_PRIVACY`**; không tự chuyển bất kỳ tiêu chí chưa kiểm chứng nào sang `PASS`.

---

## 2. Trạng Thái Baseline & Sao Lưu SQLite Được Khóa Tại Checkpoint

### 2.1. Bản Sao Lưu Khóa Cuối Phase 6 (`VACUUM INTO`)
- **Tệp sao lưu:** `data/.local_backend/backups/checkpoint_phase6_approved_final.sqlite`
- **Dung lượng:** `626,688 bytes`
- **SHA-256:** `13e4b7fb112abc62d153982a0df64499d1e71ba4cd6e87045651522bfd8b40d5`
- **Kiểm định khôi phục cô lập (`/tmp`):** `PRAGMA integrity_check = ok`

### 2.2. Đối Soát Bản Ghi Trong Snapshot Khóa
| Lớp dữ liệu / Bảng | Số lượng xác minh | Ghi chú kỷ luật |
| :--- | :-: | :--- |
| `candidate_vendors` | **`127`** (`126 candidate` + `1 duplicate_review`) | Toàn vẹn 100%, không công bố ra Public Demo hay bundle `dist/` |
| `candidate_location_enrichments` | **`127`** (`55` pin OSM trên `30` tọa độ riêng / `9` mốc chung) | `0` `field_verified`, `0` GPS giả, `122` chỉ đường + `5` tìm kiếm |
| `vendors` (`status = 'published'`) | **`0`** | Real Pilot khóa (`ENABLE_REAL_PILOT=false`) |
| `admin_profiles` | **`0`** (`needsBootstrap: true`) | Sẵn sàng Product Owner khởi tạo tài khoản Owner sạch |
| `fair_discovery_experiments` (`E1`) | **`6`** (seed `20261201`) | Flagship 500 phiên 127 quán (`9554753feeedfa25`): Coverage `37.63% → 69.89%` (`+32.26 pp`), `0` HC violations |
| `exposure_events` | **`0`** | Không bị nhiễm từ mô phỏng Fair Discovery Lab |
| `ux_research_records` | **`0`** | Sẵn sàng thu thập thực nghiệm AB/BA ở Phase 7 |

---

## 3. Khóa Phạm Vi Tính Năng Đã Nghiệm Thu (Phase 1 – Phase 6)

*(Không thay đổi mã nguồn ứng dụng kể từ bản kiểm định cuối cùng đạt Gate 6)*

| Hạng mục khóa phạm vi | Trạng thái khóa |
| :--- | :--- |
| **Phase 1 — UI/UX & Final Design Lock** | Khóa giao diện Contemporary Saigon, typography, responsive 6 viewport |
| **Phase 2 — Food Session & Smart Filtering** | Khóa pipeline 10 bước, lọc cứng không tự nới, tối đa 5 quán (`D01`), dị ứng fail-closed (`BR13`) |
| **Phase 3 — Fair Discovery & Surprise Me** | Khóa công thức `E=(I+2)/(N+4)`, band 10 điểm, `w=0.2+0.8*F`, Surprise Me `1+2` reroll không lặp |
| **Phase 4 — Vendor Experience & Advanced Map** | Khóa MapLibre GL JS + OpenFreeMap + Fallback, 5 chiều trạng thái, Smart Local Search |
| **Phase 5 + V4.0/V4.1 (G5D)** | Khóa Local SQLite Backend, 6-role RBAC, Internal Preview (`D34`), OSM `ODbL 1.0` extract (`55` pins), Shared Landmark Picker (`Mốc·N`), Split `D14/D38` Google Maps URLs (`api=1`, `$0`) |
| **Phase 6 (Gate 6)** | Khóa 42-event Analytics Registry (D11 client+server, idempotency, PII scrubber), 5 bảng SQLite + PG `0008`, 9-section lazy-loaded Admin Analytics (`183 KB`), Presentation View, Counterfactual Fair Discovery Lab (`E1`), Social Impact (`E0–E5`), AB/BA UX Research tool, 6 báo cáo CSV UTF-8 BOM chống Formula Injection |

### Kiểm Định Kỹ Thuật Tại Thời Điểm Khóa Checkpoint
- **Automated Tests (`npx --yes tsx --test src/lib/*.test.ts server/*.test.ts`):** **`89 / 89 PASS`** (`0` FAIL, `0` SKIPPED)
- **Production Build (`compile_applet` / `vite build`):** **PASS** (`0` Candidate DB / OSM / secret leaks in `dist/assets/`)
- **TypeScript Check (`lint_applet` / `tsc --noEmit`):** **PASS** (`0` lỗi)
- **Ma trận nghiệm thu:** `G5D` **`28 PASS / 2 PARTIAL (P2) / 0 FAIL`** (`97.5/100`) · `Gate 6` **`45 / 45 PASS`** (`0 P0/P1`)

---

## 4. Trạng Thái Chuyển Tiếp — `PHASE 7 READY`

- Toàn bộ phạm vi tính năng Phase 1–6 đã được **đóng băng (Feature Freeze)**.
- **Không bổ sung tính năng mới** và **chưa khởi chạy Phase 7** cho đến khi nhận **Master Prompt Phase 7** từ Product Owner.
- Đầu vào bàn giao sẵn sàng cho Phase 7: Bản Demo ổn định, Analytics đang hoạt động, giao thức AB/BA UX Testing (`15–30` sinh viên), Presentation Evidence Pack (`docs/SOCIAL_IMPACT_AND_USER_RESEARCH.md`), và checkpoint SQLite đã xác minh khôi phục.
