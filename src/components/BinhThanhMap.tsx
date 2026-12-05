import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Car, Compass, MapPin, Sparkles, Utensils } from 'lucide-react';
import {
  getCategoryLabelById,
  getLocationTypeLabel,
  type BinhThanhPlace,
} from '../lib/binh-thanh-catalog';
import {
  BINH_THANH_MAP_ZONES,
  buildBinhThanhMapPoints,
  getBinhThanhZoneId,
  type BinhThanhZoneId,
} from '../lib/binh-thanh-map';
import { getBinhThanhCategoryPhoto } from '../lib/preview-media';

interface BinhThanhMapProps {
  /** Filtered or full Bình Thạnh places from the 127-place database */
  places: readonly BinhThanhPlace[];
  /** Optional controlled zone selection */
  activeZoneId?: BinhThanhZoneId | 'all';
  onZoneChange?: (zoneId: BinhThanhZoneId | 'all') => void;
  /** Optional default eatery slug to focus initially */
  defaultSelectedSlug?: string;
  /** Compact mode for single-vendor profile mini-map */
  compact?: boolean;
  /** Optional callback to open quick detail modal */
  onInspectPlace?: (place: BinhThanhPlace) => void;
}

export function BinhThanhMap({
  places,
  activeZoneId: controlledZoneId,
  onZoneChange,
  defaultSelectedSlug = 'demo-diem-mau-com-tam-d5',
  compact = false,
  onInspectPlace,
}: BinhThanhMapProps) {
  const [internalZoneId, setInternalZoneId] = useState<BinhThanhZoneId | 'all'>('all');
  const activeZoneId = controlledZoneId ?? internalZoneId;

  const setZone = (next: BinhThanhZoneId | 'all') => {
    if (onZoneChange) {
      onZoneChange(next);
    } else {
      setInternalZoneId(next);
    }
  };

  // Count per zone across the passed `places` (live synced with Explore filters!)
  const zoneCounts = useMemo(() => {
    const counts = new Map<BinhThanhZoneId, number>();
    for (const z of BINH_THANH_MAP_ZONES) counts.set(z.id, 0);
    for (const place of places) {
      const zId = getBinhThanhZoneId(place);
      counts.set(zId, (counts.get(zId) ?? 0) + 1);
    }
    return counts;
  }, [places]);

  const allPoints = useMemo(() => buildBinhThanhMapPoints(places), [places]);

  const visiblePoints = useMemo(
    () =>
      activeZoneId === 'all'
        ? allPoints
        : allPoints.filter((pt) => pt.zone.id === activeZoneId),
    [allPoints, activeZoneId]
  );

  const [selectedId, setSelectedId] = useState<string | null>(() => {
    const match = places.find((p) => p.slug === defaultSelectedSlug);
    return match?.id ?? places[0]?.id ?? null;
  });

  const selectedPoint = useMemo(() => {
    if (visiblePoints.length === 0) return null;
    const found = visiblePoints.find((pt) => pt.place.id === selectedId);
    if (found) return found;
    const bySlug = visiblePoints.find((pt) => pt.place.slug === defaultSelectedSlug);
    return bySlug ?? visiblePoints[0];
  }, [visiblePoints, selectedId, defaultSelectedSlug]);

  const activeZoneMeta = useMemo(
    () => BINH_THANH_MAP_ZONES.find((z) => z.id === activeZoneId) ?? null,
    [activeZoneId]
  );

  return (
    <div
      data-testid="binh-thanh-map"
      className="bg-[#161310] border border-[#F5ECE0]/14 rounded-2xl overflow-hidden shadow-[0_24px_56px_rgba(0,0,0,0.45)]"
    >
      {/* Top Status & Legend Bar */}
      <div className="px-4 sm:px-5 py-3.5 border-b border-[#F5ECE0]/10 flex flex-wrap items-center justify-between gap-3 bg-[#1B1713]">
        <div className="flex items-center gap-2 text-[13px] font-medium text-[#F5ECE0]">
          <Compass className="w-4 h-4 text-[#D89C42] shrink-0" aria-hidden="true" />
          <span>
            Sơ đồ minh họa tuyến đường Bình Thạnh (SVG){' '}
            <span className="text-[#D89C42] tabular-nums font-semibold">
              ({visiblePoints.length} quán ứng viên minh họa)
            </span>
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-[12px] text-[#C8BBA8]">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#F5ECE0] ring-2 ring-[#D89C42]/50 inline-block" />
            FTU Cơ sở II (D5)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#D89C42] inline-block" />
            Quán Must-try / Đang chọn
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-[#B49A78] inline-block" />
            Quán Bình Thạnh
          </span>
        </div>
      </div>

      {/* Interactive Zone Filter Bar (hidden in compact single-vendor profile mode) */}
      {!compact && (
        <div
          role="group"
          aria-label="Lọc theo cụm tuyến đường Bình Thạnh"
          className="px-4 sm:px-5 py-3 border-b border-[#F5ECE0]/10 bg-[#13100D] flex flex-wrap items-center gap-2"
        >
          <button
            type="button"
            aria-pressed={activeZoneId === 'all'}
            onClick={() => setZone('all')}
            className={`px-3.5 py-1.5 min-h-[36px] rounded-full text-[12px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              activeZoneId === 'all'
                ? 'bg-[#F5ECE0] text-[#0D0B09]'
                : 'border border-[#F5ECE0]/18 text-[#C8BBA8] hover:border-[#D89C42] hover:text-[#F5ECE0]'
            }`}
          >
            Toàn Bình Thạnh ({places.length})
          </button>

          {BINH_THANH_MAP_ZONES.map((zone) => {
            const count = zoneCounts.get(zone.id) ?? 0;
            const isSelected = activeZoneId === zone.id;
            return (
              <button
                key={zone.id}
                type="button"
                aria-pressed={isSelected}
                disabled={count === 0 && !isSelected}
                onClick={() => setZone(zone.id)}
                className={`px-3 py-1.5 min-h-[36px] rounded-full text-[12px] font-medium transition-colors whitespace-nowrap cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                  isSelected
                    ? 'bg-[#D89C42] text-[#0D0B09] font-semibold'
                    : 'border border-[#F5ECE0]/15 bg-[#191511] text-[#C8BBA8] hover:border-[#D89C42]/70 hover:text-[#F5ECE0]'
                }`}
              >
                {zone.shortLabel}{' '}
                <span className="tabular-nums opacity-85">({count})</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Interactive SVG Binh Thanh Street-Corridor Canvas */}
      <div className="relative bg-[#100D0A] p-3 sm:p-4">
        <svg
          viewBox="0 0 640 440"
          role="img"
          aria-label={`Bản đồ sơ đồ các tuyến đường Quận Bình Thạnh quanh FTU Cơ sở II hiển thị ${visiblePoints.length} quán ăn`}
          className={`w-full h-auto rounded-xl border border-[#F5ECE0]/10 bg-[#120F0B] ${
            compact ? 'max-h-[280px]' : ''
          }`}
        >
          <defs>
            <radialGradient id="ftuBeaconGlow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#D89C42" stopOpacity="0.28" />
              <stop offset="100%" stopColor="#D89C42" stopOpacity="0" />
            </radialGradient>
            <linearGradient id="saigonRiver" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#1B282C" stopOpacity="0.85" />
              <stop offset="100%" stopColor="#141F23" stopOpacity="0.95" />
            </linearGradient>
          </defs>

          {/* Subtle Urban Grid */}
          <g stroke="#F5ECE0" strokeOpacity="0.04" strokeWidth="1">
            <line x1="0" y1="110" x2="640" y2="110" />
            <line x1="0" y1="220" x2="640" y2="220" />
            <line x1="0" y1="330" x2="640" y2="330" />
            <line x1="160" y1="0" x2="160" y2="440" />
            <line x1="320" y1="0" x2="320" y2="440" />
            <line x1="480" y1="0" x2="480" y2="440" />
          </g>

          {/* Sông Sài Gòn & Kênh Thanh Đa (East) */}
          <path
            d="M 468,0 C 482,66 472,118 486,184 C 500,248 538,292 508,358 C 488,402 496,422 504,440 L 640,440 L 640,0 Z"
            fill="url(#saigonRiver)"
          />
          {/* Bán đảo Thanh Đa landmass */}
          <path
            d="M 498,86 C 538,68 594,88 616,136 C 632,174 612,232 562,248 C 516,262 494,218 492,164 C 490,124 484,96 498,86 Z"
            fill="#181511"
            stroke="#D89C42"
            strokeOpacity="0.22"
            strokeWidth="1.2"
          />
          {/* Kênh Nhiêu Lộc – Thị Nghè (South-West border) */}
          <path
            d="M 0,342 C 74,368 148,376 232,398 C 304,416 392,418 482,392"
            fill="none"
            stroke="#24383F"
            strokeWidth="12"
            strokeLinecap="round"
          />

          {/* Major Bình Thạnh Arterial Roads */}
          <g fill="none" strokeLinecap="round" strokeLinejoin="round">
            {/* Phạm Văn Đồng */}
            <path d="M 38,54 Q 210,36 456,64" stroke="#362E25" strokeWidth="5.5" />
            {/* Phan Văn Trị */}
            <path d="M 88,24 Q 176,92 316,120" stroke="#2D261F" strokeWidth="4" />
            {/* Lê Quang Định -> Bạch Đằng */}
            <path d="M 106,84 L 154,238 L 244,322 L 382,318" stroke="#322A22" strokeWidth="4.5" />
            {/* Đinh Bộ Lĩnh -> Xô Viết Nghệ Tĩnh */}
            <path d="M 326,64 L 318,194 L 392,262 L 434,360" stroke="#3D3328" strokeWidth="5.5" />
            {/* Nguyễn Xí -> Nơ Trang Long */}
            <path d="M 426,136 L 266,144 L 84,182" stroke="#2D261F" strokeWidth="3.8" />
            {/* Bùi Đình Túy */}
            <path d="M 322,190 L 182,196" stroke="#2B241E" strokeWidth="3.2" />
            {/* Đường D5 & Nguyễn Gia Trí (D2) right around FTU II */}
            <path d="M 318,224 L 414,224" stroke="#D89C42" strokeOpacity="0.48" strokeWidth="4" />
            <path d="M 366,184 L 376,274" stroke="#D89C42" strokeOpacity="0.38" strokeWidth="3.5" />
            {/* Điện Biên Phủ */}
            <path d="M 176,374 L 348,346 L 494,324" stroke="#3B3126" strokeWidth="5.5" />
            {/* Ung Văn Khiêm */}
            <path d="M 392,262 L 478,266" stroke="#322A22" strokeWidth="4" />
            {/* Bình Quới */}
            <path d="M 464,186 L 594,142" stroke="#342B22" strokeWidth="3.5" />
          </g>

          {/* Subtle Corridor Zone Halos (clickable to filter corridor) */}
          {BINH_THANH_MAP_ZONES.map((zone) => {
            const count = zoneCounts.get(zone.id) ?? 0;
            const isZoneActive = activeZoneId === zone.id;
            return (
              <g key={zone.id}>
                <ellipse
                  cx={zone.cx}
                  cy={zone.cy}
                  rx={zone.rx}
                  ry={zone.ry}
                  fill={isZoneActive ? '#D89C42' : '#F5ECE0'}
                  fillOpacity={isZoneActive ? 0.14 : count > 0 ? 0.035 : 0.01}
                  stroke={isZoneActive ? '#D89C42' : '#F5ECE0'}
                  strokeOpacity={isZoneActive ? 0.55 : 0.1}
                  strokeWidth={isZoneActive ? 1.5 : 1}
                  strokeDasharray={isZoneActive ? undefined : '3 4'}
                  className={compact ? undefined : 'cursor-pointer transition-opacity'}
                  onClick={() => {
                    if (!compact && count > 0) {
                      setZone(isZoneActive ? 'all' : zone.id);
                    }
                  }}
                />
              </g>
            );
          })}

          {/* Road & Waterway Labels */}
          <g fill="#9E9180" fontSize="9.5" fontWeight="600" letterSpacing="0.04em">
            <text x="155" y="42">PHẠM VĂN ĐỒNG</text>
            <text x="166" y="90">PHAN VĂN TRỊ</text>
            <text x="234" y="138">NGUYỄN XÍ · ĐINH BỘ LĨNH</text>
            <text x="58" y="176">LÊ QUANG ĐỊNH · NƠ TRANG LONG</text>
            <text x="82" y="346">VẠN KIẾP · BẠCH ĐẰNG · BÀ CHIỂU</text>
            <text x="310" y="378">ĐIỆN BIÊN PHỦ · NGÔ TẤT TỐ</text>
            <text x="394" y="294">XVNT · UNG VĂN KHIÊM</text>
            <text x="510" y="106" fill="#C9B9A3">THANH ĐA · BÌNH QUỚI</text>
            <text x="548" y="316" fill="#6F8B94" fontSize="9">SÔNG SÀI GÒN</text>
            <text x="330" y="212" fill="#D89C42" fontSize="9.5">ĐƯỜNG D5 · D2</text>
          </g>

          {/* FTU Cơ sở II Center Landmark (15 Đường D5) */}
          <g aria-label="Mốc trung tâm: Đại học Ngoại thương Cơ sở II (15 Đường D5)">
            <circle cx="348" cy="224" r="34" fill="url(#ftuBeaconGlow)" />
            <circle
              cx="348"
              cy="224"
              r="7.5"
              fill="#F5ECE0"
              stroke="#0D0B09"
              strokeWidth="2.5"
            />
            <rect
              x="306"
              y="234"
              width="86"
              height="18"
              rx="9"
              fill="#0D0B09"
              fillOpacity="0.88"
              stroke="#D89C42"
              strokeOpacity="0.65"
              strokeWidth="1"
            />
            <text
              x="349"
              y="246"
              textAnchor="middle"
              fill="#F5ECE0"
              fontSize="9"
              fontWeight="700"
            >
              FTU II · 15 D5
            </text>
          </g>

          {/* Render All Unselected Pins First, Then Selected Pin On Top */}
          {visiblePoints
            .filter((pt) => pt.place.id !== selectedPoint?.place.id)
            .map((pt) => {
              const isMustTry = Boolean(pt.place.mustTry);
              return (
                <g
                  key={pt.place.id}
                  role="button"
                  tabIndex={0}
                  aria-label={`Chọn ${pt.place.name} tại ${pt.place.address} (${pt.place.priceText})`}
                  onClick={() => setSelectedId(pt.place.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelectedId(pt.place.id);
                    }
                  }}
                  className="cursor-pointer focus:outline-none"
                >
                  <circle cx={pt.x} cy={pt.y} r="10" fill="transparent" />
                  <circle
                    cx={pt.x}
                    cy={pt.y}
                    r={isMustTry ? 5 : 4}
                    fill={isMustTry ? '#D89C42' : '#B49A78'}
                    fillOpacity={isMustTry ? 0.92 : 0.78}
                    stroke="#0D0B09"
                    strokeWidth="1.4"
                  />
                </g>
              );
            })}

          {/* Active Selected Pin Highlight */}
          {selectedPoint && (
            <g
              role="button"
              tabIndex={0}
              aria-label={`Đang chọn ${selectedPoint.place.name} — ${selectedPoint.place.address}`}
              className="cursor-pointer focus:outline-none"
            >
              <circle
                cx={selectedPoint.x}
                cy={selectedPoint.y}
                r="16"
                fill="#D89C42"
                fillOpacity="0.24"
              />
              <circle
                cx={selectedPoint.x}
                cy={selectedPoint.y}
                r="8.5"
                fill="#D89C42"
                stroke="#F5ECE0"
                strokeWidth="2.5"
              />
            </g>
          )}
        </svg>

        {activeZoneMeta && !compact && (
          <p className="mt-2.5 text-[12px] text-[#C8BBA8] flex flex-wrap items-center justify-between gap-2 px-1">
            <span>
              Khu vực đang xem:{' '}
              <strong className="text-[#D89C42]">{activeZoneMeta.label}</strong> ·{' '}
              {activeZoneMeta.distanceBand}
            </span>
            <button
              type="button"
              onClick={() => setZone('all')}
              className="text-[#D89C42] hover:text-[#F5ECE0] underline underline-offset-4 cursor-pointer"
            >
              Hiện toàn Bình Thạnh
            </button>
          </p>
        )}
      </div>

      {/* Selected Eatery Rich Preview Panel */}
      {selectedPoint ? (
        <div
          aria-live="polite"
          className="px-4 sm:px-5 py-4 bg-[#191511] border-t border-[#F5ECE0]/10 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <div className="flex items-start gap-3.5 min-w-0">
            <img
              src={getBinhThanhCategoryPhoto(selectedPoint.place.photoKey)}
              alt={`Ảnh minh họa nhóm món cho ${selectedPoint.place.name}`}
              referrerPolicy="no-referrer"
              className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl object-cover border border-[#F5ECE0]/15 shrink-0 bg-[#120F0C]"
            />
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] uppercase tracking-[0.14em] text-[#D89C42] font-semibold">
                <span>
                  {selectedPoint.place.categories
                    .map((c) => getCategoryLabelById(c))
                    .join(' · ')}
                </span>
                <span aria-hidden="true">·</span>
                <span>{selectedPoint.zone.shortLabel}</span>
              </div>

              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <h3 className="font-display-preview text-[20px] sm:text-[22px] font-medium text-[#F5ECE0] leading-tight">
                  {selectedPoint.place.name}
                </h3>
                <span className="text-[14px] font-semibold text-[#D89C42] tabular-nums whitespace-nowrap">
                  {selectedPoint.place.priceText}
                </span>
              </div>

              {selectedPoint.place.mustTry ? (
                <p className="text-[13px] text-[#E6DDD0] line-clamp-1">
                  <Sparkles className="w-3.5 h-3.5 text-[#D89C42] inline mr-1" aria-hidden="true" />
                  <strong className="text-[#D89C42] font-medium">Must-try:</strong>{' '}
                  {selectedPoint.place.mustTry}
                </p>
              ) : (
                <p className="text-[13px] text-[#C8BBA8] line-clamp-1">
                  <Utensils className="w-3.5 h-3.5 text-[#D89C42] inline mr-1" aria-hidden="true" />
                  {selectedPoint.place.mainDishes}
                </p>
              )}

              <p className="text-[12px] text-[#9E9180] flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <span className="inline-flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-[#D89C42] shrink-0" aria-hidden="true" />
                  {selectedPoint.place.address}
                </span>
                <span aria-hidden="true">·</span>
                <span>{getLocationTypeLabel(selectedPoint.place.locationType)}</span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1">
                  <Car className="w-3.5 h-3.5 text-[#9E9180] shrink-0" aria-hidden="true" />
                  Đỗ xe {selectedPoint.place.parking}
                </span>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap sm:flex-col items-stretch sm:items-end gap-2 shrink-0">
            <Link
              to={`/vendors/${selectedPoint.place.slug}`}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-[42px] rounded-full bg-[#F5ECE0] text-[#0D0B09] text-[13px] font-semibold hover:bg-[#D89C42] transition-colors whitespace-nowrap"
            >
              <span>Xem hồ sơ chi tiết</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </Link>
            {onInspectPlace && (
              <button
                type="button"
                onClick={() => onInspectPlace(selectedPoint.place)}
                className="inline-flex items-center justify-center px-3.5 py-1.5 min-h-[36px] rounded-full border border-[#F5ECE0]/20 text-[12px] font-medium text-[#C8BBA8] hover:border-[#D89C42] hover:text-[#F5ECE0] transition-colors whitespace-nowrap cursor-pointer"
              >
                Xem nhanh
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="px-5 py-5 bg-[#191511] border-t border-[#F5ECE0]/10 text-[13px] text-[#B4A796]">
          Không có quán ăn Bình Thạnh nào khớp bộ lọc hiện tại trên bản đồ. Hãy nới lỏng hoặc đặt lại bộ lọc để hiển thị lại toàn bộ danh bạ.
        </div>
      )}

      {/* Transparent D14 Footer */}
      <div className="px-4 sm:px-5 py-2.5 bg-[#110E0B] border-t border-[#F5ECE0]/8 text-[11px] text-[#9E9180] flex flex-wrap items-center justify-between gap-2">
        <span>
          Sơ đồ minh họa (SVG) cho {places.length} điểm trong danh bạ Bình Thạnh — không phải tọa độ GPS xác minh thực địa.
        </span>
        <span className="tabular-nums text-[#D89C42]">
          {BINH_THANH_MAP_ZONES.length} cụm tuyến đường quanh FTU II
        </span>
      </div>
    </div>
  );
}
