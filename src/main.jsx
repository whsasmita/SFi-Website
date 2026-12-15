import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import { queryClient, idbPersister } from './services/queryClient.js';
import './index.css';
import './styles/mapShell.css';
import './styles/markerPopup.css';
import App from './App.jsx';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <PersistQueryClientProvider
      client={queryClient}
      persistOptions={{
        persister: idbPersister,
        maxAge: 24 * 60 * 60 * 1000,
        buster: 'sifi-v3',
        dehydrateOptions: {
          shouldDehydrateQuery: (query) => {
            if (query.state.status !== 'success') return false;
            // Never persist empty province list from a cold-start or transient backend error
            if (
              Array.isArray(query.queryKey) &&
              query.queryKey[0] === 'provincesSummary' &&
              (!Array.isArray(query.state.data) || query.state.data.length === 0)
            ) {
              return false;
            }
            return true;
          },
        },
      }}
    >
      <App />
    </PersistQueryClientProvider>
  </StrictMode>
);
