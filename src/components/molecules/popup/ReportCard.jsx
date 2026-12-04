import React, { useMemo } from 'react';
import TimeChips from './TimeChips.jsx';
import ImpactChips, { extractValidImpacts } from './ImpactChips.jsx';
import { buildEventPath } from '../../../seo/seoUtils.js';

function isNonEmptyUrl(url) {
  if (!url) return false;
  const trimmed = String(url).trim();
  return trimmed.length > 0 && trimmed.toUpperCase() !== 'N/A';
}

/**
 * ReportCard Sub-Component
 * Displays a linked disaster report inside <MarkerPopupDetail/> with:
 * - Bold report title
 * - TIME row (light-blue badge + <TimeChips/>)
 * - IMPACT row (orange badge + <ImpactChips/>, hidden when empty)
 * - "Read Source ↗" (solid blue) and "Knowledge Graph PiP →" (outline) buttons
 */
export default function ReportCard({ event, site, onOpenKgPip }) {
  const validImpacts = useMemo(
    () => extractValidImpacts(event?.impacts || []),
    [event?.impacts]
  );

  if (!event) return null;

  const title =
    event.titleEn ||
    event.title ||
    event.titleTh ||
    (event.articleId ? `Disaster Report #${event.articleId}` : '');

  const hasSourceUrl = isNonEmptyUrl(event.url);
  const eventPath = event.articleId ? buildEventPath(event) : null;

  return (
    <article className="sifi-mp-report-card">
      {title && (
        <h4 className="sifi-mp-report-title">
          {eventPath ? (
            <a
              href={eventPath}
              className="sifi-mp-report-title-link"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onOpenKgPip?.(event, site);
              }}
            >
              {title}
            </a>
          ) : (
            title
          )}
        </h4>
      )}

      {/* TIME Row */}
      <div className="sifi-mp-triplet-row">
        <span className="sifi-mp-row-tag tag-time">TIME</span>
        <div className="sifi-mp-row-content">
          <TimeChips publishDate={event.publishDate} times={event.times} />
        </div>
      </div>

      {/* IMPACT Row (Hidden completely if event has no valid impacts) */}
      {validImpacts.length > 0 && (
        <div className="sifi-mp-triplet-row">
          <span className="sifi-mp-row-tag tag-impact">IMPACT</span>
          <div className="sifi-mp-row-content">
            <ImpactChips impacts={event.impacts} initialLimit={3} />
          </div>
        </div>
      )}

      {/* Report Action Buttons */}
      <div className="sifi-mp-report-actions">
        {hasSourceUrl && (
          <a
            href={event.url}
            target="_blank"
            rel="noopener noreferrer nofollow"
            className="sifi-mp-btn-source"
          >
            Read Source &#8599;
          </a>
        )}
        <button
          type="button"
          className="sifi-mp-btn-kg-outline"
          onClick={(e) => {
            e.stopPropagation();
            onOpenKgPip?.(event, site);
          }}
        >
          Knowledge Graph PiP &rarr;
        </button>
      </div>
    </article>
  );
}
