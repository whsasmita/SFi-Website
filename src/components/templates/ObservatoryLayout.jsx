import React from 'react';

/**
 * ObservatoryLayout Template Component
 * Arranges Header, Sidebar, and Map into the full GIS split workspace.
 * @param {Object} props
 * @param {'light' | 'dark'} props.theme
 * @param {React.ReactNode} props.header
 * @param {React.ReactNode} props.sidebar
 * @param {React.ReactNode} props.map
 */
export default function ObservatoryLayout({
  theme,
  header,
  sidebar,
  map,
}) {
  return (
    <div className={`gis-workspace theme-${theme}`}>
      {header}
      <div className="gis-body">
        {sidebar}
        {map}
      </div>
    </div>
  );
}
