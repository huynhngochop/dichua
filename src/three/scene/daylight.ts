/**
 * Ánh sáng theo giờ thật trên máy: đêm (đèn lồng, nến sáng rõ, trời xanh thẫm), bình minh / hoàng hôn (nắng cam thấp),
 * ban ngày giữ nguyên bảng màu của tông. Hàm thuần (có test) — templeScene áp vào đèn / bầu trời.
 */
export interface DayPhase {
  /** 0 = ngày, 1 = đêm hẳn. */
  night: number;
  /** Mức "giờ vàng" (bình minh / hoàng hôn) 0..1. */
  dusk: number;
  /** Nhãn hiển thị. */
  label: 'Sáng sớm' | 'Ban ngày' | 'Chiều tà' | 'Ban đêm';
}

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export function dayPhase(hour: number): DayPhase {
  const h = ((hour % 24) + 24) % 24;
  // trời sáng dần 5:00–6:30, tối dần 17:30–19:30
  const night = h < 12 ? 1 - smooth(5, 6.5, h) : smooth(17.5, 19.5, h);
  const dusk = Math.max(Math.exp(-(((h - 6) / 0.9) ** 2)), Math.exp(-(((h - 18) / 0.9) ** 2)));
  const label = night > 0.6 ? 'Ban đêm' : dusk > 0.4 ? (h < 12 ? 'Sáng sớm' : 'Chiều tà') : 'Ban ngày';
  return { night, dusk, label };
}

/** Pha màu hex a → b theo t. */
export function mixHex(a: number, b: number, t: number): number {
  const ch = (s: number) => Math.round((((a >> s) & 255) * (1 - t)) + (((b >> s) & 255) * t));
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
}

export const NIGHT = { skyTop: 0x0b1430, skyBottom: 0x1c2240, fog: 0x10142a, sun: 0x7f90c8, hemiSky: 0x2a3560 } as const;
export const DUSK = { skyBottom: 0xf0a060, sun: 0xffa45a } as const;
