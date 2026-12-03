import React, { useState, useMemo } from 'react';
import { formatImpactContext } from '../../../utils/impactFormatter.js';

function isValidImpactText(val) {
  if (val === null || val === undefined) return false;
  const trimmed = String(val).trim();
  return trimmed.length > 0 && trimmed.toUpperCase() !== 'N/A';
}

function getImpactTone(ctx) {
  switch (ctx.variant) {
    case 'fatality':
    case 'injury':
      return 'tone-red';
    case 'human':
    case 'household':
    case 'displaced':
    case 'hydro':
      return 'tone-blue';
    case 'damage':
    case 'structural':
    case 'village':
    case 'infra':
      return 'tone-yellow';
    case 'relief':
    case 'farmland':
      return 'tone-green';
    default:
      return 'tone-neutral';
  }
}

export function extractValidImpacts(impacts = []) {
  return (impacts || [])
    .map((imp) => {
      const ctx = formatImpactContext(imp);
      return { raw: imp, ctx };
    })
    .filter(
      ({ ctx }) =>
        isValidImpactText(ctx?.category) && isValidImpactText(ctx?.badgeText)
    );
}

/**
 * ImpactChips Sub-Component
 * Renders color-coded quantitative disaster impact chips with interactive
 * "+N more" expansion so zero impact records are permanently hidden.
 */
export default function ImpactChips({ impacts = [], initialLimit = 3 }) {
  const [expanded, setExpanded] = useState(false);

  const validList = useMemo(() => extractValidImpacts(impacts), [impacts]);

  if (validList.length === 0) return null;

  const visibleItems = expanded ? validList : validList.slice(0, initialLimit);
  const hiddenCount = validList.length - visibleItems.length;

  return (
    <div className="sifi-mp-chips-wrap">
      {visibleItems.map(({ raw, ctx }, idx) => (
        <span
          key={`imp-chip-${idx}`}
          className={`sifi-mp-chip sifi-mp-impact-chip ${getImpactTone(ctx)}`}
          title={
            raw?.rawExpression
              ? `${ctx.description} (${raw.rawExpression})`
              : ctx.description
          }
        >
          <span className="sifi-mp-impact-cat">{ctx.category}:</span>{' '}
          <strong className="sifi-mp-impact-val">{ctx.badgeText}</strong>
        </span>
      ))}

      {hiddenCount > 0 && (
        <button
          type="button"
          className="sifi-mp-more-btn"
          onClick={(e) => {
            e.stopPropagation();
            setExpanded(true);
          }}
          aria-expanded={expanded}
          aria-label={`Show ${hiddenCount} more disaster impacts`}
        >
          +{hiddenCount} more
        </button>
      )}
    </div>
  );
}
