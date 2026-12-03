import React from 'react';
import { FiList } from 'react-icons/fi';
import ResponsivePanel from '../molecules/ResponsivePanel.jsx';

/**
 * Legend Component
 * Toggleable Web GIS map symbology & ontology legend for Flood Sites,
 * Evacuation Hubs, and Spatial Hierarchy Levels (L1–L3).
 */
export default function Legend({ isOpen, onClose }) {
  return (
    <ResponsivePanel
      id="sifi-legend-panel"
      isOpen={isOpen}
      onClose={onClose}
      title="Map Legend"
      subtitle="Symbology & Knowledge Graph classes"
      icon={<FiList size={16} />}
      anchor="right"
      size="compact"
      initialSnap="half"
    >
      <div className="sifi-legend-sections">
        <div className="sifi-legend-group">
          <div className="sifi-legend-heading">Point Symbology (Level 3 — WGS84)</div>
          <ul className="sifi-legend-list">
            <li className="sifi-legend-item">
              <span className="sifi-legend-swatch symbol-flood" aria-hidden="true" />
              <div className="sifi-legend-text">
                <strong>Flood Inundation Site</strong>
                <span>Ontology: <code>flood:hasLocation_Flood</code></span>
              </div>
            </li>
            <li className="sifi-legend-item">
              <span className="sifi-legend-swatch symbol-evac" aria-hidden="true" />
              <div className="sifi-legend-text">
                <strong>Evacuation Hub / Safe Shelter</strong>
                <span>Ontology: <code>flood:hasLocation_Evacuation</code></span>
              </div>
            </li>
          </ul>
        </div>

        <div className="sifi-legend-group">
          <div className="sifi-legend-heading">Spatial Drilldown Hierarchy</div>
          <ul className="sifi-legend-list">
            <li className="sifi-legend-item">
              <span className="sifi-legend-badge-demo l1" aria-hidden="true">77</span>
              <div className="sifi-legend-text">
                <strong>Level 1 — Province Badge</strong>
                <span>Aggregated disaster event count per province</span>
              </div>
            </li>
            <li className="sifi-legend-item">
              <span className="sifi-legend-badge-demo l2" aria-hidden="true">L2</span>
              <div className="sifi-legend-text">
                <strong>Level 2 — District (Amphoe) Pillar</strong>
                <span>Grouped hazard sites &amp; linked news reports</span>
              </div>
            </li>
            <li className="sifi-legend-item">
              <span className="sifi-legend-swatch symbol-boundary" aria-hidden="true" />
              <div className="sifi-legend-text">
                <strong>Selected Province Boundary</strong>
                <span>Active spatial filter scope polygon</span>
              </div>
            </li>
          </ul>
        </div>
      </div>
    </ResponsivePanel>
  );
}
