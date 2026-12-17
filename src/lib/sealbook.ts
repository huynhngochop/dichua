import type { Stamp } from './progress';

/**
 * Sổ ấn chùa: gom dấu hộ chiếu theo miền, đếm đủ/thiếu để người chơi có mục tiêu "đi hết chùa miền Bắc…".
 * Hàm thuần — dùng chung web/app, có test.
 */
export type Region = 'bac' | 'trung' | 'tay-nguyen' | 'nam';
export const REGION_NAME: Record<Region, string> = {
  bac: 'Miền Bắc',
  trung: 'Miền Trung',
  'tay-nguyen': 'Tây Nguyên',
  nam: 'Miền Nam',
};
const ORDER: Region[] = ['bac', 'trung', 'tay-nguyen', 'nam'];

const BAC = ['hà nội', 'ninh bình', 'quảng ninh', 'lào cai', 'vĩnh phúc', 'bắc ninh', 'hải phòng', 'hải dương', 'hưng yên', 'nam định', 'thái bình', 'hà nam', 'phú thọ', 'bắc giang', 'thái nguyên', 'tuyên quang', 'hà giang', 'cao bằng', 'lạng sơn', 'yên bái', 'sơn la', 'điện biên', 'lai châu', 'hoà bình', 'hòa bình', 'bắc kạn'];
const TRUNG = ['huế', 'thừa thiên huế', 'đà nẵng', 'quảng nam', 'quảng ngãi', 'bình định', 'phú yên', 'khánh hoà', 'khánh hòa', 'ninh thuận', 'bình thuận', 'quảng bình', 'quảng trị', 'hà tĩnh', 'nghệ an', 'thanh hoá', 'thanh hóa'];
const TAY = ['gia lai', 'kon tum', 'đắk lắk', 'đắc lắc', 'đắk nông', 'lâm đồng'];

export function regionOf(province: string): Region {
  const p = province.trim().toLowerCase().normalize('NFC');
  if (BAC.includes(p)) return 'bac';
  if (TRUNG.includes(p)) return 'trung';
  if (TAY.includes(p)) return 'tay-nguyen';
  return 'nam';
}

export interface SealRegion {
  region: Region;
  name: string;
  total: number;
  done: number;
  /** Đã đủ dấu mọi chùa trong miền. */
  complete: boolean;
  temples: { id: string; name: string; province: string; stamp: Stamp | null }[];
}

export function sealBook(temples: { id: string; name: string; province: string }[], stamps: Stamp[]): SealRegion[] {
  const by = new Map(stamps.map((s) => [s.templeId, s]));
  const out = new Map<Region, SealRegion>();
  for (const t of temples) {
    const r = regionOf(t.province);
    let g = out.get(r);
    if (!g) out.set(r, (g = { region: r, name: REGION_NAME[r], total: 0, done: 0, complete: false, temples: [] }));
    const st = by.get(t.id) ?? null;
    g.total++;
    if (st) g.done++;
    g.temples.push({ id: t.id, name: t.name, province: t.province, stamp: st });
  }
  for (const g of out.values()) {
    g.complete = g.total > 0 && g.done === g.total;
    // đã có dấu lên trước, rồi theo tên
    g.temples.sort((a, b) => Number(!!b.stamp) - Number(!!a.stamp) || a.name.localeCompare(b.name, 'vi'));
  }
  return ORDER.filter((r) => out.has(r)).map((r) => out.get(r)!);
}
