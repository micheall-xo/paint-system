import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { registerAppServiceWorker } from './services/pwa';

registerAppServiceWorker();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
