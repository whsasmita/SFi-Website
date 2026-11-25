# 🗺️ SFi Frontend — Flood GIS Map & Semantic Graph Explorer

[![React Version](https://img.shields.io/badge/react-v19-61dafb.svg)](https://react.dev/)
[![Vite](https://img.shields.io/badge/bundler-Vite_8-646cff.svg)](https://vitejs.dev/)
[![Leaflet](https://img.shields.io/badge/GIS_Map-Leaflet-199900.svg)](https://leafletjs.com/)
[![GraphQL](https://img.shields.io/badge/client-GraphQL-e10098.svg)](https://graphql.org/)
[![License](https://img.shields.io/badge/license-MIT-green.svg)](LICENSE)

**SFi-frontend** is the client web application for the **Semantic Flood Inventory System**. It delivers an interactive geospatial disaster map, a semantic visual network graph explorer, analytical dashboards, and an administrator CMS for reviewing and publishing disaster records.

---

## 🏛️ Architecture & Microservice Integration

```mermaid
flowchart TB
    FE["SFi-frontend (Vite + React 19)\nPort 5173"]
    
    FE -->|GraphQL (Queries & Visual Graph)| GQL["SFi-graphql-service\nPort 4000"]
    FE -->|REST API (Auth, Staging & Publish)| ADM["SFi-admin-service\nPort 5000"]
    
    GQL --> GDB[(GraphDB Knowledge Graph)]
    ADM --> DB[(MySQL Staging DB)]
```

---

## 🛠️ Technology Stack

* **Framework & Core:** React 19 + Vite
* **GIS Mapping:** `leaflet` + `react-leaflet` (or Mapbox GL)
* **Graph Visualization:** `cytoscape` + `react-cytoscapejs` (or `@xyflow/react`)
* **API Clients:** `@apollo/client` (for GraphQL) & `axios` (for REST API)
* **Routing:** `react-router-dom`
* **Icons & Styling:** `lucide-react`, Tailwind CSS / CSS Modules

---

## 🌟 Application Features

1. **Interactive Flood GIS Map (`/map`):**
   * Visualizes flood hazard occurrences (🔴 Red Markers) and safe evacuation shelters (🟢 Green Markers).
   * Province-level boundary zooming and disaster event card drawers.
2. **Semantic Network Graph Explorer (`/graph`):**
   * Interactive node-edge visualization of knowledge graph connections between flood events, affected sub-locations, and provinces.
3. **Analytics & Impact Dashboard (`/analytics`):**
   * Charts of top impacted provinces, casualties, evacuees, and temporal flood trends.
4. **Admin CMS & Staging Panel (`/admin`):**
   * JWT-authenticated management of scraped news articles.
   * Coordinate inspector and one-click "Publish to Knowledge Graph" triplification trigger.

---

## 📂 Project Structure

```text
SFi-frontend/
├── docs/
│   └── AGENT_PROMPT.md         # Full specification & instructions for AI Agents
│
├── public/                     # Static assets & map marker icons
├── src/
│   ├── assets/                 # Images, SVGs, and styles
│   ├── components/
│   │   ├── common/             # Navbar, Footer, Buttons, Modals, Loaders
│   │   ├── map/                # Leaflet GIS Map, Custom Markers, Legend, Drawers
│   │   ├── graph/              # Cytoscape / Vis Network Graph Visualizer
│   │   └── admin/              # Article Table, Location Editor, Status Badges
│   ├── hooks/                  # Custom React hooks for GraphQL & REST API
│   ├── pages/                  # MapPage, GraphPage, AnalyticsPage, AdminPage
│   ├── services/               # Apollo Client and Axios API configurations
│   ├── App.jsx                 # Application router & layout
│   └── main.jsx                # React root render
│
├── .env.example                # Template for environment variables
├── package.json                # Project manifest and scripts
└── vite.config.js              # Vite configuration
```

---

## ⚡ Quick Start

### 1. Installation
```bash
cd SFi-frontend
npm install
```

### 2. Configure Environment Variables
Create `.env` based on `.env.example`:
```env
VITE_GRAPHQL_URI=http://localhost:4000/graphql
VITE_ADMIN_API_URI=http://localhost:5000/api
```

### 3. Run Development Server
```bash
npm run dev
# Application will run on http://localhost:5173
```

---

## 📄 License
This project is licensed under the MIT License.
