import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchAdminProducts, fetchProductMeta } from '../admin-product.api.js';

/**
 * Hook tải danh sách sản phẩm quản trị theo bộ lọc và trang, đồng thời tải metadata danh mục/thuộc tính.
 * @param {object} filters Bộ lọc tìm kiếm (`q`, `status`, `categoryId`).
 * @param {number} page Số trang hiện tại.
 */
export function useAdminProducts(filters, page) {
  const [products, setProducts] = useState([]);
  const [meta, setMeta] = useState({
    categories: [],
    brands: [],
    styles: [],
    colors: [],
    materials: [],
  });
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  // Đánh số phiên bản request để bỏ qua phản hồi cũ khi bộ lọc thay đổi nhanh.
  const requestVersion = useRef(0);

  const load = useCallback(
    async ({ silent = false } = {}) => {
      const version = ++requestVersion.current;
      if (!silent) setLoading(true);
      setError('');
      try {
        const prodRes = await fetchAdminProducts({ ...filters, page });
        if (version === requestVersion.current) {
          setProducts(prodRes.data || []);
          setTotal(prodRes.meta?.total || 0);
        }
      } catch (err) {
        if (version === requestVersion.current) setError(err.message);
      } finally {
        if (version === requestVersion.current) setLoading(false);
      }
    },
    [filters.q, filters.status, filters.categoryId, page]
  );

  const reloadMeta = useCallback(async (force = false) => {
    try {
      setMeta(await fetchProductMeta({ force }));
    } catch (err) {
      setError(err.message);
    }
  }, []);

  useEffect(() => {
    reloadMeta();
  }, [reloadMeta]);

  useEffect(() => {
    load();
  }, [load]);

  const reload = useCallback(() => load({ silent: true }), [load]);
  return { products, meta, total, loading, error, reload, reloadMeta };
}
