import { Link } from 'react-router-dom';
import { openChat } from '../features/ai/openChat.js';

/**
 * Chân trang chung của cửa hàng gồm giới thiệu thương hiệu, liên kết nhanh và địa chỉ showroom.
 */
export function Footer() {
  return (
    <footer className="bg-surface-container-low border-t border-outline-variant py-section-sm">
      <div className="max-w-7xl mx-auto px-gutter-md lg:px-page-margin grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-xl">
        <div className="flex flex-col gap-gutter-sm">
          <span className="font-headline text-headline-md text-on-surface">FURNI STUDIO</span>
          <p className="font-body text-body-sm text-on-surface-variant">
            Nội thất tối giản phong cách Japandi &amp; Bắc Âu. Tư vấn lựa chọn sản phẩm theo nhu cầu và ngân sách cùng FURNI AI.
          </p>
        </div>
        <div className="flex flex-col gap-gutter-sm">
          <h4 className="font-title text-title-md text-on-surface">Sản phẩm</h4>
          <Link to="/catalog" className="font-body text-body-sm text-on-surface-variant hover:text-on-surface">
            Sofa &amp; Ghế thư giãn
          </Link>
          <Link to="/catalog" className="font-body text-body-sm text-on-surface-variant hover:text-on-surface">
            Bàn ăn &amp; Ghế gỗ
          </Link>
          <Link to="/catalog" className="font-body text-body-sm text-on-surface-variant hover:text-on-surface">
            Giường &amp; Tủ đầu giường
          </Link>
        </div>
        <div className="flex flex-col gap-gutter-sm">
          <h4 className="font-title text-title-md text-on-surface">Dịch vụ</h4>
          <button type="button" onClick={() => openChat()} className="text-left font-body text-body-sm text-on-surface-variant hover:text-on-surface">
            Tư vấn không gian AI
          </button>
          <Link to="/orders" className="font-body text-body-sm text-on-surface-variant hover:text-on-surface">
            Tra cứu đơn hàng
          </Link>
          <Link to="/cart" className="font-body text-body-sm text-on-surface-variant hover:text-on-surface">
            Giỏ hàng
          </Link>
        </div>
        <div className="flex flex-col gap-gutter-sm">
          <h4 className="font-title text-title-md text-on-surface">Showroom</h4>
          <p className="font-body text-body-sm text-on-surface-variant">42 Xuân Thủy, Thảo Điền, TP. Thủ Đức, TP.HCM</p>
          <p className="font-body text-body-sm text-on-surface-variant">18 Lý Thường Kiệt, Hoàn Kiếm, Hà Nội</p>
        </div>
      </div>
    </footer>
  );
}
