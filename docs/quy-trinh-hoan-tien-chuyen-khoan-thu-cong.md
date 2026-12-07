# Hủy đơn, trả hàng và hoàn tiền bằng chuyển khoản thủ công

## Quy tắc đã chốt

- COD và VNPay chỉ là **phương thức thu tiền**. Khi cần hoàn, khách khai báo tài khoản ngân hàng trong hệ thống; nhân viên chuyển khoản thủ công. Không gọi VNPay Refund API.
- Chỉ hoàn số tiền đã thực thu; không coi `CANCELLED`, `RECEIVED` hoặc “đã yêu cầu hoàn” là “đã hoàn tiền”.
- Trả hàng vì lỗi cửa hàng/hàng hóa không trừ phí. Trả hàng do phía khách: khấu trừ **5% giá trị hàng được duyệt trả sau giảm giá** theo mặc định. Quản trị viên chỉnh tỷ lệ trong `system_settings.return_customer_fee_percent`; yêu cầu đã gửi giữ nguyên tỷ lệ đã được khách chấp nhận.
- Phí chỉ áp dụng với **trả hàng sau giao** do phía khách, không tự áp cho hủy trước giao hoặc giao thất bại. Không tạo giao dịch thu phí riêng: trừ ngay vào số tiền hoàn.

## Ma trận xử lý

| Tình huống | Kho và đơn | Tiền |
| --- | --- | --- |
| COD chưa thu, hủy trước giao | `CANCELLED`, nhả hàng đã giữ, giải phóng voucher | Không phát sinh hoàn tiền. |
| VNPay chưa thanh toán, hủy khi chờ thanh toán | `CANCELLED`, chưa giữ hàng | Không hoàn nếu giao dịch cuối cùng thất bại; vẫn xử lý callback đến muộn. |
| VNPay đã thanh toán, hủy trước giao | `CANCELLED`, nhả hàng, giải phóng voucher | Tạo **một** yêu cầu hoàn toàn bộ số tiền đã thu; chuyển khoản ngân hàng thủ công. |
| VNPay báo thành công sau khi hủy/hết hạn hoặc hết hàng | Giữ đơn `CANCELLED`, không phục hồi/giữ hàng | Ghi nhận khoản đã thu và tạo một yêu cầu hoàn toàn bộ. |
| Giao thất bại | Chỉ hủy/nhập lại kho sau khi nhân viên xác nhận đã nhận hàng về | COD chưa thu: không hoàn; VNPay đã thu: hoàn toàn bộ. |
| Đã giao, khách yêu cầu trả một phần/toàn bộ | Đơn giữ `DELIVERED`/`COMPLETED`; chỉ nhập kho số hàng đạt kiểm tra | Hoàn giá trị hàng được duyệt, trừ phí nếu lý do từ phía khách. COD phải có giao dịch thu tiền `PAID`. |

Khách tự hủy tại `PENDING_PAYMENT` hoặc `PENDING_CONFIRMATION`; từ `CONFIRMED`/`PREPARING` nhân viên quyết định. Đơn đang vận chuyển không hủy trực tiếp; đơn đã giao đi qua quy trình trả hàng.

## Trả hàng, phí và sự đồng ý của khách

1. Khách chọn dòng hàng, số lượng, mô tả, lý do chuẩn `STORE_FAULT` hoặc `CUSTOMER_REASON`. Giới hạn tổng số lượng yêu cầu trên từng dòng hàng (không tính yêu cầu bị bác).
2. Nhân viên xét duyệt lý do/số lượng, ghi bằng chứng và người duyệt. Chốt **bản chụp tỷ lệ phí** tại thời điểm báo giá; thay đổi cài đặt sau đó không sửa mức đã báo và được khách chấp nhận.
3. Hiển thị trước khi khách đồng ý: tiền hàng đủ điều kiện hoàn sau giảm giá, tỷ lệ phí, số tiền phí, phí vận chuyển được/không được hoàn và **số tiền thực nhận**. Nếu kiểm tra hàng thực tế làm đổi số tiền hoặc nguyên nhân, phải thông báo và nhận xác nhận lại.
4. Khi nhận hàng, ghi ba số lượng riêng: hàng đã nhận, hàng đủ điều kiện hoàn, hàng đạt chuẩn nhập lại kho. Không nhập kho hàng không đạt.
5. Phí VND = làm tròn tới đồng gần nhất của `giá trị hàng được duyệt × tỷ lệ / 100`; giới hạn phí không vượt giá trị được duyệt. Tiền hoàn = giá trị hàng được duyệt − phí + phí giao hàng được duyệt hoàn. Không hoàn vượt tiền đã thu và trừ các khoản hoàn đã/đang xử lý. Trường hợp tiền hoàn bằng 0 cần quyết định nghiệp vụ riêng, không tạo lệnh chuyển 0 đồng.

## Khai báo ngân hàng, chuyển khoản và đối soát

- Chỉ yêu cầu tài khoản khi số tiền hoàn lớn hơn 0. Khách điền **ngân hàng, số tài khoản, tên chủ tài khoản** qua biểu mẫu của tài khoản đăng nhập; không xin qua chatbot. Nếu người nhận khác người đặt hàng, tạm dừng để xác minh.
- Mã hóa dữ liệu tài khoản khi lưu; chỉ vai trò được phép xem mới giải mã; che số tài khoản ở màn hình mặc định, không ghi vào nhật ký, không gửi trong thông báo. Khách có thể cập nhật trước khi nhân viên ghi nhận đã chuyển.
- Nhân viên kiểm tra thông tin và thực hiện chuyển khoản **ngoài hệ thống**, tải chứng từ, nhập mã giao dịch và thời gian. Một bước đối soát độc lập xác nhận giao dịch trên sao kê; lúc đó mới đổi trạng thái hoàn thành. Nếu chuyển không rõ kết quả, giữ trạng thái “đang đối soát” và khóa thao tác chuyển lần nữa.
- Trạng thái hoàn riêng: `AWAITING_BANK_DETAILS → READY_TO_TRANSFER → TRANSFER_PENDING_VERIFICATION → COMPLETED`; sai lệch hoặc sai tài khoản → `ON_HOLD` và ghi lý do. Không dùng mã giao dịch do nhân viên tự nhập làm bằng chứng duy nhất.
- Khách thấy rõ tiền gốc, phí khấu trừ, tiền thực nhận và tiến độ `Chờ tài khoản → Chờ chuyển → Đang đối soát → Đã hoàn`. Không hứa hoàn tự động hay tiền đã về khi chưa đối soát.

## Cấu trúc triển khai

- Duy trì các lớp `routes → controller → service → repository`. Tách trạng thái `orders`, `payments`, `return_requests` và `refunds`. Lưu `reason_code`, số lượng được duyệt, biên bản nhận hàng, `gross_amount`, `fee_percent_snapshot`, `fee_amount`, `amount` thực hoàn, `bank_details_ciphertext`, `bank_account_last4`, `bank_name`, `beneficiary_name`, `customer_accepted_at`, `bank_transfer_ref`, `transferred_at`, `verified_by`, `verified_at`.
- Tạo bảng `refund_transfer_attempts` để lưu mỗi lần chuyển và đối soát, tránh ghi đè bằng chứng cũ. Khóa giao dịch/unique key/idempotency key để chống tạo hai khoản hoàn cùng lý do, hoàn vượt tiền thu và chuyển hai lần. Giữ lịch sử cho dữ liệu `COMPLETED` cũ để rà soát chứng từ thay vì mặc định nó đã đối soát.
- `POST /orders/:id/cancel` trả trạng thái đơn và yêu cầu hoàn nếu đã thu. `POST /returns` nhận lý do chuẩn; `PATCH /admin/returns/:id` ghi quyết định và số tiền. `PUT /me/refunds/:id/bank-details` cho chủ đơn; `GET /me/refunds/:id` trả trạng thái và tiền, **không trả số tài khoản đầy đủ**. `POST /admin/refunds/:id/record-transfer` ghi chứng từ; `POST /admin/refunds/:id/verify-transfer` đối soát độc lập. Cấu hình tỷ lệ và audit thuộc quyền quản trị.

## Kiểm tra nghiệm thu

COD chưa/đã thu, VNPay thành công trước/sau hủy, IPN lặp, trả nhiều phần, khách đổi ý, lỗi do cửa hàng, phí chưa cấu hình, thay tỷ lệ sau khi khách đồng ý, tiền hoàn thay đổi khi kiểm tra hàng, chuyển khoản thất bại, nhân viên nhấn chuyển hai lần, hoàn vượt tiền thu, kho/voucher cập nhật đúng một lần và không lọt thông tin tài khoản vào log.

**Triển khai:** backend, biểu mẫu ngân hàng, phí và hai bước ghi nhận/đối soát đã được thêm vào mã nguồn. Cần chạy migration `010_manual_refunds.sql` và khởi động lại backend trước khi dùng. Giai đoạn hiện tại ghi mã giao dịch và mã đối soát; tải tệp chứng từ ngân hàng và đối soát tự động với ngân hàng chưa được tích hợp.
