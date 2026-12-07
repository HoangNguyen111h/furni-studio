import { Navigate } from 'react-router-dom';
import { useAuth } from '../app/AuthContext.jsx';
import { canAccess, INTERNAL_ROLES, isInternalRole } from '../features/admin/adminAccess.js';

export function ProtectedRoute({ children, roles, permission }) {
  const { user, loading } = useAuth();

  if (loading) return <p className="muted">Đang kiểm tra phiên đăng nhập...</p>;
  if (!user) return <Navigate to="/login" replace />;
  if (roles && !roles.includes(user.role) && !(roles === INTERNAL_ROLES && isInternalRole(user.role))) return <Navigate to="/" replace />;
  if (permission && !canAccess(user, permission)) return <Navigate to="/admin" replace />;

  return children;
}
