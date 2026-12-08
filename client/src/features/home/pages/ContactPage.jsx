import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useDocumentMeta } from '../../../services/seo.js';
import { useAuth } from '../../../app/AuthContext.jsx';
import { useNotification } from '../../../app/NotificationContext.jsx';
import { apiRequest } from '../../../services/api.js';
import { openChat } from '../../ai/openChat.js';

/**
 * Trang liên hệ showroom và gửi phiếu yêu cầu tư vấn thiết kế nội thất.
 */
export function ContactPage() {
  useDocumentMeta({
    title: 'Liên hệ tư vấn',
    description: 'Liên hệ showroom FURNI STUDIO tại TP.HCM & Hà Nội hoặc gửi yêu cầu tư vấn kích thước, phối màu nội thất.',
    canonicalPath: '/contact',
  });
  const { user } = useAuth();
  const notify = useNotification();
  const [form, setForm] = useState({ type: 'SIZE_ADVICE', subject: '', description: '' });
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    // Khách chưa đăng nhập không tạo được ticket gắn tài khoản nên chỉ hiển thị hướng dẫn liên hệ.
    if (!user) {
      setSent(true);
      notify?.success('Đã ghi nhận thông tin. Vui lòng liên hệ hotline 1900 6868 hoặc đăng nhập để theo dõi phản hồi.');
      return;
    }
    setBusy(true);
    try {
      await apiRequest('/support', { method: 'POST', body: form });
      setSent(true);
      setForm({ type: 'SIZE_ADVICE', subject: '', description: '' });
      notify?.success('Đã gửi yêu cầu tư vấn! Nhân viên sẽ phản hồi trong mục Hỗ trợ.');
    } catch (err) {
      notify?.error(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="flex flex-col gap-gutter-xl">
      <div className="border-b border-outline-variant pb-gutter-lg">
        <span className="font-label text-label-sm uppercase tracking-wider text-secondary">
          Hỗ trợ &amp; Tư vấn thiết kế
        </span>
        <h1 className="font-headline text-headline-lg m-0 mt-1">Liên hệ tư vấn</h1>
        <p className="font-body text-body-lg text-on-surface-variant mt-gutter-sm max-w-3xl m-0">
          Đội ngũ tư vấn viên và kiến trúc sư nội thất của FURNI STUDIO sẵn sàng hỗ trợ bạn chọn kích thước,
          chất liệu và phối màu phù hợp với diện tích nhà ở.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-start">
        <div className="lg:col-span-5 flex flex-col gap-gutter-md">
          <div className="card flex flex-col gap-3">
            <h2 className="font-headline text-headline-sm m-0">Thông tin showroom</h2>
            <div className="flex items-start gap-3">
              <span className="material-symbols-outlined text-primary mt-0.5" aria-hidden="true">location_on</span>
              <div>
                <p className="font-title text-label-lg m-0">Showroom TP. Hồ Chí Minh</p>
                <p className="font-body text-body-sm text-on-surface-variant m-0">
                  128 Nguyễn Thị Minh Khai, Quận 3, TP.HCM
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <span className="material-symbols-outlined text-primary mt-0.5" aria-hidden="true">location_on</span>
              <div>
                <p className="font-title text-label-lg m-0">Showroom Hà Nội</p>
                <p className="font-body text-body-sm text-on-surface-variant m-0">
                  45 Lý Thường Kiệt, Quận Hoàn Kiếm, Hà Nội
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <span className="material-symbols-outlined text-primary mt-0.5" aria-hidden="true">call</span>
              <div>
                <p className="font-title text-label-lg m-0">Hotline tư vấn: 1900 6868</p>
                <p className="font-body text-body-sm text-on-surface-variant m-0">
                  08:30 – 21:00 tất cả các ngày trong tuần
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <span className="material-symbols-outlined text-primary mt-0.5" aria-hidden="true">mail</span>
              <div>
                <p className="font-title text-label-lg m-0">Email: studio@furnistudio.vn</p>
              </div>
            </div>
          </div>

          <div className="card bg-surface-container-low flex items-center justify-between gap-3">
            <div>
              <p className="font-title text-title-md m-0">Cần tư vấn chọn nội thất?</p>
              <p className="font-body text-body-sm text-on-surface-variant m-0 mt-0.5">
                Trò chuyện với FURNI AI để tìm sản phẩm phù hợp.
              </p>
            </div>
            <button type="button" onClick={() => openChat()} className="btn btn-outline shrink-0">Tư vấn AI →</button>
          </div>
        </div>

        <form className="lg:col-span-7 card flex flex-col gap-gutter-md" onSubmit={handleSubmit}>
          <h2 className="font-headline text-headline-sm m-0">Gửi yêu cầu tư vấn</h2>

          {sent && (
            <div className="p-3 rounded bg-success-container text-on-success-container font-body text-body-sm">
              Yêu cầu tư vấn của bạn đã được ghi nhận.{' '}
              {user && (
                <Link to="/account?tab=support" className="underline font-medium">
                  Xem lịch sử hỗ trợ →
                </Link>
              )}
            </div>
          )}

          <label className="flex flex-col gap-1.5 font-label text-label-md">
            <span>Nhu cầu tư vấn</span>
            <select
              className="select w-full"
              value={form.type}
              onChange={(e) => setForm({ ...form, type: e.target.value })}
            >
              <option value="SIZE_ADVICE">Tư vấn kích thước &amp; bố trí không gian</option>
              <option value="ORDER_ISSUE">Hỗ trợ đơn hàng &amp; giao lắp</option>
              <option value="TECH_SUPPORT">Chất liệu &amp; bảo hành</option>
              <option value="OTHER">Yêu cầu khác</option>
            </select>
          </label>

          <label className="flex flex-col gap-1.5 font-label text-label-md">
            <span>Tiêu đề</span>
            <input
              className="input w-full"
              required
              minLength={3}
              placeholder="VD: Tư vấn chọn sofa cho phòng khách 20m²"
              value={form.subject}
              onChange={(e) => setForm({ ...form, subject: e.target.value })}
            />
          </label>

          <label className="flex flex-col gap-1.5 font-label text-label-md">
            <span>Nội dung chi tiết</span>
            <textarea
              className="input w-full h-auto min-h-[120px] py-2.5 resize-y"
              required
              minLength={5}
              placeholder="Mô tả diện tích phòng, phong cách mong muốn hoặc sản phẩm bạn đang quan tâm..."
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
            />
          </label>

          <div className="flex justify-end">
            <button type="submit" className="btn" disabled={busy}>
              {busy ? 'Đang gửi...' : 'Gửi yêu cầu tư vấn'}
            </button>
          </div>
        </form>
      </div>
    </section>
  );
}
