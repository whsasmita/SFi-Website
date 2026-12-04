import React, { memo } from 'react';
import provincesSeoIndex from '../../data/provincesSeoIndex.json';
import { buildProvincePath, buildEventPath } from '../../seo/seoUtils.js';

/**
 * CrawlableSeoSummary Component
 * Provides transparent, non-cloaked, semantically structured HTML text & internal links
 * inside a compact collapsible <footer> disclosure so both search engine crawlers
 * and keyboard/screen-reader users can read flood statistics and navigate all 77 provinces
 * and linked flood events via real <a href="..."> links.
 */
const CrawlableSeoSummary = memo(function CrawlableSeoSummary({
  stats,
  provinces = [],
  selectedProvince,
  events = [],
  onNavigate,
}) {
  const provinceCatalog = provinces.length > 0 ? provinces : provincesSeoIndex;
  const totalEvents = stats?.totalEvents ?? 345;
  const totalFloodSites = stats?.totalFloodLocations ?? 680;
  const totalEvacSites = stats?.totalEvacuationLocations ?? 81;
  const totalProvinces = stats?.totalProvinces ?? 77;

  const handleLinkClick = (e, path) => {
    if (
      !onNavigate ||
      e.defaultPrevented ||
      e.button !== 0 ||
      e.metaKey ||
      e.altKey ||
      e.ctrlKey ||
      e.shiftKey
    ) {
      return;
    }
    e.preventDefault();
    onNavigate(path);
  };

  return (
    <footer className="sifi-seo-footer" aria-label="Ringkasan Data dan Indeks Wilayah SIFI">
      <details className="sifi-seo-details">
        <summary className="sifi-seo-summary-btn">
          <span>Indeks Data Banjir &amp; Direktori Provinsi SIFI</span>
        </summary>

        <div className="sifi-seo-drawer-body">
          <section className="sifi-seo-intro">
            <h2>Tentang SIFI — Sistem Inventory of Flood Information</h2>
            <p>
              <strong>SIFI (Sistem Inventory of Flood Information)</strong> adalah platform{' '}
              <em>Web GIS</em> interaktif dan <em>Semantic Knowledge Graph</em> berbasis RDF/OWL
              serta SPARQL untuk memetakan kejadian banjir, titik genangan (
              <code>flood:hasLocation_Flood</code>), posko evakuasi (
              <code>flood:hasLocation_Evacuation</code>), waktu kejadian, dan dampak kuantitatif
              bencana secara terstruktur pada periode pengamatan 2024–2026.
            </p>
            <dl className="sifi-seo-stats-dl">
              <div>
                <dt>Total Kejadian Banjir</dt>
                <dd>{totalEvents} kejadian</dd>
              </div>
              <div>
                <dt>Lokasi Terdampak</dt>
                <dd>{totalFloodSites} titik</dd>
              </div>
              <div>
                <dt>Posko Evakuasi</dt>
                <dd>{totalEvacSites} lokasi</dd>
              </div>
              <div>
                <dt>Cakupan Wilayah</dt>
                <dd>{totalProvinces} provinsi (2024–2026)</dd>
              </div>
            </dl>
          </section>

          {selectedProvince && events.length > 0 && (
            <section className="sifi-seo-events-links">
              <h3>
                Laporan Kejadian Banjir di{' '}
                {selectedProvince.nameEn.replace(/\s+Province/i, '')} ({events.length})
              </h3>
              <ul className="sifi-seo-link-list">
                {events.slice(0, 25).map((ev) => {
                  const evPath = buildEventPath(ev);
                  return (
                    <li key={`seo-ev-${ev.articleId}`}>
                      <a
                        href={evPath}
                        onClick={(e) => handleLinkClick(e, evPath)}
                      >
                        {ev.titleEn || ev.title || `Kejadian Banjir #${ev.articleId}`}
                      </a>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          <nav className="sifi-seo-prov-nav" aria-label="Daftar Peta Banjir per Provinsi">
            <h3>Indeks Peta Banjir per Provinsi ({provinceCatalog.length} Provinsi)</h3>
            <ul className="sifi-seo-prov-grid">
              {provinceCatalog.map((p) => {
                const cleanName = String(p.nameEn || '').replace(/\s+Province/i, '');
                const path = buildProvincePath(cleanName);
                return (
                  <li key={`seo-prov-${cleanName}`}>
                    <a
                      href={path}
                      onClick={(e) => handleLinkClick(e, path)}
                    >
                      {cleanName}
                      {p.eventCount ? ` (${p.eventCount})` : ''}
                    </a>
                  </li>
                );
              })}
            </ul>
          </nav>
        </div>
      </details>
    </footer>
  );
});

export default CrawlableSeoSummary;
