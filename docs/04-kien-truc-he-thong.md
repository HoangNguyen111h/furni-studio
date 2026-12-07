# 04 — Kiến trúc hệ thống và công nghệ

## 1. Stack và quyết định
ReactJS + Vite, Node.js + Express, TiDB Cloud (MySQL-compatible) + mysql2/promise, Cloudinary, Google Gemini API (SDK @google/genai). JavaScript ES modules, React Router, fetch hoặc Axios, Zod validation, bcrypt, JWT access token + refresh token xoay vòng. Đây là lựa chọn đề xuất; chọn phiên bản ổn định tương thích khi khởi tạo dự án. Không thêm microservices, Redis, vector DB hay Python service vào MVP.

```mermaid
flowchart TD
 U[Customer React] --> E[Express REST API]
 A[Staff/Admin React] --> E
 E --> M[Auth Catalog Inventory Cart Orders Marketing Reports]
 E --> AI[AI orchestration]
 M --> DB[(TiDB Cloud TLS)]
 AI --> DB
 AI --> G[Gemini text/vision]
 AI --> C[Cloudinary]
 W[DB-backed render worker] --> DB
 W --> C
 W --> I[Gemini image model]
 M --> P[Payment sandbox]
 P --> E
 U --> C
```
React chỉ đọc ảnh catalog public hoặc truy cập ảnh riêng qua Express đã xác thực. Worker dùng chung mã nguồn backend, chạy như process riêng hoặc loop có giới hạn trên server luôn hoạt động. TiDB là nguồn dữ liệu chuẩn; Cloudinary là nơi lưu file; Gemini không có quyền DB trực tiếp.

## 2. Cấu trúc repository
```text
project/
  docs/                  # bộ tài liệu này
  client/
    src/
      app/               # router, providers
      features/          # auth, catalog, cart, orders, ai, admin
      components/        # UI dùng chung
      services/          # HTTP client
  server/
    src/
      app.js             # Express middleware, routes
      index.js           # HTTP startup
      config/            # env, db, cloudinary, gemini
      middleware/        # auth, permission, validation, errors, limits
      modules/
        auth/ users/ catalog/ inventory/ cart/ orders/
        payments/ marketing/ support/ reports/ settings/
        ai/              # routes, services, tools, prompts, worker
        media/
      jobs/              # render, expiry, cleanup
      shared/            # transaction, errors, logger
    migrations/
    tests/
    .env.example
```
Mỗi module có routes/controller, service nghiệp vụ, repository SQL khi cần; không bắt buộc tạo lớp trống chỉ để đồng nhất. Service dùng transaction trên cùng connection; repository không tự commit. Controller không chứa nghiệp vụ kho/AI.

## 3. REST API contract
Base `/api/v1`. Public (P), Customer (C), Staff/Admin (S/A theo permission), nội bộ (I). JSON thành công `{data, meta?}`, lỗi `{error:{code,message,details?},requestId}`. List có page/limit (max 100). ID string, tiền VND string hoặc số nguyên an toàn; thống nhất string cho DECIMAL.

| Method + path (bỏ prefix) | Quyền | Mục đích |
|---|---|---|
| POST /auth/register, /login, /refresh, /logout | P/session | Xác thực |
| POST /auth/forgot-password, /reset-password | P | Khôi phục |
| GET/PATCH /me | C/S/A | Hồ sơ |
| PUT /me/password | C/S/A | Đổi mật khẩu |
| GET/POST /me/addresses; PATCH/DELETE /me/addresses/:id | C | Địa chỉ |
| GET /categories, /products, /products/:id | P | Catalog, filter |
| GET /products/:id/variants | P | SKU |
| GET/POST /me/wishlist; DELETE /me/wishlist/:productId | C | Yêu thích |
| GET /cart; POST /cart/items; PATCH/DELETE /cart/items/:id | C | Giỏ |
| POST /checkout/quote | C | Giá, tồn, voucher, vận chuyển |
| POST /orders | C | Tạo đơn, Idempotency-Key |
| GET /orders; GET /orders/:id | C | Lịch sử |
| POST /orders/:id/cancel, /confirm-receipt, /returns | C | Hậu mãi |
| POST /orders/:id/payments | C | Tạo thanh toán |
| POST /payments/webhook/:provider | Provider | Chữ ký provider, đối soát |
| POST /orders/:id/reviews | C | Đánh giá |
| GET/POST /support; POST /support/:id/messages | C | Hỗ trợ |
| GET /notifications; PATCH /notifications/:id/read | C | Thông báo |
| POST /ai/sessions | P | Phiên chat |
| GET /ai/sessions; GET/DELETE /ai/sessions/:id | C | Lịch sử, xóa |
| POST /ai/sessions/:id/messages | Session | Gửi câu hỏi, tư vấn |
| POST /ai/sessions/:id/rooms | C | Multipart ảnh, consent |
| POST /ai/rooms/:id/analyze | C | Phân tích ảnh |
| DELETE /ai/rooms/:id | C | Xóa ảnh và dẫn xuất |
| POST /ai/visualizations | C | Tạo job hoặc cache hit |
| GET /ai/visualizations/:id | C | Trạng thái, thẻ SKU, ảnh |
| DELETE /ai/visualizations/:id | C | Xóa ảnh |
| POST /ai/feedback | C | Đánh giá AI |
| GET /media/:id/content | Owner/authorized | Ảnh authenticated qua proxy |
| GET/POST /admin/products; PATCH /admin/products/:id | S/A | Catalog |
| POST /admin/products/:id/variants; PATCH /admin/variants/:id | S/A | SKU |
| POST /admin/products/:id/images; DELETE /admin/images/:id | S/A | Ảnh |
| GET/POST /admin/categories, /brands, /styles, /materials, /colors, /suppliers | S/A | Danh mục; thêm PATCH /:id và ẩn |
| GET /admin/inventory; GET /admin/inventory/movements | S/A | Tồn và nhật ký |
| GET/POST /admin/stock-documents; POST /admin/stock-documents/:id/post | S/A | Phiếu kho |
| GET /admin/orders; GET /admin/orders/:id; PATCH /admin/orders/:id/status | S/A | Xử lý đơn |
| PATCH /admin/orders/:id/shipment | S/A | Vận chuyển |
| GET /admin/payments; GET /admin/returns; PATCH /admin/returns/:id | S/A | Đối soát, trả hàng |
| POST /admin/payments/:id/refunds | S/A | Ghi nhận hoàn tiền có xác thực |
| GET/POST /admin/coupons, /banners, /collections; PATCH /:id tương ứng | S/A | Marketing |
| GET /admin/reviews; PATCH /admin/reviews/:id | S/A | Kiểm duyệt |
| GET /admin/support; PATCH /admin/support/:id; POST /admin/support/:id/messages | S/A | Hỗ trợ |
| GET/POST /admin/users; PATCH /admin/users/:id | A | Tài khoản |
| GET/POST /admin/roles; PUT /admin/roles/:id/permissions | A | RBAC |
| GET/PATCH /admin/ai/settings; GET /admin/ai/usage, /jobs, /feedback | A | AI quản trị |
| GET /admin/reports/sales, /inventory, /customers, /ai | S/A | Báo cáo |
| GET/PATCH /admin/settings; GET /admin/audit-logs | A | Hệ thống |

Guest giỏ lưu localStorage chỉ SKU/quantity, đồng bộ khi login và tính lại giá; guest chat dùng token phiên ngẫu nhiên do server cấp (không phải user ID từ client). Không lưu ảnh riêng hoặc secret trong localStorage. Route chi tiết có thể bổ sung khi triển khai; bảng trên là contract cấp module.

## 4. AI orchestration
### 4.1 Tư vấn
Gemini model nhanh hỗ trợ text/vision và function calling. Server xây system prompt, gửi ngữ cảnh phiên đã rút gọn và ảnh khi cần. Công cụ allowlist: `search_products({categoryId,maxPrice,colors,styles,maxLengthCm,maxWidthCm,limit})`, `get_product_details({variantIds})`. Validate schema, giới hạn ứng viên tối đa 30, số vòng tool call tối đa 3 (cấu hình), timeout; không chạy SQL do LLM sinh, không truy cập web tùy ý. Điều kiện cứng lấy từ yêu cầu đã xác nhận, không cho tool tự nới. Kết quả model gồm `message`, `recommendedVariantIds`, `reasons`, `clarifyingQuestion`; parse/validate, loại SKU sai, hydrate thẻ từ DB. Nội dung tư vấn không dùng làm giá/tồn hoặc lệnh mua.

### 4.2 Render ảnh
Request:
```json
{"sessionId":"12","roomImageId":"40","variantId":"8","placement":"Sát tường bên trái"}
```
Header `Idempotency-Key`. Server kiểm tra session/room thuộc user, SKU còn hàng, ảnh SKU thật, consent và quota. Nếu cache hợp lệ trả 200; nếu chưa thì tạo row QUEUED, reserve quota và trả 202. `GET` poll 2–3 giây rồi backoff; không giữ kết nối HTTP trong quá trình render.
```json
{"data":{"id":"105","status":"QUEUED","variantId":"8"}}
```
Worker tải bytes từ Cloudinary asset tin cậy, resize giữ tỷ lệ, gửi hai ảnh có nhãn và thông số SKU qua SDK đến model hỗ trợ image output. Prompt template:
```text
Image A is the original customer room. Image B is the actual SKU reference.
Place the furniture from B into A at the requested position, if feasible.
Preserve room architecture, camera angle, floor, doors and windows.
Preserve product shape, color, fabric, legs, armrests and proportions.
Match light and shadows. Do not redesign or add unrelated objects.
SKU: {{sku}}; dimensions: {{dimensions}}; color: {{color}}; material: {{material}}.
Placement: {{placement}}. The image is illustrative, not a measurement.
```
Không coi placement hay metadata là lệnh hệ thống; giới hạn độ dài. Parse image bytes/mime từ response, kiểm tra kích thước/định dạng, lưu authenticated asset rồi cập nhật job. Nếu xóa ảnh trong lúc render, worker kiểm tra lại trạng thái trước khi công bố và dọn asset mới. Kết quả chỉ có product card do DB cung cấp; luôn hiển thị ảnh sản phẩm thật và cảnh báo. Cache key gồm owner + room hash + SKU + reference asset/version + prompt/model + normalized placement. Dùng khóa/unique idempotency chống trùng; cùng cache key đang RUNNING trả job đang có (transaction khóa room row). Worker giới hạn đồng thời 2 (đề xuất), timeout cấu hình, lease và trạng thái UNKNOWN nếu provider timeout không rõ kết quả. Không tự gửi lại job UNKNOWN. Cleanup dọn orphan media và job hết hạn.

### 4.3 Chi phí và chất lượng
Quota ngày theo user/session/IP và ngân sách chung, cập nhật nguyên tử trước khi gọi. Theo dõi usage metadata nếu provider trả; thiếu dữ liệu ghi NULL, không ghi 0. Tính chi phí ước tính từ bảng giá cấu hình có ngày hiệu lực; đối chiếu bill thật. Không gắn model ID cứng trong code; xác nhận model hỗ trợ ảnh, vùng, billing, quota bằng tài khoản Gemini thực tế. Đánh giá 30–50 ảnh phòng/SKU đa dạng: độ giữ nguyên căn phòng, độ giống sản phẩm, khả năng hữu ích, tỷ lệ lỗi; đánh giá tư vấn bằng AC03/04/12. Chưa có số liệu thực nghiệm.

## 5. Cloudinary và bảo mật ảnh
- Catalog/banner: public delivery; room/visualization: authenticated delivery; server dùng SDK upload stream. Lưu public_id, asset_id, version, type và metadata, không lưu ảnh vào TiDB.
- MVP upload qua Express multipart, giới hạn 10 MB, JPEG/PNG/WebP, kiểm tra magic bytes, decode an toàn, giới hạn pixel, strip EXIF, resize cạnh dài tối đa 1536px (đề xuất, kiểm thử chất lượng). Không nhận URL bất kỳ để tránh SSRF. Giới hạn tổng request và concurrency.
- API đọc ảnh riêng xác thực quyền sở hữu rồi proxy từ Cloudinary; `Cache-Control: private, no-store`. Nếu dùng URL ký có thời hạn ở bản mở rộng phải kiểm chứng cơ chế hết hạn theo gói Cloudinary; signed URL thông thường không mặc nhiên có TTL.
- Xóa/TTL: đánh dấu không truy cập, xóa asset và invalidation nếu cần; retry cleanup, ghi lỗi. Không hứa xóa ngay các bản sao phía nhà cung cấp ngoài khả năng kiểm soát. Khách đồng ý trước khi gửi ảnh Gemini; không ghi ảnh hoặc prompt riêng vào log vận hành.

## 6. Cấu hình môi trường
```dotenv
NODE_ENV=development
PORT=3000
CLIENT_ORIGIN=http://localhost:5173
DB_HOST=
DB_PORT=4000
DB_USER=
DB_PASSWORD=
DB_NAME=furniture
DB_SSL_CA_PATH=
JWT_ACCESS_SECRET=
JWT_REFRESH_SECRET=
CLOUDINARY_CLOUD_NAME=
CLOUDINARY_API_KEY=
CLOUDINARY_API_SECRET=
GEMINI_API_KEY=
GEMINI_CHAT_MODEL=
GEMINI_IMAGE_MODEL=
AI_CHAT_DAILY_LIMIT=50
AI_RENDER_DAILY_LIMIT=5
AI_GUEST_CHAT_LIMIT=10
AI_MAX_IMAGE_MB=10
AI_IMAGE_RETENTION_DAYS=30
AI_RENDER_CONCURRENCY=2
PAYMENT_PROVIDER=
PAYMENT_SECRET=
```
Chỉ `.env.example` được commit. Biến frontend `VITE_API_BASE_URL` không chứa secret. TiDB dùng TLS xác minh chứng chỉ, CA theo hướng dẫn cluster, không tắt rejectUnauthorized. Pool giới hạn theo tier; luôn release connection. React và API ưu tiên cùng origin production; refresh cookie HttpOnly/Secure/SameSite, CSRF protection cho endpoint cookie, access token ngắn hạn giữ trong memory. RBAC + ownership, rate limit, helmet, CORS allowlist, prepared SQL, kiểm tra callback và redacted logs.

## 7. Triển khai, kiểm thử và thứ tự làm
- Dev: Vite + Express + TiDB Cloud development database + Cloudinary/Gemini project riêng. Production: static React build + Node server HTTPS + worker process luôn hoạt động. Không dùng nền tảng tự sleep cho job nếu không có cơ chế khôi phục. Health check, graceful shutdown, backup và migrate riêng.
- Giai đoạn 1: auth/RBAC, catalog/SKU, Cloudinary, kho; giai đoạn 2: cart/order/payment/return; giai đoạn 3: Gemini chat + image analysis; giai đoạn 4: render worker, cache/quota, UI trước/sau và mua hàng; giai đoạn 5: báo cáo, test, triển khai. AI nhiều sản phẩm là mở rộng.
- Unit: giá/voucher, trạng thái đơn, quota, prompt builder; integration: mysql2 TiDB transaction và concurrent orders, callback lặp, ownership; mock Gemini/Cloudinary trong CI; live smoke test với quota thấp. E2E: upload phòng → tư vấn SKU → tạo ảnh → thêm giỏ → đặt đơn; test hết hàng sau render, hết quota, lỗi provider, xóa ảnh khi job chạy.
- Mục tiêu nghiệm thu theo AC01–AC12 ở tài liệu 01. Không công bố tốc độ, chi phí hoặc chất lượng đã đạt nếu chưa đo.

## 8. Tài liệu chính thức
- Gemini: https://ai.google.dev/gemini-api/docs ; https://ai.google.dev/gemini-api/docs/image-generation ; https://ai.google.dev/gemini-api/docs/function-calling
- TiDB: https://docs.pingcap.com/tidbcloud/mysql-compatibility/ ; https://docs.pingcap.com/developer/dev-guide-sample-application-nodejs-mysql2/
- Cloudinary: https://cloudinary.com/documentation/node_image_and_video_upload ; https://cloudinary.com/documentation/control_access_to_media
- Express: https://expressjs.com/ ; React: https://react.dev/

Các quyết định chưa được người dùng chỉ định: mô hình B2C một kho, yêu cầu đăng nhập để tạo ảnh, quota/TTL, JWT, worker dùng TiDB, thanh toán sandbox, vận chuyển thủ công, UI Vite, không dùng RAG. Đây là mặc định thiết kế có thể thay đổi; chưa có API key/cluster để chạy thử thực tế.
