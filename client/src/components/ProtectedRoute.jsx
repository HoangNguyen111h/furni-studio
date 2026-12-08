import { Navigate } from 'react-router-dom';
import { useAuth } from '../app/AuthContext.jsx';
import { canAccess, INTERNAL_ROLES, isInternalRole } from '../features/admin/adminAccess.js';

/**
 * Route guard kiểm tra đăng nhập, vai trò và quyền hạn trước khi render trang được bảo vệ.
 * @param {object} props
 * @param {import('react').ReactNode} props.children
 * @param {string[]} [props.roles] - Danh sách vai trò được phép truy cập.
 * @param {string|string[]} [props.permission] - Quyền chi tiết cần có trong khu vực quản trị.
 */
export function ProtectedRoute({ children, roles, permission }) {
  const { user, loading } = useAuth();

  if (loading) return <p className="muted">Đang kiểm tra phiên đăng nhập...</p>;
  if (!user) return <Navigate to="/login" replace />;
  // Cho phép mọi vai trò nội bộ khi route yêu cầu nhóm quyền INTERNAL_ROLES.
  if (roles && !roles.includes(user.role) && !(roles === INTERNAL_ROLES && isInternalRole(user.role))) {
    return <Navigate to="/" replace />;
  }
  if (permission && !canAccess(user, permission)) return <Navigate to="/admin" replace />;

  return children;
}
