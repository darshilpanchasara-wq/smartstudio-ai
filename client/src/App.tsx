import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ToastProvider } from './components/ui/Toast';
import { useAppStore } from './app/store';

import { LandingPage } from './pages/LandingPage';
import { PricingPage } from './pages/PricingPage';
import { AuthPage } from './pages/AuthPage';
import { ShareGalleryPage } from './pages/ShareGalleryPage';
import { LiveSlideshowPage } from './pages/LiveSlideshowPage';
import { NotFoundPage, PrivacyPage, TermsPage } from './pages/LegalPages';
import { WhatsAppBotWidget } from './components/ui/WhatsAppBotWidget';

import { StudioDashboardPage } from './features/studio/StudioDashboardPage';
import { EventsPage } from './features/studio/EventsPage';
import { UploadPhotosPage } from './features/studio/UploadPhotosPage';
import { AiFaceRecognitionPage } from './features/studio/AiFaceRecognitionPage';
import { ClientGalleriesPage } from './features/studio/ClientGalleriesPage';
import { QrGeneratorPage } from './features/studio/QrGeneratorPage';
import { AnalyticsPage } from './features/studio/AnalyticsPage';
import { StorageBillingPage } from './features/studio/StorageBillingPage';
import { SettingsPage } from './features/studio/SettingsPage';

import { ClientPortalPage } from './features/client-portal/ClientPortalPage';
import { AdminDashboardPage } from './features/admin/AdminDashboardPage';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      staleTime: 15_000,
    },
  },
});

function RequireRole({
  roles,
  children,
}: {
  roles: Array<'admin' | 'studio' | 'client'>;
  children: React.ReactNode;
}) {
  const user = useAppStore((s) => s.user);
  if (!user) return <Navigate to="/login" replace />;
  if (!roles.includes(user.role)) return <Navigate to="/" replace />;
  return <>{children}</>;
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/" element={<LandingPage />} />
            <Route path="/pricing" element={<PricingPage />} />
            <Route path="/login" element={<AuthPage />} />
            <Route path="/portal" element={<ClientPortalPage />} />
            <Route path="/slideshow/:eventCode" element={<LiveSlideshowPage />} />
            <Route path="/share/:token" element={<ShareGalleryPage />} />
            <Route path="/privacy" element={<PrivacyPage />} />
            <Route path="/terms" element={<TermsPage />} />

            <Route
              path="/studio"
              element={
                <RequireRole roles={['studio', 'admin']}>
                  <StudioDashboardPage />
                </RequireRole>
              }
            />
            <Route
              path="/studio/events"
              element={
                <RequireRole roles={['studio', 'admin']}>
                  <EventsPage />
                </RequireRole>
              }
            />
            <Route
              path="/studio/upload"
              element={
                <RequireRole roles={['studio', 'admin']}>
                  <UploadPhotosPage />
                </RequireRole>
              }
            />
            <Route
              path="/studio/ai-faces"
              element={
                <RequireRole roles={['studio', 'admin']}>
                  <AiFaceRecognitionPage />
                </RequireRole>
              }
            />
            <Route
              path="/studio/galleries"
              element={
                <RequireRole roles={['studio', 'admin']}>
                  <ClientGalleriesPage />
                </RequireRole>
              }
            />
            <Route
              path="/studio/qr"
              element={
                <RequireRole roles={['studio', 'admin']}>
                  <QrGeneratorPage />
                </RequireRole>
              }
            />
            <Route
              path="/studio/analytics"
              element={
                <RequireRole roles={['studio', 'admin']}>
                  <AnalyticsPage />
                </RequireRole>
              }
            />
            <Route
              path="/studio/storage"
              element={
                <RequireRole roles={['studio', 'admin']}>
                  <StorageBillingPage />
                </RequireRole>
              }
            />
            <Route
              path="/studio/settings"
              element={
                <RequireRole roles={['studio', 'admin']}>
                  <SettingsPage />
                </RequireRole>
              }
            />

            <Route
              path="/admin"
              element={
                <RequireRole roles={['admin']}>
                  <AdminDashboardPage />
                </RequireRole>
              }
            />

            <Route path="*" element={<NotFoundPage />} />
          </Routes>
          <WhatsAppBotWidget />
        </BrowserRouter>
      </ToastProvider>
    </QueryClientProvider>
  );
}

export default App;
