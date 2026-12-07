import { useEffect, useState } from 'react';
import { fetchFeaturedProducts, fetchHomeCategories } from '../home.api.js';

export function useHomeCatalog() {
  const [categories, setCategories] = useState([]);
  const [products, setProducts] = useState([]);

  useEffect(() => {
    let active = true;
    Promise.allSettled([fetchHomeCategories(), fetchFeaturedProducts()]).then(([catRes, prodRes]) => {
      if (!active) return;
      if (catRes.status === 'fulfilled') setCategories(catRes.value.data || []);
      if (prodRes.status === 'fulfilled') setProducts(prodRes.value.data || []);
    });
    return () => {
      active = false;
    };
  }, []);

  return { categories, products };
}
