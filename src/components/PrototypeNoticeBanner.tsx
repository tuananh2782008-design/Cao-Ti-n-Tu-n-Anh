import { useState } from 'react';
import { ChevronDown, ChevronUp, Info } from 'lucide-react';
import { getClientRuntimeConfig } from '../lib/env-config';
import { useInternalPreview } from '../lib/internal-preview-context';

interface PrototypeNoticeBannerProps {
  /** Compact inline strip with expandable persistence details (default) or always expanded */
  defaultExpanded?: boolean;
  /** Optional contextual lead sentence */
  contextNote?: string;
  /** Surface variant matching host page */
  theme?: 'light' | 'dark';
}

export function PrototypeNoticeBanner({
  defaultExpanded = false,
  contextNote,
  theme = 'light',
}: PrototypeNoticeBannerProps) {
  const config = getClientRuntimeConfig();
  const { isInternalPreview, bannerText, previewCandidates } = useInternalPreview();
  const [expanded, setExpanded] = useState(defaultExpanded);
  const isDark = theme === 'dark';

  if (config.hasPersistentDatabase && !isInternalPreview) {
    return null;
  }

  return (
    <aside
      aria-label={
        isInternalPreview
          ? 'Thông báo Chế độ xem nội bộ'
          : 'Thông báo chế độ nguyên mẫu dữ liệu mô phỏng'
      }
      className={
        isDark
          ? isInternalPreview
            ? 'bg-[#21180C] border border-[#D89C42]/45 rounded-2xl p-6 text-[#F5ECE0]'
            : 'bg-[#161310] border border-[#F5ECE0]/12 rounded-2xl p-6 text-[#F5ECE0]'
          : 'bg-[#F7EFDC] border border-[#E2D7C0] rounded-[6px] p-5 text-[#302C25]'
      }
    >
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="space-y-1">
          <p
            className={
              isDark
                ? 'text-[15px] font-semibold text-[#D89C42]'
                : 'text-[15px] font-semibold text-[#093B2C]'
            }
          >
            {isInternalPreview ? bannerText : 'Bản xem trước dùng dữ liệu mô phỏng'}
          </p>
          <p
            className={
              isDark
                ? 'text-[14px] text-[#B4A796] leading-[1.6]'
                : 'text-[14px] sm:text-[15px] text-[#575045] leading-[1.55]'
            }
          >
            {isInternalPreview
              ? `Đang trải nghiệm nội bộ trên ${previewCandidates.length} hồ sơ ứng viên khu vực Bình Thạnh. Bản đồ và nút Google Maps dùng dữ liệu địa chỉ/mốc tham khảo đối chiếu trực tuyến (0 điểm xác minh thực địa), và dữ liệu phơi bày Fair Discovery được tách biệt hoàn toàn với Real Pilot.`
              : contextNote ??
                'Hệ thống hiện chạy trên bộ dữ liệu mẫu nội bộ, chưa kết nối cơ sở dữ liệu thật và chưa lưu phản hồi lâu dài lên máy chủ.'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          aria-expanded={expanded}
          className={
            isDark
              ? 'inline-flex items-center gap-1.5 text-[14px] font-medium text-[#F5ECE0] hover:text-[#D89C42] underline underline-offset-4 whitespace-nowrap self-start sm:self-center min-h-[44px] transition-colors'
              : 'inline-flex items-center gap-1.5 text-[14px] font-semibold text-[#093B2C] hover:text-[#934B2B] underline underline-offset-4 whitespace-nowrap self-start sm:self-center min-h-[44px]'
          }
        >
          <span>{expanded ? 'Thu gọn chi tiết' : 'Xem phạm vi chưa lưu CSDL'}</span>
          {expanded ? (
            <ChevronUp className="w-4 h-4" aria-hidden="true" />
          ) : (
            <ChevronDown className="w-4 h-4" aria-hidden="true" />
          )}
        </button>
      </div>

      {expanded && (
        <div
          className={
            isDark
              ? 'mt-4 pt-4 border-t border-[#F5ECE0]/10 space-y-2.5'
              : 'mt-4 pt-4 border-t border-[#E2D7C0] space-y-2.5'
          }
        >
          <div
            className={
              isDark
                ? 'flex items-start gap-2 text-[14px] text-[#F5ECE0] font-medium'
                : 'flex items-start gap-2 text-[14px] text-[#093B2C] font-medium'
            }
          >
            <Info
              className={
                isDark
                  ? 'w-4 h-4 shrink-0 mt-0.5 text-[#D89C42]'
                  : 'w-4 h-4 shrink-0 mt-0.5 text-[#934B2B]'
              }
              aria-hidden="true"
            />
            <span>
              Cấu hình đang chạy: APP_DATA_MODE=demo · ENABLE_REAL_PILOT=false. Các mục chưa lưu dữ liệu lâu dài (chỉ yêu cầu Supabase khi chuyển sang chế độ dữ liệu thật):
            </span>
          </div>
          <ul
            className={
              isDark
                ? 'list-disc pl-5 space-y-1.5 text-[14px] text-[#B4A796] leading-[1.6]'
                : 'list-disc pl-5 space-y-1.5 text-[14px] text-[#575045] leading-[1.6]'
            }
          >
            {config.nonPersistentFeatures.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>
      )}
    </aside>
  );
}
