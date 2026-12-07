# Kế hoạch hoàn thiện phần thương mại (không gồm AI)

## Nguyên tắc thực hiện

- Giữ React/Vite, Express, TiDB, các module và API `/api/v1` hiện tại. Logic tiền, tồn kho, quyền và trạng thái nằm ở server; UI chỉ hiển thị và gửi ý định.
- Dùng transaction cho mọi thay đổi đơn, tồn và voucher; idempotency cho tạo đơn và nhận kết quả thanh toán. Dùng ràng buộc DB và helper hiện có trước khi thêm abstraction.
- Chốt từng luồng bằng kiểm thử từ input sai, không đủ hàng, race, callback giả/trùng/đến muộn đến giao dịch thành công. Không dùng return URL của trình duyệt để xác nhận đã thanh toán.

## Thứ tự triển khai

1. **Nền tảng:** kiểm kê API, schema, màn hình; sửa lỗi xác thực/ủy quyền và migration; cấu hình mẫu môi trường. Dựng môi trường TiDB và URL HTTPS công khai để thử IPN.
2. **Giỏ và checkout:** đồng bộ giỏ khách khi đăng nhập, sửa/xóa số lượng, địa chỉ, quote, voucher, giá và tồn tính lại tại lúc tạo đơn; chống SKU lặp và đơn trùng.
3. **Thanh toán VNPay sandbox:** tạo URL 2.1.0 có HMAC-SHA512; kiểm tra TMN code, chữ ký, tiền, đơn và trạng thái ở IPN GET; chống sự kiện lặp, xử lý kết quả đến muộn và trang return chỉ tra cứu trạng thái server.
4. **Vận hành đơn/kho:** state machine có điều kiện, xuất kho một lần, hủy giải phóng giữ tồn, giao thất bại, hoàn kho theo hàng nhận thực tế; lịch sử, đơn vận chuyển và hết hạn thanh toán tự động.
5. **Hậu mãi và quản trị:** yêu cầu trả hàng, duyệt/nhận/giải quyết, hoàn tiền có đối soát; CRUD voucher, banner, đánh giá, hỗ trợ, khách/nhân viên/quyền, cài đặt và báo cáo. Tạo màn hình quản trị tương ứng, kiểm tra quyền server-side.
6. **Nghiệm thu:** unit, integration TiDB, E2E trình duyệt trên sandbox; xác minh đồng thời, bảo mật webhook, hồi phục sau lỗi và đối soát doanh thu/tồn.

Antigravity được giao các màn hình CRUD và nối API độc lập khi bộ điều khiển cho phép. Codex đảm nhận transaction, thanh toán, state machine, bảo mật và tích hợp. Chỉ đánh dấu hoàn thành khi chạy được trên TiDB và VNPay sandbox thật.

## Trạng thái phiên triển khai 02/12/2026

- Đã thêm luồng giỏ, checkout, đơn hàng, VNPay IPN/return, voucher, kho khi giao/hủy, trả hàng, thu COD, hoàn tiền thủ công, đánh giá, hỗ trợ, giao diện quản trị cơ bản và kiểm tra quyền đang hiệu lực.
- Đã chạy build frontend và unit test mới. Chưa chạy được HTTP/integration/E2E vì localhost bị `EACCES` và tên miền TiDB không phân giải trong môi trường thực thi.
- Cần cấu hình IPN HTTPS tại merchant portal, chạy migration trên TiDB, kiểm tra sandbox bằng giao dịch thật và đối soát số tiền. Không ghi nhận hạng mục này là hoàn tất trước khi kiểm chứng.
- Chạy `tools/configure-vnpay-ngrok.ps1` để lấy tunnel HTTPS port 3000 từ ngrok local API và cập nhật `PUBLIC_API_URL` trong `server/.env`. Khởi động lại API; đăng ký IPN URL do script in ra ở VNPay sandbox. Return URL được backend suy ra từ cùng origin ngrok. Địa chỉ localhost sao chép trong `.env` sẽ không được dùng làm return URL.
- Antigravity plan/execute bị chặn quyền `command` trong headless mode; chưa có thay đổi file nào do Antigravity thực hiện.
- Chưa hoàn tất: cấu hình hệ thống, đối soát trực tiếp với VNPay, kiểm thử tích hợp/đồng thời và nghiệm thu toàn bộ trường hợp AC. Phần AI nằm ngoài phạm vi.
