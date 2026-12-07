import { Errors } from '../../shared/errors.js';

export const DEFAULT_STORE_LOCATIONS = [
  {
    id: 'hcm-q3',
    name: 'Cơ sở TP.HCM (Quận 3)',
    address: '128 Nguyễn Thị Minh Khai, Quận 3, TP.HCM',
    lat: 10.776889,
    lng: 106.690497,
    isActive: true,
  },
  {
    id: 'hn-hk',
    name: 'Cơ sở Hà Nội (Hoàn Kiếm)',
    address: '45 Lý Thường Kiệt, Quận Hoàn Kiếm, Hà Nội',
    lat: 21.0245,
    lng: 105.8491,
    isActive: true,
  },
];

export function haversineKm(lat1, lng1, lat2, lng2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function parseSettingJson(raw) {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === 'object') return raw;
  try {
    return JSON.parse(raw);
  } catch {
    return raw;
  }
}

export async function shippingFee(db, method) {
  const key = method === 'EXPRESS' ? 'shipping_fee_express' : 'shipping_fee_standard';
  const [rows] = await db.query('SELECT value_json FROM system_settings WHERE setting_key = ?', [key]);
  const value = rows.length ? Number(rows[0].value_json) : NaN;
  return Number.isSafeInteger(value) && value >= 0 && value <= 10_000_000 ? value : method === 'EXPRESS' ? 150000 : 50000;
}

export async function calculateShippingQuote(db, method, deliveryCoords = null) {
  if (
    !deliveryCoords ||
    !Number.isFinite(Number(deliveryCoords.lat)) ||
    !Number.isFinite(Number(deliveryCoords.lng))
  ) {
    const fee = await shippingFee(db, method);
    return {
      fee,
      distanceKm: null,
      billableKm: null,
      nearestStoreName: null,
      freeShippingApplied: fee === 0,
    };
  }

  const [rows] = await db.query(
    'SELECT setting_key, value_json FROM system_settings WHERE setting_key IN (?)',
    [[
      'store_locations',
      'shipping_free_km',
      'shipping_per_km_standard',
      'shipping_per_km_express',
      'shipping_fee_standard',
      'shipping_fee_express',
    ]]
  );
  const map = new Map(rows.map((r) => [r.setting_key, parseSettingJson(r.value_json)]));

  const configuredStores = Array.isArray(map.get('store_locations')) ? map.get('store_locations') : DEFAULT_STORE_LOCATIONS;
  const activeStores = configuredStores.filter(
    (s) => s && s.isActive !== false && Number.isFinite(Number(s.lat)) && Number.isFinite(Number(s.lng))
  );

  if (activeStores.length === 0) {
    const fee = await shippingFee(db, method);
    return {
      fee,
      distanceKm: null,
      billableKm: null,
      nearestStoreName: null,
      freeShippingApplied: fee === 0,
    };
  }

  let nearestStore = activeStores[0];
  let minKm = Infinity;
  for (const store of activeStores) {
    const km = haversineKm(Number(store.lat), Number(store.lng), Number(deliveryCoords.lat), Number(deliveryCoords.lng));
    if (km < minKm) {
      minKm = km;
      nearestStore = store;
    }
  }

  const freeKmRaw = Number(map.get('shipping_free_km'));
  const freeKm = Number.isFinite(freeKmRaw) && freeKmRaw >= 0 ? freeKmRaw : 4;

  const perKmKey = method === 'EXPRESS' ? 'shipping_per_km_express' : 'shipping_per_km_standard';
  const perKmRaw = Number(map.get(perKmKey));
  const perKmRate =
    Number.isSafeInteger(perKmRaw) && perKmRaw >= 0 && perKmRaw <= 1_000_000
      ? perKmRaw
      : method === 'EXPRESS'
        ? 25000
        : 15000;

  // Dưới/tới 4 km: miễn phí vận chuyển; bắt đầu tính tiền từ km thứ 5
  const billableKm = minKm <= freeKm ? 0 : Math.ceil(minKm - freeKm);
  const fee = billableKm * perKmRate;

  return {
    fee,
    distanceKm: Number(minKm.toFixed(2)),
    billableKm,
    nearestStoreName: nearestStore.name,
    freeShippingApplied: fee === 0,
  };
}

export function calculateDiscount(coupon, subtotal) {
  if (!Number.isSafeInteger(subtotal) || subtotal < 0) throw Errors.badRequest('Invalid subtotal');
  const [whole, fraction = ''] = String(coupon.discount_value).split('.');
  const scaled = BigInt(whole) * 100n + BigInt((fraction + '00').slice(0, 2));
  const amount = coupon.discount_type === 'FIXED' ? scaled / 100n : (BigInt(subtotal) * scaled) / 10000n;
  const max = coupon.max_discount === null ? BigInt(subtotal) : BigInt(coupon.max_discount);
  return Number([amount, max, BigInt(subtotal)].reduce((smallest, value) => (value < smallest ? value : smallest)));
}

export async function couponDiscount(db, code, userId, subtotal, lock = false, shippingFee = 0) {
  if (!code) return { coupon: null, discount: 0, applyTo: 'ORDER' };
  const [rows] = await db.query(
    `SELECT * FROM coupons WHERE code = ? AND status = 'ACTIVE' AND starts_at <= NOW(3) AND ends_at > NOW(3) LIMIT 1 ${lock ? 'FOR UPDATE' : ''}`,
    [code.trim().toUpperCase()]
  );
  if (!rows.length) throw Errors.conflict('Voucher is invalid or expired');
  const coupon = rows[0];
  if (subtotal < Number(coupon.min_order_value)) throw Errors.conflict('Order does not meet voucher minimum');
  const [counts] = await db.query(
    "SELECT COUNT(*) AS total, SUM(user_id = ?) AS per_user FROM coupon_redemptions WHERE coupon_id = ? AND status IN ('RESERVED', 'USED')",
    [userId, coupon.id]
  );
  if ((coupon.usage_limit !== null && Number(counts[0].total) >= coupon.usage_limit) || Number(counts[0].per_user || 0) >= coupon.per_user_limit) {
    throw Errors.conflict('Voucher usage limit reached');
  }
  const applyTo = coupon.apply_to === 'SHIPPING' ? 'SHIPPING' : 'ORDER';
  const baseAmount = applyTo === 'SHIPPING' ? shippingFee : subtotal;
  const discount = calculateDiscount(coupon, baseAmount);
  return { coupon, discount, applyTo };
}
