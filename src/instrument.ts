import React from 'react';
import { createRoutesFromChildren, matchRoutes, useLocation, useNavigationType } from 'react-router-dom';
import * as Sentry from '@sentry/react';
import { NO_PERSONAL_DATA, cleanEvent, cleanSpan } from './lib/error-privacy';

// Error reports to Sentry. main.tsx imports this file first, so errors during start-up are caught too.
// A DSN only allows sending reports, and every browser can see it, so it is safe in the code.
// Local development sends nothing unless VITE_SENTRY_DSN is set.
const PUBLIC_DSN = 'https://b659b0fc2e1c95f71db0b51108f66056@o4512658369478656.ingest.us.sentry.io/4512658443272192';

Sentry.init({
  dsn: import.meta.env.VITE_SENTRY_DSN || (import.meta.env.PROD ? PUBLIC_DSN : undefined),
  release: __APP_RELEASE__ || undefined,
  environment: __APP_ENVIRONMENT__,
  dataCollection: NO_PERSONAL_DATA,
  beforeSend: cleanEvent,
  beforeSendSpan: cleanSpan,
  integrations: (defaults) => [
    // Console messages can hold anything, so they stay in the browser.
    ...defaults.filter((integration) => integration.name !== 'Console'),
    Sentry.reactRouterBrowserTracingIntegration({
      useEffect: React.useEffect,
      useLocation,
      useNavigationType,
      createRoutesFromChildren,
      matchRoutes,
      ignoreResourceSpans: ['resource.img'],
    }),
  ],
  tracesSampleRate: import.meta.env.PROD ? 0.1 : 1,
  // Add no extra headers to our requests.
  tracePropagationTargets: [],
});
