import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useNotification } from '../../../app/NotificationContext.jsx';
import { requestPasswordReset } from '../auth.api.js';
import { validateForgotPasswordForm } from '../auth.schema.js';
import { AuthInput, AuthShell } from '../components/AuthShell.jsx';
import { useAuthForm } from '../hooks/useAuthForm.js';

/**
 * Trang yêu cầu gửi mã đặt lại mật khẩu qua email.
 */
export function ForgotPasswordPage() {
  const notify = useNotification();
  const { values, fieldErrors, handleChange, handleBlur, validateAll } = useAuthForm(
    { email: '' },
    validateForgotPasswordForm
  );
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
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
      const res = await requestPasswordReset(values.email.trim());
      setResult(res.data);
      notify.info('Yêu cầu đặt lại mật khẩu đã được ghi nhận.');
    } catch (err) {
      setError(err.message);
      notify.error(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell
      eyebrow="Khôi phục truy cập"
      title="Quên mật khẩu"
      subtitle="Nhập email đã đăng ký để nhận mã đặt lại mật khẩu có hiệu lực trong 15 phút."
      footer={
        <Link to="/login" className="text-primary font-medium hover:underline">
          ← Quay lại đăng nhập
        </Link>
      }
    >
      <form noValidate onSubmit={onSubmit} className="flex flex-col gap-gutter-md">
        <AuthInput
          icon="mail"
          label="Email tài khoản"
          type="email"
          placeholder="ban@example.com"
          value={values.email}
          error={fieldErrors.email}
          onChange={(e) => handleChange('email', e.target.value)}
          onBlur={() => handleBlur('email')}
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
          {busy ? 'Đang gửi yêu cầu...' : 'Gửi mã đặt lại mật khẩu'}
        </button>
      </form>

      {result?.accepted && (
        <div className="p-gutter-md rounded bg-success-container text-on-success-container text-body-sm">
          <p className="m-0">Nếu email tồn tại và đang hoạt động, mã đặt lại mật khẩu đã được tạo.</p>
          {result.devResetToken && (
            <p className="mt-2 mb-0">
              <Link to={`/reset-password?token=${result.devResetToken}`} className="underline font-semibold">
                Mở trang đặt lại mật khẩu (Dev token) →
              </Link>
            </p>
          )}
        </div>
      )}
    </AuthShell>
  );
}
