import { Link } from 'react-router-dom';
import { ArrowRight, Compass } from 'lucide-react';
import type { PublicVendorSummary } from '../types/domain';
import { formatVnd } from '../lib/eligibility';

interface SchematicDemoMapProps {
  vendors: PublicVendorSummary[];
  selectedVendorId: string | null;
  onSelectVendor: (vendorId: string) => void;
  theme?: 'light' | 'dark';
}

// Deterministic schematic layout positions around the demo campus center (not real geography per D14)
const SCHEMATIC_POSITIONS: Record<string, { x: number; y: number }> = {
  v01: { x: 126, y: 98 },
  v02: { x: 224, y: 84 },
  v03: { x: 262, y: 186 },
  v04: { x: 96, y: 186 },
  v05: { x: 212, y: 170 },
  v06: { x: 282, y: 124 },
  v07: { x: 146, y: 58 },
  v08: { x: 76, y: 126 },
};

export function SchematicDemoMap({
  vendors,
  selectedVendorId,
  onSelectVendor,
  theme = 'light',
}: SchematicDemoMapProps) {
  const isDark = theme === 'dark';
  const selected =
    vendors.find((v) => v.id === selectedVendorId) ?? vendors[0] ?? null;

  return (
    <aside
      aria-label="Sơ đồ điểm bán mô phỏng"
      className={
        isDark
          ? 'bg-[#161310] rounded-2xl border border-[#F5ECE0]/12 overflow-hidden'
          : 'bg-[#FFFAF0] rounded-[6px] border border-[#E2D7C0] overflow-hidden'
      }
    >
      <div
        className={
          isDark
            ? 'px-6 py-4 border-b border-[#F5ECE0]/10 flex items-center justify-between gap-2 bg-[#1B1713]'
            : 'px-5 py-3.5 border-b border-[#E2D7C0] flex items-center justify-between gap-2 bg-[#F7EFDC]'
        }
      >
        <div>
          <h3
            className={
              isDark
                ? 'font-display-preview text-[18px] font-medium text-[#F5ECE0]'
                : 'text-[16px] font-semibold text-[#093B2C]'
            }
          >
            Sơ đồ khu vực mô phỏng
          </h3>
          <p className={isDark ? 'text-[13px] text-[#B4A796]' : 'text-[14px] text-[#575045]'}>
            Bán kính ước tính từ mốc trường mô phỏng
          </p>
        </div>
        <Compass
          className={isDark ? 'w-4 h-4 text-[#D89C42] shrink-0' : 'w-4 h-4 text-[#286044] shrink-0'}
          aria-hidden="true"
        />
      </div>

      {/* Interactive schematic street-grid canvas */}
      <div
        className={
          isDark
            ? 'relative bg-[#110E0B] border-b border-[#F5ECE0]/10'
            : 'relative bg-[#C5B278]/45 border-b border-[#DDD2BC]'
        }
      >
        <svg
          viewBox="0 0 340 240"
          role="img"
          aria-label="Sơ đồ minh họa các điểm bán mô phỏng quanh mốc trường"
          className="w-full h-auto block"
        >
          {/* Street blocks */}
          <rect
            width="340"
            height="240"
            fill={isDark ? '#14110E' : '#B6A56D'}
            opacity={isDark ? '1' : '0.35'}
          />
          <path
            d="M0 78 L340 52 M0 156 L340 132 M0 218 L340 202 M72 0 L98 240 M176 0 L166 240 M264 0 L284 240"
            stroke={isDark ? '#28221C' : '#F5EEDC'}
            strokeWidth="7"
            strokeLinecap="round"
            fill="none"
          />
          <path
            d="M28 118 L220 104 M170 144 L310 176"
            stroke={isDark ? '#211C17' : '#F5EEDC'}
            strokeWidth="4"
            strokeLinecap="round"
            fill="none"
          />

          {/* Distance rings around demo campus landmark */}
          <circle
            cx="170"
            cy="128"
            r="52"
            fill="none"
            stroke={isDark ? '#D89C42' : '#35482E'}
            strokeDasharray="4 4"
            strokeWidth="1"
            opacity={isDark ? '0.35' : '0.45'}
          />
          <circle
            cx="170"
            cy="128"
            r="98"
            fill="none"
            stroke={isDark ? '#D89C42' : '#35482E'}
            strokeDasharray="4 4"
            strokeWidth="1"
            opacity={isDark ? '0.2' : '0.3'}
          />

          {/* Campus landmark center */}
          <g transform="translate(170, 128)">
            <circle
              r="11"
              fill={isDark ? '#F5ECE0' : '#35482E'}
              stroke={isDark ? '#0D0B09' : '#FFFAF0'}
              strokeWidth="2.5"
            />
            <text
              y="24"
              textAnchor="middle"
              fill={isDark ? '#F5ECE0' : '#302C25'}
              fontSize="10"
              fontWeight="600"
            >
              Mốc trường (DEMO)
            </text>
          </g>

          {/* Interactive demo vendor pins */}
          {vendors.map((vendor, index) => {
            const pos = SCHEMATIC_POSITIONS[vendor.id] ?? {
              x: 70 + ((index * 47) % 210),
              y: 55 + ((index * 39) % 140),
            };
            const isSelected = selected?.id === vendor.id;

            return (
              <g
                key={vendor.id}
                transform={`translate(${pos.x}, ${pos.y})`}
                role="button"
                tabIndex={0}
                aria-label={`Chọn ${vendor.name}, cách khoảng ${vendor.distanceMeters}m`}
                aria-pressed={isSelected}
                onClick={() => onSelectVendor(vendor.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectVendor(vendor.id);
                  }
                }}
                className="cursor-pointer focus:outline-none"
              >
                {isSelected && (
                  <circle
                    r="17"
                    fill={isDark ? '#D89C42' : '#934B2B'}
                    opacity="0.26"
                  />
                )}
                <circle
                  r={isSelected ? '11' : '9'}
                  fill={
                    isDark
                      ? isSelected
                        ? '#D89C42'
                        : '#9E2B25'
                      : isSelected
                        ? '#934B2B'
                        : '#B96D43'
                  }
                  stroke={isDark ? '#0D0B09' : '#FFFAF0'}
                  strokeWidth="2"
                />
                <text
                  y="3.5"
                  textAnchor="middle"
                  fill={isDark && isSelected ? '#0D0B09' : '#FFFAF0'}
                  fontSize="8.5"
                  fontWeight="700"
                >
                  {vendor.id.replace('v', '')}
                </text>
              </g>
            );
          })}
        </svg>

        <div
          className={
            isDark
              ? 'px-4 py-2 bg-[#0D0B09]/90 text-[#B4A796] text-[12px] border-t border-[#F5ECE0]/8'
              : 'px-3 py-1.5 bg-[#302C25]/85 text-[#F5EEDC] text-[11px]'
          }
        >
          Chế độ sơ đồ mô phỏng · Không sử dụng GPS thời gian thực
        </div>
      </div>

      {/* Selected marker preview */}
      <div className="p-5 space-y-3">
        {selected ? (
          <>
            <div className="flex items-start justify-between gap-2">
              <div>
                <p
                  className={
                    isDark
                      ? 'text-[13px] font-medium text-[#D89C42] tabular-nums'
                      : 'text-xs font-semibold text-[#934B2B] tabular-nums'
                  }
                >
                  {formatVnd(selected.featuredItem.priceVnd)} · {selected.featuredItem.name}
                </p>
                <p
                  className={
                    isDark
                      ? 'font-display-preview text-[20px] font-medium text-[#F5ECE0] mt-0.5'
                      : 'text-base font-bold text-[#302C25]'
                  }
                >
                  {selected.name}
                </p>
              </div>
              <span
                className={
                  isDark
                    ? 'text-[13px] text-[#B4A796] tabular-nums whitespace-nowrap'
                    : 'text-xs text-[#5C5549] tabular-nums whitespace-nowrap'
                }
              >
                ~{selected.distanceMeters}m
              </span>
            </div>
            <p className={isDark ? 'text-[13px] text-[#B4A796]' : 'text-xs text-[#5C5549]'}>
              {selected.pointLabel} · Lịch dự kiến {selected.scheduleSummary}
            </p>
            <div
              className={
                isDark
                  ? 'flex items-center justify-between gap-3 pt-3 border-t border-[#F5ECE0]/10'
                  : 'flex items-center justify-between gap-3 pt-2 border-t border-[#E6DCC8]'
              }
            >
              <Link
                to={`/vendors/${selected.slug}`}
                className={
                  isDark
                    ? 'text-[13px] font-semibold text-[#D89C42] hover:text-[#F5ECE0] underline underline-offset-4 transition-colors'
                    : 'text-xs font-bold text-[#934B2B] hover:text-[#35482E] underline underline-offset-4'
                }
              >
                Xem hồ sơ mẫu
              </Link>
              <Link
                to="/explore"
                className={
                  isDark
                    ? 'inline-flex items-center gap-1.5 text-[13px] font-medium text-[#F5ECE0] hover:text-[#D89C42] transition-colors'
                    : 'inline-flex items-center gap-1 text-xs font-semibold text-[#35482E] hover:text-[#934B2B]'
                }
              >
                <span>Mở trang Khám phá</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </Link>
            </div>
          </>
        ) : (
          <p className={isDark ? 'text-sm text-[#B4A796]' : 'text-sm text-[#5C5549]'}>
            Không có điểm bán phù hợp với bộ lọc hiện tại.
          </p>
        )}
      </div>
    </aside>
  );
}
