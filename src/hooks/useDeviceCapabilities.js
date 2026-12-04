import { useEffect, useState } from 'react';
import { useBreakpoint } from './useBreakpoint.js';

function readDeviceProfile() {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return {
      saveData: false,
      effectiveType: '4g',
      deviceMemory: 8,
      hardwareConcurrency: 8,
      prefersReducedMotion: false,
      isSlowNetwork: false,
      isLowMemory: false,
      isLiteMode: false,
    };
  }

  const conn =
    navigator.connection || navigator.mozConnection || navigator.webkitConnection;
  const saveData = Boolean(conn?.saveData);
  const effectiveType = String(conn?.effectiveType || '4g').toLowerCase();
  const deviceMemory = Number(navigator.deviceMemory || 8);
  const hardwareConcurrency = Number(navigator.hardwareConcurrency || 8);
  const prefersReducedMotion = Boolean(
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  );

  const isSlowNetwork =
    saveData ||
    effectiveType === 'slow-2g' ||
    effectiveType === '2g' ||
    effectiveType === '3g';
  const isLowMemory = deviceMemory <= 4 || hardwareConcurrency <= 4;
  const isLiteMode = isSlowNetwork || isLowMemory || prefersReducedMotion;

  return {
    saveData,
    effectiveType,
    deviceMemory,
    hardwareConcurrency,
    prefersReducedMotion,
    isSlowNetwork,
    isLowMemory,
    isLiteMode,
  };
}

/**
 * Adaptive Device & Network Capability Hook
 * Automatically activates Lite Mode (fewer points, wider clustering, zero blur/animations)
 * on mid/low-end phones, Data Saver, 2G/3G, or prefers-reduced-motion.
 */
export function useDeviceCapabilities() {
  const { isMobile } = useBreakpoint();
  const [profile, setProfile] = useState(readDeviceProfile);

  useEffect(() => {
    const conn =
      navigator.connection || navigator.mozConnection || navigator.webkitConnection;
    const motionMq = window.matchMedia?.('(prefers-reduced-motion: reduce)');

    const sync = () => setProfile(readDeviceProfile());

    conn?.addEventListener?.('change', sync);
    motionMq?.addEventListener?.('change', sync);
    return () => {
      conn?.removeEventListener?.('change', sync);
      motionMq?.removeEventListener?.('change', sync);
    };
  }, []);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.documentElement.classList.toggle('is-lite-mode', profile.isLiteMode);
  }, [profile.isLiteMode]);

  const maxMarkers = profile.isLiteMode ? 250 : isMobile ? 500 : 1000;
  const clusterRadius = profile.isLiteMode ? 72 : isMobile ? 56 : 44;
  const disableMapAnimations = profile.isLiteMode || isMobile;

  return {
    ...profile,
    isMobile,
    maxMarkers,
    clusterRadius,
    disableMapAnimations,
  };
}
