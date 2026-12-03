import React, { useMemo, useEffect } from 'react';
import { FiX } from 'react-icons/fi';
import { formatEnglishAddress } from '../../../utils/addressNormalizer.js';
import ReportCard from './ReportCard.jsx';

function isNonEmpty(val) {
  if (val === null || val === undefined) return false;
  const s = String(val).trim();
  return s.length > 0 && s.toUpperCase() !== 'N/A';
}

function resolveResourceUri(site) {
  if (isNonEmpty(site?.uri)) return String(site.uri).trim();
  if (isNonEmpty(site?.id)) {
    const rawId = String(site.id).trim();
    if (rawId.startsWith('http://') || rawId.startsWith('https://')) return rawId;
    return `http://example.org/resource/${rawId.startsWith('loc_') ? rawId : `loc_${rawId}`}`;
  }
  return '';
}

/**
 * MarkerPopupDetail Component (Level 2 Expanded Detail Popup / Mobile Bottom Sheet)
 * Exact visual order:
 * 1. Pink monospace badge "ONTOLOGY INSTANCE: flood:hasLocation_Flood" + Close button
 * 2. Bold location name & muted local name
 * 3. Monospace bordered resource URI box
 * 4. Badges: "HAZARD SITE" (red), "LEVEL n" (blue), "<CATEGORY>" (gray)
 * 5. Row "LAT: 6.86248 • LNG: 99.80979" on left + "Google Maps ↗" button on right
 * 6. Full address (hidden if empty)
 * 7. Heading "LINKED DISASTER REPORTS (n)" + scrollable list of all <ReportCard/>s
 */
export default function MarkerPopupDetail({
  site,
  events = [],
  role = 'flood',
  isBottomSheet = false,
  onClose,
  onOpenKgPip,
}) {
  useEffect(() => {
    if (!isBottomSheet) return undefined;
    function handleKeyDown(e) {
      if (e.key === 'Escape') onClose?.();
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isBottomSheet, onClose]);

  const formattedAddress = useMemo(() => {
    if (!site) return '';
    const addr = formatEnglishAddress(site.formattedAddress, site);
    return isNonEmpty(addr) ? addr : '';
  }, [site]);

  if (!site) return null;

  const isEvac = role === 'evac';
  const ontologyInstanceBadge = isEvac
    ? 'ONTOLOGY INSTANCE: flood:hasLocation_Evacuation'
    : 'ONTOLOGY INSTANCE: flood:hasLocation_Flood';

  const primaryName = isNonEmpty(site.nameEn)
    ? site.nameEn
    : isNonEmpty(site.name)
      ? site.name
      : isNonEmpty(site.nameTh)
        ? site.nameTh
        : '';

  const localName =
    isNonEmpty(site.nameTh) && site.nameTh !== primaryName ? site.nameTh : '';

  const resourceUri = resolveResourceUri(site);
  const hasAdminLevel =
    site.adminLevel !== null &&
    site.adminLevel !== undefined &&
    String(site.adminLevel).trim() !== '' &&
    String(site.adminLevel).toUpperCase() !== 'N/A';
  const categoryText = isNonEmpty(site.category) ? String(site.category).trim() : '';

  const hasCoords =
    site.lat !== null &&
    site.lat !== undefined &&
    site.lng !== null &&
    site.lng !== undefined;

  const detailCard = (
    <div
      className={`sifi-mp-card sifi-mp-detail ${isBottomSheet ? 'as-bottom-sheet' : 'as-popup'}`}
      role={isBottomSheet ? 'dialog' : 'region'}
      aria-modal={isBottomSheet ? 'true' : undefined}
      aria-label={primaryName ? `Details for ${primaryName}` : 'Location details'}
    >
      {isBottomSheet && (
        <div className="sifi-mp-sheet-handle-wrap" aria-hidden="true">
          <span className="sifi-mp-sheet-handle" />
        </div>
      )}

      {/* Sticky Header: Ontology Instance Badge + Close Button */}
      <div className="sifi-mp-top-bar sifi-mp-detail-topbar">
        <span className="sifi-mp-onto-pill is-instance">{ontologyInstanceBadge}</span>
        <button
          type="button"
          className="sifi-mp-close-btn"
          onClick={(e) => {
            e.stopPropagation();
            onClose?.();
          }}
          aria-label="Close detail popup"
        >
          <FiX size={19} />
        </button>
      </div>

      {/* Scrollable Internal Body (max-height <= 70dvh) */}
      <div className="sifi-mp-detail-scroll">
        {/* 2. Location Name & Local Name */}
        {primaryName && <h3 className="sifi-mp-loc-title">{primaryName}</h3>}
        {localName && <div className="sifi-mp-loc-sub">{localName}</div>}

        {/* 3. Resource URI Monospace Box */}
        {resourceUri && (
          <div className="sifi-mp-uri-box">
            <code>{resourceUri}</code>
          </div>
        )}

        {/* 4. Classification Badges */}
        <div className="sifi-mp-badges-row">
          <span className={`sifi-mp-badge ${isEvac ? 'badge-shelter' : 'badge-flood'}`}>
            {isEvac ? 'SAFE SHELTER' : 'HAZARD SITE'}
          </span>
          {hasAdminLevel && (
            <span className="sifi-mp-badge badge-level">
              LEVEL {site.adminLevel}
            </span>
          )}
          {categoryText && (
            <span className="sifi-mp-badge badge-category">{categoryText}</span>
          )}
        </div>

        {/* 5. Precise Coordinates + Google Maps Button */}
        {hasCoords && (
          <div className="sifi-mp-coord-row is-detail">
            <span className="sifi-mp-coord-text">
              LAT: {Number(site.lat).toFixed(5)} &bull; LNG: {Number(site.lng).toFixed(5)}
            </span>
            <a
              href={`https://www.google.com/maps?q=${site.lat},${site.lng}`}
              target="_blank"
              rel="noopener noreferrer"
              className="sifi-mp-maps-link"
            >
              Google Maps &#8599;
            </a>
          </div>
        )}

        {/* 6. Full Address */}
        {formattedAddress && (
          <p className="sifi-mp-address">{formattedAddress}</p>
        )}

        {/* 7 & 8. Linked Disaster Reports (All Reports in Scrollable List) */}
        {events.length > 0 && (
          <section className="sifi-mp-reports-section">
            <div className="sifi-mp-reports-heading">
              LINKED DISASTER REPORTS ({events.length})
            </div>
            <div className="sifi-mp-reports-list">
              {events.map((ev, idx) => (
                <ReportCard
                  key={`mp-rep-${ev.articleId || idx}-${idx}`}
                  event={ev}
                  site={site}
                  onOpenKgPip={onOpenKgPip}
                />
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );

  if (isBottomSheet) {
    return (
      <>
        <div
          className="sifi-mp-sheet-backdrop"
          onClick={onClose}
          aria-hidden="true"
        />
        {detailCard}
      </>
    );
  }

  return detailCard;
}
