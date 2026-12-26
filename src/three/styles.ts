/**
 * Kiểu kiến trúc của từng tông. Thêm tông mới = thêm 1 mục vào STYLES
 * (và 1 dòng trong bảng `sects` với cột style = key).
 */
export type HallKind = 'pagoda' | 'khmer' | 'octagon' | 'tibetan';
export type GateKind = 'tamquan' | 'khmer' | 'zen' | 'tibetan';
export type TowerKind = 'pagoda' | 'chedi' | 'stupa' | 'none';
export type TreeKind = 'bodhi' | 'banyan' | 'palm' | 'pine' | 'bamboo' | 'cypress' | 'frangipani' | 'shrub';
export type StatueKind = 'mahayana' | 'theravada' | 'zen' | 'vajra';
export type Extra = 'guanyin' | 'naga' | 'stupas' | 'flags' | 'wheels' | 'rocks' | 'bodhi' | 'bowl';

export interface Palette {
  wall: number;
  column: number;
  roof: number;
  roofEdge: number;
  trim: number;
  gold: number;
  floor: number;
  stone: number;
  ground: number;
  path: number;
  foliage: number;
  water: number;
  interior: number;
  skyTop: number;
  skyBottom: number;
  fog: number;
}

export interface SectStyle {
  key: string;
  hall: HallKind;
  gate: GateKind;
  palette: Palette;
  roof: { tiers: number; rise: number; upturn: number; flare: number; concave: number; metal?: boolean };
  statue: StatueKind;
  trees: TreeKind[];
  treeDensity: number;
  pond: boolean;
  tower: TowerKind;
  bellTower: boolean;
  lanterns: 'stone' | 'red' | 'none';
  extras: Extra[];
  sun: { elev: number; azim: number; color: number; intensity: number };
  fogDensity: number;
}

export interface StyleOverrides {
  palette?: Partial<Palette>;
  tiers?: number;
  bays?: number;
}

export interface ResolvedStyle extends SectStyle {
  size: 1 | 2 | 3;
  bays: number;
  name: string;
}

export const STYLES: Record<string, SectStyle> = {
  'bac-tong': {
    key: 'bac-tong',
    hall: 'pagoda',
    gate: 'tamquan',
    palette: {
      wall: 0xe8d6a6, column: 0x9b1b1b, roof: 0x9a4228, roofEdge: 0x5a2416, trim: 0xc79a3a,
      gold: 0xdcaa48, floor: 0xb8784e, stone: 0xb9b2a2, ground: 0x6d8f47, path: 0xcdbf9f,
      foliage: 0x3f6b2e, water: 0x2f6470, interior: 0x5a1d12, skyTop: 0x5a8bd0, skyBottom: 0xf6d9a6, fog: 0xead3ac,
    },
    roof: { tiers: 2, rise: 2.4, upturn: 1.0, flare: 0.7, concave: 1.8 },
    statue: 'mahayana',
    trees: ['bodhi', 'frangipani', 'cypress'],
    treeDensity: 1,
    pond: true,
    tower: 'pagoda',
    bellTower: true,
    lanterns: 'red',
    extras: ['guanyin'],
    sun: { elev: 28, azim: 220, color: 0xffd9a0, intensity: 2.6 },
    fogDensity: 0.006,
  },
  'nam-tong': {
    key: 'nam-tong',
    hall: 'khmer',
    gate: 'khmer',
    palette: {
      wall: 0xf3e19a, column: 0xf6efdc, roof: 0xc9521e, roofEdge: 0x2f7a55, trim: 0xe2b33c,
      gold: 0xe6b437, floor: 0xd8c39a, stone: 0xe9e0c8, ground: 0x7a9a45, path: 0xdcccaa,
      foliage: 0x4d7a2a, water: 0x3f786a, interior: 0x8a3a18, skyTop: 0x3f8bdc, skyBottom: 0xfde3ad, fog: 0xf3e1bb,
    },
    roof: { tiers: 3, rise: 4.2, upturn: 0.35, flare: 0.2, concave: 1.25 },
    statue: 'theravada',
    trees: ['palm', 'frangipani', 'bodhi'],
    treeDensity: 0.9,
    pond: false,
    tower: 'chedi',
    bellTower: false,
    lanterns: 'none',
    extras: ['naga', 'bodhi'],
    sun: { elev: 42, azim: 200, color: 0xfff0d0, intensity: 3.0 },
    fogDensity: 0.004,
  },
  'khat-si': {
    key: 'khat-si',
    hall: 'octagon',
    gate: 'tamquan',
    palette: {
      wall: 0xf5e6b8, column: 0xe7d39c, roof: 0xa8522c, roofEdge: 0x6a3018, trim: 0xd0a648,
      gold: 0xdcae4c, floor: 0xd9c9a3, stone: 0xddd3bb, ground: 0x739445, path: 0xd8cbac,
      foliage: 0x46752e, water: 0x3a6e76, interior: 0x7a4a1c, skyTop: 0x6a9ad8, skyBottom: 0xfbe7bf, fog: 0xf2e2c0,
    },
    roof: { tiers: 3, rise: 1.9, upturn: 0.7, flare: 0.45, concave: 1.6 },
    statue: 'mahayana',
    trees: ['bodhi', 'frangipani', 'palm'],
    treeDensity: 0.9,
    pond: true,
    tower: 'none',
    bellTower: true,
    lanterns: 'stone',
    extras: ['bowl', 'bodhi'],
    sun: { elev: 34, azim: 215, color: 0xffe6b8, intensity: 2.7 },
    fogDensity: 0.005,
  },
  'truc-lam': {
    key: 'truc-lam',
    hall: 'pagoda',
    gate: 'zen',
    palette: {
      wall: 0xc4a77c, column: 0x55361f, roof: 0x4b423a, roofEdge: 0x2c2620, trim: 0x8c6a3a,
      gold: 0xb88a3c, floor: 0x7a573a, stone: 0x9d978c, ground: 0x587a3e, path: 0xb2a891,
      foliage: 0x2d5a2b, water: 0x2c5658, interior: 0x3d2a1a, skyTop: 0x88a8c4, skyBottom: 0xe9e6d6, fog: 0xdfe2d6,
    },
    roof: { tiers: 2, rise: 2.2, upturn: 0.65, flare: 0.45, concave: 1.6 },
    statue: 'zen',
    trees: ['bamboo', 'pine', 'pine'],
    treeDensity: 1.3,
    pond: true,
    tower: 'pagoda',
    bellTower: true,
    lanterns: 'stone',
    extras: ['rocks'],
    sun: { elev: 18, azim: 120, color: 0xfff1d6, intensity: 2.2 },
    fogDensity: 0.011,
  },
  'kim-cang': {
    key: 'kim-cang',
    hall: 'tibetan',
    gate: 'tibetan',
    palette: {
      wall: 0xf4f0e6, column: 0x8e1b1b, roof: 0xd9a945, roofEdge: 0x6b1616, trim: 0x221c18,
      gold: 0xe0ad3e, floor: 0x8a6a4a, stone: 0xbdb3a1, ground: 0x8c8c58, path: 0xc9bea4,
      foliage: 0x56693a, water: 0x3b6c8e, interior: 0x6b1616, skyTop: 0x2a66d4, skyBottom: 0xdde8f4, fog: 0xdde5ee,
    },
    roof: { tiers: 1, rise: 1.4, upturn: 0.45, flare: 0.3, concave: 1.5, metal: true },
    statue: 'vajra',
    trees: ['cypress', 'pine'],
    treeDensity: 0.6,
    pond: false,
    tower: 'stupa',
    bellTower: false,
    lanterns: 'none',
    extras: ['stupas', 'flags', 'wheels'],
    sun: { elev: 50, azim: 190, color: 0xffffff, intensity: 3.2 },
    fogDensity: 0.003,
  },
};

export function resolveStyle(
  styleKey: string,
  temple: { name: string; size: number; style_overrides?: StyleOverrides | null },
): ResolvedStyle {
  const base = STYLES[styleKey] ?? STYLES['bac-tong'];
  const ov = temple.style_overrides ?? {};
  const size = (Math.min(3, Math.max(1, Math.round(temple.size))) as 1 | 2 | 3);
  return {
    ...base,
    palette: { ...base.palette, ...(ov.palette ?? {}) },
    roof: { ...base.roof, tiers: ov.tiers ?? (size === 1 ? Math.max(1, base.roof.tiers - 1) : base.roof.tiers) },
    size,
    bays: ov.bays ?? [3, 5, 7][size - 1],
    name: temple.name,
  };
}
