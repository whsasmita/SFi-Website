import React from 'react';

/**
 * HeaderBrand Component
 * Displays SIFI two-line branding with logo on the left.
 * - Line 1: "SIFI" (all-caps, bold, wide letter-spacing, prominent size)
 * - Line 2: "Sistem Inventory of Flood Information" (smaller, muted, normal weight;
 *   hidden on mobile / < 360px or truncated cleanly)
 *
 * @param {Object} props
 * @param {string} props.logoSrc
 * @param {string} [props.title='SIFI']
 * @param {string} [props.subtitle='Sistem Inventory of Flood Information']
 * @param {Function} [props.onClick]
 */
export default function HeaderBrand({
  logoSrc,
  title = 'SIFI',
  subtitle = 'Sistem Inventory of Flood Information',
  onClick,
}) {
  return (
    <div
      className="sifi-header-brand"
      onClick={onClick}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={
        onClick
          ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onClick();
              }
            }
          : undefined
      }
      aria-label={`${title} — ${subtitle}`}
    >
      {logoSrc && (
        <img
          src={logoSrc}
          alt="SIFI Logo"
          className="sifi-brand-logo"
          width="32"
          height="32"
        />
      )}
      <div className="sifi-brand-text">
        <span className="sifi-brand-title">{title}</span>
        <span className="sifi-brand-subtitle">{subtitle}</span>
      </div>
    </div>
  );
}
