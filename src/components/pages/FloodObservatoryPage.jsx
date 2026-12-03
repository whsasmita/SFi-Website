import React, { useEffect, useState, useRef } from 'react';
import taLogo from '../../assets/TA.png';
import { THEME_CONFIG, MAP_CONFIG } from '../../config/constants.js';
import {
  fetchSpatialStatistics,
  fetchProvinces,
  fetchProvinceDrilldown,
} from '../../services/api.js';
import { useBreakpoint } from '../../hooks/useBreakpoint.js';

// Decomposed SIFI Map-First Components
import MapShell from '../templates/MapShell.jsx';
import HeaderBrand from '../molecules/HeaderBrand.jsx';
import SearchBox from '../molecules/SearchBox.jsx';
import MapControls from '../organisms/MapControls.jsx';
import LayerPanel from '../organisms/LayerPanel.jsx';
import BasemapSwitcher from '../organisms/BasemapSwitcher.jsx';
import Legend from '../organisms/Legend.jsx';
import InspectorSheet from '../organisms/InspectorSheet.jsx';
import KGDetailPanel from '../organisms/KGDetailPanel.jsx';
import LeafletMap from '../organisms/LeafletMap.jsx';
import SparqlInspectorModal from '../organisms/SparqlInspectorModal.jsx';
import DataExportModal from '../organisms/DataExportModal.jsx';

/**
 * FloodObservatoryPage Component (Page Level)
 * Orchestrates SIFI Map-First responsive UI while strictly preserving all
 * existing GraphQL & SPARQL data fetching, spatial filtering, and drilldown state.
 */
export default function FloodObservatoryPage() {
  const { isMobile } = useBreakpoint();
  const shellRef = useRef(null);
  const mapRef = useRef(null);
  const searchInputRef = useRef(null);

  // Theme State: Default 'light' with localStorage persistence
  const [theme, setTheme] = useState(() => {
    try {
      const saved = localStorage.getItem(THEME_CONFIG.STORAGE_KEY);
      return saved === 'dark' ? 'dark' : THEME_CONFIG.DEFAULT_THEME;
    } catch {
      return THEME_CONFIG.DEFAULT_THEME;
    }
  });

  // Non-Esri Basemap State ('osm' | 'dark'), synced automatically with Light/Dark theme
  const [basemap, setBasemap] = useState(() => (theme === 'dark' ? 'dark' : 'osm'));

  // Spatial Data States (100% preserved)
  const [stats, setStats] = useState(null);
  const [provinces, setProvinces] = useState([]);
  const [selectedProvince, setSelectedProvince] = useState(null);
  const [selectedDistrict, setSelectedDistrict] = useState(null);
  const [focusedEntity, setFocusedEntity] = useState(null);
  const [drilldownData, setDrilldownData] = useState({
    events: [],
    evacuations: [],
  });

  // Floating Panels State — ALL closed by default for 100% unobstructed Map-First view
  const [isInspectorOpen, setIsInspectorOpen] = useState(false);
  const [utilityPanel, setUtilityPanel] = useState(null); // 'layers' | 'basemap' | 'legend' | null
  const [isMobileSearchExpanded, setIsMobileSearchExpanded] = useState(false);

  // Research Modals & Knowledge Graph Detail State
  const [isSparqlOpen, setIsSparqlOpen] = useState(false);
  const [activeSparqlQuery] = useState(null);
  const [isExportOpen, setIsExportOpen] = useState(false);
  const [selectedEventForKg, setSelectedEventForKg] = useState(null);
  const [selectedSiteForKg, setSelectedSiteForKg] = useState(null);

  // Map Telemetry & Fullscreen States
  const [coordinates, setCoordinates] = useState({
    lat: MAP_CONFIG.DEFAULT_CENTER[0],
    lng: MAP_CONFIG.DEFAULT_CENTER[1],
    zoom: MAP_CONFIG.DEFAULT_ZOOM,
    mode: 'center',
  });
  const [isFullscreen, setIsFullscreen] = useState(false);

  // UI & Loading States
  const [loading, setLoading] = useState(true);
  const [loadingMessage, setLoadingMessage] = useState(
    'Fetching SIFI Knowledge Graph Spatial Index...'
  );
  const [error, setError] = useState(null);

  // Layer Visibility
  const [showFloods, setShowFloods] = useState(true);
  const [showEvacuations, setShowEvacuations] = useState(true);

  // 1. Initial Data Fetching (unchanged)
  useEffect(() => {
    async function loadData() {
      try {
        setLoading(true);
        setLoadingMessage('Connecting to Knowledge Graph Gateway...');
        setError(null);

        const [spatialStats, provList] = await Promise.all([
          fetchSpatialStatistics(),
          fetchProvinces(),
        ]);

        setStats(spatialStats);
        setProvinces(provList);
      } catch (err) {
        console.error('Initial load error:', err);
        setError(`Failed to connect to GraphQL Gateway: ${err.message}`);
      } finally {
        setLoading(false);
      }
    }

    loadData();
  }, []);

  // Track Fullscreen changes
  useEffect(() => {
    function onFsChange() {
      setIsFullscreen(Boolean(document.fullscreenElement));
      setTimeout(() => mapRef.current?.invalidateSize(), 150);
    }
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  // 2. Theme Toggle Handler (Always selects matching non-Esri basemap)
  function handleThemeToggle() {
    const nextTheme = theme === 'light' ? 'dark' : 'light';
    setTheme(nextTheme);
    setBasemap(nextTheme === 'dark' ? 'dark' : 'osm');
    try {
      localStorage.setItem(THEME_CONFIG.STORAGE_KEY, nextTheme);
    } catch (e) {
      console.warn('Could not save theme preference:', e);
    }
  }

  function handleSelectBasemap(bmId) {
    if (bmId === 'osm' || bmId === 'dark') {
      setBasemap(bmId);
    }
  }

  // Panel Toggles (mutually exclusive bottom sheets on mobile)
  function toggleInspector() {
    setIsInspectorOpen((prev) => {
      const next = !prev;
      if (next && isMobile) setUtilityPanel(null);
      return next;
    });
  }

  function toggleUtilityPanel(panelName) {
    setUtilityPanel((prev) => {
      const next = prev === panelName ? null : panelName;
      if (next && isMobile) setIsInspectorOpen(false);
      return next;
    });
  }

  function handleOpenEventKg(event, location = null) {
    setSelectedEventForKg(event);
    setSelectedSiteForKg(location);
  }

  // 3. Province Drilldown Handler (unchanged data logic)
  async function handleProvinceSelect(prov) {
    setSelectedProvince(prov);
    setSelectedDistrict(null);
    setFocusedEntity(null);
    setLoading(true);
    setLoadingMessage(`Loading disaster records for ${prov.nameEn}...`);
    setError(null);

    try {
      const result = await fetchProvinceDrilldown(prov.nameEn);
      setDrilldownData(result);
    } catch (err) {
      console.error('Drilldown fetch error:', err);
      setError(`Failed to load drilldown data for ${prov.nameEn}: ${err.message}`);
    } finally {
      setLoading(false);
    }
  }

  // 3b. District Drilldown Handler (Level 3 Transition)
  function handleDistrictSelect(district) {
    setSelectedDistrict(district);
  }

  // 4. Entity Selected from Semantic Search Box (unchanged data logic)
  async function handleSelectEntity(item) {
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
      setFocusedEntity({ ...item, openInDetail: false });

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
    }
  }

  // 5. Focus child location from Inspector Panel -> opens Detail popup/bottom-sheet
  function handleFocusLocation(loc) {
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
  }

  // 6. Reset View / Home Extent Handler
  function handleResetView() {
    setSelectedProvince(null);
    setSelectedDistrict(null);
    setFocusedEntity(null);
    setDrilldownData({ events: [], evacuations: [] });
    mapRef.current?.resetToThailand();
  }

  // 7. Fullscreen Toggle
  async function handleToggleFullscreen() {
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
  }

  // 8. Trigger Search from MapControls FAB
  function handleTriggerSearch() {
    if (isMobile) {
      setIsMobileSearchExpanded(true);
    } else {
      searchInputRef.current?.focus();
    }
  }

  return (
    <MapShell
      shellRef={shellRef}
      theme={theme}
      isMobileSearchExpanded={isMobileSearchExpanded}
      headerBrand={<HeaderBrand logoSrc={taLogo} onClick={handleResetView} />}
      searchBox={
        <SearchBox
          inputRef={searchInputRef}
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
      coordinates={coordinates}
      loading={loading}
      loadingMessage={loadingMessage}
      error={error}
      map={
        <LeafletMap
          ref={mapRef}
          theme={theme}
          basemap={basemap}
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
          onCoordinatesChange={setCoordinates}
        />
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
        <>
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
          />

          <LayerPanel
            isOpen={utilityPanel === 'layers'}
            onClose={() => setUtilityPanel(null)}
            showFloods={showFloods}
            showEvacuations={showEvacuations}
            onToggleFloods={() => setShowFloods((v) => !v)}
            onToggleEvacuations={() => setShowEvacuations((v) => !v)}
            floodCount={stats?.totalFloodLocations}
            evacCount={stats?.totalEvacuationLocations}
          />

          <BasemapSwitcher
            isOpen={utilityPanel === 'basemap'}
            onClose={() => setUtilityPanel(null)}
            activeBasemap={basemap}
            onSelectBasemap={handleSelectBasemap}
          />

          <Legend
            isOpen={utilityPanel === 'legend'}
            onClose={() => setUtilityPanel(null)}
          />

          <KGDetailPanel
            isOpen={Boolean(selectedEventForKg)}
            onClose={() => {
              setSelectedEventForKg(null);
              setSelectedSiteForKg(null);
            }}
            event={selectedEventForKg}
            activeSite={selectedSiteForKg}
            provinceName={selectedProvince?.nameEn}
          />
        </>
      }
      modals={
        <>
          <SparqlInspectorModal
            isOpen={isSparqlOpen}
            onClose={() => setIsSparqlOpen(false)}
            initialQuery={activeSparqlQuery}
          />

          <DataExportModal
            isOpen={isExportOpen}
            onClose={() => setIsExportOpen(false)}
            provinces={provinces}
            defaultProvince={selectedProvince?.nameEn || ''}
          />
        </>
      }
    />
  );
}
