import { StyleSheet } from 'react-native';
import { kv } from './storage';

/**
 * Chế độ chữ lớn (người lớn tuổi là nhóm dùng chính): nhân cỡ chữ / dòng của mọi StyleSheet.create.
 * Phải nạp trước mọi màn hình (index.ts) vì kiểu chữ được tạo lúc nạp module ⇒ đổi cài đặt có hiệu lực khi mở lại app.
 * Chữ to theo cài đặt hệ thống (Android "Cỡ chữ") vẫn cộng dồn như trước.
 */
const KEY = 'dichua:big-text';
/** Đã chọn cỡ chữ chưa (người dùng cũ đã có hồ sơ coi như đã chọn: cỡ vừa). */
export const textSizeChosen = () => kv.getItem(KEY) !== null || kv.getItem('dichua:profile') !== null;
export let FONT_SCALE = 1;
export const bigText = () => kv.getItem(KEY) === '1';
export const setBigText = (on: boolean) => kv.setItem(KEY, on ? '1' : '0');

/**
 * Áp hệ số chữ cho mọi StyleSheet.create tạo SAU lời gọi này. Gọi một lần: lúc nạp (nếu đã chọn)
 * hoặc ngay khi người dùng chọn ở màn đầu tiên — trước khi App và các màn hình được nạp (index.ts nạp App lười).
 */
let applied = false;
export function applyFontScale(): void {
  if (applied) return;
  applied = true;
  FONT_SCALE = bigText() ? 1.2 : 1;
  if (FONT_SCALE === 1) return;
  const create = StyleSheet.create as unknown as (s: Record<string, unknown>) => unknown;
  (StyleSheet as unknown as { create: (s: Record<string, unknown>) => unknown }).create = (styles: Record<string, unknown>) => {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(styles as Record<string, Record<string, unknown>>)) {
      const st = { ...v };
      if (typeof st.fontSize === 'number') st.fontSize = Math.round(st.fontSize * FONT_SCALE * 2) / 2;
      if (typeof st.lineHeight === 'number') st.lineHeight = Math.round(st.lineHeight * FONT_SCALE);
      out[k] = st;
    }
    return create(out);
  };
}
if (textSizeChosen()) applyFontScale();
