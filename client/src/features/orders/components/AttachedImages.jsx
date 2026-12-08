import { useEffect, useState } from 'react';
import { apiRequest } from '../../../services/api.js';

const ALLOWED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

/** Bộ chọn ảnh đính kèm (tối đa 5 ảnh JPG/PNG/WebP, 5 MB/ảnh) hỗ trợ kéo thả và xem trước. */
export function ImagePicker({ files, onChange, required = false, disabled = false }) {
  const [previews, setPreviews] = useState([]);
  const [error, setError] = useState('');
  const [dragging, setDragging] = useState(false);

  // Tạo object URL xem trước và giải phóng bộ nhớ khi danh sách file thay đổi.
  useEffect(() => {
    const urls = files.map((file) => URL.createObjectURL(file));
    setPreviews(urls);
    return () => urls.forEach((url) => URL.revokeObjectURL(url));
  }, [files]);

  function addFiles(selected) {
    if (disabled || !selected.length) return;
    if (files.length >= 5) {
      setError('Đã đủ 5 ảnh. Bạn có thể xóa một ảnh để thay ảnh khác.');
      return;
    }
    if (selected.some((file) => !ALLOWED_TYPES.has(file.type) || file.size > 5 * 1024 * 1024)) {
      setError('Chỉ hỗ trợ ảnh JPG, PNG hoặc WebP, tối đa 5 MB mỗi ảnh.');
      return;
    }
    if (files.length + selected.length > 5) {
      setError(`Bạn có thể chọn thêm tối đa ${5 - files.length} ảnh.`);
      return;
    }
    setError('');
    onChange([...files, ...selected]);
  }

  function handleDrop(event) {
    event.preventDefault();
    setDragging(false);
    addFiles([...event.dataTransfer.files]);
  }

  function fileInput() {
    return (
      <input
        className="sr-only"
        type="file"
        accept="image/jpeg,image/png,image/webp"
        multiple
        disabled={disabled}
        aria-required={required}
        onChange={(event) => {
          addFiles([...event.target.files]);
          event.target.value = '';
        }}
      />
    );
  }

  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="font-label text-label-lg text-on-surface m-0">
            {required ? 'Ảnh minh chứng' : 'Ảnh đánh giá'}
            {required && <span className="text-error ml-1" aria-label="bắt buộc">*</span>}
          </p>
          <p className="text-body-sm text-on-surface-variant mt-0.5 mb-0">
            {required
              ? 'Chụp rõ tình trạng sản phẩm để chúng tôi hỗ trợ nhanh hơn.'
              : 'Thêm ảnh thực tế để chia sẻ trải nghiệm của bạn.'}
          </p>
        </div>
        <span className="shrink-0 rounded-full bg-primary-container px-3 py-1 text-label-md text-on-primary-container">
          {files.length}/5 ảnh
        </span>
      </div>

      <div
        className={`rounded-xl border-2 border-dashed transition-colors ${
          dragging
            ? 'border-primary bg-primary-container/40'
            : 'border-outline-variant bg-surface-container-low/50 hover:border-primary/60'
        }`}
        onDragOver={(event) => {
          event.preventDefault();
          if (!disabled) setDragging(true);
        }}
        onDragLeave={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) setDragging(false);
        }}
        onDrop={handleDrop}
      >
        {previews.length ? (
          <div className="grid grid-cols-2 gap-3 p-3 sm:grid-cols-3 lg:grid-cols-4">
            {previews.map((url, index) => (
              <div
                key={url}
                className="relative min-w-0 overflow-hidden rounded-lg border border-outline-variant bg-surface-container-lowest shadow-sm"
              >
                <img src={url} alt={`Ảnh đã chọn ${index + 1}`} className="aspect-square w-full object-cover" />
                <button
                  type="button"
                  disabled={disabled}
                  aria-label={`Xóa ảnh ${index + 1}: ${files[index]?.name}`}
                  title="Xóa ảnh"
                  className="absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-full bg-surface-container-lowest text-on-surface shadow-md transition-colors hover:bg-error-container hover:text-error focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-50"
                  onClick={() => {
                    setError('');
                    onChange(files.filter((_, i) => i !== index));
                  }}
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">close</span>
                </button>
                <div className="px-2.5 py-2">
                  <p className="m-0 truncate text-label-md text-on-surface" title={files[index]?.name}>
                    {files[index]?.name}
                  </p>
                  <p className="m-0 text-label-sm text-on-surface-variant">
                    {(files[index]?.size / 1024 / 1024).toFixed(1)} MB
                  </p>
                </div>
              </div>
            ))}
            {files.length < 5 && (
              <label className="flex min-h-36 cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-outline-variant bg-surface-container-lowest px-3 text-center text-primary transition-colors hover:border-primary hover:bg-primary-container/40 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-primary">
                <span className="material-symbols-outlined text-[30px]" aria-hidden="true">add_photo_alternate</span>
                <span className="font-label text-label-md">Thêm ảnh</span>
                {fileInput()}
              </label>
            )}
          </div>
        ) : (
          <label className="flex min-h-40 cursor-pointer flex-col items-center justify-center px-4 py-7 text-center focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-primary">
            <span className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-primary-container text-primary">
              <span className="material-symbols-outlined text-[25px]" aria-hidden="true">add_photo_alternate</span>
            </span>
            <span className="font-label text-label-lg text-primary">Chọn ảnh từ thiết bị</span>
            <span className="mt-1 text-body-sm text-on-surface-variant">hoặc kéo thả ảnh vào đây</span>
            {fileInput()}
          </label>
        )}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-1 text-body-sm text-on-surface-variant">
        <span>JPG, PNG, WebP · Tối đa 5 MB mỗi ảnh</span>
        <span>{required ? 'Cần ít nhất 1 ảnh để gửi yêu cầu' : 'Không bắt buộc tải ảnh'}</span>
      </div>
      {error && (
        <p className="m-0 rounded-md bg-error-container px-3 py-2 text-body-sm text-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

/** Hiển thị danh sách ảnh minh chứng cần xác thực bằng cách tải blob qua API kèm token. */
export function AuthenticatedImages({ images = [] }) {
  const [urls, setUrls] = useState([]);
  const [failed, setFailed] = useState(false);
  const ids = images.map((image) => image.id).join(',');

  // Tải ảnh dưới dạng blob vì endpoint /media/:id/content yêu cầu Authorization header.
  useEffect(() => {
    let active = true;
    const objectUrls = [];
    setUrls([]);
    setFailed(false);
    Promise.all(
      images.map(async (item) => {
        const blob = await apiRequest(`/media/${item.id}/content`, { responseType: 'blob' });
        if (!active) return null;
        const url = URL.createObjectURL(blob);
        objectUrls.push(url);
        return url;
      })
    )
      .then((loaded) => {
        if (active) setUrls(loaded.filter(Boolean));
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
      objectUrls.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [ids]);

  if (!images.length) return null;

  return (
    <div className="flex flex-wrap gap-2 mt-2" aria-label="Ảnh minh chứng">
      {urls.map((url, index) => (
        <a key={url} href={url} target="_blank" rel="noreferrer">
          <img
            src={url}
            alt={`Ảnh minh chứng ${index + 1}`}
            className="h-24 w-24 object-cover rounded border border-outline-variant"
          />
        </a>
      ))}
      {!urls.length && (
        <span className="text-body-sm text-on-surface-variant">
          {failed ? 'Chưa tải được ảnh, vui lòng thử lại.' : 'Đang tải ảnh minh chứng...'}
        </span>
      )}
    </div>
  );
}
