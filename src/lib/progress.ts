import type { QuestId } from '../data/quests';
import { weekStart } from '../data/quests';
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
/** Một dòng trong sổ công đức (nhật ký việc lành trên máy). */
export interface MeritEntry {
  /** ISO thời điểm. */
  at: string;
  text: string;
}
interface Store {
  day: string;
  done: QuestId[];
  meditateSec: number;
  passport: Record<string, Stamp>;
  journal?: MeritEntry[];
  /** Tiến độ tuần (chế độ không có máy chủ dùng để kiểm nhiệm vụ tuần; có máy chủ thì server tự đếm). */
  week?: WeekLog;
}
export interface WeekLog {
  start: string;
  temples: string[];
  /** Ngày có nhận thưởng nhiệm vụ ngày. */
  questDays: string[];
  meditateDays: string[];
}

const JOURNAL_MAX = 300;
const QUEST_TEXT: Record<QuestId, string> = {
  visit: 'Thăm chùa',
  incense: 'Thắp nén hương',
  offer: 'Dâng lễ vật',
  donate: 'Gieo phước sương',
  chant: 'Tụng trọn một bài kinh',
  meditate: 'Ngồi thiền',
  sweep: 'Công quả quét sân',
  bell: 'Thỉnh chuông',
  petition: 'Dâng sớ cầu an',
  teaching: 'Nghe thầy nhắc',
};
/** Ngữ cảnh ghi sổ (chùa đang thăm) — màn chùa đặt khi vào, xoá khi rời. */
let place = '';
export const setMeritPlace = (name: string) => (place = name);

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

function week(s: Store): WeekLog {
  const start = weekStart(today());
  if (s.week?.start !== start) s.week = { start, temples: [], questDays: [], meditateDays: [] };
  return s.week;
}
const addOnce = (list: string[], v: string) => {
  if (!list.includes(v)) list.push(v);
};
/** Tiến độ tuần hiện tại (bản sao). */
export function weekLog(): WeekLog {
  const s = load();
  const w = week(s);
  return { ...w, temples: [...w.temples], questDays: [...w.questDays], meditateDays: [...w.meditateDays] };
}
/** Gọi khi nhận thưởng nhiệm vụ ngày thành công. */
export function noteQuestClaimed(id: QuestId): void {
  const s = load();
  const w = week(s);
  addOnce(w.questDays, today());
  if (id === 'meditate') addOnce(w.meditateDays, today());
  save(s);
}

/** Toàn bộ tiến độ trên máy (để sao lưu lên mây). */
export const exportProgress = (): string => localStorage.getItem(KEY) ?? '';
/** Khôi phục từ bản sao lưu: gộp hộ chiếu + sổ công đức, giữ bản trên máy nếu trùng. */
export function importProgress(raw: string): void {
  try {
    const from = JSON.parse(raw) as Store;
    const s = load();
    for (const [id, p] of Object.entries(from.passport ?? {})) {
      const cur = s.passport[id];
      s.passport[id] = cur ? { ...cur, count: Math.max(cur.count, p.count), first: cur.first < p.first ? cur.first : p.first } : p;
    }
    const seen = new Set((s.journal ?? []).map((j) => j.at + j.text));
    s.journal = [...(s.journal ?? []), ...(from.journal ?? []).filter((j) => !seen.has(j.at + j.text))]
      .sort((a, b) => b.at.localeCompare(a.at))
      .slice(0, JOURNAL_MAX);
    save(s);
    changed();
  } catch {
    // bản sao lưu hỏng ⇒ bỏ qua
  }
}

const listeners = new Set<() => void>();
export function onProgress(cb: () => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}
const changed = () => listeners.forEach((l) => l());

/** Ghi một việc lành vào sổ công đức (mới nhất ở đầu, giữ 300 dòng). */
export function logMerit(text: string): void {
  const s = load();
  const j = s.journal ?? [];
  j.unshift({ at: new Date().toISOString(), text: place ? `${text} · ${place}` : text });
  s.journal = j.slice(0, JOURNAL_MAX);
  save(s);
  changed();
}

export const journal = (): MeritEntry[] => load().journal ?? [];

/** Nơi nhận "việc đã làm" để đo lường (app gắn telemetry; web không gắn). */
let actionSink: ((id: QuestId) => void) | null = null;
export const setActionSink = (f: ((id: QuestId) => void) | null) => (actionSink = f);

/** Đánh dấu việc của nhiệm vụ hôm nay; `detail` = mô tả cụ thể cho sổ công đức (vd "Dâng bó hoa sen"). */
export function markDone(id: QuestId, detail?: string): void {
  if (id !== 'visit' && id !== 'meditate' && id !== 'bell') logMerit(detail ?? QUEST_TEXT[id]);
  actionSink?.(id);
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
  if (sec >= 60) logMerit(`Ngồi thiền ${Math.round(sec / 60)} phút`);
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
  addOnce(week(s).temples, templeId);
  save(s);
  logMerit(`Thăm ${name}`);
  markDone('visit');
  return p;
}

export const passport = (): Stamp[] => Object.values(load().passport).sort((a, b) => a.first.localeCompare(b.first));
