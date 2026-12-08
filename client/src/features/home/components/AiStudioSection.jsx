import { openChat } from '../../ai/openChat.js';

/**
 * Khối giới thiệu tính năng tư vấn nội thất bằng AI trên trang chủ.
 */
export function AiStudioSection() {
  return (
    <section className="max-w-7xl mx-auto px-gutter-md lg:px-page-margin py-section-sm lg:py-section-lg">
      <div className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg lg:p-gutter-xl grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-center">
        <div className="lg:col-span-5 flex flex-col gap-gutter-md">
          <span className="inline-flex self-start items-center px-3 py-1 rounded-full bg-secondary-container text-on-secondary-container font-label text-label-md">
            FURNI AI · Tư vấn nội thất
          </span>
          <h2 className="font-headline text-headline-lg-mobile lg:text-headline-lg text-on-surface text-balance">
            Tìm nội thất phù hợp với cách bạn sống
          </h2>
          <p className="font-body text-body-md text-on-surface-variant text-pretty">
            Chia sẻ nhu cầu, diện tích căn phòng, phong cách yêu thích hoặc ngân sách. FURNI AI sẽ giúp bạn chọn những mẫu nội thất phù hợp từ sản phẩm thực tế của cửa hàng.
          </p>
          <ul className="flex flex-col gap-gutter-sm py-gutter-sm">
            <li className="flex items-start gap-gutter-sm">
              <span className="material-symbols-outlined text-primary mt-0.5" aria-hidden="true">check_circle</span>
              <span className="font-body text-body-md text-on-surface">
                Chỉ gợi ý sản phẩm đang còn hàng, đúng kích thước cm và giá bán thực tế.
              </span>
            </li>
            <li className="flex items-start gap-gutter-sm">
              <span className="material-symbols-outlined text-primary mt-0.5" aria-hidden="true">check_circle</span>
              <span className="font-body text-body-md text-on-surface">
                So sánh chất liệu, kích thước và lựa chọn phù hợp với ngân sách trước khi mua.
              </span>
            </li>
          </ul>
          <div className="pt-gutter-xs">
            <button
              type="button"
              onClick={() => openChat()}
              className="inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-3 rounded bg-primary text-on-primary hover:bg-on-primary-container transition-colors duration-state-change font-label text-label-lg"
            >
              Bắt đầu tư vấn không gian
            </button>
          </div>
        </div>

        <div className="lg:col-span-7 rounded-xl overflow-hidden border border-outline-variant bg-surface-container-low shadow-xs">
          <img
            src="/images/room-after.jpg"
            alt="Không gian phòng khách thực tế được tư vấn phối hợp nội thất từ FURNI STUDIO"
            className="w-full aspect-[4/3] object-cover"
            loading="lazy"
          />
        </div>
      </div>
    </section>
  );
}
