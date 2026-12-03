import { useState, useEffect } from 'react';

/**
 * Subscribe to a CSS media query safely in React.
 * @param {string} query - Media query string, e.g. '(max-width: 639px)'
 * @returns {boolean}
 */
export function useMediaQuery(query) {
  const [matches, setMatches] = useState(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia(query).matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined;
    const mql = window.matchMedia(query);
    const handler = (event) => setMatches(event.matches);

    setMatches(mql.matches);
    mql.addEventListener('change', handler);
    return () => mql.removeEventListener('change', handler);
  }, [query]);

  return matches;
}

/**
 * Standard SIFI Web GIS Responsive Breakpoints:
 * - mobile  : < 640px
 * - tablet  : 640px – 1024px
 * - desktop : > 1024px
 */
export function useBreakpoint() {
  const isMobile = useMediaQuery('(max-width: 639px)');
  const isTablet = useMediaQuery('(min-width: 640px) and (max-width: 1024px)');
  const isDesktop = useMediaQuery('(min-width: 1025px)');

  const breakpoint = isMobile ? 'mobile' : isTablet ? 'tablet' : 'desktop';

  return {
    breakpoint,
    isMobile,
    isTablet,
    isDesktop,
  };
}

export default useBreakpoint;
