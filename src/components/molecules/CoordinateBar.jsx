import React, { useState, useEffect } from 'react';
import { MAP_CONFIG } from '../../config/constants.js';

/**
 * CoordinateBar Component
 * Isolated telemetry readout so cursor movements on desktop never trigger
 * re-renders of FloodObservatoryPage, MapShell, or LeafletMap (60fps / INP < 200ms).
 */
export default function CoordinateBar({ telemetryBusRef }) {
  const [coord, setCoord] = useState({
    lat: MAP_CONFIG.DEFAULT_CENTER[0],
    lng: MAP_CONFIG.DEFAULT_CENTER[1],
    zoom: MAP_CONFIG.DEFAULT_ZOOM,
    mode: 'center',
  });

  useEffect(() => {
    if (!telemetryBusRef) return undefined;
    telemetryBusRef.current = setCoord;
    return () => {
      telemetryBusRef.current = null;
    };
  }, [telemetryBusRef]);

  const latStr = Number(coord.lat ?? 13.2).toFixed(5);
  const lngStr = Number(coord.lng ?? 101.0).toFixed(5);
  const label = coord.mode === 'cursor' ? 'Cursor' : 'Center';

  return (
    <div className="sifi-coord-bar" aria-label="Map coordinates and zoom level">
      <span className="sifi-coord-mode">{label}</span>
      <span className="sifi-coord-vals">
        {latStr}, {lngStr}
      </span>
      <span className="sifi-coord-zoom">Z{coord.zoom ?? 6}</span>
    </div>
  );
}
