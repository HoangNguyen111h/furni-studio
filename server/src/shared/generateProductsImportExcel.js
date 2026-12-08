import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ExcelJS from 'exceljs';
import { IMPORT_COLUMNS, parseImportRows, readImportRows } from '../modules/catalog/catalog.import.js';

// Script tiện ích tạo file Excel mẫu (furni-products-import.xlsx) và kiểm tra chéo qua parser import
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUTPUT_PATH = path.resolve(__dirname, '../../../furni-products-import.xlsx');

function buildDetailedDescription(prod, cat) {
  return [
    `${prod.name} mang ngôn ngữ thiết kế Japandi & Bắc Âu tối giản, cân bằng giữa đường nét thanh thoát và công năng sử dụng hằng ngày.`,
    prod.detail,
    `Kết cấu hoàn thiện tỉ mỉ với bề mặt xử lý chống ẩm nhẹ, dễ lau chùi bằng khăn mềm; phù hợp bố trí tại ${cat.spaceLabel} hoặc các không gian sống hiện đại ưa chuộng sự ấm áp, gọn gàng.`,
  ].join('\n');
}

const CATALOG_SPECS = [
  {
    categoryId: 'ban-tra',
    roomType: 'LIVING_ROOM',
    spaceLabel: 'phòng khách căn hộ và nhà phố',
    assembly: 'FALSE',
    warranty: 24,
    products: [
      {
        slug: 'ban-tra-koto-tron',
        name: 'Bàn Trà Tròn Koto',
        detail: 'Mặt bàn tròn bo cạnh mềm mại giúp hạn chế va chạm trong gia đình có trẻ nhỏ, kết hợp hệ chân trụ gỗ tự nhiên phân bổ lực đều và giữ độ ổn định cao.',
        l: 80, w: 80, h: 38, price: 4200000, mat1: 'Gỗ sồi trắng (White Oak)', mat2: 'Gỗ óc chó (Walnut)',
      },
      {
        slug: 'ban-tra-sora-da-travertine',
        name: 'Bàn Trà Đá Travertine Sora',
        detail: 'Mặt đá Travertine với hệ vân lỗ tự nhiên độc bản được phủ lớp bảo vệ chống ố, đặt trên khung gỗ chắc chắn tạo điểm nhấn sang trọng cho khu vực tiếp khách.',
        l: 110, w: 60, h: 35, price: 6800000, mat1: 'Đá Travertine', mat2: 'Gỗ tần bì (Ash)',
      },
      {
        slug: 'ban-tra-mori-hai-tang',
        name: 'Bàn Trà Hai Tầng Mori',
        detail: 'Thiết kế hai tầng thông minh mở rộng không gian lưu trữ sách, tạp chí và khay trà ở tầng dưới, giữ mặt bàn trên luôn thông thoáng và ngăn nắp.',
        l: 120, w: 60, h: 42, price: 5100000, mat1: 'Gỗ tần bì (Ash)', mat2: 'Gỗ sồi trắng (White Oak)',
      },
    ],
  },
  {
    categoryId: 'ban-an',
    roomType: 'DINING_ROOM',
    spaceLabel: 'phòng ăn gia đình ấm cúng',
    assembly: 'TRUE',
    warranty: 36,
    products: [
      {
        slug: 'ban-an-nori-4-cho',
        name: 'Bàn Ăn Gỗ Sồi Nori 4 Chỗ',
        detail: 'Kích thước chuẩn 140×80cm thoải mái cho 4 người dùng bữa, mặt bàn ghép thanh chọn lọc giữ trọn vân gỗ tự nhiên và chân vát nhẹ tạo khoảng để chân rộng rãi.',
        l: 140, w: 80, h: 75, price: 8900000, mat1: 'Gỗ sồi trắng (White Oak)', mat2: 'Gỗ tần bì (Ash)',
      },
      {
        slug: 'ban-an-akita-6-cho',
        name: 'Bàn Ăn Akita 6 Chỗ',
        detail: 'Mặt bàn lớn dài 180cm vát cạnh 45 độ thanh mảnh nhưng khung yếm và chân gỗ nguyên khối cực kỳ vững chãi, lý tưởng cho những bữa tiệc sum họp gia đình.',
        l: 180, w: 90, h: 75, price: 12900000, mat1: 'Gỗ óc chó (Walnut)', mat2: 'Gỗ sồi trắng (White Oak)',
      },
      {
        slug: 'ban-an-tron-haru',
        name: 'Bàn Ăn Tròn Haru',
        detail: 'Thiết kế mặt tròn đường kính 120cm giúp mọi thành viên dễ dàng trò chuyện và dùng món, chân trụ chữ thập đặt tâm tối ưu chỗ ngồi xung quanh.',
        l: 120, w: 120, h: 75, price: 9600000, mat1: 'Gỗ tần bì (Ash)', mat2: 'Gỗ óc chó (Walnut)',
      },
    ],
  },
  {
    categoryId: 'ban-lam-viec',
    roomType: 'HOME_OFFICE',
    spaceLabel: 'phòng làm việc tại nhà hoặc studio sáng tạo',
    assembly: 'TRUE',
    warranty: 24,
    products: [
      {
        slug: 'ban-lam-viec-tada-toi-gian',
        name: 'Bàn Làm Việc Tối Giản Tada',
        detail: 'Tích hợp khe luồn dây điện phía sau cùng hai ngăn kéo phẳng ẩn dưới mặt bàn để cất laptop, sổ tay và phụ kiện, duy trì góc làm việc tập trung.',
        l: 120, w: 60, h: 75, price: 4800000, mat1: 'Gỗ sồi trắng (White Oak)', mat2: 'Gỗ tần bì (Ash)',
      },
      {
        slug: 'ban-lam-viec-ren-goc-rong',
        name: 'Bàn Làm Việc Mặt Rộng Ren',
        detail: 'Chiều sâu 70cm và chiều dài 140cm đáp ứng tốt nhu cầu đặt hai màn hình lớn, kết cấu mộng gỗ gia cố thanh giằng giúp mặt bàn không rung lắc khi gõ phím.',
        l: 140, w: 70, h: 75, price: 6200000, mat1: 'Gỗ óc chó (Walnut)', mat2: 'Gỗ sồi trắng (White Oak)',
      },
      {
        slug: 'ban-lam-viec-yumi-compact',
        name: 'Bàn Làm Việc Compact Yumi',
        detail: 'Tỷ lệ nhỏ gọn 100×55cm dễ bố trí cạnh cửa sổ phòng ngủ, đi kèm gờ chắn nhỏ và khay chia đồ tiện lợi cho học tập và làm việc hằng ngày.',
        l: 100, w: 55, h: 75, price: 3700000, mat1: 'Gỗ tần bì (Ash)', mat2: 'Gỗ sồi trắng (White Oak)',
      },
    ],
  },
  {
    categoryId: 'ban-goc',
    roomType: 'LIVING_ROOM',
    spaceLabel: 'góc sofa phòng khách hoặc đầu giường',
    assembly: 'FALSE',
    warranty: 12,
    products: [
      {
        slug: 'ban-goc-sofa-umi',
        name: 'Bàn Góc Sofa Umi',
        detail: 'Mặt bàn có gờ nâng nhẹ giúp tách trà, ly nước hay đồng hồ không bị trượt rơi, trọng lượng gọn nhẹ để bạn linh hoạt di chuyển theo vị trí ngồi.',
        l: 45, w: 45, h: 55, price: 1950000, mat1: 'Gỗ sồi trắng (White Oak)', mat2: 'Gỗ óc chó (Walnut)',
      },
      {
        slug: 'ban-phu-da-travertine-kei',
        name: 'Bàn Phụ Đá Kei',
        detail: 'Mặt đá Travertine tròn kết hợp chân trụ tiện tạo khối điêu khắc tinh gọn, vừa làm bàn để đèn vừa đóng vai trò điểm nhấn trang trí.',
        l: 40, w: 40, h: 52, price: 2800000, mat1: 'Đá Travertine', mat2: 'Gỗ tần bì (Ash)',
      },
      {
        slug: 'ban-ke-chuu-c-ao',
        name: 'Bàn Phụ Chữ C Ao',
        detail: 'Phần chân chữ C mảnh cho phép trượt gọn dưới gầm sofa hoặc giường, đưa mặt bàn đến sát tầm tay khi đọc sách, uống cà phê hoặc dùng laptop.',
        l: 48, w: 35, h: 60, price: 2250000, mat1: 'Gỗ tần bì (Ash)', mat2: 'Gỗ sồi trắng (White Oak)',
      },
    ],
  },
  {
    categoryId: 'ghe-sofa',
    roomType: 'LIVING_ROOM',
    spaceLabel: 'trung tâm phòng khách gia đình',
    assembly: 'TRUE',
    warranty: 60,
    products: [
      {
        slug: 'sofa-koto-3-cho-linen',
        name: 'Sofa Koto 3 Chỗ Vải Linen',
        detail: 'Khung gỗ tự nhiên kết hợp lò xo đàn hồi và đệm mút đa tầng bọc vải Linen thoáng khí; vỏ đệm có khóa kéo tháo giặt dễ dàng.',
        l: 210, w: 88, h: 78, price: 18500000, mat1: 'Vải Linen tự nhiên', mat2: 'Vải Bouclé',
      },
      {
        slug: 'sofa-sora-boucle-2-cho',
        name: 'Sofa Sora 2 Chỗ Bouclé',
        detail: 'Dáng bo cong mềm mại cùng chất vải Bouclé xù nhẹ mang lại cảm giác êm ái và ấm áp, kích thước 165cm tối ưu cho phòng khách chung cư.',
        l: 165, w: 84, h: 76, price: 14900000, mat1: 'Vải Bouclé', mat2: 'Vải Linen tự nhiên',
      },
      {
        slug: 'sofa-goc-l-mori-da-bo',
        name: 'Sofa Chữ L Mori Da Bò',
        detail: 'Thiết kế góc chữ L rộng rãi cho 4–5 người thư giãn cùng lúc, bọc da bò thật mềm mịn, bền bỉ và giữ form tốt sau thời gian dài sử dụng.',
        l: 255, w: 160, h: 80, price: 32500000, mat1: 'Da bò thật', mat2: 'Vải Linen tự nhiên',
      },
    ],
  },
  {
    categoryId: 'ghe-thu-gian',
    roomType: 'LIVING_ROOM',
    spaceLabel: 'góc đọc sách phòng khách hoặc ban công có mái che',
    assembly: 'FALSE',
    warranty: 36,
    products: [
      {
        slug: 'ghe-thu-gian-hina-may-dan',
        name: 'Ghế Thư Giãn Hina Mây Đan',
        detail: 'Lưng tựa đan mây tự nhiên thoáng mát trong khí hậu nhiệt đới, kết hợp độ ngả lưng công thái học và tay vịn gỗ bo tròn thoải mái.',
        l: 72, w: 78, h: 76, price: 6900000, mat1: 'Mây đan tự nhiên', mat2: 'Gỗ sồi trắng (White Oak)',
      },
      {
        slug: 'ghe-banh-boucle-noa',
        name: 'Ghế Bành Bouclé Noa',
        detail: 'Lòng ghế sâu ôm trọn cơ thể với lớp đệm mút mật độ cao bọc vải Bouclé mềm mại, tạo góc nghỉ ngơi thư thái cuối ngày.',
        l: 76, w: 80, h: 74, price: 7800000, mat1: 'Vải Bouclé', mat2: 'Vải Linen tự nhiên',
      },
      {
        slug: 'ghe-thu-gian-da-bo-zen',
        name: 'Ghế Thư Giãn Da Bò Zen',
        detail: 'Ghế lounge dáng thấp phối khung gỗ tự nhiên và đệm da bò thật, mang lại vẻ đẹp trầm tĩnh cùng độ nâng đỡ êm ái cho vai và lưng.',
        l: 75, w: 82, h: 72, price: 11200000, mat1: 'Da bò thật', mat2: 'Gỗ óc chó (Walnut)',
      },
    ],
  },
  {
    categoryId: 'ghe-an',
    roomType: 'DINING_ROOM',
    spaceLabel: 'không gian phòng ăn hoặc bàn trà nhỏ',
    assembly: 'FALSE',
    warranty: 24,
    products: [
      {
        slug: 'ghe-an-hiro-tua-cong',
        name: 'Ghế Ăn Hiro Tựa Cong',
        detail: 'Phần tựa lưng uốn cong theo đường cong cột sống giúp ngồi lâu không mỏi, trọng lượng nhẹ dễ kéo ra vào và xếp gọn dưới gầm bàn.',
        l: 50, w: 52, h: 78, price: 2450000, mat1: 'Gỗ sồi trắng (White Oak)', mat2: 'Gỗ tần bì (Ash)',
      },
      {
        slug: 'ghe-an-may-dan-sachi',
        name: 'Ghế Ăn Mây Đan Sachi',
        detail: 'Mặt tựa lưng đan mây mắt cáo thủ công tạo độ đàn hồi nhẹ và thông thoáng, kết hợp khung gỗ tự nhiên mang hơi thở mộc mạc.',
        l: 52, w: 50, h: 80, price: 2950000, mat1: 'Mây đan tự nhiên', mat2: 'Gỗ tần bì (Ash)',
      },
      {
        slug: 'ghe-an-nem-linen-kenji',
        name: 'Ghế Ăn Nệm Linen Kenji',
        detail: 'Đệm ngồi bọc vải Linen dày dặn kết hợp tay vịn ngắn tạo tư thế ngồi thư thả trong những bữa tối kéo dài.',
        l: 55, w: 53, h: 77, price: 3150000, mat1: 'Vải Linen tự nhiên', mat2: 'Gỗ óc chó (Walnut)',
      },
    ],
  },
  {
    categoryId: 'ghe-lam-viec',
    roomType: 'HOME_OFFICE',
    spaceLabel: 'góc làm việc tại nhà hoặc văn phòng điều hành',
    assembly: 'TRUE',
    warranty: 24,
    products: [
      {
        slug: 'ghe-lam-viec-ergo-linen',
        name: 'Ghế Làm Việc Linen Ergo',
        detail: 'Bọc vải Linen trung tính thay cho nhựa lưới công nghiệp, hỗ trợ nâng hạ chiều cao linh hoạt và xoay 360 độ êm ái.',
        l: 62, w: 60, h: 88, price: 4600000, mat1: 'Vải Linen tự nhiên', mat2: 'Gỗ tần bì (Ash)',
      },
      {
        slug: 'ghe-lam-viec-da-studio',
        name: 'Ghế Làm Việc Da Studio',
        detail: 'Tựa lưng cao bọc da bò thật giúp nâng đỡ vùng thắt lưng và vai gáy, chân sao hợp kim chắc chắn kèm bánh xe chống trầy sàn gỗ.',
        l: 64, w: 64, h: 95, price: 6500000, mat1: 'Da bò thật', mat2: 'Gỗ óc chó (Walnut)',
      },
      {
        slug: 'ghe-lam-viec-go-oka',
        name: 'Ghế Làm Việc Gỗ Tựa Oka',
        detail: 'Thiết kế chân gỗ cố định không bánh xe dành cho ai yêu thích sự tĩnh tại, đệm ngồi êm phù hợp làm việc 4–6 giờ mỗi ngày.',
        l: 56, w: 56, h: 80, price: 3800000, mat1: 'Gỗ sồi trắng (White Oak)', mat2: 'Vải Bouclé',
      },
    ],
  },
  {
    categoryId: 'ghe-don',
    roomType: 'ENTRYWAY',
    spaceLabel: 'tiền sảnh, bàn trang điểm hoặc phòng khách',
    assembly: 'FALSE',
    warranty: 12,
    products: [
      {
        slug: 'ghe-don-tron-boucle-momo',
        name: 'Ghế Đôn Tròn Bouclé Momo',
        detail: 'Khối trụ tròn bọc vải Bouclé mềm mại vừa làm ghế ngồi phụ khi có khách vừa làm đôn gác chân thư giãn cạnh sofa.',
        l: 38, w: 38, h: 44, price: 1450000, mat1: 'Vải Bouclé', mat2: 'Vải Linen tự nhiên',
      },
      {
        slug: 'ghe-don-go-nhat-kuro',
        name: 'Ghế Đôn Gỗ Kuro',
        detail: 'Mặt ghế hơi lõm nhẹ ôm theo dáng ngồi, kết cấu mộng gỗ chắc khỏe có thể tận dụng làm đôn đặt chậu cây hoặc sách.',
        l: 36, w: 36, h: 45, price: 1250000, mat1: 'Gỗ sồi trắng (White Oak)', mat2: 'Gỗ óc chó (Walnut)',
      },
      {
        slug: 'ghe-bang-dai-loi-vao-genkan',
        name: 'Ghế Băng Lối Vào Genkan',
        detail: 'Ghế băng dài 110cm đặt tại sảnh vào nhà giúp ngồi mang giày thoải mái, tầng nan gỗ bên dưới để gọn 4–5 đôi giày thường dùng.',
        l: 110, w: 36, h: 45, price: 3400000, mat1: 'Gỗ tần bì (Ash)', mat2: 'Mây đan tự nhiên',
      },
    ],
  },
  {
    categoryId: 'giuong-ngu-go',
    roomType: 'BEDROOM',
    spaceLabel: 'phòng ngủ master hoặc phòng ngủ phụ',
    assembly: 'TRUE',
    warranty: 60,
    products: [
      {
        slug: 'giuong-go-soi-koto-1m6',
        name: 'Giường Ngủ Gỗ Sồi Koto 1m6',
        detail: 'Kích thước lọt lòng 160×200cm chuẩn Queen với đầu giường nghiêng 10 độ hỗ trợ tựa lưng đọc sách, giát giường nan gỗ chịu lực êm không kêu.',
        l: 212, w: 168, h: 92, price: 14800000, mat1: 'Gỗ sồi trắng (White Oak)', mat2: 'Gỗ tần bì (Ash)',
      },
      {
        slug: 'giuong-go-nhat-tatami-1m8',
        name: 'Giường Ngủ Dáng Thấp Tatami 1m8',
        detail: 'Thiết kế hạ thấp trọng tâm kiểu Nhật giúp trần phòng ngủ trông cao thoáng hơn, thành giường rộng tạo cảm giác an toàn và vững chãi.',
        l: 216, w: 188, h: 78, price: 17500000, mat1: 'Gỗ óc chó (Walnut)', mat2: 'Gỗ sồi trắng (White Oak)',
      },
      {
        slug: 'giuong-go-tan-bi-hanko-1m6',
        name: 'Giường Gỗ Tần Bì Hanko 1m6',
        detail: 'Khung giường thanh mảnh gầm cao 18cm giúp robot hút bụi dễ dàng vệ sinh bên dưới, vân gỗ tần bì sáng làm dịu không gian nghỉ ngơi.',
        l: 210, w: 166, h: 95, price: 13200000, mat1: 'Gỗ tần bì (Ash)', mat2: 'Gỗ sồi trắng (White Oak)',
      },
    ],
  },
  {
    categoryId: 'giuong-boc-nem',
    roomType: 'BEDROOM',
    spaceLabel: 'phòng ngủ hiện đại ưu tiên sự êm ái',
    assembly: 'TRUE',
    warranty: 60,
    products: [
      {
        slug: 'giuong-boc-linen-sora-1m6',
        name: 'Giường Bọc Vải Linen Sora 1m6',
        detail: 'Toàn bộ thành giường và đầu giường được bọc đệm mút êm ái tránh va đập góc cạnh, chất vải Linen thoáng khí mang lại vẻ nhẹ nhàng.',
        l: 218, w: 172, h: 100, price: 16400000, mat1: 'Vải Linen tự nhiên', mat2: 'Vải Bouclé',
      },
      {
        slug: 'giuong-boc-boucle-yuna-1m8',
        name: 'Giường Bọc Bouclé Yuna 1m8',
        detail: 'Đầu giường chần múi dày dặn bọc vải Bouclé tạo điểm tựa êm như gối lớn, phù hợp kích thước nệm King 180×200cm.',
        l: 220, w: 192, h: 102, price: 19800000, mat1: 'Vải Bouclé', mat2: 'Vải Linen tự nhiên',
      },
      {
        slug: 'giuong-boc-da-bo-osaka-1m8',
        name: 'Giường Bọc Da Bò Osaka 1m8',
        detail: 'Bề mặt đầu giường bọc da bò thật mềm mịn, dễ lau sạch bụi bẩn kết hợp khung thép gia cường bên trong cho tuổi thọ sử dụng lâu dài.',
        l: 220, w: 190, h: 105, price: 26500000, mat1: 'Da bò thật', mat2: 'Gỗ óc chó (Walnut)',
      },
    ],
  },
  {
    categoryId: 'tu-quan-ao',
    roomType: 'BEDROOM',
    spaceLabel: 'phòng ngủ hoặc phòng thay đồ',
    assembly: 'TRUE',
    warranty: 36,
    products: [
      {
        slug: 'tu-quan-ao-3-canh-koto',
        name: 'Tủ Quần Áo 3 Cánh Gỗ Sồi Koto',
        detail: 'Chia 2 khoang treo áo dài – vest và 1 khoang đợt gấp đồ kèm ngăn kéo phụ kiện, bản lề giảm chấn đóng mở êm ái không gây tiếng ồn.',
        l: 150, w: 58, h: 205, price: 16800000, mat1: 'Gỗ sồi trắng (White Oak)', mat2: 'Gỗ tần bì (Ash)',
      },
      {
        slug: 'tu-quan-ao-cua-lua-may-shoji',
        name: 'Tủ Quần Áo Cửa Lùa Mây Shoji',
        detail: 'Hệ ray trượt cửa lùa không chiếm khoảng mở phía trước giường ngủ, mặt cánh phối mây đan giúp quần áo luôn thoáng khí chống ẩm mốc.',
        l: 160, w: 60, h: 200, price: 18900000, mat1: 'Mây đan tự nhiên', mat2: 'Gỗ sồi trắng (White Oak)',
      },
      {
        slug: 'tu-ao-2-canh-compact-mori',
        name: 'Tủ Áo 2 Cánh Compact Mori',
        detail: 'Chiều ngang 100cm gọn gàng cho phòng ngủ cá nhân, tích hợp 2 hộc kéo sâu bên dưới để đựng đồ gấp và khăn tắm.',
        l: 100, w: 56, h: 200, price: 11500000, mat1: 'Gỗ tần bì (Ash)', mat2: 'Gỗ óc chó (Walnut)',
      },
    ],
  },
  {
    categoryId: 'tu-dau-giuong',
    roomType: 'BEDROOM',
    spaceLabel: 'hai bên đầu giường ngủ',
    assembly: 'FALSE',
    warranty: 24,
    products: [
      {
        slug: 'tab-dau-giuong-koto-2-ngan',
        name: 'Tủ Đầu Giường Koto 2 Ngăn',
        detail: 'Hai ngăn kéo sâu dùng ray trượt giảm chấn giúp cất gọn kính mắt, sạc điện thoại và vật dụng cá nhân, mặt trên vừa vặn cho đèn ngủ.',
        l: 48, w: 40, h: 52, price: 3200000, mat1: 'Gỗ sồi trắng (White Oak)', mat2: 'Gỗ tần bì (Ash)',
      },
      {
        slug: 'tab-dau-giuong-may-sachi',
        name: 'Tủ Đầu Giường Mây Đan Sachi',
        detail: 'Cánh tủ phối mây đan tự nhiên tạo nét mộc mạc thư giãn, kết hợp chân cao giúp quét dọn gầm tủ dễ dàng.',
        l: 46, w: 38, h: 50, price: 3600000, mat1: 'Mây đan tự nhiên', mat2: 'Gỗ sồi trắng (White Oak)',
      },
      {
        slug: 'tab-dau-giuong-oc-cho-ren',
        name: 'Tủ Đầu Giường Óc Chó Ren',
        detail: 'Thiết kế kết hợp một hộc mở phía trên để đặt sách đang đọc dở và một ngăn kéo kín phía dưới giữ vẻ gọn gàng.',
        l: 50, w: 40, h: 50, price: 3900000, mat1: 'Gỗ óc chó (Walnut)', mat2: 'Gỗ tần bì (Ash)',
      },
    ],
  },
  {
    categoryId: 'tu-giay',
    roomType: 'ENTRYWAY',
    spaceLabel: 'khu vực tiền sảnh hoặc hành lang lối vào',
    assembly: 'TRUE',
    warranty: 24,
    products: [
      {
        slug: 'tu-giay-cua-chop-genkan',
        name: 'Tủ Giày Cửa Chớp Genkan',
        detail: 'Hệ nan chớp thoáng khí hạn chế ám mùi bên trong tủ, gồm 5 tầng đợt điều chỉnh độ cao chứa được khoảng 18–20 đôi giày dép.',
        l: 90, w: 35, h: 105, price: 5400000, mat1: 'Gỗ sồi trắng (White Oak)', mat2: 'Gỗ tần bì (Ash)',
      },
      {
        slug: 'tu-giay-may-dan-canh-lua',
        name: 'Tủ Giày Mây Đan Cánh Lùa',
        detail: 'Cánh lùa mây đan nhẹ nhàng giúp đóng mở không vướng lối đi, mặt trên tủ có thể đặt khay chìa khóa và bình hoa chào khách.',
        l: 100, w: 34, h: 95, price: 6100000, mat1: 'Mây đan tự nhiên', mat2: 'Gỗ sồi trắng (White Oak)',
      },
      {
        slug: 'tu-giay-mong-lat-slim',
        name: 'Tủ Giày Siêu Mỏng Slim 3 Tầng',
        detail: 'Độ sâu chỉ 24cm với cơ chế ngăn lật thông minh, giải pháp lưu trữ lý tưởng cho hành lang chung cư có chiều ngang hẹp.',
        l: 80, w: 24, h: 118, price: 4300000, mat1: 'Gỗ tần bì (Ash)', mat2: 'Gỗ óc chó (Walnut)',
      },
    ],
  },
  {
    categoryId: 'tu-trang-tri',
    roomType: 'DINING_ROOM',
    spaceLabel: 'phòng ăn, phòng khách hoặc sảnh hành lang',
    assembly: 'TRUE',
    warranty: 24,
    products: [
      {
        slug: 'tu-sideboard-koto-1m6',
        name: 'Tủ Sideboard Koto 1m6',
        detail: 'Thiết kế dáng dài kết hợp ngăn kéo và khoang tủ cánh mở giúp lưu trữ bộ ấm trà, chén đĩa và khăn trải bàn cực kỳ ngăn nắp.',
        l: 160, w: 42, h: 78, price: 11800000, mat1: 'Gỗ sồi trắng (White Oak)', mat2: 'Gỗ óc chó (Walnut)',
      },
      {
        slug: 'tu-ruou-trung-bay-kinh-mori',
        name: 'Tủ Trưng Bày Cánh Kính Mori',
        detail: 'Tủ đứng phối cánh kính cường lực gân sọc giúp trưng bày đồ gốm, ly pha lê và bộ sưu tập sách mà vẫn hạn chế bám bụi.',
        l: 90, w: 40, h: 165, price: 13400000, mat1: 'Gỗ tần bì (Ash)', mat2: 'Gỗ sồi trắng (White Oak)',
      },
      {
        slug: 'tu-ho-so-thap-sora',
        name: 'Tủ Lưu Trữ Thấp Sora',
        detail: 'Bốn cánh tủ vát cạnh mở không tay nắm tạo mặt phẳng liền mạch tối giản, các đợt bên trong chịu tải tốt cho hồ sơ hoặc đồ gia dụng.',
        l: 120, w: 40, h: 82, price: 8700000, mat1: 'Gỗ óc chó (Walnut)', mat2: 'Gỗ tần bì (Ash)',
      },
    ],
  },
  {
    categoryId: 'ke-tivi',
    roomType: 'LIVING_ROOM',
    spaceLabel: 'vách tivi phòng khách',
    assembly: 'TRUE',
    warranty: 24,
    products: [
      {
        slug: 'ke-tivi-koto-1m8',
        name: 'Kệ Tivi Gỗ Sồi Koto 1m8',
        detail: 'Chiều dài 180cm cân đối với tivi 55–65 inch, tích hợp lỗ đi dây âm tường phía sau và hai ngăn kéo rộng cất điều khiển, tay cầm game.',
        l: 180, w: 42, h: 48, price: 7900000, mat1: 'Gỗ sồi trắng (White Oak)', mat2: 'Gỗ tần bì (Ash)',
      },
      {
        slug: 'ke-tivi-may-dan-nori-2m',
        name: 'Kệ Tivi Mây Đan Nori 2m',
        detail: 'Hai cánh tủ đan mây tự nhiên vừa giúp tản nhiệt cho đầu thu/amply bên trong vừa cho phép tín hiệu remote đi xuyên qua dễ dàng.',
        l: 200, w: 42, h: 50, price: 9400000, mat1: 'Mây đan tự nhiên', mat2: 'Gỗ sồi trắng (White Oak)',
      },
      {
        slug: 'ke-tivi-treo-tuong-minimal',
        name: 'Kệ Tivi Treo Tường Minimal',
        detail: 'Thiết kế treo tường không chân giúp mở rộng tầm nhìn mặt sàn và tạo sự nhẹ nhàng, hiện đại cho phòng khách tối giản.',
        l: 160, w: 34, h: 28, price: 5600000, mat1: 'Gỗ óc chó (Walnut)', mat2: 'Gỗ tần bì (Ash)',
      },
    ],
  },
  {
    categoryId: 'ke-sach',
    roomType: 'HOME_OFFICE',
    spaceLabel: 'phòng làm việc hoặc góc đọc sách gia đình',
    assembly: 'TRUE',
    warranty: 24,
    products: [
      {
        slug: 'ke-sach-5-tang-mori',
        name: 'Kệ Sách 5 Tầng Gỗ Mori',
        detail: 'Năm tầng kệ thoáng bốn mặt giúp đón sáng tự nhiên, khoảng cách giữa các tầng 33cm vừa vặn cho sách khổ lớn và hộp tài liệu.',
        l: 85, w: 34, h: 175, price: 5800000, mat1: 'Gỗ sồi trắng (White Oak)', mat2: 'Gỗ tần bì (Ash)',
      },
      {
        slug: 'ke-sach-chu-a-bac-au',
        name: 'Kệ Sách Thang Chữ A',
        detail: 'Dáng khung chữ A thu hẹp dần lên trên tạo cảm giác thanh thoát không nặng nề, thích hợp phối hợp giữa sách và cây xanh trang trí.',
        l: 70, w: 36, h: 160, price: 4200000, mat1: 'Gỗ tần bì (Ash)', mat2: 'Gỗ sồi trắng (White Oak)',
      },
      {
        slug: 'ke-sach-co-tu-duoi-akita',
        name: 'Kệ Sách Kèm Tủ Dưới Akita',
        detail: 'Thiết kế 2 phần tiện dụng: 3 tầng mở phía trên trưng bày sách yêu thích và khoang tủ 2 cánh bên dưới giấu gọn dây sạc, hồ sơ.',
        l: 90, w: 38, h: 185, price: 7400000, mat1: 'Gỗ óc chó (Walnut)', mat2: 'Gỗ sồi trắng (White Oak)',
      },
    ],
  },
  {
    categoryId: 'ke-trang-tri',
    roomType: 'DECOR',
    spaceLabel: 'góc tường phòng khách, phòng làm việc hoặc sảnh',
    assembly: 'TRUE',
    warranty: 12,
    products: [
      {
        slug: 'ke-trang-tri-bo-goc-umi',
        name: 'Kệ Trang Trí Bo Góc Umi',
        detail: 'Các đầu kệ bo cong tinh tế giúp tôn lên bình gốm, nến thơm và khung ảnh kỷ niệm, tận dụng hiệu quả các khoảng tường trống.',
        l: 60, w: 32, h: 150, price: 3900000, mat1: 'Gỗ sồi trắng (White Oak)', mat2: 'Gỗ tần bì (Ash)',
      },
      {
        slug: 'ke-treo-tuong-thanh-ngang-zen',
        name: 'Bộ Kệ Treo Tường Thanh Ngang Zen',
        detail: 'Sử dụng bát treo giấu kín bên trong tạo hiệu ứng thanh gỗ nổi trên mặt tường, lý tưởng để trưng bày tranh ảnh hoặc tượng nhỏ.',
        l: 90, w: 20, h: 5, price: 1150000, mat1: 'Gỗ tần bì (Ash)', mat2: 'Gỗ óc chó (Walnut)',
      },
      {
        slug: 'ke-chan-cay-2-tang-sora',
        name: 'Kệ Đôn Cây Xanh 2 Tầng Sora',
        detail: 'Nâng cao các chậu cây trong nhà để đón nắng tốt hơn và tránh đọng ẩm trực tiếp lên sàn gỗ, tạo góc xanh thư giãn.',
        l: 42, w: 42, h: 75, price: 1850000, mat1: 'Gỗ sồi trắng (White Oak)', mat2: 'Mây đan tự nhiên',
      },
    ],
  },
  {
    categoryId: 'guong-dung',
    roomType: 'BEDROOM',
    spaceLabel: 'phòng ngủ hoặc góc thay đồ',
    assembly: 'FALSE',
    warranty: 12,
    products: [
      {
        slug: 'guong-dung-vom-koto',
        name: 'Gương Đứng Khung Gỗ Vòm Koto',
        detail: 'Phần đỉnh vòm cong mềm mại phối khung gỗ tự nhiên dày dặn, sử dụng phôi gương Bỉ tráng bạc cho hình ảnh sắc nét không méo mó.',
        l: 60, w: 45, h: 170, price: 3600000, mat1: 'Gỗ sồi trắng (White Oak)', mat2: 'Gỗ óc chó (Walnut)',
      },
      {
        slug: 'guong-dung-chu-nhat-mori',
        name: 'Gương Toàn Thân Chữ Nhật Mori',
        detail: 'Chân chống gập phía sau có dây giữ an toàn giúp điều chỉnh góc nghiêng linh hoạt hoặc gấp gọn áp sát tường khi cần.',
        l: 55, w: 40, h: 168, price: 3200000, mat1: 'Gỗ tần bì (Ash)', mat2: 'Gỗ sồi trắng (White Oak)',
      },
      {
        slug: 'guong-dung-xoay-kem-moc-ao',
        name: 'Gương Đứng Xoay Kèm Giá Treo',
        detail: 'Tích hợp khung treo áo khoác và khay đựng túi xách phía sau mặt gương, tối ưu công năng 2 trong 1 cho phòng ngủ nhỏ.',
        l: 52, w: 48, h: 172, price: 4500000, mat1: 'Gỗ óc chó (Walnut)', mat2: 'Gỗ tần bì (Ash)',
      },
    ],
  },
  {
    categoryId: 'guong-treo-tuong',
    roomType: 'ENTRYWAY',
    spaceLabel: 'sảnh vào nhà, bàn trang điểm hoặc phòng tắm khô',
    assembly: 'FALSE',
    warranty: 12,
    products: [
      {
        slug: 'guong-tron-treo-tuong-haru',
        name: 'Gương Tròn Treo Tường Haru',
        detail: 'Đường kính 70cm viền gỗ bản mỏng cân đối, giúp phản chiếu ánh sáng tự nhiên và tạo điểm nhấn hài hòa phía trên tủ console.',
        l: 70, w: 4, h: 70, price: 1950000, mat1: 'Gỗ sồi trắng (White Oak)', mat2: 'Gỗ óc chó (Walnut)',
      },
      {
        slug: 'guong-oval-khung-go-yumi',
        name: 'Gương Oval Treo Tường Yumi',
        detail: 'Kiểu dáng bầu dục thanh lịch có thể treo dọc hoặc ngang tùy không gian, móc treo thép âm tường chắc chắn.',
        l: 50, w: 4, h: 90, price: 2250000, mat1: 'Gỗ tần bì (Ash)', mat2: 'Gỗ sồi trắng (White Oak)',
      },
      {
        slug: 'guong-treo-tuong-vien-may-sachi',
        name: 'Gương Treo Viền Mây Đan Sachi',
        detail: 'Viền ngoài bọc mây đan thủ công mang lại cảm giác thư thái kiểu resort nhiệt đới, phù hợp trang trí tường phòng khách và sảnh.',
        l: 65, w: 4, h: 65, price: 2450000, mat1: 'Mây đan tự nhiên', mat2: 'Gỗ tần bì (Ash)',
      },
    ],
  },
  {
    categoryId: 'den-san',
    roomType: 'LIVING_ROOM',
    spaceLabel: 'góc sofa phòng khách hoặc cạnh giường ngủ',
    assembly: 'TRUE',
    warranty: 12,
    products: [
      {
        slug: 'den-san-chao-vai-linen-sora',
        name: 'Đèn Sàn Chụp Vải Linen Sora',
        detail: 'Chao vải Linen tán sáng đều dịu mắt với bóng LED 3000K ấm áp, chân đế tròn nặng tay chống nghiêng đổ kèm công tắc đạp chân tiện lợi.',
        l: 42, w: 42, h: 158, price: 3400000, mat1: 'Vải Linen tự nhiên', mat2: 'Gỗ sồi trắng (White Oak)',
      },
      {
        slug: 'den-san-3-chan-go-akari',
        name: 'Đèn Sàn Ba Chân Gỗ Akari',
        detail: 'Thiết kế chân tripod ba chạc thanh thoát tạo hình khối kiến trúc nổi bật ngay cả khi tắt đèn vào ban ngày.',
        l: 48, w: 48, h: 152, price: 3900000, mat1: 'Gỗ tần bì (Ash)', mat2: 'Vải Linen tự nhiên',
      },
      {
        slug: 'den-san-long-may-wabi',
        name: 'Đèn Sàn Lồng Mây Wabi',
        detail: 'Chụp đèn đan mây thủ công tạo hiệu ứng ánh sáng loang nghệ thuật lên tường, mang đến bầu không khí thư giãn đậm chất Wabi-Sabi.',
        l: 38, w: 38, h: 145, price: 3150000, mat1: 'Mây đan tự nhiên', mat2: 'Gỗ óc chó (Walnut)',
      },
    ],
  },
  {
    categoryId: 'den-ban',
    roomType: 'BEDROOM',
    spaceLabel: 'tủ đầu giường phòng ngủ hoặc bàn làm việc',
    assembly: 'FALSE',
    warranty: 12,
    products: [
      {
        slug: 'den-ban-ngu-linen-umi',
        name: 'Đèn Bàn Ngủ Vải Linen Umi',
        detail: 'Thân đèn gỗ tiện tròn kết hợp chao vải Linen cho luồng sáng vàng êm dịu không gây chói mắt trước giờ nghỉ ngơi.',
        l: 24, w: 24, h: 38, price: 1450000, mat1: 'Vải Linen tự nhiên', mat2: 'Gỗ sồi trắng (White Oak)',
      },
      {
        slug: 'den-ban-da-travertine-kei',
        name: 'Đèn Bàn Đế Đá Travertine Kei',
        detail: 'Chân đế cắt từ đá Travertine tự nhiên đầm chắc, tích hợp núm xoay dimmer điều chỉnh cường độ sáng mượt mà theo tâm trạng.',
        l: 26, w: 26, h: 42, price: 2350000, mat1: 'Đá Travertine', mat2: 'Vải Linen tự nhiên',
      },
      {
        slug: 'den-ban-hoc-chao-go-tada',
        name: 'Đèn Bàn Làm Việc Chao Gỗ Tada',
        detail: 'Khớp cổ đèn xoay chỉnh góc chiếu linh hoạt, tập trung ánh sáng chuẩn màu CRI>90 bảo vệ thị lực khi đọc sách và làm việc ban đêm.',
        l: 18, w: 32, h: 45, price: 1750000, mat1: 'Gỗ tần bì (Ash)', mat2: 'Gỗ óc chó (Walnut)',
      },
    ],
  },
];

const COLOR_PAIRS = [
  ['Gỗ sồi tự nhiên', 'Nâu óc chó'],
  ['Trắng ngà', 'Be cát'],
  ['Xám đá', 'Xanh rêu (Sage)'],
  ['Be cát', 'Đen than'],
];

async function generate() {
  const book = new ExcelJS.Workbook();
  const sheet = book.addWorksheet('San pham');
  sheet.addRow(IMPORT_COLUMNS);
  sheet.getRow(1).font = { bold: true };
  sheet.views = [{ state: 'frozen', ySplit: 1 }];

  let catIdx = 0;
  let totalProducts = 0;
  let totalSkus = 0;

  for (const cat of CATALOG_SPECS) {
    catIdx += 1;
    const catCode = cat.categoryId
      .split('-')
      .map((s) => s.slice(0, 2).toUpperCase())
      .join('');

    let prodIdx = 0;
    for (const prod of cat.products) {
      prodIdx += 1;
      const description = buildDetailedDescription(prod, cat);
      const [c1, c2] = COLOR_PAIRS[(catIdx + prodIdx) % COLOR_PAIRS.length];
      const skuBase = `${catCode}-${String(catIdx).padStart(2, '0')}${String(prodIdx).padStart(2, '0')}`;
      const price1 = prod.price;
      const price2 = Math.round((prod.price * 1.08) / 50000) * 50000;
      const cost1 = Math.round((price1 * 0.62) / 10000) * 10000;
      const cost2 = Math.round((price2 * 0.62) / 10000) * 10000;

      const variants = [
        { sku: `${skuBase}-A`, colorId: c1, materialId: prod.mat1, l: prod.l, w: prod.w, h: prod.h, price: price1, stock: 18, cost: cost1 },
        { sku: `${skuBase}-B`, colorId: c2, materialId: prod.mat2, l: prod.l + 5, w: prod.w, h: prod.h, price: price2, stock: 12, cost: cost2 },
      ];

      for (const v of variants) {
        sheet.addRow([
          prod.slug,
          prod.name,
          description,
          cat.categoryId,
          '',
          cat.roomType,
          cat.warranty,
          cat.assembly,
          v.sku,
          v.colorId,
          v.materialId,
          v.l,
          v.w,
          v.h,
          v.price,
          v.stock,
          v.cost,
          'TRUE',
        ]);
        totalSkus += 1;
      }
      totalProducts += 1;
    }
  }

  sheet.columns = IMPORT_COLUMNS.map((name) => ({
    width: name === 'description' ? 60 : Math.max(name.length + 4, 18),
  }));
  sheet.autoFilter = 'A1:R1';

  const buffer = await book.xlsx.writeBuffer();
  const parsedRows = await readImportRows(Buffer.from(buffer));
  const groups = parseImportRows(parsedRows);

  await fs.writeFile(OUTPUT_PATH, Buffer.from(buffer));
  console.log(`Generated: ${OUTPUT_PATH}`);
  console.log(`Categories: ${CATALOG_SPECS.length}, Products: ${totalProducts}, Validated Groups: ${groups.length}, SKUs: ${totalSkus}`);
}

generate().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
