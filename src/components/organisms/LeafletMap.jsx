import {
  useEffect,
  useRef,
  useMemo,
  useState,
  forwardRef,
  useImperativeHandle,
  memo,
  lazy,
  Suspense,
} from 'react';
import { createPortal } from 'react-dom';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import '../../styles/markerPopup.css';
import { MAP_CONFIG } from '../../config/constants.js';
import { formatEnglishAddress } from '../../utils/addressNormalizer.js';
import {
  isLocationInProvince,
  isLocationInDistrict,
  detectDistrict,
  registerGeoJsonFeatures,
} from '../../utils/spatialFilter.js';
import { slugifyProvince } from '../../seo/seoUtils.js';
import {
  fetchLocationPopup,
  prefetchLocationPopup,
  prefetchProvinceDrilldown,
} from '../../services/api.js';
import { CanvasMarkerLayer } from './CanvasMarkerLayer.js';
import MarkerPopupSummary from '../molecules/popup/MarkerPopupSummary.jsx';

const MarkerPopupDetail = lazy(() =>
  import('../molecules/popup/MarkerPopupDetail.jsx')
);

// In-memory cache for async LOD GeoJSON assets
let cachedNationalLowGeo = null;
const cachedProvinceGeoMap = new Map();

async function loadNationalLowGeoJson(signal) {
  if (cachedNationalLowGeo) return cachedNationalLowGeo;
  const res = await fetch('/geo/thailand_provinces_low.json', { signal });
  if (!res.ok) throw new Error(`Failed loading national GeoJSON (${res.status})`);
  cachedNationalLowGeo = await res.json();
  registerGeoJsonFeatures(cachedNationalLowGeo);
  return cachedNationalLowGeo;
}

async function loadProvinceGeoJson(provNameEn, signal) {
  const slug = slugifyProvince(provNameEn);
  if (!slug) return null;
  if (cachedProvinceGeoMap.has(slug)) return cachedProvinceGeoMap.get(slug);
  const res = await fetch(`/geo/provinces/${slug}.json`, { signal });
  if (!res.ok) return null;
  const json = await res.json();
  registerGeoJsonFeatures(json);
  cachedProvinceGeoMap.set(slug, json);
  return json;
}

function getMapBbox(map) {
  if (!map) return { west: 97.0, south: 5.5, east: 106.0, north: 20.6 };
  const b = map.getBounds();
  return {
    west: Number(b.getWest().toFixed(4)),
    south: Number(b.getSouth().toFixed(4)),
    east: Number(b.getEast().toFixed(4)),
    north: Number(b.getNorth().toFixed(4)),
  };
}

function computeDistrictGroups(drilldownData, province) {
  const events = drilldownData?.events || [];
  const evacuations = drilldownData?.evacuations || [];
  const groups = new Map();

  const allLocations = [];
  events.forEach((ev) => {
    (ev.floodLocations || []).forEach((loc) => {
      if (loc.lat != null && loc.lng != null) {
        if (isLocationInProvince(loc, province)) {
          allLocations.push({ ...loc, event: ev });
        }
      }
    });
  });

  allLocations.forEach(({ event, ...loc }) => {
    let dName = detectDistrict(loc);
    if (!dName) dName = loc.nameEn ? `${loc.nameEn} Area` : 'Regional Hazard Zone';

    if (!groups.has(dName)) {
      groups.set(dName, {
        name: dName,
        anchorLoc:
          loc.adminLevel === 2 || loc.category === 'DISTRICT' ? loc : null,
        floodLocations: [],
        evacuationLocations: [],
        events: new Set(),
      });
    }

    const grp = groups.get(dName);
    if (!grp.anchorLoc && (loc.adminLevel === 2 || loc.category === 'DISTRICT')) {
      grp.anchorLoc = loc;
    }
    grp.floodLocations.push(loc);
    grp.events.add(event);
  });

  const validEvacuations = evacuations.filter((evac) =>
    isLocationInProvince(evac, province)
  );
  validEvacuations.forEach((evac) => {
    let matched = false;
    const detectedD = detectDistrict(evac);
    if (detectedD && groups.has(detectedD)) {
      groups.get(detectedD).evacuationLocations.push(evac);
      matched = true;
    } else {
      const normalizedEvacAddr = formatEnglishAddress(
        evac.formattedAddress,
        evac
      ).toLowerCase();
      const evacNameLower = (evac.nameEn || '').toLowerCase();
      for (const [dName, grp] of groups.entries()) {
        const cleanD = dName.replace(/\s+(District|Area)/i, '').toLowerCase();
        if (
          (normalizedEvacAddr && normalizedEvacAddr.includes(cleanD)) ||
          (evacNameLower && evacNameLower.includes(cleanD))
        ) {
          grp.evacuationLocations.push(evac);
          matched = true;
          break;
        }
      }
    }
    if (!matched && groups.size > 0) {
      const firstGrp = groups.values().next().value;
      if (firstGrp) firstGrp.evacuationLocations.push(evac);
    }
  });

  return Array.from(groups.values()).map((grp) => {
    let lat = grp.anchorLoc?.lat;
    let lng = grp.anchorLoc?.lng;

    if (lat == null || lng == null) {
      const firstRealSite = grp.floodLocations.find((s) => s.lat && s.lng);
      if (firstRealSite) {
        lat = firstRealSite.lat;
        lng = firstRealSite.lng;
      } else {
        lat = province?.lat || 13.7563;
        lng = province?.lng || 100.5018;
      }
    }

    return {
      name: grp.name,
      cleanName: grp.name.replace(/\s+District/i, ''),
      lat,
      lng,
      totalHazardSites: grp.floodLocations.length,
      totalEvacSites: grp.evacuationLocations.length,
      eventCount: grp.events.size,
      events: Array.from(grp.events),
      floodLocations: grp.floodLocations,
      evacuationLocations: grp.evacuationLocations,
    };
  });
}

function resolveBasemapTile(basemapId, theme, isMobile) {
  const id = basemapId || (theme === 'dark' ? 'dark' : 'osm');
  const bm = MAP_CONFIG.BASEMAPS?.[id] || MAP_CONFIG.BASEMAPS.osm;
  const url = bm.getUrl ? bm.getUrl(MAP_CONFIG.CARTO_API_KEY) : bm.url;
  return {
    url,
    options: {
      ...bm.options,
      updateWhenIdle: true,
      updateWhenZooming: false,
      keepBuffer: isMobile ? 1 : 2,
    },
  };
}

function findLinkedEventsForSite(site, allEvents = [], isEvac = false) {
  if (!site || !Array.isArray(allEvents)) return [];
  return allEvents.filter((ev) => {
    const candidates = isEvac
      ? ev.evacuationLocations || []
      : [...(ev.floodLocations || []), ...(ev.evacuationLocations || [])];
    return candidates.some(
      (loc) =>
        (loc.id && site.id && String(loc.id) === String(site.id)) ||
        (loc.uri && site.uri && loc.uri === site.uri) ||
        (loc.nameEn &&
          site.nameEn &&
          loc.nameEn.toLowerCase() === site.nameEn.toLowerCase()) ||
        (loc.lat != null &&
          site.lat != null &&
          Math.abs(Number(loc.lat) - Number(site.lat)) < 0.0002 &&
          Math.abs(Number(loc.lng) - Number(site.lng)) < 0.0002)
    );
  });
}

const LeafletMapInner = forwardRef(function LeafletMap(
  {
    theme = 'light',
    basemap = 'osm',
    isMobile = false,
    isLiteMode = false,
    maxMarkers = 500,
    clusterRadius = 56,
    disableMapAnimations = false,
    initialViewport = null,
    provinces = [],
    selectedProvince,
    selectedDistrict,
    focusedEntity,
    drilldownData = { events: [], evacuations: [] },
    showFloods = true,
    showEvacuations = true,
    onProvinceSelect,
    onDistrictSelect,
    onOpenEventKg,
    telemetryBusRef,
    onViewportSettled,
  },
  ref
) {
  const isMobileRef = useRef(isMobile);
  useEffect(() => {
    isMobileRef.current = isMobile;
  }, [isMobile]);

  const mapContainerRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const canvasRendererRef = useRef(null);
  const canvasMarkerLayerRef = useRef(null);
  const clusterWorkerRef = useRef(null);
  const clusterReqSeqRef = useRef(0);
  const sharedPopupRef = useRef(null);
  const openingPopupGuardRef = useRef(false);
  const switchingToSheetGuardRef = useRef(false);

  const baseTileLayerRef = useRef(null);
  const activeTileKeyRef = useRef(null);
  const boundaryLayerRef = useRef(null);
  const boundaryChunkCancelRef = useRef(null);
  const activeProvDetailGeoRef = useRef(null);

  const callbacksRef = useRef({
    onProvinceSelect,
    onDistrictSelect,
    onOpenEventKg,
    onViewportSettled,
  });
  useEffect(() => {
    callbacksRef.current = {
      onProvinceSelect,
      onDistrictSelect,
      onOpenEventKg,
      onViewportSettled,
    };
  }, [onProvinceSelect, onDistrictSelect, onOpenEventKg, onViewportSettled]);

  const [activePopup, setActivePopup] = useState(null);
  const [workerClusterItems, setWorkerClusterItems] = useState([]);
  const [currentZoom, setCurrentZoom] = useState(
    () => initialViewport?.z ?? MAP_CONFIG.DEFAULT_ZOOM
  );

  const popupMountEl = useMemo(() => {
    if (typeof document === 'undefined') return null;
    const el = document.createElement('div');
    el.className = 'sifi-popup-react-mount';
    L.DomEvent.disableClickPropagation(el);
    L.DomEvent.disableScrollPropagation(el);
    return el;
  }, []);

  const openMarkerPopup = async ({
    site,
    events = [],
    role = 'flood',
    initialMode = 'summary',
  }) => {
    if (!site || site.lat == null || site.lng == null) return;
    const map = mapInstanceRef.current;
    const popup = sharedPopupRef.current;

    openingPopupGuardRef.current = true;
    setActivePopup({ site, events, role, mode: initialMode });

    if (
      map &&
      popup &&
      popupMountEl &&
      !(isMobileRef.current && initialMode === 'detail')
    ) {
      popup
        .setLatLng([Number(site.lat), Number(site.lng)])
        .setContent(popupMountEl)
        .openOn(map);
    } else if (map && isMobileRef.current && initialMode === 'detail') {
      map.closePopup();
    }

    setTimeout(() => {
      openingPopupGuardRef.current = false;
    }, 0);

    // Level 2 On-Demand Popup Enrichment (< 0.5 KB gzip) if events aren't hydrated yet
    if ((!events || events.length === 0) && site.id) {
      const popupSummary = await fetchLocationPopup(site.id, role);
      if (popupSummary?.latestReport) {
        const synthesizedEvent = {
          articleId: popupSummary.latestReport.articleId,
          titleEn: popupSummary.latestReport.titleEn,
          publishDate: popupSummary.latestReport.publishDate,
          times: popupSummary.latestReport.times || [],
          impacts: popupSummary.latestReport.primaryImpact
            ? [popupSummary.latestReport.primaryImpact]
            : [],
          floodLocations: [site],
        };
        setActivePopup((prev) =>
          prev && String(prev.site?.id) === String(site.id)
            ? {
                ...prev,
                site: { ...prev.site, ...popupSummary },
                events: prev.events?.length ? prev.events : [synthesizedEvent],
              }
            : prev
        );
      }
    }
  };

  const handleCloseActivePopup = () => {
    openingPopupGuardRef.current = true;
    mapInstanceRef.current?.closePopup();
    setActivePopup(null);
    setTimeout(() => {
      openingPopupGuardRef.current = false;
    }, 0);
  };

  const handleExpandToDetail = () => {
    if (isMobileRef.current) {
      switchingToSheetGuardRef.current = true;
      mapInstanceRef.current?.closePopup();
      setActivePopup((prev) => (prev ? { ...prev, mode: 'detail' } : null));
      setTimeout(() => {
        switchingToSheetGuardRef.current = false;
      }, 0);
    } else {
      setActivePopup((prev) => (prev ? { ...prev, mode: 'detail' } : null));
    }
  };

  useEffect(() => {
    if (!activePopup || isMobile) return;
    const frame = requestAnimationFrame(() => {
      sharedPopupRef.current?.update();
    });
    return () => cancelAnimationFrame(frame);
  }, [activePopup?.mode, activePopup?.site, isMobile]);

  const districtGroups = useMemo(() => {
    if (!selectedProvince) return [];
    return computeDistrictGroups(drilldownData, selectedProvince);
  }, [drilldownData, selectedProvince]);

  useImperativeHandle(ref, () => ({
    zoomIn() {
      mapInstanceRef.current?.zoomIn();
    },
    zoomOut() {
      mapInstanceRef.current?.zoomOut();
    },
    resetToThailand() {
      handleCloseActivePopup();
      const map = mapInstanceRef.current;
      if (!map) return;
      if (disableMapAnimations) {
        map.setView(MAP_CONFIG.DEFAULT_CENTER, MAP_CONFIG.DEFAULT_ZOOM);
      } else {
        map.flyTo(MAP_CONFIG.DEFAULT_CENTER, MAP_CONFIG.DEFAULT_ZOOM, {
          duration: 0.65,
        });
      }
    },
    invalidateSize() {
      mapInstanceRef.current?.invalidateSize();
    },
  }));

  // Helper: Incrementally add GeoJSON features in idle chunks so main thread never blocks > 50ms
  const mountNationalBoundariesChunked = (geoJson) => {
    const map = mapInstanceRef.current;
    const renderer = canvasRendererRef.current;
    if (!map || !renderer || boundaryLayerRef.current || !geoJson) return;

    boundaryChunkCancelRef.current?.();

    const isDarkVisual = basemap === 'dark' || theme === 'dark';
    const style = isDarkVisual
      ? MAP_CONFIG.BOUNDARY_STYLES.DARK
      : MAP_CONFIG.BOUNDARY_STYLES.LIGHT;

    const layer = L.geoJSON(null, {
      renderer,
      interactive: false,
      style: () => style,
    }).addTo(map);
    boundaryLayerRef.current = layer;

    const features = Array.isArray(geoJson.features) ? geoJson.features : [];
    const CHUNK_SIZE = 16;
    let index = 0;
    let cancelled = false;
    let handle = null;

    const scheduleNext = (fn) => {
      if (typeof window.requestIdleCallback === 'function') {
        handle = window.requestIdleCallback(fn, { timeout: 220 });
      } else {
        handle = setTimeout(fn, 16);
      }
    };

    const processChunk = () => {
      if (cancelled || !mapInstanceRef.current || boundaryLayerRef.current !== layer) {
        return;
      }
      const end = Math.min(index + CHUNK_SIZE, features.length);
      for (let i = index; i < end; i += 1) {
        layer.addData(features[i]);
      }
      index = end;
      if (index < features.length) {
        scheduleNext(processChunk);
      } else {
        scheduleNext(() => {
          if (!cancelled) registerGeoJsonFeatures(geoJson);
        });
      }
    };

    scheduleNext(processChunk);

    boundaryChunkCancelRef.current = () => {
      cancelled = true;
      if (handle !== null) {
        if (typeof window.cancelIdleCallback === 'function') {
          window.cancelIdleCallback(handle);
        } else {
          clearTimeout(handle);
        }
      }
    };
  };

  // 1. Lazy Web Worker Spawner for `supercluster` & Off-Thread GeoJSON Parsing
  const ensureClusterWorker = () => {
    if (clusterWorkerRef.current || typeof Worker === 'undefined') {
      return clusterWorkerRef.current;
    }
    const worker = new Worker(
      new URL('../../workers/cluster.worker.js', import.meta.url),
      { type: 'module' }
    );
    clusterWorkerRef.current = worker;

    worker.onmessage = (e) => {
      const msg = e.data;
      if (!msg) return;
      if (msg.type === 'CLUSTERS_READY') {
        if (msg.requestId === clusterReqSeqRef.current) {
          setWorkerClusterItems(msg.items || []);
        }
      } else if (msg.type === 'GEOJSON_READY' && msg.geoJson) {
        cachedNationalLowGeo = msg.geoJson;
        mountNationalBoundariesChunked(msg.geoJson);
      } else if (msg.type === 'GEOJSON_ERROR') {
        loadNationalLowGeoJson(new AbortController().signal)
          .then((geoJson) => {
            mountNationalBoundariesChunked(geoJson);
          })
          .catch((error) => {
            console.warn('National GeoJSON load skipped:', error.message);
          });
      } else if (msg.type === 'EXPANSION_ZOOM') {
        const map = mapInstanceRef.current;
        if (map && msg.lat != null && msg.lng != null) {
          if (disableMapAnimations) {
            map.setView([msg.lat, msg.lng], msg.expansionZoom);
          } else {
            map.flyTo([msg.lat, msg.lng], msg.expansionZoom, { duration: 0.45 });
          }
        }
      }
    };

    return worker;
  };

  useEffect(() => {
    return () => {
      boundaryChunkCancelRef.current?.();
      clusterWorkerRef.current?.terminate();
      clusterWorkerRef.current = null;
    };
  }, []);

  // 2. Initialize Leaflet Map with Pure Canvas Renderer & Mobile Tile Optimizations
  useEffect(() => {
    if (!mapContainerRef.current) return undefined;

    if (mapInstanceRef.current) {
      mapInstanceRef.current.remove();
      mapInstanceRef.current = null;
    }

    const startCenter =
      initialViewport?.lat != null && initialViewport?.lng != null
        ? [initialViewport.lat, initialViewport.lng]
        : MAP_CONFIG.DEFAULT_CENTER;
    const startZoom =
      initialViewport?.z != null ? initialViewport.z : MAP_CONFIG.DEFAULT_ZOOM;

    const canvasRenderer = L.canvas({ padding: 0.35 });
    canvasRendererRef.current = canvasRenderer;

    const map = L.map(mapContainerRef.current, {
      center: startCenter,
      zoom: startZoom,
      minZoom: MAP_CONFIG.MIN_ZOOM,
      maxZoom: MAP_CONFIG.MAX_ZOOM,
      zoomControl: false,
      attributionControl: true,
      preferCanvas: true,
      renderer: canvasRenderer,
      fadeAnimation: !disableMapAnimations,
      zoomAnimation: !disableMapAnimations,
      markerZoomAnimation: false,
    });

    if (map.attributionControl) {
      map.attributionControl.setPrefix(
        '<a href="https://leafletjs.com" target="_blank" rel="noopener noreferrer">Leaflet</a>'
      );
    }

    L.control
      .scale({ metric: true, imperial: false, position: 'bottomleft' })
      .addTo(map);

    const sharedPopup = L.popup({
      closeButton: false,
      className: 'sifi-leaflet-react-popup',
      maxWidth: 360,
      minWidth: 280,
      offset: [0, -6],
      autoPan: true,
      autoPanPaddingTopLeft: [16, 125],
      autoPanPaddingBottomRight: [68, 48],
    });
    sharedPopupRef.current = sharedPopup;

    const tileConfig = resolveBasemapTile(basemap, theme, isMobileRef.current);
    baseTileLayerRef.current = L.tileLayer(tileConfig.url, tileConfig.options).addTo(
      map
    );
    activeTileKeyRef.current = `${basemap}:${theme}:${isMobileRef.current}`;

    // Single Hardware-Accelerated `<canvas>` Marker Layer (0 DOM Marker Elements!)
    const markerLayer = new CanvasMarkerLayer({
      theme,
      maxMarkers,
      isLiteMode,
      onItemClick: (item) => handleCanvasItemClickRef.current?.(item),
      onItemPrefetch: (item) => handleCanvasItemPrefetchRef.current?.(item),
    });
    markerLayer.addTo(map);
    canvasMarkerLayerRef.current = markerLayer;

    mapInstanceRef.current = map;

    // Defer National GeoJSON fetch & JSON.parse into Web Worker during browser idle time (0ms main-thread parse!)
    const geoAbort = new AbortController();
    const loadBoundariesWhenIdle = () => {
      if (cachedNationalLowGeo) {
        mountNationalBoundariesChunked(cachedNationalLowGeo);
        return;
      }

      const worker = ensureClusterWorker();
      if (worker) {
        worker.postMessage({
          type: 'FETCH_GEOJSON',
          requestId: Date.now(),
          url: '/geo/thailand_provinces_low.json',
        });
        return;
      }

      loadNationalLowGeoJson(geoAbort.signal)
        .then((geoData) => {
          mountNationalBoundariesChunked(geoData);
        })
        .catch((err) => {
          if (err.name !== 'AbortError') {
            console.warn('National GeoJSON load skipped:', err.message);
          }
        });
    };

    const idleHandle =
      typeof window.requestIdleCallback === 'function'
        ? window.requestIdleCallback(loadBoundariesWhenIdle, { timeout: 1800 })
        : setTimeout(loadBoundariesWhenIdle, 450);

    // Emit initial telemetry (skip immediate URL mutation on initial mount)
    const c = map.getCenter();
    const z = map.getZoom();
    telemetryBusRef?.current?.({
      lat: c.lat,
      lng: c.lng,
      zoom: z,
      mode: 'center',
    });

    const hasFinePointer =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(hover: hover) and (pointer: fine)').matches;

    let rafId = null;
    const handleMouseMove = (e) => {
      if (!hasFinePointer || rafId !== null) return;
      const { lat, lng } = e.latlng;
      const zoomNow = map.getZoom();
      rafId = requestAnimationFrame(() => {
        rafId = null;
        telemetryBusRef?.current?.({
          lat,
          lng,
          zoom: zoomNow,
          mode: 'cursor',
        });
      });
    };

    let moveEndTimer = null;
    const handleMoveEnd = () => {
      const center = map.getCenter();
      const zoomNow = map.getZoom();
      setCurrentZoom(zoomNow);
      telemetryBusRef?.current?.({
        lat: center.lat,
        lng: center.lng,
        zoom: zoomNow,
        mode: 'center',
      });

      const bboxNow = getMapBbox(map);
      if (clusterWorkerRef.current) {
        clusterReqSeqRef.current += 1;
        clusterWorkerRef.current.postMessage({
          type: 'GET_CLUSTERS',
          requestId: clusterReqSeqRef.current,
          bbox: bboxNow,
          zoom: zoomNow,
          limit: maxMarkers,
        });
      }

      clearTimeout(moveEndTimer);
      moveEndTimer = setTimeout(() => {
        callbacksRef.current.onViewportSettled?.({
          lat: center.lat,
          lng: center.lng,
          zoom: zoomNow,
          bbox: bboxNow,
        });
      }, 300);
    };

    const handlePopupClose = (e) => {
      if (
        e.popup === sharedPopup &&
        !openingPopupGuardRef.current &&
        !switchingToSheetGuardRef.current
      ) {
        setActivePopup(null);
      }
    };

    if (hasFinePointer) {
      map.on('mousemove', handleMouseMove);
    }
    map.on('moveend', handleMoveEnd);
    map.on('zoomend', handleMoveEnd);
    map.on('popupclose', handlePopupClose);

    let resizeObserver = null;
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(() => {
        map.invalidateSize({ pan: false });
      });
      resizeObserver.observe(mapContainerRef.current);
    }

    return () => {
      geoAbort.abort();
      if (typeof window.cancelIdleCallback === 'function') {
        window.cancelIdleCallback(idleHandle);
      } else {
        clearTimeout(idleHandle);
      }
      clearTimeout(moveEndTimer);
      if (rafId !== null) cancelAnimationFrame(rafId);
      resizeObserver?.disconnect();
      map.off('mousemove', handleMouseMove);
      map.off('moveend', handleMoveEnd);
      map.off('zoomend', handleMoveEnd);
      map.off('popupclose', handlePopupClose);
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }
    };
  }, []);

  // 3. Canvas Marker Click & Hover/Touch Prefetch Handlers
  const handleCanvasItemClickRef = useRef(null);
  const handleCanvasItemPrefetchRef = useRef(null);

  handleCanvasItemClickRef.current = (item) => {
    if (!item) return;
    if (item.isCluster) {
      clusterWorkerRef.current?.postMessage({
        type: 'GET_EXPANSION_ZOOM',
        clusterId: item.clusterId,
        lat: item.lat,
        lng: item.lng,
      });
      return;
    }

    if (item.kind === 'province' && item.provinceObj) {
      callbacksRef.current.onProvinceSelect?.(item.provinceObj);
      return;
    }

    if (item.kind === 'district' && item.districtObj) {
      callbacksRef.current.onDistrictSelect?.(item.districtObj);
      return;
    }

    if (item.kind === 'flood' || item.kind === 'evac' || item.kind === 'focus') {
      openMarkerPopup({
        site: item.site || item,
        events: item.events || [],
        role: item.role || (item.kind === 'evac' ? 'evac' : 'flood'),
        initialMode: 'summary',
      });
    }
  };

  handleCanvasItemPrefetchRef.current = (item) => {
    if (!item || item.isCluster) return;
    if (item.kind === 'province' && item.provinceObj?.nameEn) {
      prefetchProvinceDrilldown(item.provinceObj.nameEn);
    } else if ((item.kind === 'flood' || item.kind === 'evac') && item.id) {
      prefetchLocationPopup(item.id, item.kind === 'evac' ? 'EVACUATION' : 'FLOOD');
    }
  };

  // Sync theme & marker limits to CanvasMarkerLayer
  useEffect(() => {
    canvasMarkerLayerRef.current?.setConfig({
      theme,
      maxMarkers,
      isLiteMode,
    });
  }, [theme, maxMarkers, isLiteMode]);

  // 4. React to Basemap or Theme Changes (Skip redundant swap on initial mount)
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    const nextTileKey = `${basemap}:${theme}:${isMobile}`;
    if (activeTileKeyRef.current !== nextTileKey) {
      activeTileKeyRef.current = nextTileKey;
      if (baseTileLayerRef.current) {
        map.removeLayer(baseTileLayerRef.current);
      }
      const tileConfig = resolveBasemapTile(basemap, theme, isMobile);
      const newTileLayer = L.tileLayer(tileConfig.url, tileConfig.options);
      newTileLayer.addTo(map);
      newTileLayer.bringToBack();
      baseTileLayerRef.current = newTileLayer;
    }

    if (boundaryLayerRef.current && !selectedProvince) {
      const isDarkVisual = basemap === 'dark' || theme === 'dark';
      boundaryLayerRef.current.setStyle(
        isDarkVisual
          ? MAP_CONFIG.BOUNDARY_STYLES.DARK
          : MAP_CONFIG.BOUNDARY_STYLES.LIGHT
      );
    }
  }, [basemap, theme, isMobile, selectedProvince]);

  // 5. Drilldown Camera + Per-Province High-Detail GeoJSON Loading
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return undefined;

    if (!focusedEntity) {
      handleCloseActivePopup();
    }

    const abortCtrl = new AbortController();

    if (selectedProvince) {
      if (boundaryLayerRef.current) {
        const dimmedStyle =
          theme === 'dark' || basemap === 'dark'
            ? MAP_CONFIG.BOUNDARY_STYLES.DIMMED_DARK
            : MAP_CONFIG.BOUNDARY_STYLES.DIMMED_LIGHT;
        boundaryLayerRef.current.setStyle(dimmedStyle);
      }

      loadProvinceGeoJson(selectedProvince.nameEn, abortCtrl.signal)
        .then((provFeature) => {
          if (!mapInstanceRef.current || !provFeature) return;
          if (activeProvDetailGeoRef.current) {
            mapInstanceRef.current.removeLayer(activeProvDetailGeoRef.current);
          }
          activeProvDetailGeoRef.current = L.geoJSON(provFeature, {
            renderer: canvasRendererRef.current,
            interactive: false,
            style: () => MAP_CONFIG.BOUNDARY_STYLES.SELECTED,
          }).addTo(mapInstanceRef.current);
        })
        .catch(() => {});

      if (!selectedDistrict && selectedProvince.lat && selectedProvince.lng) {
        if (disableMapAnimations) {
          map.setView(
            [selectedProvince.lat, selectedProvince.lng],
            MAP_CONFIG.DRILLDOWN_ZOOM
          );
        } else {
          map.flyTo(
            [selectedProvince.lat, selectedProvince.lng],
            MAP_CONFIG.DRILLDOWN_ZOOM,
            { duration: 0.65 }
          );
        }
      } else if (
        selectedDistrict &&
        selectedDistrict.lat &&
        selectedDistrict.lng
      ) {
        const targetZoom = selectedDistrict.isAll ? MAP_CONFIG.DRILLDOWN_ZOOM : 12;
        if (disableMapAnimations) {
          map.setView([selectedDistrict.lat, selectedDistrict.lng], targetZoom);
        } else {
          map.flyTo([selectedDistrict.lat, selectedDistrict.lng], targetZoom, {
            duration: 0.65,
          });
        }
      }
    } else if (!focusedEntity) {
      if (activeProvDetailGeoRef.current) {
        map.removeLayer(activeProvDetailGeoRef.current);
        activeProvDetailGeoRef.current = null;
      }
    }

    return () => abortCtrl.abort();
  }, [selectedProvince, selectedDistrict, disableMapAnimations]);

  // 6. Push Level 3 Points into `cluster.worker.js` Off Main Thread
  useEffect(() => {
    if (!selectedProvince || !selectedDistrict) {
      setWorkerClusterItems([]);
      return;
    }

    const locationEventMap = new Map();
    const allEvents = drilldownData?.events || [];

    if (showFloods) {
      allEvents.forEach((event) => {
        (event.floodLocations || []).forEach((loc) => {
          if (loc.lat == null || loc.lng == null) return;
          if (!isLocationInDistrict(loc, selectedDistrict, selectedProvince)) {
            return;
          }
          const key = `${Number(loc.lat).toFixed(5)}_${Number(loc.lng).toFixed(5)}`;
          if (!locationEventMap.has(key)) {
            locationEventMap.set(key, { locInfo: loc, events: [] });
          }
          locationEventMap.get(key).events.push(event);
        });
      });
    }

    const rawPoints = [];
    locationEventMap.forEach(({ locInfo, events }) => {
      rawPoints.push({
        id: locInfo.id,
        kind: 'flood',
        role: 'flood',
        lat: Number(locInfo.lat),
        lng: Number(locInfo.lng),
        site: locInfo,
        events,
      });
    });

    if (showEvacuations) {
      const rawEvacuations = drilldownData?.evacuations || [];
      rawEvacuations
        .filter((loc) =>
          isLocationInDistrict(loc, selectedDistrict, selectedProvince)
        )
        .forEach((loc) => {
          if (loc.lat == null || loc.lng == null) return;
          const linkedEvents = findLinkedEventsForSite(loc, allEvents, true);
          rawPoints.push({
            id: loc.id,
            kind: 'evac',
            role: 'evac',
            lat: Number(loc.lat),
            lng: Number(loc.lng),
            site: loc,
            events: linkedEvents,
          });
        });
    }

    const map = mapInstanceRef.current;
    const bbox = getMapBbox(map);
    const zoom = map ? map.getZoom() : 11;

    const worker = ensureClusterWorker();
    if (worker) {
      clusterReqSeqRef.current += 1;
      worker.postMessage({
        type: 'LOAD_POINTS',
        requestId: clusterReqSeqRef.current,
        points: rawPoints,
        radius: clusterRadius,
        maxZoom: 15,
        bbox,
        zoom,
        limit: maxMarkers,
      });
    } else {
      setWorkerClusterItems(rawPoints.slice(0, maxMarkers));
    }
  }, [
    selectedProvince,
    selectedDistrict,
    drilldownData,
    showFloods,
    showEvacuations,
    clusterRadius,
    maxMarkers,
  ]);

  // 7. Focused Entity Camera + Popup Trigger
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map || !focusedEntity || focusedEntity.lat == null || focusedEntity.lng == null) {
      return;
    }

    if (disableMapAnimations) {
      map.setView([focusedEntity.lat, focusedEntity.lng], 13);
    } else {
      map.flyTo([focusedEntity.lat, focusedEntity.lng], 13, { duration: 0.65 });
    }

    const isEvac =
      focusedEntity.type === 'EvacuationHub' ||
      focusedEntity.semantic_role === 'EVACUATION';

    const linkedEvents = findLinkedEventsForSite(
      focusedEntity,
      drilldownData?.events || [],
      isEvac
    );
    const eventsList =
      linkedEvents.length > 0
        ? linkedEvents
        : focusedEntity.event
          ? [focusedEntity.event]
          : [];

    openMarkerPopup({
      site: focusedEntity,
      events: eventsList,
      role: isEvac ? 'evac' : 'flood',
      initialMode: focusedEntity.openInDetail ? 'detail' : 'summary',
    });
  }, [focusedEntity, drilldownData?.events, disableMapAnimations]);

  // 8. Feed Active Hierarchy Items into Single `<canvas>` Layer (Hiding Detail Layers at Low Zoom)
  useEffect(() => {
    const canvasLayer = canvasMarkerLayerRef.current;
    if (!canvasLayer) return;

    let items = [];

    if (!selectedProvince) {
      // Level 1: National Province Summary Badges
      items = provinces
        .filter((p) => p.lat != null && p.lng != null)
        .map((p) => ({
          id: p.id,
          kind: 'province',
          lat: Number(p.lat),
          lng: Number(p.lng),
          cleanName: p.nameEn.replace(/\s+Province/i, ''),
          eventCount: p.eventCount || 0,
          provinceObj: p,
        }));
    } else if (!selectedDistrict || currentZoom < 8) {
      // Level 2: District Pillar Badges (Detail points automatically hidden if user zooms out < 8)
      items = districtGroups
        .filter((d) => d.lat != null && d.lng != null)
        .map((d) => ({
          id: d.name,
          kind: 'district',
          lat: Number(d.lat),
          lng: Number(d.lng),
          cleanName: d.cleanName,
          totalHazardSites: d.totalHazardSites,
          eventCount: d.eventCount,
          districtObj: d,
        }));
    } else {
      // Level 3: Supercluster Web Worker Output (Clusters + Individual Flood/Evac Points)
      items = workerClusterItems;
    }

    if (focusedEntity && focusedEntity.lat != null && focusedEntity.lng != null) {
      const isEvac =
        focusedEntity.type === 'EvacuationHub' ||
        focusedEntity.semantic_role === 'EVACUATION';
      items = [
        ...items,
        {
          id: focusedEntity.id || 'focus-pin',
          kind: isEvac ? 'evac' : 'flood',
          role: isEvac ? 'evac' : 'flood',
          isFocused: true,
          lat: Number(focusedEntity.lat),
          lng: Number(focusedEntity.lng),
          site: focusedEntity,
          events: findLinkedEventsForSite(
            focusedEntity,
            drilldownData?.events || [],
            isEvac
          ),
        },
      ];
    }

    canvasLayer.setItems(items);
  }, [
    provinces,
    selectedProvince,
    selectedDistrict,
    districtGroups,
    workerClusterItems,
    focusedEntity,
    currentZoom,
    drilldownData?.events,
  ]);

  const showInLeafletBubble =
    activePopup && !(isMobile && activePopup.mode === 'detail');
  const showAsMobileBottomSheet =
    activePopup && isMobile && activePopup.mode === 'detail';

  return (
    <div className="sifi-leaflet-wrapper">
      <div id="leaflet-map" ref={mapContainerRef} />

      {showInLeafletBubble &&
        popupMountEl &&
        createPortal(
          activePopup.mode === 'summary' ? (
            <MarkerPopupSummary
              site={activePopup.site}
              events={activePopup.events}
              role={activePopup.role}
              onClose={handleCloseActivePopup}
              onOpenDetail={handleExpandToDetail}
            />
          ) : (
            <Suspense fallback={null}>
              <MarkerPopupDetail
                site={activePopup.site}
                events={activePopup.events}
                role={activePopup.role}
                isBottomSheet={false}
                onClose={handleCloseActivePopup}
                onOpenKgPip={(ev, siteObj) => {
                  onOpenEventKg?.(ev, siteObj);
                }}
              />
            </Suspense>
          ),
          popupMountEl
        )}

      {showAsMobileBottomSheet && (
        <Suspense fallback={null}>
          <MarkerPopupDetail
            site={activePopup.site}
            events={activePopup.events}
            role={activePopup.role}
            isBottomSheet={true}
            onClose={handleCloseActivePopup}
            onOpenKgPip={(ev, siteObj) => {
              handleCloseActivePopup();
              onOpenEventKg?.(ev, siteObj);
            }}
          />
        </Suspense>
      )}
    </div>
  );
});

/**
 * Memoized Map Container — Strict Separation of Map State from UI Panel/Modal State
 * Opening drawers, switching tabs, or typing in SearchBox triggers ZERO map re-renders.
 */
const LeafletMap = memo(LeafletMapInner, (prev, next) => {
  return (
    prev.theme === next.theme &&
    prev.basemap === next.basemap &&
    prev.isMobile === next.isMobile &&
    prev.isLiteMode === next.isLiteMode &&
    prev.maxMarkers === next.maxMarkers &&
    prev.clusterRadius === next.clusterRadius &&
    prev.disableMapAnimations === next.disableMapAnimations &&
    prev.provinces === next.provinces &&
    prev.selectedProvince === next.selectedProvince &&
    prev.selectedDistrict === next.selectedDistrict &&
    prev.focusedEntity === next.focusedEntity &&
    prev.drilldownData === next.drilldownData &&
    prev.showFloods === next.showFloods &&
    prev.showEvacuations === next.showEvacuations
  );
});

export default LeafletMap;
