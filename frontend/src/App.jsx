import React from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import AppLayout from './layouts/AppLayout';
import LoginPage from './pages/LoginPage';
import DashboardPage from './pages/DashboardPage';
import SalesmanOrderPage from './pages/sales/SalesmanOrderPage';
import OrdersListPage from './pages/sales/OrdersListPage';
import OrderVerificationPage from './pages/admin/OrderVerificationPage';
import InvoiceManagementPage from './pages/admin/InvoiceManagementPage';
import DispatchManagementPage from './pages/admin/DispatchManagementPage';
import PaymentManagementPage from './pages/admin/PaymentManagementPage';
import ProductionDashboardPage from './pages/production/ProductionDashboardPage';
import InventorySummaryPage from './pages/inventory/InventorySummaryPage';
import ReportsCenterPage from './pages/reports/ReportsCenterPage';
import MasterDataPage from './pages/master/MasterDataPage';

function ProtectedRoute({ children, allowedRoles }) {
  const { isAuthenticated, user } = useAuth();

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  if (allowedRoles && !allowedRoles.includes(user?.role)) {
    return <Navigate to="/dashboard" replace />;
  }

  return children;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />

      <Route
        path="/"
        element={
          <ProtectedRoute>
            <AppLayout />
          </ProtectedRoute>
        }
      >
        <Route index element={<Navigate to="/dashboard" replace />} />
        <Route path="dashboard" element={<DashboardPage />} />

        {/* Salesman routes */}
        <Route path="sales/order" element={<SalesmanOrderPage />} />
        <Route path="sales/orders" element={<OrdersListPage />} />

        {/* Admin routes */}
        <Route
          path="admin/orders"
          element={
            <ProtectedRoute allowedRoles={['ADMIN', 'OWNER']}>
              <OrderVerificationPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="admin/invoices"
          element={
            <ProtectedRoute allowedRoles={['ADMIN', 'OWNER', 'AUDITOR']}>
              <InvoiceManagementPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="admin/dispatch"
          element={
            <ProtectedRoute allowedRoles={['ADMIN', 'OWNER']}>
              <DispatchManagementPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="admin/payments"
          element={
            <ProtectedRoute allowedRoles={['ADMIN', 'OWNER', 'AUDITOR']}>
              <PaymentManagementPage />
            </ProtectedRoute>
          }
        />

        {/* Production routes */}
        <Route
          path="production"
          element={
            <ProtectedRoute allowedRoles={['PRODUCTION', 'ADMIN', 'OWNER', 'AUDITOR']}>
              <ProductionDashboardPage />
            </ProtectedRoute>
          }
        />

        {/* Inventory routes */}
        <Route path="inventory" element={<InventorySummaryPage />} />

        {/* Reports routes */}
        <Route
          path="reports"
          element={
            <ProtectedRoute allowedRoles={['AUDITOR', 'ADMIN', 'OWNER']}>
              <ReportsCenterPage />
            </ProtectedRoute>
          }
        />

        {/* Master data routes */}
        <Route
          path="master"
          element={
            <ProtectedRoute allowedRoles={['ADMIN', 'OWNER', 'PRODUCTION']}>
              <MasterDataPage />
            </ProtectedRoute>
          }
        />
      </Route>

      <Route path="*" element={<Navigate to="/dashboard" replace />} />
    </Routes>
  );
}
