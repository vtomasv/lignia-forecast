import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { inCanvas } from './useLignia';
const CanvasRoom = React.lazy(() => import('./workshop/Room'));
import '@fontsource-variable/dm-sans';
import '@fontsource-variable/manrope';
import './styles.css';
createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    {inCanvas ? (
      <React.Suspense fallback={<p role="status">Abriendo el Canvas…</p>}>
        <CanvasRoom />
      </React.Suspense>
    ) : (
      <App />
    )}
  </React.StrictMode>,
);
