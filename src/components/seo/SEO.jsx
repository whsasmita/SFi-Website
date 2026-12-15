import { useEffect } from 'react';
import {
  SITE_URL,
  SITE_NAME,
  buildCanonicalUrl,
  clampTitle,
  clampDescription,
} from '../../seo/seoUtils.js';

function upsertMeta(attrName, attrValue, content) {
  const selector = `meta[${attrName}="${attrValue}"]`;
  const existing = Array.from(document.head.querySelectorAll(selector));
  let el = existing[0];
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attrName, attrValue);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
  // Remove any accidental duplicates
  for (let i = 1; i < existing.length; i += 1) {
    existing[i].remove();
  }
}

function upsertLink(rel, href, extraAttrs = {}) {
  const extraSelector = Object.entries(extraAttrs)
    .map(([k, v]) => `[${k}="${v}"]`)
    .join('');
  const selector = `link[rel="${rel}"]${extraSelector}`;
  const existing = Array.from(document.head.querySelectorAll(selector));
  let el = existing[0];
  if (!el) {
    el = document.createElement('link');
    el.setAttribute('rel', rel);
    Object.entries(extraAttrs).forEach(([k, v]) => el.setAttribute(k, v));
    document.head.appendChild(el);
  }
  el.setAttribute('href', href);
  for (let i = 1; i < existing.length; i += 1) {
    existing[i].remove();
  }
}

function upsertJsonLd(jsonLd) {
  const existing = Array.from(
    document.head.querySelectorAll('script[type="application/ld+json"]')
  );
  if (!jsonLd) {
    existing.forEach((node) => node.remove());
    return;
  }
  let el = existing[0];
  if (!el) {
    el = document.createElement('script');
    el.setAttribute('type', 'application/ld+json');
    el.setAttribute('data-sifi-jsonld', 'true');
    document.head.appendChild(el);
  }
  el.textContent = JSON.stringify(jsonLd);
  for (let i = 1; i < existing.length; i += 1) {
    existing[i].remove();
  }
}

/**
 * <SEO /> Component
 * Synchronizes document metadata in-place on <head> per route (Home, Province, Event, 404)
 * without duplicating prerendered static tags from `prerenderSeo.mjs`.
 * Ensures canonical URLs always strip map state query params (?lat=&lng=&z=&layers=).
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
  const robotsContent = noindex
    ? 'noindex, follow'
    : 'index, follow, max-image-preview:large, max-snippet:-1';
  const jsonLdSerialized = jsonLd ? JSON.stringify(jsonLd) : '';

  useEffect(() => {
    if (typeof document === 'undefined') return;

    document.documentElement.lang = lang;
    document.title = safeTitle;

    upsertMeta('name', 'description', safeDescription);
    upsertMeta('name', 'robots', robotsContent);
    upsertMeta('name', 'theme-color', themeColor);

    // Strictly single clean canonical URL (strips ?lat=&lng=&z=&layers=)
    upsertLink('canonical', canonicalUrl);

    // Bilingual Hreflang annotations (single set, no duplicates)
    upsertLink('alternate', canonicalUrl, { hreflang: 'id' });
    upsertLink('alternate', `${canonicalUrl}?lang=en`, { hreflang: 'en' });
    upsertLink('alternate', canonicalUrl, { hreflang: 'x-default' });

    // Open Graph (1200x630)
    upsertMeta('property', 'og:site_name', SITE_NAME);
    upsertMeta('property', 'og:title', safeTitle);
    upsertMeta('property', 'og:description', safeDescription);
    upsertMeta('property', 'og:type', ogType);
    upsertMeta('property', 'og:url', canonicalUrl);
    upsertMeta('property', 'og:image', absoluteOgImage);
    upsertMeta('property', 'og:image:width', '1200');
    upsertMeta('property', 'og:image:height', '630');
    upsertMeta('property', 'og:image:alt', ogImageAlt);
    upsertMeta('property', 'og:locale', lang === 'en' ? 'en_US' : 'id_ID');
    upsertMeta(
      'property',
      'og:locale:alternate',
      lang === 'en' ? 'id_ID' : 'en_US'
    );

    // Twitter Card
    upsertMeta('name', 'twitter:card', 'summary_large_image');
    upsertMeta('name', 'twitter:title', safeTitle);
    upsertMeta('name', 'twitter:description', safeDescription);
    upsertMeta('name', 'twitter:image', absoluteOgImage);
    upsertMeta('name', 'twitter:image:alt', ogImageAlt);

    // Structured Data JSON-LD (in-place update, zero duplicate scripts)
    upsertJsonLd(jsonLdSerialized ? JSON.parse(jsonLdSerialized) : null);
  }, [
    safeTitle,
    safeDescription,
    robotsContent,
    themeColor,
    canonicalUrl,
    ogType,
    absoluteOgImage,
    ogImageAlt,
    lang,
    jsonLdSerialized,
  ]);

  return null;
}
