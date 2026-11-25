import React, { useEffect, useRef, useMemo } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import thailandGeoData from '../../assets/thailand_provinces_detailed.json';
import { MAP_CONFIG } from '../../config/constants.js';
import { formatImpactContext } from '../../utils/impactFormatter.js';
import { formatEnglishAddress } from '../../utils/addressNormalizer.js';
import {
  isLocationInProvince,
  isLocationInDistrict,
  detectDistrict,
} from '../../utils/spatialFilter.js';
import Icon from '../atoms/Icon.jsx';

/**
 * Helper to group drilldown data by District (Amphoe)
 * Strict Spatial Scoping: only processes locations strictly within the active province
 */
function computeDistrictGroups(drilldownData, province) {
  const events = drilldownData?.events || [];
  const evacuations = drilldownData?.evacuations || [];
  const groups = new Map();

  // 1. Gather all real flood locations strictly within the active province
  const allLocations = [];
  events.forEach((ev) => {
    (ev.floodLocations || []).forEach((loc) => {
      if (loc.lat !== null && loc.lat !== undefined && loc.lng !== null && loc.lng !== undefined) {
        if (isLocationInProvince(loc, province)) {
          allLocations.push({ ...loc, event: ev });
        }
      }
    });
  });

  // 2. Discover districts from in-province locations
  allLocations.forEach(({ event, ...loc }) => {
    let dName = detectDistrict(loc);
    if (!dName) dName = loc.nameEn ? `${loc.nameEn} Area` : 'Regional Hazard Zone';

    if (!groups.has(dName)) {
      groups.set(dName, {
        name: dName,
        anchorLoc: (loc.adminLevel === 2 || loc.category === 'DISTRICT') ? loc : null,
        floodLocations: [],
        evacuationLocations: [],
        events: new Set(),
      });
    }

    const grp = groups.get(dName);
    if (!grp.anchorLoc && (loc.adminLevel === 2 || loc.category === 'DISTRICT')) {
      grp.anchorLoc = loc;
    }
    grp.floodLocations.push(loc);
    grp.events.add(event);
  });

  // 3. Assign in-province evacuations to matching groups
  const validEvacuations = evacuations.filter((evac) => isLocationInProvince(evac, province));
  validEvacuations.forEach((evac) => {
    let matched = false;
    const detectedD = detectDistrict(evac);
    if (detectedD && groups.has(detectedD)) {
      groups.get(detectedD).evacuationLocations.push(evac);
      matched = true;
    } else {
      const normalizedEvacAddr = formatEnglishAddress(evac.formattedAddress, evac).toLowerCase();
      const evacNameLower = (evac.nameEn || '').toLowerCase();
      for (const [dName, grp] of groups.entries()) {
        const cleanD = dName.replace(/\s+(District|Area)/i, '').toLowerCase();
        if (
          (normalizedEvacAddr && normalizedEvacAddr.includes(cleanD)) ||
          (evacNameLower && evacNameLower.includes(cleanD))
        ) {
          grp.evacuationLocations.push(evac);
          matched = true;
          break;
        }
      }
    }
    if (!matched && groups.size > 0) {
      const firstGrp = groups.values().next().value;
      if (firstGrp) firstGrp.evacuationLocations.push(evac);
    }
  });

  // 4. Determine coordinates: Purely real verified coordinates from Knowledge Graph
  return Array.from(groups.values()).map((grp) => {
    // Priority 1: Verified real District node coordinate
    let lat = grp.anchorLoc?.lat;
    let lng = grp.anchorLoc?.lng;

    // Priority 2: Coordinate of first real hazard site in this group (NO synthetic averaging)
    if (lat === null || lat === undefined || lng === null || lng === undefined) {
      const firstRealSite = grp.floodLocations.find((s) => s.lat && s.lng);
      if (firstRealSite) {
        lat = firstRealSite.lat;
        lng = firstRealSite.lng;
      } else {
        lat = province?.lat || 13.7563;
        lng = province?.lng || 100.5018;
      }
    }

    return {
      name: grp.name,
      lat,
      lng,
      totalHazardSites: grp.floodLocations.length,
      totalEvacSites: grp.evacuationLocations.length,
      eventCount: grp.events.size,
      events: Array.from(grp.events),
      floodLocations: grp.floodLocations,
      evacuationLocations: grp.evacuationLocations,
    };
  });
}

/**
 * LeafletMap Organism Component
 * 3-Level Spatial Visualization:
 * - Level 1: National (77 Province Badges)
 * - Level 2: District (Amphoe Pillar Badges with site & report counts)
 * - Level 3: Exact WGS84 Sites (Rich Semantic Triplet Cards: LOC, TIME, IMPACT)
 */
export default function LeafletMap({
  theme,
  provinces,
  selectedProvince,
  selectedDistrict,
  focusedEntity,
  drilldownData,
  showFloods,
  showEvacuations,
  loading,
  loadingMessage,
  error,
  onProvinceSelect,
  onDistrictSelect,
  onResetDistrict,
  onResetNational,
  onOpenEventKg,
}) {
  const mapContainerRef = useRef(null);
  const mapInstanceRef = useRef(null);

  // Layer References
  const baseTileLayerRef = useRef(null);
  const boundaryLayerRef = useRef(null);
  const provinceLayerRef = useRef(null);
  const districtLayerRef = useRef(null);
  const floodLayerRef = useRef(null);
  const evacLayerRef = useRef(null);
  const focusLayerRef = useRef(null);

  // Current district groups reference for global window handler
  const currentDistrictGroupsRef = useRef([]);

  // Compute District Groups for Level 2
  const districtGroups = useMemo(() => {
    if (!selectedProvince) return [];
    return computeDistrictGroups(drilldownData, selectedProvince);
  }, [drilldownData, selectedProvince]);

  useEffect(() => {
    currentDistrictGroupsRef.current = districtGroups;
  }, [districtGroups]);

  // Expose global callbacks for Leaflet popup interactive buttons
  useEffect(() => {
    window.sfiOpenKgModal = (articleId, locId, locUri) => {
      if (onOpenEventKg && drilldownData.events) {
        const found = drilldownData.events.find((e) => e.articleId === Number(articleId));
        let locFound = null;
        if (found && found.floodLocations) {
          locFound = found.floodLocations.find(
            (l) => String(l.id) === String(locId) || (locUri && l.uri === locUri)
          );
        }
        if (!locFound && (locId || locUri)) {
          locFound = { id: locId, uri: locUri };
        }
        if (found) {
          onOpenEventKg(found, locFound);
        } else {
          onOpenEventKg({ articleId: Number(articleId), title: `Disaster Report #${articleId}` }, locFound);
        }
      }
    };

    window.sfiSelectDistrict = (districtName) => {
      if (onDistrictSelect && currentDistrictGroupsRef.current) {
        const found = currentDistrictGroupsRef.current.find((d) => d.name === districtName);
        if (found) {
          onDistrictSelect(found);
        }
      }
    };

    return () => {
      delete window.sfiOpenKgModal;
      delete window.sfiSelectDistrict;
    };
  }, [onOpenEventKg, onDistrictSelect, drilldownData]);

  // 1. Initialize Leaflet Map Instance
  useEffect(() => {
    if (!mapContainerRef.current) return;

    if (mapInstanceRef.current) {
      mapInstanceRef.current.remove();
      mapInstanceRef.current = null;
    }

    const map = L.map(mapContainerRef.current, {
      center: MAP_CONFIG.DEFAULT_CENTER,
      zoom: MAP_CONFIG.DEFAULT_ZOOM,
      minZoom: MAP_CONFIG.MIN_ZOOM,
      maxZoom: MAP_CONFIG.MAX_ZOOM,
      zoomControl: false,
    });

    // Zoom control in top right
    L.control.zoom({ position: 'topright' }).addTo(map);

    // Initial Base Tile Layer
    const tileConfig =
      theme === 'dark'
        ? {
            url: MAP_CONFIG.TILES.DARK.getUrl(MAP_CONFIG.CARTO_API_KEY),
            options: MAP_CONFIG.TILES.DARK.options,
          }
        : {
            url: MAP_CONFIG.TILES.LIGHT.url,
            options: MAP_CONFIG.TILES.LIGHT.options,
          };

    const baseTile = L.tileLayer(tileConfig.url, tileConfig.options).addTo(map);
    baseTileLayerRef.current = baseTile;

    // Thailand GeoJSON Boundary Layer
    const boundaryStyle =
      theme === 'dark' ? MAP_CONFIG.BOUNDARY_STYLES.DARK : MAP_CONFIG.BOUNDARY_STYLES.LIGHT;

    const boundaryLayer = L.geoJSON(thailandGeoData, {
      style: () => boundaryStyle,
    }).addTo(map);

    boundaryLayerRef.current = boundaryLayer;

    // Interactive LayerGroups
    const provGroup = L.layerGroup().addTo(map);
    const distGroup = L.layerGroup().addTo(map);
    const floodGroup = L.layerGroup().addTo(map);
    const evacGroup = L.layerGroup().addTo(map);
    const focusGroup = L.layerGroup().addTo(map);

    provinceLayerRef.current = provGroup;
    districtLayerRef.current = distGroup;
    floodLayerRef.current = floodGroup;
    evacLayerRef.current = evacGroup;
    focusLayerRef.current = focusGroup;
    mapInstanceRef.current = map;

    return () => {
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }
    };
  }, []);

  // 2. React to Theme Changes (Tile Layer & Boundary Styling)
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    if (baseTileLayerRef.current) {
      map.removeLayer(baseTileLayerRef.current);
    }

    const tileConfig =
      theme === 'dark'
        ? {
            url: MAP_CONFIG.TILES.DARK.getUrl(MAP_CONFIG.CARTO_API_KEY),
            options: MAP_CONFIG.TILES.DARK.options,
          }
        : {
            url: MAP_CONFIG.TILES.LIGHT.url,
            options: MAP_CONFIG.TILES.LIGHT.options,
          };

    const newTileLayer = L.tileLayer(tileConfig.url, tileConfig.options);
    newTileLayer.addTo(map);
    newTileLayer.bringToBack();
    baseTileLayerRef.current = newTileLayer;

    if (boundaryLayerRef.current && !selectedProvince) {
      const boundaryStyle =
        theme === 'dark' ? MAP_CONFIG.BOUNDARY_STYLES.DARK : MAP_CONFIG.BOUNDARY_STYLES.LIGHT;
      boundaryLayerRef.current.setStyle(boundaryStyle);
    }
  }, [theme]);

  // 3. React to Level 1: National Provinces View
  useEffect(() => {
    const layer = provinceLayerRef.current;
    if (!layer) return;

    if (selectedProvince) {
      layer.clearLayers();
      return;
    }

    layer.clearLayers();
    if (districtLayerRef.current) districtLayerRef.current.clearLayers();
    if (floodLayerRef.current) floodLayerRef.current.clearLayers();
    if (evacLayerRef.current) evacLayerRef.current.clearLayers();

    // Reset boundary styles
    if (boundaryLayerRef.current) {
      const boundaryStyle =
        theme === 'dark' ? MAP_CONFIG.BOUNDARY_STYLES.DARK : MAP_CONFIG.BOUNDARY_STYLES.LIGHT;
      boundaryLayerRef.current.setStyle(boundaryStyle);
    }

    provinces.forEach((prov) => {
      if (!prov.lat || !prov.lng) return;

      const cleanName = prov.nameEn.replace(/\s+Province/i, '');
      const icon = L.divIcon({
        className: 'custom-prov-marker',
        html: `
          <div class="prov-micro-badge" title="${prov.nameEn} (${prov.eventCount} disaster events)">
            <span>${cleanName}</span>
            <span class="badge-count">${prov.eventCount}</span>
          </div>
        `,
        iconSize: [60, 18],
        iconAnchor: [30, 9],
      });

      const marker = L.marker([prov.lat, prov.lng], { icon });
      marker.on('click', () => onProvinceSelect && onProvinceSelect(prov));
      layer.addLayer(marker);
    });
  }, [provinces, selectedProvince, theme]);

  // 4. React to Drilldown State & Camera Zoom Transitions
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    if (selectedProvince && !selectedDistrict) {
      // Level 2: Province Zoom
      map.flyTo([selectedProvince.lat, selectedProvince.lng], MAP_CONFIG.DRILLDOWN_ZOOM, {
        duration: 0.8,
      });

      // Highlight selected province boundary
      const cleanProvName = selectedProvince.nameEn.replace(/\s+Province/i, '').toLowerCase().trim();
      if (boundaryLayerRef.current) {
        boundaryLayerRef.current.eachLayer((layer) => {
          const featureName = String(layer.feature?.properties?.name || '').toLowerCase().trim();
          if (featureName.includes(cleanProvName) || cleanProvName.includes(featureName)) {
            layer.setStyle(MAP_CONFIG.BOUNDARY_STYLES.SELECTED);
            layer.bringToFront();
          } else {
            const dimmedStyle =
              theme === 'dark'
                ? MAP_CONFIG.BOUNDARY_STYLES.DIMMED_DARK
                : MAP_CONFIG.BOUNDARY_STYLES.DIMMED_LIGHT;
            layer.setStyle(dimmedStyle);
          }
        });
      }
    } else if (selectedProvince && selectedDistrict) {
      // Level 3: District Zoom
      const targetZoom = selectedDistrict.isAll ? MAP_CONFIG.DRILLDOWN_ZOOM : 12;
      map.flyTo([selectedDistrict.lat, selectedDistrict.lng], targetZoom, { duration: 0.8 });

      // Maintain selected province boundary highlight in Level 3
      const cleanProvName = selectedProvince.nameEn.replace(/\s+Province/i, '').toLowerCase().trim();
      if (boundaryLayerRef.current) {
        boundaryLayerRef.current.eachLayer((layer) => {
          const featureName = String(layer.feature?.properties?.name || '').toLowerCase().trim();
          if (featureName.includes(cleanProvName) || cleanProvName.includes(featureName)) {
            layer.setStyle(MAP_CONFIG.BOUNDARY_STYLES.SELECTED);
            layer.bringToFront();
          } else {
            const dimmedStyle =
              theme === 'dark'
                ? MAP_CONFIG.BOUNDARY_STYLES.DIMMED_DARK
                : MAP_CONFIG.BOUNDARY_STYLES.DIMMED_LIGHT;
            layer.setStyle(dimmedStyle);
          }
        });
      }
    } else if (!focusedEntity) {
      // Level 1: Return to National View
      map.flyTo(MAP_CONFIG.DEFAULT_CENTER, MAP_CONFIG.DEFAULT_ZOOM, { duration: 0.8 });
      if (boundaryLayerRef.current) {
        const boundaryStyle =
          theme === 'dark' ? MAP_CONFIG.BOUNDARY_STYLES.DARK : MAP_CONFIG.BOUNDARY_STYLES.LIGHT;
        boundaryLayerRef.current.setStyle(boundaryStyle);
      }
    }
  }, [selectedProvince, selectedDistrict]);

  // 5. React to Focused Entity from Semantic Search Selection
  useEffect(() => {
    const map = mapInstanceRef.current;
    const focusLayer = focusLayerRef.current;
    if (!map || !focusLayer) return;

    focusLayer.clearLayers();

    if (focusedEntity && focusedEntity.lat && focusedEntity.lng) {
      map.flyTo([focusedEntity.lat, focusedEntity.lng], 13, { duration: 0.8 });

      const isEvac =
        focusedEntity.type === 'EvacuationHub' || focusedEntity.semantic_role === 'EVACUATION';
      const badgeClass = isEvac ? 'shelter' : 'hazard';
      const badgeText = isEvac ? 'Evacuation Hub' : 'Inundated Site';

      const icon = L.divIcon({
        className: 'custom-search-focus-marker',
        html: `<div class="search-focus-pin ${isEvac ? 'shelter' : 'hazard'}"></div>`,
        iconSize: [16, 16],
        iconAnchor: [8, 8],
      });

      const marker = L.marker([focusedEntity.lat, focusedEntity.lng], { icon });

      const normalizedFocusAddr = formatEnglishAddress(focusedEntity.formattedAddress, focusedEntity);
      const focusSourceUrl = focusedEntity.url || (focusedEntity.event && focusedEntity.event.url) || null;

      const popupContent = `
        <div class="popup-header">
          <div class="popup-triplet-loc-badge">SEARCH FOCUS TARGET</div>
          <div class="popup-title">${focusedEntity.nameEn || 'Spatial Site'}</div>
          ${focusedEntity.nameTh ? `<div class="popup-sub">${focusedEntity.nameTh}</div>` : ''}
          <div class="popup-badges-row">
            <span class="popup-badge ${badgeClass}">${badgeText}</span>
          </div>
        </div>
        <div class="popup-body">
          <div class="popup-coord-row">
            <span class="popup-coord">LAT: ${focusedEntity.lat.toFixed(5)} &bull; LNG: ${focusedEntity.lng.toFixed(5)}</span>
            <a href="https://www.google.com/maps?q=${focusedEntity.lat},${focusedEntity.lng}" target="_blank" rel="noopener noreferrer" class="popup-gmaps-btn" title="Open this location in Google Maps">
              Google Maps ↗
            </a>
          </div>
          ${normalizedFocusAddr ? `<div class="popup-address">${normalizedFocusAddr}</div>` : ''}
          ${focusedEntity.provinceName ? `<div style="font-size:10px; color:var(--gis-prov-cyan); font-family:var(--font-mono);">Province: ${focusedEntity.provinceName}</div>` : ''}
          ${
            focusSourceUrl
              ? `<div class="popup-event-meta-row" style="margin-top:6px; padding-top:4px; border-top:1px dashed var(--gis-border);">
                   <a href="${focusSourceUrl}" target="_blank" rel="noopener noreferrer" class="popup-link-source" title="Open source report in new tab">Read Source ↗</a>
                 </div>`
              : ''
          }
        </div>
      `;

      marker.bindPopup(popupContent).addTo(focusLayer).openPopup();
    }
  }, [focusedEntity]);

  // 6. Level 2 Rendering: District (Amphoe) Pillar Badges
  useEffect(() => {
    const distLayer = districtLayerRef.current;
    if (!distLayer) return;

    distLayer.clearLayers();

    // Render districts only when in Level 2 (Province selected, no district selected)
    if (!selectedProvince || selectedDistrict) return;

    districtGroups.forEach((d) => {
      if (!d.lat || !d.lng) return;

      const cleanDName = d.name.replace(/\s+District/i, '');
      const icon = L.divIcon({
        className: 'custom-district-marker',
        html: `
          <div class="district-pillar-badge" title="${d.name} (${d.totalHazardSites} sites &bull; ${d.eventCount} reports)">
            <div class="d-pillar-header">🏛️ ${cleanDName}</div>
            <div class="d-pillar-stats">
              <span class="d-stat hazard">${d.totalHazardSites} Sites</span>
              <span class="d-stat events">${d.eventCount} Reports</span>
            </div>
          </div>
        `,
        iconSize: [110, 42],
        iconAnchor: [55, 21],
      });

      const marker = L.marker([d.lat, d.lng], { icon });

      const districtPopupContent = `
        <div class="popup-header">
          <div class="popup-triplet-loc-badge">SPATIAL LEVEL 2 &bull; DISTRICT (AMPHOE)</div>
          <div class="popup-title">${d.name}</div>
        </div>
        <div class="popup-body">
          <div class="popup-district-summary">
            <div>🔴 Inundated Sites: <strong>${d.totalHazardSites}</strong></div>
            <div>🟢 Evac Shelters: <strong>${d.totalEvacSites}</strong></div>
            <div>📰 Disaster Reports: <strong>${d.eventCount}</strong></div>
          </div>
          <div class="popup-coord-row" style="margin-bottom:6px;">
            <span class="popup-coord">LAT: ${d.lat.toFixed(5)} &bull; LNG: ${d.lng.toFixed(5)}</span>
            <a href="https://www.google.com/maps?q=${d.lat},${d.lng}" target="_blank" rel="noopener noreferrer" class="popup-gmaps-btn" title="Open district centroid in Google Maps">
              🗺️ Google Maps ↗
            </a>
          </div>
          <button class="btn-popup-drill-district" onclick="window.sfiSelectDistrict('${d.name.replace(/'/g, "\\'")}')">
            🔍 Drill down to Exact Sites (Level 3) &rarr;
          </button>
        </div>
      `;

      marker.bindPopup(districtPopupContent);
      marker.on('click', () => {
        if (onDistrictSelect) onDistrictSelect(d);
      });

      distLayer.addLayer(marker);
    });
  }, [districtGroups, selectedProvince, selectedDistrict]);

  // 7. Level 3 Rendering: Exact WGS84 Sites with Semantic Triplet Card (LOC - TIME - IMPACT)
  useEffect(() => {
    const floodLayer = floodLayerRef.current;
    const evacLayer = evacLayerRef.current;
    if (!floodLayer || !evacLayer) return;

    floodLayer.clearLayers();
    evacLayer.clearLayers();

    // Render exact sites only when in Level 3 (District selected or 'All' bypass)
    if (!selectedProvince || !selectedDistrict) return;

    // Strict Spatial Filtering:
    // Gather and group only locations strictly within the active spatial scope (province / district)
    const locationEventMap = new Map();
    const allEvents = drilldownData.events || [];

    allEvents.forEach((event) => {
      (event.floodLocations || []).forEach((loc) => {
        if (!loc.lat || !loc.lng) return;

        // Strictly verify location is inside selected province and district
        if (!isLocationInDistrict(loc, selectedDistrict, selectedProvince)) {
          return;
        }

        const key = `${loc.lat.toFixed(5)}_${loc.lng.toFixed(5)}`;
        if (!locationEventMap.has(key)) {
          locationEventMap.set(key, { locInfo: loc, events: [] });
        }
        locationEventMap.get(key).events.push(event);
      });
    });

    // Render Exact Flood Markers (Inundated Hazard Sites: flood:hasLocation_Flood)
    locationEventMap.forEach(({ locInfo, events }) => {
      const icon = L.divIcon({
        className: 'custom-flood-marker',
        html: `<div class="flood-hazard-marker-core" title="${locInfo.nameEn || 'Inundated Hazard Site (flood:hasLocation_Flood)'}"></div>`,
        iconSize: [18, 18],
        iconAnchor: [9, 9],
      });

      const marker = L.marker([locInfo.lat, locInfo.lng], { icon });

      // Automatically trigger Knowledge Graph PiP focusing on this exact site when marker pin is clicked
      marker.on('click', () => {
        if (onOpenEventKg && events && events.length > 0) {
          onOpenEventKg(events[0], locInfo);
        }
      });

      // Render Semantic Triplet list of disaster events
      const eventListHtml = events
        .slice(0, 3)
        .map((e) => {
          // TIME Section: narrative times + publish date
          const timeExprs =
            e.times && e.times.length > 0
              ? e.times
                  .map(
                    (t) =>
                      `<span class="popup-time-badge" title="Calendar: ${t.calendarSystem || 'CommonEra'}">${t.timeExpression}</span>`
                  )
                  .join(' ')
              : `<span class="popup-time-badge dim">Narrative time not specified</span>`;

          // IMPACT Section: Direct Event-Level Disaster Impacts
          const allImpacts = e.impacts || [];
          const topImpacts = allImpacts.slice(0, 3);
          const remainingImpacts = allImpacts.length - topImpacts.length;

          let impactBodyHtml = '';
          if (topImpacts.length > 0) {
            const chips = topImpacts
              .map((imp) => {
                const ctx = formatImpactContext(imp);
                return `<span class="popup-impact-pill variant-${ctx.variant}" title="${ctx.description} (Evidence: ${imp.rawExpression || imp.impactType})">
                  <span class="popup-impact-cat">${ctx.category}:</span>
                  <strong class="popup-impact-val">${ctx.badgeText}</strong>
                </span>`;
              })
              .join(' ') +
              (remainingImpacts > 0
                ? `<span class="popup-impact-pill more" title="${remainingImpacts} more impact records recorded for this event">+${remainingImpacts} more</span>`
                : '');

            impactBodyHtml = `<div class="popup-impact-chips">${chips}</div>`;
          } else {
            impactBodyHtml = `<span class="popup-impact-pill dim">No quantitative damage reported</span>`;
          }

          return `
            <div class="popup-event-item">
              <div class="popup-event-title">${e.titleEn || e.title || `Disaster Report #${e.articleId}`}</div>
              
              <!-- TIME Pillar -->
              <div class="popup-triplet-row time-row">
                <div class="triplet-tag">TIME</div>
                <div class="triplet-data">
                  <span class="popup-pub-date">Published: ${e.publishDate || 'Recorded Date'}</span>
                  <div class="popup-time-chips">${timeExprs}</div>
                </div>
              </div>

              <!-- IMPACT Pillar -->
              <div class="popup-triplet-row impact-row">
                <div class="triplet-tag">IMPACT</div>
                <div class="triplet-data">
                  ${impactBodyHtml}
                </div>
              </div>

              <!-- Actions -->
              <div class="popup-event-meta-row">
                ${
                  e.url
                    ? `<a href="${e.url}" target="_blank" rel="noopener noreferrer" class="popup-link-source" title="Open source article">Read Source ↗</a>`
                    : ''
                }
                <button class="popup-kg-quick-btn" onclick="window.sfiOpenKgModal(${e.articleId}, '${locInfo.id || ''}', '${locInfo.uri || ''}')" title="Inspect Semantic Flow in Picture-in-Picture Dock">
                  Knowledge Graph PiP &rarr;
                </button>
              </div>
            </div>
          `;
        })
        .join('');

      const moreEventsNote =
        events.length > 3
          ? `<div style="font-size:10px; color:#64748b; margin-top:6px;">+ ${events.length - 3} more disaster reports linked to this site</div>`
          : '';

      const adminLevelBadge = locInfo.adminLevel
        ? `<span class="popup-badge admin">Level ${locInfo.adminLevel}</span>`
        : '';
      const categoryBadge = locInfo.category
        ? `<span class="popup-badge cat">${locInfo.category}</span>`
        : '';

      const normalizedFloodAddr = formatEnglishAddress(locInfo.formattedAddress, locInfo);
      const ontologyUriStr = locInfo.uri || (locInfo.id ? `http://example.org/resource/loc_${locInfo.id}` : null);

      const popupContent = `
        <div class="popup-header">
          <div class="popup-ontology-tag">ONTOLOGY INSTANCE: flood:hasLocation_Flood</div>
          <div class="popup-title">${locInfo.nameEn || 'Inundated Hazard Site'}</div>
          ${locInfo.nameTh ? `<div class="popup-sub">${locInfo.nameTh}</div>` : ''}
          ${ontologyUriStr ? `<code class="popup-uri-code" title="RDF Instance URI">${ontologyUriStr}</code>` : ''}
          <div class="popup-badges-row">
            <span class="popup-badge hazard">Hazard Site</span>
            ${adminLevelBadge}
            ${categoryBadge}
          </div>
        </div>
        <div class="popup-body">
          <div class="popup-coord-row">
            <span class="popup-coord">LAT: ${locInfo.lat.toFixed(5)} &bull; LNG: ${locInfo.lng.toFixed(5)}</span>
            <a href="https://www.google.com/maps?q=${locInfo.lat},${locInfo.lng}" target="_blank" rel="noopener noreferrer" class="popup-gmaps-btn" title="Open exact coordinate in Google Maps">
              Google Maps ↗
            </a>
          </div>
          ${normalizedFloodAddr ? `<div class="popup-address">${normalizedFloodAddr}</div>` : ''}
          <div class="popup-events-list">
            <div class="popup-events-heading">Linked Disaster Reports (${events.length})</div>
            ${eventListHtml}
            ${moreEventsNote}
          </div>
        </div>
      `;

      marker.bindPopup(popupContent);
      floodLayer.addLayer(marker);
    });

    // Render Exact Evacuation Markers with Strict Spatial Filtering
    const rawEvacuations = drilldownData.evacuations || [];
    const filteredEvacuations = rawEvacuations.filter((loc) =>
      isLocationInDistrict(loc, selectedDistrict, selectedProvince)
    );

    filteredEvacuations.forEach((loc) => {
      if (!loc.lat || !loc.lng) return;

      const icon = L.divIcon({
        className: 'custom-evac-marker',
        html: `<div class="evac-micro-diamond" title="${loc.nameEn || 'Evacuation Shelter'}"></div>`,
        iconSize: [14, 14],
        iconAnchor: [7, 7],
      });

      const marker = L.marker([loc.lat, loc.lng], { icon });

      // Discover linked disaster reports referencing this evacuation hub
      const linkedEvents = (allEvents || []).filter((e) => {
        return (e.evacuationLocations || []).some(
          (eloc) =>
            (eloc.id && loc.id && String(eloc.id) === String(loc.id)) ||
            (eloc.uri && loc.uri && eloc.uri === loc.uri) ||
            (eloc.nameEn && loc.nameEn && eloc.nameEn.toLowerCase() === loc.nameEn.toLowerCase()) ||
            (eloc.lat && loc.lat && Math.abs(eloc.lat - loc.lat) < 0.0001 && Math.abs(eloc.lng - loc.lng) < 0.0001)
        );
      });

      const primaryEvent = linkedEvents.length > 0 ? linkedEvents[0] : null;
      const sourceUrl = primaryEvent?.url || loc.url || null;
      const normalizedEvacAddr = formatEnglishAddress(loc.formattedAddress, loc);
      const ontologyUriStr = loc.uri || (loc.id ? `http://example.org/resource/loc_${loc.id}` : null);

      marker.on('click', () => {
        if (onOpenEventKg && primaryEvent) {
          onOpenEventKg(primaryEvent, loc);
        }
      });

      const actionButtonsHtml = `
        <div class="popup-event-meta-row" style="margin-top:8px; padding-top:6px; border-top:1px dashed var(--gis-border); display:flex; align-items:center; justify-content:space-between; gap:6px;">
          ${
            sourceUrl
              ? `<a href="${sourceUrl}" target="_blank" rel="noopener noreferrer" class="popup-link-source" title="Open official source report in new tab">Read Source ↗</a>`
              : `<span class="popup-link-source disabled" title="Source article URL not available" style="opacity:0.5; pointer-events:none; background:#94a3b8;">Source N/A</span>`
          }
          ${
            primaryEvent
              ? `<button class="popup-kg-quick-btn" style="width:auto; margin-top:0; padding:2px 8px;" onclick="window.sfiOpenKgModal(${primaryEvent.articleId}, '${loc.id || ''}', '${loc.uri || ''}')" title="Inspect Safe Shelter flow in Knowledge Graph PiP">
                   Knowledge Graph PiP &rarr;
                 </button>`
              : ''
          }
        </div>
      `;

      const linkedReportHtml = primaryEvent
        ? `
          <div class="popup-events-list" style="margin-top:6px;">
            <div class="popup-events-heading">Associated Disaster Report</div>
            <div class="popup-event-item" style="border-left-color: var(--gis-shelter-green);">
              <div class="popup-event-title">${primaryEvent.titleEn || primaryEvent.title || `Disaster Report #${primaryEvent.articleId}`}</div>
              <div class="popup-pub-date">Published: ${primaryEvent.publishDate || 'Recorded Date'}</div>
            </div>
          </div>
        `
        : '';

      const popupContent = `
        <div class="popup-header">
          <div class="popup-triplet-loc-badge shelter">LOC &bull; SAFE SHELTER FACILITY</div>
          <div class="popup-title">${loc.nameEn || 'Evacuation Shelter / Hub'}</div>
          ${loc.nameTh ? `<div class="popup-sub">${loc.nameTh}</div>` : ''}
          ${ontologyUriStr ? `<code class="popup-uri-code" title="RDF Instance URI">${ontologyUriStr}</code>` : ''}
          <div class="popup-badges-row">
            <span class="popup-badge shelter">Safe Shelter Hub</span>
            ${loc.adminLevel ? `<span class="popup-badge admin">Level ${loc.adminLevel}</span>` : ''}
            ${loc.category ? `<span class="popup-badge cat">${loc.category}</span>` : ''}
          </div>
        </div>
        <div class="popup-body">
          <div class="popup-coord-row">
            <span class="popup-coord">LAT: ${loc.lat.toFixed(5)} &bull; LNG: ${loc.lng.toFixed(5)}</span>
            <a href="https://www.google.com/maps?q=${loc.lat},${loc.lng}" target="_blank" rel="noopener noreferrer" class="popup-gmaps-btn" title="Open shelter location in Google Maps">
              Google Maps ↗
            </a>
          </div>
          ${normalizedEvacAddr ? `<div class="popup-address">${normalizedEvacAddr}</div>` : ''}
          ${linkedReportHtml}
          ${actionButtonsHtml}
          <div class="popup-shelter-verify" style="margin-top:6px;">
            ✓ Verified evacuation facility linked to Thai Flood Knowledge Graph
          </div>
        </div>
      `;

      marker.bindPopup(popupContent);
      evacLayer.addLayer(marker);
    });
  }, [selectedProvince, selectedDistrict, drilldownData]);

  // 8. Handle Layer Visibility Toggle
  useEffect(() => {
    const map = mapInstanceRef.current;
    const floodLayer = floodLayerRef.current;
    if (!map || !floodLayer) return;

    if (showFloods) {
      if (!map.hasLayer(floodLayer)) map.addLayer(floodLayer);
    } else {
      if (map.hasLayer(floodLayer)) map.removeLayer(floodLayer);
    }
  }, [showFloods]);

  useEffect(() => {
    const map = mapInstanceRef.current;
    const evacLayer = evacLayerRef.current;
    if (!map || !evacLayer) return;

    if (showEvacuations) {
      if (!map.hasLayer(evacLayer)) map.addLayer(evacLayer);
    } else {
      if (map.hasLayer(evacLayer)) map.removeLayer(evacLayer);
    }
  }, [showEvacuations]);

  return (
    <main className="gis-map-viewport">
      <div id="leaflet-map" ref={mapContainerRef}></div>

      {/* Floating Spatial Breadcrumb Bar (Multi-level Geospatial Navigation) */}
      <nav className="gis-map-breadcrumbs" aria-label="Geospatial Navigation">
        <button
          className={`breadcrumb-node ${!selectedProvince ? 'active' : ''}`}
          onClick={onResetNational}
          title="Return to National Overview (Level 1)"
        >
          🇹🇭 Thailand (L1)
        </button>

        {selectedProvince && (
          <>
            <span className="breadcrumb-separator">&rsaquo;</span>
            <button
              className={`breadcrumb-node ${!selectedDistrict ? 'active' : ''}`}
              onClick={onResetDistrict}
              title={`View Districts in ${selectedProvince.nameEn} (Level 2)`}
            >
              📍 {selectedProvince.nameEn.replace(/\s+Province/i, '')} (L2)
            </button>
          </>
        )}

        {selectedProvince && selectedDistrict && (
          <>
            <span className="breadcrumb-separator">&rsaquo;</span>
            <span className="breadcrumb-node active" title="Viewing Exact Coordinates (Level 3)">
              {selectedDistrict.isAll ? '⚡ Alls (L3)' : `🏛️ ${selectedDistrict.name.replace(/\s+District/i, '')} (L3)`}
            </span>
          </>
        )}

        {selectedProvince && !selectedDistrict && (
          <button
            className="breadcrumb-all-btn"
            onClick={() =>
              onDistrictSelect &&
              onDistrictSelect({
                name: 'All Districts',
                isAll: true,
                lat: selectedProvince.lat,
                lng: selectedProvince.lng,
              })
            }
            title="Bypass district grouping and show all exact points in province directly"
          >
            ⚡ View All Sites (L3)
          </button>
        )}
      </nav>

      {/* Loading Overlay */}
      {loading && (
        <div className="gis-loader">
          <Icon name="spinner" size={12} />
          <span>{loadingMessage}</span>
        </div>
      )}

      {/* Error Alert */}
      {error && (
        <div
          style={{
            position: 'absolute',
            bottom: '16px',
            right: '16px',
            backgroundColor: 'rgba(220, 38, 38, 0.95)',
            border: '1px solid #ef4444',
            color: '#ffffff',
            padding: '8px 14px',
            borderRadius: '4px',
            fontSize: '11px',
            zIndex: 1000,
            maxWidth: '360px',
            fontFamily: 'var(--font-mono)',
          }}
        >
          {error}
        </div>
      )}
    </main>
  );
}
