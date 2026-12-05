import { Link, useLocation } from 'react-router-dom';
import { ArrowRight, Compass, Home, Search } from 'lucide-react';

export function NotFoundPage() {
  const location = useLocation();

  return (
    <div className="bg-[#0D0B09] text-[#F5ECE0] min-h-[68vh] flex items-center">
      <section className="max-w-[760px] mx-auto px-5 sm:px-8 py-16 sm:py-24 text-center space-y-6">
        <p className="text-[12px] font-semibold tracking-[0.2em] uppercase text-[#D89C42]">
          Lỗi 404 · Không tìm thấy đường dẫn
        </p>

        <h1 className="font-display-preview text-[38px] sm:text-[52px] font-medium leading-[1.08] tracking-[-0.02em] text-[#F5ECE0]">
          Góc phố này{' '}
          <em className="italic font-normal text-[#D89C42]">chưa có trên bản đồ.</em>
        </h1>

        <p className="text-[15px] sm:text-[16px] text-[#C8BBA8] leading-[1.75] max-w-xl mx-auto">
          Đường dẫn{' '}
          <code className="font-mono text-[13px] px-2 py-0.5 rounded bg-[#161310] border border-[#F5ECE0]/15 text-[#D89C42] break-all">
            {location.pathname}
          </code>{' '}
          không tồn tại hoặc đã được chuyển vị trí trong bản xem trước GÓC ĂN NGON. Bạn có thể quay về trang chủ hoặc bắt đầu tìm món ngay bên dưới.
        </p>

        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <Link
            to="/"
            className="inline-flex items-center justify-center gap-2 px-6 py-3 min-h-[46px] rounded-full bg-[#F5ECE0] text-[#0D0B09] text-[14px] font-semibold hover:bg-[#D89C42] transition-colors"
          >
            <Home className="w-4 h-4" aria-hidden="true" />
            <span>Về trang chủ</span>
          </Link>

          <Link
            to="/explore"
            className="inline-flex items-center justify-center gap-2 px-6 py-3 min-h-[46px] rounded-full border border-[#F5ECE0]/25 bg-[#161310] text-[#F5ECE0] text-[14px] font-semibold hover:border-[#D89C42] hover:text-[#D89C42] transition-colors"
          >
            <Compass className="w-4 h-4" aria-hidden="true" />
            <span>Khám phá Bình Thạnh</span>
          </Link>

          <Link
            to="/food-session"
            className="inline-flex items-center justify-center gap-2 px-6 py-3 min-h-[46px] rounded-full border border-[#D89C42]/45 text-[#D89C42] text-[14px] font-semibold hover:bg-[#D89C42]/12 transition-colors"
          >
            <Search className="w-4 h-4" aria-hidden="true" />
            <span>Tìm món hợp gu</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </Link>
        </div>
      </section>
    </div>
  );
}
