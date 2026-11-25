import React from 'react';

/**
 * Reusable StatusIndicator Atom Component
 * @param {Object} props
 * @param {string} [props.label='GRAPHDB CONNECTED : PORT 4000']
 * @param {boolean} [props.active=true]
 */
export default function StatusIndicator({
  label = 'GRAPHDB CONNECTED : PORT 4000',
  active = true,
}) {
  return (
    <div className="header-status">
      <div className={`status-indicator ${active ? 'active' : ''}`}></div>
      <span>{label}</span>
    </div>
  );
}
