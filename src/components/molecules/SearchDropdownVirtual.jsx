import { useRef } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';

/**
 * Lazy-Loaded Virtualized Search Results List
 * Keeps `@tanstack/react-virtual` completely out of the initial entry bundle.
 */
export default function SearchDropdownVirtual({
  results,
  activeIndex,
  onSelect,
  getEntityBadge,
  hasNextPage,
  loadingMore,
  onLoadMore,
}) {
  const scrollRef = useRef(null);

  const virtualizer = useVirtualizer({
    count: results.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => 58,
    overscan: 5,
  });

  return (
    <div
      ref={scrollRef}
      className="dropdown-items-list"
      style={{ maxHeight: '300px', overflowY: 'auto' }}
    >
      <div
        style={{
          height: `${virtualizer.getTotalSize()}px`,
          width: '100%',
          position: 'relative',
        }}
      >
        {virtualizer.getVirtualItems().map((vRow) => {
          const item = results[vRow.index];
          return (
            <div
              key={`${item.id}-${vRow.index}`}
              data-index={vRow.index}
              ref={virtualizer.measureElement}
              style={{
                position: 'absolute',
                top: 0,
                left: 0,
                width: '100%',
                transform: `translate3d(0, ${vRow.start}px, 0)`,
              }}
            >
              <button
                type="button"
                role="option"
                aria-selected={activeIndex === vRow.index}
                className={`sifi-search-result-btn ${
                  activeIndex === vRow.index ? 'is-focused' : ''
                }`}
                onClick={() => onSelect(item)}
              >
                <div className="result-main-info">
                  <div className="result-title-row">
                    <span className="result-name-en">{item.nameEn}</span>
                    {item.nameTh && (
                      <span className="result-name-th">{item.nameTh}</span>
                    )}
                  </div>
                  <div className="result-sub-info">
                    {item.provinceName && <span>in {item.provinceName}</span>}
                    {item.lat != null && item.lng != null && (
                      <span className="result-coords">
                        [{item.lat.toFixed(3)}, {item.lng.toFixed(3)}]
                      </span>
                    )}
                  </div>
                </div>
                <div className="result-badge-col">
                  {getEntityBadge(item.type)}
                </div>
              </button>
            </div>
          );
        })}
      </div>

      {hasNextPage && onLoadMore && (
        <button
          type="button"
          className="sifi-search-result-btn"
          style={{ justifyContent: 'center', fontWeight: 600 }}
          onClick={onLoadMore}
          disabled={loadingMore}
        >
          {loadingMore ? 'Loading more...' : 'Load more matches'}
        </button>
      )}
    </div>
  );
}
