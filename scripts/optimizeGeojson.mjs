import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const INPUT_FILE = path.join(ROOT, 'src', 'assets', 'thailand_provinces_detailed.json');
const OUT_DIR = path.join(ROOT, 'public', 'geo');
const OUT_PROV_DIR = path.join(OUT_DIR, 'provinces');
const OUT_INDEX_FILE = path.join(ROOT, 'src', 'data', 'provincesSeoIndex.json');

function getSqSegDist(p, a, b) {
  let x = a[0];
  let y = a[1];
  let dx = b[0] - x;
  let dy = b[1] - y;

  if (dx !== 0 || dy !== 0) {
    const t = ((p[0] - x) * dx + (p[1] - y) * dy) / (dx * dx + dy * dy);
    if (t > 1) {
      x = b[0];
      y = b[1];
    } else if (t > 0) {
      x += dx * t;
      y += dy * t;
    }
  }

  dx = p[0] - x;
  dy = p[1] - y;
  return dx * dx + dy * dy;
}

function simplifyDPStep(points, first, last, sqTolerance, simplified) {
  let maxSqDist = sqTolerance;
  let index = -1;

  for (let i = first + 1; i < last; i++) {
    const sqDist = getSqSegDist(points[i], points[first], points[last]);
    if (sqDist > maxSqDist) {
      index = i;
      maxSqDist = sqDist;
    }
  }

  if (maxSqDist > sqTolerance && index !== -1) {
    if (index - first > 1) simplifyDPStep(points, first, index, sqTolerance, simplified);
    simplified.push(points[index]);
    if (last - index > 1) simplifyDPStep(points, index, last, sqTolerance, simplified);
  }
}

function simplifyRing(ring, tolerance, decimals = 5) {
  if (!Array.isArray(ring) || ring.length <= 4) {
    return ring.map(([lng, lat]) => [
      Number(lng.toFixed(decimals)),
      Number(lat.toFixed(decimals)),
    ]);
  }

  const sqTolerance = tolerance * tolerance;
  const last = ring.length - 1;
  const simplified = [ring[0]];
  simplifyDPStep(ring, 0, last, sqTolerance, simplified);
  simplified.push(ring[last]);

  const source = simplified.length >= 4 ? simplified : ring;
  return source.map(([lng, lat]) => [
    Number(lng.toFixed(decimals)),
    Number(lat.toFixed(decimals)),
  ]);
}

function simplifyGeometry(geometry, tolerance, decimals) {
  if (!geometry) return geometry;
  if (geometry.type === 'Polygon') {
    return {
      type: 'Polygon',
      coordinates: geometry.coordinates.map((ring) =>
        simplifyRing(ring, tolerance, decimals)
      ),
    };
  }
  if (geometry.type === 'MultiPolygon') {
    return {
      type: 'MultiPolygon',
      coordinates: geometry.coordinates.map((poly) =>
        poly.map((ring) => simplifyRing(ring, tolerance, decimals))
      ),
    };
  }
  return geometry;
}

function computeBboxAndCenter(geometry) {
  let minLng = Infinity;
  let minLat = Infinity;
  let maxLng = -Infinity;
  let maxLat = -Infinity;

  function visitRing(ring) {
    ring.forEach(([lng, lat]) => {
      if (lng < minLng) minLng = lng;
      if (lng > maxLng) maxLng = lng;
      if (lat < minLat) minLat = lat;
      if (lat > maxLat) maxLat = lat;
    });
  }

  if (geometry?.type === 'Polygon') {
    geometry.coordinates.forEach(visitRing);
  } else if (geometry?.type === 'MultiPolygon') {
    geometry.coordinates.forEach((poly) => poly.forEach(visitRing));
  }

  const centerLat = Number(((minLat + maxLat) / 2).toFixed(4));
  const centerLng = Number(((minLng + maxLng) / 2).toFixed(4));

  return {
    bbox: [
      Number(minLat.toFixed(4)),
      Number(minLng.toFixed(4)),
      Number(maxLat.toFixed(4)),
      Number(maxLng.toFixed(4)),
    ], // [southLat, westLng, northLat, eastLng] for Schema.org GeoShape.box
    lat: centerLat,
    lng: centerLng,
  };
}

export function slugifyProvince(name = '') {
  return String(name)
    .replace(/\s+Province/i, '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

const rawBytes = fs.readFileSync(INPUT_FILE, 'utf8');
const rawGeo = JSON.parse(rawBytes);

fs.mkdirSync(OUT_PROV_DIR, { recursive: true });
fs.mkdirSync(path.dirname(OUT_INDEX_FILE), { recursive: true });

const lowFeatures = rawGeo.features.map((f) => ({
  type: 'Feature',
  properties: {
    name: f.properties?.name || '',
    slug: slugifyProvince(f.properties?.name || ''),
  },
  geometry: simplifyGeometry(f.geometry, 0.012, 4),
}));

fs.writeFileSync(
  path.join(OUT_DIR, 'thailand_provinces_low.json'),
  JSON.stringify({ type: 'FeatureCollection', features: lowFeatures })
);

const seoIndex = [];
rawGeo.features.forEach((f) => {
  const name = f.properties?.name || '';
  const slug = slugifyProvince(name);
  if (!slug) return;
  const spatial = computeBboxAndCenter(f.geometry);
  seoIndex.push({
    nameEn: name,
    slug,
    lat: spatial.lat,
    lng: spatial.lng,
    bbox: spatial.bbox,
  });

  const provFeature = {
    type: 'Feature',
    properties: { name, slug },
    geometry: simplifyGeometry(f.geometry, 0.0012, 5),
  };
  fs.writeFileSync(path.join(OUT_PROV_DIR, `${slug}.json`), JSON.stringify(provFeature));
});

seoIndex.sort((a, b) => a.nameEn.localeCompare(b.nameEn));
fs.writeFileSync(OUT_INDEX_FILE, JSON.stringify(seoIndex, null, 2));

console.log(`[GeoJSON & SEO Index] Generated ${seoIndex.length} provinces index + simplified GeoJSON.`);
