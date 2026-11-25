import React, { useMemo } from 'react';
import MetricCard from '../molecules/MetricCard.jsx';
import LayerToggleItem from '../molecules/LayerToggleItem.jsx';
import ProvinceDetailCard from '../molecules/ProvinceDetailCard.jsx';
import { isLocationInProvince } from '../../utils/spatialFilter.js';

/**
 * MetricsSidebar Organism Component
 * Dynamically computes and displays spatial & Knowledge Graph metrics
 * for either the entire country (National View) or a specific active Province.
 * 
 * @param {Object} props
 * @param {Object} [props.stats] - Global national statistics
 * @param {boolean} props.showFloods
 * @param {boolean} props.showEvacuations
 * @param {Function} props.onToggleFloods
 * @param {Function} props.onToggleEvacuations
 * @param {Object} [props.selectedProvince] - Active province entity
 * @param {Object} [props.drilldownData] - Events and evacuations in active province
 * @param {Function} props.onResetView
 * @param {Function} [props.onOpenEventKg]
 * @param {Function} [props.onFocusLocation]
 */
export default function MetricsSidebar({
  stats,
  showFloods,
  showEvacuations,
  onToggleFloods,
  onToggleEvacuations,
  selectedProvince,
  selectedDistrict,
  onDistrictSelect,
  drilldownData,
  onResetView,
  onOpenEventKg,
  onFocusLocation,
}) {
  const events = drilldownData?.events || [];
  const evacuations = drilldownData?.evacuations || [];

  // Dynamic calculations for selected province (Strict in-province spatial filter)
  const provMetrics = useMemo(() => {
    if (!selectedProvince) return null;

    const floodLocSet = new Set();
    let totalImpacts = 0;

    events.forEach((ev) => {
      (ev.floodLocations || []).forEach((loc) => {
        if (loc.nameEn && isLocationInProvince(loc, selectedProvince)) {
          floodLocSet.add(loc.nameEn.toLowerCase());
        }
      });
      if (ev.impacts) {
        totalImpacts += ev.impacts.length;
      }
    });

    const inProvEvacs = evacuations.filter((evac) => isLocationInProvince(evac, selectedProvince));

    return {
      eventsCount: events.length,
      floodSitesCount: floodLocSet.size,
      evacHubsCount: inProvEvacs.length,
      impactsCount: totalImpacts,
    };
  }, [selectedProvince, events, evacuations]);

  return (
    <aside className="gis-sidebar">
      {/* 1. Dynamic Knowledge Graph Metrics Section */}
      <div className="sidebar-section">
        <div className="section-title">
          <span>
            {selectedProvince
              ? `KG Metrics (${selectedProvince.nameEn.replace(/\s+Province/i, '')})`
              : 'National KG Metrics'}
          </span>
          {selectedProvince && (
            <span className="prov-scope-badge">PROVINCE SCOPE</span>
          )}
        </div>

        {selectedProvince && provMetrics ? (
          /* Dynamic Province-Level Metrics */
          <div className="metrics-grid">
            <MetricCard
              value={provMetrics.eventsCount}
              label="Disaster Events"
              variant="default"
            />
            <MetricCard
              value={provMetrics.floodSitesCount}
              label="Inundated Sites"
              variant="hazard"
            />
            <MetricCard
              value={provMetrics.evacHubsCount}
              label="Evac Hubs"
              variant="shelter"
            />
            <MetricCard
              value={provMetrics.impactsCount > 0 ? provMetrics.impactsCount : `${events.length} RDF`}
              label={provMetrics.impactsCount > 0 ? "Impact Metrics" : "RDF Events"}
              variant="prov"
            />
          </div>
        ) : (
          /* Global National Metrics */
          <div className="metrics-grid">
            <MetricCard
              value={stats?.totalProvinces ?? 77}
              label="Provinces"
              variant="prov"
            />
            <MetricCard
              value={stats?.totalEvents ?? 695}
              label="Disaster Events"
              variant="default"
            />
            <MetricCard
              value={stats?.totalFloodLocations ?? '2,108'}
              label="Inundated Sites"
              variant="hazard"
            />
            <MetricCard
              value={stats?.totalEvacuationLocations ?? 81}
              label="Evacuation Hubs"
              variant="shelter"
            />
          </div>
        )}
      </div>

      {/* 2. Layer Filter Section */}
      <div className="sidebar-section">
        <div className="section-title">
          <span>Spatial Layers</span>
        </div>
        <div className="layers-list">
          <LayerToggleItem
            iconType="hazard-dot"
            label="Flood Inundation Sites"
            checked={showFloods}
            onToggle={onToggleFloods}
          />
          <LayerToggleItem
            iconType="shelter-diamond"
            label="Evacuation Hubs"
            checked={showEvacuations}
            onToggle={onToggleEvacuations}
          />
        </div>
      </div>

      {/* 3. Province Inspection & Hierarchy Panel */}
      <div className="sidebar-section inspector-panel">
        <div className="section-title">
          <span>Province & Data Inspector</span>
        </div>
        {selectedProvince ? (
          <ProvinceDetailCard
            province={selectedProvince}
            selectedDistrict={selectedDistrict}
            onDistrictSelect={onDistrictSelect}
            drilldownData={drilldownData}
            onReset={onResetView}
            onOpenEventKg={onOpenEventKg}
            onFocusLocation={onFocusLocation}
          />
        ) : (
          <div className="inspector-placeholder">
            <div style={{ fontWeight: 600, marginBottom: '4px', color: 'var(--gis-text-bright)' }}>
              🔎 Select a Province
            </div>
            Click any province badge or boundary area on the map to open dynamic regional metrics, official disaster news reports, district hierarchies, and semantic Knowledge Graph relations.
          </div>
        )}
      </div>
    </aside>
  );
}
