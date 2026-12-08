const SPACES = [
  { value: '', label: 'Tất cả không gian', icon: 'apps', desc: 'Toàn bộ bộ sưu tập' },
  { value: 'LIVING_ROOM', label: 'Phòng khách', icon: 'weekend', desc: 'Sofa, bàn trà, kệ tivi' },
  { value: 'DINING_ROOM', label: 'Phòng ăn', icon: 'table_restaurant', desc: 'Bàn ăn, ghế gỗ' },
  { value: 'BEDROOM', label: 'Phòng ngủ', icon: 'bed', desc: 'Giường, tủ đầu giường' },
  { value: 'HOME_OFFICE', label: 'Phòng làm việc', icon: 'desk', desc: 'Bàn làm việc, ghế, kệ sách' },
];

/** Thanh chọn nhanh không gian sống ở đầu trang danh mục. */
export function SpaceBar({ value, onChange }) {
  return (
    <section className="mb-gutter-xl">
      <div className="mb-gutter-md">
        <span className="font-label text-label-md text-secondary uppercase tracking-wider">Không gian sống</span>
        <h1 className="font-headline text-headline-lg-mobile lg:text-headline-lg text-on-surface m-0 mt-1">
          Khám phá nội thất theo không gian
        </h1>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-gutter-md">
        {SPACES.map((space) => {
          const active = (value || '') === space.value;
          return (
            <button
              key={space.value || 'all'}
              type="button"
              onClick={() => onChange(space.value)}
              className={`text-left p-gutter-md rounded-md border transition-colors duration-state-change cursor-pointer flex items-start gap-gutter-sm ${
                active
                  ? 'bg-primary text-on-primary border-primary'
                  : 'bg-surface-container-lowest text-on-surface border-outline-variant hover:border-primary'
              }`}
            >
              <span
                className={`material-symbols-outlined text-[22px] mt-0.5 ${
                  active ? 'text-on-primary' : 'text-primary'
                }`}
                aria-hidden="true"
              >
                {space.icon}
              </span>
              <div className="min-w-0">
                <div className="font-title text-label-lg font-semibold truncate">{space.label}</div>
                <div className={`text-body-sm truncate ${active ? 'text-on-primary/80' : 'text-on-surface-variant'}`}>
                  {space.desc}
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
