import React from 'react';

/**
 * MetricCard Molecule Component
 * @param {Object} props
 * @param {string | number} props.value
 * @param {string} props.label
 * @param {'prov' | 'hazard' | 'shelter' | 'default'} [props.variant='default']
 */
export default function MetricCard({
  value,
  label,
  variant = 'default',
}) {
  const getNumClass = () => {
    switch (variant) {
      case 'prov':
        return 'metric-num prov';
      case 'hazard':
        return 'metric-num hazard';
      case 'shelter':
        return 'metric-num shelter';
      default:
        return 'metric-num';
    }
  };

  return (
    <div className="metric-cell">
      <div className={getNumClass()}>
        {typeof value === 'number' ? value.toLocaleString() : value}
      </div>
      <div className="metric-label">{label}</div>
    </div>
  );
}
