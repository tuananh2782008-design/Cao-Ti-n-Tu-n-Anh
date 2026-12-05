import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import type { PublicVendorSummary } from '../types/domain';
import { formatVnd, getVendorTypeLabel } from '../lib/eligibility';
import { getVendorPreviewPhoto } from '../lib/preview-media';

interface VendorPreviewCardProps {
  vendor: PublicVendorSummary;
  isHighlighted?: boolean;
  onFocusMapMarker?: (vendorId: string) => void;
  theme?: 'light' | 'dark';
}

export function VendorPreviewCard({
  vendor,
  isHighlighted = false,
  onFocusMapMarker,
  theme = 'light',
}: VendorPreviewCardProps) {
  const isDark = theme === 'dark';
  const priceDisplay =
    vendor.minPriceVnd === vendor.maxPriceVnd
      ? formatVnd(vendor.minPriceVnd)
      : `${formatVnd(vendor.minPriceVnd)} – ${formatVnd(vendor.maxPriceVnd)}`;

  const previewPhoto = getVendorPreviewPhoto(vendor.id, vendor.photoUrl);

  return (
    <article
      data-testid={`vendor-card-${vendor.id}`}
      className={`group rounded-2xl overflow-hidden flex flex-col border transition-colors duration-200 ${
        isDark
          ? isHighlighted
            ? 'bg-[#1B1713] border-[#D89C42] shadow-[0_12px_32px_rgba(0,0,0,0.45)]'
            : 'bg-[#161310] border-[#F5ECE0]/12 hover:border-[#D89C42]/60'
          : isHighlighted
            ? 'bg-[#FFFAF0] border-[#934B2B] rounded-[6px]'
            : 'bg-[#FFFAF0] border-[#E2D7C0] hover:border-[#286044] rounded-[6px]'
      }`}
    >
      <Link
        to={`/vendors/${vendor.slug}`}
        className={`relative aspect-[4/3] overflow-hidden block ${
          isDark ? 'bg-[#120F0C]' : 'bg-[#EFE6D1]'
        }`}
        aria-label={`Xem hồ sơ ${vendor.name}`}
      >
        <img
          src={previewPhoto}
          alt={`Ảnh minh họa xem trước món ${vendor.featuredItem.name} (${vendor.name})`}
          loading="eager"
          className="w-full h-full object-cover motion-media-zoom"
        />
      </Link>

      <div className="p-5 sm:p-6 flex-1 flex flex-col">
        <div className="flex items-start justify-between gap-3">
          <h3
            className={
              isDark
                ? 'font-display-preview text-[21px] sm:text-[22px] font-medium text-[#F5ECE0] leading-[1.25]'
                : 'text-[19px] sm:text-[20px] font-semibold text-[#302C25] leading-[1.3] tracking-[-0.01em]'
            }
          >
            <Link
              to={`/vendors/${vendor.slug}`}
              className={
                isDark
                  ? 'hover:text-[#D89C42] transition-colors'
                  : 'hover:text-[#093B2C] transition-colors'
              }
            >
              {vendor.name}
            </Link>
          </h3>
          <p
            className={
              isDark
                ? 'text-[16px] sm:text-[17px] font-semibold text-[#D89C42] tabular-nums whitespace-nowrap shrink-0'
                : 'text-[17px] sm:text-[18px] font-semibold text-[#934B2B] tabular-nums whitespace-nowrap shrink-0'
            }
          >
            {priceDisplay}
          </p>
        </div>

        <p
          className={
            isDark
              ? 'mt-1.5 text-[14px] text-[#C8BBA8] leading-[1.5]'
              : 'mt-1.5 text-[15px] text-[#575045] leading-[1.5]'
          }
        >
          {vendor.featuredItem.name} · {getVendorTypeLabel(vendor.vendorType)}
        </p>

        <dl
          className={
            isDark
              ? 'mt-4 mb-5 space-y-1.5 text-[13px] sm:text-[14px] text-[#B4A796] leading-[1.55]'
              : 'mt-4 mb-5 space-y-1.5 text-[14px] sm:text-[15px] text-[#575045] leading-[1.55]'
          }
        >
          <div>
            <dt className="sr-only">Khoảng cách ước tính</dt>
            <dd className={isDark ? 'text-[#E6DDD0]' : 'text-[#302C25]'}>
              {vendor.pointLabel}{' '}
              <span className={isDark ? 'text-[#9E9180] tabular-nums' : 'text-[#575045] tabular-nums'}>
                (~{vendor.distanceMeters}m
                {vendor.estimatedMinutes !== null ? ` · ~${vendor.estimatedMinutes} phút` : ''})
              </span>
            </dd>
          </div>
          <div>
            <dt className="sr-only">Lịch bán dự kiến</dt>
            <dd className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5 tabular-nums">
              <span
                className={
                  isDark
                    ? 'text-[#D89C42] font-medium whitespace-nowrap'
                    : 'text-[#286044] font-medium whitespace-nowrap'
                }
              >
                {vendor.isScheduledOpenNow ? 'Dự kiến đang bán' : 'Ngoài giờ dự kiến'}
              </span>
              <span className={isDark ? 'text-[#9E9180] whitespace-nowrap' : 'text-[#575045] whitespace-nowrap'}>
                {vendor.scheduleSummary}
              </span>
            </dd>
          </div>
        </dl>

        <div
          className={`mt-auto pt-4 border-t flex items-center justify-between gap-3 ${
            isDark ? 'border-[#F5ECE0]/10' : 'border-[#E2D7C0]'
          }`}
        >
          <Link
            to={`/vendors/${vendor.slug}`}
            className={
              isDark
                ? 'inline-flex items-center gap-1.5 text-[14px] font-semibold text-[#F5ECE0] hover:text-[#D89C42] transition-colors'
                : 'inline-flex items-center gap-1.5 text-[15px] font-semibold text-[#093B2C] hover:text-[#934B2B] transition-colors'
            }
          >
            <span>Xem hồ sơ</span>
            <ArrowRight
              className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-0.5"
              aria-hidden="true"
            />
          </Link>
          {onFocusMapMarker && (
            <button
              type="button"
              onClick={() => onFocusMapMarker(vendor.id)}
              className={
                isDark
                  ? 'text-[13px] font-medium text-[#B4A796] hover:text-[#D89C42] underline underline-offset-4 whitespace-nowrap shrink-0 transition-colors cursor-pointer'
                  : 'text-[14px] font-medium text-[#575045] hover:text-[#093B2C] underline underline-offset-4 whitespace-nowrap shrink-0 transition-colors'
              }
            >
              Xem trên sơ đồ
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
