import React, { useState, useMemo } from 'react';
import Button from '../atoms/Button.jsx';
import ChildLocationItem from './ChildLocationItem.jsx';
import { formatImpactContext, detectImpactScope } from '../../utils/impactFormatter.js';
import { isLocationInProvince } from '../../utils/spatialFilter.js';

/**
 * ProvinceDetailCard Molecule Component
 * Rich Hierarchical & Disaster Event Explorer for Selected Province
 * 
 * @param {Object} props
 * @param {Object} props.province
 * @param {Object} [props.selectedDistrict]
 * @param {Function} [props.onDistrictSelect]
 * @param {Object} props.drilldownData
 * @param {Function} props.onReset
 * @param {Function} [props.onOpenEventKg]
 * @param {Function} [props.onFocusLocation]
 */
export default function ProvinceDetailCard({
  province,
  selectedDistrict,
  onDistrictSelect,
  drilldownData,
  onReset,
  onOpenEventKg,
  onFocusLocation,
}) {
  const [activeTab, setActiveTab] = useState('events'); // 'events' | 'districts' | 'locations'
  const [locationFilter, setLocationFilter] = useState('all'); // 'all' | 'flood' | 'evac'
  const [searchFilter, setSearchFilter] = useState('');

  const events = drilldownData?.events || [];
  const rawEvacuations = drilldownData?.evacuations || [];

  // Strict spatial scoping: Only in-province evacuation facilities
  const evacuations = useMemo(() => {
    return rawEvacuations.filter((evac) => isLocationInProvince(evac, province));
  }, [rawEvacuations, province]);

  // Flatten all unique flood locations strictly within the active province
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

  // Group locations hierarchically by District (Admin Level 2)
  const districtGroups = useMemo(() => {
    const groups = new Map();

    // Helper to find or extract district name from address
    function detectDistrict(loc) {
      if (loc.adminLevel === 2 && loc.nameEn) {
        return loc.nameEn;
      }
      const addr = (loc.formattedAddress || '') + ' ' + (loc.nameEn || '');
      // Match English District patterns: "Fang District", "Mae Sai District", "Amphoe Mae Sai"
      const distMatch = addr.match(/([A-Z][a-zA-Z\s]+?\s+District)/i);
      if (distMatch) return distMatch[1].trim();
      const amphoeMatch = addr.match(/Amphoe\s+([A-Z][a-zA-Z\s]+)/i);
      if (amphoeMatch) return `${amphoeMatch[1].trim()} District`;
      return null;
    }

    // 1. First find explicit Level 2 districts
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

    // 2. Assign child locations (Subdistricts / Villages / Toponyms) to districts
    allFloodLocations.forEach((loc) => {
      if (loc.adminLevel !== 2) {
        let matchedDistrict = null;
        for (const dName of groups.keys()) {
          const cleanD = dName.replace(/\s+District/i, '').toLowerCase();
          if (
            (loc.formattedAddress && loc.formattedAddress.toLowerCase().includes(cleanD)) ||
            loc.nameEn.toLowerCase().includes(cleanD)
          ) {
            matchedDistrict = dName;
            break;
          }
        }

        // If not matched to existing Level 2, try detecting district name from address
        if (!matchedDistrict) {
          const detected = detectDistrict(loc);
          if (detected) {
            matchedDistrict = detected;
            if (!groups.has(matchedDistrict)) {
              groups.set(matchedDistrict, {
                district: { nameEn: matchedDistrict, adminLevel: 2, lat: loc.lat, lng: loc.lng },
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
          // General / Unassigned cluster
          const fallbackKey = 'Other District Areas / Toponyms';
          if (!groups.has(fallbackKey)) {
            groups.set(fallbackKey, {
              district: { nameEn: fallbackKey, adminLevel: 2, lat: province?.lat, lng: province?.lng },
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

    // 3. Count evacuation sites linked to districts
    evacuations.forEach((evac) => {
      let matched = false;
      for (const [dName, grp] of groups.entries()) {
        const cleanD = dName.replace(/\s+District/i, '').toLowerCase();
        if (
          (evac.formattedAddress && evac.formattedAddress.toLowerCase().includes(cleanD)) ||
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

    // 4. Compute accurate centroids for each district
    return Array.from(groups.entries()).map(([name, data]) => {
      let lat = data.district?.lat;
      let lng = data.district?.lng;

      if (!lat || !lng) {
        const validCoords = data.subLocations.filter((s) => s.lat && s.lng);
        if (validCoords.length > 0) {
          lat = validCoords.reduce((sum, s) => sum + s.lat, 0) / validCoords.length;
          lng = validCoords.reduce((sum, s) => sum + s.lng, 0) / validCoords.length;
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

  // Combined locations list for filter tab
  const combinedLocations = useMemo(() => {
    const list = [];
    allFloodLocations.forEach((loc) => list.push({ ...loc, type: 'flood' }));
    evacuations.forEach((loc) => list.push({ ...loc, type: 'evac' }));

    return list.filter((loc) => {
      if (locationFilter === 'flood' && loc.type !== 'flood') return false;
      if (locationFilter === 'evac' && loc.type !== 'evac') return false;
      if (searchFilter.trim()) {
        const q = searchFilter.toLowerCase();
        return (
          (loc.nameEn && loc.nameEn.toLowerCase().includes(q)) ||
          (loc.nameTh && loc.nameTh.toLowerCase().includes(q)) ||
          (loc.formattedAddress && loc.formattedAddress.toLowerCase().includes(q))
        );
      }
      return true;
    });
  }, [allFloodLocations, evacuations, locationFilter, searchFilter]);

  // Filtered Events
  const filteredEvents = useMemo(() => {
    if (!searchFilter.trim()) return events;
    const q = searchFilter.toLowerCase();
    return events.filter(
      (e) =>
        (e.titleEn && e.titleEn.toLowerCase().includes(q)) ||
        (e.title && e.title.toLowerCase().includes(q)) ||
        (e.titleTh && e.titleTh.toLowerCase().includes(q)) ||
        String(e.articleId).includes(q)
    );
  }, [events, searchFilter]);

  return (
    <div className="province-detail-card">
      {/* Province Header Banner */}
      <div className="province-header-box">
        <div className="prov-header-top-row">
          <div>
            <div className="prov-title-en">{province.nameEn}</div>
            {province.nameTh && <div className="prov-title-th">{province.nameTh}</div>}
          </div>
          <button className="btn-return-compact" onClick={onReset} title="Return to National View">
            &larr; National
          </button>
        </div>

        <div className="prov-quick-stats">
          <div className="stat-pill">
            <span>Disaster Events:</span> <strong>{events.length}</strong>
          </div>
          <div className="stat-pill hazard">
            <span>Inundated Sites:</span> <strong>{allFloodLocations.length}</strong>
          </div>
          <div className="stat-pill shelter">
            <span>Evac Shelters:</span> <strong>{evacuations.length}</strong>
          </div>
        </div>
      </div>

      {/* Tabs Navigation */}
      <div className="prov-tabs-header">
        <button
          className={`prov-tab-btn ${activeTab === 'events' ? 'active' : ''}`}
          onClick={() => setActiveTab('events')}
        >
          📰 Events ({events.length})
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

      {/* Search in Province View */}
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

      {/* Tab 1: Disaster News Events */}
      {activeTab === 'events' && (
        <div className="prov-events-scroll-container">
          {filteredEvents.length === 0 ? (
            <div className="empty-state-notice">No matching disaster reports found.</div>
          ) : (
            filteredEvents.map((ev) => (
              <div key={`event-${ev.articleId}`} className="prov-event-card">
                <div className="event-card-header">
                  <span className="event-article-tag">#{ev.articleId}</span>
                  <div className="event-time-meta-group">
                    <span className="event-date-tag" title="Article Publication Date">
                      {ev.publishDate || 'Date recorded'}
                    </span>
                    {ev.times && ev.times.length > 0 && (
                      <span className="event-narrative-time-tag" title="Semantic Disaster Time (NER TIME Entity)">
                        {ev.times.map((t) => t.timeExpression).join(', ')}
                      </span>
                    )}
                  </div>
                </div>

                <div className="event-title-en">{ev.titleEn || ev.title || 'Disaster Report'}</div>
                {ev.titleTh && <div className="event-title-th">{ev.titleTh}</div>}

                {/* Event Actions: Link to Official News & Knowledge Graph Modal */}
                <div className="event-actions-row">
                  {ev.url ? (
                    <a
                      href={ev.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn-event-source-link"
                      title="Open official news source in new tab"
                    >
                      <span>Read Source ↗</span>
                    </a>
                  ) : (
                    <span className="source-unavailable-note">Internal archive source</span>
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

                {/* 1. LOC: Sub-locations Preview */}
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
                        <span className="subloc-more-badge">+{ev.floodLocations.length - 4} more</span>
                      )}
                    </div>
                  </div>
                )}

                {/* LOC: Evacuation Hubs Preview */}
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

                {/* 2. TIME: Narrative Time Expressions */}
                {ev.times && ev.times.length > 0 && (
                  <div className="event-time-box">
                    <div className="event-time-heading">Temporal Anchors (TIME Entities):</div>
                    <div className="event-time-chips">
                      {ev.times.map((tm, idx) => (
                        <span key={`time-${idx}`} className="event-time-pill" title={`Calendar: ${tm.calendarSystem || 'CommonEra'}`}>
                          {tm.timeExpression}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {/* 3. IMPACT: Impacts preview */}
                {ev.impacts && ev.impacts.length > 0 && (
                  <div className="event-impacts-row">
                    <div className="event-impacts-heading-group">
                      <span className="event-impacts-heading">Disaster Impacts & Measurements:</span>
                      {ev.floodLocations && ev.floodLocations.length > 1 && (
                        <span
                          className="event-impacts-scope-badge"
                          title={`Figures represent cumulative totals across all ${ev.floodLocations.length} locations reported in this article`}
                        >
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
                            title={`${ctx.description} (Evidence: ${imp.rawExpression || imp.impactType})`}
                          >
                            <span className="impact-chip-cat">{ctx.category}:</span>{' '}
                            <strong>{ctx.badgeText}</strong>
                          </span>
                        );
                      })}
                      {ev.impacts.length > 4 && (
                        <span className="subloc-more-badge" title={`${ev.impacts.length - 4} impacts hidden`}>
                          +{ev.impacts.length - 4} more
                        </span>
                      )}
                    </div>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {/* Tab 2: Grouped by Districts / Amphoe Hierarchy */}
      {activeTab === 'districts' && (
        <div className="prov-districts-scroll-container">
          {districtGroups.length === 0 ? (
            <div className="empty-state-notice">No district records found.</div>
          ) : (
            districtGroups.map((grp, idx) => {
              const isSelected = selectedDistrict?.name === grp.name;
              return (
                <div key={`dist-${idx}`} className={`district-group-card ${isSelected ? 'active-district' : ''}`}>
                  <div
                    className="district-group-header"
                    onClick={() => grp.district?.lat && onFocusLocation && onFocusLocation(grp.district)}
                    title={grp.district?.lat ? 'Click to center map on this district' : undefined}
                  >
                    <div className="district-title-name">
                      🏛️ <strong>{grp.name}</strong>
                      {isSelected && <span className="active-l3-pill">ACTIVE ON MAP (L3)</span>}
                    </div>
                    <div className="district-stats-badge">
                      <span className="d-hazard">{grp.totalHazardSites} Inundated</span>
                      {grp.evacSites > 0 && <span className="d-shelter">{grp.evacSites} Evac</span>}
                    </div>
                  </div>

                  <div className="district-actions-row">
                    <button
                      className={`btn-district-drilldown ${isSelected ? 'selected' : ''}`}
                      onClick={() => onDistrictSelect && onDistrictSelect(grp)}
                      title={`Drilldown to exact sites in ${grp.name} (Spatial Level 3)`}
                    >
                      {isSelected ? '✓ Showing Exact Sites (L3)' : '🔍 Drilldown to Exact Sites (L3)'}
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
                          <span className="subloc-title">{sub.nameEn || 'Subdistrict'}</span>
                          {sub.lat && <span className="subloc-coord">{sub.lat.toFixed(3)}, {sub.lng.toFixed(3)}</span>}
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

      {/* Tab 3: All Spatial Points Filter */}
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

          <div className="child-locations-container">
            {combinedLocations.length === 0 ? (
              <div className="empty-state-notice">No matching spatial sites found.</div>
            ) : (
              combinedLocations.map((loc, idx) => (
                <ChildLocationItem
                  key={`comb-loc-${idx}`}
                  type={loc.type}
                  name={loc.nameEn}
                  nameTh={loc.nameTh}
                  adminLevel={loc.adminLevel}
                  lat={loc.lat}
                  lng={loc.lng}
                  address={loc.formattedAddress}
                  onClick={() => loc.lat && onFocusLocation && onFocusLocation(loc)}
                />
              ))
            )}
          </div>
        </div>
      )}

      {/* Reset View Action */}
      <Button variant="reset" onClick={onReset}>
        &larr; Return to National View
      </Button>
    </div>
  );
}
