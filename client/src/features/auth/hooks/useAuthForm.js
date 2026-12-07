import { useState } from 'react';

export function useAuthForm(initialValues, validateFn) {
  const [values, setValues] = useState(initialValues);
  const [fieldErrors, setFieldErrors] = useState({});
  const [touched, setTouched] = useState({});

  function handleChange(key, value) {
    const next = { ...values, [key]: value };
    setValues(next);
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
