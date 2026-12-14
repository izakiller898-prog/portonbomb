import React, { useState } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider, useAuth } from './context/AuthContext';
import { RealtimeProvider } from './context/RealtimeContext';
import { Header } from './components/common/Header';
import { Toast } from './components/common/Toast';
import { DemoSimulatorModal } from './components/simulator/DemoSimulatorModal';

import { LoginPage } from './pages/auth/LoginPage';
import { RecoverPasswordPage } from './pages/auth/RecoverPasswordPage';
import { ResetPasswordPage } from './pages/auth/ResetPasswordPage';
import { DashboardPage } from './pages/dashboard/DashboardPage';
import { AlertsPage } from './pages/alerts/AlertsPage';
import { AlertDetailPage } from './pages/alerts/AlertDetailPage';
import { GatesPage } from './pages/gates/GatesPage';
import { GateDetailPage } from './pages/gates/GateDetailPage';
import { DevicesPage } from './pages/devices/DevicesPage';
import { TelemetryPage } from './pages/telemetry/TelemetryPage';
import { WorkOrdersPage } from './pages/workOrders/WorkOrdersPage';
import { SitesPage } from './pages/sites/SitesPage';
import { UsersPage } from './pages/users/UsersPage';
import { AuditPage } from './pages/audit/AuditPage';
import { SettingsPage } from './pages/settings/SettingsPage';
import { LoadingSpinner } from './components/common/LoadingSpinner';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 5000,
      refetchOnWindowFocus: true,
      retry: 1,
    },
  },
});

const PrivateLayout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, loading } = useAuth();
  const [isSimulatorOpen, setIsSimulatorOpen] = useState(false);

  if (loading) {
    return (
      <div className="min-h-screen w-full flex items-center justify-center bg-[#FFFDFB]">
        <LoadingSpinner message="Verificando sesión segura en PortonBomb..." />
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  return (
    <div className="min-h-screen bg-[#FFFDFB] text-[#593412] flex flex-col font-sans selection:bg-[#FFCA99] selection:text-[#593412]">
      {/* 100% Horizontal Navigation Bar */}
      <Header onOpenSimulator={() => setIsSimulatorOpen(true)} />

      {/* Main Content Area */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
        {children}
      </main>

      {/* Footer Branding */}
      <footer className="border-t border-[#EFE2D6] py-4 bg-white/50 text-center text-xs text-[#A89280]">
        <div className="max-w-7xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-2">
          <div className="flex items-center space-x-2">
            <span className="font-bold text-[#593412]">portonbomb</span>
            <span>•</span>
            <span>Plataforma de Monitoreo IoT para Motores de Portones</span>
          </div>
          <div>Contrato Ingestión REST v1.0 • ESP32 Security Node</div>
        </div>
      </footer>

      {/* Floating Notifications & Simulator */}
      <Toast />
      <DemoSimulatorModal isOpen={isSimulatorOpen} onClose={() => setIsSimulatorOpen(false)} />
    </div>
  );
};

export const App: React.FC = () => {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <RealtimeProvider>
          <BrowserRouter>
            <Routes>
              {/* Public Routes */}
              <Route path="/login" element={<LoginPage />} />
              <Route path="/recover-password" element={<RecoverPasswordPage />} />
              <Route path="/reset-password" element={<ResetPasswordPage />} />

              {/* Private Routes */}
              <Route
                path="/"
                element={
                  <PrivateLayout>
                    <DashboardPage />
                  </PrivateLayout>
                }
              />
              <Route
                path="/alerts"
                element={
                  <PrivateLayout>
                    <AlertsPage />
                  </PrivateLayout>
                }
              />
              <Route
                path="/alerts/:id"
                element={
                  <PrivateLayout>
                    <AlertDetailPage />
                  </PrivateLayout>
                }
              />
              <Route
                path="/gates"
                element={
                  <PrivateLayout>
                    <GatesPage />
                  </PrivateLayout>
                }
              />
              <Route
                path="/gates/:id"
                element={
                  <PrivateLayout>
                    <GateDetailPage />
                  </PrivateLayout>
                }
              />
              <Route
                path="/devices"
                element={
                  <PrivateLayout>
                    <DevicesPage />
                  </PrivateLayout>
                }
              />
              <Route
                path="/telemetry"
                element={
                  <PrivateLayout>
                    <TelemetryPage />
                  </PrivateLayout>
                }
              />
              <Route
                path="/work-orders"
                element={
                  <PrivateLayout>
                    <WorkOrdersPage />
                  </PrivateLayout>
                }
              />
              <Route
                path="/sites"
                element={
                  <PrivateLayout>
                    <SitesPage />
                  </PrivateLayout>
                }
              />
              <Route
                path="/users"
                element={
                  <PrivateLayout>
                    <UsersPage />
                  </PrivateLayout>
                }
              />
              <Route
                path="/audit"
                element={
                  <PrivateLayout>
                    <AuditPage />
                  </PrivateLayout>
                }
              />
              <Route
                path="/settings"
                element={
                  <PrivateLayout>
                    <SettingsPage />
                  </PrivateLayout>
                }
              />

              {/* Fallback */}
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </BrowserRouter>
        </RealtimeProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
};
