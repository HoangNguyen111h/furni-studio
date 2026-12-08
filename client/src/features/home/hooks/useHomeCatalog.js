import { useEffect, useState } from 'react';
import { fetchFeaturedProducts, fetchHomeCategories } from '../home.api.js';

/**
 * Hook tải song song danh mục và sản phẩm nổi bật cho trang chủ.
 * @returns {{ categories: Array<object>, products: Array<object> }}
 */
export function useHomeCatalog() {
  const [categories, setCategories] = useState([]);
  const [products, setProducts] = useState([]);

  useEffect(() => {
    let active = true;
    // Dùng allSettled để một API lỗi không làm trắng phần dữ liệu còn lại trên trang chủ.
    Promise.allSettled([fetchHomeCategories(), fetchFeaturedProducts()]).then(([catRes, prodRes]) => {
      if (!active) return;
      if (catRes.status === 'fulfilled') setCategories(catRes.value.data || []);
      if (prodRes.status === 'fulfilled') setProducts(prodRes.value.data || []);
    });
    return () => {
      active = false;
    };
  }, []);

  return { categories, products };
}
