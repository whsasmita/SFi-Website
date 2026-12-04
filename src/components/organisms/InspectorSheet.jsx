import React, { useMemo, useState, useRef, useDeferredValue } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import { FiBarChart2, FiMapPin, FiChevronRight } from 'react-icons/fi';
import '../../styles/lazyPanels.css';
import ResponsivePanel from '../molecules/ResponsivePanel.jsx';
import MetricCard from '../molecules/MetricCard.jsx';
import ProvinceDetailCard from '../molecules/ProvinceDetailCard.jsx';
import { isLocationInProvince } from '../../utils/spatialFilter.js';

function VirtualizedProvinceDirectory({ provinces, onProvinceSelect }) {
  const parentRef = useRef(null);

  const virtualizer = useVirtualizer({
    count: provinces.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => 52,
    overscan: 6,
  });

  return (
    <div
      ref={parentRef}
      className="sifi-prov-directory-list"
      style={{ maxHeight: '320px', overflowY: 'auto' }}
    >
      <div
        style={{
          height: `${virtualizer.getTotalSize()}px`,
          width: '100%',
          position: 'relative',
        }}
      >
        {virtualizer.getVirtualItems().map((vRow) => {
          const prov = provinces[vRow.index];
          return (
            <div
              key={prov.id || prov.nameEn}
              style={{
                position: 'absolute',
                top: 0,
                left: 0,
                width: '100%',
                transform: `translate3d(0, ${vRow.start}px, 0)`,
                paddingBottom: '6px',
              }}
            >
              <button
                type="button"
                className="sifi-prov-dir-item"
                onClick={() => onProvinceSelect?.(prov)}
              >
                <div className="sifi-prov-dir-names">
                  <strong>{prov.nameEn.replace(/\s+Province/i, '')}</strong>
                  {prov.nameTh && <span>{prov.nameTh}</span>}
                </div>
                <div className="sifi-prov-dir-meta">
                  <span className="sifi-prov-dir-count">
                    {prov.eventCount || 0} events
                  </span>
                  <FiChevronRight size={15} />
                </div>
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/**
 * InspectorSheet Component
 * Code-split CSS (`lazyPanels.css`) + virtualized province directory + cursor pagination forwarding.
 */
export default function InspectorSheet({
  isOpen,
  onClose,
  stats,
  provinces = [],
  selectedProvince,
  selectedDistrict,
  onProvinceSelect,
  onDistrictSelect,
  drilldownData,
  onResetView,
  onOpenEventKg,
  onFocusLocation,
  onLoadMoreEvents,
  loadingMoreEvents = false,
}) {
  const [provQuery, setProvQuery] = useState('');
  const deferredProvQuery = useDeferredValue(provQuery);
  const events = drilldownData?.events || [];
  const evacuations = drilldownData?.evacuations || [];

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

    const inProvEvacs = evacuations.filter((evac) =>
      isLocationInProvince(evac, selectedProvince)
    );

    return {
      eventsCount: drilldownData?.pageInfo?.totalCount || events.length,
      floodSitesCount: floodLocSet.size,
      evacHubsCount: inProvEvacs.length,
      impactsCount: totalImpacts,
    };
  }, [selectedProvince, events, evacuations, drilldownData?.pageInfo?.totalCount]);

  const sortedProvinces = useMemo(() => {
    const q = deferredProvQuery.trim().toLowerCase();
    return [...provinces]
      .filter((p) => {
        if (!q) return true;
        return (
          (p.nameEn && p.nameEn.toLowerCase().includes(q)) ||
          (p.nameTh && p.nameTh.toLowerCase().includes(q))
        );
      })
      .sort((a, b) => (b.eventCount || 0) - (a.eventCount || 0));
  }, [provinces, deferredProvQuery]);

  const panelTitle = selectedProvince
    ? `${selectedProvince.nameEn.replace(/\s+Province/i, '')} Inspector`
    : 'Data & Spatial Inspector';

  const panelSubtitle = selectedProvince
    ? 'Province scope metrics, districts & flood reports'
    : 'National Knowledge Graph overview & province directory';

  return (
    <ResponsivePanel
      id="sifi-inspector-panel"
      isOpen={isOpen}
      onClose={onClose}
      title={panelTitle}
      subtitle={panelSubtitle}
      icon={<FiBarChart2 size={16} />}
      anchor="left"
      size="default"
      initialSnap="half"
    >
      <div className="sifi-inspector-content">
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
                value={
                  provMetrics.impactsCount > 0
                    ? provMetrics.impactsCount
                    : `${events.length} RDF`
                }
                label={provMetrics.impactsCount > 0 ? 'Impact Metrics' : 'RDF Events'}
                variant="prov"
              />
            </div>
          ) : (
            <div className="metrics-grid">
              <MetricCard
                value={stats?.totalProvinces ?? 77}
                label="Provinces"
                variant="prov"
              />
              <MetricCard
                value={stats?.totalEvents ?? 345}
                label="Disaster Events"
                variant="default"
              />
              <MetricCard
                value={stats?.totalFloodLocations ?? 680}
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

        <div className="sidebar-section inspector-panel">
          {selectedProvince ? (
            <ProvinceDetailCard
              province={selectedProvince}
              selectedDistrict={selectedDistrict}
              onDistrictSelect={onDistrictSelect}
              drilldownData={drilldownData}
              onReset={onResetView}
              onOpenEventKg={onOpenEventKg}
              onFocusLocation={onFocusLocation}
              onLoadMoreEvents={onLoadMoreEvents}
              loadingMoreEvents={loadingMoreEvents}
            />
          ) : (
            <div className="sifi-national-directory">
              <div className="inspector-placeholder">
                <div className="sifi-placeholder-title">
                  <FiMapPin size={15} />
                  <span>Select a Province on Map or Below</span>
                </div>
                Tap any province badge on the map or pick from the ranked directory below to inspect regional flood events, districts, and RDF triples.
              </div>

              {provinces.length > 0 && (
                <div className="sifi-prov-directory-box">
                  <input
                    type="search"
                    className="prov-search-field"
                    placeholder="Filter provinces..."
                    value={provQuery}
                    onChange={(e) => setProvQuery(e.target.value)}
                    aria-label="Filter provinces"
                  />
                  <VirtualizedProvinceDirectory
                    provinces={sortedProvinces}
                    onProvinceSelect={onProvinceSelect}
                  />
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </ResponsivePanel>
  );
}
