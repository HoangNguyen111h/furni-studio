import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { apiRequest } from '../services/api.js';
import { resolveMediaUrl } from '../services/media.js';
import { useAuth } from './AuthContext.jsx';

const CartContext = createContext(null);

export function resolveCartItemImage(item) {
  if (item?.imageUrl) return item.imageUrl;
  return resolveMediaUrl(item?.image_public_id, item?.image_version, { fallback: '/images/cat-sofa.jpg' });
}

function readGuestCartCount() {
  try {
    const items = JSON.parse(localStorage.getItem('guest_cart') || '[]');
    if (!Array.isArray(items)) return 0;
    return items.reduce((sum, item) => sum + Number(item.quantity || 0), 0);
  } catch {
    return 0;
  }
}

function FlyingThumbnail({ flyer, onDone }) {
  const imgRef = useRef(null);

  useEffect(() => {
    const node = imgRef.current;
    if (!node) return undefined;

    let active = true;
    const { fromX, fromY, toX, toY } = flyer;
    const midX = (fromX + toX) / 2;
    const midY = Math.min(fromY, toY) - 70;

    const anim = node.animate(
      [
        {
          transform: `translate3d(${fromX}px, ${fromY}px, 0) scale(1.05)`,
          opacity: 1,
        },
        {
          transform: `translate3d(${midX}px, ${midY}px, 0) scale(0.85)`,
          opacity: 1,
          offset: 0.45,
        },
        {
          transform: `translate3d(${toX}px, ${toY}px, 0) scale(0.28)`,
          opacity: 0.35,
        },
      ],
      {
        duration: 750,
        easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
        fill: 'forwards',
      }
    );

    anim.onfinish = () => {
      if (active) onDone(flyer.id);
    };

    const timer = setTimeout(() => {
      if (active) onDone(flyer.id);
    }, 820);

    return () => {
      active = false;
      clearTimeout(timer);
      anim.cancel();
    };
  }, [flyer, onDone]);

  return (
    <div
      ref={imgRef}
      aria-hidden="true"
      style={{
        transform: `translate3d(${flyer.fromX}px, ${flyer.fromY}px, 0) scale(1)`,
        zIndex: 9999,
      }}
      className="fixed top-0 left-0 w-16 h-16 -ml-8 -mt-8 rounded-lg overflow-hidden shadow-2xl border-2 border-primary ring-4 ring-primary/25 bg-surface-container-lowest pointer-events-none"
    >
      <img src={flyer.src} alt="" className="w-full h-full object-cover" />
    </div>
  );
}

export function CartProvider({ children }) {
  const { user, loading } = useAuth();
  const [cartCount, setCartCount] = useState(0);
  const [cartBump, setCartBump] = useState(false);
  const [flyers, setFlyers] = useState([]);

  const refreshCart = useCallback(async () => {
    if (user) {
      try {
        const res = await apiRequest('/cart');
        const items = res.data?.items || [];
        setCartCount(items.reduce((sum, item) => sum + Number(item.quantity || 0), 0));
      } catch {
        // Keep current count if transient fetch fails
      }
    } else {
      setCartCount(readGuestCartCount());
    }
  }, [user]);

  useEffect(() => {
    if (!loading) refreshCart();
  }, [loading, refreshCart]);

  useEffect(() => {
    const onSync = () => refreshCart();
    window.addEventListener('cart:sync', onSync);
    window.addEventListener('storage', onSync);
    return () => {
      window.removeEventListener('cart:sync', onSync);
      window.removeEventListener('storage', onSync);
    };
  }, [refreshCart]);

  const triggerBump = useCallback(() => {
    setCartBump(true);
    setTimeout(() => setCartBump(false), 380);
  }, []);

  const removeFlyer = useCallback(
    (id) => {
      setFlyers((prev) => prev.filter((f) => f.id !== id));
      triggerBump();
    },
    [triggerBump]
  );

  const flyToCart = useCallback(
    ({ sourceEl, sourceRect, imageUrl } = {}) => {
      const targetEl = document.querySelector('[data-cart-target="true"]');
      const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      const fromRect = sourceRect || sourceEl?.getBoundingClientRect();
      if (!targetEl || !fromRect || reducedMotion) {
        triggerBump();
        return;
      }

      const toRect = targetEl.getBoundingClientRect();
      if (!fromRect.width || !toRect.width) {
        triggerBump();
        return;
      }

      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setFlyers((prev) => [
        ...prev.slice(-4),
        {
          id,
          src: imageUrl || '/images/cat-sofa.jpg',
          fromX: fromRect.left + fromRect.width / 2,
          fromY: fromRect.top + fromRect.height / 2,
          toX: toRect.left + toRect.width / 2,
          toY: toRect.top + toRect.height / 2,
        },
      ]);
    },
    [triggerBump]
  );

  return (
    <CartContext.Provider value={{ cartCount, cartBump, refreshCart, flyToCart }}>
      {children}
      {flyers.map((flyer) => (
        <FlyingThumbnail key={flyer.id} flyer={flyer} onDone={removeFlyer} />
      ))}
    </CartContext.Provider>
  );
}

export function useCart() {
  return useContext(CartContext) || { cartCount: 0, cartBump: false, refreshCart: () => {}, flyToCart: () => {} };
}
