import { useState } from 'react';

const PRESET_SWATCHES = [
  { name: 'Gỗ sồi tự nhiên', hex: '#C8A97E' },
  { name: 'Nâu óc chó', hex: '#5C4033' },
  { name: 'Gỗ tần bì sáng', hex: '#DEC9AA' },
  { name: 'Trắng ngà', hex: '#F5F2EB' },
  { name: 'Kem Linen', hex: '#EAE0D5' },
  { name: 'Be cát', hex: '#D8CFC2' },
  { name: 'Xám đá', hex: '#8C8F8A' },
  { name: 'Xám đậm', hex: '#4B4E4A' },
  { name: 'Xanh rêu (Sage)', hex: '#53634F' },
  { name: 'Xanh Olive', hex: '#6F7D5C' },
  { name: 'Xanh Navy', hex: '#2C3E50' },
  { name: 'Đất nung (Terracotta)', hex: '#B85D43' },
  { name: 'Vàng mù tạt', hex: '#C89D3C' },
  { name: 'Đen than', hex: '#252824' },
];

export function ColorSwatchPicker({ colors = [], valueId, onSelect, onCreateColor }) {
  const [customName, setCustomName] = useState('');
  const [customHex, setCustomHex] = useState('#53634F');
  const [busy, setBusy] = useState(false);

  // Merge DB colors with preset palette so user always sees a rich palette
  const merged = [...colors];
  for (const preset of PRESET_SWATCHES) {
    if (!merged.some((c) => c.name.toLowerCase() === preset.name.toLowerCase())) {
      merged.push({ id: `preset:${preset.name}`, name: preset.name, hex_code: preset.hex, isPreset: true });
    }
  }

  async function handlePick(c) {
    if (!c.isPreset) {
      onSelect(String(c.id));
      return;
    }
    setBusy(true);
    try {
      const created = await onCreateColor({ name: c.name, hexCode: c.hex_code });
      if (created?.id) onSelect(String(created.id));
    } finally {
      setBusy(false);
    }
  }

  async function handleAddCustom() {
    if (!customName.trim()) return;
    setBusy(true);
    try {
      const created = await onCreateColor({ name: customName.trim(), hexCode: customHex });
      if (created?.id) {
        onSelect(String(created.id));
        setCustomName('');
      }
    } finally {
      setBusy(false);
    }
  }

  const selected = colors.find((c) => String(c.id) === String(valueId));

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <span className="font-label text-label-md">
          Màu sắc * {selected ? <span className="text-primary">({selected.name})</span> : null}
        </span>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {merged.map((c) => {
          const active = !c.isPreset && String(c.id) === String(valueId);
          return (
            <button
              key={c.id}
              type="button"
              disabled={busy}
              title={c.name}
              onClick={() => handlePick(c)}
              className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-full border text-body-sm cursor-pointer transition-all ${
                active
                  ? 'border-primary bg-primary-container text-on-primary-container font-medium ring-1 ring-primary'
                  : 'border-outline-variant bg-surface-container-lowest hover:border-outline'
              }`}
            >
              <span
                className="w-3.5 h-3.5 rounded-full border border-outline-variant shrink-0"
                style={{ backgroundColor: c.hex_code || '#ccc' }}
              />
              <span>{c.name}</span>
            </button>
          );
        })}
      </div>

      <div className="flex items-center gap-2 pt-1">
        <input
          type="color"
          value={customHex}
          onChange={(e) => setCustomHex(e.target.value)}
          className="h-8 w-10 rounded border border-outline-variant cursor-pointer"
        />
        <input
          className="input h-8 text-body-sm flex-1 min-w-32"
          placeholder="Hoặc nhập tên màu mới..."
          value={customName}
          onChange={(e) => setCustomName(e.target.value)}
        />
        <button type="button" className="btn btn-outline h-8 px-3 text-body-sm" disabled={busy || !customName.trim()} onClick={handleAddCustom}>
          + Thêm màu
        </button>
      </div>
    </div>
  );
}
