import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const PUBLIC_DIR = path.join(ROOT, 'public');
const OG_DIR = path.join(PUBLIC_DIR, 'og');
const OG_PROV_DIR = path.join(OG_DIR, 'provinsi');
const PROV_INDEX_PATH = path.join(ROOT, 'src', 'data', 'provincesSeoIndex.json');

const SITE_URL = (process.env.VITE_SITE_URL || 'https://sifi.wefgis.com').replace(/\/+$/, '');
const GRAPHQL_URL =
  process.env.VITE_API_GRAPHQL_URL || 'https://sfigraphql.wefgis.com/api/v1/graphql';

function slugify(text = '') {
  return String(text)
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function escapeXml(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function normalizeIsoDate(rawDate, fallbackIso) {
  if (!rawDate) return fallbackIso;
  const parsed = new Date(rawDate);
  if (Number.isNaN(parsed.getTime())) return fallbackIso;
  return parsed.toISOString().split('T')[0];
}

function renderOgCardSvg({ badge, title, subtitle, statLine }) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#0b1120"/>
      <stop offset="55%" stop-color="#0f172a"/>
      <stop offset="100%" stop-color="#075985"/>
    </linearGradient>
  </defs>
  <rect width="1200" height="630" fill="url(#bg)"/>
  <g stroke="#1e293b" stroke-width="1" opacity="0.55">
    <line x1="0" y1="126" x2="1200" y2="126"/>
    <line x1="0" y1="252" x2="1200" y2="252"/>
    <line x1="0" y1="378" x2="1200" y2="378"/>
    <line x1="0" y1="504" x2="1200" y2="504"/>
    <line x1="240" y1="0" x2="240" y2="630"/>
    <line x1="480" y1="0" x2="480" y2="630"/>
    <line x1="720" y1="0" x2="720" y2="630"/>
    <line x1="960" y1="0" x2="960" y2="630"/>
  </g>
  <rect x="72" y="72" width="1056" height="486" rx="24" fill="#0f172a" fill-opacity="0.82" stroke="#38bdf8" stroke-opacity="0.4" stroke-width="2"/>
  <rect x="112" y="118" width="380" height="40" rx="20" fill="#0284c7" fill-opacity="0.24" stroke="#38bdf8" stroke-width="1.5"/>
  <text x="134" y="145" fill="#7dd3fc" font-family="Inter,Segoe UI,Arial,sans-serif" font-size="18" font-weight="700" letter-spacing="2">${escapeXml(badge)}</text>
  <text x="112" y="236" fill="#f8fafc" font-family="Inter,Segoe UI,Arial,sans-serif" font-size="64" font-weight="800" letter-spacing="6">${escapeXml(title)}</text>
  <text x="112" y="294" fill="#cbd5e1" font-family="Inter,Segoe UI,Arial,sans-serif" font-size="28" font-weight="500">${escapeXml(subtitle)}</text>
  <line x1="112" y1="342" x2="1088" y2="342" stroke="#334155" stroke-width="2"/>
  <text x="112" y="408" fill="#38bdf8" font-family="JetBrains Mono,Consolas,monospace" font-size="24" font-weight="700">${escapeXml(statLine)}</text>
  <text x="112" y="502" fill="#94a3b8" font-family="Inter,Segoe UI,Arial,sans-serif" font-size="20">sifi.wefgis.com • Interactive Web GIS &amp; RDF Knowledge Graph</text>
</svg>`;
}

async function fetchLiveSeoPayload() {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 7000);
  try {
    const query = `
      query SitemapQuery {
        getSpatialStatistics {
          totalEvents
          totalFloodLocations
          totalEvacuationLocations
        }
        getProvinces {
          nameEn
          eventCount
        }
        getFloodEvents(limit: 500, offset: 0) {
          articleId
          titleEn
          title
          publishDate
        }
      }
    `;
    const res = await fetch(GRAPHQL_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query }),
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = await res.json();
    return json.data || null;
  } catch (err) {
    console.warn(`[Sitemap Generator] Live GraphQL unreachable (${err.message}), using local province index.`);
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function main() {
  const today = new Date().toISOString().split('T')[0];
  const localProvinces = JSON.parse(fs.readFileSync(PROV_INDEX_PATH, 'utf8'));
  const live = await fetchLiveSeoPayload();

  // Save cached snapshot for post-build prerenderer too
  const snapshotPath = path.join(ROOT, 'src', 'data', 'seoLiveSnapshot.json');
  if (live) {
    fs.writeFileSync(snapshotPath, JSON.stringify({ generatedAt: today, ...live }, null, 2));
  } else if (!fs.existsSync(snapshotPath)) {
    fs.writeFileSync(
      snapshotPath,
      JSON.stringify(
        {
          generatedAt: today,
          getSpatialStatistics: {
            totalEvents: 345,
            totalFloodLocations: 680,
            totalEvacuationLocations: 81,
          },
          getProvinces: localProvinces.map((p) => ({ nameEn: p.nameEn, eventCount: 0 })),
          getFloodEvents: [],
        },
        null,
        2
      )
    );
  }

  const provCountMap = new Map();
  (live?.getProvinces || []).forEach((p) => {
    const slug = slugify(String(p.nameEn || '').replace(/\s+Province/i, ''));
    provCountMap.set(slug, p.eventCount || 0);
  });

  // 1. Generate 1200x630 Default & Per-Province Open Graph Cards
  fs.mkdirSync(OG_PROV_DIR, { recursive: true });
  const stats = live?.getSpatialStatistics || {
    totalEvents: 345,
    totalFloodLocations: 680,
    totalEvacuationLocations: 81,
  };

  fs.writeFileSync(
    path.join(OG_DIR, 'og-default.svg'),
    renderOgCardSvg({
      badge: 'WEB GIS • KNOWLEDGE GRAPH',
      title: 'SIFI',
      subtitle: 'Sistem Inventory of Flood Information',
      statLine: `${stats.totalEvents} Flood Events • ${stats.totalFloodLocations} Flood Sites • 77 Provinces`,
    })
  );

  localProvinces.forEach((prov) => {
    const cleanName = prov.nameEn.replace(/\s+Province/i, '');
    const evCount = provCountMap.get(prov.slug) ?? 0;
    fs.writeFileSync(
      path.join(OG_PROV_DIR, `${prov.slug}.svg`),
      renderOgCardSvg({
        badge: 'SIFI PROVINCE FLOOD MAP',
        title: cleanName.toUpperCase().slice(0, 22),
        subtitle: `Peta Banjir & Knowledge Graph Provinsi ${cleanName}`,
        statLine: `${evCount} Recorded Flood Events • Centroid [${prov.lat}, ${prov.lng}]`,
      })
    );
  });

  // 2. Build Dynamic XML Sitemap (/ + 77 /provinsi/[slug] + /event/[id]-[slug])
  const urls = [
    {
      loc: `${SITE_URL}/`,
      lastmod: today,
      changefreq: 'daily',
      priority: '1.0',
    },
  ];

  localProvinces.forEach((prov) => {
    const evCount = provCountMap.get(prov.slug) || 0;
    urls.push({
      loc: `${SITE_URL}/provinsi/${prov.slug}`,
      lastmod: today,
      changefreq: 'weekly',
      priority: evCount > 0 ? '0.85' : '0.70',
    });
  });

  const seenEventIds = new Set();
  (live?.getFloodEvents || []).forEach((ev) => {
    if (!ev?.articleId || seenEventIds.has(ev.articleId)) return;
    seenEventIds.add(ev.articleId);
    const evSlug =
      slugify(ev.titleEn || ev.title || `flood-event-${ev.articleId}`)
        .slice(0, 64)
        .replace(/-+$/g, '') || 'kejadian-banjir';
    urls.push({
      loc: `${SITE_URL}/event/${ev.articleId}-${evSlug}`,
      lastmod: normalizeIsoDate(ev.publishDate, today),
      changefreq: 'monthly',
      priority: '0.65',
    });
  });

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls
  .map(
    (u) => `  <url>
    <loc>${escapeXml(u.loc)}</loc>
    <lastmod>${u.lastmod}</lastmod>
    <changefreq>${u.changefreq}</changefreq>
    <priority>${u.priority}</priority>
  </url>`
  )
  .join('\n')}
</urlset>
`;

  fs.writeFileSync(path.join(PUBLIC_DIR, 'sitemap.xml'), xml);
  console.log(
    `[SEO Generator] Wrote sitemap.xml (${urls.length} URLs) + ${localProvinces.length + 1} OG SVG cards.`
  );
}

main();
