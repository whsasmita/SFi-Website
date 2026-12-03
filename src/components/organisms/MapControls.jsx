import React from 'react';
import {
  FiPlus,
  FiMinus,
  FiHome,
  FiLayers,
  FiMap,
  FiList,
  FiSearch,
  FiMaximize,
  FiMinimize,
  FiBarChart2,
  FiDownload,
  FiCode,
  FiMoon,
  FiSun,
} from 'react-icons/fi';

/**
 * MapControls Component
 * Accessible Web GIS Floating Action Button (FAB) dock along the map edge.
 * Every control enforces >= 44x44px touch target, WCAG focus ring, aria-label,
 * aria-expanded / aria-pressed, and desktop tooltip.
 */
export default function MapControls({
  theme,
  onThemeToggle,
  onZoomIn,
  onZoomOut,
  onResetHome,
  isFullscreen = false,
  onToggleFullscreen,
  onTriggerSearch,
  isInspectorOpen = false,
  onToggleInspector,
  hasActiveSelection = false,
  isLayersOpen = false,
  onToggleLayers,
  isBasemapOpen = false,
  onToggleBasemap,
  isLegendOpen = false,
  onToggleLegend,
  onOpenExport,
  onOpenSparql,
}) {
  return (
    <div className="sifi-map-controls" role="toolbar" aria-label="Map and Knowledge Graph controls">
      {/* Group 1: Data, Layers, Basemap, Legend, Search */}
      <div className="sifi-fab-group" role="group" aria-label="Spatial panels and layers">
        <button
          type="button"
          className={`sifi-fab-btn ${isInspectorOpen ? 'active' : ''}`}
          onClick={onToggleInspector}
          aria-label="Data & Province Inspector"
          aria-expanded={isInspectorOpen}
          aria-controls="sifi-inspector-panel"
          data-tooltip="Data & Inspector"
        >
          <FiBarChart2 size={19} />
          {hasActiveSelection && !isInspectorOpen && (
            <span className="sifi-fab-dot" aria-hidden="true" />
          )}
        </button>

        <button
          type="button"
          className={`sifi-fab-btn ${isLayersOpen ? 'active' : ''}`}
          onClick={onToggleLayers}
          aria-label="Spatial Layers"
          aria-expanded={isLayersOpen}
          aria-controls="sifi-layers-panel"
          data-tooltip="Spatial Layers"
        >
          <FiLayers size={19} />
        </button>

        <button
          type="button"
          className={`sifi-fab-btn ${isBasemapOpen ? 'active' : ''}`}
          onClick={onToggleBasemap}
          aria-label="Basemap Switcher"
          aria-expanded={isBasemapOpen}
          aria-controls="sifi-basemap-panel"
          data-tooltip="Basemap Switcher"
        >
          <FiMap size={19} />
        </button>

        <button
          type="button"
          className={`sifi-fab-btn ${isLegendOpen ? 'active' : ''}`}
          onClick={onToggleLegend}
          aria-label="Map Legend"
          aria-expanded={isLegendOpen}
          aria-controls="sifi-legend-panel"
          data-tooltip="Map Legend"
        >
          <FiList size={19} />
        </button>

        <button
          type="button"
          className="sifi-fab-btn"
          onClick={onTriggerSearch}
          aria-label="Search Knowledge Graph"
          data-tooltip="Search Places"
        >
          <FiSearch size={19} />
        </button>
      </div>

      {/* Group 2: Map Navigation (Zoom In/Out, Home Extent, Fullscreen) */}
      <div className="sifi-fab-group" role="group" aria-label="Map navigation">
        <button
          type="button"
          className="sifi-fab-btn"
          onClick={onZoomIn}
          aria-label="Zoom in"
          data-tooltip="Zoom In"
        >
          <FiPlus size={20} />
        </button>

        <button
          type="button"
          className="sifi-fab-btn"
          onClick={onZoomOut}
          aria-label="Zoom out"
          data-tooltip="Zoom Out"
        >
          <FiMinus size={20} />
        </button>

        <button
          type="button"
          className="sifi-fab-btn"
          onClick={onResetHome}
          aria-label="Reset view to Thailand extent"
          data-tooltip="Reset View (Thailand)"
        >
          <FiHome size={19} />
        </button>

        <button
          type="button"
          className={`sifi-fab-btn ${isFullscreen ? 'active' : ''}`}
          onClick={onToggleFullscreen}
          aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
          aria-pressed={isFullscreen}
          data-tooltip={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
        >
          {isFullscreen ? <FiMinimize size={18} /> : <FiMaximize size={18} />}
        </button>
      </div>

      {/* Group 3: Research Utilities (Export, SPARQL Console, Theme) */}
      <div className="sifi-fab-group" role="group" aria-label="Knowledge Graph tools and theme">
        <button
          type="button"
          className="sifi-fab-btn"
          onClick={onOpenExport}
          aria-label="Export flood dataset (CSV / JSON)"
          data-tooltip="Export Dataset"
        >
          <FiDownload size={19} />
        </button>

        <button
          type="button"
          className="sifi-fab-btn"
          onClick={onOpenSparql}
          aria-label="Open SPARQL 1.1 Query Console"
          data-tooltip="SPARQL Console"
        >
          <FiCode size={19} />
        </button>

        <button
          type="button"
          className="sifi-fab-btn"
          onClick={onThemeToggle}
          aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          aria-pressed={theme === 'dark'}
          data-tooltip={theme === 'dark' ? 'Light Mode' : 'Dark Mode'}
        >
          {theme === 'dark' ? <FiSun size={19} /> : <FiMoon size={19} />}
        </button>
      </div>
    </div>
  );
}
