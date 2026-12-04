import {
  SITE_URL,
  SITE_NAME,
  slugifyProvince,
  buildProvincePath,
  buildEventPath,
} from './seoUtils.js';

/**
 * 1. Home Page JSON-LD (@graph: WebSite + SearchAction, WebApplication, Dataset)
 */
export function buildHomeJsonLd({ stats, siteUrl = SITE_URL } = {}) {
  const totalEvents = stats?.totalEvents ?? 345;
  const totalFloodSites = stats?.totalFloodLocations ?? 680;
  const totalProvinces = stats?.totalProvinces ?? 77;

  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebSite',
        '@id': `${siteUrl}/#website`,
        url: `${siteUrl}/`,
        name: SITE_NAME,
        alternateName: 'SIFI Web GIS Flood Knowledge Graph',
        inLanguage: ['id', 'en'],
        potentialAction: {
          '@type': 'SearchAction',
          target: {
            '@type': 'EntryPoint',
            urlTemplate: `${siteUrl}/?q={search_term_string}`,
          },
          'query-input': 'required name=search_term_string',
        },
      },
      {
        '@type': 'WebApplication',
        '@id': `${siteUrl}/#webapp`,
        name: SITE_NAME,
        url: `${siteUrl}/`,
        applicationCategory: 'GeographicInformationSystem',
        operatingSystem: 'All',
        browserRequirements: 'Requires JavaScript and HTML5 Canvas/SVG support',
        description:
          'Aplikasi Web GIS interaktif dan Semantic Knowledge Graph (RDF/SPARQL) untuk pemantauan kejadian banjir, titik genangan, posko evakuasi, dan dampak bencana.',
        offers: {
          '@type': 'Offer',
          price: '0',
          priceCurrency: 'USD',
        },
      },
      {
        '@type': 'Dataset',
        '@id': `${siteUrl}/#dataset`,
        name: 'SIFI Semantic Flood Inventory & Spatial Knowledge Graph Dataset',
        description: `Inventaris spasial dan grafik pengetahuan kejadian banjir mencakup ${totalEvents} laporan kejadian terverifikasi, ${totalFloodSites} lokasi terdampak banjir, dan posko evakuasi lintas ${totalProvinces} provinsi dalam format RDF/OWL, CSV, dan JSON.`,
        url: `${siteUrl}/`,
        license: 'https://creativecommons.org/licenses/by/4.0/',
        isAccessibleForFree: true,
        keywords: [
          'banjir',
          'peta banjir interaktif',
          'flood inventory',
          'GIS',
          'Web GIS',
          'knowledge graph',
          'RDF',
          'SPARQL',
          'evacuation shelter',
          'SIFI',
        ],
        spatialCoverage: {
          '@type': 'Place',
          name: 'Thailand (77 Provinces Administrative Coverage)',
          geo: {
            '@type': 'GeoShape',
            box: '5.6128 97.3438 20.4648 105.6368',
          },
        },
        temporalCoverage: '2024-01-01/2026-12-31',
        creator: {
          '@type': 'Organization',
          name: 'SIFI Spatial Knowledge Graph Research Team',
          url: `${siteUrl}/`,
        },
        distribution: [
          {
            '@type': 'DataDownload',
            encodingFormat: 'text/csv',
            contentUrl: `${siteUrl}/`,
            name: 'SIFI Flood Inventory CSV Export',
          },
          {
            '@type': 'DataDownload',
            encodingFormat: 'application/ld+json',
            contentUrl: 'https://sfigraphql.wefgis.com/api/v1/graphql',
            name: 'SIFI GraphQL & SPARQL Semantic Endpoint',
          },
        ],
      },
    ],
  };
}

/**
 * 2. Province Page JSON-LD (@graph: Place + GeoShape, Dataset, BreadcrumbList)
 */
export function buildProvinceJsonLd({
  province,
  seoEntry,
  eventsCount = 0,
  floodSitesCount = 0,
  evacCount = 0,
  siteUrl = SITE_URL,
} = {}) {
  if (!province) return buildHomeJsonLd({ siteUrl });

  const cleanName = String(province.nameEn || '').replace(/\s+Province/i, '').trim();
  const provPath = buildProvincePath(cleanName);
  const provUrl = `${siteUrl}${provPath}`;
  const slug = slugifyProvince(cleanName);
  const bboxStr = seoEntry?.bbox
    ? seoEntry.bbox.join(' ')
    : province.lat && province.lng
      ? `${(province.lat - 0.45).toFixed(4)} ${(province.lng - 0.45).toFixed(4)} ${(province.lat + 0.45).toFixed(4)} ${(province.lng + 0.45).toFixed(4)}`
      : '5.6128 97.3438 20.4648 105.6368';

  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Place',
        '@id': `${provUrl}#place`,
        name: `${cleanName} Province`,
        alternateName: province.nameTh || undefined,
        url: provUrl,
        geo: [
          ...(province.lat != null && province.lng != null
            ? [
                {
                  '@type': 'GeoCoordinates',
                  latitude: Number(province.lat),
                  longitude: Number(province.lng),
                },
              ]
            : []),
          {
            '@type': 'GeoShape',
            box: bboxStr,
          },
        ],
        containedInPlace: {
          '@type': 'Country',
          name: 'Thailand',
        },
      },
      {
        '@type': 'Dataset',
        '@id': `${provUrl}#dataset`,
        name: `Data Kejadian & Peta Banjir Provinsi ${cleanName} — SIFI`,
        description: `Inventaris banjir terstruktur di Provinsi ${cleanName}: mencakup ${eventsCount} laporan bencana banjir, ${floodSitesCount} titik lokasi terendam, dan ${evacCount} posko evakuasi pada Knowledge Graph SIFI.`,
        url: provUrl,
        license: 'https://creativecommons.org/licenses/by/4.0/',
        isAccessibleForFree: true,
        keywords: [
          `banjir ${cleanName}`,
          `${cleanName} flood map`,
          'GIS banjir',
          'knowledge graph',
          'RDF',
          slug,
        ],
        spatialCoverage: {
          '@id': `${provUrl}#place`,
        },
        temporalCoverage: '2024-01-01/2026-12-31',
      },
      {
        '@type': 'BreadcrumbList',
        '@id': `${provUrl}#breadcrumb`,
        itemListElement: [
          {
            '@type': 'ListItem',
            position: 1,
            name: 'Beranda SIFI',
            item: `${siteUrl}/`,
          },
          {
            '@type': 'ListItem',
            position: 2,
            name: `Provinsi ${cleanName}`,
            item: provUrl,
          },
        ],
      },
    ],
  };
}

/**
 * 3. Event Page JSON-LD (@graph: Event, NewsArticle, BreadcrumbList)
 */
export function buildEventJsonLd({
  event,
  provinceName = '',
  siteUrl = SITE_URL,
} = {}) {
  if (!event) return buildHomeJsonLd({ siteUrl });

  const eventPath = buildEventPath(event);
  const eventUrl = `${siteUrl}${eventPath}`;
  const firstLoc = event.floodLocations?.[0] || event.evacuationLocations?.[0] || null;
  const cleanProv = String(provinceName || '').replace(/\s+Province/i, '').trim();
  const provUrl = cleanProv ? `${siteUrl}${buildProvincePath(cleanProv)}` : `${siteUrl}/`;
  const title = event.titleEn || event.title || `Laporan Kejadian Banjir #${event.articleId}`;

  const breadcrumbItems = [
    {
      '@type': 'ListItem',
      position: 1,
      name: 'Beranda SIFI',
      item: `${siteUrl}/`,
    },
  ];

  if (cleanProv) {
    breadcrumbItems.push({
      '@type': 'ListItem',
      position: 2,
      name: `Provinsi ${cleanProv}`,
      item: provUrl,
    });
  }

  breadcrumbItems.push({
    '@type': 'ListItem',
    position: breadcrumbItems.length + 1,
    name: `Event #${event.articleId}`,
    item: eventUrl,
  });

  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Event',
        '@id': `${eventUrl}#event`,
        name: title,
        description:
          event.contentSummary ||
          `Kejadian banjir terdata pada SIFI Knowledge Graph (#${event.articleId}) mencakup ${(event.floodLocations || []).length} titik genangan dan ${(event.impacts || []).length} catatan dampak bencana.`,
        startDate: event.publishDate || '2025-01-01',
        eventStatus: 'https://schema.org/EventScheduled',
        eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
        url: eventUrl,
        location: {
          '@type': 'Place',
          name: firstLoc?.nameEn || cleanProv || 'Flooded Region',
          address: firstLoc?.formattedAddress || cleanProv || 'Thailand',
          ...(firstLoc?.lat != null && firstLoc?.lng != null
            ? {
                geo: {
                  '@type': 'GeoCoordinates',
                  latitude: Number(firstLoc.lat),
                  longitude: Number(firstLoc.lng),
                },
              }
            : {}),
        },
        organizer: {
          '@type': 'Organization',
          name: SITE_NAME,
          url: `${siteUrl}/`,
        },
      },
      {
        '@type': 'NewsArticle',
        '@id': `${eventUrl}#article`,
        headline: title.slice(0, 110),
        datePublished: event.publishDate || undefined,
        mainEntityOfPage: eventUrl,
        ...(event.url ? { sameAs: event.url } : {}),
        author: {
          '@type': 'Organization',
          name: 'SIFI Knowledge Graph Extractor',
        },
        publisher: {
          '@type': 'Organization',
          name: SITE_NAME,
          logo: {
            '@type': 'ImageObject',
            url: `${siteUrl}/TA.png`,
          },
        },
      },
      {
        '@type': 'BreadcrumbList',
        '@id': `${eventUrl}#breadcrumb`,
        itemListElement: breadcrumbItems,
      },
    ],
  };
}
