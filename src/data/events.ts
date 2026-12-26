import { toLunar, type LunarDate } from '../lib/lunar';

/**
 * Sự kiện mùa lễ (LiveOps) theo âm lịch: chùa trang trí riêng, lời chào, lễ vật bán theo mùa (catalog `event`),
 * nhiệm vụ gợi ý. Thêm sự kiện = thêm 1 mục; tắt gấp không cần cập nhật app: `disabledEvents` trong app_config.
 * Hàm thuần (có test), không đụng DOM.
 */
export type EventDecor = 'red-lanterns' | 'lotus-lanterns' | 'flags' | 'roses';

export interface SeasonEvent {
  id: string;
  name: string;
  /** Khoảng ngày âm lịch [tháng, ngày] → [tháng, ngày] (cùng năm âm, không tính tháng nhuận). */
  from: [number, number];
  to: [number, number];
  /** Lời chào trên bản đồ / khi vào chùa. */
  greeting: string;
  decor: EventDecor[];
  /** Nhiệm vụ gợi ý trong mùa (id nhiệm vụ ngày). */
  focus: string[];
}

export const EVENTS: SeasonEvent[] = [
  {
    id: 'tet',
    name: 'Tết Nguyên Đán',
    from: [1, 1],
    to: [1, 7],
    greeting: 'Năm mới an lành. Đầu xuân đi chùa, thắp nén hương cầu bình an cho cả nhà.',
    decor: ['red-lanterns', 'flags'],
    focus: ['incense', 'petition', 'bell'],
  },
  {
    id: 'ram-gieng',
    name: 'Rằm tháng Giêng',
    from: [1, 13],
    to: [1, 15],
    greeting: 'Rằm tháng Giêng — cả năm. Mời bạn lễ Phật, dâng sớ cầu an đầu năm.',
    decor: ['red-lanterns'],
    focus: ['petition', 'chant'],
  },
  {
    id: 'phat-dan',
    name: 'Đại lễ Phật Đản',
    from: [4, 8],
    to: [4, 15],
    greeting: 'Mừng ngày Đức Phật đản sanh. Thắp đèn hoa sen, tụng kinh, làm một việc lành.',
    decor: ['lotus-lanterns', 'flags'],
    focus: ['offer', 'chant', 'meditate'],
  },
  {
    id: 'vu-lan',
    name: 'Mùa Vu Lan báo hiếu',
    from: [7, 1],
    to: [7, 15],
    greeting: 'Mùa Vu Lan nhớ ơn cha mẹ. Cài một bông hồng, dâng sớ cầu an cho đấng sinh thành.',
    decor: ['roses', 'lotus-lanterns'],
    focus: ['offer', 'petition', 'chant'],
  },
];

export const eventById = new Map(EVENTS.map((e) => [e.id, e]));

const inRange = (l: LunarDate, e: SeasonEvent) => {
  if (l.leap) return false;
  const v = l.month * 100 + l.day;
  return v >= e.from[0] * 100 + e.from[1] && v <= e.to[0] * 100 + e.to[1];
};

/** Sự kiện đang diễn ra hôm nay (sự kiện ngắn ưu tiên nếu trùng). `off` = id bị tắt từ xa. */
export function activeEvent(now = new Date(), off: string[] = []): SeasonEvent | null {
  const l = toLunar(now.getDate(), now.getMonth() + 1, now.getFullYear());
  const hits = EVENTS.filter((e) => !off.includes(e.id) && inRange(l, e));
  hits.sort((a, b) => a.to[0] * 100 + a.to[1] - (a.from[0] * 100 + a.from[1]) - (b.to[0] * 100 + b.to[1] - (b.from[0] * 100 + b.from[1])));
  return hits[0] ?? null;
}

/** Sự kiện sắp tới trong `days` ngày (để báo trước trên bản đồ / thông báo). */
export function nextEvent(now = new Date(), days = 30): { event: SeasonEvent; date: Date } | null {
  for (let i = 1; i <= days; i++) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i);
    const l = toLunar(d.getDate(), d.getMonth() + 1, d.getFullYear());
    const e = EVENTS.find((x) => !l.leap && l.month === x.from[0] && l.day === x.from[1]);
    if (e) return { event: e, date: d };
  }
  return null;
}
