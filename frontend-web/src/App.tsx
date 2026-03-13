import * as React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import CssBaseline from '@mui/material/CssBaseline';
import { GlobalStyles, Box, CircularProgress } from '@mui/material';
import { useAuthStore } from './store/authStore';
import { ColorModeProvider } from './theme/ColorModeContext';
import { I18nProvider } from './i18n/I18nProvider';
import { MessagesProvider } from './contexts/MessagesContext';
import { NotificationProvider } from './contexts/NotificationContext';
import { PwaProvider } from './contexts/PwaContext';
import AppInstallPrompt from './components/shared/AppInstallPrompt';

const LoginPage = React.lazy(() => import('./pages/LoginPage'));
const Register = React.lazy(() => import('./pages/auth/Register'));
const AdminDashboard = React.lazy(() => import('./pages/admin/AdminDashboard'));
const ManagerDashboard = React.lazy(() => import('./pages/manager/ManagerDashboard'));
const WorkerDashboard = React.lazy(() => import('./pages/worker/WorkerDashboard'));
const CustomerDashboard = React.lazy(() => import('./pages/customer/CustomerDashboard'));
const DriverDashboard = React.lazy(() => import('./pages/driver/DriverDashboard'));

function ProtectedRoute({ children, allowedRoles }: { children: React.ReactNode; allowedRoles: string[] }) {
  const { user, isAuthenticated, hasHydrated } = useAuthStore();

  if (!hasHydrated) {
    return (
      <Box sx={{ minHeight: '100vh', display: 'grid', placeItems: 'center' }}>
        <CircularProgress size={32} />
      </Box>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" />;
  }

  if (user && !allowedRoles.includes(user.role)) {
    return <Navigate to="/" />;
  }

  return (
    <NotificationProvider>
      <MessagesProvider>{children}</MessagesProvider>
    </NotificationProvider>
  );
}

function App() {
  return (
    <ColorModeProvider>
      <I18nProvider>
        <PwaProvider>
          <CssBaseline />
          <GlobalStyles
            styles={{
              '#root': { minHeight: '100vh' },
              '*': { boxSizing: 'border-box' },
              '.MuiTableContainer-root': { overflowX: 'auto' },
              '.MuiTableCell-root': { whiteSpace: 'nowrap' },
              '@media (max-width:900px)': {
                '.MuiTableCell-root': { padding: '10px 12px', fontSize: '0.85rem' },
                '.MuiTypography-h4': { fontSize: '1.6rem' },
                '.MuiTypography-h6': { fontSize: '1rem' },
              },
              '@media (max-width:600px)': {
                '.MuiTableCell-root': { padding: '8px 10px', fontSize: '0.8rem' },
                '.MuiTypography-h4': { fontSize: '1.4rem' },
              },
            }}
          />
          <Router
            future={{
              v7_startTransition: true,
              v7_relativeSplatPath: true,
            }}
          >
            <React.Suspense
              fallback={
                <Box sx={{ minHeight: '100vh', display: 'grid', placeItems: 'center' }}>
                  <CircularProgress size={32} />
                </Box>
              }
            >
              <Routes>
                <Route path="/login" element={<LoginPage />} />
                <Route path="/register" element={<Register />} />
                <Route
                  path="/admin/*"
                  element={
                    <ProtectedRoute allowedRoles={['admin']}>
                      <AdminDashboard />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/manager/*"
                  element={
                    <ProtectedRoute allowedRoles={['manager', 'qc_technician']}>
                      <ManagerDashboard />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/worker/*"
                  element={
                    <ProtectedRoute allowedRoles={['worker']}>
                      <WorkerDashboard />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/customer/*"
                  element={
                    <ProtectedRoute allowedRoles={['customer']}>
                      <CustomerDashboard />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/driver/*"
                  element={
                    <ProtectedRoute allowedRoles={['driver']}>
                      <DriverDashboard />
                    </ProtectedRoute>
                  }
                />
                <Route path="/" element={<Navigate to="/login" />} />
              </Routes>
            </React.Suspense>
          </Router>
          <AppInstallPrompt />
        </PwaProvider>
      </I18nProvider>
    </ColorModeProvider>
  );
}

export default App;
