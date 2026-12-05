# ART DIRECTION — GÓC ĂN NGON V3.2 (PROPOSED FOR GATE 1 APPROVAL)

> **Trạng thái:** Đề xuất cho Cổng duyệt 1 (**Gate 1 — Homepage Visual Approval**, Quyết định `D21`, `D22`, `D23`). Chưa khóa vĩnh viễn cho tới khi có phê duyệt trực tiếp từ Chủ dự án.

---

## 1. Bản sắc định hướng (Locked Concept)
**Contemporary Saigon — Cultural Editorial & Graphic Branding**
- **Khẩu hiệu chính thức (V3.2):** **`Hỏi đâu cho xa, quán ngon sát "nhà"`** (giữ nguyên dấu ngoặc kép quanh `"nhà"`, không thêm ngoặc trang trí hay đường gạch thừa).
- **Giá trị sản phẩm cốt lõi:** **Smart Choice × Fair Discovery × Local Impact** (thí điểm quanh Đại học Ngoại thương Cơ sở II, TP.HCM).
- **Tính cách thị giác:** Ấm áp, bản địa, chân thực như phim 35mm nắng Sài Gòn, tinh tế theo nhịp tạp chí ẩm thực đương đại nhưng gần gũi sinh viên và tôn trọng người bán nhỏ.
- **Tuyệt đối không phải:** Nhà hàng xa xỉ (fine dining), trang doanh nghiệp khô cứng, mẫu SaaS công nghệ 3 hộp rập khuôn, website từ thiện thương hại, sàn giao đồ ăn thương mại hay poster giả cổ rườm rà.

---

## 2. Nguyên tắc loại bỏ chi tiết thừa & lỗi V3.1 bị từ chối
1. **Xóa khung giữ chỗ kỹ thuật & SVG lặp đơn điệu trên Trang chủ:** Loại bỏ hoàn toàn hộp chữ kỹ thuật `HUMAN-HERO-PHOTO-01`, mã `HUMAN-STORY-PHOTOS` trên giao diện và chuỗi ảnh vòng tròn xanh giống nhau (`v01.svg`–`v08.svg`) trên Trang chủ.
2. **Không nền trang trí giả tạo:** Giữ nguyên kỷ luật xóa `SaigonEditorialBackdrop.tsx`, xóa đèn treo nhân tạo, vòng sáng nổi, lớp phủ hạt giấy, 3 hình thoi, vạch góc vàng, đường gạch ngắn trang trí, ký tự `&` cầu kỳ và khối Sứ mệnh 3 cột kiểu SaaS.
3. **Chủ nghĩa ưu tiên nhiếp ảnh tự nhiên (Natural-Light Documentary Photography):** Không phủ lớp scrim tối đè lên ảnh món ăn/xe đẩy; để ánh sáng nắng chiều ấm áp và màu sắc món ăn Sài Gòn đối thoại trực tiếp với mảng xanh rừng `#093B2C` và nền kem ngà `#F7EFDC`.

---

## 3. Quản trị hình ảnh xem trước nội bộ (Temporary Private-Preview Photography)
- Trong giai đoạn kiểm duyệt thị giác nội bộ (`APP_DATA_MODE=demo`), vì chưa có ảnh chụp khảo sát thực địa có đồng thuận từ người bán thật và chưa nhận được bộ ảnh tham chiếu đính kèm V3.1/V3.2, bản dựng Gate 1 sử dụng **10 ảnh phong cách phim 35mm ánh sáng tự nhiên (Kodak Portra 400, không chữ rác, không bóng 3D AI)** lưu trong `src/assets/images/` và ánh xạ tập trung qua `src/lib/preview-media.ts` (không sửa `data/demo/*.json` hay `public/images/demo/v01–v10.svg`):
  - **Hero:** Xe đẩy bánh mì Sài Gòn kính trong vỉa hè, nhà phố vàng mơ và bóng cây nắng ấm (`hero_saigon_clean_1795588660597.jpg`).
  - **8 Món đường phố phân biệt rõ (`v01`–`v08`):** Xôi mặn, Bánh mì, Cơm phần/cơm tấm, Bún riêu, Bánh cuốn, Cơm đậu phụ chay, Chè, Phở.
  - **Chuyện góc phố:** Chân dung cô bán hàng múc nước lèo nóng tôn trọng, chân thực trong hẻm Sài Gòn (`story_saigon_vendor_1795588628691.jpg`).
- **Cam kết trung thực bắt buộc:** Toàn bộ 10 ảnh này được phân loại rõ là **tài sản xem trước nội bộ tạm thời — KHÔNG phải chứng cứ khảo sát thực địa, KHÔNG mô tả người bán thật đang tham gia**. Trước khi công bố pilot thật, ảnh chụp thực địa có đồng thuận (`HUMAN-HERO-PHOTO-01`, `HUMAN-VENDOR-PHOTOS`, `HUMAN-STORY-PHOTOS`) sẽ thay thế trực tiếp mà không đổi bố cục.
- **Biểu trưng thương hiệu (`TMP-LOGO-02`):** Wordmark `Góc Ăn Ngon` chữ thường hoa kèm nét nón lá tối giản (`#093B2C` & `#D89C42`), tạm dùng đến khi có logo vector chính thức `HUMAN-LOGO-01`.

---

## 4. Hành trình Trang chủ V3.2 (Section 15 — Đã kiểm chứng 6 mốc màn hình)
1. **Top Demo Notice (`#302C25`, không dính cuộn):** `Dữ liệu mô phỏng – không phải điểm bán thực tế.` + liên kết `/trust`.
2. **Header (`#F7EFDC`, `73px`):** `BrandWordmark` (`TMP-LOGO-02`) | đúng 4 liên kết (`Khám phá`, `Bản đồ`, `Câu chuyện`, `Về dự án`) | 1 CTA chính (`Tìm món hợp gu`).
3. **Hero bất đối xứng (`EditorialHero.tsx`):**
   - Desktop (`1280px–1440px`, cao `620px`): Trái `46%` nền `#093B2C` căn thẳng lưới `1280px` với `<h1>` đúng 2 vế cân đối (`Hỏi đâu cho xa,` / `quán ngon sát "nhà"`) + phụ đề ngắn + 2 CTA (`Tìm món hợp gu` `#D89C42`, `Surprise Me!` viền sáng) + chú thích `Quanh FTU cơ sở II.`; Phải `54%` ảnh xe đẩy Sài Gòn tràn sát mép phải, không viền, không scrim.
   - Mobile (`360px` & `390px`): Ảnh `4:3` đưa lên đầu → mảng `#093B2C` chứa đúng 2 dòng tiêu đề (`36px`/`40px`) + 2 CTA bên dưới.
4. **Dải 3 lối khám phá đường kẻ mảnh (`#F7EFDC`):** `01 Food Session` · `02 Surprise Me` · `03 Khám phá bản đồ`.
5. **Gợi ý hôm nay (`#F7EFDC`):** Bộ lọc gọn + lưới 3 cột (`gap-6` / `24px`) gồm 8 thẻ `VendorPreviewCard` (`#FFFAF0`, `rounded-[6px]`, 8 ảnh món riêng biệt, lịch dự kiến 1 dòng sạch, 1 hành động `Xem hồ sơ →`) + ô thứ 9 nền sáng `#FFFAF0` (viền trên `2px #093B2C`) mời mở Food Session.
6. **Chuyện góc phố — `Mỗi góc ăn, một câu chuyện.` (`#F7EFDC`):** Bố cục tạp chí bất đối xứng với ảnh chân dung tư liệu tôn trọng người bán, câu chuyện ngắn tự nhiên kèm chú thích dữ liệu xem trước trung thực.
7. **Vị trí dự kiến và lịch bán rõ ràng (`#EFE6D1`):** Sơ đồ mô phỏng tương tác (`SchematicDemoMap`) + minh bạch nguồn khảo sát & tắt chỉ đường Google Maps thật theo `D14`.
8. **Sứ mệnh phi lợi nhuận (`#F7EFDC`):** Bố cục biên tập bất đối xứng với danh sách tuyên ngôn 3 hàng đường kẻ mảnh (thay thế hoàn toàn 3 hộp SaaS) + `PrototypeNoticeBanner` đồng bộ token V3.1/V3.2.
9. **Footer (`#093B2C`):** 3 cột gọn mang khẩu hiệu `Hỏi đâu cho xa, quán ngon sát "nhà"`, dòng tuyên bố pháp lý không thay thế chứng nhận ATTP và liên kết `/typography-specimen`.
