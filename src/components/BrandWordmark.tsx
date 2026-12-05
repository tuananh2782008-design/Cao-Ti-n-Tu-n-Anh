interface BrandWordmarkProps {
  /** 'dark' renders warm cream on dark obsidian surfaces; 'light' renders deep ink on ivory surfaces */
  variant?: 'light' | 'dark';
  size?: 'sm' | 'md';
}

/**
 * Editorial Brand Wordmark for GÓC ĂN NGON.
 * Refined serif lockup matching the dark editorial design direction while keeping a single-line Top Bar signature.
 */
export function BrandWordmark({ variant = 'dark', size = 'md' }: BrandWordmarkProps) {
  const isDark = variant === 'dark';
  const textColor = isDark ? 'text-[#F5ECE0]' : 'text-[#093B2C]';
  const accentStroke = isDark ? '#D89C42' : '#934B2B';
  const textSize = size === 'sm' ? 'text-[19px]' : 'text-[21px]';

  return (
    <span className="inline-flex items-center gap-2.5 select-none whitespace-nowrap shrink-0">
      <svg
        viewBox="0 0 28 28"
        aria-hidden="true"
        className="w-6 h-6 shrink-0"
      >
        <circle
          cx="14"
          cy="14"
          r="12.25"
          fill="none"
          stroke={accentStroke}
          strokeWidth="1.25"
          opacity="0.9"
        />
        <path
          d="M14 6.8 L21.2 16.4 Q14 18.6 6.8 16.4 Z"
          fill={accentStroke}
        />
        <path
          d="M9.4 19.8 Q14 21.6 18.6 19.8"
          fill="none"
          stroke={accentStroke}
          strokeWidth="1.4"
          strokeLinecap="round"
        />
      </svg>
      <span
        className={`font-display-preview ${textSize} font-semibold tracking-[-0.01em] leading-none ${textColor}`}
      >
        Góc Ăn <em className="italic font-normal text-[#D89C42]">Ngon</em>
      </span>
    </span>
  );
}
