import type { SupabaseClient } from '@supabase/supabase-js';

/**
 * Client Supabase dùng chung cho web và app. Nơi khởi động (web: main.ts, app: App.tsx) tạo client
 * rồi gọi setSupabase(); không gọi ⇒ chế độ demo (dữ liệu mẫu, lưu cục bộ).
 * Module này không đọc import.meta / process.env để app di động gộp được.
 */
export let supabase: SupabaseClient | null = null;
export let isDemo = true;

export function setSupabase(client: SupabaseClient | null): void {
  supabase = client;
  isDemo = !client;
}
