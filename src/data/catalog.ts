/**
 * Danh mục vật phẩm — nguồn duy nhất cho cửa hàng, nhân vật 3D và seed SQL
 * (chạy `node scripts/gen-shop-seed.mjs` để sinh supabase/seed_shop.sql).
 * Giá tính bằng điểm Liên Hoa (tiền ảo trong site).
 */
export type ItemCategory = 'beads' | 'bracelet' | 'flower' | 'fruit' | 'lamp' | 'outfit' | 'votive';

export interface OutfitLook {
  top: number;
  bottom: number;
  /** Áo dài phủ ngoài (áo tràng, y) — 0 = không có. */
  robe: number;
  /** Độ dài áo phủ: 0.55 tới gối, 1 tới mắt cá. */
  robeLen: number;
  shoes: number | 'bare';
  /** Dành cho tăng ni (đầu cạo) — NPC dùng. */
  monastic?: boolean;
}

export interface CatalogItem {
  id: string;
  category: ItemCategory;
  name: string;
  desc: string;
  price: number;
  color: number;
  /** Đồ dùng 1 lần (hoa, quả, đèn) hay đồ mặc/đeo. */
  consumable: boolean;
  look?: OutfitLook;
  /** Gợi ý theo tông (trang phục), null = mọi tông. */
  sect?: string | null;
  free?: boolean;
}

const bead = (id: string, name: string, desc: string, price: number, color: number): CatalogItem[] => [
  { id: `chuoi-${id}`, category: 'beads', name: `Chuỗi 108 hạt ${name}`, desc, price, color, consumable: false },
  { id: `vong-${id}`, category: 'bracelet', name: `Vòng tay 18 hạt ${name}`, desc, price: Math.round(price * 0.35), color, consumable: false },
];

export const CATALOG: CatalogItem[] = [
  // Chuỗi hạt & vòng tay
  ...bead('bo-de', 'bồ đề', 'Hạt bồ đề tự nhiên, màu ngà, càng lần càng bóng.', 120, 0xcfae7f),
  ...bead('go-dan-huong', 'gỗ đàn hương', 'Gỗ đàn hương thơm dịu, màu nâu vàng.', 180, 0xa8773f),
  ...bead('tram-huong', 'trầm hương', 'Trầm hương nâu sẫm, hương trầm ấm.', 520, 0x4e3220),
  ...bead('thach-anh-tim', 'thạch anh tím', 'Đá thạch anh tím trong, sắc tím nhạt.', 260, 0x9a6fc8),
  ...bead('ngoc-bich', 'ngọc bích', 'Ngọc bích xanh lục mát.', 380, 0x3f9a6c),
  ...bead('ma-nao-do', 'mã não đỏ', 'Mã não đỏ ấm, vân tự nhiên.', 300, 0xb3352b),
  ...bead('ho-phach', 'hổ phách', 'Hổ phách vàng mật óng ánh.', 450, 0xd99a2b),

  // Hoa
  { id: 'hoa-sen', category: 'flower', name: 'Bó hoa sen', desc: 'Sen hồng — biểu tượng thanh tịnh.', price: 20, color: 0xf2a6b8, consumable: true },
  { id: 'hoa-cuc', category: 'flower', name: 'Bình hoa cúc vàng', desc: 'Cúc vàng — trường thọ, an lạc.', price: 12, color: 0xffd23f, consumable: true },
  { id: 'hoa-hue', category: 'flower', name: 'Bình hoa huệ trắng', desc: 'Huệ trắng thơm ngát.', price: 15, color: 0xf6f3ea, consumable: true },
  { id: 'hoa-lan', category: 'flower', name: 'Chậu lan hồ điệp', desc: 'Lan tím sang trọng.', price: 35, color: 0xb070c8, consumable: true },

  // Mâm quả & đèn
  { id: 'mam-ngu-qua', category: 'fruit', name: 'Mâm ngũ quả', desc: 'Năm loại quả — năm điều phúc.', price: 40, color: 0xff8c1a, consumable: true },
  { id: 'mam-chuoi-buoi', category: 'fruit', name: 'Mâm chuối – bưởi', desc: 'Nải chuối xanh và bưởi vàng.', price: 30, color: 0xc9d43a, consumable: true },
  { id: 'den-sen', category: 'lamp', name: 'Đèn hoa sen', desc: 'Ngọn đèn cầu an.', price: 10, color: 0xffb347, consumable: true },
  { id: 'den-duoc', category: 'lamp', name: 'Đèn dầu bơ', desc: 'Đèn bơ kiểu Himalaya.', price: 14, color: 0xffcf6a, consumable: true },

  // Vàng mã / sớ — hoá ở lò hoá vàng ngoài sân
  { id: 'vang-ma', category: 'votive', name: 'Xấp vàng mã', desc: 'Giấy tiền vàng bạc, hoá ở lò hoá vàng ngoài sân.', price: 6, color: 0xe2b23c, consumable: true },
  { id: 'so-cau-an', category: 'votive', name: 'Sớ cầu an', desc: 'Lá sớ cầu bình an cho gia đình, hoá sau khi lễ.', price: 10, color: 0xf0d48a, consumable: true },

  // Trang phục
  { id: 'thuong-phuc', category: 'outfit', name: 'Thường phục trắng', desc: 'Áo trắng, quần sẫm — trang phục lịch sự đi chùa.', price: 0, color: 0xf2efe6, consumable: false, free: true, sect: null,
    look: { top: 0xf2efe6, bottom: 0x2b2b35, robe: 0, robeLen: 0, shoes: 0x2a2220 } },
  { id: 'ao-lam', category: 'outfit', name: 'Áo lam Phật tử', desc: 'Bộ áo lam quen thuộc của Phật tử tại gia.', price: 0, color: 0x5b7fb0, consumable: false, free: true, sect: null,
    look: { top: 0x5b7fb0, bottom: 0x3a4660, robe: 0, robeLen: 0, shoes: 0x2a2220 } },
  { id: 'ao-trang-nau-pt', category: 'outfit', name: 'Áo tràng nâu Phật tử', desc: 'Áo tràng dài màu nâu của Phật tử tại gia — trang phục mặc định của nam.', price: 0, color: 0x6e4c32, consumable: false, free: true, sect: null,
    look: { top: 0x6e4c32, bottom: 0x3a2c22, robe: 0x6e4c32, robeLen: 1, shoes: 0x2a2220 } },
  { id: 'ao-trang-xam', category: 'outfit', name: 'Áo tràng xám', desc: 'Áo tràng dài màu xám tro — trang phục mặc định của nữ.', price: 0, color: 0x8b8a86, consumable: false, free: true, sect: null,
    look: { top: 0x8b8a86, bottom: 0x4a4946, robe: 0x8b8a86, robeLen: 1, shoes: 0x2a2220 } },
  { id: 'ao-trang-lam', category: 'outfit', name: 'Áo tràng lam', desc: 'Áo tràng dài màu lam, mặc khi lễ Phật.', price: 90, color: 0x4f6f9e, consumable: false, sect: 'bac-tong',
    look: { top: 0x4f6f9e, bottom: 0x4f6f9e, robe: 0x4f6f9e, robeLen: 1, shoes: 0x2a2220 } },
  { id: 'ao-trang-nau', category: 'outfit', name: 'Áo tràng nâu', desc: 'Áo tràng nâu mộc mạc theo nếp Thiền môn.', price: 90, color: 0x6b4a2e, consumable: false, sect: 'truc-lam',
    look: { top: 0x6b4a2e, bottom: 0x6b4a2e, robe: 0x6b4a2e, robeLen: 1, shoes: 0x2a2220 } },
  { id: 'ao-trang-vang', category: 'outfit', name: 'Áo tràng vàng', desc: 'Áo tràng vàng trang nghiêm.', price: 160, color: 0xd9a63a, consumable: false, sect: 'khat-si',
    look: { top: 0xd9a63a, bottom: 0xd9a63a, robe: 0xd9a63a, robeLen: 1, shoes: 0x2a2220 } },
  { id: 'ao-trang-nam-tong', category: 'outfit', name: 'Áo trắng Phật tử Nam tông', desc: 'Bộ đồ trắng giữ giới (Upāsaka) theo truyền thống Nam tông.', price: 70, color: 0xfbf8ef, consumable: false, sect: 'nam-tong',
    look: { top: 0xfbf8ef, bottom: 0xfbf8ef, robe: 0xfbf8ef, robeLen: 1, shoes: 'bare' } },
  { id: 'chuba-kim-cang', category: 'outfit', name: 'Áo chuba Himalaya', desc: 'Áo choàng dài kiểu Himalaya, viền đỏ mận.', price: 220, color: 0x7a1f24, consumable: false, sect: 'kim-cang',
    look: { top: 0xd9b25a, bottom: 0x3a2a22, robe: 0x7a1f24, robeLen: 1, shoes: 0x3a2a22 } },
];

export const byId = new Map(CATALOG.map((i) => [i.id, i]));

/** Y phục tăng ni theo tông (chỉ NPC). */
export const MONASTIC: Record<string, OutfitLook> = {
  'bac-tong': { top: 0x8a6a3a, bottom: 0x8a6a3a, robe: 0xd6a238, robeLen: 1, shoes: 0x2a2220, monastic: true },
  'truc-lam': { top: 0x5a4030, bottom: 0x5a4030, robe: 0x6a4a30, robeLen: 1, shoes: 0x2a2220, monastic: true },
  'khat-si': { top: 0xc99a3a, bottom: 0xc99a3a, robe: 0xc99a3a, robeLen: 1, shoes: 'bare', monastic: true },
  'nam-tong': { top: 0xd9782b, bottom: 0xd9782b, robe: 0xd9782b, robeLen: 1, shoes: 'bare', monastic: true },
  'kim-cang': { top: 0xe0a83a, bottom: 0x7a1f24, robe: 0x7a1f24, robeLen: 1, shoes: 0x3a2a22, monastic: true },
};

export const CATEGORY_LABEL: Record<ItemCategory, string> = {
  beads: 'Chuỗi hạt',
  bracelet: 'Vòng tay',
  flower: 'Hoa',
  fruit: 'Mâm quả',
  lamp: 'Đèn',
  outfit: 'Trang phục',
  votive: 'Vàng mã',
};

/** Điểm tặng mỗi ngày và lần đầu. */
export const DAILY_GIFT = 100;
export const WELCOME_GIFT = 300;
