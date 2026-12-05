import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import type { ReactNode } from 'react';
import { RevealOnScroll } from './RevealOnScroll';

interface PhaseRouteSkeletonProps {
  phaseLabel: string;
  title: string;
  titleAccent?: string;
  subtitle: string;
  scopePoints: string[];
  children?: ReactNode;
}

export function PhaseRouteSkeleton({
  phaseLabel,
  title,
  titleAccent,
  subtitle,
  scopePoints,
  children,
}: PhaseRouteSkeletonProps) {
  return (
    <section className="max-w-[1280px] mx-auto px-5 sm:px-8 py-12 sm:py-16 lg:py-20 space-y-12 text-[#F5ECE0]">
      <div>
        <Link
          to="/"
          className="inline-flex items-center gap-2 text-[14px] font-medium text-[#B4A796] hover:text-[#D89C42] transition-colors"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          <span>Quay về trang chủ</span>
        </Link>
      </div>

      <RevealOnScroll variant="heading">
        <header className="space-y-4 pb-8 border-b border-[#F5ECE0]/12 max-w-3xl">
          <p className="text-[12px] font-semibold tracking-[0.2em] uppercase text-[#D89C42]">
            {phaseLabel}
          </p>
          <h1 className="font-display-preview text-[36px] sm:text-[48px] lg:text-[56px] font-medium leading-[1.08] tracking-[-0.02em] text-[#F5ECE0]">
            {title}
            {titleAccent ? (
              <>
                {' '}
                <em className="italic font-normal text-[#D89C42]">{titleAccent}</em>
              </>
            ) : null}
          </h1>
          <p className="text-[16px] sm:text-[17px] text-[#C8BBA8] leading-[1.75]">
            {subtitle}
          </p>
        </header>
      </RevealOnScroll>

      {scopePoints.length > 0 && (
        <RevealOnScroll variant="block" delayMs={80}>
          <div className="bg-[#161310] border border-[#F5ECE0]/12 rounded-2xl p-6 sm:p-8 space-y-4">
            <h2 className="font-display-preview text-[22px] sm:text-[26px] font-medium text-[#F5ECE0]">
              Nguyên tắc &amp; phạm vi theo đặc tả V3.0
            </h2>
            <ul className="space-y-3 text-[15px] text-[#CFC4B4] leading-[1.7]">
              {scopePoints.map((point) => (
                <li key={point} className="flex items-start gap-3">
                  <span
                    aria-hidden="true"
                    className="w-1.5 h-1.5 rounded-full bg-[#D89C42] mt-2.5 shrink-0"
                  />
                  <span>{point}</span>
                </li>
              ))}
            </ul>
          </div>
        </RevealOnScroll>
      )}

      {children}
    </section>
  );
}
