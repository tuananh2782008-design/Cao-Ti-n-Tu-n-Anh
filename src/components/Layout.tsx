import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { ArrowRight, Menu, X } from 'lucide-react';
import { BrandWordmark } from './BrandWordmark';
import { useInternalPreview } from '../lib/internal-preview-context';

interface LayoutProps {
  children: ReactNode;
}

const NAV_ITEMS = [
  { to: '/explore', label: 'Khám phá' },
  { to: '/explore#map', label: 'Bản đồ' },
  { to: '/stories', label: 'Câu chuyện' },
  { to: '/about', label: 'Về dự án' },
];

export function Layout({ children }: LayoutProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement | null>(null);
  const location = useLocation();
  const {
    isInternalPreview,
    bannerText,
    previewCandidates,
    adminUser,
    switchingMode,
    toggleInternalPreview,
  } = useInternalPreview();

  useEffect(() => {
    setMobileMenuOpen(false);
    if (location.hash) {
      const targetId = location.hash.slice(1);
      const timer = window.setTimeout(() => {
        const target = document.getElementById(targetId);
        if (target) {
          target.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      }, 60);
      return () => window.clearTimeout(timer);
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [location.pathname, location.hash]);

  useEffect(() => {
    const onScroll = () => {
      setIsScrolled(window.scrollY > 12);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMobileMenuOpen(false);
        menuButtonRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileMenuOpen]);

  return (
    <div className="min-h-screen flex flex-col bg-[#0D0B09] text-[#F5ECE0]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:bg-[#D89C42] focus:text-[#0D0B09] focus:px-4 focus:py-2 focus:rounded-full focus:font-semibold"
      >
        Chuyển đến nội dung chính
      </a>

      {/* Compact, non-sticky top mode notice: Public Demo vs Server-Verified Internal Preview */}
      {isInternalPreview ? (
        <div
          role="note"
          aria-label="Thông báo Chế độ xem nội bộ"
          data-testid="internal-preview-banner"
          className="bg-[#23190B] text-[#F5ECE0] text-[12.5px] py-2.5 border-b border-[#D89C42]/55"
        >
          <div className="max-w-[1280px] mx-auto px-5 sm:px-8 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center px-2 py-0.5 rounded bg-[#D89C42] text-[#0D0B09] font-bold uppercase tracking-[0.08em] text-[10.5px]">
                INTERNAL PREVIEW · {previewCandidates.length} HỒ SƠ
              </span>
              <p className="font-semibold text-[#F5ECE0]">{bannerText}</p>
              {adminUser && (
                <span className="hidden lg:inline text-[12px] text-[#C8BBA8]">
                  ({adminUser.role} · Chưa xác minh thực địa · Real Pilot đang khóa)
                </span>
              )}
            </div>
            <div className="flex items-center gap-3 shrink-0">
              <Link
                to="/admin"
                className="text-[12px] font-semibold text-[#D89C42] underline underline-offset-4 hover:text-[#F5ECE0] transition-colors whitespace-nowrap"
              >
                Cổng quản trị
              </Link>
              <button
                type="button"
                disabled={switchingMode}
                data-testid="exit-internal-preview-btn"
                onClick={() => void toggleInternalPreview(false)}
                className="px-3 py-1 rounded-full bg-[#0D0B09] border border-[#D89C42]/60 text-[12px] font-semibold text-[#F5ECE0] hover:bg-[#D89C42] hover:text-[#0D0B09] transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50"
              >
                {switchingMode ? 'Đang chuyển...' : 'Về Public Demo (18 mẫu)'}
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div
          role="note"
          aria-label="Thông báo môi trường dữ liệu mô phỏng"
          className="bg-[#090706] text-[#C8BBA8] text-[13px] py-2 border-b border-[#F5ECE0]/8"
        >
          <div className="max-w-[1280px] mx-auto px-5 sm:px-8 flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
            <p className="font-normal">
              Dữ liệu mô phỏng – không phải điểm bán thực tế.
            </p>
            <Link
              to="/trust"
              className="text-[#D89C42] underline underline-offset-4 hover:text-[#F5ECE0] transition-colors whitespace-nowrap shrink-0"
            >
              Nguyên tắc minh bạch
            </Link>
          </div>
        </div>
      )}

      {/* M04: Stable Single-Row, 3-Zone Dark Editorial Sticky Header (zero height jump) */}
      <header
        className={`sticky top-0 z-40 backdrop-blur-md text-[#F5ECE0] transition-[background-color,border-color,box-shadow] duration-200 ${
          isScrolled
            ? 'bg-[#0D0B09]/96 border-b border-[#F5ECE0]/15 shadow-[0_8px_24px_rgba(0,0,0,0.45)]'
            : 'bg-[#0D0B09]/90 border-b border-[#F5ECE0]/10'
        }`}
      >
        <div className="max-w-[1280px] mx-auto px-5 sm:px-8 h-[72px] flex items-center justify-between gap-6 lg:gap-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <Link
            to="/"
            aria-label="Góc Ăn Ngon — Trang chủ"
            className="hover:opacity-90 transition-opacity shrink-0"
          >
            <BrandWordmark variant="dark" />
          </Link>

          {/* Zone 2: 4 Clean Single-Line Navigation Links */}
          <nav
            aria-label="Điều hướng chính"
            className="hidden md:flex items-center gap-6 lg:gap-9 text-[14px] lg:text-[15px] font-medium"
          >
            {NAV_ITEMS.map((item) => {
              const isMapLink = item.to === '/explore#map';
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={!isMapLink}
                  className={({ isActive }) => {
                    const active = isMapLink
                      ? location.pathname === '/explore' && location.hash === '#map'
                      : isActive && !(item.to === '/explore' && location.hash === '#map');
                    return `py-1.5 transition-colors whitespace-nowrap shrink-0 border-b ${
                      active
                        ? 'text-[#F5ECE0] border-[#D89C42]'
                        : 'text-[#B4A796] border-transparent hover:text-[#F5ECE0]'
                    }`;
                  }}
                >
                  {item.label}
                </NavLink>
              );
            })}
          </nav>

          {/* Zone 3: 1 Primary Pill Action (+ Mobile Toggle) */}
          <div className="flex items-center gap-3 shrink-0">
            <Link
              to="/food-session"
              className="hidden sm:inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[42px] rounded-full bg-[#F5ECE0] text-[#0D0B09] text-[14px] font-semibold hover:bg-[#D89C42] transition-colors whitespace-nowrap shrink-0"
            >
              <span>Tìm món hợp gu</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </Link>

            <button
              ref={menuButtonRef}
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-label={mobileMenuOpen ? 'Đóng menu điều hướng' : 'Mở menu điều hướng'}
              aria-expanded={mobileMenuOpen}
              aria-controls="mobile-nav-drawer"
              className="md:hidden inline-flex items-center justify-center w-11 h-11 rounded-full border border-[#F5ECE0]/20 bg-[#161310] text-[#F5ECE0] hover:border-[#D89C42] transition-colors"
            >
              {mobileMenuOpen ? (
                <X className="w-5 h-5" aria-hidden="true" />
              ) : (
                <Menu className="w-5 h-5" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        {/* Mobile navigation drawer */}
        {mobileMenuOpen && (
          <nav
            id="mobile-nav-drawer"
            aria-label="Điều hướng di động"
            className="md:hidden bg-[#14110E] border-t border-[#F5ECE0]/10 px-5 py-4 space-y-1.5 text-[#F5ECE0] motion-filter-settle"
          >
            {NAV_ITEMS.map((item) => {
              const isMapLink = item.to === '/explore#map';
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={!isMapLink}
                  className={({ isActive }) => {
                    const active = isMapLink
                      ? location.pathname === '/explore' && location.hash === '#map'
                      : isActive && !(item.to === '/explore' && location.hash === '#map');
                    return `block px-3.5 py-3 min-h-[44px] rounded-xl text-[15px] font-medium transition-colors ${
                      active
                        ? 'bg-[#D89C42]/15 text-[#D89C42] border border-[#D89C42]/35'
                        : 'text-[#E6DDD0] hover:bg-[#1E1A15] hover:text-[#D89C42]'
                    }`;
                  }}
                >
                  {item.label}
                </NavLink>
              );
            })}
            <NavLink
              to="/surprise"
              className={({ isActive }) =>
                `block px-3.5 py-3 min-h-[44px] rounded-xl text-[15px] font-medium transition-colors ${
                  isActive
                    ? 'bg-[#D89C42]/15 text-[#D89C42] border border-[#D89C42]/35'
                    : 'text-[#E6DDD0] hover:bg-[#1E1A15] hover:text-[#D89C42]'
                }`
              }
            >
              Surprise Me!
            </NavLink>
            <div className="pt-3 mt-2 border-t border-[#F5ECE0]/10">
              <Link
                to="/food-session"
                className="flex items-center justify-center gap-2 w-full px-5 py-3 min-h-[48px] rounded-full bg-[#F5ECE0] text-[#0D0B09] font-semibold text-[15px] hover:bg-[#D89C42] transition-colors"
              >
                <span>Tìm món hợp gu</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </Link>
            </div>
          </nav>
        )}
      </header>

      <main id="main-content" className="flex-1">
        {children}
      </main>

      {/* Oversized Dark Editorial Footer */}
      <footer className="bg-[#090806] text-[#F5ECE0] border-t border-[#F5ECE0]/10">
        <div className="max-w-[1280px] mx-auto px-5 sm:px-8 py-14 sm:py-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 pb-12 border-b border-[#F5ECE0]/10">
            <div className="lg:col-span-6 space-y-4">
              <p className="font-display-preview text-[44px] sm:text-[58px] lg:text-[64px] font-medium leading-[1.02] tracking-[-0.02em] text-[#F5ECE0]">
                Góc Ăn{' '}
                <em className="italic font-normal text-[#D89C42] block sm:inline">Ngon</em>
              </p>
              <p className="font-display-preview italic text-[19px] sm:text-[21px] text-[#D89C42]">
                Hỏi đâu cho xa, quán ngon sát &ldquo;nhà&rdquo;
              </p>
              <p className="text-[14px] sm:text-[15px] text-[#B4A796] leading-[1.7] max-w-md">
                Nền tảng khám phá ẩm thực đường phố phi lợi nhuận do sinh viên thực hiện, tạo thêm cơ hội hiện diện số công bằng cho các hàng quán nhỏ quanh cơ sở II Trường ĐH Ngoại thương TP.HCM.
              </p>
            </div>

            <div className="lg:col-span-3 space-y-4">
              <h2 className="text-[12px] font-semibold tracking-[0.18em] uppercase text-[#D89C42]">
                Khám phá
              </h2>
              <ul className="space-y-3 text-[15px] text-[#C8BBA8]">
                <li>
                  <Link to="/food-session" className="hover:text-[#F5ECE0] transition-colors">
                    Tìm món hợp gu
                  </Link>
                </li>
                <li>
                  <Link to="/surprise" className="hover:text-[#F5ECE0] transition-colors">
                    Surprise Me!
                  </Link>
                </li>
                <li>
                  <Link to="/explore" className="hover:text-[#F5ECE0] transition-colors">
                    Khám phá bản đồ
                  </Link>
                </li>
                <li>
                  <Link to="/stories" className="hover:text-[#F5ECE0] transition-colors">
                    Chuyện góc phố
                  </Link>
                </li>
              </ul>
            </div>

            <div className="lg:col-span-3 space-y-4">
              <h2 className="text-[12px] font-semibold tracking-[0.18em] uppercase text-[#D89C42]">
                Minh bạch &amp; Dự án
              </h2>
              <ul className="space-y-3 text-[15px] text-[#C8BBA8]">
                <li>
                  <Link to="/trust" className="hover:text-[#F5ECE0] transition-colors">
                    Minh bạch &amp; An toàn thực phẩm
                  </Link>
                </li>
                <li>
                  <Link to="/about" className="hover:text-[#F5ECE0] transition-colors">
                    Về dự án
                  </Link>
                </li>
                <li>
                  <Link to="/privacy" className="hover:text-[#F5ECE0] transition-colors">
                    Quyền riêng tư
                  </Link>
                </li>
                <li>
                  <Link to="/typography-specimen" className="hover:text-[#F5ECE0] transition-colors">
                    Mẫu chữ &amp; Bảng màu
                  </Link>
                </li>
                <li>
                  <Link to="/admin" className="hover:text-[#F5ECE0] transition-colors">
                    Cổng quản trị nội bộ
                  </Link>
                </li>
              </ul>
            </div>
          </div>

          <div className="pt-7 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-[13px] text-[#9E9180]">
            <p className="leading-[1.6]">
              Thông tin ghi nhận tại thời điểm khảo sát; không thay thế kiểm tra hoặc chứng nhận của cơ quan có thẩm quyền.
            </p>
            <p className="whitespace-nowrap shrink-0 text-[#D89C42]">
              Góc Ăn Ngon · Bản xem trước (Demo)
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}
