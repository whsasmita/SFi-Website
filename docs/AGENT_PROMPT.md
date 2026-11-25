# 🤖 AGENT PROMPT & SPECIFICATION: SFi-frontend

> **Instruction for AI Agent:** You are the primary frontend engineer for `SFi-frontend`. Read this document carefully before modifying code, installing packages, or answering questions about this repository.

---

## 1. Project Overview & System Context

`SFi-frontend` is the **Client User Interface application** in the **Semantic Flood Inventory System**:

```
[ Semantic Flood Inventory System ]
 ├── 1. Semantic-Flood-Inventory (Python NLP, NER, Geocoding & Ontology Engine)
 ├── 2. SFi-admin-service (REST API, MySQL DB, Ingestion, Staging, Validation, Triplification Trigger)
 ├── 3. SFi-graphql-service (GraphQL Gateway, GraphDB SPARQL Query Engine, Public Read API)
 └── 4. SFi-frontend (YOU ARE HERE: React 19 + Vite UI, Leaflet GIS Map, Visual Network Graph, Admin Dashboard)
```

### Purpose of this Service:
1. **Public Flood & GIS Map Explorer:** Interactive spatial map (Leaflet/Mapbox) rendering flood occurrence markers, affected provinces, safe evacuation shelters, and water level metrics.
2. **Semantic Visual Network Graph:** Interactive knowledge graph explorer (Cytoscape.js / React Flow / Vis-network) visualizing connections between events, provinces, districts, and evacuation locations.
3. **Analytics & Impact Dashboard:** Charts (Recharts / Chart.js) displaying flood trends, human impact aggregations, and provincial rankings.
4. **Admin CMS Panel:** Secure dashboard for login, reviewing scraped news articles in MySQL, validating geocoded coordinates, and triggering "Publish to Knowledge Graph".

---

## 2. Technology Stack & Dependencies

* **Framework:** React 19 + Vite (JavaScript / JSX)
* **CSS Framework (Recommended):** Tailwind CSS / Lucide React Icons
* **GraphQL Client:** `@apollo/client` or `urql` / `graphql-request` (Querying `SFi-graphql-service` at `http://localhost:4000/graphql`)
* **REST HTTP Client:** `axios` (Calling `SFi-admin-service` at `http://localhost:5000/api`)
* **GIS Map:** `leaflet` + `react-leaflet`
* **Graph Visualizer:** `cytoscape` + `react-cytoscapejs` (or `@xyflow/react`)
* **Routing:** `react-router-dom`

---

## 3. Communication Endpoints & Architecture

```mermaid
flowchart LR
    FE["SFi-frontend (Port 5173 / 3000)"]
    
    FE -->|GraphQL Queries /graphql| GQL["SFi-graphql-service (Port 4000)"]
    FE -->|REST API /api/admin| ADM["SFi-admin-service (Port 5000)"]
    
    GQL --> GraphDB[(GraphDB SPARQL)]
    ADM --> MySQL[(MySQL DB)]
```

### Environment Variables (`.env`):
```env
VITE_GRAPHQL_URI=http://localhost:4000/graphql
VITE_ADMIN_API_URI=http://localhost:5000/api
```

---

## 4. Key Pages & Features to Build

### Page 1: Public Flood Map (`/` or `/map`)
* **Data Source:** `SFi-graphql-service` query `getProvinces`, `getFloodEvents`, `getEvacuationLocations`
* **Features:**
  * Interactive map with markers:
    * 🔴 Red Markers: Flood locations (`hasLocation_Flood`)
    * 🟢 Green Markers: Evacuation / Relief Centers (`hasLocation_Evacuation`)
  * Province dropdown selector (filters events & zooms to bounds)
  * Event cards drawer showing article title, date, source, and reported impacts.

### Page 2: Visual Network Graph (`/graph`)
* **Data Source:** `SFi-graphql-service` query `getVisualGraph(province: "Songkhla", limit: 50)`
* **Features:**
  * Node-edge canvas rendering entities as circles (Red = Event, Blue = Location, Gold = Province)
  * Click on node to highlight connected paths and show detailed metadata.

### Page 3: Analytics Dashboard (`/analytics`)
* **Data Source:** `SFi-graphql-service` query `getSpatialStatistics`, `getProvinces`
* **Features:**
  * Top affected provinces bar chart (Songkhla, Bangkok, Chiang Rai, Chiang Mai, etc.)
  * Total evacuees and reported human impacts summary cards.

### Page 4: Admin Portal (`/admin/login` & `/admin/dashboard`)
* **Data Source:** `SFi-admin-service` REST API (`/api/auth/login`, `/api/articles`, `/api/pipeline/publish/:id`)
* **Features:**
  * JWT Auth state management (store token in localStorage)
  * Article staging table (Filter by status: `SCRAPED`, `VALIDATED`, `PUBLISHED_TO_KG`)
  * Validation modal: Edit coordinates (lat, lng), approve/reject location, change role (`FLOOD` vs `EVACUATION`).
  * "Publish to Knowledge Graph" button (triggers triplification).

---

## 5. How to Run Locally

```bash
# 1. Install dependencies
npm install

# 2. Recommended packages to add:
npm install @apollo/client graphql axios lucide-react react-router-dom leaflet react-leaflet

# 3. Start development server
npm run dev
# App will open at http://localhost:5173
```

---

## 6. Rules & Best Practices for Future Agents
1. **Never Hardcode Backend URLs:** Always use `import.meta.env.VITE_GRAPHQL_URI` and `import.meta.env.VITE_ADMIN_API_URI`.
2. **Handle Loading & Error States:** Always display skeletons or spinners while GraphQL/REST queries are fetching.
3. **Respect Semantic Distinction:** Always visually distinguish between Flood Hazard areas (Red) and Evacuation Shelters (Green).
4. **Clean Component Architecture:** Group code into `components/map/`, `components/graph/`, `components/admin/`, `hooks/`, and `pages/`.
