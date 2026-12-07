import { createContext, useContext, useEffect, useState } from 'react';
import { apiRequest, getAccessToken, refreshAccessToken, setAccessToken } from '../services/api.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        // A restored session needs a new access token before requesting the protected profile.
        if (!getAccessToken() && !await refreshAccessToken()) return;
        const res = await apiRequest('/me');
        if (active) setUser({ ...res.data, fullName: res.data.full_name ?? res.data.fullName });
      } catch {
        if (active) setUser(null);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  async function syncGuestCart() {
    let pending;
    try { pending = JSON.parse(localStorage.getItem('guest_cart') || '[]'); } catch { pending = []; }
    if (!Array.isArray(pending)) return;
    const remaining = [];
    for (const item of pending) {
      try {
        await apiRequest('/cart/items', { method: 'POST', body: { variantId: String(item.variantId), quantity: Number(item.quantity) } });
      } catch { remaining.push(item); }
    }
    localStorage.setItem('guest_cart', JSON.stringify(remaining));
    window.dispatchEvent(new Event('cart:sync'));
  }

  async function login(email, password) {
    const res = await apiRequest('/auth/login', { method: 'POST', body: { email, password } });
    setAccessToken(res.data.accessToken);
    setUser(res.data.user);
    await syncGuestCart();
    return res.data.user;
  }

  async function register(payload) {
    const res = await apiRequest('/auth/register', { method: 'POST', body: payload });
    setAccessToken(res.data.accessToken);
    setUser(res.data.user);
    await syncGuestCart();
    return res.data.user;
  }

  async function logout() {
    await apiRequest('/auth/logout', { method: 'POST' }).catch(() => {});
    setAccessToken(null);
    setUser(null);
  }

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
