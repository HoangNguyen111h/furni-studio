import { Outlet } from 'react-router-dom';
import { Header } from './Header.jsx';
import { Footer } from './Footer.jsx';
import { FloatingChat } from '../features/ai/FloatingChat.jsx';

/**
 * Khung bố cục chính của storefront gồm Header, vùng nội dung route con, Footer và khung chat AI nổi.
 */
export function Layout() {
  return (
    <div className="min-h-screen flex flex-col bg-surface text-on-surface">
      <Header />
      <main className="flex-1">
        <Outlet />
      </main>
      <Footer />
      <FloatingChat />
    </div>
  );
}

/**
 * Container giới hạn bề rộng tối đa và lề chuẩn cho các trang nội dung bên trong Layout.
 * @param {object} props
 * @param {import('react').ReactNode} props.children
 */
export function PageContainer({ children }) {
  return <div className="max-w-7xl mx-auto px-gutter-md lg:px-page-margin py-gutter-xl">{children}</div>;
}
