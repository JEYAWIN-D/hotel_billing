import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider, getRoleHomePath, useAuth } from './context/AuthContext';
import type { PermissionModule, RoleName } from '@pos/shared';
import { ThemeProvider } from './context/ThemeContext';
import { ShortcutProvider } from './context/ShortcutContext';
import { LanguageProvider } from './context/LanguageContext';
import { Layout } from './components/Layout';
import { LoginPage } from './pages/LoginPage';
import { BillingPage } from './pages/BillingPage';
import { TokensPage } from './pages/TokensPage';
import { DashboardPage } from './pages/DashboardPage';
import { ItemsPage } from './pages/ItemsPage';
import { CustomersPage } from './pages/CustomersPage';
import { OrdersPage } from './pages/OrdersPage';
import { ExpensesPage } from './pages/ExpensesPage';
import { EmployeesPage } from './pages/EmployeesPage';
import { AdvancesPage } from './pages/AdvancesPage';
import { PendingPage } from './pages/PendingPage';
import { SuppliersPage } from './pages/SuppliersPage';
import { ReportsPage } from './pages/ReportsPage';
import { SettingsPage } from './pages/SettingsPage';
import { PackagingPage } from './pages/PackagingPage';
import { CashBankPage } from './pages/CashBankPage';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 15_000,
      retry: 1,
    },
  },
});

function ProtectedRoutes() {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-100 dark:bg-slate-950 text-slate-500">
        Loading RestoPOS...
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  return <Layout />;
}

function RoleHomeRedirect() {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  return <Navigate to={getRoleHomePath(user.role)} replace />;
}

function RequireAccess({
  module,
  roles,
  children,
}: {
  module?: PermissionModule;
  roles?: RoleName[];
  children: React.ReactNode;
}) {
  const { user, can } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  if (roles && !roles.includes(user.role)) {
    return <Navigate to={getRoleHomePath(user.role)} replace />;
  }
  if (module && !can(module, 'read')) {
    return <Navigate to={getRoleHomePath(user.role)} replace />;
  }
  return <>{children}</>;
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <LanguageProvider>
        <ThemeProvider>
        <AuthProvider>
          <BrowserRouter>
            <ShortcutProvider>
              <Routes>
              <Route path="/login" element={<LoginPage />} />
              <Route path="/login/super-admin" element={<LoginPage roleKey="SUPER_ADMIN" />} />
              <Route path="/login/admin" element={<LoginPage roleKey="ADMIN" />} />
              <Route path="/login/manager" element={<LoginPage roleKey="MANAGER" />} />
              <Route path="/login/cashier" element={<LoginPage roleKey="CASHIER" />} />
              <Route path="/login/parcel" element={<LoginPage roleKey="PARCEL" />} />
              <Route path="/login/inventory" element={<LoginPage roleKey="INVENTORY" />} />
              <Route element={<ProtectedRoutes />}>
                <Route path="/" element={<RoleHomeRedirect />} />
                <Route path="/billing" element={<RequireAccess module="billing"><BillingPage /></RequireAccess>} />
                <Route path="/tokens" element={<RequireAccess module="tokens"><TokensPage /></RequireAccess>} />
                <Route
                  path="/dashboard"
                  element={
                    <RequireAccess roles={['SUPER_ADMIN', 'ADMIN', 'OWNER', 'MANAGER']}>
                      <DashboardPage />
                    </RequireAccess>
                  }
                />
                <Route path="/orders" element={<RequireAccess module="orders"><OrdersPage /></RequireAccess>} />
                <Route path="/items" element={<RequireAccess module="items"><ItemsPage /></RequireAccess>} />
                <Route path="/packaging" element={<RequireAccess module="items"><PackagingPage /></RequireAccess>} />
                <Route path="/customers" element={<RequireAccess module="customers"><CustomersPage /></RequireAccess>} />
                <Route path="/expenses" element={<RequireAccess module="expenses"><ExpensesPage /></RequireAccess>} />
                <Route path="/employees" element={<RequireAccess module="employees"><EmployeesPage /></RequireAccess>} />
                <Route path="/advances" element={<RequireAccess module="advances"><AdvancesPage /></RequireAccess>} />
                <Route path="/pending" element={<RequireAccess module="pending"><PendingPage /></RequireAccess>} />
                <Route path="/suppliers" element={<RequireAccess module="suppliers"><SuppliersPage /></RequireAccess>} />
                <Route path="/cash-bank" element={<RequireAccess module="cash_bank"><CashBankPage /></RequireAccess>} />
                <Route path="/reports" element={<RequireAccess module="reports"><ReportsPage /></RequireAccess>} />
                <Route path="/settings" element={<RequireAccess module="settings"><SettingsPage /></RequireAccess>} />
              </Route>
            </Routes>
            </ShortcutProvider>
          </BrowserRouter>
        </AuthProvider>
      </ThemeProvider>
      </LanguageProvider>
    </QueryClientProvider>
  );
}

export default App;
