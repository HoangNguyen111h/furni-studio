import { loadDashboard } from './dashboard.repository.js';

export function buildDashboard(days, rows) {
  const [orders, costs, refunds, returnedCosts, inventory, customers,
    dailyOrders, dailySales, ordersByStatus, revenueByCategory, topProducts, paymentMethods] = rows;
  const gross = BigInt(orders[0].goods_revenue);
  const refunded = BigInt(refunds[0].amount);
  const netCost = BigInt(costs[0].amount) - BigInt(returnedCosts[0].amount);
  const daysByDate = new Map(dailyOrders.map((row) => [row.day, {
    day: row.day, order_count: row.order_count, revenue: '0', completed_revenue: '0',
  }]));
  for (const row of dailySales) {
    const item = daysByDate.get(row.day) || { day: row.day, order_count: 0 };
    item.revenue = row.revenue;
    item.completed_revenue = row.revenue;
    daysByDate.set(row.day, item);
  }
  return {
    days,
    sales: {
      completed_orders: orders[0].completed_orders,
      net_goods_revenue: String(gross - refunded),
      gross_profit: String(gross - refunded - netCost),
    },
    inventory: inventory[0],
    customers: customers[0],
    overview: {
      dailyRevenue: [...daysByDate.values()].sort((a, b) => a.day.localeCompare(b.day)),
      ordersByStatus, revenueByCategory, topProducts, paymentMethods,
    },
  };
}

export async function getDashboard(days) {
  return buildDashboard(days, await loadDashboard(days));
}
