const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const VN_PHONE_REGEX = /^(?:\+84|84|0)(?:3|5|7|8|9)\d{8}$/;
const STRONG_PASSWORD_REGEX = /^(?=.*[A-Za-z])(?=.*\d).{8,128}$/;

function validateStrongPassword(password) {
  if (!password || password.length < 8) {
    return 'Mật khẩu phải có ít nhất 8 ký tự';
  }
  if (!STRONG_PASSWORD_REGEX.test(password)) {
    return 'Mật khẩu phải bao gồm cả chữ cái và chữ số';
  }
  return null;
}

export function validateLoginForm({ email, password }) {
  const fieldErrors = {};
  if (!email?.trim()) fieldErrors.email = 'Vui lòng nhập email';
  else if (!EMAIL_REGEX.test(email.trim())) fieldErrors.email = 'Email không đúng định dạng';

  if (!password) fieldErrors.password = 'Vui lòng nhập mật khẩu';

  return { fieldErrors, firstError: Object.values(fieldErrors)[0] || null };
}

export function validateRegisterForm({ fullName, email, phone, password }) {
  const fieldErrors = {};
  if (!fullName?.trim() || fullName.trim().length < 2) {
    fieldErrors.fullName = 'Họ và tên phải có ít nhất 2 ký tự';
  }
  if (!email?.trim()) fieldErrors.email = 'Vui lòng nhập email';
  else if (!EMAIL_REGEX.test(email.trim())) fieldErrors.email = 'Email không đúng định dạng';

  if (phone?.trim()) {
    const normalizedPhone = phone.replace(/[\s.-]/g, '');
    if (!VN_PHONE_REGEX.test(normalizedPhone)) {
      fieldErrors.phone = 'Số điện thoại Việt Nam không hợp lệ (VD: 0901234567 hoặc +84901234567)';
    }
  }

  const pwdErr = validateStrongPassword(password);
  if (pwdErr) fieldErrors.password = pwdErr;

  return { fieldErrors, firstError: Object.values(fieldErrors)[0] || null };
}

export function validateForgotPasswordForm({ email }) {
  const fieldErrors = {};
  if (!email?.trim()) fieldErrors.email = 'Vui lòng nhập email';
  else if (!EMAIL_REGEX.test(email.trim())) fieldErrors.email = 'Email không đúng định dạng';
  return { fieldErrors, firstError: Object.values(fieldErrors)[0] || null };
}

export function validateResetPasswordForm({ token, newPassword }) {
  const fieldErrors = {};
  if (!token?.trim() || token.trim().length < 16) {
    fieldErrors.token = 'Mã đặt lại mật khẩu không hợp lệ';
  }
  const pwdErr = validateStrongPassword(newPassword);
  if (pwdErr) fieldErrors.newPassword = pwdErr;
  return { fieldErrors, firstError: Object.values(fieldErrors)[0] || null };
}
