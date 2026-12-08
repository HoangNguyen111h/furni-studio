import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider } from 'react-router-dom';
import { AuthProvider } from './app/AuthContext.jsx';
import { CartProvider } from './app/CartContext.jsx';
import { NotificationProvider } from './app/NotificationContext.jsx';
import { router } from './app/router.jsx';
import './index.css';

// Khởi tạo React root và bọc các provider toàn cục theo thứ tự: thông báo -> xác thực -> giỏ hàng -> router.
createRoot(document.getElementById('root')).render(
  <StrictMode>
    <NotificationProvider>
      <AuthProvider>
        <CartProvider>
          <RouterProvider router={router} />
        </CartProvider>
      </AuthProvider>
    </NotificationProvider>
  </StrictMode>
);
