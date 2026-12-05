# GÓC ĂN NGON — USER RESEARCH PROTOCOL, RESULTS & FIELD NAVIGATION TEST KIT (PHASE 7 V4.3)

> **Cập nhật:** 2026-12-01 · **Phạm vi:** Functional MVP Demo (`APP_DATA_MODE=demo`, `ENABLE_REAL_PILOT=false`)
> **Trạng thái dữ liệu thực nghiệm:** `EMPIRICAL_EVIDENCE_PENDING` (**`n = 0` người dùng thật**, **`0` lượt khảo sát thực địa** — tuyệt đối không bịa số liệu).

---

## PHẦN 1 · USER RESEARCH PROTOCOL (`USER_RESEARCH_PROTOCOL`)

### 1.1 Mục tiêu nghiên cứu (Evidence Level E2 & E3)
Kiểm chứng định tính và định lượng trên sinh viên thật quanh **Trường ĐH Ngoại thương Cơ sở II (FTU CSII, 15 Đường D5, Bình Thạnh)** về:
1. Thời gian ra quyết định chọn món (`time_to_decision_sec`) qua **Food Session** so với tự tìm kiếm/lướt danh sách đối chứng (thiết kế chéo **AB / BA**).
2. Mức độ dễ dùng, mức độ phù hợp gợi ý, độ tin cậy vào nhãn minh bạch (không sao ảo, không quảng cáo, chưa xác minh thực địa).
3. Mức độ dễ hiểu của cơ chế **Fair Discovery**, nhãn độ tin cậy vị trí (`A/B1/B2/C/D`), và nút chỉ đường / tìm kiếm **Google Maps**.

### 1.2 Cỡ mẫu & Điều kiện tham gia
- **Cỡ mẫu mục tiêu:** `15 – 30` sinh viên đang học hoặc sinh sống tại Quận Bình Thạnh (khuyến nghị tối thiểu `20` người để đạt phân tích mô tả đủ tin cậy; dưới `20` người phải gắn cảnh báo cỡ mẫu nhỏ trên báo cáo).
- **Thiết kế thử nghiệm chéo (Counterbalanced AB / BA):**
  - **Nhóm AB (50%):** Thực hiện điều kiện **A** (tự tìm quán theo thói quen / lướt danh bạ không có Food Session) trước → sau đó thực hiện điều kiện **B** (dùng GÓC ĂN NGON: Food Session + Surprise Me + Explore Map).
  - **Nhóm BA (50%):** Thực hiện điều kiện **B** trước → sau đó thực hiện điều kiện **A** (loại bỏ sai lệch học thuộc/mệt mỏi).
- **Kênh vận hành truy cập:** **Phương án A — Facilitated Demo** (nhóm nghiên cứu mở sẵn thiết bị/màn hình kiểm thử dưới sự giám sát; không chia sẻ mật khẩu Owner và không phát tán 127 hồ sơ ứng viên thô).

### 1.3 Bốn kịch bản chuẩn (S1 – S4)
| Mã | Kịch bản | Mục tiêu quan sát | Tiêu chí hoàn thành |
| :--- | :--- | :--- | :--- |
| **S1** | **Chọn bữa trưa dưới 40.000đ gần FTU CSII** bằng Food Session (4 bước) | Hiểu tiêu chí cứng vs tiêu chí mềm, thời gian hoàn tất, phản ứng với giới hạn 5 quán | Chọn được 1 quán ứng ý và mở hồ sơ chi tiết |
| **S2** | **Đang phân vân không biết ăn gì** → dùng **Surprise Me!** và đổi món tối đa 2 lần | Hiểu giới hạn 3/3 lượt không lặp và trọng số công bằng | Mở món, đổi món 1–2 lần, hiểu lý do không lặp |
| **S3** | **Tìm quán theo tên đường đổi tên (`D2` / `Nguyễn Gia Trí`) hoặc mốc (`FTU`)** trên Explore Map | Tốc độ tìm kiếm, nhận diện pin OSM vs mốc dùng chung (`Mốc·N`), phân biệt được nhãn tham khảo chưa xác minh thực địa | Tìm thấy quán và đọc đúng cảnh báo vị trí |
| **S4** | **Kiểm tra minh bạch & Google Maps CTA** trên hồ sơ quán (và thử mở hộp thoại Báo cáo vấn đề) | Hiểu tuyên bố không thay thế chứng nhận ATTP, nhận biết khi nào nút là "Chỉ đường" vs "Tìm quán" | Mở đúng nút Google Maps / hiểu rõ mức độ chính xác |

### 1.4 Bộ câu hỏi sau phiên (Thang Likert 1 – 5)
1. **Độ dễ sử dụng (`ease_of_use_1_5`):** 1 = Rất khó hiểu → 5 = Rất trực quan, không cần hướng dẫn.
2. **Độ phù hợp gợi ý (`relevance_1_5`):** 1 = Không đúng nhu cầu → 5 = Rất sát gu và ngân sách.
3. **Độ tin cậy thông tin (`trust_1_5`):** 1 = Không tin tưởng → 5 = Minh bạch rõ ràng, tin cậy.
4. **Độ rõ ràng Fair Discovery (`fairness_clarity_1_5`):** 1 = Không hiểu cơ chế công bằng → 5 = Hiểu rõ cách xoay vòng công bằng.
5. **Độ rõ ràng Bản đồ & Mốc (`map_clarity_1_5`):** 1 = Dễ nhầm pin bản đồ là GPS thực địa → 5 = Phân biệt rất rõ pin tham khảo/mốc.
6. **Sự tự tin khi mở Google Maps (`navigation_confidence_1_5`):** 1 = Ngại không dám đi theo → 5 = Rõ ràng, tự tin tra đường.
7. **Mức sẵn sàng ghé thử (`willing_to_visit_1_5`):** 1 = Không muốn đi → 5 = Sẵn sàng ghé thử trong tuần này.
8. **Câu hỏi mở:** Điểm gây ngập ngừng/hiểu lầm lớn nhất (`hesitation_or_confusion`) và góp ý ngắn (`notes`).

### 1.5 Nguyên tắc đạo đức & Quyền riêng tư
- Chỉ lưu mã ẩn danh (`participant_id` dạng `P01`, `P02`...), **không thu thập** họ tên, MSSV, số điện thoại, email hay tọa độ GPS cá nhân.
- Xác nhận đồng thuận miệng/văn bản trước khi bắt đầu (`consent_confirmed = true`). Người tham gia có quyền rút lui bất kỳ lúc nào (Admin có nút thu hồi/xóa bản ghi ngay tại `/admin` → Tab `8. Tác động & UX Research`).
- Ghi nhận trung thực vào file mẫu [`docs/USER_TEST_DATA_TEMPLATE.csv`](./USER_TEST_DATA_TEMPLATE.csv), sau đó nhập trực tiếp bằng tính năng **Nhập CSV** tại `/admin` → `Analytics & Đánh giá` → `8. Tác động & UX Research` (bảng `ux_research_records`).

---

## PHẦN 2 · USER TEST RESULTS (`USER_TEST_RESULTS`)

- **Trạng thái hiện tại:** **`EMPIRICAL_EVIDENCE_PENDING`** (`NOT MEASURED`).
- **Số người tham gia thật đã ghi nhận trong SQLite (`ux_research_records`):** **`0`** (đã đối soát trực tiếp ngày `2026-12-01`).
- **Số phiên người dùng thật trong `analytics_sessions`:** **`0`** (đã làm sạch hoàn toàn dấu vết QA kỹ thuật trước khi khóa checkpoint Phase 7).
- **Lý do minh bạch:** Tác vụ Phase 7 này chạy trong môi trường kiểm định kỹ thuật tự động; hệ thống **tuyệt đối không tạo dữ liệu sinh viên giả** để lấp đầy bảng kết quả. Product Owner và nhóm dự án sẽ dùng bộ Protocol + file CSV rỗng ở trên để thực hiện phiên thử nghiệm với `15–30` sinh viên thật, sau đó nhập vào Dashboard để tự động tính các chỉ số `E2`/`E3`.

| Chỉ số nghiên cứu UX | Mục tiêu đề xuất | Thực đo hiện tại | Trạng thái |
| :--- | :---: | :---: | :--- |
| Số sinh viên tham gia (`n`) | `15 – 30` | `0` | `EMPIRICAL_EVIDENCE_PENDING` |
| Thời gian ra quyết định (Control A vs Treatment B) | Giảm `>= 25%` | `N/A` | `NOT MEASURED` |
| Tỷ lệ hoàn thành S1–S4 (`completed`) | `>= 85%` | `N/A` | `NOT MEASURED` |
| Điểm trung bình Ease of Use / Trust / Fairness Clarity | `>= 4.0 / 5.0` | `N/A` | `NOT MEASURED` |
| Tỷ lệ nhận biết đúng nhãn vị trí tham khảo (không hiểu nhầm là GPS thực địa) | `>= 90%` | `N/A` | `NOT MEASURED` |

---

## PHẦN 3 · REAL-WORLD FIELD NAVIGATION TEST PLAN (`FIELD_NAVIGATION_TEST_PLAN`)

### 3.1 Phạm vi & Kết quả kiểm định kỹ thuật trước khi đi thực địa
- **Kiểm định kỹ thuật tự động URL Google Maps trên `127/127` hồ sơ SQLite:** **`127/127 PASS`** (`0` lỗi format, `0` rò rỉ `origin`, `0` `place_id` bịa, `0` tọa độ `(0,0)`, `0` dữ liệu mô phỏng):
  - **`122` hồ sơ Directions (`maps/dir/?api=1`)**: `3` `coordinate_dir` (Level A + B1), `67` `address_dir` (Level B2), `52` `landmark_dir` (Level C).
  - **`5` hồ sơ Search Only (`maps/search/?api=1`)**: `5` Level D (`bt-034`, `bt-035`, `bt-051`, `bt-095`, `bt-102`).
  - **`18/18` điểm Public Demo mô phỏng:** Khóa hoàn toàn điều hướng ngoài (`actionKind = 'disabled'`, `url = null`).
- **Trạng thái kiểm thử thực địa vật lý trên điện thoại thật tại Bình Thạnh:** **`0` lượt đi thực địa (`field_verified = 0 / 127`)** — cần nhóm sinh viên trực tiếp thực hiện theo danh sách 8 điểm đại diện bên dưới và điền vào [`docs/FIELD_NAVIGATION_RECORD_TEMPLATE.csv`](./FIELD_NAVIGATION_RECORD_TEMPLATE.csv).

### 3.2 Danh sách 8 điểm đại diện kiểm thử thực địa quanh FTU CSII (Bình Thạnh)
Các hồ sơ được chọn phủ đủ **cả 4 mức độ tin cậy vị trí (`A`, `B1`, `B2`, `C-hẻm`, `C-mốc xe đẩy`, `D-search`, `D-duplicate`)** trong bán kính dễ di chuyển quanh Đường D5 – D2 – Phan Văn Trị – Nguyễn Xí:

| # | Mã hồ sơ | Tên quán (Candidate DB) | Mức vị trí | Loại địa chỉ / Mốc | Loại nút Google Maps | Mục tiêu kiểm tra thực tế trên điện thoại |
| :-: | :--- | :--- | :---: | :--- | :---: | :--- |
| 1 | `bt-033` | **Bún Bò Huế Kim Hương** (`118 Phan Văn Trị`) | **Level A** | Khớp quán trực tuyến OSM (`way/1466439116`) | `coordinate_dir` | Kiểm tra sai số mét thực tế khi bấm Chỉ đường tới tọa độ OSM `10.809199, 106.696641` |
| 2 | `bt-008` | **Cơm tấm Bụi Sài Gòn** (`297 Đinh Bộ Lĩnh`) | **Level B1** | Khớp số nhà OSM (`B·OSM`) | `coordinate_dir` | Kiểm tra độ khớp giữa pin `B·OSM` và mặt tiền thực tế trên Đinh Bộ Lĩnh |
| 3 | `bt-001` | **Cơm Tấm Cẩm Hằng** (`82 Đường D5`) | **Level B2** | Địa chỉ chuẩn hóa (không pin OSM, `B·ĐC`) | `address_dir` | Kiểm tra Google Maps phân giải chuỗi địa chỉ `82 Đường D5, Bình Thạnh` có bị nhầm đoạn đường không |
| 4 | `bt-005` | **Cơm tấm Cây Khế** (`168/16 Nguyễn Gia Trí (D2)`) | **Level C (Hẻm)** | Mốc **Đầu Hẻm 168 Nguyễn Gia Trí** | `landmark_dir` | Kiểm tra người đi lần đầu hiểu đúng pin nằm ở **đầu hẻm** chứ không phải tận cửa quán |
| 5 | `bt-094` | **Góc Ăn Vặt Sinh Viên D5** (vỉa hè dọc D5) | **Level C (Mốc chung)** | Mốc chung **ĐH Ngoại thương CSII (15 Đường D5)** (`Mốc·5`) | `landmark_dir` | Kiểm tra sinh viên hiểu nhãn `C·Mốc Khu vực bán tham khảo` cho xe đẩy/vỉa hè |
| 6 | `bt-101` | **Bánh Tráng Trộn Cổng Trường D5** | **Level C (Xe đẩy)** | Mốc chung **ĐH Ngoại thương CSII (15 Đường D5)** | `landmark_dir` | Kiểm tra tính thực tế của ghi chú "chưa xác minh lịch bán thực địa" vào giờ chiều |
| 7 | `bt-034` | **Phở Gốm** (`Nguyễn Xí`) | **Level D** | Thiếu số nhà cụ thể (`search_only`) | `search_only` | Xác nhận nút mở **Tìm quán trên Google Maps** thay vì dẫn đường mù tới điểm suy đoán |
| 8 | `bt-035` | **Bún Bò Huế Kim Hương** (`82 Hoàng Hoa Thám`) | **Level D (`duplicate_review`)** | Hồ sơ nghi trùng lặp (`bt-033` vs `bt-035`) | `search_only` | Xác nhận ngoài thực tế đây có phải chi nhánh khác hay trùng dữ liệu để Admin xử lý hậu kiểm |

### 3.3 Quy tắc an toàn & trung thực khi kiểm thử thực địa
1. **Không xâm phạm quyền riêng tư người bán:** Chỉ quan sát mặt tiền/mốc đường công khai khi kiểm thử điều hướng; **chưa chụp ảnh người bán, chưa thu thập thông tin cá nhân và chưa gắn nhãn `field_verified` nếu chưa có quy trình đồng thuận (Consent Gate) của Real Pilot**.
2. **Kiểm thử trên cả iOS và Android:** Ghi nhận rõ thiết bị mở app Google Maps hay trình duyệt web, có hiện đúng điểm đích không, và ước lượng sai số (`estimated_distance_error_m`).
3. **Cập nhật trung thực sau thực địa:** Mọi điểm bị lệch địa chỉ hoặc khó tìm phải ghi nhận vào cột `user_confusion_note` và `recommended_correction` trong [`docs/FIELD_NAVIGATION_RECORD_TEMPLATE.csv`](./FIELD_NAVIGATION_RECORD_TEMPLATE.csv) để hiệu chỉnh trước bất kỳ giai đoạn Pilot nào.
