import { useState } from 'react';

export function ImageUrlAdder({ onAdd, disabled = false, placeholder = 'Dán đường dẫn ảnh (https://...)' }) {
  const [url, setUrl] = useState('');
  const [status, setStatus] = useState('idle'); // 'idle' | 'loading' | 'ready' | 'error'

  const trimmed = url.trim();
  const isValidFormat = /^https?:\/\/\S+$/i.test(trimmed);

  function handleChange(nextVal) {
    setUrl(nextVal);
    const nextTrimmed = nextVal.trim();
    if (!nextTrimmed) {
      setStatus('idle');
    } else if (/^https?:\/\/\S+$/i.test(nextTrimmed)) {
      setStatus('loading');
    } else {
      setStatus('error');
    }
  }

  function handleAdd() {
    if (!isValidFormat || status === 'error') return;
    if (trimmed.length > 255) return;
    onAdd(trimmed);
    setUrl('');
    setStatus('idle');
  }

  return (
    <div className="flex flex-col gap-2 bg-surface-container-low/50 border border-outline-variant rounded-md p-2.5">
      <div className="flex flex-col sm:flex-row gap-2 items-stretch sm:items-center">
        <input
          type="url"
          className="input flex-1 h-9 text-body-sm"
          placeholder={placeholder}
          value={url}
          disabled={disabled}
          onChange={(e) => handleChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              handleAdd();
            }
          }}
        />
        <button
          type="button"
          className="btn btn-outline h-9 px-3 text-label-md shrink-0"
          disabled={disabled || !isValidFormat || status === 'error' || trimmed.length > 255}
          onClick={handleAdd}
        >
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">add_link</span>
          <span>Thêm từ URL</span>
        </button>
      </div>

      {trimmed && (
        <div className="flex items-center gap-3">
          {isValidFormat && (
            <div className="w-20 h-15 rounded border border-outline-variant bg-surface-container-lowest overflow-hidden shrink-0 flex items-center justify-center">
              <img
                src={trimmed}
                alt="Xem trước ảnh URL"
                className={`w-full h-full object-cover ${status === 'error' ? 'hidden' : ''}`}
                onLoad={() => setStatus('ready')}
                onError={() => setStatus('error')}
              />
              {status === 'error' && (
                <span className="material-symbols-outlined text-error text-[20px]" aria-hidden="true">broken_image</span>
              )}
            </div>
          )}
          <div className="text-body-sm min-w-0">
            {!isValidFormat && <span className="text-error">Đường dẫn phải bắt đầu bằng http:// hoặc https://</span>}
            {isValidFormat && trimmed.length > 255 && <span className="text-error">Đường dẫn tối đa 255 ký tự</span>}
            {isValidFormat && trimmed.length <= 255 && status === 'loading' && (
              <span className="text-on-surface-variant">Đang tải ảnh xem trước...</span>
            )}
            {isValidFormat && trimmed.length <= 255 && status === 'ready' && (
              <span className="text-success font-medium">Ảnh hợp lệ — bấm &ldquo;Thêm từ URL&rdquo; để lưu vào danh sách</span>
            )}
            {isValidFormat && status === 'error' && (
              <span className="text-error">Không tải được hình ảnh từ đường dẫn này</span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
