import React, { useEffect, useState } from 'react';
import taLogo from '../../assets/TA.png';
import { THEME_CONFIG } from '../../config/constants.js';
import { fetchSpatialStatistics, fetchProvinces, fetchProvinceDrilldown } from '../../services/api.js';

// Atomic Components
import HeaderBar from '../organisms/HeaderBar.jsx';
import MetricsSidebar from '../organisms/MetricsSidebar.jsx';
import LeafletMap from '../organisms/LeafletMap.jsx';
import SparqlInspectorModal from '../organisms/SparqlInspectorModal.jsx';
import KnowledgeGraphModal from '../organisms/KnowledgeGraphModal.jsx';
import DataExportModal from '../organisms/DataExportModal.jsx';
import ObservatoryLayout from '../templates/ObservatoryLayout.jsx';

/**
 * FloodObservatoryPage Component (Page Level)
 * Manages global data fetching, theme lifecycle, and layer orchestration.
 */
export default function FloodObservatoryPage() {
  // Theme State: Default 'light' with localStorage persistence
  const [theme, setTheme] = useState(() => {
    try {
      const saved = localStorage.getItem(THEME_CONFIG.STORAGE_KEY);
      return saved === 'dark' ? 'dark' : THEME_CONFIG.DEFAULT_THEME;
    } catch {
      return THEME_CONFIG.DEFAULT_THEME;
    }
  });

  // Spatial Data States
  const [stats, setStats] = useState(null);
  const [provinces, setProvinces] = useState([]);
  const [selectedProvince, setSelectedProvince] = useState(null);
  const [selectedDistrict, setSelectedDistrict] = useState(null);
  const [focusedEntity, setFocusedEntity] = useState(null);
  const [drilldownData, setDrilldownData] = useState({ events: [], evacuations: [] });

  // SPARQL Modal State
  const [isSparqlOpen, setIsSparqlOpen] = useState(false);
  const [activeSparqlQuery, setActiveSparqlQuery] = useState(null);

  // Advanced Data Export Modal State
  const [isExportOpen, setIsExportOpen] = useState(false);

  // Knowledge Graph Flow Modal & PiP State
  const [selectedEventForKg, setSelectedEventForKg] = useState(null);
  const [selectedSiteForKg, setSelectedSiteForKg] = useState(null);

  function handleOpenEventKg(event, location = null) {
    setSelectedEventForKg(event);
    setSelectedSiteForKg(location);
  }

  // UI & Loading States
  const [loading, setLoading] = useState(true);
  const [loadingMessage, setLoadingMessage] = useState('Fetching Knowledge Graph Spatial Index...');
  const [error, setError] = useState(null);

  // Layer Visibility
  const [showFloods, setShowFloods] = useState(true);
  const [showEvacuations, setShowEvacuations] = useState(true);

  // 1. Initial Data Fetching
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

  // 2. Theme Toggle Handler
  function handleThemeToggle() {
    const nextTheme = theme === 'light' ? 'dark' : 'light';
    setTheme(nextTheme);
    try {
      localStorage.setItem(THEME_CONFIG.STORAGE_KEY, nextTheme);
    } catch (e) {
      console.warn('Could not save theme preference:', e);
    }
  }

  // 3. Province Drilldown Handler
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

  // 4. Entity Selected from Semantic Search Bar
  async function handleSelectEntity(item) {
    if (!item) return;

    if (item.type === 'Province') {
      const match = provinces.find((p) => p.nameEn.toLowerCase() === item.nameEn.toLowerCase()) || {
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
      // Flood Site or Evacuation Hub
      setFocusedEntity(item);

      if (item.provinceName) {
        const parentProv = provinces.find((p) =>
          item.provinceName.toLowerCase().includes(p.nameEn.toLowerCase())
        );
        if (parentProv && (!selectedProvince || selectedProvince.nameEn !== parentProv.nameEn)) {
          await handleProvinceSelect(parentProv);
        }
      }
    }
  }

  // 5. Handle Click on Child Location from Sidebar to Focus on Map
  function handleFocusLocation(loc) {
    if (!loc || !loc.lat || !loc.lng) return;
    setFocusedEntity({
      nameEn: loc.nameEn,
      nameTh: loc.nameTh,
      lat: loc.lat,
      lng: loc.lng,
      formattedAddress: loc.formattedAddress,
      provinceName: selectedProvince?.nameEn || '',
      type: loc.type === 'evac' ? 'EvacuationHub' : 'FloodSite',
    });
  }

  // 6. Reset View Handler
  function handleResetView() {
    setSelectedProvince(null);
    setSelectedDistrict(null);
    setFocusedEntity(null);
    setDrilldownData({ events: [], evacuations: [] });
  }

  return (
    <>
      <ObservatoryLayout
        theme={theme}
        header={
          <HeaderBar
            logoSrc={taLogo}
            theme={theme}
            onThemeToggle={handleThemeToggle}
            onOpenExport={() => setIsExportOpen(true)}
            onOpenSparqlInspector={() => setIsSparqlOpen(true)}
            onSelectEntity={handleSelectEntity}
          />
        }
        sidebar={
          <MetricsSidebar
            stats={stats}
            showFloods={showFloods}
            showEvacuations={showEvacuations}
            onToggleFloods={() => setShowFloods(!showFloods)}
            onToggleEvacuations={() => setShowEvacuations(!showEvacuations)}
            selectedProvince={selectedProvince}
            selectedDistrict={selectedDistrict}
            onDistrictSelect={handleDistrictSelect}
            drilldownData={drilldownData}
            onResetView={handleResetView}
            onOpenEventKg={handleOpenEventKg}
            onFocusLocation={handleFocusLocation}
          />
        }
        map={
          <LeafletMap
            theme={theme}
            provinces={provinces}
            selectedProvince={selectedProvince}
            selectedDistrict={selectedDistrict}
            focusedEntity={focusedEntity}
            drilldownData={drilldownData}
            showFloods={showFloods}
            showEvacuations={showEvacuations}
            loading={loading}
            loadingMessage={loadingMessage}
            error={error}
            onProvinceSelect={handleProvinceSelect}
            onDistrictSelect={handleDistrictSelect}
            onResetDistrict={() => setSelectedDistrict(null)}
            onResetNational={handleResetView}
            onOpenEventKg={handleOpenEventKg}
          />
        }
      />

      {/* GraphDB SPARQL Live Inspector Modal */}
      <SparqlInspectorModal
        isOpen={isSparqlOpen}
        onClose={() => setIsSparqlOpen(false)}
        initialQuery={activeSparqlQuery}
      />

      {/* Advanced Knowledge Graph Data Export Modal */}
      <DataExportModal
        isOpen={isExportOpen}
        onClose={() => setIsExportOpen(false)}
        provinces={provinces}
        defaultProvince={selectedProvince?.nameEn || ''}
      />

      {/* Knowledge Graph Flow & Semantic Triples PiP Floating Panel */}
      <KnowledgeGraphModal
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
  );
}
