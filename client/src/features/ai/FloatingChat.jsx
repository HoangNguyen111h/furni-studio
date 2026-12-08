import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { ChatPanel } from './ChatPanel.jsx';
import { CHAT_OPEN_EVENT } from './openChat.js';

/**
 * Nút nổi góc dưới màn hình và khung hội thoại trợ lý tư vấn nội thất FURNI AI.
 * Hỗ trợ mở từ router state (`openChat`), custom event (`CHAT_OPEN_EVENT`), hoặc phím `Escape`.
 */
export function FloatingChat() {
  const [open, setOpen] = useState(false);
  const [draftProduct, setDraftProduct] = useState(null);
  const location = useLocation();

  // Tự động mở khung chat khi điều hướng kèm cờ openChat
  useEffect(() => {
    if (location.state?.openChat) {
      setOpen(true);
    }
  }, [location.key, location.state]);

  // Lắng nghe sự kiện mở chat kèm sản phẩm đính kèm từ trang chi tiết sản phẩm
  useEffect(() => {
    function handleOpen(event) {
      if (event.detail?.product) {
        setDraftProduct(event.detail.product);
      }
      setOpen(true);
    }

    window.addEventListener(CHAT_OPEN_EVENT, handleOpen);
    return () => window.removeEventListener(CHAT_OPEN_EVENT, handleOpen);
  }, []);

  // Đóng khung chat khi người dùng nhấn phím Escape
  useEffect(() => {
    if (!open) return undefined;

    const closeOnEscape = (event) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };

    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [open]);

  return (
    <>
      <div
        hidden={!open}
        role="dialog"
        aria-label="Trò chuyện tư vấn nội thất"
        className="fixed inset-x-3 bottom-[84px] z-50 h-[min(680px,calc(100dvh-110px))] overflow-hidden rounded-xl border border-outline-variant bg-surface-container-lowest shadow-2xl sm:inset-x-auto sm:right-6 sm:w-[430px]"
      >
        <ChatPanel
          onClose={() => setOpen(false)}
          draftProduct={draftProduct}
          setDraftProduct={setDraftProduct}
          open={open}
        />
      </div>

      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-label={open ? 'Đóng tư vấn AI' : 'Mở tư vấn AI'}
        aria-expanded={open}
        className="fixed bottom-5 right-5 z-50 flex items-center gap-2 rounded-full border border-white/20 bg-primary py-3 pl-3 pr-4 text-on-primary shadow-[0_10px_28px_rgba(37,52,35,0.25)] transition-transform hover:scale-[1.04] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary sm:right-6"
      >
        <span className="flex size-8 items-center justify-center rounded-full bg-white/15">
          <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
            {open ? 'close' : 'forum'}
          </span>
        </span>
        <span className="font-label text-label-md font-semibold">
          {open ? 'Đóng chat' : 'Hỏi FURNI AI'}
        </span>
      </button>
    </>
  );
}
