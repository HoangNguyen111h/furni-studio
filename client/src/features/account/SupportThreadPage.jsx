import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useAuth } from '../../app/AuthContext.jsx';
import { useNotification } from '../../app/NotificationContext.jsx';
import { apiRequest } from '../../services/api.js';
import { getRoleLabel } from '../../services/labels.js';

/**
 * Trang hội thoại trao đổi phiếu hỗ trợ dùng chung cho khách hàng và nhân viên quản trị.
 * @param {object} [props]
 * @param {boolean} [props.admin=false] - Bật chế độ quản trị để gọi endpoint `/admin/support/...` và quay về danh sách admin.
 */
export function SupportThreadPage({ admin = false }) {
  const { id } = useParams();
  const { user } = useAuth();
  const notify = useNotification();
  const path = `${admin ? '/admin' : ''}/support/${id}/messages`;
  const backTo = admin ? '/admin/support' : '/account?tab=support';

  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [content, setContent] = useState('');
  const [fieldError, setFieldError] = useState('');
  const [error, setError] = useState('');
  const endRef = useRef(null);

  const refresh = useCallback(async ({ silent = false } = {}) => {
    // Khi làm mới sau khi gửi tin, giữ nguyên danh sách đang xem thay vì bật lại trạng thái loading toàn khung.
    if (!silent) setLoading(true);
    try {
      const res = await apiRequest(path);
      setMessages(res.data || []);
      setError('');
    } catch (err) {
      setError(err.message);
    } finally {
      if (!silent) setLoading(false);
    }
  }, [path]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length]);

  async function send(e) {
    e.preventDefault();
    const trimmed = content.trim();
    if (!trimmed) {
      setFieldError('Vui lòng nhập nội dung tin nhắn trước khi gửi.');
      return;
    }
    setFieldError('');
    setError('');
    setBusy(true);
    try {
      await apiRequest(path, { method: 'POST', body: { content: trimmed } });
      setContent('');
      await refresh({ silent: true });
    } catch (err) {
      setError(err.message);
      notify?.error(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="max-w-4xl mx-auto flex flex-col gap-gutter-md">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link to={backTo} className="inline-flex items-center gap-1 font-label text-label-md text-primary hover:underline">
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">arrow_back</span>
            <span>{admin ? 'Danh sách yêu cầu hỗ trợ' : 'Quay lại tài khoản'}</span>
          </Link>
          <h1 className="font-headline text-headline-md text-on-surface m-0 mt-1">
            Trao đổi hỗ trợ #{id}
          </h1>
        </div>
        <button type="button" className="btn btn-outline h-9 px-3" disabled={loading} onClick={() => refresh()}>
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">refresh</span>
          <span>Làm mới</span>
        </button>
      </div>

      {error && (
        <div className="rounded-lg border border-error/40 bg-error-container/40 px-4 py-3 text-body-sm text-error" role="alert">
          {error}
        </div>
      )}

      <div className="card p-0 overflow-hidden flex flex-col">
        <div className="px-gutter-lg py-3.5 border-b border-outline-variant bg-surface-container-low/50 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-primary text-[20px]" aria-hidden="true">support_agent</span>
            <span className="font-title text-title-sm text-on-surface">Lịch sử trao đổi</span>
          </div>
          <span className="text-body-sm text-on-surface-variant tabular-nums">{messages.length} tin nhắn</span>
        </div>

        <div className="p-gutter-lg flex flex-col gap-3 min-h-[280px] max-h-[520px] overflow-y-auto bg-surface-container-lowest">
          {loading ? (
            <p className="text-body-sm text-on-surface-variant m-auto">Đang tải cuộc hội thoại...</p>
          ) : messages.length === 0 ? (
            <div className="m-auto text-center py-8 text-on-surface-variant">
              <span className="material-symbols-outlined text-[36px] opacity-60" aria-hidden="true">chat_bubble_outline</span>
              <p className="font-title text-title-sm text-on-surface m-0 mt-2">Chưa có tin nhắn nào</p>
              <p className="text-body-sm m-0 mt-1">Hãy gửi lời nhắn đầu tiên bên dưới để tiếp tục trao đổi.</p>
            </div>
          ) : (
            messages.map((m) => {
              const isMine = user && String(m.sender_id) === String(user.id);
              const isStaff = m.sender_role && m.sender_role !== 'CUSTOMER';
              const senderLabel = isMine
                ? 'Bạn'
                : m.sender_name || (isStaff ? 'Nhân viên hỗ trợ' : `Khách hàng #${m.sender_id}`);
              const timeText = m.created_at ? new Date(m.created_at).toLocaleString('vi-VN') : '';

              return (
                <div key={m.id} className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}>
                  <div className="flex items-center gap-2 mb-1 px-1 text-label-sm text-on-surface-variant">
                    <span className="font-medium text-on-surface">{senderLabel}</span>
                    {!isMine && m.sender_role && (
                      <span className="rounded-full bg-surface-container-high px-2 py-0.5 text-[11px]">
                        {getRoleLabel(m.sender_role)}
                      </span>
                    )}
                    {timeText && <span className="tabular-nums">{timeText}</span>}
                  </div>
                  <div
                    className={`max-w-[82%] rounded-2xl px-4 py-2.5 text-body-md whitespace-pre-wrap leading-relaxed ${
                      isMine
                        ? 'bg-primary text-on-primary rounded-br-xs shadow-2xs'
                        : 'bg-surface-container-low border border-outline-variant text-on-surface rounded-bl-xs'
                    }`}
                  >
                    {m.content}
                  </div>
                </div>
              );
            })
          )}
          <div ref={endRef} />
        </div>

        <form noValidate onSubmit={send} className="p-gutter-md border-t border-outline-variant bg-surface-container-low/40 flex flex-col gap-2">
          <div className="flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-end">
            <div className="flex-1">
              <label className="sr-only" htmlFor="support-reply-input">Nội dung tin nhắn</label>
              <textarea
                id="support-reply-input"
                rows={2}
                className={`input w-full min-h-[60px] resize-y ${fieldError ? 'border-error focus:border-error' : ''}`}
                placeholder="Nhập nội dung phản hồi... (Nhấn Enter để gửi, Shift+Enter để xuống dòng)"
                value={content}
                onChange={(e) => {
                  if (fieldError) setFieldError('');
                  setContent(e.target.value);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    send(e);
                  }
                }}
              />
              {fieldError && <p className="m-0 mt-1 text-body-sm text-error" role="alert">{fieldError}</p>}
            </div>
            <button type="submit" className="btn h-11 px-5 shrink-0 inline-flex items-center justify-center gap-1.5" disabled={busy}>
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">send</span>
              <span>{busy ? 'Đang gửi...' : 'Gửi tin nhắn'}</span>
            </button>
          </div>
        </form>
      </div>
    </section>
  );
}
