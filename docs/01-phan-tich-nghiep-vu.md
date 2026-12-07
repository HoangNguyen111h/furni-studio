# 01 — Phân tích nghiệp vụ

> Phiên bản 1.0 · 02/12/2026 · Đặc tả thiết kế, chưa phải hệ thống đã triển khai.

## 1. Mục tiêu và phạm vi
Hệ thống B2C cho một doanh nghiệp bán nội thất, quản lý danh mục, biến thể SKU, nhập xuất kho, bán hàng, thanh toán, giao hàng, hậu mãi và báo cáo. Gemini hỗ trợ tư vấn theo nhu cầu và ảnh phòng, sau đó mô phỏng đúng sản phẩm đang bán trên ảnh phòng gốc để giúp khách quyết định mua.

Không triển khai hồ sơ sở thích, theo dõi hành vi phục vụ recommendation, collaborative filtering, RAG/vector DB, AR/3D hoặc huấn luyện mô hình riêng. Cá nhân hóa chỉ dựa trên thông tin khách chủ động cung cấp trong phiên tư vấn. Tên đề tài có thể giữ nguyên nếu giải thích rõ giới hạn này.

## 2. Tác nhân
| Tác nhân | Trách nhiệm |
|---|---|
| Guest | Xem, tìm kiếm, giỏ hàng cục bộ, tư vấn văn bản giới hạn; đăng ký |
| Customer | Mua hàng, quản lý địa chỉ, đánh giá, tư vấn ảnh, mô phỏng, xóa ảnh |
| Staff | Xử lý sản phẩm, kho, đơn, hỗ trợ theo quyền được cấp |
| Admin | Toàn quyền nghiệp vụ, phân quyền, báo cáo, cấu hình AI |
| Gemini | Phân tích ảnh/văn bản, gọi công cụ chỉ đọc, tạo ảnh |
| Cloudinary | Lưu và phân phối ảnh |
| Payment Gateway | Thanh toán thử nghiệm, callback xác thực |

## 3. Quy trình nghiệp vụ
### BV01 — Sản phẩm và nhập kho
Nhân viên tạo sản phẩm, danh mục, thông số, biến thể, SKU duy nhất và ảnh đúng biến thể. Sản phẩm chỉ được công bố khi đủ dữ liệu bắt buộc. Phiếu nhập ở trạng thái DRAFT; khi POSTED, transaction ghi tăng tồn thực tế, ghi lịch sử kho, lưu giá vốn bình quân. Không sửa phiếu đã ghi sổ; sửa sai bằng phiếu điều chỉnh có lý do. Ẩn sản phẩm thay vì xóa nếu đã phát sinh giao dịch.

### BV02 — Mua hàng và giữ tồn
Khách chọn SKU, số lượng, địa chỉ, phương thức giao và thanh toán. Server tính lại giá, phí giao, giảm giá và tồn khả dụng = on_hand - reserved. Nếu có thay đổi giá, yêu cầu khách xác nhận lại. Transaction tạo đơn, chi tiết snapshot, giữ tồn và lượt dùng voucher; dùng khóa idempotency để chống đặt trùng. Giỏ hàng không giữ tồn. Đơn online chưa trả tiền hết hạn sau 15 phút (cấu hình); COD giữ tồn đến lúc xuất hàng hoặc hủy. Không gọi API bên ngoài trong transaction.

```mermaid
flowchart TD
 A[Chọn SKU và giỏ hàng] --> B[Kiểm tra giá, voucher, tồn]
 B --> C{Hợp lệ?}
 C -->|Không| D[Thông báo và cập nhật giỏ]
 C -->|Có| E[Transaction tạo đơn và giữ tồn]
 E --> F{Thanh toán}
 F -->|COD| G[Chờ xác nhận]
 F -->|Online| H[Chờ thanh toán]
 H -->|Callback hợp lệ| G
 H -->|Hết hạn| I[Hủy và giải phóng tồn]
 G --> J[Chuẩn bị hàng]
 J --> K[Xuất kho và giao]
 K --> L[Đã giao và hoàn thành]
```

### BV03 — Thanh toán
COD ghi UNPAID đến khi xác nhận thu tiền. Online tạo giao dịch server-side; xác thực chữ ký, mã đơn, số tiền, loại tiền và trạng thái từ provider; callback lặp không ghi nhận hai lần. Không tin redirect trình duyệt. Thanh toán đến sau khi đơn hết hạn không tự phục hồi đơn; đưa vào đối soát/hoàn tiền. Không lưu thông tin thẻ.

### BV04 — Giao hàng, hủy và trả hàng
| Từ | Đến | Điều kiện |
|---|---|---|
| PENDING_PAYMENT | PENDING_CONFIRMATION | Đã thanh toán online |
| PENDING_PAYMENT | CANCELLED | Hết hạn hoặc hủy hợp lệ |
| PENDING_CONFIRMATION | CONFIRMED/CANCELLED | Nhân viên xác nhận hoặc hủy |
| CONFIRMED | PREPARING/CANCELLED | Chuẩn bị hoặc hủy trước xuất |
| PREPARING | SHIPPING/CANCELLED | Xuất kho hoặc hủy trước xuất |
| SHIPPING | DELIVERED/DELIVERY_FAILED | Kết quả giao |
| DELIVERY_FAILED | SHIPPING/CANCELLED | Giao lại không xuất lần hai, hoặc nhận lại hàng và hủy |
| DELIVERED | COMPLETED | Xác nhận nhận hoặc theo chính sách |

Khi xuất lần đầu: giảm on_hand và reserved cùng số lượng, ghi movement. Hủy trước xuất: chỉ giảm reserved. Hủy sau giao thất bại: chỉ nhập lại khi hàng thực tế về kho và đạt điều kiện bán lại. Đổi trả là luồng riêng: REQUESTED → APPROVED/REJECTED → RECEIVED → RESOLVED. Không hoàn tồn chỉ vì khách gửi yêu cầu. Hoàn tiền phải có chứng từ và trạng thái riêng. Mỗi lần chuyển trạng thái ghi người thực hiện, thời điểm, lý do. MVP hỗ trợ trả toàn bộ/ một phần và hoàn tiền thủ công có đối soát; đổi sản phẩm tạo đơn mới.

### BV05 — Gemini tư vấn nội thất
1. Tạo phiên; khách nhập nhu cầu, ngân sách, phong cách và tùy chọn gửi ảnh phòng.
2. Backend xác thực ảnh, xin đồng ý xử lý ảnh qua Gemini, lưu Cloudinary authenticated, gọi model phân tích ảnh/văn bản.
3. Gemini trích xuất tiêu chí có cấu trúc: category, budget_max, currency, colors, styles, room_type, dimensions_known. Không suy diễn kích thước chính xác từ ảnh.
4. Gemini gọi search_products; server lọc SKU đang bán, tồn khả dụng > 0, ngân sách và kích thước bắt buộc nếu biết. Có thể xếp hạng theo mức phù hợp trong phiên, không dùng lịch sử hành vi.
5. Gemini trả danh sách SKU và lý do. Backend xác thực SKU thuộc tập ứng viên, lấy lại giá/tồn/hình ảnh; hiển thị thẻ sản phẩm từ DB.
6. Không có kết quả thì thông báo và hỏi khách có muốn nới điều kiện; không tự vượt ngân sách hoặc bịa SKU. Khách có thể so sánh, hỏi thêm và chọn thử trong phòng.

### BV06 — Gemini mô phỏng nội thất (trọng tâm)
```mermaid
sequenceDiagram
 participant C as Customer
 participant A as Express
 participant D as TiDB
 participant S as Cloudinary
 participant G as Gemini
 C->>A: Chọn roomImageId, variantId, vị trí tùy chọn
 A->>D: Kiểm tra chủ sở hữu, SKU, tồn, quota, cache
 A-->>C: 202 + visualizationId (nếu chưa có cache)
 A->>S: Đọc ảnh phòng gốc và ảnh SKU
 A->>G: Hai ảnh + thông số + prompt
 G-->>A: Ảnh kết quả hoặc lỗi
 A->>S: Lưu ảnh authenticated
 A->>D: Lưu trạng thái, SKU, chi phí
 C->>A: Poll trạng thái
 A-->>C: Ảnh mô phỏng + thẻ SKU + cảnh báo
 C->>A: Thêm SKU vào giỏ (xác thực lại)
```
- Chỉ tạo ảnh khi khách chủ động yêu cầu. Nếu đổi màu/chất liệu phải chọn SKU có thật; dùng ảnh của SKU đó.
- Luôn bắt đầu từ ảnh phòng gốc. Prompt giữ kiến trúc, góc máy, ánh sáng, đặc trưng sofa; không tự thêm đồ hoặc xóa nội thất trừ yêu cầu được xác nhận.
- Không hứa ảnh giống 100% hay khẳng định vừa phòng khi chưa có số đo. Hiển thị ảnh gốc sản phẩm, kích thước, giá và cảnh báo: “Ảnh minh họa mô phỏng ánh sáng và bố cục; màu sắc, chất liệu, kích thước thực tế xem theo thông số sản phẩm.”
- Kết quả có nút thêm giỏ, thử mẫu/màu khác, tư vấn kích thước. Không tự đặt hàng. Nếu SKU hết hàng sau khi render vẫn xem được ảnh cũ nhưng khóa mua.
- Cache theo chủ sở hữu, hash ảnh phòng, SKU, phiên bản ảnh sản phẩm, prompt/model và vị trí. Giới hạn lượt tạo, tránh yêu cầu trùng, không tự retry nếu chưa rõ nhà cung cấp đã tính phí.
- Lỗi Gemini/Cloudinary: giữ phiên tư vấn, trả trạng thái lỗi rõ ràng; mua sắm thường vẫn hoạt động.

### BV07 — Hậu mãi và marketing
Voucher có hiệu lực, hạn mức tổng, giới hạn mỗi khách, đơn tối thiểu; một voucher/đơn trong MVP. Chỉ đánh giá sản phẩm thuộc đơn đã hoàn thành, một đánh giá/chi tiết đơn. Nhân viên tiếp nhận hỗ trợ, tư vấn kích thước/lắp đặt; ảnh riêng tư chỉ được chia sẻ khi khách chủ động đồng ý. Thông báo đơn trong ứng dụng; email marketing là mở rộng và cần opt-in.

### BV08 — Báo cáo
Doanh thu ghi nhận theo đơn hoàn thành, trừ khoản hoàn tiền đã thực hiện; giá vốn snapshot khi xuất. Lợi nhuận gộp = doanh thu hàng hóa thuần - giá vốn hàng bán thuần (đảo giá vốn khi hàng bán lại được nhận về); phí giao và chi phí AI trình bày riêng. Báo cáo AI đếm phiên, lần gọi, ảnh thành công, chi phí ước tính, lượt thêm giỏ và đơn có nguồn AI. Không diễn giải doanh thu có liên quan AI thành doanh thu tăng thêm do AI. Gắn nguồn qua ai_session_id/visualization_id trên cart/order item; không thu thập hồ sơ hành vi.

## 4. Quy tắc dùng chung
- Tiền VND dạng số nguyên; lưu UTC, hiển thị Asia/Ho_Chi_Minh. Không dùng float tính tiền.
- Tất cả thao tác quản trị kiểm tra quyền server-side; khách chỉ truy cập dữ liệu của mình.
- Ảnh phòng và mô phỏng mặc định lưu 30 ngày (đề xuất), có xóa sớm; thông báo rõ dịch vụ ngoài và chính sách lưu dữ liệu nhà cung cấp.
- Quota đề xuất: guest 10 chat/ngày, customer 50 chat và 5 render/ngày; guest không render. Giới hạn cấu hình, theo tài khoản/IP/session, thêm ngân sách toàn hệ thống.

## 5. Tiêu chí nghiệm thu chính
| ID | Tình huống | Kết quả |
|---|---|---|
| AC01 | Hai khách đặt SKU còn 1 | Chỉ một đơn giữ tồn thành công |
| AC02 | Callback thanh toán trùng | Một lần ghi nhận |
| AC03 | AI trả SKU giả/hết hàng | Không hiển thị như sản phẩm mua được |
| AC04 | Ngân sách 15 triệu | Không đề xuất vượt điều kiện cứng |
| AC05 | Chỉ chat không bấm thử | Không gọi model tạo ảnh |
| AC06 | Chọn SKU xám | Render bằng ảnh SKU xám, giỏ đúng SKU |
| AC07 | Người khác truy cập ảnh | 403/404, không lộ URL riêng |
| AC08 | Quota hết hoặc Gemini lỗi | Thông báo rõ, không làm hỏng luồng bán hàng |
| AC09 | Xóa ảnh phòng | Xóa/thu hồi ảnh gốc và ảnh dẫn xuất, chặn truy cập ngay |
| AC10 | Hủy đơn trước xuất | Giải phóng đúng reserved |
| AC11 | Render lặp cùng tham số | Tái sử dụng ảnh nếu còn hiệu lực |
| AC12 | Không biết kích thước phòng | Không khẳng định sản phẩm vừa phòng |

Các tài liệu tiếp theo: [Phân hệ](02-phan-he-chuc-nang.md), [Database](03-thiet-ke-database.md), [Kiến trúc](04-kien-truc-he-thong.md).
