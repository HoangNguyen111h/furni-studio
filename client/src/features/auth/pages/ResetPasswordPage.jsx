import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useNotification } from '../../../app/NotificationContext.jsx';
import { resetPassword } from '../auth.api.js';
import { validateResetPasswordForm } from '../auth.schema.js';
import { AuthInput, AuthShell } from '../components/AuthShell.jsx';
import { useAuthForm } from '../hooks/useAuthForm.js';

/**
 * Trang đặt lại mật khẩu mới bằng mã xác thực từ query string hoặc nhập tay.
 */
export function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const notify = useNotification();
  const navigate = useNavigate();
  const { values, fieldErrors, handleChange, handleBlur, validateAll } = useAuthForm(
    { token: searchParams.get('token') || '', newPassword: '' },
    validateResetPasswordForm
  );
  const [showPwd, setShowPwd] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function onSubmit(e) {
    e.preventDefault();
    const { firstError } = validateAll();
    if (firstError) {
      notify.warning(firstError, 'Thông tin chưa hợp lệ');
      return;
    }

    setError('');
    setBusy(true);
    try {
      await resetPassword(values.token.trim(), values.newPassword);
      notify.success('Đổi mật khẩu thành công, vui lòng đăng nhập lại.');
      navigate('/login');
    } catch (err) {
      setError(err.message);
      notify.error(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell
      eyebrow="Bảo mật tài khoản"
      title="Đặt lại mật khẩu mới"
      subtitle="Sau khi đổi mật khẩu thành công, các phiên đăng nhập cũ sẽ được thu hồi an toàn."
      footer={
        <Link to="/login" className="text-primary font-medium hover:underline">
          ← Quay lại đăng nhập
        </Link>
      }
    >
      <form noValidate onSubmit={onSubmit} className="flex flex-col gap-gutter-md">
        <AuthInput
          icon="key"
          label="Mã đặt lại mật khẩu"
          placeholder="Dán mã xác thực"
          value={values.token}
          error={fieldErrors.token}
          onChange={(e) => handleChange('token', e.target.value)}
          onBlur={() => handleBlur('token')}
        />

        <AuthInput
          icon="lock"
          label="Mật khẩu mới (tối thiểu 8 ký tự)"
          type={showPwd ? 'text' : 'password'}
          placeholder="Nhập mật khẩu mới"
          value={values.newPassword}
          error={fieldErrors.newPassword}
          onChange={(e) => handleChange('newPassword', e.target.value)}
          onBlur={() => handleBlur('newPassword')}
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
          {busy ? 'Đang cập nhật...' : 'Xác nhận đổi mật khẩu'}
        </button>
      </form>
    </AuthShell>
  );
}
