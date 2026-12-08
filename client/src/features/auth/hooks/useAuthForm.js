import { useState } from 'react';

/**
 * Hook quản lý giá trị, trạng thái touched và kiểm tra lỗi theo từng trường cho biểu mẫu xác thực.
 * @param {Record<string, any>} initialValues
 * @param {(values: Record<string, any>) => { fieldErrors: Record<string, string>, firstError: string|null }} validateFn
 */
export function useAuthForm(initialValues, validateFn) {
  const [values, setValues] = useState(initialValues);
  const [fieldErrors, setFieldErrors] = useState({});
  const [touched, setTouched] = useState({});

  function handleChange(key, value) {
    const next = { ...values, [key]: value };
    setValues(next);
    // Chỉ kiểm tra lại lỗi khi người dùng đã chạm vào trường đó để tránh báo lỗi quá sớm lúc mới gõ.
    if (touched[key]) {
      const { fieldErrors: errs } = validateFn(next);
      setFieldErrors((prev) => ({ ...prev, [key]: errs[key] || '' }));
    }
  }

  function handleBlur(key) {
    setTouched((prev) => ({ ...prev, [key]: true }));
    const { fieldErrors: errs } = validateFn(values);
    setFieldErrors((prev) => ({ ...prev, [key]: errs[key] || '' }));
  }

  function validateAll() {
    const allTouched = Object.keys(values).reduce((acc, k) => ({ ...acc, [k]: true }), {});
    setTouched(allTouched);
    const result = validateFn(values);
    setFieldErrors(result.fieldErrors);
    return result;
  }

  return { values, fieldErrors, handleChange, handleBlur, validateAll };
}
