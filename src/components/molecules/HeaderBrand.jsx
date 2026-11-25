import React from 'react';
import Badge from '../atoms/Badge.jsx';

/**
 * HeaderBrand Molecule Component
 * @param {Object} props
 * @param {string} props.logoSrc
 * @param {string} [props.title='THAI FLOOD KNOWLEDGE GRAPH']
 * @param {string} [props.badgeText='SPATIAL OBSERVATORY']
 */
export default function HeaderBrand({
  logoSrc,
  title = 'THAI FLOOD KNOWLEDGE GRAPH',
  badgeText = 'SPATIAL OBSERVATORY',
}) {
  return (
    <div className="header-brand">
      {logoSrc && <img src={logoSrc} alt="System Logo" className="header-logo" />}
      <div className="header-divider"></div>
      <div className="brand-text-block">
        <span className="brand-title">{title}</span>
        <Badge variant="brand">{badgeText}</Badge>
      </div>
    </div>
  );
}
