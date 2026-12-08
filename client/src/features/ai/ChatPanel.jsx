import { useEffect, useRef, useState } from 'react';
import { useAuth } from '../../app/AuthContext.jsx';
import { apiRequest } from '../../services/api.js';
import { ChatMessage, ChatProductCard } from './ChatMessage.jsx';

const EXAMPLES = [
  { icon: 'weekend', label: 'Sofa phòng khách', question: 'Gợi ý sofa cho phòng khách dưới 15 triệu' },
  { icon: 'table_restaurant', label: 'Bàn ăn gia đình', question: 'Tìm bàn ăn dưới 12 triệu cho gia đình' },
  { icon: 'bed', label: 'Giường ngủ', question: 'Tư vấn giường ngủ phong cách tối giản' },
];

/** Khung chat tư vấn nội thất FURNI AI: khôi phục phiên theo tài khoản, đính kèm sản phẩm và gửi câu hỏi. */
export function ChatPanel({ onClose, draftProduct, setDraftProduct, open }) {
  const { user } = useAuth();
  const storageKey = `ai_chat_${user?.id || 'guest'}`;
  const [session, setSession] = useState(null);
  const [prompt, setPrompt] = useState('');
  const [messages, setMessages] = useState([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const bottomRef = useRef(null);

  // Khôi phục lịch sử phiên chat gần nhất từ sessionStorage khi đổi tài khoản hoặc tải lại trang.
  useEffect(() => {
    let active = true;
    setSession(null);
    setMessages([]);
    const saved = sessionStorage.getItem(storageKey);
    setRestoring(Boolean(saved));
    if (!saved) {
      return () => {
        active = false;
      };
    }
    try {
      const previous = JSON.parse(saved);
      apiRequest(`/ai/sessions/${previous.id}`, {
        headers: previous.guestToken ? { 'X-Guest-Session-Token': previous.guestToken } : {},
      })
        .then((res) => {
          if (active) {
            setSession(previous);
            setMessages(res.data.messages || []);
          }
        })
        .catch(() => sessionStorage.removeItem(storageKey))
        .finally(() => {
          if (active) setRestoring(false);
        });
    } catch {
      sessionStorage.removeItem(storageKey);
      setRestoring(false);
    }
    return () => {
      active = false;
    };
  }, [storageKey]);

  const inputRef = useRef(null);
  useEffect(() => {
    if (open) bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [messages, loading, open]);
  useEffect(() => {
    if (open && draftProduct) inputRef.current?.focus();
  }, [open, draftProduct]);

  async function ensureSession() {
    if (session) return session;
    const res = await apiRequest('/ai/sessions', { method: 'POST', body: { title: 'Tư vấn nội thất' } });
    setSession(res.data);
    sessionStorage.setItem(storageKey, JSON.stringify(res.data));
    return res.data;
  }

  async function send(content) {
    const question = content.trim();
    if (!question || loading || restoring) return;
    setError('');
    setLoading(true);
    setPrompt('');
    const attached = draftProduct;
    setDraftProduct(null);
    setMessages((items) => [...items, { role: 'USER', content: question, products: attached ? [attached] : [] }]);
    try {
      const activeSession = await ensureSession();
      const res = await apiRequest(`/ai/sessions/${activeSession.id}/messages`, {
        method: 'POST',
        headers: activeSession.guestToken ? { 'X-Guest-Session-Token': activeSession.guestToken } : {},
        body: { content: question, ...(attached ? { variantId: String(attached.variant_id) } : {}) },
      });
      setMessages((items) => [
        ...items.slice(0, -1),
        {
          role: 'USER',
          content: res.data.userContent ?? question,
          products: res.data.attachedProduct ? [res.data.attachedProduct] : [],
        },
        {
          id: res.data.messageId,
          role: 'ASSISTANT',
          content: res.data.reply,
          closing: res.data.closing,
          action: res.data.action,
          products: res.data.candidates || [],
        },
      ]);
    } catch (err) {
      // Hoàn tác tin nhắn tạm và khôi phục nội dung/sản phẩm đính kèm để người dùng gửi lại.
      setMessages((items) => items.slice(0, -1));
      setPrompt(question);
      if (attached) setDraftProduct((current) => current || attached);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  function newSession() {
    sessionStorage.removeItem(storageKey);
    setSession(null);
    setMessages([]);
    setError('');
    setDraftProduct(null);
  }

  return (
    <section className="flex h-full min-h-0 flex-col bg-surface text-on-surface" aria-label="Tư vấn nội thất AI">
      <header className="flex shrink-0 items-start justify-between gap-3 bg-primary px-5 py-5 text-on-primary">
        <div className="flex items-start gap-3">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-white/15" aria-hidden="true">
            <span className="material-symbols-outlined">chair</span>
          </div>
          <div>
            <span className="font-label text-[10px] tracking-[0.18em] text-white/75">FURNI STUDIO · FURNI AI</span>
            <h2 className="font-headline text-[21px] leading-7">Chọn nội thất cùng bạn</h2>
            <p className="mt-0.5 font-body text-xs text-white/80">Gợi ý theo nhu cầu và sản phẩm thực tế</p>
          </div>
        </div>
        <div className="flex shrink-0 gap-1">
          <button
            type="button"
            onClick={newSession}
            disabled={loading || restoring}
            className="rounded-full p-2 hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-white disabled:opacity-50"
            aria-label="Tạo cuộc trò chuyện mới"
            title="Trò chuyện mới"
          >
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">edit_square</span>
          </button>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="rounded-full p-2 hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-white"
              aria-label="Đóng trò chuyện"
            >
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">close</span>
            </button>
          )}
        </div>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-5 sm:px-5" role="log" aria-live="polite" aria-relevant="additions">
        {messages.length === 0 && !restoring && !draftProduct && (
          <div className="space-y-5">
            <div className="border-l-[3px] border-accent bg-surface-container-lowest px-4 py-4">
              <p className="font-headline text-[19px] leading-7">Một không gian đẹp bắt đầu từ lựa chọn phù hợp.</p>
              <p className="mt-2 font-body text-body-md text-on-surface-variant">
                Hãy kể về căn phòng, ngân sách hoặc món đồ bạn đang tìm. FURNI AI sẽ gợi ý sản phẩm hiện có tại cửa hàng.
              </p>
            </div>
            <div>
              <p className="mb-2 font-label text-label-md text-on-surface-variant">Bắt đầu với một câu hỏi</p>
              <div className="grid gap-2">
                {EXAMPLES.map(({ icon, label, question }) => (
                  <button
                    key={label}
                    type="button"
                    onClick={() => send(question)}
                    className="group flex w-full items-center gap-3 rounded-lg border border-outline-variant bg-surface-container-lowest px-3 py-3 text-left transition-colors hover:border-primary hover:bg-primary-container focus-visible:outline-2 focus-visible:outline-primary"
                  >
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-surface-container-low text-primary">
                      <span className="material-symbols-outlined text-[20px]" aria-hidden="true">{icon}</span>
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block font-label text-label-md font-semibold">{label}</span>
                      <span className="block truncate font-body text-body-sm text-on-surface-variant">{question}</span>
                    </span>
                    <span
                      className="material-symbols-outlined text-[18px] text-on-surface-variant group-hover:text-primary"
                      aria-hidden="true"
                    >
                      arrow_forward
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        <div className="flex flex-col gap-4">
          {messages.map((message, index) => (
            <ChatMessage key={message.id || index} message={message} onNavigate={onClose} />
          ))}
          {loading && (
            <div className="flex items-center gap-2 text-on-surface-variant" role="status">
              <span className="material-symbols-outlined text-primary" aria-hidden="true">more_horiz</span>
              <span className="font-body text-body-sm">FURNI AI đang xem nhu cầu của bạn…</span>
            </div>
          )}
        </div>

        <div ref={bottomRef} />
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          send(prompt);
        }}
        className="shrink-0 border-t border-outline-variant bg-surface-container-lowest px-4 py-3 sm:px-5"
      >
        {draftProduct && (
          <div className="mb-2 rounded-lg bg-primary-container p-2">
            <div className="mb-1 flex items-center justify-between text-body-sm font-medium text-primary">
              <span>Đang hỏi về sản phẩm</span>
              <button
                type="button"
                onClick={() => setDraftProduct(null)}
                aria-label="Bỏ sản phẩm đính kèm"
                className="rounded p-1 hover:bg-surface-container"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>
            <ChatProductCard product={draftProduct} onNavigate={onClose} />
          </div>
        )}
        {error && <p role="alert" className="mb-2 font-body text-body-sm text-error">{error}</p>}
        <div className="flex items-center gap-2 rounded-xl border border-outline-variant bg-surface px-2 py-1.5 focus-within:border-primary">
          <input
            ref={inputRef}
            aria-label="Nhập câu hỏi tư vấn"
            className="min-w-0 flex-1 bg-transparent px-2 py-2 font-body text-body-md outline-none placeholder:text-on-surface-variant"
            value={prompt}
            maxLength={2000}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder={draftProduct ? 'Bạn muốn hỏi gì về sản phẩm này?' : 'Bạn đang tìm món đồ nào?'}
          />
          <button
            type="submit"
            disabled={loading || restoring || !prompt.trim()}
            className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary text-on-primary disabled:opacity-50"
            aria-label="Gửi câu hỏi"
          >
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">arrow_upward</span>
          </button>
        </div>
        <p className="mt-2 text-center font-body text-[11px] text-on-surface-variant">
          FURNI AI chỉ tư vấn. Không gửi thông tin cá nhân hoặc thanh toán trong chat.
        </p>
      </form>
    </section>
  );
}
