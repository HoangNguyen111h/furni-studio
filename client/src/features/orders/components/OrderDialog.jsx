import { useEffect, useRef } from 'react';

export function OrderDialog({ title, subtitle, onClose, children, wide = false }) {
  const dialogRef = useRef(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    const previous = document.body.style.overflow;
    const opener = document.activeElement;
    document.body.style.overflow = 'hidden';
    dialogRef.current?.querySelector('button')?.focus();
    const onKeyDown = (event) => {
      if (event.key === 'Escape') closeRef.current();
      if (event.key !== 'Tab') return;
      const focusable = [...dialogRef.current.querySelectorAll('button:not(:disabled), a[href], input:not(:disabled), textarea:not(:disabled), select:not(:disabled), [tabindex]:not([tabindex="-1"])')];
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable.at(-1);
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previous;
      document.removeEventListener('keydown', onKeyDown);
      opener?.focus?.();
    };
  }, []);

  return <div className="fixed inset-0 z-[100] flex items-center justify-center bg-on-surface/60 p-3 sm:p-6" onMouseDown={(event) => {
    if (event.target === event.currentTarget) onClose();
  }}>
    <div ref={dialogRef} role="dialog" aria-modal="true" aria-label={title} className={`flex w-full max-h-[92vh] flex-col overflow-hidden rounded-2xl bg-surface-container-lowest shadow-2xl ${wide ? 'max-w-3xl' : 'max-w-xl'}`}>
      <div className="flex shrink-0 items-start justify-between gap-4 border-b border-outline-variant px-5 py-4 sm:px-7">
        <div>
          <h2 className="m-0 font-headline text-headline-sm text-on-surface">{title}</h2>
          {subtitle && <p className="mb-0 mt-1 text-body-sm text-on-surface-variant">{subtitle}</p>}
        </div>
        <button type="button" autoFocus className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-on-surface-variant hover:bg-surface-container-low focus-visible:outline-2 focus-visible:outline-primary" aria-label="Đóng cửa sổ" onClick={onClose}>
          <span className="material-symbols-outlined" aria-hidden="true">close</span>
        </button>
      </div>
      <div className="min-h-0 overflow-y-auto px-5 py-5 sm:px-7 sm:py-6">{children}</div>
    </div>
  </div>;
}
