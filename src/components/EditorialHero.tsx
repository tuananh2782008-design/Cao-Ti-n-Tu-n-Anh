import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { USER_HERO_COLLAGE_IMAGE } from '../lib/preview-media';

// Track first homepage mount in this browser session so back-navigation does not replay M03 entrance
let hasPlayedHeroEntrance = false;

/**
 * Editorial Full-Bleed Hero — Preserves exact visual format & user-uploaded collage background,
 * enhanced with M03 layered entrance motion (ANIMATION_SPEC.json):
 * - Phrase-level h1 reveal (never splits characters or detaches Vietnamese diacritics).
 * - Body follows +180-220ms, CTAs +320ms, all settled by ~850ms.
 * - Zero interaction blocking: CTAs are keyboard-focusable and clickable from first paint (MOT01, MOT02).
 * - Immediate final state under prefers-reduced-motion: reduce (MOT05) or without JS (MOT06).
 */
export function EditorialHero() {
  const [animateEntrance] = useState(() => !hasPlayedHeroEntrance);

  useEffect(() => {
    hasPlayedHeroEntrance = true;
  }, []);

  return (
    <section
      aria-labelledby="hero-title"
      className="relative min-h-[600px] sm:min-h-[680px] lg:min-h-[760px] flex items-center justify-center overflow-hidden bg-[#0D0B09] text-[#F5ECE0]"
    >
      {/* Full-bleed user-supplied homepage background collage */}
      <img
        src={USER_HERO_COLLAGE_IMAGE.src}
        alt={USER_HERO_COLLAGE_IMAGE.alt}
        fetchPriority="high"
        loading="eager"
        referrerPolicy="no-referrer"
        className="absolute inset-0 w-full h-full object-cover object-center opacity-70 scale-[1.02] select-none pointer-events-none"
      />

      {/* Deep obsidian radial center veil (eliminates center badge bleed) while revealing surrounding street photos */}
      <div
        aria-hidden="true"
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'radial-gradient(ellipse 48% 68% at 50% 50%, rgba(13,11,9,0.99) 0%, rgba(13,11,9,0.98) 56%, rgba(13,11,9,0.72) 74%, rgba(13,11,9,0.26) 100%)',
        }}
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-b from-[#0D0B09]/70 via-transparent to-[#0D0B09] pointer-events-none"
      />

      {/* Centered Editorial Focal Composition */}
      <div className="relative z-10 max-w-4xl mx-auto px-5 sm:px-8 py-16 sm:py-24 text-center flex flex-col items-center">
        <p
          className={`text-[12px] sm:text-[13px] font-medium tracking-[0.22em] uppercase text-[#D89C42] mb-6 sm:mb-7 ${
            animateEntrance ? 'motion-hero-eyebrow' : ''
          }`}
        >
          Ẩm thực đường phố · Quanh FTU cơ sở II · Bình Thạnh, TP.HCM
        </p>

        <h1
          id="hero-title"
          className="font-display-preview text-[40px] sm:text-[62px] lg:text-[76px] xl:text-[84px] font-medium leading-[1.06] tracking-[-0.02em] text-[#F5ECE0]"
        >
          <span className={`block ${animateEntrance ? 'motion-hero-line-1' : ''}`}>
            Hỏi đâu cho xa,
          </span>
          <span className={`block mt-1 ${animateEntrance ? 'motion-hero-line-2' : ''}`}>
            quán ngon{' '}
            <em className="italic font-normal text-[#D89C42]">sát &ldquo;nhà&rdquo;</em>
          </span>
        </h1>

        <p
          className={`mt-6 sm:mt-8 text-[15px] sm:text-[17px] leading-[1.7] text-[#E6DDD0] max-w-xl font-normal ${
            animateEntrance ? 'motion-hero-body' : ''
          }`}
        >
          Khám phá những gánh hàng rong, xe đẩy và quán nhỏ quanh trường — rõ giá, đúng gu ăn hôm nay và công bằng lượt hiển thị.
        </p>

        {/* Signature CTA pair: immediately interactive & focusable */}
        <div
          className={`mt-9 sm:mt-11 flex flex-col sm:flex-row items-center justify-center gap-4 sm:gap-6 w-full sm:w-auto ${
            animateEntrance ? 'motion-hero-cta' : ''
          }`}
        >
          <Link
            to="/food-session"
            className="inline-flex items-center justify-center gap-2.5 w-full sm:w-auto px-8 py-3.5 min-h-[50px] rounded-full bg-[#F5ECE0] text-[#0D0B09] text-[15px] font-semibold hover:bg-[#D89C42] transition-colors duration-200 whitespace-nowrap shrink-0"
          >
            <span>Tìm món hợp gu</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </Link>

          <Link
            to="/surprise"
            className="inline-flex items-center justify-center gap-2 w-full sm:w-auto px-7 py-3.5 min-h-[50px] rounded-full border border-[#F5ECE0]/35 bg-[#0D0B09]/55 backdrop-blur-xs text-[#F5ECE0] text-[15px] font-medium hover:border-[#D89C42] hover:text-[#D89C42] transition-colors duration-200 whitespace-nowrap shrink-0"
          >
            <span>Surprise Me!</span>
          </Link>
        </div>

        {/* Quiet unboxed metadata anchor strip */}
        <div
          className={`mt-10 sm:mt-12 flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5 text-[13px] text-[#C8BBA8] ${
            animateEntrance ? 'motion-hero-meta' : ''
          }`}
        >
          <span>Tối đa 5 gợi ý mỗi phiên</span>
          <span aria-hidden="true" className="text-[#D89C42]">·</span>
          <span>Ưu tiên quán ít lượt thấy</span>
          <span aria-hidden="true" className="text-[#D89C42]">·</span>
          <span>Phi lợi nhuận, không quảng cáo</span>
        </div>
      </div>
    </section>
  );
}
