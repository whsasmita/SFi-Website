import React from 'react';
import { FiMap, FiCheck } from 'react-icons/fi';
import ResponsivePanel from '../molecules/ResponsivePanel.jsx';
import { MAP_CONFIG } from '../../config/constants.js';

// Strictly non-Esri basemaps only: OpenStreetMap (default) & Dark (CARTO)
const BASEMAP_LIST = Object.values(MAP_CONFIG.BASEMAPS).filter(
  (bm) => !String(bm.url || '').includes('arcgisonline.com')
);

/**
 * BasemapSwitcher Component
 * Accessible radio group for switching non-Esri Web GIS tile layers:
 * OpenStreetMap (default) and Dark (CARTO).
 */
export default function BasemapSwitcher({
  isOpen,
  onClose,
  activeBasemap = 'osm',
  onSelectBasemap,
}) {
  return (
    <ResponsivePanel
      id="sifi-basemap-panel"
      isOpen={isOpen}
      onClose={onClose}
      title="Basemap"
      subtitle="Select non-Esri cartographic layer"
      icon={<FiMap size={16} />}
      anchor="right"
      size="compact"
      initialSnap="half"
    >
      <div
        className="sifi-basemap-grid"
        role="radiogroup"
        aria-label="Basemap tile layer options"
      >
        {BASEMAP_LIST.map((bm) => {
          const isSelected = activeBasemap === bm.id;
          return (
            <button
              key={bm.id}
              type="button"
              role="radio"
              aria-checked={isSelected}
              className={`sifi-basemap-card ${isSelected ? 'is-selected' : ''}`}
              onClick={() => onSelectBasemap?.(bm.id)}
            >
              <span className={`sifi-basemap-swatch swatch-${bm.id}`} aria-hidden="true" />
              <span className="sifi-basemap-info">
                <span className="sifi-basemap-title">{bm.shortLabel}</span>
                <span className="sifi-basemap-desc">{bm.description}</span>
              </span>
              {isSelected && (
                <span className="sifi-basemap-check" aria-hidden="true">
                  <FiCheck size={16} />
                </span>
              )}
            </button>
          );
        })}
      </div>
    </ResponsivePanel>
  );
}
