/**
 * SIFI SEO Utilities — Clean Slug, Canonical URL, & Metadata Clamping
 */

const env = typeof import.meta !== 'undefined' && import.meta.env ? import.meta.env : {};

export const SITE_URL = String(env.VITE_SITE_URL || 'https://sifi.wefgis.com').replace(
  /\/+$/,
  ''
);

export const SITE_NAME = 'SIFI — Sistem Inventory of Flood Information';

export function slugify(text = '') {
  return String(text)
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function slugifyProvince(nameEn = '') {
  return slugify(String(nameEn).replace(/\s+Province/i, '').trim());
}

export function buildProvincePath(provinceOrName) {
  const name =
    typeof provinceOrName === 'string'
      ? provinceOrName
      : provinceOrName?.nameEn || '';
  const slug = slugifyProvince(name);
  return slug ? `/provinsi/${slug}` : '/';
}

export function buildEventPath(event) {
  if (!event || !event.articleId) return '/';
  const rawTitle = event.titleEn || event.title || `flood-event-${event.articleId}`;
  const slug = slugify(rawTitle).slice(0, 64).replace(/-+$/g, '') || 'kejadian-banjir';
  return `/event/${event.articleId}-${slug}`;
}

export function parseEventParam(param = '') {
  const match = String(param).trim().match(/^(\d+)(?:-(.*))?$/);
  if (!match) return null;
  return {
    id: Number(match[1]),
    slug: match[2] || '',
  };
}

export function buildCanonicalUrl(cleanPathname = '/') {
  const normalized =
    !cleanPathname || cleanPathname === '/'
      ? '/'
      : `/${String(cleanPathname).replace(/^\/+|\/+$/g, '')}`;
  return normalized === '/' ? `${SITE_URL}/` : `${SITE_URL}${normalized}`;
}

/**
 * Ensures <title> stays <= 60 characters without cutting mid-word awkwardly.
 */
export function clampTitle(rawTitle = '', maxLen = 60) {
  const clean = String(rawTitle).replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLen) return clean;

  const suffix = ' | SIFI';
  if (clean.endsWith(suffix)) {
    const budget = maxLen - suffix.length - 1;
    const body = clean.slice(0, clean.length - suffix.length).trim();
    return `${body.slice(0, budget).replace(/\s+\S*$/, '')}…${suffix}`;
  }

  return `${clean.slice(0, maxLen - 1).replace(/\s+\S*$/, '')}…`;
}

/**
 * Ensures <meta name="description"> sits cleanly in the 140–160 char target range.
 */
export function clampDescription(rawDesc = '', maxLen = 158) {
  const clean = String(rawDesc).replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen - 1).replace(/\s+\S*$/, '')}…`;
}
