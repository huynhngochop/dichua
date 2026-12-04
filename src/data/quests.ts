/**
 * Nhiệm vụ hằng ngày — nguồn duy nhất cho giao diện (web + app). Điểm thưởng thật do RPC
 * `claim_quest` quyết (supabase/migrations/20261204000000_quests.sql); test kiểm tra hai nơi khớp nhau.
 * `verified`: server tự kiểm tra trong dữ liệu (lượt viếng, lễ vật, phước sương) trước khi thưởng.
 */
export type QuestId = 'visit' | 'incense' | 'offer' | 'donate' | 'chant' | 'meditate' | 'sweep';

export interface Quest {
  id: QuestId;
  name: string;
  hint: string;
  reward: number;
  verified: boolean;
}

export const QUESTS: Quest[] = [
  { id: 'visit', name: 'Viếng một ngôi chùa', hint: 'Mở cổng bất kỳ ngôi chùa nào.', reward: 20, verified: true },
  { id: 'incense', name: 'Thắp nén hương', hint: 'Dâng hương ở bàn thờ chính.', reward: 15, verified: true },
  { id: 'offer', name: 'Dâng hoa, quả hoặc đèn', hint: 'Dâng một lễ vật trong túi đồ.', reward: 20, verified: true },
  { id: 'donate', name: 'Gieo phước sương', hint: 'Bỏ điểm Liên Hoa vào thùng phước sương.', reward: 15, verified: true },
  { id: 'chant', name: 'Tụng trọn một bài', hint: 'Tụng kinh đến câu cuối.', reward: 30, verified: false },
  { id: 'meditate', name: 'Ngồi thiền 5 phút', hint: 'Thiền hít thở ít nhất 5 phút.', reward: 30, verified: false },
  { id: 'sweep', name: 'Công quả quét sân', hint: 'Quét lá, hốt và bỏ vào thùng rác.', reward: 25, verified: false },
];

export const questById = new Map(QUESTS.map((q) => [q.id, q]));

/** Thưởng thêm theo chuỗi ngày liên tục (mốc 3 / 7 / 30 ngày), cộng khi nhận nhiệm vụ đầu tiên trong ngày. */
export const STREAK_BONUS: [days: number, bonus: number][] = [
  [30, 100],
  [7, 50],
  [3, 20],
];
export const streakBonus = (days: number) => STREAK_BONUS.find(([d]) => days > 0 && days % d === 0)?.[1] ?? 0;
