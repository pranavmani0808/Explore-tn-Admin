import './instrument';
import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { ErrorBoundary } from './components/error-boundary';
import './index.css';

// Errors in event handlers and async code don't reach the error boundary;
// log them so they at least show up in the console with a clear tag.
window.addEventListener('unhandledrejection', (event) => {
  console.error('[unhandled promise]', event.reason);
});

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </React.StrictMode>
);
