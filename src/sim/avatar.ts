import { CATALOG, MONASTIC, byId, type OutfitLook } from '../data/catalog';
import type { Rng } from '../lib/rng';

export type Gender = 'male' | 'female';
export type Hair = 'short' | 'bun' | 'long' | 'bald';

export interface Avatar {
  gender: Gender;
  skin: number;
  hair: Hair;
  hairColor: number;
  outfit: string;
  beads: string | null;
  bracelet: string | null;
  /** Chiều cao (m). */
  height: number;
  /** NPC tăng ni: ghi đè trang phục. */
  monk?: OutfitLook;
}

export const SKINS = [0xf3cfae, 0xe6b48e, 0xcf9a72, 0xa8724f, 0x7a5038];
export const HAIR_COLORS = [0x171211, 0x2a1d16, 0x4a3022, 0x6b6b6b];

/** Trang phục mặc định: nam áo tràng nâu, nữ áo tràng xám (miễn phí). */
export const defaultOutfit = (g: Gender) => (g === 'female' ? 'ao-trang-xam' : 'ao-trang-nau-pt');

export const DEFAULT_AVATAR: Avatar = { gender: 'male', skin: SKINS[1], hair: 'short', hairColor: HAIR_COLORS[0], outfit: defaultOutfit('male'), beads: null, bracelet: null, height: 1.7 };

/** Trang phục thực sự hiển thị. */
export function lookOf(a: Avatar): OutfitLook {
  return a.monk ?? byId.get(a.outfit)?.look ?? byId.get(defaultOutfit(a.gender))!.look!;
}

/** Ràng buộc dữ liệu avatar nhận từ mạng/DB (không tin dữ liệu ngoài). */
export function sanitizeAvatar(raw: unknown): Avatar {
  const r = (raw ?? {}) as Partial<Avatar>;
  const okItem = (id: unknown, cat: string) => (typeof id === 'string' && byId.get(id)?.category === cat ? id : null);
  const gender: Gender = r.gender === 'female' ? 'female' : 'male';
  return {
    gender,
    skin: SKINS.includes(r.skin as number) ? (r.skin as number) : DEFAULT_AVATAR.skin,
    hair: (['short', 'bun', 'long', 'bald'] as const).includes(r.hair as Hair) ? (r.hair as Hair) : 'short',
    hairColor: HAIR_COLORS.includes(r.hairColor as number) ? (r.hairColor as number) : HAIR_COLORS[0],
    outfit: okItem(r.outfit, 'outfit') ?? defaultOutfit(gender),
    beads: okItem(r.beads, 'beads'),
    bracelet: okItem(r.bracelet, 'bracelet'),
    height: typeof r.height === 'number' && r.height >= 1.5 && r.height <= 1.9 ? r.height : 1.68,
  };
}

/** Khách hành hương ngẫu nhiên (có tăng ni) phù hợp với tông của chùa. */
export function randomPilgrim(rng: Rng, sect: string): Avatar {
  const gender: Gender = rng.chance(0.55) ? 'female' : 'male';
  const monk = rng.chance(0.16);
  const outfits = CATALOG.filter((i) => i.category === 'outfit' && (!i.sect || i.sect === sect)).map((i) => i.id);
  const beads = CATALOG.filter((i) => i.category === 'beads').map((i) => i.id);
  const bracelets = CATALOG.filter((i) => i.category === 'bracelet').map((i) => i.id);
  return {
    gender,
    skin: rng.pick(SKINS),
    hair: monk ? 'bald' : gender === 'female' ? rng.pick(['bun', 'long', 'bun'] as const) : rng.pick(['short', 'short', 'bald'] as const),
    hairColor: rng.chance(0.12) ? HAIR_COLORS[3] : rng.pick(HAIR_COLORS.slice(0, 3)),
    outfit: rng.pick(outfits),
    beads: monk || rng.chance(0.3) ? rng.pick(beads) : null,
    bracelet: rng.chance(0.25) ? rng.pick(bracelets) : null,
    height: gender === 'female' ? rng.range(1.52, 1.66) : rng.range(1.62, 1.78),
    monk: monk ? MONASTIC[sect] ?? MONASTIC['bac-tong'] : undefined,
  };
}
