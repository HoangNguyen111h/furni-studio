import { Link, useNavigate } from 'react-router-dom';
import { useNotification } from '../../../../app/NotificationContext.jsx';
import { AdminPageHeader } from '../../components/AdminUi.jsx';
import { createAttribute, createCategory } from '../admin-product.api.js';
import { ProductForm } from '../components/ProductForm.jsx';
import { useAdminProducts } from '../hooks/useAdminProducts.js';
import { useProductMutations } from '../hooks/useProductMutations.js';
import { toSlug } from '../product.schema.js';

/**
 * Trang tạo mới sản phẩm nội thất ở trạng thái bản nháp (DRAFT),
 * sau đó chuyển sang trang chỉnh sửa để thêm biến thể SKU và hình ảnh.
 */
export function ProductCreatePage() {
  const navigate = useNavigate();
  const notify = useNotification();
  const { meta, reload } = useAdminProducts({ q: '', categoryId: '', status: '' });
  const { createProduct, busy } = useProductMutations();

  async function handleCreate(payload) {
    try {
      const res = await createProduct(payload);
      notify.success('Đã tạo sản phẩm nháp, tiếp tục thêm biến thể SKU & ảnh.');
      navigate(`/admin/products/${res.data.id}/edit`);
    } catch (err) {
      notify.error(err.message);
    }
  }

  async function quickCreate(fn, label, name) {
    try {
      const res = await fn();
      await reload();
      notify.success(`Đã thêm ${label}: ${name}`);
      return res?.data?.id ? { id: String(res.data.id), name } : null;
    } catch (err) {
      notify.error(err.message);
      return null;
    }
  }

  return (
    <section className="flex flex-col gap-gutter-lg">
      <AdminPageHeader
        eyebrow="Bước 1 / 2"
        title="Tạo sản phẩm nội thất mới (DRAFT)"
        subtitle="Điền thông tin mẫu thiết kế, sau đó thêm biến thể SKU và ảnh thực tế trước khi công bố."
        actions={
          <Link to="/admin/products" className="btn btn-outline">
            ← Quay lại danh sách
          </Link>
        }
      />
      <ProductForm
        meta={meta}
        busy={busy}
        submitLabel="Tạo sản phẩm & Tiếp tục thêm SKU"
        onSubmit={handleCreate}
        onCreateCategory={(name) => quickCreate(() => createCategory({ name, slug: toSlug(name) }), 'danh mục', name)}
        onCreateBrand={(name) => quickCreate(() => createAttribute('brands', { name }), 'thương hiệu', name)}
        onCreateStyle={(name) => quickCreate(() => createAttribute('styles', { name }), 'phong cách', name)}
      />
    </section>
  );
}
