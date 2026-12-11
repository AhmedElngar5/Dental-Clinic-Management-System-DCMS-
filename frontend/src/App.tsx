import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout';
import { AuthProvider, useAuth } from './context/AuthContext';
import { useLanguage } from './i18n';
import { AccessDeniedPage } from './pages/AccessDeniedPage';
import { AdminPage } from './pages/AdminPage';
import { AppointmentsPage } from './pages/AppointmentsPage';
import { BillingPage } from './pages/BillingPage';
import { DashboardPage } from './pages/DashboardPage';
import { DesignSystemPage } from './pages/DesignSystemPage';
import { DoctorsPage } from './pages/DoctorsPage';
import { FindDentistPage } from './pages/FindDentistPage';
import { LoginPage } from './pages/LoginPage';
import { NotFoundPage } from './pages/NotFoundPage';
import {
  PatientDashboardPage,
  PatientProfileViewPage,
  PatientRecordsPage
} from './pages/PatientPortalPage';
import { PatientProfilePage } from './pages/PatientProfilePage';
import { PatientsPage } from './pages/PatientsPage';
import { RegisterPage } from './pages/RegisterPage';

import type { RoleName } from './types/api';

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const { t } = useLanguage();
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-porcelain-50 text-ink-500 text-sm">
        {t('app.loadingSession')}
      </div>
    );
  }
  return user ? <>{children}</> : <Navigate to="/login" replace />;
}

function RoleRoute({ roles, children }: { roles: RoleName[]; children: React.ReactNode }) {
  const { hasRole } = useAuth();
  return hasRole(...roles) ? <>{children}</> : <AccessDeniedPage />;
}

const STAFF_ROLES: RoleName[] = ['Admin', 'Receptionist', 'Doctor', 'Accountant'];

function HomeRoute() {
  const { hasRole } = useAuth();
  const isPatientOnly = hasRole('Patient') && !hasRole(...STAFF_ROLES);
  return isPatientOnly ? <PatientDashboardPage /> : <DashboardPage />;
}

function CatchAllRoute() {
  const { loading } = useAuth();
  const { t } = useLanguage();
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-porcelain-50 text-ink-500 text-sm">
        {t('app.loadingSession')}
      </div>
    );
  }
  return <NotFoundPage />;
}

export function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route
            element={
              <ProtectedRoute>
                <Layout />
              </ProtectedRoute>
            }
          >
            <Route path="/" element={<HomeRoute />} />
            <Route
              path="/find-dentist"
              element={
                <RoleRoute roles={['Patient']}>
                  <FindDentistPage />
                </RoleRoute>
              }
            />
            <Route
              path="/my-records"
              element={
                <RoleRoute roles={['Patient']}>
                  <PatientRecordsPage />
                </RoleRoute>
              }
            />
            <Route
              path="/my-profile"
              element={
                <RoleRoute roles={['Patient']}>
                  <PatientProfileViewPage />
                </RoleRoute>
              }
            />
            <Route
              path="/appointments"
              element={
                <RoleRoute roles={STAFF_ROLES}>
                  <AppointmentsPage />
                </RoleRoute>
              }
            />
            <Route
              path="/patients"
              element={
                <RoleRoute roles={STAFF_ROLES}>
                  <PatientsPage />
                </RoleRoute>
              }
            />
            <Route
              path="/patients/:id"
              element={
                <RoleRoute roles={STAFF_ROLES}>
                  <PatientProfilePage />
                </RoleRoute>
              }
            />
            <Route
              path="/doctors"
              element={
                <RoleRoute roles={STAFF_ROLES}>
                  <DoctorsPage />
                </RoleRoute>
              }
            />
            <Route
              path="/billing"
              element={
                <RoleRoute roles={['Admin', 'Accountant', 'Receptionist']}>
                  <BillingPage />
                </RoleRoute>
              }
            />
            <Route
              path="/admin"
              element={
                <RoleRoute roles={['Admin']}>
                  <AdminPage />
                </RoleRoute>
              }
            />
            <Route
              path="/design-system"
              element={
                <RoleRoute roles={['Admin']}>
                  <DesignSystemPage />
                </RoleRoute>
              }
            />
            <Route path="/access-denied" element={<AccessDeniedPage />} />
          </Route>
          <Route path="*" element={<CatchAllRoute />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
