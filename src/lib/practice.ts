import { MEDITATION_COURSE, type RetreatDays } from '../data/practice';
import { today } from './shop';

/**
 * Tiến độ tu tập trên máy (web + app, sao lưu cùng tài khoản qua `dichua:practice`):
 * lộ trình thiền 7 ngày (mỗi ngày lịch tối đa 1 bài), số lần tụng mỗi bài, khoá tụng 7/21/49 ngày.
 * Hàm thuần trên localStorage, có test.
 */
const KEY = 'dichua:practice';

export interface Retreat {
  ritual: string;
  name: string;
  days: RetreatDays;
  start: string;
  /** Các ngày đã tụng (YYYY-MM-DD). */
  done: string[];
}
interface Store {
  course: { day: number; last: string | null };
  chants: Record<string, number>;
  retreat: Retreat | null;
}

function load(): Store {
  try {
    return { course: { day: 0, last: null }, chants: {}, retreat: null, ...(JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Store>) };
  } catch {
    return { course: { day: 0, last: null }, chants: {}, retreat: null };
  }
}
const save = (s: Store) => localStorage.setItem(KEY, JSON.stringify(s));

/** Bài kế tiếp của lộ trình thiền (null = đã xong 7 ngày). `todayDone` = hôm nay đã thiền bài lộ trình. */
export function courseState(): { index: number; todayDone: boolean; finished: boolean } {
  const s = load();
  const finished = s.course.day >= MEDITATION_COURSE.length;
  return { index: Math.min(s.course.day, MEDITATION_COURSE.length - 1), todayDone: s.course.last === today(), finished };
}

/** Ghi nhận 1 buổi thiền đủ thời gian của bài hôm nay ⇒ sang bài kế (mỗi ngày lịch chỉ tiến 1 bài). */
export function completeCourseDay(minutes: number): boolean {
  const s = load();
  if (s.course.day >= MEDITATION_COURSE.length || s.course.last === today()) return false;
  if (minutes + 0.01 < MEDITATION_COURSE[s.course.day].minutes) return false;
  s.course = { day: s.course.day + 1, last: today() };
  save(s);
  return true;
}

export const chantCount = (ritual: string) => load().chants[ritual] ?? 0;
export const chantCounts = () => load().chants;

/** Tụng trọn 1 bài: tăng đếm, đánh dấu ngày cho khoá tụng đang chạy. Trả về số lần đã tụng bài này. */
export function noteChant(ritual: string): number {
  const s = load();
  s.chants[ritual] = (s.chants[ritual] ?? 0) + 1;
  if (s.retreat && s.retreat.ritual === ritual && !s.retreat.done.includes(today())) s.retreat.done.push(today());
  save(s);
  return s.chants[ritual];
}

export function startRetreat(ritual: string, name: string, days: RetreatDays): Retreat {
  const s = load();
  s.retreat = { ritual, name, days, start: today(), done: [] };
  save(s);
  return s.retreat;
}
export function cancelRetreat(): void {
  const s = load();
  s.retreat = null;
  save(s);
}

/** Khoá tụng đang chạy + đã liền mạch chưa (lỡ 1 ngày ⇒ gián đoạn, có thể phát nguyện lại). */
export function retreatState(): (Retreat & { day: number; broken: boolean; finished: boolean }) | null {
  const r = load().retreat;
  if (!r) return null;
  const dayN = Math.round((Date.parse(today() + 'T00:00:00Z') - Date.parse(r.start + 'T00:00:00Z')) / 86400000) + 1;
  const need = Math.min(dayN - 1, r.days); // các ngày đã qua phải có tụng
  const prevDone = r.done.filter((d) => d < today()).length;
  return { ...r, day: Math.min(dayN, r.days), broken: prevDone < need, finished: r.done.length >= r.days };
}
