/**
 * Chuyển chuỗi tiếng Việt thành slug URL thân thiện (chữ thường, gạch ngang).
 * @param {string} text Chuỗi đầu vào.
 * @returns {string}
 */
export function toSlug(text) {
  return String(text || '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

function toShortCode(text, fallback = 'IT') {
  const words = toSlug(text).split('-').filter(Boolean);
  if (words.length === 0) return fallback;
  return words
    .slice(0, 3)
    .map((w) => w[0].toUpperCase())
    .join('');
}

/**
 * Sinh mã SKU gợi ý theo tên sản phẩm, màu sắc và thứ tự biến thể.
 * @param {object} [options]
 * @param {string} [options.productName=''] Tên sản phẩm.
 * @param {string} [options.colorName=''] Tên màu sắc.
 * @param {number} [options.index=1] Số thứ tự biến thể.
 * @returns {string}
 */
export function generateSku({ productName = '', colorName = '', index = 1 } = {}) {
  const pCode = toShortCode(productName, 'SP');
  const cCode = toShortCode(colorName, 'STD');
  const seq = String(index).padStart(2, '0');
  const rand = Math.random().toString(36).slice(2, 5).toUpperCase();
  return `FS-${pCode}-${cCode}-${seq}${rand}`;
}

/**
 * Chuẩn hóa dữ liệu biểu mẫu sản phẩm thành payload gửi API.
 * @param {object} form Trạng thái biểu mẫu sản phẩm.
 * @returns {object}
 */
export function productPayload(form) {
  const brandName = String(form.brandName || '').trim();
  return {
    categoryId: form.categoryId,
    ...(form.brandId
      ? { brandId: form.brandId }
      : brandName
        ? { brandName }
        : form.clearBrand
          ? { brandId: null }
          : {}),
    name: form.name.trim(),
    slug: form.slug.trim(),
    description: form.description.trim(),
    roomType: form.roomType,
    warrantyMonths: Number(form.warrantyMonths) || 0,
    assemblyRequired: Boolean(form.assemblyRequired),
    styleIds: form.styleIds,
  };
}

/**
 * Kiểm tra tính hợp lệ cơ bản của biểu mẫu sản phẩm.
 * @param {object} form Dữ liệu biểu mẫu sản phẩm.
 * @returns {string|null} Thông báo lỗi tiếng Việt hoặc `null` nếu hợp lệ.
 */
export function validateProductForm(form) {
  if (!form.categoryId) return 'Vui lòng chọn danh mục';
  if (!form.name?.trim()) return 'Vui lòng nhập tên sản phẩm';
  if (!form.slug?.trim()) return 'Vui lòng nhập slug';
  if (!form.description?.trim()) return 'Vui lòng nhập mô tả';
  if (!form.roomType?.trim()) return 'Vui lòng chọn không gian';
  return null;
}

/**
 * Kiểm tra tính hợp lệ của biểu mẫu biến thể sản phẩm.
 * @param {object} form Dữ liệu biểu mẫu biến thể.
 * @returns {string|null} Thông báo lỗi tiếng Việt hoặc `null` nếu hợp lệ.
 */
export function validateVariantForm(form) {
  if (!form.colorId || !form.materialId) return 'Vui lòng chọn màu sắc và chất liệu';
  if (Number(form.lengthCm) <= 0 || Number(form.widthCm) <= 0 || Number(form.heightCm) <= 0) {
    return 'Kích thước dài/rộng/cao phải lớn hơn 0';
  }
  if (Number(form.sellingPrice) < 0 || Number.isNaN(Number(form.sellingPrice))) {
    return 'Giá bán không hợp lệ';
  }
  return null;
}
