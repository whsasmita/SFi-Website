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
        buster: 'sifi-v2',
      }}
    >
      <App />
    </PersistQueryClientProvider>
  </StrictMode>
);
