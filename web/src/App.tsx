import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { Layout } from './components/Layout';
import { SetupWizard } from './pages/SetupWizard';
import { Login } from './pages/Login';
import { Dashboard } from './pages/Dashboard';
import { Agenda } from './pages/Agenda';
import { Customers } from './pages/Customers';
import { Catalog } from './pages/Catalog';
import { Finance } from './pages/Finance';
import { ShopsTeam } from './pages/ShopsTeam';
import { CalendarSync } from './pages/CalendarSync';
import { Settings } from './pages/Settings';
import { PublicBooking } from './pages/PublicBooking';
import { PublicAppointment } from './pages/PublicAppointment';

const ProtectedApp: React.FC = () => {
  const { loading, setupCompleted, user } = useAuth();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0b0b0f] text-sm text-zinc-400">
        Carregando Barbearia Dr. Rock...
      </div>
    );
  }

  if (!setupCompleted) {
    return <Navigate to="/setup" replace />;
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  return <Layout />;
};

const AppRoutes: React.FC = () => {
  const { setupCompleted, user } = useAuth();

  return (
    <Routes>
      {/* Public client portals (no auth required) */}
      <Route path="/agendar" element={<PublicBooking />} />
      <Route path="/agendar/:slug" element={<PublicBooking />} />
      <Route path="/a/:token" element={<PublicAppointment />} />

      {/* Setup & Auth */}
      <Route path="/setup" element={setupCompleted && user ? <Navigate to="/" replace /> : <SetupWizard />} />
      <Route path="/login" element={user ? <Navigate to="/" replace /> : <Login />} />

      {/* Authenticated Team App */}
      <Route element={<ProtectedApp />}>
        <Route path="/" element={<Dashboard />} />
        <Route path="/agenda" element={<Agenda />} />
        <Route path="/clientes" element={<Customers />} />
        <Route path="/catalogo" element={<Catalog />} />
        <Route path="/financeiro" element={<Finance />} />
        <Route path="/lojas" element={<ShopsTeam />} />
        <Route path="/calendario" element={<CalendarSync />} />
        <Route path="/configuracoes" element={<Settings />} />
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
};

export const App: React.FC = () => (
  <BrowserRouter>
    <AuthProvider>
      <AppRoutes />
    </AuthProvider>
  </BrowserRouter>
);

export default App;
