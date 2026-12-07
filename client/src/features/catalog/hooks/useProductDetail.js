import { useEffect, useState } from 'react';
import { apiRequest } from '../../../services/api.js';

export function useProductDetail(id) {
  const [product, setProduct] = useState(null);
  const [related, setRelated] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    setRelated([]);
    apiRequest(`/products/${id}`)
      .then(async (res) => {
        if (!active) return;
        const p = res.data;
        setProduct(p);
        try {
          const picked = [];
          const seenIds = new Set([String(p.id)]);

          const appendUnique = (rows = []) => {
            for (const item of rows) {
              const key = String(item.id);
              if (!seenIds.has(key) && picked.length < 4) {
                seenIds.add(key);
                picked.push(item);
              }
            }
          };

          // 1. Cùng danh mục trực tiếp
          const sameCatRes = await apiRequest(`/products?categoryId=${encodeURIComponent(p.category_id)}&limit=6`);
          appendUnique(sameCatRes.data);

          // 2. Cùng danh mục cha (ví dụ các loại Bàn khác nhau)
          if (picked.length < 4) {
            const catRes = await apiRequest('/categories').catch(() => ({ data: [] }));
            const currentCat = (catRes.data || []).find((c) => String(c.id) === String(p.category_id));
            if (currentCat?.parent_id) {
              const parentRes = await apiRequest(
                `/products?categoryId=${encodeURIComponent(currentCat.parent_id)}&limit=8`
              );
              appendUnique(parentRes.data);
            }
          }

          // 3. Cùng không gian sử dụng
          if (picked.length < 4 && p.room_type) {
            const roomRes = await apiRequest(`/products?roomType=${encodeURIComponent(p.room_type)}&limit=8`);
            appendUnique(roomRes.data);
          }

          // 4. Bổ sung từ các danh mục khác để luôn đủ 4 sản phẩm
          if (picked.length < 4) {
            const anyRes = await apiRequest('/products?limit=8');
            appendUnique(anyRes.data);
          }

          if (active) setRelated(picked.slice(0, 4));
        } catch {
          if (active) setRelated([]);
        }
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
  }, [id]);

  return { product, related, loading, error };
}
