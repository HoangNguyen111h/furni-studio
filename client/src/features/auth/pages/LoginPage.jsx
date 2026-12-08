import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../../app/AuthContext.jsx';
import { useNotification } from '../../../app/NotificationContext.jsx';
import { validateLoginForm } from '../auth.schema.js';
import { AuthInput, AuthShell } from '../components/AuthShell.jsx';
import { useAuthForm } from '../hooks/useAuthForm.js';
import { INTERNAL_ROLES } from '../../admin/adminAccess.js';

/**
 * Trang đăng nhập tài khoản khách hàng hoặc nhân sự nội bộ.
 */
export function LoginPage() {
  const { login } = useAuth();
  const notify = useNotification();
  const navigate = useNavigate();
  const location = useLocation();
  const { values, fieldErrors, handleChange, handleBlur, validateAll } = useAuthForm(
    { email: '', password: '' },
    validateLoginForm
  );
  const [showPwd, setShowPwd] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function onSubmit(e) {
    e.preventDefault();
    const { firstError } = validateAll();
    if (firstError) {
      setError('');
      notify.warning(firstError, 'Thông tin chưa hợp lệ');
      return;
    }

    setError('');
    setBusy(true);
    try {
      const user = await login(values.email.trim(), values.password);
      notify.success(`Xin chào ${user.fullName || user.email}`);
      // Chỉ cho phép chuyển hướng về trang sản phẩm hoặc checkout để tránh open-redirect qua state.
      const returnTo = location.state?.returnTo;
      const isSafeCheckout = returnTo === '/checkout' || returnTo === '/checkout?mode=buy_now';
      const safeReturn =
        typeof returnTo === 'string' && (returnTo.startsWith('/products/') || isSafeCheckout) ? returnTo : '/';
      navigate(
        INTERNAL_ROLES.includes(user.role) ? '/admin' : safeReturn,
        location.state?.buyNowItem ? { state: { buyNowItem: location.state.buyNowItem } } : undefined
      );
    } catch (err) {
      setError(err.message);
      notify.error(err.message, 'Đăng nhập thất bại');
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell
      eyebrow="Chào mừng trở lại"
      title="Đăng nhập tài khoản"
      subtitle="Tiếp tục khám phá bộ sưu tập nội thất và không gian AI của bạn."
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Link to="/forgot-password" className="hover:text-primary underline">
            Quên mật khẩu?
          </Link>
          <span>
            Chưa có tài khoản?{' '}
            <Link to="/register" className="text-primary font-medium hover:underline">
              Đăng ký ngay
            </Link>
          </span>
        </div>
      }
    >
      <form noValidate onSubmit={onSubmit} className="flex flex-col gap-gutter-md">
        <AuthInput
          icon="mail"
          label="Email"
          type="email"
          placeholder="ban@example.com"
          value={values.email}
          error={fieldErrors.email}
          onChange={(e) => handleChange('email', e.target.value)}
          onBlur={() => handleBlur('email')}
        />

        <AuthInput
          icon="lock"
          label="Mật khẩu"
          type={showPwd ? 'text' : 'password'}
          placeholder="Nhập mật khẩu"
          value={values.password}
          error={fieldErrors.password}
          onChange={(e) => handleChange('password', e.target.value)}
          onBlur={() => handleBlur('password')}
          rightAction={
            <button
              type="button"
              onClick={() => setShowPwd((v) => !v)}
              aria-label={showPwd ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
              className="p-1.5 text-on-surface-variant hover:text-on-surface cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                {showPwd ? 'visibility_off' : 'visibility'}
              </span>
            </button>
          }
        />

        {error && (
          <div className="p-3 rounded bg-error-container text-on-error-container text-body-sm font-medium">
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={busy}
          className="h-11 px-gutter-lg rounded bg-primary text-on-primary hover:bg-on-primary-container transition-colors duration-state-change font-label text-label-lg cursor-pointer disabled:opacity-50"
        >
          {busy ? 'Đang đăng nhập...' : 'Đăng nhập'}
        </button>
      </form>
    </AuthShell>
  );
}
