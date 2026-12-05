import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import * as maplibregl from 'maplibre-gl';
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import 'maplibre-gl/dist/maplibre-gl.css';

if (typeof window !== 'undefined' && typeof maplibreWorkerUrl === 'string' && maplibreWorkerUrl.length > 0) {
  maplibregl.setWorkerUrl(maplibreWorkerUrl);
}
import {
  AlertTriangle,
  Clock,
  Compass,
  ExternalLink,
  Layers,
  LocateFixed,
  MapPin,
  Maximize2,
  Minus,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  WifiOff,
  X,
} from 'lucide-react';
import { getBinhThanhCategoryPhoto } from '../lib/preview-media';
import {
  BINH_THANH_DEFAULT_VIEW,
  FTU_CSII_LANDMARK,
  evaluateExternalNavigationPolicy,
  formatHonestDistanceLabel,
  isValidRealGeoCoordinate,
  type GeoBounds,
  type GeoPoint,
  type TimeDiscoverySlot,
} from '../lib/map-data-policy';
import {
  MAP_ENGINE_ADAPTER_META,
  applyContemporarySaigonMapTheme,
  buildExpectedAreasGeoJson,
  buildMapPointsGeoJson,
  computeSmartFitBounds,
  detectWebGLSupport,
  getCoLocatedEntries,
  type EvaluatedMapFixture,
  type MapEngineStatus,
} from '../lib/map-engine-adapter';

import {
  LocationConfidenceBadge,
  VendorNavigationAction,
} from './VendorNavigationAction';

interface InteractiveMapLibreViewProps {
  evaluatedFixtures: readonly EvaluatedMapFixture[];
  layerMode?: 'demo_fixtures' | 'internal_127_real_reference';
  selectedFixtureId: string | null;
  onSelectFixture: (fixtureId: string | null) => void;
  initialCenter: GeoPoint;
  initialZoom: number;
  searchAreaBounds: GeoBounds | null;
  onApplySearchAreaBounds: (bounds: GeoBounds | null) => void;
  onViewportChange: (center: GeoPoint, zoom: number) => void;
  userLocation: GeoPoint | null;
  onRequestUserLocation: () => void;
  locationNotice: string | null;
  activeTimeSlot: TimeDiscoverySlot;
  onOpenReportForFixture: (vendorId: string, vendorName: string) => void;
  onSwitchToSchematicFallback: () => void;
  onSwitchToListFallback: () => void;
  onPersistStateBeforeNavigate: () => void;
}

export function InteractiveMapLibreView({
  evaluatedFixtures,
  layerMode = 'demo_fixtures',
  selectedFixtureId,
  onSelectFixture,
  initialCenter,
  initialZoom,
  searchAreaBounds,
  onApplySearchAreaBounds,
  onViewportChange,
  userLocation,
  onRequestUserLocation,
  locationNotice,
  activeTimeSlot,
  onOpenReportForFixture,
  onSwitchToSchematicFallback,
  onSwitchToListFallback,
  onPersistStateBeforeNavigate,
}: InteractiveMapLibreViewProps) {
  const isRealRefMode = layerMode === 'internal_127_real_reference';
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const mapLoadedRef = useRef(false);
  const isProgrammaticMoveRef = useRef(false);
  const onSelectFixtureRef = useRef(onSelectFixture);
  const onViewportChangeRef = useRef(onViewportChange);

  onSelectFixtureRef.current = onSelectFixture;
  onViewportChangeRef.current = onViewportChange;

  const [engineStatus, setEngineStatus] = useState<MapEngineStatus>('initializing');
  const [isMapIdle, setIsMapIdle] = useState(false);
  const [errorDetail, setErrorDetail] = useState<string | null>(null);
  const [showLegend, setShowLegend] = useState(false);
  const [hasMovedSinceSearch, setHasMovedSinceSearch] = useState(false);
  const [retryToken, setRetryToken] = useState(0);
  const [previewPointIdx, setPreviewPointIdx] = useState(0);

  const selectedEntry = useMemo(
    () => evaluatedFixtures.find((e) => e.fixture.id === selectedFixtureId) ?? null,
    [evaluatedFixtures, selectedFixtureId]
  );

  useEffect(() => {
    setPreviewPointIdx(0);
    // Gate 4.2 Backlog Item B: prevent Map Legend and Quick Preview from ever overlapping at 1280px
    if (selectedFixtureId) {
      setShowLegend(false);
    }
  }, [selectedFixtureId, activeTimeSlot]);

  const pointsGeoJson = useMemo(
    () => buildMapPointsGeoJson(evaluatedFixtures, selectedFixtureId),
    [evaluatedFixtures, selectedFixtureId]
  );

  const areasGeoJson = useMemo(
    () => buildExpectedAreasGeoJson(evaluatedFixtures, selectedFixtureId),
    [evaluatedFixtures, selectedFixtureId]
  );

  const mappableCount = pointsGeoJson.features.length;

  const uniqueMappedLocationsCount = useMemo(() => {
    const uniq = new Set<string>();
    for (const f of pointsGeoJson.features) {
      const [lng, lat] = f.geometry.coordinates;
      uniq.add(`${lat.toFixed(6)},${lng.toFixed(6)}`);
    }
    return uniq.size;
  }, [pointsGeoJson]);

  const coLocatedEntries = useMemo(
    () => getCoLocatedEntries(evaluatedFixtures, selectedEntry),
    [evaluatedFixtures, selectedEntry]
  );

  // Sync GeoJSON data into live MapLibre sources without ever remounting the map instance
  const syncMapSources = useCallback(() => {
    const map = mapRef.current;
    if (!map || !mapLoadedRef.current) return;

    type GeoJsonPayload = Parameters<maplibregl.GeoJSONSource['setData']>[0];

    const vendorsSrc = map.getSource('gan-vendors') as maplibregl.GeoJSONSource | undefined;
    if (vendorsSrc) {
      vendorsSrc.setData(pointsGeoJson as unknown as GeoJsonPayload);
    }

    const areasSrc = map.getSource('gan-expected-areas') as maplibregl.GeoJSONSource | undefined;
    if (areasSrc) {
      areasSrc.setData(areasGeoJson as unknown as GeoJsonPayload);
    }

    const userSrc = map.getSource('gan-user-location') as maplibregl.GeoJSONSource | undefined;
    if (userSrc) {
      const userFeatureCollection = isValidRealGeoCoordinate(userLocation)
        ? {
            type: 'FeatureCollection' as const,
            features: [
              {
                type: 'Feature' as const,
                geometry: {
                  type: 'Point' as const,
                  coordinates: [userLocation.lng, userLocation.lat],
                },
                properties: { label: 'Vị trí của bạn' },
              },
            ],
          }
        : { type: 'FeatureCollection' as const, features: [] };
      userSrc.setData(userFeatureCollection as unknown as GeoJsonPayload);
    }
  }, [pointsGeoJson, areasGeoJson, userLocation]);

  useEffect(() => {
    syncMapSources();
  }, [syncMapSources]);

  // Mount singleton MapLibre GL JS instance backed by OpenFreeMap
  useEffect(() => {
    const search = typeof window !== 'undefined' ? window.location.search : '';
    if (!detectWebGLSupport(search)) {
      setEngineStatus('webgl_unavailable');
      setErrorDetail(
        'Trình duyệt hoặc thiết bị hiện không hỗ trợ WebGL nên không thể dựng bản đồ vector MapLibre.'
      );
      return;
    }

    if (
      search.includes('forceOfflineMap=1') ||
      (typeof navigator !== 'undefined' && navigator.onLine === false)
    ) {
      setEngineStatus('offline_or_tile_error');
      setErrorDetail(
        'Không thể kết nối máy chủ bản đồ nền OpenFreeMap (đang ngoại tuyến hoặc bị chặn mạng).'
      );
      return;
    }

    const container = containerRef.current;
    if (!container) return;

    let cancelled = false;
    const abortController = new AbortController();
    const timeoutId = window.setTimeout(() => abortController.abort(), 10000);

    setEngineStatus('initializing');
    setIsMapIdle(false);
    setErrorDetail(null);
    mapLoadedRef.current = false;

    async function initMap() {
      try {
        const res = await fetch(MAP_ENGINE_ADAPTER_META.styleSourceUrl, {
          signal: abortController.signal,
        });
        window.clearTimeout(timeoutId);
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }
        const rawStyle = (await res.json()) as Record<string, unknown>;
        if (cancelled) return;

        const themedStyle = applyContemporarySaigonMapTheme(rawStyle);
        const startCenter = isValidRealGeoCoordinate(initialCenter)
          ? initialCenter
          : BINH_THANH_DEFAULT_VIEW.center;

        const map = new maplibregl.Map({
          container: container!,
          style: themedStyle as unknown as maplibregl.StyleSpecification,
          center: [startCenter.lng, startCenter.lat],
          zoom: Number.isFinite(initialZoom) ? initialZoom : BINH_THANH_DEFAULT_VIEW.zoom,
          minZoom: BINH_THANH_DEFAULT_VIEW.minZoom,
          maxZoom: BINH_THANH_DEFAULT_VIEW.maxZoom,
          attributionControl: false,
        });

        mapRef.current = map;

        map.on('error', (evt: { error?: { message?: string } }) => {
          // Only fail to offline panel if initial style/tiles fail before map load
          if (!mapLoadedRef.current && !cancelled) {
            setEngineStatus('offline_or_tile_error');
            setErrorDetail(
              `Không thể tải lớp bản đồ nền OpenFreeMap (${evt.error?.message || 'lỗi mạng'}).`
            );
          }
        });

        map.on('load', () => {
          if (cancelled) return;
          mapLoadedRef.current = true;
          type GeoJsonPayload = Parameters<maplibregl.GeoJSONSource['setData']>[0];

          // 1. Expected-Area Polygon Layer (translucent hatched/dashed corridor — never fixed pin!)
          map.addSource('gan-expected-areas', {
            type: 'geojson',
            data: areasGeoJson as unknown as GeoJsonPayload,
          });

          map.addLayer({
            id: 'gan-expected-areas-fill',
            type: 'fill',
            source: 'gan-expected-areas',
            paint: {
              'fill-color': '#D89C42',
              'fill-opacity': ['case', ['boolean', ['get', 'isSelected'], false], 0.28, 0.14],
            },
          });

          map.addLayer({
            id: 'gan-expected-areas-outline',
            type: 'line',
            source: 'gan-expected-areas',
            paint: {
              'line-color': ['case', ['boolean', ['get', 'isSelected'], false], '#F5ECE0', '#D89C42'],
              'line-width': ['case', ['boolean', ['get', 'isSelected'], false], 2.5, 1.8],
              'line-dasharray': [3, 2],
            },
          });

          // 2. Vendor Points + Native WebGL Clustering Layer
          map.addSource('gan-vendors', {
            type: 'geojson',
            data: pointsGeoJson as unknown as GeoJsonPayload,
            cluster: true,
            clusterMaxZoom: 15,
            clusterRadius: 46,
          });

          // Cluster halo + circle
          map.addLayer({
            id: 'gan-clusters',
            type: 'circle',
            source: 'gan-vendors',
            filter: ['has', 'point_count'],
            paint: {
              'circle-color': [
                'step',
                ['get', 'point_count'],
                '#D89C42',
                5,
                '#C8663E',
                12,
                '#B53434',
              ],
              'circle-radius': ['step', ['get', 'point_count'], 19, 5, 23, 12, 27],
              'circle-stroke-width': 2.5,
              'circle-stroke-color': '#F5ECE0',
              'circle-opacity': 0.94,
            },
          });

          map.addLayer({
            id: 'gan-cluster-count',
            type: 'symbol',
            source: 'gan-vendors',
            filter: ['has', 'point_count'],
            layout: {
              'text-field': ['get', 'point_count_abbreviated'],
              'text-size': 13,
              'text-font': ['Noto Sans Regular'],
              'text-allow-overlap': true,
            },
            paint: {
              'text-color': '#0D0B09',
            },
          });

          // Unclustered selection halo
          map.addLayer({
            id: 'gan-unclustered-selected-halo',
            type: 'circle',
            source: 'gan-vendors',
            filter: ['all', ['!', ['has', 'point_count']], ['==', ['get', 'isSelected'], true]],
            paint: {
              'circle-radius': 23,
              'circle-color': '#D89C42',
              'circle-opacity': 0.34,
              'circle-stroke-width': 2,
              'circle-stroke-color': '#F5ECE0',
            },
          });

          // Unclustered vendor pin circle (distinct stroke for scheduled carts vs fixed points vs expected area center)
          map.addLayer({
            id: 'gan-unclustered-point',
            type: 'circle',
            source: 'gan-vendors',
            filter: ['!', ['has', 'point_count']],
            paint: {
              'circle-color': [
                'case',
                ['boolean', ['get', 'isAreaCenter'], false],
                '#181410',
                ['get', 'fillColor'],
              ],
              'circle-radius': [
                'case',
                ['boolean', ['get', 'isSelected'], false],
                18,
                ['boolean', ['get', 'isAreaCenter'], false],
                15,
                ['>=', ['length', ['get', 'shortCode']], 3],
                15.5,
                13,
              ],
              'circle-stroke-width': [
                'case',
                ['boolean', ['get', 'isSelected'], false],
                3,
                ['boolean', ['get', 'isMobileOrMulti'], false],
                2.8,
                2,
              ],
              'circle-stroke-color': [
                'case',
                ['boolean', ['get', 'isSelected'], false],
                '#F5ECE0',
                ['boolean', ['get', 'isAreaCenter'], false],
                '#D89C42',
                ['boolean', ['get', 'isMobileOrMulti'], false],
                '#F5ECE0',
                '#110E0B',
              ],
            },
          });

          // Non-color-only short glyph inside each marker (C, B, Ch, V, N, L, XE, VÙNG or A·Q, B·ĐC, C·Mốc)
          map.addLayer({
            id: 'gan-unclustered-code',
            type: 'symbol',
            source: 'gan-vendors',
            filter: ['!', ['has', 'point_count']],
            layout: {
              'text-field': ['get', 'shortCode'],
              'text-size': [
                'case',
                ['boolean', ['get', 'isAreaCenter'], false],
                9.5,
                ['>=', ['length', ['get', 'shortCode']], 4],
                8.5,
                ['>=', ['length', ['get', 'shortCode']], 3],
                9.5,
                11,
              ],
              'text-font': ['Noto Sans Regular'],
              'text-allow-overlap': true,
              'text-ignore-placement': true,
            },
            paint: {
              'text-color': [
                'case',
                ['boolean', ['get', 'isAreaCenter'], false],
                '#D89C42',
                ['get', 'textColor'],
              ],
            },
          });

          // 3. FTU CSII Reference Landmark Anchor
          map.addSource('gan-ftu-landmark', {
            type: 'geojson',
            data: {
              type: 'FeatureCollection',
              features: [
                {
                  type: 'Feature',
                  geometry: {
                    type: 'Point',
                    coordinates: [FTU_CSII_LANDMARK.coords.lng, FTU_CSII_LANDMARK.coords.lat],
                  },
                  properties: { label: FTU_CSII_LANDMARK.shortLabel },
                },
              ],
            },
          });

          map.addLayer({
            id: 'gan-ftu-halo',
            type: 'circle',
            source: 'gan-ftu-landmark',
            paint: {
              'circle-radius': 18,
              'circle-color': '#B53434',
              'circle-opacity': 0.28,
            },
          });

          map.addLayer({
            id: 'gan-ftu-dot',
            type: 'circle',
            source: 'gan-ftu-landmark',
            paint: {
              'circle-radius': 9,
              'circle-color': '#B53434',
              'circle-stroke-width': 2.5,
              'circle-stroke-color': '#F5ECE0',
            },
          });

          map.addLayer({
            id: 'gan-ftu-label',
            type: 'symbol',
            source: 'gan-ftu-landmark',
            layout: {
              'text-field': ['get', 'label'],
              'text-offset': [0, 1.45],
              'text-anchor': 'top',
              'text-size': 11,
              'text-font': ['Noto Sans Regular'],
              'text-allow-overlap': true,
            },
            paint: {
              'text-color': '#F5ECE0',
              'text-halo-color': '#7A1C1C',
              'text-halo-width': 2,
            },
          });

          // 4. Opt-In User Location Source
          map.addSource('gan-user-location', {
            type: 'geojson',
            data: { type: 'FeatureCollection', features: [] },
          });

          map.addLayer({
            id: 'gan-user-halo',
            type: 'circle',
            source: 'gan-user-location',
            paint: {
              'circle-radius': 16,
              'circle-color': '#38A169',
              'circle-opacity': 0.28,
            },
          });

          map.addLayer({
            id: 'gan-user-dot',
            type: 'circle',
            source: 'gan-user-location',
            paint: {
              'circle-radius': 7,
              'circle-color': '#48BB78',
              'circle-stroke-width': 2.5,
              'circle-stroke-color': '#F5ECE0',
            },
          });

          // Interactions: Cluster zoom expansion — OR immediate Shared Landmark picker
          // when all leaves share the exact same OSM landmark coordinate (DEF-G5D-03).
          map.on('click', 'gan-clusters', async (e: maplibregl.MapLayerMouseEvent) => {
            const features = map.queryRenderedFeatures(e.point, { layers: ['gan-clusters'] });
            const clusterFeature = features[0];
            if (!clusterFeature) return;
            const clusterId = clusterFeature.properties?.cluster_id;
            const src = map.getSource('gan-vendors') as maplibregl.GeoJSONSource | undefined;
            if (!src || clusterId === undefined) return;
            try {
              const leaves = await src.getClusterLeaves(clusterId, 50, 0);
              if (leaves.length > 0) {
                const firstGeom = leaves[0].geometry as { type: string; coordinates: [number, number] };
                const allSameCoord = leaves.every((leaf) => {
                  const g = leaf.geometry as { type: string; coordinates: [number, number] };
                  return (
                    Math.abs(g.coordinates[0] - firstGeom.coordinates[0]) < 1e-5 &&
                    Math.abs(g.coordinates[1] - firstGeom.coordinates[1]) < 1e-5
                  );
                });
                const firstFixtureId = leaves[0].properties?.fixtureId;
                if (allSameCoord && typeof firstFixtureId === 'string') {
                  onSelectFixtureRef.current(firstFixtureId);
                  return;
                }
              }

              const zoom = await src.getClusterExpansionZoom(clusterId);
              const geom = clusterFeature.geometry as { type: string; coordinates: [number, number] };
              const coords = geom.coordinates;
              isProgrammaticMoveRef.current = true;
              map.easeTo({ center: coords, zoom: Math.min(zoom + 0.5, 17.5), duration: 420 });
            } catch {
              // Ignore cluster expansion error
            }
          });

          // Interactions: Point click selects vendor (NEVER records Fair Discovery impression!)
          map.on('click', 'gan-unclustered-point', (e: maplibregl.MapLayerMouseEvent) => {
            const feature = e.features?.[0];
            const fixtureId = feature?.properties?.fixtureId;
            if (typeof fixtureId === 'string') {
              onSelectFixtureRef.current(fixtureId);
            }
          });

          // Interactions: Expected-area polygon click selects vendor
          map.on('click', 'gan-expected-areas-fill', (e: maplibregl.MapLayerMouseEvent) => {
            const feature = e.features?.[0];
            const fixtureId = feature?.properties?.fixtureId;
            if (typeof fixtureId === 'string') {
              onSelectFixtureRef.current(fixtureId);
            }
          });

          // Cursor states
          for (const layerId of ['gan-clusters', 'gan-unclustered-point', 'gan-expected-areas-fill']) {
            map.on('mouseenter', layerId, () => {
              map.getCanvas().style.cursor = 'pointer';
            });
            map.on('mouseleave', layerId, () => {
              map.getCanvas().style.cursor = '';
            });
          }

          // Track idle/movestart for non-visual render readiness telemetry
          map.on('movestart', () => {
            if (!cancelled) setIsMapIdle(false);
          });
          map.on('idle', () => {
            if (!cancelled) setIsMapIdle(true);
          });

          // Track viewport changes cleanly; show "Search This Area" only on manual user pan/zoom
          map.on('moveend', () => {
            const c = map.getCenter();
            onViewportChangeRef.current({ lat: c.lat, lng: c.lng }, map.getZoom());
            if (isProgrammaticMoveRef.current) {
              isProgrammaticMoveRef.current = false;
            } else {
              setHasMovedSinceSearch(true);
            }
          });

          setEngineStatus('ready');
          // Immediately push latest data into newly created sources
          const latestVendors = map.getSource('gan-vendors') as maplibregl.GeoJSONSource | undefined;
          if (latestVendors) {
            latestVendors.setData(pointsGeoJson as unknown as GeoJsonPayload);
          }
          const latestAreas = map.getSource('gan-expected-areas') as
            | maplibregl.GeoJSONSource
            | undefined;
          if (latestAreas) {
            latestAreas.setData(areasGeoJson as unknown as GeoJsonPayload);
          }
        });
      } catch (err) {
        window.clearTimeout(timeoutId);
        if (!cancelled) {
          setEngineStatus('offline_or_tile_error');
          setErrorDetail(
            err instanceof Error
              ? `Không thể tải bản đồ nền OpenFreeMap (${err.message}).`
              : 'Không thể kết nối OpenFreeMap.'
          );
        }
      }
    }

    void initMap();

    return () => {
      cancelled = true;
      window.clearTimeout(timeoutId);
      abortController.abort();
      mapLoadedRef.current = false;
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [retryToken]);

  // Smoothly pan to selected marker when selected from List (without jumping unexpectedly if missing/placeholder)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapLoadedRef.current || !selectedEntry) return;
    if (!selectedEntry.hasValidMapCoordinates || !selectedEntry.activePoint?.coords) return;
    isProgrammaticMoveRef.current = true;
    map.easeTo({
      center: [selectedEntry.activePoint.coords.lng, selectedEntry.activePoint.coords.lat],
      zoom: Math.max(map.getZoom(), 15.2),
      duration: 450,
    });
  }, [selectedFixtureId, selectedEntry]);

  // Fly to user location when newly granted
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapLoadedRef.current || !isValidRealGeoCoordinate(userLocation)) return;
    isProgrammaticMoveRef.current = true;
    map.easeTo({
      center: [userLocation.lng, userLocation.lat],
      zoom: 15.4,
      duration: 500,
    });
  }, [userLocation]);

  const handleSmartFitBounds = () => {
    const map = mapRef.current;
    if (!map || !mapLoadedRef.current) return;
    const coords = evaluatedFixtures
      .filter((e) => e.hasValidMapCoordinates)
      .map((e) => e.activePoint?.coords);
    const bounds = computeSmartFitBounds(coords, true);
    if (!bounds) return;
    isProgrammaticMoveRef.current = true;
    map.fitBounds(
      [
        [bounds.west, bounds.south],
        [bounds.east, bounds.north],
      ],
      { padding: { top: 70, right: 70, bottom: 130, left: 48 }, maxZoom: 16.2, duration: 550 }
    );
  };

  const handleRecenterFtu = () => {
    const map = mapRef.current;
    if (!map || !mapLoadedRef.current) return;
    isProgrammaticMoveRef.current = true;
    map.easeTo({
      center: [FTU_CSII_LANDMARK.coords.lng, FTU_CSII_LANDMARK.coords.lat],
      zoom: BINH_THANH_DEFAULT_VIEW.zoom,
      duration: 480,
    });
  };

  const handleZoom = (delta: number) => {
    const map = mapRef.current;
    if (!map || !mapLoadedRef.current) return;
    isProgrammaticMoveRef.current = true;
    map.easeTo({ zoom: map.getZoom() + delta, duration: 220 });
  };

  const handleSearchThisArea = () => {
    const map = mapRef.current;
    if (!map || !mapLoadedRef.current) return;
    const b = map.getBounds();
    onApplySearchAreaBounds({
      north: b.getNorth(),
      south: b.getSouth(),
      east: b.getEast(),
      west: b.getWest(),
    });
    setHasMovedSinceSearch(false);
  };

  const activePreviewPoint = useMemo(() => {
    if (!selectedEntry) return null;
    const pts = selectedEntry.fixture.sellingPoints;
    if (pts.length <= 1) return selectedEntry.activePoint;
    return pts[previewPointIdx] ?? selectedEntry.activePoint;
  }, [selectedEntry, previewPointIdx]);

  const navPolicy = useMemo(() => {
    if (!selectedEntry) return null;
    return evaluateExternalNavigationPolicy({
      precisionLevel: selectedEntry.fixture.precisionLevel,
      coords: activePreviewPoint?.coords ?? null,
      isSimulatedDemo: selectedEntry.fixture.isSimulatedDemo,
      publishedEligible: selectedEntry.fixture.publishedEligible,
    });
  }, [selectedEntry, activePreviewPoint]);

  // Fallback View when WebGL is unavailable or OpenFreeMap is offline/unreachable
  if (engineStatus === 'webgl_unavailable' || engineStatus === 'offline_or_tile_error') {
    return (
      <div
        data-testid="map-fallback-state"
        className="relative h-[520px] lg:h-[680px] rounded-2xl border border-[#F5ECE0]/15 bg-[#161310] flex flex-col items-center justify-center p-6 sm:p-10 text-center space-y-5"
      >
        <div className="w-14 h-14 rounded-2xl bg-[#1F1A14] border border-[#D89C42]/40 flex items-center justify-center text-[#D89C42]">
          {engineStatus === 'webgl_unavailable' ? (
            <AlertTriangle className="w-7 h-7" aria-hidden="true" />
          ) : (
            <WifiOff className="w-7 h-7" aria-hidden="true" />
          )}
        </div>
        <div className="space-y-2 max-w-md">
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#D89C42]">
            {engineStatus === 'webgl_unavailable'
              ? 'Chế độ dự phòng · WebGL không khả dụng'
              : 'Chế độ dự phòng · Bản đồ nền ngoại tuyến'}
          </p>
          <h3 className="font-display-preview text-[24px] font-medium text-[#F5ECE0]">
            {engineStatus === 'webgl_unavailable'
              ? 'Thiết bị không hỗ trợ dựng bản đồ WebGL'
              : 'Tạm thời không tải được lớp bản đồ OpenFreeMap'}
          </h3>
          <p className="text-[14px] text-[#B4A796] leading-[1.65]">
            {errorDetail}{' '}
            Bạn vẫn có thể tra cứu đầy đủ theo <strong>Danh sách quán ăn</strong> hoặc chuyển sang{' '}
            <strong>Sơ đồ tuyến đường minh họa (SVG)</strong> không cần WebGL/tile mạng.
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-3">
          {engineStatus === 'offline_or_tile_error' && (
            <button
              type="button"
              onClick={() => setRetryToken((prev) => prev + 1)}
              className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[44px] rounded-full bg-[#F5ECE0] text-[#0D0B09] text-[13px] font-semibold hover:bg-[#D89C42] transition-colors cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" aria-hidden="true" />
              <span>Thử tải lại bản đồ nền</span>
            </button>
          )}
          <button
            type="button"
            onClick={onSwitchToSchematicFallback}
            className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[44px] rounded-full border border-[#D89C42]/50 bg-[#1D1813] text-[#F5ECE0] text-[13px] font-semibold hover:border-[#D89C42] hover:text-[#D89C42] transition-colors cursor-pointer"
          >
            <Compass className="w-4 h-4 text-[#D89C42]" aria-hidden="true" />
            <span>Mở Sơ đồ minh họa Bình Thạnh (SVG)</span>
          </button>
          <button
            type="button"
            onClick={onSwitchToListFallback}
            className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[44px] rounded-full border border-[#F5ECE0]/20 text-[#C8BBA8] text-[13px] font-medium hover:border-[#F5ECE0]/50 hover:text-[#F5ECE0] transition-colors cursor-pointer"
          >
            <span>Chỉ xem Danh sách</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      data-testid="interactive-maplibre-wrapper"
      data-map-status={engineStatus}
      data-map-idle={isMapIdle ? 'true' : 'false'}
      data-mappable-count={mappableCount}
      className="relative h-[540px] sm:h-[600px] lg:h-[700px] w-full rounded-2xl overflow-hidden border border-[#F5ECE0]/15 bg-[#13100D] shadow-2xl"
    >
      {/* Live MapLibre GL JS Canvas */}
      <div
        ref={containerRef}
        aria-label="Bản đồ tương tác Quận Bình Thạnh dùng nền địa lý OpenFreeMap và điểm bán mô phỏng kiểm thử"
        className="w-full h-full"
      />

      {/* Loading State Skeleton */}
      {engineStatus === 'initializing' && (
        <div
          data-testid="map-loading-overlay"
          className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-3 bg-[#13100D]/92 backdrop-blur-xs text-center p-6"
        >
          <div className="w-10 h-10 rounded-full border-2 border-[#D89C42]/30 border-t-[#D89C42] animate-spin" />
          <p className="text-[13px] font-medium text-[#F5ECE0]">
            Đang tải bản đồ vector Bình Thạnh (MapLibre GL JS + OpenFreeMap)...
          </p>
          <p className="text-[12px] text-[#9E9180] max-w-sm">
            {isRealRefMode
              ? 'Bản đồ nền OpenFreeMap kết hợp vị trí tham khảo đối chiếu OpenStreetMap (ODbL 1.0) cho bộ 127 hồ sơ nội bộ.'
              : 'Bản đồ nền thể hiện địa lý thật quanh FTU CSII; các điểm bán hiển thị là dữ liệu mô phỏng kiểm thử.'}
          </p>
        </div>
      )}

      {/* Top-Left Honest Data Layer Pill (compact single-line on mobile; clears Legend at 1280px) */}
      <div
        className={`absolute top-3.5 left-3.5 z-10 flex-wrap items-center gap-2 pointer-events-none ${
          showLegend ? 'hidden 2xl:flex max-w-[calc(100%-390px)]' : 'flex max-w-[calc(100%-76px)]'
        }`}
      >
        <div
          data-testid="map-layer-pill"
          className="pointer-events-auto inline-flex items-center gap-1.5 sm:gap-2 px-3 py-1.5 rounded-full bg-[#13100D]/92 backdrop-blur-md border border-[#D89C42]/40 text-[11px] sm:text-[12px] text-[#F5ECE0] shadow-lg max-w-full"
        >
          <span
            className={`w-2 h-2 rounded-full shrink-0 ${isRealRefMode ? 'bg-[#3FA370]' : 'bg-[#D89C42]'}`}
            aria-hidden="true"
          />
          <span className="font-semibold text-[#D89C42] whitespace-nowrap">
            {isRealRefMode ? (
              <>
                <span className="sm:hidden">OSM ODbL</span>
                <span className="hidden sm:inline">Bản đồ tham khảo nội bộ (OSM ODbL)</span>
              </>
            ) : (
              'Nền địa lý thật'
            )}
          </span>
          <span className="text-[#9E9180] shrink-0" aria-hidden="true">·</span>
          <span className="tabular-nums truncate">
            {isRealRefMode ? (
              <>
                <span className="sm:hidden">{mappableCount} hồ sơ · {uniqueMappedLocationsCount} vị trí</span>
                <span className="hidden sm:inline">
                  {mappableCount} hồ sơ ({uniqueMappedLocationsCount} vị trí OSM) · Chưa khảo sát thực địa
                </span>
              </>
            ) : (
              `${mappableCount} điểm/vùng mô phỏng`
            )}
          </span>
        </div>

        {searchAreaBounds && (
          <button
            type="button"
            onClick={() => onApplySearchAreaBounds(null)}
            data-testid="clear-search-area-btn"
            className="pointer-events-auto inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#D89C42] text-[#0D0B09] text-[11px] sm:text-[12px] font-semibold shadow-lg hover:bg-[#F5ECE0] transition-colors cursor-pointer"
          >
            <span>Đang lọc trong vùng bản đồ</span>
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        )}
      </div>

      {/* Top-Center Contextual "Search This Area" Button — hidden when Legend is open and cleanly below top pill */}
      {engineStatus === 'ready' && !showLegend && (hasMovedSinceSearch || searchAreaBounds) && (
        <div className="absolute top-[56px] left-1/2 -translate-x-1/2 z-10">
          <button
            type="button"
            onClick={handleSearchThisArea}
            data-testid="search-this-area-btn"
            className="inline-flex items-center gap-2 px-4 py-2 min-h-[40px] rounded-full bg-[#F5ECE0] text-[#0D0B09] text-[12px] sm:text-[13px] font-semibold shadow-xl border border-[#D89C42] hover:bg-[#D89C42] transition-colors whitespace-nowrap cursor-pointer"
          >
            <Search className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Tìm trong vùng bản đồ này</span>
          </button>
        </div>
      )}

      {/* Right-Side Contemporary Saigon Map Controls */}
      <div className="absolute top-3.5 right-3.5 z-10 flex flex-col gap-2">
        <div className="flex flex-col rounded-xl overflow-hidden bg-[#161310]/94 backdrop-blur-md border border-[#F5ECE0]/18 shadow-xl">
          <button
            type="button"
            onClick={() => handleZoom(1)}
            aria-label="Phóng to bản đồ"
            title="Phóng to"
            className="w-11 h-11 flex items-center justify-center text-[#F5ECE0] hover:bg-[#D89C42] hover:text-[#0D0B09] transition-colors border-b border-[#F5ECE0]/12 cursor-pointer"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => handleZoom(-1)}
            aria-label="Thu nhỏ bản đồ"
            title="Thu nhỏ"
            className="w-11 h-11 flex items-center justify-center text-[#F5ECE0] hover:bg-[#D89C42] hover:text-[#0D0B09] transition-colors cursor-pointer"
          >
            <Minus className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <button
          type="button"
          onClick={handleSmartFitBounds}
          data-testid="fit-bounds-btn"
          aria-label="Thu vừa khung các kết quả phù hợp"
          title="Vừa khung kết quả (Smart Fit Bounds)"
          className="w-11 h-11 rounded-xl bg-[#161310]/94 backdrop-blur-md border border-[#F5ECE0]/18 text-[#F5ECE0] flex items-center justify-center shadow-xl hover:border-[#D89C42] hover:text-[#D89C42] transition-colors cursor-pointer"
        >
          <Maximize2 className="w-4 h-4" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={handleRecenterFtu}
          data-testid="recenter-ftu-btn"
          aria-label="Quay về mốc tham chiếu FTU Cơ sở II"
          title="Về mốc FTU CSII (15 Đường D5)"
          className="w-11 h-11 rounded-xl bg-[#161310]/94 backdrop-blur-md border border-[#F5ECE0]/18 text-[#D89C42] flex items-center justify-center shadow-xl hover:bg-[#D89C42] hover:text-[#0D0B09] transition-colors cursor-pointer"
        >
          <Compass className="w-4 h-4" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={onRequestUserLocation}
          data-testid="locate-me-btn"
          aria-label="Định vị vị trí hiện tại của bạn (cần cấp quyền)"
          title="Vị trí của tôi (chỉ bật khi bạn cho phép)"
          className={`w-11 h-11 rounded-xl backdrop-blur-md border flex items-center justify-center shadow-xl transition-colors cursor-pointer ${
            userLocation
              ? 'bg-[#2F855A] border-[#9AE6B4] text-[#FFF8EE]'
              : 'bg-[#161310]/94 border-[#F5ECE0]/18 text-[#F5ECE0] hover:border-[#D89C42] hover:text-[#D89C42]'
          }`}
        >
          <LocateFixed className="w-4 h-4" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={() => {
            const next = !showLegend;
            setShowLegend(next);
            if (next && selectedFixtureId) {
              onSelectFixture(null);
            }
          }}
          data-testid="map-legend-toggle"
          aria-expanded={showLegend}
          aria-label="Mở chú giải bản đồ"
          title="Chú giải loại điểm & ký hiệu"
          className={`w-11 h-11 rounded-xl backdrop-blur-md border flex items-center justify-center shadow-xl transition-colors cursor-pointer ${
            showLegend
              ? 'bg-[#D89C42] border-[#D89C42] text-[#0D0B09]'
              : 'bg-[#161310]/94 border-[#F5ECE0]/18 text-[#F5ECE0] hover:border-[#D89C42] hover:text-[#D89C42]'
          }`}
        >
          <Layers className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      {/* Geolocation Permission Notice Toast */}
      {locationNotice && (
        <div
          role="status"
          data-testid="geolocation-notice"
          className="absolute top-16 left-3.5 z-10 max-w-xs px-3.5 py-2.5 rounded-xl bg-[#1B1713]/95 border border-[#D89C42]/45 text-[12px] text-[#F5ECE0] shadow-xl leading-[1.5]"
        >
          {locationNotice}
        </div>
      )}

      {/* Map Legend Popover (Section 05.C — Shape + Symbol + Text, NEVER color-only!) */}
      {showLegend && (
        <aside
          aria-label="Chú giải ký hiệu bản đồ Góc Ăn Ngon"
          data-testid="map-legend-panel"
          className="absolute top-3.5 right-16 z-20 w-[240px] sm:w-[300px] max-h-[calc(100%-5.5rem)] overflow-y-auto rounded-2xl bg-[#161310]/96 backdrop-blur-md border border-[#F5ECE0]/20 p-3.5 sm:p-4 shadow-2xl space-y-3 text-[12px]"
        >
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#F5ECE0]/12">
            <p className="font-semibold uppercase tracking-[0.14em] text-[#D89C42] text-[11px]">
              Chú giải ký hiệu bản đồ
            </p>
            <button
              type="button"
              onClick={() => setShowLegend(false)}
              aria-label="Đóng chú giải"
              className="p-1 text-[#9E9180] hover:text-[#F5ECE0] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
          <ul className="space-y-2.5 text-[#E6DDD0]">
            {isRealRefMode ? (
              <>
                <li className="flex items-center gap-2.5">
                  <span className="w-7 h-7 rounded-full bg-[#2F855A] text-[#FFF8EE] border-2 border-[#110E0B] text-[9px] font-bold inline-flex items-center justify-center shrink-0">
                    A·Q
                  </span>
                  <span>
                    <strong>Mức A · Vị trí đối chiếu trực tuyến:</strong> Quán khớp đối tượng thực tế trên OpenStreetMap (ODbL 1.0)
                  </span>
                </li>
                <li className="flex items-center gap-2.5">
                  <span className="w-7 h-7 rounded-full bg-[#D89C42] text-[#0D0B09] border-2 border-[#110E0B] text-[8.5px] font-bold inline-flex items-center justify-center shrink-0">
                    B·ĐC
                  </span>
                  <span>
                    <strong>Mức B · Địa chỉ tham khảo có tọa độ OSM:</strong> Số nhà/lô khớp trên OSM (cần đối chiếu biển hiệu thực tế)
                  </span>
                </li>
                <li className="flex items-center gap-2.5">
                  <span className="w-7 h-7 rounded-full bg-[#C8663E] text-[#FFF8EE] border-2 border-[#F5ECE0] text-[8px] font-bold inline-flex items-center justify-center shrink-0">
                    C·Mốc
                  </span>
                  <span>
                    <strong>Mức C · Khu vực / Mốc tham khảo:</strong> Mốc công cộng hoặc đầu hẻm (không phải vị trí xe/quán chính xác)
                  </span>
                </li>
                <li className="flex items-center gap-2.5">
                  <span className="w-7 h-7 rounded-full bg-[#2A1717] text-[#FFB4B4] border border-dashed border-[#E06B6B] text-[9px] font-bold inline-flex items-center justify-center shrink-0">
                    D
                  </span>
                  <span>
                    <strong>Mức D &amp; Địa chỉ chưa có pin OSM:</strong> Không gắn pin suy đoán — hiển thị trong danh sách kèm nút Google Maps
                  </span>
                </li>
              </>
            ) : (
              <>
                <li className="flex items-center gap-2.5">
                  <span className="w-6 h-6 rounded-full bg-[#D89C42] text-[#0D0B09] border-2 border-[#110E0B] text-[10px] font-bold inline-flex items-center justify-center shrink-0">
                    C
                  </span>
                  <span>
                    <strong>Điểm mô phỏng cố định (Demo):</strong> Ký hiệu món (C: Cơm, B: Bún/Phở, Ch: Chay, V: Ăn vặt, N: Nước, L: Lẩu)
                  </span>
                </li>
                <li className="flex items-center gap-2.5">
                  <span className="w-6 h-6 rounded-full bg-[#B53434] text-[#FFF8EE] border-2 border-[#F5ECE0] text-[9px] font-bold inline-flex items-center justify-center shrink-0">
                    XE
                  </span>
                  <span>
                    <strong>Xe đẩy / Đa địa điểm theo lịch:</strong> Viền trắng nổi bật + chữ <em>XE</em>
                  </span>
                </li>
                <li className="flex items-center gap-2.5">
                  <span className="w-6 h-6 rounded-md bg-[#D89C42]/20 text-[#D89C42] border border-dashed border-[#D89C42] text-[8px] font-bold inline-flex items-center justify-center shrink-0">
                    VÙNG
                  </span>
                  <span>
                    <strong>Khu vực bán dự kiến:</strong> Vùng viền nét đứt (không ghim pin cố định)
                  </span>
                </li>
              </>
            )}
            <li className="flex items-center gap-2.5">
              <span className="w-6 h-6 rounded-full bg-[#C8663E] text-[#0D0B09] border-2 border-[#F5ECE0] text-[10px] font-bold inline-flex items-center justify-center shrink-0">
                5
              </span>
              <span>
                <strong>Cụm điểm bán (Cluster):</strong> Bấm để phóng to tách điểm
              </span>
            </li>
            <li className="flex items-center gap-2.5">
              <span className="w-6 h-6 rounded-full bg-[#B53434] text-[#F5ECE0] border-2 border-[#F5ECE0] text-[9px] font-bold inline-flex items-center justify-center shrink-0">
                ★
              </span>
              <span>
                <strong>Mốc tham chiếu FTU CSII:</strong> 15 Đường D5 (mốc địa lý công cộng)
              </span>
            </li>
            <li className="flex items-center gap-2.5">
              <span className="w-6 h-6 rounded-full bg-[#48BB78] border-2 border-[#F5ECE0] inline-flex items-center justify-center shrink-0" />
              <span>
                <strong>Vị trí người dùng:</strong> Chỉ hiện khi bạn chủ động cấp quyền
              </span>
            </li>
            <li className="flex items-center gap-2.5 pt-1.5 border-t border-[#F5ECE0]/10 text-[#9E9180]">
              <span className="w-6 h-6 rounded-full border-2 border-dashed border-[#9E9180] text-[10px] font-bold inline-flex items-center justify-center shrink-0">
                0
              </span>
              <span>
                <strong>Điểm đã xác minh thực địa (Pilot):</strong> Hiện có <strong>0</strong> điểm (tách biệt hoàn toàn với vị trí tham khảo trực tuyến)
              </span>
            </li>
          </ul>
        </aside>
      )}

      {/* Empty Map Overlay when 0 points match filters */}
      {engineStatus === 'ready' && mappableCount === 0 && (
        <div
          data-testid="map-empty-overlay"
          className="absolute bottom-14 left-1/2 -translate-x-1/2 z-10 w-[calc(100%-32px)] max-w-md rounded-2xl bg-[#161310]/95 backdrop-blur-md border border-[#D89C42]/45 p-4 text-center shadow-2xl space-y-2"
        >
          <p className="font-display-preview text-[18px] text-[#F5ECE0]">
            {isRealRefMode
              ? 'Không có điểm tham khảo OSM nào nằm trong khung lọc bản đồ này'
              : 'Không có điểm mô phỏng nào có tọa độ trong khung lọc này'}
          </p>
          <p className="text-[12px] text-[#B4A796] leading-[1.6]">
            {isRealRefMode
              ? 'Các hồ sơ Mức B chưa có tọa độ OSM hoặc Mức D vẫn nằm đầy đủ trong danh sách kèm nút chỉ đường / tìm kiếm Google Maps — hệ thống không gắn pin giả.'
              : 'Các bản ghi thiếu tọa độ hoặc tọa độ placeholder gần (0,0) luôn được giữ trong danh sách thay vì đặt pin giả.'}
          </p>
        </div>
      )}

      {/* Floating Vendor Quick Preview Card (Section 04.4 & V4.0 Real-World Reference) */}
      {selectedEntry && activePreviewPoint && (
        <article
          data-testid="map-quick-preview-card"
          aria-label={`Xem nhanh ${selectedEntry.fixture.name}`}
          className="absolute bottom-11 sm:bottom-9 left-3 right-3 sm:right-auto sm:w-[404px] max-h-[calc(100%-6.75rem)] overflow-y-auto z-20 rounded-2xl bg-[#161310]/96 backdrop-blur-md border border-[#D89C42]/45 p-3.5 shadow-2xl space-y-2.5"
        >
          <div className="flex items-start gap-3">
            <img
              src={getBinhThanhCategoryPhoto(selectedEntry.fixture.photoKey)}
              alt={`Ảnh minh họa nhóm món cho ${selectedEntry.fixture.name}`}
              className="w-14 h-14 rounded-xl object-cover shrink-0 border border-[#F5ECE0]/15 bg-[#1D1813]"
            />
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex items-start justify-between gap-2">
                <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#D89C42]">
                  {selectedEntry.candidatePlace
                    ? `${selectedEntry.fixture.categoryLabel} · Nội bộ (${selectedEntry.candidatePlace.id})`
                    : `${selectedEntry.fixture.categoryLabel} · Dữ liệu mô phỏng Demo`}
                </p>
                <button
                  type="button"
                  onClick={() => onSelectFixture(null)}
                  aria-label="Đóng thẻ xem nhanh"
                  className="p-1 -mt-1 -mr-1 text-[#9E9180] hover:text-[#F5ECE0] cursor-pointer"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
              <h3 className="font-display-preview text-[17px] font-medium text-[#F5ECE0] leading-snug">
                {selectedEntry.fixture.name}
              </h3>
              <p className="text-[12.5px] font-semibold text-[#D89C42] tabular-nums">
                {selectedEntry.fixture.priceText}{' '}
                <span className="text-[11px] font-normal text-[#9E9180]">
                  {selectedEntry.fixture.priceUnitLabel}
                </span>
              </p>
            </div>
          </div>

          {selectedEntry.enrichment && (
            <div className="flex flex-wrap items-center gap-1.5">
              <LocationConfidenceBadge
                level={selectedEntry.enrichment.locationMatchLevel}
                compact
                isDuplicateReview={selectedEntry.enrichment.isDuplicateReview}
                hasMapPin={selectedEntry.hasValidMapCoordinates}
              />
            </div>
          )}

          <div className="space-y-1.5 text-[12px] text-[#C8BBA8] leading-[1.55]">
            <p className="line-clamp-2">
              {selectedEntry.fixture.mustTry && (
                <span className="text-[#D89C42] font-medium inline-flex items-center gap-1 mr-1.5">
                  <Sparkles className="w-3 h-3 inline" aria-hidden="true" />
                  Must-try: {selectedEntry.fixture.mustTry}
                </span>
              )}
              {selectedEntry.fixture.dishes}
            </p>
            <p className="flex items-start gap-1.5 text-[#E6DDD0]">
              <MapPin className="w-3.5 h-3.5 text-[#D89C42] shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                {selectedEntry.candidatePlace ? (
                  <>
                    <strong>Địa chỉ:</strong> {selectedEntry.candidatePlace.address}
                    {selectedEntry.enrichment?.landmarkLabel && (
                      <span className="block text-[11px] text-[#D89C42] mt-0.5">
                        Mốc tham khảo: {selectedEntry.enrichment.landmarkLabel}
                      </span>
                    )}
                  </>
                ) : (
                  <>
                    <strong>Mốc nhận diện:</strong> {activePreviewPoint.landmarkHint}
                  </>
                )}
              </span>
            </p>
            {!selectedEntry.candidatePlace && (
              <p className="flex items-start gap-1.5 text-[#C8BBA8]">
                <Clock className="w-3.5 h-3.5 text-[#D89C42] shrink-0 mt-0.5" aria-hidden="true" />
                <span>{activePreviewPoint.expectedHoursLabel}</span>
              </p>
            )}
            <p className="text-[11px] text-[#9E9180]">
              {formatHonestDistanceLabel(
                selectedEntry.distanceMeters,
                userLocation ? 'vị trí của bạn' : 'FTU CSII'
              )}
            </p>
            <p className="text-[11px] text-[#B4A796] italic">
              {selectedEntry.fixture.activityStatusLabel}
              {selectedEntry.enrichment?.locationSourceUrl && (
                <>
                  {' '}
                  ·{' '}
                  <a
                    href={selectedEntry.enrichment.locationSourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="not-italic text-[#D89C42] underline underline-offset-2 hover:text-[#F5ECE0]"
                  >
                    Nguồn OSM ({selectedEntry.enrichment.sourceLicense})
                  </a>
                </>
              )}
            </p>
          </div>

          {/* Shared Landmark Switcher when 2+ vendors share the exact same OSM reference coordinate (DEF-G5D-03) */}
          {coLocatedEntries.length > 1 && (
            <div
              data-testid="shared-landmark-picker"
              className="pt-2 border-t border-[#F5ECE0]/10 space-y-1.5"
            >
              <p className="text-[11px] font-semibold text-[#D89C42]">
                Mốc tham khảo dùng chung ({coLocatedEntries.length} quán tại cùng tọa độ OSM — không tạo lệch tọa độ giả):
              </p>
              <div className="flex flex-wrap gap-1.5 max-h-[84px] overflow-y-auto pr-0.5">
                {coLocatedEntries.map((coEntry) => {
                  const isCurrent = coEntry.fixture.id === selectedEntry.fixture.id;
                  return (
                    <button
                      key={coEntry.fixture.id}
                      type="button"
                      data-testid={`shared-landmark-item-${coEntry.fixture.id}`}
                      onClick={() => onSelectFixture(coEntry.fixture.id)}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-medium border transition-colors cursor-pointer text-left max-w-full truncate ${
                        isCurrent
                          ? 'bg-[#D89C42] border-[#D89C42] text-[#0D0B09] font-semibold'
                          : 'bg-[#110E0B] border-[#F5ECE0]/18 text-[#E6DDD0] hover:border-[#D89C42] hover:text-[#D89C42]'
                      }`}
                    >
                      {coEntry.fixture.name}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Multi-location switcher for street vendors with 2+ selling points */}
          {selectedEntry.fixture.sellingPoints.length > 1 && (
            <div className="pt-2 border-t border-[#F5ECE0]/10 space-y-1.5">
              <p className="text-[11px] font-semibold text-[#D89C42]">
                Người bán này có {selectedEntry.fixture.sellingPoints.length} điểm bán theo khung giờ:
              </p>
              <div className="flex flex-wrap gap-1.5">
                {selectedEntry.fixture.sellingPoints.map((pt, idx) => (
                  <button
                    key={pt.pointId}
                    type="button"
                    data-testid={`quick-preview-point-${idx}`}
                    onClick={() => setPreviewPointIdx(idx)}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-medium border transition-colors cursor-pointer ${
                      idx === previewPointIdx
                        ? 'bg-[#D89C42] border-[#D89C42] text-[#0D0B09]'
                        : 'bg-[#110E0B] border-[#F5ECE0]/15 text-[#C8BBA8] hover:border-[#D89C42]'
                    }`}
                  >
                    {pt.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Quick Preview Actions */}
          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#F5ECE0]/10">
            <Link
              to={`/vendors/${selectedEntry.fixture.slug}`}
              onClick={onPersistStateBeforeNavigate}
              data-testid="quick-preview-profile-link"
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 min-h-[36px] rounded-full bg-[#F5ECE0] text-[#0D0B09] text-[12px] font-semibold hover:bg-[#D89C42] transition-colors"
            >
              <span>Mở hồ sơ</span>
            </Link>

            {selectedEntry.candidatePlace ? (
              <VendorNavigationAction
                place={selectedEntry.candidatePlace}
                compact
                testIdPrefix="quick-preview-gmaps"
              />
            ) : navPolicy?.allowed && navPolicy.liveUrl ? (
              <a
                href={navPolicy.liveUrl}
                target="_blank"
                rel="noopener noreferrer"
                data-testid="quick-preview-nav-enabled"
                title={navPolicy.reason}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-full border border-[#D89C42] bg-[#D89C42]/18 text-[#F5ECE0] text-[12px] font-semibold hover:bg-[#D89C42] hover:text-[#0D0B09] transition-colors"
              >
                <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{navPolicy.buttonLabel}</span>
              </a>
            ) : (
              <button
                type="button"
                data-testid="quick-preview-nav-disabled"
                disabled
                title={navPolicy?.reason}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-full border border-[#F5ECE0]/15 bg-[#110E0B] text-[#7E7366] text-[12px] font-medium cursor-not-allowed"
              >
                <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{navPolicy?.buttonLabel ?? 'Chỉ đường chưa mở (Demo)'}</span>
              </button>
            )}

            <button
              type="button"
              data-testid="quick-preview-report-btn"
              onClick={() =>
                onOpenReportForFixture(selectedEntry.fixture.id, selectedEntry.fixture.name)
              }
              className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-full border border-[#E06B6B]/35 text-[#F29C9C] text-[12px] font-medium hover:bg-[#9B2929]/20 transition-colors cursor-pointer"
            >
              <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Báo cáo</span>
            </button>
          </div>
        </article>
      )}

      {/* Mandatory Unobscured Attribution Bar (OpenFreeMap + OpenMapTiles + OSM) */}
      <div
        data-testid="map-attribution-bar"
        className="absolute bottom-1.5 right-2 z-10 px-2.5 py-1 rounded-md bg-[#0D0B09]/88 border border-[#F5ECE0]/15 text-[10px] text-[#C8BBA8] leading-none"
      >
        <a
          href="https://openfreemap.org/"
          target="_blank"
          rel="noopener noreferrer"
          className="hover:text-[#D89C42] underline underline-offset-2"
        >
          OpenFreeMap
        </a>{' '}
        ©{' '}
        <a
          href="https://www.openmaptiles.org/"
          target="_blank"
          rel="noopener noreferrer"
          className="hover:text-[#D89C42] underline underline-offset-2"
        >
          OpenMapTiles
        </a>{' '}
        · Data ©{' '}
        <a
          href="https://www.openstreetmap.org/copyright"
          target="_blank"
          rel="noopener noreferrer"
          className="hover:text-[#D89C42] underline underline-offset-2"
        >
          OpenStreetMap contributors
        </a>
      </div>
    </div>
  );
}
