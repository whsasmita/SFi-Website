import React from 'react';

/**
 * HeaderBrand Component
 * Semantic primary <h1> brand identity & home anchor link for SIFI.
 * - Line 1: <h1> "SIFI" (all-caps, bold, wide letter-spacing, single page H1)
 * - Line 2: "Sistem Inventory of Flood Information" (smaller, muted, normal weight)
 */
export default function HeaderBrand({
  logoSrc,
  title = 'SIFI',
  subtitle = 'Sistem Inventory of Flood Information',
  href = '/',
  onClick,
}) {
  const handleClick = (e) => {
    if (
      !onClick ||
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
    onClick();
  };

  return (
    <a
      href={href}
      className="sifi-header-brand"
      onClick={handleClick}
      aria-label={`${title} — ${subtitle}`}
    >
      {logoSrc && (
        <img
          src={logoSrc}
          alt="Logo SIFI — Sistem Inventory of Flood Information"
          className="sifi-brand-logo"
          width="32"
          height="32"
          decoding="async"
          fetchPriority="high"
        />
      )}
      <div className="sifi-brand-text">
        <h1 className="sifi-brand-title">{title}</h1>
        <span className="sifi-brand-subtitle">{subtitle}</span>
      </div>
    </a>
  );
}
