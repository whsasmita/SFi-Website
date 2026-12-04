import React, { useEffect } from 'react';
import {
  SITE_URL,
  SITE_NAME,
  buildCanonicalUrl,
  clampTitle,
  clampDescription,
} from '../../seo/seoUtils.js';

/**
 * <SEO /> Component
 * Dynamically manages document metadata per route (Home, Province, Event, 404)
 * utilizing React 19 native <head> hoisting + HTML lang synchronization.
 * Ensures canonical URLs strip map state query params (?lat=&lng=&z=&layers=)
 * to prevent duplicate content indexing.
 */
export default function SEO({
  title = 'SIFI — Sistem Inventory of Flood Information | Peta Banjir',
  description = 'Jelajahi peta banjir interaktif SIFI (Sistem Inventory of Flood Information) berbasis Web GIS & Knowledge Graph RDF untuk data lokasi banjir, posko, dan dampak.',
  canonicalPath = '/',
  ogImage = `${SITE_URL}/og/og-default.svg`,
  ogImageAlt = 'Peta Banjir Interaktif SIFI — Sistem Inventory of Flood Information',
  ogType = 'website',
  lang = 'id',
  noindex = false,
  themeColor = '#0284c7',
  jsonLd = null,
}) {
  const safeTitle = clampTitle(title, 60);
  const safeDescription = clampDescription(description, 158);
  const canonicalUrl = buildCanonicalUrl(canonicalPath);
  const absoluteOgImage = ogImage.startsWith('http')
    ? ogImage
    : `${SITE_URL}/${ogImage.replace(/^\/+/, '')}`;

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.lang = lang;
    }
  }, [lang]);

  return (
    <>
      <title>{safeTitle}</title>
      <meta name="description" content={safeDescription} />
      <meta
        name="robots"
        content={
          noindex
            ? 'noindex, follow'
            : 'index, follow, max-image-preview:large, max-snippet:-1'
        }
      />
      <meta name="theme-color" content={themeColor} />

      {/* Clean Canonical URL (strips ?lat=&lng=&z=&layers= query params) */}
      <link rel="canonical" href={canonicalUrl} />

      {/* Bilingual Hreflang Annotations (ID & EN) */}
      <link rel="alternate" hrefLang="id" href={canonicalUrl} />
      <link rel="alternate" hrefLang="en" href={`${canonicalUrl}?lang=en`} />
      <link rel="alternate" hrefLang="x-default" href={canonicalUrl} />

      {/* Open Graph (1200x630) */}
      <meta property="og:site_name" content={SITE_NAME} />
      <meta property="og:title" content={safeTitle} />
      <meta property="og:description" content={safeDescription} />
      <meta property="og:type" content={ogType} />
      <meta property="og:url" content={canonicalUrl} />
      <meta property="og:image" content={absoluteOgImage} />
      <meta property="og:image:width" content="1200" />
      <meta property="og:image:height" content="630" />
      <meta property="og:image:alt" content={ogImageAlt} />
      <meta property="og:locale" content={lang === 'en' ? 'en_US' : 'id_ID'} />
      <meta
        property="og:locale:alternate"
        content={lang === 'en' ? 'id_ID' : 'en_US'}
      />

      {/* Twitter Card */}
      <meta name="twitter:card" content="summary_large_image" />
      <meta name="twitter:title" content={safeTitle} />
      <meta name="twitter:description" content={safeDescription} />
      <meta name="twitter:image" content={absoluteOgImage} />
      <meta name="twitter:image:alt" content={ogImageAlt} />

      {/* Structured Data JSON-LD */}
      {jsonLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
      )}
    </>
  );
}
