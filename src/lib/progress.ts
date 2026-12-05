import type { QuestId } from '../data/quests';
import { today } from './shop';

/**
 * Tiến độ trên máy (web + app): việc đã làm hôm nay (để hiện nút "Nhận thưởng") và hộ chiếu dấu chùa.
 * Chỉ là hiển thị — thưởng thật vẫn do server kiểm tra trong claim_quest.
 */
const KEY = 'dichua:progress';

export interface Stamp {
  templeId: string;
  name: string;
  first: string;
  count: number;
}
interface Store {
  day: string;
  done: QuestId[];
  meditateSec: number;
  passport: Record<string, Stamp>;
}

function load(): Store {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Store | null;
    if (s) {
      if (s.day !== today()) Object.assign(s, { day: today(), done: [], meditateSec: 0 });
      return s;
    }
  } catch {
    // dữ liệu hỏng ⇒ làm lại từ đầu
  }
  return { day: today(), done: [], meditateSec: 0, passport: {} };
}
const save = (s: Store) => localStorage.setItem(KEY, JSON.stringify(s));

const listeners = new Set<() => void>();
export function onProgress(cb: () => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}
const changed = () => listeners.forEach((l) => l());

export function markDone(id: QuestId): void {
  const s = load();
  if (s.done.includes(id)) return;
  s.done.push(id);
  save(s);
  changed();
}

export const doneToday = (): QuestId[] => load().done;

/** Cộng dồn thời gian thiền trong ngày; đủ 5 phút ⇒ hoàn thành nhiệm vụ thiền. */
export function addMeditation(sec: number): number {
  const s = load();
  s.meditateSec += Math.max(0, Math.round(sec));
  save(s);
  if (s.meditateSec >= 300) markDone('meditate');
  return s.meditateSec;
}

/** Đóng dấu hộ chiếu khi viếng chùa. */
export function stamp(templeId: string, name: string): Stamp {
  const s = load();
  const p = s.passport[templeId] ?? { templeId, name, first: today(), count: 0 };
  p.count++;
  p.name = name;
  s.passport[templeId] = p;
  save(s);
  markDone('visit');
  return p;
}

export const passport = (): Stamp[] => Object.values(load().passport).sort((a, b) => a.first.localeCompare(b.first));
