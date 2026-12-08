import { useState } from 'react';
import * as api from '../admin-product.api.js';

/**
 * Hook gom các thao tác tạo/cập nhật/xóa cho sản phẩm, biến thể, ảnh và thuộc tính
 * kèm trạng thái `busy` và `error` dùng chung.
 * @param {(res: any) => Promise<void>|void} [onSuccess] Callback chạy sau khi mỗi mutation thành công.
 */
export function useProductMutations(onSuccess) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function run(fn) {
    setBusy(true);
    setError('');
    try {
      const res = await fn();
      if (onSuccess) await onSuccess(res);
      return res;
    } catch (err) {
      setError(err.message);
      throw err;
    } finally {
      setBusy(false);
    }
  }

  return {
    busy,
    error,
    setError,
    createProduct: (body) => run(() => api.createProduct(body)),
    updateProduct: (id, body) => run(() => api.updateProduct(id, body)),
    createVariant: (id, body) => run(() => api.createVariant(id, body)),
    updateVariant: (id, body) => run(() => api.updateVariant(id, body)),
    uploadImage: (id, formData) => run(() => api.uploadProductImage(id, formData)),
    deleteImage: (id) => run(() => api.deleteProductImage(id)),
    createCategory: (body) => run(() => api.createCategory(body)),
    createAttribute: (type, body) => run(() => api.createAttribute(type, body)),
  };
}
