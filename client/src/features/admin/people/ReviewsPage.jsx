import { useCallback, useEffect, useState } from 'react';
import { useNotification } from '../../../app/NotificationContext.jsx';
import { apiRequest } from '../../../services/api.js';
import { getProductImageUrl } from '../../orders/orderLabels.js';
import { AdminFilterBar, AdminPageHeader, EmptyState, StatusBadge } from '../components/AdminUi.jsx';
import { AdminPagination } from '../components/AdminPagination.jsx';

/**
 * Trang quản lý và kiểm duyệt đánh giá sản phẩm từ khách hàng.
 */
export function ReviewsPage() {
  const notify = useNotification();
  const [reviews, setReviews] = useState([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [statusFilter, setStatusFilter] = useState('');
  const [ratingFilter, setRatingFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(null);

  const load = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(page), limit: '20' });
      if (statusFilter) params.set('status', statusFilter);
      if (ratingFilter) params.set('rating', ratingFilter);
      const res = await apiRequest(`/admin/reviews?${params.toString()}`);
      setReviews(res.data || []);
      setTotal(res.meta?.total ?? 0);
      setError('');
    } catch (err) {
      setError(err.message);
    } finally {
      if (!silent) setLoading(false);
    }
  }, [page, statusFilter, ratingFilter]);

  useEffect(() => { load(); }, [load]);

  async function change(review) {
    const nextStatus = review.status === 'PUBLISHED' ? 'REJECTED' : 'PUBLISHED';
    setBusy(review.id);
    try {
      await apiRequest(`/admin/reviews/${review.id}`, { method: 'PATCH', body: { status: nextStatus } });
      notify?.success(nextStatus === 'PUBLISHED' ? 'Đã hiển thị lại đánh giá' : 'Đã ẩn đánh giá');
      await load({ silent: true });
    } catch (err) {
      setError(err.message);
      notify?.error(err.message);
    } finally {
      setBusy(null);
    }
  }

  return (
    <section className="flex flex-col gap-gutter-lg">
      <AdminPageHeader
        eyebrow="Chất lượng nội dung"
        title="Quản lý đánh giá"
        subtitle="Theo dõi phản hồi từ người đã mua và ẩn nội dung không phù hợp. Đánh giá của đơn trả hàng được hệ thống tự động ẩn."
      />

      <AdminFilterBar
        hasActiveFilters={Boolean(statusFilter || ratingFilter)}
        onReset={() => {
          setStatusFilter('');
          setRatingFilter('');
          setPage(1);
        }}
      >
        <select
          className="input"
          aria-label="Lọc theo trạng thái hiển thị"
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
        >
          <option value="">Tất cả trạng thái</option>
          <option value="PUBLISHED">Đang hiển thị</option>
          <option value="REJECTED">Đã ẩn</option>
        </select>
        <select
          className="input"
          aria-label="Lọc theo số sao"
          value={ratingFilter}
          onChange={(e) => {
            setRatingFilter(e.target.value);
            setPage(1);
          }}
        >
          <option value="">Tất cả số sao</option>
          {[5, 4, 3, 2, 1].map((n) => (
            <option key={n} value={String(n)}>
              {n} sao
            </option>
          ))}
        </select>
        <span className="ml-auto font-label text-label-md text-on-surface-variant tabular-nums">
          {total} đánh giá
        </span>
      </AdminFilterBar>

      {error && <p className="error-text m-0" role="alert">{error}</p>}

      {loading ? (
        <div className="card text-on-surface-variant">Đang tải danh sách đánh giá...</div>
      ) : reviews.length === 0 ? (
        <EmptyState icon="reviews" title="Chưa có đánh giá phù hợp" subtitle="Thử thay đổi bộ lọc trạng thái hoặc số sao." />
      ) : (
        <div className="card overflow-hidden p-0">
          <div className="overflow-x-auto">
            <table className="table">
              <thead className="bg-surface-container-low/60">
                <tr>
                  <th>Sản phẩm</th>
                  <th>Điểm</th>
                  <th>Nội dung khách gửi</th>
                  <th>Hiển thị</th>
                  <th className="text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {reviews.map((r) => (
                  <tr key={r.id}>
                    <td>
                      <span className="font-medium text-on-surface">{r.product_name || `Sản phẩm #${r.product_id}`}</span>
                      <span className="block text-body-sm text-on-surface-variant tabular-nums">#{r.product_id}</span>
                    </td>
                    <td>
                      <span className="font-title text-primary">{r.rating} ★</span>
                      <span className="block text-body-sm text-on-surface-variant">trên 5 sao</span>
                    </td>
                    <td className="max-w-md">
                      <p className="my-0 whitespace-pre-wrap">{r.content || 'Khách không để lại lời nhận xét.'}</p>
                      {r.images?.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-2">
                          {r.images.map((img) => (
                            <a key={img.id} href={getProductImageUrl(img.public_id, img.version)} target="_blank" rel="noreferrer">
                              <img src={getProductImageUrl(img.public_id, img.version)} alt="Ảnh đánh giá của khách" className="h-14 w-14 rounded-lg object-cover border border-outline-variant" />
                            </a>
                          ))}
                        </div>
                      )}
                    </td>
                    <td>
                      <StatusBadge tone={Number(r.hidden_by_return) ? 'neutral' : r.status === 'PUBLISHED' ? 'success' : 'warning'}>
                        {Number(r.hidden_by_return) ? 'Ẩn do trả hàng' : r.status === 'PUBLISHED' ? 'Đang hiển thị' : 'Đã ẩn'}
                      </StatusBadge>
                    </td>
                    <td className="text-right">
                      {Number(r.hidden_by_return) ? (
                        <span className="text-body-sm text-on-surface-variant">Tự động ẩn</span>
                      ) : (
                        <button type="button" className="btn btn-outline h-8 px-3" disabled={busy === r.id} onClick={() => change(r)}>
                          {r.status === 'PUBLISHED' ? 'Ẩn đánh giá' : 'Hiển thị lại'}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="px-gutter-md border-t border-outline-variant">
            <AdminPagination page={page} total={total} onPageChange={setPage} loading={loading || Boolean(busy)} />
          </div>
        </div>
      )}
    </section>
  );
}
