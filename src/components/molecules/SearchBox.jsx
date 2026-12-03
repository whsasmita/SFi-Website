import React, { useState, useEffect, useRef } from 'react';
import { FiSearch, FiX, FiArrowLeft, FiLoader } from 'react-icons/fi';
import Badge from '../atoms/Badge.jsx';
import { searchKnowledgeGraph } from '../../services/api.js';
import { useBreakpoint } from '../../hooks/useBreakpoint.js';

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
 * Connects directly to SPARQL Semantic Search on GraphDB without altering query logic.
 * - Desktop / Tablet: Inline glass search input in the floating header.
 * - Mobile (< 640px): Compact 44x44px icon button that expands into a full-width search bar.
 *
 * @param {Object} props
 * @param {Function} props.onSelectEntity
 * @param {boolean} [props.externalExpanded]
 * @param {Function} [props.onExpandedChange]
 * @param {React.RefObject} [props.inputRef]
 */
export default function SearchBox({
  onSelectEntity,
  externalExpanded,
  onExpandedChange,
  inputRef: externalInputRef,
}) {
  const { isMobile } = useBreakpoint();
  const [keyword, setKeyword] = useState('');
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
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

  // Close dropdown on outside click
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

  // Auto-focus input when mobile search expands
  useEffect(() => {
    if (isMobile && isMobileExpanded) {
      requestAnimationFrame(() => {
        mergedInputRef.current?.focus();
        setIsOpen(true);
      });
    }
  }, [isMobile, isMobileExpanded]);

  // Debounced SPARQL Search (unchanged query logic)
  useEffect(() => {
    if (!keyword.trim() || keyword.trim().length < 2) {
      setResults([]);
      setActiveIndex(-1);
      setLoading(false);
      return undefined;
    }

    setLoading(true);
    const handler = setTimeout(async () => {
      try {
        const data = await searchKnowledgeGraph(keyword.trim(), 10);
        setResults(data);
        setActiveIndex(-1);
        setIsOpen(true);
      } catch (err) {
        console.error('SPARQL Search Error:', err);
      } finally {
        setLoading(false);
      }
    }, 280);

    return () => clearTimeout(handler);
  }, [keyword]);

  const handleClear = () => {
    setKeyword('');
    setResults([]);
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

  // Mobile collapsed icon button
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
    <div
      className={`sifi-search-box ${isMobile && isMobileExpanded ? 'mobile-expanded' : ''}`}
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
          <FiSearch className="sifi-search-leading-icon" size={16} aria-hidden="true" />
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
                <span>Knowledge Graph Matches ({results.length})</span>
                <span className="dropdown-meta">SPARQL Index</span>
              </div>
              <div className="dropdown-items-list">
                {results.map((item, idx) => (
                  <button
                    key={`${item.id}-${idx}`}
                    type="button"
                    role="option"
                    aria-selected={activeIndex === idx}
                    className={`sifi-search-result-btn ${activeIndex === idx ? 'is-focused' : ''}`}
                    onClick={() => handleSelect(item)}
                  >
                    <div className="result-main-info">
                      <div className="result-title-row">
                        <span className="result-name-en">{item.nameEn}</span>
                        {item.nameTh && <span className="result-name-th">{item.nameTh}</span>}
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
                    <div className="result-badge-col">{getEntityBadge(item.type)}</div>
                  </button>
                ))}
              </div>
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
    </div>
  );
}
