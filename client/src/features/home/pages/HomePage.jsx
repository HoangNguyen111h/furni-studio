import { HeroSection } from '../components/HeroSection.jsx';
import { CategoriesSection } from '../components/CategoriesSection.jsx';
import { AiStudioSection } from '../components/AiStudioSection.jsx';
import { FeaturedProductsSection } from '../components/FeaturedProductsSection.jsx';
import { useHomeCatalog } from '../hooks/useHomeCatalog.js';

export function HomePage() {
  const { categories, products } = useHomeCatalog();

  return (
    <>
      <HeroSection />
      <CategoriesSection categories={categories} />
      <AiStudioSection />
      <FeaturedProductsSection products={products} />
    </>
  );
}
