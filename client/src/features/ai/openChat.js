export const CHAT_OPEN_EVENT = 'furni:open-chat';

export function openChat(product = null) {
  window.dispatchEvent(new CustomEvent(CHAT_OPEN_EVENT, { detail: { product } }));
}
