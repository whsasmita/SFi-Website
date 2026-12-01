/**
 * Centralized API Configuration (Single Source of Truth)
 * Dynamically resolves REST & GraphQL endpoints from Vite environment variables (.env.development / .env.production).
 */

const DEFAULT_PRODUCTION_URLS = {
  REST: 'https://sfirestapi.wefgis.com/api/v1',
  GRAPHQL: 'https://sfigraphql.wefgis.com/api/v1/graphql',
};

const env = typeof import.meta !== 'undefined' && import.meta.env ? import.meta.env : {};
const isDev = Boolean(env.DEV);

/**
 * Normalizes a base URL by trimming whitespace and stripping trailing slashes.
 */
export function normalizeBaseUrl(url = '') {
  return String(url).trim().replace(/\/+$/, '');
}

/**
 * Safely joins a base URL and a relative endpoint path without duplicate slashes or duplicate /api/v1 prefixes.
 */
export function buildApiUrl(baseUrl, path = '') {
  const cleanBase = normalizeBaseUrl(baseUrl);
  const rawPath = String(path || '').trim();

  if (!rawPath || rawPath === '/') {
    return cleanBase;
  }

  const match = rawPath.match(/^([^?#]*)(.*)$/);
  let pathname = (match ? match[1] : rawPath).replace(/^\/+/, '');
  const suffix = match ? match[2] : '';

  if (cleanBase.endsWith('/api/v1')) {
    pathname = pathname.replace(/^api\/v1(?:\/|$)/i, '');
  }

  pathname = pathname.replace(/^\/+/, '');
  if (!pathname) {
    return `${cleanBase}${suffix}`;
  }

  return `${cleanBase}/${pathname}${suffix}`;
}

function resolveEnvUrl(envKey, fallbackUrl) {
  const rawValue = env[envKey];
  if (rawValue && String(rawValue).trim() !== '') {
    return normalizeBaseUrl(rawValue);
  }

  if (isDev) {
    console.warn(
      `[SFi API Config] Environment variable "${envKey}" is not set. Falling back to production URL: ${fallbackUrl}`
    );
  }

  return normalizeBaseUrl(fallbackUrl);
}

export const API_REST_BASE_URL = resolveEnvUrl(
  'VITE_API_REST_BASE_URL',
  DEFAULT_PRODUCTION_URLS.REST
);

export const API_GRAPHQL_URL = resolveEnvUrl(
  'VITE_API_GRAPHQL_URL',
  DEFAULT_PRODUCTION_URLS.GRAPHQL
);

export function buildRestUrl(endpoint = '') {
  return buildApiUrl(API_REST_BASE_URL, endpoint);
}

export const API_CONFIG = {
  REST_BASE_URL: API_REST_BASE_URL,
  GRAPHQL_URL: API_GRAPHQL_URL,
  GRAPHQL_URI: API_GRAPHQL_URL,
  MODE: env.MODE || 'production',
  IS_DEV: isDev,
  buildRestUrl,
};

if (isDev) {
  console.info('[SFi API Config] Active Environment Configuration:', {
    mode: API_CONFIG.MODE,
    restBaseUrl: API_REST_BASE_URL,
    graphqlUrl: API_GRAPHQL_URL,
  });
}
