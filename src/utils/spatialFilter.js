/**
 * Spatial Filter & Point-in-Polygon Engine
 * Enforces strict geographical boundaries based on Thailand Administrative GeoJSON
 * and protects against cross-regional location bleeding in multi-location disaster events.
 */

import provincesSeoIndex from '../data/provincesSeoIndex.json';
import { formatEnglishAddress } from './addressNormalizer.js';

// Pre-index lightweight bounding boxes (5 KB) + dynamically registered GeoJSON geometries
const provinceFeatureMap = new Map();
const provinceBboxMap = new Map();

(provincesSeoIndex || []).forEach((entry) => {
  const cleanName = String(entry.nameEn || '')
    .toLowerCase()
    .replace(/\s+province/i, '')
    .trim();
  if (cleanName && Array.isArray(entry.bbox)) {
    provinceBboxMap.set(cleanName, entry.bbox); // [southLat, westLng, northLat, eastLng]
  }
});

export function registerGeoJsonFeatures(geoJsonOrFeature) {
  if (!geoJsonOrFeature) return;
  const list = Array.isArray(geoJsonOrFeature.features)
    ? geoJsonOrFeature.features
    : geoJsonOrFeature.type === 'Feature'
      ? [geoJsonOrFeature]
      : [];
  list.forEach((feature) => {
    const rawName = feature?.properties?.name || '';
    const cleanName = rawName.toLowerCase().replace(/\s+province/i, '').trim();
    if (cleanName && feature.geometry) {
      provinceFeatureMap.set(cleanName, feature);
    }
  });
}

/**
 * Standard Ray-Casting algorithm for Point-in-Polygon testing
 * @param {[number, number]} pt - [longitude, latitude]
 * @param {Array<[number, number]>} ring - Ring coordinates
 * @returns {boolean}
 */
function isPointInRing(pt, ring) {
  const [x, y] = pt;
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0];
    const yi = ring[i][1];
    const xj = ring[j][0];
    const yj = ring[j][1];

    const intersect = ((yi > y) !== (yj > y)) && (x < ((xj - xi) * (y - yi)) / (yj - yi) + xi);
    if (intersect) inside = !inside;
  }
  return inside;
}

/**
 * Tests whether [lat, lng] is geographically enclosed by a GeoJSON geometry (Polygon or MultiPolygon)
 * @param {number} lat - Latitude (WGS84)
 * @param {number} lng - Longitude (WGS84)
 * @param {Object} geom - GeoJSON geometry object
 * @returns {boolean}
 */
export function isPointInGeometry(lat, lng, geom) {
  if (!geom || !geom.coordinates) return false;
  const pt = [lng, lat];

  if (geom.type === 'Polygon') {
    // Must be inside exterior ring (ring 0) and not inside any interior hole ring (ring > 0)
    if (!isPointInRing(pt, geom.coordinates[0])) return false;
    for (let h = 1; h < geom.coordinates.length; h++) {
      if (isPointInRing(pt, geom.coordinates[h])) return false;
    }
    return true;
  } else if (geom.type === 'MultiPolygon') {
    for (const poly of geom.coordinates) {
      if (isPointInRing(pt, poly[0])) {
        let insideHole = false;
        for (let h = 1; h < poly.length; h++) {
          if (isPointInRing(pt, poly[h])) {
            insideHole = true;
            break;
          }
        }
        if (!insideHole) return true;
      }
    }
    return false;
  }

  return false;
}

/**
 * Determines whether a location object strictly belongs to the specified province.
 * Employs Point-in-Polygon (PiP) on detailed provincial boundaries combined with
 * reverse-geocoded address confirmation.
 * 
 * @param {Object} loc - Location node with lat, lng, nameEn, formattedAddress
 * @param {Object|string} [province] - Target province object or name
 * @returns {boolean}
 */
export function isLocationInProvince(loc, province) {
  if (!loc || loc.lat === null || loc.lat === undefined || loc.lng === null || loc.lng === undefined) {
    return false;
  }
  if (!province) return true; // Level 1 (National) shows all valid coordinates

  const provNameEn = (typeof province === 'string' ? province : province.nameEn || '')
    .replace(/\s+province/i, '')
    .toLowerCase()
    .trim();

  const provNameTh = typeof province === 'object' && province.nameTh
    ? province.nameTh.replace(/จังหวัด/g, '').trim()
    : '';

  const rawNameEn = (loc.nameEn || '').toLowerCase().trim();

  // Exclude country-level centroid ("Thailand" in Bangkok) when viewing non-Bangkok province
  if (rawNameEn === 'thailand' && provNameEn !== 'bangkok') {
    return false;
  }

  // 1. Primary check: Point-in-Polygon against registered boundary (or lightweight bbox pre-check)
  const feature = provinceFeatureMap.get(provNameEn);
  if (feature) {
    if (isPointInGeometry(loc.lat, loc.lng, feature.geometry)) {
      return true;
    }
  } else {
    const bbox = provinceBboxMap.get(provNameEn);
    if (
      bbox &&
      loc.lat >= bbox[0] &&
      loc.lng >= bbox[1] &&
      loc.lat <= bbox[2] &&
      loc.lng <= bbox[3]
    ) {
      return true;
    }
  }

  // 2. Secondary fallback: Address / Name text verification
  const normAddr = formatEnglishAddress(loc.formattedAddress, loc).toLowerCase();
  const rawAddr = (loc.formattedAddress || '').toLowerCase();
  const rawNameTh = loc.nameTh || '';

  const matchesEn = provNameEn && (
    normAddr.includes(provNameEn) ||
    rawAddr.includes(provNameEn) ||
    rawNameEn.includes(provNameEn)
  );

  const matchesTh = provNameTh && (
    rawAddr.includes(provNameTh) ||
    rawNameTh.includes(provNameTh)
  );

  if (matchesEn || matchesTh) {
    // If textual match exists, ensure coordinate is reasonably close to province center (within ~2 degrees)
    if (typeof province === 'object' && province.lat && province.lng) {
      const dLat = Math.abs(loc.lat - province.lat);
      const dLng = Math.abs(loc.lng - province.lng);
      if (dLat < 2.5 && dLng < 2.5) {
        return true;
      }
    } else {
      return true;
    }
  }

  return false;
}

/**
 * Extracts and detects the District (Amphoe) name from a location's administrative metadata and address.
 * @param {Object} loc
 * @returns {string|null}
 */
export function detectDistrict(loc) {
  if (!loc) return null;
  if ((loc.adminLevel === 2 || loc.category === 'DISTRICT') && loc.nameEn) {
    return loc.nameEn.trim();
  }

  const normAddr = formatEnglishAddress(loc.formattedAddress, loc);
  const combined = `${normAddr || ''} ${loc.formattedAddress || ''} ${loc.nameEn || ''}`;

  const distMatch = combined.match(/([A-Z][a-zA-Z\s]+?\s+District)/i);
  if (distMatch) return distMatch[1].trim();

  const amphoeMatch = combined.match(/Amphoe\s+([A-Z][a-zA-Z\s]+)/i);
  if (amphoeMatch) return `${amphoeMatch[1].trim()} District`;

  return null;
}

/**
 * Determines whether a location strictly belongs to the selected district.
 * 
 * @param {Object} loc - Location node
 * @param {Object} [district] - Selected district object (from districtGroups or sidebar)
 * @param {Object} [province] - Selected province object
 * @returns {boolean}
 */
export function isLocationInDistrict(loc, district, province) {
  if (!isLocationInProvince(loc, province)) {
    return false;
  }
  if (!district || district.isAll) {
    return true; // All districts in this province are accepted
  }

  const targetName = (district.name || '').replace(/\s+(District|Area)/i, '').toLowerCase().trim();

  // 1. Direct membership in district group collections
  if (Array.isArray(district.floodLocations)) {
    const isDirectMember = district.floodLocations.some(
      (fl) =>
        (fl.id && loc.id && String(fl.id) === String(loc.id)) ||
        (fl.uri && loc.uri && fl.uri === loc.uri) ||
        (fl.lat && loc.lat && Math.abs(fl.lat - loc.lat) < 0.0001 && Math.abs(fl.lng - loc.lng) < 0.0001)
    );
    if (isDirectMember) return true;
  }

  if (Array.isArray(district.evacuationLocations)) {
    const isEvacMember = district.evacuationLocations.some(
      (el) =>
        (el.id && loc.id && String(el.id) === String(loc.id)) ||
        (el.uri && loc.uri && el.uri === loc.uri) ||
        (el.lat && loc.lat && Math.abs(el.lat - loc.lat) < 0.0001 && Math.abs(el.lng - loc.lng) < 0.0001)
    );
    if (isEvacMember) return true;
  }

  if (Array.isArray(district.subLocations)) {
    const isSubMember = district.subLocations.some(
      (sl) =>
        (sl.id && loc.id && String(sl.id) === String(loc.id)) ||
        (sl.uri && loc.uri && sl.uri === loc.uri) ||
        (sl.lat && loc.lat && Math.abs(sl.lat - loc.lat) < 0.0001 && Math.abs(sl.lng - loc.lng) < 0.0001)
    );
    if (isSubMember) return true;
  }

  // 2. Detected district name match
  const locDistrict = detectDistrict(loc);
  if (locDistrict) {
    const cleanLocDistrict = locDistrict.replace(/\s+(District|Area)/i, '').toLowerCase().trim();
    if (cleanLocDistrict === targetName || cleanLocDistrict.includes(targetName) || targetName.includes(cleanLocDistrict)) {
      return true;
    }
  }

  // 3. Textual address and name matching
  const normAddr = formatEnglishAddress(loc.formattedAddress, loc).toLowerCase();
  const rawAddr = (loc.formattedAddress || '').toLowerCase();
  const rawNameEn = (loc.nameEn || '').toLowerCase();

  if (targetName && (normAddr.includes(targetName) || rawAddr.includes(targetName) || rawNameEn.includes(targetName))) {
    return true;
  }

  return false;
}
