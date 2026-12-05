import { useEffect, useRef, useState, type ReactNode } from 'react';

interface RevealOnScrollProps {
  children: ReactNode;
  className?: string;
  /** Optional stagger delay in ms (recommended 90-120ms per ANIMATION_SPEC.json) */
  delayMs?: number;
  /** Visual role: 'heading' (600ms, 18px) | 'media' (650ms, 14px) | 'block' (600ms, 16px) */
  variant?: 'heading' | 'media' | 'block';
  /** IntersectionObserver threshold (default 0.15 per M05) */
  threshold?: number;
}

let jsMotionInitialized = false;

function ensureMotionJsClass() {
  if (typeof document === 'undefined' || jsMotionInitialized) return;
  jsMotionInitialized = true;
  document.documentElement.classList.add('motion-js-ready');
}

/**
 * Progressive-enhancement one-time editorial reveal (M05, M07, M08, M09).
 *
 * Guarantees:
 * - Zero stuck opacity-0 if JS is disabled or IntersectionObserver is unsupported (MOT06).
 * - Immediate visible state under prefers-reduced-motion: reduce (MOT05).
 * - Reveals at most once per mount; scrolling back up never hides content (MOT03, MOT04).
 */
export function RevealOnScroll({
  children,
  className = '',
  delayMs = 0,
  variant = 'block',
  threshold = 0.15,
}: RevealOnScrollProps) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    ensureMotionJsClass();

    if (
      typeof window === 'undefined' ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
      typeof IntersectionObserver === 'undefined'
    ) {
      setVisible(true);
      return;
    }

    const node = ref.current;
    if (!node) {
      setVisible(true);
      return;
    }

    // Elements already in or above viewport on initial load reveal promptly
    const rect = node.getBoundingClientRect();
    if (rect.top < window.innerHeight * 0.92) {
      setVisible(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setVisible(true);
            observer.disconnect();
            break;
          }
        }
      },
      {
        threshold,
        rootMargin: '0px 0px -32px 0px',
      }
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [threshold]);

  const variantClass =
    variant === 'media'
      ? 'motion-reveal-media'
      : variant === 'heading'
        ? 'motion-reveal-heading'
        : 'motion-reveal-block';

  return (
    <div
      ref={ref}
      style={delayMs > 0 ? { transitionDelay: `${delayMs}ms` } : undefined}
      className={`motion-reveal ${variantClass} ${visible ? 'is-visible' : ''} ${className}`}
    >
      {children}
    </div>
  );
}
