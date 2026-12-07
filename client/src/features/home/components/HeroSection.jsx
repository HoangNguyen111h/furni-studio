import { Link } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { apiRequest } from '../../../services/api.js';
import { openChat } from '../../ai/openChat.js';

const HERO_IMAGE = '/images/hero-living-room.jpg';

export function HeroSection() {
  const [banner, setBanner] = useState(null);
  useEffect(() => { apiRequest('/banners').then((res) => setBanner(res.data[0] || null)).catch(() => {}); }, []);
  const cloud = import.meta.env.VITE_CLOUDINARY_CLOUD_NAME;
  const image = banner?.public_id && cloud ? `https://res.cloudinary.com/${cloud}/image/upload/v${banner.version}/${banner.public_id}` : HERO_IMAGE;
  return (
    <section className="max-w-7xl mx-auto px-gutter-md lg:px-page-margin py-section-sm lg:py-section-lg">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-center">
        <div className="lg:col-span-5 flex flex-col gap-gutter-lg">
          <span className="font-label text-label-md text-secondary uppercase tracking-wider">
            Bộ sưu tập Thu — Đông 2026
          </span>
          <h1 className="font-display text-display-lg-mobile lg:text-display-lg text-on-surface text-balance">
            Không gian sống tĩnh tại từ gỗ sồi tự nhiên
          </h1>
          <p className="font-body text-body-lg text-on-surface-variant text-pretty max-w-prose">
            Thiết kế tinh giản theo tinh thần Japandi và Bắc Âu, chế tác cho căn hộ Việt. Khám phá nội thất phù hợp với không gian và ngân sách cùng FURNI AI.
          </p>
          <div className="flex flex-wrap items-center gap-gutter-md pt-gutter-sm">
            <Link
              to="/catalog"
              className="inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-3 rounded bg-primary text-on-primary hover:bg-on-primary-container transition-colors duration-state-change font-label text-label-lg"
            >
              Khám phá bộ sưu tập
            </Link>
            <button
              type="button"
              onClick={() => openChat()}
              className="inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-3 rounded border border-primary bg-primary-container text-on-primary-container hover:bg-primary hover:text-on-primary transition-colors duration-state-change font-label text-label-lg"
            >
              <span className="material-symbols-outlined" aria-hidden="true">forum</span>
              <span>Tư vấn nội thất bằng AI</span>
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-md pt-gutter-lg border-t border-outline-variant">
            <div>
              <p className="font-title text-title-lg text-on-surface tabular-nums">100%</p>
              <p className="font-body text-body-sm text-on-surface-variant">Gỗ tự nhiên đạt chuẩn FSC</p>
            </div>
            <div>
              <p className="font-title text-title-lg text-on-surface tabular-nums">5 năm</p>
              <p className="font-body text-body-sm text-on-surface-variant">Bảo hành kết cấu khung</p>
            </div>
            <div>
              <p className="font-title text-title-lg text-on-surface tabular-nums">48 giờ</p>
              <p className="font-body text-body-sm text-on-surface-variant">Giao lắp tại TP.HCM &amp; HN</p>
            </div>
          </div>
        </div>

        <div className="lg:col-span-7">
          <a href={banner?.target_url || '/catalog'} className="block rounded-md overflow-hidden border border-outline-variant bg-surface-container-low">
            <img
              src={image}
              title={banner?.title || undefined}
              alt="Phòng khách phong cách Japandi với sofa gỗ sồi Koto và bàn trà đá tự nhiên"
              className="w-full aspect-[16/10] object-cover"
            />
          </a>
        </div>
      </div>
    </section>
  );
}
