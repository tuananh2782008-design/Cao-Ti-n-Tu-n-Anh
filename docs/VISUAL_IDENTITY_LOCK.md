# VISUAL IDENTITY LOCK — GÓC ĂN NGON V3.2

> **STATUS: `PROPOSED FOR GATE 1 APPROVAL — NOT LOCKED YET`**
>
> Tài liệu này trình bày bộ quy chuẩn nhận diện thị giác **đề xuất** theo Master Prompt V3.2 (Quyết định `D21`, `D22`, `D23`). **Tuyệt đối chưa khóa vĩnh viễn** và chưa tạo `docs/DESIGN_APPROVAL.md` hay `references/design/approved/` cho tới khi Chủ dự án phê duyệt trực tiếp bản xem trước Trang chủ (`/`) và Mẫu chữ – Bảng màu (`/typography-specimen`).

---

## 1. Khẩu hiệu chính thức & Bản sắc cốt lõi (V3.2)

- **Khẩu hiệu chính thức (thay thế hoàn toàn *"Quán nhỏ, cơ hội lớn."*):** **`Hỏi đâu cho xa, quán ngon sát "nhà"`**
  - Giữ nguyên cặp dấu ngoặc kép quanh `"nhà"`.
  - Không thêm dấu ngoặc kép trang trí bao ngoài, không thêm đường gạch trang trí thừa.
  - Nhịp ngắt 2 vế chuẩn trên mọi mốc màn hình: `Hỏi đâu cho xa,` / `quán ngon sát "nhà"`.
- **Khái niệm khóa (Không thay đổi):** *Contemporary Saigon — Cultural Editorial & Graphic Branding*.

---

## 2. Bảng màu đề xuất V3.1 / V3.2 (Chờ duyệt Gate 1)

| Vai trò | CSS Token (`src/index.css`) | HEX đề xuất | Ghi chú sử dụng |
| :--- | :--- | :--- | :--- |
| Deep Forest (Thương hiệu chính) | `--color-primary` | `#093B2C` | Hero, Footer, tiêu đề chính, nút chính trên nền kem |
| Ivory Cream (Nền trang chủ đạo) | `--color-background` | `#F7EFDC` | Nền trang phẳng sạch (`≥ 60%`), không phủ hạt giấy giả |
| Golden Ochre (Điểm nhấn hành động) | `--color-highlight` | `#D89C42` | Nút CTA chính trên nền `#093B2C` (đi kèm chữ đậm `#093B2C`), điểm nhấn nón lá |
| Street Green (Nhấn phụ) | `--color-secondary` | `#286044` | Nhấn cấu trúc, chi tiết bản đồ, trạng thái phụ |
| Terracotta (Nhấn ấm) | `--color-action-accent` | `#934B2B` | Giá món (`tabular-nums`), nhãn phụ, viền tiêu điểm (`focus-visible`) |
| Ink (Chữ chính) | `--color-ink` | `#302C25` | Chữ đọc chính & thanh Demo Notice trên cùng |
| Surface (Nền thẻ) | `--color-surface` | `#FFFAF0` | Nền thẻ món ăn & ô thứ 9 cân lưới desktop, viền `#E2D7C0` |
| Error / Alert | `--color-danger` | `#9B2929` | Cảnh báo lỗi, dị ứng fail-closed, thông báo khẩn 115 |

*(Màu trung tính dẫn xuất đồng bộ: `--color-ink-muted: #575045`, `--color-border: #E2D7C0`, `--color-surface-muted: #EFE6D1`.)*

---

## 3. Hệ chữ đề xuất & Điểm nghẽn Starife (`D22`)

| Nhóm chữ | Phông đang chạy bản dựng Gate 1 | Giấy phép & Tiếng Việt | Trạng thái phê duyệt |
| :--- | :--- | :--- | :--- |
| **UI & Thân bài (Functional)** | **`Inter`** (`400`, `500`, `600`, `700`) — `Body 18px/17px`, `Vendor Name 20px`, `Metadata 15px` | SIL OFL · Đủ dấu tiếng Việt (đã kiểm chứng trên Chromium) | **Đề xuất khóa theo V3.2** |
| **Tiêu đề gốc yêu cầu (`Starife`)** | *Không nhúng* | **KHÔNG ĐẠT CỔNG KIỂM ĐỊNH:** Chỉ `Personal Use Only` (không có quyền webfont thương mại) & chỉ `198 ký tự` (**không hỗ trợ tiếng Việt**) | **BLOCKED (`D22`)** |
| **Tiêu đề hiển thị tạm thời (Display Preview)** | **`Fraunces`** (`opsz 72`, `SOFT 80`, `500–700`) | SIL OFL · Đủ 100% dấu tiếng Việt (kiểm chứng trên 6 câu mẫu có `Hỏi đâu cho xa, quán ngon sát "nhà"` tại `/typography-specimen`) | **TẠM THỜI — Chờ Chủ dự án chốt ở Gate 1** |

**Quyết định cần Chủ dự án xác nhận ở Gate 1 về phông tiêu đề:**
1. Chốt `Fraunces` (SIL OFL, đủ dấu tiếng Việt) làm phông tiêu đề chính thức; **hoặc**
2. Chọn một phông hiển thị tiếng Việt mã nguồn mở khác (`Newsreader`, `Playfair Display`, `Brygada 1918`, `Bricolage Grotesque`, ...); **hoặc**
3. Cung cấp tệp webfont bản quyền thương mại có đầy đủ bộ ký tự dấu tiếng Việt.

---

## 4. Kỷ luật Nhận diện, Tài sản xem trước & Bảo lưu V3.0
- 10 ảnh phong cách phim 35mm trong `src/assets/images/` (`src/lib/preview-media.ts`) là **tài sản xem trước nội bộ tạm thời** — không được diễn giải là ảnh thực địa hay quán tham gia thật, và sẽ được thay thế bằng ảnh khảo sát có đồng thuận (`HUMAN-HERO-PHOTO-01`, `HUMAN-VENDOR-PHOTOS`, `HUMAN-STORY-PHOTOS`) trước khi xuất bản.
- Mọi thay đổi hình ảnh V3.2 **không** làm thay đổi bất kỳ quy tắc nghiệp vụ V3.0 nào (`APP_DATA_MODE=demo`, `ENABLE_REAL_PILOT=false`, tối đa 5 kết quả Food Session, Fair Discovery, Surprise Me tối đa 3 lượt không lặp, ẩn `v09`/`v10`, không yêu cầu Supabase).
- Không nhân rộng nhận diện V3.2 sang các màn hình thứ cấp (`/food-session`, `/results`, `/surprise`, `/explore`, `/vendors/:slug`, `/stories`, `/trust`, `/about`, `/privacy`, `/admin`) và không bước sang Phase 2 cho tới khi Trang chủ vượt qua **Gate 1**.
