import React, {
  useEffect,
  useRef,
  useMemo,
  useState,
  forwardRef,
  useImperativeHandle,
} from 'react';
import { createPortal } from 'react-dom';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import thailandGeoData from '../../assets/thailand_provinces_detailed.json';
import { MAP_CONFIG } from '../../config/constants.js';
import { formatEnglishAddress } from '../../utils/addressNormalizer.js';
import {
  isLocationInProvince,
  isLocationInDistrict,
  detectDistrict,
} from '../../utils/spatialFilter.js';
import { useBreakpoint } from '../../hooks/useBreakpoint.js';
import MarkerPopupSummary from '../molecules/popup/MarkerPopupSummary.jsx';
import MarkerPopupDetail from '../molecules/popup/MarkerPopupDetail.jsx';

/**
 * Helper to group drilldown data by District (Amphoe)
 * Strict Spatial Scoping: only processes locations strictly within the active province
 */
function computeDistrictGroups(drilldownData, province) {
  const events = drilldownData?.events || [];
  const evacuations = drilldownData?.evacuations || [];
  const groups = new Map();

  const allLocations = [];
  events.forEach((ev) => {
    (ev.floodLocations || []).forEach((loc) => {
      if (
        loc.lat !== null &&
        loc.lat !== undefined &&
        loc.lng !== null &&
        loc.lng !== undefined
      ) {
        if (isLocationInProvince(loc, province)) {
          allLocations.push({ ...loc, event: ev });
        }
      }
    });
  });

  allLocations.forEach(({ event, ...loc }) => {
    let dName = detectDistrict(loc);
    if (!dName) dName = loc.nameEn ? `${loc.nameEn} Area` : 'Regional Hazard Zone';

    if (!groups.has(dName)) {
      groups.set(dName, {
        name: dName,
        anchorLoc:
          loc.adminLevel === 2 || loc.category === 'DISTRICT' ? loc : null,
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

  const validEvacuations = evacuations.filter((evac) =>
    isLocationInProvince(evac, province)
  );
  validEvacuations.forEach((evac) => {
    let matched = false;
    const detectedD = detectDistrict(evac);
    if (detectedD && groups.has(detectedD)) {
      groups.get(detectedD).evacuationLocations.push(evac);
      matched = true;
    } else {
      const normalizedEvacAddr = formatEnglishAddress(
        evac.formattedAddress,
        evac
      ).toLowerCase();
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

  return Array.from(groups.values()).map((grp) => {
    let lat = grp.anchorLoc?.lat;
    let lng = grp.anchorLoc?.lng;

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

function resolveBasemapTile(basemapId, theme) {
  const id = basemapId || (theme === 'dark' ? 'dark' : 'osm');
  const bm = MAP_CONFIG.BASEMAPS?.[id] || MAP_CONFIG.BASEMAPS.osm;
  const url = bm.getUrl ? bm.getUrl(MAP_CONFIG.CARTO_API_KEY) : bm.url;
  return { url, options: bm.options };
}

function findLinkedEventsForSite(site, allEvents = [], isEvac = false) {
  if (!site || !Array.isArray(allEvents)) return [];
  return allEvents.filter((ev) => {
    const candidates = isEvac
      ? ev.evacuationLocations || []
      : [
          ...(ev.floodLocations || []),
          ...(ev.evacuationLocations || []),
        ];
    return candidates.some(
      (loc) =>
        (loc.id && site.id && String(loc.id) === String(site.id)) ||
        (loc.uri && site.uri && loc.uri === site.uri) ||
        (loc.nameEn &&
          site.nameEn &&
          loc.nameEn.toLowerCase() === site.nameEn.toLowerCase()) ||
        (loc.lat != null &&
          site.lat != null &&
          Math.abs(Number(loc.lat) - Number(site.lat)) < 0.0002 &&
          Math.abs(Number(loc.lng) - Number(site.lng)) < 0.0002)
    );
  });
}

/**
 * LeafletMap Organism Component (Map-First Full-Page Canvas)
 * 3-Level Spatial Visualization with Two-Stage React Marker Popups:
 * - Stage 1: <MarkerPopupSummary/> on marker click
 * - Stage 2: <MarkerPopupDetail/> (in-place 320–360px popup on desktop, <=70dvh Bottom Sheet on mobile)
 */
const LeafletMap = forwardRef(function LeafletMap(
  {
    theme = 'light',
    basemap = 'osm',
    provinces = [],
    selectedProvince,
    selectedDistrict,
    focusedEntity,
    drilldownData = { events: [], evacuations: [] },
    showFloods = true,
    showEvacuations = true,
    onProvinceSelect,
    onDistrictSelect,
    onOpenEventKg,
    onCoordinatesChange,
  },
  ref
) {
  const { isMobile } = useBreakpoint();
  const isMobileRef = useRef(isMobile);
  useEffect(() => {
    isMobileRef.current = isMobile;
  }, [isMobile]);

  const mapContainerRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const sharedPopupRef = useRef(null);
  const openingPopupGuardRef = useRef(false);
  const switchingToSheetGuardRef = useRef(false);

  // Layer References
  const baseTileLayerRef = useRef(null);
  const boundaryLayerRef = useRef(null);
  const provinceLayerRef = useRef(null);
  const districtLayerRef = useRef(null);
  const floodLayerRef = useRef(null);
  const evacLayerRef = useRef(null);
  const focusLayerRef = useRef(null);

  const currentDistrictGroupsRef = useRef([]);
  const coordCallbackRef = useRef(onCoordinatesChange);
  useEffect(() => {
    coordCallbackRef.current = onCoordinatesChange;
  }, [onCoordinatesChange]);

  // Two-stage React Marker Popup state
  const [activePopup, setActivePopup] = useState(null);

  // Persistent DOM container for React portal inside Leaflet's popup
  const popupMountEl = useMemo(() => {
    if (typeof document === 'undefined') return null;
    const el = document.createElement('div');
    el.className = 'sifi-popup-react-mount';
    L.DomEvent.disableClickPropagation(el);
    L.DomEvent.disableScrollPropagation(el);
    return el;
  }, []);

  const openMarkerPopup = ({ site, events = [], role = 'flood', initialMode = 'summary' }) => {
    if (!site || site.lat == null || site.lng == null) return;
    const map = mapInstanceRef.current;
    const popup = sharedPopupRef.current;

    openingPopupGuardRef.current = true;
    setActivePopup({ site, events, role, mode: initialMode });

    if (map && popup && popupMountEl && !(isMobileRef.current && initialMode === 'detail')) {
      popup
        .setLatLng([Number(site.lat), Number(site.lng)])
        .setContent(popupMountEl)
        .openOn(map);
    } else if (map && isMobileRef.current && initialMode === 'detail') {
      map.closePopup();
    }

    setTimeout(() => {
      openingPopupGuardRef.current = false;
    }, 0);
  };

  const handleCloseActivePopup = () => {
    openingPopupGuardRef.current = true;
    mapInstanceRef.current?.closePopup();
    setActivePopup(null);
    setTimeout(() => {
      openingPopupGuardRef.current = false;
    }, 0);
  };

  const handleExpandToDetail = () => {
    if (isMobileRef.current) {
      switchingToSheetGuardRef.current = true;
      mapInstanceRef.current?.closePopup();
      setActivePopup((prev) => (prev ? { ...prev, mode: 'detail' } : null));
      setTimeout(() => {
        switchingToSheetGuardRef.current = false;
      }, 0);
    } else {
      setActivePopup((prev) => (prev ? { ...prev, mode: 'detail' } : null));
    }
  };

  // Recalculate Leaflet popup geometry on mode switch (summary -> detail) on desktop
  useEffect(() => {
    if (!activePopup || isMobile) return;
    const frame = requestAnimationFrame(() => {
      sharedPopupRef.current?.update();
    });
    return () => cancelAnimationFrame(frame);
  }, [activePopup?.mode, activePopup?.site, isMobile]);

  const districtGroups = useMemo(() => {
    if (!selectedProvince) return [];
    return computeDistrictGroups(drilldownData, selectedProvince);
  }, [drilldownData, selectedProvince]);

  useEffect(() => {
    currentDistrictGroupsRef.current = districtGroups;
  }, [districtGroups]);

  // Expose imperative GIS controls to MapControls via ref
  useImperativeHandle(ref, () => ({
    zoomIn() {
      mapInstanceRef.current?.zoomIn();
    },
    zoomOut() {
      mapInstanceRef.current?.zoomOut();
    },
    resetToThailand() {
      handleCloseActivePopup();
      mapInstanceRef.current?.flyTo(
        MAP_CONFIG.DEFAULT_CENTER,
        MAP_CONFIG.DEFAULT_ZOOM,
        { duration: 0.8 }
      );
    },
    invalidateSize() {
      mapInstanceRef.current?.invalidateSize();
    },
  }));

  // District popup callback for Level 2 district badges
  useEffect(() => {
    window.sfiSelectDistrict = (districtName) => {
      if (onDistrictSelect && currentDistrictGroupsRef.current) {
        const found = currentDistrictGroupsRef.current.find(
          (d) => d.name === districtName
        );
        if (found) {
          onDistrictSelect(found);
        }
      }
    };

    return () => {
      delete window.sfiSelectDistrict;
    };
  }, [onDistrictSelect]);

  // 1. Initialize Leaflet Map Instance
  useEffect(() => {
    if (!mapContainerRef.current) return undefined;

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
      attributionControl: true,
    });

    if (map.attributionControl) {
      map.attributionControl.setPrefix(
        '<a href="https://leafletjs.com" target="_blank" rel="noopener noreferrer">Leaflet</a>'
      );
    }

    // Metric Scale Bar at bottom-left
    L.control
      .scale({ metric: true, imperial: false, position: 'bottomleft' })
      .addTo(map);

    // Shared React-Portal Popup Instance (closeButton: false since React renders custom 44x44 X button)
    const sharedPopup = L.popup({
      closeButton: false,
      className: 'sifi-leaflet-react-popup',
      maxWidth: 360,
      minWidth: 280,
      offset: [0, -6],
      autoPan: true,
      autoPanPaddingTopLeft: [16, 125],
      autoPanPaddingBottomRight: [68, 48],
    });
    sharedPopupRef.current = sharedPopup;

    // Initial Non-Esri Base Tile Layer
    const tileConfig = resolveBasemapTile(basemap, theme);
    baseTileLayerRef.current = L.tileLayer(tileConfig.url, tileConfig.options).addTo(map);

    const isDarkVisual = basemap === 'dark' || theme === 'dark';
    const boundaryStyle = isDarkVisual
      ? MAP_CONFIG.BOUNDARY_STYLES.DARK
      : MAP_CONFIG.BOUNDARY_STYLES.LIGHT;

    boundaryLayerRef.current = L.geoJSON(thailandGeoData, {
      style: () => boundaryStyle,
    }).addTo(map);

    provinceLayerRef.current = L.layerGroup().addTo(map);
    districtLayerRef.current = L.layerGroup().addTo(map);
    floodLayerRef.current = L.layerGroup().addTo(map);
    evacLayerRef.current = L.layerGroup().addTo(map);
    focusLayerRef.current = L.layerGroup().addTo(map);
    mapInstanceRef.current = map;

    const c = map.getCenter();
    coordCallbackRef.current?.({
      lat: c.lat,
      lng: c.lng,
      zoom: map.getZoom(),
      mode: 'center',
    });

    const handleMouseMove = (e) => {
      if (window.matchMedia && window.matchMedia('(pointer: fine)').matches) {
        coordCallbackRef.current?.({
          lat: e.latlng.lat,
          lng: e.latlng.lng,
          zoom: map.getZoom(),
          mode: 'cursor',
        });
      }
    };

    const handleMoveOrZoom = () => {
      const center = map.getCenter();
      coordCallbackRef.current?.({
        lat: center.lat,
        lng: center.lng,
        zoom: map.getZoom(),
        mode: 'center',
      });
    };

    const handlePopupClose = (e) => {
      if (
        e.popup === sharedPopup &&
        !openingPopupGuardRef.current &&
        !switchingToSheetGuardRef.current
      ) {
        setActivePopup(null);
      }
    };

    map.on('mousemove', handleMouseMove);
    map.on('move', handleMoveOrZoom);
    map.on('zoomend', handleMoveOrZoom);
    map.on('popupclose', handlePopupClose);

    let resizeObserver = null;
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(() => {
        map.invalidateSize({ pan: false });
      });
      resizeObserver.observe(mapContainerRef.current);
    }

    return () => {
      resizeObserver?.disconnect();
      map.off('mousemove', handleMouseMove);
      map.off('move', handleMoveOrZoom);
      map.off('zoomend', handleMoveOrZoom);
      map.off('popupclose', handlePopupClose);
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }
    };
  }, []);

  // 2. React to Basemap or Theme Changes (Active layer attribution only)
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    if (baseTileLayerRef.current) {
      map.removeLayer(baseTileLayerRef.current);
    }

    const tileConfig = resolveBasemapTile(basemap, theme);
    const newTileLayer = L.tileLayer(tileConfig.url, tileConfig.options);
    newTileLayer.addTo(map);
    newTileLayer.bringToBack();
    baseTileLayerRef.current = newTileLayer;

    if (boundaryLayerRef.current && !selectedProvince) {
      const isDarkVisual = basemap === 'dark' || theme === 'dark';
      const boundaryStyle = isDarkVisual
        ? MAP_CONFIG.BOUNDARY_STYLES.DARK
        : MAP_CONFIG.BOUNDARY_STYLES.LIGHT;
      boundaryLayerRef.current.setStyle(boundaryStyle);
    }
  }, [basemap, theme]);

  // 3. React to Level 1: National Provinces View
  useEffect(() => {
    const layer = provinceLayerRef.current;
    if (!layer) return;

    if (selectedProvince) {
      layer.clearLayers();
      return;
    }

    layer.clearLayers();
    districtLayerRef.current?.clearLayers();
    floodLayerRef.current?.clearLayers();
    evacLayerRef.current?.clearLayers();

    if (boundaryLayerRef.current) {
      const isDarkVisual = basemap === 'dark' || theme === 'dark';
      const boundaryStyle = isDarkVisual
        ? MAP_CONFIG.BOUNDARY_STYLES.DARK
        : MAP_CONFIG.BOUNDARY_STYLES.LIGHT;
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
        iconSize: [68, 22],
        iconAnchor: [34, 11],
      });

      const marker = L.marker([prov.lat, prov.lng], { icon });
      marker.on('click', () => onProvinceSelect && onProvinceSelect(prov));
      layer.addLayer(marker);
    });
  }, [provinces, selectedProvince, theme, basemap]);

  // 4. React to Drilldown State & Camera Zoom Transitions
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    if (!focusedEntity) {
      handleCloseActivePopup();
    }

    const highlightProvinceBoundary = (prov) => {
      const cleanProvName = prov.nameEn
        .replace(/\s+Province/i, '')
        .toLowerCase()
        .trim();
      if (boundaryLayerRef.current) {
        boundaryLayerRef.current.eachLayer((layer) => {
          const featureName = String(layer.feature?.properties?.name || '')
            .toLowerCase()
            .trim();
          if (
            featureName.includes(cleanProvName) ||
            cleanProvName.includes(featureName)
          ) {
            layer.setStyle(MAP_CONFIG.BOUNDARY_STYLES.SELECTED);
            layer.bringToFront();
          } else {
            const dimmedStyle =
              theme === 'dark' || basemap === 'dark'
                ? MAP_CONFIG.BOUNDARY_STYLES.DIMMED_DARK
                : MAP_CONFIG.BOUNDARY_STYLES.DIMMED_LIGHT;
            layer.setStyle(dimmedStyle);
          }
        });
      }
    };

    if (selectedProvince && !selectedDistrict) {
      map.flyTo(
        [selectedProvince.lat, selectedProvince.lng],
        MAP_CONFIG.DRILLDOWN_ZOOM,
        { duration: 0.8 }
      );
      highlightProvinceBoundary(selectedProvince);
    } else if (selectedProvince && selectedDistrict) {
      const targetZoom = selectedDistrict.isAll ? MAP_CONFIG.DRILLDOWN_ZOOM : 12;
      map.flyTo([selectedDistrict.lat, selectedDistrict.lng], targetZoom, {
        duration: 0.8,
      });
      highlightProvinceBoundary(selectedProvince);
    } else if (!focusedEntity) {
      map.flyTo(MAP_CONFIG.DEFAULT_CENTER, MAP_CONFIG.DEFAULT_ZOOM, {
        duration: 0.8,
      });
      if (boundaryLayerRef.current) {
        const isDarkVisual = basemap === 'dark' || theme === 'dark';
        const boundaryStyle = isDarkVisual
          ? MAP_CONFIG.BOUNDARY_STYLES.DARK
          : MAP_CONFIG.BOUNDARY_STYLES.LIGHT;
        boundaryLayerRef.current.setStyle(boundaryStyle);
      }
    }
  }, [selectedProvince, selectedDistrict]);

  // 5. React to Focused Entity from SearchBox or Panel Selection
  useEffect(() => {
    const map = mapInstanceRef.current;
    const focusLayer = focusLayerRef.current;
    if (!map || !focusLayer) return;

    focusLayer.clearLayers();

    if (focusedEntity && focusedEntity.lat != null && focusedEntity.lng != null) {
      map.flyTo([focusedEntity.lat, focusedEntity.lng], 13, { duration: 0.8 });

      const isEvac =
        focusedEntity.type === 'EvacuationHub' ||
        focusedEntity.semantic_role === 'EVACUATION';

      const icon = L.divIcon({
        className: 'custom-search-focus-marker',
        html: `<div class="search-focus-pin ${isEvac ? 'shelter' : 'hazard'}"></div>`,
        iconSize: [18, 18],
        iconAnchor: [9, 9],
      });

      const linkedEvents = findLinkedEventsForSite(
        focusedEntity,
        drilldownData?.events || [],
        isEvac
      );
      const eventsList =
        linkedEvents.length > 0
          ? linkedEvents
          : focusedEntity.event
            ? [focusedEntity.event]
            : [];

      const marker = L.marker([focusedEntity.lat, focusedEntity.lng], { icon });
      marker.on('click', () => {
        openMarkerPopup({
          site: focusedEntity,
          events: eventsList,
          role: isEvac ? 'evac' : 'flood',
          initialMode: 'summary',
        });
      });
      marker.addTo(focusLayer);

      openMarkerPopup({
        site: focusedEntity,
        events: eventsList,
        role: isEvac ? 'evac' : 'flood',
        initialMode: focusedEntity.openInDetail ? 'detail' : 'summary',
      });
    }
  }, [focusedEntity, drilldownData?.events]);

  // 6. Level 2 Rendering: District (Amphoe) Pillar Badges
  useEffect(() => {
    const distLayer = districtLayerRef.current;
    if (!distLayer) return;

    distLayer.clearLayers();
    if (!selectedProvince || selectedDistrict) return;

    districtGroups.forEach((d) => {
      if (!d.lat || !d.lng) return;

      const cleanDName = d.name.replace(/\s+District/i, '');
      const icon = L.divIcon({
        className: 'custom-district-marker',
        html: `
          <div class="district-pillar-badge" title="${d.name} (${d.totalHazardSites} sites &bull; ${d.eventCount} reports)">
            <div class="d-pillar-header">${cleanDName}</div>
            <div class="d-pillar-stats">
              <span class="d-stat hazard">${d.totalHazardSites} Sites</span>
              <span class="d-stat events">${d.eventCount} Reports</span>
            </div>
          </div>
        `,
        iconSize: [114, 44],
        iconAnchor: [57, 22],
      });

      const marker = L.marker([d.lat, d.lng], { icon });
      marker.on('click', () => {
        if (onDistrictSelect) onDistrictSelect(d);
      });

      distLayer.addLayer(marker);
    });
  }, [districtGroups, selectedProvince, selectedDistrict]);

  // 7. Level 3 Rendering: Exact WGS84 Sites with Two-Stage MarkerPopupSummary & MarkerPopupDetail
  useEffect(() => {
    const floodLayer = floodLayerRef.current;
    const evacLayer = evacLayerRef.current;
    if (!floodLayer || !evacLayer) return;

    floodLayer.clearLayers();
    evacLayer.clearLayers();

    if (!selectedProvince || !selectedDistrict) return;

    const locationEventMap = new Map();
    const allEvents = drilldownData?.events || [];

    allEvents.forEach((event) => {
      (event.floodLocations || []).forEach((loc) => {
        if (!loc.lat || !loc.lng) return;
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

    // Exact Flood Markers (flood:hasLocation_Flood) -> Stage 1 <MarkerPopupSummary/>
    locationEventMap.forEach(({ locInfo, events }) => {
      const icon = L.divIcon({
        className: 'custom-flood-marker',
        html: `<div class="flood-hazard-marker-core" title="${locInfo.nameEn || 'Flood Inundation Site'}"></div>`,
        iconSize: [20, 20],
        iconAnchor: [10, 10],
      });

      const marker = L.marker([locInfo.lat, locInfo.lng], { icon });
      marker.on('click', () => {
        openMarkerPopup({
          site: locInfo,
          events,
          role: 'flood',
          initialMode: 'summary',
        });
      });

      floodLayer.addLayer(marker);
    });

    // Exact Evacuation Markers (flood:hasLocation_Evacuation) -> Stage 1 <MarkerPopupSummary/>
    const rawEvacuations = drilldownData?.evacuations || [];
    const filteredEvacuations = rawEvacuations.filter((loc) =>
      isLocationInDistrict(loc, selectedDistrict, selectedProvince)
    );

    filteredEvacuations.forEach((loc) => {
      if (!loc.lat || !loc.lng) return;

      const icon = L.divIcon({
        className: 'custom-evac-marker',
        html: `<div class="evac-micro-diamond" title="${loc.nameEn || 'Evacuation Hub'}"></div>`,
        iconSize: [16, 16],
        iconAnchor: [8, 8],
      });

      const linkedEvents = findLinkedEventsForSite(loc, allEvents, true);
      const marker = L.marker([loc.lat, loc.lng], { icon });
      marker.on('click', () => {
        openMarkerPopup({
          site: loc,
          events: linkedEvents,
          role: 'evac',
          initialMode: 'summary',
        });
      });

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
    } else if (map.hasLayer(floodLayer)) {
      map.removeLayer(floodLayer);
    }
  }, [showFloods]);

  useEffect(() => {
    const map = mapInstanceRef.current;
    const evacLayer = evacLayerRef.current;
    if (!map || !evacLayer) return;

    if (showEvacuations) {
      if (!map.hasLayer(evacLayer)) map.addLayer(evacLayer);
    } else if (map.hasLayer(evacLayer)) {
      map.removeLayer(evacLayer);
    }
  }, [showEvacuations]);

  const showInLeafletBubble =
    activePopup && !(isMobile && activePopup.mode === 'detail');
  const showAsMobileBottomSheet =
    activePopup && isMobile && activePopup.mode === 'detail';

  return (
    <div className="sifi-leaflet-wrapper">
      <div id="leaflet-map" ref={mapContainerRef} />

      {/* Portal into Leaflet Popup DOM (Summary on all screens; Detail on Desktop/Tablet) */}
      {showInLeafletBubble &&
        popupMountEl &&
        createPortal(
          activePopup.mode === 'summary' ? (
            <MarkerPopupSummary
              site={activePopup.site}
              events={activePopup.events}
              role={activePopup.role}
              onClose={handleCloseActivePopup}
              onOpenDetail={handleExpandToDetail}
            />
          ) : (
            <MarkerPopupDetail
              site={activePopup.site}
              events={activePopup.events}
              role={activePopup.role}
              isBottomSheet={false}
              onClose={handleCloseActivePopup}
              onOpenKgPip={(ev, siteObj) => {
                onOpenEventKg?.(ev, siteObj);
              }}
            />
          ),
          popupMountEl
        )}

      {/* Mobile (< 640px) Bottom Sheet for Stage 2 <MarkerPopupDetail/> */}
      {showAsMobileBottomSheet && (
        <MarkerPopupDetail
          site={activePopup.site}
          events={activePopup.events}
          role={activePopup.role}
          isBottomSheet={true}
          onClose={handleCloseActivePopup}
          onOpenKgPip={(ev, siteObj) => {
            handleCloseActivePopup();
            onOpenEventKg?.(ev, siteObj);
          }}
        />
      )}
    </div>
  );
});

export default LeafletMap;
