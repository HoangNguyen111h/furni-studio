/** Bộ chọn phiên bản (màu sắc và chất liệu) của sản phẩm, làm mờ các biến thể hết hàng. */
export function VariantSelector({ variants = [], selectedId, onSelect }) {
  if (variants.length === 0) return null;

  return (
    <div className="flex flex-col gap-2">
      <span className="font-label text-label-md text-on-surface-variant">
        Phiên bản ({variants.length})
      </span>
      <div className="flex flex-wrap gap-1.5">
        {variants.map((v) => {
          const active = String(v.id) === String(selectedId);
          const outOfStock = Number(v.available_qty) <= 0;
          return (
            <button
              key={v.id}
              type="button"
              onClick={() => onSelect(String(v.id))}
              className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full border text-body-sm cursor-pointer transition-colors duration-state-change ${
                active
                  ? 'border-primary bg-primary-container text-on-primary-container font-medium'
                  : 'border-outline-variant bg-surface-container-lowest text-on-surface hover:border-outline'
              } ${outOfStock ? 'opacity-50' : ''}`}
            >
              <span
                className="w-3.5 h-3.5 rounded-full border border-outline-variant shrink-0"
                style={{ backgroundColor: v.hex_code || '#ccc' }}
              />
              <span>
                {v.color_name} · {v.material_name}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
