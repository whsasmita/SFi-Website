/**
 * SIFI — Sistem Inventory of Flood Information
 * Centralized Static Constants & Web GIS Configuration
 */

import { API_CONFIG } from './api.js';

export { API_CONFIG };

export const THEME_CONFIG = {
  STORAGE_KEY: 'sfi_theme',
  DEFAULT_THEME: 'light',
};

export const MAP_CONFIG = {
  CARTO_API_KEY: 
    (typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.VITE_CARTO_API_KEY) 
      ? import.meta.env.VITE_CARTO_API_KEY 
      : 'cb1_329n_1_9cd3d4f15f4eee4b1cf0a4aa',
  
  DEFAULT_CENTER: [13.2, 101.0],
  DEFAULT_ZOOM: 6,
  DRILLDOWN_ZOOM: 9,
  MIN_ZOOM: 5,
  MAX_ZOOM: 18,

  BASEMAPS: {
    osm: {
      id: 'osm',
      label: 'OpenStreetMap',
      shortLabel: 'OpenStreetMap',
      description: 'Standard street & administrative map (Default)',
      url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
      options: {
        attribution:
          '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
        subdomains: 'abc',
        maxZoom: 19,
      },
    },
    dark: {
      id: 'dark',
      label: 'Dark (CARTO)',
      shortLabel: 'Dark',
      description: 'High-contrast dark cartography for hazard pins',
      getUrl: (key) =>
        `https://{s}.basemaps.cartocdn.com/rastertiles/dark_all/{z}/{x}/{y}.png?key=${key}`,
      options: {
        attribution:
          '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>',
        subdomains: 'abcd',
        maxZoom: 19,
      },
    },
  },

  TILES: {
    LIGHT: {
      url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
      options: {
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
        subdomains: 'abc',
        maxZoom: 19,
      },
    },
    DARK: {
      getUrl: (key) => `https://{s}.basemaps.cartocdn.com/rastertiles/dark_all/{z}/{x}/{y}.png?key=${key}`,
      options: {
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>',
        subdomains: 'abcd',
        maxZoom: 19,
      },
    },
  },

  BOUNDARY_STYLES: {
    LIGHT: {
      color: '#0369a1',
      weight: 1.4,
      opacity: 0.7,
      fillColor: '#0284c7',
      fillOpacity: 0.03,
      dashArray: '3, 4',
    },
    DARK: {
      color: '#0284c7',
      weight: 1.4,
      opacity: 0.6,
      fillColor: '#0284c7',
      fillOpacity: 0.03,
      dashArray: '3, 4',
    },
    SELECTED: {
      color: '#0284c7',
      weight: 2.4,
      opacity: 1,
      fillColor: '#0284c7',
      fillOpacity: 0.12,
      dashArray: null,
    },
    DIMMED_LIGHT: {
      color: '#94a3b8',
      weight: 0.8,
      opacity: 0.35,
      fillOpacity: 0.01,
      dashArray: '2, 4',
    },
    DIMMED_DARK: {
      color: '#1e293b',
      weight: 0.8,
      opacity: 0.35,
      fillOpacity: 0.01,
      dashArray: '2, 4',
    },
  },
};

export const PRESET_SPARQL_QUERIES = [
  {
    id: 'top_provinces',
    title: 'Top 5 Most Inundated Provinces',
    description: 'Graph aggregation counting disaster events linked to each Province entity via multi-hop hasParentLocation traversal.',
    sparql: `PREFIX flood: <http://example.org/ontology/flood#>
PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#>

SELECT ?provLabel (COUNT(DISTINCT ?event) AS ?disasterCount) (COUNT(DISTINCT ?floodLoc) AS ?inundationSites)
WHERE {
  ?prov a flood:Province ;
        rdfs:label ?provLabel .
  ?floodLoc flood:hasParentLocation* ?prov .
  ?event flood:hasLocation_Flood ?floodLoc .
}
GROUP BY ?provLabel
ORDER BY DESC(?disasterCount)
LIMIT 5`,
  },
  {
    id: 'evacuation_hubs',
    title: 'Provinces with Active Evacuation Centers',
    description: 'Finds all evacuation hubs with their coordinate predicates and parent province nodes in GraphDB.',
    sparql: `PREFIX flood: <http://example.org/ontology/flood#>
PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#>
PREFIX geo: <http://www.w3.org/2003/01/geo/wgs84_pos#>

SELECT DISTINCT ?provLabel ?evacName ?lat ?lng
WHERE {
  ?event flood:hasLocation_Evacuation ?evacLoc .
  ?evacLoc rdfs:label ?evacName ;
           geo:lat ?lat ;
           geo:long ?lng ;
           flood:hasParentLocation* ?prov .
  ?prov a flood:Province ;
        rdfs:label ?provLabel .
}
ORDER BY ?provLabel
LIMIT 10`,
  },
  {
    id: 'multihop_traversal',
    title: 'Multi-Hop Graph Pattern Matching',
    description: 'Traverses relations: [FloodEvent] -> (hasLocation_Flood) -> [InundatedArea] -> (hasParentLocation) -> [Province].',
    sparql: `PREFIX flood: <http://example.org/ontology/flood#>
PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#>

SELECT ?articleId ?eventTitle ?floodLocation ?province
WHERE {
  ?event a flood:FloodEvent ;
         flood:articleId ?articleId ;
         rdfs:label ?eventTitle ;
         flood:hasLocation_Flood ?loc .
  ?loc rdfs:label ?floodLocation ;
       flood:hasParentLocation* ?prov .
  ?prov a flood:Province ;
        rdfs:label ?province .
}
ORDER BY DESC(?articleId)
LIMIT 10`,
  },
  {
    id: 'graph_statistics',
    title: 'Knowledge Graph Triples Summary',
    description: 'Computes total distinct entity counts for all classes in the RDF graph ontology.',
    sparql: `PREFIX flood: <http://example.org/ontology/flood#>

SELECT 
  (COUNT(DISTINCT ?prov) AS ?provinces)
  (COUNT(DISTINCT ?event) AS ?events)
  (COUNT(DISTINCT ?floodLoc) AS ?floodSites)
  (COUNT(DISTINCT ?evacLoc) AS ?evacHubs)
WHERE {
  { ?prov a flood:Province . }
  UNION { ?event a flood:FloodEvent . }
  UNION { ?event flood:hasLocation_Flood ?floodLoc . }
  UNION { ?event flood:hasLocation_Evacuation ?evacLoc . }
}`,
  },
];
