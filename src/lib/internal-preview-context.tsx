import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  adminApi,
  type AdminUserProfile,
  type InternalPreviewModeStatus,
} from './admin-api-client';
import type { BinhThanhPlace } from './binh-thanh-catalog';
import { clearBtFoodSession, saveBtSurpriseSession } from './binh-thanh-map';
import {
  getDemoBrowserExposureProvider,
  getInternalPreviewExposureProvider,
  resetInternalPreviewExposureProvider,
  type ExposureDataProvider,
} from './exposure-manager';
import { clearMapSessionState } from './map-data-policy';
import {
  getPublicCatalogPlaceBySlugSync,
  getPublicCatalogPlacesSync,
} from './public-catalog-provider';

import type { LocationCoverageSummary } from './location-enrichment-types';

export const INTERNAL_PREVIEW_BANNER_TEXT =
  'Chế độ xem nội bộ — Thông tin hàng quán đang được xác minh.';

export type ExperienceMode = 'public_demo' | 'internal_preview';

export interface InternalPreviewContextValue {
  adminToken: string | null;
  adminUser: AdminUserProfile | null;
  activeMode: ExperienceMode;
  isInternalPreview: boolean;
  bannerText: string;
  previewCandidates: readonly BinhThanhPlace[];
  locationCoverageSummary: LocationCoverageSummary | null;
  previewStatus: InternalPreviewModeStatus | null;
  switchingMode: boolean;
  previewError: string | null;
  setAdminSession: (token: string, user: AdminUserProfile) => void;
  toggleInternalPreview: (enabled: boolean) => Promise<boolean>;
  refreshPreviewStatus: () => Promise<void>;
  refreshPreviewCandidates: () => Promise<void>;
  logoutAdmin: () => Promise<void>;
}

const InternalPreviewContext = createContext<InternalPreviewContextValue | null>(null);

function resetAllClientSessionArtifacts() {
  clearBtFoodSession();
  saveBtSurpriseSession(null);
  clearMapSessionState();
  resetInternalPreviewExposureProvider();
}

export function InternalPreviewProvider({ children }: { children: ReactNode }) {
  // Security rule: Bearer token and 127 Candidate DB live strictly in React memory (NEVER localStorage/sessionStorage)
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [adminUser, setAdminUser] = useState<AdminUserProfile | null>(null);
  const [activeMode, setActiveMode] = useState<ExperienceMode>('public_demo');
  const [previewCandidates, setPreviewCandidates] = useState<readonly BinhThanhPlace[]>([]);
  const [locationCoverageSummary, setLocationCoverageSummary] =
    useState<LocationCoverageSummary | null>(null);
  const [previewStatus, setPreviewStatus] = useState<InternalPreviewModeStatus | null>(null);
  const [switchingMode, setSwitchingMode] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);

  // Guard against stale in-flight requests when switching modes or logging out rapidly
  const abortControllerRef = useRef<AbortController | null>(null);
  const requestSeqRef = useRef(0);

  const cancelInFlightRequests = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    requestSeqRef.current += 1;
  }, []);

  const clearPreviewState = useCallback(() => {
    cancelInFlightRequests();
    setActiveMode('public_demo');
    setPreviewCandidates([]);
    setLocationCoverageSummary(null);
    setPreviewStatus(null);
    setPreviewError(null);
    resetAllClientSessionArtifacts();
  }, [cancelInFlightRequests]);

  const refreshPreviewStatus = useCallback(async () => {
    if (!adminToken) {
      clearPreviewState();
      return;
    }
    cancelInFlightRequests();
    const seq = requestSeqRef.current;
    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      const status = await adminApi.getInternalPreviewMode(adminToken, controller.signal);
      if (seq !== requestSeqRef.current) return;
      setPreviewStatus(status);
      if (status.enabled) {
        const res = await adminApi.getInternalPreviewVendors(adminToken, controller.signal);
        if (seq !== requestSeqRef.current) return;
        setPreviewCandidates(res.vendors);
        setLocationCoverageSummary(res.locationCoverageSummary ?? null);
        setActiveMode('internal_preview');
      } else {
        setPreviewCandidates([]);
        setLocationCoverageSummary(null);
        setActiveMode('public_demo');
      }
      setPreviewError(null);
    } catch (err) {
      if (controller.signal.aborted || seq !== requestSeqRef.current) return;
      setPreviewError(
        err instanceof Error ? err.message : 'Không kiểm tra được trạng thái Chế độ xem nội bộ.'
      );
      setPreviewCandidates([]);
      setLocationCoverageSummary(null);
      setActiveMode('public_demo');
    }
  }, [adminToken, cancelInFlightRequests, clearPreviewState]);

  const refreshPreviewCandidates = useCallback(async () => {
    if (!adminToken || activeMode !== 'internal_preview') return;
    try {
      const res = await adminApi.getInternalPreviewVendors(adminToken);
      setPreviewCandidates(res.vendors);
      setLocationCoverageSummary(res.locationCoverageSummary ?? null);
    } catch {
      // Keep existing in-memory preview snapshot if silent refresh fails
    }
  }, [adminToken, activeMode]);

  useEffect(() => {
    if (adminToken) {
      void refreshPreviewStatus();
    } else {
      clearPreviewState();
    }
  }, [adminToken, refreshPreviewStatus, clearPreviewState]);

  const setAdminSession = useCallback((token: string, user: AdminUserProfile) => {
    setAdminToken(token);
    setAdminUser(user);
    setPreviewError(null);
  }, []);

  const toggleInternalPreview = useCallback(
    async (enabled: boolean): Promise<boolean> => {
      if (!adminToken) {
        setPreviewError('Cần đăng nhập tài khoản quản trị được phân quyền để bật Chế độ xem nội bộ.');
        return false;
      }

      cancelInFlightRequests();
      const seq = requestSeqRef.current;
      const controller = new AbortController();
      abortControllerRef.current = controller;

      setSwitchingMode(true);
      setPreviewError(null);

      // Immediately isolate Food Session, Surprise Me, Map Selection & Internal Exposure across mode boundary
      resetAllClientSessionArtifacts();

      try {
        const status = await adminApi.setInternalPreviewMode(adminToken, enabled, controller.signal);
        if (seq !== requestSeqRef.current) return false;
        setPreviewStatus(status);

        if (status.enabled) {
          const res = await adminApi.getInternalPreviewVendors(adminToken, controller.signal);
          if (seq !== requestSeqRef.current) return false;
          setPreviewCandidates(res.vendors);
          setLocationCoverageSummary(res.locationCoverageSummary ?? null);
          setActiveMode('internal_preview');
        } else {
          setPreviewCandidates([]);
          setLocationCoverageSummary(null);
          setActiveMode('public_demo');
          resetAllClientSessionArtifacts();
        }
        return true;
      } catch (err) {
        if (controller.signal.aborted || seq !== requestSeqRef.current) return false;
        setPreviewError(
          err instanceof Error ? err.message : 'Không thể chuyển chế độ xem nội bộ.'
        );
        if (!enabled) {
          setPreviewCandidates([]);
          setLocationCoverageSummary(null);
          setActiveMode('public_demo');
          resetAllClientSessionArtifacts();
        }
        return false;
      } finally {
        if (seq === requestSeqRef.current) {
          setSwitchingMode(false);
        }
      }
    },
    [adminToken, cancelInFlightRequests]
  );

  const logoutAdmin = useCallback(async () => {
    cancelInFlightRequests();
    const tokenToRevoke = adminToken;
    setAdminToken(null);
    setAdminUser(null);
    clearPreviewState();
    if (tokenToRevoke) {
      await adminApi.logout(tokenToRevoke).catch(() => {});
    }
  }, [adminToken, cancelInFlightRequests, clearPreviewState]);

  const isInternalPreview =
    activeMode === 'internal_preview' && Boolean(adminToken) && previewCandidates.length > 0;

  const value = useMemo<InternalPreviewContextValue>(
    () => ({
      adminToken,
      adminUser,
      activeMode: isInternalPreview ? 'internal_preview' : 'public_demo',
      isInternalPreview,
      bannerText: previewStatus?.bannerText ?? INTERNAL_PREVIEW_BANNER_TEXT,
      previewCandidates,
      locationCoverageSummary,
      previewStatus,
      switchingMode,
      previewError,
      setAdminSession,
      toggleInternalPreview,
      refreshPreviewStatus,
      refreshPreviewCandidates,
      logoutAdmin,
    }),
    [
      adminToken,
      adminUser,
      isInternalPreview,
      previewStatus,
      previewCandidates,
      locationCoverageSummary,
      switchingMode,
      previewError,
      setAdminSession,
      toggleInternalPreview,
      refreshPreviewStatus,
      refreshPreviewCandidates,
      logoutAdmin,
    ]
  );

  return (
    <InternalPreviewContext.Provider value={value}>
      {children}
    </InternalPreviewContext.Provider>
  );
}

export function useInternalPreview(): InternalPreviewContextValue {
  const ctx = useContext(InternalPreviewContext);
  if (!ctx) {
    throw new Error('useInternalPreview must be used within InternalPreviewProvider');
  }
  return ctx;
}

/**
 * Returns the active catalog places for the current experience mode:
 * - Public Demo Mode (default / anonymous): 18 synthetic demo places.
 * - Internal Preview Mode (server-verified authorized team session): all 127 Candidate DB records.
 */
export function useActiveCatalogPlaces(): readonly BinhThanhPlace[] {
  const { isInternalPreview, previewCandidates } = useInternalPreview();
  return useMemo(() => {
    if (isInternalPreview && previewCandidates.length > 0) {
      return previewCandidates;
    }
    return getPublicCatalogPlacesSync();
  }, [isInternalPreview, previewCandidates]);
}

/**
 * Resolves a single vendor profile by slug according to the active mode:
 * - Public Demo Mode: only synthetic demo slugs (Candidate DB slugs return null -> 404).
 * - Internal Preview Mode: resolves across all 127 Candidate DB records loaded in memory.
 */
export function useActiveCatalogPlaceBySlug(slug: string | undefined): BinhThanhPlace | null {
  const { isInternalPreview, previewCandidates } = useInternalPreview();
  return useMemo(() => {
    if (!slug) return null;
    if (isInternalPreview && previewCandidates.length > 0) {
      return previewCandidates.find((p) => p.slug === slug) ?? null;
    }
    return getPublicCatalogPlaceBySlugSync(slug);
  }, [isInternalPreview, previewCandidates, slug]);
}

/**
 * Returns the strictly isolated ExposureDataProvider for the active mode:
 * - Public Demo Mode: Demo local browser exposure provider.
 * - Internal Preview Mode: Isolated in-memory exposure provider (never touches Demo or Real Pilot).
 */
export function useActiveExposureProvider(): ExposureDataProvider {
  const { isInternalPreview } = useInternalPreview();
  return useMemo(() => {
    return isInternalPreview
      ? getInternalPreviewExposureProvider()
      : getDemoBrowserExposureProvider();
  }, [isInternalPreview]);
}
