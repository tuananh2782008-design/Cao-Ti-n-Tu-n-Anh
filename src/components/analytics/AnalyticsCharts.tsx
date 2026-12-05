import { useState } from 'react';
import { HelpCircle, Info } from 'lucide-react';
import type { MetricDefinition } from '../../lib/analytics-metrics';

export function formatNullableMetric(
  value: number | string | null | undefined,
  suffix = '',
  decimals = 2
): string {
  if (value === null || value === undefined || value === '') return 'N/A';
  if (typeof value === 'string') return value;
  if (!Number.isFinite(value)) return 'N/A';
  const formatted = Number.isInteger(value)
    ? value.toLocaleString('vi-VN')
    : value.toLocaleString('vi-VN', {
        minimumFractionDigits: 0,
        maximumFractionDigits: decimals,
      });
  return `${formatted}${suffix}`;
}

export function KpiStatCard({
  label,
  value,
  sublabel,
  sampleSize,
  badge,
  tone = 'default',
  metricDef,
  testId,
}: {
  label: string;
  value: string;
  sublabel?: string;
  sampleSize?: string;
  badge?: string;
  tone?: 'default' | 'gold' | 'emerald' | 'warn' | 'muted';
  metricDef?: MetricDefinition;
  testId?: string;
}) {
  const [showTip, setShowTip] = useState(false);

  const valueColor =
    tone === 'gold'
      ? 'text-[#D89C42]'
      : tone === 'emerald'
      ? 'text-[#6EE7B7]'
      : tone === 'warn'
      ? 'text-[#F6AD55]'
      : tone === 'muted'
      ? 'text-[#9E9180]'
      : 'text-[#F5ECE0]';

  return (
    <div
      data-testid={testId}
      className="relative bg-[#161310] border border-[#F5ECE0]/12 rounded-xl p-4 flex flex-col justify-between gap-2 min-w-0"
    >
      <div className="flex items-start justify-between gap-2">
        <p className="text-[11.5px] font-semibold uppercase tracking-[0.08em] text-[#A89B89] leading-snug">
          {label}
        </p>
        <div className="flex items-center gap-1.5 shrink-0">
          {badge && (
            <span className="px-2 py-0.5 rounded bg-[#0D0B09] border border-[#D89C42]/35 text-[10px] font-mono text-[#D89C42]">
              {badge}
            </span>
          )}
          {metricDef && (
            <button
              type="button"
              onClick={() => setShowTip((v) => !v)}
              aria-label={`Xem định nghĩa chỉ số ${metricDef.id} ${metricDef.vietnameseLabel}`}
              aria-expanded={showTip}
              className="text-[#9E9180] hover:text-[#D89C42] transition-colors cursor-pointer"
            >
              <HelpCircle className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      <p className={`text-[24px] sm:text-[26px] font-bold tabular-nums leading-tight break-words ${valueColor}`}>
        {value}
      </p>

      {(sublabel || sampleSize) && (
        <div className="flex flex-wrap items-center justify-between gap-1 text-[11.5px] text-[#9E9180] pt-1 border-t border-[#F5ECE0]/8">
          {sublabel && <span className="truncate">{sublabel}</span>}
          {sampleSize && <span className="font-mono text-[#C8BBA8] shrink-0">{sampleSize}</span>}
        </div>
      )}

      {showTip && metricDef && (
        <div className="mt-1 p-3 rounded-lg bg-[#0D0B09] border border-[#D89C42]/45 text-[11.5px] text-[#E6DDD0] space-y-1 leading-relaxed">
          <p className="font-semibold text-[#D89C42]">
            {metricDef.id} · {metricDef.vietnameseLabel}
          </p>
          <p className="text-[11px] text-[#F5ECE0]">{metricDef.businessQuestion}</p>
          <p className="text-[#B4A796]">Tử số: {metricDef.numerator}</p>
          <p className="text-[#B4A796]">Mẫu số: {metricDef.denominator}</p>
          <p className="text-[#9E9180]">Giới hạn: {metricDef.knownLimitation}</p>
        </div>
      )}
    </div>
  );
}

export function HorizontalBarChart({
  title,
  subtitle,
  items,
  unit = '',
  barColor = '#D89C42',
  emptyText = 'Chưa có dữ liệu trong khoảng thời gian này.',
}: {
  title: string;
  subtitle?: string;
  items: Array<{ label: string; value: number; hint?: string }>;
  unit?: string;
  barColor?: string;
  emptyText?: string;
}) {
  const maxVal = Math.max(0, ...items.map((i) => i.value));

  return (
    <div className="bg-[#161310] border border-[#F5ECE0]/12 rounded-xl p-5 space-y-3.5">
      <div>
        <h3 className="text-[14px] font-bold text-[#F5ECE0]">{title}</h3>
        {subtitle && <p className="text-[12px] text-[#9E9180] mt-0.5">{subtitle}</p>}
      </div>

      {items.length === 0 || maxVal === 0 ? (
        <p className="text-[12.5px] text-[#8E8272] py-4 border border-dashed border-[#F5ECE0]/12 rounded-lg text-center">
          {emptyText}
        </p>
      ) : (
        <ul className="space-y-2.5">
          {items.map((item) => {
            const widthPct = maxVal > 0 ? Math.max(2, Math.round((item.value / maxVal) * 100)) : 0;
            return (
              <li key={item.label} className="space-y-1">
                <div className="flex items-baseline justify-between gap-2 text-[12px]">
                  <span className="text-[#E6DDD0] truncate" title={item.label}>
                    {item.label}
                  </span>
                  <span className="font-mono text-[#D89C42] tabular-nums shrink-0">
                    {formatNullableMetric(item.value, unit)}
                    {item.hint ? ` (${item.hint})` : ''}
                  </span>
                </div>
                <div className="h-2 rounded-full bg-[#0D0B09] overflow-hidden border border-[#F5ECE0]/8">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{ width: `${widthPct}%`, backgroundColor: barColor }}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export function FunnelChart({
  title,
  cohortUnit,
  cohortSize,
  steps,
  footnote,
}: {
  title: string;
  cohortUnit: string;
  cohortSize: number;
  steps: Array<{ id: string; label: string; count: number; rateFromStartPct: number | null }>;
  footnote?: string;
}) {
  return (
    <div className="bg-[#161310] border border-[#F5ECE0]/12 rounded-xl p-5 space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-[14px] font-bold text-[#F5ECE0]">{title}</h3>
        <span className="text-[11.5px] font-mono text-[#D89C42]">
          Cohort: n = {cohortSize} ({cohortUnit})
        </span>
      </div>

      {cohortSize === 0 ? (
        <p className="text-[12.5px] text-[#8E8272] py-5 border border-dashed border-[#F5ECE0]/12 rounded-lg text-center">
          Chưa có phiên nào trong tập cohort này (tỷ lệ chuyển đổi = N/A).
        </p>
      ) : (
        <ol className="space-y-2.5">
          {steps.map((step, idx) => {
            const pct = step.rateFromStartPct ?? 0;
            const prevCount = idx > 0 ? steps[idx - 1].count : step.count;
            const stepDropPct =
              idx > 0 && prevCount > 0
                ? Math.round(((prevCount - step.count) / prevCount) * 100)
                : null;
            return (
              <li key={step.id} className="space-y-1">
                <div className="flex flex-wrap items-baseline justify-between gap-2 text-[12px]">
                  <span className="text-[#E6DDD0]">
                    <span className="font-mono text-[#D89C42] mr-1.5">0{idx + 1}.</span>
                    {step.label}
                  </span>
                  <span className="font-mono tabular-nums text-[#F5ECE0]">
                    {step.count} ·{' '}
                    <strong className="text-[#D89C42]">
                      {step.rateFromStartPct !== null ? `${step.rateFromStartPct}%` : 'N/A'}
                    </strong>
                    {stepDropPct !== null && stepDropPct > 0 && (
                      <span className="text-[#9E9180] ml-1.5">(-{stepDropPct}%)</span>
                    )}
                  </span>
                </div>
                <div className="h-2.5 rounded-full bg-[#0D0B09] overflow-hidden border border-[#F5ECE0]/8">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#D89C42] to-[#E6B86A]"
                    style={{ width: `${Math.max(step.count > 0 ? 3 : 0, Math.min(100, pct))}%` }}
                  />
                </div>
              </li>
            );
          })}
        </ol>
      )}

      {footnote && (
        <p className="text-[11.5px] text-[#9E9180] flex items-start gap-1.5 pt-2 border-t border-[#F5ECE0]/8">
          <Info className="w-3.5 h-3.5 text-[#D89C42] shrink-0 mt-0.5" aria-hidden="true" />
          <span>{footnote}</span>
        </p>
      )}
    </div>
  );
}

export function DailySeriesSvgChart({
  title,
  series,
}: {
  title: string;
  series: Array<{ date: string; sessions: number; impressions: number; directions: number; searches: number }>;
}) {
  if (series.length === 0) {
    return (
      <div className="bg-[#161310] border border-[#F5ECE0]/12 rounded-xl p-5 space-y-2">
        <h3 className="text-[14px] font-bold text-[#F5ECE0]">{title}</h3>
        <p className="text-[12.5px] text-[#8E8272] py-6 border border-dashed border-[#F5ECE0]/12 rounded-lg text-center">
          Chưa có chuỗi thời gian theo ngày trong bộ lọc hiện tại.
        </p>
      </div>
    );
  }

  const maxY = Math.max(
    1,
    ...series.flatMap((d) => [d.sessions, d.impressions, d.directions + d.searches])
  );
  const svgW = 640;
  const svgH = 170;
  const padL = 34;
  const padB = 26;
  const plotW = svgW - padL - 12;
  const plotH = svgH - padB - 14;
  const groupW = plotW / Math.max(1, series.length);

  return (
    <div className="bg-[#161310] border border-[#F5ECE0]/12 rounded-xl p-5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-[14px] font-bold text-[#F5ECE0]">{title}</h3>
        <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#C8BBA8]">
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-sm bg-[#D89C42]" /> Phiên khám phá
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-sm bg-[#3FA370]" /> Actual Impressions (D11)
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-sm bg-[#63B3ED]" /> Điều hướng / Tìm Maps
          </span>
        </div>
      </div>

      <div className="w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${svgW} ${svgH}`}
          className="w-full min-w-[320px] h-auto"
          role="img"
          aria-label={title}
        >
          {[0, 0.5, 1].map((ratio) => {
            const y = 14 + plotH * (1 - ratio);
            return (
              <g key={ratio}>
                <line
                  x1={padL}
                  x2={svgW - 12}
                  y1={y}
                  y2={y}
                  stroke="rgba(245,236,224,0.1)"
                  strokeDasharray="3 3"
                />
                <text
                  x={padL - 6}
                  y={y + 4}
                  textAnchor="end"
                  fill="#9E9180"
                  fontSize="10"
                  fontFamily="monospace"
                >
                  {Math.round(maxY * ratio)}
                </text>
              </g>
            );
          })}

          {series.map((d, i) => {
            const baseX = padL + i * groupW + Math.max(2, groupW * 0.12);
            const barW = Math.max(4, Math.min(18, (groupW * 0.72) / 3));
            const hSess = (d.sessions / maxY) * plotH;
            const hImp = (d.impressions / maxY) * plotH;
            const hNav = ((d.directions + d.searches) / maxY) * plotH;
            const baselineY = 14 + plotH;

            return (
              <g key={d.date}>
                <rect
                  x={baseX}
                  y={baselineY - hSess}
                  width={barW}
                  height={Math.max(1, hSess)}
                  rx={2}
                  fill="#D89C42"
                />
                <rect
                  x={baseX + barW + 2}
                  y={baselineY - hImp}
                  width={barW}
                  height={Math.max(1, hImp)}
                  rx={2}
                  fill="#3FA370"
                />
                <rect
                  x={baseX + (barW + 2) * 2}
                  y={baselineY - hNav}
                  width={barW}
                  height={Math.max(1, hNav)}
                  rx={2}
                  fill="#63B3ED"
                />
                <text
                  x={baseX + barW * 1.5}
                  y={svgH - 6}
                  textAnchor="middle"
                  fill="#9E9180"
                  fontSize="10"
                  fontFamily="monospace"
                >
                  {d.date.slice(5)}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}

export function ComparisonGroupedBars({
  title,
  subtitle,
  badgeText = 'Dữ liệu mô phỏng (E1)',
  rows,
  unit = '',
  maxOverride,
}: {
  title: string;
  subtitle?: string;
  badgeText?: string;
  rows: Array<{
    label: string;
    baselineA: number | null;
    fairB: number | null;
    sensitivity?: number | null;
    labelA?: string;
    labelB?: string;
    unit?: string;
  }>;
  unit?: string;
  maxOverride?: number;
}) {
  const allVals = rows
    .flatMap((r) => [r.baselineA ?? 0, r.fairB ?? 0, r.sensitivity ?? 0])
    .filter((n) => Number.isFinite(n));
  const maxVal = maxOverride ?? Math.max(1, ...allVals);

  return (
    <div className="bg-[#161310] border border-[#F5ECE0]/12 rounded-xl p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h4 className="text-[14px] font-bold text-[#F5ECE0]">{title}</h4>
          {subtitle && <p className="text-[12px] text-[#9E9180] mt-0.5">{subtitle}</p>}
        </div>
        <span className="px-2.5 py-0.5 rounded bg-[#2B2110] border border-[#D89C42]/45 text-[10.5px] font-semibold text-[#F6D38E]">
          {badgeText}
        </span>
      </div>

      <div className="space-y-3.5">
        {rows.map((row) => {
          const rowUnit = row.unit ?? unit;
          return (
            <div key={row.label} className="space-y-1.5">
              <p className="text-[12.5px] font-semibold text-[#E6DDD0]">{row.label}</p>
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-[11.5px]">
                  <span className="w-32 sm:w-40 text-[#9E9180] truncate shrink-0">
                    {row.labelA ?? 'Baseline A (Relevance)'}
                  </span>
                  <div className="flex-1 h-2.5 rounded-full bg-[#0D0B09] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#8E8272]"
                      style={{
                        width: `${
                          row.baselineA !== null
                            ? Math.max(2, Math.min(100, (row.baselineA / maxVal) * 100))
                            : 0
                        }%`,
                      }}
                    />
                  </div>
                  <span className="w-20 text-right font-mono tabular-nums text-[#C8BBA8] shrink-0">
                    {formatNullableMetric(row.baselineA, rowUnit)}
                  </span>
                </div>

                {row.sensitivity !== undefined && (
                  <div className="flex items-center gap-2 text-[11.5px]">
                    <span className="w-32 sm:w-40 text-[#9E9180] truncate shrink-0">
                      Sensitivity (Rand Tie)
                    </span>
                    <div className="flex-1 h-2.5 rounded-full bg-[#0D0B09] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#63B3ED]/80"
                        style={{
                          width: `${
                            row.sensitivity !== null
                              ? Math.max(2, Math.min(100, (row.sensitivity / maxVal) * 100))
                              : 0
                          }%`,
                        }}
                      />
                    </div>
                    <span className="w-20 text-right font-mono tabular-nums text-[#90CDF4] shrink-0">
                      {formatNullableMetric(row.sensitivity, rowUnit)}
                    </span>
                  </div>
                )}

                <div className="flex items-center gap-2 text-[11.5px]">
                  <span className="w-32 sm:w-40 text-[#D89C42] font-semibold truncate shrink-0">
                    {row.labelB ?? 'Fair Discovery B (V3.0)'}
                  </span>
                  <div className="flex-1 h-2.5 rounded-full bg-[#0D0B09] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#D89C42]"
                      style={{
                        width: `${
                          row.fairB !== null
                            ? Math.max(2, Math.min(100, (row.fairB / maxVal) * 100))
                            : 0
                        }%`,
                      }}
                    />
                  </div>
                  <span className="w-20 text-right font-mono font-semibold tabular-nums text-[#D89C42] shrink-0">
                    {formatNullableMetric(row.fairB, rowUnit)}
                  </span>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
