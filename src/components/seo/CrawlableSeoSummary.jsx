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
    <footer className="sifi-seo-footer" aria-label="SIFI Flood Data Summary and Province Directory">
      <details className="sifi-seo-details">
        <summary className="sifi-seo-summary-btn">
          <span>SIFI Flood Data Index &amp; Province Directory</span>
        </summary>

        <div className="sifi-seo-drawer-body">
          <section className="sifi-seo-intro">
            <h2>About SIFI — Semantic Inventory of Flood Information</h2>
            <p>
              <strong>SIFI (Semantic Inventory of Flood Information)</strong> is an interactive{' '}
              <em>Web GIS</em> platform and RDF/OWL- and SPARQL-powered{' '}
              <em>Semantic Knowledge Graph</em> for mapping flood events, inundated locations (
              <code>flood:hasLocation_Flood</code>), evacuation shelters (
              <code>flood:hasLocation_Evacuation</code>), event timestamps, and structured
              quantitative disaster impacts across the 2024–2026 observation period.
            </p>
            <dl className="sifi-seo-stats-dl">
              <div>
                <dt>Total Flood Events</dt>
                <dd>{totalEvents} events</dd>
              </div>
              <div>
                <dt>Affected Locations</dt>
                <dd>{totalFloodSites} sites</dd>
              </div>
              <div>
                <dt>Evacuation Shelters</dt>
                <dd>{totalEvacSites} locations</dd>
              </div>
              <div>
                <dt>Regional Coverage</dt>
                <dd>{totalProvinces} provinces (2024–2026)</dd>
              </div>
            </dl>
          </section>

          {selectedProvince && events.length > 0 && (
            <section className="sifi-seo-events-links">
              <h3>
                Flood Event Reports in{' '}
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
                        {ev.titleEn || ev.title || `Flood Event #${ev.articleId}`}
                      </a>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          <nav className="sifi-seo-prov-nav" aria-label="Flood Map Directory by Province">
            <h3>Flood Map Index by Province ({provinceCatalog.length} Provinces)</h3>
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
