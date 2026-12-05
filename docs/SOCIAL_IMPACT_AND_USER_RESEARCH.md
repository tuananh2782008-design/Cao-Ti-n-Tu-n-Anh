# SOCIAL_IMPACT_AND_USER_RESEARCH — GÓC ĂN NGON (Phase 6D V4.2)

**Cập nhật:** 2026-12-01  
**Nguyên tắc cốt lõi:** Trung thực khoa học tuyệt đối. Mọi KPI chưa có dữ liệu người dùng thật đều được ghi rõ **`NOT MEASURED`** hoặc **`DEFERRED (Real Pilot)`** — không chế tạo khảo sát giả, không suy diễn lượt mua hay doanh thu từ lượt bấm Google Maps.

---

## 1. Khung Đo Lường Tác Động Xã Hội (Social Impact Logic Model & Evidence Ladder)

### 1.1. Chuỗi Logic Tác Động (Inputs → Activities → Outputs → Outcomes → Impact)

| Tầng | Nội dung triển khai của GÓC ĂN NGON | Chỉ báo hiện tại (2026-12-01) |
| :--- | :--- | :--- |
| **Inputs** | Cơ sở dữ liệu nội bộ `127` quán ăn khu vực Bình Thạnh (lọc trùng `126 candidate + 1 duplicate_review`), trích xuất địa điểm OSM `ODbL 1.0`, nền tảng web $0 chi phí | Đã hoàn thiện (`127` Candidate DB, `55` pin OSM trên `30` tọa độ duy nhất, `0` GPS giả) |
| **Activities** | Food Session lọc 4 bước, Fair Discovery cân bằng phơi bày trong dải 10 điểm, Surprise Me, Explore Map + Google Maps Navigation minh bạch | Đã hoàn thiện ở mức Functional MVP Demo (`89/89` test PASS) |
| **Outputs** | Số phiên tìm món, phân bổ phơi bày công bằng (Coverage, Gini, Jain), độ phủ đường dẫn Google Maps (`122/127` chỉ đường + `5` tìm kiếm dự phòng) | Đo được ở mức `E0` (dữ liệu hệ thống) & `E1` (6 thí nghiệm mô phỏng Fair Discovery) |
| **Short-Term Outcomes** | Giảm thời gian quyết định ăn gì của sinh viên (`KPI-02`), tỷ lệ hoàn thành tác vụ `>= 80%` (`KPI-03`), mức độ hài lòng `>= 4.0/5` (`KPI-04`) | **Chưa đo thực nghiệm trên người thật** (`NOT MEASURED` — sẵn sàng thực hiện ở Phase 7) |
| **Long-Term Social Impact** | Hỗ trợ quán ăn nhỏ/hẻm địa phương được khám phá công bằng hơn (`KPI-07`, `KPI-08`: 10 quán đồng thuận, lượt ghé/mua được xác nhận) | **DEFERRED (Real Pilot)** — `0` quán công bố thật, `0` lượt mua `E4` |

### 1.2. Thang Bằng Chứng 6 Cấp (`E0` – `E5`)

| Cấp | Tên mức bằng chứng | Định nghĩa & Trạng thái hiện tại tại Gate 6 |
| :-: | :--- | :--- |
| **`E0`** | *System / Catalog Baseline* | Dữ liệu cấu trúc trực tiếp từ SQLite (`127` hồ sơ, `55` pin OSM, `122/127` Google Maps, `0` công bố thật). **Đã đo.** |
| **`E1`** | *Controlled Counterfactual Simulation* | 6 thí nghiệm Fair Discovery Lab (seed `20261201`, 100/500/1,000 phiên, 0 vi phạm HC). **Đã đo & tái lập.** |
| **`E2`** | *Observed Demo Usage / Controlled UX Lab* | Hành vi người dùng ẩn danh trên bản Demo & đo bấm giờ tác vụ UX AB/BA có kiểm soát. **Hạ tầng sẵn sàng — `0` phiên người thật sau khi làm sạch DB QA (chuyển giao Phase 7).** |
| **`E3`** | *Voluntary Self-Reported Outcome* | Phản hồi tự nguyện ẩn danh (D18) về mức độ hài lòng, việc tự báo cáo đã ghé/mua quán. **Hạ tầng sẵn sàng — `0` bản ghi thật (chuyển giao Phase 7).** |
| **`E4`** | *Vendor-Confirmed Real Pilot Outcome* | Xác nhận đối chiếu từ chủ quán đồng thuận trong Real Pilot. **DEFERRED (Real Pilot khóa).** |
| **`E5`** | *Longitudinal Independent Impact Study* | Đánh giá tác động kinh tế – xã hội dài hạn có đối chứng ngoài thực địa. **Ngoài phạm vi MVP Demo.** |

---

## 2. Giao Thức Nghiên Cứu Người Dùng (User Research Protocol — Phase 7 Ready)

Tích hợp sẵn giao diện quản lý, nhập CSV và rút lại đồng thuận trong `/admin` → Tab **Analytics** → **6. Tác động & UX**:

- **Thiết kế thí nghiệm:** **Within-subject AB/BA Counterbalanced** (`n = 15–30` sinh viên tại khu vực FTU Cơ sở II / Bình Thạnh).
  - Nhóm `AB`: Thực hiện kịch bản tìm món bằng cách thông thường (**Điều kiện A — Control**: Google Maps / Facebook / TikTok / tự tìm) trước, sau đó dùng **GÓC ĂN NGON Demo** (**Điều kiện B**).
  - Nhóm `BA`: Đảo thứ tự (B trước, A sau) để khử hiệu ứng học thuộc kịch bản.
- **10 kịch bản tác vụ chuẩn (Scenarios `S01`–`S10`):** Trưa vội dưới 40k quanh D5, tìm quán chay không chứa nguyên liệu lạ, nhóm 4 người ăn lẩu/nướng tối, ăn vặt chiều trong hẻm, đổi gió bằng Surprise Me, tìm theo tên đường cũ (`D2`/`D3`), tìm đường Google Maps, xử lý bộ lọc quá chặt (Zero-Result), kiểm tra thông tin quán trước khi đi, phản hồi/báo cáo thông tin sai.
- **Quy trình đạo đức & đồng thuận 6 bước:**
  1. Giải thích rõ đây là **bản Demo học thuật**, không thu thập tên thật, email hay số điện thoại.
  2. Gán mã ẩn danh `participant_code` (ví dụ `P-01`..`P-30`).
  3. Xác nhận `consent_confirmed = true` trước khi ghi nhận bất kỳ dòng dữ liệu nào (API từ chối bản ghi không có xác nhận đồng thuận).
  4. Ghi tách biệt `completion_status` (`completed`, `timeout`, `failed`), `duration_sec`, `satisfaction_score (1..5)` và `sus_score` (tùy chọn).
  5. Cho phép người tham gia rút lại đồng thuận bất kỳ lúc nào qua endpoint `POST /api/admin/analytics/research/:participantCode/withdraw` (loại bỏ khỏi tính toán thống kê ngay lập tức và ghi nhật ký kiểm toán).
  6. Báo cáo kết quả phải nêu rõ cỡ mẫu `n`, trung vị (Median), khoảng tứ phân vị (IQR), và tỷ lệ `timeout`/`failed`.

### 2.1. Từ Điển Dữ Liệu Nghiên Cứu UX (`USER_TEST_DATA_DICTIONARY`)

| Trường CSV / JSON | Kiểu | Mô tả & Ràng buộc |
| :--- | :--- | :--- |
| `study_id` | `string` | Mã đợt nghiên cứu (vd: `ux-ftu-2026-phase7`) |
| `participant_code` | `string` | Mã ẩn danh (`P-01`..`P-30`), cấm chứa tên thật/email/SĐT |
| `scenario_id` | `string` | Mã kịch bản (`S01`..`S10`) |
| `condition` | `enum` | `A_control` hoặc `B_goc_an_ngon` |
| `order_group` | `enum` | `AB` hoặc `BA` |
| `duration_sec` | `number` | Thời gian hoàn thành tác vụ bằng giây (`>= 1`) |
| `completion_status` | `enum` | `completed` \| `timeout` \| `failed` |
| `satisfaction_score` | `1..5 \| null` | Điểm hài lòng thang Likert 1–5 |
| `found_new_place` | `boolean` | Có khám phá ra quán mới chưa biết trước đó không |
| `consent_confirmed` | `boolean` | Bắt buộc `true` |

---

## 3. Đối Soát Product KPI: Mục Tiêu Ban Đầu vs Kết Quả Thực Tế (`PRODUCT_KPI`)

| KPI | Chỉ tiêu gốc / Phạm vi phê duyệt | Kết quả thực tế tại Gate 6 | Mức bằng chứng | Trạng thái | Giới hạn trung thực |
| :-: | :--- | :--- | :-: | :--- | :--- |
| `KPI-01` | Lưu lượng phiên sử dụng thật trên bản Demo | `0` phiên người thật (DB đã reset sạch sau QA nội bộ) | `E0` | `NOT_MEASURED` | Chưa phát hành cho sinh viên kiểm thử (Phase 7) |
| `KPI-02` | Giảm thời gian chọn món (AB/BA UX Testing) | `N/A (Chưa đo lường)` | `E0` | `NOT_MEASURED` | Tuyệt đối không dùng độ trễ API (`ms`) thay cho thời gian ra quyết định của con người |
| `KPI-03` | Tỷ lệ hoàn thành tác vụ tìm món `>= 80%` | `N/A (Chưa đo lường)` | `E0` | `NOT_MEASURED` | Chờ đợt nghiên cứu UX Phase 7 (`n = 15–30`) |
| `KPI-04` | Mức độ hài lòng trung bình `>= 4.0 / 5.0` | `N/A (Chưa đo lường)` | `E0` | `NOT_MEASURED` | Phản hồi ẩn danh riêng tư theo D18, không xếp hạng sao công khai |
| `KPI-05` | Kiểm chứng Fair Discovery vs Relevance-only (0 vi phạm HC) | **6 thí nghiệm tái lập (`0` vi phạm HC · Flagship 500 phiên: Độ phủ `+32.26 pp`)** | **`E1`** | **`MEASURED`** | Bằng chứng mô phỏng kiểm soát (`E1`), không phải hành vi thực địa |
| `KPI-06` | Độ phủ tra cứu & chỉ đường Google Maps (0 GPS giả) | **`122/127` chỉ đường · `5` tìm kiếm dự phòng · `55` pin OSM (`30` tọa độ riêng)** | **`E0`** | **`MEASURED`** | Dữ liệu tham khảo ODbL/địa chỉ chuẩn hóa, `0` khảo sát thực địa |
| `KPI-07` | 10 hồ sơ người bán đồng thuận & công bố Real Pilot | `0` đồng thuận · `0` công bố (`Real Pilot` đang khóa) | `E0` | `DEFERRED_REAL_PILOT` | Không dùng 127 Candidate Records để thay thế 10 hồ sơ đồng thuận |
| `KPI-08` | 20 lượt ghé / mua được ghi nhận (`E3` vs `E4`) | `E3: 0 ghé · 0 mua` \| `E4: 0 (DEFERRED)` | `E0` | `DEFERRED_REAL_PILOT` | Không suy diễn lượt mua/doanh thu từ click Google Maps |
| `KPI-09` | Tỷ lệ người dùng quay lại (Returning User Rate) | **`NOT MEASURABLE`** | `E0` | `NOT_MEASURABLE_PRIVACY` | Bảo vệ quyền riêng tư theo D12 (không tài khoản công khai, không fingerprint) |

---

## 4. Presentation Evidence Pack (Gói Bằng Chứng Thuyết Trình — Section 77)

Product Owner có thể bật trực tiếp **Chế độ Trình Chiếu Demo (Presentation View)** ngay trên `/admin` → Tab **Analytics** để chụp slide sắc nét với số liệu live từ SQLite. Dưới đây là 10 hạng mục chuẩn và **câu diễn giải đúng phạm vi bằng chứng**:

| # | Biểu đồ / Số liệu cho Slide | Trạng thái tại Gate 6 | Câu diễn giải chuẩn phạm vi (Scope-Safe Caption) |
| :-: | :--- | :--- | :--- |
| 1 | **Core Product Usage** | `NOT MEASURED` (hạ tầng sẵn sàng) | *"Hệ thống đo lường ẩn danh (42 sự kiện, 0 cookie theo dõi) đã sẵn sàng; số liệu hành vi sinh viên thật sẽ được thu thập trong đợt kiểm thử UX Phase 7."* |
| 2 | **Food Session Funnel** | `NOT MEASURED` (hạ tầng sẵn sàng) | *"Phễu chuyển đổi 7 bước từ trang chủ đến chỉ đường Google Maps được tính theo cohort `journey_id`, chờ dữ liệu phiên sinh viên ở Phase 7."* |
| 3 | **Surprise Me Engagement** | `NOT MEASURED` (hạ tầng sẵn sàng) | *"Cơ chế ghi nhận lượt mở, reroll tối đa 2 lần và trạng thái cạn pool đã hoạt động; số liệu thực nghiệm sẽ thu thập ở Phase 7."* |
| 4 | **Map & Navigation Coverage** | **`MEASURED (E0)`** | *"Bản Demo sử dụng 127 hồ sơ quán Bình Thạnh chưa khảo sát thực địa: 55 pin tham khảo OSM ODbL (30 tọa độ duy nhất, 0 GPS giả) và 122/127 quán có phương án chỉ đường Google Maps + 5 quán tìm kiếm dự phòng."* |
| 5 | **Fair Discovery vs Baseline** | **`MEASURED (E1)`** | *"Kết quả mô phỏng kiểm soát 500 phiên trên tập 127 quán Bình Thạnh (seed 20261201): Fair Discovery tăng độ phủ quán từ 37.63% lên 69.89% (+32.26 pp) và giảm Gini từ 0.6945 xuống 0.4338."* |
| 6 | **Relevance Preservation** | **`MEASURED (E1)`** | *"Trong mô phỏng 500 phiên, Fair Discovery giữ mức chênh lệch điểm phù hợp trung bình ở -2.40/100 (trong biên bảo vệ 10 điểm) với 0 vi phạm ràng buộc cứng và 0 lặp quán."* |
| 7 | **Vendor Exposure Distribution** | **`MEASURED (E1)`** | *"Trong mô phỏng kiểm soát, số quán đủ điều kiện bị khuất bóng giảm từ 58 xuống 28 và tỷ trọng tập trung vào Top-20% giảm từ 67.21% xuống 44.12%."* |
| 8 | **User Task Completion** | `NOT MEASURED` (Phase 7) | *"Định hướng kỳ vọng >= 80% trên 15–30 sinh viên theo giao thức AB/BA đối chứng trong Phase 7; hiện tại chưa có số liệu thực nghiệm."* |
| 9 | **Time Reduction (AB/BA)** | `NOT MEASURED` (Phase 7) | *"Chưa đo thời gian ra quyết định của con người; giao thức so sánh đối chứng AB/BA và công cụ nhập CSV đã tích hợp sẵn cho Phase 7."* |
| 10 | **Social Impact Evidence Ladder** | **`DOCUMENTED (E0–E5)`** | *"Dự án phân tách rõ 6 cấp bằng chứng: hiện đạt E0 (dữ liệu thực tế) và E1 (mô phỏng Fair Discovery); E2–E3 thu thập ở UX Testing Phase 7; E4–E5 thuộc phạm vi Real Pilot sau này."* |
