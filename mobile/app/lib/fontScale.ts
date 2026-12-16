import { StyleSheet } from 'react-native';
import { kv } from './storage';

/**
 * Chế độ chữ lớn (người lớn tuổi là nhóm dùng chính): nhân cỡ chữ / dòng của mọi StyleSheet.create.
 * Phải nạp trước mọi màn hình (index.ts) vì kiểu chữ được tạo lúc nạp module ⇒ đổi cài đặt có hiệu lực khi mở lại app.
 * Chữ to theo cài đặt hệ thống (Android "Cỡ chữ") vẫn cộng dồn như trước.
 */
const KEY = 'dichua:big-text';
export const FONT_SCALE = kv.getItem(KEY) === '1' ? 1.2 : 1;
export const bigText = () => kv.getItem(KEY) === '1';
export const setBigText = (on: boolean) => kv.setItem(KEY, on ? '1' : '0');

if (FONT_SCALE !== 1) {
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
