import React, { useState, useEffect, useRef } from 'react';
import Input from '../atoms/Input.jsx';
import Badge from '../atoms/Badge.jsx';
import Icon from '../atoms/Icon.jsx';
import { searchKnowledgeGraph } from '../../services/api.js';

/**
 * SearchBar Molecule Component
 * Connects directly to SPARQL Semantic Search on GraphDB
 * @param {Object} props
 * @param {Function} props.onSelectEntity
 */
export default function SearchBar({ onSelectEntity }) {
  const [keyword, setKeyword] = useState('');
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef(null);

  // Close dropdown on outside click
  useEffect(() => {
    function handleClickOutside(e) {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Debounced SPARQL Search
  useEffect(() => {
    if (!keyword.trim() || keyword.trim().length < 2) {
      setResults([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    const handler = setTimeout(async () => {
      try {
        const data = await searchKnowledgeGraph(keyword.trim(), 10);
        setResults(data);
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
    setIsOpen(false);
  };

  const handleSelect = (item) => {
    setIsOpen(false);
    onSelectEntity(item);
  };

  const handlePresetClick = (preset) => {
    setKeyword(preset);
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

  return (
    <div className="gis-search-container" ref={containerRef}>
      <div className="search-input-wrapper">
        <svg
          className="search-icon"
          width="13"
          height="13"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <circle cx="11" cy="11" r="8"></circle>
          <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
        </svg>

        <Input
          value={keyword}
          onChange={(e) => setKeyword(e.target.value)}
          onFocus={() => {
            if (results.length > 0 || keyword.length === 0) setIsOpen(true);
          }}
          placeholder="Search Knowledge Graph (e.g. 'Hat Yai', 'Chiang Rai', 'Ayutthaya')..."
          className="search-input-field"
        />

        {loading && <Icon name="spinner" size={12} className="search-spinner" />}

        {keyword && (
          <button className="search-clear-btn" onClick={handleClear} title="Clear search">
            &times;
          </button>
        )}
      </div>

      {/* Autocomplete Dropdown */}
      {isOpen && (
        <div className="search-dropdown-menu">
          {results.length > 0 ? (
            <>
              <div className="dropdown-header">
                <span>Knowledge Graph Matches ({results.length})</span>
                <span className="dropdown-meta">SPARQL Regex Index</span>
              </div>
              <div className="dropdown-items-list">
                {results.map((item, idx) => (
                  <div
                    key={`${item.id}-${idx}`}
                    className="search-result-row"
                    onClick={() => handleSelect(item)}
                  >
                    <div className="result-main-info">
                      <div className="result-title-row">
                        <span className="result-name-en">{item.nameEn}</span>
                        {item.nameTh && <span className="result-name-th">{item.nameTh}</span>}
                      </div>
                      <div className="result-sub-info">
                        {item.provinceName && <span>in {item.provinceName}</span>}
                        {item.lat && item.lng && (
                          <span className="result-coords">
                            [{item.lat.toFixed(3)}, {item.lng.toFixed(3)}]
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="result-badge-col">
                      {getEntityBadge(item.type)}
                    </div>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <div className="dropdown-presets-box">
              <div className="dropdown-header">
                <span>Suggested Semantic Entities</span>
              </div>
              <div className="preset-chips-list">
                {['Chiang Rai', 'Hat Yai', 'Songkhla', 'Phra Nakhon Si Ayutthaya', 'Ubon Ratchathani', 'Nan'].map((p) => (
                  <button
                    key={p}
                    className="preset-chip"
                    onClick={() => handlePresetClick(p)}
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
