import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createBrowserRouter, RouterProvider } from 'react-router';
import { ConsoleLayout } from './components/ConsoleLayout';
import { PublicLayout } from './components/PublicLayout';
import './index.css';
import { ApiError } from './lib/api';
import { AuthProvider } from './lib/auth';
import { Directory } from './pages/Directory';
import { Landing } from './pages/Landing';
import { LedgerPage } from './pages/Ledger';
import { Login } from './pages/Login';
import { NotFound } from './pages/NotFound';
import { Register } from './pages/Register';
import { Verify } from './pages/Verify';
import { VerifyResult } from './pages/VerifyResult';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: (count, error) =>
        !(error instanceof ApiError && error.status >= 400 && error.status < 500) && count < 2,
      refetchOnWindowFocus: false,
    },
  },
});

const router = createBrowserRouter([
  {
    element: <PublicLayout />,
    children: [
      { path: '/', element: <Landing /> },
      { path: '/verify', element: <Verify /> },
      { path: '/v/:code', element: <VerifyResult /> },
      { path: '/directory', element: <Directory /> },
      { path: '/ledger', element: <LedgerPage /> },
      { path: '/login', element: <Login /> },
      { path: '/register', element: <Register /> },
      { path: '*', element: <NotFound /> },
    ],
  },
  {
    path: '/app',
    element: <ConsoleLayout />,
    // The issuer console loads on demand, so verifiers on the public pages download only what they use.
    children: [
      {
        index: true,
        lazy: () => import('./pages/console/Dashboard').then((m) => ({ Component: m.Dashboard })),
      },
      {
        path: 'credentials',
        lazy: () => import('./pages/console/Credentials').then((m) => ({ Component: m.Credentials })),
      },
      {
        path: 'credentials/:id',
        lazy: () =>
          import('./pages/console/CredentialDetail').then((m) => ({ Component: m.CredentialDetail })),
      },
      { path: 'issue', lazy: () => import('./pages/console/Issue').then((m) => ({ Component: m.Issue })) },
      {
        path: 'issue/bulk',
        lazy: () => import('./pages/console/BulkIssue').then((m) => ({ Component: m.BulkIssue })),
      },
      {
        path: 'templates',
        lazy: () => import('./pages/console/Templates').then((m) => ({ Component: m.Templates })),
      },
      {
        path: 'templates/new',
        lazy: () => import('./pages/console/TemplateEditor').then((m) => ({ Component: m.TemplateEditor })),
      },
      {
        path: 'templates/:id',
        lazy: () => import('./pages/console/TemplateEditor').then((m) => ({ Component: m.TemplateEditor })),
      },
      {
        path: 'settings',
        lazy: () => import('./pages/console/Settings').then((m) => ({ Component: m.Settings })),
      },
      { path: 'admin', lazy: () => import('./pages/console/Admin').then((m) => ({ Component: m.Admin })) },
    ],
  },
]);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <RouterProvider router={router} />
      </AuthProvider>
    </QueryClientProvider>
  </StrictMode>,
);
