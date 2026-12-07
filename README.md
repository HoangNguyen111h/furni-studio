# FURNI STUDIO — Nền tảng Thương mại Điện tử Nội thất & Tư vấn Không gian AI

**FURNI STUDIO** là hệ thống web thương mại điện tử chuyên về nội thất phong cách **Japandi & Bắc Âu (Scandinavian)**, kết hợp **tư vấn bố trí không gian bằng AI (Gemini)**, **tính phí vận chuyển theo khoảng cách thực tế từ hệ thống cơ sở cửa hàng**, **thanh toán VNPay / COD**, và **bảng điều khiển quản trị (Admin Dashboard)** toàn diện.

---

## Tính năng nổi bật

### 1. Trang người dùng (Storefront)
- **Trang chủ**: Hero editorial, danh mục thiết kế tự động trượt 1 hàng, AI Studio showcase, Top 3 sản phẩm bán chạy nhất từ dữ liệu thực tế.
- **Danh mục & Tìm kiếm**: Lọc theo không gian sử dụng, danh mục cha/con, màu sắc, khoảng giá, từ khóa tìm kiếm nhanh trên thanh điều hướng.
- **Chi tiết sản phẩm**:
  - Hiệu ứng phóng to soi chi tiết ảnh sản phẩm khi di chuột.
  - Chọn biến thể SKU theo màu sắc, chất liệu, kích thước, giá bán & tồn kho khả dụng.
  - **So sánh sản phẩm cùng danh mục** trực tiếp trong modal.
  - Sản phẩm tương tự, đánh giá đã kiểm duyệt từ người mua.
- **Giỏ hàng & Thanh toán**:
  - Hỗ trợ giỏ hàng khách vãng lai (`localStorage`) tự động đồng bộ khi đăng nhập.
  - Định vị bản đồ giao hàng (`OpenStreetMap / Nominatim` + GPS), tự động tính phí vận chuyển theo khoảng cách tới cơ sở gần nhất (**miễn phí dưới 4 km, tính phí từ km thứ 5**).
  - Áp dụng mã giảm giá (Voucher) khả dụng, thanh toán **COD** hoặc **VNPay**.
- **Tài khoản & Đơn hàng**:
  - Quản lý hồ sơ, đổi mật khẩu, sổ địa chỉ, sản phẩm yêu thích, thông báo trạng thái đơn hàng theo thời gian thực, hỗ trợ khách hàng.
  - Theo dõi tiến trình đơn hàng 5 bước có icon, yêu cầu trả hàng/hoàn tiền, đánh giá sản phẩm khi đơn hoàn thành.

### 2. Trang quản trị (Admin & Staff)
- **Dashboard thống kê**: Biểu đồ doanh thu & đơn hàng theo ngày (7/14/30 ngày), biểu đồ Donut cơ cấu trạng thái đơn, doanh thu theo danh mục, top sản phẩm bán chạy, tỷ trọng phương thức thanh toán.
- **Quản lý Sản phẩm & Biến thể SKU**: Tạo/sửa sản phẩm, thêm/sửa SKU (hỗ trợ nhập tay màu sắc, chất liệu, không gian), quản lý ảnh Cloudinary, lưu tập trung một lần.
- **Quản lý Kho vận**: Tồn kho, phiếu nhập/điều chỉnh/nhập trả kho, lịch sử biến động kho, nhà cung cấp.
- **Quản lý Đơn hàng, Hoàn trả & Thanh toán**: Xử lý vòng đời đơn hàng, xác nhận thu COD, duyệt yêu cầu trả hàng/hoàn tiền, đối soát giao dịch.
- **Voucher, Marketing & Hệ thống**: Tạo/bật-tắt voucher, banner & bộ sưu tập, cấu hình tọa độ các cơ sở cửa hàng & đơn giá vận chuyển, nhật ký quản trị (Audit Logs).

---

## Công nghệ sử dụng

- **Frontend (`client/`)**: React 19, Vite 6, React Router 7, Tailwind CSS v4.
- **Backend (`server/`)**: Node.js (ESM), Express 4, Zod validation, MySQL2 (TiDB / MySQL), JWT + Refresh Cookie auth, Cloudinary, VNPay, Google Gemini API (`@google/genai`).

---

## Cấu trúc thư mục

```text
HonLoang/
├── client/                 # Frontend React + Vite
│   ├── public/images/      # Ảnh nội thất & danh mục
│   └── src/
│       ├── app/            # Router, AuthContext, CartContext, NotificationContext
│       ├── components/     # Header, Footer, Layout, ProtectedRoute
│       ├── features/       # home, catalog, cart, orders, account, ai, auth, admin
│       └── services/       # apiRequest, formatVnd, labels
└── server/                 # Backend Express (kiến trúc 5 tầng: schema, repository, service, controller, routes)
    ├── migrations/         # SQL migrations
    ├── src/
    │   ├── config/         # DB, Cloudinary, Env
    │   ├── jobs/           # Cleanup đơn hết hạn, AI render worker
    │   ├── middleware/     # Auth, RBAC permissions, upload, validate
    │   ├── modules/        # auth, users, catalog, inventory, cart, orders, payments, marketing, support, ai, reports, settings
    │   └── shared/         # migrate, seedCatalog, seedProducts, logger, errors, transaction
    └── tests/              # Unit & E2E tests (node --test)
```

---

## Hướng dẫn cài đặt & chạy dự án

### 1. Cấu hình biến môi trường
Tạo file `.env` trong `server/` và `client/` dựa trên `.env.example` của từng thư mục.

### 2. Cài đặt & chạy Backend (`server/`)
```bash
cd server
npm install
npm run migrate        # Chạy database migrations
npm run seed:catalog   # Tạo danh mục & thuộc tính mẫu
npm run seed:products  # Tạo 44 sản phẩm mẫu kèm ảnh Cloudinary & tồn kho
npm run dev            # Chạy server phát triển
```

### 3. Cài đặt & chạy Frontend (`client/`)
```bash
cd client
npm install
npm run dev            # Chạy Vite dev server (http://localhost:5173)
```

### 4. Kiểm thử & Build
```bash
# Chạy toàn bộ test backend
cd server && npm test

# Build production frontend
cd client && npm run build
```
