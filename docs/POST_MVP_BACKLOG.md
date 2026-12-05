# GÓC ĂN NGON — POST-MVP BACKLOG & PHASE 8+ ROADMAP (MỤC 55)

> **Nguyên tắc:** Không hạng mục nào dưới đây được đưa vào phạm vi Functional MVP Demo Phase 7. Mọi mở rộng đều chờ Product Owner phê duyệt sau Gate 7.

## 1. Ưu tiên cao nhất ngay sau Gate 7 (Hoàn tất Bằng chứng Thực nghiệm — Con người thực hiện)
| ID | Hạng mục | Đầu ra kỳ vọng | Người phụ trách |
| :--- | :--- | :--- | :--- |
| **POST-01** | **Nghiên cứu UX sinh viên thật (AB/BA, `n = 15–30`)** | Điền `USER_TEST_DATA_TEMPLATE.csv`, nhập vào `/admin` Tab 8 để đóng bằng chứng `E2`/`E3`. | Product Owner & Team GÓP GÓC |
| **POST-02** | **Kiểm thử thực địa Google Maps (8 điểm quanh FTU CSII)** | Điền `FIELD_NAVIGATION_RECORD_TEMPLATE.csv` trên cả iOS & Android, ghi nhận sai số mét thực tế. | Team GÓP GÓC |
| **POST-03** | **Rà soát trùng lặp & dữ liệu ứng viên (`bt-035` + 5 hồ sơ Level D)** | Xác minh thực tế `bt-035` (Kim Hương Hoàng Hoa Thám) so với `bt-033` (Phan Văn Trị) và chuẩn hóa 4 hồ sơ thiếu số nhà. | Team Data & Admin |

## 2. Giai đoạn Phase 8 — Kích hoạt Hạ tầng Đám mây & Real Pilot (Khi được PO mở khóa)
| ID | Hạng mục | Ghi chú kiến trúc |
| :--- | :--- | :--- |
| **POST-04** | **Remote Supabase Integration (Đóng Gate 5.1 gốc)** | Áp dụng 8 file migration PostgreSQL/PostGIS (`0001`–`0008`), kích hoạt `SupabasePhase5DataProvider`, kiểm thử RLS/Auth/Storage trực tiếp. |
| **POST-05** | **Khảo sát thực địa & Quy trình Đồng thuận Người bán (Consent Gate)** | Chỉ chuyển hồ sơ từ `candidate` → `published` khi thỏa đủ **10 điều kiện Publication Gate** (bao gồm `verified_point` thực địa & đồng thuận rõ ràng của chủ quán). |
| **POST-06** | **Lưu trữ ảnh thực tế có đồng thuận & tối ưu CDN** | Thay ảnh minh họa theo nhóm món bằng ảnh chụp thật đã được người bán đồng ý qua Supabase Storage. |
| **POST-07** | **Kích hoạt Real Pilot có kiểm soát (`ENABLE_REAL_PILOT=true`)** | Bật dần từng cụm quanh FTU CSII với Pilot Kill Switch luôn sẵn sàng (`PILOT_KILL_SWITCH`). |

## 3. Cải tiến Kỹ thuật P3 (Technical Debt & Polish Backlog)
| ID | Hạng mục | Mức độ |
| :--- | :--- | :---: |
| **P3-01** | Tách cấu hình ESLint độc lập (ngoài `tsc --noEmit`) và đưa vào pipeline CI tự động. | P3 |
| **P3-02** | Chia nhỏ thêm chunk `maplibre-gl` / `ExplorePage` (`1.5 MB` lazy) bằng dynamic import cho MapLibre chỉ khi người dùng không chọn chế độ "Chỉ xem danh sách". | P3 |
| **P3-03** | Hỗ trợ PWA cơ bản (Service Worker cache vỏ giao diện & danh sách chỉ đọc cho sinh viên khi mạng 4G yếu trong hẻm). | P3 |
| **P3-04** | Tự động hóa bộ kiểm thử E2E Playwright trong CI trên mỗi Pull Request. | P3 |
| **P3-05** | Bổ sung phân tích thống kê suy luận (Wilcoxon signed-rank / paired t-test) trong Analytics Dashboard khi `ux_research_records >= 20`. | P3 |
