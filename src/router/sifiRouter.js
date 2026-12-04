import { useState, useEffect, useCallback } from 'react';
import { parseEventParam } from '../seo/seoUtils.js';

/**
 * Parses current window pathname & search params into structured SIFI route state.
 * Supports:
 *   - /                      -> { type: 'home' }
 *   - /provinsi/:slug        -> { type: 'province', slug }
 *   - /event/:id-:slug       -> { type: 'event', eventId, eventSlug }
 *   - Legacy URL redirects   -> /province/:slug -> /provinsi/:slug, /events/:p -> /event/:p
 *   - Unknown routes         -> { type: 'not-found' }
 */
export function parseLocation(pathname = '/', search = '') {
  let cleanPath = String(pathname || '/').replace(/\/+$/, '') || '/';

  // Legacy URL normalization (client-side fallback alongside server 301 rules)
  if (cleanPath === '/index.html') {
    cleanPath = '/';
  } else if (/^\/province\/([^/]+)$/i.test(cleanPath)) {
    const slug = cleanPath.match(/^\/province\/([^/]+)$/i)[1].toLowerCase();
    cleanPath = `/provinsi/${slug}`;
  } else if (/^\/events\/([^/]+)$/i.test(cleanPath)) {
    const param = cleanPath.match(/^\/events\/([^/]+)$/i)[1];
    cleanPath = `/event/${param}`;
  }

  const params = new URLSearchParams(search || '');
  const lat = params.has('lat') ? Number(params.get('lat')) : null;
  const lng = params.has('lng') ? Number(params.get('lng')) : null;
  const z = params.has('z') ? Number(params.get('z')) : null;
  const layersParam = params.get('layers');
  const queryKeyword = params.get('q') || '';
  const lang = params.get('lang') === 'en' ? 'en' : 'id';

  const mapQuery = {
    lat: Number.isFinite(lat) ? lat : null,
    lng: Number.isFinite(lng) ? lng : null,
    z: Number.isFinite(z) ? z : null,
    layers: layersParam ? layersParam.split(',').filter(Boolean) : null,
    q: queryKeyword,
    lang,
  };

  if (cleanPath === '/') {
    return {
      type: 'home',
      canonicalPath: '/',
      redirectFrom: pathname !== '/' && pathname !== '' ? cleanPath : null,
      mapQuery,
    };
  }

  const provMatch = cleanPath.match(/^\/provinsi\/([a-z0-9-]+)$/i);
  if (provMatch) {
    const slug = provMatch[1].toLowerCase();
    const canonicalPath = `/provinsi/${slug}`;
    return {
      type: 'province',
      slug,
      canonicalPath,
      redirectFrom: pathname !== canonicalPath ? canonicalPath : null,
      mapQuery,
    };
  }

  const eventMatch = cleanPath.match(/^\/event\/([^/]+)$/i);
  if (eventMatch) {
    const parsed = parseEventParam(eventMatch[1]);
    if (parsed && parsed.id > 0) {
      const canonicalPath = parsed.slug
        ? `/event/${parsed.id}-${parsed.slug.toLowerCase()}`
        : `/event/${parsed.id}`;
      return {
        type: 'event',
        eventId: parsed.id,
        eventSlug: parsed.slug.toLowerCase(),
        canonicalPath,
        redirectFrom: pathname !== canonicalPath ? canonicalPath : null,
        mapQuery,
      };
    }
  }

  return {
    type: 'not-found',
    canonicalPath: cleanPath,
    redirectFrom: null,
    mapQuery,
  };
}

/**
 * Synchronizes map state (?lat=&lng=&z=&layers=) into URL query params via replaceState
 * without creating browser history spam or altering canonical pathname.
 */
export function replaceMapStateInUrl({ lat, lng, zoom, showFloods, showEvacuations }) {
  if (typeof window === 'undefined') return;
  const url = new URL(window.location.href);

  if (Number.isFinite(lat) && Number.isFinite(lng)) {
    url.searchParams.set('lat', Number(lat).toFixed(4));
    url.searchParams.set('lng', Number(lng).toFixed(4));
  }
  if (Number.isFinite(zoom)) {
    url.searchParams.set('z', String(Math.round(zoom)));
  }

  const activeLayers = [];
  if (showFloods) activeLayers.push('flood');
  if (showEvacuations) activeLayers.push('evac');
  url.searchParams.set('layers', activeLayers.join(',') || 'none');

  const nextHref = `${url.pathname}${url.search}${url.hash}`;
  const currHref = `${window.location.pathname}${window.location.search}${window.location.hash}`;
  if (nextHref !== currHref) {
    window.history.replaceState(window.history.state, '', nextHref);
  }
}

export function useSifiRouter() {
  const [route, setRoute] = useState(() => {
    if (typeof window === 'undefined') {
      return parseLocation('/', '');
    }
    return parseLocation(window.location.pathname, window.location.search);
  });

  // Normalize legacy URLs cleanly via replaceState on initial load
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (route.redirectFrom) {
      const search = window.location.search || '';
      window.history.replaceState({}, '', `${route.redirectFrom}${search}`);
    }
  }, [route.redirectFrom]);

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const onPopState = () => {
      setRoute(parseLocation(window.location.pathname, window.location.search));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = useCallback((nextPath, { replace = false, preserveMapParams = false } = {}) => {
    if (typeof window === 'undefined') return;
    let targetUrl = nextPath;
    if (preserveMapParams && window.location.search) {
      const existing = new URLSearchParams(window.location.search);
      existing.delete('q');
      const qs = existing.toString();
      if (qs && !targetUrl.includes('?')) {
        targetUrl = `${targetUrl}?${qs}`;
      }
    }

    if (replace) {
      window.history.replaceState({}, '', targetUrl);
    } else {
      window.history.pushState({}, '', targetUrl);
    }
    const u = new URL(targetUrl, window.location.origin);
    setRoute(parseLocation(u.pathname, u.search));
  }, []);

  return { route, navigate };
}
