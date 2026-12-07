import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getCloudinary } from '../config/cloudinary.js';
import { closePool, getPool } from '../config/db.js';
import { logger } from './logger.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_IMAGES_DIR = path.resolve(__dirname, '../../../client/public/images');

const SEED_IMAGE_FILES = [
  'cat-sofa.jpg',
  'cat-lounge.jpg',
  'cat-dining.jpg',
  'cat-lighting.jpg',
  'hero-living-room.jpg',
  'room-after.jpg',
  'room-before.jpg',
];

/**
 * Định nghĩa 2 sản phẩm mẫu cho từng danh mục con.
 * - `skuCount`: số lượng biến thể SKU sẽ tạo:
 *    - `2` hoặc `3`: sản phẩm nhiều phiên bản màu/chất liệu (có nhiều SKU) -> ACTIVE
 *    - `1`: sản phẩm đơn phiên bản (1 SKU chuẩn) -> ACTIVE
 *    - `0`: sản phẩm đặt làm / trưng bày chưa tạo SKU -> DRAFT (theo rule publish của hệ thống)
 */
const CATEGORY_PRODUCTS = {
  'ban-tra': {
    roomType: 'LIVING_ROOM',
    images: ['hero-living-room.jpg', 'room-after.jpg', 'cat-sofa.jpg', 'cat-lounge.jpg'],
    items: [
      {
        name: 'Bàn trà gỗ sồi Koto Oval',
        slug: 'ban-tra-go-soi-koto-oval',
        price: 4900000,
        dims: [120, 60, 38],
        weight: 18,
        assembly: true,
        skuCount: 2,
        desc: 'Bàn trà mặt oval bo tròn viền an toàn, chân gỗ sồi tự nhiên phong cách Japandi.',
      },
      {
        name: 'Bàn trà mặt đá Travertine Sora',
        slug: 'ban-tra-mat-da-travertine-sora',
        price: 7200000,
        dims: [100, 100, 35],
        weight: 34,
        assembly: false,
        skuCount: 2,
        desc: 'Bàn trà tròn mặt đá Travertine tự nhiên vân mịn kết hợp chân trụ gỗ tần bì.',
      },
    ],
  },
  'ban-an': {
    roomType: 'DINING_ROOM',
    images: ['cat-dining.jpg', 'room-after.jpg', 'hero-living-room.jpg', 'room-before.jpg'],
    items: [
      {
        name: 'Bàn ăn gỗ sồi Nordic 6 ghế',
        slug: 'ban-an-go-soi-nordic-6-ghe',
        price: 12900000,
        dims: [180, 90, 75],
        weight: 48,
        assembly: true,
        skuCount: 2,
        desc: 'Bàn ăn gia đình 6 chỗ ngồi bằng gỗ sồi trắng nguyên khối xử lý chống ẩm.',
      },
      {
        name: 'Bàn ăn tròn mở rộng Mori',
        slug: 'ban-an-tron-mo-rong-mori',
        price: 10500000,
        dims: [130, 130, 75],
        weight: 39,
        assembly: true,
        skuCount: 2,
        desc: 'Thiết kế mặt tròn ấm cúng, đường nét tối giản dễ phối cùng nhiều kiểu ghế ăn.',
      },
    ],
  },
  'ban-lam-viec': {
    roomType: 'HOME_OFFICE',
    images: ['room-after.jpg', 'cat-dining.jpg', 'hero-living-room.jpg', 'room-before.jpg'],
    items: [
      {
        name: 'Bàn làm việc Minimalist hộc kéo',
        slug: 'ban-lam-viec-minimalist-hoc-keo',
        price: 6400000,
        dims: [140, 65, 75],
        weight: 28,
        assembly: true,
        skuCount: 2,
        desc: 'Bàn làm việc tích hợp 2 ngăn kéo giấu dây điện gọn gàng cho không gian làm việc tại nhà.',
      },
      {
        name: 'Bàn làm việc chân chữ A Koto',
        slug: 'ban-lam-viec-chan-chu-a-koto',
        price: 5200000,
        dims: [120, 60, 75],
        weight: 22,
        assembly: true,
        skuCount: 1,
        desc: 'Khung chân chữ A vững chắc, mặt bàn phủ veneer gỗ sồi chống trầy xước.',
      },
    ],
  },
  'ban-goc': {
    roomType: 'LIVING_ROOM',
    images: ['cat-lounge.jpg', 'hero-living-room.jpg', 'cat-sofa.jpg', 'room-after.jpg'],
    items: [
      {
        name: 'Bàn góc sofa trụ tròn Wabi',
        slug: 'ban-goc-sofa-tru-tron-wabi',
        price: 2450000,
        dims: [45, 45, 52],
        weight: 8,
        assembly: false,
        skuCount: 2,
        desc: 'Bàn phụ nhỏ gọn đặt cạnh sofa hoặc đầu giường, tiện đặt tách trà và đèn đọc sách.',
      },
      {
        name: 'Bàn góc mặt kính mây đan',
        slug: 'ban-goc-mat-kinh-may-dan',
        price: 2850000,
        dims: [50, 50, 50],
        weight: 9,
        assembly: false,
        skuCount: 1,
        desc: 'Sự kết hợp giữa khung gỗ tần bì và tầng dưới đan mây mắt cáo thủ công.',
      },
    ],
  },
  'ghe-sofa': {
    roomType: 'LIVING_ROOM',
    images: ['cat-sofa.jpg', 'hero-living-room.jpg', 'room-after.jpg', 'cat-lounge.jpg'],
    items: [
      {
        name: 'Sofa văng Linen 3 chỗ Furni',
        slug: 'sofa-vang-linen-3-cho-furni',
        price: 18500000,
        dims: [220, 92, 80],
        weight: 56,
        assembly: true,
        skuCount: 3,
        desc: 'Sofa văng 3 chỗ bọc vải Linen thoáng khí, đệm mút D40 đàn hồi cao.',
      },
      {
        name: 'Sofa góc L Bouclé Sora',
        slug: 'sofa-goc-l-boucle-sora',
        price: 26900000,
        dims: [265, 160, 78],
        weight: 78,
        assembly: true,
        skuCount: 2,
        desc: 'Sofa chữ L bọc vải Bouclé mềm mại, phù hợp phòng khách căn hộ hiện đại.',
      },
    ],
  },
  'ghe-thu-gian': {
    roomType: 'LIVING_ROOM',
    images: ['cat-lounge.jpg', 'cat-sofa.jpg', 'hero-living-room.jpg', 'room-after.jpg'],
    items: [
      {
        name: 'Ghế thư giãn lưng mây Mori',
        slug: 'ghe-thu-gian-lung-may-mori',
        price: 6800000,
        dims: [72, 78, 76],
        weight: 14,
        assembly: false,
        skuCount: 2,
        desc: 'Ghế lounge khung gỗ sồi kết hợp tựa lưng mây đan tự nhiên và nệm ngồi êm ái.',
      },
      {
        name: 'Ghế bành đọc sách Bouclé',
        slug: 'ghe-banh-doc-sach-boucle',
        price: 8200000,
        dims: [78, 82, 75],
        weight: 19,
        assembly: false,
        skuCount: 2,
        desc: 'Dáng ghế ôm lưng thoải mái, chân gỗ thấp tạo điểm nhấn thư giãn cho góc phòng.',
      },
    ],
  },
  'ghe-an': {
    roomType: 'DINING_ROOM',
    images: ['cat-dining.jpg', 'cat-lounge.jpg', 'room-after.jpg', 'hero-living-room.jpg'],
    items: [
      {
        name: 'Ghế ăn Wishbone gỗ tần bì',
        slug: 'ghe-an-wishbone-go-tan-bi',
        price: 2650000,
        dims: [55, 52, 76],
        weight: 6,
        assembly: false,
        skuCount: 2,
        desc: 'Ghế ăn lưng cong thanh thoát, mặt ngồi đan dây giấy bền chắc.',
      },
      {
        name: 'Ghế ăn bọc nệm Linen Koto',
        slug: 'ghe-an-boc-nem-linen-koto',
        price: 2950000,
        dims: [52, 54, 79],
        weight: 7,
        assembly: false,
        skuCount: 2,
        desc: 'Tựa lưng uốn cong theo cột sống, đệm ngồi bọc vải chống thấm nhẹ.',
      },
    ],
  },
  'ghe-lam-viec': {
    roomType: 'HOME_OFFICE',
    images: ['room-after.jpg', 'cat-lounge.jpg', 'cat-dining.jpg', 'room-before.jpg'],
    items: [
      {
        name: 'Ghế xoay công thái học Studio',
        slug: 'ghe-xoay-cong-thai-hoc-studio',
        price: 5600000,
        dims: [64, 62, 96],
        weight: 15,
        assembly: true,
        skuCount: 2,
        desc: 'Ghế làm việc điều chỉnh độ cao và độ ngả lưng, bọc vải dệt thoáng khí.',
      },
      {
        name: 'Ghế làm việc khung gỗ đệm da',
        slug: 'ghe-lam-viec-khung-go-dem-da',
        price: 4900000,
        dims: [58, 56, 84],
        weight: 11,
        assembly: true,
        skuCount: 1,
        desc: 'Thiết kế ấm áp thay thế ghế văn phòng truyền thống cho phòng làm việc tại gia.',
      },
    ],
  },
  'ghe-don': {
    roomType: 'LIVING_ROOM',
    images: ['cat-sofa.jpg', 'cat-lounge.jpg', 'room-after.jpg', 'hero-living-room.jpg'],
    items: [
      {
        name: 'Ghế đôn tròn bọc Bouclé',
        slug: 'ghe-don-tron-boc-boucle',
        price: 1650000,
        dims: [42, 42, 43],
        weight: 5,
        assembly: false,
        skuCount: 2,
        desc: 'Đôn gác chân hoặc ghế phụ nhỏ gọn, dễ di chuyển trong phòng khách và phòng ngủ.',
      },
      {
        name: 'Đôn gỗ sồi nguyên khối Wabi',
        slug: 'don-go-soi-nguyen-khoi-wabi',
        price: 1950000,
        dims: [36, 36, 45],
        weight: 9,
        assembly: false,
        skuCount: 1,
        desc: 'Đôn gỗ tiện tròn giữ nguyên vân gỗ tự nhiên, có thể dùng làm đôn hoặc bàn phụ.',
      },
    ],
  },
  'giuong-ngu-go': {
    roomType: 'BEDROOM',
    images: ['room-after.jpg', 'room-before.jpg', 'hero-living-room.jpg', 'cat-lounge.jpg'],
    items: [
      {
        name: 'Giường ngủ gỗ sồi Nhật Koto 1m8',
        slug: 'giuong-ngu-go-soi-nhat-koto-1m8',
        price: 16800000,
        dims: [215, 190, 92],
        weight: 68,
        assembly: true,
        skuCount: 2,
        desc: 'Giường ngủ gầm thấp kiểu Nhật, khung gỗ sồi chắc chắn không phát tiếng cót két.',
      },
      {
        name: 'Giường gỗ óc chó Nordic 1m6',
        slug: 'giuong-go-oc-cho-nordic-1m6',
        price: 19500000,
        dims: [212, 170, 98],
        weight: 65,
        assembly: true,
        skuCount: 2,
        desc: 'Đầu giường nan dọc thanh lịch, tông gỗ óc chó trầm ấm giúp phòng ngủ thư thái.',
      },
    ],
  },
  'giuong-boc-nem': {
    roomType: 'BEDROOM',
    images: ['room-after.jpg', 'cat-sofa.jpg', 'room-before.jpg', 'hero-living-room.jpg'],
    items: [
      {
        name: 'Giường bọc nệm Linen Sora 1m8',
        slug: 'giuong-boc-nem-linen-sora-1m8',
        price: 17900000,
        dims: [222, 195, 102],
        weight: 72,
        assembly: true,
        skuCount: 2,
        desc: 'Tựa đầu giường bọc nệm dày êm ái khi đọc sách, vỏ bọc tháo rời vệ sinh dễ dàng.',
      },
      {
        name: 'Giường bọc Bouclé dáng thấp',
        slug: 'giuong-boc-boucle-dang-thap',
        price: 18900000,
        dims: [220, 192, 95],
        weight: 70,
        assembly: true,
        skuCount: 1,
        desc: 'Bề mặt vải Bouclé sang trọng, góc cạnh bo tròn an toàn cho gia đình có trẻ nhỏ.',
      },
    ],
  },
  'tu-quan-ao': {
    roomType: 'BEDROOM',
    images: ['room-after.jpg', 'room-before.jpg', 'cat-dining.jpg', 'hero-living-room.jpg'],
    items: [
      {
        name: 'Tủ quần áo 3 cánh lùa gỗ sồi',
        slug: 'tu-quan-ao-3-canh-lua-go-soi',
        price: 21500000,
        dims: [180, 60, 210],
        weight: 95,
        assembly: true,
        skuCount: 2,
        desc: 'Cánh trượt êm ái tiết kiệm diện tích lối đi, chia ngăn treo và ngăn gấp khoa học.',
      },
      {
        name: 'Tủ quần áo 2 cánh mây đan Mori',
        slug: 'tu-quan-ao-2-canh-may-dan-mori',
        price: 15900000,
        dims: [120, 58, 200],
        weight: 74,
        assembly: true,
        skuCount: 2,
        desc: 'Cánh tủ phối mây đan tự nhiên giúp lưu thông không khí, chống ẩm mốc quần áo.',
      },
    ],
  },
  'tu-dau-giuong': {
    roomType: 'BEDROOM',
    images: ['room-after.jpg', 'cat-lighting.jpg', 'room-before.jpg', 'cat-lounge.jpg'],
    items: [
      {
        name: 'Tab đầu giường 2 ngăn kéo Koto',
        slug: 'tab-dau-giuong-2-ngan-keo-koto',
        price: 3400000,
        dims: [48, 40, 52],
        weight: 13,
        assembly: false,
        skuCount: 2,
        desc: 'Tủ đầu giường ray giảm chấn đóng mở êm ái, kích thước vừa vặn mọi phòng ngủ.',
      },
      {
        name: 'Tủ đầu giường chân cao Bắc Âu',
        slug: 'tu-dau-giuong-chan-cao-bac-au',
        price: 3100000,
        dims: [45, 38, 55],
        weight: 11,
        assembly: true,
        skuCount: 1,
        desc: 'Thiết kế chân cao thoáng gầm, tiện lợi cho robot hút bụi làm sạch.',
      },
    ],
  },
  'tu-giay': {
    roomType: 'LIVING_ROOM',
    images: ['room-after.jpg', 'hero-living-room.jpg', 'room-before.jpg', 'cat-dining.jpg'],
    items: [
      {
        name: 'Tủ giày thông minh 3 tầng lật',
        slug: 'tu-giay-thong-minh-3-tang-lat',
        price: 4600000,
        dims: [90, 26, 118],
        weight: 26,
        assembly: true,
        skuCount: 2,
        desc: 'Độ sâu mỏng chỉ 26cm tối ưu cho hành lang cửa ra vào, sức chứa 18–24 đôi giày.',
      },
      {
        name: 'Tủ giày kết hợp ghế ngồi xỏ giày',
        slug: 'tu-giay-ket-hop-ghe-ngoi',
        price: 5300000,
        dims: [105, 36, 52],
        weight: 24,
        assembly: true,
        skuCount: 1,
        desc: 'Thiết kế 2 trong 1 kèm đệm ngồi êm ái khi mang giày trước khi ra ngoài.',
      },
    ],
  },
  'tu-trang-tri': {
    roomType: 'LIVING_ROOM',
    images: ['hero-living-room.jpg', 'room-after.jpg', 'cat-dining.jpg', 'cat-lounge.jpg'],
    items: [
      {
        name: 'Tủ console trưng bày cánh kính sọc',
        slug: 'tu-console-trung-bay-canh-kinh-soc',
        price: 11200000,
        dims: [140, 42, 82],
        weight: 41,
        assembly: true,
        skuCount: 2,
        desc: 'Cánh kính sọc mờ nghệ thuật giúp cất giữ đồ gọn gàng mà vẫn thoáng nhẹ không gian.',
      },
      {
        name: 'Tủ rượu & đồ decor gỗ óc chó',
        slug: 'tu-ruou-va-do-decor-go-oc-cho',
        price: 13800000,
        dims: [110, 44, 135],
        weight: 52,
        assembly: true,
        skuCount: 1,
        desc: 'Tủ đứng đa năng cho phòng khách hoặc phòng ăn, bố trí khay ly và kệ trưng bày.',
      },
    ],
  },
  'ke-tivi': {
    roomType: 'LIVING_ROOM',
    images: ['hero-living-room.jpg', 'cat-sofa.jpg', 'room-after.jpg', 'room-before.jpg'],
    items: [
      {
        name: 'Kệ tivi gỗ sồi 2m Koto',
        slug: 'ke-tivi-go-soi-2m-koto',
        price: 8900000,
        dims: [200, 42, 50],
        weight: 38,
        assembly: true,
        skuCount: 2,
        desc: 'Phù hợp tivi từ 55 đến 75 inch, có lỗ luồn dây giấu gọn phía sau.',
      },
      {
        name: 'Kệ tivi tối giản chân thon Sora',
        slug: 'ke-tivi-toi-gian-chan-thon-sora',
        price: 7400000,
        dims: [160, 40, 48],
        weight: 31,
        assembly: true,
        skuCount: 2,
        desc: 'Tỷ lệ thanh thoát cho phòng khách chung cư, kết hợp hộc mở đặt đầu thu.',
      },
    ],
  },
  'ke-sach': {
    roomType: 'HOME_OFFICE',
    images: ['room-after.jpg', 'cat-dining.jpg', 'room-before.jpg', 'hero-living-room.jpg'],
    items: [
      {
        name: 'Kệ sách 5 tầng khung gỗ sồi',
        slug: 'ke-sach-5-tang-khung-go-soi',
        price: 6900000,
        dims: [90, 35, 180],
        weight: 29,
        assembly: true,
        skuCount: 2,
        desc: 'Kệ đứng 5 tầng chịu lực tốt cho sách khổ lớn và đồ gốm trang trí.',
      },
      {
        name: 'Kệ sách bậc thang Nordic',
        slug: 'ke-sach-bac-thang-nordic',
        price: 5400000,
        dims: [110, 34, 150],
        weight: 23,
        assembly: true,
        skuCount: 1,
        desc: 'Kiểu dáng bậc thang mở giúp ánh sáng xuyên qua, làm vách ngăn nhẹ rất đẹp.',
      },
    ],
  },
  'ke-trang-tri': {
    roomType: 'LIVING_ROOM',
    images: ['hero-living-room.jpg', 'room-after.jpg', 'cat-lighting.jpg', 'cat-lounge.jpg'],
    items: [
      {
        name: 'Kệ góc tường 4 tầng Wabi',
        slug: 'ke-goc-tuong-4-tang-wabi',
        price: 3200000,
        dims: [45, 45, 145],
        weight: 12,
        assembly: true,
        skuCount: 2,
        desc: 'Tận dụng góc tường trống để đặt cây xanh, sách và khung ảnh kỷ niệm.',
      },
      {
        name: 'Kệ treo tường gỗ tần bì (Đặt theo kích thước)',
        slug: 'ke-treo-tuong-go-tan-bi-custom',
        price: 1850000,
        dims: [100, 22, 18],
        weight: 6,
        assembly: true,
        skuCount: 0, // Mẫu đặt đóng theo kích thước riêng -> chưa gán SKU cố định (DRAFT)
        desc: 'Mẫu kệ treo tường đặt cắt theo chiều dài thực tế của mảng tường nhà bạn.',
      },
    ],
  },
  'guong-dung': {
    roomType: 'BEDROOM',
    images: ['room-after.jpg', 'hero-living-room.jpg', 'room-before.jpg', 'cat-lounge.jpg'],
    items: [
      {
        name: 'Gương đứng toàn thân vòm gỗ sồi',
        slug: 'guong-dung-toan-than-vom-go-soi',
        price: 3850000,
        dims: [65, 5, 170],
        weight: 16,
        assembly: false,
        skuCount: 2,
        desc: 'Gương soi toàn thân khung vòm mềm mại, có chân chống gập hoặc tựa tường.',
      },
      {
        name: 'Gương đứng khung chữ nhật Minimal',
        slug: 'guong-dung-khung-chu-nhat-minimal',
        price: 3450000,
        dims: [60, 4, 165],
        weight: 15,
        assembly: false,
        skuCount: 1,
        desc: 'Phôi gương Bỉ 5mm cho hình ảnh trung thực, không méo hình.',
      },
    ],
  },
  'guong-treo-tuong': {
    roomType: 'DECOR',
    images: ['room-after.jpg', 'cat-lighting.jpg', 'hero-living-room.jpg', 'room-before.jpg'],
    items: [
      {
        name: 'Gương tròn treo tường dây da',
        slug: 'guong-tron-treo-tuong-day-da',
        price: 1950000,
        dims: [60, 3, 60],
        weight: 6,
        assembly: false,
        skuCount: 1,
        desc: 'Gương tròn đường kính 60cm viền gỗ sồi kèm dây treo da bò tạo điểm nhấn.',
      },
      {
        name: 'Gương lượn sóng thiết kế riêng',
        slug: 'guong-luon-song-thiet-ke-rieng',
        price: 2600000,
        dims: [70, 3, 120],
        weight: 9,
        assembly: false,
        skuCount: 0, // Hàng đặt cắt theo mẫu riêng -> chưa có SKU chuẩn (DRAFT)
        desc: 'Gương nghệ thuật bo lượn sóng, sản xuất theo đơn đặt hàng riêng.',
      },
    ],
  },
  'den-san': {
    roomType: 'LIVING_ROOM',
    images: ['cat-lighting.jpg', 'hero-living-room.jpg', 'cat-lounge.jpg', 'room-after.jpg'],
    items: [
      {
        name: 'Đèn sàn chao vải Linen thân gỗ',
        slug: 'den-san-chao-vai-linen-than-go',
        price: 3900000,
        dims: [45, 45, 162],
        weight: 7,
        assembly: true,
        skuCount: 2,
        desc: 'Ánh sáng vàng dịu 3000K lan tỏa qua chao vải Linen, phù hợp đặt cạnh sofa.',
      },
      {
        name: 'Đèn sàn cần câu Minimalist',
        slug: 'den-san-can-cau-minimalist',
        price: 4400000,
        dims: [52, 35, 175],
        weight: 9,
        assembly: true,
        skuCount: 1,
        desc: 'Thân đèn thanh mảnh uốn cong vươn nhẹ, đế đá tự nhiên vững chắc.',
      },
    ],
  },
  'den-ban': {
    roomType: 'DECOR',
    images: ['cat-lighting.jpg', 'room-after.jpg', 'cat-lounge.jpg', 'hero-living-room.jpg'],
    items: [
      {
        name: 'Đèn bàn gốm Wabi-Sabi',
        slug: 'den-ban-gom-wabi-sabi',
        price: 1750000,
        dims: [28, 28, 42],
        weight: 3.2,
        assembly: false,
        skuCount: 2,
        desc: 'Chân đèn gốm thủ công bề mặt mộc kết hợp chao vải thô ấm áp.',
      },
      {
        name: 'Đèn ngủ nấm thủy tinh Opal',
        slug: 'den-ngu-nam-thuy-tinh-opal',
        price: 1550000,
        dims: [24, 24, 34],
        weight: 2.5,
        assembly: false,
        skuCount: 1,
        desc: 'Chao thủy tinh thổi mờ cho ánh sáng đều dịu mắt trên tab đầu giường.',
      },
    ],
  },
};

async function ensureSeedMediaAssets(pool) {
  const cloudinary = getCloudinary();
  const mediaByFilename = new Map();

  for (const filename of SEED_IMAGE_FILES) {
    const filePath = path.join(PUBLIC_IMAGES_DIR, filename);
    const buffer = await fs.readFile(filePath);
    const sha256 = crypto.createHash('sha256').update(buffer).digest('hex');

    const [existing] = await pool.query(
      "SELECT id, public_id, version FROM media_assets WHERE sha256 = ? AND status = 'ACTIVE' LIMIT 1",
      [sha256]
    );

    if (existing.length > 0) {
      mediaByFilename.set(filename, existing[0].id);
      continue;
    }

    const uploaded = await new Promise((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        {
          folder: 'furni-studio/seed',
          resource_type: 'image',
        },
        (err, result) => {
          if (err) reject(err);
          else resolve(result);
        }
      );
      stream.end(buffer);
    });

    const [ins] = await pool.query(
      `INSERT INTO media_assets
       (owner_user_id, public_id, asset_id, version, delivery_type, purpose, mime_type, width, height, bytes, sha256, status)
       VALUES (NULL, ?, ?, ?, ?, 'PRODUCT_IMAGE', ?, ?, ?, ?, ?, 'ACTIVE')
       ON DUPLICATE KEY UPDATE id = LAST_INSERT_ID(id), status = 'ACTIVE'`,
      [
        uploaded.public_id,
        uploaded.asset_id,
        String(uploaded.version),
        uploaded.type || 'upload',
        `image/${uploaded.format || 'jpeg'}`,
        uploaded.width || 1200,
        uploaded.height || 900,
        uploaded.bytes || buffer.length,
        sha256,
      ]
    );
    mediaByFilename.set(filename, ins.insertId);
  }

  return mediaByFilename;
}

function buildSkuCode(slug, index) {
  const prefix = slug
    .split('-')
    .map((part) => part.slice(0, 3).toUpperCase())
    .join('')
    .slice(0, 12);
  return `FS-${prefix}-${String(index + 1).padStart(2, '0')}`;
}

async function seedProducts() {
  const pool = getPool();

  const [categories] = await pool.query('SELECT id, slug, name FROM categories WHERE parent_id IS NOT NULL');
  if (categories.length === 0) {
    throw new Error('Chưa có danh mục con. Hãy chạy `npm run seed:catalog` trước.');
  }

  const [brands] = await pool.query('SELECT id, name FROM brands ORDER BY id');
  const [styles] = await pool.query('SELECT id, name FROM styles ORDER BY id');
  const [colors] = await pool.query('SELECT id, name FROM colors ORDER BY id');
  const [materials] = await pool.query('SELECT id, name FROM materials ORDER BY id');

  if (!brands.length || !styles.length || !colors.length || !materials.length) {
    throw new Error('Thiếu dữ liệu brands/styles/colors/materials. Hãy chạy `npm run seed:catalog` trước.');
  }

  logger.info('Preparing Cloudinary media assets from client/public/images...');
  const mediaByFilename = await ensureSeedMediaAssets(pool);

  let createdProducts = 0;
  let createdVariants = 0;
  let noSkuProducts = 0;

  for (let cIdx = 0; cIdx < categories.length; cIdx += 1) {
    const cat = categories[cIdx];
    const preset = CATEGORY_PRODUCTS[cat.slug] || {
      roomType: 'LIVING_ROOM',
      images: ['hero-living-room.jpg', 'room-after.jpg', 'cat-sofa.jpg', 'cat-lounge.jpg'],
      items: [
        {
          name: `${cat.name} mẫu tiêu chuẩn`,
          slug: `${cat.slug}-mau-tieu-chuan`,
          price: 4500000,
          dims: [100, 50, 75],
          weight: 16,
          assembly: true,
          skuCount: 2,
          desc: `Sản phẩm ${cat.name} thiết kế tối giản theo tiêu chuẩn FURNI STUDIO.`,
        },
        {
          name: `${cat.name} mẫu đặc biệt`,
          slug: `${cat.slug}-mau-dac-biet`,
          price: 5500000,
          dims: [110, 55, 75],
          weight: 18,
          assembly: false,
          skuCount: 1,
          desc: `Phiên bản hoàn thiện tinh xảo thuộc danh mục ${cat.name}.`,
        },
      ],
    };

    for (let pIdx = 0; pIdx < preset.items.length; pIdx += 1) {
      const item = preset.items[pIdx];
      const brandId = brands[(cIdx + pIdx) % brands.length].id;
      const styleId = styles[(cIdx + pIdx) % styles.length].id;
      const targetStatus = item.skuCount > 0 ? 'ACTIVE' : 'DRAFT';

      const [existingProd] = await pool.query('SELECT id FROM products WHERE slug = ? LIMIT 1', [item.slug]);
      let productId;

      if (existingProd.length > 0) {
        productId = existingProd[0].id;
      } else {
        const [prodRes] = await pool.query(
          `INSERT INTO products
           (category_id, brand_id, name, slug, description, room_type, warranty_months, assembly_required, status)
           VALUES (?, ?, ?, ?, ?, ?, 24, ?, ?)`,
          [
            cat.id,
            brandId,
            item.name,
            item.slug,
            `${item.desc} Bảo hành chính hãng 24 tháng tại FURNI STUDIO.`,
            preset.roomType,
            Boolean(item.assembly),
            targetStatus,
          ]
        );
        productId = prodRes.insertId;
        createdProducts += 1;
      }

      await pool.query('INSERT IGNORE INTO product_styles (product_id, style_id) VALUES (?, ?)', [productId, styleId]);

      // Đảm bảo mỗi sản phẩm có ít nhất 4 ảnh
      const [existingImages] = await pool.query('SELECT COUNT(*) AS cnt FROM product_images WHERE product_id = ?', [
        productId,
      ]);
      if (Number(existingImages[0].cnt) < 4) {
        const orderedImages = [...preset.images];
        // Xoay nhẹ thứ tự ảnh cho sản phẩm thứ 2 trong danh mục để thumbnail khác nhau
        if (pIdx % 2 === 1) {
          orderedImages.push(orderedImages.shift());
        }
        // Đảm bảo đủ ít nhất 4 ảnh
        for (const fallback of SEED_IMAGE_FILES) {
          if (orderedImages.length >= 4) break;
          if (!orderedImages.includes(fallback)) orderedImages.push(fallback);
        }

        await pool.query('DELETE FROM product_images WHERE product_id = ?', [productId]);
        for (let i = 0; i < orderedImages.length; i += 1) {
          const mediaId = mediaByFilename.get(orderedImages[i]);
          if (!mediaId) continue;
          await pool.query(
            'INSERT INTO product_images (product_id, variant_id, media_id, is_primary, sort_order) VALUES (?, NULL, ?, ?, ?)',
            [productId, mediaId, i === 0, i]
          );
        }
      }

      // Tạo SKU variants tùy theo loại (skuCount = 0 -> không tạo SKU, giữ DRAFT)
      if (item.skuCount === 0) {
        noSkuProducts += 1;
        continue;
      }

      for (let vIdx = 0; vIdx < item.skuCount; vIdx += 1) {
        const sku = buildSkuCode(item.slug, vIdx);
        const colorId = colors[(cIdx + pIdx + vIdx) % colors.length].id;
        const materialId = materials[(cIdx + vIdx) % materials.length].id;
        const variantPrice = item.price + vIdx * 350000;
        const [len, wid, hei] = item.dims;

        const [existingVar] = await pool.query('SELECT id FROM product_variants WHERE sku = ? LIMIT 1', [sku]);
        let variantId;
        if (existingVar.length > 0) {
          variantId = existingVar[0].id;
        } else {
          const [varRes] = await pool.query(
            `INSERT INTO product_variants
             (product_id, sku, color_id, material_id, length_cm, width_cm, height_cm, weight_kg, selling_price, status)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE')`,
            [productId, sku, colorId, materialId, len, wid, hei, item.weight, variantPrice]
          );
          variantId = varRes.insertId;
          createdVariants += 1;
        }

        const avgCost = Math.round(variantPrice * 0.65);
        await pool.query(
          `INSERT INTO inventories (variant_id, on_hand, reserved, avg_unit_cost, low_stock_threshold)
           VALUES (?, 15, 0, ?, 5)
           ON DUPLICATE KEY UPDATE variant_id = variant_id`,
          [variantId, avgCost]
        );
      }
    }
  }

  logger.info('Seeded sample products successfully', {
    categoriesProcessed: categories.length,
    createdProducts,
    createdVariants,
    noSkuProducts,
  });
}

seedProducts()
  .then(async () => {
    await closePool();
    process.exit(0);
  })
  .catch(async (err) => {
    logger.error('Seed products failed', { error: err.message });
    await closePool();
    process.exit(1);
  });
