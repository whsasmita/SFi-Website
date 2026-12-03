import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const INPUT_FILE = path.join(ROOT, 'src', 'assets', 'thailand_provinces_detailed.json');
const OUT_DIR = path.join(ROOT, 'public', 'geo');
const OUT_PROV_DIR = path.join(OUT_DIR, 'provinces');

/**
 * Perpendicular squared distance from point p to segment [a, b]
 */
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

/**
 * Ramer-Douglas-Peucker polyline simplification + coordinate precision rounding
 */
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

  // Ensure valid closed ring (>= 4 vertices)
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

// 1. Build lightweight National LOD GeoJSON (zoom <= 7, tolerance 0.008 deg ~850m, 4-5 decimals)
const lowFeatures = rawGeo.features.map((f) => ({
  type: 'Feature',
  properties: {
    name: f.properties?.name || '',
    slug: slugifyProvince(f.properties?.name || ''),
  },
  geometry: simplifyGeometry(f.geometry, 0.008, 4),
}));

const nationalLowPath = path.join(OUT_DIR, 'thailand_provinces_low.json');
const nationalLowJson = JSON.stringify({
  type: 'FeatureCollection',
  features: lowFeatures,
});
fs.writeFileSync(nationalLowPath, nationalLowJson);

// 2. Prebuild per-province detail GeoJSON (zoom >= 8, tolerance 0.0012 deg ~130m, 5 decimals)
let totalProvBytes = 0;
rawGeo.features.forEach((f) => {
  const name = f.properties?.name || '';
  const slug = slugifyProvince(name);
  if (!slug) return;
  const provFeature = {
    type: 'Feature',
    properties: { name, slug },
    geometry: simplifyGeometry(f.geometry, 0.001, 5),
  };
  const str = JSON.stringify(provFeature);
  totalProvBytes += Buffer.byteLength(str);
  fs.writeFileSync(path.join(OUT_PROV_DIR, `${slug}.json`), str);
});

console.log(
  `[GeoJSON Optimizer] Original: ${(Buffer.byteLength(rawBytes) / 1024).toFixed(1)} KB`
);
console.log(
  `[GeoJSON Optimizer] National LOD (thailand_provinces_low.json): ${(Buffer.byteLength(nationalLowJson) / 1024).toFixed(1)} KB`
);
console.log(
  `[GeoJSON Optimizer] ${rawGeo.features.length} Per-Province files avg: ${(totalProvBytes / rawGeo.features.length / 1024).toFixed(2)} KB`
);
