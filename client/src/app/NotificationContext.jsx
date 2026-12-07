import { createContext, useCallback, useContext, useState } from 'react';
import { NotificationPopup } from '../components/NotificationPopup.jsx';

const NotificationContext = createContext(null);

export function NotificationProvider({ children }) {
  const [items, setItems] = useState([]);

  const dismiss = useCallback((id) => {
    setItems((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const show = useCallback(
    ({ type = 'info', title, message, duration = 4000 }) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setItems((prev) => [...prev.slice(-4), { id, type, title, message }]);
      if (duration > 0) {
        setTimeout(() => dismiss(id), duration);
      }
      return id;
    },
    [dismiss]
  );

  const notify = {
    show,
    dismiss,
    success: (message, title = 'Thành công') => show({ type: 'success', title, message }),
    error: (message, title = 'Có lỗi xảy ra') => show({ type: 'error', title, message, duration: 6000 }),
    warning: (message, title = 'Lưu ý') => show({ type: 'warning', title, message }),
    info: (message, title = 'Thông báo') => show({ type: 'info', title, message }),
  };

  return (
    <NotificationContext.Provider value={notify}>
      {children}
      <NotificationPopup items={items} onDismiss={dismiss} />
    </NotificationContext.Provider>
  );
}

export function useNotification() {
  return useContext(NotificationContext);
}
