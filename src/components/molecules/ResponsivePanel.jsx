import React, { useState, useEffect, useRef, useId } from 'react';
import { FiX, FiChevronDown, FiChevronUp, FiMinus } from 'react-icons/fi';
import { useBreakpoint } from '../../hooks/useBreakpoint.js';

const SNAP_HEIGHTS = {
  peek: 18, // ~15-18% header + quick peek
  half: 52, // ~50% viewport
  full: 90, // 90% viewport
};

const SNAP_ORDER = ['peek', 'half', 'full'];

/**
 * ResponsivePanel Component
 * - Mobile (< 640px): Draggable Bottom Sheet with 3 snap points (peek 15% / half 50% / full 90%)
 * - Tablet (640–1024px): Floating side card (340px width), collapsible
 * - Desktop (> 1024px): Floating side card (configurable width), collapsible
 *
 * @param {Object} props
 * @param {string} props.id - DOM id for aria-controls binding
 * @param {boolean} props.isOpen
 * @param {Function} props.onClose
 * @param {string} props.title
 * @param {string} [props.subtitle]
 * @param {React.ReactNode} [props.icon]
 * @param {'left' | 'right'} [props.anchor='left'] - Desktop/tablet horizontal anchor
 * @param {'default' | 'compact'} [props.size='default'] - Desktop width preset
 * @param {'peek' | 'half' | 'full'} [props.initialSnap='half'] - Initial mobile snap point
 * @param {React.ReactNode} [props.headerActions]
 * @param {React.ReactNode} props.children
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
  const [dragOffsetPx, setDragOffsetPx] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [isCollapsed, setIsCollapsed] = useState(false);

  const dragStartYRef = useRef(0);
  const sheetRef = useRef(null);

  // Reset snap & collapsed state when reopened
  useEffect(() => {
    if (isOpen) {
      setSnap(initialSnap);
      setIsCollapsed(false);
      setDragOffsetPx(0);
    }
  }, [isOpen, initialSnap]);

  // Escape key dismissal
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

  // --- Mobile Draggable Bottom Sheet ---
  if (isMobile) {
    const baseVh = SNAP_HEIGHTS[snap] || 52;

    const handlePointerDown = (e) => {
      if (e.target.closest('button, a, input, select, textarea')) return;
      setIsDragging(true);
      dragStartYRef.current = e.clientY;
      e.currentTarget.setPointerCapture?.(e.pointerId);
    };

    const handlePointerMove = (e) => {
      if (!isDragging) return;
      const deltaY = e.clientY - dragStartYRef.current;
      setDragOffsetPx(deltaY);
    };

    const handlePointerUp = (e) => {
      if (!isDragging) return;
      setIsDragging(false);
      e.currentTarget.releasePointerCapture?.(e.pointerId);

      const vhPx = window.innerHeight || 700;
      const currentHeightPct = baseVh - (dragOffsetPx / vhPx) * 100;
      setDragOffsetPx(0);

      // Dismiss if dragged way down below 10%
      if (currentHeightPct < 10) {
        onClose?.();
        return;
      }

      // Snap to nearest point (15%, 50%, 90%)
      let closest = 'half';
      let minDiff = Infinity;
      SNAP_ORDER.forEach((sp) => {
        const diff = Math.abs(currentHeightPct - SNAP_HEIGHTS[sp]);
        if (diff < minDiff) {
          minDiff = diff;
          closest = sp;
        }
      });
      setSnap(closest);
    };

    const cycleSnap = () => {
      const nextIdx = (SNAP_ORDER.indexOf(snap) + 1) % SNAP_ORDER.length;
      setSnap(SNAP_ORDER[nextIdx]);
    };

    const dynamicStyle = {
      height: isDragging
        ? `clamp(12dvh, calc(${baseVh}dvh - ${dragOffsetPx}px), 94dvh)`
        : `${baseVh}dvh`,
      transition: isDragging ? 'none' : 'height 0.24s cubic-bezier(0.2, 0.9, 0.3, 1)',
    };

    return (
      <section
        id={id}
        ref={sheetRef}
        className={`sifi-bottom-sheet snap-${snap}`}
        style={dynamicStyle}
        role="region"
        aria-labelledby={titleId}
      >
        {/* Drag Handle Area */}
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
              {/* Quick Snap Pills */}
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
          <div className="sifi-sheet-content">{children}</div>
        )}
      </section>
    );
  }

  // --- Tablet (640–1024px) & Desktop (> 1024px) Floating Card ---
  return (
    <aside
      id={id}
      className={`sifi-floating-panel anchor-${anchor} size-${size} ${isCollapsed ? 'is-collapsed' : ''}`}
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

      {!isCollapsed && (
        <div className="sifi-floating-panel-body">{children}</div>
      )}
    </aside>
  );
}
