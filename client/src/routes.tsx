import { Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from './components/AppShell';
import { RequireAuth, RequireRole } from './components/guards';
import { useAuth } from './hooks/useAuth';
import { landingPathFor } from './navigation';
import { AlertsPage } from './pages/Alerts/AlertsPage';
import { DashboardPage } from './pages/Dashboard/DashboardPage';
import { ForbiddenPage } from './pages/Forbidden/ForbiddenPage';
import { LoginPage } from './pages/Login/LoginPage';
import { NotFoundPage } from './pages/NotFound/NotFoundPage';
import { ReportsPage } from './pages/Reports/ReportsPage';
import { SettingsPage } from './pages/Settings/SettingsPage';
import { UserFormPage } from './pages/Users/UserFormPage';
import { UserListPage } from './pages/Users/UserListPage';
import { ProductDetailPage } from './pages/Products/ProductDetailPage';
import { ProductFormPage } from './pages/Products/ProductFormPage';
import { ProductListPage } from './pages/Products/ProductListPage';
import { ProfilePage } from './pages/Profile/ProfilePage';
import { PurchaseOrderDetailPage } from './pages/PurchaseOrders/PurchaseOrderDetailPage';
import { PurchaseOrderFormPage } from './pages/PurchaseOrders/PurchaseOrderFormPage';
import { PurchaseOrderListPage } from './pages/PurchaseOrders/PurchaseOrderListPage';
import { ReceiveStockPage } from './pages/PurchaseOrders/ReceiveStockPage';
import { ReceiveQueuePage } from './pages/Stock/ReceiveQueuePage';
import { RecordMovementPage } from './pages/Stock/RecordMovementPage';
import { SupplierFormPage } from './pages/Suppliers/SupplierFormPage';
import { SupplierListPage } from './pages/Suppliers/SupplierListPage';
import { SupplierOrdersPage } from './pages/Supplier/SupplierOrdersPage';

/** Sends "/" to whichever screen this role starts on (§5.1 step 4). */
function HomeRedirect() {
  const { user } = useAuth();
  return <Navigate to={user ? landingPathFor(user.role) : '/login'} replace />;
}

const CATALOGUE_READERS = ['admin', 'staff', 'manager'] as const;

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />

      <Route element={<RequireAuth />}>
        <Route element={<AppShell />}>
          <Route index element={<HomeRedirect />} />
          <Route path="/profile" element={<ProfilePage />} />
          <Route path="/403" element={<ForbiddenPage />} />

          {/* One route, three dashboards — DashboardPage picks by role. */}
          <Route
            path="/dashboard"
            element={
              <RequireRole roles={[...CATALOGUE_READERS]}>
                <DashboardPage />
              </RequireRole>
            }
          />

          {/* Catalogue — managers read, admin and staff maintain. */}
          <Route
            path="/products"
            element={
              <RequireRole roles={[...CATALOGUE_READERS]}>
                <ProductListPage />
              </RequireRole>
            }
          />
          <Route
            path="/products/new"
            element={
              <RequireRole roles={['admin', 'staff']}>
                <ProductFormPage />
              </RequireRole>
            }
          />
          <Route
            path="/products/:id"
            element={
              <RequireRole roles={[...CATALOGUE_READERS]}>
                <ProductDetailPage />
              </RequireRole>
            }
          />
          <Route
            path="/products/:id/edit"
            element={
              <RequireRole roles={['admin', 'staff']}>
                <ProductFormPage />
              </RequireRole>
            }
          />

          {/* Recording stock is inventory staff's job alone. */}
          <Route
            path="/stock/record"
            element={
              <RequireRole roles={['staff']}>
                <RecordMovementPage />
              </RequireRole>
            }
          />
          <Route
            path="/stock/receive"
            element={
              <RequireRole roles={['staff']}>
                <ReceiveQueuePage />
              </RequireRole>
            }
          />

          {/* Managers reach low stock through their report instead (§7.2). */}
          <Route
            path="/alerts"
            element={
              <RequireRole roles={['admin', 'staff']}>
                <AlertsPage />
              </RequireRole>
            }
          />

          {/* Suppliers are administrator-owned (§7.3). */}
          <Route
            path="/suppliers"
            element={
              <RequireRole roles={[...CATALOGUE_READERS]}>
                <SupplierListPage />
              </RequireRole>
            }
          />
          <Route
            path="/suppliers/new"
            element={
              <RequireRole roles={['admin']}>
                <SupplierFormPage />
              </RequireRole>
            }
          />
          <Route
            path="/suppliers/:id/edit"
            element={
              <RequireRole roles={['admin']}>
                <SupplierFormPage />
              </RequireRole>
            }
          />

          {/* Purchase orders — all four roles read; the actions differ. */}
          <Route
            path="/purchase-orders"
            element={
              <RequireRole roles={[...CATALOGUE_READERS]}>
                <PurchaseOrderListPage />
              </RequireRole>
            }
          />
          <Route
            path="/purchase-orders/new"
            element={
              <RequireRole roles={['staff']}>
                <PurchaseOrderFormPage />
              </RequireRole>
            }
          />
          <Route
            path="/purchase-orders/:id"
            element={
              <RequireRole roles={[...CATALOGUE_READERS]}>
                <PurchaseOrderDetailPage />
              </RequireRole>
            }
          />
          <Route
            path="/purchase-orders/:id/edit"
            element={
              <RequireRole roles={['staff']}>
                <PurchaseOrderFormPage />
              </RequireRole>
            }
          />
          <Route
            path="/purchase-orders/:id/receive"
            element={
              <RequireRole roles={['staff']}>
                <ReceiveStockPage />
              </RequireRole>
            }
          />

          {/* The supplier portal: two screens, and nothing else. */}
          <Route
            path="/supplier/orders"
            element={
              <RequireRole roles={['supplier']}>
                <SupplierOrdersPage />
              </RequireRole>
            }
          />
          <Route
            path="/supplier/orders/:id"
            element={
              <RequireRole roles={['supplier']}>
                <PurchaseOrderDetailPage supplierView />
              </RequireRole>
            }
          />

          <Route
            path="/reports"
            element={
              <RequireRole roles={['admin', 'manager']}>
                <ReportsPage />
              </RequireRole>
            }
          />

          {/* User administration and settings are the administrator's alone. */}
          <Route
            path="/users"
            element={
              <RequireRole roles={['admin']}>
                <UserListPage />
              </RequireRole>
            }
          />
          <Route
            path="/users/new"
            element={
              <RequireRole roles={['admin']}>
                <UserFormPage />
              </RequireRole>
            }
          />
          <Route
            path="/users/:id/edit"
            element={
              <RequireRole roles={['admin']}>
                <UserFormPage />
              </RequireRole>
            }
          />
          <Route
            path="/settings"
            element={
              <RequireRole roles={['admin']}>
                <SettingsPage />
              </RequireRole>
            }
          />

          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Route>
    </Routes>
  );
}
