import { findWorkCounts } from './workQueue.repository.js';
import { findTabViews, markTabViewsSeen } from '../../shared/tabViews.repository.js';

const PERMISSION_BY_METRIC = {
  products: 'catalog.manage',
  orders: 'orders.manage',
  returns: ['returns.manage', 'returns.review', 'returns.pickup', 'returns.receive'],
  payments: 'payments.manage',
  low_stock: 'inventory.manage',
  stock_documents: 'inventory.manage',
  support: 'support.manage',
};

export async function getWorkQueue(user) {
  const allowed = new Set(Object.entries(PERMISSION_BY_METRIC)
    .filter(([, permission]) => user.role === 'ADMIN' || (Array.isArray(permission) ? permission.some((code) => user.permissions.includes(code)) : user.permissions.includes(permission)))
    .map(([key]) => key));
  const rows = await findWorkCounts(allowed, await findTabViews(user.id));
  return Object.fromEntries(Object.entries(rows).map(([key, value]) => [key, value === null ? null : Number(value)]));
}

export async function markWorkQueueSeen(user, tab) {
  const keys = {
    products: ['products'], inventory: ['low_stock', 'stock_documents'],
    orders: ['orders'], returns: ['returns'], payments: ['payments'], operations: ['support'],
  }[tab];
  if (!keys) return false;
  const allowed = keys.filter((key) => {
    const permission = PERMISSION_BY_METRIC[key];
    return user.role === 'ADMIN' || (Array.isArray(permission) ? permission.some((code) => user.permissions.includes(code)) : user.permissions.includes(permission));
  });
  if (allowed.length) await markTabViewsSeen(user.id, allowed.map((key) => `admin.${key}`));
  return true;
}
