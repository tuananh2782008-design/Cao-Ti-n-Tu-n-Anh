import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Compass,
  FileWarning,
  Scale,
  ShieldCheck,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import { PhaseRouteSkeleton } from '../components/PhaseRouteSkeleton';
import { PrototypeNoticeBanner } from '../components/PrototypeNoticeBanner';
import { RevealOnScroll } from '../components/RevealOnScroll';
import { ShareActionButton } from '../components/ShareActionButton';
import { getPublicDemoVendors } from '../lib/demo-repository';
import { formatVietnamDate, formatVnd, getVendorTypeLabel } from '../lib/eligibility';
import { getClientRuntimeConfig } from '../lib/env-config';
import { PREVIEW_STORY_IMAGE, getVendorPreviewPhoto } from '../lib/preview-media';
import type { PublicVendorSummary } from '../types/domain';

export function StoriesPage() {
  const vendors = useMemo(
    () => getPublicDemoVendors().filter((v) => v.approvedStory !== null),
    []
  );
  const [selectedStory, setSelectedStory] = useState<PublicVendorSummary | null>(null);
  const storyCloseRef = useRef<HTMLButtonElement | null>(null);
  const storyPrevFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!selectedStory) return;
    storyPrevFocusRef.current = document.activeElement as HTMLElement | null;
    storyCloseRef.current?.focus();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedStory(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      storyPrevFocusRef.current?.focus();
    };
  }, [selectedStory]);

  return (
    <div className="bg-[#0D0B09] text-[#F5ECE0]">
      {/* Editorial Header */}
      <section className="border-b border-[#F5ECE0]/10 pt-12 pb-12 sm:pt-16 sm:pb-16">
        <div className="max-w-[1280px] mx-auto px-5 sm:px-8 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center">
          <RevealOnScroll variant="heading" className="lg:col-span-6 space-y-5">
            <p className="text-[12px] font-semibold tracking-[0.2em] uppercase text-[#D89C42]">
              Chuyện góc phố · Khảo sát thực địa (Dữ liệu mô phỏng V3.0)
            </p>
            <h1 className="font-display-preview text-[38px] sm:text-[50px] lg:text-[58px] font-medium leading-[1.07] tracking-[-0.02em] text-[#F5ECE0]">
              Những góc bếp nhỏ và{' '}
              <em className="italic font-normal text-[#D89C42]">
                nhịp mưu sinh bền bỉ.
              </em>
            </h1>
            <p className="editorial-drop-cap text-[16px] sm:text-[17px] text-[#CFC4B4] leading-[1.78]">
              Mỗi xe đẩy buổi sáng hay gánh hàng chiều quanh cổng trường đều giữ một nhịp sống quen thuộc của khu Bình Thạnh. Chuyên mục Chuyện góc phố ghi lại những chia sẻ đời thường một cách tôn trọng, không tô hồng hoàn cảnh và chỉ đăng tải khi có sự đồng thuận riêng của người bán.
            </p>
            <p className="text-[14px] text-[#9E9180] leading-[1.7]">
              Lưu ý minh bạch: Tất cả câu chuyện dưới đây thuộc bộ dữ liệu mô phỏng trong{' '}
              <code className="font-mono text-[12px] text-[#D89C42]">data/demo/</code>. Khi triển khai thí điểm thực tế, người bán có quyền xem trước, chỉnh sửa hoặc rút lại câu chuyện bất cứ lúc nào.
            </p>
          </RevealOnScroll>

          <RevealOnScroll variant="media" delayMs={100} className="lg:col-span-6">
            <figure className="relative rounded-2xl overflow-hidden border border-[#F5ECE0]/12 bg-[#161310]">
              <div className="aspect-[4/3]">
                <img
                  src={PREVIEW_STORY_IMAGE.src}
                  alt={PREVIEW_STORY_IMAGE.alt}
                  loading="eager"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover block"
                />
              </div>
              <div
                aria-hidden="true"
                className="absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-[#0D0B09]/92 via-[#0D0B09]/45 to-transparent"
              />
              <figcaption className="absolute bottom-4 left-5 right-5 text-[13px] text-[#E6DDD0]/90">
                Hình minh họa không khí quán ăn vỉa hè Sài Gòn cho bản xem trước — không phải chân dung người bán thực tế.
              </figcaption>
            </figure>
          </RevealOnScroll>
        </div>
      </section>

      {/* Consented Demo Vendor Stories Grid */}
      <section aria-labelledby="stories-list-heading" className="py-14 sm:py-20">
        <div className="max-w-[1280px] mx-auto px-5 sm:px-8 space-y-10">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-[#F5ECE0]/10">
            <div className="space-y-1.5">
              <p className="text-[12px] font-semibold tracking-[0.18em] uppercase text-[#D89C42]">
                Hồ sơ đã có đồng thuận câu chuyện
              </p>
              <h2
                id="stories-list-heading"
                className="font-display-preview text-[28px] sm:text-[36px] font-medium text-[#F5ECE0]"
              >
                {vendors.length} ghi nhận mẫu quanh trường
              </h2>
            </div>
            <Link
              to="/explore"
              className="inline-flex items-center gap-2 text-[14px] font-medium text-[#D89C42] hover:text-[#F5ECE0] transition-colors whitespace-nowrap"
            >
              <span>Khám phá danh bạ Bình Thạnh</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 lg:gap-8">
            {vendors.map((vendor, index) => {
              const photo = getVendorPreviewPhoto(vendor.id, vendor.photoUrl);
              return (
                <RevealOnScroll
                  key={vendor.id}
                  variant="block"
                  delayMs={(index % 2) * 100}
                >
                  <article className="group h-full bg-[#161310] border border-[#F5ECE0]/12 hover:border-[#D89C42]/50 rounded-2xl overflow-hidden flex flex-col transition-colors duration-200">
                    <div className="aspect-[16/9] overflow-hidden bg-[#120F0C] relative">
                      <img
                        src={photo}
                        alt={`Ảnh minh họa món ${vendor.featuredItem.name} (${vendor.name})`}
                        loading="eager"
                        className="w-full h-full object-cover motion-media-zoom"
                      />
                      <div
                        aria-hidden="true"
                        className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[#161310] via-[#161310]/40 to-transparent"
                      />
                      <p className="absolute bottom-3 left-5 text-[12px] font-semibold tracking-[0.16em] uppercase text-[#D89C42]">
                        {vendor.name} · Dữ liệu mô phỏng
                      </p>
                    </div>

                    <div className="p-6 sm:p-7 flex-1 flex flex-col justify-between space-y-5">
                      <div className="space-y-3">
                        <blockquote className="font-display-preview italic text-[20px] sm:text-[22px] text-[#F5ECE0] leading-[1.45]">
                          “{vendor.approvedStory}”
                        </blockquote>
                        <p className="text-[13px] text-[#B4A796] leading-[1.65] line-clamp-2">
                          {vendor.description}
                        </p>
                      </div>

                      <div className="pt-4 border-t border-[#F5ECE0]/10 flex flex-wrap items-center justify-between gap-3">
                        <div className="text-[13px] text-[#B4A796] tabular-nums">
                          <span>{getVendorTypeLabel(vendor.vendorType)}</span>
                          <span aria-hidden="true" className="mx-2">·</span>
                          <span className="text-[#D89C42] font-semibold">
                            {formatVnd(vendor.featuredItem.priceVnd)}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-2.5">
                          <button
                            type="button"
                            onClick={() => setSelectedStory(vendor)}
                            aria-label={`Đọc chi tiết câu chuyện ${vendor.name}`}
                            className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] rounded-full bg-[#F5ECE0] text-[#0D0B09] text-[13px] font-semibold hover:bg-[#D89C42] transition-colors whitespace-nowrap cursor-pointer"
                          >
                            <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Đọc câu chuyện</span>
                          </button>

                          <Link
                            to={`/vendors/${vendor.slug}`}
                            className="inline-flex items-center gap-1 text-[13px] font-semibold text-[#D89C42] hover:text-[#F5ECE0] transition-colors whitespace-nowrap"
                          >
                            <span>Hồ sơ quán</span>
                            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                          </Link>
                        </div>
                      </div>
                    </div>
                  </article>
                </RevealOnScroll>
              );
            })}
          </div>

          <PrototypeNoticeBanner
            theme="dark"
            contextNote="Chuyện góc phố hiện hiển thị các câu chuyện mẫu đã có cờ đồng thuận trong bộ dữ liệu nội bộ (loại trừ v09 và v10)."
          />
        </div>
      </section>

      {/* Editorial Story Detail Modal */}
      {selectedStory && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#090806]/85 backdrop-blur-xs motion-filter-settle"
          role="presentation"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedStory(null);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="story-modal-title"
            className="w-full max-w-2xl max-h-[90vh] overflow-y-auto bg-[#161310] text-[#F5ECE0] border border-[#F5ECE0]/15 rounded-2xl shadow-2xl"
          >
            <div className="relative aspect-[16/9] bg-[#120F0C] overflow-hidden">
              <img
                src={getVendorPreviewPhoto(selectedStory.id, selectedStory.photoUrl)}
                alt={`Ảnh minh họa câu chuyện ${selectedStory.name}`}
                onError={(e) => {
                  if (e.currentTarget.dataset.fallbackApplied) return;
                  e.currentTarget.dataset.fallbackApplied = '1';
                  e.currentTarget.src = '/assets/aistudio/detail0_b8a1c00d.jpg';
                }}
                className="w-full h-full object-cover"
              />
              <div
                aria-hidden="true"
                className="absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-[#161310] via-[#161310]/50 to-transparent"
              />
              <button
                ref={storyCloseRef}
                type="button"
                onClick={() => setSelectedStory(null)}
                aria-label="Đóng câu chuyện"
                className="absolute top-4 right-4 p-2 min-h-[42px] min-w-[42px] rounded-full bg-[#0D0B09]/80 border border-[#F5ECE0]/20 text-[#F5ECE0] hover:border-[#D89C42] hover:text-[#D89C42] inline-flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
              <p className="absolute bottom-3 left-6 text-[11px] font-semibold uppercase tracking-[0.18em] text-[#D89C42]">
                Chuyện góc phố · Nội dung mẫu có đồng thuận (Dữ liệu mô phỏng)
              </p>
            </div>

            <div className="p-6 sm:p-8 space-y-5">
              <div className="space-y-1.5">
                <h2
                  id="story-modal-title"
                  className="font-display-preview text-[28px] sm:text-[34px] font-medium text-[#F5ECE0] leading-tight"
                >
                  {selectedStory.name}
                </h2>
                <p className="text-[13px] text-[#9E9180] tabular-nums">
                  {getVendorTypeLabel(selectedStory.vendorType)} · {selectedStory.pointLabel} · Lịch dự kiến:{' '}
                  {selectedStory.scheduleSummary}
                </p>
              </div>

              <blockquote className="pl-4 border-l-2 border-[#D89C42] font-display-preview italic text-[22px] sm:text-[24px] text-[#F5ECE0] leading-[1.48]">
                “{selectedStory.approvedStory}”
              </blockquote>

              <div className="space-y-3 text-[15px] text-[#CFC4B4] leading-[1.78]">
                <p>{selectedStory.description}</p>
                <p>
                  Món tiêu biểu được ghi nhận trong hồ sơ mẫu là{' '}
                  <strong className="text-[#F5ECE0]">{selectedStory.featuredItem.name}</strong> với mức giá tham khảo{' '}
                  <strong className="text-[#D89C42] tabular-nums">
                    {formatVnd(selectedStory.featuredItem.priceVnd)}
                  </strong>
                  . Thông tin được cập nhật mẫu ngày{' '}
                  <span className="tabular-nums text-[#E6DDD0]">
                    {formatVietnamDate(selectedStory.verifiedAt)}
                  </span>{' '}
                  nhằm hỗ trợ sinh viên chọn bữa ăn rõ ràng mà không tạo áp lực quảng cáo hay hoa hồng lên người bán nhỏ lẻ.
                </p>
              </div>

              <p className="text-[12px] text-[#9E9180] p-3.5 rounded-xl bg-[#110E0B] border border-[#F5ECE0]/10">
                Lưu ý minh bạch: Đây là câu chuyện mẫu trong bộ dữ liệu mô phỏng (data/demo/) để trình diễn trải nghiệm đọc editorial. Không tuyên bố là phỏng vấn thực địa đã xuất bản.
              </p>

              <div className="pt-4 border-t border-[#F5ECE0]/10 flex flex-wrap items-center justify-between gap-3">
                <ShareActionButton
                  path={`/vendors/${selectedStory.slug}`}
                  shareTitle={`Chuyện góc phố: ${selectedStory.name} — GÓC ĂN NGON`}
                  shareText={selectedStory.approvedStory ?? selectedStory.description}
                  label="Chia sẻ câu chuyện"
                  variant="outline"
                />
                <Link
                  to={`/vendors/${selectedStory.slug}`}
                  className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[44px] rounded-full bg-[#F5ECE0] text-[#0D0B09] text-[14px] font-semibold hover:bg-[#D89C42] transition-colors"
                >
                  <span>Xem hồ sơ điểm bán</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function AboutPage() {
  return (
    <div className="bg-[#0D0B09] text-[#F5ECE0]">
      {/* Editorial Mission Hero */}
      <section className="border-b border-[#F5ECE0]/10 pt-12 pb-14 sm:pt-16 sm:pb-20">
        <div className="max-w-[1280px] mx-auto px-5 sm:px-8 space-y-6">
          <RevealOnScroll variant="heading" className="max-w-3xl space-y-5">
            <p className="text-[12px] font-semibold tracking-[0.2em] uppercase text-[#D89C42]">
              Đội thực hiện: GÓP GÓC · Dự án sinh viên FTU Cơ sở II (TP.HCM)
            </p>
            <h1 className="font-display-preview text-[38px] sm:text-[52px] lg:text-[62px] font-medium leading-[1.06] tracking-[-0.02em] text-[#F5ECE0]">
              Về dự án{' '}
              <em className="italic font-normal text-[#D89C42]">Góc Ăn Ngon.</em>
            </h1>
            <p className="font-display-preview italic text-[21px] sm:text-[25px] text-[#D89C42]">
              GÓC ĂN NGON — Hỏi đâu cho xa, quán ngon sát &ldquo;nhà&rdquo;
            </p>
            <p className="text-[16px] sm:text-[17px] text-[#CFC4B4] leading-[1.78]">
              <strong className="text-[#F5ECE0]">GÓP GÓC</strong> mang ý nghĩa mỗi sinh viên góp lại một góc quán quen, một địa chỉ tử tế quanh khu Bình Thạnh để những xe đẩy, gánh hàng rong và quán gia đình nhỏ lẻ có cơ hội hiện diện số công bằng — hoàn toàn phi lợi nhuận.
            </p>
          </RevealOnScroll>
        </div>
      </section>

      {/* Two-Sided Problem & Design Thinking */}
      <section className="py-14 sm:py-20 border-b border-[#F5ECE0]/10">
        <div className="max-w-[1280px] mx-auto px-5 sm:px-8 space-y-10">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 lg:gap-8">
            <RevealOnScroll variant="block" className="bg-[#161310] border border-[#F5ECE0]/12 rounded-2xl p-7 space-y-3.5">
              <p className="text-[12px] font-semibold tracking-[0.16em] uppercase text-[#D89C42]">
                Bài toán phía sinh viên
              </p>
              <h2 className="font-display-preview text-[26px] font-medium text-[#F5ECE0]">
                Quá nhiều lựa chọn rời rạc, nhưng vẫn khó quyết định “hôm nay ăn gì?”
              </h2>
              <p className="text-[15px] text-[#C8BBA8] leading-[1.72]">
                Sinh viên quanh FTU Cơ sở II thường mất thời gian lướt mạng xã hội hoặc các ứng dụng giao đồ ăn vốn ưu tiên quán lớn chạy quảng cáo, thiếu thông tin giá rõ theo phần/nồi, vị trí hẻm và chỗ gửi xe.
              </p>
            </RevealOnScroll>

            <RevealOnScroll variant="block" delayMs={100} className="bg-[#161310] border border-[#F5ECE0]/12 rounded-2xl p-7 space-y-3.5">
              <p className="text-[12px] font-semibold tracking-[0.16em] uppercase text-[#D89C42]">
                Bài toán phía người bán nhỏ lẻ
              </p>
              <h2 className="font-display-preview text-[26px] font-medium text-[#F5ECE0]">
                Nấu ngon và giá bình dân nhưng vắng bóng trên bản đồ số
              </h2>
              <p className="text-[15px] text-[#C8BBA8] leading-[1.72]">
                Nhiều cô chú bán xe đẩy, quán gia đình trong hẻm hạn chế kỹ năng công nghệ và không đủ biên lợi nhuận để chịu chiết khấu 20–30% trên sàn giao hàng, dẫn đến ít cơ hội tiếp cận lớp sinh viên mới.
              </p>
            </RevealOnScroll>
          </div>

          {/* Design Thinking Methodology */}
          <RevealOnScroll variant="block" className="bg-[#161310] border border-[#F5ECE0]/12 rounded-2xl p-7 sm:p-8 space-y-5">
            <div className="space-y-1.5">
              <p className="text-[12px] font-semibold tracking-[0.18em] uppercase text-[#D89C42]">
                Phương pháp tiếp cận · Design Thinking
              </p>
              <h2 className="font-display-preview text-[26px] sm:text-[32px] font-medium text-[#F5ECE0]">
                Thiết kế lấy con người làm trung tâm qua 5 bước lặp
              </h2>
            </div>
            <ol className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5 text-[13px]">
              {[
                { step: '01 · Thấu cảm', desc: 'Lắng nghe thói quen chọn bữa trưa của sinh viên và khó khăn thực tế của người bán nhỏ.' },
                { step: '02 · Xác định', desc: 'Tập trung giải bài toán tìm quán rõ giá, công bằng hiển thị mà không ép người bán lên sàn.' },
                { step: '03 · Ý tưởng', desc: 'Xây dựng Food Session tối đa 5 quán, Surprise Me tối đa 3 lượt và Fair Discovery.' },
                { step: '04 · Nguyên mẫu', desc: 'Phát triển bản web thử nghiệm đồng bộ danh bạ Bình Thạnh và quy tắc an toàn V3.0.' },
                { step: '05 · Kiểm thử', desc: 'Chuẩn bị giai đoạn Pilot có đồng thuận thực địa sau khi hoàn tất rà soát cổng G2.' },
              ].map((item) => (
                <li
                  key={item.step}
                  className="p-4 rounded-xl bg-[#110E0B] border border-[#F5ECE0]/10 space-y-1.5"
                >
                  <p className="font-semibold text-[#D89C42]">{item.step}</p>
                  <p className="text-[#B4A796] leading-[1.6]">{item.desc}</p>
                </li>
              ))}
            </ol>
          </RevealOnScroll>
        </div>
      </section>

      {/* 3 Core Pillars */}
      <section
        aria-labelledby="about-pillars-heading"
        className="py-14 sm:py-20 border-b border-[#F5ECE0]/10"
      >
        <div className="max-w-[1280px] mx-auto px-5 sm:px-8 space-y-10">
          <RevealOnScroll variant="heading">
            <h2
              id="about-pillars-heading"
              className="font-display-preview text-[30px] sm:text-[38px] font-medium text-[#F5ECE0]"
            >
              Ba nguyên tắc cốt lõi của{' '}
              <em className="italic font-normal text-[#D89C42]">nền tảng.</em>
            </h2>
          </RevealOnScroll>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 lg:gap-8">
            {[
              {
                num: '01',
                title: 'Smart Choice',
                icon: Sparkles,
                body: 'Hỗ trợ sinh viên tìm bữa ăn đúng khẩu vị, vừa ngân sách và an toàn với tiêu chí dị ứng mà không bị choáng ngợp bởi danh sách quá dài (tối đa 5 gợi ý mỗi phiên Food Session).',
              },
              {
                num: '02',
                title: 'Fair Discovery',
                icon: Compass,
                body: 'Trong cùng nhóm quán có độ phù hợp tương đương (chênh lệch ≤ 10 điểm), hệ thống ưu tiên hiển thị những điểm bán ít lượt thấy hơn thay vì dồn hết lượt xem vào vài quán quen mặt.',
              },
              {
                num: '03',
                title: 'Local Impact',
                icon: Users,
                body: 'Đồng hành cùng người bán nhỏ lẻ, xe đẩy và quán gia đình hạn chế nguồn lực quảng bá số — hoàn toàn miễn phí, không hoa hồng, không quảng cáo trả tiền.',
              },
            ].map((pillar, idx) => {
              const Icon = pillar.icon;
              return (
                <RevealOnScroll key={pillar.num} variant="block" delayMs={idx * 100}>
                  <article className="h-full bg-[#161310] border border-[#F5ECE0]/12 rounded-2xl p-7 space-y-4">
                    <div className="flex items-center justify-between">
                      <span className="text-[12px] font-semibold tracking-[0.2em] text-[#D89C42]">
                        {pillar.num}
                      </span>
                      <Icon className="w-5 h-5 text-[#D89C42]" aria-hidden="true" />
                    </div>
                    <h3 className="font-display-preview text-[26px] font-medium text-[#F5ECE0]">
                      {pillar.title}
                    </h3>
                    <p className="text-[15px] text-[#C8BBA8] leading-[1.72]">
                      {pillar.body}
                    </p>
                  </article>
                </RevealOnScroll>
              );
            })}
          </div>
        </div>
      </section>

      {/* Honest 3-Column Distinction: Expected Goals / Work Done / Verified Results */}
      <section className="py-14 sm:py-20">
        <div className="max-w-[1280px] mx-auto px-5 sm:px-8 space-y-10">
          <div className="space-y-2 max-w-2xl">
            <p className="text-[12px] font-semibold tracking-[0.18em] uppercase text-[#D89C42]">
              Cam kết trung thực dữ liệu · Không phóng đại thành tích
            </p>
            <h2 className="font-display-preview text-[28px] sm:text-[36px] font-medium text-[#F5ECE0]">
              Phân biệt rõ kế hoạch, tiến độ hiện tại và kết quả đã kiểm chứng.
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="bg-[#161310] border border-[#F5ECE0]/12 rounded-2xl p-6 space-y-3">
              <p className="text-[12px] font-semibold uppercase tracking-[0.14em] text-[#D89C42]">
                1. Mục tiêu dự kiến (Kế hoạch)
              </p>
              <ul className="space-y-2.5 text-[14px] text-[#CFC4B4] leading-[1.65]">
                <li>• Công bố ~10 điểm bán thật quanh FTU II có đồng thuận bằng văn bản sau cổng G2.</li>
                <li>• Mời 40–60 sinh viên tình nguyện tham gia kiểm thử mức độ hữu ích và công bằng.</li>
                <li>• Đo lường tỷ lệ khám phá mới thông qua phản hồi tự nguyện sau bữa ăn.</li>
              </ul>
            </div>

            <div className="bg-[#161310] border border-[#F5ECE0]/12 rounded-2xl p-6 space-y-3">
              <p className="text-[12px] font-semibold uppercase tracking-[0.14em] text-[#D89C42]">
                2. Hoạt động đã thực hiện (Phase 1)
              </p>
              <ul className="space-y-2.5 text-[14px] text-[#CFC4B4] leading-[1.65]">
                <li>• Xây dựng nguyên mẫu web đầy đủ luồng Khám phá, Bản đồ 8 cụm đường, Food Session và Surprise Me.</li>
                <li>• Tổng hợp bộ dữ liệu ứng viên 127 quán khu vực Bình Thạnh phục vụ kiểm thử bộ lọc 2 cấp.</li>
                <li>• Thiết kế quy trình phản hồi, báo cáo sự cố 115 và nguyên tắc Fair Discovery minh bạch.</li>
              </ul>
            </div>

            <div className="bg-[#161310] border border-[#D89C42]/35 rounded-2xl p-6 space-y-3">
              <p className="text-[12px] font-semibold uppercase tracking-[0.14em] text-[#D89C42]">
                3. Kết quả thực địa đã kiểm chứng
              </p>
              <ul className="space-y-2.5 text-[14px] text-[#CFC4B4] leading-[1.65]">
                <li>• <strong className="text-[#F5ECE0]">Chưa công bố số liệu tác động thực tế</strong> vì dự án đang ở giai đoạn hoàn thiện nguyên mẫu demo trước cổng G2.</li>
                <li>• Chưa có doanh thu, số đơn hàng hay đánh giá thực địa từ pilot chính thức được ghi nhận trên web.</li>
              </ul>
            </div>
          </div>

          <div className="flex flex-wrap gap-3 pt-2">
            <Link
              to="/trust"
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[44px] rounded-full bg-[#F5ECE0] text-[#0D0B09] text-[14px] font-semibold hover:bg-[#D89C42] transition-colors"
            >
              <span>Đọc trang Minh bạch &amp; An toàn</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </Link>
            <Link
              to="/explore"
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[44px] rounded-full border border-[#F5ECE0]/25 text-[#F5ECE0] text-[14px] font-medium hover:border-[#D89C42] hover:text-[#D89C42] transition-colors"
            >
              <span>Khám phá Bình Thạnh</span>
            </Link>
          </div>

          <PrototypeNoticeBanner theme="dark" />
        </div>
      </section>
    </div>
  );
}

export function TrustPage() {
  const config = getClientRuntimeConfig();

  return (
    <div className="bg-[#0D0B09] text-[#F5ECE0]">
      <section className="border-b border-[#F5ECE0]/10 pt-12 pb-12 sm:pt-16 sm:pb-14">
        <div className="max-w-[1160px] mx-auto px-5 sm:px-8 space-y-4">
          <p className="text-[12px] font-semibold tracking-[0.2em] uppercase text-[#D89C42]">
            Minh bạch &amp; Tin cậy · Dễ hiểu cho sinh viên
          </p>
          <h1 className="font-display-preview text-[36px] sm:text-[50px] font-medium leading-[1.08] tracking-[-0.02em] text-[#F5ECE0]">
            Minh bạch cách chọn quán &amp;{' '}
            <em className="italic font-normal text-[#D89C42]">giới hạn của nền tảng.</em>
          </h1>
          <p className="text-[16px] text-[#C8BBA8] leading-[1.75] max-w-3xl">
            GÓC ĂN NGON không dùng quảng cáo trả phí, không xếp hạng sao công khai và luôn nói rõ nguồn dữ liệu ở từng hồ sơ để bạn chủ động quyết định bữa ăn của mình.
          </p>
        </div>
      </section>

      <section className="py-12 sm:py-16">
        <div className="max-w-[1160px] mx-auto px-5 sm:px-8 space-y-8">
          {/* 5 Student-Friendly Transparency Pillars */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {[
              {
                icon: Compass,
                title: '1. Cách chọn & đưa quán lên Góc Ăn Ngon',
                body: 'Ưu tiên quán địa phương, xe đẩy và quán gia đình quanh Bình Thạnh có mức giá phù hợp sinh viên. Khi vận hành thật, mọi hồ sơ chỉ được công bố công khai khi có khảo sát rõ ràng và sự đồng thuận trực tiếp của người bán.',
              },
              {
                icon: Scale,
                title: '2. Nguyên tắc gợi ý: Phù hợp trước, Công bằng sau',
                body: 'Bộ lọc cứng (món ăn, ngân sách, khu vực, chay/dị ứng) luôn được giữ nguyên 100%, không tự ý nới lỏng. Giữa các quán khớp nhu cầu tương đương, thuật toán Fair Discovery sẽ ưu tiên hiển thị những quán nhỏ ít được thấy hơn.',
              },
              {
                icon: CheckCircle2,
                title: '3. Nguồn dữ liệu & quy tắc làm mới thông tin',
                body: 'Mỗi mục thông tin (giá, lịch bán dự kiến, vị trí, hình ảnh) đều ghi rõ nguồn và ngày cập nhật. Trong bản triển khai CSDL thật, thông tin quá 7 ngày chưa xác nhận lại sẽ tự động ẩn để tránh dẫn bạn tới quán đã đổi lịch.',
              },
              {
                icon: FileWarning,
                title: '4. Cách xử lý báo cáo sai lệch, nghỉ bán & sự cố 115',
                body: 'Khi bạn báo quán nghỉ bán hoặc dời chỗ, hệ thống gắn nhãn “chưa kiểm duyệt” cho đội khảo sát kiểm tra trước khi đổi trạng thái chính thức. Riêng phản ánh nghi ngờ ngộ độc sẽ hiện hướng dẫn y tế 115 ngay lập tức và tạm ẩn phòng ngừa ở bản thật.',
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <article
                  key={item.title}
                  className="bg-[#161310] border border-[#F5ECE0]/12 rounded-2xl p-6 sm:p-7 space-y-3"
                >
                  <div className="flex items-center gap-2.5 text-[#D89C42]">
                    <Icon className="w-5 h-5 shrink-0" aria-hidden="true" />
                    <h2 className="font-display-preview text-[22px] font-medium text-[#F5ECE0]">
                      {item.title}
                    </h2>
                  </div>
                  <p className="text-[14px] sm:text-[15px] text-[#C8BBA8] leading-[1.72]">
                    {item.body}
                  </p>
                </article>
              );
            })}
          </div>

          {/* Sponsorship Policy + Explicit What We Do NOT Claim */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-5 bg-[#161310] border border-[#F5ECE0]/12 rounded-2xl p-6 sm:p-7 space-y-3">
              <p className="text-[12px] font-semibold uppercase tracking-[0.16em] text-[#D89C42]">
                5. Chính sách quảng cáo &amp; tài trợ
              </p>
              <h2 className="font-display-preview text-[24px] font-medium text-[#F5ECE0]">
                Không bán vị trí hiển thị.
              </h2>
              <p className="text-[14px] sm:text-[15px] text-[#C8BBA8] leading-[1.72]">
                Không có quán ăn nào trả tiền để xuất hiện trên cùng. Dự án hoạt động phi lợi nhuận, không thu hoa hồng trên đơn hàng và không nhận bài PR ẩn danh.
              </p>
            </div>

            <div className="lg:col-span-7 bg-[#1A1511] border border-[#D89C42]/40 rounded-2xl p-6 sm:p-7 space-y-3.5">
              <p className="text-[12px] font-semibold uppercase tracking-[0.16em] text-[#D89C42]">
                6. Những điều Góc Ăn Ngon KHÔNG tuyên bố
              </p>
              <ul className="space-y-2 text-[14px] text-[#E6DDD0] leading-[1.68]">
                <li>• <strong>Không phải cơ quan kiểm định:</strong> Không cấp chứng nhận an toàn thực phẩm (ATTP) hay gắn nhãn “đạt chuẩn vệ sinh”.</li>
                <li>• <strong>Không chấm điểm sao công khai:</strong> Không tạo bảng xếp hạng 1–5 sao hay đăng cáo buộc chưa kiểm chứng gây tổn hại sinh kế người bán nhỏ.</li>
                <li>• <strong>Không cam kết mở cửa theo thời gian thực:</strong> Lịch bán của xe đẩy/quán nhỏ có thể đổi theo thời tiết hoặc ngày lễ.</li>
                <li>• <strong>Không theo dõi GPS cá nhân:</strong> Sơ đồ cụm đường Bình Thạnh hoạt động mà không thu thập vị trí trực tiếp của bạn.</li>
              </ul>
            </div>
          </div>

          {/* Runtime Config Transparency */}
          <div className="bg-[#161310] border border-[#F5ECE0]/12 rounded-2xl p-6 sm:p-7 space-y-4 text-[14px]">
            <div className="flex items-center gap-2.5 text-[#F5ECE0] font-semibold">
              <ShieldCheck className="w-5 h-5 text-[#D89C42]" aria-hidden="true" />
              <span>Trạng thái cấu hình môi trường hiện tại</span>
            </div>
            <dl className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 text-[13px]">
              <div className="p-4 rounded-xl bg-[#0D0B09] border border-[#F5ECE0]/10">
                <dt className="text-[#9E9180]">APP_DATA_MODE</dt>
                <dd className="font-mono font-semibold text-[#D89C42] mt-1">{config.dataMode}</dd>
              </div>
              <div className="p-4 rounded-xl bg-[#0D0B09] border border-[#F5ECE0]/10">
                <dt className="text-[#9E9180]">ENABLE_REAL_PILOT</dt>
                <dd className="font-mono font-semibold text-[#D89C42] mt-1">
                  {String(config.enableRealPilot)}
                </dd>
              </div>
              <div className="p-4 rounded-xl bg-[#0D0B09] border border-[#F5ECE0]/10">
                <dt className="text-[#9E9180]">Kết nối Supabase</dt>
                <dd className="font-semibold text-[#F5ECE0] mt-1">
                  {config.requiresSupabase ? 'Bắt buộc (Fail-closed)' : 'Không yêu cầu ở chế độ demo'}
                </dd>
              </div>
            </dl>
          </div>

          <PrototypeNoticeBanner theme="dark" defaultExpanded />
        </div>
      </section>
    </div>
  );
}

export function PrivacyPage() {
  return (
    <PhaseRouteSkeleton
      phaseLabel="Thông báo quyền riêng tư (V3.0)"
      title="Quyền riêng tư &"
      titleAccent="Dữ liệu tối thiểu."
      subtitle="GÓC ĂN NGON không yêu cầu sinh viên đăng nhập tài khoản để sử dụng và hạn chế tối đa việc thu thập dữ liệu cá nhân."
      scopePoints={[
        'Không yêu cầu tài khoản công khai; phiên tìm món chỉ dùng mã phiên ngẫu nhiên ẩn danh trong trình duyệt (không theo dõi chéo trang).',
        'Không công khai số điện thoại cá nhân, địa chỉ nhà riêng, giấy tờ hay doanh thu của người bán.',
        'Phản hồi và báo cáo sự cố được thiết kế riêng tư cho đội kiểm duyệt; người gửi có thể gửi ẩn danh không cần thông tin liên hệ.',
        'Người bán có quyền xem trước, yêu cầu chỉnh sửa hoặc rút lại sự đồng thuận công bố bất cứ lúc nào.',
      ]}
    >
      <PrototypeNoticeBanner theme="dark" />
    </PhaseRouteSkeleton>
  );
}
