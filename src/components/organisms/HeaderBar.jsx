import React from 'react';
import HeaderBrand from '../molecules/HeaderBrand.jsx';
import SearchBar from '../molecules/SearchBar.jsx';
import ThemeToggle from '../molecules/ThemeToggle.jsx';
import Icon from '../atoms/Icon.jsx';

/**
 * HeaderBar Organism Component
 * @param {Object} props
 * @param {string} props.logoSrc
 * @param {'light' | 'dark'} props.theme
 * @param {Function} props.onThemeToggle
 * @param {Function} props.onOpenExport
 * @param {Function} props.onOpenSparqlInspector
 * @param {Function} props.onSelectEntity
 */
export default function HeaderBar({
  logoSrc,
  theme,
  onThemeToggle,
  onOpenExport,
  onOpenSparqlInspector,
  onSelectEntity,
}) {
  return (
    <header className="gis-header">
      {/* 1. Left: Brand & Logo */}
      <HeaderBrand logoSrc={logoSrc} />

      {/* 2. Middle: Semantic SPARQL Search Bar */}
      <div className="header-search-slot">
        <SearchBar onSelectEntity={onSelectEntity} />
      </div>

      {/* 3. Right: Export Data + SPARQL Inspector + Theme Toggle */}
      <div className="header-actions">
        <button
          className="btn-export-trigger"
          onClick={onOpenExport}
          title="Export tailored Knowledge Graph dataset for research & disaster analysis (CSV / JSON)"
        >
          <Icon name="download" size={13} className="btn-export-icon" />
          <span>Export Data</span>
        </button>

        <button
          className="btn-sparql-trigger"
          onClick={onOpenSparqlInspector}
          title="Open GraphDB SPARQL Live Inspector & Query Console"
        >
          <span className="sparql-tag-icon">&lt;/&gt;</span>
          <span>SPARQL</span>
        </button>

        <ThemeToggle theme={theme} onToggle={onThemeToggle} />
      </div>
    </header>
  );
}
