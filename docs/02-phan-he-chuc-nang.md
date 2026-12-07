# 02 — Đặc tả phân hệ chức năng

> Phiên bản 1.0 · MVP và mở rộng. Mỗi mã là nhóm năng lực nghiệp vụ, không nhất thiết là một màn hình hay API.

## 1. Phân rã tổng thể
```mermaid
flowchart TD
 S[Hệ thống kinh doanh nội thất + Gemini] --> TK[Tài khoản và quyền]
 S --> SP[Sản phẩm]
 S --> KHO[Kho hàng]
 S --> MS[Mua sắm]
 S --> DH[Đơn hàng và thanh toán]
 S --> AI[Tư vấn và mô phỏng AI]
 S --> MK[Marketing và chăm sóc]
 S --> BC[Quản trị và báo cáo]
```

Ký hiệu: G=Guest, C=Customer, S=Staff được cấp quyền, A=Admin. MVP là phạm vi đề xuất bắt buộc; MR là mở rộng, không chặn nghiệm thu MVP.

## 2. Tài khoản và phân quyền
| Mã | Chức năng | Vai trò | Mức |
|---|---|---|---|
| TK01 | Đăng ký, đăng nhập, đăng xuất | G/C/S/A | MVP |
| TK02 | Đổi, quên, đặt lại mật khẩu | C/S/A | MVP |
| TK03 | Hồ sơ cá nhân | C/S/A | MVP |
| TK04 | Quản lý địa chỉ giao hàng | C | MVP |
| TK05 | Quản lý khách hàng, khóa/mở khóa | A | MVP |
| TK06 | Quản lý nhân viên | A | MVP |
| TK07 | Quản lý vai trò và quyền | A | MVP |
| TK08 | Đồng ý xử lý ảnh, quản lý/xóa dữ liệu tư vấn | C | MVP |

## 3. Sản phẩm nội thất
| Mã | Chức năng | Vai trò | Mức |
|---|---|---|---|
| SP01 | CRUD danh mục | S/A | MVP |
| SP02 | CRUD sản phẩm, mô tả, thương hiệu | S/A | MVP |
| SP03 | CRUD biến thể SKU, màu, chất liệu, kích thước, giá bán | S/A | MVP |
| SP04 | Quản lý ảnh sản phẩm và ảnh đúng SKU | S/A | MVP |
| SP05 | Quản lý phong cách, loại phòng, bảo hành | S/A | MVP |
| SP06 | Công bố/ẩn, ngừng kinh doanh | S/A | MVP |
| SP07 | Tìm kiếm, lọc quản trị | S/A | MVP |
| SP08 | Nhập danh mục/sản phẩm hàng loạt | S/A | MR |

## 4. Kho hàng
| Mã | Chức năng | Vai trò | Mức |
|---|---|---|---|
| KHO01 | Quản lý nhà cung cấp | S/A | MVP |
| KHO02 | Xem tồn thực, giữ chỗ, khả dụng theo SKU | S/A | MVP |
| KHO03 | Tạo, ghi sổ phiếu nhập/xuất | S/A | MVP |
| KHO04 | Kiểm kê và điều chỉnh tồn có lý do | S/A | MVP |
| KHO05 | Lịch sử biến động kho | S/A | MVP |
| KHO06 | Cảnh báo tồn thấp/hết hàng | S/A | MVP |
| KHO07 | Giữ hàng, giải phóng, xuất theo đơn | Hệ thống | MVP |
| KHO08 | Giá trị tồn và giá vốn bình quân | S/A | MVP |

## 5. Mua sắm trực tuyến
| Mã | Chức năng | Vai trò | Mức |
|---|---|---|---|
| MS01 | Trang chủ, danh mục, danh sách | G/C | MVP |
| MS02 | Chi tiết sản phẩm, ảnh, thông số, biến thể | G/C | MVP |
| MS03 | Tìm kiếm từ khóa, lọc, sắp xếp | G/C | MVP |
| MS04 | So sánh sản phẩm | G/C | MVP |
| MS05 | Danh sách yêu thích (thủ công, không dùng làm recommendation) | C | MVP |
| MS06 | Thêm/sửa/xóa giỏ hàng | G/C | MVP |
| MS07 | Áp dụng voucher và xem tổng chi phí | C | MVP |
| MS08 | Tiến hành checkout | C | MVP |

## 6. Đơn hàng, thanh toán và vận chuyển
| Mã | Chức năng | Vai trò | Mức |
|---|---|---|---|
| DH01 | Đặt hàng, địa chỉ, phí giao, phương thức thanh toán | C | MVP |
| DH02 | COD và một cổng thanh toán sandbox | C | MVP |
| DH03 | Xem lịch sử/chi tiết/trạng thái đơn | C | MVP |
| DH04 | Hủy đơn hợp lệ, xác nhận đã nhận | C | MVP |
| DH05 | Yêu cầu trả hàng/hoàn tiền | C | MVP |
| DH06 | Danh sách, lọc, xác nhận và xử lý đơn | S/A | MVP |
| DH07 | Cập nhật giao hàng, mã vận đơn thủ công | S/A | MVP |
| DH08 | Đối soát thanh toán, xử lý callback | S/A/Hệ thống | MVP |
| DH09 | Xử lý hủy, trả hàng và hoàn tiền | S/A | MVP |
| DH10 | Phiếu bán hàng và lịch sử trạng thái | S/A | MVP |
| DH11 | Tích hợp API vận chuyển và hoàn tiền tự động | S/A | MR |

## 7. Gemini AI — trọng tâm
### 7.1 Tư vấn thông minh
| Mã | Chức năng | Vai trò | Mức |
|---|---|---|---|
| AI01 | Tạo phiên, gửi câu hỏi, tiếp tục ngữ cảnh | G/C | MVP |
| AI02 | Trích xuất nhu cầu, ngân sách, phong cách | G/C | MVP |
| AI03 | Tìm SKU qua function calling chỉ đọc | Hệ thống | MVP |
| AI04 | Tư vấn, giải thích và so sánh sản phẩm thực | G/C | MVP |
| AI05 | Lịch sử phiên tư vấn | C | MVP |
| AI06 | Tư vấn bộ nhiều sản phẩm theo ngân sách | C | MR |

### 7.2 Phân tích không gian
| Mã | Chức năng | Vai trò | Mức |
|---|---|---|---|
| AI07 | Upload ảnh phòng và đồng ý xử lý | C | MVP |
| AI08 | Gemini phân tích phong cách, màu, ánh sáng, bố cục | C | MVP |
| AI09 | Hỏi thêm số đo và yêu cầu bố trí | C | MVP |
| AI10 | Tư vấn SKU dựa trên ảnh và điều kiện khách nhập | C | MVP |

### 7.3 Mô phỏng nội thất trong không gian thực
| Mã | Chức năng | Vai trò | Mức |
|---|---|---|---|
| AI11 | Chọn đúng SKU và bấm Thử trong phòng | C | MVP |
| AI12 | Tạo ảnh kết hợp ảnh phòng gốc và ảnh SKU | Hệ thống | MVP |
| AI13 | Hiển thị tiến trình và lỗi, xem trước/sau | C | MVP |
| AI14 | Thử mẫu/màu/chất liệu khác có thật | C | MVP |
| AI15 | Điều chỉnh vị trí theo mô tả | C | MVP |
| AI16 | Lưu, xem lại, xóa ảnh mô phỏng | C | MVP |
| AI17 | Thêm đúng SKU vào giỏ từ kết quả | C | MVP |
| AI18 | Chuyển yêu cầu tư vấn kỹ thuật cho nhân viên | C | MVP |
| AI19 | Đánh giá ảnh và báo sai lệch | C | MVP |
| AI20 | Mô phỏng nhiều sản phẩm trong một phòng | C | MR |

### 7.4 Quản trị AI
| Mã | Chức năng | Vai trò | Mức |
|---|---|---|---|
| AI21 | Cấu hình model, prompt, bật/tắt | A | MVP |
| AI22 | Quota chat/render và ngân sách | A | MVP |
| AI23 | Nhật ký gọi API, token, ảnh, lỗi, chi phí ước tính | A | MVP |
| AI24 | Quản lý phản hồi và trạng thái job | A | MVP |
| AI25 | Cache, dọn ảnh hết hạn, kiểm soát quyền truy cập | Hệ thống | MVP |

Không có module cá nhân hóa hành vi. Gemini chỉ đọc ngữ cảnh phiên và dữ liệu sản phẩm công khai. Không cấp công cụ ghi đơn, kho, thanh toán cho AI.

## 8. Marketing và chăm sóc
| Mã | Chức năng | Vai trò | Mức |
|---|---|---|---|
| MK01 | Quản lý voucher và điều kiện | S/A | MVP |
| MK02 | Banner, bộ sưu tập | S/A | MVP |
| MK03 | Bài viết nội thất | S/A | MR |
| MK04 | Đánh giá sản phẩm, ảnh đánh giá | C | MVP |
| MK05 | Kiểm duyệt và phản hồi đánh giá | S/A | MVP |
| MK06 | Yêu cầu hỗ trợ/tư vấn kỹ thuật | C/S/A | MVP |
| MK07 | Thông báo trạng thái đơn trong ứng dụng | C/Hệ thống | MVP |
| MK08 | Email marketing opt-in | C/S/A | MR |

## 9. Quản trị và báo cáo
| Mã | Chức năng | Vai trò | Mức |
|---|---|---|---|
| BC01 | Dashboard doanh thu, đơn, khách hàng | A/S | MVP |
| BC02 | Doanh thu, lợi nhuận gộp theo kỳ | A/S | MVP |
| BC03 | Sản phẩm bán chạy, doanh thu danh mục, tồn kho | A/S | MVP |
| BC04 | Báo cáo khách hàng và voucher | A/S | MVP |
| BC05 | Báo cáo lượt chat, render, lỗi, chi phí AI | A | MVP |
| BC06 | Thống kê thêm giỏ và mua hàng có nguồn AI | A | MVP |
| BC07 | Cấu hình website, giao hàng, bảo hành, đổi trả | A | MVP |
| BC08 | Nhật ký quản trị | A | MVP |
| BC09 | Xuất CSV/Excel | A | MR |

## 10. Danh sách màn hình
- Public: trang chủ, catalog, chi tiết, so sánh, đăng nhập/đăng ký/quên mật khẩu.
- Customer: giỏ, checkout, kết quả thanh toán, đơn hàng, hồ sơ/địa chỉ, yêu thích, đánh giá, thông báo, hỗ trợ, trang AI (chat + upload + thẻ SKU + trước/sau + lịch sử).
- Admin/Staff: dashboard, sản phẩm/danh mục/SKU/ảnh, nhà cung cấp/kho/phiếu/kiểm kê, đơn/thanh toán/trả hàng, tài khoản/quyền, voucher/banner, đánh giá/hỗ trợ, cấu hình AI/log/job/báo cáo, cấu hình hệ thống.

## 11. Yêu cầu phi chức năng và kiểm thử
- NFR01: RBAC và kiểm tra sở hữu mọi resource, bcrypt, TLS, validate input, prepared statements.
- NFR02: API nghiệp vụ p95 dưới 500ms là mục tiêu thử nghiệm với 20 người đồng thời và dữ liệu demo; không áp cho AI/upload.
- NFR03: Render bất đồng bộ, UI hiển thị QUEUED/RUNNING/SUCCEEDED/FAILED; timeout cấu hình, không giả tiến độ phần trăm.
- NFR04: Quota nguyên tử, giới hạn upload, chống request trùng, chi phí theo model và phiên.
- NFR05: Ảnh riêng tư, xóa sớm, TTL, không log ảnh/base64/secret.
- NFR06: Responsive, bàn phím, alt text, trạng thái loading/empty/error; ảnh mô phỏng luôn có nhãn.
- NFR07: Backup, migration, test restore và log lỗi có request ID.
- NFR08: Đánh giá AI bằng tập câu hỏi gán nhãn, tỷ lệ SKU hợp lệ, đáp ứng ngân sách, độ giống sản phẩm do người đánh giá; không tự đặt số liệu kết quả.

Xem [quy trình và AC01–AC12](01-phan-tich-nghiep-vu.md), [database](03-thiet-ke-database.md), [API và kiến trúc](04-kien-truc-he-thong.md).
