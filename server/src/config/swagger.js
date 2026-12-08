/**
 * Đặc tả OpenAPI 3.0.3 phục vụ tài liệu Swagger UI cho toàn bộ API.
 */
export const openApiSpec = {
  openapi: '3.0.3',
  info: {
    title: 'FURNI STUDIO API',
    version: '1.0.0',
    description:
      'REST API cho hệ thống Thương mại Điện tử Nội thất FURNI STUDIO (Auth, Catalog, Inventory, Cart & Checkout, Orders & Returns, Payments VNPay, Marketing, Support, AI Advisor, Reports & Settings).',
  },
  servers: [{ url: '/api/v1', description: 'API v1' }],
  components: {
    securitySchemes: {
      bearerAuth: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
      },
    },
  },
  tags: [
    { name: 'Health', description: 'Kiểm tra trạng thái hệ thống' },
    { name: 'Auth', description: 'Đăng ký, đăng nhập, refresh token, quên mật khẩu' },
    { name: 'Me', description: 'Hồ sơ cá nhân & sổ địa chỉ' },
    { name: 'Catalog', description: 'Danh mục, thuộc tính, sản phẩm & biến thể SKU' },
    { name: 'Cart & Checkout', description: 'Giỏ hàng, yêu thích & báo giá thanh toán' },
    { name: 'Orders & Returns', description: 'Đơn hàng, hoàn trả & hoàn tiền' },
    { name: 'Payments', description: 'Thanh toán VNPay & đối soát COD' },
    { name: 'Marketing', description: 'Voucher, banner & bộ sưu tập' },
    { name: 'Support & Reviews', description: 'Hỗ trợ khách hàng, thông báo & đánh giá' },
    { name: 'Admin', description: 'Báo cáo thống kê, kho vận & cấu hình hệ thống' },
  ],
  paths: {
    '/auth/register': {
      post: {
        tags: ['Auth'],
        summary: 'Đăng ký tài khoản mới',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['email', 'password', 'fullName'],
                properties: {
                  email: { type: 'string', format: 'email' },
                  password: { type: 'string', minLength: 8 },
                  fullName: { type: 'string' },
                  phone: { type: 'string' },
                },
              },
            },
          },
        },
        responses: { 201: { description: 'Đăng ký thành công' }, 409: { description: 'Email đã tồn tại' } },
      },
    },
    '/auth/login': {
      post: {
        tags: ['Auth'],
        summary: 'Đăng nhập bằng email & mật khẩu',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['email', 'password'],
                properties: {
                  email: { type: 'string', format: 'email' },
                  password: { type: 'string' },
                },
              },
            },
          },
        },
        responses: { 200: { description: 'Trả về accessToken & user' }, 401: { description: 'Sai thông tin' } },
      },
    },
    '/auth/refresh': {
      post: { tags: ['Auth'], summary: 'Làm mới accessToken bằng refresh cookie', responses: { 200: { description: 'OK' } } },
    },
    '/auth/logout': {
      post: { tags: ['Auth'], summary: 'Đăng xuất', responses: { 200: { description: 'OK' } } },
    },
    '/me': {
      get: { tags: ['Me'], summary: 'Lấy thông tin cá nhân', security: [{ bearerAuth: [] }], responses: { 200: { description: 'OK' } } },
      patch: { tags: ['Me'], summary: 'Cập nhật họ tên / số điện thoại', security: [{ bearerAuth: [] }], responses: { 200: { description: 'OK' } } },
    },
    '/me/password': {
      put: { tags: ['Me'], summary: 'Đổi mật khẩu', security: [{ bearerAuth: [] }], responses: { 200: { description: 'OK' } } },
    },
    '/me/addresses': {
      get: { tags: ['Me'], summary: 'Danh sách địa chỉ giao hàng', security: [{ bearerAuth: [] }], responses: { 200: { description: 'OK' } } },
      post: { tags: ['Me'], summary: 'Thêm địa chỉ mới', security: [{ bearerAuth: [] }], responses: { 201: { description: 'Created' } } },
    },
    '/categories': {
      get: { tags: ['Catalog'], summary: 'Danh sách danh mục sản phẩm', responses: { 200: { description: 'OK' } } },
    },
    '/products': {
      get: {
        tags: ['Catalog'],
        summary: 'Danh sách sản phẩm công khai (lọc, tìm kiếm, sắp xếp)',
        parameters: [
          { name: 'q', in: 'query', schema: { type: 'string' } },
          { name: 'categoryId', in: 'query', schema: { type: 'string' } },
          { name: 'roomType', in: 'query', schema: { type: 'string' } },
          { name: 'sort', in: 'query', schema: { type: 'string', enum: ['newest', 'price_asc', 'price_desc', 'best_selling'] } },
          { name: 'page', in: 'query', schema: { type: 'integer' } },
          { name: 'limit', in: 'query', schema: { type: 'integer' } },
        ],
        responses: { 200: { description: 'OK' } },
      },
    },
    '/products/{id}': {
      get: {
        tags: ['Catalog'],
        summary: 'Chi tiết sản phẩm, biến thể SKU, ảnh & đánh giá',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { 200: { description: 'OK' }, 404: { description: 'Not found' } },
      },
    },
    '/cart': {
      get: { tags: ['Cart & Checkout'], summary: 'Lấy giỏ hàng hiện tại', security: [{ bearerAuth: [] }], responses: { 200: { description: 'OK' } } },
    },
    '/cart/items': {
      post: { tags: ['Cart & Checkout'], summary: 'Thêm sản phẩm vào giỏ hàng', security: [{ bearerAuth: [] }], responses: { 200: { description: 'OK' } } },
    },
    '/checkout/quote': {
      post: {
        tags: ['Cart & Checkout'],
        summary: 'Tính báo giá đơn hàng (tạm tính, voucher, phí vận chuyển theo khoảng cách)',
        security: [{ bearerAuth: [] }],
        responses: { 200: { description: 'OK' } },
      },
    },
    '/orders': {
      get: { tags: ['Orders & Returns'], summary: 'Danh sách đơn hàng của khách', security: [{ bearerAuth: [] }], responses: { 200: { description: 'OK' } } },
      post: {
        tags: ['Orders & Returns'],
        summary: 'Tạo đơn hàng mới (Idempotency-Key)',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'Idempotency-Key', in: 'header', required: true, schema: { type: 'string' } }],
        responses: { 201: { description: 'Created' } },
      },
    },
    '/orders/{id}': {
      get: {
        tags: ['Orders & Returns'],
        summary: 'Chi tiết đơn hàng',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { 200: { description: 'OK' } },
      },
    },
    '/orders/{id}/payments': {
      post: {
        tags: ['Payments'],
        summary: 'Khởi tạo link thanh toán VNPay cho đơn hàng',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { 201: { description: 'Trả về paymentUrl' } },
      },
    },
    '/returns': {
      post: { tags: ['Orders & Returns'], summary: 'Gửi yêu cầu trả hàng / hoàn tiền', security: [{ bearerAuth: [] }], responses: { 201: { description: 'Created' } } },
    },
    '/coupons/available': {
      get: { tags: ['Marketing'], summary: 'Danh sách voucher đang hiệu lực', responses: { 200: { description: 'OK' } } },
    },
    '/reviews': {
      post: { tags: ['Support & Reviews'], summary: 'Gửi đánh giá sản phẩm cho đơn đã hoàn thành', security: [{ bearerAuth: [] }], responses: { 201: { description: 'Created' } } },
    },
    '/notifications': {
      get: { tags: ['Support & Reviews'], summary: 'Danh sách thông báo của người dùng', security: [{ bearerAuth: [] }], responses: { 200: { description: 'OK' } } },
    },
    '/admin/reports/overview': {
      get: {
        tags: ['Admin'],
        summary: 'Dữ liệu biểu đồ tổng quan Dashboard (doanh thu ngày, trạng thái đơn, danh mục, top sản phẩm)',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'days', in: 'query', schema: { type: 'integer', enum: [7, 14, 30] } }],
        responses: { 200: { description: 'OK' } },
      },
    },
    '/admin/settings': {
      get: { tags: ['Admin'], summary: 'Lấy cấu hình cửa hàng & phí vận chuyển', security: [{ bearerAuth: [] }], responses: { 200: { description: 'OK' } } },
      patch: { tags: ['Admin'], summary: 'Cập nhật vị trí cơ sở / phí vận chuyển', security: [{ bearerAuth: [] }], responses: { 200: { description: 'OK' } } },
    },
  },
};
