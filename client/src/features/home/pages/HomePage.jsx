import { useDocumentMeta } from '../../../services/seo.js';
import { HeroSection } from '../components/HeroSection.jsx';
import { CategoriesSection } from '../components/CategoriesSection.jsx';
import { AiStudioSection } from '../components/AiStudioSection.jsx';
import { FeaturedProductsSection } from '../components/FeaturedProductsSection.jsx';
import { useHomeCatalog } from '../hooks/useHomeCatalog.js';

/**
 * Trang chủ storefront kết nối Hero, danh mục thiết kế, khối AI Studio và sản phẩm nổi bật.
 */
export function HomePage() {
  const { categories, products } = useHomeCatalog();
  useDocumentMeta({
    title: 'Trang chủ — Nội thất Japandi & Tư vấn không gian AI',
    canonicalPath: '/',
  });

  return (
    <>
      <HeroSection />
      <CategoriesSection categories={categories} />
      <AiStudioSection />
      <FeaturedProductsSection products={products} />
    </>
  );
}
