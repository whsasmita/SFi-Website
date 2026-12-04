import React, { useMemo } from 'react';
import { FiX } from 'react-icons/fi';
import { formatEnglishAddress } from '../../../utils/addressNormalizer.js';
import { extractValidImpacts } from './ImpactChips.jsx';

function isNonEmpty(val) {
  if (val === null || val === undefined) return false;
  const s = String(val).trim();
  return s.length > 0 && s.toUpperCase() !== 'N/A';
}

/**
 * MarkerPopupSummary Component (Level 1 Concise Popup on Marker Click)
 * Exact visual order:
 * 1. Pink ontology badge ("flood:hasLocation_Flood") + Close (x) button at top-right
 * 2. Bold location name + muted local name underneath
 * 3. Badges: "FLOOD SITE" (red) and "n REPORT(S)" (light blue, dynamic count)
 * 4. Divider, then coordinates "lat, lng" on left + "Maps ↗" button on right
 * 5. Full address (small, muted — hidden if empty)
 * 6. Primary report preview card (left blue border, max 3-line bold title,
 *    small gray date label, pink primary impact badge only if data exists)
 * 7. Full-width bordered button: "Detail & Knowledge Graph →"
 */
export default function MarkerPopupSummary({
  site,
  events = [],
  role = 'flood',
  onClose,
  onOpenDetail,
}) {
  if (!site) return null;

  const isEvac = role === 'evac';
  const ontologyBadgeText = isEvac
    ? 'flood:hasLocation_Evacuation'
    : 'flood:hasLocation_Flood';
  const siteRoleBadge = isEvac ? 'EVACUATION HUB' : 'FLOOD SITE';

  const primaryName = isNonEmpty(site.nameEn)
    ? site.nameEn
    : isNonEmpty(site.name)
      ? site.name
      : isNonEmpty(site.nameTh)
        ? site.nameTh
        : '';

  const localName =
    isNonEmpty(site.nameTh) && site.nameTh !== primaryName ? site.nameTh : '';

  const hasCoords =
    site.lat !== null &&
    site.lat !== undefined &&
    site.lng !== null &&
    site.lng !== undefined;

  const formattedAddress = useMemo(() => {
    const addr = formatEnglishAddress(site.formattedAddress, site);
    return isNonEmpty(addr) ? addr : '';
  }, [site]);

  const primaryEvent = events.length > 0 ? events[0] : null;

  // Pick top impact (prioritizing fatalities first if present, else first valid impact)
  const featuredImpact = useMemo(() => {
    if (!primaryEvent?.impacts) return null;
    const valid = extractValidImpacts(primaryEvent.impacts);
    if (valid.length === 0) return null;
    const fatalityMatch = valid.find((item) => item.ctx.variant === 'fatality');
    return (fatalityMatch || valid[0]).ctx;
  }, [primaryEvent]);

  const reportCount = events.length;
  const reportTitle = primaryEvent
    ? primaryEvent.titleEn ||
      primaryEvent.title ||
      primaryEvent.titleTh ||
      (primaryEvent.articleId ? `Disaster Report #${primaryEvent.articleId}` : '')
    : '';
  const reportDateLabel = primaryEvent
    ? isNonEmpty(primaryEvent.publishDate)
      ? primaryEvent.publishDate
      : isNonEmpty(primaryEvent.times?.[0]?.timeExpression)
        ? primaryEvent.times[0].timeExpression
        : 'Recorded Date'
    : '';

  return (
    <div className="sifi-mp-card sifi-mp-summary">
      {/* 1. Top Row: Pink Ontology Badge + Close Button */}
      <div className="sifi-mp-top-bar">
        <span className="sifi-mp-onto-pill">{ontologyBadgeText}</span>
        <button
          type="button"
          className="sifi-mp-close-btn"
          onClick={(e) => {
            e.stopPropagation();
            onClose?.();
          }}
          aria-label="Close popup"
        >
          <FiX size={18} />
        </button>
      </div>

      {/* 2. Location Name & Local Name */}
      {primaryName && <h3 className="sifi-mp-loc-title">{primaryName}</h3>}
      {localName && <div className="sifi-mp-loc-sub">{localName}</div>}

      {/* 3. Role & Dynamic Report Count Badges */}
      <div className="sifi-mp-badges-row">
        <span className={`sifi-mp-badge ${isEvac ? 'badge-shelter' : 'badge-flood'}`}>
          {siteRoleBadge}
        </span>
        {reportCount > 0 && (
          <span className="sifi-mp-badge badge-report-count">
            {reportCount} {reportCount === 1 ? 'REPORT' : 'REPORTS'}
          </span>
        )}
      </div>

      {/* 4. Divider + Coordinates & Maps Button */}
      {hasCoords && (
        <>
          <hr className="sifi-mp-divider" />
          <div className="sifi-mp-coord-row">
            <span className="sifi-mp-coord-text">
              {Number(site.lat).toFixed(4)}, {Number(site.lng).toFixed(4)}
            </span>
            <a
              href={`https://www.google.com/maps?q=${site.lat},${site.lng}`}
              target="_blank"
              rel="noopener noreferrer"
              className="sifi-mp-maps-link"
            >
              Maps &#8599;
            </a>
          </div>
        </>
      )}

      {/* 5. Full Address (Hidden if empty) */}
      {formattedAddress && (
        <p className="sifi-mp-address">{formattedAddress}</p>
      )}

      {/* 6. Featured Report Card with Left Blue Border */}
      {primaryEvent && (
        <div className="sifi-mp-summary-report">
          {reportTitle && (
            <div className="sifi-mp-summary-report-title">{reportTitle}</div>
          )}
          {reportDateLabel && (
            <div className="sifi-mp-summary-date">{reportDateLabel}</div>
          )}
          {featuredImpact && (
            <div className="sifi-mp-summary-impact-wrap">
              <span className="sifi-mp-summary-pink-impact">
                {featuredImpact.category}: <strong>{featuredImpact.badgeText}</strong>
              </span>
            </div>
          )}
        </div>
      )}

      {/* 7. Full-Width Bordered Detail Trigger Button */}
      <button
        type="button"
        className="sifi-mp-detail-btn"
        onClick={(e) => {
          e.stopPropagation();
          onOpenDetail?.();
        }}
      >
        Detail &amp; Knowledge Graph &rarr;
      </button>
    </div>
  );
}
