import React, { useState, useEffect, useMemo } from 'react';
import '../../styles/lazyPanels.css';
import Icon from '../atoms/Icon.jsx';
import Button from '../atoms/Button.jsx';
import { fetchFloodEventsCount, fetchExportFloodEvents } from '../../services/api.js';

const AVAILABLE_FIELDS = [
  { id: 'articleId', label: 'Event ID', group: 'Core', default: true },
  { id: 'uri', label: 'Event URI', group: 'Core', default: true },
  { id: 'titleEn', label: 'Title (English)', group: 'Core', default: true },
  { id: 'titleTh', label: 'Title (Thai)', group: 'Core', default: false },
  { id: 'publishDate', label: 'Publish Date', group: 'Core', default: true },
  { id: 'url', label: 'Source Article URL', group: 'Core', default: true },
  { id: 'contentSummary', label: 'Content Summary', group: 'Core', default: false },
  { id: 'times', label: 'Normalized Times (CE / BE)', group: 'Temporal', default: true },
  { id: 'floodLocations', label: 'Inundated Locations (Names, Coords, Admin Level)', group: 'Spatial', default: true },
  { id: 'evacuationLocations', label: 'Evacuation Shelters / Safe Zones', group: 'Spatial', default: true },
  { id: 'impacts', label: 'Quantitative Impacts (Human, Structural, Hydro, Econ)', group: 'Impacts', default: true },
];

const IMPACT_CATEGORIES = [
  { id: 'ALL', label: 'All Impact Categories' },
  { id: 'HumanImpact', label: 'Human Impact (Casualties, Victims, Households)' },
  { id: 'StructuralImpact', label: 'Structural Impact (Houses, Roads, Bridges, Rai)' },
  { id: 'HydrologicalMetric', label: 'Hydrological Metric (Water Level, Rainfall, Discharge)' },
  { id: 'EconomicImpact', label: 'Economic Impact (Financial Damage, Compensation)' },
];

const LIMIT_OPTIONS = [
  { value: 10, label: 'Top 10 Records' },
  { value: 25, label: 'Top 25 Records' },
  { value: 50, label: 'Top 50 Records' },
  { value: 100, label: 'Top 100 Records' },
  { value: 500, label: 'All Matching (Up to 500)' },
];

function escapeCsvCell(val) {
  if (val === null || val === undefined) return '""';
  const str = String(val).replace(/"/g, '""');
  return `"${str}"`;
}

export default function DataExportModal({
  isOpen,
  onClose,
  provinces = [],
  defaultProvince = '',
}) {
  const [format, setFormat] = useState('csv'); // 'csv' | 'json'
  const [selectedProvince, setSelectedProvince] = useState(defaultProvince || 'ALL');
  const [impactType, setImpactType] = useState('ALL');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [limit, setLimit] = useState(50);
  const [activeTab, setActiveTab] = useState('preview'); // 'preview' | 'fields'

  const [selectedFields, setSelectedFields] = useState(() => {
    const init = {};
    AVAILABLE_FIELDS.forEach((f) => {
      init[f.id] = f.default;
    });
    return init;
  });

  const [totalCount, setTotalCount] = useState(0);
  const [loadingCount, setLoadingCount] = useState(false);
  const [previewEvents, setPreviewEvents] = useState([]);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [error, setError] = useState(null);

  // Sync default province if provided
  useEffect(() => {
    if (defaultProvince) {
      setSelectedProvince(defaultProvince);
    }
  }, [defaultProvince]);

  // Live match count & preview data fetching
  useEffect(() => {
    if (!isOpen) return;

    let isMounted = true;
    async function loadStatsAndPreview() {
      setError(null);
      setLoadingCount(true);
      setLoadingPreview(true);

      try {
        const count = await fetchFloodEventsCount({
          province: selectedProvince,
          startDate,
          endDate,
          impactType,
        });
        if (!isMounted) return;
        setTotalCount(count);

        const sample = await fetchExportFloodEvents({
          province: selectedProvince,
          startDate,
          endDate,
          impactType,
          limit: 3,
        });
        if (!isMounted) return;
        setPreviewEvents(sample);
      } catch (err) {
        if (!isMounted) return;
        console.error('Failed to update export preview:', err);
        setError(`Query error: ${err.message}`);
      } finally {
        if (isMounted) {
          setLoadingCount(false);
          setLoadingPreview(false);
        }
      }
    }

    const timer = setTimeout(loadStatsAndPreview, 250);
    return () => {
      isMounted = false;
      clearTimeout(timer);
    };
  }, [isOpen, selectedProvince, impactType, startDate, endDate]);

  if (!isOpen) return null;

  function handleFieldToggle(fieldId) {
    setSelectedFields((prev) => ({
      ...prev,
      [fieldId]: !prev[fieldId],
    }));
  }

  function handleSelectAllFields(enableAll = true) {
    const next = {};
    AVAILABLE_FIELDS.forEach((f) => {
      next[f.id] = enableAll;
    });
    setSelectedFields(next);
  }

  // Generate CSV String from events array
  function generateCsv(events) {
    const cols = [];
    if (selectedFields.articleId) cols.push({ header: 'Event ID', fn: (e) => e.articleId });
    if (selectedFields.uri) cols.push({ header: 'Event URI', fn: (e) => e.uri });
    if (selectedFields.titleEn) cols.push({ header: 'Title (EN)', fn: (e) => e.titleEn });
    if (selectedFields.titleTh) cols.push({ header: 'Title (TH)', fn: (e) => e.titleTh });
    if (selectedFields.publishDate) cols.push({ header: 'Publish Date', fn: (e) => e.publishDate });
    if (selectedFields.times) {
      cols.push({
        header: 'Normalized Times',
        fn: (e) => (e.times || []).map((t) => `${t.timeExpression} (${t.calendarSystem})`).join('; '),
      });
    }
    if (selectedFields.floodLocations) {
      cols.push({
        header: 'Flood Locations (Count)',
        fn: (e) => (e.floodLocations || []).length,
      });
      cols.push({
        header: 'Flood Locations (Names)',
        fn: (e) => (e.floodLocations || []).map((l) => l.nameEn || l.nameTh).join('; '),
      });
      cols.push({
        header: 'Flood Coordinates (Lat,Lng)',
        fn: (e) =>
          (e.floodLocations || [])
            .filter((l) => l.lat != null && l.lng != null)
            .map((l) => `${l.nameEn}: ${l.lat},${l.lng}`)
            .join(' | '),
      });
    }
    if (selectedFields.evacuationLocations) {
      cols.push({
        header: 'Evacuation Shelters (Count)',
        fn: (e) => (e.evacuationLocations || []).length,
      });
      cols.push({
        header: 'Evacuation Shelters (Names)',
        fn: (e) => (e.evacuationLocations || []).map((l) => l.nameEn || l.nameTh).join('; '),
      });
    }
    if (selectedFields.impacts) {
      cols.push({
        header: 'Total Impacts (Count)',
        fn: (e) => (e.impacts || []).length,
      });
      cols.push({
        header: 'Human Impacts',
        fn: (e) =>
          (e.impacts || [])
            .filter((i) => i.impactType === 'HumanImpact')
            .map((i) => i.rawExpression)
            .join('; '),
      });
      cols.push({
        header: 'Structural Impacts',
        fn: (e) =>
          (e.impacts || [])
            .filter((i) => i.impactType === 'StructuralImpact')
            .map((i) => i.rawExpression)
            .join('; '),
      });
      cols.push({
        header: 'Hydrological Metrics',
        fn: (e) =>
          (e.impacts || [])
            .filter((i) => i.impactType === 'HydrologicalMetric')
            .map((i) => i.rawExpression)
            .join('; '),
      });
      cols.push({
        header: 'Economic Impacts',
        fn: (e) =>
          (e.impacts || [])
            .filter((i) => i.impactType === 'EconomicImpact')
            .map((i) => i.rawExpression)
            .join('; '),
      });
      cols.push({
        header: 'All Impacts (Raw)',
        fn: (e) => (e.impacts || []).map((i) => `${i.impactType}: ${i.rawExpression}`).join('; '),
      });
    }
    if (selectedFields.contentSummary) cols.push({ header: 'Content Summary', fn: (e) => e.contentSummary });
    if (selectedFields.url) cols.push({ header: 'Source URL', fn: (e) => e.url });

    const headerLine = cols.map((c) => escapeCsvCell(c.header)).join(',');
    const rows = events.map((e) => cols.map((c) => escapeCsvCell(c.fn(e))).join(','));

    // Return with UTF-8 BOM so Excel opens Thai/diacritic characters without corruption
    return '\uFEFF' + [headerLine, ...rows].join('\r\n');
  }

  // Generate Filtered JSON from events array
  function generateJson(events) {
    const filtered = events.map((e) => {
      const obj = {};
      if (selectedFields.articleId) obj.articleId = e.articleId;
      if (selectedFields.uri) obj.uri = e.uri;
      if (selectedFields.titleEn) obj.titleEn = e.titleEn;
      if (selectedFields.titleTh) obj.titleTh = e.titleTh;
      if (selectedFields.publishDate) obj.publishDate = e.publishDate;
      if (selectedFields.url) obj.url = e.url;
      if (selectedFields.contentSummary) obj.contentSummary = e.contentSummary;
      if (selectedFields.times) obj.times = e.times;
      if (selectedFields.floodLocations) obj.floodLocations = e.floodLocations;
      if (selectedFields.evacuationLocations) obj.evacuationLocations = e.evacuationLocations;
      if (selectedFields.impacts) obj.impacts = e.impacts;
      return obj;
    });

    return '\uFEFF' + JSON.stringify(filtered, null, 2);
  }

  async function handleDownload() {
    setIsExporting(true);
    setError(null);

    try {
      // Fetch full dataset adhering to active limit and filters
      const fullEvents = await fetchExportFloodEvents({
        province: selectedProvince,
        startDate,
        endDate,
        impactType,
        limit,
      });

      if (!fullEvents || fullEvents.length === 0) {
        throw new Error('No matching records found to export with the current filters.');
      }

      const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
      const provTag = selectedProvince && selectedProvince !== 'ALL'
        ? selectedProvince.toLowerCase().replace(/[^a-z0-9]+/g, '_')
        : 'national';
      const impactTag = impactType && impactType !== 'ALL'
        ? impactType.toLowerCase()
        : 'all_impacts';
      const fileName = `sfi_flood_kg_${provTag}_${impactTag}_${dateStr}.${format}`;

      let fileContent = '';
      let mimeType = '';

      if (format === 'csv') {
        fileContent = generateCsv(fullEvents);
        mimeType = 'text/csv;charset=utf-8;';
      } else {
        fileContent = generateJson(fullEvents);
        mimeType = 'application/json;charset=utf-8;';
      }

      // Trigger client-side direct download
      const blob = new Blob([fileContent], { type: mimeType });
      const downloadUrl = window.URL.createObjectURL(blob);
      const tempLink = document.createElement('a');
      tempLink.href = downloadUrl;
      tempLink.setAttribute('download', fileName);
      document.body.appendChild(tempLink);
      tempLink.click();
      document.body.removeChild(tempLink);
      window.setTimeout(() => window.URL.revokeObjectURL(downloadUrl), 1000);
    } catch (err) {
      console.error('Download error:', err);
      setError(`Failed to generate export file: ${err.message}`);
    } finally {
      setIsExporting(false);
    }
  }

  const selectedFieldsCount = Object.values(selectedFields).filter(Boolean).length;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="export-modal-card" onClick={(e) => e.stopPropagation()}>
        {/* Modal Header */}
        <div className="modal-header-bar">
          <div className="modal-title-group">
            <Icon name="download" size={16} className="text-emerald" />
            <div>
              <span className="modal-title">Export Knowledge Graph Dataset</span>
              <span className="export-subtitle-badge">Research & Disaster Relief Edition</span>
            </div>
          </div>
          <button className="btn-icon-close" onClick={onClose} title="Close Modal">
            <Icon name="close" size={14} />
          </button>
        </div>

        {/* Modal Body */}
        <div className="export-modal-body">
          {/* Top Row: Format Selector & Live Match Counter */}
          <div className="export-config-banner">
            <div className="export-format-selector">
              <span className="export-label">Format:</span>
              <button
                type="button"
                className={`btn-format-toggle ${format === 'csv' ? 'active' : ''}`}
                onClick={() => setFormat('csv')}
              >
                <Icon name="file-text" size={13} />
                <span>CSV (Excel / GIS)</span>
              </button>
              <button
                type="button"
                className={`btn-format-toggle ${format === 'json' ? 'active' : ''}`}
                onClick={() => setFormat('json')}
              >
                <span className="format-code-bracket">&#123;&nbsp;&#125;</span>
                <span>JSON (Linked Data)</span>
              </button>
            </div>

            <div className="export-live-counter">
              <span className="counter-label">Matching Events:</span>
              {loadingCount ? (
                <span className="counter-badge loading">
                  <Icon name="spinner" size={11} /> Calculating...
                </span>
              ) : (
                <span className="counter-badge success">
                  <strong>{totalCount}</strong> Events Found
                </span>
              )}
            </div>
          </div>

          {/* Filter Grid */}
          <div className="export-filters-grid">
            {/* Filter 1: Province */}
            <div className="export-filter-item">
              <label className="export-filter-label">
                <Icon name="hazard-dot" size={10} /> Spatial Scope / Province:
              </label>
              <select
                className="export-select"
                value={selectedProvince}
                onChange={(e) => setSelectedProvince(e.target.value)}
              >
                <option value="ALL">All Provinces (National Scale)</option>
                {provinces.map((p) => (
                  <option key={p.id || p.nameEn} value={p.nameEn}>
                    {p.nameEn} {p.eventCount ? `(${p.eventCount} events)` : ''}
                  </option>
                ))}
              </select>
            </div>

            {/* Filter 2: Impact Type */}
            <div className="export-filter-item">
              <label className="export-filter-label">
                <Icon name="filter" size={11} /> Impact Classification:
              </label>
              <select
                className="export-select"
                value={impactType}
                onChange={(e) => setImpactType(e.target.value)}
              >
                {IMPACT_CATEGORIES.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Filter 3: Date Range */}
            <div className="export-filter-item">
              <label className="export-filter-label">From Date (Publish / Normalized):</label>
              <input
                type="date"
                className="export-input-date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
              />
            </div>

            <div className="export-filter-item">
              <label className="export-filter-label">To Date:</label>
              <div className="date-input-group">
                <input
                  type="date"
                  className="export-input-date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                />
                {(startDate || endDate) && (
                  <button
                    type="button"
                    className="btn-clear-date"
                    onClick={() => {
                      setStartDate('');
                      setEndDate('');
                    }}
                    title="Clear Date Filters"
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>

            {/* Filter 4: Record Limit */}
            <div className="export-filter-item full-width">
              <label className="export-filter-label">Export Record Limit:</label>
              <div className="limit-buttons-group">
                {LIMIT_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    className={`btn-limit-pill ${limit === opt.value ? 'active' : ''}`}
                    onClick={() => setLimit(opt.value)}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Section: Tabs for Field Selector vs Live Data Preview */}
          <div className="export-tabs-container">
            <div className="export-tabs-header">
              <button
                type="button"
                className={`export-tab-btn ${activeTab === 'preview' ? 'active' : ''}`}
                onClick={() => setActiveTab('preview')}
              >
                <Icon name="file-text" size={12} />
                <span>Live Data Preview ({previewEvents.length} samples)</span>
              </button>
              <button
                type="button"
                className={`export-tab-btn ${activeTab === 'fields' ? 'active' : ''}`}
                onClick={() => setActiveTab('fields')}
              >
                <Icon name="check" size={12} />
                <span>Field Selection ({selectedFieldsCount} active)</span>
              </button>
            </div>

            {/* Tab 1: Live Preview */}
            {activeTab === 'preview' && (
              <div className="export-preview-pane">
                {loadingPreview ? (
                  <div className="preview-loading-state">
                    <Icon name="spinner" size={18} />
                    <span>Querying Knowledge Graph for live sample...</span>
                  </div>
                ) : previewEvents.length === 0 ? (
                  <div className="preview-empty-state">
                    <span>No records match the current filter criteria. Adjust your spatial or impact filter above.</span>
                  </div>
                ) : format === 'csv' ? (
                  <div className="preview-table-wrapper">
                    <table className="export-preview-table">
                      <thead>
                        <tr>
                          {selectedFields.articleId && <th>Event ID</th>}
                          {selectedFields.publishDate && <th>Date</th>}
                          {selectedFields.titleEn && <th>Title (EN)</th>}
                          {selectedFields.floodLocations && <th>Locations</th>}
                          {selectedFields.impacts && <th>Impacts</th>}
                        </tr>
                      </thead>
                      <tbody>
                        {previewEvents.map((evt) => (
                          <tr key={evt.id || evt.articleId}>
                            {selectedFields.articleId && (
                              <td className="cell-id">#{evt.articleId}</td>
                            )}
                            {selectedFields.publishDate && (
                              <td className="cell-date">{evt.publishDate || '—'}</td>
                            )}
                            {selectedFields.titleEn && (
                              <td className="cell-title">{evt.titleEn || evt.title}</td>
                            )}
                            {selectedFields.floodLocations && (
                              <td className="cell-locations">
                                {(evt.floodLocations || []).slice(0, 2).map((l) => l.nameEn).join(', ') || '—'}
                                {(evt.floodLocations || []).length > 2 && ` +${(evt.floodLocations || []).length - 2} more`}
                              </td>
                            )}
                            {selectedFields.impacts && (
                              <td className="cell-impacts">
                                {(evt.impacts || []).slice(0, 2).map((i) => i.rawExpression).join(', ') || '—'}
                                {(evt.impacts || []).length > 2 && ` +${(evt.impacts || []).length - 2} more`}
                              </td>
                            )}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <pre className="preview-json-code">
                    {previewEvents.slice(0, 1).map((e) => {
                      const sample = {};
                      if (selectedFields.articleId) sample.articleId = e.articleId;
                      if (selectedFields.uri) sample.uri = e.uri;
                      if (selectedFields.titleEn) sample.titleEn = e.titleEn;
                      if (selectedFields.publishDate) sample.publishDate = e.publishDate;
                      if (selectedFields.floodLocations) sample.floodLocations = e.floodLocations?.slice(0, 2);
                      if (selectedFields.impacts) sample.impacts = e.impacts?.slice(0, 2);
                      return JSON.stringify(sample, null, 2);
                    })}
                  </pre>
                )}
              </div>
            )}

            {/* Tab 2: Field Selector */}
            {activeTab === 'fields' && (
              <div className="export-fields-pane">
                <div className="fields-control-bar">
                  <span>Toggle attributes to include in the exported file:</span>
                  <div className="fields-btn-group">
                    <button type="button" onClick={() => handleSelectAllFields(true)}>
                      Select All
                    </button>
                    <button type="button" onClick={() => handleSelectAllFields(false)}>
                      Deselect All
                    </button>
                  </div>
                </div>

                <div className="fields-checkbox-grid">
                  {AVAILABLE_FIELDS.map((field) => (
                    <label key={field.id} className="field-checkbox-item">
                      <input
                        type="checkbox"
                        checked={Boolean(selectedFields[field.id])}
                        onChange={() => handleFieldToggle(field.id)}
                      />
                      <span className="field-custom-box"></span>
                      <span className="field-label-text">
                        <strong>{field.label}</strong>
                        <small className="field-group-tag">{field.group}</small>
                      </span>
                    </label>
                  ))}
                </div>
              </div>
            )}
          </div>

          {error && <div className="export-error-notice">{error}</div>}
        </div>

        {/* Modal Footer */}
        <div className="export-modal-footer">
          <div className="export-footer-meta">
            <span className="meta-text">
              Target: <strong>{format.toUpperCase()}</strong> | Limit:{' '}
              <strong>{Math.min(limit, totalCount || limit)} records</strong> | Fields:{' '}
              <strong>{selectedFieldsCount}</strong>
            </span>
          </div>

          <div className="export-footer-actions">
            <Button variant="ghost" onClick={onClose} disabled={isExporting}>
              Cancel
            </Button>
            <button
              type="button"
              className="btn-download-action"
              onClick={handleDownload}
              disabled={isExporting || totalCount === 0}
            >
              {isExporting ? (
                <>
                  <Icon name="spinner" size={14} />
                  <span>Preparing Dataset...</span>
                </>
              ) : (
                <>
                  <Icon name="download" size={14} />
                  <span>
                    Download {format.toUpperCase()} (
                    {totalCount > 0 ? Math.min(limit, totalCount) : 0} Records)
                  </span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
