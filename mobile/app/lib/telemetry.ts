import { AppState } from 'react-native';
import { supabase } from '../../../src/lib/supabase';
import { APP_VERSION } from './env';
import { kv } from './storage';

/**
 * Số liệu sử dụng ẩn danh (không thêm thư viện): sự kiện xếp hàng trong kho cục bộ, gửi lô tối đa 50 qua RPC
 * `log_events` mỗi 30 giây và khi app vào nền. Gắn mã máy ngẫu nhiên (không phải mã quảng cáo).
 * Không có Supabase ⇒ chỉ giữ hàng đợi tối đa 200 sự kiện (xem được khi gỡ lỗi), không gửi đi đâu.
 * Người dùng tắt được trong màn Quyền riêng tư.
 *
 * Tên sự kiện: chữ thường, số, gạch dưới (≤ 40 ký tự) — server bỏ qua tên sai.
 */
const QUEUE = 'dichua:tq';
const DEVICE = 'dichua:device';
const OFF = 'dichua:telemetry-off';
const MAX_QUEUE = 200;

interface Ev {
  name: string;
  at: string;
  props: Record<string, string | number | boolean>;
}

let queue: Ev[] = [];
try {
  queue = JSON.parse(kv.getItem(QUEUE) ?? '[]') as Ev[];
} catch {
  queue = [];
}

export function deviceId(): string {
  let id = kv.getItem(DEVICE);
  if (!id) {
    id = Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 12) + Math.random().toString(36).slice(2, 8);
    kv.setItem(DEVICE, id);
  }
  return id;
}

export const telemetryOn = () => kv.getItem(OFF) !== '1';
export function setTelemetry(on: boolean): void {
  kv.setItem(OFF, on ? '0' : '1');
  if (!on) {
    queue = [];
    kv.setItem(QUEUE, '[]');
  }
}

/** Ghi 1 sự kiện (rẻ: chỉ đẩy vào mảng). */
export function track(name: string, props: Ev['props'] = {}): void {
  // bản offline (chưa có máy chủ): không ghi gì — tránh đầy bộ nhớ và ghi đĩa vô ích
  if (!supabase || !telemetryOn()) return;
  queue.push({ name, at: new Date().toISOString(), props });
  if (queue.length > MAX_QUEUE) queue = queue.slice(-MAX_QUEUE);
  kv.setItem(QUEUE, JSON.stringify(queue));
}

let sending = false;
export async function flushTelemetry(): Promise<void> {
  if (sending || !supabase || !queue.length || !telemetryOn()) return;
  sending = true;
  const batch = queue.slice(0, 50);
  try {
    const { error } = await supabase.rpc('log_events', { p_device: deviceId(), p_version: APP_VERSION, p_events: batch });
    if (!error) {
      queue = queue.slice(batch.length);
      kv.setItem(QUEUE, JSON.stringify(queue));
    }
  } catch {
    // mất mạng ⇒ giữ lại, gửi lần sau
  } finally {
    sending = false;
  }
}

let started = false;
/** Gọi 1 lần khi app mở: sự kiện app_open, bắt lỗi JS chưa xử lý, hẹn giờ gửi. */
export function startTelemetry(): void {
  if (started) return;
  started = true;
  const first = !kv.getItem(DEVICE);
  deviceId();
  track('app_open', { first });
  // lỗi JS chưa bắt (crash phía JS) ⇒ ghi lại rồi chuyển cho handler gốc (màn đỏ / thoát app như cũ)
  const eu = (globalThis as unknown as { ErrorUtils?: { getGlobalHandler(): (e: unknown, fatal?: boolean) => void; setGlobalHandler(h: (e: unknown, fatal?: boolean) => void): void } }).ErrorUtils;
  if (eu) {
    const prev = eu.getGlobalHandler();
    eu.setGlobalHandler((e, fatal) => {
      const err = e as Error;
      track('js_error', { fatal: !!fatal, msg: String(err?.message ?? e).slice(0, 180), where: String(err?.stack ?? '').split('\n')[1]?.trim().slice(0, 120) ?? '' });
      kv.setItem(QUEUE, JSON.stringify(queue));
      prev(e, fatal);
    });
  }
  setInterval(() => void flushTelemetry(), 30000);
  AppState.addEventListener('change', (st) => {
    if (st !== 'active') void flushTelemetry();
    else track('app_resume');
  });
  setTimeout(() => void flushTelemetry(), 5000);
}
