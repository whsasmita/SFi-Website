import React, { useState, useEffect } from 'react';
import '../../styles/lazyPanels.css';
import Button from '../atoms/Button.jsx';
import Icon from '../atoms/Icon.jsx';
import { PRESET_SPARQL_QUERIES } from '../../config/constants.js';
import { executeCustomSparql } from '../../services/api.js';

/**
 * SparqlInspectorModal Organism Component
 * Live SPARQL Query Console & GraphDB Inspector
 * @param {Object} props
 * @param {boolean} props.isOpen
 * @param {Function} props.onClose
 * @param {string} [props.initialQuery]
 */
export default function SparqlInspectorModal({
  isOpen,
  onClose,
  initialQuery,
}) {
  const [sparqlQuery, setSparqlQuery] = useState(PRESET_SPARQL_QUERIES[0].sparql);
  const [selectedPresetId, setSelectedPresetId] = useState(PRESET_SPARQL_QUERIES[0].id);
  const [resultData, setResultData] = useState(null);
  const [executing, setExecuting] = useState(false);
  const [error, setError] = useState(null);
  const [copied, setCopied] = useState(false);

  // Sync initial query if provided from parent (e.g. from search result or drilldown)
  useEffect(() => {
    if (initialQuery) {
      setSparqlQuery(initialQuery);
      setSelectedPresetId(null);
    }
  }, [initialQuery]);

  // Execute query on open if no result yet
  useEffect(() => {
    if (isOpen && !resultData && !executing) {
      handleExecuteQuery(sparqlQuery);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  async function handleExecuteQuery(queryToRun) {
    const q = queryToRun || sparqlQuery;
    if (!q.trim()) return;

    setExecuting(true);
    setError(null);

    try {
      const res = await executeCustomSparql(q);
      setResultData(res);
    } catch (err) {
      console.error('SPARQL Execution failed:', err);
      setError(err.message);
      setResultData(null);
    } finally {
      setExecuting(false);
    }
  }

  function handleSelectPreset(preset) {
    setSelectedPresetId(preset.id);
    setSparqlQuery(preset.sparql);
    handleExecuteQuery(preset.sparql);
  }

  function handleCopy() {
    navigator.clipboard.writeText(sparqlQuery);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="sparql-modal-card" onClick={(e) => e.stopPropagation()}>
        {/* Modal Header */}
        <div className="modal-header-bar">
          <div className="modal-title-group">
            <div className="sparql-badge">SPARQL 1.1</div>
            <span className="modal-title">GraphDB Knowledge Graph Query Inspector</span>
          </div>
          <button className="modal-close-btn" onClick={onClose} title="Close Inspector">
            &times;
          </button>
        </div>

        {/* Modal Body */}
        <div className="modal-body-scroll">
          {/* Preset Queries Toolbar */}
          <div className="preset-toolbar">
            <span className="preset-label">Query Templates:</span>
            <div className="preset-buttons">
              {PRESET_SPARQL_QUERIES.map((preset) => (
                <button
                  key={preset.id}
                  className={`preset-query-btn ${selectedPresetId === preset.id ? 'active' : ''}`}
                  onClick={() => handleSelectPreset(preset)}
                >
                  {preset.title}
                </button>
              ))}
            </div>
          </div>

          {/* SPARQL Query Editor */}
          <div className="sparql-editor-container">
            <div className="editor-top-bar">
              <span className="editor-lang-tag">GRAPHDB REPOSITORY : flood-events-db</span>
              <div className="editor-actions">
                <button className="btn-editor-action" onClick={handleCopy}>
                  {copied ? '✓ Copied' : 'Copy Query'}
                </button>
                <button
                  className="btn-execute-query"
                  onClick={() => handleExecuteQuery()}
                  disabled={executing}
                >
                  {executing ? (
                    <>
                      <Icon name="spinner" size={11} /> Running...
                    </>
                  ) : (
                    '▶ Run SPARQL'
                  )}
                </button>
              </div>
            </div>
            <textarea
              className="sparql-textarea"
              value={sparqlQuery}
              onChange={(e) => {
                setSparqlQuery(e.target.value);
                setSelectedPresetId(null);
              }}
              rows={9}
              spellCheck="false"
            />
          </div>

          {/* Execution Status Bar */}
          {resultData && (
            <div className="query-meta-bar">
              <div className="meta-pill success">● 200 OK</div>
              <div className="meta-pill">Latency: <strong>{resultData.executionTimeMs} ms</strong></div>
              <div className="meta-pill">Bindings: <strong>{resultData.totalResults} rows</strong></div>
            </div>
          )}

          {/* Error Message */}
          {error && (
            <div className="query-error-box">
              <strong>SPARQL Error:</strong> {error}
            </div>
          )}

          {/* Results Table */}
          {resultData && resultData.rows && resultData.rows.length > 0 && (
            <div className="sparql-results-wrapper">
              <table className="sparql-table">
                <thead>
                  <tr>
                    {resultData.headers.map((h) => (
                      <th key={h}>?{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {resultData.rows.map((rowStr, idx) => {
                    const parsed = JSON.parse(rowStr);
                    return (
                      <tr key={idx}>
                        {resultData.headers.map((h) => {
                          const val = parsed[h] || '';
                          const isUri = typeof val === 'string' && val.startsWith('http');
                          return (
                            <td key={h} title={val}>
                              {isUri ? (
                                <span className="uri-cell">&lt;{val.split('/').pop() || val}&gt;</span>
                              ) : (
                                val
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
