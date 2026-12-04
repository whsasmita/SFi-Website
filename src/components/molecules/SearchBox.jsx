import {
  useState,
  useEffect,
  useRef,
  useDeferredValue,
  lazy,
  Suspense,
} from 'react';
import { FiSearch, FiX, FiArrowLeft, FiLoader } from 'react-icons/fi';
import Badge from '../atoms/Badge.jsx';
import { searchKnowledgeGraph } from '../../services/api.js';
import { useBreakpoint } from '../../hooks/useBreakpoint.js';

const SearchDropdownVirtual = lazy(() =>
  import('./SearchDropdownVirtual.jsx')
);

const SUGGESTED_ENTITIES = [
  'Chiang Rai',
  'Hat Yai',
  'Songkhla',
  'Phra Nakhon Si Ayutthaya',
  'Ubon Ratchathani',
  'Nan',
];

/**
 * SearchBox Component
 * Uses `useDeferredValue`, `AbortController`, Relay cursor pagination, and `@tanstack/react-virtual`.
 */
export default function SearchBox({
  onSelectEntity,
  initialKeyword = '',
  externalExpanded,
  onExpandedChange,
  inputRef: externalInputRef,
}) {
  const { isMobile } = useBreakpoint();
  const [keyword, setKeyword] = useState(initialKeyword || '');
  const deferredKeyword = useDeferredValue(keyword);
  const [results, setResults] = useState([]);
  const [pageInfo, setPageInfo] = useState(null);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [internalMobileExpanded, setInternalMobileExpanded] = useState(false);

  const isMobileExpanded =
    externalExpanded !== undefined ? externalExpanded : internalMobileExpanded;

  const setMobileExpanded = (val) => {
    setInternalMobileExpanded(val);
    onExpandedChange?.(val);
  };

  const containerRef = useRef(null);
  const localInputRef = useRef(null);
  const mergedInputRef = externalInputRef || localInputRef;

  useEffect(() => {
    function handleClickOutside(e) {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setIsOpen(false);
        if (isMobile && !keyword.trim()) {
          setMobileExpanded(false);
        }
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isMobile, keyword]);

  useEffect(() => {
    if (isMobile && isMobileExpanded) {
      requestAnimationFrame(() => {
        mergedInputRef.current?.focus();
        setIsOpen(true);
      });
    }
  }, [isMobile, isMobileExpanded]);

  // Debounced SPARQL Search with AbortController cancellation
  useEffect(() => {
    const trimmed = deferredKeyword.trim();
    if (!trimmed || trimmed.length < 2) {
      setResults([]);
      setPageInfo(null);
      setActiveIndex(-1);
      setLoading(false);
      return undefined;
    }

    const abortCtrl = new AbortController();
    setLoading(true);
    const handler = setTimeout(async () => {
      try {
        const data = await searchKnowledgeGraph(trimmed, 15, {
          signal: abortCtrl.signal,
        });
        if (!abortCtrl.signal.aborted) {
          setResults(data);
          setPageInfo(data._pageInfo || null);
          setActiveIndex(-1);
          setIsOpen(true);
        }
      } catch (err) {
        if (err?.name !== 'AbortError') {
          console.error('SPARQL Search Error:', err);
        }
      } finally {
        if (!abortCtrl.signal.aborted) {
          setLoading(false);
        }
      }
    }, 280);

    return () => {
      clearTimeout(handler);
      abortCtrl.abort();
    };
  }, [deferredKeyword]);

  const handleLoadMore = async () => {
    const trimmed = deferredKeyword.trim();
    if (!trimmed || !pageInfo?.hasNextPage || loadingMore) return;
    setLoadingMore(true);
    try {
      const more = await searchKnowledgeGraph(trimmed, 15, {
        after: pageInfo.endCursor,
      });
      setResults((prev) => [...prev, ...more]);
      setPageInfo(more._pageInfo || null);
    } catch (err) {
      console.warn('Load more search failed:', err);
    } finally {
      setLoadingMore(false);
    }
  };

  const handleClear = () => {
    setKeyword('');
    setResults([]);
    setPageInfo(null);
    setActiveIndex(-1);
    mergedInputRef.current?.focus();
  };

  const handleSelect = (item) => {
    setIsOpen(false);
    if (isMobile) setMobileExpanded(false);
    onSelectEntity?.(item);
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Escape') {
      setIsOpen(false);
      if (isMobile) setMobileExpanded(false);
      return;
    }
    if (!isOpen || results.length === 0) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % results.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => (prev - 1 + results.length) % results.length);
    } else if (e.key === 'Enter' && activeIndex >= 0 && results[activeIndex]) {
      e.preventDefault();
      handleSelect(results[activeIndex]);
    }
  };

  const getEntityBadge = (type) => {
    switch (type) {
      case 'Province':
        return <Badge variant="brand">Province</Badge>;
      case 'FloodSite':
        return <Badge variant="hazard">Flood Site</Badge>;
      case 'EvacuationHub':
        return <Badge variant="shelter">Shelter Hub</Badge>;
      default:
        return <Badge variant="brand">Entity</Badge>;
    }
  };

  if (isMobile && !isMobileExpanded) {
    return (
      <button
        type="button"
        className="sifi-header-icon-btn"
        onClick={() => setMobileExpanded(true)}
        aria-label="Open Knowledge Graph search"
        aria-expanded="false"
      >
        <FiSearch size={19} />
      </button>
    );
  }

  return (
    <search
      className={`sifi-search-box ${
        isMobile && isMobileExpanded ? 'mobile-expanded' : ''
      }`}
      ref={containerRef}
    >
      <div className="sifi-search-input-wrap">
        {isMobile ? (
          <button
            type="button"
            className="sifi-search-back-btn"
            onClick={() => {
              setIsOpen(false);
              setMobileExpanded(false);
            }}
            aria-label="Close search"
          >
            <FiArrowLeft size={18} />
          </button>
        ) : (
          <FiSearch
            className="sifi-search-leading-icon"
            size={16}
            aria-hidden="true"
          />
        )}

        <input
          ref={mergedInputRef}
          type="search"
          value={keyword}
          onChange={(e) => setKeyword(e.target.value)}
          onFocus={() => setIsOpen(true)}
          onKeyDown={handleKeyDown}
          placeholder="Search province, flood site, shelter..."
          className="sifi-search-input"
          role="combobox"
          aria-expanded={isOpen}
          aria-controls="sifi-search-listbox"
          aria-autocomplete="list"
          aria-label="Search SIFI Knowledge Graph"
        />

        {loading && (
          <span className="sifi-search-spinner" aria-label="Searching">
            <FiLoader size={15} className="spin-icon" />
          </span>
        )}

        {keyword && (
          <button
            type="button"
            className="sifi-search-clear-btn"
            onClick={handleClear}
            aria-label="Clear search query"
          >
            <FiX size={16} />
          </button>
        )}
      </div>

      {isOpen && (
        <div
          id="sifi-search-listbox"
          role="listbox"
          className="sifi-search-dropdown"
          aria-label="Search suggestions"
        >
          {results.length > 0 ? (
            <>
              <div className="dropdown-header">
                <span>
                  Knowledge Graph Matches ({pageInfo?.totalCount || results.length})
                </span>
                <span className="dropdown-meta">SPARQL Index</span>
              </div>
              <Suspense fallback={null}>
                <SearchDropdownVirtual
                  results={results}
                  activeIndex={activeIndex}
                  onSelect={handleSelect}
                  getEntityBadge={getEntityBadge}
                  hasNextPage={Boolean(pageInfo?.hasNextPage)}
                  loadingMore={loadingMore}
                  onLoadMore={handleLoadMore}
                />
              </Suspense>
            </>
          ) : (
            <div className="dropdown-presets-box">
              <div className="dropdown-header">
                <span>Suggested Semantic Entities</span>
              </div>
              <div className="preset-chips-list">
                {SUGGESTED_ENTITIES.map((p) => (
                  <button
                    key={p}
                    type="button"
                    className="sifi-preset-chip"
                    onClick={() => setKeyword(p)}
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </search>
  );
}
