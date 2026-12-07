import { Outlet } from 'react-router-dom';
import { Header } from './Header.jsx';
import { Footer } from './Footer.jsx';
import { FloatingChat } from '../features/ai/FloatingChat.jsx';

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

export function PageContainer({ children }) {
  return <div className="max-w-7xl mx-auto px-gutter-md lg:px-page-margin py-gutter-xl">{children}</div>;
}
