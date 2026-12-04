import React from 'react';
import { FiChevronRight, FiZap, FiAlertCircle, FiLoader } from 'react-icons/fi';
import CoordinateBar from '../molecules/CoordinateBar.jsx';
import { buildProvincePath } from '../../seo/seoUtils.js';

/**
 * MapShell Template Component
 * Semantic HTML5 Web GIS Shell (<header>, <nav>, <main>, <aside>, <footer>)
 */
export default function MapShell({
  shellRef,
  theme = 'light',
  headerBrand,
  searchBox,
  isMobileSearchExpanded = false,
  selectedProvince,
  selectedDistrict,
  onResetNational,
  onResetDistrict,
  onViewAllProvinceSites,
  telemetryBusRef,
  loading = false,
  loadingMessage = '',
  error = null,
  map,
  controls,
  panels,
  footer,
  modals,
}) {
  const provPath = selectedProvince ? buildProvincePath(selectedProvince.nameEn) : '/';

  const handleLinkAction = (e, callback) => {
    if (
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
    callback?.();
  };

  return (
    <div ref={shellRef} className={`sifi-map-shell theme-${theme}`}>
      {/* 1. Full-Viewport Map Canvas (<main>) */}
      <main className="sifi-map-stage" aria-label="Peta Banjir Interaktif SIFI">
        {map}
      </main>

      {/* 2. Floating Top Glass Header (<header>) + Breadcrumb (<nav>) */}
      <div className="sifi-top-chrome">
        <header
          className={`sifi-glass-header ${isMobileSearchExpanded ? 'search-expanded' : ''}`}
        >
          {!isMobileSearchExpanded && (
            <div className="sifi-header-left">{headerBrand}</div>
          )}

          <div className="sifi-header-search-area">{searchBox}</div>
        </header>

        <nav className="sifi-breadcrumb-bar" aria-label="Breadcrumb wilayah spasial">
          <a
            href="/"
            className={`sifi-crumb-chip ${!selectedProvince ? 'is-active' : ''}`}
            onClick={(e) => handleLinkAction(e, onResetNational)}
            aria-current={!selectedProvince ? 'page' : undefined}
          >
            <span>Thailand</span>
            <span className="sifi-crumb-lvl">L1</span>
          </a>

          {selectedProvince && (
            <>
              <FiChevronRight className="sifi-crumb-sep" size={14} aria-hidden="true" />
              <a
                href={provPath}
                className={`sifi-crumb-chip ${!selectedDistrict ? 'is-active' : ''}`}
                onClick={(e) => handleLinkAction(e, onResetDistrict)}
                aria-current={!selectedDistrict ? 'page' : undefined}
              >
                <span>{selectedProvince.nameEn.replace(/\s+Province/i, '')}</span>
                <span className="sifi-crumb-lvl">L2</span>
              </a>
            </>
          )}

          {selectedProvince && selectedDistrict && (
            <>
              <FiChevronRight className="sifi-crumb-sep" size={14} aria-hidden="true" />
              <span className="sifi-crumb-chip is-active" aria-current="location">
                <span>
                  {selectedDistrict.isAll
                    ? 'All Sites'
                    : selectedDistrict.name.replace(/\s+District/i, '')}
                </span>
                <span className="sifi-crumb-lvl">L3</span>
              </span>
            </>
          )}

          {selectedProvince && !selectedDistrict && (
            <button
              type="button"
              className="sifi-crumb-action-chip"
              onClick={onViewAllProvinceSites}
              aria-label="Tampilkan seluruh titik banjir di provinsi ini"
            >
              <FiZap size={13} aria-hidden="true" />
              <span>All Sites (L3)</span>
            </button>
          )}
        </nav>
      </div>

      {/* 3. Right-Edge Floating Action Buttons */}
      {controls}

      {/* 4. Floating / Bottom-Sheet Panels (<aside> / <section>) */}
      {panels}

      {/* 5. Loading & Error Status Pills */}
      {loading && (
        <div className="sifi-status-pill loading" role="status" aria-live="polite">
          <FiLoader size={14} className="spin-icon" aria-hidden="true" />
          <span>{loadingMessage || 'Memuat Knowledge Graph...'}</span>
        </div>
      )}

      {error && (
        <div className="sifi-status-pill error" role="alert">
          <FiAlertCircle size={15} aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {/* 6. Isolated Bottom Coordinate Readout Bar (Zero Parent Re-renders) */}
      <CoordinateBar telemetryBusRef={telemetryBusRef} />

      {/* 7. Crawlable Semantic Summary & Province Directory Footer (<footer>) */}
      {footer}

      {/* 8. Lazy-Loaded Research Modals */}
      {modals}
    </div>
  );
}
