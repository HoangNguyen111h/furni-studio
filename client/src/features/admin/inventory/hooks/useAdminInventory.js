import { useCallback, useEffect, useRef, useState } from 'react';
import * as api from '../admin-inventory.api.js';

/**
 * Hook tải và đồng bộ dữ liệu quản lý kho theo tab đang chọn (`stock`, `docs`, `movements`, `suppliers`).
 * @param {boolean} lowStock Lọc các SKU có tồn kho thấp.
 * @param {string} tab Tab hiện tại trên trang kho hàng.
 * @param {number} page Số trang hiện tại.
 */
export function useAdminInventory(lowStock, tab, page) {
  const [inventories, setInventories] = useState([]);
  const [documents, setDocuments] = useState([]);
  const [movements, setMovements] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [totals, setTotals] = useState({});
  // Bộ đếm phiên bản request để bỏ qua kết quả trả về muộn khi đổi tab/trang nhanh.
  const requestVersion = useRef(0);

  const load = useCallback(
    async ({ silent = false } = {}) => {
      const version = ++requestVersion.current;
      if (!silent) setLoading(true);
      setError('');
      try {
        if (tab === 'docs') {
          const [docs, stock, vendors] = await Promise.all([
            api.fetchStockDocuments(page),
            api.fetchInventories({ limit: 100 }),
            api.fetchSuppliers(1, 100),
          ]);
          if (version !== requestVersion.current) return;
          setDocuments(docs.data || []);
          setInventories(stock.data || []);
          setSuppliers(vendors.data || []);
          setTotals((previous) => ({
            ...previous,
            docs: docs.meta?.total ?? 0,
            stock: stock.meta?.total ?? 0,
            suppliers: vendors.meta?.total ?? 0,
          }));
        } else {
          const requests = {
            stock: () => api.fetchInventories({ lowStock, page }),
            movements: () => api.fetchMovements(page),
            suppliers: () => api.fetchSuppliers(page),
          };
          const res = await requests[tab]();
          if (version !== requestVersion.current) return;
          ({ stock: setInventories, movements: setMovements, suppliers: setSuppliers })[tab](
            res.data || []
          );
          setTotals((previous) => ({ ...previous, [tab]: res.meta?.total ?? 0 }));
        }
      } catch (err) {
        if (version === requestVersion.current) setError(err.message);
      } finally {
        if (version === requestVersion.current) setLoading(false);
      }
    },
    [lowStock, tab, page]
  );

  useEffect(() => {
    load();
  }, [load]);

  const reload = useCallback(() => load({ silent: true }), [load]);
  return { inventories, documents, movements, suppliers, totals, loading, error, reload };
}
