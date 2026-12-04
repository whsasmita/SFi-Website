import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  fetchSpatialStatistics,
  fetchProvinces,
  fetchMapViewport,
} from '../services/api.js';

const DEFAULT_THAILAND_BBOX = {
  west: 97.0,
  south: 5.5,
  east: 106.0,
  north: 20.6,
};

function quantizeBbox(bbox) {
  if (!bbox) return DEFAULT_THAILAND_BBOX;
  // Quantize to 0.05 deg (~5.5 km) so tiny micro-pans hit the cache instead of busting keys
  const q = (v) => Math.round(Number(v) * 20) / 20;
  return {
    west: q(bbox.west),
    south: q(bbox.south),
    east: q(bbox.east),
    north: q(bbox.north),
  };
}

/**
 * `useMapData` Hook — Viewport-Driven Spatial Pipeline
 * - Splits initial parallel queries (`GetStats` + `GetProvincesList`) so map renders immediately on frame 1.
 * - Debounces `bbox + zoom` updates by 300ms on `moveend`.
 * - Cancels stale in-flight HTTP requests automatically via `AbortController` (`signal`).
 * - Page-Visibility-aware 60s delta polling (`document.hidden` pauses polling; passes `updatedSince`).
 */
export function useMapData({
  viewport,
  selectedProvinceName = null,
  showFloods = true,
  showEvacuations = true,
  maxMarkers = 500,
  isLiteMode = false,
  enabled = true,
} = {}) {
  const [debouncedViewport, setDebouncedViewport] = useState(() => ({
    bbox: quantizeBbox(viewport?.bbox),
    zoom: Math.round(viewport?.zoom ?? 6),
  }));
  const [isPageVisible, setIsPageVisible] = useState(() =>
    typeof document === 'undefined' ? true : !document.hidden
  );

  const serverTimestampRef = useRef(null);

  // 1. 300ms Debounce on Viewport `bbox + zoom`
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedViewport({
        bbox: quantizeBbox(viewport?.bbox),
        zoom: Math.round(viewport?.zoom ?? 6),
      });
    }, 300);
    return () => clearTimeout(timer);
  }, [
    viewport?.bbox?.west,
    viewport?.bbox?.south,
    viewport?.bbox?.east,
    viewport?.bbox?.north,
    viewport?.zoom,
  ]);

  // 2. Page Visibility Listener (Pauses 60s background polling when tab is hidden)
  useEffect(() => {
    if (typeof document === 'undefined') return undefined;
    const onVisibilityChange = () => {
      setIsPageVisible(!document.hidden);
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () =>
      document.removeEventListener('visibilitychange', onVisibilityChange);
  }, []);

  // 3. Parallel Split Initial Queries (`cache-first` + IndexedDB persisted, deferred until after first paint)
  const statsQuery = useQuery({
    queryKey: ['spatialStatistics'],
    enabled,
    queryFn: ({ signal }) => fetchSpatialStatistics({ signal }),
    staleTime: 10 * 60 * 1000,
  });

  const provincesQuery = useQuery({
    queryKey: ['provincesSummary'],
    enabled,
    queryFn: ({ signal }) => fetchProvinces({ signal }),
    staleTime: 10 * 60 * 1000,
  });

  // 4. Active Layers Filter
  const activeLayers = [];
  if (showFloods) activeLayers.push('FLOOD');
  if (showEvacuations) activeLayers.push('EVACUATION');

  // 5. Viewport Spatial Query (`AbortController` signal cancels stale requests on pan!)
  const viewportQuery = useQuery({
    queryKey: [
      'mapViewport',
      debouncedViewport.bbox,
      debouncedViewport.zoom,
      selectedProvinceName || 'ALL',
      activeLayers.join(','),
      maxMarkers,
    ],
    enabled: enabled && activeLayers.length > 0,
    staleTime: 60 * 1000,
    refetchInterval: isPageVisible && !isLiteMode ? 60 * 1000 : false,
    refetchIntervalInBackground: false,
    queryFn: async ({ signal }) => {
      const payload = await fetchMapViewport(
        {
          bbox: debouncedViewport.bbox,
          zoom: debouncedViewport.zoom,
          province: selectedProvinceName,
          layers: activeLayers,
          limit: maxMarkers,
          updatedSince: serverTimestampRef.current,
        },
        { signal }
      );
      if (payload?.serverTimestamp) {
        serverTimestampRef.current = payload.serverTimestamp;
      }
      return payload;
    },
  });

  return {
    stats: statsQuery.data ?? null,
    provinces: provincesQuery.data ?? [],
    viewportData: viewportQuery.data ?? null,
    isInitialLoading: provincesQuery.isLoading && !provincesQuery.data,
    isViewportFetching: viewportQuery.isFetching,
    error: provincesQuery.error || statsQuery.error || null,
  };
}
