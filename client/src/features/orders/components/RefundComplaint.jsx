import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useNotification } from '../../../app/NotificationContext.jsx';
import { apiRequest, formatVnd } from '../../../services/api.js';
import { OrderDialog } from './OrderDialog.jsx';

/** Nút và hộp thoại gửi yêu cầu hỗ trợ khi khách chưa nhận được tiền hoàn. */
export function RefundComplaint({ refund }) {
  const navigate = useNavigate();
  const notify = useNotification();
  const [open, setOpen] = useState(false);
  const [description, setDescription] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const result = await apiRequest('/support', {
        method: 'POST',
        body: {
          type: 'REFUND_ISSUE',
          refundId: String(refund.id),
          subject: `Khiếu nại hoàn tiền #${refund.id}`,
          description: description.trim(),
        },
      });
      notify?.success('Đã gửi khiếu nại hoàn tiền. Nhân viên sẽ kiểm tra giao dịch và phản hồi.');
      navigate(`/support/${result.data.id}`);
    } catch (err) {
      setError(err.message);
      notify?.error(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button type="button" className="btn btn-outline" onClick={() => setOpen(true)}>
        Khiếu nại chưa nhận tiền hoàn
      </button>
      {open && (
        <OrderDialog
          title="Khiếu nại khoản hoàn"
          subtitle={`Khoản hoàn #${refund.id} · ${formatVnd(refund.amount)}`}
          onClose={() => {
            if (!busy) setOpen(false);
          }}
        >
          <form className="flex flex-col gap-4" onSubmit={submit}>
            <p className="m-0 text-body-sm text-on-surface-variant">
              Nếu chưa nhận được tiền hoặc có sai lệch giao dịch, hãy mô tả vấn đề. Nhân viên sẽ kiểm tra sao kê và trả lời trong hồ sơ hỗ trợ.
            </p>
            {error && <p className="error-text m-0" role="alert">{error}</p>}
            <label className="text-body-sm">
              Chi tiết khiếu nại *
              <textarea
                className="input mt-1 min-h-28 w-full"
                required
                minLength={10}
                maxLength={2000}
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                placeholder="Ví dụ: Hệ thống báo đã hoàn tiền nhưng tài khoản của tôi chưa nhận được sau khi kiểm tra sao kê..."
              />
            </label>
            <button type="submit" className="btn self-end" disabled={busy || description.trim().length < 10}>
              {busy ? 'Đang gửi...' : 'Gửi khiếu nại'}
            </button>
          </form>
        </OrderDialog>
      )}
    </>
  );
}
