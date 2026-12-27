import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useParams } from 'react-router-dom';
import { Layout } from './components/Layout';
import { AuthProvider, useAuth } from './context/AuthContext';
import { useLanguage } from './i18n';
import type { RoleName } from './types/api';

const AccessDeniedPage = lazy(() =>
  import('./pages/AccessDeniedPage').then((m) => ({ default: m.AccessDeniedPage }))
);
const AdminPage = lazy(() =>
  import('./pages/AdminPage').then((m) => ({ default: m.AdminPage }))
);
const AppointmentsPage = lazy(() =>
  import('./pages/AppointmentsPage').then((m) => ({ default: m.AppointmentsPage }))
);
const BillingPage = lazy(() =>
  import('./pages/BillingPage').then((m) => ({ default: m.BillingPage }))
);
const DashboardPage = lazy(() =>
  import('./pages/DashboardPage').then((m) => ({ default: m.DashboardPage }))
);
const DoctorsPage = lazy(() =>
  import('./pages/DoctorsPage').then((m) => ({ default: m.DoctorsPage }))
);
const FindDentistPage = lazy(() =>
  import('./pages/FindDentistPage').then((m) => ({ default: m.FindDentistPage }))
);
const LoginPage = lazy(() =>
  import('./pages/LoginPage').then((m) => ({ default: m.LoginPage }))
);
const NotFoundPage = lazy(() =>
  import('./pages/NotFoundPage').then((m) => ({ default: m.NotFoundPage }))
);
const PatientDashboardPage = lazy(() =>
  import('./pages/PatientPortalPage').then((m) => ({ default: m.PatientDashboardPage }))
);
const PatientRecordsPage = lazy(() =>
  import('./pages/PatientPortalPage').then((m) => ({ default: m.PatientRecordsPage }))
);
const PatientProfileViewPage = lazy(() =>
  import('./pages/PatientPortalPage').then((m) => ({ default: m.PatientProfileViewPage }))
);
const PatientProfilePage = lazy(() =>
  import('./pages/PatientProfilePage').then((m) => ({ default: m.PatientProfilePage }))
);
const PatientsPage = lazy(() =>
  import('./pages/PatientsPage').then((m) => ({ default: m.PatientsPage }))
);
const RegisterPage = lazy(() =>
  import('./pages/RegisterPage').then((m) => ({ default: m.RegisterPage }))
);

const DesignSystemPage = import.meta.env.DEV
  ? lazy(() =>
      import('./pages/DesignSystemPage').then((m) => ({ default: m.DesignSystemPage }))
    )
  : null;

function RouteFallback() {
  const { t } = useLanguage();
  return (
    <div
      role="status"
      aria-live="polite"
      className="min-h-[40vh] flex items-center justify-center text-sm text-ink-500"
    >
      {t('common.loading')}
    </div>
  );
}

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

function PatientProfileRoute() {
  const { id } = useParams<{ id: string }>();
  return <PatientProfilePage key={id ?? 'invalid'} />;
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
        <Suspense fallback={<RouteFallback />}>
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
                    <PatientProfileRoute />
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
              {import.meta.env.DEV && DesignSystemPage && (
                <Route
                  path="/design-system"
                  element={
                    <RoleRoute roles={['Admin']}>
                      <DesignSystemPage />
                    </RoleRoute>
                  }
                />
              )}
              <Route path="/access-denied" element={<AccessDeniedPage />} />
            </Route>
            <Route path="*" element={<CatchAllRoute />} />
          </Routes>
        </Suspense>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
