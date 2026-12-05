import { Link } from 'react-router-dom';

const REQUIRED_SAMPLES = [
  'Góc Ăn Ngon',
  'Hỏi đâu cho xa, quán ngon sát "nhà"',
  'Gợi ý hôm nay',
  'Mỗi góc ăn, một câu chuyện.',
  'Những người giữ hương vị Sài Gòn.',
  'Bánh mì, bột chiên, hủ tiếu, xôi mặn.',
];

const EDITORIAL_PALETTE = [
  { name: 'Obsidian Espresso', hex: '#0D0B09', role: 'Nền tối biên tập chủ đạo tạo chiều sâu thị giác cho ảnh món ăn và chữ kem', textClass: 'text-[#F5ECE0]' },
  { name: 'Elevated Charcoal', hex: '#161310', role: 'Bề mặt thẻ, sơ đồ khu vực và khung thông báo nguyên mẫu', textClass: 'text-[#F5ECE0]' },
  { name: 'Warm Cream', hex: '#F5ECE0', role: 'Chữ tiêu đề, nội dung chính và nút hành động chính dạng viên thuốc', textClass: 'text-[#0D0B09]' },
  { name: 'Golden Ochre', hex: '#D89C42', role: 'Chữ nhấn in nghiêng serif, giá món ăn, nhãn mục và tương tác nổi bật', textClass: 'text-[#0D0B09]' },
  { name: 'Heritage Crimson', hex: '#9E2B25', role: 'Điểm nhấn đồng điệu với ảnh nền ghép báo vỉa hè và ghim bản đồ', textClass: 'text-[#F5ECE0]' },
  { name: 'Stone Muted', hex: '#B4A796', role: 'Nội dung mô tả phụ và thông tin khoảng cách, lịch bán', textClass: 'text-[#0D0B09]' },
  { name: 'Ivory Paper', hex: '#F7EFDC', role: 'Nền giấy sáng cho các trang công cụ tương tác chi tiết', textClass: 'text-[#302C25]' },
  { name: 'Deep Forest', hex: '#093B2C', role: 'Màu nhận diện phụ trên trang công cụ và biểu mẫu', textClass: 'text-[#F7EFDC]' },
];

export function TypographySpecimenPage() {
  return (
    <div className="bg-[#0D0B09] text-[#F5ECE0] py-14 sm:py-20">
      <div className="max-w-[1280px] mx-auto px-5 sm:px-8 space-y-14">
        <header className="space-y-4 pb-8 border-b border-[#F5ECE0]/10">
          <p className="text-[12px] font-semibold tracking-[0.2em] uppercase text-[#D89C42]">
            Kiểm định trình duyệt thực tế · Hệ thống Biên tập Tối
          </p>
          <h1 className="font-display-preview text-[40px] sm:text-[54px] font-medium leading-[1.08] text-[#F5ECE0]">
            Kiểu chữ <em className="italic font-normal text-[#D89C42]">biên tập</em> &amp; Bảng màu
          </h1>
          <p className="text-[16px] text-[#B4A796] max-w-3xl leading-[1.7]">
            Trang này kiểm chứng trực tiếp cặp phông <strong>Playfair Display (Regular &amp; Italic, SIL OFL)</strong> và <strong>Plus Jakarta Sans (SIL OFL)</strong> với đầy đủ dấu ghép tiếng Việt trên nền tối biên tập.
          </p>
          <div>
            <Link
              to="/"
              className="text-[14px] font-semibold text-[#D89C42] hover:text-[#F5ECE0] underline underline-offset-4 transition-colors"
            >
              ← Quay lại Trang chủ
            </Link>
          </div>
        </header>

        <section aria-labelledby="specimen-samples-heading" className="space-y-6">
          <div className="space-y-1">
            <h2 id="specimen-samples-heading" className="font-display-preview text-[30px] font-medium text-[#F5ECE0]">
              1. Bộ 6 cụm tiếng Việt <em className="italic font-normal text-[#D89C42]">bắt buộc</em>
            </h2>
            <p className="text-[14px] text-[#B4A796]">
              Kiểm tra dấu hỏi, ngã, nặng, sắc, huyền, dấu ngoặc kép quanh &ldquo;nhà&rdquo; và tổ hợp chữ ă, â, đ, ê, ô, ơ, ư trên Playfair Display và Plus Jakarta Sans.
            </p>
          </div>

          <div className="bg-[#161310] border border-[#F5ECE0]/10 rounded-2xl divide-y divide-[#F5ECE0]/10">
            {REQUIRED_SAMPLES.map((sample, idx) => (
              <div key={sample} className="p-6 sm:p-8 grid grid-cols-1 lg:grid-cols-12 gap-6 items-baseline">
                <div className="lg:col-span-7 space-y-2">
                  <p className="text-[12px] tracking-[0.14em] uppercase text-[#D89C42]">
                    Playfair Display · Mẫu #{idx + 1}
                  </p>
                  <p className="font-display-preview text-[30px] sm:text-[40px] font-medium text-[#F5ECE0] leading-[1.15]">
                    {sample}
                  </p>
                  <p className="font-display-preview italic text-[24px] sm:text-[30px] font-normal text-[#D89C42] leading-[1.2]">
                    {sample}
                  </p>
                </div>
                <div className="lg:col-span-5 space-y-2">
                  <p className="text-[12px] tracking-[0.14em] uppercase text-[#9E9180]">
                    Plus Jakarta Sans · 400 / 600
                  </p>
                  <p className="text-[18px] font-semibold text-[#F5ECE0] leading-[1.4]">
                    {sample}
                  </p>
                  <p className="text-[16px] font-normal text-[#B4A796] leading-[1.65]">
                    {sample}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section aria-labelledby="palette-heading" className="space-y-6">
          <div className="space-y-1">
            <h2 id="palette-heading" className="font-display-preview text-[30px] font-medium text-[#F5ECE0]">
              2. Bảng màu <em className="italic font-normal text-[#D89C42]">biên tập</em>
            </h2>
            <p className="text-[14px] text-[#B4A796]">
              Nền tối Obsidian Espresso kết hợp chữ kem ấm, nhấn vàng nghệ và đỏ gạch từ ảnh nền vỉa hè.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {EDITORIAL_PALETTE.map((swatch) => (
              <div
                key={swatch.hex}
                className="bg-[#161310] border border-[#F5ECE0]/10 rounded-xl overflow-hidden"
              >
                <div
                  style={{ backgroundColor: swatch.hex }}
                  className={`h-24 p-4 flex items-end justify-between ${swatch.textClass}`}
                >
                  <span className="text-[15px] font-semibold">{swatch.name}</span>
                  <span className="text-[13px] font-mono tabular-nums">{swatch.hex}</span>
                </div>
                <p className="p-4 text-[13px] text-[#B4A796] leading-[1.55]">
                  {swatch.role}
                </p>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
