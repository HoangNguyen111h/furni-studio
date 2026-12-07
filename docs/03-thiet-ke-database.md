# 03 — Thiết kế cơ sở dữ liệu TiDB Cloud

> Thiết kế logic v1.0. Dùng SQL tương thích MySQL, driver mysql2. Đây là từ điển dữ liệu để xây migration, chưa phải script DDL đã chạy trên cluster.

## 1. Quy ước
- Tên bảng/cột snake_case; PK `id BIGINT UNSIGNED AUTO_INCREMENT` trừ bảng cấu hình hoặc bảng nối có khóa tổng hợp. ID trả qua JSON dạng string tránh mất chính xác JavaScript.
- Tiền VND `DECIMAL(18,0)`, chi phí AI USD `DECIMAL(18,8)`; số đo cm `DECIMAL(10,2)`; số lượng `INT UNSIGNED`; thời điểm `DATETIME(3)` UTC.
- `created_at`, `updated_at` mặc định trên bảng có vòng đời; nhật ký chỉ cần created_at. Các trường trạng thái dùng VARCHAR(32) và validate allowlist ở service; trường bắt buộc NOT NULL trừ trường ghi `?`. FK trỏ PK nếu không ghi khác. Không dùng trigger/stored procedure; kiểm tra tính năng FK và CHECK trên phiên bản cluster trước migration.
- Các trường không nêu kiểu: ID/FK BIGINT UNSIGNED; tên VARCHAR(150); code/SKU VARCHAR(64); nội dung TEXT; URL VARCHAR(1024); flags BOOLEAN; snapshot JSON; hash CHAR(64). Unique (U), index (I), FK (→). Các FK có index; không cascade xóa chứng từ.
- Chỉ lưu metadata ảnh trong DB, không lưu base64/blob. Ảnh sản phẩm công khai; ảnh phòng và kết quả AI dùng Cloudinary authenticated. Không lưu URL ký có hạn làm định danh.

## 2. Từ điển bảng
### 2.1 Tài khoản
| Bảng | Thuộc tính ngoài id và timestamps | Ràng buộc/index |
|---|---|---|
| roles | code, name | U(code) |
| permissions | code, name | U(code) |
| role_permissions | role_id→roles, permission_id→permissions | PK(role_id,permission_id) |
| users | role_id→roles, email VARCHAR(254), password_hash VARCHAR(255), full_name, phone VARCHAR(20)?, status | U(email) |
| refresh_tokens | user_id→users, token_hash, expires_at, revoked_at? | U(token_hash) |
| password_reset_tokens | user_id→users, token_hash, expires_at, used_at? | U(token_hash) |
| addresses | user_id→users, recipient_name, phone, province, district?, ward, street_address TEXT, is_default | I(user_id) |

### 2.2 Catalog và ảnh
| Bảng | Thuộc tính | Ràng buộc/index |
|---|---|---|
| categories | parent_id?→categories, name, slug VARCHAR(180), status | U(slug) |
| brands | name, status | U(name) |
| styles | name, status | U(name) |
| materials | name, status | U(name) |
| colors | name, hex_code VARCHAR(7)?, status | U(name) |
| products | category_id→categories, brand_id?→brands, name, slug VARCHAR(180), description, room_type, warranty_months INT, assembly_required, status | U(slug), I(category_id,status) |
| product_styles | product_id→products, style_id→styles | PK(product_id,style_id) |
| product_variants | product_id→products, sku, color_id→colors, material_id→materials, length_cm, width_cm, height_cm, weight_kg DECIMAL(10,2)?, selling_price, status | U(sku), I(product_id,status), I(status,selling_price) |
| media_assets | owner_user_id?→users, public_id VARCHAR(255), asset_id VARCHAR(255), version VARCHAR(64), delivery_type, purpose, mime_type VARCHAR(64), width INT, height INT, bytes BIGINT, sha256?, status, expires_at?, deleted_at? | U(asset_id), I(owner_user_id,status), I(status,expires_at) |
| product_images | product_id→products, variant_id?→product_variants, media_id→media_assets, is_primary, sort_order INT | I(product_id,variant_id,sort_order) |

Một SKU cần ảnh riêng để render; ảnh chung chỉ dùng hiển thị nếu không thể xác định đúng biến thể thì không cho render. Kiểm tra variant thuộc product trong service.

### 2.3 Kho hàng (một kho logic trong MVP)
| Bảng | Thuộc tính | Ràng buộc/index |
|---|---|---|
| suppliers | name, contact_name?, phone?, email?, address TEXT?, status | I(name) |
| inventories | variant_id→product_variants, on_hand INT, reserved INT, avg_unit_cost DECIMAL(18,0), low_stock_threshold INT | U(variant_id) |
| stock_documents | code, type (IMPORT/EXPORT/ADJUST/RETURN), supplier_id?→suppliers, order_id?→orders, created_by→users, posted_by?→users, status, note?, posted_at? | U(code), I(status,created_at) |
| stock_document_items | document_id→stock_documents, variant_id→product_variants, quantity_delta INT SIGNED, unit_cost, note? | U(document_id,variant_id) |
| inventory_movements | variant_id→product_variants, document_id?→stock_documents, order_item_id?→order_items, actor_id?→users, action, on_hand_delta INT SIGNED, reserved_delta INT SIGNED, on_hand_after INT, reserved_after INT, unit_cost, event_key, note? | U(event_key), I(variant_id,created_at) |

Luôn đảm bảo 0 ≤ reserved ≤ on_hand. Ghi sổ phiếu chỉ một lần; phiếu xuất đơn tạo cùng transaction chuyển SHIPPING. Giá vốn bình quân khi nhập = (tồn cũ × giá vốn cũ + lượng nhập × giá nhập) / tồn mới, làm tròn VND theo quy tắc nhất quán.

### 2.4 Giỏ hàng và bán hàng
| Bảng | Thuộc tính | Ràng buộc/index |
|---|---|---|
| carts | user_id→users | U(user_id) |
| cart_items | cart_id→carts, variant_id→product_variants, quantity INT, ai_session_id?→ai_sessions, visualization_id?→ai_visualizations | U(cart_id,variant_id) |
| wishlists | user_id→users, product_id→products | PK(user_id,product_id) |
| coupons | code, discount_type, discount_value DECIMAL(18,2), max_discount?, min_order_value, usage_limit INT?, per_user_limit INT, starts_at, ends_at, status | U(code) |
| orders | user_id→users, code, status, payment_method, address_snapshot JSON, shipping_method, subtotal, discount_total, shipping_fee, total, currency CHAR(3), expires_at?, completed_at?, idempotency_key VARCHAR(100), request_hash | U(code), U(user_id,idempotency_key), I(user_id,created_at), I(status,expires_at) |
| order_items | order_id→orders, variant_id→product_variants, sku_snapshot, name_snapshot, variant_snapshot JSON, quantity INT, unit_price, discount_allocated, unit_cost_snapshot?, ai_session_id?→ai_sessions, visualization_id?→ai_visualizations | I(order_id), I(variant_id), I(ai_session_id) |
| coupon_redemptions | coupon_id→coupons, order_id→orders, user_id→users, status (RESERVED/USED/RELEASED) | U(order_id), I(coupon_id,user_id,status) |
| order_status_history | order_id→orders, actor_id?→users, from_status?, to_status, reason? | I(order_id,created_at) |
| payments | order_id→orders, provider, merchant_ref, provider_transaction_id VARCHAR(150)?, amount, currency CHAR(3), status, paid_at? | U(merchant_ref), U(provider,provider_transaction_id), I(order_id,status) |
| payment_events | payment_id→payments, provider_event_key VARCHAR(150), verified, payload_redacted JSON, processed_at? | U(payment_id,provider_event_key) |
| shipments | order_id→orders, carrier?, tracking_code?, status, shipped_at?, delivered_at? | U(order_id) |
| return_requests | order_id→orders, user_id→users, status, reason, resolved_at? | I(order_id,status) |
| return_items | return_id→return_requests, order_item_id→order_items, quantity INT, restock_quantity INT, refund_amount | U(return_id,order_item_id) |
| refunds | payment_id→payments, return_id?→return_requests, amount, status, external_ref VARCHAR(150)?, reason, refunded_at? | I(payment_id,status), U(external_ref) |

Order total = subtotal - discount_total + shipping_fee; phân bổ giảm giá theo dòng hàng, phần dư làm tròn gán xác định cho một dòng. Snapshot địa chỉ/giá/tên/thuộc tính bảo toàn lịch sử. Một đơn có thể có nhiều lần thử thanh toán nhưng không ghi nhận thu tiền vượt tổng; khoản thừa chuyển đối soát. Tổng lượng trả không vượt lượng mua; tổng hoàn tiền không vượt thực thu. Thanh toán: PENDING/UNPAID/PAID/FAILED/CANCELLED/PARTIALLY_REFUNDED/REFUNDED. Trạng thái đơn theo BV04, độc lập trạng thái thanh toán.

### 2.5 Gemini AI
| Bảng | Thuộc tính | Ràng buộc/index |
|---|---|---|
| ai_sessions | user_id?→users, guest_token_hash?, title?, context JSON, status, expires_at? | I(user_id,updated_at), I(guest_token_hash) |
| ai_messages | session_id→ai_sessions, role (USER/ASSISTANT), content TEXT, status, client_message_id VARCHAR(100)? | I(session_id,created_at), U(session_id,client_message_id) |
| room_images | session_id→ai_sessions, user_id→users, media_id→media_assets, consent_at, consent_version, dimensions_json JSON?, status | I(user_id,created_at), U(media_id) |
| room_analyses | room_image_id→room_images, model, result_json JSON, prompt_version, status | I(room_image_id,created_at) |
| ai_recommendations | message_id→ai_messages, variant_id→product_variants, reason TEXT, rank INT, price_snapshot, available_snapshot INT | U(message_id,variant_id) |
| ai_visualizations | session_id→ai_sessions, user_id→users, room_image_id→room_images, variant_id→product_variants, reference_media_id→media_assets, reference_version, result_media_id?→media_assets, model, prompt_version, placement TEXT?, cache_key, request_key VARCHAR(100), status, attempts INT, lease_until?, started_at?, finished_at?, error_code?, expires_at? | U(user_id,request_key), I(user_id,cache_key,status), I(status,lease_until) |
| ai_usage_logs | session_id?→ai_sessions, user_id?→users, visualization_id?→ai_visualizations, request_id VARCHAR(100), operation, model, input_tokens INT?, output_tokens INT?, image_count INT, estimated_cost_usd DECIMAL(18,8)?, status, duration_ms INT, error_code? | U(request_id), I(user_id,created_at), I(operation,created_at) |
| ai_daily_quotas | subject_key VARCHAR(150), quota_date DATE, operation, used_count INT | U(subject_key,quota_date,operation) |
| ai_settings | setting_key VARCHAR(100), value_json JSON, updated_by→users | U(setting_key) |
| ai_feedback | user_id→users, message_id?→ai_messages, visualization_id?→ai_visualizations, rating INT, comment? | I(user_id,created_at) |

AI session context chỉ giữ nhu cầu đang tư vấn, không có hồ sơ sở thích lâu dài, không có user_behaviors/user_preferences/product_embeddings. Feedback phải có đúng một đối tượng. Render status: QUEUED/RUNNING/SUCCEEDED/FAILED/UNKNOWN/CANCELLED/DELETED; UNKNOWN dùng khi chưa xác định provider đã xử lý hay tính phí. Cache không dùng chung giữa tài khoản. Khi xóa ảnh, chặn truy cập ngay, đánh dấu DELETED và dọn asset bất đồng bộ; giữ metadata SKU tối thiểu cho báo cáo nếu cần, xóa nội dung riêng tư. Xóa session không làm mất đơn hàng: giữ FK nullable hoặc metadata đã ẩn danh.

### 2.6 Chăm sóc và quản trị
| Bảng | Thuộc tính | Ràng buộc/index |
|---|---|---|
| reviews | user_id→users, order_item_id→order_items, product_id→products, rating INT, content, status, staff_reply? | U(order_item_id), I(product_id,status) |
| review_images | review_id→reviews, media_id→media_assets | U(review_id,media_id) |
| support_requests | user_id→users, variant_id?→product_variants, order_id?→orders, visualization_id?→ai_visualizations, shared_image_consent_at?, assigned_to?→users, type, subject, description, status | I(status,created_at) |
| support_messages | request_id→support_requests, sender_id→users, content | I(request_id,created_at) |
| banners | media_id→media_assets, title, target_url?, sort_order INT, status | I(status,sort_order) |
| collections | name, slug VARCHAR(180), description?, status | U(slug) |
| collection_products | collection_id→collections, product_id→products | PK(collection_id,product_id) |
| notifications | user_id→users, type, title, body, read_at?, order_id?→orders | I(user_id,read_at,created_at) |
| system_settings | setting_key VARCHAR(100), value_json JSON, updated_by→users | U(setting_key) |
| audit_logs | actor_id?→users, action, entity_type, entity_id VARCHAR(64), metadata_redacted JSON, request_id VARCHAR(100) | I(actor_id,created_at), I(entity_type,entity_id) |

## 3. ERD các quan hệ trọng tâm
```mermaid
erDiagram
 ROLES ||--o{ USERS : assigns
 USERS ||--o{ ADDRESSES : owns
 CATEGORIES ||--o{ PRODUCTS : contains
 PRODUCTS ||--|{ PRODUCT_VARIANTS : has
 PRODUCTS ||--o{ PRODUCT_IMAGES : displays
 PRODUCT_VARIANTS ||--o{ PRODUCT_IMAGES : references
 MEDIA_ASSETS ||--o{ PRODUCT_IMAGES : stores
 PRODUCT_VARIANTS ||--|| INVENTORIES : tracks
 INVENTORIES ||--o{ INVENTORY_MOVEMENTS : records
 STOCK_DOCUMENTS ||--|{ STOCK_DOCUMENT_ITEMS : contains
 USERS ||--o| CARTS : owns
 CARTS ||--o{ CART_ITEMS : contains
 PRODUCT_VARIANTS ||--o{ CART_ITEMS : selects
 USERS ||--o{ ORDERS : places
 ORDERS ||--|{ ORDER_ITEMS : contains
 PRODUCT_VARIANTS ||--o{ ORDER_ITEMS : purchased
 ORDERS ||--o{ PAYMENTS : attempts
 ORDERS ||--o| SHIPMENTS : ships
 ORDERS ||--o{ RETURN_REQUESTS : requests
 USERS o|--o{ AI_SESSIONS : starts
 AI_SESSIONS ||--o{ AI_MESSAGES : contains
 AI_SESSIONS ||--o{ ROOM_IMAGES : uploads
 ROOM_IMAGES ||--o{ ROOM_ANALYSES : analyzes
 AI_MESSAGES ||--o{ AI_RECOMMENDATIONS : recommends
 PRODUCT_VARIANTS ||--o{ AI_RECOMMENDATIONS : ranks
 ROOM_IMAGES ||--o{ AI_VISUALIZATIONS : renders
 PRODUCT_VARIANTS ||--o{ AI_VISUALIZATIONS : previews
 MEDIA_ASSETS ||--o{ ROOM_IMAGES : stores
 AI_VISUALIZATIONS o|--o{ ORDER_ITEMS : attributed
```
ERD giản lược; từ điển là nguồn chuẩn cho FK. Các quan hệ logic inventories–movements nối qua variant_id.

## 4. Transaction và truy vấn mẫu
```sql
-- Giữ tồn theo SKU: trong cùng transaction tạo đơn và movement.
UPDATE inventories
SET reserved = reserved + ?
WHERE variant_id = ? AND on_hand - reserved >= ?;
-- affectedRows phải bằng 1; ngược lại rollback toàn bộ.

-- Truy vấn ứng viên AI (bổ sung các bộ lọc đã validate khi cần)
SELECT v.id, v.sku, p.name, v.selling_price,
       v.length_cm, v.width_cm, v.height_cm,
       i.on_hand-i.reserved AS available_qty
FROM product_variants v
JOIN products p ON p.id=v.product_id
JOIN inventories i ON i.variant_id=v.id
WHERE p.status='ACTIVE' AND v.status='ACTIVE'
  AND p.category_id=? AND v.selling_price<=?
  AND i.on_hand>i.reserved
ORDER BY v.selling_price, v.id LIMIT 30;
```
- Với đơn nhiều SKU: xử lý theo thứ tự ID ổn định; khóa/UPDATE có điều kiện; rollback khi bất kỳ dòng nào không hợp lệ; retry có giới hạn khi deadlock/conflict và dùng idempotency.
- Voucher: khóa dòng coupon trước khi kiểm tra số redemption còn hiệu lực; cùng transaction với đơn. Callback, xuất kho, refund đều khóa và kiểm tra trạng thái trước cập nhật.
- Quota: khóa/cập nhật có điều kiện trên unique subject/date/operation; tính cả yêu cầu đã bắt đầu. Worker claim job bằng UPDATE có điều kiện từ QUEUED sang RUNNING; lease hết hạn sau khi gọi provider thì chuyển UNKNOWN thay vì gọi lại mù.
- Báo cáo dùng tổng hợp SQL theo khoảng UTC và index; không cần bảng aggregate ở MVP. Không phụ thuộc FULLTEXT vì khả năng hỗ trợ tùy gói/vùng TiDB; tìm kiếm LIKE có phân trang trước.

## 5. Migration và kiểm thử
Thứ tự tạo bảng: auth → catalog/media → AI session/room/visualization → cart/coupon → order/payment/return → inventory/stock documents/movements → review/support/settings. Tạo inventories sớm cùng catalog nếu cần seed; thêm FK vòng phụ thuộc bằng migration riêng. Seed role/permission, danh mục, SKU/ảnh demo, tồn, cấu hình AI. Kiểm tra unique/FK, transaction rollback, cạnh tranh tồn và quota, timezone, decimal, query plan. Backup trước migration production; kiểm thử khôi phục. Chưa xác định tier/version TiDB thực tế, nên cần chạy migration và test tích hợp trên cluster đích.

Tham khảo: [TiDB MySQL compatibility](https://docs.pingcap.com/tidbcloud/mysql-compatibility/), [Node mysql2](https://docs.pingcap.com/developer/dev-guide-sample-application-nodejs-mysql2/).
