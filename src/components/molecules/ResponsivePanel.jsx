import React, { useState, useEffect, useRef, useId } from 'react';
import { FiX, FiChevronDown, FiMinus } from 'react-icons/fi';
import { useBreakpoint } from '../../hooks/useBreakpoint.js';

const SNAP_VISIBLE_VH = {
  peek: 18, // 18% visible
  half: 52, // 52% visible
  full: 90, // 90% visible (max sheet height)
};

const SHEET_MAX_VH = 90;
const SNAP_ORDER = ['peek', 'half', 'full'];

/**
 * ResponsivePanel Component (GPU `translate3d` Composited on Mobile)
 * - Mobile (< 640px): Fixed `90dvh` Bottom Sheet positioned exclusively via
 *   `transform: translate3d(0, y, 0)` (zero `height` layout thrashing during drag;
 *   `will-change: transform` applied ONLY while dragging).
 * - Tablet / Desktop: Collapsible floating card.
 */
export default function ResponsivePanel({
  id,
  isOpen,
  onClose,
  title,
  subtitle,
  icon,
  anchor = 'left',
  size = 'default',
  initialSnap = 'half',
  headerActions,
  children,
}) {
  const { isMobile } = useBreakpoint();
  const titleId = useId();
  const [snap, setSnap] = useState(initialSnap);
  const [isCollapsed, setIsCollapsed] = useState(false);

  const sheetRef = useRef(null);
  const dragStateRef = useRef({
    active: false,
    startY: 0,
    baseOffsetPx: 0,
    latestDeltaY: 0,
    rafId: null,
  });

  useEffect(() => {
    if (isOpen) {
      setSnap(initialSnap);
      setIsCollapsed(false);
    }
  }, [isOpen, initialSnap]);

  useEffect(() => {
    if (!isOpen) return undefined;
    function handleKeyDown(e) {
      if (e.key === 'Escape') {
        onClose?.();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  // --- Mobile GPU-Composited Draggable Bottom Sheet ---
  if (isMobile) {
    const visibleVh = SNAP_VISIBLE_VH[snap] || 52;
    const restingOffsetVh = SHEET_MAX_VH - visibleVh; // 0dvh at 'full', 38dvh at 'half', 72dvh at 'peek'

    const handlePointerDown = (e) => {
      if (e.target.closest('button, a, input, select, textarea')) return;
      const sheetEl = sheetRef.current;
      if (!sheetEl) return;

      const vhPx = window.innerHeight || 700;
      const baseOffsetPx = (restingOffsetVh / 100) * vhPx;

      dragStateRef.current = {
        active: true,
        startY: e.clientY,
        baseOffsetPx,
        latestDeltaY: 0,
        rafId: null,
      };

      sheetEl.style.willChange = 'transform';
      sheetEl.style.transition = 'none';
      e.currentTarget.setPointerCapture?.(e.pointerId);
    };

    const handlePointerMove = (e) => {
      const st = dragStateRef.current;
      if (!st.active) return;
      st.latestDeltaY = e.clientY - st.startY;

      if (st.rafId === null) {
        st.rafId = requestAnimationFrame(() => {
          st.rafId = null;
          const sheetEl = sheetRef.current;
          if (!sheetEl || !st.active) return;
          const nextY = Math.max(0, st.baseOffsetPx + st.latestDeltaY);
          sheetEl.style.transform = `translate3d(0, ${nextY.toFixed(1)}px, 0)`;
        });
      }
    };

    const handlePointerUp = (e) => {
      const st = dragStateRef.current;
      if (!st.active) return;
      st.active = false;
      if (st.rafId !== null) {
        cancelAnimationFrame(st.rafId);
        st.rafId = null;
      }
      e.currentTarget.releasePointerCapture?.(e.pointerId);

      const sheetEl = sheetRef.current;
      if (sheetEl) {
        sheetEl.style.willChange = 'auto';
        sheetEl.style.transition = '';
      }

      const vhPx = window.innerHeight || 700;
      const finalOffsetPx = Math.max(0, st.baseOffsetPx + st.latestDeltaY);
      const currentVisibleVh = SHEET_MAX_VH - (finalOffsetPx / vhPx) * 100;

      if (currentVisibleVh < 10) {
        onClose?.();
        return;
      }

      let closest = 'half';
      let minDiff = Infinity;
      SNAP_ORDER.forEach((sp) => {
        const diff = Math.abs(currentVisibleVh - SNAP_VISIBLE_VH[sp]);
        if (diff < minDiff) {
          minDiff = diff;
          closest = sp;
        }
      });

      if (closest === snap && sheetEl) {
        sheetEl.style.transform = `translate3d(0, ${restingOffsetVh}dvh, 0)`;
      } else {
        setSnap(closest);
      }
    };

    const cycleSnap = () => {
      const nextIdx = (SNAP_ORDER.indexOf(snap) + 1) % SNAP_ORDER.length;
      setSnap(SNAP_ORDER[nextIdx]);
    };

    const sheetStyle = {
      height: `${SHEET_MAX_VH}dvh`,
      transform: `translate3d(0, ${restingOffsetVh}dvh, 0)`,
    };

    return (
      <section
        id={id}
        ref={sheetRef}
        className={`sifi-bottom-sheet snap-${snap}`}
        style={sheetStyle}
        role="region"
        aria-labelledby={titleId}
      >
        <div
          className="sifi-sheet-drag-zone"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
        >
          <button
            type="button"
            className="sifi-sheet-grabber-btn"
            onClick={cycleSnap}
            aria-label={`Adjust panel height (currently ${snap}). Activate to cycle size.`}
          >
            <span className="sifi-sheet-grabber-bar" />
          </button>

          <div className="sifi-sheet-header-row">
            <div className="sifi-panel-title-wrap">
              {icon && <span className="sifi-panel-icon">{icon}</span>}
              <div className="sifi-panel-titles">
                <h2 id={titleId} className="sifi-panel-title">
                  {title}
                </h2>
                {subtitle && <span className="sifi-panel-subtitle">{subtitle}</span>}
              </div>
            </div>

            <div className="sifi-panel-header-btns">
              <div className="sifi-snap-pills" role="group" aria-label="Sheet height">
                {SNAP_ORDER.map((sp) => (
                  <button
                    key={sp}
                    type="button"
                    className={`sifi-snap-pill ${snap === sp ? 'active' : ''}`}
                    onClick={() => setSnap(sp)}
                    aria-pressed={snap === sp}
                    aria-label={`${sp} height`}
                  >
                    {sp === 'peek' ? '15%' : sp === 'half' ? '50%' : '90%'}
                  </button>
                ))}
              </div>
              {headerActions}
              <button
                type="button"
                className="sifi-icon-close-btn"
                onClick={onClose}
                aria-label={`Close ${title}`}
              >
                <FiX size={18} />
              </button>
            </div>
          </div>
        </div>

        {snap !== 'peek' && (
          <div
            className="sifi-sheet-content"
            style={{ maxHeight: `calc(${visibleVh}dvh - 76px)` }}
          >
            {children}
          </div>
        )}
      </section>
    );
  }

  // --- Tablet & Desktop Floating Card ---
  return (
    <aside
      id={id}
      className={`sifi-floating-panel anchor-${anchor} size-${size} ${
        isCollapsed ? 'is-collapsed' : ''
      }`}
      role="region"
      aria-labelledby={titleId}
    >
      <div className="sifi-floating-panel-header">
        <div className="sifi-panel-title-wrap">
          {icon && <span className="sifi-panel-icon">{icon}</span>}
          <div className="sifi-panel-titles">
            <h2 id={titleId} className="sifi-panel-title">
              {title}
            </h2>
            {subtitle && !isCollapsed && (
              <span className="sifi-panel-subtitle">{subtitle}</span>
            )}
          </div>
        </div>

        <div className="sifi-panel-header-btns">
          {headerActions}
          <button
            type="button"
            className="sifi-icon-close-btn"
            onClick={() => setIsCollapsed((c) => !c)}
            aria-expanded={!isCollapsed}
            aria-label={isCollapsed ? `Expand ${title}` : `Collapse ${title}`}
            title={isCollapsed ? 'Expand panel' : 'Collapse panel'}
          >
            {isCollapsed ? <FiChevronDown size={16} /> : <FiMinus size={16} />}
          </button>
          <button
            type="button"
            className="sifi-icon-close-btn"
            onClick={onClose}
            aria-label={`Close ${title}`}
            title={`Close ${title}`}
          >
            <FiX size={17} />
          </button>
        </div>
      </div>

      {!isCollapsed && <div className="sifi-floating-panel-body">{children}</div>}
    </aside>
  );
}
