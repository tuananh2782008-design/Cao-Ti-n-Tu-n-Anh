/**
 * Bespoke GÓC ĂN NGON Saigon Geometric Tile System (Gạch bông / Bông gió Sài Gòn).
 *
 * Original vector motifs crafted for the Contemporary Saigon Graphic Branding identity
 * (deep forest #093B2C, golden ochre #D89C42, ivory cream #F7EFDC) inspired by Saigon
 * breeze-block geometry and traditional four-petal floor tiles.
 */

interface SaigonStarMarkProps {
  className?: string;
  color?: string;
}

/** Single crisp 4-petal Saigon breeze-block emblem (used as a restrained graphic anchor). */
export function SaigonStarMark({
  className = 'w-7 h-7',
  color = '#D89C42',
}: SaigonStarMarkProps) {
  return (
    <svg
      viewBox="0 0 40 40"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <path
        d="M20 20 C20 11 12 4 4 4 C4 12 11 20 20 20 Z"
        fill={color}
      />
      <path
        d="M20 20 C20 11 28 4 36 4 C36 12 29 20 20 20 Z"
        fill={color}
      />
      <path
        d="M20 20 C20 29 12 36 4 36 C4 28 11 20 20 20 Z"
        fill={color}
      />
      <path
        d="M20 20 C20 29 28 36 36 36 C36 28 29 20 20 20 Z"
        fill={color}
      />
    </svg>
  );
}

interface SaigonTileBlockProps {
  className?: string;
  tileColor?: string;
  bgColor?: string;
  columns?: number;
  rows?: number;
}

/**
 * Modular Saigon geometric tile grid (alternating 4-petal tile, quarter-arch citrus wedge,
 * and breeze-block diamond cut) — crisp flat graphic branding without noise or clutter.
 */
export function SaigonTileBlock({
  className = 'w-36 h-24',
  tileColor = '#D89C42',
  bgColor = '#093B2C',
  columns = 3,
  rows = 2,
}: SaigonTileBlockProps) {
  const tileSize = 48;
  const width = columns * tileSize;
  const height = rows * tileSize;

  const cells: Array<{ col: number; row: number; variant: number }> = [];
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < columns; col++) {
      cells.push({ col, row, variant: (row * 3 + col) % 4 });
    }
  }

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      fill="none"
      aria-hidden="true"
      className={className}
    >
      {cells.map(({ col, row, variant }) => {
        const x = col * tileSize;
        const y = row * tileSize;
        return (
          <g key={`${col}-${row}`} transform={`translate(${x}, ${y})`}>
            {variant === 0 && (
              <>
                <rect width="48" height="48" fill={tileColor} />
                <circle cx="24" cy="24" r="14" fill={bgColor} />
                <path
                  d="M24 12 L28 24 L24 36 L20 24 Z"
                  fill={tileColor}
                />
                <path
                  d="M12 24 L24 20 L36 24 L24 28 Z"
                  fill={tileColor}
                />
              </>
            )}
            {variant === 1 && (
              <>
                <path d="M0 0 H48 V48 H0 Z" fill={bgColor} />
                <path d="M0 0 A24 24 0 0 1 24 24 L0 24 Z" fill={tileColor} />
                <path d="M48 0 A24 24 0 0 0 24 24 L48 24 Z" fill={tileColor} />
                <path d="M0 48 A24 24 0 0 0 24 24 L0 24 Z" fill={tileColor} />
                <path d="M48 48 A24 24 0 0 1 24 24 L48 24 Z" fill={tileColor} />
                <circle cx="24" cy="24" r="5" fill={bgColor} />
              </>
            )}
            {variant === 2 && (
              <>
                <rect width="48" height="48" fill={bgColor} />
                <path d="M0 0 H48 V48 A48 48 0 0 1 0 0 Z" fill={tileColor} />
                <path d="M18 8 L38 8 L38 28 A20 20 0 0 1 18 8 Z" fill={bgColor} />
                <path d="M24 12 L34 12 L34 22 A10 10 0 0 1 24 12 Z" fill={tileColor} />
              </>
            )}
            {variant === 3 && (
              <>
                <rect width="48" height="48" fill={tileColor} />
                <path d="M24 0 A24 24 0 0 1 48 24 H24 V0 Z" fill={bgColor} />
                <path d="M24 48 A24 24 0 0 1 0 24 H24 V48 Z" fill={bgColor} />
                <circle cx="14" cy="14" r="4.5" fill={bgColor} />
                <circle cx="34" cy="34" r="4.5" fill={bgColor} />
              </>
            )}
          </g>
        );
      })}
    </svg>
  );
}

interface SaigonTileSeamProps {
  orientation?: 'vertical' | 'horizontal';
  className?: string;
  tileColor?: string;
  bgColor?: string;
  count?: number;
}

/**
 * Crisp repeating geometric Saigon motif strip used along architectural seams
 * (vertical seam between Hero branding panel & photography; horizontal seam on mobile).
 */
export function SaigonTileSeam({
  orientation = 'vertical',
  className = '',
  tileColor = '#D89C42',
  bgColor = '#093B2C',
  count = 10,
}: SaigonTileSeamProps) {
  const unit = 32;
  const isVertical = orientation === 'vertical';
  const width = isVertical ? unit : count * unit;
  const height = isVertical ? count * unit : unit;

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="xMidYMid slice"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <rect width={width} height={height} fill={bgColor} />
      {Array.from({ length: count }).map((_, index) => {
        const tx = isVertical ? 0 : index * unit;
        const ty = isVertical ? index * unit : 0;
        const mode = index % 3;
        return (
          <g key={index} transform={`translate(${tx}, ${ty})`}>
            {mode === 0 && (
              <>
                <path d="M16 3 L29 16 L16 29 L3 16 Z" fill={tileColor} />
                <circle cx="16" cy="16" r="5" fill={bgColor} />
              </>
            )}
            {mode === 1 && (
              <>
                <path d="M4 4 C12 4 16 10 16 16 C16 10 20 4 28 4 C28 12 22 16 16 16 C22 16 28 20 28 28 C20 28 16 22 16 16 C16 22 12 28 4 28 C4 20 10 16 16 16 C10 16 4 12 4 4 Z" fill={tileColor} />
              </>
            )}
            {mode === 2 && (
              <>
                <path d="M3 16 A13 13 0 0 1 29 16 Z" fill={tileColor} />
                <path d="M8 18 H24 A8 8 0 0 1 8 18 Z" fill={tileColor} />
                <circle cx="16" cy="11" r="3" fill={bgColor} />
              </>
            )}
          </g>
        );
      })}
    </svg>
  );
}
