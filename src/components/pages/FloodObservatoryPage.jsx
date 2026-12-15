import {
  useEffect,
  useState,
  useRef,
  useMemo,
  lazy,
  Suspense,
  useCallback,
  startTransition,
} from 'react';
import taLogo from '../../assets/TA-64.png';
import provincesSeoIndex from '../../data/provincesSeoIndex.json';
import { THEME_CONFIG, MAP_CONFIG } from '../../config/constants.js';
import {
  fetchProvinceDrilldown,
  fetchProvinceEventsPage,
  fetchFloodEventById,
} from '../../services/api.js';
import { useDeviceCapabilities } from '../../hooks/useDeviceCapabilities.js';
import { useMapData } from '../../hooks/useMapData.js';
import { useSifiRouter, replaceMapStateInUrl } from '../../router/sifiRouter.js';
import {
  SITE_URL,
  slugifyProvince,
  buildProvincePath,
  buildEventPath,
} from '../../seo/seoUtils.js';
import {
  buildHomeJsonLd,
  buildProvinceJsonLd,
  buildEventJsonLd,
} from '../../seo/jsonLdTemplates.js';

// Core Above-the-Fold Shell & SEO Components
import SEO from '../seo/SEO.jsx';
import MapShell from '../templates/MapShell.jsx';
import HeaderBrand from '../molecules/HeaderBrand.jsx';
import SearchBox from '../molecules/SearchBox.jsx';
import MapControls from '../organisms/MapControls.jsx';

// Deferred Heavy Map & Non-Critical Panels (Removed from Critical First-Paint Path)
const NotFoundPage = lazy(() => import('./NotFoundPage.jsx'));
const LeafletMap = lazy(() => import('../organisms/LeafletMap.jsx'));
const CrawlableSeoSummary = lazy(() =>
  import('../seo/CrawlableSeoSummary.jsx')
);
const InspectorSheet = lazy(() => import('../organisms/InspectorSheet.jsx'));
const LayerPanel = lazy(() => import('../organisms/LayerPanel.jsx'));
const BasemapSwitcher = lazy(() => import('../organisms/BasemapSwitcher.jsx'));
const Legend = lazy(() => import('../organisms/Legend.jsx'));
const KGDetailPanel = lazy(() => import('../organisms/KGDetailPanel.jsx'));
const SparqlInspectorModal = lazy(() =>
  import('../organisms/SparqlInspectorModal.jsx')
);
const DataExportModal = lazy(() => import('../organisms/DataExportModal.jsx'));

export default function FloodObservatoryPage() {
  const {
    isMobile,
    isLiteMode,
    maxMarkers,
    clusterRadius,
    disableMapAnimations,
  } = useDeviceCapabilities();
  const { route, navigate } = useSifiRouter();

  const shellRef = useRef(null);
  const mapRef = useRef(null);
  const searchInputRef = useRef(null);
  const telemetryBusRef = useRef(null);
  const drilldownAbortRef = useRef(null);
  const drilldownRequestIdRef = useRef(0);
  const selectedProvinceRef = useRef(null);

  const [viewport, setViewport] = useState(() => ({
    lat: route.mapQuery?.lat ?? MAP_CONFIG.DEFAULT_CENTER[0],
    lng: route.mapQuery?.lng ?? MAP_CONFIG.DEFAULT_CENTER[1],
    zoom: route.mapQuery?.z ?? MAP_CONFIG.DEFAULT_ZOOM,
    bbox: null,
  }));

  // Theme State
  const [theme, setTheme] = useState(() => {
    try {
      const saved = localStorage.getItem(THEME_CONFIG.STORAGE_KEY);
      return saved === 'dark' ? 'dark' : THEME_CONFIG.DEFAULT_THEME;
    } catch {
      return THEME_CONFIG.DEFAULT_THEME;
    }
  });

  const [basemap, setBasemap] = useState(() =>
    theme === 'dark' ? 'dark' : 'osm'
  );

  // Layer Visibility (initialized from URL ?layers=flood,evac if present)
  const [showFloods, setShowFloods] = useState(() =>
    route.mapQuery?.layers ? route.mapQuery.layers.includes('flood') : true
  );
  const [showEvacuations, setShowEvacuations] = useState(() =>
    route.mapQuery?.layers ? route.mapQuery.layers.includes('evac') : true
  );

  // Spatial Selection State
  const [selectedProvince, setSelectedProvince] = useState(null);
  const [selectedDistrict, setSelectedDistrict] = useState(null);
  const [focusedEntity, setFocusedEntity] = useState(null);
  const [drilldownData, setDrilldownData] = useState({
    events: [],
    evacuations: [],
    pageInfo: null,
  });
  const [drilldownLoading, setDrilldownLoading] = useState(false);
  const [loadingMoreEvents, setLoadingMoreEvents] = useState(false);
  const [loadingMessage, setLoadingMessage] = useState(
    'Fetching SIFI Knowledge Graph Spatial Index...'
  );
  const [drilldownError, setDrilldownError] = useState(null);

  // Floating Panels State (Strictly Isolated from LeafletMap Re-renders)
  const [isInspectorOpen, setIsInspectorOpen] = useState(false);
  const [utilityPanel, setUtilityPanel] = useState(null);
  const [isMobileSearchExpanded, setIsMobileSearchExpanded] = useState(false);

  // Research Modals & Knowledge Graph Detail State
  const [isSparqlOpen, setIsSparqlOpen] = useState(false);
  const [activeSparqlQuery] = useState(null);
  const [isExportOpen, setIsExportOpen] = useState(false);
  const [selectedEventForKg, setSelectedEventForKg] = useState(null);
  const [selectedSiteForKg, setSelectedSiteForKg] = useState(null);
  const [routeNotFound, setRouteNotFound] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Defer LeafletMap & GraphQL Data Fetches until AFTER First Paint (Shell-First)
  const [shellPainted, setShellPainted] = useState(false);
  useEffect(() => {
    let idleId = null;
    let timerId = null;
    const triggerHydration = () => {
      startTransition(() => {
        setShellPainted(true);
      });
    };
    const rafId = requestAnimationFrame(() => {
      if (typeof window.requestIdleCallback === 'function') {
        idleId = window.requestIdleCallback(triggerHydration, { timeout: 120 });
      } else {
        timerId = setTimeout(triggerHydration, 60);
      }
    });
    return () => {
      cancelAnimationFrame(rafId);
      if (idleId !== null && typeof window.cancelIdleCallback === 'function') {
        window.cancelIdleCallback(idleId);
      }
      clearTimeout(timerId);
    };
  }, []);

  // 1. Viewport-Driven Spatial Pipeline (`useMapData`: gated on `shellPainted` so 0 fetches block first paint)
  const {
    stats,
    provinces,
    isInitialLoading,
    error: mapDataError,
  } = useMapData({
    viewport,
    selectedProvinceName: selectedProvince?.nameEn || null,
    showFloods,
    showEvacuations,
    maxMarkers,
    isLiteMode,
    enabled: shellPainted,
  });

  const loading = isInitialLoading || drilldownLoading;
  const error =
    drilldownError ||
    (mapDataError
      ? `Failed to connect to GraphQL Gateway: ${mapDataError.message}`
      : null);

  // 2. Load Province Drilldown (Paginated first 25 events + shelters, AbortController + IndexedDB cached)
  const loadProvinceData = useCallback(async (prov) => {
    if (!prov?.nameEn) {
      setDrilldownLoading(false);
      return;
    }

    drilldownAbortRef.current?.abort();
    const abortCtrl = new AbortController();
    drilldownAbortRef.current = abortCtrl;
    const reqId = ++drilldownRequestIdRef.current;

    selectedProvinceRef.current = prov;
    setSelectedProvince(prov);
    setSelectedDistrict(null);
    setFocusedEntity(null);
    setDrilldownData({ events: [], evacuations: [], pageInfo: null });
    setDrilldownLoading(true);
    setLoadingMessage(`Loading disaster records for ${prov.nameEn}...`);
    setDrilldownError(null);

    try {
      const result = await fetchProvinceDrilldown(prov.nameEn, {
        first: 25,
        signal: abortCtrl.signal,
        timeoutMs: 25000,
      });
      if (reqId === drilldownRequestIdRef.current && !abortCtrl.signal.aborted) {
        const safeResult = {
          events: Array.isArray(result?.events) ? result.events : [],
          evacuations: Array.isArray(result?.evacuations)
            ? result.evacuations
            : [],
          pageInfo: result?.pageInfo || null,
        };
        startTransition(() => {
          setDrilldownData(safeResult);
        });
      }
    } catch (err) {
      if (
        reqId === drilldownRequestIdRef.current &&
        err?.name !== 'AbortError'
      ) {
        console.error('Drilldown fetch error:', err);
        setDrilldownError(
          `Failed to load drilldown data for ${prov.nameEn}: ${
            err?.message || 'Unknown error'
          }`
        );
      }
    } finally {
      if (drilldownAbortRef.current === abortCtrl) {
        drilldownAbortRef.current = null;
      }
      if (reqId === drilldownRequestIdRef.current) {
        setDrilldownLoading(false);
      }
    }
  }, []);

  // Cleanup any in-flight drilldown request on unmount
  useEffect(() => {
    return () => {
      drilldownRequestIdRef.current += 1;
      drilldownAbortRef.current?.abort();
      drilldownAbortRef.current = null;
    };
  }, []);

  const handleLoadMoreEvents = useCallback(async () => {
    if (
      !selectedProvince ||
      !drilldownData?.pageInfo?.hasNextPage ||
      loadingMoreEvents
    ) {
      return;
    }
    setLoadingMoreEvents(true);
    try {
      const nextPage = await fetchProvinceEventsPage({
        province: selectedProvince.nameEn,
        first: 25,
        after: drilldownData.pageInfo.endCursor,
      });
      startTransition(() => {
        setDrilldownData((prev) => ({
          ...prev,
          events: [...(prev.events || []), ...(nextPage.events || [])],
          pageInfo: nextPage.pageInfo,
        }));
      });
    } catch (err) {
      console.warn('Load more events failed:', err);
    } finally {
      setLoadingMoreEvents(false);
    }
  }, [selectedProvince, drilldownData?.pageInfo, loadingMoreEvents]);

  // 3. Hydrate Deep-Linked SEO Routes (/provinsi/[slug] & /event/[id]-[slug])
  useEffect(() => {
    if (route.type === 'not-found') {
      setRouteNotFound(true);
      return;
    }
    setRouteNotFound(false);

    if (route.type === 'home') {
      return;
    }

    if (route.type === 'province' && route.slug) {
      const seoProv = provincesSeoIndex.find((p) => p.slug === route.slug);
      const apiProv = provinces.find(
        (p) => slugifyProvince(p.nameEn) === route.slug
      );

      if (!seoProv && provinces.length > 0 && !apiProv) {
        setRouteNotFound(true);
        return;
      }

      const targetProv = apiProv || seoProv;
      const currentProv = selectedProvinceRef.current;
      if (
        targetProv &&
        (!currentProv ||
          slugifyProvince(currentProv.nameEn) !== route.slug)
      ) {
        loadProvinceData(targetProv);
      }
    } else if (route.type === 'event' && route.eventId) {
      if (
        !selectedEventForKg ||
        Number(selectedEventForKg.articleId) !== route.eventId
      ) {
        fetchFloodEventById(route.eventId)
          .then((ev) => {
            if (!ev) {
              setRouteNotFound(true);
              return;
            }
            setSelectedEventForKg(ev);
          })
          .catch(() => {
            setRouteNotFound(true);
          });
      }
    }
  }, [route.type, route.slug, route.eventId, provinces, loadProvinceData]);

  // Sync layer toggles to query params (?layers=) only after user interaction
  const hasMountedLayersRef = useRef(false);
  useEffect(() => {
    if (!hasMountedLayersRef.current) {
      hasMountedLayersRef.current = true;
      return;
    }
    if (route.type === 'not-found') return;
    replaceMapStateInUrl({
      lat: viewport.lat,
      lng: viewport.lng,
      zoom: viewport.zoom,
      showFloods,
      showEvacuations,
    });
  }, [showFloods, showEvacuations, route.type]);

  const handleViewportSettled = useCallback(
    ({ lat, lng, zoom, bbox }) => {
      setViewport({ lat, lng, zoom, bbox });
      if (route.type === 'not-found') return;
      replaceMapStateInUrl({
        lat,
        lng,
        zoom,
        showFloods,
        showEvacuations,
      });
    },
    [showFloods, showEvacuations, route.type]
  );

  useEffect(() => {
    function onFsChange() {
      setIsFullscreen(Boolean(document.fullscreenElement));
      setTimeout(() => mapRef.current?.invalidateSize(), 150);
    }
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const handleThemeToggle = useCallback(() => {
    setTheme((prev) => {
      const nextTheme = prev === 'light' ? 'dark' : 'light';
      setBasemap(nextTheme === 'dark' ? 'dark' : 'osm');
      try {
        localStorage.setItem(THEME_CONFIG.STORAGE_KEY, nextTheme);
      } catch {
        // ignore
      }
      return nextTheme;
    });
  }, []);

  const handleSelectBasemap = useCallback((bmId) => {
    if (bmId === 'osm' || bmId === 'dark') {
      setBasemap(bmId);
    }
  }, []);

  const toggleInspector = useCallback(() => {
    setIsInspectorOpen((prev) => {
      const next = !prev;
      if (next && isMobile) setUtilityPanel(null);
      return next;
    });
  }, [isMobile]);

  const toggleUtilityPanel = useCallback(
    (panelName) => {
      setUtilityPanel((prev) => {
        const next = prev === panelName ? null : panelName;
        if (next && isMobile) setIsInspectorOpen(false);
        return next;
      });
    },
    [isMobile]
  );

  const handleProvinceSelect = useCallback(
    async (prov) => {
      navigate(buildProvincePath(prov.nameEn));
      await loadProvinceData(prov);
    },
    [navigate, loadProvinceData]
  );

  const handleDistrictSelect = useCallback((district) => {
    setSelectedDistrict(district);
  }, []);

  const handleOpenEventKg = useCallback(
    (event, location = null) => {
      setSelectedEventForKg(event);
      setSelectedSiteForKg(location);
      if (event?.articleId) {
        navigate(buildEventPath(event));
      }
    },
    [navigate]
  );

  const handleCloseEventKg = useCallback(() => {
    setSelectedEventForKg(null);
    setSelectedSiteForKg(null);
    if (selectedProvince) {
      navigate(buildProvincePath(selectedProvince.nameEn));
    } else if (route.type === 'event') {
      navigate('/');
    }
  }, [selectedProvince, route.type, navigate]);

  const handleSelectEntity = useCallback(
    async (item) => {
      if (!item) return;

      if (item.type === 'Province') {
        const match =
          provinces.find(
            (p) => p.nameEn.toLowerCase() === item.nameEn.toLowerCase()
          ) || {
            id: item.id,
            nameEn: item.nameEn,
            nameTh: item.nameTh,
            lat: item.lat,
            lng: item.lng,
            eventCount: 0,
          };
        setFocusedEntity(null);
        await handleProvinceSelect(match);
      } else {
        if (item.provinceName) {
          const parentProv = provinces.find((p) =>
            item.provinceName.toLowerCase().includes(p.nameEn.toLowerCase())
          );
          if (
            parentProv &&
            (!selectedProvince || selectedProvince.nameEn !== parentProv.nameEn)
          ) {
            await handleProvinceSelect(parentProv);
          }
        }

        setFocusedEntity({ ...item, openInDetail: false });
      }
    },
    [provinces, selectedProvince, handleProvinceSelect]
  );

  const handleFocusLocation = useCallback(
    (loc) => {
      if (!loc || !loc.lat || !loc.lng) return;
      if (isMobile) {
        setIsInspectorOpen(false);
      }
      setFocusedEntity({
        id: loc.id,
        uri: loc.uri,
        nameEn: loc.nameEn,
        nameTh: loc.nameTh,
        adminLevel: loc.adminLevel,
        category: loc.category,
        lat: loc.lat,
        lng: loc.lng,
        formattedAddress: loc.formattedAddress,
        provinceName: selectedProvince?.nameEn || '',
        type: loc.type === 'evac' ? 'EvacuationHub' : 'FloodSite',
        openInDetail: true,
      });
    },
    [isMobile, selectedProvince?.nameEn]
  );

  const handleResetView = useCallback(() => {
    drilldownRequestIdRef.current += 1;
    drilldownAbortRef.current?.abort();
    drilldownAbortRef.current = null;
    selectedProvinceRef.current = null;
    setSelectedProvince(null);
    setSelectedDistrict(null);
    setFocusedEntity(null);
    setSelectedEventForKg(null);
    setSelectedSiteForKg(null);
    setDrilldownData({ events: [], evacuations: [], pageInfo: null });
    setDrilldownLoading(false);
    setDrilldownError(null);
    navigate('/');
    mapRef.current?.resetToThailand();
  }, [navigate]);

  const handleToggleFullscreen = useCallback(async () => {
    try {
      if (!document.fullscreenElement) {
        const target = shellRef.current || document.documentElement;
        await target.requestFullscreen?.();
      } else {
        await document.exitFullscreen?.();
      }
    } catch (err) {
      console.warn('Fullscreen toggle failed:', err);
    }
  }, []);

  const handleTriggerSearch = useCallback(() => {
    if (isMobile) {
      setIsMobileSearchExpanded(true);
    } else {
      searchInputRef.current?.focus();
    }
  }, [isMobile]);

  // Compute Dynamic SEO Metadata & JSON-LD per Route
  const seoMetadata = useMemo(() => {
    const lang = route.mapQuery?.lang || 'id';
    const themeColor = theme === 'dark' ? '#0f172a' : '#0284c7';

    if (selectedEventForKg) {
      const evTitle =
        selectedEventForKg.titleEn ||
        selectedEventForKg.title ||
        `Kejadian Banjir #${selectedEventForKg.articleId}`;
      const provClean = selectedProvince
        ? selectedProvince.nameEn.replace(/\s+Province/i, '')
        : '';
      const fCount = (selectedEventForKg.floodLocations || []).length;
      const iCount = (selectedEventForKg.impacts || []).length;
      const canonicalPath = buildEventPath(selectedEventForKg);
      const provSlug = provClean ? slugifyProvince(provClean) : null;

      return {
        title: `${evTitle} | SIFI`,
        description: `Detail kejadian banjir #${selectedEventForKg.articleId}${
          provClean ? ` di ${provClean}` : ''
        } pada SIFI: memetakan ${fCount} lokasi terdampak, ${iCount} data dampak bencana, waktu kejadian, dan grafik RDF.`,
        canonicalPath,
        ogType: 'article',
        ogImage: provSlug
          ? `${SITE_URL}/og/provinsi/${provSlug}.svg`
          : `${SITE_URL}/og/og-default.svg`,
        ogImageAlt: `Peta Kejadian Banjir ${evTitle} — SIFI`,
        lang,
        themeColor,
        jsonLd: buildEventJsonLd({
          event: selectedEventForKg,
          provinceName: provClean,
        }),
      };
    }

    if (selectedProvince) {
      const cleanName = selectedProvince.nameEn
        .replace(/\s+Province/i, '')
        .trim();
      const slug = slugifyProvince(cleanName);
      const seoEntry = provincesSeoIndex.find((p) => p.slug === slug);
      const evCount =
        drilldownData.pageInfo?.totalCount ||
        drilldownData.events?.length ||
        selectedProvince.eventCount ||
        0;
      const evacCount = drilldownData.evacuations?.length || 0;
      const floodSet = new Set();
      (drilldownData.events || []).forEach((ev) =>
        (ev.floodLocations || []).forEach(
          (l) => l.nameEn && floodSet.add(l.nameEn)
        )
      );

      return {
        title: `Peta Banjir ${cleanName} — Data & Lokasi | SIFI`,
        description: `Pantau peta banjir interaktif Provinsi ${cleanName} di SIFI: mencakup ${evCount} laporan kejadian banjir, ${floodSet.size} titik genangan, posko evakuasi, dan Knowledge Graph RDF.`,
        canonicalPath: `/provinsi/${slug}`,
        ogType: 'place',
        ogImage: `${SITE_URL}/og/provinsi/${slug}.svg`,
        ogImageAlt: `Peta Banjir Interaktif Provinsi ${cleanName} — SIFI`,
        lang,
        themeColor,
        jsonLd: buildProvinceJsonLd({
          province: selectedProvince,
          seoEntry,
          eventsCount: evCount,
          floodSitesCount: floodSet.size,
          evacCount,
        }),
      };
    }

    const totalEvents = stats?.totalEvents ?? 345;
    const totalSites = stats?.totalFloodLocations ?? 680;
    return {
      title: 'SIFI — Sistem Inventory of Flood Information | Peta Banjir',
      description: `SIFI (Sistem Inventory of Flood Information) menyajikan peta banjir interaktif Web GIS & Knowledge Graph RDF: ${totalEvents} kejadian banjir dan ${totalSites} titik terdampak.`,
      canonicalPath: '/',
      ogType: 'website',
      ogImage: `${SITE_URL}/og/og-default.svg`,
      ogImageAlt:
        'SIFI — Sistem Inventory of Flood Information | Peta Banjir Interaktif',
      lang,
      themeColor,
      jsonLd: buildHomeJsonLd({ stats }),
    };
  }, [
    selectedEventForKg,
    selectedProvince,
    drilldownData,
    stats,
    route.mapQuery?.lang,
    theme,
  ]);

  if (routeNotFound) {
    return (
      <Suspense fallback={<div className="sifi-map-skeleton" aria-hidden="true" />}>
        <NotFoundPage
          pathname={route.canonicalPath}
          onNavigate={(path) => {
            setRouteNotFound(false);
            navigate(path);
          }}
        />
      </Suspense>
    );
  }

  return (
    <>
      <SEO {...seoMetadata} />

      <MapShell
        shellRef={shellRef}
        theme={theme}
        isMobileSearchExpanded={isMobileSearchExpanded}
        headerBrand={
          <HeaderBrand logoSrc={taLogo} href="/" onClick={handleResetView} />
        }
        searchBox={
          <SearchBox
            inputRef={searchInputRef}
            initialKeyword={route.mapQuery?.q || ''}
            onSelectEntity={handleSelectEntity}
            externalExpanded={isMobileSearchExpanded}
            onExpandedChange={setIsMobileSearchExpanded}
          />
        }
        selectedProvince={selectedProvince}
        selectedDistrict={selectedDistrict}
        onResetNational={handleResetView}
        onResetDistrict={() => setSelectedDistrict(null)}
        onViewAllProvinceSites={() =>
          selectedProvince &&
          handleDistrictSelect({
            name: 'All Districts',
            isAll: true,
            lat: selectedProvince.lat,
            lng: selectedProvince.lng,
          })
        }
        telemetryBusRef={telemetryBusRef}
        loading={loading}
        loadingMessage={loadingMessage}
        error={error}
        map={
          shellPainted ? (
            <Suspense
              fallback={<div className="sifi-map-skeleton" aria-hidden="true" />}
            >
              <LeafletMap
                ref={mapRef}
                theme={theme}
                basemap={basemap}
                isMobile={isMobile}
                isLiteMode={isLiteMode}
                maxMarkers={maxMarkers}
                clusterRadius={clusterRadius}
                disableMapAnimations={disableMapAnimations}
                initialViewport={route.mapQuery}
                provinces={provinces}
                selectedProvince={selectedProvince}
                selectedDistrict={selectedDistrict}
                focusedEntity={focusedEntity}
                drilldownData={drilldownData}
                showFloods={showFloods}
                showEvacuations={showEvacuations}
                onProvinceSelect={handleProvinceSelect}
                onDistrictSelect={handleDistrictSelect}
                onOpenEventKg={handleOpenEventKg}
                telemetryBusRef={telemetryBusRef}
                onViewportSettled={handleViewportSettled}
              />
            </Suspense>
          ) : (
            <div className="sifi-map-skeleton" aria-hidden="true" />
          )
        }
        controls={
          <MapControls
            theme={theme}
            onThemeToggle={handleThemeToggle}
            onZoomIn={() => mapRef.current?.zoomIn()}
            onZoomOut={() => mapRef.current?.zoomOut()}
            onResetHome={handleResetView}
            isFullscreen={isFullscreen}
            onToggleFullscreen={handleToggleFullscreen}
            onTriggerSearch={handleTriggerSearch}
            isInspectorOpen={isInspectorOpen}
            onToggleInspector={toggleInspector}
            hasActiveSelection={Boolean(selectedProvince)}
            isLayersOpen={utilityPanel === 'layers'}
            onToggleLayers={() => toggleUtilityPanel('layers')}
            isBasemapOpen={utilityPanel === 'basemap'}
            onToggleBasemap={() => toggleUtilityPanel('basemap')}
            isLegendOpen={utilityPanel === 'legend'}
            onToggleLegend={() => toggleUtilityPanel('legend')}
            onOpenExport={() => setIsExportOpen(true)}
            onOpenSparql={() => setIsSparqlOpen(true)}
          />
        }
        panels={
          <Suspense fallback={null}>
            {isInspectorOpen && (
              <InspectorSheet
                isOpen={isInspectorOpen}
                onClose={() => setIsInspectorOpen(false)}
                stats={stats}
                provinces={provinces}
                selectedProvince={selectedProvince}
                selectedDistrict={selectedDistrict}
                onProvinceSelect={handleProvinceSelect}
                onDistrictSelect={handleDistrictSelect}
                drilldownData={drilldownData}
                onResetView={handleResetView}
                onOpenEventKg={handleOpenEventKg}
                onFocusLocation={handleFocusLocation}
                onLoadMoreEvents={handleLoadMoreEvents}
                loadingMoreEvents={loadingMoreEvents}
              />
            )}

            {utilityPanel === 'layers' && (
              <LayerPanel
                isOpen={true}
                onClose={() => setUtilityPanel(null)}
                showFloods={showFloods}
                showEvacuations={showEvacuations}
                onToggleFloods={() => setShowFloods((v) => !v)}
                onToggleEvacuations={() => setShowEvacuations((v) => !v)}
                floodCount={stats?.totalFloodLocations}
                evacCount={stats?.totalEvacuationLocations}
              />
            )}

            {utilityPanel === 'basemap' && (
              <BasemapSwitcher
                isOpen={true}
                onClose={() => setUtilityPanel(null)}
                activeBasemap={basemap}
                onSelectBasemap={handleSelectBasemap}
              />
            )}

            {utilityPanel === 'legend' && (
              <Legend isOpen={true} onClose={() => setUtilityPanel(null)} />
            )}

            {selectedEventForKg && (
              <KGDetailPanel
                isOpen={true}
                onClose={handleCloseEventKg}
                event={selectedEventForKg}
                activeSite={selectedSiteForKg}
                provinceName={selectedProvince?.nameEn}
              />
            )}
          </Suspense>
        }
        footer={
          shellPainted ? (
            <Suspense fallback={null}>
              <CrawlableSeoSummary
                stats={stats}
                provinces={provinces}
                selectedProvince={selectedProvince}
                events={drilldownData.events}
                onNavigate={navigate}
              />
            </Suspense>
          ) : null
        }
        modals={
          <Suspense fallback={null}>
            {isSparqlOpen && (
              <SparqlInspectorModal
                isOpen={isSparqlOpen}
                onClose={() => setIsSparqlOpen(false)}
                initialQuery={activeSparqlQuery}
              />
            )}

            {isExportOpen && (
              <DataExportModal
                isOpen={isExportOpen}
                onClose={() => setIsExportOpen(false)}
                provinces={provinces}
                defaultProvince={selectedProvince?.nameEn || ''}
              />
            )}
          </Suspense>
        }
      />
    </>
  );
}
