import React, { useMemo } from 'react';

function isNonEmptyText(val) {
  if (val === null || val === undefined) return false;
  const trimmed = String(val).trim();
  return trimmed.length > 0 && trimmed.toUpperCase() !== 'N/A';
}

/**
 * TimeChips Sub-Component
 * Renders "Published: <date | Recorded Date>" followed by narrative temporal chips
 * extracted from event.times, wrapped cleanly with flex-wrap.
 */
export default function TimeChips({ publishDate, times = [] }) {
  const pubLabel = isNonEmptyText(publishDate) ? String(publishDate).trim() : 'Recorded Date';

  const narrativeExpressions = useMemo(() => {
    const seen = new Set();
    const list = [];
    (times || []).forEach((t) => {
      const expr = typeof t === 'string' ? t : t?.timeExpression;
      if (!isNonEmptyText(expr)) return;
      const clean = String(expr).trim();
      const key = clean.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        list.push({
          text: clean,
          calendarSystem: typeof t === 'object' ? t?.calendarSystem : undefined,
        });
      }
    });
    return list;
  }, [times]);

  return (
    <div className="sifi-mp-chips-wrap">
      <span className="sifi-mp-chip sifi-mp-time-pub">
        Published: {pubLabel}
      </span>
      {narrativeExpressions.map((item, idx) => (
        <span
          key={`time-chip-${idx}`}
          className="sifi-mp-chip sifi-mp-time-expr"
          title={item.calendarSystem ? `Calendar: ${item.calendarSystem}` : undefined}
        >
          {item.text}
        </span>
      ))}
    </div>
  );
}
