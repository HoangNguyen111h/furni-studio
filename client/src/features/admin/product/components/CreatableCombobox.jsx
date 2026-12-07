import { useEffect, useState } from 'react';

/**
 * Searchable input with dropdown suggestions and inline "+ Thêm mới" creation.
 * Preserves typed text on blur and supports optional onTextChange for auto-creating on form submit.
 */
export function CreatableCombobox({
  label,
  placeholder,
  options = [], // [{ id, name }]
  valueId,
  onSelect, // (option) => void
  onCreateNew, // async (typedName) => createdOption
  onTextChange, // optional (typedText) => void
}) {
  const selected = options.find((o) => String(o?.id) === String(valueId));
  const [text, setText] = useState(selected?.name || '');
  const [open, setOpen] = useState(false);
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    if (selected?.name) {
      setText(selected.name);
    }
  }, [selected, valueId]);

  const trimmed = text.trim();
  const safeOptions = options.filter((o) => o && typeof o.name === 'string');
  const filtered = trimmed
    ? safeOptions.filter((o) => o.name.toLowerCase().includes(trimmed.toLowerCase()))
    : safeOptions;
  const exactMatch = safeOptions.some((o) => o.name.toLowerCase() === trimmed.toLowerCase());

  async function handleCreate() {
    if (!trimmed || !onCreateNew) return;
    setCreating(true);
    try {
      const created = await onCreateNew(trimmed);
      if (created) {
        onSelect(created);
        setText(created.name || trimmed);
        setOpen(false);
      }
    } finally {
      setCreating(false);
    }
  }

  return (
    <div className="relative flex flex-col gap-1">
      {label && <span className="font-label text-label-md">{label}</span>}
      <input
        className="input w-full"
        placeholder={placeholder}
        value={text}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 160)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && open && trimmed && !exactMatch && onCreateNew) {
            e.preventDefault();
            handleCreate();
          }
        }}
        onChange={(e) => {
          const val = e.target.value;
          setText(val);
          onTextChange?.(val);
          setOpen(true);
          if (selected && val !== selected.name) {
            onSelect({ id: '', name: '' });
          }
        }}
      />

      {open && (
        <div className="absolute left-0 right-0 top-full mt-1 z-30 max-h-52 overflow-y-auto bg-surface-container-lowest border border-outline-variant rounded-md shadow-md">
          {filtered.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                onSelect(opt);
                setText(opt.name);
                onTextChange?.(opt.name);
                setOpen(false);
              }}
              className={`w-full text-left px-3 py-2 text-body-sm hover:bg-surface-container-low cursor-pointer ${
                String(opt.id) === String(valueId) ? 'bg-primary-container text-on-primary-container font-medium' : ''
              }`}
            >
              {opt.group ? <span className="text-on-surface-variant">{opt.group} → </span> : null}
              {opt.name}
            </button>
          ))}

          {trimmed && !exactMatch && onCreateNew && (
            <button
              type="button"
              disabled={creating}
              onMouseDown={(e) => {
                e.preventDefault();
                handleCreate();
              }}
              className="w-full text-left px-3 py-2 text-body-sm font-medium text-primary bg-primary-container/40 hover:bg-primary-container border-t border-outline-variant cursor-pointer"
            >
              {creating ? 'Đang tạo...' : `+ Thêm mới "${trimmed}"`}
            </button>
          )}

          {filtered.length === 0 && (!trimmed || !onCreateNew) && (
            <div className="px-3 py-2 text-body-sm text-on-surface-variant">Không có gợi ý phù hợp</div>
          )}
        </div>
      )}
    </div>
  );
}
