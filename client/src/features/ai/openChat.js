/** Tên sự kiện DOM dùng để mở ngăn kéo chat AI từ bất kỳ trang nào. */
export const CHAT_OPEN_EVENT = 'furni:open-chat';

/** Phát sự kiện mở khung chat AI, có thể đính kèm sản phẩm đang xem. */
export function openChat(product = null) {
  window.dispatchEvent(new CustomEvent(CHAT_OPEN_EVENT, { detail: { product } }));
}
