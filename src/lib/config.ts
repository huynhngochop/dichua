import { supabase } from './supabase';

/**
 * Cấu hình từ xa (bảng public.app_config, ai cũng đọc được, chỉ admin ghi): bật/tắt tính năng không cần cập nhật app.
 * Giá trị mặc định = an toàn về pháp lý (Nghị định 147: tương tác nhiều người qua máy chủ ⇒ game G1 cần giấy phép).
 * Đọc đồng bộ từ bộ nhớ đệm; `refreshConfig()` tải bản mới ở nền.
 */
export interface AppConfig {
  /** Lời nguyện công khai (người khác đọc được). Tắt tới khi có ý kiến luật sư / giấy phép. */
  publicPrayers: boolean;
  /** Thấy người chơi thật khác trong chùa (realtime). Tắt tới khi có giấy phép G1. */
  livePeers: boolean;
  /** Nhắc nghỉ sau ngần này phút chơi liên tục (0 = tắt). */
  breakMinutes: number;
  /** Số lần xem quảng cáo có thưởng tối đa mỗi ngày. */
  rewardedPerDay: number;
  /** Sự kiện mùa lễ đang tắt (id trong src/data/events.ts) — tắt gấp khi có sự cố. */
  disabledEvents: string[];
}

export const DEFAULT_CONFIG: AppConfig = {
  publicPrayers: false,
  livePeers: false,
  breakMinutes: 60,
  rewardedPerDay: 5,
  disabledEvents: [],
};

const KEY = 'dichua:config';
let current: AppConfig = read();

function read(): AppConfig {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(KEY) : null;
    return { ...DEFAULT_CONFIG, ...(raw ? (JSON.parse(raw) as Partial<AppConfig>) : {}) };
  } catch {
    return { ...DEFAULT_CONFIG };
  }
}

export const config = (): AppConfig => current;

/** Ghép dòng key → value từ server lên mặc định; khoá lạ bị bỏ qua, sai kiểu giữ mặc định. */
export function mergeConfig(rows: { key: string; value: unknown }[]): AppConfig {
  const next: AppConfig = { ...DEFAULT_CONFIG };
  const target = next as unknown as Record<string, unknown>;
  for (const { key, value } of rows) {
    if (!(key in DEFAULT_CONFIG)) continue;
    const def = (DEFAULT_CONFIG as unknown as Record<string, unknown>)[key];
    if (Array.isArray(def) ? Array.isArray(value) : typeof value === typeof def) target[key] = value;
  }
  return next;
}

export async function refreshConfig(): Promise<AppConfig> {
  if (!supabase) return current;
  try {
    const { data, error } = await supabase.from('app_config').select('key,value');
    if (error || !data) return current;
    current = mergeConfig(data as { key: string; value: unknown }[]);
    localStorage.setItem(KEY, JSON.stringify(current));
  } catch {
    // mất mạng ⇒ giữ bản đệm
  }
  return current;
}
