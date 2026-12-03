import React, { useState, useEffect, useMemo, useRef, useId } from 'react';
import {
  FiX,
  FiMaximize2,
  FiMinimize2,
  FiMinus,
  FiExternalLink,
  FiCopy,
  FiCheck,
  FiMove,
} from 'react-icons/fi';
import { fetchVisualGraph } from '../../services/api.js';
import { formatImpactContext } from '../../utils/impactFormatter.js';
import { useBreakpoint } from '../../hooks/useBreakpoint.js';

/**
 * KGDetailPanel Component
 * Responsive Knowledge Graph Semantic Flow, Triples Matrix, RDF Turtle, and SPARQL viewer.
 * - Mobile (< 640px): Full-screen modal with prominent 44x44px close button & horizontal tab scroll.
 * - Tablet / Desktop (>= 640px): Draggable & Resizable Picture-in-Picture (PiP) floating panel
 *   with Minimize-to-pill and Maximize modes.
 * Preserves 100% of existing RDF/SPARQL generation & fetchVisualGraph logic.
 */
export default function KGDetailPanel({
  isOpen,
  onClose,
  event,
  activeSite,
  provinceName,
}) {
  const { isMobile } = useBreakpoint();
  const titleId = useId();

  const [windowMode, setWindowMode] = useState('pip'); // 'pip' | 'maximized' | 'minimized'
  const [activeTab, setActiveTab] = useState('flow'); // 'flow' | 'triples' | 'turtle' | 'sparql'
  const [graphData, setGraphData] = useState({ nodes: [], edges: [] });
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);

  // Draggable & Resizable PiP state (Desktop/Tablet)
  const [pipRect, setPipRect] = useState({
    x: null,
    y: null,
    width: 500,
    height: 520,
  });
  const dragRef = useRef(null);
  const resizeRef = useRef(null);
  const panelRef = useRef(null);

  // Reset mode when a new event is opened
  useEffect(() => {
    if (isOpen && event?.articleId) {
      setWindowMode('pip');
      loadGraphData();
    }
  }, [isOpen, event?.articleId]);

  // Escape key closes full-screen / maximized or panel
  useEffect(() => {
    if (!isOpen) return undefined;
    function onKeyDown(e) {
      if (e.key === 'Escape') {
        if (!isMobile && windowMode === 'maximized') {
          setWindowMode('pip');
        } else {
          onClose?.();
        }
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, isMobile, windowMode, onClose]);

  async function loadGraphData() {
    if (!event?.articleId) return;
    try {
      setLoading(true);
      const data = await fetchVisualGraph({
        eventId: event.articleId,
        province: provinceName,
        limit: 50,
      });
      setGraphData(data);
    } catch (err) {
      console.warn('Could not fetch visual graph data:', err);
    } finally {
      setLoading(false);
    }
  }

  // Generate structured RDF Triplets list (unchanged logic)
  const structuredTriples = useMemo(() => {
    if (!event) return [];
    const list = [];
    const eventSubject = `res:event_${event.articleId}`;
    const fLocs = event.floodLocations || [];
    const eLocs = event.evacuationLocations || [];
    const imps = event.impacts || [];

    list.push({
      s: eventSubject,
      p: 'rdf:type',
      o: 'flood:FloodEvent',
      category: 'ClassAssertion',
    });
    if (event.titleEn || event.title) {
      list.push({
        s: eventSubject,
        p: 'rdfs:label',
        o: `"${event.titleEn || event.title}"@en`,
        category: 'DatatypeProperty',
      });
    }
    if (event.publishDate) {
      list.push({
        s: eventSubject,
        p: 'flood:publishDate',
        o: `"${event.publishDate}"^^xsd:string`,
        category: 'DatatypeProperty',
      });
    }
    if (event.url) {
      list.push({
        s: eventSubject,
        p: 'flood:url',
        o: `<${event.url}>`,
        category: 'DatatypeProperty',
      });
    }

    fLocs.forEach((loc, idx) => {
      const locSubj = `res:${loc.id || `loc_flood_${idx}`}`;
      list.push({
        s: eventSubject,
        p: 'flood:hasLocation_Flood',
        o: locSubj,
        category: 'ObjectProperty',
      });
      list.push({
        s: locSubj,
        p: 'rdf:type',
        o: 'flood:InundatedArea',
        category: 'ClassAssertion',
      });
      list.push({
        s: locSubj,
        p: 'rdfs:label',
        o: `"${loc.nameEn || 'Inundated Site'}"`,
        category: 'DatatypeProperty',
      });
      if (loc.lat && loc.lng) {
        list.push({
          s: locSubj,
          p: 'geo:lat',
          o: `${loc.lat}`,
          category: 'DatatypeProperty',
        });
        list.push({
          s: locSubj,
          p: 'geo:long',
          o: `${loc.lng}`,
          category: 'DatatypeProperty',
        });
      }
      if (provinceName) {
        list.push({
          s: locSubj,
          p: 'flood:hasParentLocation',
          o: `res:prov_${provinceName.toLowerCase().replace(/\W+/g, '_')}`,
          category: 'ObjectProperty',
        });
      }
    });

    eLocs.forEach((loc, idx) => {
      const evacSubj = `res:${loc.id || `loc_evac_${idx}`}`;
      list.push({
        s: eventSubject,
        p: 'flood:hasLocation_Evacuation',
        o: evacSubj,
        category: 'ObjectProperty',
      });
      list.push({
        s: evacSubj,
        p: 'rdf:type',
        o: 'flood:EvacuationCenter',
        category: 'ClassAssertion',
      });
      list.push({
        s: evacSubj,
        p: 'rdfs:label',
        o: `"${loc.nameEn || 'Evacuation Center'}"`,
        category: 'DatatypeProperty',
      });
      if (provinceName) {
        list.push({
          s: evacSubj,
          p: 'flood:hasParentLocation',
          o: `res:prov_${provinceName.toLowerCase().replace(/\W+/g, '_')}`,
          category: 'ObjectProperty',
        });
      }
    });

    imps.forEach((imp, idx) => {
      const impSubj = `res:impact_${event.articleId}_${idx + 1}`;
      list.push({
        s: eventSubject,
        p: 'flood:hasImpact',
        o: impSubj,
        category: 'ObjectProperty',
      });
      list.push({
        s: impSubj,
        p: 'rdf:type',
        o: `flood:${imp.impactType || 'ImpactEntity'}`,
        category: 'ClassAssertion',
      });
      list.push({
        s: impSubj,
        p: 'flood:isImpactOf',
        o: eventSubject,
        category: 'ObjectProperty',
      });

      if (imp.rawExpression) {
        list.push({
          s: impSubj,
          p: 'flood:rawImpactExpression',
          o: `"${imp.rawExpression}"`,
          category: 'DatatypeProperty',
        });
      }
      if (imp.quantityValue !== undefined && imp.quantityValue !== null) {
        list.push({
          s: impSubj,
          p: 'flood:quantityValue',
          o: `${imp.quantityValue}`,
          category: 'DatatypeProperty',
        });
      }
    });

    return list;
  }, [event, provinceName]);

  if (!isOpen || !event) return null;

  const floodLocs = event.floodLocations || [];
  const evacLocs = event.evacuationLocations || [];
  const impacts = event.impacts || [];

  // RDF Turtle serialization (unchanged logic)
  const turtleTriples = `@prefix flood: <http://example.org/ontology/flood#> .
@prefix res:   <http://example.org/resource/> .
@prefix rdfs:  <http://www.w3.org/2000/01/rdf-schema#> .
@prefix geo:   <http://www.w3.org/2003/01/geo/wgs84_pos#> .
@prefix xsd:   <http://www.w3.org/2001/XMLSchema#> .

# 1. Flood Event Entity
res:event_${event.articleId} a flood:FloodEvent ;
    flood:articleId ${event.articleId} ;
    rdfs:label "${(event.titleEn || event.title || '').replace(/"/g, '\\"')}"@en ;
${event.titleTh ? `    flood:titleTh "${event.titleTh.replace(/"/g, '\\"')}"@th ;\n` : ''}${event.publishDate ? `    flood:publishDate "${event.publishDate}"^^xsd:string ;\n` : ''}${event.url ? `    flood:url "${event.url}"^^xsd:anyURI ;\n` : ''}${floodLocs.map((loc, idx) => `    flood:hasLocation_Flood res:${loc.id || `loc_flood_${idx}`} ;`).join('\n')}${evacLocs.length ? '\n' + evacLocs.map((loc, idx) => `    flood:hasLocation_Evacuation res:${loc.id || `loc_evac_${idx}`} ;`).join('\n') : ''}${impacts.length ? '\n' + impacts.map((imp, idx) => `    flood:hasImpact res:impact_${event.articleId}_${idx} ;`).join('\n') : ''}
    .

# 2. Inundated Flood Locations (flood:hasLocation_Flood)
${floodLocs.map((loc, idx) => `res:${loc.id || `loc_flood_${idx}`} a flood:Location, flood:InundatedArea ;
    rdfs:label "${(loc.nameEn || 'Inundated Site').replace(/"/g, '\\"')}" ;
${loc.nameTh ? `    flood:nameTh "${loc.nameTh.replace(/"/g, '\\"')}" ;\n` : ''}${loc.adminLevel ? `    flood:adminLevel ${loc.adminLevel} ;\n` : ''}${loc.lat ? `    geo:lat ${loc.lat} ;\n` : ''}${loc.lng ? `    geo:long ${loc.lng} ;\n` : ''}    flood:hasParentLocation res:loc_${(provinceName || 'province').toLowerCase().replace(/\W+/g, '_')} .`).join('\n\n')}

${evacLocs.length ? `# 3. Evacuation Shelter Hubs (flood:hasLocation_Evacuation)\n` + evacLocs.map((loc, idx) => `res:${loc.id || `loc_evac_${idx}`} a flood:Location, flood:EvacuationCenter ;
    rdfs:label "${(loc.nameEn || 'Evacuation Center').replace(/"/g, '\\"')}" ;
${loc.nameTh ? `    flood:nameTh "${loc.nameTh.replace(/"/g, '\\"')}" ;\n` : ''}${loc.adminLevel ? `    flood:adminLevel ${loc.adminLevel} ;\n` : ''}${loc.lat ? `    geo:lat ${loc.lat} ;\n` : ''}${loc.lng ? `    geo:long ${loc.lng} ;\n` : ''}    flood:hasParentLocation res:loc_${(provinceName || 'province').toLowerCase().replace(/\W+/g, '_')} .`).join('\n\n') : ''}

${impacts.length ? `# 4. Quantified Disaster Impacts (flood:hasImpact)\n` + impacts.map((imp, idx) => `res:impact_${event.articleId}_${idx + 1} a flood:${imp.impactType || 'ImpactEntity'} ;
    rdfs:label "${(imp.impactType || 'Impact')}: ${(imp.rawExpression || '').replace(/"/g, '\\"')}" ;
    flood:rawImpactExpression "${(imp.rawExpression || '').replace(/"/g, '\\"')}" ;
    flood:impactType "${imp.impactType || 'GeneralImpact'}" ;${imp.quantityValue !== undefined && imp.quantityValue !== null ? `\n    flood:quantityValue ${imp.quantityValue} ;` : ''}
    flood:isImpactOf res:event_${event.articleId} .`).join('\n\n') : ''}
`;

  const sparqlQuery = `PREFIX flood: <http://example.org/ontology/flood#>
PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#>
PREFIX geo: <http://www.w3.org/2003/01/geo/wgs84_pos#>

SELECT ?event ?rel ?target ?targetLabel ?lat ?lng ?impactType ?impactExpr
WHERE {
  BIND(<http://example.org/resource/event_${event.articleId}> AS ?event)
  
  OPTIONAL {
    ?event flood:hasLocation_Flood ?target .
    ?target rdfs:label ?targetLabel .
    OPTIONAL { ?target geo:lat ?lat ; geo:long ?lng . }
    BIND("FLOOD_SITE" AS ?rel)
  }
  UNION
  OPTIONAL {
    ?event flood:hasLocation_Evacuation ?target .
    ?target rdfs:label ?targetLabel .
    OPTIONAL { ?target geo:lat ?lat ; geo:long ?lng . }
    BIND("EVACUATION_HUB" AS ?rel)
  }
  UNION
  OPTIONAL {
    ?event flood:hasImpact ?target .
    ?target a ?impactType ;
            flood:rawImpactExpression ?impactExpr .
    BIND("DISASTER_IMPACT" AS ?rel)
  }
}`;

  function handleCopy(text) {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  // --- Desktop Pointer Drag Handler ---
  const handleHeaderPointerDown = (e) => {
    if (isMobile || windowMode !== 'pip') return;
    if (e.target.closest('button, a')) return;

    const panelEl = panelRef.current;
    if (!panelEl) return;
    const rect = panelEl.getBoundingClientRect();

    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      originX: rect.left,
      originY: rect.top,
    };

    const onMove = (ev) => {
      if (!dragRef.current) return;
      const dx = ev.clientX - dragRef.current.startX;
      const dy = ev.clientY - dragRef.current.startY;
      const maxX = Math.max(8, window.innerWidth - rect.width - 8);
      const maxY = Math.max(58, window.innerHeight - 90);
      setPipRect((prev) => ({
        ...prev,
        x: Math.min(Math.max(8, dragRef.current.originX + dx), maxX),
        y: Math.min(Math.max(58, dragRef.current.originY + dy), maxY),
      }));
    };

    const onUp = () => {
      dragRef.current = null;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  // --- Desktop Pointer Resize Handler ---
  const handleResizePointerDown = (e) => {
    if (isMobile || windowMode !== 'pip') return;
    e.preventDefault();
    e.stopPropagation();

    const panelEl = panelRef.current;
    if (!panelEl) return;
    const rect = panelEl.getBoundingClientRect();

    resizeRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      startW: rect.width,
      startH: rect.height,
      originX: rect.left,
      originY: rect.top,
    };

    const onMove = (ev) => {
      if (!resizeRef.current) return;
      const dw = ev.clientX - resizeRef.current.startX;
      const dh = ev.clientY - resizeRef.current.startY;
      const nextW = Math.min(
        Math.max(360, resizeRef.current.startW + dw),
        window.innerWidth - 24
      );
      const nextH = Math.min(
        Math.max(320, resizeRef.current.startH + dh),
        window.innerHeight - 80
      );
      setPipRect({
        x: resizeRef.current.originX,
        y: resizeRef.current.originY,
        width: nextW,
        height: nextH,
      });
    };

    const onUp = () => {
      resizeRef.current = null;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  // Minimized pill (desktop/tablet only)
  if (!isMobile && windowMode === 'minimized') {
    return (
      <div className="sifi-kg-minimized-pill" role="region" aria-label="Minimized Knowledge Graph panel">
        <button
          type="button"
          className="sifi-kg-pill-restore"
          onClick={() => setWindowMode('pip')}
        >
          <span className="kg-pip-pill-label">KG #{event.articleId}</span>
          <span className="kg-pip-pill-title">{event.titleEn || event.title}</span>
        </button>
        <button
          type="button"
          className="sifi-icon-close-btn"
          onClick={onClose}
          aria-label="Close Knowledge Graph panel"
        >
          <FiX size={16} />
        </button>
      </div>
    );
  }

  const isFullModal = isMobile || windowMode === 'maximized';

  const pipStyle =
    !isFullModal
      ? {
          width: `${pipRect.width}px`,
          height: `${pipRect.height}px`,
          ...(pipRect.x !== null && pipRect.y !== null
            ? { left: `${pipRect.x}px`, top: `${pipRect.y}px`, right: 'auto', bottom: 'auto' }
            : {}),
        }
      : undefined;

  return (
    <>
      {isFullModal && (
        <div
          className="sifi-kg-backdrop"
          onClick={() => (isMobile ? onClose?.() : setWindowMode('pip'))}
          aria-hidden="true"
        />
      )}

      <section
        ref={panelRef}
        className={`sifi-kg-panel ${isMobile ? 'is-mobile-fullscreen' : isFullModal ? 'is-maximized' : 'is-pip'}`}
        style={pipStyle}
        role="dialog"
        aria-modal={isFullModal ? 'true' : 'false'}
        aria-labelledby={titleId}
      >
        {/* Top Window Header (Draggable on Desktop PiP) */}
        <div
          className="sifi-kg-window-bar"
          onPointerDown={handleHeaderPointerDown}
        >
          <div className="sifi-kg-window-title-wrap">
            {!isFullModal && (
              <FiMove
                size={14}
                className="sifi-kg-drag-hint"
                aria-hidden="true"
                title="Drag to reposition"
              />
            )}
            <span className="kg-modal-badge">
              {isMobile ? 'KNOWLEDGE GRAPH' : isFullModal ? 'KG • FULL VIEW' : 'KG • PiP'}
            </span>
            <h2 id={titleId} className="sifi-kg-window-heading">
              Event #{event.articleId}
            </h2>
            {loading && <span className="sifi-kg-sync-tag">Syncing...</span>}
          </div>

          <div className="sifi-kg-window-controls">
            {!isMobile && (
              <>
                <button
                  type="button"
                  className="sifi-icon-close-btn"
                  onClick={() => setWindowMode('minimized')}
                  aria-label="Minimize Knowledge Graph panel"
                  title="Minimize to pill"
                >
                  <FiMinus size={16} />
                </button>
                <button
                  type="button"
                  className="sifi-icon-close-btn"
                  onClick={() =>
                    setWindowMode((m) => (m === 'maximized' ? 'pip' : 'maximized'))
                  }
                  aria-label={
                    windowMode === 'maximized' ? 'Restore PiP size' : 'Maximize panel'
                  }
                  title={windowMode === 'maximized' ? 'Restore PiP' : 'Maximize'}
                >
                  {windowMode === 'maximized' ? (
                    <FiMinimize2 size={15} />
                  ) : (
                    <FiMaximize2 size={15} />
                  )}
                </button>
              </>
            )}

            <button
              type="button"
              className="sifi-icon-close-btn close-danger"
              onClick={onClose}
              aria-label="Close Knowledge Graph panel"
              title="Close"
            >
              <FiX size={19} />
            </button>
          </div>
        </div>

        {/* Event Metadata Summary */}
        <div className="kg-event-header-box">
          <div className="kg-event-meta-left" style={{ flex: 1, minWidth: 0 }}>
            <div className="sifi-kg-article-title">{event.titleEn || event.title}</div>
            {event.titleTh && <div className="sifi-kg-article-th">{event.titleTh}</div>}
            <div className="kg-event-meta-tags">
              <span className="kg-meta-tag">{event.publishDate || 'Recorded Date'}</span>
              <span className="kg-meta-tag tag-hazard">{floodLocs.length} Flood Sites</span>
              <span className="kg-meta-tag tag-shelter">{evacLocs.length} Shelters</span>
              {impacts.length > 0 && (
                <span className="kg-meta-tag tag-impact">{impacts.length} Impacts</span>
              )}
              {graphData?.nodes?.length > 0 && (
                <span className="kg-meta-tag">{graphData.nodes.length} Graph Nodes</span>
              )}
            </div>
          </div>

          {event.url && (
            <div className="kg-event-meta-right">
              <a
                href={event.url}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-read-source-primary sifi-source-btn"
                title="Open official news source article in new tab"
              >
                <span>Source</span>
                <FiExternalLink size={13} />
              </a>
            </div>
          )}
        </div>

        {/* Active Hazard Site Focus Target */}
        {activeSite && (
          <div className="kg-active-site-banner">
            <div className="kg-active-site-top-row">
              <span className="kg-target-badge-pill">FOCUSED SITE</span>
              <span className="kg-target-subtext">
                <code>flood:hasLocation_Flood</code>
              </span>
              {activeSite.adminLevel && (
                <span className="kg-node-admin-badge">Level {activeSite.adminLevel}</span>
              )}
            </div>
            <div className="kg-active-site-title-row">
              <strong className="kg-active-site-name">
                {activeSite.nameEn || activeSite.nameTh || `Site #${activeSite.id || 'N/A'}`}
              </strong>
              {activeSite.uri && (
                <code className="kg-active-site-uri" title="RDF Instance URI">
                  {activeSite.uri}
                </code>
              )}
            </div>
          </div>
        )}

        {/* Horizontally Scrollable Tab Switcher */}
        <div className="sifi-kg-tabs-bar" role="tablist" aria-label="Knowledge Graph views">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'flow'}
            className={`sifi-kg-tab ${activeTab === 'flow' ? 'active' : ''}`}
            onClick={() => setActiveTab('flow')}
          >
            Semantic Flow
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'triples'}
            className={`sifi-kg-tab ${activeTab === 'triples' ? 'active' : ''}`}
            onClick={() => setActiveTab('triples')}
          >
            Triples ({structuredTriples.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'turtle'}
            className={`sifi-kg-tab ${activeTab === 'turtle' ? 'active' : ''}`}
            onClick={() => setActiveTab('turtle')}
          >
            Turtle
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'sparql'}
            className={`sifi-kg-tab ${activeTab === 'sparql' ? 'active' : ''}`}
            onClick={() => setActiveTab('sparql')}
          >
            SPARQL
          </button>
        </div>

        {/* Scrollable Content Body */}
        <div className="sifi-kg-body" role="tabpanel">
          {activeTab === 'flow' && (
            <div className="kg-flow-container">
              {/* Central Root Event Entity */}
              <div className="kg-flow-step">
                <div className="kg-node-label">Central RDF Subject (Event Entity Node)</div>
                <div className="kg-node-box root-event">
                  <div className="kg-node-type-row">
                    <span className="kg-node-type">flood:FloodEvent</span>
                    <span className="kg-subject-pill">Primary RDF Subject</span>
                  </div>
                  <div className="kg-node-name">res:event_{event.articleId}</div>
                  <div className="kg-node-desc">"{event.titleEn || event.title}"</div>
                  {event.publishDate && (
                    <div className="kg-node-submeta">
                      predicate: <code>flood:publishDate</code> &rarr; "{event.publishDate}"
                    </div>
                  )}
                  {event.url && (
                    <div className="kg-node-submeta sifi-break-uri">
                      predicate: <code>flood:url</code> &rarr; <code>&lt;{event.url}&gt;</code>
                    </div>
                  )}
                </div>
              </div>

              {/* Semantic Predicate Routing Hub */}
              <div className="kg-predicate-routing-hub">
                <div className="kg-predicate-hub-title">
                  Semantic Predicates (Outbound Object Properties):
                </div>
                <div className="kg-predicate-bridges-grid">
                  <div className="kg-predicate-bridge-item hazard">
                    <span className="bridge-arrow">&darr;</span>
                    <code>flood:hasLocation_Flood</code>
                    <span className="bridge-target">({floodLocs.length} Sites)</span>
                  </div>
                  <div className="kg-predicate-bridge-item shelter">
                    <span className="bridge-arrow">&darr;</span>
                    <code>flood:hasLocation_Evacuation</code>
                    <span className="bridge-target">({evacLocs.length} Shelters)</span>
                  </div>
                  <div className="kg-predicate-bridge-item impact">
                    <span className="bridge-arrow">&darr;</span>
                    <code>flood:hasImpact</code>
                    <span className="bridge-target">({impacts.length} Impacts)</span>
                  </div>
                </div>
              </div>

              {/* Branches */}
              <div
                className={`kg-flow-branches-grid ${
                  !isMobile && windowMode === 'maximized' ? 'cols-3' : 'cols-1'
                }`}
              >
                {/* 1. Inundation Locations */}
                <div className="kg-flow-branch-col">
                  <div className="kg-branch-header hazard">
                    <div className="kg-branch-predicate-label">
                      predicate: <code>flood:hasLocation_Flood</code>
                    </div>
                    <div className="kg-branch-title-text">
                      Inundated Hazard Sites ({floodLocs.length})
                    </div>
                  </div>
                  <div className="kg-branch-list">
                    {floodLocs.length === 0 ? (
                      <div className="kg-empty-branch">
                        No specific child hazard coordinates recorded
                      </div>
                    ) : (
                      floodLocs.map((loc, idx) => {
                        const isFocused = Boolean(
                          activeSite &&
                            ((loc.id && String(loc.id) === String(activeSite.id)) ||
                              (loc.uri && activeSite.uri && loc.uri === activeSite.uri) ||
                              (loc.lat &&
                                activeSite.lat &&
                                Math.abs(loc.lat - activeSite.lat) < 0.0001 &&
                                Math.abs(loc.lng - activeSite.lng) < 0.0001))
                        );

                        return (
                          <div
                            key={`fl-node-${idx}`}
                            className={`kg-node-box hazard-node ${
                              isFocused ? 'active-focused-site' : ''
                            }`}
                          >
                            <div className="kg-node-title-row">
                              <span className="kg-node-item-name">
                                {loc.nameEn || 'Inundated Area'}
                              </span>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                                {isFocused && (
                                  <span className="kg-target-inline-badge">FOCUSED</span>
                                )}
                                <span className="kg-node-admin-badge">
                                  Level {loc.adminLevel || 2}
                                </span>
                              </div>
                            </div>
                            <div className="kg-node-uri-id">
                              res:{loc.id || `loc_flood_${idx}`}
                            </div>
                            {loc.nameTh && <div className="kg-node-item-th">{loc.nameTh}</div>}
                            <div className="kg-node-coords">
                              LAT: {loc.lat ? loc.lat.toFixed(5) : '-'} | LNG:{' '}
                              {loc.lng ? loc.lng.toFixed(5) : '-'}
                            </div>
                            {loc.formattedAddress && (
                              <div className="kg-node-addr">{loc.formattedAddress}</div>
                            )}
                            <div className="kg-node-hierarchy-link">
                              &uarr; predicate: <code>flood:hasParentLocation</code> &rarr;{' '}
                              <strong>{provinceName || 'Province'}</strong>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>

                {/* 2. Evacuation Centers */}
                <div className="kg-flow-branch-col">
                  <div className="kg-branch-header shelter">
                    <div className="kg-branch-predicate-label">
                      predicate: <code>flood:hasLocation_Evacuation</code>
                    </div>
                    <div className="kg-branch-title-text">
                      Safe Evacuation Shelters ({evacLocs.length})
                    </div>
                  </div>
                  <div className="kg-branch-list">
                    {evacLocs.length === 0 ? (
                      <div className="kg-empty-branch">
                        No evacuation shelter designated in this report
                      </div>
                    ) : (
                      evacLocs.map((loc, idx) => (
                        <div key={`ev-node-${idx}`} className="kg-node-box shelter-node">
                          <div className="kg-node-title-row">
                            <span className="kg-node-item-name">
                              {loc.nameEn || 'Evacuation Shelter'}
                            </span>
                            <span className="kg-node-admin-badge shelter">Shelter Hub</span>
                          </div>
                          <div className="kg-node-uri-id">
                            res:{loc.id || `loc_evac_${idx}`}
                          </div>
                          {loc.nameTh && <div className="kg-node-item-th">{loc.nameTh}</div>}
                          <div className="kg-node-coords">
                            LAT: {loc.lat ? loc.lat.toFixed(5) : '-'} | LNG:{' '}
                            {loc.lng ? loc.lng.toFixed(5) : '-'}
                          </div>
                          {loc.formattedAddress && (
                            <div className="kg-node-addr">{loc.formattedAddress}</div>
                          )}
                          <div className="kg-node-hierarchy-link">
                            &uarr; predicate: <code>flood:hasParentLocation</code> &rarr;{' '}
                            <strong>{provinceName || 'Province'}</strong>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                {/* 3. Quantified Impacts */}
                <div className="kg-flow-branch-col">
                  <div className="kg-branch-header impact">
                    <div className="kg-branch-predicate-label">
                      predicate: <code>flood:hasImpact</code>
                    </div>
                    <div className="kg-branch-title-text">
                      Quantified Disaster Impacts ({impacts.length})
                    </div>
                  </div>
                  <div className="kg-branch-list">
                    {impacts.length === 0 ? (
                      <div className="kg-empty-branch">
                        No numerical casualty / structural damages extracted
                      </div>
                    ) : (
                      impacts.map((imp, idx) => {
                        const ctx = formatImpactContext(imp);
                        return (
                          <div
                            key={`imp-node-${idx}`}
                            className={`kg-node-box impact-node variant-${ctx.variant}`}
                          >
                            <div className="kg-node-title-row">
                              <span className="kg-node-item-name">{ctx.category}</span>
                              <span className={`kg-impact-val-badge variant-${ctx.variant}`}>
                                {ctx.badgeText}
                              </span>
                            </div>
                            <div className="kg-node-uri-id">
                              res:impact_{event.articleId}_{idx + 1} &bull; flood:
                              {imp.impactType || 'ImpactEntity'}
                            </div>
                            <div className="kg-impact-desc-sub">{ctx.description}</div>
                            {imp.rawExpression && (
                              <div className="kg-impact-expr">
                                Evidence: "{imp.rawExpression}"
                              </div>
                            )}
                            <div className="kg-node-hierarchy-link">
                              &uarr; predicate: <code>flood:isImpactOf</code> &rarr;{' '}
                              <strong>res:event_{event.articleId}</strong>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'triples' && (
            <div className="kg-triples-container">
              <div className="kg-triples-header">
                <span className="kg-code-label">
                  RDF Triples Matrix ({structuredTriples.length} Statements)
                </span>
                <span className="kg-triples-hint">Swipe horizontally to inspect full URIs</span>
              </div>
              <div className="sifi-table-scroll-x">
                <table className="kg-triples-table">
                  <thead>
                    <tr>
                      <th>Subject</th>
                      <th>Predicate</th>
                      <th>Object / Literal</th>
                      <th>Type</th>
                    </tr>
                  </thead>
                  <tbody>
                    {structuredTriples.map((t, idx) => (
                      <tr key={`triple-${idx}`}>
                        <td>
                          <code className="kg-t-sub">{t.s}</code>
                        </td>
                        <td>
                          <code className="kg-t-pred">{t.p}</code>
                        </td>
                        <td>
                          <span className="kg-t-obj">{t.o}</span>
                        </td>
                        <td>
                          <span className={`kg-t-cat ${t.category.toLowerCase()}`}>
                            {t.category}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeTab === 'turtle' && (
            <div className="kg-code-container">
              <div className="kg-code-header">
                <span className="kg-code-label">RDF Turtle (.ttl)</span>
                <button
                  type="button"
                  className="btn-copy-code sifi-copy-btn"
                  onClick={() => handleCopy(turtleTriples)}
                >
                  {copied ? <FiCheck size={14} /> : <FiCopy size={14} />}
                  <span>{copied ? 'Copied' : 'Copy Turtle'}</span>
                </button>
              </div>
              <pre className="sifi-pre-scroll-x">
                <code>{turtleTriples}</code>
              </pre>
            </div>
          )}

          {activeTab === 'sparql' && (
            <div className="kg-code-container">
              <div className="kg-code-header">
                <span className="kg-code-label">SPARQL Event Subgraph Query</span>
                <button
                  type="button"
                  className="btn-copy-code sifi-copy-btn"
                  onClick={() => handleCopy(sparqlQuery)}
                >
                  {copied ? <FiCheck size={14} /> : <FiCopy size={14} />}
                  <span>{copied ? 'Copied' : 'Copy SPARQL'}</span>
                </button>
              </div>
              <pre className="sifi-pre-scroll-x">
                <code>{sparqlQuery}</code>
              </pre>
            </div>
          )}
        </div>

        {/* Desktop Resize Grip */}
        {!isFullModal && (
          <div
            className="sifi-kg-resize-grip"
            onPointerDown={handleResizePointerDown}
            aria-hidden="true"
            title="Drag corner to resize panel"
          />
        )}
      </section>
    </>
  );
}
