import React from 'react';
import { FiLayers } from 'react-icons/fi';
import ResponsivePanel from '../molecules/ResponsivePanel.jsx';

/**
 * LayerPanel Component
 * Floating / Bottom-sheet toggle panel for SIFI Semantic Spatial Layers.
 */
export default function LayerPanel({
  isOpen,
  onClose,
  showFloods,
  showEvacuations,
  onToggleFloods,
  onToggleEvacuations,
  floodCount,
  evacCount,
}) {
  return (
    <ResponsivePanel
      id="sifi-layers-panel"
      isOpen={isOpen}
      onClose={onClose}
      title="Spatial Layers"
      subtitle="Toggle Knowledge Graph thematic layers"
      icon={<FiLayers size={16} />}
      anchor="right"
      size="compact"
      initialSnap="half"
    >
      <div className="sifi-layer-panel-list">
        <button
          type="button"
          role="switch"
          aria-checked={showFloods}
          className={`sifi-layer-switch-card ${showFloods ? 'is-on' : ''}`}
          onClick={onToggleFloods}
        >
          <span className="sifi-layer-symbol hazard-circle" aria-hidden="true" />
          <span className="sifi-layer-meta">
            <span className="sifi-layer-name">Flood Inundation Sites</span>
            <span className="sifi-layer-onto">flood:hasLocation_Flood</span>
          </span>
          {floodCount !== undefined && floodCount !== null && (
            <span className="sifi-layer-count hazard">{floodCount}</span>
          )}
          <span className={`sifi-toggle-track ${showFloods ? 'checked' : ''}`} aria-hidden="true">
            <span className="sifi-toggle-thumb" />
          </span>
        </button>

        <button
          type="button"
          role="switch"
          aria-checked={showEvacuations}
          className={`sifi-layer-switch-card ${showEvacuations ? 'is-on' : ''}`}
          onClick={onToggleEvacuations}
        >
          <span className="sifi-layer-symbol shelter-diamond" aria-hidden="true" />
          <span className="sifi-layer-meta">
            <span className="sifi-layer-name">Evacuation Hubs</span>
            <span className="sifi-layer-onto">flood:hasLocation_Evacuation</span>
          </span>
          {evacCount !== undefined && evacCount !== null && (
            <span className="sifi-layer-count shelter">{evacCount}</span>
          )}
          <span className={`sifi-toggle-track ${showEvacuations ? 'checked' : ''}`} aria-hidden="true">
            <span className="sifi-toggle-thumb" />
          </span>
        </button>
      </div>
    </ResponsivePanel>
  );
}
