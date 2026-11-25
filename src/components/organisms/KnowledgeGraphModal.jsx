import React, { useState, useEffect, useMemo } from 'react';
import { fetchVisualGraph } from '../../services/api.js';
import { formatImpactContext, detectImpactScope } from '../../utils/impactFormatter.js';
import Button from '../atoms/Button.jsx';
import Icon from '../atoms/Icon.jsx';

/**
 * KnowledgeGraphModal (PiP Tri-State Window Controller)
 * Picture-in-Picture floating semantic graph viewer for Disaster Events.
 * 
 * Supports 3 Window Modes:
 * - 'pip': Floating bottom-right panel (~490px) leaving background map interactive.
 * - 'maximized': Large modal view (890px) centered on screen for deep inspection.
 * - 'minimized': Compact floating capsule pill at bottom-right corner.
 * 
 * @param {Object} props
 * @param {boolean} props.isOpen
 * @param {Function} props.onClose
 * @param {Object} [props.event] - Current flood event to inspect
 * @param {Object} [props.activeSite] - Currently focused hazard site from map click
 * @param {string} [props.provinceName] - Current province name
 */
export default function KnowledgeGraphModal({
  isOpen,
  onClose,
  event,
  activeSite,
  provinceName,
}) {
  const [windowMode, setWindowMode] = useState('pip'); // 'pip' | 'maximized' | 'minimized'
  const [activeTab, setActiveTab] = useState('flow'); // 'flow' | 'triples' | 'turtle' | 'sparql'
  const [graphData, setGraphData] = useState({ nodes: [], edges: [] });
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);

  // Reset to PiP mode whenever a new event is opened
  useEffect(() => {
    if (isOpen && event?.articleId) {
      setWindowMode('pip');
      loadGraphData();
    }
  }, [isOpen, event?.articleId]);

  async function loadGraphData() {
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

  // Generate structured RDF Triplets list for "Triples Table" view (MUST BE CALLED BEFORE ANY CONDITIONAL RETURN)
  const structuredTriples = useMemo(() => {
    if (!event) return [];
    const list = [];
    const eventSubject = `res:event_${event.articleId}`;
    const fLocs = event.floodLocations || [];
    const eLocs = event.evacuationLocations || [];
    const imps = event.impacts || [];

    // Event core declarations
    list.push({ s: eventSubject, p: 'rdf:type', o: 'flood:FloodEvent', category: 'ClassAssertion' });
    if (event.titleEn || event.title) {
      list.push({ s: eventSubject, p: 'rdfs:label', o: `"${event.titleEn || event.title}"@en`, category: 'DatatypeProperty' });
    }
    if (event.publishDate) {
      list.push({ s: eventSubject, p: 'flood:publishDate', o: `"${event.publishDate}"^^xsd:string`, category: 'DatatypeProperty' });
    }
    if (event.url) {
      list.push({ s: eventSubject, p: 'flood:url', o: `<${event.url}>`, category: 'DatatypeProperty' });
    }

    // Inundated Locations
    fLocs.forEach((loc, idx) => {
      const locSubj = `res:${loc.id || `loc_flood_${idx}`}`;
      list.push({ s: eventSubject, p: 'flood:hasLocation_Flood', o: locSubj, category: 'ObjectProperty' });
      list.push({ s: locSubj, p: 'rdf:type', o: 'flood:InundatedArea', category: 'ClassAssertion' });
      list.push({ s: locSubj, p: 'rdfs:label', o: `"${loc.nameEn || 'Inundated Site'}"`, category: 'DatatypeProperty' });
      if (loc.lat && loc.lng) {
        list.push({ s: locSubj, p: 'geo:lat', o: `${loc.lat}`, category: 'DatatypeProperty' });
        list.push({ s: locSubj, p: 'geo:long', o: `${loc.lng}`, category: 'DatatypeProperty' });
      }
      if (provinceName) {
        list.push({ s: locSubj, p: 'flood:hasParentLocation', o: `res:prov_${provinceName.toLowerCase().replace(/\W+/g, '_')}`, category: 'ObjectProperty' });
      }
    });

    // Evacuation Centers
    eLocs.forEach((loc, idx) => {
      const evacSubj = `res:${loc.id || `loc_evac_${idx}`}`;
      list.push({ s: eventSubject, p: 'flood:hasLocation_Evacuation', o: evacSubj, category: 'ObjectProperty' });
      list.push({ s: evacSubj, p: 'rdf:type', o: 'flood:EvacuationCenter', category: 'ClassAssertion' });
      list.push({ s: evacSubj, p: 'rdfs:label', o: `"${loc.nameEn || 'Evacuation Center'}"`, category: 'DatatypeProperty' });
      if (provinceName) {
        list.push({ s: evacSubj, p: 'flood:hasParentLocation', o: `res:prov_${provinceName.toLowerCase().replace(/\W+/g, '_')}`, category: 'ObjectProperty' });
      }
    });

    // Impacts (Event-Level Core Association)
    imps.forEach((imp, idx) => {
      const impSubj = `res:impact_${event.articleId}_${idx + 1}`;
      list.push({ s: eventSubject, p: 'flood:hasImpact', o: impSubj, category: 'ObjectProperty' });
      list.push({ s: impSubj, p: 'rdf:type', o: `flood:${imp.impactType || 'ImpactEntity'}`, category: 'ClassAssertion' });
      list.push({ s: impSubj, p: 'flood:isImpactOf', o: eventSubject, category: 'ObjectProperty' });

      if (imp.rawExpression) {
        list.push({ s: impSubj, p: 'flood:rawImpactExpression', o: `"${imp.rawExpression}"`, category: 'DatatypeProperty' });
      }
      if (imp.quantityValue !== undefined && imp.quantityValue !== null) {
        list.push({ s: impSubj, p: 'flood:quantityValue', o: `${imp.quantityValue}`, category: 'DatatypeProperty' });
      }
    });

    return list;
  }, [event, provinceName]);

  function handleCopy(text) {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  if (!isOpen || !event) return null;

  const floodLocs = event.floodLocations || [];
  const evacLocs = event.evacuationLocations || [];
  const impacts = event.impacts || [];

  // Generate RDF Turtle string representation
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
${loc.nameTh ? `    flood:nameTh "${loc.nameTh.replace(/"/g, '\\"')}" ;\n` : ''}${loc.adminLevel ? `    flood:adminLevel ${loc.adminLevel} ;\n` : ''}${loc.lat ? `    geo:lat ${loc.lat} ;\n` : ''}${loc.lng ? `    geo:long ${loc.lng} ;\n` : ''}    flood:hasParentLocation res:loc_${(provinceName || 'province').toLowerCase().replace(/\\W+/g, '_')} .`).join('\n\n')}

${evacLocs.length ? `# 3. Evacuation Shelter Hubs (flood:hasLocation_Evacuation)\n` + evacLocs.map((loc, idx) => `res:${loc.id || `loc_evac_${idx}`} a flood:Location, flood:EvacuationCenter ;
    rdfs:label "${(loc.nameEn || 'Evacuation Center').replace(/"/g, '\\"')}" ;
${loc.nameTh ? `    flood:nameTh "${loc.nameTh.replace(/"/g, '\\"')}" ;\n` : ''}${loc.adminLevel ? `    flood:adminLevel ${loc.adminLevel} ;\n` : ''}${loc.lat ? `    geo:lat ${loc.lat} ;\n` : ''}${loc.lng ? `    geo:long ${loc.lng} ;\n` : ''}    flood:hasParentLocation res:loc_${(provinceName || 'province').toLowerCase().replace(/\\W+/g, '_')} .`).join('\n\n') : ''}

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



  // ---------------------------------------------------------------------------
  // RENDER CASE 1: Minimized Pill Widget (Compact Floating Capsule at Bottom-Right)
  // ---------------------------------------------------------------------------
  if (windowMode === 'minimized') {
    return (
      <div
        className="kg-pip-minimized-pill"
        onClick={() => setWindowMode('pip')}
        title="Click to restore Knowledge Graph PiP window"
      >
        <span className="kg-pip-pill-label">
          <span>KG Flow</span>
          <span style={{ color: 'var(--gis-primary, #2563eb)' }}>#{event.articleId}</span>
        </span>
        <span className="kg-pip-pill-title">
          {event.titleEn || event.title}
        </span>
        <div className="kg-pip-pill-actions" onClick={(e) => e.stopPropagation()}>
          <button
            type="button"
            className="kg-pip-ctrl-btn"
            onClick={() => setWindowMode('pip')}
            title="Restore PiP Window"
          >
            <Icon name="restore" size={13} />
          </button>
          <button
            type="button"
            className="kg-pip-ctrl-btn close"
            onClick={onClose}
            title="Close Knowledge Graph panel"
          >
            <Icon name="close" size={13} />
          </button>
        </div>
      </div>
    );
  }

  // ---------------------------------------------------------------------------
  // RENDER CASE 2 & 3: Floating PiP Panel (Normal PiP or Maximized)
  // ---------------------------------------------------------------------------
  const isMaximized = windowMode === 'maximized';

  return (
    <>
      {/* Backdrop only shown in Maximized state */}
      {isMaximized && (
        <div
          className="kg-pip-backdrop"
          onClick={() => setWindowMode('pip')}
          title="Click to restore normal PiP mode"
        />
      )}

      <div
        className={`kg-pip-floating-panel ${isMaximized ? 'maximized' : ''}`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header Bar with Tri-State Controls */}
        <div className="kg-pip-header-bar">
          <div className="kg-pip-title-group">
            <span className="kg-modal-badge">
              {isMaximized ? 'KNOWLEDGE GRAPH • FULL VIEW' : 'KNOWLEDGE GRAPH • PiP'}
            </span>
            <span
              style={{
                fontFamily: 'var(--font-mono)',
                fontSize: '11px',
                fontWeight: 700,
                color: 'var(--gis-text-bright)',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                maxWidth: isMaximized ? '550px' : '220px',
              }}
            >
              Event #{event.articleId} &bull; {event.titleEn || event.title}
            </span>
          </div>

          <div className="kg-pip-controls">
            {/* Minimize to Pill Button */}
            <button
              type="button"
              className="kg-pip-ctrl-btn"
              onClick={() => setWindowMode('minimized')}
              title="Minimize to floating pill"
            >
              <Icon name="minimize" size={13} />
            </button>

            {/* Maximize / Restore Toggle Button */}
            <button
              type="button"
              className="kg-pip-ctrl-btn"
              onClick={() => setWindowMode(isMaximized ? 'pip' : 'maximized')}
              title={isMaximized ? 'Restore to PiP corner' : 'Maximize to full modal'}
            >
              <Icon name={isMaximized ? 'restore' : 'maximize'} size={13} />
            </button>

            {/* Close Button */}
            <button
              type="button"
              className="kg-pip-ctrl-btn close"
              onClick={onClose}
              title="Close Knowledge Graph panel"
            >
              <Icon name="close" size={14} />
            </button>
          </div>
        </div>

        {/* Action Header / Article Info */}
        <div className="kg-event-header-box">
          <div className="kg-event-meta-left" style={{ flex: 1, minWidth: 0 }}>
            <div
              className="kg-event-title-main"
              style={{
                fontSize: isMaximized ? '14px' : '12.5px',
                whiteSpace: isMaximized ? 'normal' : 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              {event.titleEn || event.title}
            </div>
            {event.titleTh && (
              <div
                className="kg-event-title-th"
                style={{
                  fontSize: '11px',
                  whiteSpace: isMaximized ? 'normal' : 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              >
                {event.titleTh}
              </div>
            )}
            <div className="kg-event-meta-tags">
              <span className="kg-meta-tag">{event.publishDate || 'Recorded Date'}</span>
              <span className="kg-meta-tag tag-hazard">
                {floodLocs.length} Hazard Sites
              </span>
              <span className="kg-meta-tag tag-shelter">
                {evacLocs.length} Shelters
              </span>
              {impacts.length > 0 && (
                <span className="kg-meta-tag tag-impact">
                  {impacts.length} Impact Records
                </span>
              )}
            </div>
          </div>

          {event.url && (
            <div className="kg-event-meta-right">
              <a
                href={event.url}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-read-source-primary"
                style={{ padding: '6px 10px', fontSize: '10.5px' }}
                title="Open official news source article in new tab"
              >
                <span>Read Source ↗</span>
              </a>
            </div>
          )}
        </div>

        {/* Active Hazard Site Focus Target */}
        {activeSite && (
          <div
            className="kg-active-site-banner"
            title="Selected flood hazard site from map for ontology subgraph inspection (flood:hasLocation_Flood)"
          >
            <div className="kg-active-site-top-row">
              <span className="kg-target-badge-pill">TARGET: FOCUSED LOCATION</span>
              <span className="kg-target-subtext">Selected on Map (<code>flood:hasLocation_Flood</code>)</span>
              {activeSite.adminLevel && (
                <span className="kg-node-admin-badge">Admin Level {activeSite.adminLevel}</span>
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

        {/* Tab Switcher */}
        <div className="kg-tabs-bar">
          <button
            className={`kg-tab-btn ${activeTab === 'flow' ? 'active' : ''}`}
            onClick={() => setActiveTab('flow')}
          >
            Semantic Flow
          </button>
          <button
            className={`kg-tab-btn ${activeTab === 'triples' ? 'active' : ''}`}
            onClick={() => setActiveTab('triples')}
          >
            Triples Table ({structuredTriples.length})
          </button>
          <button
            className={`kg-tab-btn ${activeTab === 'turtle' ? 'active' : ''}`}
            onClick={() => setActiveTab('turtle')}
          >
            RDF Turtle
          </button>
          <button
            className={`kg-tab-btn ${activeTab === 'sparql' ? 'active' : ''}`}
            onClick={() => setActiveTab('sparql')}
          >
            SPARQL Query
          </button>
        </div>

        {/* Modal / Panel Body */}
        <div
          className="kg-modal-body"
          style={{
            maxHeight: isMaximized ? '60vh' : '230px',
            padding: isMaximized ? '16px 18px' : '12px 14px',
          }}
        >
          {activeTab === 'flow' && (
            <div className="kg-flow-container">
              {/* Central Root Event Entity (RDF Subject) */}
              <div className="kg-flow-step">
                <div className="kg-node-label">Central RDF Subject (Event Entity Node)</div>
                <div className="kg-node-box root-event" style={{ padding: '10px 12px' }}>
                  <div className="kg-node-type-row">
                    <span className="kg-node-type">flood:FloodEvent</span>
                    <span className="kg-subject-pill">Primary RDF Subject</span>
                  </div>
                  <div className="kg-node-name" style={{ fontSize: '12px' }}>
                    res:event_{event.articleId}
                  </div>
                  <div className="kg-node-desc" style={{ fontSize: '11px' }}>
                    "{event.titleEn || event.title}"
                  </div>
                  {event.publishDate && (
                    <div className="kg-node-submeta">
                      predicate: <code>flood:publishDate</code> &rarr; "{event.publishDate}"
                    </div>
                  )}
                  {event.url && (
                    <div className="kg-node-submeta">
                      predicate: <code>flood:url</code> &rarr; <code>&lt;{event.url}&gt;</code>
                    </div>
                  )}
                </div>
              </div>

              {/* Semantic Predicate Routing Hub (Visual Connectors) */}
              <div className="kg-predicate-routing-hub">
                <div className="kg-predicate-hub-title">Semantic Predicates (Outbound Object Properties):</div>
                <div className="kg-predicate-bridges-grid">
                  <div className="kg-predicate-bridge-item hazard">
                    <span className="bridge-arrow">&darr;</span>
                    <code>flood:hasLocation_Flood</code>
                    <span className="bridge-target">({floodLocs.length} Hazard Sites)</span>
                  </div>
                  <div className="kg-predicate-bridge-item shelter">
                    <span className="bridge-arrow">&darr;</span>
                    <code>flood:hasLocation_Evacuation</code>
                    <span className="bridge-target">({evacLocs.length} Shelters)</span>
                  </div>
                  <div className="kg-predicate-bridge-item impact">
                    <span className="bridge-arrow">&darr;</span>
                    <code>flood:hasImpact</code>
                    <span className="bridge-target">({impacts.length} Impact Records)</span>
                  </div>
                </div>
              </div>

              {/* Edge Connecting To Locations & Impacts */}
              <div
                className="kg-flow-branches-grid"
                style={{
                  gridTemplateColumns: isMaximized ? '1fr 1fr 1fr' : '1fr',
                  gap: isMaximized ? '12px' : '10px',
                }}
              >
                {/* 1. Inundation Locations Branch (flood:hasLocation_Flood) */}
                <div className="kg-flow-branch-col">
                  <div className="kg-branch-header hazard">
                    <div className="kg-branch-predicate-label">predicate: <code>flood:hasLocation_Flood</code></div>
                    <div className="kg-branch-title-text">Inundated Hazard Sites ({floodLocs.length})</div>
                  </div>
                  <div className="kg-branch-list">
                    {floodLocs.length === 0 ? (
                      <div className="kg-empty-branch">No specific child hazard coordinates recorded</div>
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
                            className={`kg-node-box hazard-node ${isFocused ? 'active-focused-site' : ''}`}
                          >
                            <div className="kg-node-title-row">
                              <span className="kg-node-item-name">{loc.nameEn || 'Inundated Area'}</span>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                                {isFocused && (
                                  <span
                                    className="kg-target-inline-badge"
                                    title="Selected / Focused Location from map (flood:hasLocation_Flood)"
                                  >
                                    TARGET: Focused Location
                                  </span>
                                )}
                                <span className="kg-node-admin-badge">Level {loc.adminLevel || 2}</span>
                              </div>
                            </div>
                            <div className="kg-node-uri-id">res:{loc.id || `loc_flood_${idx}`}</div>
                            {loc.nameTh && <div className="kg-node-item-th">{loc.nameTh}</div>}
                            <div className="kg-node-coords">
                              LAT: {loc.lat ? loc.lat.toFixed(5) : '-'} | LNG: {loc.lng ? loc.lng.toFixed(5) : '-'}
                            </div>
                            {loc.formattedAddress && (
                              <div className="kg-node-addr">{loc.formattedAddress}</div>
                            )}
                            <div className="kg-node-hierarchy-link">
                              &uarr; predicate: <code>flood:hasParentLocation</code> &rarr; <strong>{provinceName || 'Province'}</strong>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>

                {/* 2. Evacuation Centers Branch (flood:hasLocation_Evacuation) */}
                <div className="kg-flow-branch-col">
                  <div className="kg-branch-header shelter">
                    <div className="kg-branch-predicate-label">predicate: <code>flood:hasLocation_Evacuation</code></div>
                    <div className="kg-branch-title-text">Safe Evacuation Shelters ({evacLocs.length})</div>
                  </div>
                  <div className="kg-branch-list">
                    {evacLocs.length === 0 ? (
                      <div className="kg-empty-branch">No evacuation shelter designated in this report</div>
                    ) : (
                      evacLocs.map((loc, idx) => (
                        <div key={`ev-node-${idx}`} className="kg-node-box shelter-node">
                          <div className="kg-node-title-row">
                            <span className="kg-node-item-name">{loc.nameEn || 'Evacuation Shelter'}</span>
                            <span className="kg-node-admin-badge shelter">Shelter Hub</span>
                          </div>
                          <div className="kg-node-uri-id">res:{loc.id || `loc_evac_${idx}`}</div>
                          {loc.nameTh && <div className="kg-node-item-th">{loc.nameTh}</div>}
                          <div className="kg-node-coords">
                            LAT: {loc.lat ? loc.lat.toFixed(5) : '-'} | LNG: {loc.lng ? loc.lng.toFixed(5) : '-'}
                          </div>
                          {loc.formattedAddress && (
                            <div className="kg-node-addr">{loc.formattedAddress}</div>
                          )}
                          <div className="kg-node-hierarchy-link">
                            &uarr; predicate: <code>flood:hasParentLocation</code> &rarr; <strong>{provinceName || 'Province'}</strong>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                {/* 3. Impacts & Quantified Damages Branch (flood:hasImpact) */}
                <div className="kg-flow-branch-col">
                  <div className="kg-branch-header impact">
                    <div className="kg-branch-predicate-label">predicate: <code>flood:hasImpact</code></div>
                    <div className="kg-branch-title-text">Quantified Disaster Impacts ({impacts.length})</div>
                  </div>
                  <div className="kg-branch-list">
                    {impacts.length === 0 ? (
                      <div className="kg-empty-branch">No numerical casualty / structural damages extracted</div>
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
                            <div className="kg-node-uri-id">res:impact_{event.articleId}_{idx + 1} &bull; flood:{imp.impactType || 'ImpactEntity'}</div>
                            <div className="kg-impact-desc-sub">{ctx.description}</div>

                            {imp.rawExpression && (
                              <div className="kg-impact-expr">Evidence: "{imp.rawExpression}"</div>
                            )}

                            {/* Standard Inverted RDF Relation Link */}
                            <div className="kg-node-hierarchy-link">
                              &uarr; predicate: <code>flood:isImpactOf</code> &rarr; <strong>res:event_{event.articleId}</strong>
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
                <span className="kg-code-label">RDF Triples Matrix &bull; Event Subgraph ({structuredTriples.length} Statements)</span>
                <span className="kg-triples-hint">Subject &bull; Predicate &bull; Object Semantic Relations</span>
              </div>
              <div className="kg-triples-table-wrapper" style={{ maxHeight: isMaximized ? '48vh' : '170px' }}>
                <table className="kg-triples-table">
                  <thead>
                    <tr>
                      <th style={{ width: '28%' }}>Subject</th>
                      <th style={{ width: '32%' }}>Predicate</th>
                      <th style={{ width: '28%' }}>Object / Literal</th>
                      <th style={{ width: '12%' }}>Type</th>
                    </tr>
                  </thead>
                  <tbody>
                    {structuredTriples.map((t, idx) => (
                      <tr key={`triple-${idx}`}>
                        <td><code className="kg-t-sub">{t.s}</code></td>
                        <td><code className="kg-t-pred">{t.p}</code></td>
                        <td><span className="kg-t-obj">{t.o}</span></td>
                        <td><span className={`kg-t-cat ${t.category.toLowerCase()}`}>{t.category}</span></td>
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
                <span className="kg-code-label">RDF Triples Representation (Turtle Syntax)</span>
                <button
                  type="button"
                  className="btn-copy-code"
                  onClick={() => handleCopy(turtleTriples)}
                >
                  {copied ? '✓ Copied' : 'Copy Triples'}
                </button>
              </div>
              <pre className="kg-code-block" style={{ maxHeight: isMaximized ? '48vh' : '170px' }}>
                <code>{turtleTriples}</code>
              </pre>
            </div>
          )}

          {activeTab === 'sparql' && (
            <div className="kg-code-container">
              <div className="kg-code-header">
                <span className="kg-code-label">SPARQL Query for Event Subgraph</span>
                <button
                  type="button"
                  className="btn-copy-code"
                  onClick={() => handleCopy(sparqlQuery)}
                >
                  {copied ? '✓ Copied' : 'Copy SPARQL'}
                </button>
              </div>
              <pre className="kg-code-block" style={{ maxHeight: isMaximized ? '48vh' : '170px' }}>
                <code>{sparqlQuery}</code>
              </pre>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
