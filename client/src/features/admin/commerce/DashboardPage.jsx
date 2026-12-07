import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiRequest, formatVnd } from '../../../services/api.js';
import { getStatusMeta, ORDER_STATUS_META, PAYMENT_METHOD_LABELS } from '../../orders/orderLabels.js';
import { AdminPageHeader, StatCard } from '../components/AdminUi.jsx';

const DONUT_COLORS = [
  '#2E7D32', // COMPLETED / success
  '#B85D43', // primary terracotta
  '#53634F', // secondary sage
  '#C89D3C', // warning amber
  '#4F6D7A', // slate blue
  '#8C8F8A', // neutral
  '#B3261E', // error red
  '#6F4E37', // walnut
];

function fillDailySeries(rawRows = [], days = 14) {
  const byDay = new Map(rawRows.map((r) => [r.day, r]));
  const result = [];
  const today = new Date();
  for (let i = days - 1; i >= 0; i -= 1) {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i);
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    const key = `${yyyy}-${mm}-${dd}`;
    const hit = byDay.get(key);
    result.push({
      day: key,
      label: `${dd}/${mm}`,
      orderCount: Number(hit?.order_count || 0),
      revenue: Number(hit?.revenue || 0),
      completedRevenue: Number(hit?.completed_revenue || 0),
    });
  }
  return result;
}

function formatCompactVnd(val) {
  const num = Number(val || 0);
  if (num >= 1_000_000_000) return `${(num / 1_000_000_000).toFixed(1)} tỷ`;
  if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(1)} tr`;
  if (num >= 1_000) return `${Math.round(num / 1_000)}k`;
  return String(num);
}

function RevenueComboChart({ series }) {
  const [hoverIdx, setHoverIdx] = useState(null);

  const width = 760;
  const height = 270;
  const pad = { top: 20, right: 20, bottom: 34, left: 56 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const maxRev = Math.max(1_000_000, ...series.map((d) => d.revenue));
  const maxOrders = Math.max(1, ...series.map((d) => d.orderCount));

  const points = series.map((d, i) => {
    const x = pad.left + (series.length === 1 ? plotW / 2 : (i / (series.length - 1)) * plotW);
    const y = pad.top + plotH - (d.revenue / maxRev) * plotH;
    const barH = (d.orderCount / maxOrders) * (plotH * 0.45);
    return { ...d, x, y, barH };
  });

  const linePath = points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
  const areaPath =
    points.length > 0
      ? `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${(pad.top + plotH).toFixed(1)} L ${points[0].x.toFixed(1)} ${(pad.top + plotH).toFixed(1)} Z`
      : '';

  const yTicks = [0, 0.25, 0.5, 0.75, 1];
  const activePoint = hoverIdx !== null ? points[hoverIdx] : null;
  const labelStep = series.length > 16 ? 3 : series.length > 10 ? 2 : 1;

  return (
    <div className="relative">
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto overflow-visible select-none">
        <defs>
          <linearGradient id="revAreaGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#B85D43" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#B85D43" stopOpacity="0.02" />
          </linearGradient>
        </defs>

        {/* Horizontal gridlines */}
        {yTicks.map((t) => {
          const y = pad.top + plotH - t * plotH;
          return (
            <g key={t}>
              <line
                x1={pad.left}
                x2={width - pad.right}
                y1={y}
                y2={y}
                stroke="currentColor"
                className="text-outline-variant/60"
                strokeDasharray={t === 0 ? undefined : '3 3'}
              />
              <text
                x={pad.left - 8}
                y={y + 4}
                textAnchor="end"
                className="fill-on-surface-variant text-[11px]"
              >
                {formatCompactVnd(maxRev * t)}
              </text>
            </g>
          );
        })}

        {/* Order count background bars */}
        {points.map((p, i) => (
          <rect
            key={p.day}
            x={p.x - 6}
            y={pad.top + plotH - p.barH}
            width={12}
            height={Math.max(0, p.barH)}
            rx={2}
            fill="#53634F"
            opacity={hoverIdx === i ? 0.55 : 0.22}
          />
        ))}

        {/* Area + Line */}
        {areaPath && <path d={areaPath} fill="url(#revAreaGrad)" />}
        {linePath && <path d={linePath} fill="none" stroke="#B85D43" strokeWidth="2.5" strokeLinejoin="round" />}

        {/* Data dots + X labels + Invisible hover hitboxes */}
        {points.map((p, i) => (
          <g key={p.day}>
            <circle
              cx={p.x}
              cy={p.y}
              r={hoverIdx === i ? 5.5 : 3.5}
              fill="#B85D43"
              stroke="#FFFFFF"
              strokeWidth="1.5"
            />
            {i % labelStep === 0 && (
              <text
                x={p.x}
                y={height - 8}
                textAnchor="middle"
                className="fill-on-surface-variant text-[11px]"
              >
                {p.label}
              </text>
            )}
            <rect
              x={p.x - plotW / Math.max(points.length, 1) / 2}
              y={pad.top}
              width={plotW / Math.max(points.length, 1)}
              height={plotH}
              fill="transparent"
              className="cursor-pointer"
              onMouseEnter={() => setHoverIdx(i)}
              onMouseLeave={() => setHoverIdx(null)}
            />
          </g>
        ))}
      </svg>

      {activePoint && (
        <div className="mt-2 px-3 py-2 rounded-md border border-outline-variant bg-surface-container-low flex flex-wrap items-center justify-between gap-3 text-body-sm">
          <span className="font-title font-semibold text-on-surface">Ngày {activePoint.label}</span>
          <span className="text-primary font-semibold tabular-nums">
            Doanh thu: {formatVnd(activePoint.revenue)}
          </span>
          <span className="text-secondary font-medium tabular-nums">
            Số đơn: {activePoint.orderCount} đơn
          </span>
        </div>
      )}
    </div>
  );
}

function StatusDonutChart({ rows = [] }) {
  const [hoverIdx, setHoverIdx] = useState(null);
  const total = rows.reduce((sum, r) => sum + Number(r.count || 0), 0);

  const size = 180;
  const stroke = 26;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;

  let offset = 0;
  const slices = rows.map((r, idx) => {
    const count = Number(r.count || 0);
    const ratio = total > 0 ? count / total : 0;
    const length = ratio * circumference;
    const color =
      r.status === 'COMPLETED'
        ? '#2E7D32'
        : r.status === 'CANCELLED'
          ? '#B3261E'
          : DONUT_COLORS[idx % DONUT_COLORS.length];
    const slice = {
      ...r,
      count,
      percent: Math.round(ratio * 100),
      dasharray: `${length} ${circumference - length}`,
      dashoffset: -offset,
      color,
    };
    offset += length;
    return slice;
  });

  if (total === 0) {
    return <p className="text-body-sm text-on-surface-variant m-0 py-6 text-center">Chưa có dữ liệu đơn hàng.</p>;
  }

  return (
    <div className="flex flex-col items-center gap-gutter-md">
      <div className="relative w-[180px] h-[180px]">
        <svg viewBox={`0 0 ${size} ${size}`} className="w-full h-full -rotate-90">
          {slices.map((s, idx) => (
            <circle
              key={s.status}
              cx={size / 2}
              cy={size / 2}
              r={radius}
              fill="transparent"
              stroke={s.color}
              strokeWidth={hoverIdx === idx ? stroke + 4 : stroke}
              strokeDasharray={s.dasharray}
              strokeDashoffset={s.dashoffset}
              className="transition-all cursor-pointer"
              onMouseEnter={() => setHoverIdx(idx)}
              onMouseLeave={() => setHoverIdx(null)}
            />
          ))}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
          <span className="font-headline text-headline-md text-on-surface tabular-nums">
            {hoverIdx !== null ? slices[hoverIdx].count : total}
          </span>
          <span className="font-label text-label-sm text-on-surface-variant">
            {hoverIdx !== null ? getStatusMeta(slices[hoverIdx].status, ORDER_STATUS_META).label : 'Tổng đơn'}
          </span>
        </div>
      </div>

      <div className="w-full flex flex-col gap-1.5">
        {slices.map((s, idx) => {
          const meta = getStatusMeta(s.status, ORDER_STATUS_META);
          return (
            <div
              key={s.status}
              onMouseEnter={() => setHoverIdx(idx)}
              onMouseLeave={() => setHoverIdx(null)}
              className="flex items-center justify-between gap-2 text-body-sm px-2 py-1 rounded hover:bg-surface-container-low cursor-default"
            >
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: s.color }} />
                <span className="truncate">{meta.label}</span>
              </div>
              <span className="tabular-nums font-medium shrink-0">
                {s.count} ({s.percent}%)
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function DashboardPage() {
  const [days, setDays] = useState(14);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [sales, setSales] = useState({});
  const [inventory, setInventory] = useState({});
  const [customers, setCustomers] = useState({});
  const [overview, setOverview] = useState({
    dailyRevenue: [],
    ordersByStatus: [],
    revenueByCategory: [],
    topProducts: [],
    paymentMethods: [],
    topVouchers: [],
  });

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const { data } = await apiRequest(`/admin/reports/dashboard?days=${days}`);
      setSales(data.sales);
      setInventory(data.inventory);
      setCustomers(data.customers);
      setOverview(data.overview);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [days]);

  useEffect(() => {
    load();
  }, [load]);

  const series = useMemo(() => fillDailySeries(overview.dailyRevenue, days), [overview.dailyRevenue, days]);
  const totalOrders = useMemo(
    () => (overview.ordersByStatus || []).reduce((sum, r) => sum + Number(r.count || 0), 0),
    [overview.ordersByStatus]
  );
  const maxCategoryRev = Math.max(1, ...(overview.revenueByCategory || []).map((c) => Number(c.revenue || 0)));
  const maxProductRev = Math.max(1, ...(overview.topProducts || []).map((p) => Number(p.revenue || 0)));
  const totalPaymentOrders = Math.max(
    1,
    (overview.paymentMethods || []).reduce((sum, pm) => sum + Number(pm.count || 0), 0)
  );

  return (
    <section className="flex flex-col gap-gutter-lg">
      <AdminPageHeader
        eyebrow="Tổng quan kinh doanh"
        title="Dashboard thống kê"
        subtitle="Theo dõi doanh thu, đơn hàng, sản phẩm bán chạy, danh mục và tình trạng kho hàng theo thời gian thực."
        actions={
          <div className="flex items-center gap-2">
            {[7, 14, 30].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setDays(d)}
                className={`px-3 py-1.5 rounded font-label text-label-md border cursor-pointer transition-colors ${
                  days === d
                    ? 'bg-primary text-on-primary border-primary'
                    : 'bg-surface-container-lowest text-on-surface-variant border-outline-variant hover:border-primary'
                }`}
              >
                {d} ngày
              </button>
            ))}
            <button type="button" className="btn btn-outline" onClick={load} disabled={loading}>
              Làm mới
            </button>
          </div>
        }
      />

      {error && <p className="error-text m-0" role="alert">{error}</p>}

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-md">
        <StatCard
          icon="payments"
          label="Doanh thu thuần"
          value={formatVnd(sales.net_goods_revenue || 0)}
          hint={`Lợi nhuận gộp: ${formatVnd(sales.gross_profit || 0)}`}
          tone="success"
        />
        <StatCard
          icon="receipt_long"
          label="Tổng đơn hàng"
          value={totalOrders}
          hint={`Hoàn thành: ${sales.completed_orders || 0} đơn`}
        />
        <StatCard
          icon="group"
          label="Khách hàng"
          value={customers.customers || 0}
          hint={`Đã mua hàng: ${customers.buyers || 0} khách`}
        />
        <StatCard
          icon="inventory_2"
          label="Tồn kho hiện tại"
          value={inventory.total_on_hand || 0}
          hint={`SKU sắp hết: ${inventory.low_stock_skus || 0} / ${inventory.total_skus || 0}`}
          tone={Number(inventory.low_stock_skus || 0) > 0 ? 'warning' : 'default'}
        />
      </div>

      {/* Row 1: Revenue Line/Bar Combo + Order Status Donut */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
        <div className="lg:col-span-8 card p-gutter-lg flex flex-col gap-gutter-md">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-outline-variant pb-3">
            <div>
              <h2 className="font-headline text-headline-sm m-0">Biểu đồ doanh thu &amp; đơn hàng ({days} ngày qua)</h2>
              <p className="font-body text-body-sm text-on-surface-variant m-0 mt-0.5">
                Đường màu cam: doanh thu theo ngày · Cột màu rêu: số đơn phát sinh (rê chuột để xem chi tiết)
              </p>
            </div>
            <div className="flex items-center gap-4 text-label-sm">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-0.5 bg-primary inline-block" /> Doanh thu
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-secondary/40 inline-block" /> Số đơn
              </span>
            </div>
          </div>

          {loading ? (
            <div className="py-12 text-center text-on-surface-variant">Đang tải biểu đồ...</div>
          ) : (
            <RevenueComboChart series={series} />
          )}
        </div>

        <div className="lg:col-span-4 card p-gutter-lg flex flex-col gap-gutter-md">
          <div className="border-b border-outline-variant pb-3">
            <h2 className="font-headline text-headline-sm m-0">Cơ cấu trạng thái đơn</h2>
          </div>
          {loading ? (
            <div className="py-12 text-center text-on-surface-variant">Đang tải...</div>
          ) : (
            <StatusDonutChart rows={overview.ordersByStatus} />
          )}
        </div>
      </div>

      {/* Row 2: Revenue by Category + Top Selling Products & Payment Methods */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
        <div className="lg:col-span-6 card p-gutter-lg flex flex-col gap-gutter-md">
          <div className="border-b border-outline-variant pb-3 flex items-center justify-between">
            <h2 className="font-headline text-headline-sm m-0">Doanh thu theo danh mục</h2>
            <Link to="/admin/categories" className="font-label text-label-md text-primary hover:underline">
              Danh mục →
            </Link>
          </div>

          {(overview.revenueByCategory || []).length === 0 ? (
            <p className="text-body-sm text-on-surface-variant m-0 py-6 text-center">Chưa có dữ liệu bán hàng theo danh mục.</p>
          ) : (
            <div className="flex flex-col gap-3">
              {overview.revenueByCategory.map((cat) => {
                const pct = Math.max(4, Math.round((Number(cat.revenue || 0) / maxCategoryRev) * 100));
                return (
                  <div key={cat.category_name} className="flex flex-col gap-1">
                    <div className="flex items-center justify-between text-body-sm">
                      <span className="font-medium text-on-surface">{cat.category_name}</span>
                      <span className="tabular-nums text-on-surface-variant">
                        <strong className="text-on-surface">{formatVnd(cat.revenue)}</strong> · {cat.units_sold} sp
                      </span>
                    </div>
                    <div className="w-full h-2.5 rounded-full bg-surface-container-low overflow-hidden">
                      <div
                        className="h-full rounded-full bg-primary transition-all duration-500"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="lg:col-span-6 flex flex-col gap-gutter-lg">
          <div className="card p-gutter-lg flex flex-col gap-gutter-md">
            <div className="border-b border-outline-variant pb-3 flex items-center justify-between">
              <h2 className="font-headline text-headline-sm m-0">Top sản phẩm bán chạy</h2>
              <Link to="/admin/products" className="font-label text-label-md text-primary hover:underline">
                Sản phẩm →
              </Link>
            </div>

            {(overview.topProducts || []).length === 0 ? (
              <p className="text-body-sm text-on-surface-variant m-0 py-4 text-center">Chưa có sản phẩm nào được đặt.</p>
            ) : (
              <div className="flex flex-col gap-3">
                {overview.topProducts.map((p, idx) => {
                  const pct = Math.max(4, Math.round((Number(p.revenue || 0) / maxProductRev) * 100));
                  return (
                    <div key={p.id} className="flex flex-col gap-1">
                      <div className="flex items-center justify-between gap-2 text-body-sm">
                        <Link to={`/admin/products/${p.id}/edit`} className="font-medium text-on-surface hover:text-primary truncate">
                          #{idx + 1} {p.name}
                        </Link>
                        <span className="tabular-nums shrink-0 text-on-surface-variant">
                          <strong className="text-primary">{formatVnd(p.revenue)}</strong> ({p.units_sold} cái)
                        </span>
                      </div>
                      <div className="w-full h-2 rounded-full bg-surface-container-low overflow-hidden">
                        <div className="h-full rounded-full bg-secondary" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="card p-gutter-lg flex flex-col gap-gutter-md">
            <div className="border-b border-outline-variant pb-3">
              <h2 className="font-headline text-headline-sm m-0">Tỷ trọng phương thức thanh toán</h2>
            </div>

            {(overview.paymentMethods || []).length === 0 ? (
              <p className="text-body-sm text-on-surface-variant m-0">Chưa có dữ liệu thanh toán.</p>
            ) : (
              <div className="flex flex-col gap-3">
                {overview.paymentMethods.map((pm) => {
                  const pct = Math.round((Number(pm.count || 0) / totalPaymentOrders) * 100);
                  return (
                    <div key={pm.payment_method} className="flex flex-col gap-1">
                      <div className="flex items-center justify-between text-body-sm">
                        <span className="font-medium">
                          {PAYMENT_METHOD_LABELS[pm.payment_method] || pm.payment_method}
                        </span>
                        <span className="tabular-nums text-on-surface-variant">
                          {pm.count} đơn ({pct}%) · {formatVnd(pm.total_amount)}
                        </span>
                      </div>
                      <div className="w-full h-2.5 rounded-full bg-surface-container-low overflow-hidden">
                        <div
                          className={`h-full rounded-full ${pm.payment_method === 'ONLINE' ? 'bg-primary' : 'bg-secondary'}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
