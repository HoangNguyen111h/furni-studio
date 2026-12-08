import { useEffect } from 'react';

const SITE_NAME = 'FURNI STUDIO';
const DEFAULT_DESC =
  'FURNI STUDIO — Nội thất Japandi & Bắc Âu gỗ tự nhiên, thiết kế tinh giản cùng trải nghiệm thử phối cảnh phòng bằng AI.';

function upsertMeta(attrName, attrValue, content) {
  let el = document.head.querySelector(`meta[${attrName}="${attrValue}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attrName, attrValue);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function upsertCanonical(href) {
  let el = document.head.querySelector('link[rel="canonical"]');
  if (!el) {
    el = document.createElement('link');
    el.setAttribute('rel', 'canonical');
    document.head.appendChild(el);
  }
  el.setAttribute('href', href);
}

/**
 * Hook cập nhật `document.title`, thẻ meta mô tả (Open Graph) và canonical URL cho từng trang.
 * @param {object} [options]
 * @param {string} [options.title] - Tiêu đề trang (sẽ ghép thêm tên thương hiệu).
 * @param {string} [options.description] - Mô tả ngắn cho SEO, tự động cắt tối đa 160 ký tự.
 * @param {string} [options.canonicalPath] - Đường dẫn canonical tương đối từ gốc domain.
 */
export function useDocumentMeta({ title, description, canonicalPath } = {}) {
  useEffect(() => {
    const fullTitle = title ? `${title} | ${SITE_NAME}` : `${SITE_NAME} — Nội thất Japandi & Tư vấn không gian AI`;
    const desc = (description || DEFAULT_DESC).slice(0, 160);
    document.title = fullTitle;
    upsertMeta('name', 'description', desc);
    upsertMeta('property', 'og:title', fullTitle);
    upsertMeta('property', 'og:description', desc);
    if (canonicalPath && typeof window !== 'undefined') {
      upsertCanonical(`${window.location.origin}${canonicalPath}`);
    }
  }, [title, description, canonicalPath]);
}

/**
 * Tạo đường dẫn chi tiết sản phẩm, ưu tiên slug thân thiện SEO trước ID.
 * @param {object|null|undefined} product
 */
export function getProductPath(product) {
  if (!product) return '/catalog';
  return `/products/${product.slug || product.id}`;
}
