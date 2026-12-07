const API_BASE = import.meta.env.VITE_API_BASE_URL || '/api/v1';

// Keep access token in memory only (never localStorage)
let accessToken = null;
let refreshPromise = null;

export function setAccessToken(token) {
  accessToken = token || null;
}

export function getAccessToken() {
  return accessToken;
}

export function formatVnd(value) {
  const num = Number(value || 0);
  return `${num.toLocaleString('vi-VN')} ₫`;
}

const EXACT_ERROR_MAP = {
  'Email is already registered': 'Email này đã được đăng ký',
  'Phone number is already registered': 'Số điện thoại này đã được đăng ký',
  'Invalid email or password': 'Email hoặc mật khẩu không chính xác',
  'Account is locked': 'Tài khoản đã bị khóa',
  'Account is disabled': 'Tài khoản đang bị vô hiệu hóa',
  'Missing refresh token': 'Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại',
  'Invalid or expired refresh token': 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn',
  'Invalid or expired reset token': 'Mã đặt lại mật khẩu không hợp lệ hoặc đã hết hạn',
  'Invalid reset token': 'Mã đặt lại mật khẩu không hợp lệ',
  'Current password is incorrect': 'Mật khẩu hiện tại không chính xác',
  'User not found': 'Không tìm thấy người dùng',
  'Product variant not available': 'Phiên bản sản phẩm hiện không khả dụng',
  'Insufficient available stock': 'Số lượng tồn kho khả dụng không đủ',
  'Cart item is unavailable or exceeds available stock': 'Sản phẩm tạm ngừng bán hoặc vượt quá số lượng tồn kho',
  'Cart item not found': 'Không tìm thấy sản phẩm trong giỏ hàng',
  'Shipping address not found': 'Không tìm thấy địa chỉ giao hàng',
  'Order total changed; review the latest quote': 'Tổng tiền đơn hàng đã thay đổi, vui lòng kiểm tra lại báo giá mới nhất',
  'Idempotency-Key must be 1–100 characters': 'Thiếu mã định danh giao dịch hợp lệ',
  'Idempotency-Key reused with different payload': 'Đơn hàng đang được xử lý, vui lòng tải lại trang',
  'VNPay sandbox is not configured': 'Cổng thanh toán VNPay chưa được cấu hình',
  'Order is not awaiting online payment': 'Đơn hàng không ở trạng thái chờ thanh toán trực tuyến',
  'Order not found': 'Không tìm thấy đơn hàng',
  'Payment not found': 'Không tìm thấy thông tin thanh toán',
  'Order is not eligible for return': 'Đơn hàng chưa đủ điều kiện yêu cầu trả hàng',
  'Return quantity exceeds purchased quantity': 'Số lượng trả vượt quá số lượng đã mua',
  'Duplicate return item': 'Sản phẩm trả hàng bị trùng lặp',
  'Invalid return transition': 'Không thể chuyển sang trạng thái trả hàng này',
  'Specify restock quantity for every return item': 'Vui lòng nhập số lượng nhập kho cho từng sản phẩm trả',
  'Invalid restock quantity': 'Số lượng nhập kho không hợp lệ',
  'Confirm COD collection before receiving the return': 'Vui lòng xác nhận đã thu tiền COD trước khi nhận hàng hoàn',
  'Confirm refund before resolving the return': 'Vui lòng xác nhận đã hoàn tiền trước khi đóng yêu cầu trả hàng',
  'Confirm payment collection before completing the order': 'Vui lòng xác nhận đã thu tiền trước khi hoàn tất đơn hàng',
  'Confirm physical receipt before restocking a failed delivery': 'Vui lòng xác nhận hàng giao thất bại đã về kho trước khi nhập lại',
  'Order has not shipped': 'Đơn hàng chưa ở trạng thái giao hàng để cập nhật vận đơn',
  'COD collection is not permitted for this order': 'Đơn hàng không hợp lệ để xác nhận thu COD',
  'A refund transaction reference is required': 'Vui lòng nhập mã giao dịch hoàn tiền (tối thiểu 4 ký tự)',
  'Refund is already processed or not found': 'Giao dịch hoàn tiền đã được xử lý hoặc không tồn tại',
  'Only completed purchases can be reviewed': 'Chỉ đơn hàng đã hoàn thành mới có thể gửi đánh giá',
  'Cannot publish product without at least one ACTIVE variant': 'Không thể công bố bán khi sản phẩm chưa có ít nhất 1 biến thể SKU đang hoạt động',
  'Product not found': 'Không tìm thấy sản phẩm',
  'Variant not found': 'Không tìm thấy biến thể SKU',
  'Product image not found': 'Không tìm thấy ảnh sản phẩm',
  'Invalid image file (JPEG, PNG, or WebP required)': 'File ảnh không hợp lệ (chỉ hỗ trợ JPEG, PNG hoặc WebP)',
  'Variant does not belong to this product': 'Biến thể SKU không thuộc sản phẩm này',
  'Voucher usage limit reached': 'Mã giảm giá đã hết lượt sử dụng',
  'Invalid or expired coupon': 'Mã giảm giá không hợp lệ hoặc đã hết hạn',
  'Reserved stock is inconsistent': 'Số lượng giữ chỗ tồn kho không đồng bộ',
  'Order amount exceeds supported range': 'Giá trị đơn hàng vượt quá giới hạn hỗ trợ',
  'Quote amount exceeds supported range': 'Giá trị tạm tính vượt quá giới hạn hỗ trợ',
  'File too large': 'Dung lượng file vượt quá giới hạn cho phép',
};

const PATTERN_ERROR_MAP = [
  [/^Insufficient stock for SKU (.+)$/i, (_, sku) => `Không đủ tồn kho cho mã SKU ${sku}`],
  [/^Insufficient stock for variant (.+)$/i, () => 'Số lượng tồn kho của sản phẩm đã chọn không đủ'],
  [/^Variant (.+) is not available$/i, () => 'Biến thể sản phẩm hiện không khả dụng'],
  [/^Variant (.+) not found$/i, () => 'Không tìm thấy biến thể sản phẩm'],
  [/^Cannot cancel order in status (.+)$/i, () => 'Không thể hủy đơn hàng ở trạng thái hiện tại'],
  [/^Cannot confirm receipt in status (.+)$/i, () => 'Chỉ có thể xác nhận nhận hàng khi đơn đang ở trạng thái Đã giao hàng'],
  [/^Cannot transition order from (.+) to (.+)$/i, () => 'Không thể chuyển trạng thái đơn hàng theo bước này'],
  [/^Minimum order value/i, () => 'Đơn hàng chưa đạt giá trị tối thiểu để áp dụng mã giảm giá'],
];

function translateApiError(rawMessage, status, details) {
  if (!rawMessage) {
    if (status === 401) return 'Phiên đăng nhập hết hạn, vui lòng đăng nhập lại';
    if (status === 403) return 'Bạn không có quyền thực hiện thao tác này';
    if (status === 404) return 'Không tìm thấy dữ liệu yêu cầu';
    if (status === 409) return 'Dữ liệu bị trùng hoặc xung đột trạng thái';
    if (status === 429) return 'Bạn thao tác quá nhanh, vui lòng thử lại sau';
    return 'Có lỗi xảy ra, vui lòng thử lại';
  }
  if (EXACT_ERROR_MAP[rawMessage]) return EXACT_ERROR_MAP[rawMessage];
  for (const [regex, formatter] of PATTERN_ERROR_MAP) {
    const match = rawMessage.match(regex);
    if (match) return formatter(...match);
  }
  if ((rawMessage === 'Invalid request data' || rawMessage === 'Dữ liệu gửi lên không hợp lệ') && Array.isArray(details) && details.length > 0) {
    return `Dữ liệu nhập chưa hợp lệ (${details[0].path || 'kiểm tra lại thông tin'})`;
  }
  if (/^HTTP \d+$/.test(rawMessage)) return 'Không thể kết nối máy chủ, vui lòng thử lại';
  return rawMessage;
}

export async function refreshAccessToken() {
  if (!refreshPromise) {
    refreshPromise = (async () => {
      const res = await fetch(`${API_BASE}/auth/refresh`, {
        method: 'POST',
        credentials: 'include',
      });
      if (!res.ok) {
        setAccessToken(null);
        return null;
      }
      const json = await res.json();
      const token = json.data?.accessToken || null;
      setAccessToken(token);
      return token;
    })().finally(() => {
      refreshPromise = null;
    });
  }
  return refreshPromise;
}

export async function apiRequest(path, { method = 'GET', body, headers = {}, retry = true, responseType = 'json' } = {}) {
  const isFormData = body instanceof FormData;
  const reqHeaders = { ...headers };
  if (!isFormData && body !== undefined && !reqHeaders['Content-Type']) {
    reqHeaders['Content-Type'] = 'application/json';
  }
  if (accessToken) {
    reqHeaders.Authorization = `Bearer ${accessToken}`;
  }

  const res = await fetch(`${API_BASE}${path}`, {
    method,
    credentials: 'include',
    headers: reqHeaders,
    body: isFormData ? body : body !== undefined ? JSON.stringify(body) : undefined,
  });

  if (res.status === 401 && retry && path !== '/auth/refresh' && path !== '/auth/login') {
    const newToken = await refreshAccessToken();
    if (newToken) {
      return apiRequest(path, { method, body, headers, retry: false, responseType });
    }
  }

  if (res.ok && responseType === 'blob') return res.blob();
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(translateApiError(json?.error?.message, res.status, json?.error?.details));
    err.code = json?.error?.code || 'HTTP_ERROR';
    err.status = res.status;
    err.details = json?.error?.details;
    throw err;
  }

  return json;
}
