import { useEffect, useState } from 'react';
import { fetchCatalogMeta, fetchPublicProducts } from '../catalog.api.js';

/** Hook tải metadata (danh mục, màu sắc) và danh sách sản phẩm phân trang theo bộ lọc hiện tại. */
export function useCatalog(filters) {
  const [meta, setMeta] = useState({ categories: [], colors: [] });
  const [products, setProducts] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    fetchCatalogMeta()
      .then(setMeta)
      .catch(() => {});
  }, []);

  useEffect(() => {
    // Cờ active tránh ghi đè state khi người dùng đổi bộ lọc trước lúc request cũ hoàn tất.
    let active = true;
    setLoading(true);
    setError('');
    fetchPublicProducts(filters)
      .then((res) => {
        if (!active) return;
        setProducts(res.data || []);
        setPagination({
          page: res.meta?.page || 1,
          total: res.meta?.total || 0,
          totalPages: res.meta?.totalPages || 1,
        });
      })
      .catch((err) => {
        if (active) setError(err.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [
    filters.page,
    filters.roomType,
    filters.category,
    filters.categoryId,
    filters.colorId,
    filters.minPrice,
    filters.maxPrice,
    filters.q,
    filters.sort,
  ]);

  return { meta, products, pagination, loading, error };
}
