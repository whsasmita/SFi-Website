import React from 'react';
import { FiChevronRight, FiZap, FiAlertCircle, FiLoader } from 'react-icons/fi';

/**
 * MapShell Template Component
 * Full-page Map-First Web GIS Shell (100dvh x 100%).
 * Renders the full-bleed map canvas underneath floating glass UI overlays:
 * - Slim glass Header (HeaderBrand + SearchBox)
 * - Horizontally scrollable Spatial Breadcrumb chips (Thailand > Province > Area)
 * - Edge FAB toolbar (MapControls)
 * - Floating / Bottom-Sheet panels (InspectorSheet, LayerPanel, BasemapSwitcher, Legend, KGDetailPanel)
 * - Bottom GIS Coordinate readout (Cursor on desktop, Map Center on mobile)
 */
export default function MapShell({
  shellRef,
  theme = 'light',
  headerBrand,
  searchBox,
  isMobileSearchExpanded = false,
  selectedProvince,
  selectedDistrict,
  onResetNational,
  onResetDistrict,
  onViewAllProvinceSites,
  coordinates,
  loading = false,
  loadingMessage = '',
  error = null,
  map,
  controls,
  panels,
  modals,
}) {
  const latStr =
    coordinates?.lat !== undefined && coordinates?.lat !== null
      ? Number(coordinates.lat).toFixed(5)
      : '13.20000';
  const lngStr =
    coordinates?.lng !== undefined && coordinates?.lng !== null
      ? Number(coordinates.lng).toFixed(5)
      : '101.00000';
  const zoomVal = coordinates?.zoom ?? 6;
  const coordPrefix = coordinates?.mode === 'cursor' ? 'Cursor' : 'Center';

  return (
    <div
      ref={shellRef}
      className={`sifi-map-shell theme-${theme}`}
    >
      {/* 1. Full-Viewport Map Canvas */}
      <main className="sifi-map-stage" aria-label="SIFI Interactive Flood Map">
        {map}
      </main>

      {/* 2. Floating Top Glass Header + Spatial Breadcrumb Chips */}
      <div className="sifi-top-chrome">
        <header
          className={`sifi-glass-header ${isMobileSearchExpanded ? 'search-expanded' : ''}`}
        >
          {!isMobileSearchExpanded && (
            <div className="sifi-header-left">{headerBrand}</div>
          )}

          <div className="sifi-header-search-area">{searchBox}</div>
        </header>

        {/* Spatial Level Breadcrumb Chips (Thailand > Province > Area) */}
        <nav
          className="sifi-breadcrumb-bar"
          aria-label="Spatial hierarchy breadcrumb"
        >
          <button
            type="button"
            className={`sifi-crumb-chip ${!selectedProvince ? 'is-active' : ''}`}
            onClick={onResetNational}
            aria-current={!selectedProvince ? 'location' : undefined}
          >
            <span>Thailand</span>
            <span className="sifi-crumb-lvl">L1</span>
          </button>

          {selectedProvince && (
            <>
              <FiChevronRight className="sifi-crumb-sep" size={14} aria-hidden="true" />
              <button
                type="button"
                className={`sifi-crumb-chip ${!selectedDistrict ? 'is-active' : ''}`}
                onClick={onResetDistrict}
                aria-current={!selectedDistrict ? 'location' : undefined}
              >
                <span>{selectedProvince.nameEn.replace(/\s+Province/i, '')}</span>
                <span className="sifi-crumb-lvl">L2</span>
              </button>
            </>
          )}

          {selectedProvince && selectedDistrict && (
            <>
              <FiChevronRight className="sifi-crumb-sep" size={14} aria-hidden="true" />
              <span className="sifi-crumb-chip is-active" aria-current="location">
                <span>
                  {selectedDistrict.isAll
                    ? 'All Sites'
                    : selectedDistrict.name.replace(/\s+District/i, '')}
                </span>
                <span className="sifi-crumb-lvl">L3</span>
              </span>
            </>
          )}

          {selectedProvince && !selectedDistrict && (
            <button
              type="button"
              className="sifi-crumb-action-chip"
              onClick={onViewAllProvinceSites}
              title="Show all exact flood and evacuation sites in this province"
            >
              <FiZap size={13} aria-hidden="true" />
              <span>All Sites (L3)</span>
            </button>
          )}
        </nav>
      </div>

      {/* 3. Right-Edge Floating Action Buttons (MapControls) */}
      {controls}

      {/* 4. Floating / Bottom-Sheet Panels */}
      {panels}

      {/* 5. Loading & Error Status Pills */}
      {loading && (
        <div className="sifi-status-pill loading" role="status" aria-live="polite">
          <FiLoader size={14} className="spin-icon" aria-hidden="true" />
          <span>{loadingMessage || 'Loading Knowledge Graph...'}</span>
        </div>
      )}

      {error && (
        <div className="sifi-status-pill error" role="alert">
          <FiAlertCircle size={15} aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {/* 6. Bottom Coordinate Readout Bar (Cursor on Desktop / Map Center on Mobile) */}
      <div
        className="sifi-coord-bar"
        aria-label="Map coordinates and zoom level"
      >
        <span className="sifi-coord-mode">{coordPrefix}</span>
        <span className="sifi-coord-vals">
          {latStr}, {lngStr}
        </span>
        <span className="sifi-coord-zoom">Z{zoomVal}</span>
      </div>

      {/* 7. Full Modals (Export / SPARQL Console) */}
      {modals}
    </div>
  );
}
