import { useEffect, useRef, type ReactNode } from 'react';
import type { DiscoveryMode } from '../lib/fair-discovery';
import {
  getDemoBrowserExposureProvider,
  IMPRESSION_MIN_DWELL_MS,
  IMPRESSION_MIN_VISIBILITY_RATIO,
  type ExposureDataProvider,
} from '../lib/exposure-manager';
import { trackAnalyticsEvent } from '../lib/analytics-client';
import { useInternalPreview } from '../lib/internal-preview-context';

interface ImpressionTrackerProps {
  sessionId: string;
  mode: DiscoveryMode;
  vendorId: string;
  rank?: number;
  relevanceScore?: number;
  exposureProvider?: ExposureDataProvider;
  as?: 'li' | 'div';
  className?: string;
  testId?: string;
  children: ReactNode;
}

/**
 * Headless viewport visibility tracker enforcing V3.0 D11 & Phase 6 Section 14:
 * - Records 'presented' once when mounted into DOM (does NOT increment impression I).
 * - Records 'impression' (I) ONLY when >= 50% of the card stays continuously visible
 *   for >= 1000ms while document.visibilityState === 'visible' (resets timer on leave or tab hide).
 * - Strictly idempotent per (sessionId, mode, vendorId) — safe across re-renders, reload, and Back.
 */
export function ImpressionTracker({
  sessionId,
  mode,
  vendorId,
  rank,
  relevanceScore,
  exposureProvider,
  as = 'div',
  className,
  testId,
  children,
}: ImpressionTrackerProps) {
  const { isInternalPreview, adminToken } = useInternalPreview();
  const containerRef = useRef<HTMLElement | null>(null);
  const dwellTimerRef = useRef<number | null>(null);
  const latestRatioRef = useRef<number>(0);
  const isIntersectingEnoughRef = useRef<boolean>(false);
  const dispatchedRef = useRef<boolean>(false);

  useEffect(() => {
    dispatchedRef.current = false;
    const provider = exposureProvider ?? getDemoBrowserExposureProvider();
    const catalogMode = isInternalPreview ? 'internal_preview' : 'public_demo';
    const discoveryMethod = mode === 'surprise' ? 'surprise_me' : 'food_session';

    provider.recordEvent({
      sessionId,
      mode,
      vendorId,
      type: 'presented',
      rank,
      relevanceScore,
    });

    const node = containerRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') {
      return;
    }

    const clearTimer = () => {
      if (dwellTimerRef.current !== null) {
        window.clearTimeout(dwellTimerRef.current);
        dwellTimerRef.current = null;
      }
    };

    const startTimerIfEligible = () => {
      if (dispatchedRef.current) return;
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') {
        clearTimer();
        return;
      }
      if (!isIntersectingEnoughRef.current) {
        clearTimer();
        return;
      }
      if (dwellTimerRef.current === null) {
        dwellTimerRef.current = window.setTimeout(() => {
          dwellTimerRef.current = null;
          if (
            dispatchedRef.current ||
            !isIntersectingEnoughRef.current ||
            (typeof document !== 'undefined' && document.visibilityState !== 'visible')
          ) {
            return;
          }
          dispatchedRef.current = true;
          const qualifiedRatio = Math.max(
            IMPRESSION_MIN_VISIBILITY_RATIO,
            latestRatioRef.current
          );
          provider.recordEvent({
            sessionId,
            mode,
            vendorId,
            type: 'impression',
            visibilityRatio: qualifiedRatio,
            dwellMs: IMPRESSION_MIN_DWELL_MS,
            rank,
            relevanceScore,
          });
          void trackAnalyticsEvent({
            eventType: mode === 'surprise' ? 'surprise_impression' : 'recommendation_impression',
            catalogMode,
            discoveryMethod,
            sessionId,
            recommendationId: `${sessionId}:rec:${vendorId}`,
            vendorId,
            idempotencyKey: `${catalogMode}:${sessionId}:${mode}:imp:${vendorId}`,
            metadata: {
              visibility_ratio: Math.round(qualifiedRatio * 1000) / 1000,
              dwell_ms: IMPRESSION_MIN_DWELL_MS,
              tab_active: true,
              ...(mode === 'surprise'
                ? { reveal_number: rank ?? 1 }
                : { rank: rank ?? 1, relevance_score: relevanceScore ?? 0 }),
            },
            adminToken: isInternalPreview ? adminToken : null,
          });
        }, IMPRESSION_MIN_DWELL_MS);
      }
    };

    const onVisibilityChange = () => {
      if (document.visibilityState !== 'visible') {
        clearTimer();
      } else {
        startTimerIfEligible();
      }
    };

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        latestRatioRef.current = entry.intersectionRatio;
        isIntersectingEnoughRef.current =
          entry.isIntersecting &&
          entry.intersectionRatio >= IMPRESSION_MIN_VISIBILITY_RATIO;

        if (isIntersectingEnoughRef.current) {
          startTimerIfEligible();
        } else {
          clearTimer();
        }
      },
      { threshold: [0, IMPRESSION_MIN_VISIBILITY_RATIO, 0.75, 1] }
    );

    observer.observe(node);
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      clearTimer();
      observer.disconnect();
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [adminToken, exposureProvider, isInternalPreview, mode, rank, relevanceScore, sessionId, vendorId]);

  if (as === 'li') {
    return (
      <li
        ref={(el) => {
          containerRef.current = el;
        }}
        data-testid={testId}
        className={className}
      >
        {children}
      </li>
    );
  }

  return (
    <div
      ref={(el) => {
        containerRef.current = el;
      }}
      data-testid={testId}
      className={className}
    >
      {children}
    </div>
  );
}
