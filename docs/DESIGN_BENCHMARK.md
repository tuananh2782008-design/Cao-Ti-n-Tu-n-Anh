# DESIGN BENCHMARK — GÓC ĂN NGON V3.2 (LIVE BROWSER RESEARCH)

Tài liệu ghi nhận kết quả nghiên cứu thực tế trên trình duyệt thật (Playwright Chromium) đối với **7 website tham chiếu quốc tế & Việt Nam + Cổng kiểm định Starife (`1001fonts.com`)**, cùng ghi nhận trung thực về trường hợp **TasteAtlas bị chặn HTTP 403 Cloudflare** và tình trạng chưa có tệp ảnh tham chiếu V3.1/V3.2 đính kèm. Toàn bộ ảnh chụp bằng chứng lưu trong `references/design/benchmarks/` chỉ phục vụ tham chiếu nội bộ — **tuyệt đối không nhúng ảnh hoặc sao chép thương hiệu/bố cục nguyên văn**.

---

## 1. Danh mục nguồn tham chiếu đã mở kiểm tra trực tiếp trên Chromium

| # | Website tham chiếu | URL đã mở trực tiếp | Trạng thái truy cập | Bằng chứng ảnh chụp đã lưu | Điểm mạnh thẩm mỹ & UX rút ra | Điểm cần tiết chế / không sao chép |
| :---: | :--- | :--- | :---: | :--- | :--- | :--- |
| 1 | **A Bản Mountain Dew** | `https://aban.com.vn/` | **LIVE INSPECTED** | `references/design/benchmarks/a-ban/` (5 ảnh + `observations.md`) | Nhịp khối đậm–sáng rõ rệt, tiết chế cỡ chữ `600`, không gian thở rộng, kể chuyện văn hóa ấm áp không kiểu SaaS | Không lặp lại khung vạch góc cầu kỳ hay cảm giác nhà hàng cao cấp (fine dining) |
| 2 | **Trống Cơm** | `https://www.trongcom.vn/` | **LIVE INSPECTED** | `references/design/benchmarks/trong-com/` (5 ảnh + `observations.md`) | Thẻ món ăn nền sáng sạch, ưu tiên ảnh món + tên rõ + giá nổi bật, không chèn cụm pill rườm rà | Không dùng ngôn ngữ đặt bàn thương mại hay banner khuyến mãi chuỗi nhà hàng |
| 3 | **Dishoom** | `https://www.dishoom.com/` | **LIVE INSPECTED** | `references/design/benchmarks/dishoom/desktop-hero.png`, `mobile.png` | Thanh điều hướng gọn (`67px`), tương phản sắc nét, kể chuyện văn hóa đường phố địa phương ấm áp | Không mô phỏng phong cách hoài cổ kiểu poster báo cũ / thuộc địa; giữ bản sắc Sài Gòn đương đại |
| 4 | **Noma** | `https://noma.dk/` | **LIVE INSPECTED** | `references/design/benchmarks/noma/desktop-hero.png` | Nền ngà ấm (`#F9F9F3`) kết hợp xanh rừng sâu (`#29382B`), Hero đặt ảnh thật lên hàng đầu và nối liền dải nội dung không nhiễu | Không bắt chước sự tối giản lạnh lẽo xa xỉ; GÓC ĂN NGON cần gần gũi sinh viên |
| 5 | **Eleven Madison Park** | `https://www.elevenmadisonpark.com/` | **LIVE INSPECTED** | `references/design/benchmarks/emp/desktop-hero.png` | Không gian âm rộng rãi, một khung ảnh trọng tâm không bị phủ lớp tối nặng nề hay đèn giả | Không dùng giao diện đặt bàn xa xỉ hay bố cục quá thưa làm chậm việc tìm món |
| 6 | **Saigoneer** | `https://saigoneer.com/` | **LIVE INSPECTED** | `references/design/benchmarks/saigoneer/desktop-hero.png` | Bản sắc báo chí ẩm thực Sài Gòn (*Hẻm Gems*), ảnh chụp đời thường chân thực, tôn trọng người bán nhỏ | Không làm cổng tin tức dày cột quảng cáo; giữ trải nghiệm nhẹ nhàng hướng quyết định |
| 7 | **Eater** | `https://www.eater.com/` | **LIVE INSPECTED** | `references/design/benchmarks/eater/desktop-hero.png` | Phân cấp tiêu đề món ăn dễ quét nhanh, phân tách mạch lạc giữa khám phá và bản đồ | Không dùng màu đỏ rực giật gân hay khối quảng cáo dày đặc |
| 8 | **TasteAtlas** | `https://www.tasteatlas.com/` | **BLOCKED (HTTP 403 Cloudflare)** | `references/design/benchmarks/tasteatlas/observations.md` | *Không thể chụp màn hình trực tiếp do tường lửa Cloudflare trả HTTP 403; tuyệt đối không vượt rào và không bịa đặt quan sát* | Ghi nhận trung thực là bị chặn truy cập từ trình duyệt tự động |

> **Lưu ý về Nhóm tham chiếu chức năng D (Airbnb, Typeform, Google Maps, Duolingo):** Đã được phân tích nguyên lý UX từ giai đoạn Phase 01A (lọc/bản đồ/thẻ, bảng hỏi từng bước, lịch dự kiến, vi tương tác tiết chế) ở mức khái niệm; không chụp ảnh trực tiếp 4 trang này trong vòng Gate 1 này.

---

## 2. Kiểm định trực tiếp Phông chữ Starife (`D22` — Starife Validation Gate)

- **URL đã kiểm tra trực tiếp:** `https://www.1001fonts.com/starife-demo-font.html`
- **Ảnh bằng chứng đã lưu:**
  - `references/design/benchmarks/starife/1001fonts-starife.png`
  - `references/design/benchmarks/starife/starife-vietnamese-test.png`
  - `references/design/benchmarks/starife/typography-specimen-v32.png` (trang `/typography-specimen` bản V3.2 với khẩu hiệu chính thức `Hỏi đâu cho xa, quán ngon sát "nhà"`)
- **Kết quả kiểm định (`FAILED` — BLOCKED):**
  1. **Giấy phép (License):** `Starife Demo` ghi rõ **PERSONAL USE ONLY / Not free for commercial use** (không có quyền nhúng webfont công khai).
  2. **Độ phủ tiếng Việt (Vietnamese Coverage):** Chỉ có **198 ký tự** (33 ngôn ngữ), **không hỗ trợ tiếng Việt** (thiếu dấu ghép tiếng Việt).
- **Giải pháp trung thực ở Gate 1:** Khóa **`Inter` (SIL OFL)** cho toàn bộ giao diện chức năng theo thang V3.2 Sec. 10; đồng thời trình diễn **`Fraunces` (SIL OFL — kiểm chứng đủ 100% dấu tiếng Việt)** dưới nhãn rõ ràng là **phông tiêu đề tạm thời để duyệt thị giác** tại `/typography-specimen`.

---

## 3. Ghi nhận trung thực về Bộ ảnh tham chiếu V3.1/V3.2 chưa được đính kèm

Đề bài V3.1/V3.2 nhắc tới các tài liệu tham chiếu hình ảnh bổ sung (*Phố Xa, MỨC, Sài Gòn collage, Sài Gòn Xưa menu, Old Hanoi, Bánh bèo artwork, Starife specimen, Sans-serif specimen, Latest GÓC ĂN NGON homepage illustration*, cùng ảnh chụp thực địa người bán). Kiểm tra trực tiếp `/public/assets/aistudio/` và `/references/` xác nhận **không có tệp nào trong số này được đính kèm trong hội thoại hay lưu trong kho mã nguồn** (chỉ có 3 tệp V3.0 gốc: `01-original-website_21b3051c.png`, `02-scope-checklist_31f0bee8.png`, `03-screen-wireframes_0a7554f6.svg` và các ảnh chụp trình duyệt thực tế trong `references/design/benchmarks/`).

Do đó, toàn bộ bản thiết kế lại V3.2 dựa trên:
1. Chỉ dẫn chi tiết trong Master Prompt V3.2 (khẩu hiệu mới, thang chữ Sec. 10, bố cục Sec. 15, lưới `1280px`);
2. Bản sắc gốc `01-original-website.png`;
3. 7 website tham chiếu đã mở và chụp trực tiếp trên Chromium thật;
4. 10 ảnh phong cách phim 35mm ánh sáng tự nhiên phục vụ xem trước nội bộ (tách bạch rõ không phải ảnh thực địa thật) nhằm xóa bỏ hoàn toàn khung chữ kỹ thuật `HUMAN-HERO-PHOTO-01` và ảnh vòng tròn SVG lặp bị từ chối ở V3.1.
