import { lazy, Suspense } from 'react';
import { Navigate, createBrowserRouter } from 'react-router-dom';
import { Layout, PageContainer } from '../components/Layout.jsx';
import { ProtectedRoute } from '../components/ProtectedRoute.jsx';
import { HomePage } from '../features/home/pages/HomePage.jsx';
import { AboutPage } from '../features/home/pages/AboutPage.jsx';
import { ContactPage } from '../features/home/pages/ContactPage.jsx';
import { CatalogPage } from '../features/catalog/pages/CatalogPage.jsx';
import { ProductDetailPage } from '../features/catalog/pages/ProductDetailPage.jsx';
import { LoginPage } from '../features/auth/pages/LoginPage.jsx';
import { RegisterPage } from '../features/auth/pages/RegisterPage.jsx';
import { ForgotPasswordPage } from '../features/auth/pages/ForgotPasswordPage.jsx';
import { ResetPasswordPage } from '../features/auth/pages/ResetPasswordPage.jsx';
import { CartPage } from '../features/cart/CartPage.jsx';
import { CheckoutPage } from '../features/cart/CheckoutPage.jsx';
import { OrdersPage } from '../features/orders/OrdersPage.jsx';
import { ReturnsTrackingPage } from '../features/orders/ReturnsTrackingPage.jsx';
import { OrderDetailPage } from '../features/orders/OrderDetailPage.jsx';
import { PaymentReturnPage } from '../features/orders/PaymentReturnPage.jsx';
import { AccountPage } from '../features/account/AccountPage.jsx';
import { SupportThreadPage } from '../features/account/SupportThreadPage.jsx';
import { useAuth } from './AuthContext.jsx';
import { adminHome, INTERNAL_ROLES } from '../features/admin/adminAccess.js';

// Helper chuyển named export thành default export để tương thích React.lazy.
const lazyNamed = (loader, exportName) =>
  lazy(() => loader().then((mod) => ({ default: mod[exportName] })));

const AdminLayout = lazyNamed(() => import('../features/admin/components/AdminLayout.jsx'), 'AdminLayout');
const CatalogMetaPage = lazyNamed(() => import('../features/admin/product/pages/CatalogMetaPage.jsx'), 'CatalogMetaPage');
const ProductListPage = lazyNamed(() => import('../features/admin/product/pages/ProductListPage.jsx'), 'ProductListPage');
const ProductCreatePage = lazyNamed(() => import('../features/admin/product/pages/ProductCreatePage.jsx'), 'ProductCreatePage');
const ProductEditPage = lazyNamed(() => import('../features/admin/product/pages/ProductEditPage.jsx'), 'ProductEditPage');
const InventoryPage = lazyNamed(() => import('../features/admin/inventory/pages/InventoryPage.jsx'), 'InventoryPage');
const AdminOrdersPage = lazyNamed(() => import('../features/admin/orders/AdminOrdersPage.jsx'), 'AdminOrdersPage');
const AdminOrderDetailPage = lazyNamed(() => import('../features/admin/orders/AdminOrderDetailPage.jsx'), 'AdminOrderDetailPage');
const AdminReturnsPage = lazyNamed(() => import('../features/admin/orders/AdminReturnsPage.jsx'), 'AdminReturnsPage');
const AdminPaymentsPage = lazyNamed(() => import('../features/admin/orders/AdminPaymentsPage.jsx'), 'AdminPaymentsPage');
const VoucherPage = lazyNamed(() => import('../features/admin/commerce/VoucherPage.jsx'), 'VoucherPage');
const DashboardPage = lazyNamed(() => import('../features/admin/commerce/DashboardPage.jsx'), 'DashboardPage');
const MarketingPage = lazyNamed(() => import('../features/admin/commerce/MarketingPage.jsx'), 'MarketingPage');
const SettingsPage = lazyNamed(() => import('../features/admin/commerce/SettingsPage.jsx'), 'SettingsPage');
const UsersPage = lazyNamed(() => import('../features/admin/people/UsersPage.jsx'), 'UsersPage');
const RolesPage = lazyNamed(() => import('../features/admin/people/RolesPage.jsx'), 'RolesPage');
const ReviewsPage = lazyNamed(() => import('../features/admin/people/ReviewsPage.jsx'), 'ReviewsPage');
const SupportAdminPage = lazyNamed(() => import('../features/admin/people/SupportAdminPage.jsx'), 'SupportAdminPage');

function withSuspense(element) {
  return <Suspense fallback={<p className="muted">Đang tải...</p>}>{element}</Suspense>;
}

function AdminIndex() {
  const { user } = useAuth();
  const home = adminHome(user);
  return home ? (
    <Navigate to={home} replace />
  ) : (
    <div className="card" role="status">
      Tài khoản chưa được cấp quyền quản trị. Vui lòng liên hệ quản trị viên.
    </div>
  );
}

function area(permission, element) {
  return <ProtectedRoute permission={permission}>{withSuspense(element)}</ProtectedRoute>;
}

/**
 * Cấu hình router chính của ứng dụng gồm khu vực cửa hàng (`/`) và khu vực quản trị (`/admin`).
 */
export const router = createBrowserRouter([
  {
    path: '/',
    element: <Layout />,
    children: [
      { index: true, element: <HomePage /> },
      {
        path: 'about',
        element: (
          <PageContainer>
            <AboutPage />
          </PageContainer>
        ),
      },
      {
        path: 'contact',
        element: (
          <PageContainer>
            <ContactPage />
          </PageContainer>
        ),
      },
      {
        path: 'catalog',
        element: (
          <PageContainer>
            <CatalogPage />
          </PageContainer>
        ),
      },
      {
        path: 'products/:id',
        element: (
          <PageContainer>
            <ProductDetailPage />
          </PageContainer>
        ),
      },
      {
        path: 'login',
        element: (
          <PageContainer>
            <LoginPage />
          </PageContainer>
        ),
      },
      {
        path: 'register',
        element: (
          <PageContainer>
            <RegisterPage />
          </PageContainer>
        ),
      },
      {
        path: 'forgot-password',
        element: (
          <PageContainer>
            <ForgotPasswordPage />
          </PageContainer>
        ),
      },
      {
        path: 'reset-password',
        element: (
          <PageContainer>
            <ResetPasswordPage />
          </PageContainer>
        ),
      },
      {
        path: 'cart',
        element: (
          <PageContainer>
            <CartPage />
          </PageContainer>
        ),
      },
      {
        path: 'checkout',
        element: (
          <ProtectedRoute>
            <PageContainer>
              <CheckoutPage />
            </PageContainer>
          </ProtectedRoute>
        ),
      },
      {
        path: 'payment/return',
        element: (
          <ProtectedRoute>
            <PageContainer>
              <PaymentReturnPage />
            </PageContainer>
          </ProtectedRoute>
        ),
      },
      {
        path: 'thanh-toan/ket-qua',
        element: (
          <ProtectedRoute>
            <PageContainer>
              <PaymentReturnPage />
            </PageContainer>
          </ProtectedRoute>
        ),
      },
      // Chuyển hướng đường dẫn /ai về trang chủ và mở sẵn khung chat AI.
      { path: 'ai', element: <Navigate to="/" replace state={{ openChat: true }} /> },
      {
        path: 'orders',
        element: (
          <ProtectedRoute>
            <PageContainer>
              <OrdersPage />
            </PageContainer>
          </ProtectedRoute>
        ),
      },
      {
        path: 'orders/:id',
        element: (
          <ProtectedRoute>
            <PageContainer>
              <OrderDetailPage />
            </PageContainer>
          </ProtectedRoute>
        ),
      },
      {
        path: 'returns',
        element: (
          <ProtectedRoute>
            <PageContainer>
              <ReturnsTrackingPage />
            </PageContainer>
          </ProtectedRoute>
        ),
      },
      {
        path: 'account',
        element: (
          <ProtectedRoute>
            <PageContainer>
              <AccountPage />
            </PageContainer>
          </ProtectedRoute>
        ),
      },
      {
        path: 'support/:id',
        element: (
          <ProtectedRoute>
            <PageContainer>
              <SupportThreadPage />
            </PageContainer>
          </ProtectedRoute>
        ),
      },
    ],
  },
  {
    path: '/admin',
    element: (
      <ProtectedRoute roles={INTERNAL_ROLES}>
        {withSuspense(<AdminLayout />)}
      </ProtectedRoute>
    ),
    children: [
      { index: true, element: <AdminIndex /> },
      { path: 'dashboard', element: area('reports.view', <DashboardPage />) },
      { path: 'categories', element: area('catalog.manage', <CatalogMetaPage />) },
      { path: 'products', element: area('catalog.manage', <ProductListPage />) },
      { path: 'products/new', element: area('catalog.manage', <ProductCreatePage />) },
      { path: 'products/:id/edit', element: area('catalog.manage', <ProductEditPage />) },
      { path: 'inventory', element: area('inventory.manage', <InventoryPage />) },
      { path: 'orders', element: area('orders.manage', <AdminOrdersPage />) },
      { path: 'orders/:id', element: area('orders.manage', <AdminOrderDetailPage />) },
      {
        path: 'returns',
        element: area(
          ['returns.manage', 'returns.view', 'returns.review', 'returns.pickup', 'returns.receive'],
          <AdminReturnsPage />
        ),
      },
      { path: 'payments', element: area('payments.manage', <AdminPaymentsPage />) },
      { path: 'commerce', element: <AdminIndex /> },
      { path: 'vouchers', element: area('marketing.manage', <VoucherPage />) },
      { path: 'operations', element: <Navigate to="/admin/support" replace /> },
      { path: 'users', element: area('users.manage', <UsersPage />) },
      { path: 'roles', element: area('users.manage', <RolesPage />) },
      { path: 'reviews', element: area('support.manage', <ReviewsPage />) },
      { path: 'support', element: area('support.manage', <SupportAdminPage />) },
      { path: 'marketing', element: area('marketing.manage', <MarketingPage />) },
      { path: 'support/:id', element: area('support.manage', <SupportThreadPage admin />) },
      {
        path: 'settings',
        element: <ProtectedRoute roles={['ADMIN']}>{withSuspense(<SettingsPage />)}</ProtectedRoute>,
      },
    ],
  },
]);
