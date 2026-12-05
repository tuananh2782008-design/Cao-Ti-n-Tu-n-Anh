# FAIR_DISCOVERY_EVALUATION — GÓC ĂN NGON (Phase 6C V4.2)

**Cập nhật:** 2026-12-01  
**Mức bằng chứng:** **`E1 — Controlled Counterfactual Simulation Evidence`** (bằng chứng mô phỏng định lượng có thể tái lập 100%, **không phải** dữ liệu hành vi thực địa).  
**Lệnh tái lập chính thức:**
```bash
npx --yes tsx scripts/run-fair-discovery-experiment.ts
```

---

## 1. Bảo Toàn Tuyệt Đối Công Thức Fair Discovery (Algorithm Preservation)

Phase 6C tái sử dụng trực tiếp động cơ lõi (`src/lib/food-session-engine.ts`, `src/lib/fair-discovery-engine.ts`, `src/lib/exposure-manager.ts`) và **không thay đổi bất kỳ hệ số hay ràng buộc nào đã phê duyệt (`D01`, `D03`, `D05`, `D07`, `D10`, `D11`)**:

1. **Hard Constraints & Zero Silent Relaxation:** Lọc cứng ngân sách, khung giờ (`Asia/Ho_Chi_Minh`), khoảng cách, danh mục, chế độ chay/dị ứng (fail-closed `BR13`). Không tự nới lọc khi trả về 0 kết quả.
2. **Food Session Cap:** Tối đa **5 quán duy nhất** mỗi phiên (`D01`).
3. **10-Point Relevance Protection Bands:** Nhóm ứng viên đủ điều kiện vào các dải điểm liên quan rộng `10` điểm (`90–100`, `80–89`, ...) để chỉ cân bằng độ hiển thị **bên trong nhóm có độ phù hợp tương đương**.
4. **Exposure Ratio:** `E = (I + 2) / (N + 4)` (Cold-Start Prior trung tính `E = 0.500` khi `I = 0, N = 0`).
5. **Fairness Score & Tie-Breaking:** `F = 1 - E`; ưu tiên `E` thấp hơn trong cùng dải relevance, phá hòa xác định theo `lastGeneratedAt` và `SHA-256(sessionId | vendorId)`.
6. **Surprise Me Weighted RNG:** Trọng số `w = 0.2 + 0.8 * F`, tối đa `1` lần mở + `2` lần đổi (`3` quán duy nhất không lặp).
7. **Cách ly sổ cái tuyệt đối:** `server/fair-discovery-lab.ts` sử dụng `InMemoryExposureLedger` độc lập trong RAM. Sau khi chạy toàn bộ 6 thí nghiệm (3,100 phiên mô phỏng), biến thiên trên bảng thật `analytics_events` = **`0`** và `exposure_events` = **`0`**.

---

## 2. Giao Thức Thí Nghiệm Counterfactual (Experiment Protocol)

- **Seed xác định (PRNG Mulberry32):** `20261201`. Chạy lại 2 lần với cùng cấu hình cho kết quả giống hệt nhau đến chữ số thập phân cuối cùng (đã kiểm định tự động trong `server/phase6-analytics.test.ts`).
- **Tập truy vấn sinh viên Bình Thạnh có kiểm soát:** Phân bổ đa dạng ngân sách (`<= 35k`, `<= 50k`, `<= 80k`, không giới hạn), nhóm món (`cơm`, `bún/phở`, `ăn vặt`, `lẩu/nướng`, `chay`, `nước uống`, tất cả), thời điểm trong ngày và tùy chọn chay.
- **Ba cơ chế so sánh song song trên cùng chuỗi phiên:**
  1. **Baseline A (Relevance-Only Deterministic):** Luôn chọn Top-5 theo điểm liên quan cao nhất + phá hòa cố định theo mã quán (mô phỏng hành vi thuật toán xếp hạng truyền thống không có Fair Discovery).
  2. **Sensitivity Baseline (Relevance-Only + Tie-Break Rotation):** Xoay vòng ngẫu nhiên các quán cùng điểm liên quan tuyệt đối (kiểm chứng giá trị gia tăng thực sự của Fair Discovery vượt trên việc chỉ xoay vòng hòa điểm).
  3. **Treatment B (GÓC ĂN NGON Fair Discovery):** Thuật toán Fair Discovery thực tế của sản phẩm (`E=(I+2)/(N+4)` + dải 10 điểm).
- **Hai giả định hiển thị (Exposure Models):**
  - `full_card_visibility`: Toàn bộ 5 thẻ trong kết quả Food Session đều đạt điều kiện D11 (`>=50%`, `>=1s`).
  - `position_decay_model`: Xác suất người dùng cuộn tới thẻ giảm theo vị trí (`#1: 1.00`, `#2: 0.90`, `#3: 0.78`, `#4: 0.65`, `#5: 0.52`).

---

## 3. Kết Quả Thí Nghiệm Thực Tế (6 Benchmarks Đã Tái Lập & Lưu Trong SQLite)

**Dataset hashes:**
- `internal_preview_127` (`n = 127` hồ sơ Candidate DB Bình Thạnh): SHA-256 prefix `9554753feeedfa25`.
- `public_demo_18` (`n = 18` địa điểm mô phỏng Public Demo): SHA-256 prefix `4de8b704f0690a49`.

| # | Tập dữ liệu | Chế độ | Số phiên | Mô hình hiển thị | Eligible (`N>=1`) | Coverage (A → Sensitivity → **Fair B**) | Never-Exposed (A → **B**) | Gini (A → **B**) | Jain Index (A → **B**) | Top-20% Share (A → **B**) | Cold-Start Coverage (A → **B**) | Mean Relevance (A → **B**, Δ) | HC / Repeat Violations | Thời gian chạy |
| :-: | :--- | :--- | :-: | :--- | :-: | :--- | :-: | :-: | :-: | :-: | :-: | :--- | :-: | :-: |
| 1 | `internal_preview_127` | Food Session | `100` | `full_card_visibility` | `93` | `37.63%` → `43.01%` → **`69.89%`** (`+32.26 pp`) | `58` → **`28`** | `0.6922` → **`0.4859`** | `0.3566` → **`0.6263`** | `65.77%` → **`48.96%`** | `50.00%` → **`77.27%`** | `86.37` → `83.86` (`-2.51`) | `0 / 0` | `265.52 ms` |
| **2 (Flagship)** | **`internal_preview_127`** | **Food Session** | **`500`** | **`full_card_visibility`** | **`93`** | **`37.63%` → `45.16%` → `69.89%` (`+32.26 pp`)** | **`58` → `28`** | **`0.6945` → `0.4338`** | **`0.3575` → `0.6599`** | **`67.21%` → `44.12%`** | **`50.00%` → `77.27%`** | **`85.80` → `83.40` (`-2.40`)** | **`0 / 0`** | **`967.85 ms`** |
| 3 | `internal_preview_127` | Food Session | `1,000` | `full_card_visibility` | `93` | `37.63%` → `45.16%` → **`69.89%`** (`+32.26 pp`) | `58` → **`28`** | `0.6951` → **`0.4408`** | `0.3569` → **`0.6612`** | `67.37%` → **`44.77%`** | `50.00%` → **`77.27%`** | `85.93` → `83.54` (`-2.39`) | `0 / 0` | `2,004.48 ms` |
| 4 | `internal_preview_127` | Food Session | `500` | `position_decay_model` | `93` | `37.63%` → `45.16%` → **`69.89%`** (`+32.26 pp`) | `58` → **`28`** | `0.7036` → **`0.4396`** | `0.3508` → **`0.6598`** | `68.29%` → **`44.43%`** | `50.00%` → **`77.27%`** | `85.80` → `83.39` (`-2.41`) | `0 / 0` | `888.93 ms` |
| 5 | `internal_preview_127` | Surprise Me | `500` | `full_card_visibility` | `93` | `72.04%` → N/A → `72.04%` (`0.00 pp`) | `26` → `26` | `0.5223` → **`0.4982`** | `0.5875` → **`0.6209`** | `51.36%` → **`48.77%`** | `77.27%` → `77.27%` | `83.13` → `83.07` (`-0.06`) | `0 / 0` | `574.48 ms` |
| 6 | `public_demo_18` | Food Session | `500` | `full_card_visibility` | `15` | `100.00%` → `100.00%` → `100.00%` (`0.00 pp`) | `0` → `0` | `0.2006` → `0.2006` | `1.0000` → `1.0000` | `32.91%` → `32.91%` | `100.00%` → `100.00%` | `84.45` → `84.45` (`0.00`) | `0 / 0` | `297.57 ms` |

---

## 4. Diễn Giải Khoa Học & Trung Thực Cho Bài Thuyết Trình

1. **Hiệu quả nổi bật trên danh mục lớn 127 quán Bình Thạnh (Food Session Flagship 500 phiên):**
   - Fair Discovery tăng mạnh độ phủ quán ăn từ `37.63%` lên **`69.89%`** (`+32.26` điểm phần trăm), vượt xa cả cơ chế xoay vòng hòa điểm thuần túy (`45.16%`, tức Fair Discovery tạo thêm `+24.73 pp` giá trị thực).
   - Số quán đủ điều kiện bị "khuất bóng" (`Never-Exposed`) giảm hơn một nửa: từ **`58`** xuống **`28`** quán.
   - Bất bình đẳng phơi bày giảm mạnh: **Gini** giảm từ `0.6945` xuống **`0.4338`** (`-0.2607`), **Jain's Fairness Index** tăng gần gấp đôi từ `0.3575` lên **`0.6599`** (`+0.3024`), và tỷ trọng tập trung vào **Top-20%** quán giảm từ `67.21%` xuống **`44.12%`** (`-23.09 pp`).
   - **Cold-Start Coverage** tăng từ `50.00%` lên **`77.27%`** (`+27.27 pp`).
   - **Bảo vệ độ phù hợp (Relevance Protection):** Điểm phù hợp trung bình chỉ giảm nhẹ **`-2.40 / 100`** (`85.80 → 83.40`), nằm hoàn toàn trong biên bảo vệ `10` điểm đã phê duyệt, với **`0`** vi phạm ràng buộc cứng và **`0`** lặp quán.
   - Kết quả ổn định ở cả 100 / 500 / 1,000 phiên và dưới mô hình suy giảm theo vị trí (`position_decay_model`: Coverage vẫn `+32.26 pp`, Gini `0.7036 → 0.4396`, Jain `0.3508 → 0.6598`).
2. **Phát hiện trung thực ở Surprise Me (Thí nghiệm #5) và Public Demo 18 quán (Thí nghiệm #6):**
   - Với **Surprise Me** trên `500` phiên độc lập, baseline rút thăm đều trong top-band đã chạm mức độ phủ trần của top-band (`72.04%`, `67/93` quán), nhưng trọng số Fair Discovery (`w = 0.2 + 0.8*F`) vẫn cải thiện đều phân bổ phơi bày: **Gini** giảm `0.5223 → 0.4982`, **Jain** tăng `0.5875 → 0.6209`, **Top-20%** giảm `51.36% → 48.77%` với mức chênh lệch relevance không đáng kể (`-0.06 / 100`).
   - Với **Public Demo 18 quán** (`15` quán đủ điều kiện), quy mô quá nhỏ so với 500 phiên × 5 kết quả khiến cả hai thuật toán đều đạt `100%` độ phủ (`Jain = 1.0`). Điều này chứng minh một cách trung thực rằng **giá trị của Fair Discovery chỉ thực sự bộc lộ trên tập dữ liệu quy mô thật như 127 quán Bình Thạnh**.
3. **Giới hạn cần nêu rõ:** Mọi số liệu trong tài liệu này thuộc mức **`E1` (Mô phỏng có kiểm soát)** — minh chứng cho hành vi toán học của thuật toán, **không chứng minh** rằng sinh viên sẽ chắc chắn ghé quán hoặc quán sẽ tăng doanh thu ngoài đời thực.
