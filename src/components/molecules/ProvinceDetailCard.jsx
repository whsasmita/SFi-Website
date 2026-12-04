import React, { useState, useMemo, useRef, useDeferredValue } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import Button from '../atoms/Button.jsx';
import ChildLocationItem from './ChildLocationItem.jsx';
import { formatImpactContext } from '../../utils/impactFormatter.js';
import { isLocationInProvince } from '../../utils/spatialFilter.js';

function VirtualizedEventsList({
  events,
  onOpenEventKg,
  onFocusLocation,
  hasNextPage,
  loadingMore,
  totalCount,
  onLoadMore,
}) {
  const parentRef = useRef(null);

  const virtualizer = useVirtualizer({
    count: events.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => 210,
    overscan: 4,
  });

  if (events.length === 0) {
    return <div className="empty-state-notice">No matching disaster reports found.</div>;
  }

  return (
    <div
      ref={parentRef}
      className="prov-events-scroll-container"
      style={{ maxHeight: '360px', overflowY: 'auto' }}
    >
      <div
        style={{
          height: `${virtualizer.getTotalSize()}px`,
          width: '100%',
          position: 'relative',
        }}
      >
        {virtualizer.getVirtualItems().map((virtualItem) => {
          const ev = events[virtualItem.index];
          return (
            <div
              key={`event-${ev.articleId}-${virtualItem.index}`}
              data-index={virtualItem.index}
              ref={virtualizer.measureElement}
              style={{
                position: 'absolute',
                top: 0,
                left: 0,
                width: '100%',
                transform: `translate3d(0, ${virtualItem.start}px, 0)`,
                paddingBottom: '8px',
              }}
            >
              <div className="prov-event-card">
                <div className="event-card-header">
                  <span className="event-article-tag">#{ev.articleId}</span>
                  <div className="event-time-meta-group">
                    <span className="event-date-tag" title="Article Publication Date">
                      {ev.publishDate || 'Date recorded'}
                    </span>
                    {ev.times && ev.times.length > 0 && (
                      <span
                        className="event-narrative-time-tag"
                        title="Semantic Disaster Time (NER TIME Entity)"
                      >
                        {ev.times.map((t) => t.timeExpression).join(', ')}
                      </span>
                    )}
                  </div>
                </div>

                <div className="event-title-en">
                  {ev.titleEn || ev.title || 'Disaster Report'}
                </div>
                {ev.titleTh && <div className="event-title-th">{ev.titleTh}</div>}

                <div className="event-actions-row">
                  {ev.url ? (
                    <a
                      href={ev.url}
                      target="_blank"
                      rel="noopener noreferrer nofollow"
                      className="btn-event-source-link"
                      title="Open official news source in new tab"
                    >
                      <span>Read Source ↗</span>
                    </a>
                  ) : (
                    <span className="source-unavailable-note">
                      Internal archive source
                    </span>
                  )}

                  {onOpenEventKg && (
                    <button
                      type="button"
                      className="btn-event-kg-flow"
                      onClick={() => onOpenEventKg(ev)}
                      title="Inspect Knowledge Graph flow & RDF triples for this report"
                    >
                      <span>Detail &amp; KG &rarr;</span>
                    </button>
                  )}
                </div>

                {ev.floodLocations && ev.floodLocations.length > 0 && (
                  <div className="event-subloc-box">
                    <div className="event-subloc-heading">
                      Inundated Hazard Sites ({ev.floodLocations.length}):
                    </div>
                    <div className="event-subloc-chips">
                      {ev.floodLocations.slice(0, 4).map((loc, i) => (
                        <button
                          key={`ev-fl-${i}`}
                          className="subloc-chip hazard"
                          onClick={() => onFocusLocation && loc.lat && onFocusLocation(loc)}
                          title={`Click to focus map on ${loc.nameEn}`}
                        >
                          {loc.nameEn || 'Hazard Site'}
                        </button>
                      ))}
                      {ev.floodLocations.length > 4 && (
                        <span className="subloc-more-badge">
                          +{ev.floodLocations.length - 4} more
                        </span>
                      )}
                    </div>
                  </div>
                )}

                {ev.evacuationLocations && ev.evacuationLocations.length > 0 && (
                  <div className="event-subloc-box">
                    <div className="event-subloc-heading shelter">
                      Evacuation Shelters ({ev.evacuationLocations.length}):
                    </div>
                    <div className="event-subloc-chips">
                      {ev.evacuationLocations.map((loc, i) => (
                        <button
                          key={`ev-ev-${i}`}
                          className="subloc-chip shelter"
                          onClick={() => onFocusLocation && loc.lat && onFocusLocation(loc)}
                          title={`Click to focus map on ${loc.nameEn}`}
                        >
                          {loc.nameEn || 'Shelter'}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {ev.impacts && ev.impacts.length > 0 && (
                  <div className="event-impacts-row">
                    <div className="event-impacts-heading-group">
                      <span className="event-impacts-heading">
                        Disaster Impacts &amp; Measurements:
                      </span>
                      {ev.floodLocations && ev.floodLocations.length > 1 && (
                        <span className="event-impacts-scope-badge">
                          Event Scope ({ev.floodLocations.length} Sites)
                        </span>
                      )}
                    </div>
                    <div className="event-impacts-chips">
                      {ev.impacts.slice(0, 4).map((imp, idx) => {
                        const ctx = formatImpactContext(imp);
                        return (
                          <span
                            key={`imp-${idx}`}
                            className={`event-impact-chip variant-${ctx.variant}`}
                            title={`${ctx.description} (Evidence: ${
                              imp.rawExpression || imp.impactType
                            })`}
                          >
                            <span className="impact-chip-cat">{ctx.category}:</span>{' '}
                            <strong>{ctx.badgeText}</strong>
                          </span>
                        );
                      })}
                      {ev.impacts.length > 4 && (
                        <span className="subloc-more-badge">
                          +{ev.impacts.length - 4} more
                        </span>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {hasNextPage && onLoadMore && (
        <button
          type="button"
          className="btn-district-drilldown"
          style={{ marginTop: '8px' }}
          onClick={onLoadMore}
          disabled={loadingMore}
        >
          {loadingMore
            ? 'Loading more reports...'
            : `Load More Reports (${events.length}${
                totalCount ? ` of ${totalCount}` : ''
              })`}
        </button>
      )}
    </div>
  );
}

function VirtualizedLocationsList({ locations, onFocusLocation }) {
  const parentRef = useRef(null);

  const virtualizer = useVirtualizer({
    count: locations.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => 58,
    overscan: 6,
  });

  if (locations.length === 0) {
    return <div className="empty-state-notice">No matching spatial sites found.</div>;
  }

  return (
    <div
      ref={parentRef}
      className="child-locations-container"
      style={{ maxHeight: '300px', overflowY: 'auto' }}
    >
      <div
        style={{
          height: `${virtualizer.getTotalSize()}px`,
          width: '100%',
          position: 'relative',
        }}
      >
        {virtualizer.getVirtualItems().map((vRow) => {
          const loc = locations[vRow.index];
          return (
            <div
              key={`comb-loc-${vRow.index}`}
              data-index={vRow.index}
              ref={virtualizer.measureElement}
              style={{
                position: 'absolute',
                top: 0,
                left: 0,
                width: '100%',
                transform: `translate3d(0, ${vRow.start}px, 0)`,
                paddingBottom: '6px',
              }}
            >
              <ChildLocationItem
                type={loc.type}
                name={loc.nameEn}
                nameTh={loc.nameTh}
                adminLevel={loc.adminLevel}
                lat={loc.lat}
                lng={loc.lng}
                address={loc.formattedAddress}
                onClick={() => loc.lat && onFocusLocation && onFocusLocation(loc)}
              />
            </div>
          );
        })}
      </div>
    </div>
  );
}

/**
 * ProvinceDetailCard Molecule Component
 * Virtualized lists (`@tanstack/react-virtual`) + `useDeferredValue` filter + cursor pagination.
 */
export default function ProvinceDetailCard({
  province,
  selectedDistrict,
  onDistrictSelect,
  drilldownData,
  onReset,
  onOpenEventKg,
  onFocusLocation,
  onLoadMoreEvents,
  loadingMoreEvents = false,
}) {
  const [activeTab, setActiveTab] = useState('events');
  const [locationFilter, setLocationFilter] = useState('all');
  const [searchFilter, setSearchFilter] = useState('');
  const deferredSearch = useDeferredValue(searchFilter);

  const events = drilldownData?.events || [];
  const rawEvacuations = drilldownData?.evacuations || [];
  const pageInfo = drilldownData?.pageInfo || null;

  const evacuations = useMemo(() => {
    return rawEvacuations.filter((evac) => isLocationInProvince(evac, province));
  }, [rawEvacuations, province]);

  const allFloodLocations = useMemo(() => {
    const locMap = new Map();
    events.forEach((ev) => {
      (ev.floodLocations || []).forEach((loc) => {
        if (!loc.nameEn) return;
        if (!isLocationInProvince(loc, province)) return;
        const key = `${loc.nameEn.toLowerCase()}_${loc.lat || 0}`;
        if (!locMap.has(key)) {
          locMap.set(key, { ...loc, eventCount: 1, eventIds: [ev.articleId] });
        } else {
          const existing = locMap.get(key);
          existing.eventCount += 1;
          if (!existing.eventIds.includes(ev.articleId)) {
            existing.eventIds.push(ev.articleId);
          }
        }
      });
    });
    return Array.from(locMap.values());
  }, [events, province]);

  const districtGroups = useMemo(() => {
    const groups = new Map();

    function detectDistrict(loc) {
      if (loc.adminLevel === 2 && loc.nameEn) {
        return loc.nameEn;
      }
      const addr = (loc.formattedAddress || '') + ' ' + (loc.nameEn || '');
      const distMatch = addr.match(/([A-Z][a-zA-Z\s]+?\s+District)/i);
      if (distMatch) return distMatch[1].trim();
      const amphoeMatch = addr.match(/Amphoe\s+([A-Z][a-zA-Z\s]+)/i);
      if (amphoeMatch) return `${amphoeMatch[1].trim()} District`;
      return null;
    }

    allFloodLocations.forEach((loc) => {
      if (loc.adminLevel === 2) {
        const dName = loc.nameEn;
        if (!groups.has(dName)) {
          groups.set(dName, {
            district: loc,
            subLocations: [],
            totalHazardSites: 1,
            evacSites: 0,
            eventIds: new Set(loc.eventIds || []),
          });
        }
      }
    });

    allFloodLocations.forEach((loc) => {
      if (loc.adminLevel !== 2) {
        let matchedDistrict = null;
        for (const dName of groups.keys()) {
          const cleanD = dName.replace(/\s+District/i, '').toLowerCase();
          if (
            (loc.formattedAddress &&
              loc.formattedAddress.toLowerCase().includes(cleanD)) ||
            loc.nameEn.toLowerCase().includes(cleanD)
          ) {
            matchedDistrict = dName;
            break;
          }
        }

        if (!matchedDistrict) {
          const detected = detectDistrict(loc);
          if (detected) {
            matchedDistrict = detected;
            if (!groups.has(matchedDistrict)) {
              groups.set(matchedDistrict, {
                district: {
                  nameEn: matchedDistrict,
                  adminLevel: 2,
                  lat: loc.lat,
                  lng: loc.lng,
                },
                subLocations: [],
                totalHazardSites: 0,
                evacSites: 0,
                eventIds: new Set(),
              });
            }
          }
        }

        if (matchedDistrict && groups.has(matchedDistrict)) {
          const grp = groups.get(matchedDistrict);
          grp.subLocations.push(loc);
          grp.totalHazardSites += 1;
          (loc.eventIds || []).forEach((id) => grp.eventIds.add(id));
        } else {
          const fallbackKey = 'Other District Areas / Toponyms';
          if (!groups.has(fallbackKey)) {
            groups.set(fallbackKey, {
              district: {
                nameEn: fallbackKey,
                adminLevel: 2,
                lat: province?.lat,
                lng: province?.lng,
              },
              subLocations: [],
              totalHazardSites: 0,
              evacSites: 0,
              eventIds: new Set(),
            });
          }
          const grp = groups.get(fallbackKey);
          grp.subLocations.push(loc);
          grp.totalHazardSites += 1;
          (loc.eventIds || []).forEach((id) => grp.eventIds.add(id));
        }
      }
    });

    evacuations.forEach((evac) => {
      let matched = false;
      for (const [dName, grp] of groups.entries()) {
        const cleanD = dName.replace(/\s+District/i, '').toLowerCase();
        if (
          (evac.formattedAddress &&
            evac.formattedAddress.toLowerCase().includes(cleanD)) ||
          evac.nameEn.toLowerCase().includes(cleanD)
        ) {
          grp.evacSites += 1;
          matched = true;
          break;
        }
      }
      if (!matched && groups.has('Other District Areas / Toponyms')) {
        groups.get('Other District Areas / Toponyms').evacSites += 1;
      }
    });

    return Array.from(groups.entries()).map(([name, data]) => {
      let lat = data.district?.lat;
      let lng = data.district?.lng;

      if (!lat || !lng) {
        const validCoords = data.subLocations.filter((s) => s.lat && s.lng);
        if (validCoords.length > 0) {
          lat =
            validCoords.reduce((sum, s) => sum + s.lat, 0) / validCoords.length;
          lng =
            validCoords.reduce((sum, s) => sum + s.lng, 0) / validCoords.length;
        } else {
          lat = province?.lat || 13.7563;
          lng = province?.lng || 100.5018;
        }
      }

      return {
        name,
        ...data,
        lat,
        lng,
        eventCount: data.eventIds.size || 1,
      };
    });
  }, [allFloodLocations, evacuations, province]);

  const combinedLocations = useMemo(() => {
    const list = [];
    allFloodLocations.forEach((loc) => list.push({ ...loc, type: 'flood' }));
    evacuations.forEach((loc) => list.push({ ...loc, type: 'evac' }));

    return list.filter((loc) => {
      if (locationFilter === 'flood' && loc.type !== 'flood') return false;
      if (locationFilter === 'evac' && loc.type !== 'evac') return false;
      if (deferredSearch.trim()) {
        const q = deferredSearch.toLowerCase();
        return (
          (loc.nameEn && loc.nameEn.toLowerCase().includes(q)) ||
          (loc.nameTh && loc.nameTh.toLowerCase().includes(q)) ||
          (loc.formattedAddress &&
            loc.formattedAddress.toLowerCase().includes(q))
        );
      }
      return true;
    });
  }, [allFloodLocations, evacuations, locationFilter, deferredSearch]);

  const filteredEvents = useMemo(() => {
    if (!deferredSearch.trim()) return events;
    const q = deferredSearch.toLowerCase();
    return events.filter(
      (e) =>
        (e.titleEn && e.titleEn.toLowerCase().includes(q)) ||
        (e.title && e.title.toLowerCase().includes(q)) ||
        (e.titleTh && e.titleTh.toLowerCase().includes(q)) ||
        String(e.articleId).includes(q)
    );
  }, [events, deferredSearch]);

  const totalEventBadgeCount = pageInfo?.totalCount || events.length;

  return (
    <div className="province-detail-card">
      <div className="province-header-box">
        <div className="prov-header-top-row">
          <div>
            <div className="prov-title-en">{province.nameEn}</div>
            {province.nameTh && <div className="prov-title-th">{province.nameTh}</div>}
          </div>
          <button
            className="btn-return-compact"
            onClick={onReset}
            title="Return to National View"
          >
            &larr; National
          </button>
        </div>

        <div className="prov-quick-stats">
          <div className="stat-pill">
            <span>Disaster Events:</span> <strong>{totalEventBadgeCount}</strong>
          </div>
          <div className="stat-pill hazard">
            <span>Inundated Sites:</span> <strong>{allFloodLocations.length}</strong>
          </div>
          <div className="stat-pill shelter">
            <span>Evac Shelters:</span> <strong>{evacuations.length}</strong>
          </div>
        </div>
      </div>

      <div className="prov-tabs-header">
        <button
          className={`prov-tab-btn ${activeTab === 'events' ? 'active' : ''}`}
          onClick={() => setActiveTab('events')}
        >
          📰 Events ({totalEventBadgeCount})
        </button>
        <button
          className={`prov-tab-btn ${activeTab === 'districts' ? 'active' : ''}`}
          onClick={() => setActiveTab('districts')}
        >
          🏛️ Districts ({districtGroups.length})
        </button>
        <button
          className={`prov-tab-btn ${activeTab === 'locations' ? 'active' : ''}`}
          onClick={() => setActiveTab('locations')}
        >
          📍 Sites ({allFloodLocations.length + evacuations.length})
        </button>
      </div>

      <div className="prov-search-input-wrapper">
        <input
          type="text"
          className="prov-search-field"
          placeholder={`Search data in ${province.nameEn}...`}
          value={searchFilter}
          onChange={(e) => setSearchFilter(e.target.value)}
        />
        {searchFilter && (
          <button className="prov-search-clear" onClick={() => setSearchFilter('')}>
            &times;
          </button>
        )}
      </div>

      {activeTab === 'events' && (
        <VirtualizedEventsList
          events={filteredEvents}
          onOpenEventKg={onOpenEventKg}
          onFocusLocation={onFocusLocation}
          hasNextPage={Boolean(pageInfo?.hasNextPage && !deferredSearch.trim())}
          loadingMore={loadingMoreEvents}
          totalCount={pageInfo?.totalCount}
          onLoadMore={onLoadMoreEvents}
        />
      )}

      {activeTab === 'districts' && (
        <div className="prov-districts-scroll-container">
          {districtGroups.length === 0 ? (
            <div className="empty-state-notice">No district records found.</div>
          ) : (
            districtGroups.map((grp, idx) => {
              const isSelected = selectedDistrict?.name === grp.name;
              return (
                <div
                  key={`dist-${idx}`}
                  className={`district-group-card ${isSelected ? 'active-district' : ''}`}
                  style={{ contentVisibility: 'auto', containIntrinsicSize: '0 110px' }}
                >
                  <div
                    className="district-group-header"
                    onClick={() =>
                      grp.district?.lat && onFocusLocation && onFocusLocation(grp.district)
                    }
                    title={
                      grp.district?.lat ? 'Click to center map on this district' : undefined
                    }
                  >
                    <div className="district-title-name">
                      🏛️ <strong>{grp.name}</strong>
                      {isSelected && (
                        <span className="active-l3-pill">ACTIVE ON MAP (L3)</span>
                      )}
                    </div>
                    <div className="district-stats-badge">
                      <span className="d-hazard">{grp.totalHazardSites} Inundated</span>
                      {grp.evacSites > 0 && (
                        <span className="d-shelter">{grp.evacSites} Evac</span>
                      )}
                    </div>
                  </div>

                  <div className="district-actions-row">
                    <button
                      className={`btn-district-drilldown ${isSelected ? 'selected' : ''}`}
                      onClick={() => onDistrictSelect && onDistrictSelect(grp)}
                      title={`Drilldown to exact sites in ${grp.name} (Spatial Level 3)`}
                    >
                      {isSelected
                        ? '✓ Showing Exact Sites (L3)'
                        : '🔍 Drilldown to Exact Sites (L3)'}
                    </button>
                  </div>

                  {grp.subLocations.length > 0 && (
                    <div className="district-subloc-list">
                      {grp.subLocations.map((sub, sIdx) => (
                        <div
                          key={`sub-${sIdx}`}
                          className="district-subloc-row"
                          onClick={() => sub.lat && onFocusLocation && onFocusLocation(sub)}
                          title={`Click to focus map pin on ${sub.nameEn}`}
                        >
                          <span className="subloc-bullet">&bull;</span>
                          <span className="subloc-title">
                            {sub.nameEn || 'Subdistrict'}
                          </span>
                          {sub.lat && (
                            <span className="subloc-coord">
                              {sub.lat.toFixed(3)}, {sub.lng.toFixed(3)}
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {activeTab === 'locations' && (
        <div className="prov-locations-scroll-container">
          <div className="location-filter-pills">
            <button
              className={`filter-pill ${locationFilter === 'all' ? 'active' : ''}`}
              onClick={() => setLocationFilter('all')}
            >
              All ({allFloodLocations.length + evacuations.length})
            </button>
            <button
              className={`filter-pill hazard ${locationFilter === 'flood' ? 'active' : ''}`}
              onClick={() => setLocationFilter('flood')}
            >
              🔴 Flood Sites ({allFloodLocations.length})
            </button>
            <button
              className={`filter-pill shelter ${locationFilter === 'evac' ? 'active' : ''}`}
              onClick={() => setLocationFilter('evac')}
            >
              🟢 Evac Shelters ({evacuations.length})
            </button>
          </div>

          <VirtualizedLocationsList
            locations={combinedLocations}
            onFocusLocation={onFocusLocation}
          />
        </div>
      )}

      <Button variant="reset" onClick={onReset}>
        &larr; Return to National View
      </Button>
    </div>
  );
}
