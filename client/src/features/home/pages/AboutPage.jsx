import { Link } from 'react-router-dom';
import { useDocumentMeta } from '../../../services/seo.js';
import { openChat } from '../../ai/openChat.js';

const STATS = [
  { value: '7+', label: 'Nhóm sản phẩm nội thất chủ lực' },
  { value: '24 tháng', label: 'Bảo hành kết cấu gỗ & phụ kiện' },
  { value: '100%', label: 'Gỗ tự nhiên sấy đạt chuẩn chống cong vênh' },
  { value: '2 miền', label: 'Showroom & kho vận tại TP.HCM, Hà Nội' },
];

const PILLARS = [
  {
    icon: 'straighten',
    title: 'Tỷ lệ chuẩn căn hộ Việt',
    desc: 'Mỗi mẫu sofa, bàn ăn hay hệ tủ đều được tính toán kích thước theo diện tích chung cư và nhà phố tại Việt Nam, đảm bảo lối đi thông thoáng.',
  },
  {
    icon: 'forest',
    title: 'Vật liệu tự nhiên tuyển chọn',
    desc: 'Kết hợp gỗ sồi trắng, gỗ tần bì, óc chó cùng vải Linen, Bouclé thoáng khí, đá Travertine và mây đan thủ công thân thiện với môi trường sống.',
  },
  {
    icon: 'architecture',
    title: 'Tư vấn nội thất cùng FURNI AI',
    desc: 'Trợ lý AI giúp bạn tìm và so sánh sản phẩm theo kích thước, chất liệu, phong cách và ngân sách trước khi đặt hàng.',
  },
  {
    icon: 'handyman',
    title: 'Giao lắp tận nơi & Hậu mãi dài lâu',
    desc: 'Đội ngũ kỹ thuật viên giao hàng, lắp đặt hoàn chỉnh tại nhà và đồng hành bảo trì suốt quá trình sử dụng.',
  },
];

const PROCESS_STEPS = [
  {
    step: '01',
    title: 'Chọn lọc phôi gỗ & vật liệu',
    desc: 'Gỗ được sấy khô đạt độ ẩm tiêu chuẩn 8–12% giúp hạn chế co ngót trong khí hậu nhiệt đới ẩm.',
  },
  {
    step: '02',
    title: 'Gia công mộng & hoàn thiện bề mặt',
    desc: 'Bo tròn cạnh an toàn, xử lý nhám mịn nhiều cấp độ và phủ dầu lau/sơn mờ giữ trọn vân gỗ tự nhiên.',
  },
  {
    step: '03',
    title: 'Kiểm định QC & đóng gói tiêu chuẩn',
    desc: 'Kiểm tra độ chịu lực, phụ kiện ray giảm chấn và đóng gói chống va đập trước khi xuất kho.',
  },
];

/**
 * Trang giới thiệu thương hiệu FURNI STUDIO, vật liệu và quy trình sản xuất.
 */
export function AboutPage() {
  useDocumentMeta({
    title: 'Giới thiệu thương hiệu',
    description: 'Câu chuyện thương hiệu FURNI STUDIO — nội thất gỗ tự nhiên phong cách Japandi & Bắc Âu.',
    canonicalPath: '/about',
  });
  return (
    <section className="flex flex-col gap-gutter-xl">
      {/* 1. Editorial Hero */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-center border-b border-outline-variant pb-gutter-xl">
        <div className="lg:col-span-6 flex flex-col gap-gutter-md">
          <span className="font-label text-label-sm uppercase tracking-wider text-secondary">
            Câu chuyện thương hiệu · FURNI STUDIO
          </span>
          <h1 className="font-headline text-headline-lg m-0 text-on-surface">
            Nội thất tinh giản, cân bằng giữa thẩm mỹ và công năng bền vững
          </h1>
          <p className="font-body text-body-lg text-on-surface-variant m-0">
            Được thành lập từ niềm đam mê với vật liệu gỗ tự nhiên và phong cách Japandi – Bắc Âu, FURNI STUDIO
            tạo ra những món nội thất có đường nét thanh thoát, dễ phối hợp và gắn bó lâu dài cùng tổ ấm của bạn.
          </p>
          <div className="flex flex-wrap gap-gutter-sm pt-1">
            <Link to="/catalog" className="btn">Khám phá sản phẩm</Link>
            <Link to="/contact" className="btn btn-outline">Đặt lịch tư vấn</Link>
          </div>
        </div>

        <div className="lg:col-span-6">
          <div className="rounded-lg overflow-hidden border border-outline-variant bg-surface-container-low aspect-[4/3] shadow-sm">
            <img
              src="/images/hero-living-room.jpg"
              alt="Không gian phòng khách thiết kế bởi FURNI STUDIO"
              className="w-full h-full object-cover"
            />
          </div>
        </div>
      </div>

      {/* 2. Key Numbers */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-gutter-md">
        {STATS.map((s) => (
          <div
            key={s.label}
            className="card p-gutter-lg bg-surface-container-lowest flex flex-col gap-1 border border-outline-variant"
          >
            <span className="font-headline text-headline-md text-primary tabular-nums">{s.value}</span>
            <span className="font-body text-body-sm text-on-surface-variant">{s.label}</span>
          </div>
        ))}
      </div>

      {/* 3. Core Pillars */}
      <div className="flex flex-col gap-gutter-md">
        <div>
          <span className="font-label text-label-sm uppercase tracking-wider text-secondary">Giá trị cốt lõi</span>
          <h2 className="font-headline text-headline-md m-0 mt-1">Điều làm nên sự khác biệt tại FURNI STUDIO</h2>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-lg">
          {PILLARS.map((item) => (
            <div key={item.title} className="card p-gutter-lg flex items-start gap-gutter-md">
              <div className="w-11 h-11 rounded-md bg-primary/10 text-primary flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-[24px]" aria-hidden="true">{item.icon}</span>
              </div>
              <div className="flex flex-col gap-1">
                <h3 className="font-title text-title-lg m-0">{item.title}</h3>
                <p className="font-body text-body-md text-on-surface-variant m-0">{item.desc}</p>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* 4. Craftsmanship Process + Visual Showcase */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-center bg-surface-container-lowest border border-outline-variant rounded-lg p-gutter-lg lg:p-gutter-xl">
        <div className="lg:col-span-6 grid grid-cols-2 gap-gutter-md">
          <div className="rounded-md overflow-hidden border border-outline-variant aspect-[4/3]">
            <img src="/images/cat-dining.jpg" alt="Gỗ sồi tự nhiên" className="w-full h-full object-cover" />
          </div>
          <div className="rounded-md overflow-hidden border border-outline-variant aspect-[4/3]">
            <img src="/images/cat-lounge.jpg" alt="Thủ công mây đan và vải dệt" className="w-full h-full object-cover" />
          </div>
        </div>

        <div className="lg:col-span-6 flex flex-col gap-gutter-md">
          <div>
            <span className="font-label text-label-sm uppercase tracking-wider text-secondary">Quy trình xưởng</span>
            <h2 className="font-headline text-headline-md m-0 mt-1">Tỉ mỉ từ phôi gỗ đến từng đường bo cạnh</h2>
          </div>
          <div className="flex flex-col gap-3">
            {PROCESS_STEPS.map((p) => (
              <div key={p.step} className="flex items-start gap-3 pb-3 border-b border-outline-variant last:border-b-0 last:pb-0">
                <span className="font-headline text-title-md text-primary tabular-nums shrink-0">{p.step}</span>
                <div>
                  <h3 className="font-title text-title-md m-0">{p.title}</h3>
                  <p className="font-body text-body-sm text-on-surface-variant m-0 mt-0.5">{p.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* 5. AI Interior Advisor */}
      <div className="card p-gutter-lg lg:p-gutter-xl bg-surface-container-low flex flex-col gap-gutter-lg">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <span className="font-label text-label-sm uppercase tracking-wider text-secondary">
              Trải nghiệm số hóa
            </span>
            <h2 className="font-headline text-headline-md m-0 mt-1">
              Chọn nội thất phù hợp cùng FURNI AI
            </h2>
            <p className="font-body text-body-md text-on-surface-variant m-0 mt-1 max-w-2xl">
              Mô tả không gian, nhu cầu sử dụng và ngân sách để nhận gợi ý sản phẩm thực tế của cửa hàng.
            </p>
          </div>
          <button type="button" onClick={() => openChat()} className="btn inline-flex items-center gap-2 shrink-0">
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">forum</span>
            <span>Trò chuyện với FURNI AI</span>
          </button>
        </div>

      </div>

      {/* 6. Bottom CTA */}
      <div className="card p-gutter-lg lg:p-gutter-xl flex flex-wrap items-center justify-between gap-gutter-md bg-surface-container-lowest border border-outline-variant">
        <div>
          <h2 className="font-headline text-headline-sm m-0">Ghé thăm showroom hoặc nhận tư vấn riêng</h2>
          <p className="font-body text-body-md text-on-surface-variant m-0 mt-1">
            Showroom TP.HCM (Quận 3) &amp; Hà Nội (Hoàn Kiếm) mở cửa 08:30 – 21:00 mỗi ngày.
          </p>
        </div>
        <div className="flex flex-wrap gap-gutter-sm">
          <Link to="/catalog" className="btn">Xem bộ sưu tập</Link>
          <Link to="/contact" className="btn btn-outline">Liên hệ tư vấn</Link>
        </div>
      </div>
    </section>
  );
}
