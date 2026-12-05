import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Car, MapPin, Sparkles, Utensils, X } from 'lucide-react';
import {
  getCategoryLabelById,
  getLocationTypeLabel,
  type BinhThanhPlace,
} from '../lib/binh-thanh-catalog';
import { inferPriceUnit } from '../lib/share-deeplink';
import { useInternalPreview } from '../lib/internal-preview-context';
import { ShareActionButton } from './ShareActionButton';
import {
  LocationConfidenceBadge,
  VendorNavigationAction,
} from './VendorNavigationAction';

interface BinhThanhPlaceDialogProps {
  place: BinhThanhPlace | null;
  photoSrc: string;
  onClose: () => void;
}

export function BinhThanhPlaceDialog({
  place,
  photoSrc,
  onClose,
}: BinhThanhPlaceDialogProps) {
  const { isInternalPreview } = useInternalPreview();
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!place) return;
    previousFocusRef.current = document.activeElement as HTMLElement | null;
    closeButtonRef.current?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      previousFocusRef.current?.focus();
    };
  }, [place, onClose]);

  if (!place) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="bt-place-dialog-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-[#090806]/80 backdrop-blur-xs motion-filter-settle"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative w-full max-w-2xl max-h-[90vh] overflow-y-auto bg-[#15120F] text-[#F5ECE0] border border-[#F5ECE0]/15 rounded-2xl shadow-2xl">
        <div className="relative aspect-[16/8] bg-[#1B1713] overflow-hidden">
          <img
            src={photoSrc}
            alt={`Ảnh minh họa nhóm món cho ${place.name}`}
            referrerPolicy="no-referrer"
            onError={(e) => {
              if (e.currentTarget.dataset.fallbackApplied) return;
              e.currentTarget.dataset.fallbackApplied = '1';
              e.currentTarget.src = '/assets/aistudio/detail0_b8a1c00d.jpg';
            }}
            className="w-full h-full object-cover"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-[#15120F] via-[#15120F]/35 to-transparent"
          />
          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            aria-label="Đóng chi tiết quán ăn"
            className="absolute top-4 right-4 inline-flex items-center justify-center w-10 h-10 rounded-full bg-[#0D0B09]/80 border border-[#F5ECE0]/20 text-[#F5ECE0] hover:border-[#D89C42] hover:text-[#D89C42] transition-colors"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
          <p className="absolute bottom-3 left-5 text-[12px] text-[#CFC4B4]">
            Ảnh minh họa theo nhóm món · Dữ liệu tổng hợp khu vực Bình Thạnh
          </p>
        </div>

        <div className="p-6 sm:p-8 space-y-5">
          <div className="space-y-1.5">
            <p className="text-[12px] font-semibold tracking-[0.16em] uppercase text-[#D89C42]">
              {place.categories.map((c) => getCategoryLabelById(c)).join(' · ')}
            </p>
            <div className="flex flex-wrap items-baseline justify-between gap-3">
              <h2
                id="bt-place-dialog-title"
                className="font-display-preview text-[28px] sm:text-[32px] font-medium text-[#F5ECE0] leading-[1.15]"
              >
                {place.name}
              </h2>
              <span className="text-[18px] font-semibold text-[#D89C42] tabular-nums whitespace-nowrap">
                {place.priceText}{' '}
                <span className="text-[12px] font-normal text-[#9E9180]">
                  / {inferPriceUnit(place).shortUnit}
                </span>
              </span>
            </div>
          </div>

          {place.mustTry && (
            <div className="p-4 rounded-xl bg-[#1D1813] border border-[#D89C42]/30 flex items-start gap-3">
              <Sparkles className="w-4 h-4 text-[#D89C42] shrink-0 mt-1" aria-hidden="true" />
              <div className="space-y-0.5 text-[14px]">
                <p className="font-semibold text-[#D89C42]">Món nên thử (Must-try)</p>
                <p className="text-[#F5ECE0]">{place.mustTry}</p>
              </div>
            </div>
          )}

          <dl className="divide-y divide-[#F5ECE0]/10 border-y border-[#F5ECE0]/10 text-[14px]">
            <div className="py-3.5 flex items-start gap-3">
              <Utensils className="w-4 h-4 text-[#D89C42] shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <dt className="text-[12px] uppercase tracking-[0.12em] text-[#9E9180]">
                  Món ăn chủ yếu
                </dt>
                <dd className="text-[#F5ECE0] mt-0.5 leading-[1.6]">{place.mainDishes}</dd>
              </div>
            </div>

            <div className="py-3.5 flex items-start gap-3">
              <MapPin className="w-4 h-4 text-[#D89C42] shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <dt className="text-[12px] uppercase tracking-[0.12em] text-[#9E9180]">
                  Địa chỉ · {getLocationTypeLabel(place.locationType)}
                </dt>
                <dd className="text-[#F5ECE0] mt-0.5 leading-[1.6]">
                  {place.address}
                  {isInternalPreview && place.locationEnrichment && (
                    <span className="block mt-1.5">
                      <LocationConfidenceBadge
                        level={place.locationEnrichment.locationMatchLevel}
                        compact
                        isDuplicateReview={place.locationEnrichment.isDuplicateReview}
                        hasMapPin={place.locationEnrichment.mapDisplayAllowed}
                      />
                    </span>
                  )}
                </dd>
              </div>
            </div>

            <div className="py-3.5 flex items-start gap-3">
              <Car className="w-4 h-4 text-[#D89C42] shrink-0 mt-0.5" aria-hidden="true" />
              <div className="grid grid-cols-2 gap-6 w-full">
                <div>
                  <dt className="text-[12px] uppercase tracking-[0.12em] text-[#9E9180]">
                    Chỗ đỗ xe
                  </dt>
                  <dd className="text-[#F5ECE0] mt-0.5">{place.parking}</dd>
                </div>
                <div>
                  <dt className="text-[12px] uppercase tracking-[0.12em] text-[#9E9180]">
                    Khẩu vị đặc trưng
                  </dt>
                  <dd className="text-[#F5ECE0] mt-0.5">{place.taste}</dd>
                </div>
              </div>
            </div>
          </dl>

          <p className="text-[12px] text-[#9E9180] leading-[1.65]">
            Thông tin được tổng hợp phục vụ thử nghiệm bộ lọc khu vực Bình Thạnh (chế độ dữ liệu mô phỏng); chưa thay thế kiểm tra thực địa, xác nhận đồng thuận công bố hoặc chứng nhận an toàn thực phẩm của cơ quan có thẩm quyền.
          </p>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <VendorNavigationAction
                place={place}
                compact
                testIdPrefix="dialog-gmaps"
              />
              <ShareActionButton
                path={`/vendors/${place.slug}`}
                shareTitle={`${place.name} — GÓC ĂN NGON Bình Thạnh`}
                shareText={`Quán ăn Bình Thạnh: ${place.name} (${place.priceText} / ${inferPriceUnit(place).shortUnit}) tại ${place.address}.`}
                label="Chia sẻ"
                variant="outline"
              />
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2.5 min-h-[44px] rounded-full border border-[#F5ECE0]/20 text-[#E6DDD0] text-[14px] font-medium hover:border-[#D89C42] hover:text-[#D89C42] transition-colors cursor-pointer"
              >
                Đóng
              </button>
              <Link
                to={`/vendors/${place.slug}`}
                onClick={onClose}
                className="inline-flex items-center justify-center gap-2 px-6 py-2.5 min-h-[44px] rounded-full bg-[#F5ECE0] text-[#0D0B09] text-[14px] font-semibold hover:bg-[#D89C42] transition-colors"
              >
                <span>Xem hồ sơ đầy đủ</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
