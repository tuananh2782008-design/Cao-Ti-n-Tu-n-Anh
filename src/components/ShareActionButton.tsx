import { useState } from 'react';
import { Check, Share2 } from 'lucide-react';
import { buildAbsoluteShareUrl } from '../lib/share-deeplink';

interface ShareActionButtonProps {
  /** Relative path with optional query string (e.g. '/explore?cat=com&cheap=1') */
  path: string;
  /** Title passed to Web Share API if supported */
  shareTitle: string;
  /** Short descriptive text for Web Share API */
  shareText?: string;
  /** Visible button label */
  label?: string;
  /** Optional custom aria-label for uniqueness on list pages */
  ariaLabel?: string;
  /** Visual variant matching the dark editorial surface */
  variant?: 'outline' | 'subtle' | 'gold';
  className?: string;
}

export function ShareActionButton({
  path,
  shareTitle,
  shareText,
  label = 'Chia sẻ',
  ariaLabel,
  variant = 'outline',
  className = '',
}: ShareActionButtonProps) {
  const [status, setStatus] = useState<'idle' | 'copied' | 'shared'>('idle');

  const handleShare = async () => {
    const fullUrl = buildAbsoluteShareUrl(path);

    // Prefer native Web Share API on mobile devices when available
    if (
      typeof navigator !== 'undefined' &&
      typeof navigator.share === 'function' &&
      /Mobi|Android|iPhone/i.test(navigator.userAgent)
    ) {
      try {
        await navigator.share({
          title: shareTitle,
          text: shareText,
          url: fullUrl,
        });
        setStatus('shared');
        window.setTimeout(() => setStatus('idle'), 2400);
        return;
      } catch {
        // User dismissed or share unavailable; fall back to clipboard copy
      }
    }

    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(fullUrl);
      } else if (typeof document !== 'undefined') {
        const input = document.createElement('input');
        input.value = fullUrl;
        input.setAttribute('readonly', '');
        input.style.position = 'fixed';
        input.style.opacity = '0';
        document.body.appendChild(input);
        input.select();
        document.execCommand('copy');
        document.body.removeChild(input);
      }
      setStatus('copied');
      window.setTimeout(() => setStatus('idle'), 2400);
    } catch {
      setStatus('copied');
      window.setTimeout(() => setStatus('idle'), 2400);
    }
  };

  const baseStyles =
    variant === 'gold'
      ? 'border border-[#D89C42]/60 bg-[#D89C42]/12 text-[#D89C42] hover:bg-[#D89C42] hover:text-[#0D0B09]'
      : variant === 'subtle'
      ? 'border border-[#F5ECE0]/15 bg-[#161310] text-[#C8BBA8] hover:border-[#D89C42] hover:text-[#D89C42]'
      : 'border border-[#F5ECE0]/25 bg-[#161310] text-[#F5ECE0] hover:border-[#D89C42] hover:text-[#D89C42]';

  return (
    <button
      type="button"
      onClick={handleShare}
      aria-label={ariaLabel ?? label}
      aria-live="polite"
      className={`inline-flex items-center justify-center gap-1.5 px-4 py-2 min-h-[42px] rounded-full text-[13px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
        status !== 'idle'
          ? 'border border-[#D89C42] bg-[#D89C42] text-[#0D0B09]'
          : baseStyles
      } ${className}`}
    >
      {status !== 'idle' ? (
        <>
          <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>{status === 'shared' ? 'Đã chia sẻ' : 'Đã sao chép liên kết'}</span>
        </>
      ) : (
        <>
          <Share2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>{label}</span>
        </>
      )}
    </button>
  );
}
