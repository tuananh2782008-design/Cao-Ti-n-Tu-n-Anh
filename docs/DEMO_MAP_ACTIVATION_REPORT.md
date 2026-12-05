# DEMO_MAP_ACTIVATION_REPORT — GÓC ĂN NGON V4.0

**Ngày lập báo cáo:** 2026-11-30  
**Quyết định nghiệp vụ:** `D38 — Demo Real-World Map Activation V4.0`  
**Trạng thái cấu hình:** `APP_DATA_MODE=demo`, `ENABLE_REAL_PILOT=false`, `PILOT_KILL_SWITCH=false`, SQLite Local Backend (`data/.local_backend/goc_an_ngon_phase5.sqlite`).  
**Trạng thái Gate 5.1 gốc:** Giữ nguyên **CHƯA PHÊ DUYỆT** (`LOCAL BACKEND READY — REMOTE SUPABASE BLOCKED`; tạm hoãn theo quyết định PO).

---

## 1. Tóm Tắt Thực Thi & Đối Soát Số Liệu Thực Tế

- **Pre-change checkpoint:** `data/.local_backend/backups/checkpoint_v40_pre.sqlite` (`327,680` bytes, `PRAGMA integrity_check = ok`, SHA-256 `d4a66cd413a41271`).
- **Tệp nguồn nguyên vẹn:** `data/demo/binh_thanh_places.json` (`127` hồ sơ, SHA-256 `303e571a48d3ee6a`, không chỉnh sửa).
- **Đối soát 127/127 Vendor ID (`bt-001`..`bt-127`):**
  - **Level A (`Online Matched Venue`):** **1** (`bt-033 Bún Bò Huế Kim Hương`, OSM `way/1466439116`, pin `A·Q`)
  - **Level B (`Address Matched`):** **69** (**3** có OSM address node pin `B·ĐC`: `bt-008`, `bt-061`, `bt-075`; **66** chuẩn hóa địa chỉ cố định, `lat = null, lng = null`, chỉ đường Google Maps `address_dir`, **0** pin bịa)
  - **Level C (`Landmark or Area Matched`):** **52** (100% mốc công cộng / đầu hẻm OSM ODbL 1.0, pin `C·Mốc` + chỉ đường đến mốc nhận diện)
  - **Level D (`Unresolved or Review Required`):** **5** (`bt-034`, `bt-035` `duplicate_review`, `bt-051`, `bt-095` 2 địa chỉ `"hoặc"`, `bt-102` 2 địa chỉ `"hoặc"` → `0` pin, chỉ mở Google Maps Search `search_only`)
  - **Tổng marker tham khảo trên MapLibre:** **56** (`1` A + `3` B + `52` C, 100% `ODbL-1.0`).
  - **Độ phủ hành động Google Maps:** **127/127** (`70` chỉ đường địa điểm/địa chỉ + `52` chỉ đường mốc nhận diện + `5` tìm kiếm Google Maps; `0` unavailable).
  - **Xác minh thực địa & Công bố:** `field_verified = 0`, `verified_point = 0`, `published_vendors = 0`.
- **Kiểm chứng tự động & Bảo mật:**
  - Automated Tests: **`82/82` PASS** (`npx --yes tsx --test src/lib/*.test.ts server/phase5-backend.test.ts`).
  - Build & TypeScript: `vite build` **PASS**, `tsc --noEmit` **PASS** (`0` lỗi).
  - Kiểm toán rò rỉ `dist/`: **`0`** chuỗi Candidate DB (`bt-001`, `Bún Bò Huế Kim Hương`, `candidate_location_enrichments`), **`0`** secret trong bundle công khai.
  - Kiểm thử trình duyệt thật (Playwright Chromium — 2 vòng, 6 viewport `1440 / 1280 / 1024 / 768 / 390 / 360px` + WebGL fallback + Offline fallback): **`0` console errors**, đã phát hiện và sửa triệt để 2 lỗi thực tế từ Vòng 1 (React state update khi mở Legend + chồng chữ pill/search ở `390px` & `1280px`), xác minh sạch ở Vòng 2.

---

## 2. Ma Trận Nghiệm Thu Chi Tiết (`DM-01` – `DM-23`)

| ID | Tiêu chí | Expected Result | Actual Result | Evidence | Status |
| :--- | :--- | :--- | :--- | :--- | :---: |
| **DM-01** | Bảo toàn 127 hồ sơ nguồn | `data/demo/binh_thanh_places.json` nguyên vẹn 127 hồ sơ, không xóa/sửa | Giữ nguyên 127 hồ sơ (`bt-001`..`bt-127`), SHA-256 `303e571a48d3ee6a`; backup pre-change `checkpoint_v40_pre.sqlite` toàn vẹn | `checkpoint_v40_pre.sqlite`, `phase5-backend.test.ts` | **PASS** |
| **DM-02** | Đối soát đầy đủ 127 Vendor ID | `A + B + C + D = 127`, `notLookedUp = 0`, không thiếu/trùng ID | `1 + 69 + 52 + 5 = 127/127`, `lookedUpCount = 127`, `notLookedUpCount = 0` | `docs/LOCATION_MATCH_REPORT.md`, `location_enrichment_audit_snapshot.json` | **PASS** |
| **DM-03** | Có trạng thái nghiên cứu và vị trí cho từng hồ sơ | Mỗi hồ sơ có `location_match_level`, `review_status`, `review_notes`, `navigation_target_type` | Đủ 127 bản ghi trong bảng `candidate_location_enrichments` và Admin Tab *Vị trí 127 quán* | `server/db-store.ts`, `v40-r1-admin-locations-1440.png` | **PASS** |
| **DM-04** | Tọa độ sử dụng có nguồn và quyền sử dụng phù hợp | 100% pin MapLibre có `locationSourceUrl` + `sourceLicense = 'ODbL-1.0'` | `56/56` pin MapLibre trích xuất từ OSM Overpass ODbL 1.0, hiển thị attribution & link OSM | `docs/LOCATION_SOURCE_REGISTER.md`, `v40-r1-explore-1440-levelA.png` | **PASS** |
| **DM-05** | Không tạo GPS giả | `0` tọa độ `(0,0)`, `0` tâm FTU/quận gán cho quán thiếu tọa độ, `66` Level B thiếu node & `5` Level D giữ `null` | `71/127` hồ sơ giữ `lat=null, lng=null`; API chặn `400` cho `(0,0)` & ngoài Bình Thạnh | `validateEnrichmentCoordinate`, `phase5-backend.test.ts` | **PASS** |
| **DM-06** | Không giả mạo xác minh thực địa | `field_verified = 0`, `verified_point = 0`, không dùng nhãn "Đã xác minh thực địa" | SQLite `field_verified = 0`; API trả `400 FIELD_VERIFICATION_FORBIDDEN` nếu gửi `fieldVerified=true`; UI ghi rõ *Chưa được khảo sát thực địa* | `server/api-routes.ts`, `phase5-backend.test.ts`, `v40-r1-vendor-profile-1440.png` | **PASS** |
| **DM-07** | MapLibre hiển thị đúng các vị trí đủ điều kiện | Lớp MapLibre trong Internal Preview hiển thị `56` pin (`A·Q`, `B·ĐC`, `C·Mốc`) tách biệt hoàn toàn 16 demo fixture | Hiển thị đúng `56` pin OSM ODbL theo biểu tượng riêng, không trộn 16 fixture mô phỏng | `InteractiveMapLibreView.tsx`, `v40-r1-explore-1440-levelA.png` | **PASS** |
| **DM-08** | Quán thiếu tọa độ vẫn xuất hiện trong danh sách | Danh sách Explore hiển thị đủ 127 hồ sơ; chọn quán thiếu pin không pan tới điểm giả & giải thích rõ lý do | Danh sách hiển thị đủ `127` quán (kể cả `71` quán không pin); Quick Preview & Profile nêu rõ lý do chưa ghim pin và mở nút chỉ đường/tìm kiếm phù hợp | `ExplorePage.tsx`, `v40-r2-explore-390-mobile.png` | **PASS** |
| **DM-09** | Smart Local Search hoạt động trên 127 hồ sơ | Tìm theo tên có/không dấu, món, hẻm, đường cũ/mới (`D2`, `XVNT`, `FTU`), có fallback Google Maps khi 0 kết quả | Kiểm thử live trên Chromium với `D2`, `XVNT`, `FTU` trả đúng danh sách từ 127 hồ sơ; truy vấn `xyz12345` hiện nút `"Tìm địa điểm này trên Google Maps"` | `ExplorePage.tsx`, Playwright Round 2 QA | **PASS** |
| **DM-10** | Google Maps Search hoạt động với truy vấn hợp lệ | URL chuẩn `https://www.google.com/maps/search/?api=1&query=...` mã hóa đúng tiếng Việt & ký tự đặc biệt | Unit test xác minh encoding tiếng Việt/ký tự đặc biệt + guard `isSafeGoogleMapsUrl` chống open redirect; verified live trên Profile & Level D | `google-maps-url-builder.test.ts`, `v40-r1-vendor-profile-1440.png` | **PASS** |
| **DM-11** | Google Maps Directions hoạt động theo mức vị trí | Level A (`coord_dir`), Level B (`address_dir`), Level C (`landmark_dir`), Level D (`search_only`), tích hợp đủ Explore/Preview/Profile/Results/Surprise | Toàn bộ 6 màn hình dùng chung `VendorNavigationAction` + `google-maps-url-builder.ts`; `70` chỉ đường địa điểm/địa chỉ + `52` mốc + `5` tìm kiếm | `VendorNavigationAction.tsx`, `google-maps-url-builder.test.ts`, Playwright R1/R2 | **PASS** |
| **DM-12** | Không chỉ đường nhầm chi nhánh đã biết | `bt-035` (`duplicate_review`) không bị gộp vào `bt-033`; `bt-095` & `bt-102` (2 địa chỉ `"hoặc"`) không tự chọn 1 nhánh | `bt-035`, `bt-095`, `bt-102` đều giữ ở Level D (`needs_review`, `lat=null`, `search_only`); `bt-033` chỉ trỏ đúng `118 Phan Văn Trị` | `LOCATION_MATCH_REPORT.md`, `phase5-backend.test.ts` | **PASS** |
| **DM-13** | Hàng rong được biểu diễn đúng độ chính xác | Không có pin cửa quán giả / không GPS thời gian thực / chỉ đường đến mốc nhận diện ghi rõ cảnh báo | Xe đẩy/hàng rong/khu vực phân loại Level C (`C·Mốc`, nhãn *Khu vực bán tham khảo*) hoặc Level D, giữ nút báo cáo không tìm thấy/dời chỗ | `location-enrichment-pipeline.ts`, `InteractiveMapLibreView.tsx` | **PASS** |
| **DM-14** | Demo Navigation không vô hiệu hóa D14 gốc | Tách 3 cờ quyền; Public Demo chặn chỉ đường; Real Pilot giữ nguyên điều kiện `verified_point` & D14 | `evaluateSplitNavigationPolicy` tách `canSearchExternalMap`, `canNavigateInInternalDemo`, `canNavigateInRealPilot`; unit test PASS 100% | `google-maps-url-builder.ts`, `google-maps-url-builder.test.ts` | **PASS** |
| **DM-15** | Candidate Database không rò rỉ công khai | Public Demo chỉ trả 18 synthetic places; `dist/` có `0` chuỗi Candidate DB; không lưu token/candidate vào `localStorage`/`sessionStorage` | `grep` trên `dist/` = `0` chuỗi Candidate DB; Public API trả `404` cho slug `bt-*`; token & 127 hồ sơ chỉ nằm trong React memory | `vite.config.ts`, `dist/` leak audit, `phase5-backend.test.ts` | **PASS** |
| **DM-16** | Không phụ thuộc Supabase | Toàn bộ tính năng V4.0 chạy trơn tru trên SQLite Local Backend; giữ nguyên mã nguồn & migration Supabase `0001–0007` | Server & UI chạy hoàn hảo với `supabaseConfigured: false`; toàn bộ `SupabasePhase5DataProvider` & `0001–0007` nguyên vẹn | `server/db-store.ts`, `supabase/migrations/0007_*.sql` | **PASS** |
| **DM-17** | Không tự kích hoạt Real Pilot | `APP_DATA_MODE=demo`, `ENABLE_REAL_PILOT=false`, `PILOT_KILL_SWITCH=false`, `published_vendors = 0` | Xác minh trực tiếp SQLite (`published_vendors = 0`) và `GET /api/health` | `server/api-routes.ts`, SQLite audit | **PASS** |
| **DM-18** | Final Design Lock được bảo toàn | Không đổi palette `#093B2C/#F7EFDC/#D89C42`, typography `Oswald/Inter`, layout Homepage, motion | Không sửa `LandingPage.tsx`/`EditorialHero.tsx`/design tokens; không còn nhãn kỹ thuật `"Tắt theo D14"` trên UI | `v40-r1/r2` screenshots | **PASS** |
| **DM-19** | Không suy giảm Phase 2–5 | 75 bài test cũ + test mới đều PASS; Food Session max 5, Fair Discovery, Surprise Me, Admin Dashboard hoạt động bình thường | **`82/82` automated tests PASS** (`75` cũ + `7` mới V4.0); Playwright kiểm thử qua Food Session, Results, Surprise Me, Explore, Profile, Admin | `npx tsx --test`, Playwright Round 2 QA | **PASS** |
| **DM-20** | Có báo cáo nguồn dữ liệu và giới hạn | Tài liệu đầy đủ đăng ký nguồn, giới hạn độ phủ OSM, lý do `66` Level B chưa có pin & `5` Level D | Hoàn thiện đầy đủ 6 tài liệu V4.0 + cập nhật 5 tài liệu lõi dự án | `docs/LOCATION_SOURCE_REGISTER.md`, `docs/LOCATION_MATCH_REPORT.md` | **PASS** |
| **DM-21** | Có bằng chứng kiểm thử Desktop và Mobile | Kiểm thử thực tế 6 viewport (`1440/1280/1024/768/390/360px`) + WebGL/Offline fallback với `0` console error | 2 vòng Chromium thật (chụp ảnh kiểm tra trực quan ở `1440`, `1280`, `390` + đo overflow/controls ở đủ 6 viewport + `?forceNoWebgl=1` + `?forceOfflineMap=1`), `0` console errors | `.playwright-cli/v40-r1-*.png`, `.playwright-cli/v40-r2-*.png`, `console-*.log` | **PASS** |
| **DM-22** | Không phát sinh chi phí ngoài phê duyệt | `$0` — không API trả phí, không Google Billing Account | 100% OSM ODbL 1.0 + OpenFreeMap + Official Google Maps URLs (`api=1`, không key) | `docs/LOCATION_SOURCE_REGISTER.md`, codebase grep | **PASS** |
| **DM-23** | Không còn P0/P1 trong phạm vi Demo | `0` lỗi P0/P1 về dữ liệu, bảo mật, UI overlap, build, lint, console | 2 lỗi tìm thấy ở Vòng 1 (React state update trong render + overlap Legend/pill `390px`/`1280px`) đã sửa và xác minh sạch ở Vòng 2; `vite build` & `tsc --noEmit` PASS | Playwright Round 2 QA, `compile_applet`, `lint_applet` | **PASS** |

---

## 3. Kết Luận Tại Demo Map Acceptance Gate

**Trạng thái đề xuất:** **`DEMO MAP READY FOR PRODUCT OWNER APPROVAL`**

- Toàn bộ **23/23 tiêu chí `DM-01` – `DM-23`** đạt **PASS** trong phạm vi **Functional MVP Demo**.
- Mọi hồ sơ trong **127/127 Candidate Database** đã được đối soát, phân loại trung thực (`1` A + `69` B [`3` OSM pin + `66` address-only] + `52` C + `5` D), và có phương án tra cứu/chỉ đường Google Maps phù hợp với độ chính xác thực tế mà không bịa GPS hay giả mạo khảo sát thực địa.
- **Dừng tại Demo Map Acceptance Gate** để Product Owner trực tiếp trải nghiệm và phê duyệt; không tự phê duyệt, không kích hoạt Real Pilot, và chưa bắt đầu Phase 6.

---

## 4. Cập Nhật Tái Kiểm Toán G5D V4.1 (`D39` — 2026-12-01)

Trong đợt nghiệm thu độc lập **G5D V4.1** (`docs/GATE_5D_FINAL_ACCEPTANCE_REPORT.md`), các số liệu đối soát V4.0 ở trên đã được hiệu chỉnh chính xác hơn sau khi kiểm tra trực tiếp từng đối tượng trên OpenStreetMap API 0.6:
- **Sửa lỗi sai quận (`DEF-G5D-02`):** Đã loại khớp nhầm Q. Gò Vấp của `bt-061` (hạ trung thực từ Level B1 xuống **Level B2** `address_dir`, `lat=null`) và loại khớp nhầm Q. Phú Nhuận của 4 quán Thanh Đa (`bt-081, bt-086, bt-096, bt-104` chuyển về *Chợ Thanh Đa* / *Công viên Thanh Đa*).
- **Số liệu chuẩn sau kiểm toán V4.1 (`127/127`):** **`1` Level A + `69` Level B (`2` B1 pin `B·OSM` + `67` B2 địa chỉ `B·ĐC`) + `52` Level C + `5` Level D = `55` pin tham khảo MapLibre** trên **`30` tọa độ OSM duy nhất** (**`9` mốc dùng chung**, hỗ trợ chọn từng quán qua `shared-landmark-picker` không tạo tọa độ lệch giả).
- **Độ bền & kiểm chứng:** Đóng gói nguồn OSM ODbL tại `server/data/osm_binh_thanh_odbl_reference.json` (`DEF-G5D-01`), đạt **`85/85` automated tests PASS** và kiểm thử sống **38/38 URL Google Maps** thành công trên Chromium thật.
