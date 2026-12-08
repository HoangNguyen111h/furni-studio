import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../../app/AuthContext.jsx';
import { useNotification } from '../../../app/NotificationContext.jsx';
import { validateRegisterForm } from '../auth.schema.js';
import { AuthInput, AuthShell } from '../components/AuthShell.jsx';
import { useAuthForm } from '../hooks/useAuthForm.js';

/**
 * Trang đăng ký tài khoản thành viên mới.
 */
export function RegisterPage() {
  const { register } = useAuth();
  const notify = useNotification();
  const navigate = useNavigate();
  const { values, fieldErrors, handleChange, handleBlur, validateAll } = useAuthForm(
    { fullName: '', email: '', phone: '', password: '' },
    validateRegisterForm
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
      await register({
        fullName: values.fullName.trim(),
        email: values.email.trim(),
        password: values.password,
        ...(values.phone.trim() ? { phone: values.phone.trim() } : {}),
      });
      notify.success('Tạo tài khoản thành công!');
      navigate('/');
    } catch (err) {
      setError(err.message);
      notify.error(err.message, 'Đăng ký thất bại');
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell
      eyebrow="Thành viên mới"
      title="Tạo tài khoản FURNI STUDIO"
      subtitle="Lưu sản phẩm yêu thích, nhận tư vấn FURNI AI và quản lý đơn hàng dễ dàng."
      footer={
        <span>
          Đã có tài khoản?{' '}
          <Link to="/login" className="text-primary font-medium hover:underline">
            Đăng nhập
          </Link>
        </span>
      }
    >
      <form noValidate onSubmit={onSubmit} className="flex flex-col gap-gutter-md">
        <AuthInput
          icon="person"
          label="Họ và tên *"
          placeholder="Nguyễn Văn A"
          value={values.fullName}
          error={fieldErrors.fullName}
          onChange={(e) => handleChange('fullName', e.target.value)}
          onBlur={() => handleBlur('fullName')}
        />

        <AuthInput
          icon="mail"
          label="Email *"
          type="email"
          placeholder="ban@example.com"
          value={values.email}
          error={fieldErrors.email}
          onChange={(e) => handleChange('email', e.target.value)}
          onBlur={() => handleBlur('email')}
        />

        <AuthInput
          icon="call"
          label="Số điện thoại (tùy chọn)"
          placeholder="0901 234 567"
          value={values.phone}
          error={fieldErrors.phone}
          onChange={(e) => handleChange('phone', e.target.value)}
          onBlur={() => handleBlur('phone')}
        />

        <AuthInput
          icon="lock"
          label="Mật khẩu (tối thiểu 8 ký tự) *"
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
          {busy ? 'Đang tạo tài khoản...' : 'Tạo tài khoản'}
        </button>
      </form>
    </AuthShell>
  );
}
