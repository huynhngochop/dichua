import { useEffect, useState } from 'react';
import { getBalance, onBalance } from '../../src/lib/shop';
import { doneToday, onProgress } from '../../src/lib/progress';
import type { QuestId } from '../../src/data/quests';
import type { Sect, Temple } from '../../src/types';
import { kv } from './lib/storage';

/** Hồ sơ người dùng trên máy (tên hiển thị + tông mặc định). */
export interface Profile {
  name: string;
  sect: string;
}
const PROFILE_KEY = 'dichua:profile';

export function getProfile(): Profile | null {
  try {
    return JSON.parse(kv.getItem(PROFILE_KEY) ?? 'null') as Profile | null;
  } catch {
    return null;
  }
}
export function saveProfile(p: Profile): void {
  kv.setItem(PROFILE_KEY, JSON.stringify({ name: p.name.trim().slice(0, 40) || 'Phật tử', sect: p.sect }));
}

/**
 * Chùa viếng gần nhất (lưu cả bản ghi để mở lại ngay, không chờ mạng):
 * lần sau bấm "Chùa" / mở app sẽ vào thẳng chùa này; muốn sang chùa khác thì về bản đồ.
 */
const LAST_KEY = 'dichua:lastTemple';
export function getLastTemple(): { temple: Temple; sect: Sect } | null {
  try {
    const v = JSON.parse(kv.getItem(LAST_KEY) ?? 'null') as { temple: Temple; sect: Sect } | null;
    return v?.temple?.id && v.sect?.id ? v : null;
  } catch {
    return null;
  }
}
export const setLastTemple = (temple: Temple, sect: Sect) => kv.setItem(LAST_KEY, JSON.stringify({ temple, sect }));

/** Mức đồ hoạ: mặc định thấp (không bóng đổ) để mượt trên mọi máy. */
const GFX_KEY = 'dichua:gfx';
export const highGfx = () => kv.getItem(GFX_KEY) === 'high';
export const setHighGfx = (on: boolean) => kv.setItem(GFX_KEY, on ? 'high' : 'low');

/** Số dư Liên Hoa, tự cập nhật khi mua / nhận thưởng / phước sương. */
export function useBalance(): number {
  const [b, setB] = useState(0);
  useEffect(() => {
    let alive = true;
    void getBalance().then((v) => alive && setB(v));
    const off = onBalance(setB);
    return () => {
      alive = false;
      off();
    };
  }, []);
  return b;
}

/** Nhiệm vụ đã làm hôm nay (trên máy). */
export function useDoneToday(): QuestId[] {
  const [d, setD] = useState<QuestId[]>(doneToday());
  useEffect(() => onProgress(() => setD([...doneToday()])), []);
  return d;
}

/** Thông báo ngắn ở giữa màn hình. */
type ToastFn = (msg: string) => void;
let toastFn: ToastFn = () => {};
export const setToastHost = (f: ToastFn) => (toastFn = f);
export const toast = (msg: string) => toastFn(msg);

/** Lỗi từ thư viện (Supabase / demo) ⇒ câu tiếng Việt dễ hiểu. */
export function errText(e: unknown): string {
  const m = e instanceof Error ? e.message : typeof e === 'object' && e && 'message' in e ? String((e as { message: unknown }).message) : '';
  if (/network|fetch/i.test(m)) return 'Không có mạng, bạn thử lại sau nhé.';
  return m || 'Có lỗi, bạn thử lại sau nhé.';
}
