# HonLoang — tài liệu hệ thống kinh doanh nội thất

**Phạm vi bàn giao hiện tại:** AI tư vấn nội thất bằng văn bản và gợi ý sản phẩm thực tế. Tính năng tạo ảnh mô phỏng phòng được tạm dừng (`AI_RENDER_ENABLED=false`) vì Gemini API tạo ảnh cần gói trả phí. Các phần mô phỏng trong tài liệu 01–04 là thiết kế cho khả năng mở rộng về sau.

1. [Phân tích nghiệp vụ](01-phan-tich-nghiep-vu.md): quy trình, quy tắc, tiêu chí nghiệm thu.
2. [Phân hệ chức năng](02-phan-he-chuc-nang.md): phạm vi 8 nhóm năng lực.
3. [Thiết kế database](03-thiet-ke-database.md): bảng, quan hệ, giao dịch.
4. [Kiến trúc hệ thống](04-kien-truc-he-thong.md): React, Express, TiDB, Cloudinary, Gemini.
5. [Kế hoạch hoàn thiện](05-ke-hoach-hoan-thien.md): thứ tự làm, trạng thái và điều kiện nghiệm thu phần thương mại.

`client/` và `server/` đã có mã nguồn đang phát triển. Các tài liệu 01–04 là thiết kế mục tiêu, không phải lời xác nhận tính năng đã triển khai hoặc đã chạy thử. Migrations nằm trong `server/migrations/`; kiểm chứng TiDB, VNPay sandbox và E2E cần thực hiện trên môi trường có kết nối mạng và callback HTTPS công khai.
