# Thiết kế cũ (đã được thay thế)

**Không dùng tài liệu này để triển khai.** Phương án hoàn tiền VNPay tự động đã bị loại bỏ theo yêu cầu mới. Xem [thiết kế hoàn tiền chuyển khoản thủ công](./quy-trinh-hoan-tien-chuyen-khoan-thu-cong.md).

## Phạm vi và nguyên tắc

Áp dụng cho đơn COD và đơn thanh toán VNPay. Tách ba khái niệm: trạng thái đơn (`orders`), trạng thái thu tiền (`payments`) và trạng thái hoàn tiền (`refunds`). Không suy ra tiền đã về khách chỉ từ trạng thái đơn `CANCELLED` hoặc yêu cầu hoàn đã được tiếp nhận.

**Hiện trạng:** `orders.service.js` cho khách hủy khi `PENDING_PAYMENT`/`PENDING_CONFIRMATION`; nhân viên có thể hủy từ `CONFIRMED`, `PREPARING`, `DELIVERY_FAILED`. Trả hàng chạy `REQUESTED → APPROVED → RECEIVED → RESOLVED`. `payments.service.js` hiện chỉ cho nhân viên đổi refund `PENDING → COMPLETED` bằng mã nhập tay, chưa gọi VNPay Refund API hoặc đối soát kết quả. Không đổi nghĩa của các bản ghi `COMPLETED` cũ khi chuyển sang thiết kế mới: đánh dấu `LEGACY_MANUAL` trong lịch sử đối soát và kiểm tra riêng.

## Quy tắc nghiệp vụ

| Tình huống | Đơn | Kho | Tiền | Hành động |
| --- | --- | --- | --- | --- |
| COD trước giao | `PENDING_CONFIRMATION`, `CONFIRMED` hoặc `PREPARING` → `CANCELLED` | Nhả hàng đã giữ đúng một lần | Chưa thu → không hoàn | Khách tự hủy chỉ khi chờ xác nhận; sau đó nhân viên xử lý. |
| VNPay chưa trả tiền | `PENDING_PAYMENT` → `CANCELLED` | Chưa giữ hàng | Không hoàn nếu giao dịch cuối cùng thất bại | Giữ khả năng tiếp nhận callback thanh toán đến muộn. |
| VNPay đã trả tiền, chưa giao | `PENDING_CONFIRMATION`, `CONFIRMED` hoặc `PREPARING` → `CANCELLED` | Nhả hàng đã giữ | Tạo yêu cầu hoàn toàn bộ đúng một lần | Chuyển yêu cầu đến cổng; xác thực và đối soát kết quả. |
| VNPay thanh toán thành công sau khi đơn hủy/hết hạn | Đơn giữ `CANCELLED` | Không giữ hàng | Tạo yêu cầu hoàn toàn bộ đúng một lần | Không phục hồi đơn và không ghi nhận doanh thu đơn hoàn thành. |
| Giao thất bại | `SHIPPING` → `DELIVERY_FAILED` → `SHIPPING` hoặc `CANCELLED` | Chỉ nhập lại khi xác nhận hàng thật đã về | COD chưa thu: không hoàn; VNPay đã thu: hoàn toàn bộ | Lưu bằng chứng nhận hàng về. |
| Đã giao, yêu cầu trả một phần/toàn bộ | Đơn giữ `DELIVERED`/`COMPLETED` | Chỉ nhập kho số lượng đạt kiểm tra | Hoàn tiền sản phẩm theo số lượng được duyệt và chiết khấu đã phân bổ | Không biến trả hàng thành hủy đơn. |
| COD sau khi đã thu, có trả hàng | Đơn giữ trạng thái | Nhập kho theo kết quả kiểm tra | Hoàn thủ công bằng phương thức có chứng từ | Trước khi nhận yêu cầu hoàn phải có bản ghi thu COD `PAID`. |

Phí giao hàng không mặc định được hoàn khi khách trả một phần. Khi hoàn toàn bộ vì giao thất bại/hủy trước giao, hoàn theo số tiền thực thu (`payments.amount`), gồm các khoản khách đã trả. Quy tắc phí đối với trả hàng sau giao cần được thể hiện rõ trên màn hình xét duyệt; không âm thầm cộng/trừ phí.

## Trạng thái và quyền điều khiển

- `payments`: `PENDING → PAID | FAILED`; chỉ callback đã xác thực hoặc nghiệp vụ xác nhận thu COD hợp lệ được chuyển trạng thái. Callback lặp là bất biến (idempotent). Đơn hết hạn vẫn có thể có khoản `PAID` đến muộn cần hoàn.
- `returns`: `REQUESTED → APPROVED | REJECTED`, `APPROVED → RECEIVED`, `RECEIVED → RESOLVED`. Cần bổ sung bằng chứng nhận hàng, quyết định duyệt số lượng, người thực hiện và thời điểm. Không tự động hoàn khi mới `APPROVED`.
- `refunds`: `PENDING → PROCESSING → SUCCEEDED | FAILED | NEEDS_RECONCILIATION`. `PROCESSING` là đã gửi lệnh tới cổng hoặc đang thực hiện chuyển khoản; `SUCCEEDED` chỉ khi nhận và xác thực thành công từ VNPay hoặc nhân viên có chứng từ đối soát chuyển khoản. Timeout/đứt kết nối → `NEEDS_RECONCILIATION`, không phát lệnh mới với mã khác. `FAILED` cần lý do; thử lại bằng attempt mới gắn cùng refund. Giữ `COMPLETED` cũ dưới nhãn legacy đến khi đối soát.
- Quyền: khách tạo yêu cầu hủy/trả và xem tiến độ; nhân viên xét duyệt, ghi nhận nhận hàng; quyền `payments.manage` cho người gửi/đối soát hoàn. Không cho cùng một thao tác đánh dấu nhận hàng và xác nhận tiền đã hoàn.

## Luồng gửi hoàn VNPay

1. Trong transaction, khóa đơn/thanh toán/hoàn, kiểm tra `PAID`, số tiền còn có thể hoàn và khóa refund thành `PROCESSING` cùng `request_id` duy nhất. Ràng buộc tổng refund đang xử lý hoặc thành công không vượt tiền đã thu. Ghi outbox attempt rồi commit; không giữ transaction DB trong khi gọi mạng.
2. Worker gửi `vnp_Command=refund` qua HTTPS JSON, HMAC SHA512 theo chuỗi trường của VNPay; lưu `vnp_RequestId` và loại giao dịch `02` (toàn phần) hoặc `03` (một phần). Lưu thông tin gốc cần thiết tại thời điểm thanh toán: merchant reference, mã giao dịch VNPay, ngày giao dịch, tiền thực thu. Không suy luận ngày thanh toán từ ngày tạo đơn.
3. Xác thực chữ ký phản hồi, mã đơn, số tiền, mã yêu cầu và mã giao dịch. Chỉ khi trạng thái trả về xác nhận hoàn thành mới chuyển `SUCCEEDED`; các trạng thái đang xử lý giữ `PROCESSING` và tra cứu/đối soát trước khi thử lại. Mã lỗi hoặc timeout ghi `NEEDS_RECONCILIATION` nếu không chắc cổng đã nhận lệnh.
4. Đối với hoàn COD thủ công, nhập kênh hoàn, mã giao dịch, chứng từ, người duyệt và thời điểm xác minh; có thể yêu cầu hai người thực hiện/duyệt khi triển khai thực tế. Không gọi API VNPay cho giao dịch COD.

Tài liệu chính thức: https://sandbox.vnpayment.vn/apis/docs/truy-van-hoan-tien/querydr%26refund.html . Cần kiểm thử các tình huống phản hồi trùng, timeout, trạng thái xử lý trung gian và hoàn một phần trong sandbox trước khi bật gửi tự động.

## Thay đổi dữ liệu và API dự kiến

- Bổ sung `refund_requests` hoặc mở rộng `refunds` với `requested_amount`, `approved_amount`, `method`, `status`, `request_id` (unique), `provider_ref`, `failure_reason`, `attempt_count`, `last_checked_at` và dấu vết tạo/duyệt. `refund_attempts` lưu request/response đã lược bỏ thông tin nhạy cảm; `payment_events` tiếp tục lưu callback. Index `(payment_id, status)` và `(return_id)`; khóa hoặc chỉ mục duy nhất cho mỗi lần hoàn toàn bộ do hủy, và một yêu cầu hoàn cho mỗi return.
- Lưu ngày giao dịch và mã giao dịch VNPay khi xác thực callback. Bổ sung dấu vết chứng từ thu COD, nhận hàng hoàn, nhập kho. Triển khai migration idempotent, kiểm tra bản ghi hoàn cũ và lập kế hoạch chuyển trạng thái trước khi thêm ràng buộc unique.
- `POST /orders/:id/cancel`: trả trạng thái đơn và `refund.status` nếu phát sinh; luôn khóa đơn để chống callback đua nhau. Không trả lời “đã hoàn tiền” khi chỉ mới tạo yêu cầu.
- `POST /returns`: kiểm tra tổng số lượng đã yêu cầu (trừ yêu cầu bị từ chối). `PATCH /admin/returns/:id`: ghi nhận số lượng thực nhận và số lượng được hoàn; trả ID refund. `GET /returns/:id` và `GET /orders/:id`: hiển thị trạng thái hoàn cho chủ đơn.
- `POST /admin/refunds/:id/execute`: phát lệnh/ghi nhận yêu cầu hoàn, có idempotency key; `GET /admin/refunds/:id`: lịch sử xử lý. `POST /admin/refunds/:id/reconcile`: tra cứu kết quả khi không chắc trạng thái. API xác nhận thủ công chỉ dùng cho COD và có chứng từ, tuyệt đối không thể đánh dấu VNPay thành công chỉ bằng chuỗi tự nhập.

## Thứ tự triển khai và tiêu chí nghiệm thu

1. Migration và quy tắc chống hoàn trùng/vượt tiền; đọc được dữ liệu cũ, màn hình không hiểu nhầm `PENDING` là đã hoàn.
2. Tách nghiệp vụ hủy, nhận hàng, xử lý hoàn thành service theo lớp routes → controller → service → repository; dùng transaction và khóa thứ tự nhất quán `orders → payments → refunds → inventories` để giảm deadlock.
3. Thực hiện hoàn COD có chứng từ; hiển thị trạng thái cho khách và nhân viên.
4. Tích hợp VNPay refund + tra cứu, xác thực phản hồi, worker/outbox và sandbox tests; bật qua cấu hình sau khi đủ dữ liệu giao dịch gốc. Không tự động gọi hoàn nếu cấu hình chưa hoàn chỉnh.
5. Kiểm thử: hủy đua callback VNPay, IPN lặp, thanh toán muộn, hết hạn, hết tồn, COD chưa thu, trả nhiều phần, từ chối yêu cầu, timeout khi hoàn, tra cứu sau timeout, trùng mã và tổng tiền hoàn vượt tiền đã thu. Xác nhận tồn kho và mã giảm giá chỉ đổi một lần.

### Ranh giới hiện tại

Tài liệu này là thiết kế triển khai. Mã hiện tại **chưa** có VNPay Refund API, chưa có worker đối soát hoặc trạng thái `PROCESSING`/`NEEDS_RECONCILIATION`; phải triển khai và nghiệm thu trước khi mô tả với khách rằng hệ thống hoàn tiền tự động.
