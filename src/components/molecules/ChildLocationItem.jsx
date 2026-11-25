import React from 'react';

/**
 * ChildLocationItem Molecule Component
 * @param {Object} props
 * @param {'flood' | 'evac'} props.type
 * @param {string} props.name
 * @param {string} [props.nameTh]
 * @param {number} [props.adminLevel]
 * @param {number} [props.lat]
 * @param {number} [props.lng]
 * @param {string} [props.address]
 * @param {Function} [props.onClick]
 */
export default function ChildLocationItem({
  type,
  name,
  nameTh,
  adminLevel,
  lat,
  lng,
  address,
  onClick,
}) {
  const isFlood = type === 'flood';
  const color = isFlood ? 'var(--gis-hazard-red)' : 'var(--gis-shelter-green)';
  const fallback = isFlood ? 'Inundated Area' : 'Evacuation Center';

  const getAdminLabel = (level) => {
    switch (level) {
      case 1: return 'Prov';
      case 2: return 'Amphoe / District';
      case 3: return 'Tambon / Subdistrict';
      case 4: return 'Muban / Village';
      case 5: return 'River / Basin';
      case 6: return 'POI / Shelter';
      default: return null;
    }
  };

  const adminBadge = getAdminLabel(adminLevel);

  return (
    <div
      className={`child-loc-item ${onClick ? 'clickable' : ''}`}
      onClick={onClick}
      title={onClick ? 'Click to center map on this point' : undefined}
    >
      <div className="child-loc-header-row">
        <div className="child-loc-name" style={{ color }}>
          <span className="child-loc-dot">&bull;</span> {name || fallback}
        </div>
        {adminBadge && <span className="child-loc-admin-tag">{adminBadge}</span>}
      </div>

      {nameTh && <div className="child-loc-th">{nameTh}</div>}

      <div className="child-loc-meta">
        <span>LAT: {lat !== undefined && lat !== null ? lat.toFixed(4) : '-'}</span>
        <span>LNG: {lng !== undefined && lng !== null ? lng.toFixed(4) : '-'}</span>
        {lat !== undefined && lat !== null && lng !== undefined && lng !== null && (
          <a
            href={`https://www.google.com/maps?q=${lat},${lng}`}
            target="_blank"
            rel="noopener noreferrer"
            className="child-loc-gmaps-link"
            title="Open coordinates in Google Maps"
            onClick={(e) => e.stopPropagation()}
          >
            🗺️ GMaps ↗
          </a>
        )}
      </div>

      {address && <div className="child-loc-addr">{address}</div>}
    </div>
  );
}
