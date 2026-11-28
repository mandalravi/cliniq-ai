/**
 * Application Bootstrap Entrypoint for ClinIQ AI.
 *
 * Feature Overview:
 * Mounts the React 19 root application wrapped inside `<ErrorBoundary>` so any
 * structured Firestore permission errors (`FirestoreErrorInfo`) or unexpected runtime
 * failures render a clean clinical diagnostic recovery panel.
 *
 * Use Cases:
 * 1. Production Resilience: Guaranteeing graceful fallback UI and diagnostic visibility.
 */

import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>,
);
