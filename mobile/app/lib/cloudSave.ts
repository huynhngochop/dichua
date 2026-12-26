import { AppState } from 'react-native';
import { supabase } from '../../../src/lib/supabase';
import { getUser } from '../../../src/lib/auth';
import { exportProgress, importProgress, onProgress } from '../../../src/lib/progress';
import { kv } from './storage';
import { track } from './telemetry';

/**
 * Sao lưu tiến độ trên máy lên bảng `saves` (1 dòng / tài khoản, RLS chỉ chủ đọc/ghi):
 * sổ công đức + hộ chiếu chùa (gộp thông minh), am thất, lộ trình thiền, đếm tụng (lấy bản trên mây nếu máy chưa có).
 * Ví, túi đồ, nhiệm vụ đã ở máy chủ sẵn. Chỉ chạy khi có Supabase và đã đăng nhập.
 */
const EXTRA_KEYS = ['dichua:hermitage', 'dichua:practice'];
const SYNCED = 'dichua:cloud-synced';

function bundle(): Record<string, string> {
  const out: Record<string, string> = { 'dichua:progress': exportProgress() };
  for (const k of EXTRA_KEYS) {
    const v = kv.getItem(k);
    if (v) out[k] = v;
  }
  return out;
}

let timer: ReturnType<typeof setTimeout> | null = null;
let busy = false;

export async function uploadSave(): Promise<boolean> {
  if (!supabase || !getUser() || busy) return false;
  busy = true;
  try {
    const { error } = await supabase.from('saves').upsert({ user_id: getUser()!.id, data: bundle(), updated_at: new Date().toISOString() });
    if (!error) kv.setItem(SYNCED, new Date().toISOString());
    return !error;
  } catch {
    return false;
  } finally {
    busy = false;
  }
}

/** Tải bản sao lưu và gộp vào máy (gọi khi đăng nhập / mở app). */
export async function restoreSave(): Promise<boolean> {
  if (!supabase || !getUser()) return false;
  try {
    const { data } = await supabase.from('saves').select('data').maybeSingle();
    const remote = (data as { data: Record<string, string> } | null)?.data;
    if (!remote) return false;
    if (remote['dichua:progress']) importProgress(remote['dichua:progress']);
    for (const k of EXTRA_KEYS) if (remote[k] && !kv.getItem(k)) kv.setItem(k, remote[k]);
    track('cloud_restore');
    return true;
  } catch {
    return false;
  }
}

export const lastSynced = () => kv.getItem(SYNCED);

let started = false;
/** Tự sao lưu 20 giây sau mỗi thay đổi tiến độ và khi app vào nền. */
export function startCloudSave(): void {
  if (started) return;
  started = true;
  void restoreSave();
  onProgress(() => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => void uploadSave(), 20000);
  });
  AppState.addEventListener('change', (st) => {
    if (st !== 'active' && timer) {
      clearTimeout(timer);
      timer = null;
      void uploadSave();
    }
  });
}
