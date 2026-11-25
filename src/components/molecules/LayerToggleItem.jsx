import React from 'react';
import Icon from '../atoms/Icon.jsx';

/**
 * LayerToggleItem Molecule Component
 * @param {Object} props
 * @param {'hazard-dot' | 'shelter-diamond'} props.iconType
 * @param {string} props.label
 * @param {boolean} props.checked
 * @param {Function} props.onToggle
 */
export default function LayerToggleItem({
  iconType,
  label,
  checked,
  onToggle,
}) {
  return (
    <div className="layer-toggle-row" onClick={onToggle}>
      <div className="layer-info">
        <Icon name={iconType} />
        <span>{label}</span>
      </div>
      <input
        type="checkbox"
        className="layer-checkbox"
        checked={checked}
        onChange={(e) => {
          e.stopPropagation();
          onToggle();
        }}
      />
    </div>
  );
}
