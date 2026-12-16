/**
 * Nhiệm vụ — nguồn duy nhất cho giao diện (web + app). Điểm thưởng thật do RPC quyết
 * (`claim_quest`, `claim_weekly` trong supabase/migrations); test kiểm tra hai nơi khớp nhau.
 * `verified`: server tự kiểm tra trong dữ liệu (lượt viếng, lễ vật, phước sương…) trước khi thưởng.
 *
 * Mỗi ngày giao diện gợi ý "Thăm một ngôi chùa" + 2 việc xoay vòng từ kho; server cho nhận tối đa
 * DAILY_LIMIT nhiệm vụ / ngày (bất kỳ việc nào trong kho, việc kiểm chứng được vẫn phải làm thật).
 * Mỗi tuần (từ thứ Hai, giờ Việt Nam): 3 nhiệm vụ tuần, server tự đếm.
 */
export type QuestId = 'visit' | 'incense' | 'offer' | 'donate' | 'chant' | 'meditate' | 'sweep' | 'bell' | 'petition' | 'teaching';
export type WeeklyId = 'w-temples' | 'w-days' | 'w-meditate';

export interface Quest {
  id: QuestId;
  name: string;
  hint: string;
  reward: number;
  verified: boolean;
}

export const QUESTS: Quest[] = [
  { id: 'visit', name: 'Thăm một ngôi chùa', hint: 'Mở cổng bất kỳ ngôi chùa nào.', reward: 20, verified: true },
  { id: 'incense', name: 'Thắp nén hương', hint: 'Dâng hương ở bàn thờ chính.', reward: 15, verified: true },
  { id: 'offer', name: 'Dâng hoa, quả hoặc đèn', hint: 'Dâng một lễ vật trong túi đồ.', reward: 20, verified: true },
  { id: 'donate', name: 'Gieo phước sương', hint: 'Bỏ điểm Liên Hoa vào thùng phước sương.', reward: 15, verified: true },
  { id: 'chant', name: 'Tụng trọn một bài', hint: 'Tụng kinh đến câu cuối.', reward: 30, verified: false },
  { id: 'meditate', name: 'Ngồi thiền 5 phút', hint: 'Thiền hít thở ít nhất 5 phút.', reward: 30, verified: false },
  { id: 'sweep', name: 'Công quả quét sân', hint: 'Quét lá, hốt và bỏ vào thùng rác.', reward: 25, verified: false },
  { id: 'bell', name: 'Thỉnh một hồi chuông', hint: 'Thỉnh chuông lớn trong chùa.', reward: 15, verified: true },
  { id: 'petition', name: 'Dâng sớ cầu an', hint: 'Đặt một lá sớ lên án dâng sớ ngoài sân.', reward: 20, verified: true },
  { id: 'teaching', name: 'Nghe thầy nhắc', hint: 'Chạm vào thầy đứng trước chánh điện.', reward: 15, verified: false },
];

export const questById = new Map(QUESTS.map((q) => [q.id, q]));

/** Số nhiệm vụ ngày tối đa được nhận thưởng (server chặn cái thứ 4). */
export const DAILY_LIMIT = 3;
/** Kho xoay vòng (không có 'visit' vì ngày nào cũng có). */
export const ROTATION: QuestId[] = ['incense', 'offer', 'donate', 'chant', 'meditate', 'sweep', 'bell', 'petition', 'teaching'];

/** Số ngày từ 2026-01-01 tới ngày `day` (YYYY-MM-DD, giờ Việt Nam). */
export function dayNumber(day: string): number {
  return Math.round((Date.parse(day + 'T00:00:00Z') - Date.UTC(2026, 0, 1)) / 86400000);
}

/** 3 nhiệm vụ gợi ý của ngày: thăm chùa + 2 việc xoay vòng (mọi máy cùng một bộ trong ngày). */
export function dailyQuests(day: string): QuestId[] {
  const n = ROTATION.length;
  const k = Math.max(0, dayNumber(day));
  const d = k % n;
  // việc thứ hai lệch một bước khác nhau mỗi vòng 9 ngày ⇒ 9 × 8 cặp, không bao giờ trùng việc thứ nhất
  const e = (d + 1 + (Math.floor(k / n) % (n - 1))) % n;
  return ['visit', ROTATION[d], ROTATION[e]];
}

export interface WeeklyQuest {
  id: WeeklyId;
  name: string;
  hint: string;
  reward: number;
  /** Số lần cần đạt trong tuần. */
  goal: number;
}

export const WEEKLY: WeeklyQuest[] = [
  { id: 'w-temples', name: 'Viếng 3 ngôi chùa khác nhau', hint: 'Trong tuần này, thăm 3 chùa khác nhau.', reward: 80, goal: 3 },
  { id: 'w-days', name: 'Làm nhiệm vụ 5 ngày', hint: 'Nhận thưởng nhiệm vụ ngày trong 5 ngày của tuần.', reward: 100, goal: 5 },
  { id: 'w-meditate', name: 'Ngồi thiền 3 ngày', hint: 'Hoàn thành "Ngồi thiền 5 phút" trong 3 ngày.', reward: 80, goal: 3 },
];
export const weeklyById = new Map(WEEKLY.map((q) => [q.id, q]));

/** Thứ Hai đầu tuần của `day` (YYYY-MM-DD). */
export function weekStart(day: string): string {
  const t = new Date(day + 'T00:00:00Z');
  const dow = (t.getUTCDay() + 6) % 7; // thứ Hai = 0
  t.setUTCDate(t.getUTCDate() - dow);
  return t.toISOString().slice(0, 10);
}

/**
 * Chuỗi ngày "mềm": lỡ 1 ngày vẫn giữ chuỗi (cách nhau ≤ 2 ngày); lỡ 2 ngày trở lên mới làm lại từ 1.
 * Thưởng thêm khi chạm mốc (SQL giống hệt): 108 ngày → 300, 30 → 100, 7 → 50, 3 → 20.
 */
export const STREAK_GRACE_DAYS = 2;
export const STREAK_BONUS: [days: number, bonus: number][] = [
  [108, 300],
  [30, 100],
  [7, 50],
  [3, 20],
];
export const streakBonus = (days: number) => STREAK_BONUS.find(([d]) => days > 0 && days % d === 0)?.[1] ?? 0;

/** Kỷ niệm chuỗi ngày (huy hiệu trong hồ sơ) theo kỷ lục. */
export const STREAK_KEEPSAKES: { days: number; name: string }[] = [
  { days: 7, name: 'Bảy ngày tinh tấn' },
  { days: 30, name: 'Một tháng tinh tấn' },
  { days: 108, name: 'Trăm lẻ tám ngày' },
];
