import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  SITE_URL,
  SITE_NAME,
  slugifyProvince,
  buildProvincePath,
  buildEventPath,
  clampTitle,
  clampDescription,
} from '../src/seo/seoUtils.js';
import {
  buildHomeJsonLd,
  buildProvinceJsonLd,
  buildEventJsonLd,
} from '../src/seo/jsonLdTemplates.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const DIST_DIR = path.join(ROOT, 'dist');
const PROV_INDEX_PATH = path.join(ROOT, 'src', 'data', 'provincesSeoIndex.json');
const SNAPSHOT_PATH = path.join(ROOT, 'src', 'data', 'seoLiveSnapshot.json');

function escapeHtml(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function injectRouteSeoIntoHtml(templateHtml, {
  title,
  description,
  canonicalPath,
  ogType = 'website',
  ogImage,
  ogImageAlt,
  noindex = false,
  jsonLd,
  crawlerBodyHtml,
}) {
  const safeTitle = clampTitle(title, 60);
  const safeDesc = clampDescription(description, 158);
  const canonicalUrl =
    canonicalPath === '/' ? `${SITE_URL}/` : `${SITE_URL}${canonicalPath}`;
  const robots = noindex
    ? 'noindex, follow'
    : 'index, follow, max-image-preview:large, max-snippet:-1';

  const headTags = `
    <link rel="canonical" href="${escapeHtml(canonicalUrl)}" />
    <link rel="alternate" hreflang="id" href="${escapeHtml(canonicalUrl)}" />
    <link rel="alternate" hreflang="en" href="${escapeHtml(canonicalUrl)}?lang=en" />
    <link rel="alternate" hreflang="x-default" href="${escapeHtml(canonicalUrl)}" />
    <meta name="robots" content="${robots}" />
    <meta property="og:site_name" content="${escapeHtml(SITE_NAME)}" />
    <meta property="og:title" content="${escapeHtml(safeTitle)}" />
    <meta property="og:description" content="${escapeHtml(safeDesc)}" />
    <meta property="og:type" content="${ogType}" />
    <meta property="og:url" content="${escapeHtml(canonicalUrl)}" />
    <meta property="og:image" content="${escapeHtml(ogImage)}" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta property="og:image:alt" content="${escapeHtml(ogImageAlt)}" />
    <meta property="og:locale" content="id_ID" />
    <meta property="og:locale:alternate" content="en_US" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${escapeHtml(safeTitle)}" />
    <meta name="twitter:description" content="${escapeHtml(safeDesc)}" />
    <meta name="twitter:image" content="${escapeHtml(ogImage)}" />
    ${jsonLd ? `<script type="application/ld+json">${JSON.stringify(jsonLd)}</script>` : ''}
  `;

  let html = templateHtml
    .replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapeHtml(safeTitle)}</title>`)
    .replace(
      /<meta\s+name="description"[\s\S]*?\/>/i,
      `<meta name="description" content="${escapeHtml(safeDesc)}" />`
    )
    .replace('</head>', `${headTags}\n  </head>`);

  if (crawlerBodyHtml) {
    // Pre-populate #root with semantic crawlable HTML that React cleanly replaces on mount
    html = html.replace(
      '<div id="root"></div>',
      `<div id="root"><article class="sifi-prerender-article">${crawlerBodyHtml}</article></div>`
    );
  }

  return html;
}

function main() {
  const baseHtmlPath = path.join(DIST_DIR, 'index.html');
  if (!fs.existsSync(baseHtmlPath)) {
    console.warn('[Prerender] dist/index.html not found. Run vite build first.');
    return;
  }

  const templateHtml = fs.readFileSync(baseHtmlPath, 'utf8');
  const provinces = JSON.parse(fs.readFileSync(PROV_INDEX_PATH, 'utf8'));
  const snapshot = fs.existsSync(SNAPSHOT_PATH)
    ? JSON.parse(fs.readFileSync(SNAPSHOT_PATH, 'utf8'))
    : {};

  const stats = snapshot.getSpatialStatistics || {
    totalProvinces: 77,
    totalEvents: 345,
    totalFloodLocations: 680,
    totalEvacuationLocations: 81,
  };

  const liveCountMap = new Map();
  (snapshot.getProvinces || []).forEach((p) => {
    liveCountMap.set(slugifyProvince(p.nameEn), p.eventCount || 0);
  });

  const provinceLinksHtml = provinces
    .map((p) => {
      const cleanName = p.nameEn.replace(/\s+Province/i, '');
      const cnt = liveCountMap.get(p.slug) || 0;
      return `<li><a href="${buildProvincePath(cleanName)}">Peta Banjir ${escapeHtml(cleanName)}${cnt ? ` (${cnt} kejadian)` : ''}</a></li>`;
    })
    .join('');

  // 1. Prerender Home Page (dist/index.html)
  const homeHtml = injectRouteSeoIntoHtml(templateHtml, {
    title: 'SIFI — Sistem Inventory of Flood Information | Peta Banjir',
    description: `SIFI (Sistem Inventory of Flood Information) menyajikan peta banjir interaktif Web GIS & Knowledge Graph RDF: ${stats.totalEvents} kejadian banjir dan ${stats.totalFloodLocations} titik terdampak.`,
    canonicalPath: '/',
    ogType: 'website',
    ogImage: `${SITE_URL}/og/og-default.svg`,
    ogImageAlt: 'SIFI — Sistem Inventory of Flood Information | Peta Banjir Interaktif',
    jsonLd: buildHomeJsonLd({ stats }),
    crawlerBodyHtml: `
      <header><h1>SIFI — Sistem Inventory of Flood Information</h1></header>
      <section>
        <h2>Ringkasan Inventaris Banjir &amp; Knowledge Graph Spasial</h2>
        <p>Platform Web GIS interaktif dan grafik pengetahuan RDF/SPARQL untuk pemetaan kejadian banjir (${stats.totalEvents} laporan), ${stats.totalFloodLocations} lokasi terdampak banjir, dan ${stats.totalEvacuationLocations} posko evakuasi pada 77 provinsi (periode 2024–2026).</p>
      </section>
      <nav aria-label="Daftar Peta Banjir Provinsi">
        <h2>Indeks Peta Banjir per Provinsi</h2>
        <ul>${provinceLinksHtml}</ul>
      </nav>
    `,
  });
  fs.writeFileSync(baseHtmlPath, homeHtml);

  // 2. Prerender All 77 Province Pages (dist/provinsi/[slug]/index.html)
  provinces.forEach((prov) => {
    const cleanName = prov.nameEn.replace(/\s+Province/i, '');
    const evCount = liveCountMap.get(prov.slug) || 0;
    const provDir = path.join(DIST_DIR, 'provinsi', prov.slug);
    fs.mkdirSync(provDir, { recursive: true });

    const provHtml = injectRouteSeoIntoHtml(templateHtml, {
      title: `Peta Banjir ${cleanName} — Data & Lokasi | SIFI`,
      description: `Pantau peta banjir interaktif Provinsi ${cleanName} di SIFI: mencakup ${evCount} laporan kejadian banjir, koordinat lokasi terdampak, posko evakuasi, dan RDF Knowledge Graph.`,
      canonicalPath: `/provinsi/${prov.slug}`,
      ogType: 'place',
      ogImage: `${SITE_URL}/og/provinsi/${prov.slug}.svg`,
      ogImageAlt: `Peta Banjir Interaktif Provinsi ${cleanName} — SIFI`,
      jsonLd: buildProvinceJsonLd({
        province: { nameEn: prov.nameEn, lat: prov.lat, lng: prov.lng },
        seoEntry: prov,
        eventsCount: evCount,
      }),
      crawlerBodyHtml: `
        <header><h1>Peta &amp; Data Banjir Provinsi ${escapeHtml(cleanName)} — SIFI</h1></header>
        <nav aria-label="Breadcrumb"><a href="/">Beranda SIFI</a> &rsaquo; <span>Provinsi ${escapeHtml(cleanName)}</span></nav>
        <section>
          <h2>Statistik Spasial Banjir ${escapeHtml(cleanName)}</h2>
          <p>Wilayah Provinsi ${escapeHtml(cleanName)} (koordinat pusat ${prov.lat}, ${prov.lng}) memiliki ${evCount} kejadian banjir tercatat pada SIFI Semantic Flood Inventory.</p>
        </section>
      `,
    });

    fs.writeFileSync(path.join(provDir, 'index.html'), provHtml);
  });

  // 3. Prerender Event Pages from Snapshot (dist/event/[id]-[slug]/index.html)
  const events = snapshot.getFloodEvents || [];
  let prerenderedEvents = 0;
  events.slice(0, 200).forEach((ev) => {
    if (!ev?.articleId) return;
    const evPath = buildEventPath(ev); // /event/123-slug
    const relDir = evPath.replace(/^\/+/, '');
    const outDir = path.join(DIST_DIR, relDir);
    fs.mkdirSync(outDir, { recursive: true });

    const evTitle = ev.titleEn || ev.title || `Kejadian Banjir #${ev.articleId}`;
    const evHtml = injectRouteSeoIntoHtml(templateHtml, {
      title: `${evTitle} | SIFI`,
      description: `Detail kejadian banjir #${ev.articleId} (${ev.publishDate || '2024–2026'}) pada SIFI Knowledge Graph: lokasi terdampak, waktu kejadian, dan dampak bencana.`,
      canonicalPath: evPath,
      ogType: 'article',
      ogImage: `${SITE_URL}/og/og-default.svg`,
      ogImageAlt: `${evTitle} — SIFI`,
      jsonLd: buildEventJsonLd({ event: ev }),
      crawlerBodyHtml: `
        <header><h1>${escapeHtml(evTitle)}</h1></header>
        <nav aria-label="Breadcrumb"><a href="/">Beranda SIFI</a> &rsaquo; <span>Event #${ev.articleId}</span></nav>
        <p>Tanggal pencatatan: ${escapeHtml(ev.publishDate || 'Recorded Date')} • ID Artikel Knowledge Graph: #${ev.articleId}.</p>
      `,
    });
    fs.writeFileSync(path.join(outDir, 'index.html'), evHtml);
    prerenderedEvents += 1;
  });

  // 4. Prerender Dedicated Static 404 Page (dist/404.html)
  const notFoundHtml = injectRouteSeoIntoHtml(templateHtml, {
    title: '404 Halaman Tidak Ditemukan | SIFI Web GIS',
    description:
      'Halaman atau koordinat wilayah banjir yang Anda cari tidak ditemukan pada SIFI — Sistem Inventory of Flood Information.',
    canonicalPath: '/404',
    ogImage: `${SITE_URL}/og/og-default.svg`,
    ogImageAlt: '404 — SIFI',
    noindex: true,
    crawlerBodyHtml: `
      <main>
        <h1>404 — Halaman Tidak Ditemukan</h1>
        <p>Kembali ke <a href="/">Peta Banjir Interaktif SIFI</a>.</p>
      </main>
    `,
  });
  fs.writeFileSync(path.join(DIST_DIR, '404.html'), notFoundHtml);

  console.log(
    `[Prerender SSG] Prerendered 1 Home + ${provinces.length} Provinces + ${prerenderedEvents} Events + 404.html in dist/`
  );
}

main();
